// Limitation rules. General guidance only — not medical advice.
// Each rule returns a reason string when an exercise should be excluded, or a caution string.

export const LIMITATIONS = [
  { id: 'knees', label: 'Bad knees', desc: 'Skips deep/high knee-load moves (e.g. lunges, back squats, jumps).', joint: 'knee' },
  { id: 'lowerBack', label: 'Lower back pain', desc: 'Skips heavy spinal loading and loaded twisting.', joint: 'lowerBack' },
  { id: 'shoulder', label: 'Shoulder issues', desc: 'Skips overhead pressing, dips and deep stretches under load.', joint: 'shoulder' },
  { id: 'wrist', label: 'Wrist pain', desc: 'Skips floor push-ups, front-rack and heavy wrist extension.', joint: 'wrist' },
  { id: 'hip', label: 'Hip pain', desc: 'Skips moves with high hip load or deep hip flexion.', joint: 'hip' },
  { id: 'noImpact', label: 'No jumping / high impact', desc: 'Skips jumping, running and anything with impact.', joint: 'impact' },
  { id: 'pregnancy', label: 'Pregnancy / postpartum (conservative)', desc: 'Skips impact, lying flat on your back, crunch-style flexion, heavy spinal loading and advanced moves. Always follow your provider’s guidance.' },
];

export const LIMITATION_MAP = Object.fromEntries(LIMITATIONS.map((l) => [l.id, l]));

const JOINT_LABEL = { knee: 'knee', lowerBack: 'lower back', shoulder: 'shoulder', wrist: 'wrist', hip: 'hip', impact: 'impact' };

/**
 * Evaluate one exercise against the user's limitations + exclusions.
 * @returns {{ allowed: boolean, reasons: string[], cautions: string[] }}
 */
export function evaluateExercise(ex, { limitations = [], excluded = [] } = {}) {
  const reasons = [];
  const cautions = [];
  if (excluded.includes(ex.id)) reasons.push('You excluded this exercise');
  for (const id of limitations) {
    const lim = LIMITATION_MAP[id];
    if (!lim) continue;
    if (lim.joint) {
      const level = ex.stress?.[lim.joint] || 0;
      if (lim.joint === 'impact') {
        if (level >= 1) reasons.push(`${lim.label}: this move involves impact`);
      } else if (level >= 2) {
        reasons.push(`${lim.label}: high ${JOINT_LABEL[lim.joint]} stress`);
      } else if (level === 1) {
        cautions.push(`Moderate ${JOINT_LABEL[lim.joint]} stress — use a pain-free range`);
      }
    }
    if (id === 'pregnancy') {
      if ((ex.stress?.impact || 0) >= 1) reasons.push('Pregnancy/postpartum: impact');
      if (ex.tags?.includes('sup')) reasons.push('Pregnancy/postpartum: lying on your back');
      if (ex.tags?.includes('flx')) reasons.push('Pregnancy/postpartum: crunch-style spinal flexion');
      if ((ex.stress?.lowerBack || 0) >= 2) reasons.push('Pregnancy/postpartum: heavy spinal loading');
      if (ex.difficulty >= 3) reasons.push('Pregnancy/postpartum: advanced/technical move');
    }
  }
  return { allowed: reasons.length === 0, reasons: [...new Set(reasons)], cautions: [...new Set(cautions)] };
}

// Free-text limitation notes → suggest structured limitations (keyword match, never auto-applied).
const KEYWORDS = [
  [/knee|acl|mcl|menisc|patell/i, 'knees'],
  [/back|spine|disc|sciatic|lumbar/i, 'lowerBack'],
  [/shoulder|rotator|labrum/i, 'shoulder'],
  [/wrist|carpal/i, 'wrist'],
  [/hip|labral|si joint/i, 'hip'],
  [/jump|impact|plyo|run/i, 'noImpact'],
  [/pregnan|postpartum|post-partum|diastasis|prenatal/i, 'pregnancy'],
];

export function suggestFromText(text = '') {
  return [...new Set(KEYWORDS.filter(([re]) => re.test(text)).map(([, id]) => id))];
}
