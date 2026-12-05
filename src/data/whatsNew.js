// "Co je nového": shown once per account after an update (WhatsNew.jsx).
// To announce a new version, change `version` and rewrite the items –
// keep it to a handful of short lines, nobody reads more.
export const WHATS_NEW = {
  version: '2026-12-07',
  title: 'Co je nového',
  lead: 'Nákupní seznam a tři drobnosti v Úkolech a ve zvonku:',
  items: [
    { icon: 'cart', color: '#10b981', title: 'Nákup', text: 'Něco došlo? Přidat › Koupit. Kdo jede na nákup, najde seznam na Přehledu nebo v menu pod svou fotkou.' },
    { icon: 'grip', color: '#f59e0b', title: 'Pořadí úkolů = priorita', text: 'Chyť úkol za tečky vpravo a potáhni nahoru nebo dolů. Co je výš, dělá se dřív.' },
    { icon: 'truck', color: '#3b82f6', title: 'STK a dálniční známky v Úkolech', text: 'Když se blíží termín, objeví se karta v K udělání. Klepni na „Vezmu si to“.' },
    { icon: 'clock', color: '#06b6d4', title: 'Docházka ve zvonku', text: 'Chybějící dny z posledního týdne najdeš i mezi upozorněními.' },
  ],
};
