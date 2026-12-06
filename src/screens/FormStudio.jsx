import React, { useEffect, useRef, useState } from 'react';
import { useApp, Sheet, Section, Icon, Toggle } from '../components/ui.jsx';
import { putMedia, getMedia, deleteMedia } from '../lib/media.js';
import { uid } from '../lib/util.js';
import { MOVES } from '../lib/poseMath.js';
import { analyzeVideo, SKELETON } from '../lib/pose.js';

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const t of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']) if (MediaRecorder.isTypeSupported?.(t)) return t;
  return '';
}

function Recorder({ onSaved, compact }) {
  const videoRef = useRef();
  const streamRef = useRef();
  const recRef = useRef();
  const chunks = useRef([]);
  const [facing, setFacing] = useState('environment');
  const [live, setLive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState('');
  const fileRef = useRef();

  const stopStream = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setLive(false); };
  useEffect(() => stopStream, []);
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  const start = async (face = facing) => {
    setErr('');
    stopStream();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = s;
      videoRef.current.srcObject = s;
      await videoRef.current.play().catch(() => {});
      setLive(true);
    } catch (e) {
      setErr('Camera unavailable here (' + (e.name || e.message) + '). Use “Record with phone camera / upload” below instead.');
    }
  };
  const rec = () => {
    const mime = pickMime();
    if (mime === null) { setErr('This browser can’t record in-app. Use the upload button.'); return; }
    chunks.current = [];
    const r = new MediaRecorder(streamRef.current, mime ? { mimeType: mime } : undefined);
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = async () => {
      const blob = new Blob(chunks.current, { type: r.mimeType || 'video/webm' });
      await onSaved(blob);
      stopStream();
    };
    r.start(250);
    recRef.current = r;
    setSecs(0);
    setRecording(true);
  };
  const stop = () => { recRef.current?.stop(); setRecording(false); };

  return (
    <div className="recorder">
      <div className={`cam${live ? ' live' : ''}${compact ? ' compact' : ''}`}>
        <video ref={videoRef} muted playsInline />
        {!live && (
          <div className="cam-ph">
            <Icon name="camera" size={34} />
            <p>Prop your phone 2–3 m away so your whole body is in frame. Side view works best for depth and hinge checks.</p>
          </div>
        )}
        {recording && <span className="rec-dot">● REC {secs}s</span>}
      </div>
      <div className="row gap wrap">
        {!live && <button className="btn primary" onClick={() => start()}><Icon name="camera" size={16} /> Open camera</button>}
        {live && !recording && <button className="btn rec" onClick={rec}>● Record</button>}
        {recording && <button className="btn rec on" onClick={stop}>■ Stop & save</button>}
        {live && !recording && (
          <button className="btn ghost" onClick={() => { const f = facing === 'environment' ? 'user' : 'environment'; setFacing(f); start(f); }}>Flip</button>
        )}
        {live && !recording && <button className="btn ghost" onClick={stopStream}>Close</button>}
      </div>
      <button className="linkish" onClick={() => fileRef.current.click()}><Icon name="video" size={16} /> Record with phone camera / upload a clip</button>
      <input ref={fileRef} type="file" accept="video/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await onSaved(f); }} />
      {err && <p className="notice warn">{err}</p>}
    </div>
  );
}

function drawSkeleton(ctx, pose, sx, sy) {
  const pts = Object.fromEntries(pose.keypoints.map((k) => [k.name, k]));
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#7cf2c4';
  for (const [a, b] of SKELETON) {
    const p = pts[a], q = pts[b];
    if (!p || !q || (p.score ?? 1) < 0.3 || (q.score ?? 1) < 0.3) continue;
    ctx.beginPath(); ctx.moveTo(p.x * sx, p.y * sy); ctx.lineTo(q.x * sx, q.y * sy); ctx.stroke();
  }
  ctx.fillStyle = '#ff5c7a';
  for (const k of pose.keypoints) {
    if ((k.score ?? 1) < 0.3 || /eye|ear|nose/.test(k.name)) continue;
    ctx.beginPath(); ctx.arc(k.x * sx, k.y * sy, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function Player({ fv, ex, onUpdate }) {
  const { state, actions } = useApp();
  const vref = useRef();
  const canvasRef = useRef();
  const [url, setUrl] = useState(null);
  const [blob, setBlob] = useState(null);
  const [rate, setRate] = useState(1);
  const [move, setMove] = useState(fv.pose?.move || ex.pose || 'squat');
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let u;
    getMedia(fv.mediaId).then((rec) => {
      if (!rec) { setMissing(true); return; }
      setBlob(rec.blob);
      u = URL.createObjectURL(rec.blob);
      setUrl(u);
    });
    return () => u && URL.revokeObjectURL(u);
  }, [fv.mediaId]);
  useEffect(() => { if (vref.current) vref.current.playbackRate = rate; }, [rate, url]);

  const step = (d) => { const v = vref.current; v.pause(); v.currentTime = Math.max(0, v.currentTime + d); };
  const checks = fv.checks || {};
  const toggle = (k) => onUpdate((f) => ({ checks: { ...(f.checks || {}), [k]: !(f.checks || {})[k] } }));

  const showKeyFrame = (res = fv.pose) => {
    const v = vref.current;
    if (!res?.keyFrame || !v) return;
    v.pause();
    const draw = () => {
      const c = canvasRef.current;
      if (!c) return;
      c.width = v.videoWidth; c.height = v.videoHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(v, 0, 0);
      drawSkeleton(ctx, res.keyFrame.pose, v.videoWidth / (res.videoSize?.w || v.videoWidth), v.videoHeight / (res.videoSize?.h || v.videoHeight));
    };
    v.addEventListener('seeked', draw, { once: true });
    v.currentTime = res.keyFrame.t;
  };

  const analyze = async () => {
    setStatus('Starting…'); setProgress(0);
    try {
      const res = await analyzeVideo(blob, move, { onStatus: setStatus, onProgress: setProgress });
      const slim = { ...res, keyFrame: res.keyFrame && { ...res.keyFrame, pose: { keypoints: res.keyFrame.pose.keypoints.map(({ name, x, y, score }) => ({ name, x, y, score })) } } };
      onUpdate({ pose: slim });
      setStatus('');
      setTimeout(() => showKeyFrame(slim), 50);
    } catch (e) {
      setStatus('Pose analysis failed: ' + e.message + '. The rest of the app works without it.');
    }
  };

  if (missing) return <p className="notice warn">Video file not found on this device.</p>;
  return (
    <div className="player">
      {url ? <video ref={vref} src={url} controls playsInline loop className="pv" onLoadedMetadata={() => fv.pose && showKeyFrame()} /> : <div className="media-ph">Loading video…</div>}
      <div className="row gap wrap speed">
        {[0.25, 0.5, 1].map((r) => <button key={r} className={`chip small${rate === r ? ' active' : ''}`} onClick={() => setRate(r)}>{r}x</button>)}
        <button className="chip small" onClick={() => step(-1 / 30)}>◀ frame</button>
        <button className="chip small" onClick={() => step(1 / 30)}>frame ▶</button>
      </div>

      <Section title="Form checklist">
        <p className="muted small">Watch at 0.25x. Tick each cue you nailed and flag any mistake you spot.</p>
        <ul className="checklist">
          {ex.cues.map((c, i) => (
            <li key={'c' + i} className={checks['c' + i] ? 'on' : ''} onClick={() => toggle('c' + i)}>
              <span className="box">{checks['c' + i] && <Icon name="check" size={14} />}</span>{c}
            </li>
          ))}
        </ul>
        <p className="muted small strong">Common mistakes: tap if you spotted one</p>
        <ul className="checklist mistakes">
          {ex.mistakes.map((c, i) => (
            <li key={'m' + i} className={checks['m' + i] ? 'on' : ''} onClick={() => toggle('m' + i)}>
              <span className="box">{checks['m' + i] && '!'}</span>{c}
            </li>
          ))}
        </ul>
        <textarea rows={3} placeholder="Notes to self: what to fix next time" value={fv.notes || ''} onChange={(e) => onUpdate({ notes: e.target.value })} />
        <ScoreLine ex={ex} checks={checks} />
      </Section>

      <Section title={<>Pose check <span className="badge beta">beta</span></>}>
        <Toggle
          checked={state.profile.poseBeta}
          onChange={(v) => actions.setProfile({ poseBeta: v })}
          label="On-device pose analysis (experimental)"
          hint="Downloads a free open-source model (MoveNet, about 5 MB) the first time. Your video never leaves your phone."
        />
        {state.profile.poseBeta && (
          <>
            <label className="field">
              <span className="field-label">Movement to check</span>
              <select value={move} onChange={(e) => setMove(e.target.value)}>
                {Object.entries(MOVES).map(([k, m]) => <option key={k} value={k}>{m.label}: {m.view}</option>)}
              </select>
            </label>
            {!ex.pose && <p className="muted small">This exercise has no default pose check. Pick the closest movement.</p>}
            <button className="btn primary block" onClick={analyze} disabled={!blob || (status && !status.startsWith('Pose analysis failed'))}>
              {fv.pose ? 'Re-analyze' : 'Analyze this video'}
            </button>
            {status && (
              <div className="analyzing">
                <small>{status}</small>
                {progress > 0 && <div className="bar"><div style={{ width: `${progress * 100}%` }} /></div>}
              </div>
            )}
            {fv.pose && <PoseResult res={fv.pose} canvasRef={canvasRef} onShow={() => showKeyFrame()} />}
            <p className="muted small">Pose feedback is approximate. It uses 2D keypoints from one camera angle and can’t see spine rounding, bar path or weight distribution. Use it as a second opinion next to the checklist, not as a coach or medical advice.</p>
          </>
        )}
      </Section>
    </div>
  );
}

function ScoreLine({ ex, checks }) {
  const hit = ex.cues.filter((_, i) => checks['c' + i]).length;
  const miss = ex.mistakes.filter((_, i) => checks['m' + i]).length;
  if (!hit && !miss) return null;
  return <p className="scoreline"><b>{hit}/{ex.cues.length}</b> cues nailed · <b>{miss}</b> mistake{miss === 1 ? '' : 's'} flagged</p>;
}

function PoseResult({ res, canvasRef, onShow }) {
  return (
    <div className="pose-result">
      <div className="row between">
        <b>{MOVES[res.move]?.label}</b>
        <span className="muted small">{res.reps} rep{res.reps === 1 ? '' : 's'} detected · {res.framesUsed} frames</span>
      </div>
      {res.keyFrame && (
        <>
          <canvas ref={canvasRef} className="keyframe" />
          <button className="linkish" onClick={onShow}>Show {res.keyFrame.label.toLowerCase()} with skeleton</button>
        </>
      )}
      {Object.keys(res.metrics).length > 0 && (
        <table className="hist">
          <tbody>{Object.entries(res.metrics).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody>
        </table>
      )}
      <ul className="fb-list">
        {res.feedback.map((f, i) => <li key={i} className={`fb-${f.level}`}>{f.text}</li>)}
      </ul>
    </div>
  );
}

export default function FormStudio({ exId, videoId, planId, date }) {
  const { state, exMap, actions, pop } = useApp();
  const ex = exMap[exId];
  const videos = state.formVideos.filter((f) => f.exId === exId);
  const [sel, setSel] = useState(videoId || videos[0]?.id || null);
  if (!ex) return <Sheet title="Exercise not found" onClose={pop} />;
  const current = videos.find((v) => v.id === sel);

  const onSaved = async (blob) => {
    const mediaId = uid('m');
    await putMedia({ id: mediaId, blob, type: blob.type, kind: 'form', exId, createdAt: Date.now() });
    const id = uid('fv');
    actions.addFormVideo({ id, exId, mediaId, date: Date.now(), planId: planId || null, sessionDate: date || null, notes: '', checks: {} });
    setSel(id);
  };
  const del = async (fv) => {
    await deleteMedia(fv.mediaId).catch(() => {});
    actions.deleteFormVideo(fv.id);
    setSel(videos.find((v) => v.id !== fv.id)?.id || null);
  };

  return (
    <Sheet title="Form check" subtitle={ex.name} onClose={pop}>
      <div className="pad">
        <Recorder onSaved={onSaved} compact={videos.length > 0} />
        {videos.length > 0 && (
          <div className="chips scroll vids">
            {videos.map((v, i) => (
              <button key={v.id} className={`chip small${v.id === sel ? ' active' : ''}`} onClick={() => setSel(v.id)}>
                #{videos.length - i} · {new Date(v.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}{v.pose ? ' · ✓' : ''}
              </button>
            ))}
          </div>
        )}
        {current ? (
          <>
            <Player key={current.id} fv={current} ex={ex} onUpdate={(patch) => actions.updateFormVideo(current.id, patch)} />
            <button className="linkish danger-text" onClick={() => del(current)}><Icon name="trash" size={14} /> Delete this video</button>
          </>
        ) : (
          <Section title="Form checklist">
            <ul className="cue-list">
              {ex.cues.map((c) => <li key={c} className="cue"><Icon name="check" size={14} /> {c}</li>)}
              {ex.mistakes.map((c) => <li key={c} className="mistake"><Icon name="ban" size={14} /> Avoid: {c}</li>)}
            </ul>
            <p className="muted small">Record a set to review it in slow motion and tick off this checklist.</p>
          </Section>
        )}
      </div>
    </Sheet>
  );
}
