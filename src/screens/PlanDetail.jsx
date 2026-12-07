import React, { useState } from 'react';
import { useApp, Sheet, Stepper, Field, Toggle, Icon, Chip } from '../components/ui.jsx';
import ExercisePicker from '../components/ExercisePicker.jsx';
import { isDeloadWeek, matchesArea, prescribe, swapOptions, weekTarget, fmtW } from '../lib/generator.js';
import { DAY_SHORT, WEEK_ORDER, fmtDuration } from '../lib/util.js';
import { PLAN_COLORS } from '../lib/store.js';
import { isSupersetPlan, planAreaLabel, sortSupersetItems, supersetGroups, supersetHeading } from '../lib/plans.js';
import { uid } from '../lib/util.js';

const MODES = {
  double: 'Double progression (reps, then weight)',
  load: 'Linear load (+weight every week)',
  reps: 'Add reps',
  time: 'Add time',
  cardio: 'Add minutes',
  intervals: 'Add rounds',
};

export default function PlanDetail({ id, fresh }) {
  const { state, exMap, exercises, actions, pop, push } = useApp();
  const plan = state.plans.find((p) => p.id === id);
  const [view, setView] = useState('sessions');
  const [open, setOpen] = useState(null);
  const [picker, setPicker] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);
  if (!plan) return <Sheet title="Plan not found" onClose={pop} />;
  const unit = state.profile.unit;
  const up = (fn) => actions.updatePlan(plan.id, fn);
  const updItem = (sid, iid, patch) =>
    up((p) => ({ ...p, sessions: p.sessions.map((s) => (s.id !== sid ? s : { ...s, items: s.items.map((it) => (it.id === iid ? { ...it, ...patch } : it)) })) }));
  const updSession = (sid, fn) => up((p) => ({ ...p, sessions: p.sessions.map((s) => (s.id === sid ? fn(s) : s)) }));
  const move = (sid, idx, dir) =>
    updSession(sid, (s) => {
      const items = [...s.items];
      const j = idx + dir;
      if (j < 0 || j >= items.length) return s;
      [items[idx], items[j]] = [items[j], items[idx]];
      return { ...s, items };
    });
  const remove = (sid, iid) => updSession(sid, (s) => ({ ...s, items: s.items.filter((i) => i.id !== iid) }));
  const ctx = { experience: plan.experience, bodyweight: Number(state.profile.bodyweight) || undefined, unit, weeks: plan.weeks };
  const toggleDay = (d) => up((p) => ({ ...p, days: p.days.includes(d) ? p.days.filter((x) => x !== d) : [...p.days, d] }));

  const onPick = (ex) => {
    if (picker.mode === 'swap') {
      const np = prescribe(ex, ctx);
      updItem(picker.sid, picker.item.id, { ...np, id: picker.item.id, adjust: 0, pair: picker.item.pair, side: picker.item.side });
    } else if (picker.pair != null) {
      const item = { ...prescribe(ex, ctx), pair: picker.pair, side: picker.side || 'B' };
      updSession(picker.sid, (s) => ({ ...s, items: sortSupersetItems([...s.items, item]) }));
    } else if (isSupersetPlan(plan)) {
      const session = plan.sessions.find((s) => s.id === picker.sid);
      const next = Math.max(0, ...(session?.items || []).map((i) => i.pair || 0)) + 1;
      updSession(picker.sid, (s) => ({ ...s, items: [...s.items, { ...prescribe(ex, ctx), pair: next, side: 'A' }] }));
    } else {
      updSession(picker.sid, (s) => ({ ...s, items: [...s.items, prescribe(ex, ctx)] }));
    }
    setPicker(null);
  };
  const moveGroup = (sid, pair, dir) => updSession(sid, (s) => {
    const groups = supersetGroups(s.items);
    const idx = groups.findIndex((g) => g.pair === pair);
    const j = idx + dir;
    if (idx < 0 || j < 0 || j >= groups.length) return s;
    const next = [...groups];
    [next[idx], next[j]] = [next[j], next[idx]];
    return { ...s, items: next.flatMap((g, i) => g.items.map((it) => ({ ...it, pair: i + 1 }))) };
  });
  const superset = isSupersetPlan(plan);

  return (
    <Sheet
      title={plan.name}
      subtitle={`${planAreaLabel(plan)} · ${plan.days.length}x/week · ${plan.weeks} weeks`}
      onClose={pop}
      accent={plan.color}
    >
      <div className="plan-hero" style={{ '--c': plan.color }}>
        {fresh && <p className="notice good">Plan saved. It now shows on Today on its scheduled days. Tap any exercise to change it.</p>}
        {plan.goalWhy?.length > 0 && (
          <div className="notice">
            <b>Why this plan</b>
            <ul className="why-list">{plan.goalWhy.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
        <div className="seg light">
          <button className={view === 'sessions' ? 'on' : ''} onClick={() => setView('sessions')}>Sessions</button>
          <button className={view === 'weeks' ? 'on' : ''} onClick={() => setView('weeks')}>Week by week</button>
          <button className={view === 'settings' ? 'on' : ''} onClick={() => setView('settings')}>Settings</button>
        </div>
      </div>

      {view === 'sessions' && (
        <div className="pad">
          {plan.sessions.map((s) => (
            <div key={s.id} className="card">
              <div className="card-title row between">
                <input className="inline-input" value={s.focus} onChange={(e) => updSession(s.id, (x) => ({ ...x, focus: e.target.value }))} aria-label="Session focus" />
                <span className="muted">{s.label}</span>
              </div>
              <ul className="edit-list">
                {(superset ? supersetGroups(s.items) : [{ pair: null, items: s.items }]).map((g, gi) => (
                  <li key={g.pair ?? `flat-${s.id}`} className="ss-block">
                    {superset && (
                      <div className="ss-head row between">
                        <span className="ss-label">{supersetHeading(g, gi)}</span>
                        <span className="row gap">
                          <button className="btn tiny ghost" onClick={() => moveGroup(s.id, g.pair, -1)} disabled={gi === 0} aria-label="Move superset up"><Icon name="up" size={14} /></button>
                          <button className="btn tiny ghost" onClick={() => moveGroup(s.id, g.pair, 1)} disabled={gi === supersetGroups(s.items).length - 1} aria-label="Move superset down"><Icon name="down" size={14} /></button>
                        </span>
                      </div>
                    )}
                    <ul className="edit-list">
                      {g.items.map((it) => {
                        const ex = exMap[it.exId];
                        const t1 = weekTarget(it, plan, 1, unit);
                        const isOpen = open === it.id;
                        const idx = s.items.findIndex((x) => x.id === it.id);
                        const tag = superset && it.pair != null ? `${it.side || 'A'}${gi + 1}` : String(idx + 1);
                        return (
                          <li key={it.id} className={isOpen ? 'open' : ''}>
                            <div className="el-row" onClick={() => setOpen(isOpen ? null : it.id)}>
                              <span className={`num${tag.length > 2 ? ' wide' : ''}`}>{tag}</span>
                              <div className="el-main">
                                <b>{ex?.name || it.exId}</b>
                                <small>Wk 1: {t1.summary}{it.rest ? ` · rest ${fmtDuration(it.rest)}` : ''}{it.notes ? ` · ${it.notes}` : ''}</small>
                              </div>
                              <Icon name={isOpen ? 'up' : 'edit'} size={18} />
                            </div>
                            {isOpen && (
                              <div className="el-edit">
                                <ItemFields it={it} unit={unit} onChange={(patch) => updItem(s.id, it.id, patch)} />
                                <Field label="Notes">
                                  <input value={it.notes || ''} placeholder="e.g. use the blue band, pause at top" onChange={(e) => updItem(s.id, it.id, { notes: e.target.value })} />
                                </Field>
                                <div className="row wrap gap">
                                  <button className="btn small ghost" onClick={() => setPicker({ mode: 'swap', sid: s.id, item: it })}><Icon name="swap" size={16} /> Swap</button>
                                  {!superset && <button className="btn small ghost" onClick={() => move(s.id, idx, -1)} disabled={idx === 0}><Icon name="up" size={16} /></button>}
                                  {!superset && <button className="btn small ghost" onClick={() => move(s.id, idx, 1)} disabled={idx === s.items.length - 1}><Icon name="down" size={16} /></button>}
                                  <button className="btn small ghost" onClick={() => push({ type: 'exercise', id: it.exId })}><Icon name="info" size={16} /> Details</button>
                                  <button className="btn small danger" onClick={() => remove(s.id, it.id)}><Icon name="trash" size={16} /> Remove</button>
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {superset && g.items.length < 2 && (
                      <button
                        className="btn small ghost block"
                        onClick={() => {
                          const side = g.items.some((i) => (i.side || 'A') === 'A') ? 'B' : 'A';
                          setPicker({ mode: 'add', sid: s.id, pair: g.pair, side, area: side === 'B' ? plan.targetB : plan.target });
                        }}
                      >
                        <Icon name="plus" size={16} /> Add the other exercise
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <button className="btn small ghost block" onClick={() => setPicker({ mode: 'add', sid: s.id, area: superset ? plan.target : null })}>
                <Icon name="plus" size={16} /> {superset ? 'Add a superset' : 'Add exercise'}
              </button>
            </div>
          ))}
          <button
            className="btn ghost block"
            onClick={() => up((p) => ({ ...p, sessions: [...p.sessions, { id: uid('s'), label: `Day ${String.fromCharCode(65 + p.sessions.length)}`, focus: 'Custom day', items: [] }] }))}
          >
            <Icon name="plus" size={16} /> Add a session day
          </button>
          <p className="muted small">{superset ? 'Do one set of A, one set of B, then rest. Sessions still rotate across your scheduled days (Day A → B → C…).' : 'Sessions rotate across your scheduled days (Day A → B → C…).'}</p>
        </div>
      )}

      {view === 'weeks' && <WeekGrid plan={plan} unit={unit} exMap={exMap} />}

      {view === 'settings' && (
        <div className="pad">
          <Field label="Name"><input value={plan.name} onChange={(e) => up({ name: e.target.value })} /></Field>
          <Field label="Days" hint={`${plan.days.length}x per week`}>
            <div className="daypick">
              {WEEK_ORDER.map((d) => <button key={d} className={plan.days.includes(d) ? 'on' : ''} onClick={() => toggleDay(d)}>{DAY_SHORT[d]}</button>)}
            </div>
          </Field>
          <Field label="Duration (weeks)"><Stepper value={plan.weeks} min={1} max={52} onChange={(n) => up({ weeks: Math.max(1, Number(n) || 1) })} label="weeks" /></Field>
          <Field label="Start date"><input type="date" value={plan.startDate} onChange={(e) => up({ startDate: e.target.value })} /></Field>
          <Toggle checked={plan.deload} onChange={(v) => up({ deload: v })} label="Deload weeks" hint="Every 4th week lighter (plans of 6+ weeks)" />
          <Toggle checked={plan.active} onChange={(v) => up({ active: v })} label="Active" hint="Paused plans disappear from Today" />
          <Field label="Color">
            <div className="chips">{PLAN_COLORS.map((c) => <button key={c} className={`swatch${plan.color === c ? ' on' : ''}`} style={{ background: c }} onClick={() => up({ color: c })} aria-label={c} />)}</div>
          </Field>
          {!confirmDel ? (
            <button className="btn danger block" onClick={() => setConfirmDel(true)}><Icon name="trash" size={16} /> Delete plan</button>
          ) : (
            <div className="card subtle">
              <p>Delete “{plan.name}”? Logged sets stay in your history.</p>
              <div className="row gap">
                <button className="btn ghost" onClick={() => setConfirmDel(false)}>Cancel</button>
                <button className="btn danger" onClick={() => { actions.deletePlan(plan.id); pop(); }}>Delete</button>
              </div>
            </div>
          )}
        </div>
      )}

      {picker && (
        <ExercisePicker
          title={picker.mode === 'swap' ? `Swap ${exMap[picker.item.exId]?.name}` : 'Add exercise'}
          preferred={picker.mode === 'swap'
            ? swapOptions(picker.item, plan, exercises, { limitations: state.profile.limitations, excluded: state.excluded }).slice(0, 12)
            : picker.area ? exercises.filter((e) => matchesArea(e, picker.area)).slice(0, 12) : []}
          equipment={plan.equipment}
          onPick={onPick}
          onClose={() => setPicker(null)}
        />
      )}
    </Sheet>
  );
}

export function ItemFields({ it, unit, onChange }) {
  const num = (k) => (v) => onChange({ [k]: v === '' ? '' : Number(v) });
  return (
    <div className="item-fields">
      {['double', 'load'].includes(it.mode) && (
        <>
          <Field label={`Start weight (${unit})`} hint="Suggestion. Change it to match you."><Stepper value={it.weight} step={unit === 'kg' ? 1 : 2.5} onChange={num('weight')} label="weight" /></Field>
          <Field label="Sets"><Stepper value={it.sets} min={1} max={10} onChange={num('sets')} label="sets" /></Field>
          <Field label="Rep range">
            <div className="row gap">
              <Stepper value={it.repMin} min={1} max={50} onChange={num('repMin')} label="min reps" />
              <Stepper value={it.repMax} min={1} max={50} onChange={num('repMax')} label="max reps" />
            </div>
          </Field>
          <Field label={`Weekly increase (${unit})`}><Stepper value={it.inc} step={unit === 'kg' ? 0.5 : 2.5} onChange={num('inc')} label="increment" /></Field>
        </>
      )}
      {it.mode === 'reps' && (
        <>
          <Field label="Sets"><Stepper value={it.sets} min={1} max={10} onChange={num('sets')} label="sets" /></Field>
          <Field label="Starting reps"><Stepper value={it.repMin} min={1} max={100} onChange={num('repMin')} label="reps" /></Field>
          <Field label="Add reps / week"><Stepper value={it.repStep} min={0} max={10} onChange={num('repStep')} label="rep step" /></Field>
          <Field label={`Added weight (${unit}, optional)`}><Stepper value={it.weight || 0} step={unit === 'kg' ? 1 : 2.5} onChange={num('weight')} label="weight" /></Field>
        </>
      )}
      {it.mode === 'time' && (
        <>
          <Field label="Sets"><Stepper value={it.sets} min={1} max={10} onChange={num('sets')} label="sets" /></Field>
          <Field label="Starting hold (s)"><Stepper value={it.seconds} step={5} min={5} max={600} onChange={num('seconds')} label="seconds" /></Field>
          <Field label="Add seconds / week"><Stepper value={it.secStep} min={0} max={60} onChange={num('secStep')} label="second step" /></Field>
          {it.weight > 0 && <Field label={`Weight (${unit})`}><Stepper value={it.weight} step={unit === 'kg' ? 1 : 2.5} onChange={num('weight')} label="weight" /></Field>}
        </>
      )}
      {it.mode === 'cardio' && (
        <>
          <Field label="Starting minutes"><Stepper value={it.minutes} min={5} max={180} onChange={num('minutes')} label="minutes" /></Field>
          <Field label="Add minutes / week"><Stepper value={it.minStep} min={0} max={15} onChange={num('minStep')} label="minute step" /></Field>
          <Field label="Intensity"><input value={it.intensity || ''} onChange={(e) => onChange({ intensity: e.target.value })} /></Field>
        </>
      )}
      {it.mode === 'intervals' && (
        <>
          <Field label="Starting rounds"><Stepper value={it.rounds} min={1} max={40} onChange={num('rounds')} label="rounds" /></Field>
          <div className="row gap">
            <Field label="Work (s)"><Stepper value={it.workSec} step={5} min={5} max={300} onChange={num('workSec')} label="work" /></Field>
            <Field label="Rest (s)"><Stepper value={it.restSec} step={5} min={5} max={300} onChange={num('restSec')} label="rest" /></Field>
          </div>
        </>
      )}
      {!['cardio', 'intervals'].includes(it.mode) && (
        <Field label="Rest between sets (s)"><Stepper value={it.rest} step={15} min={0} max={600} onChange={num('rest')} label="rest" /></Field>
      )}
      {['double', 'load'].includes(it.mode) && (
        <Field label="Progression">
          <select value={it.mode} onChange={(e) => onChange({ mode: e.target.value, ...(e.target.value === 'load' ? { repMin: it.repMin } : {}) })}>
            <option value="double">{MODES.double}</option>
            <option value="load">{MODES.load}</option>
          </select>
        </Field>
      )}
      {it.adjust ? (
        <p className="notice">Adjusted from your logs: {it.adjust > 0 ? '+' : ''}{fmtW(it.adjust, unit)} on every week. <button className="linkish" onClick={() => onChange({ adjust: 0 })}>Reset</button></p>
      ) : null}
    </div>
  );
}

function WeekGrid({ plan, unit, exMap }) {
  const weeks = Array.from({ length: plan.weeks }, (_, i) => i + 1);
  return (
    <div className="pad">
      <p className="muted">Targets for every week. Deload weeks are shaded. Logging can shift these up or down.</p>
      {plan.sessions.map((s) => (
        <div key={s.id} className="card grid-card">
          <h4 className="card-title">{s.label} <span className="muted">— {s.focus}</span></h4>
          <div className="wgrid-scroll">
            <table className="wgrid">
              <thead>
                <tr>
                  <th className="sticky">Exercise</th>
                  {weeks.map((w) => <th key={w} className={isDeloadWeek(plan, w) ? 'dl' : ''}>W{w}{isDeloadWeek(plan, w) ? <small>deload</small> : null}</th>)}
                </tr>
              </thead>
              <tbody>
                {s.items.map((it) => {
                  const groups = isSupersetPlan(plan) ? supersetGroups(s.items) : null;
                  const gi = groups ? groups.findIndex((g) => g.pair === it.pair) : -1;
                  const tag = gi >= 0 ? `${it.side || 'A'}${gi + 1} · ` : '';
                  return (
                  <tr key={it.id}>
                    <th className="sticky">{tag}{exMap[it.exId]?.name}</th>
                    {weeks.map((w) => {
                      const t = weekTarget(it, plan, w, unit);
                      return (
                        <td key={w} className={t.deload ? 'dl' : ''}>
                          <Cell t={t} unit={unit} />
                        </td>
                      );
                    })}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

function Cell({ t, unit }) {
  if (t.minutes != null) return <><b>{t.minutes}</b><small>min</small></>;
  if (t.rounds != null) return <><b>{t.rounds}×</b><small>{t.workSec}/{t.restSec}s</small></>;
  if (t.seconds != null) return <><b>{t.sets}×{t.seconds}s</b>{t.weight ? <small>{t.weight}{unit}</small> : null}</>;
  return <><b>{t.sets}×{t.reps}</b>{t.weight ? <small>{t.weight} {unit}</small> : <small>bw</small>}</>;
}
