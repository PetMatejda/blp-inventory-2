// Přehled › Dnes: what the home screen shows above the job list.
// Pure, tested (tests/today.test.js). Nothing here nags: a part with nothing
// to say is left out, and an empty result hides the whole block.
import { isWorkday, defaultTimes } from './attendance.js';
import { buildAgenda } from './productionCalendar.js';
import { plural } from './labels.js';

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

const day = (iso) => String(iso || '').slice(0, 10);
const dayNumber = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
const startOf = (job) => day(job.riggingDate || job.date);

/**
 * When a job happens, seen from today: "dnes", "zítra", "za 5 dní", "probíhá",
 * "skončila před 3 dny". tone: 'now' | 'soon' | 'later' | 'past'. null without a date.
 */
export function jobWhen(job, today) {
  const start = startOf(job);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const endRaw = day(job.deriggingDate);
  const end = /^\d{4}-\d{2}-\d{2}$/.test(endRaw) && endRaw > start ? endRaw : start;
  const toStart = dayNumber(start) - dayNumber(today);
  if (toStart > 1) return { label: `za ${toStart} ${plural(toStart, 'den', 'dny', 'dní')}`, tone: 'later' };
  if (toStart === 1) return { label: 'zítra', tone: 'soon' };
  if (toStart === 0) return { label: 'dnes', tone: 'now' };
  const afterEnd = dayNumber(today) - dayNumber(end);
  if (afterEnd < 0) return { label: 'probíhá', tone: 'now' };
  if (afterEnd === 0) return { label: 'dnes končí', tone: 'now' };
  return { label: `skončila před ${afterEnd} ${afterEnd === 1 ? 'dnem' : 'dny'}`, tone: 'past' };
}

/** Active jobs for Přehled: the earliest first (what is running or comes next), undated last. */
export function sortJobsForHome(jobs = []) {
  return [...jobs].sort((a, b) => (startOf(a) || '9').localeCompare(startOf(b) || '9')
    || String(a.name || '').localeCompare(String(b.name || ''), 'cs'));
}
