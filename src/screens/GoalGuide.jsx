import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, Sheet, Chip, Stepper, Field, Toggle, Icon } from '../components/ui.jsx';
import { AREAS, EQUIPMENT } from '../data/exercises.js';
import { EXPERIENCE, generatePlan } from '../lib/generator.js';
import { GOALS, parseGoalText, previewFromNote, recommendProgram } from '../lib/goals.js';
import { LIMITATIONS } from '../lib/limitations.js';
import { PLAN_COLORS } from '../lib/store.js';
import { areaLabel } from '../lib/plans.js';
import { DAY_SHORT, toISODate } from '../lib/util.js';

const MINUTES = [30, 45, 60];

function specLine(spec) {
  const name = spec.targetB ? `${areaLabel(spec.target)} + ${areaLabel(spec.targetB)}` : areaLabel(spec.target);
  const when = spec.days.map((d) => DAY_SHORT[d]).join(', ');
  return `${name} · ${spec.days.length}x/week (${when}) · ${spec.weeks} weeks${spec.finisher ? ' · conditioning finisher' : ''}`;
}

export default function GoalGuide() {
  const { state, actions, exercises, pop, push, replaceTop } = useApp();
  const pr = state.profile;
  const seed = useRef({
    goals: pr.goals || [],
    limitations: pr.limitations || [],
    equipment: pr.equipment?.length ? pr.equipment : ['bodyweight'],
    focusAreas: pr.focusAreas || [],
    daysPerWeek: pr.daysPerWeek || 3,
    sessionMinutes: pr.sessionMinutes || 45,
    weeks: 8,
    experience: pr.experience || 'intermediate',
  });
  const [notes, setNotes] = useState(pr.goalNotes || '');
  const [locks, setLocks] = useState({});
  const [form, setForm] = useState({ ...seed.current });
  const [step, setStep] = useState('ask');
  const parsed = useMemo(() => parseGoalText(notes), [notes]);

  useEffect(() => {
    const filled = previewFromNote(seed.current, parsed);
    setForm((f) => ({
      ...f,
      goals: locks.goals ? f.goals : filled.goals,
      limitations: locks.limitations ? f.limitations : filled.limitations,
      equipment: locks.equipment ? f.equipment : filled.equipment,
      focusAreas: locks.focus ? f.focusAreas : filled.focusAreas,
      daysPerWeek: locks.days ? f.daysPerWeek : filled.daysPerWeek,
      sessionMinutes: locks.minutes ? f.sessionMinutes : filled.sessionMinutes,
      weeks: locks.weeks ? f.weeks : filled.weeks,
    }));
  }, [parsed, locks]);

  const lock = (key, patch) => {
    setLocks((l) => ({ ...l, [key]: true }));
    setForm((f) => ({ ...f, ...patch }));
  };
  const toggleIn = (key, field, id) => lock(key, { [field]: form[field].includes(id) ? form[field].filter((x) => x !== id) : [...form[field], id] });

  const rec = useMemo(() => recommendProgram({
    goals: form.goals,
    daysPerWeek: form.daysPerWeek,
    sessionMinutes: form.sessionMinutes,
    equipment: form.equipment,
    focusAreas: form.focusAreas,
    weeks: form.weeks,
    weeksSource: locks.weeks ? 'chosen' : (parsed.weeks ? 'note' : parsed.weeksFromMonth ? 'month' : 'default'),
    eventMonthName: parsed.eventMonthName,
    event: parsed.event || form.goals.includes('event'),
  }), [form, parsed, locks.weeks]);

  const persist = () => actions.setProfile({
    goals: form.goals,
    goalNotes: notes,
    experience: form.experience,
    equipment: form.equipment,
    limitations: form.limitations,
    sessionMinutes: form.sessionMinutes,
    focusAreas: form.focusAreas,
    daysPerWeek: form.daysPerWeek,
  });

  const presetFrom = (spec) => ({
    ...spec,
    experience: form.experience,
    equipment: form.equipment,
    limitations: form.limitations,
    goals: form.goals,
    goalWhy: rec.why,
    goalStyle: rec.style.driver,
    sessionMinutes: form.sessionMinutes,
  });

  const openBuilder = () => {
    persist();
    const [main, ...rest] = rec.specs;
    push({ type: 'builder', preset: presetFrom(main), companion: rest[0] ? presetFrom(rest[0]) : null });
  };

  const saveNow = () => {
    persist();
    const made = rec.specs.map((spec, i) => generatePlan({
      ...presetFrom(spec),
      bodyweight: Number(pr.bodyweight) || undefined,
      unit: pr.unit,
      excluded: state.excluded,
      favorites: state.favorites,
      startDate: toISODate(new Date()),
      color: PLAN_COLORS[(state.plans.length + i) % PLAN_COLORS.length],
    }, exercises).plan);
    made.forEach((p) => actions.addPlan(p));
    replaceTop({ type: 'plan', id: made[0].id, fresh: true });
  };

  const noted = [
    ...parsed.goals.map((id) => GOALS.find((g) => g.id === id)?.label),
    ...parsed.limitations.map((id) => LIMITATIONS.find((l) => l.id === id)?.label),
    ...parsed.equipment.filter((id) => id !== 'bodyweight').map((id) => EQUIPMENT.find((e) => e.id === id)?.label || id),
    ...parsed.areas.map((id) => areaLabel(id)),
    parsed.daysPerWeek ? `${parsed.daysPerWeek} days / week` : null,
    parsed.sessionMinutes ? `${parsed.sessionMinutes} min` : null,
    parsed.weeks ? `${parsed.weeks} weeks` : parsed.weeksFromMonth ? `about ${parsed.weeksFromMonth} weeks until ${parsed.eventMonthName}` : null,
  ].filter(Boolean);

  if (step === 'plan') {
    return (
      <Sheet title="A plan that fits" subtitle="You can still change every detail" onClose={() => setStep('ask')}>
        <div className="pad builder">
          <div className="notice">
            <b>Why it looks like this</b>
            <ul className="why-list">{rec.why.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
          {rec.specs.map((spec, i) => (
            <div key={i} className="card">
              <h3 className="card-title">{i === 0 ? 'Main plan' : 'Also on your week'}</h3>
              <p>{specLine(spec)}</p>
            </div>
          ))}
          <p className="muted small">Nothing is saved until you say so. Open the builder to change areas, days, or equipment, or save this setup as-is.</p>
          <button className="btn primary block lg" onClick={openBuilder}>Tweak in the builder</button>
          <button className="btn ghost block" onClick={saveNow}>Save {rec.specs.length > 1 ? 'these plans' : 'this plan'}</button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Help me choose" subtitle="A few answers, then a program you can edit" onClose={pop} actions={<button className="btn small ghost" onClick={() => replaceTop({ type: 'builder' })}>Skip</button>}>
      <div className="pad builder">
        <Field label="What are you working toward?" hint="Pick any that fit. You can change them later in Me.">
          <div className="chips">
            {GOALS.map((g) => <Chip key={g.id} active={form.goals.includes(g.id)} onClick={() => toggleIn('goals', 'goals', g.id)} title={g.blurb}>{g.label}</Chip>)}
          </div>
        </Field>

        <Field label="In your own words" hint="Injuries, equipment, body parts, days, or a date you're training for. We'll fill the choices below — nothing is hidden.">
          <textarea rows={4} value={notes} placeholder="e.g. bad knees, dumbbells at home, glutes 3x a week, wedding in 8 weeks" onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {noted.length > 0 && (
          <div className="notice">
            <b>Filled in from your note.</b> Uncheck anything that's wrong.
            <p className="muted">{noted.join(' · ')}</p>
          </div>
        )}

        <Field label="Experience">
          <div className="seg">
            {EXPERIENCE.map((x) => <button type="button" key={x.id} className={form.experience === x.id ? 'on' : ''} onClick={() => setForm((f) => ({ ...f, experience: x.id }))}>{x.label}</button>)}
          </div>
        </Field>

        <Field label="Days you can train" hint="You'll pick the exact weekdays in the builder.">
          <Stepper value={form.daysPerWeek} min={1} max={6} onChange={(n) => lock('days', { daysPerWeek: Number(n) || 1 })} suffix="x / week" label="days per week" />
        </Field>

        <Field label="Time per session">
          <div className="chips">
            {MINUTES.map((m) => <Chip key={m} active={form.sessionMinutes === m} onClick={() => lock('minutes', { sessionMinutes: m })}>{m} min</Chip>)}
          </div>
        </Field>

        <Field label="How long is the block?">
          <div className="chips">
            {[6, 8, 12].map((w) => <Chip key={w} active={form.weeks === w} onClick={() => lock('weeks', { weeks: w })}>{w} weeks</Chip>)}
            {![6, 8, 12].includes(form.weeks) && <Chip active onClick={() => lock('weeks', { weeks: form.weeks })}>{form.weeks} weeks</Chip>}
          </div>
        </Field>

        <Field label="Equipment" hint="Bodyweight is always available.">
          <div className="chips">
            {EQUIPMENT.map((e) => (
              <Chip key={e.id} active={e.always || form.equipment.includes(e.id)} onClick={() => !e.always && toggleIn('equipment', 'equipment', e.id)}>{e.label}</Chip>
            ))}
          </div>
        </Field>

        <Field label="Anywhere you want extra focus?" hint="Optional. One area makes a single plan. Two can become a superset, or separate days if both are big sessions.">
          <div className="chips">
            {AREAS.map((a) => <Chip key={a.id} small active={form.focusAreas.includes(a.id)} onClick={() => toggleIn('focus', 'focusAreas', a.id)}>{a.label}</Chip>)}
          </div>
        </Field>

        <Field label="Limitations" hint="Checked ones are skipped when the plan is built. This is general guidance, not medical advice.">
          {LIMITATIONS.map((l) => (
            <Toggle key={l.id} checked={form.limitations.includes(l.id)} onChange={() => toggleIn('limitations', 'limitations', l.id)} label={l.label} hint={l.desc} />
          ))}
        </Field>

        <button className="btn primary block lg" onClick={() => setStep('plan')}>See a recommendation</button>
        <button className="btn ghost block" onClick={() => replaceTop({ type: 'builder' })}><Icon name="edit" size={16} /> Skip — I'll build it myself</button>
      </div>
    </Sheet>
  );
}
