/**
 * Worked examples of the course (Rapidfox Academy, « Python Data Engineering & SQL Avancé », version 9,
 * read on 08/11/2026), for the scenes added to the voyage: « Mesurer » (axis 4.2) and « Analyser » (axis 1),
 * and the history frame of scene 5 (axis 3). Only the resolved examples of the lessons: never the data of a
 * graded mission, so the experience gives no answer away. Every figure shown is computed here from the
 * example's rows (course.test.ts), not written by hand.
 */

/* ---- Axis 3, block 07: one order, three scans; the latest state follows occurred_at, not the arrival ---- */

export interface Scan {
  status: string;
  /** Business time, as the lesson gives it (day of the month and hour). */
  day: number;
  hour: number;
  /** The lesson only says which scan arrived last. */
  last?: boolean;
}

export const HISTORY_ORDER = 9001;
export const HISTORY: Scan[] = [
  { status: "picked_up", day: 8, hour: 8 },
  { status: "in_transit", day: 8, hour: 12, last: true },
  { status: "delivered", day: 9, hour: 12 },
];

export const scanTime = (s: Scan) => `le ${s.day} à ${String(s.hour).padStart(2, "0")} h`;

/** Latest state: the most recent business time wins, whatever the order of arrival. */
export function latestScan(scans: Scan[]): Scan {
  return [...scans].sort((a, b) => b.day * 24 + b.hour - (a.day * 24 + a.hour))[0];
}

/* ---- Axis 4.2, block 07: the fictitious set of ShopFlow attempts, in five-minute windows ---- */

export interface Window {
  /** Start of the window, minutes after 09:00 (UTC). */
  from: number;
  tries: number;
  errors: number;
  /** Sum of the durations, in milliseconds. */
  ms: number;
}

/** 09:00 to 09:03: 4 attempts, 1 error, 6 500 ms; 09:05 and 09:06: 2 attempts, 0 error, 4 000 ms. */
export const WINDOWS: Window[] = [
  { from: 0, tries: 4, errors: 1, ms: 6500 },
  { from: 5, tries: 2, errors: 0, ms: 4000 },
];
export const WINDOW_MIN = 5;

/** A dense grid from 09:00 to `until` (included), as generate_series then LEFT JOIN: empty windows count 0. */
export function grid(windows: Window[], until: number): Window[] {
  const out: Window[] = [];
  for (let from = 0; from <= until; from += WINDOW_MIN) out.push(windows.find((w) => w.from === from) ?? { from, tries: 0, errors: 0, ms: 0 });
  return out;
}

/** Mean duration of a window: NULL (null) when it has no attempt. */
export const mean = (w: Window): number | null => (w.tries ? w.ms / w.tries : null);
export const rate = (w: Window): number | null => (w.tries ? w.errors / w.tries : null);

/** Overall mean, weighted by the attempts: total duration over total attempts. */
export function weighted(windows: Window[]) {
  const tries = windows.reduce((s, w) => s + w.tries, 0);
  const ms = windows.reduce((s, w) => s + w.ms, 0);
  const errors = windows.reduce((s, w) => s + w.errors, 0);
  const means = windows.map(mean).filter((m): m is number => m !== null);
  return {
    tries,
    ms,
    errors,
    mean: tries ? ms / tries : null,
    /** The trap: each window weighs the same, whatever its attempts. */
    meanOfMeans: means.length ? means.reduce((s, m) => s + m, 0) / means.length : null,
  };
}

export const clock = (from: number) => `09:${String(from).padStart(2, "0")}`;

/* ---- Axis 1, block 01: shipping fees belong to the order; a join with its lines repeats them ---- */

export const FEES = [
  { order: "EX-01", fee: 8, lines: 2 },
  { order: "EX-02", fee: 12, lines: 1 },
];
/** One row per order line after the join, each carrying the fee of its order. */
export const joined = () => FEES.flatMap((o) => Array.from({ length: o.lines }, (_, i) => ({ order: o.order, line: i + 1, fee: o.fee })));
export const feesAtOrderGrain = () => FEES.reduce((s, o) => s + o.fee, 0);
export const feesAfterJoin = () => joined().reduce((s, r) => s + r.fee, 0);

/* ---- Axis 1, blocks 02 and 04: rankings with ties, then groups of equal size ---- */

export const RANKED = [
  { client: 1, dh: 90 },
  { client: 2, dh: 90 },
  { client: 3, dh: 60 },
];

/** ROW_NUMBER, RANK and DENSE_RANK over spend descending, client as a stable tie-break for the display. */
export function rankings(rows: { client: number; dh: number }[]) {
  const sorted = [...rows].sort((a, b) => b.dh - a.dh || a.client - b.client);
  return sorted.map((r, i) => ({
    ...r,
    rowNumber: i + 1,
    rank: sorted.findIndex((s) => s.dh === r.dh) + 1,
    denseRank: [...new Set(sorted.map((s) => s.dh))].indexOf(r.dh) + 1,
  }));
}

export const SEGMENTED = [90, 90, 60, 30, 0, 0, 0, 0].map((dh, i) => ({ client: i + 1, dh }));

/** NTILE(n) over spend descending then client: groups of the same size, the first ones one larger if needed. */
export function ntile(rows: { client: number; dh: number }[], n: number) {
  const sorted = [...rows].sort((a, b) => b.dh - a.dh || a.client - b.client);
  const size = Math.floor(sorted.length / n);
  const extra = sorted.length % n;
  const out: { client: number; dh: number; group: number }[] = [];
  let i = 0;
  for (let g = 1; g <= n; g++) {
    const k = size + (g <= extra ? 1 : 0);
    for (let j = 0; j < k; j++, i++) out.push({ ...sorted[i], group: g });
  }
  return out;
}

/* ---- Axis 1, block 03: LAG and LEAD read the neighbouring observed row, not the day before ---- */

export const DAILY = [
  { date: "2026-10-10", dh: 50 },
  { date: "2026-10-12", dh: 70 },
  { date: "2026-10-13", dh: 80 },
];
export const CALENDAR = ["2026-10-10", "2026-10-11", "2026-10-12", "2026-10-13"];

export function lagLead(rows: { date: string; dh: number }[], date: string) {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const i = sorted.findIndex((r) => r.date === date);
  return { previous: i > 0 ? sorted[i - 1] : null, next: i >= 0 && i < sorted.length - 1 ? sorted[i + 1] : null };
}

/* ---- Axis 1, block 05: one named step per calculation (WITH) ---- */

export const CTE_SOURCE = [
  { customer: "EX-A", status: "paid", dh: 40 },
  { customer: "EX-A", status: "paid", dh: 10 },
  { customer: "EX-B", status: "paid", dh: 20 },
  { customer: "EX-C", status: "cancelled", dh: 90 },
];

export function cteSteps(source = CTE_SOURCE) {
  const admissibles = source.filter((r) => r.status === "paid");
  const spend = new Map<string, number>();
  for (const r of admissibles) spend.set(r.customer, (spend.get(r.customer) ?? 0) + r.dh);
  const depenses = [...spend].map(([customer, dh]) => ({ customer, dh }));
  const levels = [...new Set(depenses.map((d) => d.dh))].sort((a, b) => b - a);
  const classes = depenses.map((d) => ({ ...d, niveau: levels.indexOf(d.dh) + 1 })).sort((a, b) => a.niveau - b.niveau);
  return { admissibles, depenses, classes, final: classes.filter((c) => c.niveau === 1) };
}

/* ---- Axis 1, block 06: an index changes the access to the rows, not the result ---- */

export const PLAN = { rows: 20000, review: 20 };
export const planRemoved = () => PLAN.rows - PLAN.review;
