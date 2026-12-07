import { GLUTE_CATEGORIES } from '../data/exercises.js';
import { programmingProfile } from './goals.js';
import { evaluateExercise } from './limitations.js';
import { expandEquipment, hasEquipment } from './equipment.js';
import { uid } from './util.js';

export const EXPERIENCE = [
  { id: 'beginner', label: 'Beginner', note: '< 6 months of consistent lifting' },
  { id: 'intermediate', label: 'Intermediate', note: '6 months – 2 years' },
  { id: 'advanced', label: 'Advanced', note: '2+ years, confident technique' },
];

export const DEFAULT_DAYS = { 1: [1], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6] };

// Generator slot templates: each slot lists acceptable movement patterns.
// Glute days do not rotate these slots. Every glute workout takes one exercise
// from each GLUTE_CATEGORIES entry, then fills any remaining slots from a
// rotating extra category. The six entries only set session size
// (beginner 4 / intermediate 5 / advanced 6).
export const SLOTS = {
  glutes: [['thrust'], ['squat', 'lunge'], ['hinge'], ['abduction', 'glute_iso'], ['abduction', 'squat', 'lunge'], ['hinge', 'thrust']],
  lower: [['squat'], ['hinge'], ['lunge'], ['thrust', 'glute_iso'], ['leg_iso'], ['calf']],
  core: [['core_anti'], ['core_flex'], ['core_rot'], ['carry', 'core_anti'], ['core_flex', 'core_rot']],
  upper: [['push_h'], ['pull_h'], ['push_v'], ['pull_v'], ['curl', 'ext', 'raise'], ['rear', 'ext', 'curl']],
  back: [['pull_v'], ['pull_h'], ['pull_h', 'pull_v'], ['rear'], ['pull_v', 'pull_h'], ['hinge', 'carry']],
  chest: [['push_h'], ['push_h'], ['fly'], ['push_h', 'fly'], ['ext']],
  shoulders: [['push_v'], ['raise'], ['rear'], ['push_v', 'raise'], ['raise', 'rear']],
  arms: [['curl'], ['ext'], ['curl'], ['ext'], ['curl', 'ext']],
  cardio: [['cardio_steady', 'cardio_interval']],
  full: [['squat', 'lunge'], ['push_h', 'push_v'], ['hinge', 'thrust'], ['pull_h', 'pull_v'], ['core_anti', 'core_flex', 'core_rot', 'carry'], ['lunge', 'raise', 'curl', 'ext']],
};

const AREA_TITLE = {
  glutes: 'Glutes', lower: 'Lower body', core: 'Core', upper: 'Upper body', back: 'Back', chest: 'Chest',
  shoulders: 'Shoulders', arms: 'Arms', cardio: 'Cardio', full: 'Full body',
};
const SESSION_FOCUS = {
  glutes: ['Balanced glutes', 'Balanced glutes', 'Balanced glutes'],
  lower: ['Squat focus', 'Hinge focus', 'Single-leg focus'],
  upper: ['Push & pull', 'Pull emphasis', 'Push emphasis'],
  cardio: ['Steady state', 'Intervals'],
};
const EXP_FACTOR = { beginner: 0.6, intermediate: 1, advanced: 1.3 };
const LB_PER_KG = 2.20462;
const LOWER = new Set(['squat', 'hinge', 'thrust', 'lunge']);

// Required on every glute day, in training order: shortened overload, stretched
// squat/lunge, posterior-chain hinge, then medius/minimus volume.
export const GLUTE_DAY_CATEGORIES = GLUTE_CATEGORIES.map((c) => c.id);
// When a category has nothing eligible, borrow from the nearest pattern
// instead of failing the day.
const GLUTE_FALLBACK = {
  thrust: ['hinge', 'squat_lunge', 'abduction'],
  squat_lunge: ['hinge', 'thrust', 'abduction'],
  hinge: ['thrust', 'squat_lunge', 'abduction'],
  abduction: ['thrust', 'hinge', 'squat_lunge'],
};
// Extra exercises beyond the core four. Rotated per day so the added volume
// is not always another kickback.
const GLUTE_EXTRA = ['abduction', 'squat_lunge', 'hinge', 'thrust'];

export function roundLoad(value, unit = 'lb') {
  if (!value || value <= 0) return 0;
  const step = unit === 'kg' ? (value < 10 ? 1 : 2.5) : value < 20 ? 2.5 : 5;
  return Math.max(step, Math.round(value / step) * step);
}

export function suggestedStartLoad(ex, { experience = 'intermediate', bodyweight, unit = 'lb' } = {}) {
  if (!ex.load) return 0;
  const f = EXP_FACTOR[experience] ?? 1;
  let v;
  if (bodyweight && bodyweight > 0 && ex.load.ratio > 0) v = ex.load.ratio * bodyweight * f;
  else v = (unit === 'kg' ? ex.load.lb / LB_PER_KG : ex.load.lb) * f;
  return roundLoad(v, unit);
}

export function defaultIncrement(ex, unit = 'lb') {
  const kg = unit === 'kg';
  if (ex.role === 'isolation') return kg ? 1 : 2.5;
  const heavy = ex.equip.some((g) => g.some((x) => ['barbell', 'smith', 'machine'].includes(x)));
  if (LOWER.has(ex.pattern) && ex.role === 'compound') return heavy ? (kg ? 5 : 10) : kg ? 2.5 : 5;
  return kg ? 2.5 : 5;
}

/** Build the default prescription for one exercise. Goals, when present, reshape reps, rest, and progression. */
export function prescribe(ex, ctx = {}) {
  const exp = ctx.experience || 'intermediate';
  const unit = ctx.unit || 'lb';
  const lvl = { beginner: 0, intermediate: 1, advanced: 2 }[exp] ?? 1;
  const longPlan = (ctx.weeks || 0) >= 8;
  const base = { id: uid('it'), exId: ex.id, rest: 60, notes: '' };
  let item;
  if (ex.type === 'w') {
    const r = {
      compound: [[3, 8, 12], [3, 6, 10], [4, 6, 10]],
      accessory: [[3, 10, 14], [3, 8, 12], [3, 8, 12]],
      isolation: [[2, 12, 16], [3, 10, 15], [3, 10, 15]],
    }[ex.role][lvl];
    const [sets, repMin, repMax] = r;
    item = {
      ...base,
      mode: 'double',
      sets,
      repMin,
      repMax,
      repStep: 2,
      weight: suggestedStartLoad(ex, ctx),
      inc: defaultIncrement(ex, unit),
      rest: ex.role === 'compound' ? (lvl === 0 ? 90 : 120) : ex.role === 'accessory' ? 75 : 60,
      addSet: longPlan && ex.role !== 'isolation',
    };
  } else if (ex.type === 'bw') {
    const reps = ex.role === 'compound' ? [5, 8, 12][lvl] : [10, 12, 15][lvl];
    item = { ...base, mode: 'reps', sets: 3, repMin: reps, repStep: ex.role === 'isolation' ? 2 : 1, repCap: 20, rest: ex.role === 'compound' ? 90 : 45, weight: 0 };
  } else if (ex.type === 't') {
    item = { ...base, mode: 'time', sets: 3, seconds: [20, 30, 40][lvl], secStep: 5, secCap: 120, rest: 45, weight: ex.load ? suggestedStartLoad(ex, ctx) : 0 };
  } else if (ex.type === 'c') {
    item = { ...base, mode: 'cardio', sets: 1, minutes: [15, 20, 30][lvl], minStep: 2, minCap: 60, rest: 0, intensity: 'Conversational pace (RPE 5–6)' };
  } else {
    item = { ...base, mode: 'intervals', sets: 1, rounds: [6, 8, 10][lvl], roundStep: 1, roundCap: 16, workSec: [20, 30, 30][lvl], restSec: [40, 30, 30][lvl], rest: 0, intensity: 'Hard effort (RPE 8) on work bouts' };
  }
  return applyGoalStyle(item, ex, ctx);
}

function applyGoalStyle(item, ex, ctx) {
  const ids = ctx.goals || [];
  if (!ids.length) return item;
  const { driver } = programmingProfile(ids);
  if (driver === 'balanced' || driver === 'health') return item;
  const next = { ...item };
  const role = ex.role;
  const heavy = driver === 'strength' || ((driver === 'strength-hypertrophy' || driver === 'strength-density') && role === 'compound');
  if (ex.type === 'w' && heavy) {
    next.mode = 'load';
    next.repMin = role === 'compound' ? 5 : 6;
    next.repMax = next.repMin;
    next.sets = role === 'compound' ? (ctx.experience === 'beginner' ? 3 : 4) : 3;
    next.rest = role === 'compound' ? 180 : 90;
    next.addSet = false;
    next.notes = 'Lower under control, then drive up.';
  } else if (ex.type === 'w' && (driver === 'strength-hypertrophy' || driver === 'hypertrophy' || driver === 'hypertrophy-density')) {
    const dense = driver !== 'hypertrophy';
    if (role === 'compound') { next.repMin = 8; next.repMax = 12; next.rest = dense ? 60 : 90; }
    else if (role === 'accessory') { next.repMin = driver === 'strength-hypertrophy' ? 8 : 10; next.repMax = driver === 'strength-hypertrophy' ? 12 : 15; next.rest = dense ? 45 : 60; }
    else { next.repMin = 12; next.repMax = 15; next.rest = 45; }
    next.mode = 'double';
    next.repStep = 2;
    if (dense) next.addSet = false;
    if (dense) next.notes = 'Keep the rest clock tight.';
  } else if (ex.type === 'w' && driver === 'tone') {
    next.mode = 'double';
    next.repMin = role === 'compound' ? 10 : 12;
    next.repMax = 15;
    next.rest = 60;
    next.addSet = false;
  } else if (ex.type === 'w' && (driver === 'density' || (driver === 'strength-density' && role !== 'compound'))) {
    next.mode = 'double';
    next.repMin = 12;
    next.repMax = role === 'compound' ? 15 : 20;
    next.rest = 45;
    next.repStep = 2;
    next.addSet = false;
    next.notes = 'Keep the rest clock tight.';
  } else if (ex.type === 'w' && driver === 'endurance') {
    next.mode = 'reps';
    next.sets = 3;
    next.repMin = 15;
    next.repStep = 1;
    next.repCap = 25;
    next.rest = 30;
    next.addSet = false;
    if (next.weight) next.weight = roundLoad(next.weight * 0.6, ctx.unit || 'lb');
    next.notes = 'Stop a couple of reps before failure. Add reps, not load.';
  } else if (ex.type === 'w' && driver === 'mobility') {
    next.sets = Math.max(2, (next.sets || 3) - 1);
    next.rest = 60;
    next.addSet = false;
    next.notes = 'Lower for about 3 seconds. Stay in a comfortable range.';
  } else if (ex.type === 'w' && driver === 'event') {
    next.mode = 'double';
    if (role === 'compound') { next.repMin = 6; next.repMax = 10; next.rest = 90; }
    else { next.repMin = 10; next.repMax = 15; next.rest = 60; }
  }
  if (ex.type === 'bw') {
    if (driver === 'endurance' || driver === 'density' || driver === 'hypertrophy-density') {
      next.rest = driver === 'endurance' ? 30 : 40;
      next.repMin = Math.max(next.repMin || 10, 12);
    } else if (driver === 'mobility') {
      next.sets = 2;
      next.rest = 45;
      next.notes = 'Slow and controlled. Stop short of pain.';
    } else if (driver === 'strength' && role === 'compound') next.rest = 120;
  }
  if (ex.type === 'c' && (driver === 'endurance' || driver === 'density' || driver === 'hypertrophy-density' || driver === 'event')) {
    next.minStep = Math.max(next.minStep || 2, 3);
    next.intensity = driver === 'endurance' ? 'Steady, conversational to moderate (RPE 5–7)' : 'Brisk, short phrases only (RPE 6–7)';
  }
  if (ex.type === 'ci' && (driver === 'endurance' || driver === 'density' || driver === 'event')) {
    next.restSec = Math.max(15, (next.restSec || 30) - 10);
  }
  if (ex.type === 't' && driver === 'mobility') {
    next.notes = 'Breathe. Ease off if a joint complains.';
    next.addSet = false;
  }
  return next;
}

/** Deload weeks: every 4th week (not the final week) on plans of 6+ weeks when enabled. */
export function isDeloadWeek(plan, week) {
  return !!plan.deload && plan.weeks >= 6 && week % 4 === 0 && week < plan.weeks;
}

export function progressionIndex(plan, week) {
  let p = 0;
  for (let w = 1; w < week; w++) if (!isDeloadWeek(plan, w)) p++;
  return p;
}

/**
 * Compute the target for an item in a given week.
 * Returns { week, deload, sets, reps, weight, seconds, minutes, rounds, workSec, restSec, summary }
 */
export function weekTarget(item, plan, week, unit = 'lb') {
  const deload = isDeloadWeek(plan, week);
  const p = progressionIndex(plan, week);
  const adj = item.adjust || 0;
  const t = { week, deload, sets: item.sets, rest: item.rest };
  if (item.mode === 'double' || item.mode === 'load') {
    let reps;
    let weight;
    if (item.mode === 'load') {
      reps = item.repMin;
      weight = item.weight + p * item.inc;
    } else {
      const step = Math.max(1, item.repStep || 1);
      const levels = Math.floor((item.repMax - item.repMin) / step) + 1;
      reps = item.repMin + (p % levels) * step;
      weight = item.weight + Math.floor(p / levels) * item.inc;
    }
    weight += adj;
    let sets = item.sets;
    if (item.addSet && week > Math.ceil(plan.weeks / 2) && sets < 5) sets += 1;
    if (deload) {
      weight = roundLoad(weight * 0.9, unit);
      sets = Math.max(2, sets - 1);
      reps = item.repMin;
    }
    Object.assign(t, { sets, reps, weight: Math.max(0, weight) });
    t.summary = `${sets} × ${reps}${weight ? ` @ ${fmtW(t.weight, unit)}` : ''}`;
  } else if (item.mode === 'reps') {
    let reps = item.repMin + p * (item.repStep || 1);
    let sets = item.sets;
    const cap = item.repCap || 25;
    while (reps > cap && sets < 5) {
      sets += 1;
      reps = Math.max(item.repMin, reps - Math.round(cap * 0.3));
    }
    reps = Math.min(reps, cap);
    if (deload) {
      sets = Math.max(2, sets - 1);
      reps = item.repMin;
    }
    Object.assign(t, { sets, reps, weight: item.weight || 0 });
    t.summary = `${sets} × ${reps}${item.weight ? ` @ ${fmtW(item.weight, unit)}` : ''}`;
  } else if (item.mode === 'time') {
    let seconds = Math.min(item.seconds + p * (item.secStep || 5), item.secCap || 120);
    let sets = item.sets;
    if (deload) {
      seconds = item.seconds;
      sets = Math.max(2, sets - 1);
    }
    Object.assign(t, { sets, seconds, weight: item.weight || 0 });
    t.summary = `${sets} × ${seconds}s${item.weight ? ` @ ${fmtW(item.weight, unit)}` : ''}`;
  } else if (item.mode === 'cardio') {
    let minutes = Math.min(item.minutes + p * (item.minStep || 2), item.minCap || 60);
    if (deload) minutes = Math.round(minutes * 0.7);
    Object.assign(t, { sets: 1, minutes });
    t.summary = `${minutes} min`;
  } else if (item.mode === 'intervals') {
    let rounds = Math.min(item.rounds + p * (item.roundStep || 1), item.roundCap || 16);
    if (deload) rounds = Math.max(4, Math.round(rounds * 0.6));
    Object.assign(t, { sets: 1, rounds, workSec: item.workSec, restSec: item.restSec });
    t.summary = `${rounds} × ${item.workSec}s on / ${item.restSec}s off`;
  }
  if (deload) t.summary += ' · deload';
  return t;
}

export function fmtW(w, unit = 'lb') {
  return `${Number.isInteger(w) ? w : w.toFixed(1)} ${unit}`;
}

/** Candidate pool after equipment, limitation, exclusion and experience filtering. */
export function buildPool(exercises, opts) {
  const avail = expandEquipment(opts.equipment);
  const maxDiff = opts.experience === 'beginner' ? 2 : 3;
  const out = [];
  const rejected = [];
  for (const ex of exercises) {
    if (!hasEquipment(ex, avail)) continue;
    const ev = evaluateExercise(ex, opts);
    if (!ev.allowed) { rejected.push({ ex, reasons: ev.reasons }); continue; }
    if (ex.difficulty > maxDiff) { rejected.push({ ex, reasons: ['Too advanced for the selected experience level'] }); continue; }
    out.push(ex);
  }
  return { pool: out, rejected };
}

function scoreFor(ex, target, opts, slotIdx, usedElsewhere) {
  let s = 0;
  if (ex.areas.includes(target)) s += 10;
  if ((opts.favorites || []).includes(ex.id)) s += 6;
  if (slotIdx < 2 && ex.role === 'compound') s += 3;
  if (slotIdx >= 2 && ex.role !== 'compound') s += 1;
  const exp = opts.experience || 'intermediate';
  if (exp === 'beginner') s -= (ex.difficulty - 1) * 3;
  if (exp === 'intermediate') s -= ex.difficulty === 3 ? 2 : 0;
  if (exp === 'advanced') s += ex.difficulty === 1 && ex.role === 'compound' ? -1 : 0;
  if (ex.type === 'w' && exp !== 'beginner') s += 1.5;
  if (ex.type === 'w' && exp === 'beginner') s += 0.5;
  if (usedElsewhere.has(ex.id)) s -= 4;
  const avail = opts._avail;
  if (avail) {
    const needs = ex.equip.flat().filter((g) => g !== 'bodyweight');
    if (needs.length) s += 1;
    const hasWeights = ['dumbbell', 'barbell', 'cable', 'machine', 'smith', 'kettlebell'].some((k) => avail.has(k));
    const bandOnly = ex.equip.every((grp) => grp.every((g) => g === 'band'));
    if (hasWeights && bandOnly && exp !== 'beginner') s -= 3;
  }
  return s;
}

export function exercisesPerSession(target, experience) {
  if (target === 'cardio') return 1;
  const n = { beginner: 4, intermediate: 5, advanced: 6 }[experience] ?? 5;
  return Math.min(n, SLOTS[target].length);
}

function rankCandidates(pool, predicate, target, scoreOpts, slotIdx, usedAll) {
  const cands = pool.filter(predicate);
  // Extra penalty on top of scoreFor so a later day picks a new exercise
  // while any eligible alternative in the category remains.
  const rank = (ex) => scoreFor(ex, target, scoreOpts, slotIdx, usedAll) - (usedAll.has(ex.id) ? 4 : 0);
  cands.sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
  return cands;
}

function bestInCategory(pool, category, target, scoreOpts, used, usedAll, preserve = 0) {
  // Strength categories prefer compounds. Abductions are mostly isolation volume.
  const slotIdx = category === 'abduction' ? 3 : 0;
  const ranked = rankCandidates(pool, (ex) => ex.gluteCategory === category && !used.has(ex.id), target, scoreOpts, slotIdx, usedAll);
  // Extras must not use up the last fresh option a later day still needs
  // for its required slot. Repeat an earlier pick instead.
  if (preserve > 0) {
    const fresh = ranked.filter((ex) => !usedAll.has(ex.id));
    if (fresh.length <= preserve) {
      const repeat = ranked.find((ex) => usedAll.has(ex.id));
      if (repeat) return repeat;
    }
  }
  return ranked[0] || null;
}

/** One glute category, or the closest category that still has an unused exercise. */
function pickGluteExercise(pool, category, target, scoreOpts, used, usedAll) {
  const direct = bestInCategory(pool, category, target, scoreOpts, used, usedAll);
  if (direct) return direct;
  for (const fb of GLUTE_FALLBACK[category] || []) {
    const ex = bestInCategory(pool, fb, target, scoreOpts, used, usedAll);
    if (ex) return ex;
  }
  return rankCandidates(
    pool,
    (ex) => !used.has(ex.id) && (ex.gluteCategory || ex.areas.includes(target)),
    target,
    scoreOpts,
    2,
    usedAll,
  )[0] || null;
}

/**
 * Every glute day gets one exercise from each available category. Days vary
 * which exercise is chosen because earlier days are remembered in usedAll.
 * A missing category is filled from the nearest category, then skipped if
 * the pool has nothing left.
 */
function fillGluteSession(pool, dayIndex, templateCount, perSession, target, scoreOpts, usedAll, blocked) {
  const used = new Set(blocked || []);
  const chosen = [];
  const take = (ex) => {
    if (!ex || used.has(ex.id)) return false;
    used.add(ex.id);
    chosen.push(ex);
    return true;
  };
  // Pass 1: the category itself, so a later fallback cannot steal its only option.
  const missing = [];
  for (const category of GLUTE_DAY_CATEGORIES) {
    const ex = bestInCategory(pool, category, target, scoreOpts, used, usedAll);
    if (!take(ex)) missing.push(category);
  }
  for (const category of missing) take(pickGluteExercise(pool, category, target, scoreOpts, used, usedAll));
  const extraCount = Math.max(0, perSession - chosen.length);
  const preserve = Math.max(0, templateCount - dayIndex - 1);
  for (let i = 0; i < extraCount; i++) {
    const category = GLUTE_EXTRA[(dayIndex + i) % GLUTE_EXTRA.length];
    let ex = bestInCategory(pool, category, target, scoreOpts, used, usedAll, preserve);
    if (!ex) {
      for (const fb of GLUTE_FALLBACK[category] || []) {
        ex = bestInCategory(pool, fb, target, scoreOpts, used, usedAll, preserve);
        if (ex) break;
      }
    }
    if (!ex) ex = pickGluteExercise(pool, category, target, scoreOpts, used, usedAll);
    take(ex);
  }
  return chosen;
}

/** True when an exercise belongs on a plan for this target area. */
export function matchesArea(ex, area) {
  if (!ex || !area) return false;
  if (area === 'full') return true;
  if (ex.areas?.includes(area)) return true;
  const slots = SLOTS[area];
  return !!slots?.some((patterns) => patterns.includes(ex.pattern));
}

function fillSlotSession(target, pool, dayIndex, perSession, scoreOpts, usedAll, blocked) {
  const slots = SLOTS[target] || SLOTS.full;
  const used = new Set(blocked || []);
  const chosen = [];
  // rotate the slot order slightly per template so each day has a different lead pattern
  const order = slots.slice(0, perSession);
  const rotated = target === 'cardio'
    ? [[dayIndex % 2 === 0 ? 'cardio_steady' : 'cardio_interval'], ['cardio_steady', 'cardio_interval']]
    : dayIndex === 0 ? order : [...order.slice(dayIndex % order.length), ...order.slice(0, dayIndex % order.length)];
  for (let si = 0; si < rotated.length && chosen.length < perSession; si++) {
    const patterns = rotated[si];
    let cands = pool.filter((ex) => patterns.includes(ex.pattern) && !used.has(ex.id));
    if (!cands.length && target !== 'full') cands = pool.filter((ex) => ex.areas.includes(target) && !used.has(ex.id));
    if (!cands.length) continue;
    cands.sort((a, b) => scoreFor(b, target, scoreOpts, si, usedAll) - scoreFor(a, target, scoreOpts, si, usedAll) || a.name.localeCompare(b.name));
    const ex = cands[0];
    used.add(ex.id);
    chosen.push(ex);
  }
  if (target !== 'cardio') {
    const ROLE_ORDER = { compound: 0, accessory: 1, isolation: 2 };
    chosen.sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
  }
  return chosen;
}

function sessionSize(target, experience, minutes) {
  const base = exercisesPerSession(target, experience);
  const slots = (SLOTS[target] || SLOTS.full).length;
  if (minutes == null || minutes === '' || target === 'cardio') return base;
  const m = Number(minutes);
  if (!m) return base;
  // Glute days keep at least the four categories. Other areas can drop one exercise.
  if (m <= 30) return Math.max(target === 'glutes' ? 4 : 3, base - 1);
  if (m >= 60) return Math.min(slots, base + 1);
  return base;
}

function pickAreaExercises(target, pool, dayIndex, templateCount, scoreOpts, usedAll, blocked, perSession) {
  const n = perSession ?? exercisesPerSession(target, scoreOpts.experience);
  if (target === 'glutes') return fillGluteSession(pool, dayIndex, templateCount, n, target, scoreOpts, usedAll, blocked);
  return fillSlotSession(target, pool, dayIndex, n, scoreOpts, usedAll, blocked);
}

function appendFinisher(items, pool, ctx) {
  if (!ctx.finisher) return items;
  const used = new Set(items.map((it) => it.exId));
  if (items.some((it) => {
    const ex = pool.find((e) => e.id === it.exId);
    return ex && (ex.type === 'c' || ex.type === 'ci');
  })) return items;
  const cands = pool.filter((ex) => (ex.type === 'c' || ex.type === 'ci') && !used.has(ex.id) && (ex.stress?.impact || 0) < 2);
  cands.sort((a, b) => (a.type === 'c' ? -1 : 1) - (b.type === 'c' ? -1 : 1) || a.difficulty - b.difficulty || a.name.localeCompare(b.name));
  const ex = cands[0];
  if (!ex) return items;
  const item = prescribe(ex, { ...ctx, goals: ctx.goals });
  item.notes = 'Conditioning finisher';
  if (ex.type === 'c') {
    item.minutes = Math.min(item.minutes || 12, 12);
    item.intensity = 'Brisk finisher (RPE 6–7)';
  }
  return [...items, item];
}

function finishPlan({ opts, target, targetB, days, weeks, sessions, rejected, warnings, poolSize }) {
  const title = targetB ? `${AREA_TITLE[target]} + ${AREA_TITLE[targetB]}` : AREA_TITLE[target];
  const plan = {
    id: uid('plan'),
    name: opts.name?.trim() || `${title} · ${days.length}x/week`,
    target,
    days,
    weeks,
    startDate: opts.startDate,
    equipment: opts.equipment || [],
    experience: opts.experience || 'intermediate',
    deload: opts.deload ?? weeks >= 6,
    active: true,
    color: opts.color || '#e85d75',
    sessions,
    createdAt: Date.now(),
  };
  if (targetB) plan.targetB = targetB;
  if (opts.goals?.length) plan.goals = opts.goals;
  if (opts.goalWhy?.length) plan.goalWhy = opts.goalWhy;
  if (opts.goalStyle) plan.goalStyle = opts.goalStyle;
  return { plan, rejected, warnings, poolSize };
}

/**
 * Generate a plan.
 * opts: { name, target, targetB, days, weeks, equipment, experience, bodyweight, unit, deload, limitations, excluded, favorites, startDate }
 * targetB, when set and different from target, builds a superset plan: each round pairs one exercise from each area.
 * exercises: full library (built-in + custom)
 */
export function generatePlan(opts, exercises) {
  const target = opts.target || 'full';
  const targetB = opts.targetB && opts.targetB !== target ? opts.targetB : null;
  const days = [...(opts.days?.length ? opts.days : DEFAULT_DAYS[opts.frequency || 3])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const weeks = Math.max(1, Number(opts.weeks) || 4);
  const { pool, rejected } = buildPool(exercises, opts);
  const scoreOpts = { ...opts, _avail: expandEquipment(opts.equipment) };
  const bothCardio = target === 'cardio' && targetB === 'cardio';
  const nTemplates = (targetB ? bothCardio : target === 'cardio') ? Math.min(days.length, 2) : Math.min(days.length, 3);
  const usedAll = new Set();
  const sessions = [];
  const warnings = [];
  const ctx = { ...opts, weeks };
  const sizeFor = (area) => sessionSize(area, opts.experience, opts.sessionMinutes);

  if (targetB) {
    const focus = `Supersets · ${AREA_TITLE[target]} + ${AREA_TITLE[targetB]}`;
    const perA = sizeFor(target);
    const perB = sizeFor(targetB);
    // Fill glutes first so its four categories are not crowded out by the other area.
    const pickOrder = target === 'glutes' || targetB === 'glutes' ? (target === 'glutes' ? ['A', 'B'] : ['B', 'A']) : ['A', 'B'];
    for (let t = 0; t < nTemplates; t++) {
      const blocked = new Set();
      const lists = { A: [], B: [] };
      for (const side of pickOrder) {
        const area = side === 'A' ? target : targetB;
        lists[side] = pickAreaExercises(area, pool, t, nTemplates, scoreOpts, usedAll, blocked, sizeFor(area));
        for (const ex of lists[side]) blocked.add(ex.id);
      }
      const items = [];
      const rounds = Math.max(lists.A.length, lists.B.length);
      for (let i = 0; i < rounds; i++) {
        if (lists.A[i]) items.push({ ...prescribe(lists.A[i], ctx), pair: i + 1, side: 'A' });
        if (lists.B[i]) items.push({ ...prescribe(lists.B[i], ctx), pair: i + 1, side: 'B' });
      }
      const withFinisher = appendFinisher(items, pool, ctx);
      items.splice(0, items.length, ...withFinisher);
      for (const it of items) usedAll.add(it.exId);
      const day = String.fromCharCode(65 + t);
      if (lists.A.length < perA) warnings.push(`Day ${day} ${AREA_TITLE[target]} only has ${lists.A.length} exercise(s) — add equipment or relax limitations for more options.`);
      if (lists.B.length < perB) warnings.push(`Day ${day} ${AREA_TITLE[targetB]} only has ${lists.B.length} exercise(s) — add equipment or relax limitations for more options.`);
      sessions.push({ id: uid('s'), label: `Day ${day}`, focus, items });
    }
    return finishPlan({ opts, target, targetB, days, weeks, sessions, rejected, warnings, poolSize: pool.length });
  }

  const perSession = sizeFor(target);
  for (let t = 0; t < nTemplates; t++) {
    const chosen = target === 'glutes'
      ? fillGluteSession(pool, t, nTemplates, perSession, target, scoreOpts, usedAll)
      : fillSlotSession(target, pool, t, perSession, scoreOpts, usedAll);
    let items = chosen.map((ex) => prescribe(ex, ctx));
    items = appendFinisher(items, pool, ctx);
    for (const it of items) usedAll.add(it.exId);
    if (items.length < perSession) warnings.push(`Day ${String.fromCharCode(65 + t)} only has ${items.length} exercise(s) — add equipment or relax limitations for more options.`);
    const focus = SESSION_FOCUS[target]?.[t];
    sessions.push({ id: uid('s'), label: `Day ${String.fromCharCode(65 + t)}`, focus: focus || AREA_TITLE[target], items });
  }
  return finishPlan({ opts, target, days, weeks, sessions, rejected, warnings, poolSize: pool.length });
}

/** Alternatives for swapping: same pattern first, then same area; filtered like the generator. */
export function swapOptions(item, plan, exercises, opts) {
  const current = exercises.find((e) => e.id === item.exId);
  const { pool } = buildPool(exercises, { ...opts, equipment: plan.equipment, experience: 'advanced' });
  const list = pool.filter((e) => e.id !== item.exId);
  if (!current) return list;
  const order = (poolList) => {
    const same = poolList.filter((e) => e.pattern === current.pattern);
    const area = poolList.filter((e) => e.pattern !== current.pattern && e.areas.some((a) => current.areas.includes(a)));
    return [...same, ...area];
  };
  const sideArea = item.side === 'B' ? plan?.targetB : item.side === 'A' ? plan?.target : null;
  if (!sideArea || sideArea === 'full') return order(list);
  const inArea = list.filter((e) => matchesArea(e, sideArea));
  const rest = list.filter((e) => !matchesArea(e, sideArea));
  return [...order(inArea), ...order(rest)];
}

/** Estimated 1RM (Epley). */
export const e1rm = (w, reps) => (w > 0 && reps > 0 ? w * (1 + reps / 30) : 0);

/**
 * Turn the planned target + last logged performance into a suggestion.
 * lastSets: [{ weight, reps, seconds, minutes, rounds }]
 */
export function suggestNext(item, target, last, unit = 'lb') {
  if (!last || !last.sets?.length) return { ...target, status: 'planned', note: 'Planned target for this week' };
  const sets = last.sets.filter((s) => s.done !== false);
  if (!sets.length) return { ...target, status: 'planned', note: 'Planned target for this week' };
  const lastTarget = last.target || {};
  if (item.mode === 'double' || item.mode === 'load' || item.mode === 'reps') {
    const goalReps = lastTarget.reps ?? target.reps;
    const lastW = Math.max(...sets.map((s) => Number(s.weight) || 0));
    const hit = sets.length >= (lastTarget.sets || 1) && sets.every((s) => (Number(s.reps) || 0) >= goalReps);
    const avgShort = sets.reduce((a, s) => a + Math.max(0, goalReps - (Number(s.reps) || 0)), 0) / sets.length;
    if (hit) {
      if (target.deload) return { ...target, status: 'deload', note: 'Deload week — keep it light even though you hit every rep' };
      // Planned target already harder than last time → follow plan.
      const harder = target.weight > lastW || (target.weight === lastW && target.reps > goalReps);
      if (harder) return { ...target, status: 'progress', note: `You hit every rep last time — progress to ${target.summary}` };
      if (item.mode === 'reps') return { ...target, reps: goalReps + (item.repStep || 1), status: 'progress', note: 'All reps hit — add a rep per set' };
      const top = item.mode === 'double' && goalReps + (item.repStep || 2) <= item.repMax;
      if (top) return { ...target, weight: lastW, reps: goalReps + (item.repStep || 2), status: 'progress', note: 'All reps hit — add reps at the same weight' };
      return { ...target, weight: lastW + item.inc, reps: item.repMin, status: 'progress', note: `All reps hit — add ${fmtW(item.inc, unit)}` };
    }
    if (avgShort >= 3 && lastW > 0) {
      return { ...target, weight: roundLoad(lastW * 0.9, unit), reps: goalReps, status: 'reduce', note: `Missed several reps — drop ~10% to ${fmtW(roundLoad(lastW * 0.9, unit), unit)} and rebuild` };
    }
    return { ...target, weight: lastW || target.weight, reps: goalReps, status: 'hold', note: `Missed some reps last time — hold ${lastW ? fmtW(lastW, unit) : 'here'} × ${goalReps} until you hit them all` };
  }
  if (item.mode === 'time') {
    const goal = lastTarget.seconds ?? target.seconds;
    const hit = sets.every((s) => (Number(s.seconds) || 0) >= goal);
    if (hit) return { ...target, seconds: Math.max(target.seconds, goal + (item.secStep || 5)), status: 'progress', note: 'Held every set — add time' };
    return { ...target, seconds: goal, status: 'hold', note: 'Hold this duration until every set is complete' };
  }
  if (item.mode === 'cardio') {
    const goal = lastTarget.minutes ?? target.minutes;
    const done = Math.max(...sets.map((s) => Number(s.minutes) || 0));
    if (done >= goal) return { ...target, minutes: Math.max(target.minutes, goal + (item.minStep || 2)), status: 'progress', note: 'Completed last time — add a couple of minutes' };
    return { ...target, minutes: goal, status: 'hold', note: 'Repeat last week’s duration' };
  }
  if (item.mode === 'intervals') {
    const goal = lastTarget.rounds ?? target.rounds;
    const done = Math.max(...sets.map((s) => Number(s.rounds) || 0));
    if (done >= goal) return { ...target, rounds: Math.max(target.rounds, goal + 1), status: 'progress', note: 'All rounds done — add one' };
    return { ...target, rounds: goal, status: 'hold', note: 'Repeat last week’s rounds' };
  }
  return { ...target, status: 'planned', note: '' };
}
