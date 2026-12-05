// Úkoly (collection `tasks`): a simple board with three columns.
// Pure, tested (tests/tasks.test.js). Swipe right = one step forward,
// swipe left = one step back; up and down = priority (field `order`, no
// priority picker: what is higher goes first).
import { isApprovedEmail } from '../../api/_lib/approvedEmails.js';
import { vehicleAlerts, DEADLINES } from './vehicles.js';
import { shoppingSummary } from './shopping.js';
import { plural } from './labels.js';

export const TASK_STATUSES = ['TODO', 'DOING', 'DONE'];

export const TASK_META = {
  TODO: { label: 'K udělání', color: '#64748b', forward: 'Dělám to', back: null },
  DOING: { label: 'Dělá se', color: '#f59e0b', forward: 'Hotovo', back: 'Zpět k udělání' },
  DONE: { label: 'Hotovo', color: '#10b981', forward: null, back: 'Vrátit do práce' },
};

export const TITLE_MAX = 120;
export const NOTE_MAX = 1000;
/** Hotovo shows the last days only; older ones behind "zobrazit starší". */
export const DONE_DAYS = 14;
/** Finished tasks older than this are not loaded at all (see inventoryRepo.js). */
export const DONE_LOAD_DAYS = 31;

const statusOf = (task) => (TASK_STATUSES.includes(task?.status) ? task.status : 'TODO');

/** Status one step forward (dir = 1) or back (dir = -1); null at the ends. */
export function stepStatus(status, dir) {
  const i = TASK_STATUSES.indexOf(status);
  const j = (i === -1 ? 0 : i) + dir;
  return j >= 0 && j < TASK_STATUSES.length ? TASK_STATUSES[j] : null;
}

/** Text shown under the card while swiping (null = that way does nothing). */
export const swipeLabel = (task, dir) => {
  const meta = TASK_META[statusOf(task)];
  if (dir > 0) return statusOf(task) === 'TODO' && !task.assigneeUid ? 'Vezmu si to' : meta.forward;
  return meta.back;
};

const DUE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayNumber = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
const fmtDue = (iso) => `${+iso.slice(8, 10)}. ${+iso.slice(5, 7)}.`;

/**
 * Deadline of a task that is not done yet, seen from `today` (YYYY-MM-DD).
 * @returns null | { days, overdue, soon, label }  days < 0 = after the deadline
 */
export function dueInfo(task, today) {
  if (!DUE_RE.test(task?.dueDate || '') || statusOf(task) === 'DONE') return null;
  const days = dayNumber(task.dueDate) - dayNumber(today);
  const label = days < 0 ? `po termínu ${fmtDue(task.dueDate)}`
    : days === 0 ? 'do dneška'
      : days === 1 ? 'do zítřka'
        : `do ${fmtDue(task.dueDate)}`;
  return { days, overdue: days < 0, soon: days >= 0 && days <= 1, label };
}

/**
 * "Hoří": an open task after its deadline or due today / tomorrow. Such tasks
 * stay on top of their column whatever place somebody gave the others by hand.
 */
export const isUrgent = (task, today) => { const due = dueInfo(task, today); return !!due && due.days <= 1; };

/**
 * Tasks after their deadline that concern me: mine, nobody's, or the ones I set.
 * `mine` = it is on me (assigned to me, or to nobody).
 */
export function overdueTasks(tasks = [], today, uid = '') {
  return tasks
    .map((task) => ({ task, due: dueInfo(task, today) }))
    .filter(({ task, due }) => due?.overdue && (!task.assigneeUid || task.assigneeUid === uid || task.createdBy === uid))
    .map(({ task, due }) => ({ task, days: -due.days, mine: !task.assigneeUid || task.assigneeUid === uid }));
}

/** Tasks somebody else gave me that I have not seen on the board yet. */
export const newForMe = (tasks = [], uid = '') => (uid
  ? tasks.filter((t) => t.assigneeUid === uid && t.assignedByUid && t.assignedByUid !== uid && !t.assigneeSeenAt && statusOf(t) !== 'DONE')
  : []);

/**
 * Who gave the task to whom: filled when a person assigns it to somebody else,
 * cleared when the assignee changes to nobody or to the person themself.
 * Returns {} when the assignee did not change.
 */
export function assignPatch(oldAssigneeUid, newAssigneeUid, user, nowIso) {
  if ((oldAssigneeUid || '') === (newAssigneeUid || '')) return {};
  const byOther = !!newAssigneeUid && newAssigneeUid !== user?.id;
  return {
    assignedAt: byOther ? nowIso : '',
    assignedByUid: byOther ? user?.id || '' : '',
    assignedByName: byOther ? user?.name || '' : '',
    assigneeSeenAt: '',
  };
}

export function validateTask({ title = '', note = '', dueDate = '' } = {}) {
  const t = String(title).trim();
  if (!t) return 'Napište, co je potřeba udělat.';
  if (t.length > TITLE_MAX) return `Název je moc dlouhý (nejvýš ${TITLE_MAX} znaků).`;
  if (String(note).length > NOTE_MAX) return `Poznámka je moc dlouhá (nejvýš ${NOTE_MAX} znaků).`;
  if (dueDate && !DUE_RE.test(dueDate)) return 'Termín není platné datum.';
  return null;
}

/** Fields a person can edit (title, note, who, job, deadline). */
export function cleanTask({ title = '', note = '', assigneeUid = '', assigneeName = '', jobId = '', dueDate = '' } = {}) {
  return {
    title: String(title).replace(/\s+/g, ' ').trim(),
    note: String(note).trim(),
    assigneeUid: assigneeUid || '',
    assigneeName: assigneeUid ? String(assigneeName || '').trim() : '',
    jobId: jobId || '',
    dueDate: DUE_RE.test(dueDate || '') ? dueDate : '',
  };
}

/**
 * The patch for moving a task one step. Taking an unassigned task into
 * "Dělá se" assigns it to the person who moved it; "Hotovo" records who and when.
 * Returns null when there is nowhere to go.
 */
export function movePatch(task, dir, user, nowIso) {
  const to = stepStatus(statusOf(task), dir);
  if (!to) return null;
  // A new column: the task goes to its end, the place it had no longer applies.
  const patch = { status: to, statusAt: nowIso, updatedAt: nowIso, updatedBy: user?.name || '', order: null };
  if (to === 'DOING' && !task.assigneeUid && user?.id) {
    patch.assigneeUid = user.id;
    patch.assigneeName = user.name || '';
  }
  if (to === 'DONE') {
    patch.doneAt = nowIso;
    patch.doneByUid = user?.id || '';
    patch.doneByName = user?.name || '';
  } else if (statusOf(task) === 'DONE') {
    patch.doneAt = '';
    patch.doneByUid = '';
    patch.doneByName = '';
  }
  return patch;
}

/** Several steps at once (dragging to a column on a computer): the steps merged. */
export function moveToPatch(task, to, user, nowIso) {
  if (!TASK_STATUSES.includes(to) || statusOf(task) === to) return null;
  const dir = TASK_STATUSES.indexOf(to) > TASK_STATUSES.indexOf(statusOf(task)) ? 1 : -1;
  let current = { ...task, status: statusOf(task) };
  let patch = {};
  while (current.status !== to) {
    const step = movePatch(current, dir, user, nowIso);
    patch = { ...patch, ...step };
    current = { ...current, ...step };
  }
  return patch;
}

/** The fields movePatch can change, as they are now (for "Vrátit"). */
export function undoPatch(task, nowIso, user) {
  const keys = ['status', 'statusAt', 'order', 'assigneeUid', 'assigneeName', 'doneAt', 'doneByUid', 'doneByName'];
  const out = { updatedAt: nowIso, updatedBy: user?.name || '' };
  for (const k of keys) out[k] = task[k] ?? '';
  if (!hasOrder(task)) out.order = null;
  return out;
}

/** A task somebody placed by hand has a number in `order`; lower = higher on the board. */
const hasOrder = (t) => typeof t?.order === 'number' && Number.isFinite(t.order);
const byOrder = (a, b) => {
  const x = hasOrder(a) ? a.order : Infinity;
  const y = hasOrder(b) ? b.order : Infinity;
  return x === y ? 0 : x < y ? -1 : 1;
};
const ORDER_STEP = 1000;

/**
 * Moving a task up or down in its column: it lands before / after `anchorId`.
 * `column` = the whole column as the board sorts it (not only "Jen moje").
 * Tasks from the top down to the moved one get a fixed place; the rest below
 * stays sorted by deadline and age as before.
 * @returns [{ id, order }] only for tasks whose `order` changes ([] = nothing to do)
 */
export function reorderPatches(column = [], id, anchorId, after = false) {
  const task = column.find((t) => t.id === id);
  const rest = column.filter((t) => t.id !== id);
  const at = rest.findIndex((t) => t.id === anchorId);
  if (!task || at === -1) return [];
  const next = [...rest];
  next.splice(at + (after ? 1 : 0), 0, task);
  if (next.every((t, i) => t.id === column[i].id)) return [];
  let last = next.indexOf(task);
  next.forEach((t, i) => { if (hasOrder(t) && i > last) last = i; });
  return next.slice(0, last + 1)
    .map((t, i) => ({ id: t.id, order: (i + 1) * ORDER_STEP, old: t.order }))
    .filter((p) => p.old !== p.order)
    .map(({ id: pid, order }) => ({ id: pid, order }));
}

const pad2 = (n) => String(n).padStart(2, '0');
/** The calendar day of a moment where the person is (deadlines are local days). */
const localDay = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const daysBefore = (iso, days) => new Date(new Date(iso).getTime() - days * 86400000).toISOString();

/**
 * Columns for the board.
 * K udělání and Dělá se: first what burns (isUrgent: after the deadline, due
 * today or tomorrow), the oldest deadline on top – a hand-given place does not
 * count there. Below: tasks placed by hand first (`order`), then the
 * automatic cards (`auto`) nobody placed yet, then tasks
 * with a deadline (nearest first), then the oldest / the longest in progress.
 * Hotovo: newest first, only the last DONE_DAYS unless showAllDone.
 */
export function groupTasks(tasks, { uid = '', onlyMine = false, nowIso = new Date().toISOString(), showAllDone = false, auto = [], today = localDay(nowIso) } = {}) {
  const cols = { TODO: [], DOING: [], DONE: [] };
  const since = daysBefore(nowIso, DONE_DAYS);
  let doneHidden = 0;
  for (const t of tasks) {
    if (onlyMine && t.assigneeUid !== uid) continue;
    const s = statusOf(t);
    if (s === 'DONE' && !showAllDone && String(t.doneAt || t.updatedAt || '') < since) { doneHidden += 1; continue; }
    cols[s].push(t);
  }
  // Automatic cards (shopping, STK…) wait in "K udělání"; they belong to nobody.
  if (!onlyMine) cols.TODO.push(...auto);
  const autoFirst = (a, b) => (b.auto ? 1 : 0) - (a.auto ? 1 : 0);
  const by = (field, dir = 1) => (a, b) => dir * String(a[field] || a.createdAt || '').localeCompare(String(b[field] || b.createdAt || ''));
  const byDue = (a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9'));
  const hot = new Set([...cols.TODO, ...cols.DOING].filter((t) => isUrgent(t, today)).map((t) => t.id));
  // Burning tasks first, by deadline only; the rest keeps the hand-given order.
  const urgentFirst = (a, b) => (hot.has(b.id) ? 1 : 0) - (hot.has(a.id) ? 1 : 0) || (hot.has(a.id) ? byDue(a, b) || by('createdAt')(a, b) : 0);
  cols.TODO.sort((a, b) => urgentFirst(a, b) || byOrder(a, b) || autoFirst(a, b) || byDue(a, b) || by('createdAt')(a, b));
  cols.DOING.sort((a, b) => urgentFirst(a, b) || byOrder(a, b) || byDue(a, b) || by('statusAt')(a, b));
  cols.DONE.sort(by('doneAt', -1));
  return { ...cols, doneHidden };
}

/**
 * Přehled › Moje úkoly: my open tasks, the most pressing first – nearest
 * deadline, then the ones in progress, then my order on the board, then the oldest.
 * @returns {{ items: object[], more: number }}
 */
export function myTopTasks(tasks = [], uid = '', limit = 3) {
  if (!uid) return { items: [], more: 0 };
  const mine = tasks
    .filter((t) => t.assigneeUid === uid && statusOf(t) !== 'DONE')
    .sort((a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9'))
      || (statusOf(b) === 'DOING') - (statusOf(a) === 'DOING')
      || byOrder(a, b)
      || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  return { items: mine.slice(0, limit), more: Math.max(0, mine.length - limit) };
}

/**
 * STK and motorway vignettes that run out, as cards in "K udělání" until
 * somebody takes them. They are not stored: taking one creates a real task
 * with the same `sourceKey`, and the card is gone. A new deadline on the
 * vehicle = a new key, so next year's card appears again.
 * @returns tasks with `auto: true` (id 'auto:<sourceKey>'), most urgent first
 */
export function vehicleTasks(vehicles = [], tasks = [], today) {
  const taken = new Set(tasks.map((t) => t.sourceKey).filter(Boolean));
  const out = [];
  for (const v of vehicles) {
    if (v.active === false) continue;
    for (const s of vehicleAlerts(v, today)) {
      const sourceKey = `vehicle-${v.id}-${s.kind}-${v[DEADLINES[s.kind].field]}`;
      if (taken.has(sourceKey)) continue;
      const what = s.kind === 'stk' ? 'Zajistit STK' : 'Koupit dálniční známku';
      out.push({
        id: `auto:${sourceKey}`, auto: true, sourceKey, vehicleId: v.id, status: 'TODO',
        title: `${what}: ${[v.name, v.plate].filter(Boolean).join(' ')}`.slice(0, TITLE_MAX),
        note: `${s.text}. Po vyřízení zapiš nové datum v Autech.`,
        dueDate: s.due, assigneeUid: '', assigneeName: '', jobId: '', days: s.days,
      });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}

/** `sourceKey` of the task made from the shopping list. */
export const SHOPPING_KEY = 'shopping';
export const isShoppingTask = (task) => task?.sourceKey === SHOPPING_KEY;
const shoppingTitle = (count) => `Nákup · ${count} ${plural(count, 'věc', 'věci', 'věcí')}`;

/**
 * The shopping list as ONE card in "K udělání" while something waits on it and
 * nobody has taken the shopping. Not stored; taking it creates a real task
 * (`sourceKey: 'shopping'`). Once that task is done and something waits again,
 * the card is back.
 * @returns [] or [task with `auto: true`]
 */
export function shoppingTasks(shopping = [], tasks = []) {
  const { count, preview } = shoppingSummary(shopping, 4);
  if (!count || tasks.some((t) => isShoppingTask(t) && statusOf(t) !== 'DONE')) return [];
  return [{
    id: `auto:${SHOPPING_KEY}`, auto: true, sourceKey: SHOPPING_KEY, status: 'TODO',
    title: shoppingTitle(count), note: preview, dueDate: '', assigneeUid: '', assigneeName: '', jobId: '',
  }];
}

/**
 * All automatic cards for "K udělání", with the place somebody gave them by
 * hand (`autoOrder`: { [sourceKey]: order }, kept in meta/taskBoard because
 * the cards themselves are not stored).
 */
export function autoCards({ vehicles = [], shopping = [], tasks = [], today, autoOrder = {} } = {}) {
  return [...shoppingTasks(shopping, tasks), ...vehicleTasks(vehicles, tasks, today)]
    .map((c) => ({ ...c, order: typeof autoOrder?.[c.sourceKey] === 'number' ? autoOrder[c.sourceKey] : null }));
}
export const isAutoId = (id) => String(id || '').startsWith('auto:');

/** A taken shopping task shows what waits on the list now, not what waited when it was taken. */
export function withLiveShopping(task, shopping = []) {
  if (!isShoppingTask(task) || task.auto || statusOf(task) === 'DONE') return task;
  const { count, preview } = shoppingSummary(shopping, 4);
  return count ? { ...task, title: shoppingTitle(count), note: preview } : { ...task, note: 'Seznam je prázdný – úkol můžeš dát do Hotovo.' };
}

/** Badge in the bottom bar: my tasks not done yet. */
export const myOpenCount = (tasks, uid) => (uid ? tasks.filter((t) => t.assigneeUid === uid && statusOf(t) !== 'DONE').length : 0);

/** People to assign tasks to: approved accounts from `users`, by name. */
export function teamMembers(users = []) {
  const seen = new Set();
  return users
    .filter((u) => u.uid && isApprovedEmail(u.email) && !seen.has(u.uid) && seen.add(u.uid))
    .map((u) => ({ uid: u.uid, name: String(u.name || u.email.split('@')[0]).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, 'cs'));
}

/** Initials for the round badge: "Jarda Havrda" → "JH". */
export const initials = (name = '') => String(name).trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
