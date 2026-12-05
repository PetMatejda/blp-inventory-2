// "Co je nového": a short card shown once per account after an update, with
// everything released since the person confirmed it last.
// Content: src/data/whatsNew.js. Whether to show it: InventoryContext (whatsNewPending).
import React, { useEffect } from 'react';
import { Home, SquareKanban, Plus, CircleUserRound, Clock, Sparkles, BookOpen, Check, GripVertical, Truck, ShoppingCart, Bell } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useBackLayer } from '../../hooks/useBackLayer';
import { WHATS_NEW } from '../../data/whatsNew';

const ICONS = { home: Home, tasks: SquareKanban, plus: Plus, menu: CircleUserRound, clock: Clock, grip: GripVertical, truck: Truck, cart: ShoppingCart, bell: Bell };

export const WhatsNew = () => {
  const { whatsNewPending, whatsNew, dismissWhatsNew } = useInventory();
  useBackLayer(whatsNewPending, dismissWhatsNew);
  useEffect(() => {
    if (!whatsNewPending) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') dismissWhatsNew(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [whatsNewPending, dismissWhatsNew]);
  if (!whatsNewPending) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in">
      <div role="dialog" aria-modal="true" aria-labelledby="whats-new-title"
        className="w-full sm:max-w-md bg-card-bg border border-outline-variant rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden animate-sheet-up">
        <div className="shrink-0 px-5 pt-6 pb-5 text-white" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #065f46 100%)' }}>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" /> Nová verze
          </span>
          <h2 id="whats-new-title" className="mt-3 text-2xl font-bold leading-tight">{WHATS_NEW.title}</h2>
          <p className="mt-1 text-sm text-white/80">{whatsNew.lead}</p>
        </div>

        <ul className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 flex flex-col gap-3.5">
          {whatsNew.items.map((it) => {
            const Icon = ICONS[it.icon] || Sparkles;
            return (
              <li key={it.title} className="flex items-start gap-3">
                <span className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${it.color}26`, color: it.color }}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-base font-bold text-on-surface leading-snug">{it.title}</span>
                  <span className="block text-sm text-on-surface-variant leading-snug">{it.text}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="shrink-0 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-outline-variant flex flex-col gap-2">
          <button type="button" onClick={dismissWhatsNew} autoFocus
            className="h-14 rounded-2xl bg-primary text-on-primary text-base font-bold flex items-center justify-center gap-2 shadow active:scale-[0.98]">
            <Check className="w-5 h-5" /> Rozumím, jdu na to
          </button>
          <a href="/navod.html#novinky" target="_blank" rel="noopener" onClick={dismissWhatsNew}
            className="h-11 rounded-xl text-sm font-semibold text-primary flex items-center justify-center gap-1.5">
            <BookOpen className="w-4 h-4" /> Celý návod
          </a>
        </div>
      </div>
    </div>
  );
};
