import { describe, it, expect } from 'vitest';
import { buildToday, AGENDA_LIMIT } from '../src/domain/today.js';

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
