// Pure heuristics on 2D keypoints (MoveNet format: {name, x, y, score}).
// Approximate by design: single camera, 2D only, no spine curvature.

export const MOVES = {
  squat: { label: 'Squat pattern', view: 'Side view (or front view for knee tracking)' },
  lunge: { label: 'Lunge / split squat', view: 'Side view (front view for knee tracking)' },
  hinge: { label: 'Hip hinge (RDL, deadlift, swing)', view: 'Side view' },
  thrust: { label: 'Hip thrust / bridge', view: 'Side view' },
  pushup: { label: 'Push-up', view: 'Side view' },
};

const MIN_SCORE = 0.3;

export function angle(a, b, c) {
  const ab = [a.x - b.x, a.y - b.y];
  const cb = [c.x - b.x, c.y - b.y];
  const dot = ab[0] * cb[0] + ab[1] * cb[1];
  const m = Math.hypot(...ab) * Math.hypot(...cb);
  if (!m) return NaN;
  return (Math.acos(Math.max(-1, Math.min(1, dot / m))) * 180) / Math.PI;
}

/** Angle of segment (from lower point a to upper point b) relative to vertical, degrees. */
export function fromVertical(lower, upper) {
  return (Math.atan2(Math.abs(upper.x - lower.x), Math.abs(lower.y - upper.y)) * 180) / Math.PI;
}

function kp(pose, name) {
  const k = pose.keypoints.find((p) => p.name === name);
  return k && (k.score ?? 1) >= MIN_SCORE ? k : null;
}

function side(pose, parts) {
  const score = (s) => parts.reduce((a, p) => a + (pose.keypoints.find((k) => k.name === `${s}_${p}`)?.score ?? 0), 0);
  return score('left') >= score('right') ? 'left' : 'right';
}

function joints(pose, s) {
  const g = (p) => kp(pose, `${s}_${p}`);
  return { shoulder: g('shoulder'), elbow: g('elbow'), wrist: g('wrist'), hip: g('hip'), knee: g('knee'), ankle: g('ankle') };
}

/** Per-frame features. */
export function frameFeatures(pose) {
  const s = side(pose, ['hip', 'knee', 'ankle', 'shoulder']);
  const j = joints(pose, s);
  const L = joints(pose, 'left');
  const R = joints(pose, 'right');
  const f = { side: s };
  if (j.hip && j.knee && j.ankle) f.knee = angle(j.hip, j.knee, j.ankle);
  if (j.shoulder && j.hip && j.knee) f.hip = angle(j.shoulder, j.hip, j.knee);
  if (j.shoulder && j.hip) f.torso = fromVertical(j.hip, j.shoulder);
  if (j.shoulder && j.elbow && j.wrist) f.elbow = angle(j.shoulder, j.elbow, j.wrist);
  if (j.shoulder && j.hip && j.ankle) {
    f.bodyLine = angle(j.shoulder, j.hip, j.ankle);
    // + if hip below the shoulder–ankle line (sag), − if above (pike); image y grows downward
    const t = (j.hip.x - j.shoulder.x) / ((j.ankle.x - j.shoulder.x) || 1e-6);
    const lineY = j.shoulder.y + t * (j.ankle.y - j.shoulder.y);
    f.hipOffset = j.hip.y - lineY;
  }
  if (L.knee && R.knee && L.ankle && R.ankle && L.shoulder && R.shoulder && L.hip && R.hip) {
    const shoulderW = Math.abs(L.shoulder.x - R.shoulder.x);
    const torsoLen = Math.abs((L.hip.y + R.hip.y) / 2 - (L.shoulder.y + R.shoulder.y) / 2) || 1;
    f.frontal = shoulderW > 0.45 * torsoLen;
    const ankleW = Math.abs(L.ankle.x - R.ankle.x);
    if (ankleW > 1) f.kneeAnkleRatio = Math.abs(L.knee.x - R.knee.x) / ankleW;
  }
  if (L.knee && R.knee && L.hip && R.hip && L.ankle && R.ankle) {
    f.kneeL = angle(L.hip, L.knee, L.ankle);
    f.kneeR = angle(R.hip, R.knee, R.ankle);
  }
  return f;
}

/** Count reps from a signal (e.g. knee angle) with hysteresis between low/high thresholds. */
export function countReps(values, low, high) {
  let state = 'up';
  let reps = 0;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (state === 'up' && v < low) state = 'down';
    else if (state === 'down' && v > high) { state = 'up'; reps++; }
  }
  return reps;
}

const r0 = (x) => Math.round(x);

/**
 * Analyze a sequence of poses for a move.
 * frames: [{ t, pose }]
 * returns { move, reps, framesUsed, keyFrame, metrics, feedback: [{level, text}] }
 */
export function analyzeFrames(move, frames) {
  const feats = smooth(frames.map((fr) => ({ t: fr.t, pose: fr.pose, f: frameFeatures(fr.pose) })));
  const out = { move, framesUsed: feats.length, reps: 0, metrics: {}, feedback: [], keyFrame: null };
  const usable = (key) => feats.filter((x) => Number.isFinite(x.f[key]));
  const minBy = (arr, key) => arr.reduce((m, x) => (x.f[key] < m.f[key] ? x : m), arr[0]);
  const maxBy = (arr, key) => arr.reduce((m, x) => (x.f[key] > m.f[key] ? x : m), arr[0]);
  const fb = (level, text) => out.feedback.push({ level, text });

  if (move === 'squat' || move === 'lunge') {
    const k = feats.filter((x) => Number.isFinite(move === 'lunge' ? Math.min(x.f.kneeL ?? 999, x.f.kneeR ?? 999, x.f.knee ?? 999) : x.f.knee));
    if (k.length < 5) return insufficient(out, 'hips, knees and ankles');
    const sig = (x) => (move === 'lunge' ? Math.min(x.f.kneeL ?? 999, x.f.kneeR ?? 999, x.f.knee ?? 999) : x.f.knee);
    const bottom = k.reduce((m, x) => (sig(x) < sig(m) ? x : m), k[0]);
    const minKnee = sig(bottom);
    out.keyFrame = { t: bottom.t, pose: bottom.pose, label: 'Deepest point' };
    out.reps = countReps(k.map(sig), 130, 155);
    out.metrics['Min knee angle'] = `${r0(minKnee)}°`;
    const frontalShare = feats.filter((x) => x.f.frontal).length / Math.max(1, feats.length);
    if (frontalShare > 0.5 || minKnee < 40) {
      out.metrics['Camera view'] = frontalShare > 0.5 ? 'front/back' : 'unclear';
      fb('info', 'Filmed from the front or back, so the depth reading isn’t reliable in 2D. Film from the side to check depth.');
    } else if (minKnee <= 95) fb('good', `Depth: about parallel or below (knee ≈ ${r0(minKnee)}°).`);
    else if (minKnee <= 115) fb('info', `Depth: near parallel (knee ≈ ${r0(minKnee)}°). Fine if that’s your comfortable range.`);
    else fb('warn', `Depth: partial range (knee ≈ ${r0(minKnee)}°). Go a little lower if it’s pain-free, or film from the side.`);
    if (Number.isFinite(bottom.f.torso)) {
      out.metrics['Torso lean at bottom'] = `${r0(bottom.f.torso)}°`;
      if (move === 'squat' && bottom.f.torso > 50) fb('warn', `Lots of forward lean at the bottom (${r0(bottom.f.torso)}° from vertical). Brace and keep the chest up.`);
      else if (move === 'lunge' && bottom.f.torso > 35) fb('info', `Torso leans ${r0(bottom.f.torso)}° — fine for glute bias, stay tall for quad focus.`);
      else fb('good', `Torso angle looks controlled (${r0(bottom.f.torso)}° from vertical).`);
    }
    const frontal = feats.filter((x) => x.f.frontal && Number.isFinite(x.f.kneeAnkleRatio));
    if (frontal.length >= 3 && move === 'squat') {
      const atBottom = frontal.reduce((m, x) => ((x.f.knee ?? 999) < (m.f.knee ?? 999) ? x : m), frontal[0]);
      const ratio = atBottom.f.kneeAnkleRatio;
      out.metrics['Knee/ankle width at bottom'] = ratio.toFixed(2);
      if (ratio < 0.8) fb('warn', `Knees may be caving in (knee width ${Math.round(ratio * 100)}% of ankle width). Think “knees out over toes”.`);
      else fb('good', 'Knees track roughly over the feet (front-view check).');
    } else if (move === 'squat') fb('info', 'Film from the front to check knee tracking (valgus).');
  } else if (move === 'hinge') {
    const h = usable('hip');
    if (h.length < 5) return insufficient(out, 'shoulders, hips and knees (side view)');
    const bottom = minBy(h, 'hip');
    out.keyFrame = { t: bottom.t, pose: bottom.pose, label: 'Bottom of hinge' };
    out.reps = countReps(h.map((x) => x.f.hip), 120, 155);
    out.metrics['Min hip angle'] = `${r0(bottom.f.hip)}°`;
    if (Number.isFinite(bottom.f.torso)) {
      out.metrics['Torso from vertical'] = `${r0(bottom.f.torso)}°`;
      if (bottom.f.torso < 30) fb('warn', 'Shallow hinge — push your hips further back.');
      else fb('good', `Good hinge depth (torso ≈ ${r0(bottom.f.torso)}° from vertical).`);
    }
    if (Number.isFinite(bottom.f.knee)) {
      out.metrics['Knee angle at bottom'] = `${r0(bottom.f.knee)}°`;
      if (bottom.f.knee < 125) fb('warn', `Knees bend a lot (${r0(bottom.f.knee)}°) — that’s closer to a squat. Keep hips higher, shins more vertical.`);
      else fb('good', `Knees stay soft, not squatting (${r0(bottom.f.knee)}°).`);
    }
    const top = maxBy(h, 'hip');
    if (top.f.hip < 160) fb('info', 'Finish each rep standing tall — squeeze glutes at the top.');
    fb('info', 'Back rounding can’t be judged reliably from 2D keypoints — use the checklist.');
  } else if (move === 'thrust') {
    const h = usable('hip');
    if (h.length < 5) return insufficient(out, 'shoulders, hips and knees (side view)');
    const top = maxBy(h, 'hip');
    out.keyFrame = { t: top.t, pose: top.pose, label: 'Top / lockout' };
    out.reps = countReps(h.map((x) => -x.f.hip), -150, -125);
    out.metrics['Hip extension at top'] = `${r0(top.f.hip)}°`;
    if (top.f.hip >= 165) fb('good', 'Full hip extension at the top.');
    else if (top.f.hip >= 150) fb('info', `Almost locked out (${r0(top.f.hip)}°). Squeeze and push hips a bit higher.`);
    else fb('warn', `Not reaching full hip extension (${r0(top.f.hip)}°).`);
    if (Number.isFinite(top.f.knee)) {
      out.metrics['Knee angle at top'] = `${r0(top.f.knee)}°`;
      if (top.f.knee < 70) fb('info', 'Feet look close to your hips — more quad. Move them out slightly for more glute.');
      else if (top.f.knee > 115) fb('info', 'Feet look far out — hamstrings may take over. Aim for vertical shins at the top.');
      else fb('good', 'Shins roughly vertical at the top.');
    }
  } else if (move === 'pushup') {
    const e = usable('elbow');
    if (e.length < 5) return insufficient(out, 'shoulders, elbows and wrists (side view)');
    const bottom = minBy(e, 'elbow');
    out.keyFrame = { t: bottom.t, pose: bottom.pose, label: 'Bottom of push-up' };
    out.reps = countReps(e.map((x) => x.f.elbow), 110, 150);
    out.metrics['Min elbow angle'] = `${r0(bottom.f.elbow)}°`;
    if (bottom.f.elbow <= 100) fb('good', 'Good depth.');
    else fb('warn', `Partial depth (elbow ≈ ${r0(bottom.f.elbow)}°). Lower your chest closer to the floor, or elevate your hands.`);
    if (Number.isFinite(bottom.f.bodyLine)) {
      out.metrics['Body line'] = `${r0(bottom.f.bodyLine)}°`;
      if (bottom.f.bodyLine < 160) fb('warn', bottom.f.hipOffset > 0 ? 'Hips sagging — squeeze glutes and brace.' : 'Hips piking up — lower them into a straight line.');
      else fb('good', 'Body stays in a straight line.');
    }
  }
  if (!out.reps) fb('info', 'No full reps detected — make sure the whole body is in frame.');
  return out;
}

function insufficient(out, what) {
  out.feedback.push({ level: 'warn', text: `Couldn’t see your ${what} clearly enough. Film the whole body, well lit, from about 2–3 m away.` });
  return out;
}

/** Replace one-frame spikes (>25° off the 3-frame median) to suppress keypoint glitches without flattening real peaks. */
function smooth(feats) {
  const keys = ['knee', 'hip', 'torso', 'elbow', 'bodyLine', 'kneeL', 'kneeR'];
  return feats.map((x, i) => {
    const f = { ...x.f };
    for (const k of keys) {
      const w = [feats[i - 1]?.f[k], x.f[k], feats[i + 1]?.f[k]].filter(Number.isFinite);
      if (w.length === 3) {
        const med = [...w].sort((a, b) => a - b)[1];
        if (Math.abs(x.f[k] - med) > 25) f[k] = med; // only replace one-frame spikes
      }
    }
    return { ...x, f };
  });
}
