"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { Bot, BotOff, Hand, MessageSquareText } from "lucide-react";
import { useCrm } from "@/lib/store";
import type { Contact, Stage } from "@/lib/types";
import { displayName, timeAgo } from "@/lib/format";
import { Avatar, PageHeader, cardIn } from "@/components/ui";

export default function Pipeline() {
  const { stages, contacts, patchContact } = useCrm();
  const [dragging, setDragging] = useState<Contact | null>(null);
  const [onlyHuman, setOnlyHuman] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const columns = useMemo(
    () => stages.map((s) => ({ stage: s, items: contacts.filter((c) => c.stage === s.key && (!onlyHuman || c.needs_human)) })),
    [stages, contacts, onlyHuman],
  );

  function onEnd(e: DragEndEvent) {
    setDragging(null);
    const to = e.over?.id as string | undefined;
    const id = e.active.id as string;
    const c = contacts.find((x) => x.contact_id === id);
    if (!to || !c || c.stage === to) return;
    patchContact(id, { stage: to, stage_reason: "Movido pela equipe no kanban" });
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Pipeline">
        <button onClick={() => setOnlyHuman((v) => !v)}
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm ${onlyHuman ? "bg-ink text-white" : "border border-line bg-white"}`}>
          <Hand className="size-4" /> Só quem pediu humano
        </button>
      </PageHeader>
      <DndContext sensors={sensors} onDragStart={(e) => setDragging(contacts.find((c) => c.contact_id === e.active.id) ?? null)} onDragEnd={onEnd} onDragCancel={() => setDragging(null)}>
        <div className="scroll-thin perspective flex flex-1 gap-4 overflow-x-auto px-7 pb-6">
          {columns.map(({ stage, items }, i) => (
            <Column key={stage.key} stage={stage} items={items} index={i} />
          ))}
        </div>
        <DragOverlay dropAnimation={{ duration: 220 }}>
          {dragging && <div className="rotate-2 scale-105"><CardBody c={dragging} /></div>}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function Column({ stage, items, index }: { stage: Stage; items: Contact[]; index: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.key });
  return (
    <motion.div {...cardIn(index)} className="flex w-[290px] shrink-0 flex-col">
      <div className="mb-3 flex items-center justify-between px-1">
        <span className="flex items-center gap-2 text-[14px] font-semibold">
          <span className="size-2.5 rounded-full" style={{ background: stage.color }} /> {stage.name}
        </span>
        <span className="num rounded-full bg-white px-2 py-0.5 text-[12px] font-semibold text-ink-2 shadow-sm">{items.length}</span>
      </div>
      <div ref={setNodeRef}
        className={`scroll-thin flex flex-1 flex-col gap-2.5 overflow-y-auto rounded-2xl p-2 transition-colors ${isOver ? "bg-lime-soft" : "bg-[#f1f1ef]"}`}>
        {items.map((c) => <DraggableCard key={c.contact_id} c={c} />)}
        {items.length === 0 && <p className="px-3 py-6 text-center text-[12px] text-mute">{stage.description}</p>}
      </div>
    </motion.div>
  );
}

function DraggableCard({ c }: { c: Contact }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.contact_id });
  return (
    <motion.div layout ref={setNodeRef} {...listeners} {...attributes} className={`cursor-grab active:cursor-grabbing ${isDragging ? "opacity-30" : ""}`}>
      <CardBody c={c} />
    </motion.div>
  );
}

function CardBody({ c }: { c: Contact }) {
  return (
    <div className="card p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex items-center gap-2.5">
        <Avatar name={displayName(c)} size={32} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-semibold">{displayName(c)}</div>
          <div className="text-[11px] text-mute">{timeAgo(c.last_message_at)}</div>
        </div>
        {c.unread_count > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-lime px-1 text-[11px] font-bold">{c.unread_count}</span>}
      </div>
      {(c.summary || c.last_message_preview) && (
        <p className="mt-2.5 line-clamp-2 text-[12.5px] leading-snug text-ink-2">{c.summary || c.last_message_preview}</p>
      )}
      {c.stage_reason && <p className="mt-1.5 line-clamp-1 text-[11px] italic text-mute">↳ {c.stage_reason}</p>}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {c.needs_human && <span className="flex items-center gap-1 rounded-md bg-down-bg px-1.5 py-0.5 text-[10.5px] font-medium text-down"><Hand className="size-3" /> Humano</span>}
        {c.ai_paused
          ? <span className="flex items-center gap-1 rounded-md bg-shell px-1.5 py-0.5 text-[10.5px] text-ink-2"><BotOff className="size-3" /> Equipe</span>
          : <span className="flex items-center gap-1 rounded-md bg-up-bg px-1.5 py-0.5 text-[10.5px] text-up"><Bot className="size-3" /> IA</span>}
        {(c.tags ?? []).slice(0, 3).map((t) => <span key={t} className="rounded-md bg-shell px-1.5 py-0.5 text-[10.5px] text-ink-2">{t}</span>)}
        <Link href={`/conversas?c=${encodeURIComponent(c.contact_id)}`} onPointerDown={(e) => e.stopPropagation()}
          className="ml-auto grid size-6 place-items-center rounded-md text-ink-2 hover:bg-shell" title="Abrir conversa">
          <MessageSquareText className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
