import { describe, it, expect } from 'vitest';
import {
  stepStatus, swipeLabel, moveToPatch, validateTask, cleanTask, movePatch, undoPatch, groupTasks, myOpenCount, teamMembers, initials, DONE_DAYS,
  dueInfo, isUrgent, overdueTasks, newForMe, assignPatch, reorderPatches, vehicleTasks, shoppingTasks, withLiveShopping, autoCards,
} from '../src/domain/tasks.js';

const NOW = '2026-12-05T10:00:00.000Z';
const me = { id: 'me', name: 'Petr' };

describe('úkoly – kroky mezi sloupci', () => {
  it('goes one step forward or back and stops at the ends', () => {
    expect(stepStatus('TODO', 1)).toBe('DOING');
    expect(stepStatus('DOING', 1)).toBe('DONE');
    expect(stepStatus('DONE', 1)).toBeNull();
    expect(stepStatus('DONE', -1)).toBe('DOING');
    expect(stepStatus('TODO', -1)).toBeNull();
  });

  it('says what the swipe will do', () => {
    expect(swipeLabel({ status: 'TODO' }, 1)).toBe('Vezmu si to');
    expect(swipeLabel({ status: 'TODO', assigneeUid: 'x' }, 1)).toBe('Dělám to');
    expect(swipeLabel({ status: 'TODO' }, -1)).toBeNull();
    expect(swipeLabel({ status: 'DOING' }, -1)).toBe('Zpět k udělání');
    expect(swipeLabel({ status: 'DONE' }, 1)).toBeNull();
  });

  it('taking an unassigned task assigns it to me; someone else’s stays theirs', () => {
    expect(movePatch({ status: 'TODO' }, 1, me, NOW)).toMatchObject({ status: 'DOING', assigneeUid: 'me', assigneeName: 'Petr', statusAt: NOW });
    const theirs = movePatch({ status: 'TODO', assigneeUid: 'j', assigneeName: 'Jarda' }, 1, me, NOW);
    expect(theirs.status).toBe('DOING');
    expect(theirs).not.toHaveProperty('assigneeUid');
  });

  it('records who finished it and clears that when it goes back', () => {
    expect(movePatch({ status: 'DOING', assigneeUid: 'me' }, 1, me, NOW)).toMatchObject({ status: 'DONE', doneAt: NOW, doneByUid: 'me', doneByName: 'Petr' });
    expect(movePatch({ status: 'DONE', doneAt: NOW }, -1, me, NOW)).toMatchObject({ status: 'DOING', doneAt: '', doneByName: '' });
    expect(movePatch({ status: 'DONE' }, 1, me, NOW)).toBeNull();
  });

  it('jumps several columns at once (drag on a computer)', () => {
    expect(moveToPatch({ status: 'TODO' }, 'DONE', me, NOW)).toMatchObject({ status: 'DONE', assigneeUid: 'me', doneByName: 'Petr' });
    expect(moveToPatch({ status: 'DONE', doneAt: NOW, assigneeUid: 'me' }, 'TODO', me, NOW)).toMatchObject({ status: 'TODO', doneAt: '' });
    expect(moveToPatch({ status: 'TODO' }, 'TODO', me, NOW)).toBeNull();
  });

  it('undo restores the moved fields', () => {
    const before = { status: 'TODO', statusAt: '2026-12-01', assigneeUid: '', assigneeName: '' };
    expect(undoPatch(before, NOW, me)).toMatchObject({ status: 'TODO', statusAt: '2026-12-01', assigneeUid: '', doneAt: '' });
  });
});

describe('úkoly – zadání', () => {
  it('needs a title and keeps it short', () => {
    expect(validateTask({ title: '  ' })).toMatch(/Napište/);
    expect(validateTask({ title: 'x'.repeat(121) })).toMatch(/dlouhý/);
    expect(validateTask({ title: 'Nabít baterky' })).toBeNull();
  });

  it('cleans spaces and drops a name without a person', () => {
    expect(cleanTask({ title: ' Nabít   baterky ', assigneeName: 'Jarda' })).toEqual({ title: 'Nabít baterky', note: '', assigneeUid: '', assigneeName: '', jobId: '', dueDate: '' });
    expect(cleanTask({ title: 'A', dueDate: '12. 12.' }).dueDate).toBe('');
    expect(validateTask({ title: 'A', dueDate: 'zítra' })).toMatch(/Termín/);
  });
});

describe('úkoly – nástěnka', () => {
  const tasks = [
    { id: 'a', status: 'TODO', createdAt: '2026-12-03' },
    { id: 'b', status: 'TODO', createdAt: '2026-12-01', assigneeUid: 'me' },
    { id: 'c', status: 'DOING', statusAt: '2026-12-04', assigneeUid: 'me' },
    { id: 'd', status: 'DOING', statusAt: '2026-12-02', assigneeUid: 'j' },
    { id: 'e', status: 'DONE', doneAt: '2026-12-04T08:00:00Z', assigneeUid: 'j' },
    { id: 'f', status: 'DONE', doneAt: '2026-12-02T08:00:00Z', assigneeUid: 'me' },
    { id: 'g', status: 'DONE', doneAt: '2026-11-01T08:00:00Z', assigneeUid: 'me' },
    { id: 'h', status: 'nonsense', createdAt: '2026-12-04' },
  ];

  it('sorts the columns and hides old finished tasks', () => {
    const g = groupTasks(tasks, { nowIso: NOW });
    expect(g.TODO.map((t) => t.id)).toEqual(['b', 'a', 'h']);
    expect(g.DOING.map((t) => t.id)).toEqual(['d', 'c']);
    expect(g.DONE.map((t) => t.id)).toEqual(['e', 'f']);
    expect(g.doneHidden).toBe(1);
    expect(groupTasks(tasks, { nowIso: NOW, showAllDone: true }).DONE).toHaveLength(3);
    expect(DONE_DAYS).toBe(14);
  });

  it('"Jen moje" keeps only tasks assigned to me; the badge counts the open ones', () => {
    const g = groupTasks(tasks, { nowIso: NOW, uid: 'me', onlyMine: true });
    expect([...g.TODO, ...g.DOING, ...g.DONE].map((t) => t.id)).toEqual(['b', 'c', 'f']);
    expect(myOpenCount(tasks, 'me')).toBe(2);
    expect(myOpenCount(tasks, '')).toBe(0);
  });

  it('team = approved accounts only, by name', () => {
    const users = [
      { uid: '2', name: 'Petr Matějíček', email: 'PetMatejda@gmail.com' },
      { uid: '1', name: 'Jarda Havrda', email: 'havrda9it@gmail.com' },
      { uid: '3', name: 'Cizí', email: 'someone@example.com' },
      { uid: '1', name: 'Jarda Havrda', email: 'havrda9it@gmail.com' },
    ];
    expect(teamMembers(users)).toEqual([{ uid: '1', name: 'Jarda Havrda' }, { uid: '2', name: 'Petr Matějíček' }]);
    expect(initials('Jarda Havrda')).toBe('JH');
    expect(initials('')).toBe('?');
  });
});

describe('úkoly – termín a nově přiřazené', () => {
  const TODAY = '2026-12-05';
  it('says how far the deadline is; a finished task has none', () => {
    expect(dueInfo({ status: 'TODO', dueDate: '2026-12-03' }, TODAY)).toMatchObject({ days: -2, overdue: true, label: 'po termínu 3. 12.' });
    expect(dueInfo({ status: 'DOING', dueDate: '2026-12-05' }, TODAY)).toMatchObject({ days: 0, overdue: false, soon: true, label: 'do dneška' });
    expect(dueInfo({ status: 'TODO', dueDate: '2026-12-06' }, TODAY).label).toBe('do zítřka');
    expect(dueInfo({ status: 'TODO', dueDate: '2027-01-02' }, TODAY)).toMatchObject({ days: 28, soon: false, label: 'do 2. 1.' });
    expect(dueInfo({ status: 'DONE', dueDate: '2026-12-01' }, TODAY)).toBeNull();
    expect(dueInfo({ status: 'TODO' }, TODAY)).toBeNull();
  });

  it('overdue concerns me when it is mine, nobody’s or I set it', () => {
    const tasks = [
      { id: 'a', status: 'TODO', dueDate: '2026-12-01', assigneeUid: 'me', createdBy: 'x' },
      { id: 'b', status: 'TODO', dueDate: '2026-12-04', assigneeUid: '', createdBy: 'x' },
      { id: 'c', status: 'DOING', dueDate: '2026-12-04', assigneeUid: 'j', createdBy: 'me' },
      { id: 'd', status: 'TODO', dueDate: '2026-12-01', assigneeUid: 'j', createdBy: 'x' },
      { id: 'e', status: 'DONE', dueDate: '2026-12-01', assigneeUid: 'me' },
      { id: 'f', status: 'TODO', dueDate: '2026-12-05', assigneeUid: 'me' },
    ];
    expect(overdueTasks(tasks, TODAY, 'me').map((o) => [o.task.id, o.days, o.mine])).toEqual([['a', 4, true], ['b', 1, true], ['c', 1, false]]);
  });

  it('a task given to somebody else is new for them until they see it', () => {
    const given = assignPatch('', 'j', me, NOW);
    expect(given).toEqual({ assignedAt: NOW, assignedByUid: 'me', assignedByName: 'Petr', assigneeSeenAt: '' });
    expect(assignPatch('j', 'j', me, NOW)).toEqual({});
    expect(assignPatch('j', 'me', me, NOW)).toMatchObject({ assignedByUid: '', assignedAt: '' });
    const tasks = [
      { id: 'a', status: 'TODO', assigneeUid: 'j', ...given },
      { id: 'b', status: 'TODO', assigneeUid: 'j', ...given, assigneeSeenAt: NOW },
      { id: 'c', status: 'DONE', assigneeUid: 'j', ...given },
      { id: 'd', status: 'TODO', assigneeUid: 'j' },
    ];
    expect(newForMe(tasks, 'j').map((t) => t.id)).toEqual(['a']);
    expect(newForMe(tasks, 'me')).toEqual([]);
  });

  it('tasks with a deadline come first in K udělání', () => {
    const g = groupTasks([
      { id: 'old', status: 'TODO', createdAt: '2026-11-01' },
      { id: 'later', status: 'TODO', createdAt: '2026-11-03', dueDate: '2026-12-20' },
      { id: 'soon', status: 'TODO', createdAt: '2026-11-04', dueDate: '2026-12-06' },
    ], { nowIso: NOW });
    expect(g.TODO.map((t) => t.id)).toEqual(['soon', 'later', 'old']);
  });
});

describe('Úkoly › hoří (termín přebije ruční pořadí)', () => {
  const today = '2026-12-05';
  const list = [
    { id: 'top', status: 'TODO', createdAt: '2026-11-01', order: 1000 },
    { id: 'second', status: 'TODO', createdAt: '2026-11-02', order: 2000 },
    { id: 'tomorrow', status: 'TODO', createdAt: '2026-11-03', dueDate: '2026-12-06', order: 500 },
    { id: 'overdue', status: 'TODO', createdAt: '2026-12-05', dueDate: '2026-11-20' },
    { id: 'later', status: 'TODO', createdAt: '2026-11-04', dueDate: '2026-12-07' },
    { id: 'doing', status: 'DOING', statusAt: '2026-11-01', order: 1000 },
    { id: 'doingLate', status: 'DOING', statusAt: '2026-12-01', dueDate: '2026-12-05' },
    { id: 'doneLate', status: 'DONE', doneAt: '2026-12-04', dueDate: '2026-11-01' },
  ];

  it('after the deadline, today and tomorrow burn; later and finished do not', () => {
    expect(list.filter((t) => isUrgent(t, today)).map((t) => t.id)).toEqual(['tomorrow', 'overdue', 'doingLate']);
  });

  it('burning tasks are on top by deadline, the rest keeps the hand-given order', () => {
    const g = groupTasks(list, { nowIso: NOW, today });
    expect(g.TODO.map((t) => t.id)).toEqual(['overdue', 'tomorrow', 'top', 'second', 'later']);
    expect(g.DOING.map((t) => t.id)).toEqual(['doingLate', 'doing']);
  });
});

describe('Úkoly › pořadí (priorita posunem)', () => {
  const col = (list) => groupTasks(list, { nowIso: NOW }).TODO.map((t) => t.id);
  const apply = (list, patches) => list.map((t) => ({ ...t, ...(patches.find((p) => p.id === t.id) || {}) }));
  const base = [
    { id: 'a', status: 'TODO', createdAt: '2026-11-01' },
    { id: 'b', status: 'TODO', createdAt: '2026-11-02' },
    { id: 'c', status: 'TODO', createdAt: '2026-11-03' },
    { id: 'd', status: 'TODO', createdAt: '2026-11-04' },
  ];

  it('moves a task up and fixes only the tasks down to its new place', () => {
    const patches = reorderPatches(groupTasks(base).TODO, 'c', 'a', false);
    expect(patches).toEqual([{ id: 'c', order: 1000 }]);
    expect(col(apply(base, patches))).toEqual(['c', 'a', 'b', 'd']);
  });

  it('moves a task down: everything above it gets a place', () => {
    const patches = reorderPatches(groupTasks(base).TODO, 'a', 'c', true);
    expect(patches.map((p) => p.id)).toEqual(['b', 'c', 'a']);
    expect(col(apply(base, patches))).toEqual(['b', 'c', 'a', 'd']);
  });

  it('keeps earlier manual places and does nothing when the place is the same', () => {
    let list = apply(base, reorderPatches(groupTasks(base).TODO, 'd', 'a', false)); // d a b c
    list = apply(list, reorderPatches(groupTasks(list).TODO, 'c', 'a', false));    // d c a b
    expect(col(list)).toEqual(['d', 'c', 'a', 'b']);
    expect(reorderPatches(groupTasks(list).TODO, 'c', 'd', true)).toEqual([]);
    expect(reorderPatches(groupTasks(list).TODO, 'c', 'nope', true)).toEqual([]);
  });

  it('a hand-placed task goes before a deadline; a new task waits at the end', () => {
    const list = [
      { id: 'due', status: 'TODO', createdAt: '2026-11-05', dueDate: '2026-12-20' },
      { id: 'top', status: 'TODO', createdAt: '2026-11-06', order: 1000 },
      { id: 'new', status: 'TODO', createdAt: '2026-11-07' },
    ];
    expect(col(list)).toEqual(['top', 'due', 'new']);
  });

  it('changing the column forgets the place, "Vrátit" brings it back', () => {
    const task = { id: 'a', status: 'TODO', order: 2000 };
    const patch = movePatch(task, 1, { id: 'me', name: 'Já' }, '2026-12-05T10:00:00.000Z');
    expect(patch.order).toBeNull();
    expect(undoPatch(task, '2026-12-05T10:01:00.000Z', { name: 'Já' }).order).toBe(2000);
  });
});

describe('Úkoly › automatické karty z Aut', () => {
  const vehicles = [
    { id: 'v1', name: 'Sprinter', plate: '1AB 2345', stkDue: '2026-11', vignetteDue: '2027-12-31' },
    { id: 'v2', name: 'Viano', plate: '2CD 0001', stkDue: '2028-01', vignetteDue: '2026-12-20' },
    { id: 'v3', name: 'Stará', plate: '3EF 0002', stkDue: '2026-01', active: false },
  ];
  it('offers STK and vignettes that run out until somebody takes them', () => {
    const cards = vehicleTasks(vehicles, [], '2026-12-05');
    expect(cards.map((c) => c.title)).toEqual(['Zajistit STK: Sprinter 1AB 2345', 'Koupit dálniční známku: Viano 2CD 0001']);
    expect(cards[0]).toMatchObject({ auto: true, status: 'TODO', vehicleId: 'v1', dueDate: '2026-11-30', sourceKey: 'vehicle-v1-stk-2026-11' });
    const taken = [{ id: 't', status: 'DOING', sourceKey: 'vehicle-v1-stk-2026-11' }];
    expect(vehicleTasks(vehicles, taken, '2026-12-05').map((c) => c.vehicleId)).toEqual(['v2']);
    // A new STK date on the vehicle: nothing to do now, and next time it is a new card.
    expect(vehicleTasks([{ ...vehicles[0], stkDue: '2028-11' }], taken, '2026-12-05')).toEqual([]);
    expect(vehicleTasks([{ ...vehicles[0], stkDue: '2028-11' }], taken, '2028-11-01').map((c) => c.sourceKey)).toContain('vehicle-v1-stk-2028-11');
  });
});

describe('Úkoly › karta Nákup', () => {
  const shopping = [
    { id: 'a', name: 'Kafe', createdAt: '2026-12-05', boughtAt: '' },
    { id: 'b', name: 'Voda', createdAt: '2026-12-06', boughtAt: '' },
    { id: 'c', name: 'Mléko', boughtAt: '2026-12-06T10:00:00.000Z' },
  ];
  it('is one card while something waits and nobody took the shopping', () => {
    expect(shoppingTasks(shopping, [])).toEqual([expect.objectContaining({ auto: true, sourceKey: 'shopping', title: 'Nákup · 2 věci', note: 'kafe, voda' })]);
    expect(shoppingTasks([shopping[2]], [])).toEqual([]);
    expect(shoppingTasks(shopping, [{ id: 't', status: 'DOING', sourceKey: 'shopping' }])).toEqual([]);
    // The last shopping is done and things wait again: the card is back.
    expect(shoppingTasks(shopping, [{ id: 't', status: 'DONE', sourceKey: 'shopping' }])).toHaveLength(1);
  });
  it('a taken shopping task shows what waits now', () => {
    const task = { id: 't', status: 'DOING', sourceKey: 'shopping', title: 'Nákup', note: '' };
    expect(withLiveShopping(task, shopping)).toMatchObject({ id: 't', title: 'Nákup · 2 věci', note: 'kafe, voda' });
    expect(withLiveShopping(task, []).note).toContain('prázdný');
    const other = { id: 'x', status: 'TODO', title: 'Jiný' };
    expect(withLiveShopping(other, shopping)).toBe(other);
  });
});

describe('Úkoly › automatické karty v pořadí', () => {
  it('unplaced cards are on top, a placed card sits where it was put', () => {
    const tasks = [{ id: 'a', status: 'TODO', createdAt: '2026-11-01', order: 1000 }, { id: 'b', status: 'TODO', createdAt: '2026-11-02' }];
    const shopping = [{ id: 's', name: 'Kafe', boughtAt: '' }];
    const ids = (autoOrder) => groupTasks(tasks, { auto: autoCards({ shopping, tasks, today: '2026-12-05', autoOrder }) }).TODO.map((t) => t.id);
    expect(ids({})).toEqual(['a', 'auto:shopping', 'b']);
    expect(ids({ shopping: 500 })).toEqual(['auto:shopping', 'a', 'b']);
    expect(groupTasks(tasks, { onlyMine: true, uid: 'x', auto: autoCards({ shopping, tasks }) }).TODO).toEqual([]);
  });
});
