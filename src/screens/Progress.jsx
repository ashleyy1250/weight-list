import React, { useMemo, useState } from 'react';
import { useApp, Empty } from '../components/ui.jsx';
import { e1rm } from '../lib/generator.js';
import { mondayOf, parseISODate, toISODate } from '../lib/util.js';

/** Per-log metric: e1RM for weighted, else best reps/seconds/minutes/rounds. */
export function logMetric(log) {
  const sets = log.sets.filter((s) => s.done !== false);
  if (!sets.length) return null;
  const weighted = sets.some((s) => s.weight > 0 && s.reps > 0);
  if (weighted) {
    const best = sets.reduce((b, s) => (e1rm(s.weight, s.reps) > e1rm(b.weight, b.reps) ? s : b), sets[0]);
    return { kind: 'e1rm', value: Math.round(e1rm(best.weight, best.reps)), top: `${best.weight}×${best.reps}`, volume: sets.reduce((a, s) => a + s.weight * s.reps, 0) };
  }
  for (const k of ['minutes', 'rounds', 'seconds', 'reps']) {
    const v = Math.max(...sets.map((s) => Number(s[k]) || 0));
    if (v) return { kind: k, value: v, top: `${v} ${k === 'seconds' ? 's' : k}`, volume: sets.reduce((a, s) => a + (Number(s[k]) || 0), 0) };
  }
  return null;
}

const KIND_LABEL = { e1rm: 'Estimated 1RM', reps: 'Best reps', seconds: 'Longest hold (s)', minutes: 'Minutes', rounds: 'Rounds' };

export function LineChart({ points, color = '#6d4aff', unit = '' }) {
  if (points.length < 2) return <p className="muted small">Log this exercise twice to see a trend line.</p>;
  const W = 340, H = 150, P = 28;
  const ys = points.map((p) => p.y);
  const min = Math.min(...ys), max = Math.max(...ys);
  const span = max - min || 1;
  const x = (i) => P + (i * (W - P * 1.5)) / (points.length - 1);
  const y = (v) => H - P - ((v - min) / span) * (H - P * 2);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="progress chart">
      <line x1={P} x2={W - P / 2} y1={H - P} y2={H - P} className="axis" />
      <text x={4} y={y(max) + 4} className="lbl">{max}</text>
      <text x={4} y={y(min) + 4} className="lbl">{min}</text>
      <path d={`${d} L${x(points.length - 1)},${H - P} L${x(0)},${H - P} Z`} fill={color} opacity="0.12" />
      <path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.y)} r="4" fill="#fff" stroke={color} strokeWidth="2.5" />
          {(i === 0 || i === points.length - 1 || points.length < 7) && <text x={x(i)} y={H - 8} textAnchor="middle" className="lbl">{p.label}</text>}
        </g>
      ))}
      <text x={W - P / 2} y={14} textAnchor="end" className="lbl">{unit}</text>
    </svg>
  );
}

export function HistoryTable({ exId }) {
  const { state } = useApp();
  const unit = state.profile.unit;
  const logs = state.logs.filter((l) => l.exId === exId).sort((a, b) => (a.date < b.date ? -1 : 1));
  const pts = logs.map((l) => ({ l, m: logMetric(l) })).filter((x) => x.m);
  if (!pts.length) return <p className="muted">No completed sets yet.</p>;
  const kind = pts[pts.length - 1].m.kind;
  return (
    <>
      <p className="muted small">{KIND_LABEL[kind]}{kind === 'e1rm' ? ' (Epley: weight × (1 + reps/30)). An estimate, not a test.' : ''}</p>
      <LineChart points={pts.filter((p) => p.m.kind === kind).map((p) => ({ y: p.m.value, label: parseISODate(p.l.date).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) }))} unit={kind === 'e1rm' ? unit : ''} />
      <table className="hist">
        <thead><tr><th>Date</th><th>Sets</th><th>Top</th>{kind === 'e1rm' && <th>e1RM</th>}</tr></thead>
        <tbody>
          {[...pts].reverse().map(({ l, m }) => (
            <tr key={l.id}>
              <td>{parseISODate(l.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td>
              <td>{l.sets.filter((s) => s.done !== false).length}</td>
              <td>{m.top}{m.kind === 'e1rm' ? ` ${unit}` : ''}</td>
              {kind === 'e1rm' && <td>{m.kind === 'e1rm' ? m.value : '–'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export default function Progress() {
  const { state, exMap, push } = useApp();
  const byEx = useMemo(() => {
    const m = {};
    for (const l of state.logs) (m[l.exId] ||= []).push(l);
    return Object.entries(m).sort((a, b) => b[1].length - a[1].length);
  }, [state.logs]);
  const [sel, setSel] = useState(null);
  const current = sel || byEx[0]?.[0];
  const thisWeek = toISODate(mondayOf(new Date()));
  const sessionsKey = (l) => `${l.date}|${l.planId}|${l.sessionId}`;
  const sessions = new Set(state.logs.map(sessionsKey));
  const weekSessions = new Set(state.logs.filter((l) => l.date >= thisWeek).map(sessionsKey));
  const totalSets = state.logs.reduce((a, l) => a + l.sets.filter((s) => s.done !== false).length, 0);

  return (
    <div className="pad top">
      <div className="page-head"><h1>Progress</h1></div>
      <div className="stats">
        <div><b>{weekSessions.size}</b><span>sessions this week</span></div>
        <div><b>{sessions.size}</b><span>sessions logged</span></div>
        <div><b>{totalSets}</b><span>sets completed</span></div>
      </div>
      {!byEx.length ? (
        <Empty title="Nothing logged yet">Start a session from Today and tick off your sets. Charts show up here after that.</Empty>
      ) : (
        <>
          <select className="full" value={current} onChange={(e) => setSel(e.target.value)} aria-label="Exercise">
            {byEx.map(([id, logs]) => <option key={id} value={id}>{exMap[id]?.name || id} ({logs.length})</option>)}
          </select>
          <div className="card">
            <h4 className="card-title" onClick={() => push({ type: 'exercise', id: current })}>{exMap[current]?.name}</h4>
            <HistoryTable exId={current} />
          </div>
        </>
      )}
      {state.formVideos.length > 0 && (
        <div className="card">
          <h4 className="card-title">Form videos</h4>
          <ul className="pick-list">
            {state.formVideos.slice(0, 10).map((f) => (
              <li key={f.id} onClick={() => push({ type: 'form', exId: f.exId, videoId: f.id })}>
                <div><b>{exMap[f.exId]?.name}</b><small>{new Date(f.date).toLocaleString()}{f.pose ? ' · analyzed' : ''}</small></div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
