import { useEffect, useRef, useState } from 'preact/hooks';
import type { Recipe } from '../lib/schema';
import { useStore } from '../lib/store';
import { progress, getProgress, updateProgress, goTo, setDone, nextOpenIndex, resetProgress } from '../lib/progress';
import { detectSwipe } from '../lib/swipe';
import { keepScreenOn, releaseScreen, wakeState } from '../lib/wakeLock';
import { loadServings } from '../data/recipes';
import { formatIngredientQuantity, scaleFactor } from '../lib/scale';
import { formatDurationRange } from '../lib/duration';
import { formatWindow } from '../lib/timefmt';
import { href } from '../lib/router';
import { StepContent, StepTimers } from './StepParts';
import { useSchedule } from './SchedulePlanner';

export function CookMode({ recipe }: { recipe: Recipe }) {
  useStore(progress);
  const wake = useStore(wakeState);
  const stepIds = recipe.steps.map((s) => s.id);
  const prog = getProgress(recipe.id, stepIds);
  const idx = prog.current;
  const step = recipe.steps[idx];
  const isDone = prog.done.includes(step.id);
  const allDone = prog.done.length === stepIds.length;
  const factor = scaleFactor(recipe.base_servings, loadServings(recipe));
  const { now, schedule } = useSchedule(recipe);
  const slot = schedule.steps[idx];
  const hasTimes = schedule.steps.some((s) => s.hasDuration);

  const [sheet, setSheet] = useState<string | null>(null); // null = zu, '' = offen, id = offen + markiert
  const [finished, setFinished] = useState(false);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    keepScreenOn();
    return () => releaseScreen();
  }, []);

  // beim ersten Öffnen zum ersten offenen Schritt springen
  useEffect(() => {
    const p = getProgress(recipe.id, stepIds);
    if (p.done.includes(stepIds[p.current])) {
      updateProgress(recipe.id, stepIds, (q) => goTo(q, nextOpenIndex(stepIds, q.done, q.current), stepIds.length, Date.now()));
    }
  }, [recipe.id]);

  const go = (i: number) => {
    updateProgress(recipe.id, stepIds, (p) => goTo(p, i, stepIds.length, Date.now()));
    window.scrollTo(0, 0);
  };
  const prev = () => go(idx - 1);
  const next = () => go(idx + 1);
  const doneAndNext = () => {
    updateProgress(recipe.id, stepIds, (p) => setDone(p, step.id, true, Date.now()));
    const done = [...new Set([...prog.done, step.id])];
    if (done.length === stepIds.length) return setFinished(true);
    go(nextOpenIndex(stepIds, done, idx + 1));
  };
  const undo = () => updateProgress(recipe.id, stepIds, (p) => setDone(p, step.id, false, Date.now()));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'Escape') setSheet(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onPointerDown = (e: PointerEvent) => {
    touch.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const onPointerUp = (e: PointerEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dir = detectSwipe(e.clientX - s.x, e.clientY - s.y, Date.now() - s.t);
    if (dir === 'next') next();
    else if (dir === 'prev') prev();
  };

  if (finished || (allDone && idx === stepIds.length - 1 && isDone)) {
    return (
      <div class="cook">
        <div class="cook-finished">
          <div class="cook-finished-icon">🎉</div>
          <h1>Fertig!</h1>
          <p class="lead">Alle Schritte von „{recipe.title}“ sind erledigt. Guten Appetit!</p>
          <div class="step-actions">
            <a class="btn primary" href={href.recipe(recipe.id)}>Zurück zum Rezept</a>
            <button class="btn" onClick={() => { resetProgress(recipe.id); setFinished(false); }}>Noch einmal von vorn</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div class="cook">
      <header class="cook-top">
        <a class="icon-btn" href={href.recipe(recipe.id)} aria-label="Kochmodus beenden" title="Beenden">✕</a>
        <div class="cook-pos">
          <strong>Schritt {idx + 1}</strong> von {stepIds.length}
          <span class={`wake wake-${wake}`} title="Bildschirm">
            {wake === 'an' ? '☀ bleibt an' : wake === 'nicht-unterstuetzt' ? 'Bildschirm geht evtl. aus' : ''}
          </span>
        </div>
        <button class="btn cook-ing-btn" onClick={() => setSheet('')}>Zutaten</button>
      </header>

      <nav class="cook-dots" aria-label="Schritte">
        {recipe.steps.map((s, i) => (
          <button
            key={s.id}
            class={`dot ${i === idx ? 'current' : ''} ${prog.done.includes(s.id) ? 'done' : ''} type-${s.type}`}
            onClick={() => go(i)}
            aria-label={`Schritt ${i + 1}: ${s.title}${prog.done.includes(s.id) ? ' (erledigt)' : ''}`}
          />
        ))}
      </nav>

      <main class="cook-main" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <div class="cook-meta">
          <span class={`badge ${step.type}`}>{step.type === 'aktiv' ? 'Aktiv' : 'Warten'}</span>
          {step.duration_min && <span class="badge">{formatDurationRange(step.duration_min, step.duration_max)}</span>}
          {step.repeat && step.repeat > 1 && <span class="badge">{step.repeat}×</span>}
          {hasTimes && slot && <span class="badge">🕒 {formatWindow(slot.start.from, slot.start.to, now)}</span>}
          {isDone && <span class="badge done-badge">✓ erledigt</span>}
        </div>
        <h1 class="cook-title">{step.title}</h1>
        <StepContent recipe={recipe} step={step} factor={factor} onIngredient={(id) => setSheet(id)} class="cook-content" />
        <StepTimers recipe={recipe} step={step} big />
        {isDone && <button class="link-btn" onClick={undo}>Haken entfernen</button>}
      </main>

      <footer class="cook-bottom">
        <button class="btn cook-nav" onClick={prev} disabled={idx === 0} aria-label="Vorheriger Schritt">←</button>
        <button class="btn primary cook-done" onClick={doneAndNext}>
          {prog.done.filter((d) => d !== step.id).length === stepIds.length - 1 ? '✓ Fertig!' : '✓ Erledigt, weiter'}
        </button>
        <button class="btn cook-nav" onClick={next} disabled={idx === stepIds.length - 1} aria-label="Nächster Schritt">→</button>
      </footer>

      {sheet !== null && (
        <div class="sheet-backdrop" onClick={() => setSheet(null)}>
          <section class="sheet" role="dialog" aria-label="Zutaten" onClick={(e) => e.stopPropagation()}>
            <div class="sheet-head">
              <h2>Zutaten</h2>
              <button class="icon-btn" onClick={() => setSheet(null)} aria-label="Schließen">✕</button>
            </div>
            <ul class="ingredients">
              {recipe.ingredients.map((i) => (
                <li key={i.id} class={sheet === i.id ? 'highlight' : ''}>
                  <span class="ing-qty">{formatIngredientQuantity(i, factor)}</span>
                  <span class="ing-name">{i.name}{i.note && <span class="muted">, {i.note}</span>}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
