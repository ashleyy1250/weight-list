import { useCallback, useEffect, useMemo, useState } from 'react';
import { EXERCISES, makeExercise } from '../data/exercises.js';
import { migratePlan } from './plans.js';
import { uid } from './util.js';

const KEY = 'weight-list:v1';
const LEGACY_KEY = 'liftloop:v1';
export const PLAN_COLORS = ['#e85d75', '#7c5cff', '#16a37f', '#f59e0b', '#0ea5e9', '#d946ef', '#64748b'];

export const EMPTY_STATE = {
  profile: { unit: 'lb', bodyweight: '', experience: 'intermediate', limitations: [], limitationNotes: '', equipment: ['bodyweight'], poseBeta: false, onboarded: false, goals: [], goalNotes: '', sessionMinutes: 45, focusAreas: [], daysPerWeek: 3 },
  plans: [],
  customExercises: [],
  favorites: [],
  excluded: [],
  refs: {}, // exId -> [{id, kind: 'link'|'youtube'|'photo'|'video', url?, mediaId?, title}]
  logs: [], // {id, date, planId, sessionId, week, itemId, exId, target, sets:[{weight,reps,seconds,minutes,rounds,rpe,done}], notes}
  formVideos: [], // {id, exId, mediaId, date, notes, checks:{}, pose?}
};

function load() {
  try {
    let raw = localStorage.getItem(KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_KEY);
      if (raw) {
        localStorage.setItem(KEY, raw);
        localStorage.removeItem(LEGACY_KEY);
      }
    }
    if (!raw) return EMPTY_STATE;
    const s = JSON.parse(raw);
    return {
      ...EMPTY_STATE,
      ...s,
      profile: {
        ...EMPTY_STATE.profile,
        ...(s.profile || {}),
        goals: Array.isArray(s.profile?.goals) ? s.profile.goals : [],
        goalNotes: s.profile?.goalNotes || '',
        sessionMinutes: s.profile?.sessionMinutes || 45,
        focusAreas: Array.isArray(s.profile?.focusAreas) ? s.profile.focusAreas : [],
        daysPerWeek: s.profile?.daysPerWeek || 3,
      },
      plans: Array.isArray(s.plans) ? s.plans.map(migratePlan) : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}

/** Custom exercise rows use the same schema as built-ins. */
export function customToExercise(c) {
  const ex = makeExercise([c.id, c.name, c.areas.join(' '), c.pattern, c.role, c.equip.map((g) => g.join('|')).join(' ') || 'bodyweight', c.difficulty, c.stressStr || '', c.type, c.type === 'w' ? [0, c.defaultLoad || 20] : null, c.muscles || '', null]);
  return { ...ex, builtIn: false, cues: c.cues?.length ? c.cues : ex.cues, mistakes: c.mistakes?.length ? c.mistakes : ex.mistakes };
}

export function useStore() {
  const [state, setState] = useState(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Could not save', e);
    }
  }, [state]);

  const update = useCallback((fn) => setState((s) => ({ ...s, ...fn(s) })), []);

  const exercises = useMemo(() => [...EXERCISES, ...state.customExercises.map(customToExercise)], [state.customExercises]);
  const exMap = useMemo(() => Object.fromEntries(exercises.map((e) => [e.id, e])), [exercises]);

  const actions = useMemo(
    () => ({
      setProfile: (patch) => update((s) => ({ profile: { ...s.profile, ...patch } })),
      addPlan: (plan) =>
        update((s) => ({ plans: [...s.plans, { ...plan, color: plan.color || PLAN_COLORS[s.plans.length % PLAN_COLORS.length] }] })),
      updatePlan: (id, fn) => update((s) => ({ plans: s.plans.map((p) => (p.id === id ? (typeof fn === 'function' ? fn(p) : { ...p, ...fn }) : p)) })),
      deletePlan: (id) => update((s) => ({ plans: s.plans.filter((p) => p.id !== id) })),
      toggleFavorite: (exId) =>
        update((s) => ({ favorites: s.favorites.includes(exId) ? s.favorites.filter((x) => x !== exId) : [...s.favorites, exId] })),
      toggleExcluded: (exId) =>
        update((s) => ({ excluded: s.excluded.includes(exId) ? s.excluded.filter((x) => x !== exId) : [...s.excluded, exId] })),
      addCustomExercise: (c) => update((s) => ({ customExercises: [...s.customExercises, { ...c, id: c.id || uid('cx') }] })),
      deleteCustomExercise: (id) => update((s) => ({ customExercises: s.customExercises.filter((c) => c.id !== id) })),
      addRef: (exId, ref) => update((s) => ({ refs: { ...s.refs, [exId]: [...(s.refs[exId] || []), { id: uid('ref'), ...ref }] } })),
      removeRef: (exId, refId) => update((s) => ({ refs: { ...s.refs, [exId]: (s.refs[exId] || []).filter((r) => r.id !== refId) } })),
      saveLog: (log) =>
        update((s) => {
          const exists = s.logs.some((l) => l.id === log.id);
          return { logs: exists ? s.logs.map((l) => (l.id === log.id ? log : l)) : [...s.logs, log] };
        }),
      deleteLog: (id) => update((s) => ({ logs: s.logs.filter((l) => l.id !== id) })),
      addFormVideo: (fv) => update((s) => ({ formVideos: [{ id: uid('fv'), ...fv }, ...s.formVideos] })),
      updateFormVideo: (id, patch) => update((s) => ({ formVideos: s.formVideos.map((f) => (f.id === id ? { ...f, ...(typeof patch === 'function' ? patch(f) : patch) } : f)) })),
      deleteFormVideo: (id) => update((s) => ({ formVideos: s.formVideos.filter((f) => f.id !== id) })),
      replaceAll: (next) => setState({ ...EMPTY_STATE, ...next }),
      reset: () => setState(EMPTY_STATE),
    }),
    [update],
  );

  return { state, exercises, exMap, actions };
}

/** Most recent log for an item/exercise before a given date. */
export function lastLogFor(logs, { itemId, exId }, beforeDate) {
  const list = logs
    .filter((l) => (itemId ? l.itemId === itemId : l.exId === exId) && (!beforeDate || l.date < beforeDate))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  return list[0] || null;
}
