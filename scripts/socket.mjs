import { MODULE_ID } from './constants.mjs';

const CHANNEL = `module.${MODULE_ID}`;
const pending = new Map();
const handlers = new Map();

export function onRequest(type, fn) {
  handlers.set(type, fn);
}

export function initSocket() {
  game.socket.on(CHANNEL, async (msg) => {
    if (!msg || msg.to !== game.user.id) return;
    if (msg.type === 'reply') {
      pending.get(msg.requestId)?.(msg.payload);
      pending.delete(msg.requestId);
      return;
    }
    const fn = handlers.get(msg.type);
    if (!fn) return;
    let payload;
    try {
      payload = await fn(msg.payload, msg.from);
    } catch (err) {
      console.error(`${MODULE_ID} | socket handler "${msg.type}" failed`, err);
      payload = { ok: false };
    }
    game.socket.emit(CHANNEL, { type: 'reply', requestId: msg.requestId, to: msg.from, from: game.user.id, payload });
  });
}

export function requestFromUser(userId, type, payload, timeout = 120_000) {
  const requestId = foundry.utils.randomID();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(requestId);
      resolve({ timeout: true });
    }, timeout);
    pending.set(requestId, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
    game.socket.emit(CHANNEL, { type, requestId, to: userId, from: game.user.id, payload });
  });
}
