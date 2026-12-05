// Přehled › Dnes: what the home screen shows above the job list.
// Pure, tested (tests/today.test.js). Nothing here nags: a part with nothing
// to say is left out; only the week strip is always there.
import { isWorkday, defaultTimes, missingDays, MISSING_DAYS } from './attendance.js';
import { buildAgenda } from './productionCalendar.js';
import { plural } from './labels.js';

/** How many calendar entries a day shows before "a další N". */
export const AGENDA_LIMIT = 4;

/** Days ahead shown in the week strip (today included). */
export const WEEK_DAYS = 7;
export { MISSING_DAYS };

const shiftIso = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * @returns {{
 *   attendance: null | { date, defaults, optional }, // I have no record for today; optional = weekend / holiday
 *   missing: [{ date, defaults }],            // past workdays (last week) without my record
 *   agenda: [{ date, isToday, items, more }],  // today and tomorrow from the calendar + app jobs
 *   week: [{ date, isToday, off, count, colors }], // the next 7 days: how much happens
 *   isEmpty: boolean,                          // nothing to say besides the week strip
 * }}
 */
export function buildToday({ today, uid, attendance = [], calendar = null, jobs = [] }) {
  const mine = uid ? attendance.filter((r) => r.uid === uid) : [];
  const filled = new Set(mine.map((r) => r.date));
  const defaults = defaultTimes(mine);
  // On a weekend or holiday people work too: a smaller offer instead of the big tile.
  const attendanceTile = uid && !filled.has(today) ? { date: today, defaults, optional: !isWorkday(today) } : null;

  // Past days without my record (rules: missingDays in attendance.js).
  const missing = missingDays(attendance, uid, today).map((date) => ({ date, defaults }));

  const all = buildAgenda({ calendar, jobs, from: today, days: WEEK_DAYS });
  const byDate = new Map(all.map((d) => [d.date, d.items]));
  const week = Array.from({ length: WEEK_DAYS }, (_, i) => {
    const date = shiftIso(today, i);
    const items = byDate.get(date) || [];
    return { date, isToday: i === 0, off: !isWorkday(date), count: items.length, colors: [...new Set(items.map((it) => it.color))].slice(0, 3) };
  });

  const tomorrow = shiftIso(today, 1);
  const agenda = all.filter((d) => d.date === today || d.date === tomorrow).map(({ date, items }) => ({
    date,
    isToday: date === today,
    items: items.slice(0, AGENDA_LIMIT),
    more: Math.max(0, items.length - AGENDA_LIMIT),
  }));

  return { attendance: attendanceTile, missing, agenda, week, isEmpty: (!attendanceTile || attendanceTile.optional) && !missing.length && agenda.length === 0 };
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
