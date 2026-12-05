// Přehled › Moje úkoly: my most pressing open tasks with a "Hotovo" button,
// so a common task is ticked off without leaving the home screen.
// Rules: myTopTasks / newForMe / dueInfo in src/domain/tasks.js.
import React from 'react';
import { Check, ChevronRight, CalendarClock, SquareKanban } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useDialogs } from '../common/Dialogs';
import { myTopTasks, myOpenCount, newForMe, dueInfo, withLiveShopping } from '../../domain/tasks';
import { plural } from '../../domain/labels';

export const MyTasks = ({ today }) => {
  const { tasks, shopping, currentUser, moveTask, setActiveTab, setNavFocus } = useInventory();
  const { toast } = useDialogs();
  const uid = currentUser?.id;
  const total = myOpenCount(tasks, uid);
  if (!total) return null;

  const top = myTopTasks(tasks, uid, 3);
  const items = top.items.map((t) => withLiveShopping(t, shopping));
  const { more } = top;
  // Given to me by somebody else and not seen on the board yet.
  const fresh = newForMe(tasks, uid);
  const freshIds = new Set(fresh.map((t) => t.id));
  const freshFrom = [...new Set(fresh.map((t) => t.assignedByName).filter(Boolean))].join(', ');

  const openAll = () => { setNavFocus({ type: 'myTasks' }); setActiveTab('tasks'); };
  const openTask = (t) => { setNavFocus({ type: 'task', id: t.id }); setActiveTab('tasks'); };
  const finish = (t) => {
    const r = moveTask(t.id, 'DONE');
    if (r) toast({ text: `Hotovo: ${t.title}`, actionLabel: 'Vrátit', onAction: r.undo });
  };

  return (
    <section aria-labelledby="my-tasks-home" className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="my-tasks-home" className="font-bold text-on-surface flex items-center gap-2">
          <SquareKanban className="w-5 h-5 text-primary" /> Moje úkoly
        </h2>
        <button type="button" onClick={openAll} className="h-11 -my-2 px-1 text-sm font-semibold text-primary flex items-center gap-0.5">
          Všechny ({total}) <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {fresh.length > 0 && (
        <p className="px-3 py-2 rounded-xl bg-primary-container text-on-primary-container text-sm font-bold">
          {fresh.length} {plural(fresh.length, 'nový úkol', 'nové úkoly', 'nových úkolů')}{freshFrom ? ` od ${freshFrom}` : ''}
        </p>
      )}

      {items.map((t) => {
        const due = dueInfo(t, today);
        return (
          <div key={t.id} className="bg-card-bg border border-outline-variant rounded-xl overflow-hidden flex items-stretch">
            <span className="w-1.5 shrink-0" style={{ backgroundColor: t.status === 'DOING' ? '#f59e0b' : '#64748b' }} aria-hidden="true" />
            <button type="button" onClick={() => openTask(t)}
              className="flex-1 min-w-0 min-h-[52px] px-3 py-1.5 flex flex-col justify-center text-left active:bg-surface-container">
              <span className="text-base font-semibold text-on-surface leading-snug truncate">{t.title}</span>
              <span className="flex flex-wrap items-center gap-x-2 text-sm text-on-surface-variant">
                {freshIds.has(t.id) && <span className="font-bold text-primary">nové{t.assignedByName ? ` od ${t.assignedByName}` : ''}</span>}
                {due && (
                  <span className={`flex items-center gap-1 font-semibold ${due.overdue ? 'text-error' : due.soon ? 'text-amber-700 dark:text-amber-300' : ''}`}>
                    <CalendarClock className="w-3.5 h-3.5 shrink-0" /> {due.label}
                  </span>
                )}
                <span>{t.status === 'DOING' ? 'dělá se' : 'k udělání'}</span>
              </span>
            </button>
            <button type="button" onClick={() => finish(t)} aria-label={`Hotovo: ${t.title}`}
              className="shrink-0 my-1.5 mr-1.5 px-3 min-h-[44px] rounded-xl border border-secondary/40 text-secondary text-sm font-bold flex items-center gap-1.5 active:scale-95">
              <Check className="w-4 h-4" /> Hotovo
            </button>
          </div>
        );
      })}

      {more > 0 && (
        <button type="button" onClick={openAll} className="h-10 text-sm font-semibold text-primary flex items-center justify-center gap-1">
          a {more} {plural(more, 'další', 'další', 'dalších')}
        </button>
      )}
    </section>
  );
};
