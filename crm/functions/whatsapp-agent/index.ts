// agente-whatsapp · whatsapp-agent · v1.1.0
// AI Makers Club · curso Agentes IA de WhatsApp · https://github.com/WellPiresJ9/agente-whatsapp
//
// O webhook do agente. Recebe a mensagem da Meta (texto, áudio, imagem, documento, vídeo, figurinha,
// localização ou contato), guarda a conversa e os arquivos no Supabase, entende a mídia, pergunta para a IA
// (OpenRouter) e responde no WhatsApp. A IA também cuida do CRM por tool calling: muda o estágio do
// contato no kanban, atualiza nome, e-mail, resumo e etiquetas, registra notas e chama um humano.
// Quando um atendente humano assume a conversa (ai_paused), a IA só registra e não responde.
// Segredos (Edge Functions > Secrets): WHATSAPP_TOKEN, META_APP_SECRET e OPENROUTER_API_KEY.
import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

const GRAPH_URL = "https://graph.facebook.com/v27.0";
const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";
const DEFAULT_MEDIA_MODEL = "google/gemini-2.5-flash-lite";
const DEFAULT_PROMPT = "Você é um assistente de atendimento no WhatsApp. Responda em português, curto e simpático.";
const FALLBACK_REPLY = "Recebi sua mensagem! Tive um probleminha para responder agora, mas a equipe já te retorna. 🙏";
const HISTORY_LIMIT = 24;
const MAX_TOOL_ROUNDS = 4;
const MEDIA_BUCKET = "whatsapp-media";
const MAX_UNDERSTAND_BYTES = 20 * 1024 * 1024;
const IGNORED_TYPES = ["reaction", "system", "unsupported", "request_welcome", "ephemeral"];
const MEDIA_TYPES = ["image", "audio", "video", "document", "sticker"];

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

// Guarda o erro na tabela agent_errors (a skill e o CRM leem de lá) sem nunca gravar chave.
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
      for (const st of value.statuses ?? []) await handleStatus(st).catch((e) => logError(e));
      for (const msg of value.messages ?? []) {
        await handleMessage(msg, value.contacts ?? [], value.metadata?.phone_number_id).catch((e) => logError(e));
      }
    }
  }
}

// Entregue, lida ou falhou: atualiza o tique da mensagem no CRM
async function handleStatus(st: any) {
  if (!st?.id || !st?.status) return;
  const update: Record<string, unknown> = { status: st.status };
  if (st.status === "failed") {
    const e = st.errors?.[0];
    update.error = [e?.code, e?.title, e?.error_data?.details].filter(Boolean).join(" · ").slice(0, 300);
  }
  await db.from("messages").update(update).eq("wa_message_id", st.id);
}

// O texto que a mensagem traz (ou a legenda da mídia) e dados extras de localização e contato
function parseMessage(msg: any): { text: string; meta: Record<string, unknown> | null; fileName: string | null } {
  const t = msg.type;
  if (t === "text") return { text: msg.text?.body ?? "", meta: null, fileName: null };
  if (t === "button") return { text: msg.button?.text ?? "", meta: null, fileName: null };
  if (t === "interactive") {
    const r = msg.interactive?.button_reply ?? msg.interactive?.list_reply ?? {};
    return { text: r.title ?? "", meta: { reply_id: r.id ?? null }, fileName: null };
  }
  if (t === "location") {
    const l = msg.location ?? {};
    const label = [l.name, l.address].filter(Boolean).join(" · ");
    return {
      text: "📍 Localização" + (label ? ": " + label : ""),
      meta: { latitude: l.latitude, longitude: l.longitude, name: l.name ?? null, address: l.address ?? null },
      fileName: null,
    };
  }
  if (t === "contacts") {
    const list = (msg.contacts ?? []).map((c: any) => ({
      name: c.name?.formatted_name ?? "",
      phones: (c.phones ?? []).map((p: any) => p.phone ?? p.wa_id).filter(Boolean),
    }));
    return {
      text: "👤 Contato compartilhado: " + list.map((c: any) => [c.name, ...c.phones].filter(Boolean).join(" ")).join("; "),
      meta: { contacts: list },
      fileName: null,
    };
  }
  if (MEDIA_TYPES.includes(t)) {
    const m = msg[t] ?? {};
    return { text: m.caption ?? "", meta: null, fileName: m.filename ?? null };
  }
  return { text: "", meta: null, fileName: null };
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
  const profileName = who.profile?.name;
  const replyTo = phone || userId;
  const { text, meta, fileName } = parseMessage(msg);

  // Contato: cria ou atualiza (sem mexer no que o CRM já preencheu)
  const { data: existing } = await db.from("contacts").select("contact_id, name").eq("contact_id", contactId).maybeSingle();
  const contact: Record<string, unknown> = { contact_id: contactId };
  if (phone) contact.phone = phone;
  if (profileName && !existing?.name) contact.name = profileName;
  const { error: contactError } = await db.from("contacts").upsert(contact, { onConflict: "contact_id" });
  if (contactError) throw new Error("Supabase (contacts): " + contactError.message);

  // A Meta reenvia o mesmo aviso. O id da mensagem é único: se já existe, a gente já respondeu.
  const { data: saved, error } = await db.from("messages")
    .upsert(
      {
        wa_message_id: msg.id,
        contact_id: contactId,
        direction: "in",
        sender: "customer",
        type: msg.type,
        body: text || null,
        media_name: fileName,
        meta,
      },
      { onConflict: "wa_message_id", ignoreDuplicates: true },
    )
    .select("id");
  if (error) throw new Error("Supabase (messages): " + error.message);
  if (!saved || saved.length === 0) {
    console.log("Mensagem repetida ignorada:", msg.id);
    return;
  }
  const rowId = saved[0].id;
  console.log("Mensagem recebida de", contactId, "(" + msg.type + ")");

  // Guarda o ID do número para a resposta humana do CRM
  await db.from("agent_settings").update({ phone_number_id: phoneNumberId }).eq("id", 1).neq("phone_number_id", phoneNumberId);
  await db.from("agent_settings").update({ phone_number_id: phoneNumberId }).eq("id", 1).is("phone_number_id", null);

  const { data: settings } = await db.from("agent_settings")
    .select("system_prompt, model, media_model").eq("id", 1).maybeSingle();

  // Mídia: baixa da Meta, guarda no Storage e, se der, transcreve ou descreve
  if (MEDIA_TYPES.includes(msg.type)) {
    await storeAndUnderstand(msg, contactId, rowId, settings?.media_model || DEFAULT_MEDIA_MODEL).catch((e) => logError(e));
  }

  // Atendente humano no controle: a IA não responde
  const { data: c } = await db.from("contacts")
    .select("name, email, summary, tags, stage, ai_paused, needs_human").eq("contact_id", contactId).maybeSingle();
  if (c?.ai_paused) {
    console.log("IA pausada para", contactId, ": mensagem só registrada");
    return;
  }

  await showTyping(phoneNumberId, msg.id);

  const { data: stages } = await db.from("pipeline_stages").select("key, name, description").order("position");
  const { data: history } = await db.from("messages")
    .select("direction, sender, type, body, transcript, media_name").eq("contact_id", contactId)
    .order("id", { ascending: false }).limit(HISTORY_LIMIT);

  const chat: any[] = [{ role: "system", content: buildSystem(settings?.system_prompt || DEFAULT_PROMPT, c, profileName, stages ?? []) }];
  for (const m of (history ?? []).slice().reverse()) {
    const content = historyText(m);
    if (!content) continue;
    chat.push({ role: m.direction === "in" ? "user" : "assistant", content });
  }

  const usedTools: { name: string; args: unknown; result: string }[] = [];
  let reply: string;
  try {
    reply = await converse(settings?.model || DEFAULT_MODEL, chat, contactId, stages ?? [], usedTools);
  } catch (e) {
    // A IA falhou (sem crédito, chave errada, modelo fora do ar). O erro fica registrado e o cliente
    // recebe um aviso educado, uma vez só: se o último envio já foi o aviso, fica em silêncio.
    await logError(e);
    const lastOut = (history ?? []).find((m) => m.direction === "out");
    if (lastOut?.body === FALLBACK_REPLY) return;
    reply = FALLBACK_REPLY;
  }
  await sendText(phoneNumberId, contactId, replyTo, reply, usedTools.length ? { tools: usedTools } : null);
  console.log("Resposta enviada para", contactId);
}

// Como cada mensagem do histórico aparece para a IA
function historyText(m: any): string {
  const parts: string[] = [];
  const label: Record<string, string> = {
    audio: "áudio", image: "imagem", video: "vídeo", document: "documento", sticker: "figurinha",
  };
  if (label[m.type]) {
    const name = m.media_name ? " " + m.media_name : "";
    if (m.transcript) {
      parts.push(m.type === "audio" ? "[áudio transcrito] " + m.transcript : "[" + label[m.type] + name + "] " + m.transcript);
    } else parts.push("[" + label[m.type] + name + " recebido]");
  }
  if (m.body && !(m.type === "audio" && !m.body)) parts.push(m.body);
  let text = parts.join("\n").trim();
  if (m.sender === "human" && text) text = "(resposta do atendente humano) " + text;
  return text;
}

function buildSystem(prompt: string, c: any, profileName: string | undefined, stages: any[]): string {
  const name = c?.name || profileName;
  const lines = [
    prompt.trim(),
    "",
    "CRM (uso interno: nunca fale de CRM, estágio, etiqueta ou ferramenta para o cliente)",
    "Você mantém o CRM atualizado com as ferramentas, junto com a resposta ao cliente:",
    "- mover_estagio: sempre que a conversa avançar ou recuar de estágio.",
    "- atualizar_contato: quando o cliente disser o nome ou o e-mail, e para manter o resumo da conversa em dia (1 a 3 frases com o que ele quer, objeções e próximo passo).",
    "- registrar_nota: para um fato importante que a equipe precisa saber.",
    "- pedir_humano: quando o cliente pedir uma pessoa, reclamar, pedir reembolso ou cancelamento, ou quando você não souber responder. Depois de chamar, avise o cliente que a equipe vai continuar por aqui.",
    "Estágios do pipeline:",
    ...stages.map((s) => "- " + s.key + " (" + s.name + "): " + s.description),
    "",
    "Contato atual: estágio " + (c?.stage ?? "novo") +
      (name ? " · nome " + name : "") +
      (c?.email ? " · e-mail " + c.email : "") +
      (c?.tags?.length ? " · etiquetas " + c.tags.join(", ") : ""),
  ];
  if (c?.summary) lines.push("Resumo até aqui: " + c.summary);
  return lines.join("\n");
}

function tools(stages: any[]) {
  return [
    {
      type: "function",
      function: {
        name: "mover_estagio",
        description: "Move o contato para outro estágio do pipeline (kanban do CRM).",
        parameters: {
          type: "object",
          properties: {
            estagio: { type: "string", enum: stages.map((s) => s.key), description: "Chave do novo estágio." },
            motivo: { type: "string", description: "Por que mudou, em uma frase curta." },
          },
          required: ["estagio", "motivo"],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "atualizar_contato",
        description: "Atualiza os dados do contato no CRM. Mande só o que mudou.",
        parameters: {
          type: "object",
          properties: {
            nome: { type: "string" },
            email: { type: "string" },
            resumo: { type: "string", description: "Resumo da conversa até agora, 1 a 3 frases." },
            etiquetas: { type: "array", items: { type: "string" }, description: "Etiquetas curtas para somar às que já existem." },
          },
        },
      },
    },
    {
      type: "function",
      function: {
        name: "registrar_nota",
        description: "Registra uma nota interna na linha do tempo do contato.",
        parameters: { type: "object", properties: { nota: { type: "string" } }, required: ["nota"] },
      },
    },
    {
      type: "function",
      function: {
        name: "pedir_humano",
        description: "Passa a conversa para um atendente humano. A IA para de responder este contato até a equipe reativar.",
        parameters: { type: "object", properties: { motivo: { type: "string" } }, required: ["motivo"] },
      },
    },
  ];
}

// Conversa com a IA, executando as ferramentas do CRM até ela devolver o texto para o cliente
async function converse(model: string, chat: any[], contactId: string, stages: any[], used: any[]): Promise<string> {
  const toolDefs = tools(stages);
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const last = round === MAX_TOOL_ROUNDS;
    const msg = await askAI(model, chat, last ? undefined : toolDefs);
    const calls = msg?.tool_calls ?? [];
    if (!calls.length || last) {
      const content = typeof msg?.content === "string" ? msg.content.trim() : "";
      if (content) return content;
      if (last) throw new Error("OpenRouter: resposta vazia do modelo " + model);
      // Fez as ferramentas mas não escreveu nada: pede só o texto
      chat.push({ role: "system", content: "Agora escreva a resposta para o cliente." });
      const final = await askAI(model, chat, undefined);
      const text = typeof final?.content === "string" ? final.content.trim() : "";
      if (!text) throw new Error("OpenRouter: resposta vazia do modelo " + model);
      return text;
    }
    chat.push({ role: "assistant", content: msg.content ?? "", tool_calls: calls });
    for (const call of calls) {
      let args: any = {};
      try {
        args = JSON.parse(call.function?.arguments || "{}");
      } catch (_) {
        args = {};
      }
      const result = await runTool(call.function?.name, args, contactId, stages).catch((e) => "erro: " + String(e?.message ?? e));
      used.push({ name: call.function?.name, args, result });
      chat.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  throw new Error("OpenRouter: o modelo " + model + " não terminou a resposta");
}

async function runTool(name: string, args: any, contactId: string, stages: any[]): Promise<string> {
  if (name === "mover_estagio") {
    const key = String(args.estagio ?? "");
    if (!stages.some((s) => s.key === key)) return "estágio inválido";
    const { error } = await db.from("contacts")
      .update({ stage: key, stage_reason: String(args.motivo ?? "").slice(0, 300) || null }).eq("contact_id", contactId);
    if (error) throw new Error("Supabase (estágio): " + error.message);
    return "ok: estágio agora é " + key;
  }
  if (name === "atualizar_contato") {
    const update: Record<string, unknown> = {};
    if (args.nome) update.name = String(args.nome).slice(0, 120);
    if (args.email) update.email = String(args.email).slice(0, 200);
    if (args.resumo) update.summary = String(args.resumo).slice(0, 1200);
    if (Array.isArray(args.etiquetas) && args.etiquetas.length) {
      const { data } = await db.from("contacts").select("tags").eq("contact_id", contactId).maybeSingle();
      const tags = new Set<string>((data?.tags ?? []).map((t: string) => t.toLowerCase()));
      for (const t of args.etiquetas) if (String(t).trim()) tags.add(String(t).trim().toLowerCase().slice(0, 40));
      update.tags = [...tags].slice(0, 20);
    }
    if (!Object.keys(update).length) return "nada para atualizar";
    const { error } = await db.from("contacts").update(update).eq("contact_id", contactId);
    if (error) throw new Error("Supabase (contato): " + error.message);
    await db.from("contact_events").insert({
      contact_id: contactId,
      kind: "update",
      detail: Object.keys(update).map((k) => ({ name: "nome", email: "e-mail", summary: "resumo", tags: "etiquetas" } as any)[k]).join(", "),
      actor: "ai",
    });
    return "ok";
  }
  if (name === "registrar_nota") {
    const nota = String(args.nota ?? "").trim().slice(0, 1000);
    if (!nota) return "nota vazia";
    await db.from("contact_events").insert({ contact_id: contactId, kind: "note", detail: nota, actor: "ai" });
    return "ok";
  }
  if (name === "pedir_humano") {
    const motivo = String(args.motivo ?? "").slice(0, 300);
    const { error } = await db.from("contacts").update({ needs_human: true, ai_paused: true }).eq("contact_id", contactId);
    if (error) throw new Error("Supabase (humano): " + error.message);
    await db.from("contact_events").insert({ contact_id: contactId, kind: "handoff", detail: motivo, actor: "ai" });
    return "ok: a equipe foi avisada e a IA fica pausada neste contato depois desta resposta";
  }
  return "ferramenta desconhecida";
}

async function askAI(model: string, messages: any[], toolDefs?: any[]): Promise<any> {
  const body: Record<string, unknown> = { model, messages, max_tokens: 900 };
  if (toolDefs) {
    body.tools = toolDefs;
    body.tool_choice = "auto";
  }
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": "Bearer " + env("OPENROUTER_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error("OpenRouter " + res.status + ": " + JSON.stringify(data?.error ?? data));
  const msg = data?.choices?.[0]?.message;
  if (!msg) throw new Error("OpenRouter: resposta sem mensagem do modelo " + model);
  return msg;
}

const EXT: Record<string, string> = {
  "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac", "audio/amr": "amr",
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/3gpp": "3gp",
  "application/pdf": "pdf", "text/plain": "txt",
};
const AUDIO_FORMAT: Record<string, string> = {
  "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac", "audio/wav": "wav", "audio/x-wav": "wav",
};

async function storeAndUnderstand(msg: any, contactId: string, rowId: number, mediaModel: string) {
  const media = msg[msg.type] ?? {};
  if (!media.id) return;
  const token = env("WHATSAPP_TOKEN");
  const infoRes = await fetch(GRAPH_URL + "/" + media.id, { headers: { Authorization: "Bearer " + token } });
  const info = await infoRes.json().catch(() => ({}));
  if (!infoRes.ok || !info.url) throw new Error("WhatsApp " + infoRes.status + " (mídia): " + JSON.stringify(info?.error ?? info));
  const fileRes = await fetch(info.url, { headers: { Authorization: "Bearer " + token } });
  if (!fileRes.ok) throw new Error("WhatsApp " + fileRes.status + " (download da mídia)");
  const bytes = new Uint8Array(await fileRes.arrayBuffer());
  const mime = String(info.mime_type || media.mime_type || "application/octet-stream").split(";")[0].trim();
  const fromName = (media.filename ?? "").split(".").pop();
  const ext = EXT[mime] ?? (fromName && fromName.length <= 5 ? fromName : "bin");
  const path = "inbound/" + contactId.replace(/[^A-Za-z0-9._-]/g, "_") + "/" + msg.id.replace(/[^A-Za-z0-9._-]/g, "_") + "." + ext;
  const up = await db.storage.from(MEDIA_BUCKET).upload(path, bytes, { contentType: mime, upsert: true });
  if (up.error) throw new Error("Supabase (storage): " + up.error.message);
  await db.from("messages").update({ media_path: path, media_mime: mime, media_size: bytes.length }).eq("id", rowId);

  // Entende a mídia com o modelo de mídia (transcreve áudio, descreve imagem, resume PDF)
  if (bytes.length > MAX_UNDERSTAND_BYTES) return;
  const b64 = encodeBase64(bytes);
  let part: any = null;
  let ask = "";
  if (msg.type === "audio" && AUDIO_FORMAT[mime]) {
    part = { type: "input_audio", input_audio: { data: b64, format: AUDIO_FORMAT[mime] } };
    ask = "Transcreva este áudio palavra por palavra, no idioma falado. Responda só com a transcrição, sem comentários.";
  } else if (msg.type === "image" || (msg.type === "sticker" && mime !== "image/webp")) {
    part = { type: "image_url", image_url: { url: "data:" + mime + ";base64," + b64 } };
    ask = "Descreva esta imagem de forma objetiva em até 3 frases, para um atendente que não pode vê-la. Copie qualquer texto visível.";
  } else if (msg.type === "document" && mime === "application/pdf") {
    part = { type: "file", file: { filename: media.filename || "documento.pdf", file_data: "data:application/pdf;base64," + b64 } };
    ask = "Resuma este documento em até 5 frases, com os dados importantes (nomes, valores, datas).";
  } else if (msg.type === "document" && mime.startsWith("text/")) {
    const txt = new TextDecoder().decode(bytes).slice(0, 6000);
    await db.from("messages").update({ transcript: txt }).eq("id", rowId);
    return;
  }
  if (!part) return;
  const res = await askAI(mediaModel, [{ role: "user", content: [{ type: "text", text: ask }, part] }]);
  const out = typeof res?.content === "string" ? res.content.trim() : "";
  if (out) await db.from("messages").update({ transcript: out.slice(0, 8000) }).eq("id", rowId);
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

async function sendText(phoneNumberId: string, contactId: string, replyTo: string, body: string, meta: unknown) {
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
    sender: "ai",
    type: "text",
    body,
    status: "sent",
    meta,
  });
  if (error) console.error("Supabase (resposta):", error.message);
}
