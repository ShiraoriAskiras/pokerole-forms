import { MODULE_ID } from '../constants.mjs';

export function getMax(actor) {
  const st = actor?.getFlag?.(MODULE_ID, 'max');
  return st?.active ? st : null;
}

export function getMaxProfile(actor) {
  return actor?.getFlag?.(MODULE_ID, 'maxProfile') ?? {};
}

export function bandNames() {
  return String(game.settings.get(MODULE_ID, 'dynamaxBandNames') ?? '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
}
