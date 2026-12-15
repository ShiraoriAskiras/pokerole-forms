import { MODULE_ID } from '../constants.mjs';
import { breakIllusion } from './core.mjs';
import { getState } from './state.mjs';
import { illusionOn } from '../settings.mjs';

let pendingSource = null;
const WINDOW_MS = 20_000;
const OLD_HP = `${MODULE_ID}OldHp`;
const breaking = new Set();

function onChatClick(event) {
  const btn = event.target?.closest?.('.chat-action[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'recoil') {
    pendingSource = { kind: 'other', until: Date.now() + WINDOW_MS };
  } else if (action === 'applyDamage') {
    const id = btn.closest('[data-message-id]')?.dataset.messageId;
    const message = game.messages.get(id);
    pendingSource = { kind: message?.flavor ? 'attack' : 'other', until: Date.now() + WINDOW_MS };
  }
}

function currentSource() {
  if (pendingSource && Date.now() < pendingSource.until) return pendingSource.kind;
  return 'manual';
}

function rememberOldHp(actor, changes, options) {
  if (!actor || !foundry.utils.hasProperty(changes, 'system.hp.value')) return;
  options[OLD_HP] ??= {};
  options[OLD_HP][actor.uuid] ??= actor.system?.hp?.value;
}

async function checkBreak(actor, changes, options, userId) {
  if (userId !== game.user.id || !illusionOn() || !actor) return;
  const newHp = foundry.utils.getProperty(changes, 'system.hp.value');
  const oldHp = options?.[OLD_HP]?.[actor.uuid];
  if (newHp === undefined || oldHp === undefined || !(newHp < oldHp)) return;
  if (!getState(actor) || breaking.has(actor.uuid)) return;
  if (currentSource() === 'other' && !game.settings.get(MODULE_ID, 'breakOnNonAttack')) return;
  breaking.add(actor.uuid);
  try {
    await breakIllusion(actor);
  } finally {
    breaking.delete(actor.uuid);
  }
}

export function registerDamageHooks() {
  document.addEventListener('click', onChatClick, true);

  Hooks.on('preUpdateActor', (actor, changes, options) => rememberOldHp(actor, changes, options));
  Hooks.on('updateActor', (actor, changes, options, userId) => checkBreak(actor, changes, options, userId));

  Hooks.on('preUpdateActorDelta', (delta, changes, options) => rememberOldHp(delta.parent?.actor, changes, options));
  Hooks.on('updateActorDelta', (delta, changes, options, userId) => checkBreak(delta.parent?.actor, changes, options, userId));
}
