import { MODULE_ID, PA } from '../constants.mjs';
import { captureLook, lookToUpdate, TEXTURE_DEFAULTS } from '../shared/look.mjs';
import { syncCombatants } from '../shared/combatants.mjs';
import { postFormChat } from '../shared/chat.mjs';
import { playMegaBurst } from '../shared/fx.mjs';
import { apparentShiny, baseActorOf, tokensOf } from '../illusion/state.mjs';
import {
  getMega, getMegaForms, variantOf, CRY_PREFIX, trainerKey, trainerActorOf, keyStoneNames, combatOf
} from './state.mjs';

const delKey = (path, key) => {
  const F = foundry.data.operators?.ForcedDeletion;
  return F ? { [`${path}.${key}`]: new F() } : { [`${path}.-=${key}`]: null };
};

const ATTRS = ['strength', 'dexterity', 'vitality', 'special', 'insight'];
const TYPE_KEYS = ['type1', 'type2', 'type3', 'hasThirdType'];
const COPY_FLAG = `flags.${MODULE_ID}.megaCopy`;

function copyItem(item) {
  const data = item.toObject();
  delete data._id;
  if (data.type === 'move') data.system.usedInRound = false;
  foundry.utils.setProperty(data, COPY_FLAG, true);
  return data;
}

export function checkRequirements(actor, profile, tokenDoc, ctx = {}) {
  const reasons = [];
  if ((actor.system?.will?.value ?? 0) < 1) reasons.push('Will');
  if (!game.settings.get(MODULE_ID, 'megaCheckRequirements')) return reasons;

  if (profile.stone) {
    const held = actor.items.get(actor.system?.activeItem);
    if (!held || !held.name.toLowerCase().includes(profile.stone.toLowerCase())) reasons.push('Stone');
  }
  const base = baseActorOf(actor);
  const trainer = ctx.trainer ?? trainerActorOf(base);
  const names = keyStoneNames();
  if (trainer && names.length && !trainer.items.some(i => names.some(n => i.name.toLowerCase().includes(n)))) {
    reasons.push('KeyStone');
  }
  const combat = combatOf(tokenDoc);
  const used = combat?.getFlag(MODULE_ID, 'megaUsed')?.[trainerKey(base)];
  if (used && used !== base.uuid) reasons.push('Once');
  return reasons;
}

function megaLook(template, variant, shiny, dex) {
  const api = game.modules.get(PA)?.active ? game.modules.get(PA).api : null;
  const res = api?.PokemonSheets?.getPokemon?.({ dex, shiny, mega: variant });
  if (res?.img && res.img.includes('_MEGA')) {
    const ch = foundry.utils.expandObject(res.settings ?? {});
    return {
      name: null,
      texture: { ...TEXTURE_DEFAULTS, ...(ch.texture ?? {}), src: res.img },
      at: ch.flags?.['dylans-animated-tokens'] ?? null
    };
  }
  return { ...captureLook(template.prototypeToken), name: null };
}

export async function megaEvolve(tokenDoc, profileId, { force = false } = {}) {
  const actor = tokenDoc?.actor;
  if (!actor) return { ok: false };
  if (getMega(actor)) return { ok: false, reasons: ['Already'] };
  if (actor.getFlag(MODULE_ID, 'max')?.active) return { ok: false, reasons: ['Max'] };
  const profile = getMegaForms(actor).find(p => p.id === profileId);
  const template = profile ? await fromUuid(profile.templateUuid) : null;
  if (!template) return { ok: false, reasons: ['NoTemplate'] };

  const base = baseActorOf(actor);
  const trainer = trainerActorOf(base);

  if (!force) {
    const reasons = checkRequirements(actor, profile, tokenDoc, { trainer });
    if (reasons.length) return { ok: false, reasons };
  }

  const combat = combatOf(tokenDoc);
  const src = actor._source.system;
  const tsrc = template._source.system;
  const variant = variantOf(template.name);
  const dex = Number(tsrc.pokedexId) || Number(src.pokedexId) || 0;
  const species = src.species || actor.name;
  const shiny = apparentShiny(actor);

  const original = {
    img: actor.img,
    prototype: actor.isToken ? null : captureLook(actor.prototypeToken),
    system: {
      attributes: Object.fromEntries(ATTRS.map(k => [k, foundry.utils.deepClone(src.attributes?.[k] ?? null)])),
      skills: foundry.utils.deepClone(src.skills ?? {}),
      baseHp: src.baseHp ?? 0,
      hp: actor.system.hp?.value ?? 0,
      will: Math.max((actor.system.will?.value ?? 0) - 1, 0),
      ailments: foundry.utils.deepClone(src.ailments ?? [])
    },
    items: []
  };
  for (const k of TYPE_KEYS) original.system[k] = src[k];

  const update = { img: template.img };
  update['system.ailments'] = [];
  for (const k of ATTRS) {
    const a = foundry.utils.deepClone(tsrc.attributes?.[k]);
    if (!a) continue;
    a.max = Math.max(a.max ?? 10, a.value ?? 0);
    update[`system.attributes.${k}`] = a;
  }
  for (const k of TYPE_KEYS) if (k in tsrc) update[`system.${k}`] = tsrc[k];
  for (const k of new Set([...Object.keys(src.skills ?? {}), ...Object.keys(tsrc.skills ?? {})])) {
    update[`system.skills.${k}`] = { min: 0, max: 5, ...(src.skills?.[k] ?? {}), value: Number(tsrc.skills?.[k]?.value) || 0 };
  }

  if (typeof tsrc.baseHp === 'number' && tsrc.baseHp > 0) update['system.baseHp'] = tsrc.baseHp;

  const look = megaLook(template, variant, shiny, dex);
  update[`flags.${MODULE_ID}.mega`] = {
    active: true,
    profileId,
    templateUuid: template.uuid,
    combatId: combat?.id ?? null,
    cry: dex ? { dex, name: CRY_PREFIX[variant] + species } : null,
    shiny,
    species: tsrc.species || template.name,
    original
  };
  if (!actor.isToken) Object.assign(update, lookToUpdate(look, actor.prototypeToken, 'prototypeToken.'));

  const tMoves = template.items.filter(i => i.type === 'move');
  const learned = tMoves.filter(i => i.system?.learned);
  const newMoves = (learned.length ? learned : tMoves).map(copyItem);
  const newAbilities = template.items.filter(i => i.type === 'ability').map(copyItem);
  const replace = [...(newMoves.length ? ['move'] : []), ...(newAbilities.length ? ['ability'] : [])];
  const own = actor.items.filter(i => replace.includes(i.type));
  original.items = own.map(i => i.toObject());

  await actor.update(update);
  if (own.length) await actor.deleteEmbeddedDocuments('Item', own.map(i => i.id));
  if (newMoves.length || newAbilities.length) await actor.createEmbeddedDocuments('Item', [...newMoves, ...newAbilities]);
  await actor.update({ 'system.hp.value': actor.system.hp.max, 'system.will.value': actor.system.will.max });

  const tokens = tokensOf(actor);
  for (const t of tokens) {
    const u = lookToUpdate(look, t);
    if (!t.getFlag(MODULE_ID, 'megaLook')) u[`flags.${MODULE_ID}.megaLook`] = { ...captureLook(t), tint: t.texture?.tint ?? '#ffffff' };
    await t.update(u);
  }
  await syncCombatants(tokens);
  playMegaBurst(tokenDoc);

  if (combat) {
    const used = foundry.utils.deepClone(combat.getFlag(MODULE_ID, 'megaUsed') ?? {});
    used[trainerKey(base)] = base.uuid;
    await combat.setFlag(MODULE_ID, 'megaUsed', used);
  }
  await postFormChat('megaEvolved', { name: actor.name }, actor);
  return { ok: true };
}

export async function revertMega(actor) {
  const st = getMega(actor);
  if (!st) return false;
  const o = st.original ?? {};
  const fainted = (actor.system.hp?.value ?? 0) <= 0;

  const update = { [`flags.${MODULE_ID}.mega`]: null };
  if (o.img) update.img = o.img;
  for (const [k, v] of Object.entries(o.system?.attributes ?? {})) if (v) update[`system.attributes.${k}`] = v;
  for (const [k, v] of Object.entries(o.system?.skills ?? {})) if (v) update[`system.skills.${k}`] = v;
  for (const k of TYPE_KEYS) if (k in (o.system ?? {})) update[`system.${k}`] = o.system[k];
  if ('baseHp' in (o.system ?? {})) update['system.baseHp'] = o.system.baseHp;
  update['system.ailments'] = o.system?.ailments ?? [];
  if (!actor.isToken && o.prototype) Object.assign(update, lookToUpdate({ ...o.prototype, name: null }, actor.prototypeToken, 'prototypeToken.'));
  await actor.update(update);

  const copies = actor.items.filter(i => i.getFlag(MODULE_ID, 'megaCopy')).map(i => i.id);
  if (copies.length) await actor.deleteEmbeddedDocuments('Item', copies);
  const missing = (o.items ?? []).filter(d => !actor.items.has(d._id));
  if (missing.length) await actor.createEmbeddedDocuments('Item', missing, { keepId: true });

  await actor.update({
    'system.hp.value': fainted ? 0 : (o.system?.hp ?? actor.system.hp.value),
    'system.will.value': o.system?.will ?? actor.system.will.value
  });

  const tokens = tokensOf(actor).filter(t => t.getFlag(MODULE_ID, 'megaLook'));
  for (const t of tokens) {
    const look = t.getFlag(MODULE_ID, 'megaLook');
    await t.update({
      ...lookToUpdate({ ...look, name: null }, t),
      'texture.tint': look.tint ?? '#ffffff',
      ...delKey(`flags.${MODULE_ID}`, 'megaLook')
    });
  }
  await syncCombatants(tokens);

  await postFormChat('megaEnded', { name: actor.name }, actor);
  return true;
}
