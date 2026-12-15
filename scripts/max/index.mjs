import { MODULE_ID } from '../constants.mjs';
import { hudColumn } from '../shared/hud.mjs';
import { maxOn } from '../settings.mjs';
import { registerGMHandler, runAsGM } from '../shared/gm.mjs';
import { tokensOf } from '../illusion/state.mjs';
import { dynamax, revertMax, trackExtraHp } from './core.mjs';
import { getMax, getMaxProfile } from './state.mjs';

const loc = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ''));
const { DialogV2 } = foundry.applications.api;

const canUse = (user, actor) => !!user && !!actor && (user.isGM || actor.testUserPermission(user, 'OWNER'));
const isPrimaryGM = () => game.users.activeGM?.isSelf;

const handlers = {
  async dynamax({ tokenUuid, giga, force }, userId) {
    const token = fromUuidSync(tokenUuid);
    const user = game.users.get(userId);
    if (!canUse(user, token?.actor)) return { ok: false };
    return dynamax(token, { giga: !!giga, force: !!force && user.isGM });
  },
  async maxRevert({ actorUuid }, userId) {
    const actor = fromUuidSync(actorUuid);
    if (!game.users.get(userId)?.isGM || !actor) return { ok: false };
    return { ok: await revertMax(actor) };
  }
};

async function requestDynamax(tokenDoc) {
  const actor = tokenDoc.actor;
  let giga = false;
  if (getMaxProfile(actor).giga) {
    const choice = await DialogV2.wait({
      window: { title: loc('PFM.Max.ChooseTitle'), icon: 'fa-solid fa-up-right-and-down-left-from-center' },
      content: `<p>${loc('PFM.Max.ChooseText')}</p>`,
      buttons: [
        { action: 'dyna', label: loc('PFM.Max.Dynamax'), default: true },
        { action: 'giga', label: loc('PFM.Max.Gigamax') }
      ],
      rejectClose: false
    });
    if (!choice) return;
    giga = choice === 'giga';
  }
  let res = await runAsGM('dynamax', { tokenUuid: tokenDoc.uuid, giga });
  if (res?.ok || !res?.reasons?.length) return;
  const hard = res.reasons.some(r => ['Already', 'Mega', 'Fainted'].includes(r));
  const text = res.reasons.map(r => loc(`PFM.Max.Reason.${r}`));
  if (!game.user.isGM || hard) {
    ui.notifications.warn(`${loc('PFM.Max.Blocked')} ${text.join(' ')}`);
    return;
  }
  const go = await DialogV2.confirm({
    window: { title: loc('PFM.Max.Title') },
    content: `<p>${loc('PFM.Max.ForceText')}</p><ul>${text.map(t => `<li>${t}</li>`).join('')}</ul>`,
    rejectClose: false
  });
  if (go) res = await runAsGM('dynamax', { tokenUuid: tokenDoc.uuid, giga, force: true });
}

function onRenderTokenHUD(hud, html) {
  if (!maxOn()) return;
  const token = hud.object;
  const actor = token?.actor;
  if (!actor || actor.type !== 'pokemon' || !canUse(game.user, actor)) return;
  const st = getMax(actor);
  if (st && !game.user.isGM) return;
  const col = hudColumn(html);
  if (!col) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `control-icon pfm-hud-max${st ? ' active' : ''}`;
  btn.dataset.tooltip = loc(st ? 'PFM.Max.HudEnd' : 'PFM.Max.HudStart');
  btn.innerHTML = '<i class="fa-solid fa-up-right-and-down-left-from-center"></i>';
  btn.addEventListener('click', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    hud.close?.();
    if (st) await runAsGM('maxRevert', { actorUuid: actor.uuid });
    else await requestDynamax(token.document);
  });
  col.append(btn);
}

function onRenderActorSheet(app, element) {
  if (!maxOn()) return;
  const actor = app.document;
  if (!actor?.isOwner || actor.type !== 'pokemon' || actor.flags?.[MODULE_ID]?.megaTemplate) return;
  const host = (element instanceof HTMLElement ? element : element?.[0])
    ?.querySelector('section[data-tab="biography"] aside.species-data');
  if (!host) return;
  host.querySelector(':scope > .pfm-max')?.remove();

  const st = getMax(actor);
  const profile = getMaxProfile(actor);
  const gm = game.user.isGM;
  const status = st
    ? `<p class="pfm-status">${loc(st.giga ? 'PFM.Max.ActiveGiga' : 'PFM.Max.ActiveDyna', { hp: String(st.extraHp ?? 0) })}</p>`
    : '';
  const fs = document.createElement('fieldset');
  fs.className = 'pfm-max';
  fs.innerHTML = `
    <legend><i class="fa-solid fa-up-right-and-down-left-from-center"></i> ${loc('PFM.Max.Title')}</legend>
    ${status}
    <label class="pfm-check"><input type="checkbox" data-pfm="giga" ${profile.giga ? 'checked' : ''} ${gm ? '' : 'disabled'}> ${loc('PFM.Max.GigaAllowed')}</label>
    ${profile.giga ? `<div class="pfm-max-img">
      <input type="text" data-pfm="gigaImg" value="${esc(profile.gigaImg)}" placeholder="${esc(loc('PFM.Max.GigaImgPlaceholder'))}" ${gm ? '' : 'disabled'} data-tooltip="${esc(loc('PFM.Max.GigaImgHint'))}">
      ${gm ? '<a data-pfm="pick"><i class="fa-solid fa-file-import"></i></a>' : ''}
    </div>` : ''}`;
  const save = (data) => actor.setFlag(MODULE_ID, 'maxProfile', { ...getMaxProfile(actor), ...data });
  const stop = (el) => { el?.addEventListener('input', e => e.stopPropagation()); };
  const giga = fs.querySelector('[data-pfm="giga"]');
  stop(giga);
  giga.addEventListener('change', (ev) => { ev.stopPropagation(); save({ giga: giga.checked }); });
  const img = fs.querySelector('[data-pfm="gigaImg"]');
  stop(img);
  img?.addEventListener('change', (ev) => { ev.stopPropagation(); save({ gigaImg: img.value.trim() }); });
  fs.querySelector('[data-pfm="pick"]')?.addEventListener('click', () => {
    new foundry.applications.apps.FilePicker.implementation({
      type: 'image', current: profile.gigaImg ?? '', callback: (path) => save({ gigaImg: path })
    }).render(true);
  });
  host.append(fs);
}

function onPreUpdate(actor, changes) {
  if (maxOn()) trackExtraHp(actor, changes);
}

const ending = new Set();

async function onUpdate(actor, changes, options, userId) {
  if (!maxOn() || userId !== game.user.id || !actor) return;
  const hp = foundry.utils.getProperty(changes, 'system.hp.value');
  if (hp === undefined || hp > 0 || !getMax(actor) || ending.has(actor.uuid)) return;
  ending.add(actor.uuid);
  try { await revertMax(actor, { reason: 'fainted' }); } finally { ending.delete(actor.uuid); }
}

function maxActorsOf(combat) {
  const actors = [
    ...game.actors.contents,
    ...game.scenes.contents.flatMap(s => s.tokens.filter(t => !t.actorLink && t.actor).map(t => t.actor))
  ];
  return actors.filter(a => getMax(a)?.combatId === combat.id);
}

async function onUpdateCombat(combat, changes) {
  if (!maxOn() || !isPrimaryGM() || !('round' in changes)) return;
  const rounds = Number(game.settings.get(MODULE_ID, 'maxDuration')) || 3;
  for (const actor of maxActorsOf(combat)) {
    const st = getMax(actor);
    if (st.startRound !== null && combat.round >= st.startRound + rounds) await revertMax(actor);
  }
}

async function onDeleteCombat(combat) {
  if (!maxOn() || !isPrimaryGM()) return;
  for (const actor of maxActorsOf(combat)) await revertMax(actor);
}

function onDeleteToken(tokenDoc) {
  if (!maxOn() || !isPrimaryGM() || !tokenDoc.actorLink) return;
  const actor = game.actors.get(tokenDoc.actorId);
  if (getMax(actor) && !tokensOf(actor).length) revertMax(actor);
}

export function registerMax() {
  Hooks.on('renderTokenHUD', onRenderTokenHUD);
  Hooks.on('renderPokeroleActorSheet', onRenderActorSheet);
  Hooks.on('preUpdateActor', (actor, changes) => onPreUpdate(actor, changes));
  Hooks.on('preUpdateActorDelta', (delta, changes) => onPreUpdate(delta.parent?.actor, changes));
  Hooks.on('updateActor', (actor, changes, options, userId) => onUpdate(actor, changes, options, userId));
  Hooks.on('updateActorDelta', (delta, changes, options, userId) => onUpdate(delta.parent?.actor, changes, options, userId));
  Hooks.on('updateCombat', onUpdateCombat);
  Hooks.on('deleteCombat', onDeleteCombat);
  Hooks.on('deleteToken', onDeleteToken);
  for (const [type, fn] of Object.entries(handlers)) registerGMHandler(type, fn);
}

export const maxApi = {
  start: requestDynamax,
  revert: (actor) => runAsGM('maxRevert', { actorUuid: actor.uuid }),
  getState: getMax
};
