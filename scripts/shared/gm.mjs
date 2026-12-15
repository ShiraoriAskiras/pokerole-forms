import { onRequest, requestFromUser } from '../socket.mjs';

const handlers = new Map();

export function registerGMHandler(type, fn) {
  handlers.set(type, fn);
  onRequest(type, fn);
}

export async function runAsGM(type, payload) {
  const fn = handlers.get(type);
  if (game.user.isGM) return fn(payload, game.user.id);
  const gm = game.users.activeGM;
  if (!gm) {
    ui.notifications.warn(game.i18n.localize('PFM.NoGM'));
    return { ok: false, reason: 'noGM' };
  }
  return requestFromUser(gm.id, type, payload);
}
