// "Co je nového": shown once per account after an update (WhatsNew.jsx).
// A person sees everything released since the version they confirmed last
// (users/{uid}.newsSeen), not only the newest note – so nobody who skipped a
// few days misses anything.
//
// To announce something: add a release ON TOP with a new, higher `version`
// (date-like, compared as text) and 1–3 short items. Drop releases older than
// about a month; nobody reads more than a screen.
export const RELEASES = [
  {
    version: '2026-12-14',
    items: [
      { icon: 'tasks', color: '#ef4444', title: 'Co hoří, je nahoře', text: 'Úkol po termínu nebo s termínem dnes či zítra je vždy nahoře. Ostatní si dál řadíš tažením.' },
    ],
  },
  {
    version: '2026-12-13',
    items: [
      { icon: 'home', color: '#10b981', title: 'Bez termínu i v kalendáři', text: 'V Osobní › Kalendář jsou zakázky bez data dole pod seznamem dnů, ať se na žádnou nezapomene.' },
    ],
  },
  {
    version: '2026-12-12',
    items: [
      { icon: 'clock', color: '#3b82f6', title: 'Docházka přes Přidat', text: 'V Osobní › Moje se dnešek zapisuje tlačítkem Přidat vpravo dole, stejně jako úkol nebo nákup.' },
    ],
  },
  {
    version: '2026-12-11',
    items: [
      { icon: 'home', color: '#10b981', title: 'Zakázka bez termínu', text: 'Datum už není povinné. Zakázky jsou řazené podle nejbližšího termínu, ty bez data jsou pod nimi.' },
    ],
  },
  {
    version: '2026-12-10',
    items: [
      { icon: 'plus', color: '#3b82f6', title: 'Přidat je všude stejně', text: 'Vpravo dole na Přehledu, v Balení, Úkolech, Nákupu i Autech. V Nákupu otevře okno na víc věcí za sebou.' },
    ],
  },
  {
    version: '2026-12-09',
    items: [
      { icon: 'bell', color: '#06b6d4', title: 'Míň upozornění', text: 'STK a známky jsou v Úkolech. Zvonek se ozve až týden před termínem a ztichne, když si to někdo vezme.' },
      { icon: 'clock', color: '#10b981', title: 'Docházka i o víkendu', text: 'Pracuješ v sobotu nebo ve svátek? Přehled nabídne zápis. Od 1. 1. 2027 se chybějící dny připomenou všem.' },
    ],
  },
  {
    version: '2026-12-08',
    items: [
      { icon: 'cart', color: '#10b981', title: 'Nákup je v Úkolech', text: 'Když něco došlo, je v K udělání karta Nákup. Klepnutím otevřeš seznam, „Vezmu si to“ = jedeš ty.' },
      { icon: 'plus', color: '#3b82f6', title: 'Přidat i v Úkolech', text: 'Tlačítko vpravo dole: nový úkol nebo věc na nákup.' },
    ],
  },
  {
    version: '2026-12-07',
    items: [
      { icon: 'cart', color: '#10b981', title: 'Nákup', text: 'Něco došlo? Přidat › Koupit. Kdo jede na nákup, najde seznam v Úkolech nebo v menu pod svou fotkou.' },
    ],
  },
  {
    version: '2026-12-06',
    items: [
      { icon: 'grip', color: '#f59e0b', title: 'Pořadí úkolů = priorita', text: 'Chyť úkol za tečky vpravo a potáhni nahoru nebo dolů. Co je výš, dělá se dřív.' },
      { icon: 'truck', color: '#3b82f6', title: 'STK a dálniční známky v Úkolech', text: 'Když se blíží termín, objeví se karta v K udělání. Klepni na „Vezmu si to“.' },
      { icon: 'bell', color: '#06b6d4', title: 'Docházka ve zvonku', text: 'Chybějící dny z posledního týdne najdeš i mezi upozorněními.' },
    ],
  },
  {
    version: '2026-12-05',
    items: [
      { icon: 'home', color: '#10b981', title: 'Přehled místo Zakázek', text: 'Dnešek, týden dopředu, tvoje úkoly a zakázky od té nejbližší.' },
      { icon: 'tasks', color: '#f59e0b', title: 'Úkoly', text: 'K udělání → Dělá se → Hotovo. Swipem doprava posuneš dál. Termín ohlídá zvonek.' },
      { icon: 'plus', color: '#3b82f6', title: 'Tlačítko Přidat', text: 'Nový úkol, zakázka, nákup nebo skener na jedno klepnutí.' },
      { icon: 'menu', color: '#8b5cf6', title: 'Menu pod tvou fotkou', text: 'Nákup, auta, kalendář jobů, hry, historie změn a nastavení.' },
      { icon: 'clock', color: '#06b6d4', title: 'Docházka se připomene', text: 'Přehled nabídne dnešek i dny, které ti chybí.' },
    ],
  },
];

export const WHATS_NEW = { version: RELEASES[0].version, title: 'Co je nového' };

/**
 * What a person has not seen yet: the items of every release newer than `seen`
 * (the version they confirmed last; empty = never), newest first.
 * @returns {{ items: object[], lead: string }}
 */
export function unseenNews(seen = '') {
  const items = RELEASES.filter((r) => r.version > String(seen || '')).flatMap((r) => r.items);
  const lead = !seen ? 'Aplikace má nový úvod, nástěnku úkolů a nákupní seznam. To hlavní:'
    : items.length === 1 ? 'Jedna novinka od minula:' : 'Co přibylo od minula:';
  return { items, lead };
}
