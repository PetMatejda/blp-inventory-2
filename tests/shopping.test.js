import { describe, it, expect, beforeEach } from 'vitest';
import { validateItem, cleanItem, findOpen, groupShopping, suggestions, shoppingSummary, DEFAULT_SUGGESTIONS } from '../src/domain/shopping.js';
import { createShoppingActions } from '../src/services/shoppingActions.js';
import { createMemoryRepo } from './memoryRepo.js';

const NOW = '2026-12-07T10:00:00.000Z';

describe('Nákup › pravidla', () => {
  it('checks and tidies what was typed', () => {
    expect(validateItem({ name: '  ' })).toBeTruthy();
    expect(validateItem({ name: 'x'.repeat(61) })).toBeTruthy();
    expect(validateItem({ name: 'kafe' })).toBeNull();
    expect(cleanItem({ name: '  toaletní   papír ', note: ' 2 balení ' })).toEqual({ name: 'Toaletní papír', note: '2 balení' });
  });

  it('finds the same thing waiting, whatever the case and accents', () => {
    const items = [{ id: 'a', name: 'Mléko', boughtAt: '' }, { id: 'b', name: 'Kafe', boughtAt: '2026-12-01T10:00:00.000Z' }];
    expect(findOpen(items, 'mleko')?.id).toBe('a');
    expect(findOpen(items, 'kafe')).toBeNull();
  });

  it('shows what to buy in the order added and only what was bought lately', () => {
    const items = [
      { id: 'b', name: 'Voda', createdAt: '2026-12-06T10:00:00.000Z', boughtAt: '' },
      { id: 'a', name: 'Kafe', createdAt: '2026-12-05T10:00:00.000Z', boughtAt: '' },
      { id: 'c', name: 'Mléko', boughtAt: '2026-12-06T12:00:00.000Z' },
      { id: 'd', name: 'Pytle', boughtAt: '2026-12-07T08:00:00.000Z' },
      { id: 'e', name: 'Šroubovák', boughtAt: '2026-11-20T08:00:00.000Z' },
    ];
    const r = groupShopping(items, NOW);
    expect(r.toBuy.map((i) => i.id)).toEqual(['a', 'b']);
    expect(r.bought.map((i) => i.id)).toEqual(['d', 'c']);
    expect(shoppingSummary(items)).toEqual({ count: 2, preview: 'kafe, voda' });
    expect(shoppingSummary([]).count).toBe(0);
  });

  it('suggests what is bought most often and is not on the list now', () => {
    const bought = (name) => ({ name, boughtAt: '2026-12-01T10:00:00.000Z' });
    const items = [bought('Gaffa'), bought('gaffa'), bought('Baterie AA'), { name: 'Kafe', boughtAt: '' }];
    const s = suggestions(items, 4);
    expect(s.slice(0, 2)).toEqual(['Gaffa', 'Baterie AA']);
    expect(s).not.toContain('Kafe');
    expect(s).toHaveLength(4);
    expect(suggestions([], 3)).toEqual(DEFAULT_SUGGESTIONS.slice(0, 3));
  });
});

describe('Nákup › akce', () => {
  let mem;
  let actions;
  const list = () => mem.all('shopping');
  beforeEach(() => {
    mem = createMemoryRepo({ shopping: [] });
    actions = createShoppingActions({ repo: mem.repo, getState: mem.state, getUser: () => ({ id: 'me', name: 'Petr' }) });
  });

  it('adds a thing once; the same again only updates the note', () => {
    const { item } = actions.addItem({ name: 'kafe' });
    expect(list()).toEqual([expect.objectContaining({ id: item.id, name: 'Kafe', addedBy: 'me', addedByName: 'Petr', boughtAt: '' })]);
    expect(actions.addItem({ name: 'KAFE', note: '2 balení' }).duplicate.id).toBe(item.id);
    expect(list()).toHaveLength(1);
    expect(list()[0].note).toBe('2 balení');
    expect(actions.addItem({ name: '' }).error).toBeTruthy();
  });

  it('ticks off, undoes and removes', () => {
    const { item } = actions.addItem({ name: 'Voda' });
    const r = actions.toggleBought(item.id);
    expect(r.bought).toBe(true);
    expect(list()[0]).toMatchObject({ boughtByUid: 'me', boughtByName: 'Petr' });
    expect(list()[0].boughtAt).toBeTruthy();
    r.undo();
    expect(list()[0]).toMatchObject({ boughtAt: '', boughtByUid: '' });
    const gone = actions.removeItem(item.id);
    expect(list()).toEqual([]);
    gone.undo();
    expect(list()).toHaveLength(1);
    expect(actions.toggleBought('nope')).toBeNull();
  });
});
