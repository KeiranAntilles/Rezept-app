/** Formatiert Sekunden menschenlesbar: „45 Sek.“, „6 Min.“, „4½ Min.“, „2 Std. 30 Min.“, „12 Std.“ */
export function formatDuration(sec: number): string {
  if (sec < 60) return `${Math.round(sec)} Sek.`;
  if (sec < 3600) {
    const min = sec / 60;
    if (Number.isInteger(min)) return `${min} Min.`;
    if (Math.abs(min * 2 - Math.round(min * 2)) < 1e-9) return `${Math.floor(min)}½ Min.`;
    const m = Math.floor(min);
    return `${m} Min. ${Math.round(sec - m * 60)} Sek.`;
  }
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec - h * 3600) / 60);
  if (m === 0) return `${h} Std.`;
  if (m === 30) return `${h}½ Std.`;
  return `${h} Std. ${m} Min.`;
}

/** „6–8 Min.“, „12–18 Std.“, „2–2½ Std.“ oder einfache Dauer. */
export function formatDurationRange(min?: number, max?: number): string {
  if (!min) return '';
  if (!max || max === min) return formatDuration(min);
  const a = formatDuration(min);
  const b = formatDuration(max);
  const unitA = a.split(' ').slice(1).join(' ');
  const unitB = b.split(' ').slice(1).join(' ');
  // gleiche einfache Einheit → „6–8 Min.“
  if (unitA === unitB && !a.includes(' Min. ') && !b.includes(' Min. ') && !a.includes('Std. ')) {
    return `${a.split(' ')[0]}–${b}`;
  }
  return `${a} – ${b}`;
}

/** Restzeit für die Timeranzeige: „4:30“, „1:02:05“. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
