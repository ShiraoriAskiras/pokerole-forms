import { applyIllusion, revertIllusion } from './core.mjs';
import { IllusionChooser } from './chooser.mjs';
import { combatRunningFor, getState, hasIllusionAbility } from './state.mjs';
import { illusionOn } from '../settings.mjs';
import { MODULE_ID } from '../constants.mjs';

const esc = (s) => Handlebars.escapeExpression(String(s ?? ''));

export async function chooseIllusion(actor) {
  const free = game.settings.get(MODULE_ID, 'illusionCombatFree');
  const mode = !free && combatRunningFor(actor) ? 'combat' : 'free';
  const res = await IllusionChooser.wait({ actor, mode });
  if (res?.action === 'apply') await applyIllusion(actor, res.template);
}

export function onRenderActorSheet(app, element) {
  if (!illusionOn()) return;
  const actor = app.document;
  if (!actor?.isOwner || actor.type !== 'pokemon') return;
  const st = getState(actor);
  if (!st && !hasIllusionAbility(actor)) return;

  const root = element instanceof HTMLElement ? element : element?.[0];
  const host = root?.querySelector('section[data-tab="biography"] aside.species-data');
  if (!host) return;
  host.querySelector(':scope > .pfm-illusion')?.remove();

  const fs = document.createElement('fieldset');
  fs.className = 'pfm-illusion';
  const status = st
    ? game.i18n.format('PFM.Sheet.Active', { name: `<strong>${esc(st.template?.name)}</strong>` })
    : game.i18n.localize('PFM.Sheet.Inactive');
  fs.innerHTML = `
    <legend><i class="fa-solid fa-masks-theater"></i> ${game.i18n.localize('PFM.Sheet.Legend')}</legend>
    <p class="pfm-status">${status}</p>
    <div class="pfm-buttons">
      <button type="button" data-pfm="choose"><i class="fa-solid fa-wand-sparkles"></i> ${game.i18n.localize('PFM.Sheet.Choose')}</button>
      ${st ? `<button type="button" data-pfm="revert"><i class="fa-solid fa-eye"></i> ${game.i18n.localize('PFM.Sheet.Revert')}</button>` : ''}
    </div>`;
  fs.querySelector('[data-pfm="choose"]').addEventListener('click', (ev) => {
    ev.preventDefault();
    chooseIllusion(actor);
  });
  fs.querySelector('[data-pfm="revert"]')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    revertIllusion(actor);
  });
  host.append(fs);
}
