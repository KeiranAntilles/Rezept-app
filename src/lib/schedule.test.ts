import { describe, expect, it } from 'vitest';
import { computeSchedule, isNight, isSpan, kitchenBlocks, scheduleToEvents } from './schedule';
import { validateRecipe, type Recipe } from './schema';
import krapfenJson from '../data/krapfen.json';
import { atDayTime, dayLabel, formatWindow, formatClockTime } from './timefmt';
import { buildIcs, foldLine, escapeText } from './ics';

const krapfen = validateRecipe(krapfenJson).recipe!;
const MIN = 60_000;
const H = 60 * MIN;

// Mittwoch, 16.12.2026, 20:00 Ortszeit (Europe/Berlin)
const now = new Date(2026, 11, 16, 20, 0).getTime();

const simple: Recipe = validateRecipe({
  title: 'Brot',
  base_servings: 1,
  ingredients: [],
  steps: [
    { id: 'a', title: 'Kneten', content: '', type: 'aktiv', duration_min: 600 },
    { id: 'b', title: 'Gare', content: '', type: 'warten', duration_min: 4500, duration_max: 5400 },
    { id: 'c', title: 'Formen', content: '', type: 'aktiv', duration_min: 300 },
    { id: 'd', title: 'Backen', content: '', type: 'warten', duration_min: 2400 },
  ],
}).recipe!;

describe('Zeitplan vorwärts (Startzeit)', () => {
  const s = computeSchedule(simple, 'start', now);
  it('beginnt mit dem ersten Schritt zur Startzeit', () => {
    expect(s.steps[0].start).toEqual({ from: now, to: now });
    expect(s.steps[0].end).toEqual({ from: now + 10 * MIN, to: now + 10 * MIN });
  });
  it('zeigt Gare 75–90 Min. als Spanne und schiebt die Spanne weiter', () => {
    expect(s.steps[1].end).toEqual({ from: now + 85 * MIN, to: now + 100 * MIN });
    expect(s.steps[2].start).toEqual({ from: now + 85 * MIN, to: now + 100 * MIN });
    expect(isSpan(s.steps[2].start)).toBe(true);
    expect(s.end).toEqual({ from: now + 130 * MIN, to: now + 145 * MIN });
  });
  it('trennt aktive Zeit und Wartezeit', () => {
    expect(s.activeSec).toEqual({ min: 900, max: 900 });
    expect(s.waitSec).toEqual({ min: 6900, max: 7800 });
  });
});

describe('Zeitplan rückwärts (Fertigzeit)', () => {
  const end = atDayTime(now, 1, '12:30');
  const s = computeSchedule(simple, 'ende', end);
  it('endet genau zur gewünschten Zeit', () => {
    expect(s.end).toEqual({ from: end, to: end });
  });
  it('rechnet die Startspanne aus kürzester und längster Dauer', () => {
    // gesamt 10 + 75–90 + 5 + 40 = 130–145 Min.
    expect(s.start).toEqual({ from: end - 145 * MIN, to: end - 130 * MIN });
  });
  it('hat nach der Spanne feste Zeiten', () => {
    expect(s.steps[2].start).toEqual({ from: end - 45 * MIN, to: end - 45 * MIN });
    expect(s.steps[3].start).toEqual({ from: end - 40 * MIN, to: end - 40 * MIN });
  });
  it('ist konsistent: Ende eines Schritts = Beginn des nächsten', () => {
    for (let i = 0; i < s.steps.length - 1; i++) expect(s.steps[i].end).toEqual(s.steps[i + 1].start);
  });
});

describe('Krapfen', () => {
  it('Fertig morgen 12:30 → Teig heute Abend ansetzen', () => {
    const end = atDayTime(now, 1, '12:30');
    const s = computeSchedule(krapfen, 'ende', end);
    // gesamt min 6+6+30+720+15+120+15+13,5+12+15 = 952,5 Min.; max = 6+8+30+1080+15+150+15+13,5+12+15 = 1344,5 Min.
    expect((end - s.start.to) / MIN).toBe(952.5);
    expect((end - s.start.from) / MIN).toBe(1344.5);
    expect(formatClockTime(s.start.to)).toBe('20:37');
    // Teilen: danach noch 15 + 120–150 + 15 + 13,5 + 12 + 15 = 190,5–220,5 Min.
    const teilen = s.steps.find((x) => x.stepId === 's5')!;
    expect(formatWindow(teilen.start.from, teilen.start.to, now)).toBe('morgen 08:49–09:19');
  });
  it('rechnet Wiederholungen (3 Ladungen) in die Dauer ein', () => {
    const s = computeSchedule(krapfen, 'start', now);
    const st = s.steps.find((x) => x.stepId === 's8')!;
    expect(st.durMin).toBe(810);
    expect(st.repeat).toBe(3);
  });
  it('bildet Küchenblöcke aus aufeinanderfolgenden aktiven Schritten', () => {
    const s = computeSchedule(krapfen, 'start', now);
    const blocks = kitchenBlocks(s);
    expect(blocks.map((b) => b.steps.map((x) => x.stepId))).toEqual([
      ['s1', 's2'],
      ['s5'],
      ['s7', 's8', 's9', 's10'],
    ]);
    expect(blocks[0].workMin).toBe(720);
    expect(blocks[0].workMax).toBe(840);
    expect(blocks[2].workMin).toBe(900 + 810 + 720 + 900);
  });
});

describe('Hilfsfunktionen Zeit', () => {
  it('benennt Tage relativ', () => {
    expect(dayLabel(now, now)).toBe('heute');
    expect(dayLabel(now + 24 * H, now)).toBe('morgen');
    expect(dayLabel(now + 48 * H, now)).toBe('übermorgen');
    expect(dayLabel(now + 72 * H, now)).toBe('Sa 19.12.');
  });
  it('formatiert Zeitfenster über Mitternacht', () => {
    expect(formatWindow(now, now + 6.5 * H, now)).toBe('heute 20:00 – morgen 02:30');
    expect(formatWindow(now, now, now)).toBe('heute 20:00');
    expect(formatWindow(now, now + 30 * MIN, now, new Date(2026, 11, 16).getTime())).toBe('20:00–20:30');
  });
  it('erkennt Nachtzeiten', () => {
    expect(isNight(atDayTime(now, 1, '02:30'))).toBe(true);
    expect(isNight(atDayTime(now, 1, '08:00'))).toBe(false);
  });
  it('baut Zeitpunkte sommerzeitfest', () => {
    const d = new Date(atDayTime(new Date(2027, 2, 27, 12).getTime(), 1, '12:30'));
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([28, 12, 30]);
  });
});

describe('Kalenderexport', () => {
  const s = computeSchedule(krapfen, 'ende', atDayTime(now, 1, '12:30'));
  it('erinnert bei Warteschritten an das Ende der Wartezeit', () => {
    const [ev] = scheduleToEvents(krapfen, s, 1, ['s4']);
    const step = s.steps.find((x) => x.stepId === 's4')!;
    expect(ev.start).toBe(step.end.from);
    expect(ev.title).toBe('Krapfen mit Kühlschrankgare: Kühlschrankgare vorbei → Teilen und rund schleifen');
  });
  it('erinnert bei aktiven Schritten an den Beginn, mit skaliertem Text', () => {
    const [ev] = scheduleToEvents(krapfen, s, 0.5, ['s1']);
    expect(ev.start).toBe(s.steps[0].start.from);
    expect(ev.description).toContain('250 g Weizenmehl Type 550');
  });
  it('erzeugt gültiges iCalendar mit UTC-Zeiten und Erinnerung', () => {
    const ics = buildIcs(scheduleToEvents(krapfen, s, 1), now);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(10);
    expect(ics).toMatch(/DTSTART:\d{8}T\d{6}Z/);
    expect(ics).toContain('TRIGGER:PT0S');
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it('maskiert Sonderzeichen und faltet lange Zeilen', () => {
    expect(escapeText('a,b;c\nd')).toBe('a\\,b\;c\\nd');
    const folded = foldLine('SUMMARY:' + 'ä'.repeat(60));
    expect(folded.split('\r\n ').join('')).toBe('SUMMARY:' + 'ä'.repeat(60));
  });
});

describe('Kalendereinträge sind kurz und nennen die Spanne', () => {
  const s = computeSchedule(krapfen, 'ende', atDayTime(now, 1, '12:30'));
  it('aktiver Schritt dauert so lang wie der Schritt, Spanne steht im Text', () => {
    const [ev] = scheduleToEvents(krapfen, s, 1, ['s1']);
    expect(ev.end - ev.start).toBe(360_000);
    expect(ev.description).toMatch(/Beginn zwischen 16\.12\. 14:05 und 16\.12\. 20:37/);
  });
  it('Warteschritt wird ein 15-Minuten-Eintrag am frühesten Ende', () => {
    const fwd = computeSchedule(krapfen, 'start', now);
    const [ev] = scheduleToEvents(krapfen, fwd, 1, ['s4']);
    expect(ev.end - ev.start).toBe(15 * 60_000);
    expect(ev.description).toMatch(/Weiter zwischen/);
  });
});

import { defaultPrefs } from './schedulePrefs';
describe('Standard-Zeitplan', () => {
  it('wählt bei langen Rezepten den ersten machbaren Tag', () => {
    const late = new Date(2026, 11, 16, 22, 30).getTime();
    const p = defaultPrefs(krapfen, late);
    expect(p.mode).toBe('ende');
    expect(dayLabel(p.anchor, late)).toBe('übermorgen');
    const early = new Date(2026, 11, 16, 9, 0).getTime();
    expect(dayLabel(defaultPrefs(krapfen, early).anchor, early)).toBe('morgen');
  });
  it('startet kurze Rezepte ab jetzt', () => {
    expect(defaultPrefs(simple, now)).toEqual({ mode: 'start', anchor: now });
  });
});
