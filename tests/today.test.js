import { describe, it, expect } from 'vitest';
import { buildToday, AGENDA_LIMIT, jobWhen, sortJobsForHome } from '../src/domain/today.js';
import { myTopTasks } from '../src/domain/tasks.js';

const FRIDAY = '2026-12-04';
const SATURDAY = '2026-12-05';

describe('Přehled › Dnes', () => {
  it('asks for attendance on a workday without my record, with my usual times', () => {
    const attendance = [
      { uid: 'me', date: '2026-12-03', type: 'RIGGING', from: '07:00', to: '15:30' },
      { uid: 'other', date: FRIDAY, type: 'SKLAD', from: '08:00', to: '16:00' },
    ];
    const r = buildToday({ today: FRIDAY, uid: 'me', attendance });
    expect(r.attendance).toEqual({ date: FRIDAY, defaults: { from: '07:00', to: '15:30', type: 'RIGGING' } });
    expect(r.isEmpty).toBe(false);
  });

  it('does not ask when today is filled in, on a weekend or when signed out', () => {
    const filled = [{ uid: 'me', date: FRIDAY, type: 'SKLAD', from: '08:00', to: '16:00' }];
    expect(buildToday({ today: FRIDAY, uid: 'me', attendance: filled }).attendance).toBeNull();
    expect(buildToday({ today: SATURDAY, uid: 'me' }).attendance).toBeNull();
    expect(buildToday({ today: FRIDAY, uid: null }).attendance).toBeNull();
    expect(buildToday({ today: SATURDAY, uid: 'me' }).isEmpty).toBe(true);
  });

  it('lists today and tomorrow from the calendar and active app jobs', () => {
    const calendar = { projects: [{ id: 'p', name: 'Škoda', jobs: [{ id: 'a', title: 'Reklama', phases: [{ type: 'shooting', start: '2026-12-04', end: '2026-12-10' }] }] }] };
    const jobs = [
      { id: 'j1', name: 'Ordinace', status: 'ACTIVE', riggingDate: '2026-12-05' },
      { id: 'j2', name: 'Stará', status: 'ARCHIVED', riggingDate: '2026-12-05' },
      { id: 'j3', name: 'Později', status: 'ACTIVE', riggingDate: '2026-12-09' },
    ];
    const r = buildToday({ today: SATURDAY, uid: 'me', calendar, jobs });
    expect(r.agenda.map((d) => [d.date, d.isToday, d.items.map((i) => i.title)])).toEqual([
      ['2026-12-05', true, ['Reklama', 'Ordinace']],
      ['2026-12-06', false, ['Reklama']],
    ]);
    expect(r.agenda[0].items[1].jobId).toBe('j1');
  });

  it('shows a few entries per day and counts the rest', () => {
    const jobs = Array.from({ length: AGENDA_LIMIT + 2 }, (_, i) => ({ id: `j${i}`, name: `Job ${i}`, status: 'ACTIVE', riggingDate: SATURDAY }));
    const [day] = buildToday({ today: SATURDAY, uid: 'me', jobs }).agenda;
    expect(day.items).toHaveLength(AGENDA_LIMIT);
    expect(day.more).toBe(2);
  });
});

describe('Přehled › zakázky a moje úkoly', () => {
  const T = '2026-12-05';
  it('says when a job happens', () => {
    expect(jobWhen({ riggingDate: '2026-12-10', deriggingDate: '2026-12-10' }, T)).toEqual({ label: 'za 5 dní', tone: 'later' });
    expect(jobWhen({ riggingDate: '2026-12-07' }, T).label).toBe('za 2 dny');
    expect(jobWhen({ riggingDate: '2026-12-06' }, T)).toEqual({ label: 'zítra', tone: 'soon' });
    expect(jobWhen({ date: '2026-12-05T08:00:00.000Z' }, T)).toEqual({ label: 'dnes', tone: 'now' });
    expect(jobWhen({ riggingDate: '2026-12-03', deriggingDate: '2026-12-08' }, T).label).toBe('probíhá');
    expect(jobWhen({ riggingDate: '2026-12-03', deriggingDate: '2026-12-05' }, T).label).toBe('dnes končí');
    expect(jobWhen({ riggingDate: '2026-12-01', deriggingDate: '2026-12-02' }, T)).toEqual({ label: 'skončila před 3 dny', tone: 'past' });
    expect(jobWhen({ riggingDate: '2026-12-04' }, T).label).toBe('skončila před 1 dnem');
    expect(jobWhen({}, T)).toBeNull();
  });

  it('puts the earliest job first and undated ones last', () => {
    const jobs = [{ name: 'C' }, { name: 'B', riggingDate: '2026-12-10' }, { name: 'A', date: '2026-12-03' }];
    expect(sortJobsForHome(jobs).map((j) => j.name)).toEqual(['A', 'B', 'C']);
  });

  it('shows my most pressing tasks: deadline, then in progress, then oldest', () => {
    const tasks = [
      { id: 'old', status: 'TODO', assigneeUid: 'me', createdAt: '2026-11-01' },
      { id: 'doing', status: 'DOING', assigneeUid: 'me', createdAt: '2026-11-20' },
      { id: 'due', status: 'TODO', assigneeUid: 'me', createdAt: '2026-11-25', dueDate: '2026-12-06' },
      { id: 'newer', status: 'TODO', assigneeUid: 'me', createdAt: '2026-11-10' },
      { id: 'done', status: 'DONE', assigneeUid: 'me' },
      { id: 'theirs', status: 'TODO', assigneeUid: 'j' },
    ];
    const r = myTopTasks(tasks, 'me', 3);
    expect(r.items.map((t) => t.id)).toEqual(['due', 'doing', 'old']);
    expect(r.more).toBe(1);
    expect(myTopTasks(tasks, '')).toEqual({ items: [], more: 0 });
  });
});
