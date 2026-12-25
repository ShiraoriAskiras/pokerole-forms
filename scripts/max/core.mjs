import { MODULE_ID, PA, AT } from '../constants.mjs';
import { captureLook, lookToUpdate } from '../shared/look.mjs';
import { syncCombatants } from '../shared/combatants.mjs';
import { postFormChat } from '../shared/chat.mjs';
import { baseActorOf, tokensOf, ownShiny } from '../illusion/state.mjs';
import { getMega, trainerKey, trainerActorOf, combatOf } from '../mega/state.mjs';
import { getMax, getMaxProfile, bandNames } from './state.mjs';
import { buildMaxMoves } from './moves.mjs';

const delKey = (path, key) => {
  const F = foundry.data.operators?.ForcedDeletion;
  return F ? { [`${path}.${key}`]: new F() } : { [`${path}.-=${key}`]: null };
};

const GIGA_STATS = ['strength', 'special', 'dexterity', 'def', 'spDef'];

export function checkRequirements(actor, tokenDoc) {
  const reasons = [];
  if (getMax(actor)) reasons.push('Already');
  if (getMega(actor)) reasons.push('Mega');
  if ((actor.system?.hp?.value ?? 0) <= 0) reasons.push('Fainted');
  if (!game.settings.get(MODULE_ID, 'maxCheckRequirements')) return reasons;
  const base = baseActorOf(actor);
  const trainer = trainerActorOf(base);
  const names = bandNames();
  if (trainer && names.length && !trainer.items.some(i => names.some(n => i.name.toLowerCase().includes(n)))) {
    reasons.push('Band');
  }
  const combat = combatOf(tokenDoc);
  const used = combat?.getFlag(MODULE_ID, 'maxUsed')?.[trainerKey(base)];
  if (used) reasons.push('Once');
  return reasons;
}

const ATTRS = ['strength', 'dexterity', 'vitality', 'special', 'insight'];

async function maxTemplate(profile, giga) {
  const uuid = (giga && profile.gigaTemplateUuid) || profile.templateUuid;
  return uuid ? await fromUuid(uuid) : null;
}

function maxLook(tokenDoc, giga, profile, dex, shiny, template = null) {
  const look = { ...captureLook(tokenDoc), name: null };
  const factor = Number(game.settings.get(MODULE_ID, giga ? 'gigamaxScale' : 'dynamaxScale')) || 2;
  const tplSrc = template?.prototypeToken?.texture?.src || template?.img;
  if (tplSrc) {
    look.texture = { ...look.texture, src: tplSrc };
    look.at = null;
  } else if (giga) {
    const api = game.modules.get(PA)?.active ? game.modules.get(PA).api : null;
    const res = dex ? api?.PokemonSheets?.getPokemon?.({ dex, shiny, form: 'Gigantamax' }) : null;
    if (res?.img && res.img.includes('Gigantamax')) {
      const ch = foundry.utils.expandObject(res.settings ?? {});
      look.texture = { ...look.texture, ...(ch.texture ?? {}), src: res.img };
      look.at = ch.flags?.[AT] ?? null;
    } else if (profile.gigaImg) {
      look.texture = { ...look.texture, src: profile.gigaImg };
      look.at = null;
    }
  }
  look.texture.scaleX = (look.texture.scaleX ?? 1) * factor;
  look.texture.scaleY = (look.texture.scaleY ?? 1) * factor;
  return look;
}

function plusUpdates(actor, stats, amount) {
  const update = {};
  const delta = {};
  for (const s of stats) {
    const cur = actor.system?.statChanges?.[s]?.plus ?? 0;
    update[`system.statChanges.${s}.plus`] = cur + amount;
    delta[s] = amount;
  }
  return { update, delta };
}

export async function dynamax(tokenDoc, { giga = false, force = false } = {}) {
  const actor = tokenDoc?.actor;
  if (!actor) return { ok: false };
  const profile = getMaxProfile(actor);
  if (giga && !profile.giga) giga = false;
  if (!force) {
    const reasons = checkRequirements(actor, tokenDoc);
    if (reasons.length) return { ok: false, reasons };
  }

  const base = baseActorOf(actor);
  const combat = combatOf(tokenDoc);
  const extraHp = giga ? 12 : 6;
  const dex = Number(actor.system?.pokedexId) || 0;
  const shiny = ownShiny(actor);

  const template = await maxTemplate(profile, giga);
  const { originals, created: ownCreated } = buildMaxMoves(actor);
  const created = template ? buildMaxMoves(template).created : ownCreated;

  const update = {};
  const src = actor._source.system;
  const formBackup = {};
  if (template) {
    const tsrc = template._source.system;
    formBackup.attributes = Object.fromEntries(ATTRS.map(k => [k, foundry.utils.deepClone(src.attributes?.[k] ?? null)]));
    formBackup.skills = foundry.utils.deepClone(src.skills ?? {});
    for (const k of ATTRS) {
      const a = foundry.utils.deepClone(tsrc.attributes?.[k]);
      if (!a) continue;
      a.max = Math.max(a.max ?? 10, a.value ?? 0);
      update[`system.attributes.${k}`] = a;
    }
    for (const k of new Set([...Object.keys(src.skills ?? {}), ...Object.keys(tsrc.skills ?? {})])) {
      update[`system.skills.${k}`] = { min: 0, max: 5, ...(src.skills?.[k] ?? {}), value: Number(tsrc.skills?.[k]?.value) || 0 };
    }
  }
  let statDelta = {};
  if (giga) {
    const r = plusUpdates(actor, GIGA_STATS, 2);
    Object.assign(update, r.update);
    statDelta = r.delta;
  }
  const accCur = actor.system?.accuracyMod?.plus ?? 0;
  update['system.accuracyMod.plus'] = accCur + 2;

  update['system.canClash'] = false;
  update['system.canEvade'] = false;
  update['system.hp.value'] = (actor.system.hp?.value ?? 0) + extraHp;
  update[`flags.${MODULE_ID}.max`] = {
    active: true,
    giga,
    combatId: combat?.id ?? null,
    startRound: combat?.started ? combat.round : null,
    extraHp,
    statDelta,
    accDelta: 2,
    original: {
      canClash: actor.system.canClash ?? true,
      canEvade: actor.system.canEvade ?? true,
      ...formBackup,
      items: originals.map(i => i.toObject())
    }
  };

  await actor.update(update);
  if (originals.length) await actor.deleteEmbeddedDocuments('Item', originals.map(i => i.id));
  if (created.length) await actor.createEmbeddedDocuments('Item', created);

  const look = maxLook(tokenDoc, giga, profile, dex, shiny, template);
  const tu = lookToUpdate(look, tokenDoc);
  if (!tokenDoc.getFlag(MODULE_ID, 'maxLook')) tu[`flags.${MODULE_ID}.maxLook`] = captureLook(tokenDoc);
  await tokenDoc.update(tu);
  await syncCombatants([tokenDoc]);

  if (combat) {
    const used = foundry.utils.deepClone(combat.getFlag(MODULE_ID, 'maxUsed') ?? {});
    used[trainerKey(base)] = base.uuid;
    await combat.setFlag(MODULE_ID, 'maxUsed', used);
  }
  await postFormChat(giga ? 'gigamax' : 'dynamax', { name: actor.name, hp: String(extraHp) }, actor);
  return { ok: true };
}

export async function revertMax(actor, { reason = 'ended' } = {}) {
  const st = getMax(actor);
  if (!st) return false;
  const o = st.original ?? {};

  const update = { [`flags.${MODULE_ID}.max`]: null };
  update['system.canClash'] = o.canClash ?? true;
  update['system.canEvade'] = o.canEvade ?? true;
  for (const [k, v] of Object.entries(o.attributes ?? {})) if (v) update[`system.attributes.${k}`] = v;
  for (const [k, v] of Object.entries(o.skills ?? {})) if (v) update[`system.skills.${k}`] = v;
  for (const [s, amount] of Object.entries(st.statDelta ?? {})) {
    const cur = actor.system?.statChanges?.[s]?.plus ?? 0;
    update[`system.statChanges.${s}.plus`] = Math.max(0, cur - amount);
  }
  if (st.accDelta) {
    update['system.accuracyMod.plus'] = Math.max(0, (actor.system?.accuracyMod?.plus ?? 0) - st.accDelta);
  }
  const hp = actor.system.hp?.value ?? 0;
  update['system.hp.value'] = Math.max(0, hp - Math.max(0, st.extraHp ?? 0));
  await actor.update(update);

  const maxMoves = actor.items.filter(i => i.getFlag(MODULE_ID, 'maxMove')).map(i => i.id);
  if (maxMoves.length) await actor.deleteEmbeddedDocuments('Item', maxMoves);
  const missing = (o.items ?? []).filter(d => !actor.items.has(d._id));
  if (missing.length) await actor.createEmbeddedDocuments('Item', missing, { keepId: true });

  const tokens = tokensOf(actor).filter(t => t.getFlag(MODULE_ID, 'maxLook'));
  for (const t of tokens) {
    const look = t.getFlag(MODULE_ID, 'maxLook');
    await t.update({ ...lookToUpdate({ ...look, name: null }, t), ...delKey(`flags.${MODULE_ID}`, 'maxLook') });
  }
  await syncCombatants(tokens);

  await postFormChat(reason === 'fainted' ? 'maxFainted' : 'maxEnded', { name: actor.name }, actor);
  return true;
}

export function trackExtraHp(actor, changes) {
  const st = getMax(actor);
  if (!st || !foundry.utils.hasProperty(changes, 'system.hp.value')) return;
  if (foundry.utils.getProperty(changes, `flags.${MODULE_ID}.max`) === null) return;
  const oldHp = actor.system?.hp?.value ?? 0;
  const newHp = foundry.utils.getProperty(changes, 'system.hp.value');
  if (!(newHp < oldHp) || !st.extraHp) return;
  const remaining = Math.max(0, st.extraHp - (oldHp - newHp));
  foundry.utils.setProperty(changes, `flags.${MODULE_ID}.max.extraHp`, remaining);
}
