// agente-whatsapp · whatsapp-setup · v1.0.4
// AI Makers Club · curso Agentes IA de WhatsApp · https://github.com/WellPiresJ9/agente-whatsapp
//
// Monta o banco e liga o agente na Meta por dentro do Supabase, onde as chaves já estão.
// Nenhuma chave sai daqui nem aparece na resposta. Pode rodar de novo quantas vezes quiser: não apaga nada.
//
// POST {"company": "...", "prompt": "...", "phone": "+55...", "app_id": "..."}
//   1. cria as tabelas do agente;
//   2. grava o prompt do agente (só enquanto as chaves ainda não estão no cofre; depois, o prompt muda
//      pela tabela agent_settings no painel do Supabase);
//   3. se as 3 chaves estiverem no cofre: confere o token, acha a conta do WhatsApp e o número, ativa o
//      número se precisar, cadastra o webhook no app, assina a conta no app e confere o OpenRouter.
//   Opcionais: "waba_id" e "phone_number_id" (estão na Configuração da API do app) e "reset_pin": true, que troca
//   o PIN de duas etapas do número por um novo antes de ativar (só com o sim do aluno).
// POST {"action": "model", "model": "empresa/modelo"}: confere no OpenRouter se o modelo existe e troca o modelo
//   do agente (coluna model da tabela agent_settings). Vale na próxima mensagem, sem publicar de novo.
// POST {"action": "status"}: conta contatos e mensagens e mostra os últimos erros, sem conteúdo de conversa.
import postgres from "npm:postgres@3";

const VERSION = "1.0.4";
const GRAPH = "https://graph.facebook.com/v27.0";
const REQUIRED = ["WHATSAPP_TOKEN", "META_APP_SECRET", "OPENROUTER_API_KEY"];
const PERMISSIONS = ["whatsapp_business_messaging", "whatsapp_business_management"];
const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";

const SCHEMA = `
-- Quem já falou com o agente
create table if not exists public.contacts (
  contact_id text primary key, -- ID do cliente na Meta (ex.: BR.123...) ou o número
  phone text,                  -- número do WhatsApp (pode faltar se o cliente usa nome de usuário)
  name text,
  created_at timestamptz not null default now(),
  last_message_at timestamptz
);

-- Todas as mensagens (in = cliente, out = agente)
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  wa_message_id text unique,
  contact_id text not null references public.contacts (contact_id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  body text,
  created_at timestamptz not null default now()
);
create index if not exists messages_contact_id_id_idx on public.messages (contact_id, id desc);

-- O prompt e o modelo do agente (uma linha só)
create table if not exists public.agent_settings (
  id int primary key default 1 check (id = 1),
  system_prompt text not null,
  model text not null default '${DEFAULT_MODEL}',
  updated_at timestamptz not null default now()
);

-- Erros do agente (sem chave e sem conteúdo de conversa), para a skill ler
create table if not exists public.agent_errors (
  id bigint generated always as identity primary key,
  source text not null,
  message text not null,
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.contacts, public.messages, public.agent_settings, public.agent_errors to service_role;

-- Segurança: RLS ligado e acesso público bloqueado. Só as funções leem e gravam aqui.
alter table public.contacts enable row level security;
alter table public.messages enable row level security;
alter table public.agent_settings enable row level security;
alter table public.agent_errors enable row level security;

do $$
declare t text;
begin
  foreach t in array array['contacts', 'messages', 'agent_settings', 'agent_errors'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_block_anon') then
      execute format('create policy %I on public.%I for all to anon using (false) with check (false)', t || '_block_anon', t);
    end if;
  end loop;
end $$;

-- Projetos novos do Supabase podem vir com public.rls_auto_enable(), o gatilho que liga o RLS sozinho em tabela nova.
-- Ela é SECURITY DEFINER e vem executável por qualquer um, e o Security Advisor reclama. Só o gatilho precisa dela.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
exception when others then
  raise notice 'rls_auto_enable: %', sqlerrm;
end $$;
`;

const env = (name: string) => (Deno.env.get(name) ?? "").trim();
const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const clean = (e: unknown) =>
  String((e as Error)?.message ?? e).replace(/(EAA|sk-or-|sb_secret_)[A-Za-z0-9_\-]{6,}/g, "[oculto]").slice(0, 400);
// CORS aberto: a resposta nunca tem segredo, e assim a skill também consegue chamar pelo navegador.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function defaultPrompt(company: string): string {
  const who = company ? "da " + company : "da empresa";
  return "Você é o assistente virtual " + who + " no WhatsApp. Atenda com simpatia, tire dúvidas e leve a conversa " +
    "para o próximo passo. Regras: responda sempre em português do Brasil; no máximo 3 frases curtas por mensagem; " +
    "faça uma pergunta por vez; nunca invente preço, horário, endereço ou política: se não souber, diga que vai " +
    "confirmar com a equipe; não use markdown (nada de asteriscos, títulos ou listas); use emojis com moderação.";
}

async function hmacHex(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Mesma conta da whatsapp-agent: as duas chegam na mesma senha sem ninguém digitar.
async function verifyToken(): Promise<string> {
  if (env("WHATSAPP_VERIFY_TOKEN")) return env("WHATSAPP_VERIFY_TOKEN");
  return (await hmacHex(env("META_APP_SECRET"), "whatsapp-verify-token")).slice(0, 40);
}

// PIN de 6 dígitos da verificação em duas etapas, usado só se o número precisar ser ativado aqui.
// Também nasce da Chave Secreta: ninguém digita e ele não aparece em lugar nenhum.
async function twoStepPin(): Promise<string> {
  const n = parseInt((await hmacHex(env("META_APP_SECRET"), "whatsapp-2fa-pin")).slice(0, 8), 16) % 1000000;
  return String(n).padStart(6, "0");
}

async function graph(method: "GET" | "POST", path: string, params: Record<string, string>) {
  const body = new URLSearchParams(params);
  const url = method === "GET" ? GRAPH + path + "?" + body : GRAPH + path;
  try {
    const res = await fetch(url, method === "GET" ? {} : { method, body });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok && !data?.error, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: { message: clean(e) } } };
  }
}

// Só a mensagem de erro da Meta, sem nada que possa ter token.
const metaError = (data: any) =>
  clean(data?.error?.error_user_msg || data?.error?.message || "erro sem mensagem") +
  (data?.error?.code ? " (código " + data.error.code + ")" : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Chame com POST." }, 405);
  const input = await req.json().catch(() => ({}));
  const dbUrl = env("SUPABASE_DB_URL");
  const sql = dbUrl ? postgres(dbUrl, { prepare: false, max: 1 }) : null;
  try {
    if (input?.action === "status") return json(await status(sql));
    if (input?.action === "model") {
      const r = await setModel(sql, input.model);
      return json(r, r.ok ? 200 : 400);
    }
    const report = await setup(sql, input ?? {});
    return json(report, report.ok || report.stage === "waiting_for_keys" ? 200 : 400);
  } catch (e) {
    return json({ ok: false, version: VERSION, error: "Erro inesperado: " + clean(e) }, 500);
  } finally {
    if (sql) await sql.end({ timeout: 2 }).catch(() => {});
  }
});

async function status(sql: any) {
  const secrets = Object.fromEntries(REQUIRED.map((n) => [n, env(n) !== ""]));
  const base = { ok: true, version: VERSION, secrets };
  if (!sql) return { ...base, ok: false, error: "SUPABASE_DB_URL não está disponível nesta função." };
  try {
    const [c] = await sql`select count(*)::int as n from public.contacts`;
    const [m] = await sql`select count(*) filter (where direction = 'in')::int as received,
      count(*) filter (where direction = 'out')::int as replied from public.messages`;
    const last = await sql`select direction, created_at from public.messages order by id desc limit 6`;
    const errors = await sql`select source, message, created_at from public.agent_errors order by id desc limit 5`;
    const [s] = await sql`select model, updated_at from public.agent_settings where id = 1`;
    return { ...base, contacts: c.n, received: m.received, replied: m.replied, last_messages: last, last_errors: errors, model: s?.model ?? null };
  } catch (e) {
    return { ...base, ok: false, error: "As tabelas ainda não existem: rode a whatsapp-setup. (" + clean(e) + ")" };
  }
}

// Troca o modelo do agente depois de conferir no OpenRouter que ele existe.
async function setModel(sql: any, raw: unknown) {
  const model = String(raw ?? "").trim().replace(/^https?:\/\/openrouter\.ai\//, "").replace(/\/+$/, "");
  const base = { version: VERSION, model };
  if (!/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(model)) {
    return { ...base, ok: false, problem: "Mande o ID do modelo como aparece no OpenRouter, no formato empresa/modelo (ex.: " + DEFAULT_MODEL + ")." };
  }
  if (!sql) return { ...base, ok: false, problem: "A função não achou o banco (SUPABASE_DB_URL). Publique de novo a whatsapp-setup." };
  const m = await fetch("https://openrouter.ai/api/v1/models/" + model + "/endpoints").catch(() => null);
  const md = m?.ok ? await m.json().catch(() => ({})) : null;
  if (!m?.ok) {
    await m?.body?.cancel();
    return { ...base, ok: false, problem: "O OpenRouter não tem o modelo " + model + ". Copie o ID de novo em openrouter.ai/models (o texto abaixo do nome, no formato empresa/modelo)." };
  }
  const ep = md?.data?.endpoints?.[0];
  const perMillion = (v: unknown) => (typeof v === "string" || typeof v === "number") && !isNaN(Number(v))
    ? Math.round(Number(v) * 1e6 * 100) / 100 : undefined;
  try {
    const [s] = await sql`select model from public.agent_settings where id = 1`;
    if (!s) return { ...base, ok: false, problem: "As tabelas ainda não existem: rode a whatsapp-setup primeiro." };
    await sql`update public.agent_settings set model = ${model}, updated_at = now() where id = 1`;
    return {
      ...base,
      ok: true,
      previous: s.model,
      name: md?.data?.name,
      usd_per_million_input: perMillion(ep?.pricing?.prompt),
      usd_per_million_output: perMillion(ep?.pricing?.completion),
    };
  } catch (e) {
    return { ...base, ok: false, problem: "Não deu para gravar o modelo: " + clean(e) };
  }
}

async function setup(sql: any, input: any) {
  const report: any = { ok: false, version: VERSION, stage: "database", steps: [] };
  // Registra um passo. A dica (hint) só aparece quando o passo falha; a primeira dica vira o "problem".
  const step = (name: string, ok: boolean, extra: Record<string, unknown> = {}) => {
    const { hint, ...rest } = extra;
    const entry: Record<string, unknown> = { step: name, ok, ...rest };
    if (!ok && hint) {
      entry.hint = hint;
      if (!report.problem) report.problem = hint;
    }
    report.steps.push(entry);
    return ok;
  };

  // 1. Banco: tabelas e prompt
  const keysSaved = env("WHATSAPP_TOKEN") !== "";
  const company = String(input.company ?? "").trim().slice(0, 120);
  const prompt = String(input.prompt ?? "").trim().slice(0, 12000);
  if (!sql) {
    step("database", false, { hint: "A função não achou o banco (SUPABASE_DB_URL). Publique de novo a whatsapp-setup." });
    return report;
  }
  try {
    await sql.unsafe(SCHEMA);
    if (prompt && !keysSaved) {
      await sql`insert into public.agent_settings (id, system_prompt) values (1, ${prompt})
        on conflict (id) do update set system_prompt = excluded.system_prompt, updated_at = now()`;
      report.prompt = "saved";
    } else {
      const r = await sql`insert into public.agent_settings (id, system_prompt) values (1, ${defaultPrompt(company)})
        on conflict (id) do nothing returning id`;
      report.prompt = prompt
        ? "kept: as chaves já estão no cofre, então o prompt só muda pela tabela agent_settings no painel do Supabase"
        : r.length ? "default" : "kept";
    }
    step("database", true);
  } catch (e) {
    step("database", false, { error: clean(e), hint: "Não deu para criar as tabelas. Leia o erro e rode de novo." });
    return report;
  }

  // 2. As 3 chaves
  report.secrets = Object.fromEntries(REQUIRED.map((n) => [n, env(n) !== ""]));
  const missing = REQUIRED.filter((n) => !report.secrets[n]);
  if (missing.length) {
    report.stage = "waiting_for_keys";
    report.problem = "Faltam estas chaves no cofre do Supabase (Edge Functions > Secrets): " + missing.join(", ") + ".";
    return report;
  }
  report.stage = "meta";

  const token = env("WHATSAPP_TOKEN");
  const secret = env("META_APP_SECRET");
  const callback = env("SUPABASE_URL") + "/functions/v1/whatsapp-agent";
  report.webhook_url = callback;

  // 3. A whatsapp-agent está no ar e sem JWT? (o certo é 403: ela rodou e recusou a senha errada)
  try {
    const ping = await fetch(callback + "?hub.mode=subscribe&hub.verify_token=teste-errado&hub.challenge=1");
    await ping.body?.cancel();
    const hints: Record<number, string> = {
      401: "A whatsapp-agent está com 'Verify JWT' ligado: no Supabase, Edge Functions > whatsapp-agent > Settings, desligue e salve.",
      404: "A função whatsapp-agent não existe neste projeto: publique com esse nome exato.",
    };
    if (!step("agent_online", ping.status === 403, { http: ping.status, hint: hints[ping.status] ?? "A whatsapp-agent não respondeu como devia (HTTP " + ping.status + ")." })) return report;
  } catch (e) {
    step("agent_online", false, { error: clean(e), hint: "A whatsapp-agent não respondeu." });
    return report;
  }

  // 4. O token: de qual app, se está valendo e com quais permissões
  // O ID do app vem da skill (está na URL do painel). Se não vier, pergunta para a Meta de quem é o token.
  let appId = digits(input.app_id);
  if (!appId) {
    const app = await graph("GET", "/app", { access_token: token, fields: "id,name" });
    if (app.ok && app.data?.id) appId = String(app.data.id);
    else {
      const self = await graph("GET", "/debug_token", { input_token: token, access_token: token });
      if (self.ok && self.data?.data?.app_id) appId = String(self.data.data.app_id);
      else {
        step("token", false, { error: metaError(app.data), hint: "A Meta não aceitou o WHATSAPP_TOKEN. Gere de novo no usuário do sistema (validade Nunca) e cole por cima no cofre." });
        return report;
      }
    }
  }
  const appToken = appId + "|" + secret;
  const dbg = await graph("GET", "/debug_token", { input_token: token, access_token: appToken });
  const info = dbg.data?.data ?? {};
  if (!dbg.ok) {
    step("token", false, { error: metaError(dbg.data), hint: "A Chave Secreta (META_APP_SECRET) não é do app " + appId + ". Copie de novo em Configurações do app > Básico e cole por cima no cofre." });
    return report;
  }
  if (!info.is_valid) {
    step("token", false, { error: clean(info.error?.message ?? "token inválido"), hint: "O WHATSAPP_TOKEN venceu ou foi revogado. Gere outro no usuário do sistema (validade Nunca) e cole por cima." });
    return report;
  }
  if (String(info.app_id) !== appId) {
    step("token", false, { hint: "O WHATSAPP_TOKEN foi gerado para outro app (" + clean(info.application ?? info.app_id) + "). Gere de novo escolhendo o app " + appId + "." });
    return report;
  }
  const lacking = PERMISSIONS.filter((p) => !(info.scopes ?? []).includes(p));
  if (lacking.length) {
    step("token", false, { hint: "Faltam permissões no WHATSAPP_TOKEN: " + lacking.join(", ") + ". Gere de novo marcando whatsapp_business_messaging e whatsapp_business_management." });
    return report;
  }
  const expires = info.expires_at ? new Date(info.expires_at * 1000).toISOString().slice(0, 10) : "never";
  report.app = { id: appId, name: clean(info.application ?? "") };
  step("token", true, { type: info.type, expires, warning: expires === "never" ? undefined : "O token vence em " + expires + ". Gere outro com validade Nunca para o agente não parar." });

  // 5. A conta do WhatsApp (WABA) que o token enxerga
  let targets = [...new Set(
    (info.granular_scopes ?? []).filter((g: any) => PERMISSIONS.includes(g.scope)).flatMap((g: any) => g.target_ids ?? []).map(String),
  )] as string[];
  // Quando a permissão vale para "todos", a Meta não lista as contas no token: pergunta ao usuário do sistema.
  if (!targets.length && !digits(input.waba_id)) {
    const me = await graph("GET", "/me", { access_token: token, fields: "id" });
    if (me.ok && me.data?.id) {
      const assigned = await graph("GET", "/" + me.data.id + "/assigned_whatsapp_business_accounts", { access_token: token, fields: "id", limit: "50" });
      targets = (assigned.data?.data ?? []).map((w: any) => String(w.id));
    }
  }

  // Campos do número. A Meta já chamou "platform_type" de "host_platform": se um nome falhar, tenta o outro.
  const FIELD_SETS = [
    "id,display_phone_number,verified_name,status,platform_type,throughput,code_verification_status,name_status,quality_rating",
    "id,display_phone_number,verified_name,status,host_platform,throughput,code_verification_status,name_status,quality_rating",
    "id,display_phone_number,verified_name,code_verification_status",
  ];
  const fetchPhones = async (path: string, extra: Record<string, string> = {}) => {
    let last: any;
    for (const fields of FIELD_SETS) {
      last = await graph("GET", path, { access_token: token, fields: path.endsWith("/phone_numbers") ? fields : fields.replace("id,", ""), ...extra });
      if (last.ok || last.data?.error?.code !== 100) break;
    }
    return last;
  };
  const listPhones = async (waba: string) => {
    const r = await fetchPhones("/" + waba + "/phone_numbers", { limit: "50" });
    return { ok: r.ok, data: r.data, numbers: (r.data?.data ?? []) as any[] };
  };
  const platformOf = (n: any): string | undefined =>
    n.platform_type ?? n.host_platform ?? (n.throughput?.level === "NOT_APPLICABLE" ? "NOT_APPLICABLE" : undefined);
  const wanted = digits(input.phone);
  const matches = (n: any) =>
    (input.phone_number_id && String(n.id) === digits(input.phone_number_id)) ||
    (wanted.length >= 8 && (digits(n.display_phone_number).endsWith(wanted) || wanted.endsWith(digits(n.display_phone_number))));

  let wabaId = digits(input.waba_id);
  if (!wabaId && targets.length === 1) wabaId = targets[0];
  if (!wabaId && targets.length > 1) {
    for (const t of targets) {
      const l = await listPhones(t);
      if (l.numbers.some(matches)) {
        wabaId = t;
        break;
      }
    }
    if (!wabaId) {
      step("waba", false, { accounts: targets, hint: "O token enxerga " + targets.length + " contas do WhatsApp e nenhuma tem o número pedido. Rode de novo com \"phone\" (o número da Salvy) ou \"waba_id\" (o asset_id da URL do WhatsApp Manager)." });
      return report;
    }
  }
  if (!wabaId) {
    step("waba", false, { hint: "O token não enxerga nenhuma conta do WhatsApp. Rode de novo com \"waba_id\" (o asset_id da URL do WhatsApp Manager). Se continuar, em Usuários do sistema > Atribuir ativos, dê controle total da conta do WhatsApp (e da conta de mensagens, se aparecer) ao usuário do sistema e gere o token de novo." });
    return report;
  }
  const waba = await graph("GET", "/" + wabaId, { access_token: token, fields: "id,name" });
  if (!step("waba", waba.ok, { id: wabaId, name: waba.data?.name, error: waba.ok ? undefined : metaError(waba.data), hint: "O token não tem acesso à conta do WhatsApp " + wabaId + ". Em Usuários do sistema > Atribuir ativos, dê controle total dela ao usuário do sistema e gere o token de novo." })) return report;
  report.waba = { id: wabaId, name: waba.data?.name };

  // 6. O número
  const list = await listPhones(wabaId);
  if (!list.ok) {
    step("phone", false, { error: metaError(list.data), hint: "Não deu para listar os números da conta do WhatsApp." });
    return report;
  }
  let phone = list.numbers.find(matches);
  if (!phone && !wanted && !input.phone_number_id && list.numbers.length === 1) phone = list.numbers[0];
  if (!phone) {
    const existing = list.numbers.map((n) => n.display_phone_number).join(", ") || "nenhum";
    step("phone", false, { numbers: existing, hint: list.numbers.length ? "Não achei o número pedido na conta do WhatsApp. Números que existem nela: " + existing + "." : "A conta do WhatsApp ainda não tem número. Adicione o número da Salvy no WhatsApp Manager > Números de telefone e confirme com o código do SMS (aula 1)." });
    return report;
  }
  const describe = (n: any) => ({
    id: String(n.id),
    number: n.display_phone_number,
    name: n.verified_name,
    status: n.status,
    platform: platformOf(n),
    verification: n.code_verification_status,
    name_status: n.name_status,
    quality: n.quality_rating,
  });
  report.phone = describe(phone);
  const blocked = ["BANNED", "RESTRICTED", "FLAGGED", "DELETED", "MIGRATED"].includes(phone.status);
  if (!step("phone", !blocked, { hint: "A Meta marcou o número como " + phone.status + ". Abra o WhatsApp Manager > Números de telefone para ver o motivo." })) return report;

  // 7. Ativa o número na Cloud API. Adicionar pelo painel não ativa: precisa do /register.
  const platform = platformOf(phone);
  if (platform === "CLOUD_API") {
    step("register", true, { note: "o número já estava ativo" });
  } else if (platform === "ON_PREMISE") {
    step("register", false, { hint: "O número está ligado em outra plataforma (On-Premises). Ele precisa sair de lá antes de entrar neste app." });
    return report;
  } else {
    if (phone.code_verification_status && phone.code_verification_status !== "VERIFIED") {
      step("register", false, { verification: phone.code_verification_status, hint: "O número ainda não foi confirmado com o código do SMS. No WhatsApp Manager > Números de telefone, abra o número e confirme com o código do SMS (o código chega na Salvy)." });
      return report;
    }
    const pin = await twoStepPin();
    // Só troca o PIN de duas etapas quando a skill manda, depois do sim do aluno.
    if (input.reset_pin === true) {
      const reset = await graph("POST", "/" + phone.id, { access_token: token, pin });
      if (!step("reset_pin", reset.ok, { error: reset.ok ? undefined : metaError(reset.data), hint: "A Meta não trocou o PIN de duas etapas. No WhatsApp Manager > Números de telefone > o número > Verificação em duas etapas, desative e rode de novo." })) return report;
    }
    const reg = await graph("POST", "/" + phone.id + "/register", { access_token: token, messaging_product: "whatsapp", pin });
    const code = reg.data?.error?.code;
    const hints: Record<number, string> = {
      133005: "O número já tem um PIN de duas etapas diferente. Com o sim do aluno, rode de novo com \"reset_pin\": true (a setup troca o PIN por um novo) ou desative a verificação em duas etapas no WhatsApp Manager.",
      133006: "O número ainda não foi confirmado com o código do SMS. Termine de adicionar o número no app da Meta.",
      133008: "Muitas tentativas de PIN. Espere algumas horas e rode de novo.",
      133009: "Tentativas de PIN rápidas demais. Espere alguns minutos e rode de novo.",
      133015: "O número acabou de ser apagado de outra conta. Espere 5 minutos e rode de novo.",
      133016: "O número atingiu o limite de ativações (10 em 72 horas). Espere 72 horas e rode de novo.",
    };
    const nameHint = ["EXPIRED", "NONE"].includes(phone.name_status)
      ? "O nome de exibição do número venceu ou não existe (" + phone.name_status + "). No WhatsApp Manager, edite o nome de exibição e rode de novo."
      : "A Meta não ativou o número. Leia o erro.";
    if (!step("register", reg.ok, {
      error: reg.ok ? undefined : metaError(reg.data),
      note: reg.ok ? "número ativado; o PIN de duas etapas foi criado automaticamente. Para levar o número para outro lugar no futuro, desative a verificação em duas etapas no WhatsApp Manager." : undefined,
      hint: hints[code] ?? nameHint,
    })) return report;
    const again = await fetchPhones("/" + phone.id);
    if (again.ok) report.phone = describe({ ...phone, ...again.data, id: phone.id });
  }

  // 8. Cadastra o webhook no app. Antes de salvar, a Meta chama a whatsapp-agent para conferir a senha.
  const sub = await graph("POST", "/" + appId + "/subscriptions", {
    object: "whatsapp_business_account",
    callback_url: callback,
    verify_token: await verifyToken(),
    fields: "messages",
    access_token: appToken,
  });
  const subHint = sub.data?.error?.code === 2200 || /callback|verif/i.test(String(sub.data?.error?.message ?? ""))
    ? "A Meta chamou a whatsapp-agent e a senha não bateu. Publique as duas funções de novo (a mesma versão) e confira que o META_APP_SECRET é deste app."
    : "A Meta não aceitou o webhook. Leia o erro.";
  if (!step("webhook", sub.ok && sub.data?.success === true, { error: sub.ok ? undefined : metaError(sub.data), hint: subHint })) return report;

  // 9. Liga a conta do WhatsApp no app (o "Assinar webhooks" do painel)
  const link = await graph("POST", "/" + wabaId + "/subscribed_apps", { access_token: token });
  if (!step("subscribe_waba", link.ok && link.data?.success === true, { error: link.ok ? undefined : metaError(link.data), hint: "A Meta não ligou a conta do WhatsApp no app. Confira se o usuário do sistema tem controle total da conta do WhatsApp (Atribuir ativos)." })) return report;

  // 10. Confere o que ficou gravado na Meta
  const check = await graph("GET", "/" + appId + "/subscriptions", { access_token: appToken });
  const wa = (check.data?.data ?? []).find((s: any) => s.object === "whatsapp_business_account");
  const subFields = (wa?.fields ?? []).map((f: any) => f.name);
  const apps = await graph("GET", "/" + wabaId + "/subscribed_apps", { access_token: token });
  const appsData = (apps.data?.data ?? []).map((a: any) => a?.whatsapp_business_api_data ?? {});
  const linked = appsData.some((d: any) => String(d.id) === appId);
  // Outro app ligado na mesma conta também recebe cada mensagem: se ele tiver um agente no ar, o cliente recebe duas respostas.
  const others = appsData
    .filter((d: any) => d.id && String(d.id) !== appId)
    .map((d: any) => clean(d.name ? d.name + " (" + d.id + ")" : String(d.id)));
  report.meta_confirms = { callback_url: wa?.callback_url ?? null, active: wa?.active ?? false, fields: subFields, account_linked: linked, other_apps: others };
  step("confirm", wa?.active === true && wa?.callback_url === callback && subFields.includes("messages") && linked, {
    hint: "A Meta não confirmou o cadastro. Rode a whatsapp-setup de novo.",
    warning: others.length
      ? "A conta do WhatsApp também está ligada em: " + others.join(", ") + ". Esse app recebe as mesmas mensagens: se ele tiver outro agente no ar, o cliente recebe duas respostas."
      : undefined,
  });

  // 11. OpenRouter: a chave vale e o modelo existe?
  let model = DEFAULT_MODEL;
  try {
    const [s] = await sql`select model from public.agent_settings where id = 1`;
    if (s?.model) model = s.model;
  } catch (_) {
    // segue com o padrão
  }
  try {
    const k = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: "Bearer " + env("OPENROUTER_API_KEY") } });
    const kd = await k.json().catch(() => ({}));
    if (k.status === 401 || k.status === 403) {
      step("openrouter", false, { hint: "O OpenRouter não aceitou a OPENROUTER_API_KEY. Crie outra chave em openrouter.ai/settings/keys e cole por cima no cofre." });
    } else {
      // Sem crédito, o modelo pago devolve 402. Confere a conta (is_free_tier = nunca comprou crédito),
      // o limite da chave e o saldo, quando o OpenRouter informa.
      const paidModel = !model.endsWith(":free");
      const free = kd?.data?.is_free_tier === true;
      const keyLimitOver = typeof kd?.data?.limit_remaining === "number" && kd.data.limit_remaining <= 0;
      let balance: number | null = null;
      const c = await fetch("https://openrouter.ai/api/v1/credits", { headers: { Authorization: "Bearer " + env("OPENROUTER_API_KEY") } }).catch(() => null);
      if (c?.ok) {
        const cd = await c.json().catch(() => ({}));
        if (typeof cd?.data?.total_credits === "number") balance = cd.data.total_credits - (cd.data.total_usage ?? 0);
      } else await c?.body?.cancel();
      const noMoney = paidModel && (free || keyLimitOver || (balance !== null && balance <= 0));
      step("openrouter", k.ok && !noMoney, {
        http: k.status,
        free_tier: free,
        balance_usd: balance === null ? undefined : Math.round(balance * 100) / 100,
        hint: noMoney
          ? (keyLimitOver
            ? "A chave do OpenRouter chegou no limite de gasto dela. Aumente o limite da chave ou crie outra sem limite."
            : "A conta do OpenRouter está sem crédito. Em openrouter.ai/settings/credits, coloque crédito (US$ 5 já dá para milhares de respostas).")
          : "O OpenRouter não respondeu como devia (HTTP " + k.status + ").",
      });
    }
    const m = await fetch("https://openrouter.ai/api/v1/models/" + model + "/endpoints");
    await m.body?.cancel();
    step("model", m.ok, { model, hint: "O modelo " + model + " não existe no OpenRouter. Troque na coluna model da tabela agent_settings." });
  } catch (e) {
    step("openrouter", false, { error: clean(e), hint: "Não deu para falar com o OpenRouter agora. Rode de novo em instantes." });
  }

  report.ok = report.steps.every((s: any) => s.ok);
  report.stage = report.ok ? "done" : "meta";
  return report;
}
