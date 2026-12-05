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

  it('giving a task to somebody is new for them until their board marks it seen', () => {
    const { task } = actions.createTask({ title: 'A', assigneeUid: 'j', assigneeName: 'Jarda', dueDate: '2026-12-10' });
    expect(tasks()[0]).toMatchObject({ dueDate: '2026-12-10', assignedByUid: 'me', assignedByName: 'Petr', assigneeSeenAt: '' });
    expect(actions.markAssignedSeen()).toEqual([]); // I am not the assignee
    user = { id: 'j', name: 'Jarda' };
    expect(actions.markAssignedSeen()).toEqual([task.id]);
    expect(tasks()[0].assigneeSeenAt).toBeTruthy();
    expect(actions.markAssignedSeen()).toEqual([]);
    // Taking it over myself is not news; giving it on is.
    actions.updateTask(task.id, { title: 'A', assigneeUid: 'j', assigneeName: 'Jarda' });
    expect(tasks()[0].assigneeSeenAt).toBeTruthy();
    actions.updateTask(task.id, { title: 'A', assigneeUid: 'me', assigneeName: 'Petr' });
    expect(tasks()[0]).toMatchObject({ assignedByUid: 'j', assigneeSeenAt: '', dueDate: '' });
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

describe('úkoly – pořadí včetně automatických karet', () => {
  it('a task can go above an automatic card; the card keeps its place in meta/taskBoard', () => {
    const { task } = actions.createTask({ title: 'Nabít baterky' });
    const card = { id: 'auto:shopping', auto: true, sourceKey: 'shopping', status: 'TODO', order: null };
    expect(actions.reorderTask(task.id, card.id, false, [card])).toBe(true);
    expect(tasks()[0].order).toBe(1000);
    // The other way round: the card goes on top, its place is stored in meta.
    expect(actions.reorderTask(card.id, task.id, false, [card])).toBe(true);
    expect(mem.all('meta')).toEqual([expect.objectContaining({ id: 'taskBoard', autoOrder: { shopping: 1000 } })]);
    expect(tasks()[0].order).toBe(2000);
    expect(actions.reorderTask('auto:nope', task.id, false, [card])).toBe(false);
  });
});
