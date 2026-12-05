// Úkoly: K udělání → Dělá se → Hotovo. On a phone the three sections are under
// each other (a swiped card visibly moves); on a computer they are columns and
// cards are dragged between them. Up / down in a column = priority (the grip on
// a card, or dropping the card on its place). Rules: src/domain/tasks.js.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User, ChevronDown, ClipboardList, SquareKanban, Flame } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useDialogs } from '../common/Dialogs';
import { TASK_STATUSES, TASK_META, DONE_LOAD_DAYS, groupTasks, newForMe, autoCards, withLiveShopping, isShoppingTask, isUrgent } from '../../domain/tasks';
import { isoDate } from '../../domain/attendance';
import { TaskCard } from './TaskCard';
import { TaskSheet } from './TaskSheet';
import { AddMenu } from '../common/AddMenu';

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
  const { tasks, vehicles, shopping, taskAutoOrder, setActiveTab, currentUser, jobs, createTask, moveTask, reorderTask, openTarget, markAssignedSeen, navFocus, setNavFocus } = useInventory();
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
    setNavFocus(null);
    if (task && isShoppingTask(task)) setActiveTab('shopping');
    else if (task) setSheet({ task });
  }, [navFocus, tasks, setNavFocus, setActiveTab]);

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

  // The shopping list (one card) and STK / vignettes that run out wait in
  // "K udělání" until somebody takes them; they can be moved up and down too.
  const auto = useMemo(
    () => autoCards({ vehicles, shopping, tasks, today, autoOrder: taskAutoOrder }),
    [vehicles, shopping, tasks, today, taskAutoOrder],
  );
  const cols = useMemo(() => {
    const c = groupTasks(tasks, { uid, onlyMine, showAllDone, auto, today });
    const live = (list) => list.map((t) => withLiveShopping(t, shopping));
    return { ...c, TODO: live(c.TODO), DOING: live(c.DOING) };
  }, [tasks, shopping, auto, uid, onlyMine, showAllDone, today]);
  const jobName = (id) => (id ? jobs.find((j) => j.id === id)?.name || '' : '');

  const move = (task, dir) => {
    if (task.auto) {
      // Taking an automatic card makes it a real task of mine, in progress.
      const made = createTask({
        title: isShoppingTask(task) ? 'Nákup' : task.title, note: isShoppingTask(task) ? '' : task.note, dueDate: task.dueDate, sourceKey: task.sourceKey,
        assigneeUid: uid, assigneeName: currentUser?.name || '', status: 'DOING',
      });
      if (made.error) { toast({ text: made.error }); return; }
      toast({ text: `Vzal(a) sis to: ${task.title}` });
      return;
    }
    const r = moveTask(task.id, dir);
    if (!r) return;
    toast({ text: `${TASK_META[r.status].label}: ${task.title}`, actionLabel: 'Vrátit', onAction: r.undo });
  };

  // Order in a column. `mark` = where the dragged card would land: { id, after }.
  const [mark, setMark] = useState(null);
  const dragId = useRef(null);
  const showMark = (m) => setMark((old) => (old?.id === m?.id && old?.after === m?.after ? old : m));
  /** The card under height `y` in the task's column: land before it, or after the last one. */
  const placeAt = (task, y) => {
    if (isUrgent(task, today)) return null; // what burns is sorted by its deadline
    const cards = [...document.querySelectorAll(`[data-task-col="${task.status}"] [data-task-id]:not([data-task-hot])`)]
      .filter((el) => el.dataset.taskId !== task.id);
    if (!cards.length) return null;
    const below = cards.find((el) => { const r = el.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return below ? { id: below.dataset.taskId, after: false } : { id: cards[cards.length - 1].dataset.taskId, after: true };
  };
  const reorder = {
    onMove: (task, y) => showMark(placeAt(task, y)),
    onEnd: (task, y) => {
      const m = y === null ? null : placeAt(task, y);
      setMark(null);
      if (m) reorderTask(task.id, m.id, m.after, auto, today);
    },
    onNudge: (task, step) => {
      const list = (cols[task.status] || []).filter((t) => !isUrgent(t, today));
      const other = list[list.findIndex((t) => t.id === task.id) + step];
      if (other) reorderTask(task.id, other.id, step > 0, auto, today);
    },
    onDragId: (id) => { dragId.current = id; if (!id) setMark(null); },
  };

  // A tap: the shopping card opens the list, an STK card the vehicle, a task its detail.
  const open = (task) => {
    if (isShoppingTask(task) && task.status !== 'DONE') setActiveTab('shopping');
    else if (task.auto) openTarget({ tab: 'vehicles', vehicleId: task.vehicleId });
    else setSheet({ task });
  };

  const total = cols.TODO.length + cols.DOING.length + cols.DONE.length;

  const cardById = (id) => tasks.find((t) => t.id === id) || auto.find((t) => t.id === id);
  const dropProps = (status) => (desktop ? {
    onDragOver: (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const dragged = cardById(dragId.current);
      // In its own column the card changes place; in another one it changes status.
      if (dragged && dragged.status === status && status !== 'DONE') { setDropCol(null); showMark(placeAt(dragged, e.clientY)); }
      else { setDropCol(status); showMark(null); }
    },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setDropCol(null); setMark(null); } },
    onDrop: (e) => {
      e.preventDefault();
      setDropCol(null);
      const id = e.dataTransfer.getData('text/task-id');
      const task = cardById(id);
      if (!task) return;
      if (task.status !== status) move(task, status);
      else if (status !== 'DONE') reorder.onEnd(task, e.clientY);
      setMark(null);
    },
  } : {});

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 flex flex-col gap-3 pb-28">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-on-surface flex items-center gap-2">
          <SquareKanban className="w-6 h-6 text-primary" /> Úkoly
        </h1>
        <button onClick={toggleOnlyMine} aria-pressed={onlyMine}
          className={`h-11 px-3 rounded-xl border text-sm font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 ${onlyMine ? 'bg-primary-container text-on-primary-container border-primary/40' : 'bg-surface-container text-on-surface border-outline-variant'}`}>
          <User className="w-4 h-4" /> Jen moje
        </button>
      </div>

      {total === 0 && cols.doneHidden === 0 ? (
        <div className="bg-card-bg border border-outline-variant rounded-2xl p-8 text-center text-on-surface-variant flex flex-col items-center gap-3 mt-2">
          <ClipboardList className="w-12 h-12 text-outline/50" />
          <p className="text-base">{onlyMine ? 'Nemáš žádný úkol.' : 'Zatím tu nejsou žádné úkoly.'}</p>
          <p className="text-sm">{desktop ? 'Úkol posuneš přetažením do jiného sloupce.' : 'Úkol posuneš swipem doprava, zpět swipem doleva.'} Pořadí určíš tažením nahoru a dolů.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start">
          {TASK_STATUSES.map((status) => {
            const meta = TASK_META[status];
            const list = cols[status];
            // Burning tasks are on top (groupTasks); the rest below can be ordered by hand.
            const hot = status === 'DONE' ? 0 : list.filter((t) => isUrgent(t, today)).length;
            const calm = list.length - hot;
            return (
              <section key={status} aria-label={meta.label} data-task-col={status} {...dropProps(status)}
                className={`flex flex-col gap-2 lg:bg-surface-container lg:rounded-2xl lg:p-2 lg:min-h-[200px] lg:border ${dropCol === status ? 'lg:border-primary lg:ring-2 lg:ring-primary/30' : 'lg:border-outline-variant/60'}`}>
                <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-on-surface-variant px-1 pt-1">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden="true" />
                  <span className="uppercase text-on-surface">{meta.label}</span>
                  <span className="font-mono">{list.length}</span>
                </h2>
                {list.length === 0 && (
                  <p className="text-sm text-on-surface-variant px-1 pb-1">{status === 'DOING' ? 'Nikdo na ničem nedělá.' : status === 'DONE' ? 'Zatím nic hotového.' : 'Nic nečeká.'}</p>
                )}
                {list.map((t, i) => (
                  <React.Fragment key={t.id}>
                  {hot > 0 && i === 0 && (
                    <h3 className="flex items-center gap-1.5 px-1 text-sm font-bold text-error">
                      <Flame className="w-4 h-4" /> Hoří <span className="font-normal text-on-surface-variant">· podle termínu</span>
                    </h3>
                  )}
                  {hot > 0 && i === hot && (
                    <h3 className="px-1 pt-1 text-sm font-bold text-on-surface-variant">Ostatní</h3>
                  )}
                  <div data-task-id={t.id} data-task-hot={i < hot ? '' : undefined} className="relative">
                    {mark?.id === t.id && (
                      <span aria-hidden="true" className={`absolute inset-x-1 h-1 rounded-full bg-primary z-10 ${mark.after ? '-bottom-1.5' : '-top-1.5'}`} />
                    )}
                    <TaskCard task={t} uid={uid} jobName={jobName(t.jobId)} today={today} isNew={fresh.has(t.id)} draggable={desktop}
                      reorder={status !== 'DONE' && i >= hot && calm > 1 ? reorder : null}
                      onOpen={open} onMove={move} />
                  </div>
                  </React.Fragment>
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

      <AddMenu jobs={false} onNewTask={() => setSheet({ task: null })} />
      {sheet && <TaskSheet task={sheet.task ? tasks.find((t) => t.id === sheet.task.id) || sheet.task : null} onClose={() => setSheet(null)} />}
    </div>
  );
};
