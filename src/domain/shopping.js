// Nákup (collection `shopping`): one shared list of things the company ran out
// of – coffee, water, toilet paper, a screwdriver. Whoever goes shopping ticks
// them off. On purpose no assignee, deadline, amount field or category.
// Pure, tested (tests/shopping.test.js).

export const NAME_MAX = 60;
export const NOTE_MAX = 80;
/** Bought things stay visible this long, then they only feed the suggestions. */
export const BOUGHT_DAYS = 3;
/** Bought things older than this are not loaded at all (see inventoryRepo.js). */
export const SHOPPING_LOAD_DAYS = 90;
/** Offered before the list has its own history. */
export const DEFAULT_SUGGESTIONS = ['Kafe', 'Voda', 'Mléko', 'Toaletní papír', 'Papírové utěrky', 'Pytle na odpadky', 'Podpalovač'];

const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const key = (s) => tidy(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const isOpen = (it) => !it.boughtAt;

export function validateItem({ name = '', note = '' } = {}) {
  const n = tidy(name);
  if (!n) return 'Napište, co je potřeba koupit.';
  if (n.length > NAME_MAX) return `Název je moc dlouhý (nejvýš ${NAME_MAX} znaků).`;
  if (tidy(note).length > NOTE_MAX) return `Poznámka je moc dlouhá (nejvýš ${NOTE_MAX} znaků).`;
  return null;
}

/** "kafe" → "Kafe"; the rest stays as typed. */
export function cleanItem({ name = '', note = '' } = {}) {
  const n = tidy(name);
  return { name: n.charAt(0).toUpperCase() + n.slice(1), note: tidy(note) };
}

/** The same thing already waiting on the list (ignores case and accents), or null. */
export const findOpen = (items = [], name = '') => items.find((it) => isOpen(it) && key(it.name) === key(name)) || null;

/**
 * The list as the screen shows it.
 * toBuy: in the order it was added; bought: newest first, only the last BOUGHT_DAYS.
 */
export function groupShopping(items = [], nowIso = new Date().toISOString()) {
  const since = new Date(new Date(nowIso).getTime() - BOUGHT_DAYS * 86400000).toISOString();
  const toBuy = items.filter(isOpen).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  const bought = items.filter((it) => !isOpen(it) && String(it.boughtAt) >= since)
    .sort((a, b) => String(b.boughtAt).localeCompare(String(a.boughtAt)));
  return { toBuy, bought };
}

/**
 * Chips under the input: what is bought most often here and is not on the list
 * now, filled up with common things until the list has a history.
 */
export function suggestions(items = [], limit = 6) {
  const open = new Set(items.filter(isOpen).map((it) => key(it.name)));
  const counts = new Map();
  for (const it of items) {
    const k = key(it.name);
    if (!k) continue;
    const c = counts.get(k) || { name: it.name, n: 0 };
    c.n += 1;
    counts.set(k, c);
  }
  const own = [...counts.entries()].sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name, 'cs')).map(([k, c]) => [k, c.name]);
  const out = [];
  const seen = new Set();
  for (const [k, name] of [...own, ...DEFAULT_SUGGESTIONS.map((n) => [key(n), n])]) {
    if (open.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(name);
    if (out.length >= limit) break;
  }
  return out;
}

/** Přehled and the side menu: how many things wait and the first few names. */
export function shoppingSummary(items = [], names = 3) {
  const { toBuy } = groupShopping(items);
  const shown = toBuy.slice(0, names).map((it) => it.name.toLowerCase());
  return { count: toBuy.length, preview: shown.join(', ') + (toBuy.length > names ? '…' : '') };
}
