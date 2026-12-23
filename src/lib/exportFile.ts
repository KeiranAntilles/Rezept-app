import type { Recipe } from './schema';
import { Device, isAndroidApp } from './native';
import { fileNameFor, serializeRecipe } from './sync';

/**
 * Rezept als .json-Datei weitergeben. Auf Handy/iPad öffnet sich das Teilen-Menü
 * (z. B. „In Dateien sichern“), sonst lädt der Browser die Datei herunter.
 */
export async function exportRecipe(recipe: Recipe): Promise<void> {
  const name = fileNameFor(recipe);
  const text = serializeRecipe(recipe);
  if (isAndroidApp) return Device.shareFile({ name, text, mime: 'application/json' });
  const file = new File([text], name, { type: 'application/json' });
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: recipe.title });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      // sonst auf Herunterladen ausweichen
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
