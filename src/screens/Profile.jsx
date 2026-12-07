import React, { useEffect, useRef, useState } from 'react';
import { useApp, Field, Toggle, Section, Chip } from '../components/ui.jsx';
import { LIMITATIONS, suggestFromText, LIMITATION_MAP } from '../lib/limitations.js';
import { EXPERIENCE } from '../lib/generator.js';
import { GOALS } from '../lib/goals.js';
import { EQUIPMENT } from '../data/exercises.js';
import { estimateStorage } from '../lib/media.js';
import { samplePlans } from '../lib/sample.js';

export default function Profile() {
  const { state, actions, exercises, push } = useApp();
  const pr = state.profile;
  const [storage, setStorage] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef();
  useEffect(() => { estimateStorage().then(setStorage); }, []);
  const toggleLim = (id) => actions.setProfile({ limitations: pr.limitations.includes(id) ? pr.limitations.filter((x) => x !== id) : [...pr.limitations, id] });
  const hints = suggestFromText(pr.limitationNotes).filter((id) => !pr.limitations.includes(id));
  const toggleEq = (id) => actions.setProfile({ equipment: pr.equipment.includes(id) ? pr.equipment.filter((x) => x !== id) : [...pr.equipment, id] });

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ app: 'Weight List', version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `weight-list-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setMsg('Backup downloaded. Photos and videos aren’t included; they stay on this device.');
  };
  const importData = async (file) => {
    try {
      const j = JSON.parse(await file.text());
      if (!j.data?.plans) throw new Error('Not a Weight List backup');
      actions.replaceAll(j.data);
      setMsg('Backup restored.');
    } catch (e) { setMsg('Import failed: ' + e.message); }
  };

  return (
    <div className="pad top">
      <div className="page-head"><h1>Me</h1></div>

      <Section title="Training profile">
        <Field label="Experience">
          <div className="seg">{EXPERIENCE.map((x) => <button key={x.id} className={pr.experience === x.id ? 'on' : ''} onClick={() => actions.setProfile({ experience: x.id })}>{x.label}</button>)}</div>
        </Field>
        <div className="row gap">
          <Field label="Bodyweight (optional)"><input inputMode="decimal" value={pr.bodyweight} onChange={(e) => actions.setProfile({ bodyweight: e.target.value })} placeholder="e.g. 140" /></Field>
          <Field label="Units"><div className="seg">{['lb', 'kg'].map((u) => <button key={u} className={pr.unit === u ? 'on' : ''} onClick={() => actions.setProfile({ unit: u })}>{u}</button>)}</div></Field>
        </div>
        <Field label="Default equipment" hint="Pre-selected in the plan builder.">
          <div className="chips">{EQUIPMENT.map((e) => <Chip small key={e.id} active={e.always || pr.equipment.includes(e.id)} onClick={() => !e.always && toggleEq(e.id)}>{e.label}</Chip>)}</div>
        </Field>
      </Section>

      <Section title="Goals">
        <p className="muted small">These shape new plans: rep ranges, rests, and whether a day gets a conditioning finisher. Saved plans stay as they were.</p>
        <div className="chips">
          {(pr.goals || []).length
            ? pr.goals.map((id) => <span key={id} className="chip small active">{GOALS.find((g) => g.id === id)?.label || id}</span>)
            : <span className="muted">No goals yet.</span>}
        </div>
        {pr.goalNotes && <p className="muted">{pr.goalNotes}</p>}
        <button className="btn small ghost" onClick={() => push({ type: 'guide' })}>Edit goals / help me choose</button>
      </Section>

      <Section title="Limitations">
        <p className="notice">General guidance, not medical advice. These filters skip exercises tagged as stressful for a joint or situation. Always follow your doctor or physio, and stop anything that hurts.</p>
        {LIMITATIONS.map((l) => (
          <Toggle key={l.id} checked={pr.limitations.includes(l.id)} onChange={() => toggleLim(l.id)} label={l.label} hint={l.desc} />
        ))}
        <Field label="Anything else? (free text)" hint="Saved as a note. Weight List suggests matching filters but never turns them on without you.">
          <textarea rows={3} value={pr.limitationNotes} placeholder="e.g. old ACL injury on left knee; avoid deep flexion" onChange={(e) => actions.setProfile({ limitationNotes: e.target.value })} />
        </Field>
        {hints.length > 0 && (
          <div className="notice">
            Your note mentions something that matches:{' '}
            {hints.map((id) => <button key={id} className="chip small" onClick={() => toggleLim(id)}>+ {LIMITATION_MAP[id].label}</button>)}
          </div>
        )}
      </Section>

      <Section title="Form analysis">
        <Toggle checked={pr.poseBeta} onChange={(v) => actions.setProfile({ poseBeta: v })} label="On-device pose check (beta)" hint="Squat depth, knee tracking, hinge angle, hip-thrust lockout and push-up depth from your form videos. Approximate." />
      </Section>

      <Section title="Data">
        <p className="muted small">Everything is stored on this device only: plans and logs in localStorage, photos and videos in IndexedDB. No account, no cloud sync yet.
          {storage && ` Using ${(storage.usage / 1048576).toFixed(1)} MB of about ${(storage.quota / 1073741824).toFixed(1)} GB available.`}</p>
        <div className="row gap wrap">
          <button className="btn small ghost" onClick={exportData}>Export backup</button>
          <button className="btn small ghost" onClick={() => fileRef.current.click()}>Import backup</button>
          <button className="btn small ghost" onClick={() => { samplePlans(pr, exercises).forEach(actions.addPlan); setMsg('Added 3 sample plans (labeled “Sample”).'); }}>Load sample plans</button>
          {!confirmReset ? <button className="btn small danger" onClick={() => setConfirmReset(true)}>Reset all</button> : (
            <button className="btn small danger" onClick={() => { actions.reset(); setConfirmReset(false); setMsg('All plans, logs and settings cleared.'); }}>Tap again to erase everything</button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; }} />
        {msg && <p className="notice good">{msg}</p>}
      </Section>
      <p className="muted small center">Weight List prototype v0.1 · local-first</p>
    </div>
  );
}
