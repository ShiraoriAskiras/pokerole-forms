import { MODULE_ID } from '../constants.mjs';

const CHANNEL = `module.${MODULE_ID}`;
const MEGA_SYMBOL = `modules/${MODULE_ID}/assets/mega-symbol.webp`;
const DURATION = 2600;
const START_SIZE = 0.4;
const END_SIZE = 4.0;
const HOLD = 0.3;

async function playLocal(sceneId, tokenId) {
  if (!canvas?.ready || canvas.scene?.id !== sceneId) return;
  const token = canvas.tokens.get(tokenId);
  if (!token) return;
  let texture;
  try {
    texture = await foundry.canvas.loadTexture(MEGA_SYMBOL);
  } catch {
    return;
  }
  if (!texture) return;

  const sprite = new PIXI.Sprite(texture);
  sprite.anchor.set(0.5, 0.5);
  sprite.position.set(token.center.x, token.center.y);
  const size = Math.max(token.w, token.h);
  const startScale = (size * START_SIZE) / texture.height;
  const endScale = (size * END_SIZE) / texture.height;
  sprite.scale.set(startScale);
  sprite.alpha = 1;
  canvas.stage.addChild(sprite);

  const start = performance.now();
  await new Promise(resolve => {
    const tick = () => {
      const t = Math.min((performance.now() - start) / DURATION, 1);
      const grow = 1 - Math.pow(1 - t, 3);
      sprite.scale.set(startScale + (endScale - startScale) * grow);
      sprite.alpha = t < HOLD ? 1 : 1 - (t - HOLD) / (1 - HOLD);
      if (t >= 1) {
        canvas.app.ticker.remove(tick);
        sprite.parent?.removeChild(sprite);
        sprite.destroy();
        resolve();
      }
    };
    canvas.app.ticker.add(tick);
  });
}

export function playMegaBurst(tokenDoc) {
  if (!game.settings.get(MODULE_ID, 'megaAnimation') || !tokenDoc?.parent) return;
  const payload = { type: 'fx.megaBurst', sceneId: tokenDoc.parent.id, tokenId: tokenDoc.id };
  game.socket.emit(CHANNEL, payload);
  playLocal(payload.sceneId, payload.tokenId);
}

export function registerFx() {
  game.socket.on(CHANNEL, (msg) => {
    if (msg?.type === 'fx.megaBurst') playLocal(msg.sceneId, msg.tokenId);
  });
}
