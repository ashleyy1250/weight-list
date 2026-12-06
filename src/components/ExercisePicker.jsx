import React, { useMemo, useState } from 'react';
import { useApp, Sheet, Icon, StressBadges } from './ui.jsx';
import { evaluateExercise } from '../lib/limitations.js';
import { hasEquipment, missingEquipment } from '../lib/equipment.js';

/** Full-screen picker used for swap & add. `preferred` = ordered list of suggested exercises. */
export default function ExercisePicker({ title, preferred = [], equipment, onPick, onClose }) {
  const { state, exercises } = useApp();
  const [q, setQ] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const opts = { limitations: state.profile.limitations, excluded: state.excluded };
  const rows = useMemo(() => {
    const ordered = [...preferred, ...exercises.filter((e) => !preferred.some((p) => p.id === e.id))];
    return ordered
      .filter((e) => !q || e.name.toLowerCase().includes(q.toLowerCase()) || e.muscles.toLowerCase().includes(q.toLowerCase()))
      .map((e) => {
        const ev = evaluateExercise(e, opts);
        const miss = equipment ? missingEquipment(e, equipment) : [];
        return { e, ev, miss, ok: ev.allowed && (!equipment || hasEquipment(e, equipment)), suggested: preferred.some((p) => p.id === e.id) };
      });
  }, [q, preferred, exercises, state.profile.limitations, state.excluded, equipment]);
  const ok = rows.filter((r) => r.ok);
  const hidden = rows.filter((r) => !r.ok);
  return (
    <div className="overlay" style={{ zIndex: 90 }}>
      <Sheet title={title} onClose={onClose}>
        <div className="pad">
          <input className="search" placeholder="Search exercises or muscles" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="pick-list">
            {ok.slice(0, 80).map(({ e, ev, suggested }) => (
              <li key={e.id} onClick={() => onPick(e)}>
                <div>
                  <b>{e.name}{suggested && <span className="badge good">Suggested</span>}</b>
                  <small>{e.muscles}</small>
                  {ev.cautions.length > 0 && <small className="caution">⚠ {ev.cautions[0]}</small>}
                </div>
                <Icon name="plus" />
              </li>
            ))}
          </ul>
          {hidden.length > 0 && (
            <>
              <button className="linkish" onClick={() => setShowHidden(!showHidden)}>
                <Icon name="ban" size={16} /> {hidden.length} hidden by limitations, exclusions or equipment — {showHidden ? 'hide' : 'show why'}
              </button>
              {showHidden && (
                <ul className="reject-list">
                  {hidden.map(({ e, ev, miss }) => (
                    <li key={e.id}>
                      <b>{e.name}</b>
                      <span>{[...ev.reasons, ...(miss.length ? [`Needs ${miss.join(', ')}`] : [])].join(' · ')}</span>
                      <button className="btn tiny ghost" onClick={() => onPick(e)}>Use anyway</button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </Sheet>
    </div>
  );
}
