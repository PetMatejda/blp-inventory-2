// Úkoly (collection `tasks`): create, edit, move between columns, delete.
// Rules: src/domain/tasks.js. No audit entries – a task moves often and keeps
// who/when on itself (createdBy, statusAt, doneBy…); the audit log stays for gear.
import { validateTask, cleanTask, movePatch, moveToPatch, undoPatch } from '../domain/tasks.js';

/** @param getUser () => { id, name, email } of the signed-in person */
export function createTaskActions({ repo, getState, getUser }) {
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
      const task = {
        id,
        ...cleanTask(input),
        status: 'TODO',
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
      const patch = { ...cleanTask(input), updatedAt: now(), updatedBy: user?.name || '' };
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
