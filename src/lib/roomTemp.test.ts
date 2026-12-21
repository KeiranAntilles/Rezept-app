import { describe, expect, it } from 'vitest';
import { applyRoomTemp, describeFactor, hasTempSteps, proofFactor, roundDuration, stepRefTemp, clampRoomTemp } from './roomTemp';
import { validateRecipe } from './schema';
import krapfenJson from '../data/krapfen.json';
import { computeSchedule } from './schedule';

const krapfen = validateRecipe(krapfenJson).recipe!;
const step = (id: string) => krapfen.steps.find((s) => s.id === id)!;

describe('Gehzeit nach Raumtemperatur', () => {
  it('halbiert je 5 °C wärmer und verdoppelt je 5 °C kälter, stufenlos dazwischen', () => {
    expect(proofFactor(22, 22)).toBe(1);
    expect(proofFactor(27, 22)).toBeCloseTo(0.5);
    expect(proofFactor(17, 22)).toBeCloseTo(2);
    expect(proofFactor(32, 22)).toBeCloseTo(0.25);
    expect(proofFactor(24.5, 22)).toBeCloseTo(Math.SQRT1_2);
  });

  it('erkennt Gehschritte bei Raumtemperatur im Hefeteig, nicht die Kühlschrankgare', () => {
    expect(hasTempSteps(krapfen)).toBe(true);
    expect(stepRefTemp(krapfen, step('s3'))).toBe(22); // Anspringen lassen bei Raumtemperatur
    expect(stepRefTemp(krapfen, step('s4'))).toBeNull(); // Kühlschrankgare
    expect(stepRefTemp(krapfen, step('s6'))).toBe(22); // Zweite Gare
    expect(stepRefTemp(krapfen, step('s1'))).toBeNull(); // aktiv
  });

  it('nutzt room_temp_ref aus dem Rezept und lässt sich mit false abschalten', () => {
    const r = validateRecipe({
      title: 'Brot',
      base_servings: 1,
      ingredients: [],
      steps: [
        { id: 'a', title: 'Stückgare', content: 'gehen lassen', type: 'warten', duration_min: 3600, room_temp_ref: 24 },
        { id: 'b', title: 'Gare', content: 'bei Raumtemperatur', type: 'warten', duration_min: 3600, room_temp_ref: false },
        { id: 'c', title: 'Gare', content: 'bei Raumtemperatur', type: 'warten', duration_min: 3600 },
      ],
    }).recipe!;
    expect(stepRefTemp(r, r.steps[0])).toBe(24);
    expect(stepRefTemp(r, r.steps[1])).toBeNull();
    expect(stepRefTemp(r, r.steps[2])).toBeNull(); // kein Hefe-Rezept
    expect(applyRoomTemp(r, 29).steps[0].duration_min).toBe(1800);
  });

  it('passt die Dauern an und merkt sich die Originalwerte', () => {
    const warm = applyRoomTemp(krapfen, 27);
    const s6 = warm.steps.find((s) => s.id === 's6')!;
    expect(s6.duration_min).toBe(3600);
    expect(s6.duration_max).toBe(4500);
    expect(s6.temp).toMatchObject({ ref: 22, room: 27, orig_min: 7200, orig_max: 9000 });
    expect(warm.steps.find((s) => s.id === 's3')!.duration_min).toBe(900);
    expect(warm.steps.find((s) => s.id === 's4')!.duration_min).toBe(43200);

    const cold = applyRoomTemp(krapfen, 17);
    expect(cold.steps.find((s) => s.id === 's6')!.duration_min).toBe(14400);
    expect(cold.steps.find((s) => s.id === 's6')!.duration_max).toBe(18000);
  });

  it('lässt bei Bezugstemperatur alles gleich, markiert die Schritte aber', () => {
    const same = applyRoomTemp(krapfen, 22);
    const s6 = same.steps.find((s) => s.id === 's6')!;
    expect(s6.duration_min).toBe(7200);
    expect(s6.duration_max).toBe(9000);
    expect(s6.temp?.factor).toBe(1);
  });

  it('der Zeitplan rechnet mit den angepassten Zeiten', () => {
    const t = new Date(2026, 11, 21, 8, 0).getTime();
    const normal = computeSchedule(krapfen, 'start', t);
    const warm = computeSchedule(applyRoomTemp(krapfen, 27), 'start', t);
    // s3: 30 → 15 Min., s6: 2–2½ Std. → 1–1¼ Std.
    expect(normal.end.from - warm.end.from).toBe((15 * 60 + 3600) * 1000);
  });

  it('rundet sinnvoll und begrenzt die Einstellung', () => {
    expect(roundDuration(1234)).toBe(1260);
    expect(roundDuration(5000)).toBe(5100);
    expect(roundDuration(10)).toBe(60);
    expect(clampRoomTemp(50)).toBe(35);
    expect(clampRoomTemp(3)).toBe(10);
    expect(clampRoomTemp(23.3)).toBe(23.5);
    expect(describeFactor(0.5)).toBe('halb so lang');
    expect(describeFactor(2)).toBe('doppelt so lang');
    expect(describeFactor(proofFactor(24, 22))).toBe('24 % kürzer');
  });

  it('Rezepte ohne Gehschritte bleiben dasselbe Objekt', () => {
    const r = validateRecipe({ title: 'Salat', base_servings: 2, ingredients: [], steps: [{ title: 'Mischen', content: '', type: 'aktiv' }] }).recipe!;
    expect(applyRoomTemp(r, 30)).toBe(r);
  });
});
