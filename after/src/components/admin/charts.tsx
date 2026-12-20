"use client";

import * as React from "react";
import { num, pct, shortDay } from "@/components/admin/shared";

function useWidth<T extends HTMLElement>(): readonly [React.RefObject<T | null>, number] {
  const ref = React.useRef<T>(null);
  const [width, setWidth] = React.useState(0);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round axis for whole-number counts: at most ~4 steps of 1, 2 or 5 × 10ⁿ. */
function countScale(max: number): { step: number; top: number } {
  const raw = Math.max(max, 1) / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
  return { step, top: Math.max(step, Math.ceil(max / step) * step) };
}

interface DailyBarsProps {
  data: Array<{ day: string; count: number }>;
  title: string;
  /** Plural noun for the counted thing, e.g. "registrations". */
  unit: string;
}

/** One series of daily counts as vertical bars, with a readout line and a table for screen readers. */
export function DailyBars({ data, title, unit }: DailyBarsProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = React.useState<number | null>(null);
  const ids = React.useId();

  const total = data.reduce((sum, d) => sum + d.count, 0);
  const peak = data.reduce<{ day: string; count: number } | null>((best, d) => (!best || d.count > best.count ? d : best), null);
  const { step, top } = countScale(peak?.count ?? 0);

  const H = 220;
  const m = { top: 10, right: 4, bottom: 26, left: 34 };
  const plotW = Math.max(0, width - m.left - m.right);
  const plotH = H - m.top - m.bottom;
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.max(1, Math.min(band - 2, 22));
  const y = (v: number) => m.top + plotH - (v / top) * plotH;
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 54))));
  const ticks: number[] = [];
  for (let t = 0; t <= top; t += step) ticks.push(t);

  const hovered = active != null ? data[active] : undefined;
  const first = data[0];
  const last = data[data.length - 1];
  const desc =
    first && last && peak
      ? `${num(total)} ${unit} from ${shortDay(first.day)} to ${shortDay(last.day)}. The highest day was ${shortDay(peak.day)} with ${num(peak.count)}.`
      : `No ${unit} in this period.`;

  return (
    <figure>
      <p className="min-h-6 text-sm text-ink-soft" aria-hidden>
        {hovered ? (
          <><span className="font-medium text-ink">{num(hovered.count)}</span> on {shortDay(hovered.day)}</>
        ) : (
          <>
            <span className="font-medium text-ink">{num(total)}</span> in total
            {peak && peak.count > 0 ? <> · most in a day: {num(peak.count)} ({shortDay(peak.day)})</> : null}
          </>
        )}
      </p>
      <div ref={ref} className="mt-2">
        {width > 0 ? (
          <svg width={width} height={H} role="img" aria-labelledby={`${ids}t ${ids}d`} className="block select-none">
            <title id={`${ids}t`}>{title}</title>
            <desc id={`${ids}d`}>{desc}</desc>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-ink-faint" : "stroke-line"} strokeWidth={1} />
                <text x={m.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-soft text-[11px] tabular-nums">{num(t)}</text>
              </g>
            ))}
            {data.map((d, i) => {
              const cx = m.left + band * i + band / 2;
              const h = (d.count / top) * plotH;
              const r = Math.min(3, barW / 2, h);
              const x0 = cx - barW / 2;
              const yTop = y(d.count);
              const base = y(0);
              return (
                <g key={d.day}>
                  {d.count > 0 ? (
                    <path
                      d={`M${x0},${base}V${yTop + r}Q${x0},${yTop} ${x0 + r},${yTop}H${x0 + barW - r}Q${x0 + barW},${yTop} ${x0 + barW},${yTop + r}V${base}Z`}
                      className={active === i ? "fill-wine-deep" : "fill-wine"}
                    />
                  ) : null}
                  {(data.length - 1 - i) % labelEvery === 0 ? (
                    <text x={cx} y={H - 8} textAnchor="middle" className="fill-ink-soft text-[11px]">{shortDay(d.day)}</text>
                  ) : null}
                  <rect
                    x={m.left + band * i} y={m.top} width={band} height={plotH} fill="transparent"
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive((a) => (a === i ? null : a))}
                    onClick={() => setActive(i)}
                  />
                </g>
              );
            })}
          </svg>
        ) : (
          <div style={{ height: H }} />
        )}
      </div>
      <figcaption className="mt-1 text-xs text-ink-faint">Vertical axis: {unit} per day. Horizontal axis: date.</figcaption>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">{unit}</th></tr></thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}><th scope="row">{shortDay(d.day)}</th><td>{d.count}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export interface BarItem {
  key: string;
  label: string;
  value: number;
  /** Extra text after the value, e.g. a conversion rate. */
  note?: string;
}

/**
 * Horizontal bars as a plain list: every row carries its label and number as text,
 * so the bar is an aid rather than the only way to read the value.
 */
export function BarList({
  items, shareOf, ordered, valueLabel,
}: { items: BarItem[]; shareOf?: number; ordered?: boolean; valueLabel?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const List = ordered ? "ol" : "ul";
  return (
    <List className="space-y-3">
      {items.map((item, index) => (
        <li key={item.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">
              {ordered ? <span className="mr-2 tabular-nums text-ink-faint">{index + 1}.</span> : null}
              {item.label}
            </span>
            <span className="shrink-0 tabular-nums text-ink">
              <span className="font-medium">{num(item.value)}</span>
              {valueLabel ? <span className="sr-only"> {valueLabel}</span> : null}
              {shareOf != null ? <span className="ml-2 text-ink-soft">{pct(item.value, shareOf)}</span> : null}
              {item.note ? <span className="ml-2 text-ink-soft">{item.note}</span> : null}
            </span>
          </div>
          <div aria-hidden className="mt-1.5 h-2 rounded-full bg-sand">
            {item.value > 0 ? (
              <div className="h-2 rounded-full bg-wine" style={{ width: `${Math.max(1, (item.value / max) * 100)}%` }} />
            ) : null}
          </div>
        </li>
      ))}
    </List>
  );
}

/** Tiny trend line. Decorative: the numbers it draws are always shown beside it or in a table. */
export function Sparkline({ values }: { values: number[] }) {
  const W = 120;
  const H = 28;
  const pad = 3;
  const max = Math.max(1, ...values);
  const stepX = values.length > 1 ? (W - pad * 2) / (values.length - 1) : 0;
  const pts = values.map((v, i) => [pad + i * stepX, H - pad - (v / max) * (H - pad * 2)] as const);
  const lastPt = pts[pts.length - 1];
  return (
    <svg width={W} height={H} aria-hidden className="block shrink-0">
      <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} className="stroke-line" strokeWidth={1} />
      {pts.length > 1 ? (
        <polyline points={pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")} fill="none"
          className="stroke-wine" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      ) : null}
      {lastPt ? <circle cx={lastPt[0]} cy={lastPt[1]} r={2.5} className="fill-wine" /> : null}
    </svg>
  );
}
