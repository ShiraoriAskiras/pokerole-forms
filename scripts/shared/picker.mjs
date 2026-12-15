import { MODULE_ID } from '../constants.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class Picker extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ['pfm', 'pfm-chooser'],
    window: { icon: 'fa-solid fa-gem', resizable: true },
    position: { width: 560, height: 560 },
    actions: { tab: Picker.#onTab, pick: Picker.#onPick }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/picker.hbs`, scrollable: ['.pfm-grid'] }
  };

  static wait(options) {
    const app = new this(options);
    app.render({ force: true });
    return app.result;
  }

  constructor({ sections = [], title = '', ...options } = {}) {
    super(options);
    this.sections = sections;
    this._title = title;
    this.active = sections[0]?.id;
    this.result = new Promise(r => (this._resolve = r));
  }

  get title() {
    return game.i18n.localize(this._title);
  }

  async _prepareContext() {
    const sec = this.sections.find(s => s.id === this.active) ?? this.sections[0];
    const entries = (await sec?.load?.()) ?? [];
    return {
      tabs: this.sections.length > 1 ? this.sections.map(s => ({ ...s, active: s.id === sec?.id })) : [],
      entries: entries.map(e => ({ ...e, img: e.img || 'icons/svg/mystery-man.svg', search: `${e.label} ${e.sub ?? ''}`.toLowerCase() })),
      empty: sec?.empty
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const root = this.element;
    const search = root.querySelector('.pfm-search');
    search?.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      for (const c of root.querySelectorAll('.pfm-card')) c.hidden = !!q && !c.dataset.search.includes(q);
    });
    search?.focus();
  }

  async close(options) {
    const r = await super.close(options);
    this._resolve?.(this._value);
    this._resolve = null;
    return r;
  }

  static #onTab(event, target) {
    this.active = target.dataset.tab;
    this.render();
  }

  static #onPick(event, target) {
    this._value = { section: this.active, key: target.dataset.key };
    this.close();
  }
}
