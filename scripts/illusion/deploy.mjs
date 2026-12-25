import { MODULE_ID } from '../constants.mjs';
import { applyIllusion, revertIllusion } from './core.mjs';
import { IllusionChooser } from './chooser.mjs';
import { isCombatAllowed } from './allowed.mjs';
import { captureLook, lookToUpdate } from '../shared/look.mjs';
import { combatRunningOn, getState } from './state.mjs';
import { illusionOn } from '../settings.mjs';
import { onRequest, requestFromUser } from '../socket.mjs';

export async function runDeployPrompt(actor) {
  if (!actor) return { ok: false };
  const res = await IllusionChooser.wait({ actor, mode: 'deploy' });
  if (!res) return { ok: false };
  if (res.action === 'true') await revertIllusion(actor);
  else if (res.action === 'apply') await applyIllusion(actor, res.template);
  return { ok: true };
}

async function restrictedDeploy(base, scene, data) {
  const owner = game.users.find(u => u.active && !u.isGM && base.testUserPermission(u, 'OWNER'));
  const res = (!owner || owner.isSelf)
    ? await runDeployPrompt(base)
    : await requestFromUser(owner.id, 'deployPrompt', { actorUuid: base.uuid });

  if (!res?.ok) {
    if (res?.timeout) ui.notifications.warn(game.i18n.localize('PFM.Deploy.Timeout'));
    return;
  }

  const fresh = game.actors.get(base.id) ?? base;
  const look = captureLook(fresh.prototypeToken);
  const tokenData = foundry.utils.mergeObject(data, foundry.utils.expandObject(lookToUpdate(look, data)), { inplace: false });
  const st = getState(fresh);
  if (st?.original?.prototype) foundry.utils.setProperty(tokenData, `flags.${MODULE_ID}.originalLook`, st.original.prototype);
  else if (tokenData.flags?.[MODULE_ID]) delete tokenData.flags[MODULE_ID].originalLook;

  await scene.createEmbeddedDocuments('Token', [tokenData], { [MODULE_ID]: { skip: true } });
}

function onPreCreateToken(doc, data, options, userId) {
  if (userId !== game.user.id || options?.[MODULE_ID]?.skip || !illusionOn()) return;
  const base = game.actors.get(doc.actorId);
  const actor = doc.actorLink ? base : (doc.actor ?? base);
  const st = getState(actor);
  if (!st) return;

  if (!doc.getFlag(MODULE_ID, 'originalLook') && st.original?.prototype) {
    doc.updateSource({ [`flags.${MODULE_ID}.originalLook`]: st.original.prototype });
  }

  const scene = doc.parent;
  if (!base || game.settings.get(MODULE_ID, 'illusionCombatFree')) return;
  if (!combatRunningOn(scene) || isCombatAllowed(base, st.template)) return;

  const tokenData = doc.toObject();
  delete tokenData._id;
  restrictedDeploy(base, scene, tokenData);
  return false;
}

export function registerDeployHooks() {
  Hooks.on('preCreateToken', onPreCreateToken);
  onRequest('deployPrompt', async ({ actorUuid }) => runDeployPrompt(fromUuidSync(actorUuid)));
}
