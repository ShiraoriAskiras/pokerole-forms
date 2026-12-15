import { applyIllusion, revertIllusion, breakIllusion } from './core.mjs';
import { onRenderActorSheet, chooseIllusion } from './sheet.mjs';
import { registerDamageHooks } from './damage.mjs';
import { registerDeployHooks } from './deploy.mjs';
import { registerTeamProvider, allowedActors } from './allowed.mjs';
import { getState, apparentCry, apparentSpecies } from './state.mjs';
import { MODULE_ID } from '../constants.mjs';

export function registerIllusion() {
  Hooks.on('renderPokeroleActorSheet', onRenderActorSheet);
  registerDamageHooks();
  registerDeployHooks();
}

export function apparentIdentity(actor) {
  if (!actor) return null;
  const tf = actor.getFlag?.(MODULE_ID, 'transform');
  const mg = actor.getFlag?.(MODULE_ID, 'mega');
  const st = getState(actor);
  const species = apparentSpecies(actor);
  const cry = apparentCry(actor);
  return {
    disguised: !!(tf?.active || mg?.active || st),
    isPokemon: species !== null,
    species,
    name: actor.name,
    img: actor.img,
    dex: cry?.dex ?? (Number(actor.system?.pokedexId) || 0)
  };
}

export const illusionApi = {
  apply: applyIllusion,
  revert: revertIllusion,
  break: breakIllusion,
  choose: chooseIllusion,
  getState,
  apparentIdentity,
  apparentCry,
  apparentSpecies,
  allowedActors,
  registerTeamProvider
};
