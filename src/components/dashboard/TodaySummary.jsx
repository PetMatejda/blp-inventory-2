// Přehled › Dnes: today's and tomorrow's calendar and a nudge to fill in
// attendance, above the job list. Rules: src/domain/today.js.
import React, { useMemo, useState } from 'react';
import { Clock, ChevronRight, CalendarDays, SquareKanban } from 'lucide-react';
import { myOpenCount, newForMe } from '../../domain/tasks';
import { plural } from '../../domain/labels';
import { useInventory } from '../../context/InventoryContext';
import { buildToday } from '../../domain/today';
import { isoDate } from '../../domain/attendance';
import { fmtDayLong } from '../personal/dates';
import { EntrySheet } from '../personal/EntrySheet';

const dayTitle = (date, isToday) => `${isToday ? 'Dnes' : 'Zítra'} · ${fmtDayLong(date).replace(/ \d{4}$/, '')}`;

export const TodaySummary = () => {
  const { attendance, currentUser, productionCalendar, jobs, tasks, setCurrentJobId, setActiveTab, setNavFocus } = useInventory();
  const [entry, setEntry] = useState(null);
  const today = isoDate(new Date());
  const data = useMemo(
    () => buildToday({ today, uid: currentUser?.id, attendance, calendar: productionCalendar, jobs }),
    [today, currentUser?.id, attendance, productionCalendar, jobs],
  );
  const myTasks = myOpenCount(tasks, currentUser?.id);
  // Given to me by somebody else and not seen on the board yet.
  const fresh = newForMe(tasks, currentUser?.id);
  const freshFrom = [...new Set(fresh.map((t) => t.assignedByName).filter(Boolean))].join(', ');
  if (data.isEmpty && !myTasks && !entry) return null;

  const openItem = (it) => {
    if (it.jobId) { setCurrentJobId(it.jobId); setActiveTab('packing'); return; }
    setNavFocus({ type: 'calendar' });
    setActiveTab('personal');
  };

  return (
    <section aria-label="Dnes" className="flex flex-col gap-3">
      {data.attendance && (
        <button
          onClick={() => setEntry({ date: data.attendance.date, ...data.attendance.defaults, note: '' })}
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

      {myTasks > 0 && (
        <button
          onClick={() => { setNavFocus({ type: 'myTasks' }); setActiveTab('tasks'); }}
          className={`min-h-[56px] px-4 py-2 rounded-2xl border flex items-center gap-3 text-left active:scale-[0.98] ${fresh.length ? 'bg-primary-container text-on-primary-container border-primary/40' : 'bg-card-bg text-on-surface border-outline-variant'}`}
        >
          <SquareKanban className={`w-6 h-6 shrink-0 ${fresh.length ? '' : 'text-amber-600 dark:text-amber-400'}`} />
          <span className="flex-1 min-w-0">
            <span className="block text-base font-bold">
              {fresh.length
                ? `${fresh.length} ${plural(fresh.length, 'nový úkol', 'nové úkoly', 'nových úkolů')}${freshFrom ? ` od ${freshFrom}` : ''}`
                : `${myTasks} ${plural(myTasks, 'můj úkol', 'moje úkoly', 'mých úkolů')} k dodělání`}
            </span>
            {fresh.length > 0 && (
              <span className="block text-sm opacity-90 truncate">
                {fresh.length === 1 ? fresh[0].title : `Celkem ${myTasks} ${plural(myTasks, 'můj úkol', 'moje úkoly', 'mých úkolů')} k dodělání`}
              </span>
            )}
          </span>
          <ChevronRight className="w-5 h-5 shrink-0 text-outline" />
        </button>
      )}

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
            <button onClick={() => { setNavFocus({ type: 'calendar' }); setActiveTab('personal'); }}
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
