import { MODULE_ID, PA } from '../constants.mjs';

let __teamIdx = null;
function __teamIndex() {
  if (__teamIdx) return __teamIdx;
  __teamIdx = new Map();
  for (const a of game.actors ?? []) {
    if (a?.type !== "trainer" || !Array.isArray(a.system?.team)) continue;
    for (const u of a.system.team) {
      const list = __teamIdx.get(u);
      if (list) list.push(a); else __teamIdx.set(u, [a]);
    }
  }
  return __teamIdx;
}
const __teamReset = () => { __teamIdx = null; };
Hooks.on("createActor", __teamReset);
Hooks.on("deleteActor", __teamReset);
Hooks.on("updateActor", (a, ch) => { if ("type" in ch || foundry.utils.hasProperty(ch, "system.team")) __teamIdx = null; });


export function getState(actor) {
  const st = actor?.getFlag?.(MODULE_ID, 'illusion');
  return st?.active ? st : null;
}

export function baseActorOf(actor) {
  if (!actor) return null;
  if (actor.isToken) return game.actors.get(actor.token?.actorId) ?? actor;
  return actor;
}

export function tokensOf(actor) {
  if (!actor) return [];
  if (actor.isToken) return actor.token ? [actor.token] : [];
  if (typeof actor.getDependentTokens === 'function') return actor.getDependentTokens({ linked: true });
  return game.scenes.contents.flatMap(s => s.tokens.filter(t => t.actorLink && t.actorId === actor.id));
}

export function abilityNames() {
  return new Set(String(game.settings.get(MODULE_ID, 'abilityNames') ?? '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
}

export function hasIllusionAbility(actor) {
  if (!actor?.items) return false;
  const names = abilityNames();
  return actor.items.some(i => i.type === 'ability' && (
    names.has(String(i.name ?? '').toLowerCase()) ||
    names.has(String(i.flags?.babele?.originalName ?? '').toLowerCase())
  ));
}

export function apparentCry(actor) {
  if (!actor || actor.type !== 'pokemon') return null;
  const tf = actor.getFlag?.(MODULE_ID, 'transform');
  if (tf?.active) return tf.cry ?? null;
  const mg = actor.getFlag?.(MODULE_ID, 'mega');
  if (mg?.active) return mg.cry ?? null;
  const st = getState(actor);
  if (st) return st.template?.cry ?? null;
  const dex = Number(actor.system?.pokedexId) || 0;
  if (!dex) return null;
  return { dex, name: actor.flags?.[PA]?.originalName ?? actor.name };
}

export function apparentSpecies(actor) {
  if (!actor) return null;
  const tf = actor.getFlag?.(MODULE_ID, 'transform');
  if (tf?.active) return tf.species ?? tf.sourceName ?? null;
  const mg = actor.getFlag?.(MODULE_ID, 'mega');
  if (mg?.active) return mg.species ?? null;
  const st = getState(actor);
  if (st) {
    const t = st.template ?? {};
    if (t.isPokemon === false) return null;
    return t.species || t.name || null;
  }
  if (actor.type !== 'pokemon') return null;
  return actor.system?.species || actor.name;
}

export function ownShiny(actor) {
  return !!(actor?.system?.varicolor ?? actor?.system?.shiny);
}

export function teamTrainerOf(actor) {
  const base = baseActorOf(actor);
  if (!base) return null;
  return __teamIndex().get(base.uuid)?.[0] ?? null;
}

export function apparentShiny(actor) {
  const tf = actor?.getFlag?.(MODULE_ID, 'transform');
  if (tf?.active) return !!tf.shiny;
  const mg = actor?.getFlag?.(MODULE_ID, 'mega');
  if (mg?.active) return !!mg.shiny;
  const st = getState(actor);
  if (st) return !!st.template?.shiny;
  return ownShiny(actor);
}

export function combatRunningOn(scene) {
  return game.combats.some(c => c.started && (!c.scene || c.scene.id === scene?.id));
}

export function combatRunningFor(actor) {
  const scene = tokensOf(actor)[0]?.parent ?? canvas?.scene ?? null;
  return combatRunningOn(scene);
}
