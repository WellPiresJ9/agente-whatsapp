"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Bot, BotOff, Search } from "lucide-react";
import { useCrm } from "@/lib/store";
import { displayName, formatPhone, timeAgo } from "@/lib/format";
import { Avatar, PageHeader } from "@/components/ui";

export default function Contatos() {
  const { contacts, stages, stageOf } = useCrm();
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("all");

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return contacts.filter((c) => (stage === "all" || c.stage === stage) &&
      (!t || [c.name, c.phone, c.email, ...(c.tags ?? [])].some((v) => v?.toLowerCase().includes(t))));
  }, [contacts, q, stage]);

  return (
    <div className="scroll-thin h-full overflow-y-auto pb-8">
      <PageHeader title="Contatos">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-sm">
          <Search className="size-4 text-mute" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, telefone, e-mail ou etiqueta" className="w-56 outline-none" />
        </div>
        <select value={stage} onChange={(e) => setStage(e.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none">
          <option value="all">Todos os estágios</option>
          {stages.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
        </select>
      </PageHeader>
      <div className="px-7">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="card overflow-hidden">
          <table className="w-full text-left text-[13.5px]">
            <thead className="border-b border-line bg-shell text-[11.5px] uppercase tracking-[0.06em] text-mute">
              <tr>
                <th className="px-5 py-3 font-medium">Contato</th>
                <th className="px-4 py-3 font-medium">Estágio</th>
                <th className="px-4 py-3 font-medium">Etiquetas</th>
                <th className="px-4 py-3 font-medium">Atendimento</th>
                <th className="px-4 py-3 font-medium">Última mensagem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c, i) => {
                const s = stageOf(c.stage);
                return (
                  <motion.tr key={c.contact_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 20) * 0.02 }} className="hover:bg-shell/60">
                    <td className="px-5 py-3">
                      <Link href={`/conversas?c=${encodeURIComponent(c.contact_id)}`} className="flex items-center gap-3">
                        <Avatar name={displayName(c)} size={34} />
                        <span>
                          <span className="block font-semibold">{displayName(c)}</span>
                          <span className="block text-[12px] text-mute">{[formatPhone(c.phone), c.email].filter(Boolean).join(" · ")}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {s && <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12px]"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.name}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">{(c.tags ?? []).map((t) => <span key={t} className="rounded-md bg-shell px-1.5 py-0.5 text-[11.5px]">{t}</span>)}</div>
                    </td>
                    <td className="px-4 py-3">
                      {c.ai_paused ? <span className="inline-flex items-center gap-1 text-[12px] text-ink-2"><BotOff className="size-3.5" /> Equipe</span>
                        : <span className="inline-flex items-center gap-1 text-[12px] text-up"><Bot className="size-3.5" /> IA</span>}
                    </td>
                    <td className="max-w-[280px] px-4 py-3">
                      <span className="block truncate text-ink-2">{c.last_message_preview}</span>
                      <span className="text-[11.5px] text-mute">{timeAgo(c.last_message_at)}</span>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="py-12 text-center text-sm text-mute">Nenhum contato encontrado.</p>}
        </motion.div>
      </div>
    </div>
  );
}
