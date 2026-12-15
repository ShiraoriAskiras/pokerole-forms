import { PA, MODULE_ID } from '../constants.mjs';
import { moduleOn } from '../settings.mjs';

function apparent(actor) {
  if (!moduleOn() || !actor?.getFlag) return null;
  const tf = actor.getFlag(MODULE_ID, 'transform');
  if (tf?.active) return { cry: tf.cry, shiny: tf.shiny };
  const mg = actor.getFlag(MODULE_ID, 'mega');
  if (mg?.active) return { cry: mg.cry, shiny: mg.shiny };
  const il = actor.getFlag(MODULE_ID, 'illusion');
  if (il?.active && game.settings.get(MODULE_ID, 'illusionEnabled')) return { cry: il.template?.cry, shiny: il.template?.shiny };
  return null;
}

export function wrapPokemonAssets() {
  const pa = game.modules.get(PA);
  const logic = pa?.active ? pa.api?.logic : null;
  if (!logic) return;

  const origCry = logic.ActorCry;
  if (typeof origCry === 'function') {
    logic.ActorCry = function (actor) {
      const a = apparent(actor);
      if (!a) return origCry.call(this, actor);
      if (!a.cry?.dex) return null;
      return origCry.call(this, { type: 'pokemon', name: a.cry.name, system: { pokedexId: a.cry.dex }, getFlag: () => undefined });
    };
  }

  const origShiny = logic.ActorShiny;
  if (typeof origShiny === 'function') {
    logic.ActorShiny = function (actor) {
      const a = apparent(actor);
      return a ? !!a.shiny : origShiny.call(this, actor);
    };
  }
}

export const WILL_BONUS_FLAG = 'willbonus';

export function willBonus(actor) {
  return Number(actor?.flags?.[MODULE_ID]?.[WILL_BONUS_FLAG]) || 0;
}

export function patchWillBonus() {
  for (const type of ['pokemon', 'trainer']) {
    const model = CONFIG.Actor.dataModels?.[type];
    const proto = model?.prototype;
    if (!proto || proto.prepareBaseData?.__pfWillBonus) continue;
    const original = proto.prepareBaseData;
    const patched = function (...args) {
      const result = original?.apply(this, args);
      const bonus = willBonus(this.parent);
      if (bonus || this.willbonus !== undefined) {
        this.willbonus = (Number(this._source?.willbonus) || 0) + bonus;
      }
      return result;
    };
    patched.__pfWillBonus = true;
    proto.prepareBaseData = patched;
  }
}
