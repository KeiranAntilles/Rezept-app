/** Uhrzeit- und Tagesformatierung für den Zeitplan (Ortszeit des Geräts). */

const pad = (n: number) => String(n).padStart(2, '0');

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Kalendertage zwischen zwei Zeitpunkten (sommerzeitfest). */
export function dayDiff(a: number, b: number): number {
  const da = new Date(startOfDay(a));
  const db = new Date(startOfDay(b));
  const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((ub - ua) / 86_400_000);
}

export function formatClockTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** „heute“, „morgen“, „übermorgen“, „gestern“ oder „Sa 20.12.“ */
export function dayLabel(ms: number, now: number): string {
  const diff = dayDiff(now, ms);
  if (diff === 0) return 'heute';
  if (diff === 1) return 'morgen';
  if (diff === 2) return 'übermorgen';
  if (diff === -1) return 'gestern';
  const d = new Date(ms);
  return `${WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
}

/** „morgen 12:30“ */
export function formatDayTime(ms: number, now: number): string {
  return `${dayLabel(ms, now)} ${formatClockTime(ms)}`;
}

/**
 * Zeitfenster kompakt: „14:05“, „14:05–14:13“, „morgen 02:05 – 08:05“,
 * „heute 20:00 – morgen 02:30“. Der Tag wird nur genannt, wenn er sich vom vorherigen
 * angezeigten Tag (prevDay) unterscheidet.
 */
export function formatWindow(from: number, to: number, now: number, prevDayStart?: number): string {
  const sameTime = to - from < 60_000;
  const showDayFrom = prevDayStart === undefined || startOfDay(from) !== prevDayStart;
  const a = (showDayFrom ? dayLabel(from, now) + ' ' : '') + formatClockTime(from);
  if (sameTime) return a;
  if (startOfDay(from) === startOfDay(to)) return `${a}–${formatClockTime(to)}`;
  return `${a} – ${formatDayTime(to, now)}`;
}

/** Baut aus Tagesversatz (0 = heute) und „HH:MM“ einen Zeitpunkt. */
export function atDayTime(now: number, dayOffset: number, hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(startOfDay(now));
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h || 0, m || 0, 0, 0);
  return d.getTime();
}

/** Wert für <input type="datetime-local">. */
export function toDateTimeLocal(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocal(v: string): number | null {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime();
}

/** Auf volle 5 Minuten runden (für „Jetzt“). */
export function roundTo5Min(ms: number): number {
  return Math.ceil(ms / 300_000) * 300_000;
}
