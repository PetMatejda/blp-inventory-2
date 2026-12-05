import { describe, it, expect } from 'vitest';
import {
  stepStatus, swipeLabel, moveToPatch, validateTask, cleanTask, movePatch, undoPatch, groupTasks, myOpenCount, teamMembers, initials, DONE_DAYS,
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
    expect(cleanTask({ title: ' Nabít   baterky ', assigneeName: 'Jarda' })).toEqual({ title: 'Nabít baterky', note: '', assigneeUid: '', assigneeName: '', jobId: '' });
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
