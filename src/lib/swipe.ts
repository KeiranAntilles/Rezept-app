/** Erkennt eine waagerechte Wischgeste. Gibt 'next' (nach links gewischt), 'prev' oder null zurück. */
export function detectSwipe(dx: number, dy: number, dtMs: number): 'next' | 'prev' | null {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (dtMs > 800) return null; // zu langsam: eher Scrollen oder Lesen
  if (absX < 60) return null; // zu kurz
  if (absX < absY * 1.5) return null; // eher senkrecht
  return dx < 0 ? 'next' : 'prev';
}
