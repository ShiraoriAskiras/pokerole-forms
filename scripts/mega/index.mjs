import { MODULE_ID, SPECIES_PACK } from '../constants.mjs';
import { hudColumn } from '../shared/hud.mjs';
import { megaOn } from '../settings.mjs';
import { registerGMHandler, runAsGM } from '../shared/gm.mjs';
import { Picker } from '../shared/picker.mjs';
import { baseActorOf } from '../illusion/state.mjs';
import { megaEvolve, revertMega } from './core.mjs';
import { getMega, getMegaForms, isMegaTemplate } from './state.mjs';

const loc = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ''));
const { DialogV2 } = foundry.applications.api;

const canUse = (user, actor) => !!user && !!actor && (user.isGM || actor.testUserPermission(user, 'OWNER'));

async function megaFolder() {
  const existing = game.folders.find(f => f.type === 'Actor' && f.getFlag(MODULE_ID, 'megaFolder'));
  if (existing) return existing;
  return Folder.implementation.create({
    name: loc('PFM.Mega.FolderName'), type: 'Actor', color: '#6b3fa0',
    flags: { [MODULE_ID]: { megaFolder: true } }
  });
}

const handlers = {
  async megaEvolve({ tokenUuid, profileId, force }, userId) {
    const token = fromUuidSync(tokenUuid);
    const user = game.users.get(userId);
    if (!canUse(user, token?.actor)) return { ok: false };
    return megaEvolve(token, profileId, { force: !!force && user.isGM });
  },
  async megaRevert({ actorUuid }, userId) {
    const actor = fromUuidSync(actorUuid);
    if (!game.users.get(userId)?.isGM || !actor) return { ok: false };
    return { ok: await revertMega(actor) };
  },
  async megaImport({ entryUuid, pokemonUuid }, userId) {
    const pokemon = fromUuidSync(pokemonUuid);
    if (!canUse(game.users.get(userId), pokemon)) return { ok: false };
    const entry = await fromUuid(entryUuid);
    if (!entry) return { ok: false };
    const base = baseActorOf(pokemon);
    const data = entry.toObject();
    delete data._id;
    data.ownership = foundry.utils.deepClone(base.ownership);
    data.folder = (await megaFolder()).id;
    foundry.utils.setProperty(data, `flags.${MODULE_ID}.megaTemplate`, true);
    const created = await Actor.implementation.create(data);
    await addProfile(pokemon, created);
    return { ok: true, uuid: created.uuid };
  }
};

async function addProfile(pokemon, template) {
  if (!template.flags?.[MODULE_ID]?.megaTemplate) await template.setFlag(MODULE_ID, 'megaTemplate', true);
  const forms = [...getMegaForms(pokemon)];
  if (forms.some(f => f.templateUuid === template.uuid)) return;
  forms.push({ id: foundry.utils.randomID(), templateUuid: template.uuid, stone: '' });
  await pokemon.setFlag(MODULE_ID, 'megaForms', forms);
}

async function chooseProfile(actor) {
  const forms = getMegaForms(actor).filter(f => fromUuidSync(f.templateUuid));
  if (forms.length <= 1) return forms[0] ?? null;
  return DialogV2.wait({
    window: { title: loc('PFM.Mega.ChooseTitle'), icon: 'fa-solid fa-gem' },
    content: `<p>${loc('PFM.Mega.ChooseText')}</p>`,
    buttons: forms.map((f, i) => ({ action: f.id, label: fromUuidSync(f.templateUuid)?.name ?? '?', default: i === 0 })),
    rejectClose: false
  }).then(id => forms.find(f => f.id === id) ?? null);
}

export async function requestMega(tokenDoc) {
  const profile = await chooseProfile(tokenDoc.actor);
  if (!profile) return;

  const choices = { tokenUuid: tokenDoc.uuid, profileId: profile.id };

  let res = await runAsGM('megaEvolve', choices);
  if (res?.ok || !res?.reasons?.length) return;
  const list = res.reasons.map(r => `<li>${loc(`PFM.Mega.Reason.${r}`)}</li>`).join('');
  const hard = res.reasons.some(r => ['Will', 'Already', 'NoTemplate', 'Max'].includes(r));
  if (!game.user.isGM || hard) {
    ui.notifications.warn(`${loc('PFM.Mega.Blocked')} ${res.reasons.map(r => loc(`PFM.Mega.Reason.${r}`)).join(' ')}`);
    return;
  }
  const go = await DialogV2.confirm({
    window: { title: loc('PFM.Mega.Title') },
    content: `<p>${loc('PFM.Mega.ForceText')}</p><ul>${list}</ul>`,
    rejectClose: false
  });
  if (go) res = await runAsGM('megaEvolve', { ...choices, force: true });
}

export const requestMegaRevert = (actor) => runAsGM('megaRevert', { actorUuid: actor.uuid });

async function addMegaForm(actor) {
  const self = baseActorOf(actor);
  const res = await Picker.wait({
    title: 'PFM.Mega.AddTitle',
    sections: [
      {
        id: 'own', label: 'PFM.Mega.SourceOwn', icon: 'fa-solid fa-user', empty: 'PFM.Mega.EmptyOwn',
        load: async () => game.actors
          .filter(a => a.isOwner && a.type === 'pokemon' && a.id !== self?.id && (/mega/i.test(a.name) || isMegaTemplate(a)))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(a => ({ key: a.uuid, label: a.name, img: a.img }))
      },
      {
        id: 'pack', label: 'PFM.Mega.SourcePack', icon: 'fa-solid fa-book', empty: 'PFM.Mega.EmptyPack',
        load: async () => {
          const pack = game.packs.get(SPECIES_PACK);
          if (!pack) return [];
          const index = await pack.getIndex();
          return index.filter(e => /mega/i.test(e.name))
            .map(e => ({ key: e.uuid ?? `Compendium.${SPECIES_PACK}.Actor.${e._id}`, label: e.name, img: e.img }))
            .sort((a, b) => a.label.localeCompare(b.label));
        }
      }
    ]
  });
  if (!res) return;
  if (res.section === 'own') {
    const template = fromUuidSync(res.key);
    if (template) await addProfile(actor, template);
  } else {
    await runAsGM('megaImport', { entryUuid: res.key, pokemonUuid: actor.uuid });
  }
}

function onRenderTokenHUD(hud, html) {
  if (!megaOn()) return;
  const token = hud.object;
  const actor = token?.actor;
  if (!actor || actor.type !== 'pokemon' || !canUse(game.user, actor)) return;
  const active = !!getMega(actor);
  if (active ? !game.user.isGM : !getMegaForms(actor).length) return;
  const col = hudColumn(html);
  if (!col) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `control-icon pfm-hud-mega${active ? ' active' : ''}`;
  btn.dataset.tooltip = loc(active ? 'PFM.Mega.HudEnd' : 'PFM.Mega.HudEvolve');
  btn.innerHTML = '<i class="fa-solid fa-gem"></i>';
  btn.addEventListener('click', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    hud.close?.();
    if (active) await requestMegaRevert(actor);
    else await requestMega(token.document);
  });
  col.append(btn);
}

function onRenderActorSheet(app, element) {
  if (!megaOn()) return;
  const actor = app.document;
  if (!actor?.isOwner || actor.type !== 'pokemon' || isMegaTemplate(actor)) return;
  const host = (element instanceof HTMLElement ? element : element?.[0])
    ?.querySelector('section[data-tab="biography"] aside.species-data');
  if (!host) return;
  host.querySelector(':scope > .pfm-mega')?.remove();

  const st = getMega(actor);
  const forms = getMegaForms(actor);
  const rows = forms.map(f => {
    const t = fromUuidSync(f.templateUuid);
    return `<li class="pfm-mega-row" data-id="${f.id}">
      <img src="${esc(t?.img ?? 'icons/svg/hazard.svg')}" alt="">
      <span class="pfm-mega-name">${esc(t?.name ?? loc('PFM.Mega.Missing'))}</span>
      <input type="text" class="pfm-mega-stone" value="${esc(f.stone)}" placeholder="${esc(loc('PFM.Mega.StonePlaceholder'))}" data-tooltip="${esc(loc('PFM.Mega.StoneHint'))}">
      ${t ? `<a data-pfm="open" data-tooltip="${esc(loc('PFM.Mega.Open'))}"><i class="fa-solid fa-pen-to-square"></i></a>` : ''}
      <a data-pfm="remove" data-tooltip="${esc(loc('PFM.Mega.Remove'))}"><i class="fa-solid fa-trash"></i></a>
    </li>`;
  }).join('');

  const fs = document.createElement('fieldset');
  fs.className = 'pfm-mega';
  fs.innerHTML = `
    <legend><i class="fa-solid fa-gem"></i> ${loc('PFM.Mega.Title')}</legend>
    ${st ? `<p class="pfm-status">${loc('PFM.Mega.ActiveStatus')}</p>` : ''}
    ${rows ? `<ul class="pfm-mega-list">${rows}</ul>` : `<p class="pfm-status">${loc('PFM.Mega.NoForms')}</p>`}
    <div class="pfm-buttons">
      <button type="button" data-pfm="add"><i class="fa-solid fa-plus"></i> ${loc('PFM.Mega.Add')}</button>
    </div>`;

  const updateForms = (fn) => actor.setFlag(MODULE_ID, 'megaForms', fn(foundry.utils.deepClone(getMegaForms(actor))));
  fs.querySelector('[data-pfm="add"]').addEventListener('click', (ev) => { ev.preventDefault(); addMegaForm(actor); });
  for (const row of fs.querySelectorAll('.pfm-mega-row')) {
    const id = row.dataset.id;
    const form = forms.find(f => f.id === id);
    row.querySelector('[data-pfm="open"]')?.addEventListener('click', () => fromUuidSync(form.templateUuid)?.sheet?.render(true));
    row.querySelector('[data-pfm="remove"]')?.addEventListener('click', () => updateForms(list => list.filter(f => f.id !== id)));
    const stone = row.querySelector('.pfm-mega-stone');
    stone.addEventListener('change', (ev) => {
      ev.stopPropagation();
      updateForms(list => list.map(f => (f.id === id ? { ...f, stone: stone.value.trim() } : f)));
    });
    stone.addEventListener('input', ev => ev.stopPropagation());
  }
  host.append(fs);
}

function onPreCreateToken(doc) {
  const actor = doc.actorLink ? game.actors.get(doc.actorId) : doc.actor;
  const st = getMega(actor);
  if (st?.original?.prototype && !doc.getFlag(MODULE_ID, 'megaLook')) {
    doc.updateSource({ [`flags.${MODULE_ID}.megaLook`]: st.original.prototype });
  }
}

async function onDeleteCombat(combat) {
  if (!megaOn() || !game.users.activeGM?.isSelf) return;
  const actors = [
    ...game.actors.contents,
    ...combat.combatants.map(c => c.actor).filter(a => a?.isToken),
    ...(combat.scene?.tokens ?? []).filter(t => !t.actorLink && t.actor).map(t => t.actor)
  ];
  for (const actor of new Set(actors)) {
    const st = getMega(actor);
    if (st && st.combatId === combat.id) await revertMega(actor);
  }
}

export function registerMega() {
  Hooks.on('renderTokenHUD', onRenderTokenHUD);
  Hooks.on('renderPokeroleActorSheet', onRenderActorSheet);
  Hooks.on('preCreateToken', onPreCreateToken);
  Hooks.on('deleteCombat', onDeleteCombat);
  for (const [type, fn] of Object.entries(handlers)) registerGMHandler(type, fn);
}

export const megaApi = {
  evolve: requestMega,
  revert: requestMegaRevert,
  getState: getMega,
  getForms: getMegaForms
};
