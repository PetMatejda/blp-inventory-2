// Nákup (collection `shopping`): add, tick off, remove. Rules: src/domain/shopping.js.
// No audit entries – who added and who bought is kept on the item itself.
import { validateItem, cleanItem, findOpen } from '../domain/shopping.js';

/** @param getUser () => { id, name, email } of the signed-in person */
export function createShoppingActions({ repo, getState, getUser }) {
  const now = () => new Date().toISOString();
  const all = () => getState().shopping || [];
  const find = (id) => all().find((it) => it.id === id);

  return {
    /** Returns { error }, { duplicate: item } when it already waits on the list, or { item }. */
    addItem(input) {
      const user = getUser();
      if (!user?.id) return { error: 'Nejste přihlášeni.' };
      const error = validateItem(input);
      if (error) return { error };
      const fields = cleanItem(input);
      const duplicate = findOpen(all(), fields.name);
      if (duplicate) {
        // The same thing again: only a new note is worth keeping.
        if (fields.note && fields.note !== duplicate.note) repo.update('shopping', duplicate.id, { note: fields.note });
        return { duplicate };
      }
      const id = repo.newId('shopping');
      const item = {
        id, ...fields,
        createdAt: now(), addedBy: user.id, addedByName: user.name || user.email || '',
        boughtAt: '', boughtByUid: '', boughtByName: '',
      };
      repo.set('shopping', id, item);
      return { item };
    },

    /** Bought ↔ back on the list. Returns { bought, undo } or null. */
    toggleBought(id) {
      const user = getUser();
      const old = find(id);
      if (!old) return null;
      const bought = !old.boughtAt;
      repo.update('shopping', id, bought
        ? { boughtAt: now(), boughtByUid: user?.id || '', boughtByName: user?.name || '' }
        : { boughtAt: '', boughtByUid: '', boughtByName: '' });
      return {
        bought,
        undo: () => repo.update('shopping', id, { boughtAt: old.boughtAt || '', boughtByUid: old.boughtByUid || '', boughtByName: old.boughtByName || '' }),
      };
    },

    /** Added by mistake. Returns { item, undo } or null. */
    removeItem(id) {
      const item = find(id);
      if (!item) return null;
      repo.remove('shopping', id);
      return { item, undo: () => repo.set('shopping', id, item) };
    },
  };
}
