// "Co je nového": shown once per account after an update (WhatsNew.jsx).
// To announce a new version, change `version` and rewrite the items –
// keep it to a handful of short lines, nobody reads more.
export const WHATS_NEW = {
  version: '2026-12-05',
  title: 'Co je nového',
  lead: 'Aplikace má nový úvod a nástěnku úkolů. To hlavní v pěti bodech:',
  items: [
    { icon: 'home', color: '#10b981', title: 'Přehled místo Zakázek', text: 'Dnešek, týden dopředu, tvoje úkoly a zakázky od té nejbližší.' },
    { icon: 'tasks', color: '#f59e0b', title: 'Úkoly', text: 'K udělání → Dělá se → Hotovo. Swipem doprava posuneš dál. Termín ohlídá zvonek.' },
    { icon: 'plus', color: '#3b82f6', title: 'Tlačítko Přidat', text: 'Nový úkol, zakázka nebo skener na jedno klepnutí.' },
    { icon: 'menu', color: '#8b5cf6', title: 'Menu pod tvou fotkou', text: 'Auta, kalendář jobů, hry, historie změn a nastavení.' },
    { icon: 'clock', color: '#06b6d4', title: 'Docházka se připomene', text: 'Přehled nabídne dnešek i dny, které ti chybí.' },
  ],
};
