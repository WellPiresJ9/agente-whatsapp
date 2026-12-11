// agente-whatsapp · crm-send · v1.0.0
// AI Makers Club · curso Agentes IA de WhatsApp · https://github.com/WellPiresJ9/agente-whatsapp
//
// Resposta humana pelo CRM. Só aceita quem está logado no CRM e está na tabela crm_members.
// Manda texto ou arquivo (que o CRM já subiu em whatsapp-media/outbound/...) pelo número do agente,
// grava a mensagem como "human" e pausa a IA naquele contato (a equipe assumiu).
// Deploy com Verify JWT desligado: a função confere o login sozinha (auth.getUser) e a lista crm_members.
import { createClient } from "npm:@supabase/supabase-js@2";

const GRAPH_URL = "https://graph.facebook.com/v27.0";
const MEDIA_BUCKET = "whatsapp-media";
const env = (name: string) => (Deno.env.get(name) ?? "").trim();

function supabaseKey(): string {
  try {
    const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
    if (keys.default) return keys.default;
  } catch (_) {
    // projeto antigo
  }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}

const db = createClient(env("SUPABASE_URL"), supabaseKey(), { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Use POST" }, 405);

  // Quem está pedindo
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth, error: authError } = await db.auth.getUser(token);
  const email = auth?.user?.email?.toLowerCase();
  if (authError || !email) return json({ ok: false, error: "Faça login de novo." }, 401);
  const { data: member } = await db.from("crm_members").select("email").ilike("email", email).maybeSingle();
  if (!member) return json({ ok: false, error: "Seu e-mail não tem acesso a este CRM." }, 403);

  let input: any = {};
  try {
    input = await req.json();
  } catch (_) {
    return json({ ok: false, error: "Corpo inválido" }, 400);
  }
  const contactId = String(input.contact_id ?? "");
  const text = String(input.text ?? "").trim().slice(0, 4096);
  const mediaPath = input.media_path ? String(input.media_path) : "";
  if (!contactId || (!text && !mediaPath)) return json({ ok: false, error: "Falta o contato ou a mensagem." }, 400);
  if (mediaPath && (!mediaPath.startsWith("outbound/") || mediaPath.includes(".."))) {
    return json({ ok: false, error: "Arquivo inválido." }, 400);
  }

  const { data: contact } = await db.from("contacts").select("contact_id, phone").eq("contact_id", contactId).maybeSingle();
  if (!contact) return json({ ok: false, error: "Contato não encontrado." }, 404);
  const { data: settings } = await db.from("agent_settings").select("phone_number_id").eq("id", 1).maybeSingle();
  const phoneNumberId = settings?.phone_number_id || env("WHATSAPP_PHONE_NUMBER_ID");
  if (!phoneNumberId) return json({ ok: false, error: "O agente ainda não recebeu nenhuma mensagem: falta o ID do número." }, 409);

  // Janela de 24 h: a Meta só deixa responder quem escreveu nas últimas 24 horas
  const { data: lastIn } = await db.from("messages").select("created_at")
    .eq("contact_id", contactId).eq("direction", "in").order("id", { ascending: false }).limit(1).maybeSingle();
  if (!lastIn || Date.now() - new Date(lastIn.created_at).getTime() > 24 * 3600 * 1000) {
    return json({ ok: false, error: "Passaram 24 horas desde a última mensagem do cliente. A Meta só libera resposta livre dentro dessa janela." }, 409);
  }

  const replyTo = contact.phone || contactId;
  const target = replyTo.includes(".") ? { recipient: replyTo } : { to: replyTo };
  let type = "text";
  let payload: Record<string, unknown> = { type: "text", text: { body: text, preview_url: true } };
  let mime: string | null = null;
  let name: string | null = null;
  let size: number | null = null;

  if (mediaPath) {
    const { data: info } = await db.storage.from(MEDIA_BUCKET).info(mediaPath).catch(() => ({ data: null as any }));
    mime = String(info?.contentType ?? info?.metadata?.mimetype ?? input.mime ?? "application/octet-stream");
    size = Number(info?.size ?? info?.metadata?.size ?? 0) || null;
    name = String(input.file_name ?? mediaPath.split("/").pop());
    const signed = await db.storage.from(MEDIA_BUCKET).createSignedUrl(mediaPath, 3600);
    if (signed.error || !signed.data?.signedUrl) return json({ ok: false, error: "Não consegui ler o arquivo." }, 500);
    const link = signed.data.signedUrl;
    if (mime.startsWith("image/") && /jpe?g|png/.test(mime)) type = "image";
    else if (mime.startsWith("video/") && /mp4|3gpp/.test(mime)) type = "video";
    else if (mime.startsWith("audio/")) type = "audio";
    else type = "document";
    const media: Record<string, unknown> = { link };
    if (text && type !== "audio") media.caption = text.slice(0, 1024);
    if (type === "document") media.filename = name;
    payload = { type, [type]: media };
  }

  const res = await fetch(GRAPH_URL + "/" + phoneNumberId + "/messages", {
    method: "POST",
    headers: { "Authorization": "Bearer " + env("WHATSAPP_TOKEN"), "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...target, ...payload }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data?.error ?? {};
    const msg = String([e.code, e.message, e.error_data?.details].filter(Boolean).join(" · ")).slice(0, 300);
    await db.from("agent_errors").insert({ source: "whatsapp", message: "WhatsApp " + res.status + " (crm-send): " + msg });
    return json({ ok: false, error: "A Meta recusou o envio: " + msg }, 502);
  }

  const { data: saved, error } = await db.from("messages").insert({
    wa_message_id: data?.messages?.[0]?.id ?? null,
    contact_id: contactId,
    direction: "out",
    sender: "human",
    sent_by: auth.user!.id,
    type,
    body: text || null,
    media_path: mediaPath || null,
    media_mime: mime,
    media_name: name,
    media_size: size,
    status: "sent",
  }).select("id").single();
  if (error) return json({ ok: false, error: "Enviado, mas não gravou no banco: " + error.message }, 500);

  // A equipe assumiu: a IA para de responder este contato até reativarem no CRM
  if (input.pause_ai !== false) {
    await db.from("contacts").update({ ai_paused: true, unread_count: 0 }).eq("contact_id", contactId);
  }
  return json({ ok: true, id: saved.id });
});
