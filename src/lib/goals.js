// Goal setup, keyword parsing, and how goals change a plan.
// Rules only — nothing here calls a model or a server.

export const GOALS = [
  { id: 'muscle', label: 'Build muscle', blurb: 'Size, with reps climbing before the weight does.' },
  { id: 'fatLoss', label: 'Lose weight / fat loss', blurb: 'Shorter rests and a conditioning finisher.' },
  { id: 'strength', label: 'Get stronger', blurb: 'Fewer reps, heavier loads, longer rests.' },
  { id: 'tone', label: 'Tone / definition', blurb: 'Muscle work in a slightly higher rep range.' },
  { id: 'endurance', label: 'Endurance / conditioning', blurb: 'Higher reps or time, short rests, cardio that grows.' },
  { id: 'mobility', label: 'Mobility / flexibility', blurb: 'Slower reps and a range you can control.' },
  { id: 'health', label: 'General health', blurb: 'A balanced plan you can keep showing up for.' },
  { id: 'event', label: 'Sport or event prep', blurb: 'A block aimed at a date, mixing strength and conditioning.' },
];

export const GOAL_MAP = Object.fromEntries(GOALS.map((g) => [g.id, g]));

const DAYS_FOR = { 1: [1], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
const BIG = new Set(['glutes', 'lower', 'upper', 'full', 'back', 'chest']);

export const STYLE_COPY = {
  balanced: 'No training bias yet, so sets and reps stay on the standard progression.',
  health: 'General health keeps the standard sets, reps, and rests — sustainable beats extreme.',
  strength: 'Strength: compounds stay around 5 reps, the weight goes up each week, and rests are longer.',
  'strength-hypertrophy': 'Strength on the big lifts (about 5 reps, add weight), muscle on the accessories (8–12 reps).',
  'strength-density': 'Heavy compounds for strength, shorter rests on the smaller exercises, plus a finisher.',
  hypertrophy: 'Build muscle: about 8–12 reps on big lifts. Add reps first, then add weight.',
  tone: 'Definition: muscle-building sets in a slightly higher rep range, with moderate rests.',
  'hypertrophy-density': 'Muscle rep ranges, but rests stay shorter and each day ends with conditioning.',
  density: 'Fat loss: higher reps, short rests, and a conditioning finisher. Progress by reps and density.',
  endurance: 'Endurance: higher reps or time, very short rests, and conditioning that gets longer.',
  mobility: 'Mobility: fewer sets, a slow 3-second lower, and no rush to add load.',
  event: 'Event prep: moderate strength-to-muscle sets, plus conditioning, for the weeks you have.',
};

const GOAL_WORDS = [
  [/hypertroph|build muscle|gain muscle|get bigger|muscle size|\bbulk/i, 'muscle'],
  [/fat loss|lose weight|lose fat|burn fat|\bcutt|slim down|weight loss/i, 'fatLoss'],
  [/get stronger|stronger|strength|\bheavy\b|\b1\s*rm\b/i, 'strength'],
  [/\btone\b|toned|definition|look lean/i, 'tone'],
  [/endurance|conditioning|stamina|\bcardio\b|\b5k\b|\b10k\b|run a|marathon/i, 'endurance'],
  [/mobility|flexib|stretch/i, 'mobility'],
  [/general health|feel better|stay healthy|general fitness/i, 'health'],
  [/wedding|race|marathon|competition|tournament|game day|vacation|holiday|\bevent\b/i, 'event'],
];

const AREA_WORDS = [
  [/glute/i, 'glutes'],
  [/lower body|\blegs\b|quads?|hamstring/i, 'lower'],
  [/\babs\b|\bcore\b|stomach/i, 'core'],
  [/upper body|\bpush\b|\bpull\b/i, 'upper'],
  [/\bbacks?\b|\blats?\b/i, 'back'],
  [/chest|\bpecs?\b/i, 'chest'],
  [/shoulders|\bdelts?\b/i, 'shoulders'],
  [/\barms?\b|biceps|triceps/i, 'arms'],
  [/conditioning|\bcardio\b|\brun\b|jog/i, 'cardio'],
  [/full body|whole body|total body/i, 'full'],
];

function uniq(list) {
  return [...new Set(list.filter(Boolean))];
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

/** Strip phrases that mention a joint problem so they are not read as a focus area. */
function withoutLimitPhrases(text) {
  return text
    .replace(/bad knees?|knee (pain|injury|issue)|sore knees?|acl|mcl|meniscus|patella/gi, ' ')
    .replace(/back pain|bad back|sore back|lower back|disc|sciatic|lumbar/gi, ' ')
    .replace(/shoulder (pain|injury|issue|problem)|bad shoulder|sore shoulder|rotator|labrum/gi, ' ')
    .replace(/wrist (pain|injury)|bad wrist|sore wrist|carpal/gi, ' ')
    .replace(/hip (pain|injury)|bad hip|sore hip/gi, ' ');
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Weeks from today until that month. The 1st of the next time that month occurs, or the end of the month if it is already underway. */
export function weeksUntilMonth(monthIndex, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(today.getFullYear(), monthIndex, 1);
  if (target < today) {
    if (today.getMonth() === monthIndex) target = new Date(today.getFullYear(), monthIndex + 1, 0);
    else target = new Date(today.getFullYear() + 1, monthIndex, 1);
  }
  const days = Math.round((target.getTime() - today.getTime()) / 86400000);
  return clamp(Math.max(1, Math.round(days / 7)), 1, 52);
}

function matchMonth(raw) {
  const m = raw.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\b/i);
  if (!m) return null;
  const word = m[1].toLowerCase();
  const index = MONTH_NAMES.findIndex((name) => name.toLowerCase() === word || name.toLowerCase().startsWith(word));
  if (index < 0) return null;
  return { index, name: MONTH_NAMES[index] };
}

/**
 * Read goals, limitations, equipment, focus, schedule, and deadlines out of free text.
 * Callers show these as pre-filled choices. Nothing is stored until the user confirms.
 * `weeks` is set only when the note itself gives a number of weeks. A month name is separate.
 */
export function parseGoalText(text = '', now = new Date()) {
  const raw = String(text || '');
  const limitations = [];
  const addL = (id) => { if (!limitations.includes(id)) limitations.push(id); };
  if (/knee|acl|mcl|menisc|patell/i.test(raw)) addL('knees');
  if (/back pain|bad back|sore back|lower back|disc|sciatic|lumbar/i.test(raw)) addL('lowerBack');
  if (/shoulder (pain|injury|issue|problem)|bad shoulder|sore shoulder|rotator|labrum/i.test(raw)) addL('shoulder');
  if (/wrist (pain|injury)|bad wrist|sore wrist|carpal/i.test(raw)) addL('wrist');
  if (/hip (pain|injury)|bad hip|sore hip/i.test(raw)) addL('hip');
  if (/no jump|don'?t jump|do not jump|low[- ]impact|no impact|avoid impact/i.test(raw)) addL('noImpact');
  if (/pregnan|postpartum|post-partum|prenatal/i.test(raw)) addL('pregnancy');

  const equipment = [];
  const addE = (id) => { if (!equipment.includes(id)) equipment.push(id); };
  const home = /\bat home\b|\bhome\b|apartment|no gym|bodyweight|no equipment/i.test(raw);
  const homeGymOnly = /home gym/i.test(raw) && !/full gym/i.test(raw);
  if ((/\bgym\b|full gym/i.test(raw) && !homeGymOnly) || (/full gym/i.test(raw))) addE('gym');
  if (/dumbbell|\bdbs?\b/i.test(raw)) addE('dumbbell');
  if (/kettlebell|\bkbs?\b/i.test(raw)) addE('kettlebell');
  if (/resistance band|\bbands?\b/i.test(raw)) addE('band');
  if (/barbell|plates/i.test(raw)) addE('barbell');
  if (/\bbench\b/i.test(raw)) addE('bench');
  if (/\bcable\b/i.test(raw)) addE('cable');
  if (/smith/i.test(raw)) addE('smith');
  if (/machine|leg press/i.test(raw)) addE('machine');
  if (/pull-?up|chin-?up/i.test(raw)) addE('pullup');
  if (/treadmill|\bbike\b|rower|elliptical/i.test(raw)) addE('cardio');
  if (home) addE('bodyweight');

  const areaSource = withoutLimitPhrases(raw);
  const areas = [];
  for (const [re, id] of AREA_WORDS) if (re.test(areaSource) && !areas.includes(id)) areas.push(id);

  const goals = [];
  for (const [re, id] of GOAL_WORDS) if (re.test(raw) && !goals.includes(id)) goals.push(id);

  let daysPerWeek = null;
  const numWeek = raw.match(/(\d)\s*(?:x|times|days?)?\s*(?:a|per|\/)\s*(?:week|wk)/i) || raw.match(/(\d)\s*(?:days?|x)\s*(?:a|per|\/)\s*(?:week|wk)/i);
  const wordWeek = raw.match(/\b(once|twice|three|four|five|six)\b(?:\s+\w+){0,2}\s+(?:a|per)\s+week/i);
  const words = { once: 1, twice: 2, three: 3, four: 4, five: 5, six: 6 };
  if (numWeek) daysPerWeek = clamp(Number(numWeek[1]), 1, 6);
  else if (wordWeek) daysPerWeek = words[wordWeek[1].toLowerCase()];

  let sessionMinutes = null;
  const mins = raw.match(/(\d{2,3})\s*(?:min|mins|minutes)\b/i);
  if (mins) sessionMinutes = clamp(Number(mins[1]), 15, 120);

  let weeks = null;
  const wk = raw.match(/(\d{1,2})\s*(?:-?\s*)?(?:weeks|week|wks|wk)\b/i);
  if (wk) weeks = clamp(Number(wk[1]), 1, 52);

  const month = matchMonth(raw);
  const weeksFromMonth = month && weeks == null ? weeksUntilMonth(month.index, now) : null;

  const event = /wedding|race|marathon|competition|tournament|game day|vacation|holiday|\bevent\b/i.test(raw);

  return {
    goals,
    limitations,
    equipment,
    areas,
    daysPerWeek,
    sessionMinutes,
    weeks,
    weeksFromMonth,
    eventMonthName: month?.name || null,
    event,
    home: home && !equipment.includes('gym'),
  };
}

/** How a set of goals should change sets, reps, rest, and progression. */
export function programmingProfile(goalIds = []) {
  const g = new Set(goalIds || []);
  const has = (id) => g.has(id);
  let driver = 'balanced';
  if (!g.size) driver = 'balanced';
  else if (has('strength') && (has('muscle') || has('tone'))) driver = 'strength-hypertrophy';
  else if (has('strength') && (has('fatLoss') || has('endurance') || has('event'))) driver = 'strength-density';
  else if (has('strength')) driver = 'strength';
  else if ((has('muscle') || has('tone')) && (has('fatLoss') || has('endurance'))) driver = 'hypertrophy-density';
  else if (has('muscle')) driver = 'hypertrophy';
  else if (has('tone')) driver = 'tone';
  else if (has('fatLoss')) driver = 'density';
  else if (has('endurance')) driver = 'endurance';
  else if (has('mobility')) driver = 'mobility';
  else if (has('event')) driver = 'event';
  else if (has('health')) driver = 'health';

  const finisher = ['density', 'hypertrophy-density', 'strength-density', 'event', 'endurance'].includes(driver);
  return { driver, finisher, copy: STYLE_COPY[driver], goals: [...g] };
}

function splitDays(total, counts) {
  const all = DAYS_FOR[clamp(total, 1, 6)] || DAYS_FOR[3];
  const out = [];
  let i = 0;
  for (const n of counts) {
    out.push(all.slice(i, i + n));
    i += n;
  }
  return out;
}

/**
 * Turn visible choices into one or two plan specs.
 * input: { goals, experience, daysPerWeek, sessionMinutes, equipment, focusAreas, weeks, event }
 */
export function recommendProgram(input = {}) {
  const goals = uniq(input.goals);
  const style = programmingProfile(goals);
  const daysN = clamp(Number(input.daysPerWeek) || 3, 1, 6);
  const weeks = clamp(Number(input.weeks) || (input.event || goals.includes('event') ? 8 : style.driver === 'strength' || style.driver === 'strength-hypertrophy' ? 12 : 8), 1, 52);
  const focus = uniq(input.focusAreas);
  const equipment = uniq([...(input.equipment || []), 'bodyweight']);
  const why = [style.copy];
  const specs = [];
  const base = { weeks, equipment, goals, goalStyle: style.driver, sessionMinutes: input.sessionMinutes || null, finisher: false };

  const pushMain = (partial, reason) => {
    specs.push({ ...base, finisher: false, ...partial });
    if (reason) why.push(reason);
  };

  const wantsCardioDay = (style.driver === 'density' || style.driver === 'endurance' || style.driver === 'hypertrophy-density' || style.driver === 'strength-density' || goals.includes('event')) && daysN >= 4;

  if (focus.length === 0) {
    if (style.driver === 'endurance' && !goals.includes('muscle') && !goals.includes('strength') && !goals.includes('tone')) {
      pushMain({ target: 'cardio', days: (DAYS_FOR[daysN] || DAYS_FOR[3]).slice(0, daysN) }, 'Endurance leads, so the plan is cardio that gets a little longer each week.');
    } else if (wantsCardioDay) {
      const [liftDays, cardioDays] = splitDays(daysN, [daysN - 1, 1]);
      pushMain({ target: 'full', days: liftDays, finisher: false }, 'Lifting stays full body so every session covers you.');
      specs.push({ ...base, target: 'cardio', days: cardioDays, finisher: false });
      why.push(conditioningWhy(goals));
    } else {
      pushMain({
        target: 'full',
        days: DAYS_FOR[daysN] || DAYS_FOR[3],
        finisher: style.finisher && style.driver !== 'endurance',
      }, 'No single body part stood out, so this is full body.');
    }
  } else if (focus.length === 1) {
    const target = focus[0];
    if (wantsCardioDay && target !== 'cardio') {
      const [liftDays, cardioDays] = splitDays(daysN, [daysN - 1, 1]);
      pushMain({ target, days: liftDays }, `${labelOf(target)} is the focus, with one separate conditioning day.`);
      specs.push({ ...base, target: 'cardio', days: cardioDays, finisher: false });
    } else {
      pushMain({
        target,
        days: DAYS_FOR[daysN] || DAYS_FOR[3],
        finisher: style.finisher && target !== 'cardio',
      }, `${labelOf(target)}, ${daysN} day${daysN === 1 ? '' : 's'} a week, for ${weeks} weeks.`);
    }
  } else {
    const [a, b, ...rest] = focus;
    const pair = daysN <= 3 || !BIG.has(a) || !BIG.has(b);
    if (pair && a !== b) {
      pushMain({
        target: a,
        targetB: b,
        days: DAYS_FOR[Math.min(daysN, 6)] || DAYS_FOR[3],
        finisher: style.finisher && a !== 'cardio' && b !== 'cardio',
      }, `${labelOf(a)} and ${labelOf(b)} share each workout as supersets (one from each, back to back).`);
    } else {
      const n1 = Math.ceil(daysN / 2);
      const n2 = daysN - n1 || 1;
      const [d1, d2] = splitDays(Math.max(daysN, n1 + n2), [n1, n2]);
      pushMain({ target: a, days: d1, finisher: style.finisher }, `${labelOf(a)} and ${labelOf(b)} are both full sessions, so they run on different days.`);
      specs.push({ ...base, target: b, days: d2, finisher: false });
    }
    if (rest.includes('cardio') && !specs.some((s) => s.target === 'cardio' || s.targetB === 'cardio')) {
      const used = specs.flatMap((s) => s.days);
      const free = [1, 2, 3, 4, 5, 6, 0].filter((d) => !used.includes(d));
      if (free.length) {
        specs.push({ ...base, target: 'cardio', days: [free[0]], finisher: false });
        why.push('Cardio gets its own day so it does not replace the lifting.');
      } else if (specs[0]) specs[0].finisher = true;
    }
  }

  if (input.sessionMinutes && Number(input.sessionMinutes) <= 30) why.push('Sessions around 30 minutes use fewer exercises so you can finish.');
  if (input.sessionMinutes && Number(input.sessionMinutes) >= 60) why.push('Longer sessions add one extra exercise when there is room.');
  const duration = weeksWhy(weeks, input.weeksSource, input.eventMonthName, input.event || goals.includes('event'));
  if (duration) why.push(duration);

  return { style, specs, why, weeks, daysPerWeek: daysN };
}

function conditioningWhy(goals) {
  const named = [];
  if (goals.includes('fatLoss')) named.push('fat loss');
  if (goals.includes('endurance')) named.push('endurance');
  if (!named.length) return 'One day is just conditioning, separate from the lifting.';
  const subject = named.join(' and ');
  return `One day is just conditioning, so ${subject} ${named.length > 1 ? 'are' : 'is'} not only shorter rests.`;
}

/** Say where the block length came from. Never credit the note for a default. */
function weeksWhy(weeks, source, eventMonthName, event) {
  if (source === 'note') return `The block is ${weeks} weeks, from the number of weeks in your note.`;
  if (source === 'month' && eventMonthName) return `The block is ${weeks} weeks, counted from today until ${eventMonthName}.`;
  if (source === 'chosen') return null;
  if (event) return `The block is ${weeks} weeks, the usual length when a note doesn't name a date or a number of weeks.`;
  return null;
}

function labelOf(id) {
  const names = { glutes: 'Glutes', lower: 'Lower body', core: 'Abs / core', upper: 'Upper body', back: 'Back', chest: 'Chest', shoulders: 'Shoulders', arms: 'Arms', cardio: 'Cardio', full: 'Full body' };
  return names[id] || id;
}

/** Fields the user can still see and edit. Used by the guide to pre-fill without hiding the choice. */
export function previewFromNote(seed, parsed) {
  const equipment = parsed.equipment.length
    ? uniq([...(parsed.home ? [] : seed.equipment || []), ...parsed.equipment, 'bodyweight']).filter((id) => !(parsed.home && id === 'gym'))
    : uniq([...(seed.equipment || []), 'bodyweight']);
  return {
    goals: uniq([...(seed.goals || []), ...parsed.goals]),
    limitations: uniq([...(seed.limitations || []), ...parsed.limitations]),
    equipment,
    focusAreas: parsed.areas.length ? parsed.areas : (seed.focusAreas || []),
    daysPerWeek: parsed.daysPerWeek || seed.daysPerWeek || 3,
    sessionMinutes: parsed.sessionMinutes || seed.sessionMinutes || 45,
    weeks: parsed.weeks || parsed.weeksFromMonth || seed.weeks || 8,
    weeksSource: parsed.weeks ? 'note' : parsed.weeksFromMonth ? 'month' : 'default',
    eventMonthName: parsed.eventMonthName || null,
    event: parsed.event,
  };
}
