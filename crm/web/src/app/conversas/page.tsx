"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bot, BotOff, Hand, Loader2, Paperclip, Search, Send, X, StickyNote, ArrowRightLeft, Tag, CircleCheck, Mail, Phone, Sparkles,
} from "lucide-react";
import { MEDIA_BUCKET, supabase } from "@/lib/supabase";
import { useCrm } from "@/lib/store";
import type { Contact, ContactEvent, Message } from "@/lib/types";
import { dayLabel, displayName, formatPhone, timeAgo } from "@/lib/format";
import { Avatar, Pill } from "@/components/ui";
import MessageBubble from "@/components/MessageBubble";

type Filter = "all" | "unread" | "human" | "paused";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "unread", label: "Não lidas" },
  { key: "human", label: "Pediram humano" },
  { key: "paused", label: "IA pausada" },
];

export default function Conversas() {
  const { contacts } = useCrm();
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("c");
    if (c) setSelected(c);
  }, []);
  useEffect(() => {
    if (!selected && contacts.length) setSelected(contacts[0].contact_id);
  }, [contacts, selected]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return contacts.filter((c) => {
      if (filter === "unread" && !c.unread_count) return false;
      if (filter === "human" && !c.needs_human) return false;
      if (filter === "paused" && !c.ai_paused) return false;
      if (!t) return true;
      return [c.name, c.phone, c.email, c.last_message_preview].some((v) => v?.toLowerCase().includes(t));
    });
  }, [contacts, filter, q]);

  const contact = contacts.find((c) => c.contact_id === selected) ?? null;

  return (
    <div className="flex h-full">
      <section className="flex w-[330px] shrink-0 flex-col border-r border-line bg-white">
        <div className="px-5 pb-3 pt-6">
          <h1 className="text-[22px] font-semibold tracking-[-0.03em]">Conversas</h1>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-shell px-3 py-2.5 text-sm">
            <Search className="size-4 text-mute" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar conversa" className="w-full bg-transparent outline-none" />
          </div>
          <div className="mt-3 flex gap-1 overflow-x-auto">
            {FILTERS.map((f) => (
              <button key={f.key} onClick={() => setFilter(f.key)}
                className={`relative whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12px] font-medium ${filter === f.key ? "text-white" : "text-ink-2 hover:bg-shell"}`}>
                {filter === f.key && <motion.span layoutId="filter-pill" className="absolute inset-0 rounded-lg bg-ink" />}
                <span className="relative">{f.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-2 pb-3">
          {list.length === 0 && <p className="px-4 py-10 text-center text-sm text-mute">Nenhuma conversa aqui.</p>}
          {list.map((c, i) => (
            <motion.button
              key={c.contact_id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i, 12) * 0.025 }}
              onClick={() => setSelected(c.contact_id)}
              className={`flex w-full items-start gap-3 rounded-2xl px-3 py-3 text-left ${selected === c.contact_id ? "bg-shell" : "hover:bg-shell/60"}`}
            >
              <div className="relative">
                <Avatar name={displayName(c)} size={42} />
                {c.needs_human && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-rose" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[14px] font-semibold">{displayName(c)}</span>
                  <span className="shrink-0 text-[11px] text-mute">{timeAgo(c.last_message_at)}</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] text-mute">
                    {c.last_message_direction === "out" && <span className="text-ink-2">Você: </span>}
                    {c.last_message_preview ?? "Sem mensagens"}
                  </span>
                  {c.unread_count > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-lime px-1 text-[11px] font-bold">{c.unread_count}</span>
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <StageDot stage={c.stage} />
                  {c.ai_paused && <span className="flex items-center gap-1 rounded-md bg-down-bg px-1.5 py-0.5 text-[10px] font-medium text-down"><BotOff className="size-3" /> IA pausada</span>}
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {contact ? <Thread key={contact.contact_id} contact={contact} /> : (
        <div className="chat-bg grid flex-1 place-items-center text-sm text-mute">Escolha uma conversa.</div>
      )}
    </div>
  );
}

function StageDot({ stage }: { stage: string }) {
  const { stageOf } = useCrm();
  const s = stageOf(stage);
  if (!s) return null;
  return (
    <span className="flex items-center gap-1 rounded-md bg-shell px-1.5 py-0.5 text-[10px] font-medium text-ink-2">
      <span className="size-1.5 rounded-full" style={{ background: s.color }} /> {s.name}
    </span>
  );
}

function Thread({ contact }: { contact: Contact }) {
  const { patchContact } = useCrm();
  const [messages, setMessages] = useState<Message[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [showPanel, setShowPanel] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const signMissing = useCallback(async (rows: Message[]) => {
    const paths = rows.map((m) => m.media_path).filter((p): p is string => !!p);
    if (!paths.length) return;
    const { data } = await supabase().storage.from(MEDIA_BUCKET).createSignedUrls(paths, 3600);
    if (data) setUrls((u) => ({ ...u, ...Object.fromEntries(data.filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string])) }));
  }, []);

  useEffect(() => {
    const sb = supabase();
    let alive = true;
    (async () => {
      const { data } = await sb.from("messages").select("*").eq("contact_id", contact.contact_id).order("id", { ascending: false }).limit(300);
      if (!alive) return;
      const rows = ((data as Message[]) ?? []).reverse();
      setMessages(rows);
      setLoading(false);
      signMissing(rows);
    })();
    if (contact.unread_count) patchContact(contact.contact_id, { unread_count: 0 });

    const ch = sb
      .channel("thread-" + contact.contact_id)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `contact_id=eq.${contact.contact_id}` }, (p) => {
        const row = p.new as Message;
        setMessages((prev) => {
          const i = prev.findIndex((m) => m.id === row.id);
          if (i >= 0) { const next = prev.slice(); next[i] = row; return next; }
          return [...prev, row];
        });
        if (row.media_path) signMissing([row]);
        if (row.direction === "in") patchContact(contact.contact_id, { unread_count: 0 });
      })
      .subscribe();
    return () => { alive = false; sb.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact.contact_id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);

  const lastIn = [...messages].reverse().find((m) => m.direction === "in");
  const windowOpen = lastIn ? Date.now() - new Date(lastIn.created_at).getTime() < 24 * 3600 * 1000 : false;

  async function send() {
    if (sending || (!text.trim() && !file)) return;
    setSending(true);
    setError("");
    try {
      let media_path: string | undefined;
      if (file) {
        const safe = file.name.replace(/[^A-Za-z0-9._-]/g, "_");
        media_path = `outbound/${contact.contact_id.replace(/[^A-Za-z0-9._-]/g, "_")}/${Date.now()}-${safe}`;
        const up = await supabase().storage.from(MEDIA_BUCKET).upload(media_path, file, { contentType: file.type || undefined });
        if (up.error) throw new Error(up.error.message);
      }
      const { data, error } = await supabase().functions.invoke("crm-send", {
        body: { contact_id: contact.contact_id, text, media_path, mime: file?.type, file_name: file?.name },
      });
      if (error) {
        const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(body?.error ?? error.message);
      }
      if (!data?.ok) throw new Error(data?.error ?? "Falha ao enviar");
      setText("");
      setFile(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const groups: { day: string; items: Message[] }[] = [];
  for (const m of messages) {
    const d = dayLabel(m.created_at);
    if (groups[groups.length - 1]?.day !== d) groups.push({ day: d, items: [] });
    groups[groups.length - 1].items.push(m);
  }

  return (
    <>
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-white px-6 py-3.5">
          <button onClick={() => setShowPanel((v) => !v)} className="flex min-w-0 items-center gap-3 text-left">
            <Avatar name={displayName(contact)} size={40} />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold">{displayName(contact)}</div>
              <div className="text-[12px] text-mute">{formatPhone(contact.phone)}{contact.is_test ? " · teste" : ""}</div>
            </div>
          </button>
          <div className="flex items-center gap-2">
            {contact.needs_human && (
              <button onClick={() => patchContact(contact.contact_id, { needs_human: false })}
                className="flex items-center gap-1.5 rounded-xl bg-down-bg px-3 py-2 text-[12px] font-medium text-down">
                <Hand className="size-3.5" /> Pediu humano · marcar resolvido
              </button>
            )}
            <button
              onClick={() => patchContact(contact.contact_id, { ai_paused: !contact.ai_paused, ...(contact.ai_paused ? { needs_human: false } : {}) })}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-medium ${contact.ai_paused ? "bg-ink text-white" : "border border-line bg-white text-ink"}`}
            >
              {contact.ai_paused ? <><Bot className="size-3.5 text-lime" /> Devolver para a IA</> : <><BotOff className="size-3.5" /> Assumir conversa</>}
            </button>
          </div>
        </header>

        <div className="chat-bg scroll-thin flex-1 overflow-y-auto px-6 py-5">
          {loading ? <div className="grid h-full place-items-center"><Loader2 className="size-5 animate-spin text-mute" /></div> : (
            <div className="mx-auto flex max-w-3xl flex-col gap-2.5">
              {groups.map((g) => (
                <div key={g.day} className="flex flex-col gap-2.5">
                  <div className="my-2 flex justify-center"><span className="rounded-full bg-white px-3 py-1 text-[11px] text-mute shadow-sm">{g.day}</span></div>
                  {g.items.map((m) => (
                    <motion.div key={m.id} initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
                      <MessageBubble m={m} url={m.media_path ? urls[m.media_path] : undefined} />
                    </motion.div>
                  ))}
                </div>
              ))}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <footer className="border-t border-line bg-white px-6 py-4">
          {!windowOpen && (
            <p className="mb-2 rounded-lg bg-shell px-3 py-2 text-[12px] text-ink-2">
              A janela de 24 horas fechou. A Meta só libera resposta livre depois que o cliente escrever de novo.
            </p>
          )}
          {!contact.ai_paused && windowOpen && (
            <p className="mb-2 text-[12px] text-mute">Ao enviar, você assume a conversa e a IA para de responder este contato.</p>
          )}
          <AnimatePresence>
            {file && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mb-2 flex w-fit items-center gap-2 rounded-lg bg-shell px-3 py-1.5 text-[12px]">
                <Paperclip className="size-3.5" /> {file.name}
                <button onClick={() => setFile(null)}><X className="size-3.5" /></button>
              </motion.div>
            )}
          </AnimatePresence>
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-shell p-2">
            <input ref={fileRef} type="file" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              accept="image/jpeg,image/png,video/mp4,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" />
            <button onClick={() => fileRef.current?.click()} className="grid size-10 place-items-center rounded-xl text-ink-2 hover:bg-white" title="Anexar">
              <Paperclip className="size-4" />
            </button>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              rows={1}
              placeholder={windowOpen ? "Escreva uma resposta" : "Janela de 24 h fechada"}
              disabled={!windowOpen}
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-1 py-2.5 text-[14px] outline-none"
            />
            <button onClick={send} disabled={sending || !windowOpen || (!text.trim() && !file)}
              className="grid size-10 place-items-center rounded-xl bg-ink text-white disabled:opacity-40">
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </button>
          </div>
          {error && <p className="mt-2 text-[12px] text-rose">{error}</p>}
        </footer>
      </section>

      <AnimatePresence initial={false}>
        {showPanel && <ContactPanel contact={contact} />}
      </AnimatePresence>
    </>
  );
}

function ContactPanel({ contact }: { contact: Contact }) {
  const { stages, patchContact, session } = useCrm();
  const [events, setEvents] = useState<ContactEvent[]>([]);
  const [note, setNote] = useState("");
  const [notes, setNotes] = useState(contact.notes ?? "");
  const [tag, setTag] = useState("");

  useEffect(() => {
    const sb = supabase();
    sb.from("contact_events").select("*").eq("contact_id", contact.contact_id).order("id", { ascending: false }).limit(50)
      .then(({ data }) => setEvents((data as ContactEvent[]) ?? []));
    const ch = sb.channel("events-" + contact.contact_id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "contact_events", filter: `contact_id=eq.${contact.contact_id}` },
        (p) => setEvents((prev) => [p.new as ContactEvent, ...prev]))
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [contact.contact_id]);

  async function addNote() {
    const t = note.trim();
    if (!t) return;
    setNote("");
    await supabase().from("contact_events").insert({ contact_id: contact.contact_id, kind: "note", detail: t, actor: "human", actor_id: session?.user.id });
  }

  const stageName = (k: string | null) => stages.find((s) => s.key === k)?.name ?? k;

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 330, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      className="scroll-thin shrink-0 overflow-y-auto overflow-x-hidden border-l border-line bg-white"
    >
      <div className="w-[330px] p-5">
        <div className="flex flex-col items-center text-center">
          <Avatar name={displayName(contact)} size={64} />
          <div className="mt-3 text-[16px] font-semibold">{displayName(contact)}</div>
          <div className="mt-1 flex flex-col items-center gap-0.5 text-[12px] text-mute">
            {contact.phone && <span className="flex items-center gap-1"><Phone className="size-3" /> {formatPhone(contact.phone)}</span>}
            {contact.email && <span className="flex items-center gap-1"><Mail className="size-3" /> {contact.email}</span>}
          </div>
        </div>

        <Section title="Estágio">
          <div className="grid grid-cols-2 gap-1.5">
            {stages.map((s) => (
              <button key={s.key} onClick={() => patchContact(contact.contact_id, { stage: s.key, stage_reason: "Movido pela equipe no CRM" })}
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[12px] ${contact.stage === s.key ? "border-ink bg-ink text-white" : "border-line hover:bg-shell"}`}>
                <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} /> <span className="truncate">{s.name}</span>
              </button>
            ))}
          </div>
        </Section>

        {contact.summary && (
          <Section title="Resumo da IA" icon={<Sparkles className="size-3.5 text-leaf-2" />}>
            <p className="rounded-xl bg-lime-soft/60 p-3 text-[13px] leading-relaxed">{contact.summary}</p>
          </Section>
        )}

        <Section title="Etiquetas" icon={<Tag className="size-3.5" />}>
          <div className="flex flex-wrap gap-1.5">
            {(contact.tags ?? []).map((t) => (
              <button key={t} onClick={() => patchContact(contact.contact_id, { tags: contact.tags.filter((x) => x !== t) })}
                className="group flex items-center gap-1 rounded-full bg-shell px-2.5 py-1 text-[12px]">
                {t} <X className="size-3 opacity-0 group-hover:opacity-60" />
              </button>
            ))}
            <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="+ etiqueta"
              onKeyDown={(e) => {
                if (e.key === "Enter" && tag.trim()) {
                  patchContact(contact.contact_id, { tags: Array.from(new Set([...(contact.tags ?? []), tag.trim().toLowerCase()])) });
                  setTag("");
                }
              }}
              className="w-24 rounded-full border border-dashed border-line px-2.5 py-1 text-[12px] outline-none" />
          </div>
        </Section>

        <Section title="Anotações fixas" icon={<StickyNote className="size-3.5" />}>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (contact.notes ?? "") && patchContact(contact.contact_id, { notes })}
            rows={3} placeholder="Algo que a equipe sempre precisa saber deste contato"
            className="w-full resize-none rounded-xl border border-line bg-shell p-3 text-[13px] outline-none focus:border-ink" />
        </Section>

        <Section title="Linha do tempo">
          <div className="mb-3 flex gap-1.5">
            <input value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addNote()}
              placeholder="Adicionar nota" className="flex-1 rounded-lg border border-line px-2.5 py-1.5 text-[12px] outline-none focus:border-ink" />
            <button onClick={addNote} className="rounded-lg bg-ink px-2.5 text-[12px] text-white">Salvar</button>
          </div>
          <ol className="relative space-y-3 border-l border-line pl-4">
            {events.map((e) => (
              <li key={e.id} className="relative text-[12.5px]">
                <span className={`absolute -left-[21px] top-1 grid size-2.5 place-items-center rounded-full ${e.actor === "ai" ? "bg-leaf" : "bg-ink"}`} />
                <div className="flex items-center gap-1.5 text-[11px] text-mute">
                  {e.actor === "ai" ? <Bot className="size-3" /> : <CircleCheck className="size-3" />}
                  {e.actor === "ai" ? "IA" : e.actor === "human" ? "Equipe" : "Sistema"} · {timeAgo(e.created_at)}
                </div>
                <div className="mt-0.5">
                  {e.kind === "stage" && <span className="flex flex-wrap items-center gap-1"><ArrowRightLeft className="size-3" /> {stageName(e.from_stage)} → <b>{stageName(e.to_stage)}</b></span>}
                  {e.kind === "handoff" && <b className="text-rose">Pediu atendimento humano</b>}
                  {e.kind === "ai_paused" && <span>IA pausada</span>}
                  {e.kind === "ai_resumed" && <span>IA reativada</span>}
                  {e.kind === "update" && <span>Atualizou {e.detail}</span>}
                  {e.kind !== "update" && e.detail && <p className="mt-0.5 text-ink-2">{e.detail}</p>}
                </div>
              </li>
            ))}
            {events.length === 0 && <li className="text-[12px] text-mute">Sem eventos ainda.</li>}
          </ol>
        </Section>

        <div className="mt-6 flex flex-wrap gap-1.5">
          <Pill>Desde {new Date(contact.created_at).toLocaleDateString("pt-BR")}</Pill>
          {contact.is_test && <Pill color="#D9E322">Teste</Pill>}
        </div>
      </div>
    </motion.aside>
  );
}

function Section({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mt-6">
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{icon}{title}</p>
      {children}
    </div>
  );
}
