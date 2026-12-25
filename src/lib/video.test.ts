import { describe, expect, it } from 'vitest';
import { embedUrl, formatStart, normalizeVideo, normalizeVideos, parseStart, watchUrl, youtubeId } from './video';
import { validateRecipe } from './schema';
import { serializeRecipe } from './sync';

const ID = 'M7lc1UVf-VE';
const URL_ = `https://www.youtube.com/watch?v=${ID}`;

describe('YouTube-Links', () => {
  it.each([
    URL_,
    `https://m.youtube.com/watch?app=desktop&v=${ID}&list=PL1`,
    `https://youtu.be/${ID}?si=abc`,
    `youtu.be/${ID}`,
    `https://www.youtube.com/shorts/${ID}?feature=share`,
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `Baguette formen https://youtu.be/${ID}`,
  ])('erkennt %s', (link) => {
    expect(youtubeId(link)).toBe(ID);
    expect(normalizeVideo(link)).toEqual({ url: URL_ });
  });
  it.each(['https://www.youtube.com/@kanal', 'https://youtube.com.example.org/watch?v=' + ID, 'https://youtu.be/kurz', 'nur Text'])('lehnt %s ab', (link) => {
    expect(youtubeId(link)).toBeUndefined();
  });
});

describe('Startzeit', () => {
  it('liest übliche Schreibweisen', () => {
    expect(['1:30', '90', '90s', '1m30s'].map(parseStart)).toEqual([90, 90, 90, 90]);
    expect(parseStart('1:02:03')).toBe(3723);
    expect(['', 'bald', '1:75'].map(parseStart)).toEqual([undefined, undefined, undefined]);
  });
  it('formatiert', () => {
    expect([90, 3723].map(formatStart)).toEqual(['1:30', '1:02:03']);
  });
  it('kommt aus dem Link, eine eigene Angabe geht vor', () => {
    expect(normalizeVideo(`https://youtu.be/${ID}?t=75`)?.start).toBe(75);
    expect(normalizeVideo({ url: `https://youtu.be/${ID}?t=75`, start: 0 })?.start).toBeUndefined();
    expect(watchUrl({ url: URL_, start: 75 })).toBe(`${URL_}&t=75s`);
    expect(embedUrl(ID, 75, 'https://localhost')).toContain('start=75');
  });
});

describe('Videos im Rezept', () => {
  const base = { title: 'Baguette', base_servings: 1, ingredients: [] };
  it('bleiben an Rezept und Schritt erhalten, auch in der Datei', () => {
    const v = validateRecipe({ ...base, videos: URL_, steps: [{ title: 'Formen', content: '', videos: [{ url: `https://youtu.be/${ID}`, title: 'So geht es', start: '1:30' }] }] });
    expect(v.recipe?.videos).toEqual([{ url: URL_ }]);
    expect(v.recipe?.steps[0].videos).toEqual([{ url: URL_, title: 'So geht es', start: 90 }]);
    expect(validateRecipe(JSON.parse(serializeRecipe(v.recipe!))).recipe).toEqual(v.recipe);
  });
  it('unbrauchbare Einträge fallen weg, andere Webseiten bleiben als Link', () => {
    expect(normalizeVideos(['javascript:alert(1)', 5, null])).toBeUndefined();
    expect(normalizeVideos(['https://example.org/film'])).toEqual([{ url: 'https://example.org/film' }]);
  });
});
