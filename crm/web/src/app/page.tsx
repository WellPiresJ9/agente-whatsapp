"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, CalendarDays, Download, SlidersHorizontal, ChevronDown } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCrm } from "@/lib/store";
import { pct } from "@/lib/format";
import { AreaChart, Donut, Gauge } from "@/components/charts";
import { CardTitle, CountUp, Delta, PageHeader, cardIn } from "@/components/ui";

type Row = { created_at: string; direction: "in" | "out"; sender: string | null; type: string; contact_id: string };
const DAY = 86400000;
const RANGES = { 7: "Últimos 7 dias", 30: "Últimos 30 dias", 90: "Últimos 90 dias" } as const;

export default function Overview() {
  const { contacts, stages } = useCrm();
  const [rows, setRows] = useState<Row[]>([]);
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const [open, setOpen] = useState(false);
  const [stageFilter, setStageFilter] = useState<"all" | "ai">("all");

  useEffect(() => {
    const since = new Date(Date.now() - 2 * range * DAY).toISOString();
    supabase()
      .from("messages")
      .select("created_at, direction, sender, type, contact_id")
      .gte("created_at", since)
      .order("created_at")
      .limit(20000)
      .then(({ data }) => setRows((data as Row[]) ?? []));
  }, [range]);

  const m = useMemo(() => {
    const now = Date.now();
    const cut = now - range * DAY;
    const prevCut = now - 2 * range * DAY;
    const cur = rows.filter((r) => new Date(r.created_at).getTime() >= cut);
    const prev = rows.filter((r) => { const t = new Date(r.created_at).getTime(); return t >= prevCut && t < cut; });

    const active = new Set(cur.map((r) => r.contact_id)).size;
    const activePrev = new Set(prev.map((r) => r.contact_id)).size;
    const newC = contacts.filter((c) => new Date(c.created_at).getTime() >= cut).length;
    const newPrev = contacts.filter((c) => { const t = new Date(c.created_at).getTime(); return t >= prevCut && t < cut; }).length;
    const inCur = cur.filter((r) => r.direction === "in").length;
    const inPrev = prev.filter((r) => r.direction === "in").length;
    const won = contacts.filter((c) => c.stage === "assinante").length;
    const conv = contacts.length ? (won / contacts.length) * 100 : 0;
    const wonPrev = contacts.filter((c) => c.stage === "assinante" && c.stage_changed_at && new Date(c.stage_changed_at).getTime() < cut).length;
    const convPrev = contacts.length ? (wonPrev / contacts.length) * 100 : 0;

    const days: { label: string; value: number; date: string }[] = [];
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(now - i * DAY);
      const key = d.toDateString();
      days.push({
        label: d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", ""),
        date: d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }),
        value: cur.filter((r) => r.direction === "in" && new Date(r.created_at).toDateString() === key).length,
      });
    }

    const outCur = cur.filter((r) => r.direction === "out");
    const aiOut = outCur.filter((r) => r.sender === "ai").length;
    const humanOut = outCur.filter((r) => r.sender === "human").length;
    const handled = contacts.length ? (contacts.filter((c) => !c.needs_human).length / contacts.length) * 100 : 100;
    const aiShare = outCur.length ? (aiOut / outCur.length) * 100 : 100;
    const score = Math.round(handled * 0.5 + aiShare * 0.5);
    const outPrev = prev.filter((r) => r.direction === "out");
    const aiSharePrev = outPrev.length ? (outPrev.filter((r) => r.sender === "ai").length / outPrev.length) * 100 : 100;

    const textCount = cur.filter((r) => r.direction === "in" && ["text", "button", "interactive"].includes(r.type)).length;
    const mediaCount = inCur - textCount;
    const textPrev = prev.filter((r) => r.direction === "in" && ["text", "button", "interactive"].includes(r.type)).length;

    return { active, activePrev, newC, newPrev, inCur, inPrev, conv, convPrev, won, days, score, aiShare, aiSharePrev, aiOut, humanOut, textCount, mediaCount, textPrev, inPrevTotal: inPrev };
  }, [rows, contacts, range]);

  const kpis = [
    { title: "Conversas ativas", hint: "Contatos que trocaram mensagem no período", value: m.active, prev: m.activePrev, href: "/conversas" },
    { title: "Novos contatos", hint: "Primeira mensagem no período", value: m.newC, prev: m.newPrev, href: "/contatos" },
    { title: "Mensagens recebidas", hint: "Mensagens que os clientes mandaram", value: m.inCur, prev: m.inPrev, href: "/conversas" },
    { title: "Taxa de conversão", hint: "Contatos no estágio Assinante", value: m.conv, prev: m.convPrev, href: "/pipeline", percent: true },
  ];

  const byStage = stages.map((s) => ({
    ...s,
    count: contacts.filter((c) => c.stage === s.key && (stageFilter === "all" || !c.ai_paused)).length,
  }));

  function exportCsv() {
    const head = ["contato", "telefone", "email", "estagio", "etiquetas", "ultima_mensagem", "criado_em"];
    const lines = contacts.map((c) => [c.name ?? "", c.phone ?? "", c.email ?? "", c.stage, (c.tags ?? []).join("|"), c.last_message_at ?? "", c.created_at]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "contatos-ai-makers.csv";
    a.click();
  }

  return (
    <div className="scroll-thin h-full overflow-y-auto pb-8">
      <PageHeader title="Visão geral">
        <div className="relative">
          <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm">
            <CalendarDays className="size-4 text-ink-2" /> {RANGES[range]} <ChevronDown className="size-3.5 text-mute" />
          </button>
          {open && (
            <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-line bg-white p-1 shadow-xl">
              {(Object.keys(RANGES) as unknown as (7 | 30 | 90)[]).map((k) => (
                <button key={k} onClick={() => { setRange(Number(k) as 7 | 30 | 90); setOpen(false); }}
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-shell">{RANGES[k]}</button>
              ))}
            </div>
          )}
        </div>
        <button onClick={exportCsv} className="flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white">
          <Download className="size-4" /> Exportar dados
        </button>
      </PageHeader>

      <div className="perspective grid gap-4 px-7 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k, i) => (
          <motion.div key={k.title} {...cardIn(i)} className="card flex flex-col">
            <div className="flex-1 p-5">
              <div className="flex items-center justify-between">
                <CardTitle hint={k.hint}>{k.title}</CardTitle>
                <Delta value={k.percent ? k.value - k.prev : pct(k.value, k.prev)} />
              </div>
              <CountUp
                value={k.value}
                format={(v) => (k.percent ? v.toFixed(1).replace(".", ",") + "%" : Math.round(v).toLocaleString("pt-BR"))}
                className="num mt-3 block text-[34px] font-semibold"
              />
              <p className="mt-1 text-[13px] text-mute">
                <span className="num font-medium text-ink-2">{k.percent ? k.prev.toFixed(1).replace(".", ",") + "%" : k.prev.toLocaleString("pt-BR")}</span> no período anterior
              </p>
            </div>
            <Link href={k.href} className="flex items-center justify-center gap-2 border-t border-line py-3 text-[13px] font-medium hover:bg-shell">
              Ver detalhes <ArrowRight className="size-3.5" />
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="perspective mt-4 grid gap-4 px-7 xl:grid-cols-[1fr_300px]">
        <motion.div {...cardIn(4)} className="card p-5">
          <div className="flex items-center justify-between">
            <CardTitle hint="Mensagens recebidas por dia">Mensagens por dia</CardTitle>
            <span className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] text-ink-2">
              <SlidersHorizontal className="size-3.5" /> Recebidas
            </span>
          </div>
          <div className="mt-3">
            <AreaChart data={m.days} />
          </div>
        </motion.div>

        <motion.div {...cardIn(5)} className="card flex flex-col">
          <div className="flex-1 p-5">
            <div className="flex items-center justify-between">
              <CardTitle hint="Metade: contatos resolvidos sem humano. Metade: respostas feitas pela IA.">Desempenho da IA</CardTitle>
              <Delta value={m.aiShare - m.aiSharePrev} />
            </div>
            <div className="num mt-3 text-[30px] font-semibold"><CountUp value={m.score} /> pts</div>
            <p className="text-[13px] text-mute"><span className="num font-medium text-ink-2">{m.aiOut}</span> respostas da IA · <span className="num font-medium text-ink-2">{m.humanOut}</span> da equipe</p>
            <div className="mt-2"><Gauge value={m.score} /></div>
          </div>
          <Link href="/configuracoes" className="flex items-center justify-center gap-2 border-t border-line py-3 text-[13px] font-medium hover:bg-shell">
            Ajustar o agente <ArrowRight className="size-3.5" />
          </Link>
        </motion.div>
      </div>

      <div className="perspective mt-4 grid gap-4 px-7 xl:grid-cols-[1fr_1fr]">
        <motion.div {...cardIn(6)} className="card grid items-center gap-4 p-5 sm:grid-cols-[220px_1fr]">
          <div className="grid place-items-center"><Donut a={m.textCount} b={m.mediaCount} /></div>
          <div>
            <div className="flex items-center justify-between">
              <CardTitle hint="O que os clientes mandam">Tipo de mensagem</CardTitle>
              <Delta value={pct(m.inCur, m.inPrevTotal)} />
            </div>
            <div className="num mt-3 text-[30px] font-semibold"><CountUp value={m.inCur} /></div>
            <p className="text-[13px] text-mute"><span className="num font-medium text-ink-2">{m.inPrevTotal.toLocaleString("pt-BR")}</span> no período anterior</p>
            <div className="mt-5 space-y-3 text-[14px]">
              <div className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-[#8BC34A]" /> Texto</span><span className="num font-semibold">{m.textCount.toLocaleString("pt-BR")}</span></div>
              <div className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-[#ECEF5A]" /> Áudio, imagem e documento</span><span className="num font-semibold">{m.mediaCount.toLocaleString("pt-BR")}</span></div>
            </div>
          </div>
        </motion.div>

        <motion.div {...cardIn(7)} className="card p-5">
          <div className="flex items-center justify-between">
            <CardTitle hint="Quantos contatos estão em cada estágio">Contatos por estágio</CardTitle>
            <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value as "all" | "ai")}
              className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] text-ink-2 outline-none">
              <option value="all">Todos</option>
              <option value="ai">Só com IA ativa</option>
            </select>
          </div>
          <div className="mt-3 divide-y divide-line">
            {byStage.map((s, i) => (
              <motion.div key={s.key} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 + i * 0.06 }}
                className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-3 text-[14px]">
                  <span className="grid size-7 place-items-center rounded-full border border-line"><span className="size-2.5 rounded-full" style={{ background: s.color }} /></span>
                  {s.name}
                </span>
                <span className="num text-[14px] font-semibold">{s.count.toLocaleString("pt-BR")}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
