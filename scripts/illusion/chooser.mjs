import { MODULE_ID } from '../constants.mjs';
import { allowedActors } from './allowed.mjs';
import { baseActorOf, getState } from './state.mjs';
import {
  fromActor, fromToken, fromSpecies, fromTrainer,
  listTrainerSprites, loadSpeciesIndex, guessRegion, paActive, REGIONS
} from './sources.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const FALLBACK_IMG = 'icons/svg/mystery-man.svg';

export class IllusionChooser extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ['pfm', 'pfm-chooser'],
    window: { title: 'PFM.Chooser.Title', icon: 'fa-solid fa-masks-theater', resizable: true },
    position: { width: 640, height: 660 },
    actions: {
      tab: IllusionChooser.#onTab,
      pick: IllusionChooser.#onPick,
      back: IllusionChooser.#onBack,
      confirm: IllusionChooser.#onConfirm,
      trueForm: IllusionChooser.#onTrueForm,
      saveCatalog: IllusionChooser.#onSaveCatalog,
      deleteCatalog: IllusionChooser.#onDeleteCatalog
    }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/chooser.hbs`, scrollable: ['.pfm-grid'] }
  };

  static wait(options) {
    const app = new this(options);
    app.render({ force: true });
    return app.result;
  }

  constructor({ actor, mode = 'free', ...options } = {}) {
    super(options);
    this.actor = actor;
    this.mode = mode;
    this.step = 'pick';
    this.activeTab = null;
    this.selection = null;
    this._entries = new Map();
    this._result = undefined;
    this.result = new Promise(resolve => (this._resolve = resolve));
  }

  get title() {
    const real = getState(this.actor)?.original?.name ?? this.actor?.name ?? '';
    const key = this.mode === 'deploy' ? 'PFM.Chooser.TitleDeploy' : 'PFM.Chooser.Title';
    return `${game.i18n.localize(key)}: ${real}`;
  }

  _tabs() {
    if (this.mode !== 'free') return [{ id: 'allowed', label: 'PFM.Tab.Allowed', icon: 'fa-solid fa-users' }];
    const tabs = [
      { id: 'own', label: 'PFM.Tab.Own', icon: 'fa-solid fa-user' },
      { id: 'scene', label: 'PFM.Tab.Scene', icon: 'fa-solid fa-map' },
      { id: 'species', label: 'PFM.Tab.Species', icon: 'fa-solid fa-paw' }
    ];
    if (paActive()) tabs.push({ id: 'trainers', label: 'PFM.Tab.Trainers', icon: 'fa-solid fa-person-hiking' });
    if (game.user.isGM || game.settings.get(MODULE_ID, 'catalog').length) {
      tabs.push({ id: 'catalog', label: 'PFM.Tab.Catalog', icon: 'fa-solid fa-bookmark' });
    }
    return tabs;
  }

  async _buildEntries(tab) {
    this._entries.clear();
    const self = baseActorOf(this.actor);
    const out = [];
    const add = (key, label, img, sub, data, extra = {}) => {
      this._entries.set(key, data);
      out.push({ key, label, img: img || FALLBACK_IMG, sub, search: `${label} ${sub ?? ''}`.toLowerCase(), ...extra });
    };
    const byName = (a, b) => a.name.localeCompare(b.name);

    switch (tab) {
      case 'allowed':
        for (const a of allowedActors(this.actor).sort(byName)) add(a.uuid, a.name, a.img, null, { kind: 'actor', uuid: a.uuid });
        break;
      case 'own':
        for (const a of game.actors.filter(a => a.isOwner && ['pokemon', 'trainer'].includes(a.type) && a.id !== self?.id && !a.flags?.[MODULE_ID]?.megaTemplate).sort(byName)) {
          add(a.uuid, a.name, a.img, game.i18n.localize(`PFM.Type.${a.type}`), { kind: 'actor', uuid: a.uuid });
        }
        break;
      case 'scene':
        for (const t of canvas?.tokens?.placeables ?? []) {
          const d = t.document;
          if (!t.visible || d.hidden) continue;
          if (d.actorLink && d.actorId === self?.id) continue;
          if (this.actor?.isToken && d.id === this.actor.token?.id) continue;
          add(d.uuid, d.name, t.actor?.img ?? d.texture?.src, null, { kind: 'token', uuid: d.uuid });
        }
        break;
      case 'species':
        for (const e of await loadSpeciesIndex()) add(`sp:${e.id}`, e.name, e.img, e.dex ? `#${e.dex}` : null, { kind: 'species', entry: e });
        break;
      case 'trainers':
        for (const t of listTrainerSprites()) add(t.path, t.label, t.profile, null, { kind: 'trainer', ...t });
        break;
      case 'catalog':
        for (const c of game.settings.get(MODULE_ID, 'catalog')) {
          add(`cat:${c.id}`, c.name, c.img, null, { kind: 'catalog', template: c }, { deletable: game.user.isGM });
        }
        break;
    }
    return out;
  }

  async _prepareContext() {
    const tabs = this._tabs();
    if (!tabs.some(t => t.id === this.activeTab)) this.activeTab = tabs[0].id;
    const ctx = {
      isPick: this.step === 'pick',
      deploy: this.mode === 'deploy',
      tabs: tabs.map(t => ({ ...t, active: t.id === this.activeTab }))
    };
    if (ctx.isPick) {
      ctx.entries = await this._buildEntries(this.activeTab);
      ctx.emptyText = `PFM.Chooser.Empty.${this.activeTab}`;
      ctx.hint = this.mode === 'deploy' ? 'PFM.Chooser.HintDeploy' : this.mode === 'combat' ? 'PFM.Chooser.HintCombat' : null;
      return ctx;
    }
    const s = this.selection;
    const sp = s.species;
    ctx.sel = {
      name: s.template?.name ?? sp?.name ?? '',
      img: s.template?.img ?? sp?.img ?? FALLBACK_IMG,
      isSpecies: s.kind === 'species',
      species: sp,
      regions: Object.fromEntries(REGIONS.map(r => [r, `PFM.Region.${r || 'none'}`])),
      genders: { '': 'PFM.Gender.none', m: 'PFM.Gender.m', f: 'PFM.Gender.f' },
      canCatalog: game.user.isGM && this.mode === 'free' && s.kind !== 'catalog'
    };
    return ctx;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const root = this.element;
    const search = root.querySelector('.pfm-search');
    if (search) {
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        for (const card of root.querySelectorAll('.pfm-card')) card.hidden = !!q && !card.dataset.search.includes(q);
      });
      search.focus();
    }
    for (const card of root.querySelectorAll('.pfm-card')) {
      card.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); card.click(); }
      });
    }
  }

  _buildTemplate() {
    const s = this.selection;
    if (!s) return null;
    const root = this.element;
    const name = root.querySelector('[name="pfmName"]')?.value?.trim();
    let tpl;
    if (s.kind === 'species') {
      tpl = fromSpecies({
        ...s.species,
        species: s.species.name,
        name: name || s.species.name,
        shiny: !!root.querySelector('[name="pfmShiny"]')?.checked,
        gender: root.querySelector('[name="pfmGender"]')?.value ?? '',
        region: root.querySelector('[name="pfmRegion"]')?.value ?? '',
        form: root.querySelector('[name="pfmForm"]')?.value?.trim() ?? ''
      });
    } else {
      tpl = foundry.utils.deepClone(s.template);
      if (name) tpl.name = name;
    }
    tpl.look.name = tpl.name;
    return tpl;
  }

  async close(options) {
    const r = await super.close(options);
    this._resolve?.(this._result);
    this._resolve = null;
    return r;
  }

  static #onTab(event, target) {
    this.activeTab = target.dataset.tab;
    this.render();
  }

  static #onPick(event, target) {
    const d = this._entries.get(target.dataset.key);
    if (!d) return;
    let sel;
    switch (d.kind) {
      case 'actor': {
        const a = fromUuidSync(d.uuid);
        if (a) sel = { kind: 'actor', template: fromActor(a) };
        break;
      }
      case 'token': {
        const t = fromUuidSync(d.uuid);
        if (t) sel = { kind: 'token', template: fromToken(t) };
        break;
      }
      case 'species':
        sel = {
          kind: 'species',
          species: { dex: d.entry.dex, name: d.entry.name, img: d.entry.img, shiny: false, gender: '', region: guessRegion(d.entry.name), form: '' }
        };
        break;
      case 'trainer':
        sel = { kind: 'trainer', template: fromTrainer(d) };
        break;
      case 'catalog':
        sel = { kind: 'catalog', template: foundry.utils.deepClone(d.template) };
        break;
    }
    if (!sel) return;
    this.selection = sel;
    this.step = 'confirm';
    this.render();
  }

  static #onBack() {
    this.step = 'pick';
    this.selection = null;
    this.render();
  }

  static #onConfirm() {
    const template = this._buildTemplate();
    if (!template) return;
    this._result = { action: 'apply', template };
    this.close();
  }

  static #onTrueForm() {
    this._result = { action: 'true' };
    this.close();
  }

  static async #onSaveCatalog() {
    if (!game.user.isGM) return;
    const tpl = this._buildTemplate();
    if (!tpl) return;
    const catalog = foundry.utils.deepClone(game.settings.get(MODULE_ID, 'catalog'));
    catalog.push({ ...tpl, id: foundry.utils.randomID(), source: 'catalog', sourceUuid: null });
    await game.settings.set(MODULE_ID, 'catalog', catalog);
    ui.notifications.info(game.i18n.format('PFM.Chooser.CatalogSaved', { name: tpl.name }));
  }

  static async #onDeleteCatalog(event, target) {
    event.stopPropagation();
    if (!game.user.isGM) return;
    const id = String(target.dataset.key ?? '').replace(/^cat:/, '');
    const catalog = game.settings.get(MODULE_ID, 'catalog').filter(c => c.id !== id);
    await game.settings.set(MODULE_ID, 'catalog', catalog);
    this.render();
  }
}
