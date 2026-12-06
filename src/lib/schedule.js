import { addDays, mondayOf, parseISODate, toISODate } from './util.js';
import { weekTarget } from './generator.js';

const DAY_MS = 86400000;
const sortDays = (days) => [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));

/** 1-based week number of a plan on a date, or null if outside the plan. */
export function planWeekOn(plan, date) {
  if (!plan.startDate) return null;
  const start = mondayOf(parseISODate(plan.startDate));
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  if (d < parseISODate(plan.startDate)) return null;
  const wk = Math.floor(Math.round((mondayOf(d) - start) / DAY_MS) / 7) + 1;
  return wk >= 1 && wk <= plan.weeks ? wk : null;
}

/** Which session (if any) a plan has on a date. */
export function sessionFor(plan, date) {
  if (!plan.active) return null;
  const dow = new Date(date).getDay();
  if (!plan.days.includes(dow)) return null;
  const week = planWeekOn(plan, date);
  if (!week) return null;
  const idx = sortDays(plan.days).indexOf(dow);
  const session = plan.sessions[idx % plan.sessions.length];
  if (!session) return null;
  return { plan, session, week, date: toISODate(date) };
}

/** Everything due on a date across all active plans. */
export function dueOn(plans, date, unit = 'lb') {
  return plans
    .map((p) => sessionFor(p, date))
    .filter(Boolean)
    .map((s) => ({ ...s, targets: s.session.items.map((it) => weekTarget(it, s.plan, s.week, unit)) }));
}

/** 7-day combined schedule (Mon–Sun) for the week containing date. */
export function weekSchedule(plans, date, unit = 'lb') {
  const mon = mondayOf(date);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(mon, i);
    return { date: toISODate(d), dow: d.getDay(), due: dueOn(plans, d, unit) };
  });
}

export function planEndDate(plan) {
  const start = mondayOf(parseISODate(plan.startDate));
  return toISODate(addDays(start, plan.weeks * 7 - 1));
}

/** Weekly load summary: sessions per plan this week, total sessions per weekday. */
export function weeklyLoad(plans) {
  const perDay = Array(7).fill(0);
  for (const p of plans.filter((x) => x.active)) for (const d of p.days) perDay[d] += 1;
  return perDay;
}
