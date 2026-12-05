import { describe, it, expect } from 'vitest';
import { buildAlerts, alertCounts } from '../src/domain/alerts.js';

const TODAY = '2026-11-15';

describe('upozornění', () => {
  const data = {
    vehicles: [
      { id: 'a', name: 'Sprinter', plate: '9AN 8877', stkDue: '2026-11-10', vignetteDue: '2027-04-21' },
      { id: 'b', name: 'Viano', plate: '6P7 1711', stkDue: '2027-09', vignetteDue: '2026-12-01' },
      { id: 'c', name: 'Vyřazený', plate: 'X', stkDue: '2020-01', active: false },
    ],
    catalog: [{ id: 'k1', name: 'Gaffair 4 kW' }, { id: 'k2', name: 'Ballast 600 W' }],
    stockLevels: [{ id: 'k1', catalogId: 'k1', inStock: 3, missing: 1, inService: 0 }, { id: 'k2', catalogId: 'k2', inStock: 5, inService: 2 }],
    stockUnits: [{ id: 'u1', catalogId: 'k1', code: '1001', status: 'MISSING' }, { id: 'u2', catalogId: 'k2', code: '240', status: 'IN_SERVICE' }],
    jobs: [{ id: 'j1', name: 'Granilla', status: 'ACTIVE' }, { id: 'j2', name: 'Stará', status: 'ARCHIVED' }],
    jobItems: [{ id: 'i1', jobId: 'j1', name: 'Tuba 5x2', status: 'DAMAGED' }, { id: 'i2', jobId: 'j2', name: 'X', status: 'DAMAGED' }],
    consumables: [{ id: 'c1', name: 'Gaffa černá', state: 2 }, { id: 'c2', name: 'Baterie AA', state: 1 }],
    stocktakes: [{ id: 's1', status: 'OPEN', startedBy: 'Petr (ADMIN)' }],
  };

  it('collects alerts from vehicles, stock, jobs and stocktakes, most urgent first (consumables are ignored)', () => {
    const alerts = buildAlerts(data, TODAY);
    expect(alerts.map((a) => a.id)).toEqual([
      'vehicle-a-stk', 'missing-k1',
      'service-k2', 'damaged-j1', // the vignette due in 16 days is only a card in Úkoly
      'stocktake-s1',
    ]);
    expect(alerts[0]).toMatchObject({ severity: 'critical', detail: 'STK propadlá před 5 dny', target: { tab: 'vehicles', vehicleId: 'a' } });
    expect(alerts[1].detail).toBe('Chybí po zakázce: 1 ks (1001)');
    expect(alerts.find((a) => a.id === 'service-k2')).toMatchObject({ detail: 'V servisu: 2 ks (240)', target: { warehouseTab: 'stock', catalogId: 'k2' } });
    expect(alerts.find((a) => a.id === 'damaged-j1').detail).toBe('1 položka se závadou: Tuba 5x2');
    expect(alerts.find((a) => a.id === 'stocktake-s1').detail).toBe('Zahájil(a) Petr');
    expect(alertCounts(alerts)).toEqual({ critical: 2, warning: 2, info: 1, urgent: 4, total: 5 });
  });

  it('a vehicle deadline somebody took is only a quiet note with the name', () => {
    const tasks = [
      { id: 't1', title: 'STK Sprinter', status: 'DOING', sourceKey: 'vehicle-a-stk-2026-11-10', assigneeUid: 'j', assigneeName: 'Jarda' },
      { id: 't2', title: 'Stará STK', status: 'DONE', sourceKey: 'vehicle-b-vignette-2026-11-20', assigneeName: 'Petr' },
    ];
    const vehicles = [data.vehicles[0], { id: 'b', name: 'Viano', plate: '6P7 1711', vignetteDue: '2026-11-20' }];
    const alerts = buildAlerts({ vehicles, tasks, uid: 'me' }, TODAY);
    expect(alerts.find((a) => a.id === 'vehicle-a-stk')).toMatchObject({ severity: 'info', detail: 'STK propadlá před 5 dny – řeší Jarda' });
    // 5 days left and the finished task does not count: it speaks up.
    expect(alerts.find((a) => a.id === 'vehicle-b-vignette')).toMatchObject({ severity: 'critical' });
    expect(alertCounts(alerts).urgent).toBe(1);
  });

  it('tasks after the deadline: mine and nobody’s are urgent, the ones I gave away a warning', () => {
    const tasks = [
      { id: 't1', title: 'Nabít V-mount', status: 'TODO', dueDate: '2026-11-12', assigneeUid: 'me', createdBy: 'x' },
      { id: 't2', title: 'Objednat gaffu', status: 'DOING', dueDate: '2026-11-14', assigneeUid: 'j', assigneeName: 'Jarda', createdBy: 'me' },
      { id: 't3', title: 'Cizí', status: 'TODO', dueDate: '2026-11-01', assigneeUid: 'j', createdBy: 'x' },
      { id: 't4', title: 'Včas', status: 'TODO', dueDate: '2026-11-15', assigneeUid: 'me' },
    ];
    const alerts = buildAlerts({ tasks, uid: 'me' }, TODAY);
    expect(alerts).toEqual([
      expect.objectContaining({ id: 'task-t1', group: 'tasks', severity: 'critical', detail: 'Úkol 3 dny po termínu – je na mně', target: { tab: 'tasks', taskId: 't1' } }),
      expect.objectContaining({ id: 'task-t2', severity: 'warning', detail: 'Úkol 1 den po termínu – má ho Jarda' }),
    ]);
    // Přehled shows my own tasks in Moje úkoly, so only the other one stays in its Upozornění.
    expect(alerts.map((a) => a.home)).toEqual([false, true]);
  });

  it('nothing to report', () => {
    expect(buildAlerts({}, TODAY)).toEqual([]);
  });
});

describe('Upozornění › docházka', () => {
  it('one warning for my missing workdays of the last week, none for a newcomer', () => {
    const attendance = [
      { uid: 'me', date: '2026-12-01', type: 'SKLAD', from: '08:00', to: '16:00' },
      { uid: 'me', date: '2026-12-03', type: 'SKLAD', from: '08:00', to: '16:00' },
    ];
    const mine = buildAlerts({ attendance, uid: 'me' }, '2026-12-05').filter((a) => a.group === 'attendance');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ severity: 'warning', title: 'Chybí docházka za 2 dny', target: { tab: 'personal' } });
    expect(mine[0].detail).toContain('St 2. 12., Pá 4. 12.');
    expect(mine[0].home).toBe(false);
    expect(buildAlerts({ attendance, uid: 'new' }, '2026-12-05').filter((a) => a.group === 'attendance')).toEqual([]);
  });
});
