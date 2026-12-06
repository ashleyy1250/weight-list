import React from 'react';
import { useApp, Empty, Icon } from '../components/ui.jsx';
import { planWeekOn, planEndDate } from '../lib/schedule.js';
import { DAY_SHORT, WEEK_ORDER, parseISODate } from '../lib/util.js';
import { samplePlans } from '../lib/sample.js';
import { AREAS } from '../data/exercises.js';

export default function Plans() {
  const { state, actions, push, exercises } = useApp();
  return (
    <div className="pad top">
      <div className="page-head">
        <h1>Plans</h1>
        <button className="btn primary small" onClick={() => push({ type: 'builder' })}><Icon name="plus" size={16} /> New plan</button>
      </div>
      <p className="muted">Run as many plans as you like. They merge into one schedule on Today.</p>
      {!state.plans.length && (
        <Empty title="No plans yet" action={<button className="btn ghost" onClick={() => samplePlans(state.profile, exercises).forEach(actions.addPlan)}>Load sample plans (demo)</button>}>
          Build one with the button above, or load three demo plans to explore.
        </Empty>
      )}
      <div className="plan-list">
        {state.plans.map((p) => {
          const wk = planWeekOn(p, new Date());
          const started = parseISODate(p.startDate) <= new Date();
          const pct = wk ? ((wk - 1) / p.weeks) * 100 : started ? 100 : 0;
          return (
            <article key={p.id} className={`plan-card${p.active ? '' : ' paused'}`} style={{ '--c': p.color }} onClick={() => push({ type: 'plan', id: p.id })}>
              <div className="pc-top">
                <div>
                  <h3>{p.name}</h3>
                  <p>{AREAS.find((a) => a.id === p.target)?.label} · {p.days.length}x/week · {p.weeks} weeks</p>
                </div>
                <label className="mini-toggle" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={p.active} onChange={(e) => actions.updatePlan(p.id, { active: e.target.checked })} />
                  <span>{p.active ? 'Active' : 'Paused'}</span>
                </label>
              </div>
              <div className="pc-days">
                {WEEK_ORDER.map((d) => <span key={d} className={p.days.includes(d) ? 'on' : ''}>{DAY_SHORT[d][0]}</span>)}
              </div>
              <div className="bar"><div style={{ width: `${pct}%`, background: p.color }} /></div>
              <small className="muted">
                {wk ? `Week ${wk} of ${p.weeks}` : started ? 'Finished' : `Starts ${parseISODate(p.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`} · ends {parseISODate(planEndDate(p)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                {p.sample && ' · sample'}
              </small>
            </article>
          );
        })}
      </div>
    </div>
  );
}
