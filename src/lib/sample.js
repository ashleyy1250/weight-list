import { generatePlan } from './generator.js';
import { mondayOf, toISODate } from './util.js';
import { PLAN_COLORS } from './store.js';

/** Demo plans (clearly labeled “Sample”) built with the real generator and the user's own settings. */
export function samplePlans(profile, exercises) {
  const start = toISODate(mondayOf(new Date()));
  const common = {
    experience: profile.experience,
    bodyweight: Number(profile.bodyweight) || undefined,
    unit: profile.unit,
    limitations: profile.limitations,
    excluded: [],
    favorites: [],
    startDate: start,
  };
  const specs = [
    { name: 'Sample · Glutes 3x/week', target: 'glutes', days: [1, 3, 5], weeks: 8, equipment: ['gym'], deload: true, color: PLAN_COLORS[0] },
    { name: 'Sample · Abs 2x/week', target: 'core', days: [2, 4], weeks: 8, equipment: ['bodyweight', 'band', 'cable'], deload: false, color: PLAN_COLORS[1] },
    { name: 'Sample · Cardio 1x/week', target: 'cardio', days: [6], weeks: 8, equipment: ['cardio'], deload: false, color: PLAN_COLORS[2] },
  ];
  return specs.map((s) => ({ ...generatePlan({ ...common, ...s }, exercises).plan, color: s.color, sample: true }));
}
