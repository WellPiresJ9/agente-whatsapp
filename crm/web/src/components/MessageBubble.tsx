"use client";

import { Bot, Check, CheckCheck, Clock, FileText, MapPin, User, UserRound, AlertCircle, Download } from "lucide-react";
import type { Message } from "@/lib/types";
import { bytes, clock } from "@/lib/format";

export default function MessageBubble({ m, url }: { m: Message; url?: string }) {
  const out = m.direction === "out";
  const who = m.sender === "human" ? "Equipe" : m.sender === "ai" ? "IA" : null;
  const tools = (m.meta as { tools?: { name: string; args: Record<string, unknown> }[] } | null)?.tools;

  return (
    <div className={`flex ${out ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[72%] ${out ? "items-end" : "items-start"} flex flex-col gap-1`}>
        {who && (
          <span className="flex items-center gap-1 px-1 text-[11px] text-mute">
            {m.sender === "ai" ? <Bot className="size-3" /> : <UserRound className="size-3" />} {who}
          </span>
        )}
        <div
          className={`rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.04)] ${
            out
              ? m.sender === "human" ? "rounded-br-md bg-ink text-white" : "rounded-br-md bg-lime-soft text-ink"
              : "rounded-bl-md bg-white text-ink"
          }`}
        >
          <Media m={m} url={url} out={out} />
          {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
          <div className={`mt-1 flex items-center justify-end gap-1 text-[10.5px] ${out && m.sender === "human" ? "text-white/60" : "text-mute"}`}>
            {clock(m.created_at)}
            {out && <Status s={m.status} />}
          </div>
        </div>
        {m.error && (
          <span className="flex items-center gap-1 px-1 text-[11px] text-rose"><AlertCircle className="size-3" /> {m.error}</span>
        )}
        {tools && tools.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1">
            {tools.map((t, i) => (
              <span key={i} className="rounded-md border border-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink-2" title={JSON.stringify(t.args)}>
                ⚙ {t.name}{t.name === "mover_estagio" && t.args?.estagio ? ` → ${String(t.args.estagio)}` : ""}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Status({ s }: { s: string | null }) {
  if (s === "read") return <CheckCheck className="size-3.5 text-sky-500" />;
  if (s === "delivered") return <CheckCheck className="size-3.5" />;
  if (s === "sent") return <Check className="size-3.5" />;
  if (s === "failed") return <AlertCircle className="size-3.5 text-rose" />;
  return <Clock className="size-3" />;
}

function Media({ m, url, out }: { m: Message; url?: string; out: boolean }) {
  const meta = (m.meta ?? {}) as Record<string, unknown>;
  if (m.type === "image" || m.type === "sticker") {
    return (
      <div className="mb-1.5">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={m.media_name ?? "imagem"} className={`rounded-xl object-cover ${m.type === "sticker" ? "max-h-36" : "max-h-72"}`} />
          </a>
        ) : <Placeholder label={m.type === "sticker" ? "Figurinha" : "Imagem"} />}
        {m.transcript && <Transcript text={m.transcript} label="Descrição da IA" out={out} />}
      </div>
    );
  }
  if (m.type === "audio") {
    return (
      <div className="mb-1.5 min-w-[260px]">
        {url ? <audio controls src={url} className="h-10 w-full" /> : <Placeholder label="Áudio" />}
        {m.transcript && <Transcript text={m.transcript} label="Transcrição" out={out} />}
      </div>
    );
  }
  if (m.type === "video") {
    return (
      <div className="mb-1.5">
        {url ? <video controls src={url} className="max-h-72 rounded-xl" /> : <Placeholder label="Vídeo" />}
      </div>
    );
  }
  if (m.type === "document") {
    return (
      <div className="mb-1.5 min-w-[240px]">
        <a href={url} target="_blank" rel="noreferrer" className={`flex items-center gap-3 rounded-xl p-2.5 ${out ? "bg-black/5" : "bg-shell"}`}>
          <span className="grid size-9 place-items-center rounded-lg bg-white text-ink"><FileText className="size-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{m.media_name ?? "Documento"}</span>
            <span className="block text-[11px] opacity-60">{[m.media_mime?.split("/")[1]?.toUpperCase(), bytes(m.media_size)].filter(Boolean).join(" · ")}</span>
          </span>
          {url && <Download className="size-4 opacity-60" />}
        </a>
        {m.transcript && <Transcript text={m.transcript} label="Resumo da IA" out={out} />}
      </div>
    );
  }
  if (m.type === "location" && typeof meta.latitude === "number") {
    const href = `https://www.google.com/maps?q=${meta.latitude},${meta.longitude}`;
    return (
      <a href={href} target="_blank" rel="noreferrer" className="mb-1.5 flex items-center gap-2 rounded-xl bg-shell p-2.5 text-[13px]">
        <MapPin className="size-4 text-forest" /> Abrir no mapa
      </a>
    );
  }
  if (m.type === "contacts") {
    const list = (meta.contacts as { name: string; phones: string[] }[]) ?? [];
    return (
      <div className="mb-1.5 space-y-1">
        {list.map((c, i) => (
          <div key={i} className="flex items-center gap-2 rounded-xl bg-shell p-2.5 text-[13px]"><User className="size-4" /> {c.name} · {c.phones.join(", ")}</div>
        ))}
      </div>
    );
  }
  return null;
}

function Placeholder({ label }: { label: string }) {
  return <div className="grid h-24 w-56 place-items-center rounded-xl bg-shell text-[12px] text-mute">{label} (carregando)</div>;
}

function Transcript({ text, label, out }: { text: string; label: string; out: boolean }) {
  return (
    <div className={`mt-2 rounded-xl border-l-2 border-leaf px-2.5 py-1.5 text-[12.5px] ${out ? "bg-black/5" : "bg-shell"}`}>
      <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-leaf-2">{label}</span>
      <span className="whitespace-pre-wrap">{text}</span>
    </div>
  );
}
