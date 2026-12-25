import type { Recipe, Step } from '../lib/schema';
import { formatDurationRange } from '../lib/duration';
import { StepContent, StepTimers } from './StepParts';
import type { ScheduledStep } from '../lib/schedule';
import { isNight } from '../lib/schedule';
import { Videos } from './Videos';
import { TempBadge } from './RoomTempControl';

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
  done: boolean;
  onToggleDone: () => void;
}

export function StepCard({ recipe, step, index, factor, slot, when, onExport, done, onToggleDone }: Props) {
  return (
    <li class={`step card type-${step.type} ${done ? 'is-done' : ''}`} id={`step-${step.id}`}>
      {when && (
        <div class="step-when">
          <span class="step-when-time">🕒 {when}{slot && isNight(slot.start.from) && <span title="Nachts"> 🌙</span>}</span>
          {onExport && <button class="icon-btn small" onClick={onExport} aria-label={`${step.title} in den Kalender`} title="In den Kalender">📅</button>}
        </div>
      )}
      <div class="step-head">
        <span class="step-num">{done ? '✓' : index + 1}</span>
        <h3>{step.title}</h3>
      </div>
      <div class="step-meta">
        <span class={`badge ${step.type}`}>{step.type === 'aktiv' ? 'Aktiv' : 'Warten'}</span>
        {step.duration_min && <span class="badge">{formatDurationRange(step.duration_min, step.duration_max)}</span>}
        {step.repeat && step.repeat > 1 && <span class="badge">{step.repeat}×</span>}
        <TempBadge step={step} />
      </div>
      <StepContent recipe={recipe} step={step} factor={factor} onIngredient={(id, from) => flashIngredient(id, from)} />
      <Videos recipeId={recipe.id} stepId={step.id} videos={step.videos} editable />
      <StepTimers recipe={recipe} step={step} />
      <label class="done-row">
        <input type="checkbox" checked={done} onChange={onToggleDone} />
        <span>{done ? 'Erledigt' : 'Als erledigt abhaken'}</span>
      </label>
    </li>
  );
}

/** Sucht nur im selben Rezept: nebeneinander können mehrere Rezepte dieselben Zutaten-IDs haben. */
export function flashIngredient(id: string, from: Element) {
  const el = from.closest('.recipe')?.querySelector<HTMLElement>(`[id="${CSS.escape(`ing-${id}`)}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}
