import { MODULE_ID, PA } from '../constants.mjs';
import { teamTrainerOf } from '../illusion/state.mjs';

export function getMega(actor) {
  const st = actor?.getFlag?.(MODULE_ID, 'mega');
  return st?.active ? st : null;
}

export function getMegaForms(actor) {
  return actor?.getFlag?.(MODULE_ID, 'megaForms') ?? [];
}

export const isMegaTemplate = (actor) => !!actor?.flags?.[MODULE_ID]?.megaTemplate;

export function variantOf(name) {
  const n = String(name ?? '');
  if (/\bX\b/.test(n) || /mega[\s-]*x\b/i.test(n)) return 'MEGA_X';
  if (/\bY\b/.test(n) || /mega[\s-]*y\b/i.test(n)) return 'MEGA_Y';
  return 'MEGA';
}

export const CRY_PREFIX = { MEGA: 'Mega ', MEGA_X: 'Mega X ', MEGA_Y: 'Mega Y ' };

function ownerUser(base) {
  return game.users.find(u => !u.isGM && base.testUserPermission(u, 'OWNER')) ?? null;
}

export function trainerKey(base) {
  const owner = ownerUser(base);
  if (owner) return `user:${owner.id}`;
  const team = teamTrainerOf(base);
  if (team) return `trainer:${team.uuid}`;
  const tid = base.getFlag?.(PA, 'trainerId');
  if (tid) return `trainer:${tid}`;
  return `actor:${base.id}`;
}

export function trainerActorOf(base) {
  const owner = ownerUser(base);
  if (owner?.character) return owner.character;
  const team = teamTrainerOf(base);
  if (team) return team;
  const tid = base.getFlag?.(PA, 'trainerId');
  if (!tid) return null;
  return game.actors.get(tid) ?? (String(tid).includes('.') ? fromUuidSync(tid) : null) ?? null;
}

export function keyStoneNames() {
  return String(game.settings.get(MODULE_ID, 'keyStoneNames') ?? '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
}

export function combatOf(tokenDoc) {
  return game.combats.find(c => c.started && c.combatants.some(cb => cb.tokenId === tokenDoc.id))
    ?? game.combats.find(c => c.started && (!c.scene || c.scene.id === tokenDoc.parent?.id))
    ?? null;
}
