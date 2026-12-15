import { MODULE_ID } from '../constants.mjs';
import { captureLook, lookToUpdate } from '../shared/look.mjs';
import { getState, tokensOf } from './state.mjs';
import { syncCombatants } from '../shared/combatants.mjs';
import { postFormChat } from '../shared/chat.mjs';

const delKey = (path, key) => {
  const F = foundry.data.operators?.ForcedDeletion;
  return F ? { [`${path}.${key}`]: new F() } : { [`${path}.-=${key}`]: null };
};

function groupByScene(tokens) {
  const map = new Map();
  for (const t of tokens) {
    const scene = t.parent;
    if (!scene) continue;
    if (!map.has(scene)) map.set(scene, []);
    map.get(scene).push(t);
  }
  return map;
}

async function updateTokenLooks(actor, lookFor, entering) {
  const tokens = tokensOf(actor);
  for (const [scene, list] of groupByScene(tokens)) {
    const updates = [];
    for (const t of list) {
      const look = lookFor(t);
      if (!look) continue;
      const u = { _id: t.id, ...lookToUpdate(look, t) };
      if (entering) {
        if (!t.getFlag(MODULE_ID, 'originalLook')) u[`flags.${MODULE_ID}.originalLook`] = captureLook(t);
      } else {
        Object.assign(u, delKey(`flags.${MODULE_ID}`, 'originalLook'));
      }
      updates.push(u);
    }
    if (updates.length) await scene.updateEmbeddedDocuments('Token', updates);
  }
  await syncCombatants(tokens);
}

export async function applyIllusion(actor, template) {
  if (!actor || !template) return;
  const st = getState(actor);
  const original = st?.original ?? {
    name: actor.name,
    img: actor.img,
    prototype: actor.isToken ? null : captureLook(actor.prototypeToken)
  };
  const look = { ...template.look, name: template.name };
  const update = {
    name: template.name,
    [`flags.${MODULE_ID}.illusion`]: { active: true, template, original }
  };
  if (template.img) update.img = template.img;
  if (!actor.isToken) Object.assign(update, lookToUpdate(look, actor.prototypeToken, 'prototypeToken.'));
  await actor.update(update);
  await updateTokenLooks(actor, () => look, true);
}

export async function revertIllusion(actor) {
  const st = getState(actor);
  if (!st) return false;
  const o = st.original ?? {};
  const update = { [`flags.${MODULE_ID}.illusion`]: null };
  if (o.name) update.name = o.name;
  if (o.img) update.img = o.img;
  if (!actor.isToken && o.prototype) Object.assign(update, lookToUpdate(o.prototype, actor.prototypeToken, 'prototypeToken.'));
  await actor.update(update);
  await updateTokenLooks(actor, t => t.getFlag(MODULE_ID, 'originalLook') ?? o.prototype ?? null, false);
  return true;
}

export async function breakIllusion(actor) {
  const st = getState(actor);
  if (!st) return;
  const fake = st.template?.name ?? '';
  await revertIllusion(actor);
  await postFormChat('illusionBroken', { fake, real: actor.name }, actor, actor.name);
}
