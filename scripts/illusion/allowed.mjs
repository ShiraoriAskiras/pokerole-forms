import { PA } from '../constants.mjs';
import { baseActorOf, teamTrainerOf } from './state.mjs';

const providers = [];
export function registerTeamProvider(fn) {
  if (typeof fn === 'function') providers.push(fn);
}

const isPokemon = a => a?.type === 'pokemon' && !a.flags?.['pokerole-forms']?.megaTemplate;
const PC = 'pokerole-collection';

function pcParty(base) {
  if (!game.modules.get(PC)?.active) return null;
  const owner = game.users.find(u => !u.isGM && base.testUserPermission(u, 'OWNER'));
  if (!owner) return null;
  let setup = null;
  try { setup = (game.settings.get(PC, 'folderSetup') ?? {})[owner.id] ?? null; } catch {  }
  return game.actors.filter(a => {
    if (!isPokemon(a) || !a.testUserPermission(owner, 'OWNER')) return false;
    const pos = a.getFlag(PC, 'storage');
    if (pos) return pos.location === 'party';
    return setup?.mode === 'folders' && a.folder?.id === setup.party;
  });
}

export function allowedActors(actor) {
  const base = baseActorOf(actor);
  if (!base) return [];
  const notSelf = a => a && a.id !== base.id;

  for (const p of providers) {
    try {
      const r = p(base);
      if (Array.isArray(r)) return r.filter(notSelf);
    } catch (err) {
      console.warn('pokerole-forms | team provider failed', err);
    }
  }

  const party = pcParty(base);
  if (party) return party.filter(notSelf);

  const trainer = teamTrainerOf(base);
  if (trainer) {
    return trainer.system.team.map(uuid => fromUuidSync(uuid)).filter(a => isPokemon(a) && notSelf(a));
  }

  const owners = game.users.filter(u => !u.isGM && base.testUserPermission(u, 'OWNER'));
  if (owners.length) {
    return game.actors.filter(a => isPokemon(a) && notSelf(a) && owners.some(u => a.testUserPermission(u, 'OWNER')));
  }
  const trainerId = base.getFlag?.(PA, 'trainerId');
  if (trainerId) {
    return game.actors.filter(a => isPokemon(a) && notSelf(a) && a.getFlag?.(PA, 'trainerId') === trainerId);
  }
  if (base.folder) return base.folder.contents.filter(a => isPokemon(a) && notSelf(a));
  return [];
}

export function isCombatAllowed(actor, template) {
  if (!template || template.source !== 'own' || !template.sourceUuid) return false;
  return allowedActors(actor).some(a => a.uuid === template.sourceUuid);
}
