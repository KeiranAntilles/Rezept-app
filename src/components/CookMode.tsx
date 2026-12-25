import { useEffect, useRef, useState } from 'preact/hooks';
import type { Recipe } from '../lib/schema';
import { useStore } from '../lib/store';
import { progress, getProgress, updateProgress, goTo, setDone, nextOpenIndex, resetProgress, startSession, setSessionServings } from '../lib/progress';
import { detectSwipe } from '../lib/swipe';
import { keepScreenOn, releaseScreen, wakeState } from '../lib/wakeLock';
import { saveServings, servingsVersion } from '../data/recipes';
import { formatIngredientQuantity, scaleFactor } from '../lib/scale';
import { formatDurationRange } from '../lib/duration';
import { formatWindow } from '../lib/timefmt';
import { usePaneNav } from '../lib/paneNav';
import { StepContent, StepTimers } from './StepParts';
import { useSchedule } from './SchedulePlanner';
import { SessionSwitcher, sessionServings, sessionTitle } from './Sessions';
import { Videos } from './Videos';
import { RoomTempControl, TempBadge } from './RoomTempControl';

export function CookMode({ recipe, session = recipe.id, n = 1 }: { recipe: Recipe; session?: string; n?: number }) {
  useStore(progress);
  useStore(servingsVersion);
  const nav = usePaneNav();
  const root = useRef<HTMLDivElement>(null);
  const wake = useStore(wakeState);
  const stepIds = recipe.steps.map((s) => s.id);
  const prog = getProgress(session, stepIds);
  const title = sessionTitle(recipe.title, n);
  const idx = prog.current;
  const step = recipe.steps[idx];
  const isDone = prog.done.includes(step.id);
  const allDone = prog.done.length === stepIds.length;
  const servings = sessionServings(recipe, n, progress.get()[session]);
  const factor = scaleFactor(recipe.base_servings, servings);
  const changeServings = (v: number) => {
    const next = Math.max(1, Math.min(999, Math.round(v)));
    if (n > 1) setSessionServings(session, stepIds, next);
    else saveServings(recipe.id, next);
  };
  const { now, schedule } = useSchedule(recipe, session);
  const slot = schedule.steps[idx];
  const hasTimes = schedule.steps.some((s) => s.hasDuration);

  const [sheet, setSheet] = useState<string | null>(null); // null = zu, '' = offen, id = offen + markiert
  const [finished, setFinished] = useState(false);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    keepScreenOn();
    return () => releaseScreen();
  }, []);

  // beim ersten Öffnen: Durchgang als laufend merken und zum ersten offenen Schritt springen
  useEffect(() => {
    startSession(session, stepIds);
    const p = getProgress(session, stepIds);
    if (p.done.includes(stepIds[p.current])) {
      updateProgress(session, stepIds, (q) => goTo(q, nextOpenIndex(stepIds, q.done, q.current), stepIds.length, Date.now()));
    }
  }, [session]);

  const go = (i: number) => {
    updateProgress(session, stepIds, (p) => goTo(p, i, stepIds.length, Date.now()));
    (root.current?.closest('.pane-body') ?? window).scrollTo(0, 0);
  };
  const prev = () => go(idx - 1);
  const next = () => go(idx + 1);
  const doneAndNext = () => {
    updateProgress(session, stepIds, (p) => setDone(p, step.id, true, Date.now()));
    const done = [...new Set([...prog.done, step.id])];
    if (done.length === stepIds.length) return setFinished(true);
    go(nextOpenIndex(stepIds, done, idx + 1));
  };
  const undo = () => updateProgress(session, stepIds, (p) => setDone(p, step.id, false, Date.now()));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      // nebeneinander gelten die Tasten nur für die zuletzt angeklickte Spalte
      if (nav.inPane && !root.current?.closest('.pane')?.contains(document.activeElement)) return;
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
      <div class="cook" ref={root}>
        <div class="cook-finished">
          <div class="cook-finished-icon">🎉</div>
          <h1>Fertig!</h1>
          <p class="lead">Alle Schritte von „{title}“ sind erledigt. Guten Appetit!</p>
          <div class="step-actions">
            <a class="btn primary" href={nav.recipe(recipe.id)}>Zurück zum Rezept</a>
            <button class="btn" onClick={() => { resetProgress(session); startSession(session, stepIds); setFinished(false); }}>Noch einmal von vorn</button>
          </div>
          {!nav.inPane && <SessionSwitcher current={session} />}
        </div>
      </div>
    );
  }

  return (
    <div class="cook" ref={root}>
      <header class="cook-top">
        <a class="icon-btn" href={nav.recipe(recipe.id)} aria-label="Kochmodus schließen" title="Zurück zum Rezept (der Fortschritt bleibt erhalten)">{nav.inPane ? '📖' : '✕'}</a>
        <div class="cook-pos">
          {n > 1 && <span class="cook-session">{title}</span>}
          <strong>Schritt {idx + 1}</strong> von {stepIds.length}
          <span class={`wake wake-${wake}`} title="Bildschirm">
            {wake === 'an' ? '☀ bleibt an' : wake === 'nicht-unterstuetzt' ? 'Bildschirm geht evtl. aus' : ''}
          </span>
        </div>
        <button class="btn cook-ing-btn" onClick={() => setSheet('')}>Zutaten</button>
      </header>

      {!nav.inPane && <SessionSwitcher current={session} />}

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
          <TempBadge step={step} />
          {hasTimes && slot && <span class="badge">🕒 {formatWindow(slot.start.from, slot.start.to, now)}</span>}
          {isDone && <span class="badge done-badge">✓ erledigt</span>}
        </div>
        <h1 class="cook-title">{step.title}</h1>
        <StepContent recipe={recipe} step={step} factor={factor} onIngredient={(id) => setSheet(id)} class="cook-content" />
        <Videos key={step.id} recipeId={recipe.id} stepId={step.id} videos={step.videos} big />
        {step.temp && <RoomTempControl recipe={recipe} compact />}
        <StepTimers recipe={recipe} step={step} big session={session} sessionTitle={title} />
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
            <div class="servings small">
              <button class="round-btn" onClick={() => changeServings(servings - 1)} aria-label="Weniger" disabled={servings <= 1}>−</button>
              <span class="servings-value"><strong>{servings}</strong> {recipe.servings_unit}</span>
              <button class="round-btn" onClick={() => changeServings(servings + 1)} aria-label="Mehr">+</button>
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
