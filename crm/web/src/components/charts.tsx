"use client";

import { motion } from "motion/react";
import { useMemo, useState } from "react";

// Curva suave (Catmull-Rom → Bézier)
function smooth(points: [number, number][]) {
  if (points.length < 2) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const t = 0.18;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export function AreaChart({ data, height = 230 }: { data: { label: string; value: number; date: string }[]; height?: number }) {
  const W = 760;
  const H = height;
  const pad = { l: 44, r: 12, t: 14, b: 28 };
  const max = Math.max(4, ...data.map((d) => d.value));
  const nice = Math.ceil(max / 4) * 4;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, data.length - 1);
  const y = (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b);
  const pts = data.map((d, i) => [x(i), y(d.value)] as [number, number]);
  const line = smooth(pts);
  const area = line ? `${line} L ${x(data.length - 1)} ${H - pad.b} L ${x(0)} ${H - pad.b} Z` : "";
  const [hover, setHover] = useState<number | null>(null);
  const todayIdx = data.length - 1;
  const avg = data.reduce((s, d) => s + d.value, 0) / Math.max(1, data.length);

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (data.length - 1));
          setHover(Math.max(0, Math.min(data.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8BC34A" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#D9E322" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((k) => {
          const v = (nice / 4) * k;
          return (
            <g key={k}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#efefec" />
              <text x={pad.l - 10} y={y(v) + 4} textAnchor="end" className="fill-[#8e9088] text-[11px]">{v}</text>
            </g>
          );
        })}
        {data.map((d, i) =>
          i % 5 === 0 || i === data.length - 1 ? (
            <g key={d.date}>
              <line x1={x(i)} x2={x(i)} y1={pad.t} y2={H - pad.b} stroke="#f3f3f0" />
              <text x={x(i)} y={H - 8} textAnchor="middle" className="fill-[#8e9088] text-[11px]">{d.label}</text>
            </g>
          ) : null,
        )}
        <line x1={pad.l} x2={W - pad.r} y1={y(avg)} y2={y(avg)} stroke="#565750" strokeDasharray="4 4" strokeOpacity="0.5" />
        <motion.path d={area} fill="url(#area)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9, duration: 0.8 }} />
        <motion.path
          d={line}
          fill="none"
          stroke="#7CBF3F"
          strokeWidth={2.4}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.6, ease: [0.65, 0, 0.35, 1], delay: 0.35 }}
        />
        <g>
          <line x1={x(todayIdx)} x2={x(todayIdx)} y1={pad.t} y2={H - pad.b} stroke="#080807" strokeDasharray="3 3" strokeOpacity="0.35" />
          <rect x={x(todayIdx) - 22} y={pad.t - 2} width={40} height={18} rx={9} fill="#080807" />
          <text x={x(todayIdx) - 2} y={pad.t + 10.5} textAnchor="middle" className="fill-white text-[10px] font-medium">Hoje</text>
        </g>
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#7CBF3F" strokeOpacity="0.5" />
            <circle cx={x(hover)} cy={y(data[hover].value)} r={6} fill="#fff" stroke="#7CBF3F" strokeWidth={3} />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-[120%] rounded-xl bg-ink px-3 py-2 text-white shadow-lg"
          style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(data[hover].value) / H) * 100}%` }}
        >
          <div className="num text-sm font-semibold">{data[hover].value} mensagens</div>
          <div className="text-[11px] text-white/60">{data[hover].date}</div>
        </div>
      )}
    </div>
  );
}

// Medidor semicircular segmentado (o "50 pts" da referência)
export function Gauge({ value, max = 100 }: { value: number; max?: number }) {
  const segs = 34;
  const filled = Math.round((Math.min(value, max) / max) * segs);
  const cx = 120, cy = 118, r1 = 78, r2 = 104;
  const ticks = useMemo(() => Array.from({ length: segs }, (_, i) => {
    const a = Math.PI + (i / (segs - 1)) * Math.PI;
    return { x1: cx + r1 * Math.cos(a), y1: cy + r1 * Math.sin(a), x2: cx + r2 * Math.cos(a), y2: cy + r2 * Math.sin(a), i };
  }), []);
  return (
    <svg viewBox="0 0 240 140" className="w-full">
      {ticks.map((t) => {
        const on = t.i < filled;
        const mix = t.i / segs;
        const color = mix < 0.25 ? "#7CBF3F" : mix < 0.5 ? "#A6D13A" : "#D9E322";
        return (
          <motion.line
            key={t.i}
            x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2}
            stroke={on ? color : "#ececea"}
            strokeWidth={5}
            strokeLinecap="round"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 + t.i * 0.025 }}
          />
        );
      })}
      {[0, 25, 50, 75, 100].map((v) => {
        const a = Math.PI + (v / 100) * Math.PI;
        return (
          <text key={v} x={cx + 64 * Math.cos(a)} y={cy + 64 * Math.sin(a) + 4} textAnchor="middle" className="fill-[#8e9088] text-[10px]">{v}</text>
        );
      })}
      <text x={cx} y={cy - 8} textAnchor="middle" className="num fill-[#080807] text-[26px] font-semibold">{Math.round(value)}</text>
      <text x={cx} y={cy + 10} textAnchor="middle" className="fill-[#8e9088] text-[10px]">de 100 pontos</text>
    </svg>
  );
}

export function Donut({ a, b, colorA = "#8BC34A", colorB = "#ECEF5A" }: { a: number; b: number; colorA?: string; colorB?: string }) {
  const total = a + b || 1;
  const pa = a / total;
  const R = 70, C = 2 * Math.PI * R;
  const pctA = Math.round(pa * 100);
  const angleA = -Math.PI / 2 + pa * Math.PI * 2 * 0.5;
  const angleB = -Math.PI / 2 + (pa + (1 - pa) / 2) * Math.PI * 2;
  return (
    <svg viewBox="0 0 200 200" className="w-full max-w-[210px]">
      <circle cx="100" cy="100" r={R} fill="none" stroke={colorB} strokeWidth="26" />
      <motion.circle
        cx="100" cy="100" r={R} fill="none" stroke={colorA} strokeWidth="26" strokeLinecap="round"
        transform="rotate(-90 100 100)"
        strokeDasharray={C}
        initial={{ strokeDashoffset: C }}
        animate={{ strokeDashoffset: C * (1 - pa) }}
        transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.5 }}
      />
      <circle cx="100" cy="100" r="50" fill="none" stroke="#e5e5e1" strokeDasharray="2 4" />
      <text x="100" y="94" textAnchor="middle" className="fill-[#8e9088] text-[11px]">Total</text>
      <text x="100" y="116" textAnchor="middle" className="num fill-[#080807] text-[20px] font-semibold">100%</text>
      {[{ ang: angleA, v: pctA }, { ang: angleB, v: 100 - pctA }].map((l, i) => (
        <g key={i}>
          <circle cx={100 + 86 * Math.cos(l.ang)} cy={100 + 86 * Math.sin(l.ang)} r="15" fill="#fff" stroke="#efefec" />
          <text x={100 + 86 * Math.cos(l.ang)} y={100 + 86 * Math.sin(l.ang) + 3.5} textAnchor="middle" className="fill-[#080807] text-[9.5px] font-semibold">{l.v}%</text>
        </g>
      ))}
    </svg>
  );
}
