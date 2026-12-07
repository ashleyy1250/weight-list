// Core logic tests: plan generation, progression math, limitation filtering, multi-plan schedule.
import assert from 'node:assert/strict';
import { EXERCISES, EXERCISE_MAP } from '../src/data/exercises.js';
import { generatePlan, weekTarget, isDeloadWeek, suggestNext, buildPool, swapOptions, suggestedStartLoad, e1rm, SLOTS, matchesArea, prescribe } from '../src/lib/generator.js';
import { evaluateExercise, suggestFromText } from '../src/lib/limitations.js';
import { dueOn, weekSchedule, planWeekOn } from '../src/lib/schedule.js';
import { isSupersetPlan, migratePlan, supersetGroups, supersetHeading } from '../src/lib/plans.js';
import { parseGoalText, previewFromNote, programmingProfile, recommendProgram } from '../src/lib/goals.js';
import { hasEquipment } from '../src/lib/equipment.js';
import { analyzeFrames, angle, countReps } from '../src/lib/poseMath.js';

let passed = 0;
const results = [];
function test(name, fn) {
  try { fn(); passed++; results.push(['ok', name]); console.log('  ✓', name); }
  catch (e) { results.push(['FAIL', name]); console.error('  ✗', name, '\n   ', e.message); process.exitCode = 1; }
}
const base = { experience: 'intermediate', unit: 'lb', bodyweight: 150, limitations: [], excluded: [], favorites: [], startDate: '2026-11-16' };

console.log(`Library: ${EXERCISES.length} exercises`);

test('library has 80–140 exercises, each with cues and valid fields', () => {
  assert.ok(EXERCISES.length >= 80 && EXERCISES.length <= 140);
  for (const e of EXERCISES) {
    assert.ok(e.cues.length >= 2, e.id + ' cues');
    assert.ok(['w', 'bw', 't', 'c', 'ci'].includes(e.type), e.id + ' type');
    if (e.type === 'w') assert.ok(e.load, e.id + ' needs load');
    assert.ok(e.youtube.startsWith('https://www.youtube.com/results?search_query='));
  }
});

test('every target area generates a full plan with a full gym', () => {
  for (const target of Object.keys(SLOTS)) {
    const { plan, warnings } = generatePlan({ ...base, target, days: [1, 3, 5], weeks: 8, equipment: ['gym'] }, EXERCISES);
    assert.equal(plan.sessions.length, target === 'cardio' ? 2 : 3, target);
    for (const s of plan.sessions) assert.ok(s.items.length >= (target === 'cardio' ? 1 : 4), `${target} ${s.label} has ${s.items.length}`);
    assert.equal(warnings.length, 0, target + ' ' + warnings.join());
  }
});

test('generated exercises respect available equipment (home: bodyweight + bands)', () => {
  const { plan } = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 4, equipment: ['band'] }, EXERCISES);
  for (const s of plan.sessions) for (const it of s.items) assert.ok(hasEquipment(EXERCISE_MAP[it.exId], ['band']), it.exId);
});

test('sessions are varied (Day A ≠ Day B)', () => {
  const { plan } = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 8, equipment: ['gym'] }, EXERCISES);
  const a = plan.sessions[0].items.map((i) => i.exId).join();
  const b = plan.sessions[1].items.map((i) => i.exId).join();
  assert.notEqual(a, b);
});

const GLUTE_CATS = ['thrust', 'squat_lunge', 'hinge', 'abduction'];
function categoriesOf(session) {
  return session.items.map((i) => EXERCISE_MAP[i.exId].gluteCategory);
}

test('glute library tags: thrusts, squats/lunges, hinges, abductions/kickbacks', () => {
  assert.equal(EXERCISE_MAP.bb_hip_thrust.gluteCategory, 'thrust');
  assert.equal(EXERCISE_MAP.glute_bridge.gluteCategory, 'thrust');
  assert.equal(EXERCISE_MAP.frog_pump.gluteCategory, 'thrust');
  assert.equal(EXERCISE_MAP.frog_pump.pattern, 'glute_iso');
  assert.equal(EXERCISE_MAP.bulgarian_split_squat.gluteCategory, 'squat_lunge');
  assert.equal(EXERCISE_MAP.bw_reverse_lunge.gluteCategory, 'squat_lunge');
  assert.equal(EXERCISE_MAP.step_up.gluteCategory, 'squat_lunge');
  assert.equal(EXERCISE_MAP.bb_rdl.gluteCategory, 'hinge');
  assert.equal(EXERCISE_MAP.back_extension.gluteCategory, 'hinge');
  assert.equal(EXERCISE_MAP.cable_kickback.gluteCategory, 'abduction');
  assert.equal(EXERCISE_MAP.band_lateral_walk.gluteCategory, 'abduction');
  assert.equal(EXERCISE_MAP.side_lying_abduction.gluteCategory, 'abduction');
  assert.equal(EXERCISE_MAP.wall_sit.gluteCategory, null);
  assert.equal(EXERCISE_MAP.jump_squat.gluteCategory, null);
  assert.equal(EXERCISE_MAP.leg_curl.gluteCategory, null);
});

test('every generated glute day contains one exercise from each available category', () => {
  for (const experience of ['beginner', 'intermediate', 'advanced']) {
    const { plan, warnings } = generatePlan({ ...base, experience, target: 'glutes', days: [1, 3, 5], weeks: 8, equipment: ['gym'] }, EXERCISES);
    assert.equal(warnings.length, 0, `${experience}: ${warnings.join()}`);
    assert.equal(plan.sessions.length, 3);
    const firstOf = Object.fromEntries(GLUTE_CATS.map((c) => [c, []]));
    for (const s of plan.sessions) {
      const have = categoriesOf(s);
      const ids = s.items.map((i) => i.exId);
      assert.equal(new Set(ids).size, ids.length, `${experience} ${s.label} repeats ${ids.join(',')}`);
      for (const c of GLUTE_CATS) assert.ok(have.includes(c), `${experience} ${s.label} missing ${c}: ${have.join(',')}`);
      assert.equal(s.focus, 'Balanced glutes');
      for (const c of GLUTE_CATS) firstOf[c].push(s.items.find((i) => EXERCISE_MAP[i.exId].gluteCategory === c).exId);
    }
    for (const c of GLUTE_CATS) {
      assert.ok(new Set(firstOf[c]).size >= 2, `${experience} ${c} did not vary across days: ${firstOf[c].join(', ')}`);
    }
  }
  // Home equipment still covers every category, and days still differ inside a category.
  const { plan: home, warnings: homeWarnings } = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 4, equipment: ['band'] }, EXERCISES);
  assert.equal(homeWarnings.length, 0, homeWarnings.join());
  const homeThrusts = [];
  const homeSquats = [];
  for (const s of home.sessions) {
    const have = categoriesOf(s);
    assert.ok(!s.items.some((i) => i.exId === 'jump_squat'));
    for (const c of GLUTE_CATS) assert.ok(have.includes(c), `band ${s.label} missing ${c}: ${have.join(',')}`);
    homeThrusts.push(s.items.find((i) => EXERCISE_MAP[i.exId].gluteCategory === 'thrust').exId);
    homeSquats.push(s.items.find((i) => EXERCISE_MAP[i.exId].gluteCategory === 'squat_lunge').exId);
  }
  assert.ok(new Set(homeThrusts).size >= 2, homeThrusts.join(', '));
  assert.equal(new Set(homeSquats).size, 3, homeSquats.join(', '));
});

test('glute days respect bad knees and skip a category with no eligible exercise', () => {
  const { plan } = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 4, equipment: ['gym'], limitations: ['knees'] }, EXERCISES);
  for (const s of plan.sessions) {
    const have = new Set(categoriesOf(s));
    for (const c of GLUTE_CATS) assert.ok(have.has(c), `${s.label} ${[...have].join(',')}`);
    for (const it of s.items) assert.ok(EXERCISE_MAP[it.exId].stress.knee < 2, it.exId);
  }
  const wiped = EXERCISES.filter((e) => e.gluteCategory === 'hinge').map((e) => e.id);
  const { plan: sparse } = generatePlan({ ...base, target: 'glutes', days: [1, 3], weeks: 4, equipment: ['gym'], excluded: wiped }, EXERCISES);
  assert.equal(sparse.sessions.length, 2);
  for (const s of sparse.sessions) {
    assert.ok(s.items.length >= 3, `${s.label} has ${s.items.length}`);
    const have = new Set(categoriesOf(s));
    assert.equal(have.has('hinge'), false);
    assert.ok(have.has('thrust') && have.has('squat_lunge') && have.has('abduction'), [...have].join(','));
    for (const it of s.items) assert.equal(EXERCISE_MAP[it.exId].gluteCategory === 'hinge', false);
  }
  // All-lower-body keeps its own mix (leg isolation / calves), not the glute-day template.
  const { plan: lower } = generatePlan({ ...base, target: 'lower', days: [1, 3, 5], weeks: 8, equipment: ['gym'] }, EXERCISES);
  const patterns = new Set(lower.sessions.flatMap((s) => s.items.map((i) => EXERCISE_MAP[i.exId].pattern)));
  assert.ok(patterns.has('squat') && patterns.has('hinge') && patterns.has('leg_iso'), [...patterns].join(','));
  assert.notEqual(lower.sessions[0].focus, 'Balanced glutes');
});

test('superset plan pairs one exercise from each chosen area', () => {
  const { plan, warnings } = generatePlan({ ...base, target: 'core', targetB: 'upper', days: [1, 3, 5], weeks: 8, equipment: ['gym'] }, EXERCISES);
  assert.equal(warnings.length, 0, warnings.join(' | '));
  assert.equal(plan.target, 'core');
  assert.equal(plan.targetB, 'upper');
  assert.match(plan.name, /Core/);
  assert.match(plan.name, /Upper/);
  assert.equal(plan.sessions.length, 3);
  for (const s of plan.sessions) {
    assert.match(s.focus, /Supersets/);
    const groups = supersetGroups(s.items);
    assert.ok(groups.length >= 4, `${s.label} has ${groups.length} supersets`);
    for (const [gi, g] of groups.entries()) {
      assert.equal(g.items.length, 2, `${s.label} ${supersetHeading(g, gi)}`);
      assert.equal(supersetHeading(g, gi), `Superset ${gi + 1}: A${gi + 1} + B${gi + 1}`);
      const a = g.items.find((i) => i.side === 'A');
      const b = g.items.find((i) => i.side === 'B');
      assert.ok(matchesArea(EXERCISE_MAP[a.exId], 'core'), a.exId);
      assert.ok(matchesArea(EXERCISE_MAP[b.exId], 'upper'), b.exId);
      assert.notEqual(a.exId, b.exId);
      assert.ok(a.mode && a.sets >= 1);
    }
  }
  assert.notEqual(plan.sessions[0].items.map((i) => i.exId).join(), plan.sessions[1].items.map((i) => i.exId).join());
  const weighted = plan.sessions[0].items.find((i) => i.mode === 'double');
  assert.ok(weighted);
  const w1 = weekTarget(weighted, plan, 1);
  const w3 = weekTarget(weighted, plan, 3);
  assert.ok(w3.reps !== w1.reps || w3.weight !== w1.weight);
});

test('a short area becomes a single, and glute supersets keep the four categories', () => {
  const { plan: mixed } = generatePlan({ ...base, target: 'cardio', targetB: 'upper', days: [1, 3, 5], weeks: 4, equipment: ['gym'] }, EXERCISES);
  for (const s of mixed.sessions) {
    const groups = supersetGroups(s.items);
    const pairs = groups.filter((g) => g.items.length === 2);
    const singles = groups.filter((g) => g.items.length === 1);
    assert.ok(pairs.length >= 1, s.label);
    assert.ok(singles.length >= 1, s.label);
    for (const g of pairs) {
      const a = g.items.find((i) => i.side === 'A');
      const b = g.items.find((i) => i.side === 'B');
      assert.ok(matchesArea(EXERCISE_MAP[a.exId], 'cardio'), a.exId);
      assert.ok(matchesArea(EXERCISE_MAP[b.exId], 'upper'), b.exId);
    }
    for (const g of singles) {
      assert.equal(g.items[0].side, 'B');
      assert.ok(matchesArea(EXERCISE_MAP[g.items[0].exId], 'upper'));
      assert.match(supersetHeading(g, groups.indexOf(g)), /^Single:/);
    }
  }
  const { plan: glute } = generatePlan({ ...base, target: 'upper', targetB: 'glutes', days: [1, 3, 5], weeks: 8, equipment: ['gym'] }, EXERCISES);
  for (const s of glute.sessions) {
    const cats = new Set(s.items.filter((i) => i.side === 'B').map((i) => EXERCISE_MAP[i.exId].gluteCategory));
    for (const c of GLUTE_CATS) assert.ok(cats.has(c), `${s.label} missing ${c}: ${[...cats].join(',')}`);
    for (const g of supersetGroups(s.items)) {
      for (const it of g.items) assert.ok(matchesArea(EXERCISE_MAP[it.exId], it.side === 'A' ? 'upper' : 'glutes'), `${it.side} ${it.exId}`);
    }
  }
  const thrusts = glute.sessions.map((s) => s.items.find((i) => i.side === 'B' && EXERCISE_MAP[i.exId].gluteCategory === 'thrust').exId);
  assert.ok(new Set(thrusts).size >= 2, thrusts.join(', '));
});

test('superset plans keep limitations, exclusions, and old saved plans', () => {
  const { plan } = generatePlan({ ...base, target: 'core', targetB: 'lower', days: [1, 3], weeks: 4, equipment: ['gym'], limitations: ['knees'] }, EXERCISES);
  for (const it of plan.sessions.flatMap((s) => s.items)) assert.ok(EXERCISE_MAP[it.exId].stress.knee < 2, it.exId);
  const first = plan.sessions[0].items[0].exId;
  const { plan: without } = generatePlan({ ...base, target: 'core', targetB: 'lower', days: [1, 3], weeks: 4, equipment: ['gym'], excluded: [first] }, EXERCISES);
  assert.ok(!without.sessions.flatMap((s) => s.items).some((i) => i.exId === first));
  const single = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 4, equipment: ['gym'] }, EXERCISES).plan;
  assert.equal(isSupersetPlan(single), false);
  assert.equal(single.targetB, undefined);
  assert.ok(single.sessions.every((s) => s.items.every((i) => i.pair == null && i.side == null)));
  const legacy = {
    id: 'old', name: 'Old glutes', target: 'glutes', active: true, days: [1], weeks: 4, startDate: '2026-11-16',
    sessions: [{ id: 's1', label: 'Day A', focus: 'Thrust focus', items: [{ id: 'it1', exId: 'bb_hip_thrust', mode: 'double', sets: 3, repMin: 8, repMax: 12, repStep: 2, weight: 100, inc: 10, rest: 90 }] }],
  };
  assert.equal(migratePlan(legacy), legacy);
  assert.equal(legacy.sessions[0].items[0].pair, undefined);
  const repaired = migratePlan({ id: 'bad', target: 'glutes', targetB: 'glutes', sessions: [{ id: 's', focus: 'x' }] });
  assert.equal(repaired.targetB, undefined);
  assert.deepEqual(repaired.sessions[0].items, []);
  const week = weekSchedule([legacy, plan], new Date(2026, 10, 16));
  assert.equal(week[0].due.length, 2);
  assert.ok(week[0].due.some((d) => d.plan.id === 'old' && d.targets.length === 1));
  assert.ok(week[0].due.some((d) => d.plan.targetB === 'lower' && d.targets.length === d.session.items.length));
});

test('double progression: reps climb, then weight increases, week by week', () => {
  const plan = { weeks: 8, deload: false };
  const item = { mode: 'double', sets: 3, repMin: 8, repMax: 12, repStep: 2, weight: 100, inc: 10, rest: 90 };
  const t = [1, 2, 3, 4, 5, 6].map((w) => weekTarget(item, plan, w));
  assert.deepEqual(t.map((x) => x.reps), [8, 10, 12, 8, 10, 12]);
  assert.deepEqual(t.map((x) => x.weight), [100, 100, 100, 110, 110, 110]);
});

test('deload weeks: every 4th week on 6+ week plans, not the last week; lighter targets', () => {
  const plan = { weeks: 12, deload: true };
  assert.deepEqual([...Array(12)].map((_, i) => isDeloadWeek(plan, i + 1)).map(Number).join(''), '000100010000');
  assert.equal(isDeloadWeek({ weeks: 4, deload: true }, 4), false);
  assert.equal(isDeloadWeek({ weeks: 8, deload: true }, 8), false);
  const item = { mode: 'double', sets: 4, repMin: 6, repMax: 10, repStep: 2, weight: 200, inc: 10, rest: 120 };
  const w3 = weekTarget(item, plan, 3);
  const w4 = weekTarget(item, plan, 4);
  const w5 = weekTarget(item, plan, 5);
  assert.ok(w4.deload && w4.weight < w3.weight && w4.sets === 3);
  assert.equal(w5.weight, 210); // progression resumes after deload (deload weeks don't count)
});

test('bodyweight reps, timed holds, cardio minutes and intervals all progress', () => {
  const plan = { weeks: 6, deload: false };
  assert.equal(weekTarget({ mode: 'reps', sets: 3, repMin: 10, repStep: 1, repCap: 25 }, plan, 4).reps, 13);
  assert.equal(weekTarget({ mode: 'time', sets: 3, seconds: 30, secStep: 5 }, plan, 3).seconds, 40);
  assert.equal(weekTarget({ mode: 'cardio', minutes: 20, minStep: 2 }, plan, 6).minutes, 30);
  assert.equal(weekTarget({ mode: 'intervals', rounds: 8, roundStep: 1, workSec: 30, restSec: 30 }, plan, 3).rounds, 10);
  // rep cap rolls over into an extra set
  const capped = weekTarget({ mode: 'reps', sets: 3, repMin: 20, repStep: 2, repCap: 25 }, plan, 5);
  assert.ok(capped.sets === 4 && capped.reps <= 25);
});

test('extra set added in second half of 8+ week plans for compounds', () => {
  const { plan } = generatePlan({ ...base, target: 'lower', days: [1, 4], weeks: 8, equipment: ['gym'] }, EXERCISES);
  const it = plan.sessions[0].items.find((i) => i.addSet);
  assert.ok(it);
  assert.equal(weekTarget(it, plan, 5).sets, it.sets + 1);
});

test('starting loads scale with bodyweight & experience and round to plates', () => {
  const hip = EXERCISE_MAP.bb_hip_thrust;
  const b = suggestedStartLoad(hip, { experience: 'beginner', bodyweight: 150 });
  const i = suggestedStartLoad(hip, { experience: 'intermediate', bodyweight: 150 });
  const a = suggestedStartLoad(hip, { experience: 'advanced', bodyweight: 150 });
  assert.ok(b < i && i < a);
  assert.equal(i % 5, 0);
  assert.ok(suggestedStartLoad(hip, { unit: 'kg' }) > 0);
});

test('bad knees filters high knee-stress moves and explains why', () => {
  const ev = evaluateExercise(EXERCISE_MAP.bulgarian_split_squat, { limitations: ['knees'] });
  assert.equal(ev.allowed, false);
  assert.match(ev.reasons[0], /knee/i);
  const { plan } = generatePlan({ ...base, target: 'lower', days: [1, 3, 5], weeks: 8, equipment: ['gym'], limitations: ['knees'] }, EXERCISES);
  for (const s of plan.sessions) for (const it of s.items) assert.ok(EXERCISE_MAP[it.exId].stress.knee < 2, it.exId);
});

test('no-impact, pregnancy and lower-back limitations filter correctly', () => {
  const opts = { limitations: ['noImpact'] };
  assert.equal(evaluateExercise(EXERCISE_MAP.burpees, opts).allowed, false);
  assert.equal(evaluateExercise(EXERCISE_MAP.jog, opts).allowed, false);
  assert.equal(evaluateExercise(EXERCISE_MAP.bike_steady, opts).allowed, true);
  const preg = { limitations: ['pregnancy'] };
  assert.equal(evaluateExercise(EXERCISE_MAP.crunch, preg).allowed, false);
  assert.equal(evaluateExercise(EXERCISE_MAP.glute_bridge, preg).allowed, false);
  assert.equal(evaluateExercise(EXERCISE_MAP.goblet_squat, preg).allowed, true);
  assert.equal(evaluateExercise(EXERCISE_MAP.bb_deadlift, { limitations: ['lowerBack'] }).allowed, false);
  const { plan } = generatePlan({ ...base, target: 'core', days: [2, 4], weeks: 6, equipment: ['gym'], limitations: ['pregnancy'] }, EXERCISES);
  for (const s of plan.sessions) for (const it of s.items) assert.ok(evaluateExercise(EXERCISE_MAP[it.exId], preg).allowed, it.exId);
});

test('excluded exercises never appear and favorites are preferred', () => {
  const { plan: p1 } = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 4, equipment: ['gym'] }, EXERCISES);
  const first = p1.sessions[0].items[0].exId;
  const { plan: p2, rejected } = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 4, equipment: ['gym'], excluded: [first] }, EXERCISES);
  assert.ok(!p2.sessions.flatMap((s) => s.items).some((i) => i.exId === first));
  assert.ok(rejected.some((r) => r.ex.id === first && /excluded/.test(r.reasons[0])));
  const { plan: p3 } = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 4, equipment: ['gym'], favorites: ['cable_kickback'] }, EXERCISES);
  assert.ok(p3.sessions.flatMap((s) => s.items).some((i) => i.exId === 'cable_kickback'));
});

test('swap options respect limitations and prefer same movement pattern', () => {
  const { plan } = generatePlan({ ...base, target: 'lower', days: [1, 3], weeks: 4, equipment: ['gym'] }, EXERCISES);
  const squatItem = plan.sessions[0].items.find((i) => EXERCISE_MAP[i.exId].pattern === 'squat');
  const opts = swapOptions(squatItem, plan, EXERCISES, { limitations: ['knees'] });
  assert.equal(opts[0].pattern, 'squat');
  assert.ok(opts.every((e) => e.stress.knee < 2));
});

test('logged performance informs suggestion (hit → progress, miss → hold, big miss → reduce)', () => {
  const item = { mode: 'double', sets: 3, repMin: 8, repMax: 12, repStep: 2, weight: 100, inc: 10 };
  const plan = { weeks: 8, deload: false };
  const target = weekTarget(item, plan, 2); // 3×10 @100
  const hit = suggestNext(item, target, { target: weekTarget(item, plan, 1), sets: [{ weight: 100, reps: 8 }, { weight: 100, reps: 8 }, { weight: 100, reps: 9 }] });
  assert.equal(hit.status, 'progress');
  const miss = suggestNext(item, target, { target: weekTarget(item, plan, 1), sets: [{ weight: 100, reps: 8 }, { weight: 100, reps: 7 }, { weight: 100, reps: 6 }] });
  assert.equal(miss.status, 'hold');
  assert.equal(miss.weight, 100);
  assert.equal(miss.reps, 8);
  const bad = suggestNext(item, target, { target: weekTarget(item, plan, 1), sets: [{ weight: 100, reps: 4 }, { weight: 100, reps: 4 }, { weight: 100, reps: 3 }] });
  assert.equal(bad.status, 'reduce');
  assert.equal(bad.weight, 90);
});

test('multiple plans combine into one weekly schedule and Today view', () => {
  const lib = EXERCISES;
  const glutes = generatePlan({ ...base, target: 'glutes', days: [1, 3, 5], weeks: 8, equipment: ['gym'] }, lib).plan;
  const abs = generatePlan({ ...base, target: 'core', days: [2, 4], weeks: 8, equipment: ['gym'] }, lib).plan;
  const cardio = generatePlan({ ...base, target: 'cardio', days: [6], weeks: 8, equipment: ['gym'] }, lib).plan;
  const plans = [glutes, abs, cardio];
  const week = weekSchedule(plans, new Date(2026, 10, 18)); // Wed Nov 18 2026
  assert.deepEqual(week.map((d) => d.due.length), [1, 1, 1, 1, 1, 1, 0]);
  assert.deepEqual(week.map((d) => d.due.map((x) => x.plan.target).join('+')), ['glutes', 'core', 'glutes', 'core', 'glutes', 'cardio', '']);
  // Mon/Wed/Fri rotate Day A/B/C
  assert.deepEqual([0, 2, 4].map((i) => week[i].due[0].session.label), ['Day A', 'Day B', 'Day C']);
  // add a second plan on Monday → Today shows both
  const extra = generatePlan({ ...base, target: 'arms', days: [1], weeks: 4, equipment: ['gym'] }, lib).plan;
  const mon = dueOn([...plans, extra], new Date(2026, 10, 16));
  assert.equal(mon.length, 2);
  assert.ok(mon.every((d) => d.targets.length === d.session.items.length));
  // paused plans drop out
  assert.equal(dueOn([{ ...glutes, active: false }], new Date(2026, 10, 16)).length, 0);
});

test('plan week numbers & range', () => {
  const plan = { startDate: '2026-11-16', weeks: 4 };
  assert.equal(planWeekOn(plan, new Date(2026, 10, 16)), 1);
  assert.equal(planWeekOn(plan, new Date(2026, 10, 23)), 2);
  assert.equal(planWeekOn(plan, new Date(2026, 11, 13)), 4);
  assert.equal(planWeekOn(plan, new Date(2026, 11, 14)), null);
  assert.equal(planWeekOn(plan, new Date(2026, 10, 15)), null);
});

test('free-text limitation hints', () => {
  assert.deepEqual(suggestFromText('torn meniscus last year, postpartum 6 months').sort(), ['knees', 'pregnancy']);
});

test('e1RM (Epley)', () => {
  assert.equal(Math.round(e1rm(100, 10)), 133);
});

// Synthetic side-view squat: knee bends from ~175° to a target depth and back, twice.
function squatFrames(minKnee, torsoLean = 20) {
  const frames = [];
  const seq = [];
  for (let r = 0; r < 2; r++) for (let i = 0; i <= 20; i++) seq.push(Math.abs(Math.cos((i / 20) * Math.PI)));
  seq.forEach((u, idx) => {
    const knee = minKnee + (175 - minKnee) * u; // u=1 standing, 0 bottom
    const ankle = { x: 200, y: 400 };
    const kneeP = { x: 230, y: 320 };
    // thigh direction rotated so that hip-knee-ankle angle == knee
    const shin = Math.atan2(ankle.y - kneeP.y, ankle.x - kneeP.x);
    const th = shin + (knee * Math.PI) / 180;
    const hip = { x: kneeP.x + 85 * Math.cos(th), y: kneeP.y + 85 * Math.sin(th) };
    const lean = (torsoLean * Math.PI) / 180;
    const sh = { x: hip.x + 120 * Math.sin(lean), y: hip.y - 120 * Math.cos(lean) };
    const k = (name, p) => ({ name, x: p.x, y: p.y, score: 0.9 });
    frames.push({ t: idx / 10, pose: { keypoints: [k('left_ankle', ankle), k('left_knee', kneeP), k('left_hip', hip), k('left_shoulder', sh)] } });
  });
  return frames;
}

test('pose heuristics: squat depth, reps and lean from synthetic keypoints', () => {
  assert.equal(Math.round(angle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })), 90);
  assert.equal(countReps([170, 120, 170, 120, 170], 130, 155), 2);
  const deep = analyzeFrames('squat', squatFrames(85));
  assert.equal(deep.reps, 2);
  assert.ok(deep.feedback.some((f) => f.level === 'good' && /parallel or below/.test(f.text)));
  const shallow = analyzeFrames('squat', squatFrames(125, 60));
  assert.ok(shallow.feedback.some((f) => f.level === 'warn' && /partial range/.test(f.text)));
  assert.ok(shallow.feedback.some((f) => /forward lean/.test(f.text)));
  const none = analyzeFrames('squat', []);
  assert.ok(none.feedback[0].text.includes('Couldn’t see'));
});

function withoutId(item) {
  const { id, ...rest } = item;
  return rest;
}

test('free-text goal notes pre-fill visible choices and do not invent hidden ones', () => {
  const note = 'bad knees, dumbbells at home, glutes 3x a week, 45 min, wedding in 8 weeks';
  const parsed = parseGoalText(note);
  assert.ok(parsed.limitations.includes('knees'));
  assert.ok(parsed.equipment.includes('dumbbell') && parsed.equipment.includes('bodyweight'));
  assert.equal(parsed.equipment.includes('gym'), false);
  assert.deepEqual(parsed.areas, ['glutes']);
  assert.equal(parsed.daysPerWeek, 3);
  assert.equal(parsed.sessionMinutes, 45);
  assert.equal(parsed.weeks, 8);
  assert.equal(parsed.event, true);
  assert.ok(parsed.goals.includes('event'));
  const pain = parseGoalText('shoulder pain when I press');
  assert.ok(pain.limitations.includes('shoulder'));
  assert.equal(pain.areas.includes('shoulders'), false);
  const delts = parseGoalText('I want to build shoulders');
  assert.equal(delts.limitations.includes('shoulder'), false);
  assert.ok(delts.areas.includes('shoulders'));
  const filled = previewFromNote({ goals: [], limitations: [], equipment: ['gym'], focusAreas: [], daysPerWeek: 3, sessionMinutes: 45, weeks: 8 }, parsed);
  assert.equal(filled.equipment.includes('gym'), false);
  assert.ok(filled.focusAreas.includes('glutes'));
  assert.ok(filled.limitations.includes('knees'));
});

test('goals change reps, rest, and progression, and combine when several are selected', () => {
  const hip = EXERCISE_MAP.bb_hip_thrust;
  const curl = EXERCISE_MAP.db_curl;
  const plain = withoutId(prescribe(hip, { experience: 'intermediate', bodyweight: 150, unit: 'lb' }));
  const health = withoutId(prescribe(hip, { experience: 'intermediate', bodyweight: 150, unit: 'lb', goals: ['health'] }));
  assert.deepEqual(health, plain);
  const strength = prescribe(hip, { experience: 'intermediate', bodyweight: 150, goals: ['strength'] });
  assert.equal(strength.mode, 'load');
  assert.equal(strength.repMin, 5);
  assert.ok(strength.rest >= 150);
  const muscle = prescribe(hip, { experience: 'intermediate', bodyweight: 150, goals: ['muscle'] });
  assert.equal(muscle.mode, 'double');
  assert.equal(muscle.repMin, 8);
  assert.equal(muscle.repMax, 12);
  const loss = prescribe(hip, { experience: 'intermediate', bodyweight: 150, goals: ['fatLoss'] });
  assert.ok(loss.rest <= 45);
  assert.ok(loss.repMin >= 12);
  assert.equal(programmingProfile(['fatLoss']).finisher, true);
  const both = prescribe(hip, { experience: 'intermediate', goals: ['strength', 'muscle'] });
  const acc = prescribe(curl, { experience: 'intermediate', goals: ['strength', 'muscle'] });
  assert.equal(both.mode, 'load');
  assert.equal(both.repMin, 5);
  assert.equal(acc.mode, 'double');
  assert.ok(acc.repMin >= 8);
  const plan = { weeks: 8, deload: false };
  const w1 = weekTarget(strength, plan, 1);
  const w2 = weekTarget(strength, plan, 2);
  assert.ok(w2.weight > w1.weight);
});

test('recommendations pick target, frequency, supersets, or two plans the user can still edit', () => {
  const glutes = recommendProgram({ goals: ['muscle'], daysPerWeek: 3, focusAreas: ['glutes'], equipment: ['gym'], weeks: 8 });
  assert.equal(glutes.specs.length, 1);
  assert.equal(glutes.specs[0].target, 'glutes');
  assert.equal(glutes.specs[0].targetB, undefined);
  assert.equal(glutes.specs[0].days.length, 3);
  assert.ok(glutes.why.length >= 1);
  const ss = recommendProgram({ goals: ['muscle'], daysPerWeek: 3, focusAreas: ['core', 'upper'], equipment: ['gym'], weeks: 8 });
  assert.equal(ss.specs.length, 1);
  assert.equal(ss.specs[0].target, 'core');
  assert.equal(ss.specs[0].targetB, 'upper');
  const split = recommendProgram({ goals: ['strength'], daysPerWeek: 4, focusAreas: ['upper', 'lower'], equipment: ['gym'], weeks: 12 });
  assert.equal(split.specs.length, 2);
  assert.equal(split.specs[0].target, 'upper');
  assert.equal(split.specs[1].target, 'lower');
  const used = new Set([...split.specs[0].days, ...split.specs[1].days]);
  assert.equal(used.size, split.specs[0].days.length + split.specs[1].days.length);
  const loss = recommendProgram({ goals: ['fatLoss'], daysPerWeek: 4, focusAreas: [], equipment: ['gym'], weeks: 8 });
  assert.ok(loss.specs.some((s) => s.target === 'cardio'));
  assert.ok(loss.specs.some((s) => s.target === 'full'));
  const lossWhy = loss.why.join(' ');
  assert.match(lossWhy, /fat loss/);
  assert.doesNotMatch(lossWhy, /endurance/);
  assert.doesNotMatch(lossWhy, /your note/);
  const built = generatePlan({
    ...base,
    target: 'glutes',
    days: glutes.specs[0].days,
    weeks: 8,
    equipment: ['gym'],
    goals: ['muscle', 'fatLoss'],
    finisher: true,
    sessionMinutes: 45,
  }, EXERCISES);
  for (const s of built.plan.sessions) {
    const cats = new Set(s.items.map((i) => EXERCISE_MAP[i.exId].gluteCategory).filter(Boolean));
    for (const c of ['thrust', 'squat_lunge', 'hinge', 'abduction']) assert.ok(cats.has(c), s.label);
    assert.ok(s.items.some((i) => i.notes === 'Conditioning finisher'));
  }
  assert.equal(built.plan.goals.includes('muscle'), true);
});

test('block length is credited to the note only when the note states it', () => {
  const now = new Date(2026, 11, 7);
  const note = 'bad knees, dumbbells at home, want to focus on glutes, 3 days a week, wedding in May';
  const parsed = parseGoalText(note, now);
  assert.equal(parsed.weeks, null);
  assert.equal(parsed.eventMonthName, 'May');
  assert.equal(parsed.event, true);
  assert.ok(parsed.weeksFromMonth >= 16 && parsed.weeksFromMonth <= 26, String(parsed.weeksFromMonth));
  const seed = { goals: ['muscle', 'fatLoss'], limitations: [], equipment: ['bodyweight'], focusAreas: [], daysPerWeek: 3, sessionMinutes: 45, weeks: 8 };
  const filled = previewFromNote(seed, parsed);
  assert.equal(filled.weeksSource, 'month');
  assert.equal(filled.weeks, parsed.weeksFromMonth);
  const rec = recommendProgram({
    goals: filled.goals,
    daysPerWeek: filled.daysPerWeek,
    sessionMinutes: filled.sessionMinutes,
    equipment: filled.equipment,
    focusAreas: filled.focusAreas,
    weeks: filled.weeks,
    weeksSource: filled.weeksSource,
    eventMonthName: filled.eventMonthName,
    event: parsed.event,
  });
  const why = rec.why.join(' ');
  assert.match(why, new RegExp(`The block is ${parsed.weeksFromMonth} weeks, counted from today until May`));
  assert.doesNotMatch(why, /your note/);
  assert.equal(rec.specs[0].target, 'glutes');
  assert.equal(rec.specs[0].weeks, parsed.weeksFromMonth);

  const explicit = parseGoalText('wedding in 8 weeks', now);
  assert.equal(explicit.weeks, 8);
  assert.equal(explicit.weeksFromMonth, null);
  const fromNote = recommendProgram({ goals: ['event'], daysPerWeek: 3, focusAreas: [], weeks: 8, weeksSource: 'note', event: true });
  assert.match(fromNote.why.join(' '), /8 weeks, from the number of weeks in your note/);

  const fallback = recommendProgram({ goals: ['muscle', 'fatLoss', 'event'], daysPerWeek: 3, focusAreas: ['glutes'], weeks: 8, weeksSource: 'default', event: true });
  const fallbackWhy = fallback.why.join(' ');
  assert.match(fallbackWhy, /8 weeks, the usual length/);
  assert.doesNotMatch(fallbackWhy, /from the (timing|number of weeks) in your note/);
});

console.log(`\n${passed}/${results.length} tests passed`);
