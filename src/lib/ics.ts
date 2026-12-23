import { Device, isAndroidApp } from './native';

/** Minimaler iCalendar-Export (RFC 5545) für einzelne Schritte oder den ganzen Zeitplan. */

export interface IcsEvent {
  uid: string;
  start: number; // Epoch-ms
  end: number;
  title: string;
  description?: string;
  /** Erinnerungen: Minuten relativ zu Beginn ("start") oder Ende ("end"); 0 = genau dann. */
  alarms?: { related: 'start' | 'end'; minutesBefore: number }[];
}

function utc(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Zeilen über 75 Bytes falten (Fortsetzungszeile beginnt mit Leerzeichen). */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (curBytes + b > limit) {
      parts.push(cur);
      cur = '';
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

export function buildIcs(events: IcsEvent[], now = Date.now()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rezepte PWA//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART:${utc(e.start)}`,
      `DTEND:${utc(Math.max(e.end, e.start + 60_000))}`,
      `SUMMARY:${escapeText(e.title)}`,
    );
    if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
    for (const a of e.alarms ?? []) {
      const trig = a.minutesBefore > 0 ? `-PT${a.minutesBefore}M` : 'PT0S';
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeText(e.title)}`,
        a.related === 'end' ? `TRIGGER;RELATED=END:${trig}` : `TRIGGER:${trig}`,
        'END:VALARM',
      );
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/**
 * Gibt die .ics-Datei weiter: über das Teilen-Menü (iPad/Android, falls möglich),
 * sonst als Download. Auf dem iPad öffnet „Teilen → Kalender“ bzw. der Download
 * den Dialog „Zum Kalender hinzufügen“.
 */
export async function shareIcs(filename: string, ics: string): Promise<void> {
  if (isAndroidApp) return Device.shareFile({ name: filename, text: ics, mime: 'text/calendar', open: true });
  const file = new File([ics], filename, { type: 'text/calendar' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && /iPad|iPhone|Android|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
