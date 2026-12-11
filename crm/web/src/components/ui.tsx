"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect } from "react";
import { ArrowDown, ArrowUp, Info } from "lucide-react";

export const cardIn = (i: number) => ({
  initial: { opacity: 0, y: 46, rotateX: -32, scale: 0.96 },
  animate: { opacity: 1, y: 0, rotateX: 0, scale: 1 },
  transition: { type: "spring" as const, stiffness: 120, damping: 17, delay: 0.08 + i * 0.07 },
});

export function CountUp({ value, format = (v: number) => Math.round(v).toLocaleString("pt-BR"), className }: {
  value: number; format?: (v: number) => string; className?: string;
}) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.4, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [value, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

export function Delta({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${up ? "bg-up-bg text-up" : "bg-down-bg text-down"}`}>
      {up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
      {Math.abs(value).toFixed(1).replace(".", ",")}%
    </span>
  );
}

export function CardTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-center gap-1.5 text-[14px] text-ink-2">
      {children}
      <span title={hint}><Info className="size-3.5 text-mute" /></span>
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-7 pb-5 pt-6">
      <motion.h1
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 1, x: 0 }}
        className="text-[26px] font-semibold tracking-[-0.03em]"
      >
        {title}
      </motion.h1>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

export function Pill({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[12px] font-medium text-ink-2">
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
    </span>
  );
}

export function Avatar({ name, size = 40, dark }: { name: string; size?: number; dark?: boolean }) {
  const palette = ["#D9E322", "#B9DB8A", "#F1F3B0", "#E3EBD2", "#CFE6B4"];
  const bg = dark ? "#080807" : palette[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % palette.length];
  const letters = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  const ini = letters.length ? (letters[0][0] + (letters[1]?.[0] ?? "")).toUpperCase() : "#";
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold"
      style={{ width: size, height: size, background: bg, color: dark ? "#D9E322" : "#080807", fontSize: size * 0.34 }}
    >
      {ini}
    </span>
  );
}
