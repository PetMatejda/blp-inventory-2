// The one way to add something: "Přidat" floating bottom right, the same on
// every screen (Přehled, Balení, Úkoly, Nákup, Auta, Osobní › Moje). What it opens – a menu or
// a form – is up to the screen.
import React from 'react';
import { Plus, X } from 'lucide-react';

/** Where things float above the bottom bar. */
export const ABOVE_BOTTOM_BAR = 'calc(4.5rem + env(safe-area-inset-bottom) + 0.5rem)';

export const addButtonCls = 'h-14 pl-4 pr-5 rounded-2xl bg-primary text-on-primary font-bold text-base flex items-center gap-2 shadow-2xl active:scale-95';

export const AddButton = ({ onClick, label = 'Přidat', open = false, floating = true, ...rest }) => (
  <button
    type="button"
    onClick={onClick}
    className={`${addButtonCls} ${floating ? 'fixed right-4 z-30' : ''}`}
    style={floating ? { bottom: ABOVE_BOTTOM_BAR } : undefined}
    {...rest}
  >
    {open ? <X className="w-6 h-6 stroke-[2.5]" /> : <Plus className="w-6 h-6 stroke-[2.5]" />} {open ? 'Zavřít' : label}
  </button>
);
