// Úkoly (collection `tasks`): a simple board with three columns.
// Pure, tested (tests/tasks.test.js). Swipe right = one step forward,
// swipe left = one step back; nothing else to learn.
import { isApprovedEmail } from '../../api/_lib/approvedEmails.js';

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

export function validateTask({ title = '', note = '' } = {}) {
  const t = String(title).trim();
  if (!t) return 'Napište, co je potřeba udělat.';
  if (t.length > TITLE_MAX) return `Název je moc dlouhý (nejvýš ${TITLE_MAX} znaků).`;
  if (String(note).length > NOTE_MAX) return `Poznámka je moc dlouhá (nejvýš ${NOTE_MAX} znaků).`;
  return null;
}

/** Fields a person can edit (title, note, who, job). */
export function cleanTask({ title = '', note = '', assigneeUid = '', assigneeName = '', jobId = '' } = {}) {
  return {
    title: String(title).replace(/\s+/g, ' ').trim(),
    note: String(note).trim(),
    assigneeUid: assigneeUid || '',
    assigneeName: assigneeUid ? String(assigneeName || '').trim() : '',
    jobId: jobId || '',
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
  const patch = { status: to, statusAt: nowIso, updatedAt: nowIso, updatedBy: user?.name || '' };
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
  const keys = ['status', 'statusAt', 'assigneeUid', 'assigneeName', 'doneAt', 'doneByUid', 'doneByName'];
  const out = { updatedAt: nowIso, updatedBy: user?.name || '' };
  for (const k of keys) out[k] = task[k] ?? '';
  return out;
}

const daysBefore = (iso, days) => new Date(new Date(iso).getTime() - days * 86400000).toISOString();

/**
 * Columns for the board.
 * K udělání: oldest first (it waits longest). Dělá se: longest in progress first.
 * Hotovo: newest first, only the last DONE_DAYS unless showAllDone.
 */
export function groupTasks(tasks, { uid = '', onlyMine = false, nowIso = new Date().toISOString(), showAllDone = false } = {}) {
  const cols = { TODO: [], DOING: [], DONE: [] };
  const since = daysBefore(nowIso, DONE_DAYS);
  let doneHidden = 0;
  for (const t of tasks) {
    if (onlyMine && t.assigneeUid !== uid) continue;
    const s = statusOf(t);
    if (s === 'DONE' && !showAllDone && String(t.doneAt || t.updatedAt || '') < since) { doneHidden += 1; continue; }
    cols[s].push(t);
  }
  const by = (field, dir = 1) => (a, b) => dir * String(a[field] || a.createdAt || '').localeCompare(String(b[field] || b.createdAt || ''));
  cols.TODO.sort(by('createdAt'));
  cols.DOING.sort(by('statusAt'));
  cols.DONE.sort(by('doneAt', -1));
  return { ...cols, doneHidden };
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
