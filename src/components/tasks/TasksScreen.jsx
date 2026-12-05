// Úkoly: K udělání → Dělá se → Hotovo. On a phone the three sections are under
// each other (a swiped card visibly moves); on a computer they are columns and
// cards are dragged between them. Rules: src/domain/tasks.js.
import React, { useEffect, useMemo, useState } from 'react';
import { Plus, User, ChevronDown, ClipboardList } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useDialogs } from '../common/Dialogs';
import { TASK_STATUSES, TASK_META, DONE_LOAD_DAYS, groupTasks, newForMe } from '../../domain/tasks';
import { isoDate } from '../../domain/attendance';
import { TaskCard } from './TaskCard';
import { TaskSheet } from './TaskSheet';

const ONLY_MINE_KEY = 'blp_tasks_only_mine';
// any-pointer: a laptop with a touch screen reports a coarse primary pointer but still has a mouse.
const DESKTOP = '(min-width: 1024px) and (any-pointer: fine)';

const useMedia = (q) => {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return undefined;
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [q]);
  return !!match;
};

export const TasksScreen = () => {
  const { tasks, currentUser, jobs, moveTask, markAssignedSeen, navFocus, setNavFocus } = useInventory();
  const { toast } = useDialogs();
  const uid = currentUser?.id || '';
  const desktop = useMedia(DESKTOP);
  const [onlyMine, setOnlyMine] = useState(() => {
    if (navFocus?.type === 'myTasks') return true;
    try { return localStorage.getItem(ONLY_MINE_KEY) === '1'; } catch { return false; }
  });
  const [showAllDone, setShowAllDone] = useState(false);
  const [sheet, setSheet] = useState(null); // { task } | { task: null } for new
  const [dropCol, setDropCol] = useState(null);
  const today = isoDate(new Date());

  // Tasks somebody gave me since my last visit: marked "Nové" during this visit,
  // and stored as seen so Přehled stops announcing them.
  const [fresh, setFresh] = useState(() => new Set());
  const unseen = newForMe(tasks, uid).length;
  useEffect(() => {
    if (!unseen) return;
    const ids = markAssignedSeen();
    if (ids.length) setFresh((old) => new Set([...old, ...ids]));
  }, [unseen, markAssignedSeen]);

  // From Upozornění: open the task the alert is about.
  useEffect(() => {
    if (navFocus?.type !== 'task') return;
    const task = tasks.find((t) => t.id === navFocus.id);
    if (task) setSheet({ task });
    setNavFocus(null);
  }, [navFocus, tasks, setNavFocus]);

  // From Přehled › "Moje úkoly": only for this visit, the saved choice stays as it was.
  useEffect(() => {
    if (navFocus?.type !== 'myTasks') return;
    setOnlyMine(true);
    setNavFocus(null);
  }, [navFocus, setNavFocus]);
  // Only a tap on "Jen moje" is remembered.
  const toggleOnlyMine = () => {
    const next = !onlyMine;
    setOnlyMine(next);
    try { localStorage.setItem(ONLY_MINE_KEY, next ? '1' : '0'); } catch { /* private mode */ }
  };

  const cols = useMemo(() => groupTasks(tasks, { uid, onlyMine, showAllDone }), [tasks, uid, onlyMine, showAllDone]);
  const jobName = (id) => (id ? jobs.find((j) => j.id === id)?.name || '' : '');

  const move = (task, dir) => {
    const r = moveTask(task.id, dir);
    if (!r) return;
    toast({ text: `${TASK_META[r.status].label}: ${task.title}`, actionLabel: 'Vrátit', onAction: r.undo });
  };

  const total = cols.TODO.length + cols.DOING.length + cols.DONE.length;

  const dropProps = (status) => (desktop ? {
    onDragOver: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDropCol(status); },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropCol(null); },
    onDrop: (e) => {
      e.preventDefault();
      setDropCol(null);
      const id = e.dataTransfer.getData('text/task-id');
      const task = tasks.find((t) => t.id === id);
      if (task && task.status !== status) move(task, status);
    },
  } : {});

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 flex flex-col gap-3 pb-28">
      <div className="flex gap-2">
        <button onClick={() => setSheet({ task: null })}
          className="flex-1 min-w-0 h-12 px-3 rounded-xl border border-outline-variant bg-surface-container text-on-surface-variant text-base flex items-center gap-2 text-left active:scale-[0.99]">
          <Plus className="w-5 h-5 text-secondary shrink-0" /> <span className="truncate">Nový úkol…</span>
        </button>
        <button onClick={toggleOnlyMine} aria-pressed={onlyMine}
          className={`h-12 px-3 rounded-xl border text-sm font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 ${onlyMine ? 'bg-primary-container text-on-primary-container border-primary/40' : 'bg-surface-container text-on-surface border-outline-variant'}`}>
          <User className="w-4 h-4" /> Jen moje
        </button>
      </div>

      {total === 0 && cols.doneHidden === 0 ? (
        <div className="bg-card-bg border border-outline-variant rounded-2xl p-8 text-center text-on-surface-variant flex flex-col items-center gap-3 mt-2">
          <ClipboardList className="w-12 h-12 text-outline/50" />
          <p className="text-base">{onlyMine ? 'Nemáš žádný úkol.' : 'Zatím tu nejsou žádné úkoly.'}</p>
          <p className="text-sm">{desktop ? 'Úkol posuneš přetažením do jiného sloupce.' : 'Úkol posuneš swipem doprava, zpět swipem doleva.'}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start">
          {TASK_STATUSES.map((status) => {
            const meta = TASK_META[status];
            const list = cols[status];
            return (
              <section key={status} aria-label={meta.label} {...dropProps(status)}
                className={`flex flex-col gap-2 lg:bg-surface-container lg:rounded-2xl lg:p-2 lg:min-h-[200px] lg:border ${dropCol === status ? 'lg:border-primary lg:ring-2 lg:ring-primary/30' : 'lg:border-outline-variant/60'}`}>
                <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-on-surface-variant px-1 pt-1">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden="true" />
                  <span className="uppercase text-on-surface">{meta.label}</span>
                  <span className="font-mono">{list.length}</span>
                </h2>
                {list.length === 0 && (
                  <p className="text-sm text-on-surface-variant px-1 pb-1">{status === 'DOING' ? 'Nikdo na ničem nedělá.' : status === 'DONE' ? 'Zatím nic hotového.' : 'Nic nečeká.'}</p>
                )}
                {list.map((t) => (
                  <TaskCard key={t.id} task={t} uid={uid} jobName={jobName(t.jobId)} today={today} isNew={fresh.has(t.id)} draggable={desktop}
                    onOpen={(task) => setSheet({ task })} onMove={move} />
                ))}
                {status === 'DONE' && showAllDone && (
                  <p className="text-sm text-on-surface-variant px-1">Hotové starší než {DONE_LOAD_DAYS} dní se už nezobrazují.</p>
                )}
                {status === 'DONE' && (cols.doneHidden > 0 || showAllDone) && (
                  <button onClick={() => setShowAllDone((v) => !v)}
                    className="h-11 text-sm font-semibold text-primary flex items-center justify-center gap-1">
                    {showAllDone ? 'Jen posledních 14 dní' : `Zobrazit starší (${cols.doneHidden})`}
                    <ChevronDown className={`w-4 h-4 transition-transform ${showAllDone ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}

      {sheet && <TaskSheet task={sheet.task ? tasks.find((t) => t.id === sheet.task.id) || sheet.task : null} onClose={() => setSheet(null)} />}
    </div>
  );
};
