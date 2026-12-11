"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { AlertTriangle, Bot, Check, Loader2, RotateCcw, Save } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCrm } from "@/lib/store";
import type { Settings, Stage } from "@/lib/types";
import { timeAgo } from "@/lib/format";
import { CardTitle, PageHeader, cardIn } from "@/components/ui";

type ErrorRow = { id: number; source: string; message: string; created_at: string };

export default function Configuracoes() {
  const { stages, reloadStages } = useCrm();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState("");
  const [mediaModel, setMediaModel] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [msg, setMsg] = useState("");
  const [errors, setErrors] = useState<ErrorRow[]>([]);

  useEffect(() => {
    const sb = supabase();
    sb.from("agent_settings").select("*").eq("id", 1).maybeSingle().then(({ data }) => {
      if (!data) return;
      setSettings(data as Settings);
      setPrompt(data.system_prompt);
      setModel(data.model);
      setMediaModel(data.media_model);
    });
    sb.from("agent_errors").select("*").order("id", { ascending: false }).limit(15).then(({ data }) => setErrors((data as ErrorRow[]) ?? []));
    if (window.location.hash) setTimeout(() => document.querySelector(window.location.hash)?.scrollIntoView({ behavior: "smooth" }), 400);
  }, []);

  const dirty = !!settings && (prompt !== settings.system_prompt || model !== settings.model || mediaModel !== settings.media_model);

  async function save() {
    if (!prompt.trim() || !/^[\w.-]+\/[\w.:-]+$/.test(model.trim()) || !/^[\w.-]+\/[\w.:-]+$/.test(mediaModel.trim())) {
      setMsg("Confira o prompt e os modelos (formato empresa/modelo).");
      return;
    }
    setSaving(true);
    setMsg("");
    const patch = { system_prompt: prompt.trim(), model: model.trim(), media_model: mediaModel.trim(), updated_at: new Date().toISOString() };
    const { error } = await supabase().from("agent_settings").update(patch).eq("id", 1);
    setSaving(false);
    if (error) return setMsg(error.message);
    setSettings((s) => (s ? { ...s, ...patch } : s));
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  }

  return (
    <div className="scroll-thin h-full overflow-y-auto pb-10">
      <PageHeader title="Agente de IA">
        {dirty && (
          <button onClick={() => { if (settings) { setPrompt(settings.system_prompt); setModel(settings.model); setMediaModel(settings.media_model); } }}
            className="flex items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm">
            <RotateCcw className="size-4" /> Desfazer
          </button>
        )}
        <button onClick={save} disabled={!dirty || saving}
          className="flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40">
          {saving ? <Loader2 className="size-4 animate-spin" /> : saved ? <Check className="size-4 text-lime" /> : <Save className="size-4" />}
          {saved ? "Salvo" : "Salvar alterações"}
        </button>
      </PageHeader>

      <div className="perspective grid gap-4 px-7 xl:grid-cols-[1fr_340px]">
        <motion.div {...cardIn(0)} className="card p-5">
          <div className="flex items-center justify-between">
            <CardTitle hint="As instruções que o agente segue em toda conversa. Vale a partir da próxima mensagem.">Prompt do sistema</CardTitle>
            <span className="num text-[12px] text-mute">{prompt.length.toLocaleString("pt-BR")} caracteres</span>
          </div>
          {settings ? (
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} spellCheck={false}
              className="scroll-thin mt-3 h-[520px] w-full resize-y rounded-xl border border-line bg-shell p-4 font-mono text-[13px] leading-relaxed outline-none focus:border-ink" />
          ) : <div className="mt-3 grid h-[520px] place-items-center"><Loader2 className="size-5 animate-spin text-mute" /></div>}
          <p className="mt-2 text-[12px] text-mute">
            As regras do CRM (mover estágio, atualizar contato, nota e pedir humano) são somadas automaticamente pelo agente: não precisa escrevê-las aqui.
            {settings && <> Última alteração {timeAgo(settings.updated_at)}.</>}
          </p>
          {msg && <p className="mt-2 text-[12px] text-rose">{msg}</p>}
        </motion.div>

        <div className="flex flex-col gap-4">
          <motion.div {...cardIn(1)} className="card p-5">
            <CardTitle hint="Modelos do OpenRouter, no formato empresa/modelo">Modelos</CardTitle>
            <label className="mt-4 block text-[12px] font-medium text-ink-2">Conversa (precisa aceitar ferramentas)</label>
            <input value={model} onChange={(e) => setModel(e.target.value)} className="mt-1.5 w-full rounded-xl border border-line bg-shell px-3 py-2.5 font-mono text-[13px] outline-none focus:border-ink" />
            <label className="mt-4 block text-[12px] font-medium text-ink-2">Áudio, imagem e PDF</label>
            <input value={mediaModel} onChange={(e) => setMediaModel(e.target.value)} className="mt-1.5 w-full rounded-xl border border-line bg-shell px-3 py-2.5 font-mono text-[13px] outline-none focus:border-ink" />
            <a href="https://openrouter.ai/models" target="_blank" rel="noreferrer" className="mt-3 inline-block text-[12px] text-leaf-2 underline">Ver modelos no OpenRouter</a>
          </motion.div>

          <motion.div {...cardIn(2)} className="card p-5">
            <CardTitle hint="O que a IA consegue fazer no CRM sozinha">Ferramentas da IA</CardTitle>
            <ul className="mt-3 space-y-2.5 text-[13px]">
              {[
                ["mover_estagio", "Move o contato no pipeline"],
                ["atualizar_contato", "Nome, e-mail, resumo e etiquetas"],
                ["registrar_nota", "Nota na linha do tempo"],
                ["pedir_humano", "Pausa a IA e chama a equipe"],
              ].map(([k, v]) => (
                <li key={k} className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-lime-soft"><Bot className="size-3.5" /></span>
                  <span><code className="text-[12px] font-semibold">{k}</code><span className="block text-[12px] text-mute">{v}</span></span>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </div>

      <div id="estagios" className="px-7 pt-8">
        <h2 className="text-[18px] font-semibold tracking-tight">Estágios do pipeline</h2>
        <p className="mt-1 text-[13px] text-mute">A descrição é o que a IA lê para decidir quando mover o contato.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {stages.map((s, i) => <StageEditor key={s.key} stage={s} index={i} onSaved={reloadStages} />)}
        </div>
      </div>

      <div id="erros" className="px-7 pt-8">
        <h2 className="text-[18px] font-semibold tracking-tight">Erros recentes do agente</h2>
        <div className="card mt-4 divide-y divide-line">
          {errors.length === 0 && <p className="p-5 text-[13px] text-mute">Nenhum erro registrado.</p>}
          {errors.map((e) => (
            <div key={e.id} className="flex items-start gap-3 p-4 text-[13px]">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-mute">{e.source} · {timeAgo(e.created_at)}</div>
                <p className="mt-0.5 break-words font-mono text-[12px]">{e.message}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StageEditor({ stage, index, onSaved }: { stage: Stage; index: number; onSaved: () => void }) {
  const [name, setName] = useState(stage.name);
  const [desc, setDesc] = useState(stage.description);
  const [color, setColor] = useState(stage.color);
  const [ok, setOk] = useState(false);
  const dirty = name !== stage.name || desc !== stage.description || color !== stage.color;

  async function save() {
    const { error } = await supabase().from("pipeline_stages").update({ name, description: desc, color }).eq("key", stage.key);
    if (!error) { setOk(true); onSaved(); setTimeout(() => setOk(false), 1800); }
  }

  return (
    <motion.div {...cardIn(index)} className="card p-4">
      <div className="flex items-center gap-2">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0" />
        <input value={name} onChange={(e) => setName(e.target.value)} className="flex-1 rounded-lg px-2 py-1 text-[14px] font-semibold outline-none hover:bg-shell focus:bg-shell" />
        <code className="text-[11px] text-mute">{stage.key}</code>
      </div>
      <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3}
        className="mt-2 w-full resize-none rounded-lg border border-line bg-shell p-2.5 text-[12.5px] outline-none focus:border-ink" />
      <button onClick={save} disabled={!dirty && !ok} className="mt-2 rounded-lg bg-ink px-3 py-1.5 text-[12px] text-white disabled:opacity-30">
        {ok ? "Salvo" : "Salvar"}
      </button>
    </motion.div>
  );
}
