import { describe, it, expect, beforeEach } from 'vitest';
import { createTaskActions } from '../src/services/taskActions.js';
import { createMemoryRepo } from './memoryRepo.js';

let mem;
let user;
let actions;
const tasks = () => mem.all('tasks');

beforeEach(() => {
  mem = createMemoryRepo({ tasks: [] });
  user = { id: 'me', name: 'Petr', email: 'petmatejda@gmail.com' };
  actions = createTaskActions({ repo: mem.repo, getState: mem.state, getUser: () => user });
});

describe('úkoly – akce', () => {
  it('creates a task in K udělání with its author', () => {
    const { task } = actions.createTask({ title: ' Nabít V-mount ', assigneeUid: 'j', assigneeName: 'Jarda' });
    expect(tasks()).toEqual([expect.objectContaining({ id: task.id, title: 'Nabít V-mount', status: 'TODO', createdBy: 'me', createdByName: 'Petr', assigneeName: 'Jarda' })]);
    expect(actions.createTask({ title: '' }).error).toBeTruthy();
  });

  it('moves forward, back and undoes the move', () => {
    const { task } = actions.createTask({ title: 'Kabel Skypanel' });
    actions.moveTask(task.id, 1);
    expect(tasks()[0]).toMatchObject({ status: 'DOING', assigneeUid: 'me' });
    const done = actions.moveTask(task.id, 1);
    expect(tasks()[0]).toMatchObject({ status: 'DONE', doneByName: 'Petr' });
    expect(actions.moveTask(task.id, 1)).toBeNull();
    done.undo();
    expect(tasks()[0]).toMatchObject({ status: 'DOING', doneAt: '' });
  });

  it('edits the text and the person', () => {
    const { task } = actions.createTask({ title: 'A' });
    actions.updateTask(task.id, { title: 'B', note: 'pozn.', assigneeUid: 'j', assigneeName: 'Jarda' });
    expect(tasks()[0]).toMatchObject({ title: 'B', note: 'pozn.', assigneeName: 'Jarda', status: 'TODO' });
  });

  it('only the author deletes; delete can be undone', () => {
    const { task } = actions.createTask({ title: 'A' });
    user = { id: 'other', name: 'Jarda' };
    expect(actions.deleteTask(task.id).error).toMatch(/jen ten/);
    user = { id: 'me', name: 'Petr' };
    const r = actions.deleteTask(task.id);
    expect(tasks()).toHaveLength(0);
    r.undo();
    expect(tasks()).toHaveLength(1);
  });
});
