import { MODULE_ID } from './constants.mjs';
import { registerSettings, moduleOn } from './settings.mjs';
import { initSocket } from './socket.mjs';
import { wrapPokemonAssets, patchWillBonus } from './shared/compat.mjs';
import { renderFormChat } from './shared/chat.mjs';
import { registerFx } from './shared/fx.mjs';
import { registerIllusion, illusionApi } from './illusion/index.mjs';
import { registerTransform, transformApi } from './transform/index.mjs';
import { registerMega, megaApi } from './mega/index.mjs';
import { registerMax, maxApi } from './max/index.mjs';

Hooks.once('init', () => {
  registerSettings();
  patchWillBonus();
  if (!moduleOn()) return;
  Hooks.on('renderChatMessageHTML', renderFormChat);
  registerIllusion();
  registerTransform();
  registerMega();
  registerMax();
  game.modules.get(MODULE_ID).api = { illusion: illusionApi, transform: transformApi, mega: megaApi, max: maxApi };
});

Hooks.once('ready', () => {
  if (!moduleOn()) return;
  initSocket();
  registerFx();
  wrapPokemonAssets();
  Hooks.callAll(`${MODULE_ID}.ready`, game.modules.get(MODULE_ID).api);
});
