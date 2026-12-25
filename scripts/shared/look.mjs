import { AT } from '../constants.mjs';

export const TEXTURE_KEYS = ['src', 'scaleX', 'scaleY', 'fit', 'anchorX', 'anchorY'];
export const TEXTURE_DEFAULTS = { scaleX: 1, scaleY: 1, fit: 'contain', anchorX: 0.5, anchorY: 0.5 };

export function captureLook(doc) {
  const tex = doc?.texture ?? {};
  const texture = {};
  for (const k of TEXTURE_KEYS) texture[k] = tex[k] ?? null;
  return {
    name: doc?.name ?? '',
    texture,
    size: (doc?.width > 0 && doc?.height > 0) ? { width: doc.width, height: doc.height } : null,
    at: foundry.utils.deepClone(doc?.flags?.[AT] ?? null)
  };
}

export function lookToUpdate(look, current, prefix = '') {
  const u = {};
  if (look.name) u[`${prefix}name`] = look.name;
  for (const k of TEXTURE_KEYS) {
    const v = look.texture?.[k];
    if (v !== null && v !== undefined) u[`${prefix}texture.${k}`] = v;
  }
  if (look.size?.width > 0 && look.size?.height > 0) {
    u[`${prefix}width`] = look.size.width;
    u[`${prefix}height`] = look.size.height;
  }
  if (!look.at?.spritesheet) u[`${prefix}rotation`] = 0;
  if (!game.modules.get(AT)?.active && !current?.flags?.[AT]) return u;
  const cur = current?.flags?.[AT] ?? {};
  const next = look.at ?? {};
  for (const k of new Set([...Object.keys(cur), ...Object.keys(next)])) {
    u[`${prefix}flags.${AT}.${k}`] = next[k] ?? null;
  }
  u[`${prefix}flags.${AT}.spritesheet`] = look.at ? (next.spritesheet ?? false) : false;
  return u;
}
