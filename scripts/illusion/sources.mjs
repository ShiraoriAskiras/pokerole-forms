import { PA, AT, SPECIES_PACK } from '../constants.mjs';
import { captureLook, TEXTURE_DEFAULTS } from '../shared/look.mjs';
import { apparentCry, apparentShiny, apparentSpecies } from './state.mjs';

const REGION_PREFIX = { alolan: 'Alolan ', galarian: 'Galarian ', hisuian: 'Hisuian ', paldean: 'Paldean ' };
export const REGIONS = ['', 'alolan', 'galarian', 'hisuian', 'paldean'];

function paApi() {
  const m = game.modules.get(PA);
  return m?.active ? m.api : null;
}
export const paActive = () => !!paApi()?.PokemonSheets;

function makeTemplate({ source, sourceUuid = null, name, img, look, cry = null, shiny = false, species = null, isPokemon = false }) {
  return {
    source,
    sourceUuid,
    name,
    species,
    isPokemon,
    img: img || look?.texture?.src || null,
    look: { texture: look?.texture ?? null, size: look?.size ?? null, at: look?.at ?? null, name },
    cry: cry ?? null,
    shiny: !!shiny
  };
}

export function fromActor(actor) {
  return makeTemplate({
    source: 'own',
    sourceUuid: actor.uuid,
    name: actor.name,
    img: actor.img,
    look: captureLook(actor.prototypeToken),
    cry: apparentCry(actor),
    shiny: apparentShiny(actor),
    species: apparentSpecies(actor),
    isPokemon: apparentSpecies(actor) !== null
  });
}

export function fromToken(tokenDoc) {
  const actor = tokenDoc.actor;
  return makeTemplate({
    source: 'scene',
    sourceUuid: tokenDoc.uuid,
    name: tokenDoc.name,
    img: actor?.img ?? tokenDoc.texture?.src,
    look: captureLook(tokenDoc),
    cry: apparentCry(actor),
    shiny: apparentShiny(actor),
    species: apparentSpecies(actor),
    isPokemon: apparentSpecies(actor) !== null
  });
}

export function fromSpecies({ dex, name, species = name, img, shiny = false, gender = '', region = '', form = '' }) {
  let texture = { ...TEXTURE_DEFAULTS, src: img };
  let at = null;
  let size = null;
  const res = paApi()?.PokemonSheets?.getPokemon?.({ dex, shiny, gender, region, form: form || undefined });
  if (res?.img) {
    const ch = foundry.utils.expandObject(res.settings ?? {});
    texture = { ...TEXTURE_DEFAULTS, ...(ch.texture ?? {}), src: res.img };
    at = ch.flags?.[AT] ?? null;
    if (Number(ch.width) > 0 && Number(ch.height) > 0) size = { width: Number(ch.width), height: Number(ch.height) };
  }
  return makeTemplate({
    source: 'species',
    name,
    img,
    look: { texture, size, at },
    cry: dex ? { dex: Number(dex), name: (REGION_PREFIX[region] ?? '') + species } : null,
    shiny,
    species,
    isPokemon: true
  });
}

export function fromTrainer({ path, profile, label }) {
  const raw = paApi()?.PokemonSheets?.getTokenChangesForSpritesheet?.(path) ?? {};
  const ch = foundry.utils.expandObject(raw);
  return makeTemplate({
    source: 'trainer',
    name: label,
    img: profile,
    look: { texture: { ...TEXTURE_DEFAULTS, ...(ch.texture ?? {}), src: path }, at: ch.flags?.[AT] ?? null },
    cry: null,
    isPokemon: false
  });
}

const OVERWORLD = 'modules/pokemon-assets/img/trainers-overworld/';
const PROFILE = 'modules/pokemon-assets/img/trainers-profile/';

function trainerLabel(file) {
  const parts = file.replace(/^trainer_/, '').replace(/\.[^.]+$/, '').split('_');
  const cls = parts[0] ?? file;
  const sex = parts.includes('f') ? ' ♀' : parts.includes('m') ? ' ♂' : '';
  return cls.charAt(0).toUpperCase() + cls.slice(1) + sex;
}

let trainerCache = null;
export function listTrainerSprites() {
  if (trainerCache) return trainerCache;
  const keys = paApi()?.PokemonSheets?.allSheetKeys?.();
  if (!keys) return [];
  trainerCache = [...keys]
    .filter(k => k.startsWith(`${OVERWORLD}trainer_`))
    .map(path => {
      const file = path.slice(OVERWORLD.length);
      return { path, profile: PROFILE + file, label: trainerLabel(file) };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return trainerCache;
}

let speciesCache = null;
export async function loadSpeciesIndex() {
  if (speciesCache) return speciesCache;
  const pack = game.packs.get(SPECIES_PACK);
  if (!pack) return (speciesCache = []);
  try {
    const index = await pack.getIndex({ fields: ['system.pokedexId'] });
    speciesCache = index.map(e => ({
      id: e._id,
      name: e.name,
      img: e.img,
      dex: Number(foundry.utils.getProperty(e, 'system.pokedexId')) || 0
    })).sort((a, b) => (a.dex || 99999) - (b.dex || 99999) || a.name.localeCompare(b.name));
  } catch (err) {
    console.warn('pokerole-forms | species index not readable', err);
    speciesCache = [];
  }
  return speciesCache;
}

export function guessRegion(name) {
  const n = String(name ?? '').toLowerCase();
  if (n.includes('alola')) return 'alolan';
  if (n.includes('galar')) return 'galarian';
  if (n.includes('hisui')) return 'hisuian';
  if (n.includes('paldea')) return 'paldean';
  return '';
}
