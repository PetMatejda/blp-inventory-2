// Přehled › Dnes: the date with the week ahead, nudges to fill in attendance
// (today and missed days), my tasks (MyTasks.jsx) and today's and tomorrow's
// calendar, above the job list. Rules: src/domain/today.js.
import React, { useMemo, useState } from 'react';
import { Clock, ChevronRight, CalendarDays, History, ShoppingCart } from 'lucide-react';
import { MyTasks } from './MyTasks';
import { useInventory } from '../../context/InventoryContext';
import { buildToday } from '../../domain/today';
import { isoDate } from '../../domain/attendance';
import { plural } from '../../domain/labels';
import { shoppingSummary } from '../../domain/shopping';
import { fmtDay, fmtDayLong } from '../personal/dates';
import { EntrySheet } from '../personal/EntrySheet';

const noYear = (text) => text.replace(/ \d{4}$/, '');
const dayTitle = (date, isToday) => `${isToday ? 'Dnes' : 'Zítra'} · ${noYear(fmtDayLong(date))}`;
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export const TodaySummary = () => {
  const { attendance, currentUser, productionCalendar, jobs, shopping, setCurrentJobId, setActiveTab, setNavFocus } = useInventory();
  const [entry, setEntry] = useState(null);
  const today = isoDate(new Date());
  const data = useMemo(
    () => buildToday({ today, uid: currentUser?.id, attendance, calendar: productionCalendar, jobs }),
    [today, currentUser?.id, attendance, productionCalendar, jobs],
  );

  const toBuy = shoppingSummary(shopping);
  const openCalendar = () => { setNavFocus({ type: 'calendar' }); setActiveTab('personal'); };
  const openItem = (it) => {
    if (it.jobId) { setCurrentJobId(it.jobId); setActiveTab('packing'); return; }
    openCalendar();
  };
  const fill = ({ date, defaults }) => setEntry({ date, ...defaults, note: '' });

  return (
    <section aria-label="Dnes" className="flex flex-col gap-3">
      {/* The date and the week ahead: a dot for every thing that happens that day. */}
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-bold text-on-surface">{capital(noYear(fmtDayLong(today)))}</h1>
        <div className="grid grid-cols-7 gap-1.5">
          {data.week.map((d) => {
            const [dow, dayNo] = fmtDay(d.date).split(' ');
            return (
              <button
                key={d.date}
                type="button"
                onClick={openCalendar}
                aria-label={`${noYear(fmtDayLong(d.date))}: ${d.count ? `${d.count} ${plural(d.count, 'akce', 'akce', 'akcí')}` : 'nic v kalendáři'}. Otevřít kalendář.`}
                className={`min-h-[60px] rounded-xl border flex flex-col items-center justify-center gap-0.5 active:scale-95 ${
                  d.isToday ? 'bg-primary-container text-on-primary-container border-primary/40'
                    : d.count ? 'bg-card-bg text-on-surface border-outline-variant'
                      : 'bg-transparent text-on-surface-variant border-outline-variant/50'
                }`}
              >
                <span className={`text-xs font-semibold ${d.off && !d.isToday ? 'text-error/80' : ''}`}>{dow}</span>
                <span className="text-base font-bold leading-none">{dayNo}</span>
                <span className="h-2 flex items-center gap-0.5" aria-hidden="true">
                  {d.colors.map((c) => <span key={c} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c }} />)}
                  {d.count > d.colors.length && <span className="text-[10px] font-bold leading-none">+</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {data.attendance && (
        <button
          onClick={() => fill(data.attendance)}
          className="min-h-[56px] px-4 py-2 rounded-2xl bg-primary-container text-on-primary-container border border-primary/30 flex items-center gap-3 text-left active:scale-[0.98]"
        >
          <Clock className="w-6 h-6 shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block text-base font-bold">Zapsat dnešní docházku</span>
            <span className="block text-sm opacity-90">{data.attendance.defaults.from}–{data.attendance.defaults.to} · upravíte před uložením</span>
          </span>
          <ChevronRight className="w-5 h-5 shrink-0" />
        </button>
      )}

      {data.missing.length > 0 && (
        <div className="px-3 py-2.5 rounded-2xl bg-card-bg border border-outline-variant flex flex-col gap-2">
          <p className="text-sm font-semibold text-on-surface flex items-center gap-2">
            <History className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            Chybí docházka za {data.missing.length} {plural(data.missing.length, 'den', 'dny', 'dní')}
          </p>
          <div className="flex flex-wrap gap-2">
            {data.missing.map((m) => (
              <button key={m.date} type="button" onClick={() => fill(m)}
                className="min-h-[44px] px-3 rounded-xl border border-amber-500/50 bg-amber-500/15 text-amber-900 dark:text-amber-100 text-sm font-bold active:scale-95">
                {fmtDay(m.date)}
              </button>
            ))}
          </div>
        </div>
      )}

      {toBuy.count > 0 && (
        <button type="button" onClick={() => setActiveTab('shopping')}
          className="min-h-[52px] px-3 py-2 rounded-2xl bg-card-bg border border-outline-variant flex items-center gap-3 text-left active:bg-surface-container">
          <ShoppingCart className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block text-base font-semibold text-on-surface">Nákup · {toBuy.count} {plural(toBuy.count, 'věc', 'věci', 'věcí')}</span>
            <span className="block text-sm text-on-surface-variant truncate">{toBuy.preview}</span>
          </span>
          <ChevronRight className="w-5 h-5 text-outline shrink-0" />
        </button>
      )}

      <MyTasks today={today} />

      {data.agenda.map(({ date, isToday, items, more }) => (
        <div key={date} className="flex flex-col gap-1.5">
          <h2 className={`text-sm font-bold ${isToday ? 'text-primary' : 'text-on-surface-variant'}`}>{dayTitle(date, isToday)}</h2>
          {items.map((it) => (
            <button
              key={it.key}
              onClick={() => openItem(it)}
              className="bg-card-bg border border-outline-variant rounded-xl overflow-hidden flex text-left active:bg-surface-container"
            >
              <span className="w-1.5 shrink-0 self-stretch" style={{ backgroundColor: it.color }} aria-hidden="true" />
              <span className="flex-1 min-w-0 min-h-[52px] px-3 py-1.5 flex flex-col justify-center">
                <span className="text-xs font-semibold" style={{ color: it.color }}>{it.label}</span>
                <span className="text-base font-semibold text-on-surface leading-snug truncate">{it.title}</span>
                {(it.project || it.location) && (
                  <span className="text-sm text-on-surface-variant truncate">{[it.project, it.location].filter(Boolean).join(' · ')}</span>
                )}
              </span>
              <ChevronRight className="w-5 h-5 text-outline shrink-0 self-center mr-2" />
            </button>
          ))}
          {more > 0 && (
            <button onClick={openCalendar}
              className="h-10 text-sm font-semibold text-primary flex items-center justify-center gap-1">
              <CalendarDays className="w-4 h-4" /> a další {more} v kalendáři
            </button>
          )}
        </div>
      ))}

      {entry && <EntrySheet entry={entry} onClose={() => setEntry(null)} />}
    </section>
  );
};
