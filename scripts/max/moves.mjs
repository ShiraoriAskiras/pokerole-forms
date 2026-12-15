import { MODULE_ID } from '../constants.mjs';

export const MAX_MOVES = {
  bug:      { key: 'Flutterby',  effect: { stat: 'special',   amount: -1, affects: 'targets' } },
  dark:     { key: 'Darkness',   effect: { stat: 'spDef',     amount: -1, affects: 'targets' } },
  dragon:   { key: 'Wyrmwind',   effect: { stat: 'strength',  amount: -1, affects: 'targets' } },
  electric: { key: 'Lightning' },
  fairy:    { key: 'Starfall' },
  fighting: { key: 'Knuckle',    effect: { stat: 'strength',  amount: 1, affects: 'user' } },
  fire:     { key: 'Flare' },
  flying:   { key: 'Airstream',  effect: { stat: 'dexterity', amount: 1, affects: 'user' } },
  ghost:    { key: 'Phantasm',   effect: { stat: 'def',       amount: -1, affects: 'targets' } },
  grass:    { key: 'Overgrowth' },
  ground:   { key: 'Quake',      effect: { stat: 'spDef',     amount: 1, affects: 'user' } },
  ice:      { key: 'Hailstorm' },
  normal:   { key: 'Strike',     effect: { stat: 'dexterity', amount: -1, affects: 'targets' } },
  poison:   { key: 'Ooze',       effect: { stat: 'special',   amount: 1, affects: 'user' } },
  psychic:  { key: 'Mindstorm' },
  rock:     { key: 'Rockfall' },
  steel:    { key: 'Steelspike', effect: { stat: 'def',       amount: 1, affects: 'user' } },
  water:    { key: 'Geyser' }
};

const AREA_TARGETS = ['Area', 'Battlefield', "Foe's Battlefield", "Ally's Battlefield", 'Battlefield (Foes)', 'Battlefield and Area'];
const CLEARED_ATTRIBUTES = [
  'charge', 'mustRecharge', 'rampage', 'recoil', 'switcherMove', 'userFaints',
  'doubleAction', 'successiveActions', 'lethal', 'resetTerrain'
];
const FLAG = `flags.${MODULE_ID}.maxMove`;

const loc = (k) => game.i18n.localize(k);

function maxGuard(source) {
  const data = source.toObject();
  delete data._id;
  data.name = loc('PFM.Max.Move.Guard.Name');
  data.system.type = 'normal';
  data.system.category = 'support';
  data.system.target = 'Self';
  data.system.power = 0;
  data.system.effect = loc('PFM.Max.Move.Guard.Effect');
  data.system.description = data.system.effect;
  data.system.effectGroups = [{ condition: { type: 'none' }, effects: [] }];
  data.system.usedInRound = false;
  for (const k of Object.keys(data.system.attributes ?? {})) {
    if (typeof data.system.attributes[k] === 'boolean') data.system.attributes[k] = false;
  }
  data.system.attributes.shieldMove = true;
  foundry.utils.setProperty(data, FLAG, true);
  return data;
}

function maxMove(source) {
  const data = source.toObject();
  delete data._id;
  const type = data.system.type;
  const def = MAX_MOVES[type];
  const typeKey = def?.key ?? 'Generic';
  const name = loc(`PFM.Max.Move.${typeKey}.Name`);
  const text = def ? loc(`PFM.Max.Move.${typeKey}.Effect`) : '';

  data.name = `${name} (${source.name})`;
  data.system.power = (data.system.power ?? 0) + 2;
  if (!AREA_TARGETS.includes(data.system.target)) data.system.target = 'All Foes';
  const target = loc('PFM.Max.TargetText');
  data.system.effect = [target, text].filter(Boolean).join(' ');
  data.system.description = data.system.effect;
  data.system.effectGroups = [{
    condition: { type: 'none' },
    effects: def?.effect ? [{ type: 'statChange', ...def.effect }] : []
  }];
  data.system.usedInRound = false;
  for (const k of CLEARED_ATTRIBUTES) if (k in (data.system.attributes ?? {})) data.system.attributes[k] = false;
  foundry.utils.setProperty(data, FLAG, true);
  return data;
}

export function buildMaxMoves(actor) {
  const moves = actor.items.filter(i => i.type === 'move' && !i.getFlag(MODULE_ID, 'maxMove'));
  const learned = moves.filter(i => i.system?.learned);
  const base = learned.length ? learned : moves;
  const out = [];
  let guard = false;
  for (const m of base) {
    if (m.system?.category === 'support') {
      if (!guard) out.push(maxGuard(m));
      guard = true;
    } else {
      out.push(maxMove(m));
    }
  }
  return { originals: moves, created: out.map(d => ({ ...d, system: { ...d.system, learned: true } })) };
}
