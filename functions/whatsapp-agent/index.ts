// agente-whatsapp · whatsapp-agent · v1.0.0
// AI Makers Club · curso Agentes IA de WhatsApp · https://github.com/WellPiresJ9/agente-whatsapp
//
// O webhook do agente. Recebe a mensagem da Meta, guarda a conversa no Supabase,
// pergunta para a IA (OpenRouter) e responde no WhatsApp.
// Segredos (Edge Functions > Secrets): WHATSAPP_TOKEN, META_APP_SECRET e OPENROUTER_API_KEY.
import { createClient } from "npm:@supabase/supabase-js@2";

const GRAPH_URL = "https://graph.facebook.com/v27.0";
const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";
const DEFAULT_PROMPT = "Você é um assistente de atendimento no WhatsApp. Responda em português, curto e simpático.";
const FALLBACK_REPLY = "Recebi sua mensagem! Tive um probleminha para responder agora, mas a equipe já te retorna. 🙏";
const HISTORY_LIMIT = 20;
const IGNORED_TYPES = ["reaction", "system", "unsupported", "request_welcome"];

const env = (name: string) => (Deno.env.get(name) ?? "").trim();

// Chave secreta do projeto (passa por cima do RLS). Projetos novos usam SUPABASE_SECRET_KEYS; os antigos, a service_role.
function supabaseKey(): string {
  try {
    const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
    if (keys.default) return keys.default;
  } catch (_) {
    // projeto antigo: segue para a chave legada
  }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}

const db = createClient(env("SUPABASE_URL"), supabaseKey(), { auth: { persistSession: false } });

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // 1. Quando o webhook é cadastrado, a Meta confere se o link é seu
  if (req.method === "GET") {
    const expected = await verifyToken();
    const ok = url.searchParams.get("hub.mode") === "subscribe" &&
      expected !== "" &&
      url.searchParams.get("hub.verify_token") === expected;
    if (!ok) console.error("Verificação recusada: a senha de verificação não bate");
    return ok
      ? new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 })
      : new Response("Token de verificação errado", { status: 403 });
  }
  if (req.method !== "POST") return new Response("ok");

  // 2. Só aceita aviso assinado pela Meta (assinatura feita com a Chave Secreta do Aplicativo)
  const raw = await req.arrayBuffer();
  if (!(await isFromMeta(raw, req.headers.get("x-hub-signature-256")))) {
    console.error("Assinatura inválida: confira o META_APP_SECRET");
    return new Response("Assinatura inválida", { status: 401 });
  }

  // 3. Responde 200 na hora e processa em segundo plano (a Meta não gosta de esperar)
  let payload: any;
  try {
    payload = JSON.parse(new TextDecoder().decode(raw));
  } catch (_) {
    return new Response("ok");
  }
  const work = handlePayload(payload).catch((e) => logError(e));
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(work);
  else await work;
  return new Response("ok");
});

async function hmacHex(secret: string, data: ArrayBuffer | Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, data as BufferSource));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Senha de verificação do webhook. Ninguém digita: ela nasce da Chave Secreta do app,
// então só quem tem o META_APP_SECRET chega nela. A whatsapp-setup faz a mesma conta.
// Se existir o segredo WHATSAPP_VERIFY_TOKEN, ele vale no lugar.
async function verifyToken(): Promise<string> {
  if (env("WHATSAPP_VERIFY_TOKEN")) return env("WHATSAPP_VERIFY_TOKEN");
  if (!env("META_APP_SECRET")) return "";
  return (await hmacHex(env("META_APP_SECRET"), new TextEncoder().encode("whatsapp-verify-token"))).slice(0, 40);
}

async function isFromMeta(raw: ArrayBuffer, header: string | null): Promise<boolean> {
  const secret = env("META_APP_SECRET");
  if (!secret || !header || !header.startsWith("sha256=")) return false;
  const expected = await hmacHex(secret, raw);
  const received = header.slice(7).toLowerCase();
  if (received.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ received.charCodeAt(i);
  return diff === 0;
}

// Guarda o erro na tabela agent_errors (a skill lê de lá) sem nunca gravar chave.
async function logError(err: unknown) {
  const message = String((err as Error)?.message ?? err)
    .replace(/(EAA|sk-or-|sb_secret_)[A-Za-z0-9_\-]{6,}/g, "[oculto]")
    .slice(0, 500);
  const first = message.split(/[\s:(]/)[0].toLowerCase();
  const source = ["openrouter", "whatsapp", "supabase"].includes(first) ? first : "agente";
  console.error("Erro (" + source + "):", message);
  try {
    await db.from("agent_errors").insert({ source, message });
  } catch (_) {
    // se nem o banco responde, fica só no log da função
  }
}

async function handlePayload(payload: any) {
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value ?? {};
      for (const msg of value.messages ?? []) {
        await handleMessage(msg, value.contacts ?? [], value.metadata?.phone_number_id).catch((e) => logError(e));
      }
    }
  }
}

function textOf(msg: any): string {
  if (msg.type === "text") return msg.text?.body ?? "";
  if (msg.type === "button") return msg.button?.text ?? "";
  if (msg.type === "interactive") {
    return msg.interactive?.button_reply?.title ?? msg.interactive?.list_reply?.title ?? "";
  }
  return "";
}

async function handleMessage(msg: any, contacts: any[], phoneNumberId: string) {
  if (!msg?.id || IGNORED_TYPES.includes(msg.type) || !phoneNumberId) return;

  // Quem mandou. A Meta sempre manda o ID do cliente (BSUID, ex.: BR.123...).
  // O número pode não vir quando o cliente usa nome de usuário no WhatsApp.
  const who = contacts.find((c) =>
    (msg.from_user_id && c?.user_id === msg.from_user_id) || (msg.from && c?.wa_id === msg.from)
  ) ?? {};
  const userId = msg.from_user_id || who.user_id || "";
  const phone = msg.from || who.wa_id || "";
  const contactId = userId || phone;
  if (!contactId) return;
  const name = who.profile?.name;
  const replyTo = phone || userId;
  const text = textOf(msg);

  // Contato: cria ou atualiza
  const contact: Record<string, unknown> = { contact_id: contactId, last_message_at: new Date().toISOString() };
  if (phone) contact.phone = phone;
  if (name) contact.name = name;
  const { error: contactError } = await db.from("contacts").upsert(contact, { onConflict: "contact_id" });
  if (contactError) throw new Error("Supabase (contacts): " + contactError.message);

  // A Meta reenvia o mesmo aviso. O id da mensagem é único: se já existe, a gente já respondeu.
  const { data: saved, error } = await db.from("messages")
    .upsert(
      { wa_message_id: msg.id, contact_id: contactId, direction: "in", body: text || "[" + msg.type + "]" },
      { onConflict: "wa_message_id", ignoreDuplicates: true },
    )
    .select("id");
  if (error) throw new Error("Supabase (messages): " + error.message);
  if (!saved || saved.length === 0) {
    console.log("Mensagem repetida ignorada:", msg.id);
    return;
  }
  console.log("Mensagem recebida de", contactId, "(" + msg.type + ")");

  await showTyping(phoneNumberId, msg.id);

  if (!text) {
    await sendText(phoneNumberId, contactId, replyTo, "Por enquanto eu só consigo ler mensagens de texto. Pode me escrever? 🙂");
    return;
  }

  const { data: settings } = await db.from("agent_settings")
    .select("system_prompt, model").eq("id", 1).maybeSingle();
  const { data: history } = await db.from("messages")
    .select("direction, body").eq("contact_id", contactId)
    .order("id", { ascending: false }).limit(HISTORY_LIMIT);

  let system = settings?.system_prompt || DEFAULT_PROMPT;
  if (name) system += " Nome do cliente no WhatsApp: " + name + ".";
  const chat: any[] = [{ role: "system", content: system }];
  for (const m of (history ?? []).slice().reverse()) {
    chat.push({ role: m.direction === "in" ? "user" : "assistant", content: m.body ?? "" });
  }

  let reply: string;
  try {
    reply = await askAI(settings?.model || DEFAULT_MODEL, chat);
  } catch (e) {
    // A IA falhou (sem crédito, chave errada, modelo fora do ar). O erro fica registrado e o cliente
    // recebe um aviso educado, uma vez só: se o último envio já foi o aviso, fica em silêncio.
    await logError(e);
    const lastOut = (history ?? []).find((m) => m.direction === "out");
    if (lastOut?.body === FALLBACK_REPLY) return;
    reply = FALLBACK_REPLY;
  }
  await sendText(phoneNumberId, contactId, replyTo, reply);
  console.log("Resposta enviada para", contactId);
}

async function askAI(model: string, messages: any[]): Promise<string> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": "Bearer " + env("OPENROUTER_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, max_tokens: 800 }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error("OpenRouter " + res.status + ": " + JSON.stringify(data?.error ?? data));
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("OpenRouter: resposta vazia do modelo " + model);
  return content.trim();
}

async function showTyping(phoneNumberId: string, messageId: string) {
  // Marca como lida e mostra "digitando..." enquanto a IA pensa. Se falhar, segue sem.
  try {
    await fetch(GRAPH_URL + "/" + phoneNumberId + "/messages", {
      method: "POST",
      headers: { "Authorization": "Bearer " + env("WHATSAPP_TOKEN"), "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        status: "read",
        message_id: messageId,
        typing_indicator: { type: "text" },
      }),
    });
  } catch (_) {
    // não é essencial
  }
}

async function sendText(phoneNumberId: string, contactId: string, replyTo: string, body: string) {
  // Número vai em "to". ID de cliente (BSUID, tem ponto) vai em "recipient".
  const target = replyTo.includes(".") ? { recipient: replyTo } : { to: replyTo };
  const res = await fetch(GRAPH_URL + "/" + phoneNumberId + "/messages", {
    method: "POST",
    headers: { "Authorization": "Bearer " + env("WHATSAPP_TOKEN"), "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      ...target,
      type: "text",
      text: { body: body.slice(0, 4096), preview_url: false },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error("WhatsApp " + res.status + ": " + JSON.stringify(data?.error ?? data));
  const { error } = await db.from("messages").insert({
    wa_message_id: data?.messages?.[0]?.id ?? null,
    contact_id: contactId,
    direction: "out",
    body,
  });
  if (error) console.error("Supabase (resposta):", error.message);
}
