'use client';

import type { CSSProperties, ReactNode } from 'react';
import css from './ui.module.css';

/* Shared MEHMAAN CORE presentation primitives. They format values that the
   page already holds; none of them fetches, derives or invents data. */

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral' | 'gold' | 'teal';
export type Provenance = 'live' | 'recorded' | 'synthetic' | 'historical' | 'benchmark' | 'predicted' | 'simulated' | 'unavailable' | 'mocked';

const provenance: Record<Provenance, string> = {
  live: 'Live', recorded: 'Recorded activity', synthetic: 'Synthetic', historical: 'Historical observation',
  benchmark: 'Historical benchmark', predicted: 'Model prediction', simulated: 'Simulated outcome',
  unavailable: 'Unavailable', mocked: 'Mocked timing',
};

/** Thousands separators and fixed precision. Missing values stay visibly missing. */
export function fmt(value: number | null | undefined, digits?: number) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return digits === undefined ? value.toLocaleString('en-IN') :
    value.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const humanize = (value: string) => value.replace(/[._-]+/g, ' ').replace(/^\w/, letter => letter.toUpperCase());

export function when(value: string | number | null | undefined, style: 'full' | 'time' | 'relative' = 'full') {
  if (value === null || value === undefined || value === '') return 'No timestamp';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  if (style === 'time') return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (style === 'relative') {
    const seconds = Math.round((Date.now() - date.getTime()) / 1000);
    const abs = Math.abs(seconds);
    const [unit, size] = abs < 60 ? ['second', 1] : abs < 3600 ? ['minute', 60] : abs < 86400 ? ['hour', 3600] : ['day', 86400];
    return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-Math.round(seconds / size), unit as Intl.RelativeTimeFormatUnit);
  }
  return date.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
}

/** A metric whose digits slide into place. Only the real value is ever shown:
    each character animates in; there is no counting through other numbers. */
export function Num({ value, digits, suffix, className }: { value: number | null | undefined; digits?: number; suffix?: string; className?: string }) {
  const text = fmt(value, digits);
  return <span className={`${css.num} ${className ?? ''}`} key={text}>
    {[...text].map((char, index) => <span key={index} className={/\d/.test(char) ? css.digit : css.glyph}
      style={{ '--d': index } as CSSProperties}>{char}</span>)}
    {suffix && text !== '—' && <small className={css.suffix}>{suffix}</small>}
  </span>;
}

export function Tag({ kind, children }: { kind: Provenance; children?: ReactNode }) {
  return <span className={css.tag} data-kind={kind}><i aria-hidden="true" />{children ?? provenance[kind]}</span>;
}

export function Pill({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return <span className={css.pill} data-tone={tone} title={title}>{children}</span>;
}

/** Horizontal proportional bar on an explicit, zero-based scale. */
export function Meter({ value, max, tone = 'teal', color, label, marker }: {
  value: number; max: number; tone?: Tone; color?: string; label?: string; marker?: { at: number; label: string }[];
}) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return <span className={css.meter} data-tone={tone} role={label ? 'img' : undefined} aria-label={label}>
    <i style={{ '--w': share, ...(color && { background: color }) } as CSSProperties} />
    {marker?.map(point => <b key={point.label} title={point.label}
      style={{ left: Math.min(100, Math.max(0, point.at / Math.max(max, 1e-9) * 100)) + '%' }} />)}
  </span>;
}

/** Stacked distribution with a readable legend. Segments use actual counts. */
export function Stack({ parts, label, unit = '' }: { parts: { label: string; value: number; color: string }[]; label: string; unit?: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return <div className={css.stack}>
    <div className={css.stackBar} role="img" aria-label={label + ': ' + parts.map(part => `${part.label} ${part.value}`).join(', ')}>
      {total ? parts.filter(part => part.value).map((part, index) => <i key={part.label} title={`${part.label} · ${fmt(part.value)}${unit}`}
        style={{ flexGrow: part.value, background: part.color, '--d': index } as CSSProperties} />) : <em>No records</em>}
    </div>
    <ul className={css.legend}>{parts.map(part => <li key={part.label}><i style={{ background: part.color }} />
      <span>{part.label}</span><b>{fmt(part.value)}{unit}</b>
      {total > 0 && <small>{Math.round(part.value / total * 1000) / 10}%</small>}</li>)}</ul>
  </div>;
}

/** Ring gauge for a ratio between two recorded counts. */
export function Ring({ value, max, size = 56, tone = 'teal', children, label }: {
  value: number; max: number; size?: number; tone?: Tone; children?: ReactNode; label: string;
}) {
  const r = 15.5, c = 2 * Math.PI * r;
  const share = max > 0 ? Math.min(1, value / max) : 0;
  return <span className={css.ring} data-tone={tone} style={{ width: size, height: size }} role="img" aria-label={label}>
    <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r={r} className={css.ringTrack} />
      <circle cx="18" cy="18" r={r} className={css.ringValue} strokeDasharray={c}
        style={{ '--c': c, '--o': c * (1 - share) } as CSSProperties} /></svg>
    {children && <span>{children}</span>}
  </span>;
}

/** Ratio such as 18/19 rendered with its sample size, so 3/4 never reads like a large evaluation. */
export function Fraction({ value, label }: { value: string; label: string }) {
  const [hit, total] = value.split('/').map(Number);
  const share = total ? hit / total : 0;
  return <div className={css.fraction}>
    <Ring value={hit} max={total} size={42} tone={share >= .9 ? 'good' : share >= .75 ? 'gold' : 'warn'}
      label={`${label}: ${hit} of ${total}`} />
    <span><strong>{label}</strong><small>{hit} of {total} turns{total < 10 ? ' · small sample' : ''}</small></span>
    <b>{value}</b>
  </div>;
}

export function statusTone(value: string | undefined | null): Tone {
  const text = String(value ?? '').toLowerCase();
  if (/unavailable|disconnected|failed|degraded|offline|error|incompatible|rejected|stale/.test(text)) return 'bad';
  if (/awaiting|pending|checking|unknown|paused|no observed|required|queued|running|candidate|training/.test(text)) return 'warn';
  if (/connected|available|verified|online|ready|ok|active|delivered|completed|validated|approved|idle|live|passed/.test(text)) return 'good';
  return 'neutral';
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className={css.empty}>{children}</p>;
}
