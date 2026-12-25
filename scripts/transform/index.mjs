import { MODULE_ID } from '../constants.mjs';
import { hudColumn } from '../shared/hud.mjs';
import { dittoOn } from '../settings.mjs';
import { registerGMHandler, runAsGM } from '../shared/gm.mjs';
import { tokensOf } from '../illusion/state.mjs';
import { transformInto, revertTransform } from './core.mjs';
import { canTransform, getTransform, mayTransform } from './state.mjs';

const loc = (k) => game.i18n.localize(k);

const handlers = {
  async transform({ dittoUuid, targetUuid }, userId) {
    const ditto = fromUuidSync(dittoUuid);
    const target = fromUuidSync(targetUuid);
    if (!ditto?.actor || !target?.actor || !mayTransform(game.users.get(userId), ditto.actor)) return { ok: false };
    try {
      return { ok: await transformInto(ditto, target) };
    } catch (err) {
      console.error('pokerole-forms |', err);
      ui.notifications.error(`${game.i18n.localize('PFM.Transform.Failed')} ${err?.message ?? ''}`);
      return { ok: false, error: String(err?.message ?? err) };
    }
  },
  async revertTransform({ dittoUuid }, userId) {
    const ditto = fromUuidSync(dittoUuid);
    if (!ditto?.actor || !mayTransform(game.users.get(userId), ditto.actor)) return { ok: false };
    return { ok: await revertTransform(ditto.actor) };
  }
};

export const requestTransform = (dittoToken, targetToken) =>
  runAsGM('transform', { dittoUuid: dittoToken.uuid, targetUuid: targetToken.uuid });
export const requestRevert = (dittoToken) =>
  runAsGM('revertTransform', { dittoUuid: dittoToken.uuid });

function onRenderTokenHUD(hud, html) {
  if (!dittoOn()) return;
  const token = hud.object;
  const actor = token?.actor;
  if (!canTransform(actor) || !mayTransform(game.user, actor)) return;
  const col = hudColumn(html);
  if (!col) return;

  const active = !!getTransform(actor);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `control-icon pfm-hud-transform${active ? ' active' : ''}`;
  btn.dataset.tooltip = loc(active ? 'PFM.Transform.HudRevert' : 'PFM.Transform.HudTransform');
  btn.innerHTML = `<i class="fa-solid ${active ? 'fa-rotate-left' : 'fa-shuffle'}"></i>`;
  btn.addEventListener('click', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (active) {
      await requestRevert(token.document);
    } else {
      const targets = [...game.user.targets].filter(t => t.id !== token.id);
      if (targets.length !== 1) return ui.notifications.warn(loc('PFM.Transform.NeedTarget'));
      const res = await requestTransform(token.document, targets[0].document);
      if (res && res.ok === false && res.error && !game.user.isGM) {
        ui.notifications.error(`${loc('PFM.Transform.Failed')} ${res.error}`);
      }
    }
    hud.close?.();
  });
  col.append(btn);
}

const isPrimaryGM = () => game.users.activeGM?.isSelf;

function onDeleteToken(tokenDoc) {
  if (!dittoOn() || !isPrimaryGM() || !tokenDoc.actorLink) return;
  const actor = game.actors.get(tokenDoc.actorId);
  if (getTransform(actor) && !tokensOf(actor).length) revertTransform(actor);
}

async function onDeleteCombat(combat) {
  if (!dittoOn() || !isPrimaryGM()) return;
  const done = new Set();
  for (const c of combat.combatants) {
    const actor = c.actor;
    if (!actor || done.has(actor.uuid) || !getTransform(actor)) continue;
    done.add(actor.uuid);
    await revertTransform(actor);
  }
}

export function registerTransform() {
  Hooks.on('renderTokenHUD', onRenderTokenHUD);
  Hooks.on('deleteToken', onDeleteToken);
  Hooks.on('deleteCombat', onDeleteCombat);
  for (const [type, fn] of Object.entries(handlers)) registerGMHandler(type, fn);
}

export const transformApi = {
  transform: requestTransform,
  revert: requestRevert,
  getState: getTransform,
  canTransform
};
