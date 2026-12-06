// Weight List built-in exercise library.
// Compact row format → expanded by makeExercise().
//   areas:   target areas this exercise counts toward
//   pattern: movement pattern used by the generator's slot system and form cues
//   gluteCategory: derived below — thrust | squat_lunge | hinge | abduction.
//            Glute plans place one exercise from each category on every day.
//   role:    compound | accessory | isolation (affects sets/reps/rest defaults)
//   equip:   space-separated requirement groups; "a|b" means either a or b is enough
//   diff:    1 beginner-friendly, 2 intermediate, 3 advanced/technical
//   stress:  joint-stress flags: k=knee b=lower back s=shoulder w=wrist h=hip i=impact (1 moderate, 2 high)
//            plus tags: sup (lying on back), flx (loaded spinal flexion)
//   type:    w = weighted reps, bw = bodyweight/band reps, t = timed hold/carry, c = steady cardio, ci = cardio intervals
//   load:    [fraction of bodyweight for an intermediate lifter, fallback lb] — per hand for dumbbells/kettlebells in pairs
//   pose:    which on-device pose heuristic applies (beta)

export const AREAS = [
  { id: 'glutes', label: 'Glutes' },
  { id: 'lower', label: 'All lower body' },
  { id: 'core', label: 'Abs / core' },
  { id: 'upper', label: 'All upper body' },
  { id: 'back', label: 'Back' },
  { id: 'chest', label: 'Chest' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'arms', label: 'Arms' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'full', label: 'Full body' },
];

export const EQUIPMENT = [
  { id: 'gym', label: 'Full gym', note: 'Includes everything below' },
  { id: 'bodyweight', label: 'Home / bodyweight', always: true },
  { id: 'dumbbell', label: 'Dumbbells' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'band', label: 'Resistance bands' },
  { id: 'barbell', label: 'Barbell + plates' },
  { id: 'bench', label: 'Bench / box' },
  { id: 'cable', label: 'Cable machine' },
  { id: 'smith', label: 'Smith machine' },
  { id: 'machine', label: 'Selectorized machines' },
  { id: 'pullup', label: 'Pull-up bar' },
  { id: 'cardio', label: 'Treadmill / bike / rower' },
];

const G = 'glutes lower';
const L = 'lower';
const C = 'core';

// [id, name, areas, pattern, role, equip, diff, stress, type, load, muscles, pose]
const ROWS = [
  // ── Glutes & hinge ─────────────────────────────────────────────
  ['bb_hip_thrust', 'Barbell Hip Thrust', G, 'thrust', 'compound', 'barbell bench', 2, 'h1', 'w', [0.9, 135], 'glutes, hamstrings', 'thrust'],
  ['db_hip_thrust', 'Dumbbell Hip Thrust', G, 'thrust', 'compound', 'dumbbell bench', 1, 'h1', 'w', [0.35, 45], 'glutes, hamstrings', 'thrust'],
  ['smith_hip_thrust', 'Smith Machine Hip Thrust', G, 'thrust', 'compound', 'smith bench', 1, 'h1', 'w', [0.8, 115], 'glutes, hamstrings', 'thrust'],
  ['glute_bridge', 'Glute Bridge', G, 'thrust', 'accessory', 'bodyweight', 1, 'sup', 'bw', null, 'glutes, hamstrings', 'thrust'],
  ['sl_glute_bridge', 'Single-Leg Glute Bridge', G, 'thrust', 'accessory', 'bodyweight', 2, 'h1 sup', 'bw', null, 'glutes, hamstrings', 'thrust'],
  ['band_glute_bridge', 'Banded Glute Bridge', G, 'thrust', 'accessory', 'band', 1, 'sup', 'bw', null, 'glutes, glute med', 'thrust'],
  ['frog_pump', 'Frog Pump', 'glutes', 'glute_iso', 'isolation', 'bodyweight', 1, 'h1 sup', 'bw', null, 'glutes', null],
  ['kb_swing', 'Kettlebell Swing', 'glutes lower full', 'hinge', 'compound', 'kettlebell', 2, 'b1 h1', 'w', [0.25, 35], 'glutes, hamstrings, core', 'hinge'],
  ['bb_rdl', 'Barbell Romanian Deadlift', G, 'hinge', 'compound', 'barbell', 2, 'b2 h1', 'w', [0.75, 95], 'hamstrings, glutes, erectors', 'hinge'],
  ['db_rdl', 'Dumbbell Romanian Deadlift', G, 'hinge', 'compound', 'dumbbell', 1, 'b1', 'w', [0.25, 30], 'hamstrings, glutes', 'hinge'],
  ['sl_rdl', 'Single-Leg Romanian Deadlift', G, 'hinge', 'accessory', 'dumbbell|kettlebell', 2, 'b1 h1', 'w', [0.12, 20], 'glutes, hamstrings, balance', 'hinge'],
  ['kb_deadlift', 'Kettlebell Deadlift', G, 'hinge', 'compound', 'kettlebell|dumbbell', 1, 'b1', 'w', [0.3, 35], 'glutes, hamstrings, back', 'hinge'],
  ['bb_deadlift', 'Conventional Deadlift', 'glutes lower back full', 'hinge', 'compound', 'barbell', 3, 'b2 k1 h1', 'w', [1.0, 135], 'posterior chain', 'hinge'],
  ['cable_pull_through', 'Cable Pull-Through', G, 'hinge', 'accessory', 'cable', 1, 'b1', 'w', [0.3, 40], 'glutes, hamstrings', 'hinge'],
  ['good_morning', 'Barbell Good Morning', G, 'hinge', 'accessory', 'barbell', 3, 'b2', 'w', [0.4, 45], 'hamstrings, erectors', 'hinge'],
  ['back_extension', '45° Back Extension (glute bias)', 'glutes lower back', 'hinge', 'accessory', 'machine', 1, 'b1', 'bw', null, 'glutes, erectors', null],
  ['bw_hip_hinge', 'Bodyweight Hip Hinge', G, 'hinge', 'accessory', 'bodyweight', 1, '', 'bw', null, 'hamstrings, glutes', 'hinge'],
  ['band_good_morning', 'Banded Good Morning', G, 'hinge', 'accessory', 'band', 1, 'b1', 'bw', null, 'hamstrings, glutes', 'hinge'],
  // ── Squat / lunge ─────────────────────────────────────────────
  ['bb_back_squat', 'Barbell Back Squat', 'lower glutes full', 'squat', 'compound', 'barbell', 3, 'k2 b2 h1', 'w', [0.9, 115], 'quads, glutes, adductors', 'squat'],
  ['front_squat', 'Barbell Front Squat', 'lower full', 'squat', 'compound', 'barbell', 3, 'k2 b1 w2', 'w', [0.7, 95], 'quads, glutes, core', 'squat'],
  ['goblet_squat', 'Goblet Squat', 'lower glutes full', 'squat', 'compound', 'dumbbell|kettlebell', 1, 'k1', 'w', [0.25, 30], 'quads, glutes', 'squat'],
  ['bw_squat', 'Bodyweight Squat', 'lower glutes full', 'squat', 'accessory', 'bodyweight', 1, 'k1', 'bw', null, 'quads, glutes', 'squat'],
  ['box_squat', 'Box Squat (sit to bench)', 'lower glutes', 'squat', 'accessory', 'bench', 1, 'k1', 'bw', null, 'quads, glutes', 'squat'],
  ['smith_squat', 'Smith Machine Squat', 'lower glutes', 'squat', 'compound', 'smith', 2, 'k2 b1', 'w', [0.7, 95], 'quads, glutes', 'squat'],
  ['leg_press', 'Leg Press', 'lower glutes', 'squat', 'compound', 'machine', 1, 'k2 h1', 'w', [1.5, 180], 'quads, glutes', null],
  ['hack_squat', 'Hack Squat', 'lower', 'squat', 'compound', 'machine', 2, 'k2', 'w', [1.0, 90], 'quads, glutes', 'squat'],
  ['sumo_squat', 'Sumo Squat', 'lower glutes', 'squat', 'compound', 'dumbbell|kettlebell', 1, 'k1 h1', 'w', [0.3, 35], 'glutes, adductors, quads', 'squat'],
  ['wall_sit', 'Wall Sit', 'lower', 'squat', 'accessory', 'bodyweight', 1, 'k1', 't', null, 'quads', null],
  ['jump_squat', 'Jump Squat', 'lower glutes cardio', 'plyo', 'accessory', 'bodyweight', 2, 'k2 i2', 'bw', null, 'quads, glutes, power', null],
  ['bulgarian_split_squat', 'Bulgarian Split Squat', 'lower glutes full', 'lunge', 'compound', 'dumbbell bench', 2, 'k2 h1', 'w', [0.15, 20], 'quads, glutes', 'lunge'],
  ['db_reverse_lunge', 'Dumbbell Reverse Lunge', 'lower glutes full', 'lunge', 'compound', 'dumbbell', 1, 'k1', 'w', [0.15, 20], 'glutes, quads', 'lunge'],
  ['walking_lunge', 'Walking Lunge', 'lower glutes', 'lunge', 'compound', 'dumbbell', 2, 'k2', 'w', [0.15, 20], 'quads, glutes', 'lunge'],
  ['bw_reverse_lunge', 'Bodyweight Reverse Lunge', 'lower glutes full', 'lunge', 'accessory', 'bodyweight', 1, 'k1', 'bw', null, 'glutes, quads', 'lunge'],
  ['step_up', 'Dumbbell Step-Up', 'lower glutes', 'lunge', 'accessory', 'dumbbell bench', 1, 'k1', 'w', [0.12, 15], 'glutes, quads', null],
  ['smith_split_squat', 'Smith Machine Split Squat', 'lower glutes', 'lunge', 'compound', 'smith', 2, 'k2', 'w', [0.4, 45], 'quads, glutes', 'lunge'],
  ['curtsy_lunge', 'Curtsy Lunge', 'glutes lower', 'lunge', 'accessory', 'bodyweight', 2, 'k2 h1', 'bw', null, 'glute med, quads', null],
  // ── Glute isolation / abduction ───────────────────────────────
  ['cable_kickback', 'Cable Glute Kickback', 'glutes', 'glute_iso', 'isolation', 'cable', 1, '', 'w', [0.1, 15], 'glutes', null],
  ['band_kickback', 'Banded Standing Kickback', 'glutes', 'glute_iso', 'isolation', 'band', 1, '', 'bw', null, 'glutes', null],
  ['donkey_kick', 'Quadruped Donkey Kick', 'glutes', 'glute_iso', 'isolation', 'bodyweight', 1, 'w1', 'bw', null, 'glutes', null],
  ['fire_hydrant', 'Fire Hydrant', 'glutes', 'abduction', 'isolation', 'bodyweight', 1, 'w1 h1', 'bw', null, 'glute med', null],
  ['band_lateral_walk', 'Banded Lateral Walk', 'glutes lower', 'abduction', 'isolation', 'band', 1, '', 'bw', null, 'glute med', null],
  ['hip_abduction_machine', 'Hip Abduction Machine', 'glutes', 'abduction', 'isolation', 'machine', 1, '', 'w', [0.5, 70], 'glute med/min', null],
  ['cable_abduction', 'Standing Cable Hip Abduction', 'glutes', 'abduction', 'isolation', 'cable', 1, '', 'w', [0.07, 10], 'glute med', null],
  ['side_lying_abduction', 'Side-Lying Leg Raise', 'glutes', 'abduction', 'isolation', 'bodyweight', 1, '', 'bw', null, 'glute med', null],
  ['leg_curl', 'Leg Curl (lying or seated)', 'lower', 'leg_iso', 'isolation', 'machine', 1, 'k1', 'w', [0.35, 50], 'hamstrings', null],
  ['leg_extension', 'Leg Extension', 'lower', 'leg_iso', 'isolation', 'machine', 1, 'k2', 'w', [0.4, 50], 'quads', null],
  ['slider_ham_curl', 'Slider / Towel Hamstring Curl', 'lower glutes', 'leg_iso', 'isolation', 'bodyweight', 2, 'k1 sup', 'bw', null, 'hamstrings, glutes', null],
  ['calf_raise', 'Standing Calf Raise', 'lower', 'calf', 'isolation', 'bodyweight', 1, '', 'bw', null, 'calves', null],
  ['seated_calf_raise', 'Seated Calf Raise', 'lower', 'calf', 'isolation', 'machine', 1, '', 'w', [0.5, 70], 'calves (soleus)', null],
  // ── Core ──────────────────────────────────────────────────────
  ['plank', 'Front Plank', C, 'core_anti', 'accessory', 'bodyweight', 1, 's1 w1', 't', null, 'abs, deep core', null],
  ['side_plank', 'Side Plank', C, 'core_anti', 'accessory', 'bodyweight', 1, 's1', 't', null, 'obliques', null],
  ['dead_bug', 'Dead Bug', C, 'core_anti', 'accessory', 'bodyweight', 1, 'sup', 'bw', null, 'deep core', null],
  ['bird_dog', 'Bird Dog', 'core back', 'core_anti', 'accessory', 'bodyweight', 1, 'w1', 'bw', null, 'deep core, back', null],
  ['pallof_press', 'Pallof Press', C, 'core_anti', 'accessory', 'band|cable', 1, '', 'bw', null, 'obliques, anti-rotation', null],
  ['bear_hold', 'Bear Plank Hold', C, 'core_anti', 'accessory', 'bodyweight', 1, 'w1', 't', null, 'abs, shoulders', null],
  ['hollow_hold', 'Hollow Body Hold', C, 'core_anti', 'accessory', 'bodyweight', 2, 'b1 sup', 't', null, 'abs', null],
  ['mountain_climber', 'Mountain Climber', 'core cardio', 'core_anti', 'accessory', 'bodyweight', 2, 'w2 s1 i1', 't', null, 'abs, hip flexors', null],
  ['crunch', 'Crunch', C, 'core_flex', 'isolation', 'bodyweight', 1, 'sup flx', 'bw', null, 'rectus abdominis', null],
  ['reverse_crunch', 'Reverse Crunch', C, 'core_flex', 'isolation', 'bodyweight', 2, 'b1 sup flx', 'bw', null, 'lower abs', null],
  ['cable_crunch', 'Kneeling Cable Crunch', C, 'core_flex', 'isolation', 'cable', 1, 'b1 flx', 'w', [0.3, 40], 'rectus abdominis', null],
  ['hanging_knee_raise', 'Hanging Knee Raise', C, 'core_flex', 'isolation', 'pullup', 2, 's1', 'bw', null, 'lower abs, grip', null],
  ['hanging_leg_raise', 'Hanging Leg Raise', C, 'core_flex', 'isolation', 'pullup', 3, 's1 b1', 'bw', null, 'abs, hip flexors', null],
  ['russian_twist', 'Russian Twist', C, 'core_rot', 'isolation', 'bodyweight', 2, 'b2 flx', 'bw', null, 'obliques', null],
  ['bicycle_crunch', 'Bicycle Crunch', C, 'core_rot', 'isolation', 'bodyweight', 1, 'b1 sup flx', 'bw', null, 'obliques, abs', null],
  ['heel_taps', 'Lying Heel Taps', C, 'core_rot', 'isolation', 'bodyweight', 1, 'sup', 'bw', null, 'obliques', null],
  ['cable_woodchop', 'Cable / Band Woodchop', C, 'core_rot', 'accessory', 'cable|band', 1, 'b1', 'bw', null, 'obliques', null],
  ['suitcase_carry', 'Suitcase Carry', 'core full', 'carry', 'accessory', 'dumbbell|kettlebell', 1, '', 't', [0.25, 30], 'obliques, grip', null],
  ['farmer_carry', 'Farmer Carry', 'core full back', 'carry', 'accessory', 'dumbbell|kettlebell', 1, '', 't', [0.3, 35], 'grip, traps, core', null],
  // ── Chest / push ──────────────────────────────────────────────
  ['bb_bench', 'Barbell Bench Press', 'chest upper full', 'push_h', 'compound', 'barbell bench', 2, 's2 w1', 'w', [0.6, 95], 'chest, triceps, front delts', null],
  ['db_bench', 'Dumbbell Bench Press', 'chest upper full', 'push_h', 'compound', 'dumbbell bench', 1, 's1', 'w', [0.2, 25], 'chest, triceps', null],
  ['incline_db_press', 'Incline Dumbbell Press', 'chest upper shoulders', 'push_h', 'compound', 'dumbbell bench', 1, 's1', 'w', [0.18, 20], 'upper chest, front delts', null],
  ['smith_bench', 'Smith Machine Bench Press', 'chest upper', 'push_h', 'compound', 'smith bench', 1, 's1', 'w', [0.5, 75], 'chest, triceps', null],
  ['machine_chest_press', 'Machine Chest Press', 'chest upper', 'push_h', 'compound', 'machine', 1, 's1', 'w', [0.45, 60], 'chest, triceps', null],
  ['pushup', 'Push-Up', 'chest upper full', 'push_h', 'compound', 'bodyweight', 2, 'w2 s1', 'bw', null, 'chest, triceps, core', 'pushup'],
  ['incline_pushup', 'Incline Push-Up (hands elevated)', 'chest upper full', 'push_h', 'accessory', 'bodyweight', 1, 'w1', 'bw', null, 'chest, triceps', 'pushup'],
  ['knee_pushup', 'Knee Push-Up', 'chest upper', 'push_h', 'accessory', 'bodyweight', 1, 'w2', 'bw', null, 'chest, triceps', 'pushup'],
  ['band_chest_press', 'Band Chest Press', 'chest upper', 'push_h', 'accessory', 'band', 1, '', 'bw', null, 'chest, triceps', null],
  ['cable_fly', 'Cable Fly', 'chest upper', 'fly', 'isolation', 'cable', 1, 's1', 'w', [0.1, 15], 'chest', null],
  ['db_fly', 'Dumbbell Fly', 'chest', 'fly', 'isolation', 'dumbbell bench', 2, 's2 sup', 'w', [0.08, 12], 'chest', null],
  ['pec_deck', 'Pec Deck', 'chest', 'fly', 'isolation', 'machine', 1, 's1', 'w', [0.3, 40], 'chest', null],
  // ── Shoulders ─────────────────────────────────────────────────
  ['db_shoulder_press', 'Seated Dumbbell Shoulder Press', 'shoulders upper full', 'push_v', 'compound', 'dumbbell', 1, 's1', 'w', [0.15, 20], 'delts, triceps', null],
  ['bb_ohp', 'Barbell Overhead Press', 'shoulders upper full', 'push_v', 'compound', 'barbell', 3, 's2 b1 w1', 'w', [0.4, 65], 'delts, triceps, core', null],
  ['arnold_press', 'Arnold Press', 'shoulders upper', 'push_v', 'compound', 'dumbbell', 2, 's2', 'w', [0.12, 15], 'delts', null],
  ['landmine_press', 'Half-Kneeling Landmine Press', 'shoulders upper', 'push_v', 'compound', 'barbell', 2, 's1', 'w', [0.25, 25], 'delts, upper chest', null],
  ['machine_shoulder_press', 'Machine Shoulder Press', 'shoulders upper', 'push_v', 'compound', 'machine', 1, 's1', 'w', [0.3, 40], 'delts, triceps', null],
  ['pike_pushup', 'Pike Push-Up', 'shoulders upper', 'push_v', 'compound', 'bodyweight', 3, 's2 w2', 'bw', null, 'delts, triceps', null],
  ['band_ohp', 'Band Overhead Press', 'shoulders upper', 'push_v', 'accessory', 'band', 1, 's1', 'bw', null, 'delts', null],
  ['lateral_raise', 'Dumbbell Lateral Raise', 'shoulders upper', 'raise', 'isolation', 'dumbbell', 1, 's1', 'w', [0.05, 8], 'side delts', null],
  ['cable_lateral_raise', 'Cable Lateral Raise', 'shoulders', 'raise', 'isolation', 'cable', 1, 's1', 'w', [0.04, 5], 'side delts', null],
  ['band_lateral_raise', 'Band Lateral Raise', 'shoulders', 'raise', 'isolation', 'band', 1, '', 'bw', null, 'side delts', null],
  ['front_raise', 'Dumbbell Front Raise', 'shoulders', 'raise', 'isolation', 'dumbbell', 1, 's1', 'w', [0.05, 8], 'front delts', null],
  ['face_pull', 'Face Pull', 'shoulders back upper', 'rear', 'isolation', 'cable|band', 1, '', 'w', [0.2, 25], 'rear delts, rotator cuff', null],
  ['rear_delt_fly', 'Bent-Over Rear Delt Fly', 'shoulders back', 'rear', 'isolation', 'dumbbell', 1, 'b1', 'w', [0.04, 8], 'rear delts', null],
  ['band_pull_apart', 'Band Pull-Apart', 'shoulders back upper', 'rear', 'isolation', 'band', 1, '', 'bw', null, 'rear delts, mid back', null],
  ['reverse_pec_deck', 'Reverse Pec Deck', 'shoulders back', 'rear', 'isolation', 'machine', 1, '', 'w', [0.2, 30], 'rear delts', null],
  // ── Back / pull ───────────────────────────────────────────────
  ['lat_pulldown', 'Lat Pulldown', 'back upper full', 'pull_v', 'compound', 'cable', 1, 's1', 'w', [0.45, 60], 'lats, biceps', null],
  ['pullup', 'Pull-Up', 'back upper full', 'pull_v', 'compound', 'pullup', 3, 's2 w1', 'bw', null, 'lats, biceps', null],
  ['assisted_pullup', 'Band-Assisted Pull-Up', 'back upper', 'pull_v', 'compound', 'pullup band', 2, 's1', 'bw', null, 'lats, biceps', null],
  ['band_lat_pulldown', 'Band Lat Pulldown', 'back upper', 'pull_v', 'accessory', 'band', 1, '', 'bw', null, 'lats', null],
  ['straight_arm_pulldown', 'Straight-Arm Pulldown', 'back', 'pull_v', 'isolation', 'cable|band', 1, 's1', 'w', [0.2, 25], 'lats', null],
  ['seated_cable_row', 'Seated Cable Row', 'back upper full', 'pull_h', 'compound', 'cable', 1, 'b1', 'w', [0.45, 60], 'mid back, lats', null],
  ['db_row', 'One-Arm Dumbbell Row', 'back upper full', 'pull_h', 'compound', 'dumbbell bench', 1, 'b1', 'w', [0.2, 25], 'lats, mid back', null],
  ['bb_row', 'Barbell Bent-Over Row', 'back upper full', 'pull_h', 'compound', 'barbell', 2, 'b2', 'w', [0.5, 65], 'mid back, lats', null],
  ['chest_supported_row', 'Chest-Supported Dumbbell Row', 'back upper', 'pull_h', 'compound', 'dumbbell bench', 1, '', 'w', [0.15, 20], 'mid back, rear delts', null],
  ['inverted_row', 'Inverted Row', 'back upper full', 'pull_h', 'compound', 'smith', 2, 's1', 'bw', null, 'mid back, biceps', null],
  ['band_row', 'Band Row', 'back upper full', 'pull_h', 'accessory', 'band', 1, '', 'bw', null, 'mid back', null],
  ['machine_row', 'Machine Row', 'back upper', 'pull_h', 'compound', 'machine', 1, '', 'w', [0.4, 50], 'mid back, lats', null],
  // ── Arms ──────────────────────────────────────────────────────
  ['db_curl', 'Dumbbell Biceps Curl', 'arms upper', 'curl', 'isolation', 'dumbbell', 1, 'w1', 'w', [0.08, 12], 'biceps', null],
  ['hammer_curl', 'Hammer Curl', 'arms upper', 'curl', 'isolation', 'dumbbell', 1, '', 'w', [0.09, 12], 'biceps, forearms', null],
  ['cable_curl', 'Cable Curl', 'arms', 'curl', 'isolation', 'cable', 1, 'w1', 'w', [0.15, 20], 'biceps', null],
  ['bb_curl', 'Barbell / EZ-Bar Curl', 'arms', 'curl', 'isolation', 'barbell', 1, 'w2', 'w', [0.25, 40], 'biceps', null],
  ['band_curl', 'Band Curl', 'arms', 'curl', 'isolation', 'band', 1, '', 'bw', null, 'biceps', null],
  ['tricep_pushdown', 'Cable Triceps Pushdown', 'arms upper', 'ext', 'isolation', 'cable', 1, '', 'w', [0.15, 25], 'triceps', null],
  ['overhead_ext', 'Overhead Dumbbell Triceps Extension', 'arms upper', 'ext', 'isolation', 'dumbbell', 1, 's2', 'w', [0.1, 15], 'triceps (long head)', null],
  ['skull_crusher', 'Dumbbell Skull Crusher', 'arms', 'ext', 'isolation', 'dumbbell bench', 2, 's1 w1 sup', 'w', [0.07, 10], 'triceps', null],
  ['tricep_kickback', 'Dumbbell Triceps Kickback', 'arms', 'ext', 'isolation', 'dumbbell', 1, 'b1', 'w', [0.05, 8], 'triceps', null],
  ['bench_dip', 'Bench Dip', 'arms', 'ext', 'accessory', 'bench', 2, 's2 w2', 'bw', null, 'triceps', null],
  ['band_pushdown', 'Band Triceps Pushdown', 'arms', 'ext', 'isolation', 'band', 1, '', 'bw', null, 'triceps', null],
  // ── Cardio ────────────────────────────────────────────────────
  ['incline_walk', 'Incline Treadmill Walk', 'cardio', 'cardio_steady', 'compound', 'cardio', 1, '', 'c', null, 'heart, glutes, calves', null],
  ['bike_steady', 'Stationary Bike (steady)', 'cardio', 'cardio_steady', 'compound', 'cardio', 1, '', 'c', null, 'heart, quads', null],
  ['elliptical', 'Elliptical', 'cardio', 'cardio_steady', 'compound', 'cardio', 1, '', 'c', null, 'heart, full body', null],
  ['stair_climber', 'Stair Climber', 'cardio', 'cardio_steady', 'compound', 'cardio', 1, 'k1', 'c', null, 'heart, glutes', null],
  ['rower_steady', 'Rowing Machine (steady)', 'cardio', 'cardio_steady', 'compound', 'cardio', 2, 'b1', 'c', null, 'heart, back, legs', null],
  ['brisk_walk', 'Brisk Walk (outdoors)', 'cardio', 'cardio_steady', 'compound', 'bodyweight', 1, '', 'c', null, 'heart', null],
  ['jog', 'Jog / Run', 'cardio', 'cardio_steady', 'compound', 'bodyweight', 2, 'k2 i2', 'c', null, 'heart, legs', null],
  ['bike_intervals', 'Bike Intervals', 'cardio', 'cardio_interval', 'compound', 'cardio', 2, '', 'ci', null, 'heart, quads', null],
  ['rower_intervals', 'Rower Intervals', 'cardio', 'cardio_interval', 'compound', 'cardio', 2, 'b1', 'ci', null, 'heart, back, legs', null],
  ['low_impact_circuit', 'Low-Impact Cardio Circuit (step jacks, marches)', 'cardio full', 'cardio_interval', 'compound', 'bodyweight', 1, '', 'ci', null, 'heart', null],
  ['shadow_boxing', 'Shadow Boxing', 'cardio', 'cardio_interval', 'compound', 'bodyweight', 1, 's1', 'ci', null, 'heart, shoulders', null],
  ['jumping_jacks', 'Jumping Jacks', 'cardio', 'cardio_interval', 'compound', 'bodyweight', 1, 'k1 i2', 'ci', null, 'heart', null],
  ['burpees', 'Burpees', 'cardio full', 'cardio_interval', 'compound', 'bodyweight', 3, 'i2 k2 w2 s1 b1', 'ci', null, 'full body', null],
  ['sprint_intervals', 'Sprint Intervals', 'cardio', 'cardio_interval', 'compound', 'bodyweight|cardio', 3, 'i2 k2 h1', 'ci', null, 'heart, legs', null],
];

const STRESS_KEYS = { k: 'knee', b: 'lowerBack', s: 'shoulder', w: 'wrist', h: 'hip', i: 'impact' };

// Four glute-day categories. Pattern still drives cues and swaps; this tag
// is what the glute generator balances across every workout day.
export const GLUTE_CATEGORIES = [
  { id: 'thrust', label: 'Thrusts & bridges' },
  { id: 'squat_lunge', label: 'Squats & lunges' },
  { id: 'hinge', label: 'Hinges' },
  { id: 'abduction', label: 'Abductions & kickbacks' },
];
export const GLUTE_CATEGORY_LABEL = Object.fromEntries(GLUTE_CATEGORIES.map((c) => [c.id, c.label]));

// Frog pumps are a shortened-position bridge. Keep the floor-based glute_iso
// cues, but count them with hip thrusts rather than kickbacks.
const GLUTE_CATEGORY_OVERRIDE = { frog_pump: 'thrust' };

export function gluteCategoryFor(id, pattern, type) {
  if (GLUTE_CATEGORY_OVERRIDE[id]) return GLUTE_CATEGORY_OVERRIDE[id];
  if (pattern === 'thrust') return 'thrust';
  if (pattern === 'hinge') return 'hinge';
  if (pattern === 'abduction' || pattern === 'glute_iso') return 'abduction';
  // Wall sits are a timed quad isometric, not a glute squat pattern.
  // Jumps stay out of glute days — high impact, and not one of the four patterns.
  if ((pattern === 'squat' || pattern === 'lunge') && type !== 't') return 'squat_lunge';
  return null;
}

export function parseStress(str) {
  const stress = { knee: 0, lowerBack: 0, shoulder: 0, wrist: 0, hip: 0, impact: 0 };
  const tags = [];
  for (const tok of (str || '').split(/\s+/).filter(Boolean)) {
    const m = tok.match(/^([kbswhi])(\d)$/);
    if (m) stress[STRESS_KEYS[m[1]]] = Number(m[2]);
    else tags.push(tok);
  }
  return { stress, tags };
}

// Coaching cues by movement pattern (used for the form checklist).
const PATTERN_CUES = {
  thrust: {
    cues: ['Upper back on bench edge, shins vertical at the top', 'Chin tucked, ribs down', 'Drive through heels and squeeze glutes at lockout', 'Pause 1 s at the top'],
    mistakes: ['Over-arching the lower back at the top', 'Feet too far forward (hamstrings take over)', 'Knees caving in'],
  },
  hinge: {
    cues: ['Push hips straight back, soft knees', 'Neutral spine — long from head to tailbone', 'Keep the weight close to your legs', 'Stand up by squeezing glutes, not leaning back'],
    mistakes: ['Rounding the lower back', 'Squatting the weight instead of hinging', 'Hyperextending at the top'],
  },
  squat: {
    cues: ['Feet about shoulder width, toes slightly out', 'Brace core before each rep', 'Knees track over toes', 'Sit down between your hips to a depth you control', 'Whole foot stays planted'],
    mistakes: ['Knees caving inward (valgus)', 'Heels lifting', 'Chest collapsing / lower back rounding at the bottom'],
  },
  lunge: {
    cues: ['Long enough stance that the front shin stays fairly vertical', 'Torso tall or slight forward lean', 'Front knee tracks over middle toes', 'Push through the front heel'],
    mistakes: ['Front knee caving in', 'Pushing off the back foot', 'Losing balance — narrow "tightrope" stance'],
  },
  glute_iso: {
    cues: ['Move from the hip, not the lower back', 'Squeeze at the end range for 1 s', 'Slow on the way back'],
    mistakes: ['Arching the lower back to get range', 'Using momentum'],
  },
  abduction: {
    cues: ['Keep pelvis level and still', 'Lead with the heel / outer knee', 'Controlled tempo, feel the side of the hip'],
    mistakes: ['Rocking the torso', 'Rolling the hip backward'],
  },
  leg_iso: { cues: ['Full controlled range', 'Pause at peak contraction', '2–3 s lowering'], mistakes: ['Swinging the weight', 'Lifting hips off the pad'] },
  calf: { cues: ['Full stretch at the bottom', 'Rise onto the big toe', 'Pause at the top'], mistakes: ['Bouncing', 'Half reps'] },
  plyo: { cues: ['Land softly, knees over toes', 'Reset between reps if form breaks'], mistakes: ['Knees caving on landing', 'Stiff-legged landings'] },
  core_anti: { cues: ['Ribs down, glutes squeezed', 'Breathe behind the brace', 'Keep a straight line / neutral spine'], mistakes: ['Hips sagging or piking', 'Holding your breath'] },
  core_flex: { cues: ['Curl the ribs toward the pelvis', 'Exhale on the way up', 'Slow lowering'], mistakes: ['Pulling on the neck', 'Using hip flexors / momentum'] },
  core_rot: { cues: ['Rotate through the ribcage, hips steady', 'Controlled tempo', 'Exhale as you rotate'], mistakes: ['Yanking with the arms', 'Rounding the lower back'] },
  carry: { cues: ['Stand tall, shoulders down and back', 'Short quick steps', 'Brace — do not lean'], mistakes: ['Leaning toward/away from the weight', 'Shrugging'] },
  push_h: { cues: ['Shoulder blades set back and down', 'Elbows about 30–60° from the torso', 'Touch/lower under control, full lockout', 'Body in one line (push-ups)'], mistakes: ['Elbows flared to 90°', 'Bouncing off the chest', 'Hips sagging (push-ups)'] },
  fly: { cues: ['Soft bend in the elbows, fixed', 'Hug a big tree', 'Stretch only as far as the shoulder is comfortable'], mistakes: ['Turning it into a press', 'Over-stretching at the bottom'] },
  push_v: { cues: ['Ribs down, glutes tight', 'Press slightly back so the weight ends over mid-foot', 'Head through at lockout'], mistakes: ['Big lower-back arch', 'Pressing forward of the face'] },
  raise: { cues: ['Lead with the elbows', 'Stop around shoulder height', 'Slight forward lean, slow down'], mistakes: ['Shrugging traps', 'Swinging the weight up'] },
  rear: { cues: ['Pull wide, think "elbows out and back"', 'Pause and squeeze', 'Keep neck relaxed'], mistakes: ['Using lower back momentum', 'Shrugging'] },
  pull_v: { cues: ['Start by pulling shoulder blades down', 'Drive elbows toward your back pockets', 'Chest up toward the bar/handle', 'Control the way up'], mistakes: ['Leaning way back', 'Half reps', 'Shrugging at the top'] },
  pull_h: { cues: ['Neutral spine, brace', 'Pull elbow toward the hip', 'Squeeze shoulder blades, pause 1 s'], mistakes: ['Jerking with the torso', 'Shrugging', 'Rounding the back'] },
  curl: { cues: ['Elbows pinned at your sides', 'Full extension at the bottom', '2–3 s lowering'], mistakes: ['Swinging the hips', 'Elbows drifting forward'] },
  ext: { cues: ['Upper arm still', 'Full lockout and squeeze', 'Controlled stretch'], mistakes: ['Elbows flaring out', 'Using shoulders to move the weight'] },
  cardio_steady: { cues: ['Conversational pace (RPE 5–6)', 'Relaxed shoulders, steady breathing', 'Good posture — no hanging on rails'], mistakes: ['Starting too fast', 'Holding the handrails on incline walks'] },
  cardio_interval: { cues: ['Hard but repeatable work bouts', 'Full recovery during rest', 'Warm up first'], mistakes: ['Sacrificing form when tired', 'Skipping warm-up'] },
};

const SPECIFIC_CUES = {
  bb_hip_thrust: { cues: ['Pad the bar, bar over hip crease'] },
  kb_swing: { cues: ['Hike the bell back like a football snap', 'Snap hips — arms are just ropes', 'Bell floats to chest height'], mistakes: ['Squatting the swing', 'Lifting with the arms'] },
  bb_deadlift: { cues: ['Bar over mid-foot', 'Take the slack out before pulling', 'Push the floor away'] },
  bulgarian_split_squat: { cues: ['Rear foot laces down on bench', 'Most weight on the front leg'] },
  plank: { cues: ['Elbows under shoulders', 'Squeeze glutes and quads'] },
  pushup: { cues: ['Hands just outside shoulders'] },
  lat_pulldown: { cues: ['Thighs locked under the pad'] },
};

function defaultYoutube(name) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(name + ' exercise form')}`;
}

export function makeExercise(row) {
  const [id, name, areas, pattern, role, equip, diff, stressStr, type, load, muscles, pose] = row;
  const { stress, tags } = parseStress(stressStr);
  const base = PATTERN_CUES[pattern] || { cues: [], mistakes: [] };
  const spec = SPECIFIC_CUES[id] || {};
  return {
    id,
    name,
    areas: areas.split(' '),
    pattern,
    role,
    equip: equip.split(' ').map((g) => g.split('|')),
    difficulty: diff,
    stress,
    tags,
    type,
    load: load ? { ratio: load[0], lb: load[1] } : null,
    muscles,
    pose: pose || null,
    gluteCategory: gluteCategoryFor(id, pattern, type),
    cues: [...(spec.cues || []), ...base.cues],
    mistakes: [...(spec.mistakes || []), ...base.mistakes],
    youtube: defaultYoutube(name),
    builtIn: true,
  };
}

export const EXERCISES = ROWS.map(makeExercise);
export const EXERCISE_MAP = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
export { PATTERN_CUES };
