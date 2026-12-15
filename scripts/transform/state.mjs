import { MODULE_ID } from '../constants.mjs';

export function getTransform(actor) {
  const st = actor?.getFlag?.(MODULE_ID, 'transform');
  return st?.active ? st : null;
}

function transformNames() {
  return new Set(String(game.settings.get(MODULE_ID, 'transformNames') ?? '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
}

const DITTO_DEX = 132;

export function canTransform(actor) {
  if (!actor || actor.type !== 'pokemon') return false;
  if (getTransform(actor)) return true;
  if (Number(actor.system?.pokedexId) === DITTO_DEX) return true;
  const names = transformNames();
  return actor.items.some(i => ['move', 'ability'].includes(i.type) && (
    names.has(String(i.name ?? '').toLowerCase()) ||
    names.has(String(i.flags?.babele?.originalName ?? '').toLowerCase())
  ));
}

export function mayTransform(user, actor) {
  if (!user || !actor) return false;
  if (user.isGM) return true;
  return game.settings.get(MODULE_ID, 'dittoPlayers') && actor.testUserPermission(user, 'OWNER');
}
