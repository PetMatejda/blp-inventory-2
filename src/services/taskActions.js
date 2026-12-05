// Úkoly (collection `tasks`): create, edit, move between columns, delete.
// Rules: src/domain/tasks.js. No audit entries – a task moves often and keeps
// who/when on itself (createdBy, statusAt, doneBy…); the audit log stays for gear.
import { validateTask, cleanTask, movePatch, moveToPatch, undoPatch, assignPatch, newForMe, groupTasks, reorderPatches, isAutoId, isUrgent } from '../domain/tasks.js';

const isoDay = (iso) => { const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

/** @param getUser () => { id, name, email } of the signed-in person */
export function createTaskActions({ repo, getState, getUser, getAutoOrder = () => ({}) }) {
  const now = () => new Date().toISOString();
  const all = () => getState().tasks || [];
  const find = (id) => all().find((t) => t.id === id);

  return {
    /** Returns { error } or { task }. */
    createTask(input) {
      const user = getUser();
      if (!user?.id) return { error: 'Nejste přihlášeni.' };
      const error = validateTask(input);
      if (error) return { error };
      const id = repo.newId('tasks');
      const ts = now();
      const fields = cleanTask(input);
      const task = {
        id,
        ...fields,
        assignedAt: '', assignedByUid: '', assignedByName: '', assigneeSeenAt: '',
        ...assignPatch('', fields.assigneeUid, user, ts),
        status: input?.status === 'DOING' ? 'DOING' : 'TODO',
        order: null,
        // Set for a task taken from an automatic card (STK, vignette): see vehicleTasks.
        sourceKey: String(input?.sourceKey || ''),
        statusAt: ts,
        createdAt: ts,
        createdBy: user.id,
        createdByName: user.name || user.email || '',
        updatedAt: ts,
        updatedBy: user.name || '',
        doneAt: '', doneByUid: '', doneByName: '',
      };
      repo.set('tasks', id, task);
      return { task };
    },

    /** Title, note, who, job. Returns { error } or { task }. */
    updateTask(id, input) {
      const user = getUser();
      const old = find(id);
      if (!old) return { error: 'Úkol už neexistuje.' };
      const error = validateTask(input);
      if (error) return { error };
      const fields = cleanTask(input);
      const ts = now();
      const patch = { ...fields, ...assignPatch(old.assigneeUid, fields.assigneeUid, user, ts), updatedAt: ts, updatedBy: user?.name || '' };
      repo.update('tasks', id, patch);
      return { task: { ...old, ...patch } };
    },

    /**
     * dir 1 = forward, -1 = back, or a status ('DONE') to jump there (drag on a computer).
     * Returns { status, undo } or null when it cannot move.
     */
    moveTask(id, dir) {
      const user = getUser();
      const old = find(id);
      if (!old) return null;
      const patch = typeof dir === 'string' ? moveToPatch(old, dir, user, now()) : movePatch(old, dir, user, now());
      if (!patch) return null;
      repo.update('tasks', id, patch);
      return { status: patch.status, undo: () => repo.update('tasks', id, undoPatch(old, now(), getUser())) };
    },

    /**
     * Priority by position: the task lands before / after `anchorId` in its column.
     * Returns false when nothing changed.
     */
    reorderTask(id, anchorId, after = false, auto = [], today = undefined) {
      // `auto` = the automatic cards on the board now (autoCards); their place is
      // kept in meta/taskBoard, a task's place on the task itself.
      const task = isAutoId(id) ? auto.find((c) => c.id === id) : find(id);
      if (!task || task.status === 'DONE') return false;
      // What burns (after the deadline, due today / tomorrow) is sorted by the
      // deadline on top of the column; only the rest has a hand-given order.
      const day = today || isoDay(now());
      if (isUrgent(task, day)) return false;
      const column = (groupTasks(all(), { showAllDone: true, auto, today: day })[task.status || 'TODO'] || []).filter((t) => !isUrgent(t, day));
      const patches = reorderPatches(column, id, anchorId, after);
      const ts = now();
      const by = getUser()?.name || '';
      const autoOrder = {};
      for (const p of patches) {
        if (isAutoId(p.id)) autoOrder[p.id.slice(5)] = p.order;
        else repo.update('tasks', p.id, p.id === id ? { order: p.order, updatedAt: ts, updatedBy: by } : { order: p.order });
      }
      if (Object.keys(autoOrder).length) {
        repo.commit([{ type: 'merge', col: 'meta', id: 'taskBoard', data: { autoOrder: { ...getAutoOrder(), ...autoOrder } } }]);
      }
      return patches.length > 0;
    },

    /** I have seen the tasks others gave me (the board was open): the "nové" mark goes away. */
    markAssignedSeen() {
      const user = getUser();
      const fresh = newForMe(all(), user?.id);
      const ts = now();
      for (const t of fresh) repo.update('tasks', t.id, { assigneeSeenAt: ts });
      return fresh.map((t) => t.id);
    },

    /** Only the author may delete (rules check it too). Returns { error } or { task } for undo. */
    deleteTask(id) {
      const user = getUser();
      const task = find(id);
      if (!task) return { error: 'Úkol už neexistuje.' };
      if (task.createdBy && task.createdBy !== user?.id) return { error: 'Smazat může jen ten, kdo úkol zadal.' };
      repo.remove('tasks', id);
      return { task, undo: () => repo.set('tasks', id, task) };
    },
  };
}
