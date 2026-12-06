import React from 'react';
import { useApp, Sheet, Section, StressBadges, DIFF_LABEL, Icon } from '../components/ui.jsx';
import References from '../components/References.jsx';
import { evaluateExercise } from '../lib/limitations.js';
import { EQUIPMENT, GLUTE_CATEGORY_LABEL } from '../data/exercises.js';
import { HistoryTable } from './Progress.jsx';
import { MOVES } from '../lib/poseMath.js';

const eqLabel = (id) => EQUIPMENT.find((e) => e.id === id)?.label || id;

export default function ExerciseDetail({ id }) {
  const { state, exMap, actions, pop, push } = useApp();
  const ex = exMap[id];
  if (!ex) return <Sheet title="Exercise not found" onClose={pop} />;
  const ev = evaluateExercise(ex, { limitations: state.profile.limitations, excluded: state.excluded });
  const fav = state.favorites.includes(ex.id);
  const excluded = state.excluded.includes(ex.id);
  const videos = state.formVideos.filter((f) => f.exId === ex.id);
  const logs = state.logs.filter((l) => l.exId === ex.id);
  return (
    <Sheet title={ex.name} subtitle={`${ex.muscles} · ${DIFF_LABEL[ex.difficulty]}`} onClose={pop}>
      <div className="pad">
        <div className="badges wrap">
          <span className="badge">{ex.equip.map((g) => g.map(eqLabel).join(' or ')).join(' + ')}</span>
          {ex.gluteCategory && <span className="badge">{GLUTE_CATEGORY_LABEL[ex.gluteCategory]}</span>}
          <StressBadges ex={ex} />
          {ex.pose && <span className="badge beta">Pose check (beta): {MOVES[ex.pose].label}</span>}
        </div>
        {!ev.allowed && (
          <div className="notice warn">
            <b>Hidden from your plans</b>
            <ul>{ev.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        )}
        {ev.allowed && ev.cautions.length > 0 && <div className="notice">⚠ {ev.cautions.join(' · ')}</div>}
        <div className="row gap">
          <button className={`btn small ${fav ? 'primary' : 'ghost'}`} onClick={() => actions.toggleFavorite(ex.id)}>
            <Icon name="star" size={16} fill={fav ? 'currentColor' : 'none'} /> {fav ? 'Favorite' : 'Add to favorites'}
          </button>
          <button className={`btn small ${excluded ? 'danger' : 'ghost'}`} onClick={() => actions.toggleExcluded(ex.id)}>
            <Icon name="ban" size={16} /> {excluded ? 'Excluded (undo)' : 'Exclude'}
          </button>
        </div>
        {!ex.builtIn && (
          <button className="linkish danger-text" onClick={() => { actions.deleteCustomExercise(ex.id); pop(); }}>Delete custom exercise</button>
        )}

        <Section title="References">
          <References ex={ex} />
        </Section>

        <Section title="Form checklist" right={<button className="btn small primary" onClick={() => push({ type: 'form', exId: ex.id })}><Icon name="video" size={16} /> Record form</button>}>
          <ul className="cue-list">
            {ex.cues.map((c) => <li key={c} className="cue"><Icon name="check" size={14} /> {c}</li>)}
            {ex.mistakes.map((c) => <li key={c} className="mistake"><Icon name="ban" size={14} /> Avoid: {c}</li>)}
          </ul>
          {videos.length > 0 && <p className="muted">{videos.length} form video(s) saved. Open Record form to review them.</p>}
        </Section>

        <Section title="History">
          {logs.length ? <HistoryTable exId={ex.id} /> : <p className="muted">No sets logged yet.</p>}
        </Section>
      </div>
    </Sheet>
  );
}
