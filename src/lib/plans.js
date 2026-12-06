import { AREAS } from '../data/exercises.js';

/** A plan pairs two target areas when targetB is set and different from target. */
export function isSupersetPlan(plan) {
  return !!(plan && plan.targetB && plan.targetB !== plan.target);
}

export function areaLabel(id) {
  return AREAS.find((a) => a.id === id)?.label || id || '';
}

export function planAreaLabel(plan) {
  if (!plan) return '';
  const a = areaLabel(plan.target);
  if (!isSupersetPlan(plan)) return a;
  return `${a} + ${areaLabel(plan.targetB)}`;
}

/**
 * Group session items into supersets. Items without a pair stay on their own.
 * Order follows the item list, so edits that reorder items reorder the groups.
 */
export function supersetGroups(items = []) {
  const groups = [];
  const index = new Map();
  items.forEach((it, i) => {
    const key = it.pair != null ? `p${it.pair}` : `solo${it.id || i}`;
    let group = index.get(key);
    if (!group) {
      group = { pair: it.pair ?? null, items: [] };
      index.set(key, group);
      groups.push(group);
    }
    group.items.push(it);
  });
  return groups;
}

/** "Superset 1: A1 + B1", or "Single: A3" when the other area ran out. */
export function supersetHeading(group, displayIndex) {
  const n = displayIndex + 1;
  const tags = group.items.map((it, i) => `${it.side || (i === 0 ? 'A' : 'B')}${n}`);
  if (group.items.length >= 2) return `Superset ${n}: ${tags.join(' + ')}`;
  return `Single: ${tags[0] || `A${n}`}`;
}

export function sortSupersetItems(items) {
  return [...items].sort((a, b) => (a.pair || 0) - (b.pair || 0) || String(a.side || 'A').localeCompare(String(b.side || 'A')));
}

/**
 * Old plans have no targetB and no pair fields. Leave them as they were.
 * Only repair a plan that would not load (missing sessions, or targetB equal to target).
 */
export function migratePlan(plan) {
  if (!plan || typeof plan !== 'object') return plan;
  let next = plan;
  let changed = false;
  if (plan.targetB && plan.targetB === plan.target) {
    next = { ...plan };
    delete next.targetB;
    changed = true;
  }
  if (!Array.isArray(plan.sessions)) {
    next = { ...next, sessions: [] };
    changed = true;
  } else if (plan.sessions.some((s) => !s || !Array.isArray(s.items))) {
    next = {
      ...next,
      sessions: plan.sessions.map((s) => (s && Array.isArray(s.items) ? s : { ...(s || {}), items: Array.isArray(s?.items) ? s.items : [] })),
    };
    changed = true;
  }
  return changed ? next : plan;
}
