import type { Recipe, Step } from '../lib/schema';
import { useStore } from '../lib/store';
import { roomTemp, setRoomTemp, MIN_ROOM_TEMP, MAX_ROOM_TEMP, describeFactor } from '../lib/roomTemp';
import { formatDurationRange } from '../lib/duration';

function fmtTemp(t: number): string {
  return `${String(t).replace('.', ',')} °C`;
}

/** Regler für die Raumtemperatur. Wird nur bei Rezepten mit temperaturabhängigen Gehzeiten gezeigt. */
export function RoomTempControl({ recipe, compact = false }: { recipe: Recipe; compact?: boolean }) {
  const t = useStore(roomTemp);
  const temps = recipe.steps.filter((s) => s.temp);
  if (!temps.length) return null;
  const ref = temps[0].temp!.ref;
  const factor = temps[0].temp!.factor;
  return (
    <div class={`roomtemp ${compact ? 'compact' : 'card'}`}>
      <div class="roomtemp-row">
        <span class="roomtemp-label">{compact ? '🌡 Raum' : '🌡 Raumtemperatur'}</span>
        <button class="round-btn" onClick={() => setRoomTemp(t - 1)} disabled={t <= MIN_ROOM_TEMP} aria-label="Kälter">−</button>
        <strong class="roomtemp-value" aria-live="polite">{fmtTemp(t)}</strong>
        <button class="round-btn" onClick={() => setRoomTemp(t + 1)} disabled={t >= MAX_ROOM_TEMP} aria-label="Wärmer">+</button>
      </div>
      {!compact && (
        <p class="muted small">
          {Math.abs(factor - 1) < 0.02
            ? `Die Gehzeiten im Rezept gelten für ${fmtTemp(ref)}. Je 5 °C wärmer halbiert sich die Gehzeit, je 5 °C kälter verdoppelt sie sich.`
            : `Gehzeiten bei Raumtemperatur sind angepasst: ${describeFactor(factor)} als im Rezept (das gilt für ${fmtTemp(ref)}). Zeitplan und Timer rechnen damit.`}
        </p>
      )}
    </div>
  );
}

/** Kleiner Hinweis an einem angepassten Schritt: „🌡 bei 26 °C (Rezept: 2–2½ Std.)“ */
export function TempBadge({ step }: { step: Step }) {
  if (!step.temp) return null;
  const changed = Math.abs(step.temp.factor - 1) >= 0.02;
  return (
    <span class="badge temp" title="Gehzeit hängt von der Raumtemperatur ab">
      🌡 {changed ? `bei ${fmtTemp(step.temp.room)}, Rezept: ${formatDurationRange(step.temp.orig_min, step.temp.orig_max)}` : 'je nach Raumtemperatur'}
    </span>
  );
}
