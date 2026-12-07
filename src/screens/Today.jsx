import React, { useMemo, useState } from 'react';
import { useApp, Empty, Icon } from '../components/ui.jsx';
import { weekSchedule } from '../lib/schedule.js';
import { isSupersetPlan, supersetGroups, supersetHeading } from '../lib/plans.js';
import { DAY_LETTER, toISODate, parseISODate } from '../lib/util.js';
import { samplePlans } from '../lib/sample.js';

export default function Today() {
  const { state, exMap, actions, push, exercises } = useApp();
  const todayISO = toISODate(new Date());
  const [selected, setSelected] = useState(todayISO);
  const [offset, setOffset] = useState(0);
  const anchor = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + offset * 7); return d; }, [offset]);
  const unit = state.profile.unit;
  const week = useMemo(() => weekSchedule(state.plans, anchor, unit), [state.plans, anchor, unit]);
  const day = week.find((d) => d.date === selected) || week.find((d) => d.date === todayISO) || week[0];
  const selDate = parseISODate(day.date);
  const activePlans = state.plans.filter((p) => p.active);

  const loggedFor = (planId, sessionId, date) => state.logs.filter((l) => l.planId === planId && l.sessionId === sessionId && l.date === date);

  const weekDone = activePlans.map((p) => {
    const planned = week.filter((d) => d.due.some((x) => x.plan.id === p.id));
    const done = planned.filter((d) => d.due.some((x) => x.plan.id === p.id && loggedFor(p.id, x.session.id, d.date).length));
    return { p, planned: planned.length, done: done.length };
  });

  return (
    <div className="today">
      <header className="hero-bar">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
          <h1 className="brand"><span className="logo" aria-hidden>↻</span>Weight List</h1>
        </div>
        <button className="btn small ghost-light" onClick={() => push({ type: 'guide' })}><Icon name="plus" size={16} /> Plan</button>
      </header>

      <div className="weekstrip-wrap">
        <div className="weeknav">
          <button className="icon-btn light" onClick={() => setOffset(offset - 1)} aria-label="Previous week"><Icon name="back" /></button>
          <span>{offset === 0 ? 'This week' : offset === 1 ? 'Next week' : offset === -1 ? 'Last week' : `Week of ${parseISODate(week[0].date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}</span>
          <button className="icon-btn light flip" onClick={() => setOffset(offset + 1)} aria-label="Next week"><Icon name="back" /></button>
        </div>
        <div className="weekstrip">
          {week.map((d) => {
            const dt = parseISODate(d.date);
            return (
              <button key={d.date} className={`daycell${d.date === day.date ? ' sel' : ''}${d.date === todayISO ? ' today' : ''}`} onClick={() => setSelected(d.date)}>
                <span className="dl">{DAY_LETTER[d.dow]}</span>
                <span className="dn">{dt.getDate()}</span>
                <span className="dots">
                  {d.due.map((x) => {
                    const done = loggedFor(x.plan.id, x.session.id, d.date).length > 0;
                    return <i key={x.plan.id} style={{ background: done ? x.plan.color : 'transparent', borderColor: x.plan.color }} />;
                  })}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pad">
        {!state.plans.length ? (
          <Empty
            title="No plans yet"
            action={
              <div className="stack">
                <button className="btn primary" onClick={() => push({ type: 'guide' })}>Help me choose a plan</button>
                <button className="btn ghost" onClick={() => push({ type: 'builder' })}>Build it myself</button>
                <button className="btn ghost" onClick={() => samplePlans(state.profile, exercises).forEach(actions.addPlan)}>Load sample plans (demo)</button>
              </div>
            }
          >
            Pick a target area, how often you train, how long, and what equipment you have. Weight List builds a progressive plan you can edit. Run several plans side by side, like glutes 3x, abs 2x and cardio 1x a week.
          </Empty>
        ) : (
          <>
            <h2 className="day-title">
              {day.date === todayISO ? 'Today' : selDate.toLocaleDateString(undefined, { weekday: 'long' })}
              <small>{selDate.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</small>
            </h2>
            {!day.due.length && (
              <div className="rest-card">
                <b>Rest day</b>
                <span>Nothing scheduled from your active plans. Walk, stretch, recover.</span>
              </div>
            )}
            {day.due.map((x) => {
              const logs = loggedFor(x.plan.id, x.session.id, day.date);
              const doneItems = new Set(logs.map((l) => l.itemId));
              const deload = x.targets[0]?.deload;
              return (
                <article key={x.plan.id} className="due-card" style={{ '--c': x.plan.color }}>
                  <div className="due-head" onClick={() => push({ type: 'plan', id: x.plan.id })}>
                    <div>
                      <h3>{x.plan.name}</h3>
                      <p>
                        Week {x.week} of {x.plan.weeks} · {x.session.label} — {x.session.focus}
                        {deload && <span className="badge deload">Deload</span>}
                      </p>
                    </div>
                    <span className="progress-pill">{doneItems.size}/{x.session.items.length}</span>
                  </div>
                  <ul className="due-list">
                    {x.session.items.map((it, i) => {
                      const ex = exMap[it.exId];
                      const groups = isSupersetPlan(x.plan) ? supersetGroups(x.session.items) : null;
                      const gi = groups ? groups.findIndex((g) => g.pair === it.pair) : -1;
                      const group = gi >= 0 ? groups[gi] : null;
                      const showHead = group && group.items[0]?.id === it.id;
                      const tag = group ? `${it.side || 'A'}${gi + 1}` : String(i + 1);
                      return (
                        <li key={it.id} className={`${doneItems.has(it.id) ? 'done' : ''}${showHead ? ' ss-start' : ''}`}>
                          {showHead && <span className="ss-label">{supersetHeading(group, gi)}</span>}
                          <span className="tick">{doneItems.has(it.id) ? <Icon name="check" size={14} /> : tag}</span>
                          <span className="nm">{ex?.name || 'Unknown exercise'}</span>
                          <span className="tg">{x.targets[i].summary.replace(' · deload', '')}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <button className="btn primary block" onClick={() => push({ type: 'log', planId: x.plan.id, sessionId: x.session.id, date: day.date, week: x.week })}>
                    {logs.length ? 'Continue logging' : day.date > todayISO ? 'Preview session' : 'Start & log workout'}
                  </button>
                </article>
              );
            })}

            {weekDone.length > 0 && (
              <section className="section">
                <div className="section-head"><h3>This week across plans</h3></div>
                <div className="week-summary">
                  {weekDone.map(({ p, planned, done }) => (
                    <div key={p.id} className="ws-row" onClick={() => push({ type: 'plan', id: p.id })}>
                      <i style={{ background: p.color }} />
                      <span>{p.name}</span>
                      <b>{done}/{planned}</b>
                      <div className="bar"><div style={{ width: `${planned ? (done / planned) * 100 : 0}%`, background: p.color }} /></div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
