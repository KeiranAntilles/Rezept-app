import type { Recipe, Step } from '../lib/schema';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { tokenizeContent } from '../lib/scale';
import { markTerms, type GlossaryEntry } from '../lib/glossary';
import { formatClock, formatDuration } from '../lib/duration';
import { useStore } from '../lib/store';
import { timers, now, start, restart, remove } from '../lib/timerStore';
import { isExpired, remainingMs, timerSession } from '../lib/timers';

/** Schritttext mit skalierten, antippbaren Zutaten und erklärten Kochbegriffen. */
export function StepContent({ recipe, step, factor, onIngredient, class: cls = 'step-content' }: {
  recipe: Recipe;
  step: Step;
  factor: number;
  onIngredient: (id: string, from: Element) => void;
  class?: string;
}) {
  const tokens = tokenizeContent(step.content, recipe.ingredients, factor);
  const [entry, setEntry] = useState<GlossaryEntry | null>(null);
  const pieces = markTerms(tokens.map((t) => (
    t.kind === 'ingredient' ? { text: `${t.quantity} ${t.name}`, plain: false } : { text: t.text, plain: t.kind === 'text' }
  )));
  return (
    <>
    <p class={cls}>
      {tokens.map((t, i) => {
        if (t.kind === 'text') {
          return (
            <span key={i}>
              {pieces[i].map((p, j) => (p.entry
                ? <button key={j} type="button" class="term" aria-haspopup="dialog" onClick={() => setEntry(p.entry!)}>{p.text}</button>
                : p.text))}
            </span>
          );
        }
        if (t.kind === 'quantity') return <strong key={i} class="qty">{t.text}</strong>;
        if (t.missing) return <span key={i} class="ref-missing">{t.name}</span>;
        return (
          <a key={i} class="ing-ref" href={`#ing-${t.id}`} onClick={(e) => { e.preventDefault(); onIngredient(t.id, e.currentTarget as Element); }}>
            {t.quantity && <strong>{t.quantity}</strong>}
            {!t.amountOnly && <>{t.quantity ? ' ' : ''}{t.name}</>}
          </a>
        );
      })}
    </p>
    {entry && <TermDialog entry={entry} onClose={() => setEntry(null)} />}
    </>
  );
}

/** Erklärung eines Kochbegriffs am unteren Rand. Schließt per ✕, Escape oder Tippen daneben. */
function TermDialog({ entry, onClose }: { entry: GlossaryEntry; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => ref.current?.showModal(), []);
  // Wischen und Pfeiltasten sollen im Kochmodus nicht den Schritt wechseln, solange die Erklärung offen ist
  const stop = (e: Event) => e.stopPropagation();
  return (
    <dialog ref={ref} class="term-dialog" aria-label={entry.term} onClose={onClose} onKeyDown={stop} onPointerDown={stop} onPointerUp={stop}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      <div class="term-body">
        <div class="sheet-head">
          <h2>{entry.term}</h2>
          <button type="button" class="icon-btn" onClick={() => ref.current?.close()} aria-label="Schließen">✕</button>
        </div>
        <p>{entry.text}</p>
      </div>
    </dialog>
  );
}

/** Laufende Timer des Schritts und Knöpfe zum Starten. */
export function StepTimers({ recipe, step, big = false, session = recipe.id, sessionTitle = recipe.title }: {
  recipe: Recipe;
  step: Step;
  big?: boolean;
  /** Kochdurchgang, zu dem die Timer gehören (Standard: Durchgang 1) */
  session?: string;
  sessionTitle?: string;
}) {
  const all = useStore(timers);
  const n = useStore(now);
  const mine = all.filter((t) => timerSession(t) === session && t.stepId === step.id);
  const durations = [step.duration_min, step.duration_max].filter((d): d is number => !!d);
  const startWith = (sec: number) =>
    start({
      recipeId: recipe.id,
      recipeTitle: sessionTitle,
      ...(session !== recipe.id ? { sessionKey: session } : {}),
      stepId: step.id,
      label: step.title,
      durationSec: sec,
    });

  return (
    <>
      {mine.length > 0 && (
        <ul class={`step-timers ${big ? 'big' : ''}`}>
          {mine.map((t) => {
            const done = isExpired(t, n);
            return (
              <li key={t.id} class={done ? 'ringing' : ''}>
                <span class="step-timer-time">{done ? 'Fertig!' : formatClock(remainingMs(t, n))}</span>
                <button class="chip-btn" onClick={() => restart(t.id)}>Neu starten</button>
                <button class={`chip-btn ${done ? 'primary' : ''}`} onClick={() => remove(t.id)}>{done ? 'Aus' : 'Stopp'}</button>
              </li>
            );
          })}
        </ul>
      )}
      {durations.length > 0 && (
        <div class="step-actions">
          {durations.map((d) => (
            <button key={d} class={`btn timer-btn ${big ? 'big' : ''}`} onClick={() => startWith(d)}>
              ⏱ {durations.length > 1 ? formatDuration(d) : `Timer starten (${formatDuration(d)})`}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
