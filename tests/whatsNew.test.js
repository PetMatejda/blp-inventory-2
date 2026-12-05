import { describe, it, expect } from 'vitest';
import { RELEASES, WHATS_NEW, unseenNews } from '../src/data/whatsNew.js';

describe('Co je nového', () => {
  it('keeps releases newest first with unique versions', () => {
    const versions = RELEASES.map((r) => r.version);
    expect(versions).toEqual([...versions].sort().reverse());
    expect(new Set(versions).size).toBe(versions.length);
    expect(WHATS_NEW.version).toBe(versions[0]);
  });

  it('shows everything a person has not confirmed yet', () => {
    const all = RELEASES.flatMap((r) => r.items);
    expect(unseenNews('').items).toEqual(all);
    expect(unseenNews(undefined).items).toHaveLength(all.length);
    // Confirmed the first note only: the two later ones come together.
    const later = unseenNews(RELEASES[RELEASES.length - 1].version).items;
    expect(later).toEqual(RELEASES.slice(0, -1).flatMap((r) => r.items));
    expect(unseenNews(WHATS_NEW.version).items).toEqual([]);
    expect(unseenNews('2099-01-01').items).toEqual([]);
  });

  it('every item has an icon, a title and a short text', () => {
    for (const it of RELEASES.flatMap((r) => r.items)) {
      expect(it.icon && it.title && it.text).toBeTruthy();
      expect(it.text.length).toBeLessThanOrEqual(110);
    }
  });
});
