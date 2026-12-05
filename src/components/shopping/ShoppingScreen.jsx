// Nákup: what the company ran out of. "Přidat" bottom right (as everywhere)
// opens a sheet that stays open – type and Enter, or tap chips, several in a
// row; in the shop tap a row to tick it off. Rules: src/domain/shopping.js.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ShoppingCart, Plus, Check, X } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { Sheet, useDialogs } from '../common/Dialogs';
import { AddButton, addButtonCls } from '../common/AddButton';
import { groupShopping, suggestions, NAME_MAX, NOTE_MAX } from '../../domain/shopping';

const fmtWhen = (iso) => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? 'dnes' : days === 1 ? 'včera' : `${d.getDate()}. ${d.getMonth() + 1}.`;
};

export const ShoppingScreen = () => {
  const { shopping = [], addShoppingItem, toggleShoppingBought, removeShoppingItem, navFocus, setNavFocus } = useInventory();
  const { toast } = useDialogs();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState([]);
  const input = useRef(null);

  // From Přidat › Koupit: start typing right away.
  useEffect(() => {
    if (navFocus?.type !== 'shoppingAdd') return;
    setAdding(true);
    setNavFocus(null);
  }, [navFocus, setNavFocus]);

  const { toBuy, bought } = useMemo(() => groupShopping(shopping), [shopping]);
  const chips = useMemo(() => suggestions(shopping), [shopping]);

  const add = (what, withNote = '') => {
    const r = addShoppingItem({ name: what, note: withNote });
    if (r.error) { setError(r.error); return false; }
    setError('');
    if (r.duplicate) toast({ text: `${r.duplicate.name} už na seznamu je.` });
    else setAdded((list) => [...list, r.item.name]);
    return true;
  };
  const submit = (e) => {
    e.preventDefault();
    if (add(name, note)) { setName(''); setNote(''); input.current?.focus(); }
  };
  const toggle = (it) => {
    const r = toggleShoppingBought(it.id);
    if (r) toast({ text: `${r.bought ? 'Koupeno' : 'Zpět na seznam'}: ${it.name}`, actionLabel: 'Vrátit', onAction: r.undo });
  };
  const closeSheet = () => { setAdding(false); setAdded([]); setName(''); setNote(''); setError(''); };
  const remove = (it) => {
    const r = removeShoppingItem(it.id);
    if (r) toast({ text: `Smazáno: ${it.name}`, actionLabel: 'Vrátit', onAction: r.undo });
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-4 flex flex-col gap-3 pb-28">
      <h1 className="text-xl font-bold text-on-surface flex items-center gap-2">
        <ShoppingCart className="w-6 h-6 text-primary" /> Nákup
      </h1>

      <section aria-label="Koupit" className="flex flex-col gap-2">
        <h2 className="text-sm font-bold tracking-wide text-on-surface px-1 pt-1 uppercase">Koupit <span className="font-mono text-on-surface-variant">{toBuy.length}</span></h2>
        {toBuy.length === 0 && (
          <div className="bg-card-bg border border-outline-variant rounded-2xl p-6 text-center text-on-surface-variant flex flex-col items-center gap-2">
            <ShoppingCart className="w-10 h-10 text-outline/50" />
            <p className="text-base">Nic nechybí.</p>
            <p className="text-sm">Když něco dojde, klepni na Přidat. Kdo pojede na nákup, odškrtne to.</p>
          </div>
        )}
        {toBuy.map((it) => (
          <div key={it.id} className="bg-card-bg border border-outline-variant rounded-2xl overflow-hidden flex items-stretch">
            <button type="button" onClick={() => toggle(it)} aria-label={`Koupeno: ${it.name}`}
              className="flex-1 min-w-0 min-h-[60px] px-3 py-2 flex items-center gap-3 text-left active:bg-surface-container">
              <span className="w-7 h-7 rounded-lg border-2 border-outline shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-base font-semibold text-on-surface break-words">{it.name}</span>
                <span className="block text-sm text-on-surface-variant truncate">
                  {[it.note, [it.addedByName, fmtWhen(it.createdAt)].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
            <button type="button" onClick={() => remove(it)} aria-label={`Smazat ze seznamu: ${it.name}`}
              className="w-11 shrink-0 flex items-center justify-center text-outline border-l border-outline-variant/40 active:bg-surface-container">
              <X className="w-5 h-5" />
            </button>
          </div>
        ))}
      </section>

      {bought.length > 0 && (
        <section aria-label="Koupeno" className="flex flex-col gap-2">
          <h2 className="text-sm font-bold tracking-wide text-on-surface-variant px-1 pt-2 uppercase">Koupeno <span className="font-mono">{bought.length}</span></h2>
          {bought.map((it) => (
            <div key={it.id} className="bg-card-bg border border-outline-variant/60 rounded-2xl overflow-hidden flex items-stretch">
              <button type="button" onClick={() => toggle(it)} aria-label={`Vrátit na seznam: ${it.name}`}
                className="flex-1 min-w-0 min-h-[52px] px-3 py-2 flex items-center gap-3 text-left opacity-80 active:bg-surface-container">
                <span className="w-7 h-7 rounded-lg bg-secondary text-on-secondary flex items-center justify-center shrink-0" aria-hidden="true"><Check className="w-5 h-5 stroke-[3]" /></span>
                <span className="min-w-0">
                  <span className="block text-base text-on-surface-variant line-through break-words">{it.name}</span>
                  <span className="block text-sm text-on-surface-variant truncate">{[it.boughtByName, fmtWhen(it.boughtAt)].filter(Boolean).join(', ')}</span>
                </span>
              </button>
              <button type="button" onClick={() => remove(it)} aria-label={`Smazat: ${it.name}`}
                className="w-11 shrink-0 flex items-center justify-center text-outline border-l border-outline-variant/40 active:bg-surface-container">
                <X className="w-5 h-5" />
              </button>
            </div>
          ))}
        </section>
      )}

      <AddButton onClick={() => setAdding(true)} aria-label="Přidat na nákupní seznam" />

      {adding && (
        <Sheet title="Co došlo?" subtitle="Nákup" onClose={closeSheet}>
          <form onSubmit={submit} className="flex flex-col gap-2">
            <input
              ref={input}
              autoFocus
              value={name}
              onChange={(e) => { setName(e.target.value); setError(''); }}
              maxLength={NAME_MAX}
              enterKeyHint="done"
              aria-label="Co došlo"
              placeholder="Třeba kafe"
              className="h-12 px-3 rounded-xl border border-outline-variant bg-surface-container text-on-surface text-base placeholder:text-on-surface-variant"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={NOTE_MAX}
              aria-label="Poznámka"
              placeholder="Poznámka: kolik, jaký (nepovinné)"
              className="h-11 px-3 rounded-xl border border-outline-variant bg-surface-container text-on-surface text-sm placeholder:text-on-surface-variant"
            />
            {error && <p role="alert" className="text-sm font-semibold text-error">{error}</p>}
            <button type="submit" className={`${addButtonCls} justify-center shadow-none`}>
              <Plus className="w-6 h-6 stroke-[2.5]" /> Přidat na seznam
            </button>
          </form>

          {chips.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Často kupované">
              {chips.map((c) => (
                <button key={c} type="button" onClick={() => add(c)}
                  className="min-h-[40px] px-3 rounded-full border border-outline-variant bg-card-bg text-on-surface text-sm font-semibold flex items-center gap-1 active:scale-95">
                  <Plus className="w-4 h-4 text-secondary" /> {c}
                </button>
              ))}
            </div>
          )}

          {added.length > 0 && (
            <p role="status" className="text-sm text-on-surface-variant flex items-start gap-1.5">
              <Check className="w-4 h-4 text-secondary shrink-0 mt-0.5" /> Přidáno: {added.join(', ')}
            </p>
          )}
          <button type="button" onClick={closeSheet} className="h-12 rounded-xl border border-outline-variant text-on-surface font-semibold text-base active:bg-surface-container">
            Hotovo
          </button>
        </Sheet>
      )}
    </div>
  );
};
