import { EQUIPMENT } from '../data/exercises.js';

export function expandEquipment(list = []) {
  const set = new Set(list);
  set.add('bodyweight');
  if (set.has('gym')) EQUIPMENT.forEach((e) => set.add(e.id));
  return set;
}

export function hasEquipment(ex, available) {
  const set = available instanceof Set ? available : expandEquipment(available);
  return ex.equip.every((group) => group.some((g) => set.has(g)));
}

export function missingEquipment(ex, available) {
  const set = available instanceof Set ? available : expandEquipment(available);
  return ex.equip.filter((group) => !group.some((g) => set.has(g))).map((g) => g.join(' or '));
}
