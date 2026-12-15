import { MODULE_ID } from '../constants.mjs';

export const esc = (s) => Handlebars.escapeExpression(String(s ?? ''));

const KEYS = {
  illusionBroken: { key: 'PFM.Illusion.Broken', icon: 'fa-masks-theater' },
  transformed: { key: 'PFM.Transform.Chat', icon: 'fa-shuffle' },
  transformEnded: { key: 'PFM.Transform.EndedChat', icon: 'fa-rotate-left' },
  megaEvolved: { key: 'PFM.Mega.Chat', icon: 'fa-gem' },
  megaEnded: { key: 'PFM.Mega.EndedChat', icon: 'fa-rotate-left' },
  dynamax: { key: 'PFM.Max.ChatDyna', icon: 'fa-up-right-and-down-left-from-center' },
  gigamax: { key: 'PFM.Max.ChatGiga', icon: 'fa-up-right-and-down-left-from-center' },
  maxEnded: { key: 'PFM.Max.EndedChat', icon: 'fa-down-left-and-up-right-to-center' },
  maxFainted: { key: 'PFM.Max.FaintedChat', icon: 'fa-down-left-and-up-right-to-center' }
};

export async function postFormChat(type, data, actor, alias) {
  const speaker = ChatMessage.implementation.getSpeaker({ actor });
  if (alias) speaker.alias = alias;
  const fallback = Object.values(data).map(esc).join(' → ');
  await ChatMessage.implementation.create({
    speaker,
    content: `<div class="pfm-chat">${fallback}</div>`,
    flags: { [MODULE_ID]: { type, data } }
  });
}

export function renderFormChat(message, html) {
  const flags = message.flags?.[MODULE_ID];
  const def = KEYS[flags?.type];
  if (!def) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  const el = root?.querySelector('.pfm-chat, .pkf-chat');
  if (!el) return;
  const data = Object.fromEntries(Object.entries(flags.data ?? {}).map(([k, v]) => [k, esc(v)]));
  el.innerHTML = `<i class="fa-solid ${def.icon}"></i> ${game.i18n.format(def.key, data)}`;
}
