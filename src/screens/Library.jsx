import React, { useMemo, useState } from 'react';
import { useApp, Chip, Icon, StressBadges, DIFF_LABEL, Sheet, Field, Toggle } from '../components/ui.jsx';
import { AREAS, EQUIPMENT, PATTERN_CUES } from '../data/exercises.js';
import { evaluateExercise, LIMITATIONS } from '../lib/limitations.js';

export default function Library() {
  const { state, exercises, actions, push } = useApp();
  const [q, setQ] = useState('');
  const [area, setArea] = useState('all');
  const [equip, setEquip] = useState('all');
  const [view, setView] = useState('all'); // all | fav | excluded | custom
  const [respect, setRespect] = useState(true);
  const [adding, setAdding] = useState(false);
  const opts = { limitations: state.profile.limitations, excluded: state.excluded };

  const rows = useMemo(
    () =>
      exercises
        .filter((e) => (area === 'all' ? true : e.areas.includes(area)))
        .filter((e) => equip === 'all' || e.equip.flat().includes(equip) || (equip === 'bodyweight' && e.equip.flat().every((g) => g === 'bodyweight')))
        .filter((e) => !q || (e.name + ' ' + e.muscles).toLowerCase().includes(q.toLowerCase()))
        .filter((e) => (view === 'fav' ? state.favorites.includes(e.id) : view === 'excluded' ? state.excluded.includes(e.id) : view === 'custom' ? !e.builtIn : true))
        .map((e) => ({ e, ev: evaluateExercise(e, opts) })),
    [exercises, area, equip, q, view, state.favorites, state.excluded, state.profile.limitations],
  );
  const visible = respect && view !== 'excluded' ? rows.filter((r) => r.ev.allowed) : [...rows.filter((r) => !r.ev.allowed), ...rows.filter((r) => r.ev.allowed)];
  const hiddenCount = rows.length - visible.length;
  const blockedCount = rows.filter((r) => !r.ev.allowed).length;
  const limLabels = state.profile.limitations.map((id) => LIMITATIONS.find((l) => l.id === id)?.label);

  return (
    <div className="pad top">
      <div className="page-head">
        <h1>Library</h1>
        <button className="btn primary small" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> Custom</button>
      </div>
      <input className="search" placeholder={`Search ${exercises.length} exercises`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="row gap filters">
        <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area">
          <option value="all">All areas</option>
          {AREAS.filter((a) => a.id !== 'full').map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <select value={equip} onChange={(e) => setEquip(e.target.value)} aria-label="Equipment">
          <option value="all">Any equipment</option>
          {EQUIPMENT.filter((x) => x.id !== 'gym').map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </div>
      <div className="chips scroll">
        <Chip small active={view === 'all'} onClick={() => setView('all')}>All</Chip>
        <Chip small active={view === 'fav'} onClick={() => setView('fav')}>★ Favorites ({state.favorites.length})</Chip>
        <Chip small active={view === 'excluded'} onClick={() => setView('excluded')}>Excluded ({state.excluded.length})</Chip>
        <Chip small active={view === 'custom'} onClick={() => setView('custom')}>Custom ({state.customExercises.length})</Chip>
      </div>
      <div className={`limit-bar${state.profile.limitations.length ? '' : ' none'}`}>
        <Toggle
          checked={respect}
          onChange={setRespect}
          label={state.profile.limitations.length ? `Filter for: ${limLabels.join(', ')}` : 'Hide excluded exercises'}
          hint={hiddenCount ? `${hiddenCount} hidden. Turn off to see them and why.` : blockedCount ? `Showing ${blockedCount} that your filters would hide, with the reason in red.` : 'Nothing hidden by your current filters.'}
        />
      </div>
      <ul className="lib-list">
        {visible.map(({ e, ev }) => (
          <li key={e.id} className={ev.allowed ? '' : 'blocked'} onClick={() => push({ type: 'exercise', id: e.id })}>
            <div className="lib-main">
              <b>{e.name}{!e.builtIn && <span className="badge">Custom</span>}</b>
              <small>{e.muscles} · {DIFF_LABEL[e.difficulty]}</small>
              <div className="badges"><StressBadges ex={e} compact /></div>
              {!ev.allowed && <small className="reason"><Icon name="ban" size={12} /> {ev.reasons.join(' · ')}</small>}
              {ev.allowed && ev.cautions.length > 0 && <small className="caution">⚠ {ev.cautions[0]}</small>}
            </div>
            <button className={`star${state.favorites.includes(e.id) ? ' on' : ''}`} onClick={(x) => { x.stopPropagation(); actions.toggleFavorite(e.id); }} aria-label="Favorite">
              <Icon name="star" size={20} fill={state.favorites.includes(e.id) ? 'currentColor' : 'none'} />
            </button>
          </li>
        ))}
      </ul>
      {!visible.length && <p className="muted center">No exercises match.</p>}
      {adding && <CustomExerciseForm onClose={() => setAdding(false)} />}
    </div>
  );
}

const PATTERNS = {
  thrust: 'Hip thrust / bridge', hinge: 'Hip hinge', squat: 'Squat', lunge: 'Lunge / single-leg', glute_iso: 'Glute isolation', abduction: 'Hip abduction',
  leg_iso: 'Leg isolation', calf: 'Calves', core_anti: 'Core: anti-movement', core_flex: 'Core: flexion', core_rot: 'Core: rotation', carry: 'Carry',
  push_h: 'Horizontal push', push_v: 'Vertical push', fly: 'Chest fly', raise: 'Shoulder raise', rear: 'Rear delt', pull_v: 'Vertical pull', pull_h: 'Horizontal pull',
  curl: 'Biceps curl', ext: 'Triceps extension', cardio_steady: 'Cardio: steady', cardio_interval: 'Cardio: intervals', plyo: 'Jumping / plyometric',
};
const JOINTS = [['k', 'Knee'], ['b', 'Lower back'], ['s', 'Shoulder'], ['w', 'Wrist'], ['h', 'Hip'], ['i', 'Impact']];

export function CustomExerciseForm({ onClose }) {
  const { actions } = useApp();
  const [c, setC] = useState({ name: '', areas: ['glutes'], pattern: 'thrust', role: 'accessory', equip: ['bodyweight'], difficulty: 1, type: 'w', defaultLoad: 20, muscles: '', stress: {}, cues: '', sup: false, flx: false });
  const set = (p) => setC((x) => ({ ...x, ...p }));
  const toggle = (k, v) => set({ [k]: c[k].includes(v) ? c[k].filter((x) => x !== v) : [...c[k], v] });
  const save = () => {
    const stressStr = [...Object.entries(c.stress).filter(([, v]) => v > 0).map(([k, v]) => `${k}${v}`), c.sup && 'sup', c.flx && 'flx'].filter(Boolean).join(' ');
    actions.addCustomExercise({
      name: c.name.trim(), areas: c.areas.length ? c.areas : ['full'], pattern: c.pattern, role: c.role,
      equip: c.equip.filter((e) => e !== 'bodyweight').map((e) => [e]), difficulty: c.difficulty, type: c.type,
      defaultLoad: Number(c.defaultLoad) || 0, muscles: c.muscles, stressStr,
      cues: c.cues.split('\n').map((s) => s.trim()).filter(Boolean),
    });
    onClose();
  };
  return (
    <div className="overlay" style={{ zIndex: 90 }}>
      <Sheet title="Custom exercise" onClose={onClose}>
        <div className="pad">
          <Field label="Name"><input value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. B-stance hip thrust" /></Field>
          <Field label="Muscles"><input value={c.muscles} onChange={(e) => set({ muscles: e.target.value })} placeholder="glutes, hamstrings" /></Field>
          <Field label="Target areas"><div className="chips">{AREAS.map((a) => <Chip small key={a.id} active={c.areas.includes(a.id)} onClick={() => toggle('areas', a.id)}>{a.label}</Chip>)}</div></Field>
          <Field label="Movement pattern" hint="Lets the generator and swap use it, and picks default form cues.">
            <select value={c.pattern} onChange={(e) => set({ pattern: e.target.value })}>{Object.entries(PATTERNS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          <Field label="Tracked as">
            <select value={c.type} onChange={(e) => set({ type: e.target.value })}>
              <option value="w">Weight × reps</option><option value="bw">Reps (bodyweight / band)</option><option value="t">Timed hold</option><option value="c">Cardio minutes</option><option value="ci">Cardio intervals</option>
            </select>
          </Field>
          {c.type === 'w' && <Field label="Default starting weight"><input inputMode="decimal" value={c.defaultLoad} onChange={(e) => set({ defaultLoad: e.target.value })} /></Field>}
          <Field label="Equipment needed"><div className="chips">{EQUIPMENT.filter((e) => e.id !== 'gym').map((e) => <Chip small key={e.id} active={c.equip.includes(e.id)} onClick={() => toggle('equip', e.id)}>{e.label}</Chip>)}</div></Field>
          <Field label="Difficulty"><div className="seg">{[1, 2, 3].map((d) => <button key={d} className={c.difficulty === d ? 'on' : ''} onClick={() => set({ difficulty: d })}>{DIFF_LABEL[d]}</button>)}</div></Field>
          <Field label="Joint stress" hint="Used by limitation filters.">
            {JOINTS.map(([k, label]) => (
              <div key={k} className="row between joint-row">
                <span>{label}</span>
                <div className="seg mini">{['None', 'Some', 'High'].map((t, v) => <button key={t} className={(c.stress[k] || 0) === v ? 'on' : ''} onClick={() => set({ stress: { ...c.stress, [k]: v } })}>{t}</button>)}</div>
              </div>
            ))}
            <Toggle checked={c.sup} onChange={(v) => set({ sup: v })} label="Lying on back" />
            <Toggle checked={c.flx} onChange={(v) => set({ flx: v })} label="Crunch-style spinal flexion" />
          </Field>
          <Field label="Form cues (one per line, optional)" hint={`Defaults: ${(PATTERN_CUES[c.pattern]?.cues || []).slice(0, 2).join('; ')}…`}>
            <textarea rows={3} value={c.cues} onChange={(e) => set({ cues: e.target.value })} />
          </Field>
          <button className="btn primary block" disabled={!c.name.trim()} onClick={save}>Save exercise</button>
        </div>
      </Sheet>
    </div>
  );
}
