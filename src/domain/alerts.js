// "Upozornění": everything that needs someone's attention, from all parts of the app.
// Pure function over the live data; the UI groups by severity and opens `target`.
//
// One thing is dealt with in one place and gets louder only when it burns:
//   - STK / vignette that comes up is a card on the task board (vehicleTasks);
//     the bell speaks up in the last week or after the deadline, and goes quiet
//     ('info') once somebody has taken the task.
//   - `home: false` = already shown elsewhere on Přehled (attendance chips,
//     Moje úkoly), so the Upozornění block there leaves it out.
//
// severity: 'critical' (act now) | 'warning' (soon) | 'info' (good to know)
// target:   where a tap leads — { tab: 'vehicles', vehicleId } | { tab: 'catalog', warehouseTab, catalogId? }
//           | { tab: 'packing', jobId } | { tab: 'tasks', taskId } | { tab: 'personal' }
import { vehicleAlerts, DEADLINES } from './vehicles.js';
import { plural } from './labels.js';
import { overdueTasks } from './tasks.js';
import { missingDays } from './attendance.js';

const SEVERITY_RANK = { critical: 0, warning: 1, info: 2 };
const GROUP_RANK = { vehicles: 0, stock: 1, jobs: 2, tasks: 3, attendance: 4 };
export const ALERT_GROUPS = { vehicles: 'Auta', stock: 'Sklad', jobs: 'Zakázky', tasks: 'Úkoly', attendance: 'Docházka' };
const DOW = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
const fmtDay = (iso) => `${DOW[new Date(`${iso}T12:00:00`).getDay()]} ${+iso.slice(8, 10)}. ${+iso.slice(5, 7)}.`;
const ks = (n) => `${n} ks`;

export function buildAlerts({ vehicles = [], stockLevels = [], stockUnits = [], catalog = [], jobs = [], jobItems = [], stocktakes = [], tasks = [], attendance = [], uid = '' }, today) {
  const alerts = [];
  const nameOf = (id) => catalog.find((c) => c.id === id)?.name || id;

  // Vehicles: STK and motorway vignette, only in the last week or after the deadline.
  for (const v of vehicles) {
    if (v.active === false) continue;
    for (const s of vehicleAlerts(v, today)) {
      if (s.level === 'warn') continue; // a card on the task board is enough for now
      const key = `vehicle-${v.id}-${s.kind}-${v[DEADLINES[s.kind].field]}`;
      const taken = tasks.find((t) => t.sourceKey === key && t.status !== 'DONE');
      alerts.push({
        id: `vehicle-${v.id}-${s.kind}`,
        group: 'vehicles',
        severity: taken ? 'info' : 'critical',
        title: `${v.name} ${v.plate}`,
        detail: taken ? `${s.text} – řeší ${taken.assigneeName || 'někdo z týmu'}` : s.text,
        sortKey: s.days,
        target: { tab: 'vehicles', vehicleId: v.id },
      });
    }
  }

  // Warehouse: pieces missing after a job, pieces in service.
  for (const level of stockLevels) {
    const id = level.catalogId || level.id;
    if (level.missing > 0) {
      const codes = stockUnits.filter((u) => u.catalogId === id && u.status === 'MISSING').map((u) => u.code);
      alerts.push({
        id: `missing-${id}`, group: 'stock', severity: 'critical',
        title: nameOf(id),
        detail: `Chybí po zakázce: ${ks(level.missing)}${codes.length ? ` (${codes.join(', ')})` : ''}`,
        sortKey: -level.missing,
        target: { tab: 'catalog', warehouseTab: 'stock', catalogId: id },
      });
    }
    if (level.inService > 0) {
      const codes = stockUnits.filter((u) => u.catalogId === id && u.status === 'IN_SERVICE').map((u) => u.code);
      alerts.push({
        id: `service-${id}`, group: 'stock', severity: 'warning',
        title: nameOf(id),
        detail: `V servisu: ${ks(level.inService)}${codes.length ? ` (${codes.join(', ')})` : ''}`,
        sortKey: -level.inService,
        target: { tab: 'catalog', warehouseTab: 'stock', catalogId: id },
      });
    }
  }

  // Active jobs: damaged equipment reported on site.
  for (const job of jobs) {
    if (job.status !== 'ACTIVE') continue;
    const damaged = jobItems.filter((i) => i.jobId === job.id && i.status === 'DAMAGED');
    if (!damaged.length) continue;
    alerts.push({
      id: `damaged-${job.id}`, group: 'jobs', severity: 'warning',
      title: job.name,
      detail: `${damaged.length} ${plural(damaged.length, 'položka se závadou', 'položky se závadou', 'položek se závadou')}: ${damaged.map((i) => i.name).slice(0, 3).join(', ')}${damaged.length > 3 ? '…' : ''}`,
      sortKey: -damaged.length,
      target: { tab: 'packing', jobId: job.id },
    });
  }

  // A stocktake that is still open.
  for (const st of stocktakes) {
    if (st.status !== 'OPEN') continue;
    alerts.push({
      id: `stocktake-${st.id}`, group: 'stock', severity: 'info',
      title: 'Probíhá inventura',
      detail: st.startedBy ? `Zahájil(a) ${String(st.startedBy).replace(/\s*\([A-Z]+\)$/, '')}` : 'Dokončete ji, ať se stavy srovnají.',
      sortKey: 0,
      target: { tab: 'catalog', warehouseTab: 'stocktake' },
    });
  }

  // Tasks after the deadline: mine and nobody's are urgent, the ones I gave to
  // someone else are only a warning (I cannot do them, but I want to know).
  for (const { task, days, mine } of overdueTasks(tasks, today, uid)) {
    if (String(task.sourceKey || '').startsWith('vehicle-')) continue; // the vehicle alert above already says it
    const who = !task.assigneeUid ? 'nikdo si ho nevzal' : task.assigneeUid === uid ? 'je na mně' : `má ho ${task.assigneeName || '—'}`;
    alerts.push({
      id: `task-${task.id}`, group: 'tasks', severity: mine ? 'critical' : 'warning',
      title: task.title,
      detail: `Úkol ${days} ${plural(days, 'den', 'dny', 'dní')} po termínu – ${who}`,
      sortKey: -days,
      home: task.assigneeUid !== uid || !uid, // mine are red in Moje úkoly on Přehled
      target: { tab: 'tasks', taskId: task.id },
    });
  }

  // My attendance: workdays of the last week without a record, as one alert.
  const missing = missingDays(attendance, uid, today);
  if (missing.length) {
    alerts.push({
      id: 'attendance-missing', group: 'attendance', severity: 'warning',
      title: `Chybí docházka za ${missing.length} ${plural(missing.length, 'den', 'dny', 'dní')}`,
      detail: `${missing.map(fmtDay).join(', ')} – doplň v Osobní`,
      sortKey: -missing.length,
      home: false, // Přehled has the day chips right on top
      target: { tab: 'personal' },
    });
  }

  return alerts.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
    || GROUP_RANK[a.group] - GROUP_RANK[b.group]
    || a.sortKey - b.sortKey
    || a.title.localeCompare(b.title, 'cs'));
}

/** Counts for badges. `urgent` = critical + warning (what the badge shows). */
export function alertCounts(alerts) {
  const c = { critical: 0, warning: 0, info: 0 };
  for (const a of alerts) c[a.severity]++;
  return { ...c, urgent: c.critical + c.warning, total: alerts.length };
}
