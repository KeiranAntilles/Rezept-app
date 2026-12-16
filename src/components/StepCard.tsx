import type { Recipe, Step } from '../lib/schema';
import { tokenizeContent } from '../lib/scale';
import { formatClock, formatDuration, formatDurationRange } from '../lib/duration';
import { useStore } from '../lib/store';
import { timers, now, start, restart, remove } from '../lib/timerStore';
import { isExpired, remainingMs } from '../lib/timers';
import type { ScheduledStep } from '../lib/schedule';
import { isNight } from '../lib/schedule';

interface Props {
  recipe: Recipe;
  step: Step;
  index: number;
  factor: number;
  /** Platz im aktuellen Zeitplan (falls das Rezept Dauern hat). */
  slot?: ScheduledStep;
  /** Formatierte Startzeit bzw. -spanne. */
  when?: string;
  onExport?: () => void;
}

export function StepCard({ recipe, step, index, factor, slot, when, onExport }: Props) {
  const all = useStore(timers);
  const n = useStore(now);
  const mine = all.filter((t) => t.recipeId === recipe.id && t.stepId === step.id);
  const tokens = tokenizeContent(step.content, recipe.ingredients, factor);
  const durations = [step.duration_min, step.duration_max].filter((d): d is number => !!d);

  const startWith = (sec: number) =>
    start({ recipeId: recipe.id, recipeTitle: recipe.title, stepId: step.id, label: step.title, durationSec: sec });

  return (
    <li class={`step card type-${step.type}`} id={`step-${step.id}`}>
      {when && (
        <div class="step-when">
          <span class="step-when-time">🕒 {when}{slot && isNight(slot.start.from) && <span title="Nachts"> 🌙</span>}</span>
          {onExport && <button class="icon-btn small" onClick={onExport} aria-label={`${step.title} in den Kalender`} title="In den Kalender">📅</button>}
        </div>
      )}
      <div class="step-head">
        <span class="step-num">{index + 1}</span>
        <h3>{step.title}</h3>
      </div>
      <div class="step-meta">
        <span class={`badge ${step.type}`}>{step.type === 'aktiv' ? 'Aktiv' : 'Warten'}</span>
        {step.duration_min && <span class="badge">{formatDurationRange(step.duration_min, step.duration_max)}</span>}
        {step.repeat && step.repeat > 1 && <span class="badge">{step.repeat}×</span>}
      </div>
      <p class="step-content">
        {tokens.map((t, i) => {
          if (t.kind === 'text') return <span key={i}>{t.text}</span>;
          if (t.kind === 'quantity') return <strong key={i} class="qty">{t.text}</strong>;
          if (t.missing) return <span key={i} class="ref-missing">{t.name}</span>;
          return (
            <a key={i} class="ing-ref" href={`#ing-${t.id}`} onClick={(e) => { e.preventDefault(); flashIngredient(t.id); }}>
              {t.quantity && <strong>{t.quantity}</strong>}
              {!t.amountOnly && <>{t.quantity ? ' ' : ''}{t.name}</>}
            </a>
          );
        })}
      </p>

      {mine.length > 0 && (
        <ul class="step-timers">
          {mine.map((t) => {
            const done = isExpired(t, n);
            return (
              <li key={t.id} class={done ? 'ringing' : ''}>
                <span class="step-timer-time">{done ? 'Fertig!' : formatClock(remainingMs(t, n))}</span>
                <button class="chip-btn" onClick={() => restart(t.id)}>Neu starten</button>
                <button class="chip-btn" onClick={() => remove(t.id)}>{done ? 'Aus' : 'Stopp'}</button>
              </li>
            );
          })}
        </ul>
      )}

      {durations.length > 0 && (
        <div class="step-actions">
          {durations.map((d) => (
            <button key={d} class="btn timer-btn" onClick={() => startWith(d)}>
              ⏱ {durations.length > 1 ? formatDuration(d) : `Timer starten (${formatDuration(d)})`}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

function flashIngredient(id: string) {
  const el = document.getElementById(`ing-${id}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}
