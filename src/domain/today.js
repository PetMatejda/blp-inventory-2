// Přehled › Dnes: what the home screen shows above the job list.
// Pure, tested (tests/today.test.js). Nothing here nags: a part with nothing
// to say is left out, and an empty result hides the whole block.
import { isWorkday, defaultTimes } from './attendance.js';
import { buildAgenda } from './productionCalendar.js';

/** How many calendar entries a day shows before "a další N". */
export const AGENDA_LIMIT = 4;

/**
 * @returns {{
 *   attendance: null | { date, defaults },   // today is a workday and I have no record yet
 *   agenda: [{ date, isToday, items, more }],  // today and tomorrow from the calendar + app jobs
 *   isEmpty: boolean,
 * }}
 */
export function buildToday({ today, uid, attendance = [], calendar = null, jobs = [] }) {
  const mine = uid ? attendance.filter((r) => r.uid === uid) : [];
  const attendanceTile = uid && isWorkday(today) && !mine.some((r) => r.date === today)
    ? { date: today, defaults: defaultTimes(mine) }
    : null;

  const agenda = buildAgenda({ calendar, jobs, from: today, days: 2 }).map(({ date, items }) => ({
    date,
    isToday: date === today,
    items: items.slice(0, AGENDA_LIMIT),
    more: Math.max(0, items.length - AGENDA_LIMIT),
  }));

  return { attendance: attendanceTile, agenda, isEmpty: !attendanceTile && agenda.length === 0 };
}
