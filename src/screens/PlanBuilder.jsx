import React, { useMemo, useState } from 'react';
import { useApp, Sheet, Chip, Stepper, Field, Toggle, Icon } from '../components/ui.jsx';
import { AREAS, EQUIPMENT } from '../data/exercises.js';
import { DEFAULT_DAYS, EXPERIENCE, generatePlan, weekTarget } from '../lib/generator.js';
import { isSupersetPlan, supersetGroups, supersetHeading } from '../lib/plans.js';
import { LIMITATIONS } from '../lib/limitations.js';
import { DAY_SHORT, WEEK_ORDER, toISODate } from '../lib/util.js';
import { PLAN_COLORS } from '../lib/store.js';

const DURATIONS = [4, 6, 8, 12];

export default function PlanBuilder({ preset, companion }) {
  const { state, exercises, exMap, actions, pop, replaceTop } = useApp();
  const pr = state.profile;
  const [f, setF] = useState(() => ({
    name: preset?.name || '',
    target: preset?.target || 'glutes',
    superset: !!(preset?.targetB && preset.targetB !== preset.target),
    targetB: preset?.targetB || 'core',
    days: preset?.days?.length ? preset.days : DEFAULT_DAYS[3],
    weeks: preset?.weeks || 8,
    custom: !!(preset?.weeks && !DURATIONS.includes(preset.weeks)),
    equipment: preset?.equipment?.length ? preset.equipment : (pr.equipment?.length ? pr.equipment : ['bodyweight']),
    experience: preset?.experience || pr.experience,
    bodyweight: pr.bodyweight,
    unit: pr.unit,
    deload: (preset?.weeks || 8) >= 6,
    startDate: toISODate(new Date()),
    color: PLAN_COLORS[state.plans.length % PLAN_COLORS.length],
    goals: preset?.goals || [],
    goalWhy: preset?.goalWhy || [],
    goalStyle: preset?.goalStyle || '',
    sessionMinutes: preset?.sessionMinutes || null,
    finisher: !!preset?.finisher,
    limitations: preset?.limitations || pr.limitations || [],
  }));
  const [extraOn, setExtraOn] = useState(!!companion);
  const [result, setResult] = useState(null);
  const [showRejected, setShowRejected] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const setFreq = (n) => set({ days: DEFAULT_DAYS[n] });
  const toggleDay = (d) => set({ days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] });
  const toggleEq = (id) => set({ equipment: f.equipment.includes(id) ? f.equipment.filter((x) => x !== id) : [...f.equipment, id] });

  const generate = () => {
    const r = generatePlan(
      {
        ...f,
        bodyweight: Number(f.bodyweight) || undefined,
        limitations: f.limitations,
        excluded: state.excluded,
        favorites: state.favorites,
        targetB: f.superset ? f.targetB : undefined,
        goals: f.goals,
        goalWhy: f.goalWhy,
        goalStyle: f.goalStyle,
        sessionMinutes: f.sessionMinutes,
        finisher: f.finisher,
      },
      exercises,
    );
    setResult(r);
    actions.setProfile({ experience: f.experience, unit: f.unit, bodyweight: f.bodyweight, equipment: f.equipment });
    requestAnimationFrame(() => document.querySelector('.sheet-body')?.scrollTo({ top: 0 }));
  };

  const save = () => {
    actions.addPlan(result.plan);
    if (extraOn && companion) {
      const extra = generatePlan({
        ...companion,
        weeks: f.weeks,
        equipment: f.equipment,
        experience: f.experience,
        goals: f.goals,
        goalWhy: f.goalWhy,
        goalStyle: f.goalStyle,
        limitations: f.limitations,
        excluded: state.excluded,
        favorites: state.favorites,
        bodyweight: Number(f.bodyweight) || undefined,
        unit: f.unit,
        startDate: f.startDate,
        color: PLAN_COLORS[(state.plans.length + 1) % PLAN_COLORS.length],
      }, exercises);
      actions.addPlan(extra.plan);
    }
    replaceTop({ type: 'plan', id: result.plan.id, fresh: true });
  };

  const limLabels = (f.limitations || []).map((id) => LIMITATIONS.find((l) => l.id === id)?.label).filter(Boolean);

  if (result) {
    const p = result.plan;
    const areas = [p.target, p.targetB].filter(Boolean);
    const relevantRejected = result.rejected.filter((r) => areas.some((a) => a === 'full' || r.ex.areas.includes(a)));
    return (
      <Sheet title="Your new plan" subtitle={`${p.days.length}x/week · ${p.weeks} weeks`} onClose={() => setResult(null)} accent={p.color}>
        <div className="pad">
          <Field label="Plan name">
            <input value={p.name} onChange={(e) => setResult({ ...result, plan: { ...p, name: e.target.value } })} />
          </Field>
          {result.warnings.map((w) => <p key={w} className="notice warn">{w}</p>)}
          {p.goalWhy?.length > 0 && (
            <div className="notice">
              <b>Why this plan</b>
              <ul className="why-list">{p.goalWhy.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          )}
          <p className="notice">
            Starting weights are <b>suggestions</b> from your experience level{f.bodyweight ? ' and bodyweight' : ''}. Pick a load that leaves 2–3 reps in reserve, then edit anything after saving.
          </p>
          {companion && extraOn && <p className="notice">Saving also adds the extra plan ({companion.target === 'cardio' ? 'cardio' : companion.target}) on its own days.</p>}
          {p.sessions.map((s) => (
            <div key={s.id} className="card">
              <h4 className="card-title">{s.label} <span className="muted">— {s.focus}</span></h4>
              <ul className="ex-lines">
                {(isSupersetPlan(p) ? supersetGroups(s.items) : [{ items: s.items }]).map((g, gi) => (
                  <li key={g.pair ?? s.items[gi]?.id ?? gi} className={isSupersetPlan(p) ? 'ss-group' : ''}>
                    {isSupersetPlan(p) && <span className="ss-label">{supersetHeading(g, gi)}</span>}
                    {g.items.map((it) => {
                      const w1 = weekTarget(it, p, 1, f.unit);
                      const wl = weekTarget(it, p, p.weeks, f.unit);
                      return (
                        <div key={it.id} className={isSupersetPlan(p) ? 'ss-ex' : undefined}>
                          <b>{exMap[it.exId].name}</b>
                          <span>Wk 1: {w1.summary}</span>
                          <span className="up">→ Wk {p.weeks}: {wl.summary}</span>
                          {it.notes && <span>{it.notes}</span>}
                        </div>
                      );
                    })}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {relevantRejected.length > 0 && (
            <div className="card subtle">
              <button className="linkish" onClick={() => setShowRejected(!showRejected)}>
                <Icon name="filter" size={16} /> {relevantRejected.length} exercises filtered out — {showRejected ? 'hide' : 'see why'}
              </button>
              {showRejected && (
                <ul className="reject-list">
                  {relevantRejected.map((r) => (
                    <li key={r.ex.id}><b>{r.ex.name}</b><span>{r.reasons.join(' · ')}</span></li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="sticky-actions">
            <button className="btn ghost" onClick={generate}>Regenerate</button>
            <button className="btn primary" onClick={save}>Save plan</button>
          </div>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Build a plan" subtitle={f.goals?.length ? 'Shaped by your goals — change anything' : 'Progressive overload, built in'} onClose={pop}>
      <div className="pad builder">
        <button className="linkish" onClick={() => replaceTop({ type: 'guide' })}>Not sure? Help me choose</button>
        {f.goalWhy?.length > 0 && (
          <div className="notice">
            <b>Why we started here</b>
            <ul className="why-list">{f.goalWhy.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
        {companion && (
          <Toggle checked={extraOn} onChange={setExtraOn} label="Also add the second plan" hint={`${companion.target === 'cardio' ? 'Cardio' : companion.target} on ${companion.days.map((d) => DAY_SHORT[d]).join(', ')}. Turn this off to keep only the plan below.`} />
        )}
        <Field label="1. Target area" hint={f.superset ? 'Area A of each superset.' : undefined}>
          <div className="chips">
            {AREAS.map((a) => (
              <Chip key={a.id} active={f.target === a.id} onClick={() => set({ target: a.id, targetB: f.targetB === a.id ? (AREAS.find((x) => x.id !== a.id)?.id || '') : f.targetB })}>{a.label}</Chip>
            ))}
          </div>
        </Field>

        <Toggle
          checked={f.superset}
          onChange={(v) => set({ superset: v, targetB: f.targetB && f.targetB !== f.target ? f.targetB : (AREAS.find((a) => a.id !== f.target)?.id || '') })}
          label="Superset with a second area"
          hint="Each round pairs one exercise from each area. Abs with upper body, for example."
        />
        {f.superset && (
          <Field label="Second area" hint="Area B. One exercise from here is paired with one from the first area.">
            <div className="chips">
              {AREAS.filter((a) => a.id !== f.target).map((a) => (
                <Chip key={a.id} active={f.targetB === a.id} onClick={() => set({ targetB: a.id })}>{a.label}</Chip>
              ))}
            </div>
          </Field>
        )}

        <Field label="2. Frequency" hint="Tap days to choose exactly when this plan runs.">
          <div className="row gap">
            <Stepper value={f.days.length} min={1} max={6} onChange={(n) => setFreq(Math.min(6, Math.max(1, Number(n) || 1)))} suffix="x / week" label="frequency" />
          </div>
          <div className="daypick">
            {WEEK_ORDER.map((d) => (
              <button type="button" key={d} className={f.days.includes(d) ? 'on' : ''} onClick={() => toggleDay(d)}>{DAY_SHORT[d]}</button>
            ))}
          </div>
        </Field>

        <Field label="3. Duration">
          <div className="chips">
            {DURATIONS.map((w) => <Chip key={w} active={!f.custom && f.weeks === w} onClick={() => set({ weeks: w, custom: false })}>{w} weeks</Chip>)}
            <Chip active={f.custom} onClick={() => set({ custom: true })}>Custom</Chip>
          </div>
          {f.custom && <Stepper value={f.weeks} min={1} max={52} onChange={(n) => set({ weeks: Number(n) || 1 })} suffix="weeks" label="weeks" />}
        </Field>

        <Field label="4. Equipment available" hint="Select everything you can use. Bodyweight is always included.">
          <div className="chips">
            {EQUIPMENT.map((e) => (
              <Chip key={e.id} active={e.always || f.equipment.includes(e.id) || (e.id !== 'gym' && f.equipment.includes('gym'))} onClick={() => !e.always && toggleEq(e.id)}>
                {e.label}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Experience">
          <div className="seg">
            {EXPERIENCE.map((x) => (
              <button type="button" key={x.id} className={f.experience === x.id ? 'on' : ''} onClick={() => set({ experience: x.id })}>{x.label}</button>
            ))}
          </div>
        </Field>

        <div className="row gap">
          <Field label="Bodyweight (optional)" hint="Used only to size starting weights.">
            <input inputMode="decimal" placeholder="e.g. 140" value={f.bodyweight} onChange={(e) => set({ bodyweight: e.target.value })} />
          </Field>
          <Field label="Units">
            <div className="seg">
              {['lb', 'kg'].map((u) => <button type="button" key={u} className={f.unit === u ? 'on' : ''} onClick={() => set({ unit: u })}>{u}</button>)}
            </div>
          </Field>
        </div>

        <Field label="Start date">
          <input type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
        </Field>

        {f.weeks >= 6 && (
          <Toggle checked={f.deload} onChange={(v) => set({ deload: v })} label="Include deload weeks" hint="Every 4th week is lighter (−10% weight, −1 set) so you recover and keep progressing." />
        )}

        <div className="card subtle">
          <b>Limitations applied</b>
          <p className="muted">{limLabels.length ? limLabels.join(', ') : 'None set. Add them in Me → Limitations.'}</p>
          {state.excluded.length > 0 && <p className="muted">{state.excluded.length} exercise(s) on your exclude list.</p>}
        </div>

        <button className="btn primary block lg" onClick={generate} disabled={!f.days.length || (f.superset && (!f.targetB || f.targetB === f.target))}>Generate plan</button>
      </div>
    </Sheet>
  );
}
