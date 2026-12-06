import React, { useEffect, useMemo, useState } from 'react';
import { useApp, Sheet, Icon } from '../components/ui.jsx';
import { weekTarget, suggestNext, fmtW } from '../lib/generator.js';
import { isSupersetPlan, supersetGroups, supersetHeading } from '../lib/plans.js';
import { lastLogFor } from '../lib/store.js';
import { uid, parseISODate, fmtDuration } from '../lib/util.js';

function setFields(mode) {
  if (mode === 'time') return ['weight?', 'seconds'];
  if (mode === 'cardio') return ['minutes'];
  if (mode === 'intervals') return ['rounds'];
  if (mode === 'reps') return ['weight?', 'reps'];
  return ['weight', 'reps'];
}
const LABEL = { weight: 'Weight', reps: 'Reps', seconds: 'Secs', minutes: 'Min', rounds: 'Rounds' };

function initialSets(item, sug) {
  const n = sug.sets || 1;
  return Array.from({ length: n }, () => ({
    weight: sug.weight ?? item.weight ?? '',
    reps: sug.reps ?? '',
    seconds: sug.seconds ?? '',
    minutes: sug.minutes ?? '',
    rounds: sug.rounds ?? '',
    rpe: '',
    done: false,
  }));
}

function lastSummary(last, unit) {
  if (!last) return null;
  const s = last.sets.filter((x) => x.done !== false);
  if (!s.length) return null;
  const parts = s.map((x) => (x.minutes ? `${x.minutes} min` : x.rounds ? `${x.rounds} rds` : x.seconds ? `${x.seconds}s` : (Number(x.weight) ? `${x.weight}×${x.reps}` : `${x.reps} reps`)));
  return `${parseISODate(last.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${parts.join(', ')}${s.some((x) => Number(x.weight)) && !s[0].minutes ? ` ${unit}` : ''}`;
}

export default function LogSession({ planId, sessionId, date, week }) {
  const { state, exMap, actions, pop, push } = useApp();
  const plan = state.plans.find((p) => p.id === planId);
  const session = plan?.sessions.find((s) => s.id === sessionId);
  const unit = state.profile.unit;

  const rows = useMemo(() => {
    if (!session) return [];
    return session.items.map((it) => {
      const target = weekTarget(it, plan, week, unit);
      const existing = state.logs.find((l) => l.planId === planId && l.itemId === it.id && l.date === date);
      const last = lastLogFor(state.logs, { itemId: it.id }, date) || lastLogFor(state.logs, { exId: it.exId }, date);
      const sug = suggestNext(it, target, last, unit);
      return { it, target, existing, last, sug };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, plan, week, date]);

  const [draft, setDraft] = useState(() =>
    Object.fromEntries(rows.map((r) => [r.it.id, { sets: r.existing ? r.existing.sets : initialSets(r.it, r.sug), notes: r.existing?.notes || '' }])),
  );
  const [rest, setRest] = useState(null); // {end, total}
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!rest) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [rest]);
  const remaining = rest ? Math.max(0, Math.round((rest.end - now) / 1000)) : 0;
  useEffect(() => { if (rest && remaining === 0) { navigator.vibrate?.(200); setRest(null); } }, [remaining, rest]);

  if (!plan || !session) return <Sheet title="Session not found" onClose={pop} />;
  const groups = isSupersetPlan(plan) ? supersetGroups(session.items) : null;

  const upd = (iid, fn) => setDraft((d) => ({ ...d, [iid]: fn(d[iid]) }));
  const updSet = (iid, idx, patch) => upd(iid, (x) => ({ ...x, sets: x.sets.map((s, i) => (i === idx ? { ...s, ...patch } : s)) }));

  const doneCount = rows.filter((r) => draft[r.it.id]?.sets.some((s) => s.done)).length;

  const save = () => {
    for (const r of rows) {
      const d = draft[r.it.id];
      if (!d.sets.some((s) => s.done)) {
        if (r.existing) actions.deleteLog(r.existing.id);
        continue;
      }
      actions.saveLog({
        id: r.existing?.id || uid('log'),
        date, planId, sessionId, week, itemId: r.it.id, exId: r.it.exId,
        target: r.target,
        sets: d.sets.map((s) => ({ ...s, weight: Number(s.weight) || 0, reps: Number(s.reps) || 0, seconds: Number(s.seconds) || 0, minutes: Number(s.minutes) || 0, rounds: Number(s.rounds) || 0, rpe: s.rpe ? Number(s.rpe) : null })),
        notes: d.notes,
        savedAt: Date.now(),
      });
    }
    pop();
  };

  const applyToPlan = (r) => {
    const delta = (r.sug.weight || 0) - (r.target.weight || 0);
    if (!delta) return;
    actions.updatePlan(plan.id, (p) => ({
      ...p,
      sessions: p.sessions.map((s) => ({ ...s, items: s.items.map((i) => (i.exId === r.it.exId ? { ...i, adjust: (i.adjust || 0) + delta } : i)) })),
    }));
  };

  return (
    <Sheet
      title={session.label + ' — ' + session.focus}
      subtitle={`${plan.name} · Week ${week}/${plan.weeks} · ${parseISODate(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`}
      onClose={pop}
      accent={plan.color}
      actions={<button className="btn small primary" onClick={save}>Save</button>}
    >
      <div className="pad log">
        {rows[0]?.target.deload && <p className="notice">Deload week: lighter on purpose. Stop each set with 3+ reps in reserve.</p>}
        {rows.map((r) => {
          const ex = exMap[r.it.exId];
          const d = draft[r.it.id];
          const fields = setFields(r.it.mode).filter((f) => !f.endsWith('?') || r.it.weight > 0 || r.target.weight > 0).map((f) => f.replace('?', ''));
          const ls = lastSummary(r.last, unit);
          const delta = (r.sug.weight || 0) - (r.target.weight || 0);
          const gi = groups ? groups.findIndex((g) => g.pair === r.it.pair) : -1;
          const group = gi >= 0 ? groups[gi] : null;
          const showHead = group && group.items[0]?.id === r.it.id;
          const kicker = group ? `${r.it.side || 'A'}${gi + 1}` : '';
          return (
            <article key={r.it.id} className="log-card">
              {showHead && (
                <div className="ss-log-head">
                  <h2 className="ss-label">{supersetHeading(group, gi)}</h2>
                  {group.items.length > 1 && <p className="muted small">Alternate one set of each, then rest.</p>}
                </div>
              )}
              <div className="lc-head">
                <div onClick={() => push({ type: 'exercise', id: r.it.exId })}>
                  <h3>{kicker && <span className="ss-kicker">{kicker}</span>}{ex?.name}</h3>
                  <p>Target wk {week}: <b>{r.target.summary}</b>{r.it.rest ? ` · rest ${fmtDuration(r.it.rest)}` : ''}</p>
                  {ls && <p className="muted">Last time: {ls}</p>}
                </div>
                <button className="icon-btn" onClick={() => push({ type: 'form', exId: r.it.exId, planId, date })} aria-label="Form check"><Icon name="video" /></button>
              </div>
              {r.sug.status !== 'planned' && (
                <div className={`sug sug-${r.sug.status}`}>
                  <span>{r.sug.note}</span>
                  {delta !== 0 && ['double', 'load'].includes(r.it.mode) && (
                    <button className="linkish" onClick={() => applyToPlan(r)}>Shift plan {delta > 0 ? '+' : ''}{fmtW(delta, unit)}</button>
                  )}
                </div>
              )}
              <table className="sets">
                <thead>
                  <tr><th>Set</th>{fields.map((f) => <th key={f}>{LABEL[f]}{f === 'weight' ? ` (${unit})` : ''}</th>)}<th>RPE</th><th>✓</th></tr>
                </thead>
                <tbody>
                  {d.sets.map((s, i) => (
                    <tr key={i} className={s.done ? 'done' : ''}>
                      <td className="setn">{i + 1}</td>
                      {fields.map((f) => (
                        <td key={f}><input inputMode="decimal" value={s[f]} onChange={(e) => updSet(r.it.id, i, { [f]: e.target.value })} aria-label={`${LABEL[f]} set ${i + 1}`} /></td>
                      ))}
                      <td>
                        <select value={s.rpe} onChange={(e) => updSet(r.it.id, i, { rpe: e.target.value })} aria-label={`RPE set ${i + 1}`}>
                          <option value="">–</option>
                          {[6, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => <option key={v} value={v}>{v}</option>)}
                        </select>
                      </td>
                      <td>
                        <button
                          className={`setcheck${s.done ? ' on' : ''}`}
                          onClick={() => {
                            updSet(r.it.id, i, { done: !s.done });
                            if (!s.done && r.it.rest) setRest({ end: Date.now() + r.it.rest * 1000, total: r.it.rest });
                          }}
                          aria-label={`Complete set ${i + 1}`}
                        >
                          <Icon name="check" size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="row gap">
                <button className="btn tiny ghost" onClick={() => upd(r.it.id, (x) => ({ ...x, sets: [...x.sets, { ...x.sets[x.sets.length - 1], done: false }] }))}>+ Set</button>
                {d.sets.length > 1 && <button className="btn tiny ghost" onClick={() => upd(r.it.id, (x) => ({ ...x, sets: x.sets.slice(0, -1) }))}>− Set</button>}
                <input className="notes" placeholder="Notes (how it felt, cues…)" value={d.notes} onChange={(e) => upd(r.it.id, (x) => ({ ...x, notes: e.target.value }))} />
              </div>
            </article>
          );
        })}
        <button className="btn primary block lg" onClick={save}>Save workout ({doneCount}/{rows.length} exercises)</button>
      </div>
      {rest && remaining > 0 && (
        <div className="rest-timer" onClick={() => setRest(null)}>
          Rest <b>{fmtDuration(remaining)}</b>
          <span>tap to skip</span>
        </div>
      )}
    </Sheet>
  );
}
