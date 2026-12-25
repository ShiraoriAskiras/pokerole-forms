import { MODULE_ID } from '../constants.mjs';
import { captureLook, lookToUpdate } from '../shared/look.mjs';
import { syncCombatants } from '../shared/combatants.mjs';
import { postFormChat } from '../shared/chat.mjs';
import { apparentCry, apparentShiny, apparentSpecies, tokensOf } from '../illusion/state.mjs';
import { getTransform } from './state.mjs';
import { WILL_BONUS_FLAG, willBonus } from '../shared/compat.mjs';

const delKey = (path, key) => {
  const F = foundry.data.operators?.ForcedDeletion;
  return F ? { [`${path}.${key}`]: new F() } : { [`${path}.-=${key}`]: null };
};

const ATTRS = ['strength', 'dexterity', 'vitality', 'special', 'insight'];
const TYPE_KEYS = ['type1', 'type2', 'type3', 'hasThirdType'];
const COPY_FLAG = `flags.${MODULE_ID}.transformCopy`;

function pokeroleSetting(key) {
  try { return game.settings.get('pokerole', key); } catch { return undefined; }
}

function hpAttribute(attrs) {
  const v = attrs.vitality?.value ?? 0;
  const i = attrs.insight?.value ?? 0;
  switch (pokeroleSetting('forceAttributeHP')) {
    case 'vitality': return v;
    case 'insight': return i;
    case 'higher': return Math.max(v, i);
    default: return pokeroleSetting('specialDefenseStat') === 'insight' ? Math.max(v, i) : v;
  }
}

function movesToCopy(target) {
  const moves = target.items.filter(i => i.type === 'move');
  const learned = moves.filter(i => i.system?.learned);
  return learned.length ? learned : moves;
}

function copyItem(item) {
  const data = item.toObject();
  delete data._id;
  if (data.type === 'move') data.system.usedInRound = false;
  foundry.utils.setProperty(data, COPY_FLAG, true);
  return data;
}

export async function transformInto(dittoToken, targetToken) {
  const actor = dittoToken?.actor;
  const target = targetToken?.actor;
  if (!actor || !target || actor === target) return false;
  if (target.getFlag(MODULE_ID, 'max')?.active) {
    ui.notifications.warn(game.i18n.localize('PFM.Transform.NoMaxTarget'));
    return false;
  }
  if (getTransform(actor)) await revertTransform(actor, { silent: true });

  const copyTypes = game.settings.get(MODULE_ID, 'dittoCopyTypes');
  const copyAbility = game.settings.get(MODULE_ID, 'dittoCopyAbility');
  const copySkills = game.settings.get(MODULE_ID, 'dittoCopySkills');
  const keepHpWill = game.settings.get(MODULE_ID, 'dittoKeepHpWill');

  const src = actor._source.system;
  const tsrc = target._source.system;

  const original = {
    img: actor.img,
    system: {
      attributes: Object.fromEntries(ATTRS.map(k => [k, foundry.utils.deepClone(src.attributes?.[k] ?? null)])),
      baseHp: src.baseHp ?? 0,
      willbonus: willBonus(actor)
    },
    items: []
  };
  if (copyTypes) for (const k of TYPE_KEYS) original.system[k] = src[k];
  if (copySkills) original.system.skills = foundry.utils.deepClone(src.skills ?? {});

  const update = {};
  for (const k of ATTRS) {
    if (tsrc.attributes?.[k]) update[`system.attributes.${k}`] = foundry.utils.deepClone(tsrc.attributes[k]);
  }
  if (copyTypes) for (const k of TYPE_KEYS) update[`system.${k}`] = tsrc[k];
  if (copySkills) {
    for (const k of new Set([...Object.keys(src.skills ?? {}), ...Object.keys(tsrc.skills ?? {})])) {
      const own = src.skills?.[k] ?? {};
      update[`system.skills.${k}`] = { min: 0, max: 5, ...own, value: Number(tsrc.skills?.[k]?.value) || 0 };
    }
  }

  if (keepHpWill) {
    const newAttrs = foundry.utils.mergeObject(foundry.utils.deepClone(src.attributes), foundry.utils.deepClone(tsrc.attributes ?? {}));
    update['system.baseHp'] = Math.max(0, (src.baseHp ?? 0) + hpAttribute(src.attributes) - hpAttribute(newAttrs));
    update[`flags.${MODULE_ID}.${WILL_BONUS_FLAG}`] = willBonus(actor) + (src.attributes?.insight?.value ?? 0) - (newAttrs.insight?.value ?? 0);
  }

  update.img = target.img;
  update[`flags.${MODULE_ID}.transform`] = {
    active: true,
    sourceName: targetToken.name,
    species: apparentSpecies(target),
    cry: apparentCry(target),
    shiny: apparentShiny(target),
    original
  };

  const replaceTypes = copyAbility ? ['move', 'ability'] : ['move'];
  const own = actor.items.filter(i => replaceTypes.includes(i.type));
  original.items = own.map(i => i.toObject());
  const copies = movesToCopy(target).map(copyItem);
  if (copyAbility) copies.push(...target.items.filter(i => i.type === 'ability').map(copyItem));

  await actor.update(update);
  if (own.length) await actor.deleteEmbeddedDocuments('Item', own.map(i => i.id));
  if (copies.length) await actor.createEmbeddedDocuments('Item', copies);

  const look = { ...captureLook(targetToken), name: null };
  const tokenUpdate = {
    ...lookToUpdate(look, dittoToken),
    width: targetToken.width,
    height: targetToken.height
  };
  if (!dittoToken.getFlag(MODULE_ID, 'transformLook')) {
    tokenUpdate[`flags.${MODULE_ID}.transformLook`] = { ...captureLook(dittoToken), width: dittoToken.width, height: dittoToken.height };
  }
  await dittoToken.update(tokenUpdate);
  await syncCombatants([dittoToken]);

  await postFormChat('transformed', { ditto: actor.name, target: targetToken.name }, actor);
  return true;
}

export async function revertTransform(actor, { silent = false } = {}) {
  const st = getTransform(actor);
  if (!st) return false;
  const o = st.original ?? {};

  const update = { [`flags.${MODULE_ID}.transform`]: null };
  if (o.img) update.img = o.img;
  for (const [k, v] of Object.entries(o.system?.attributes ?? {})) if (v) update[`system.attributes.${k}`] = v;
  for (const [k, v] of Object.entries(o.system?.skills ?? {})) if (v) update[`system.skills.${k}`] = v;
  for (const k of TYPE_KEYS) if (k in (o.system ?? {})) update[`system.${k}`] = o.system[k];
  if (o.system && 'baseHp' in o.system) update['system.baseHp'] = o.system.baseHp;
  if (o.system && 'willbonus' in o.system) update[`flags.${MODULE_ID}.${WILL_BONUS_FLAG}`] = o.system.willbonus;
  await actor.update(update);

  const copies = actor.items.filter(i => i.getFlag(MODULE_ID, 'transformCopy')).map(i => i.id);
  if (copies.length) await actor.deleteEmbeddedDocuments('Item', copies);
  const missing = (o.items ?? []).filter(d => !actor.items.has(d._id));
  if (missing.length) await actor.createEmbeddedDocuments('Item', missing, { keepId: true });

  const tokens = tokensOf(actor).filter(t => t.getFlag(MODULE_ID, 'transformLook'));
  for (const t of tokens) {
    const look = t.getFlag(MODULE_ID, 'transformLook');
    await t.update({
      ...lookToUpdate({ ...look, name: null }, t),
      width: look.width ?? t.width,
      height: look.height ?? t.height,
      ...delKey(`flags.${MODULE_ID}`, 'transformLook')
    });
  }
  await syncCombatants(tokens);

  if (!silent) await postFormChat('transformEnded', { ditto: actor.name }, actor);
  return true;
}
