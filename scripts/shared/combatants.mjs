import { MODULE_ID } from '../constants.mjs';

export async function syncCombatants(tokens) {
  const ids = new Set(tokens.map(t => t.id));
  for (const combat of game.combats) {
    const updates = [];
    for (const c of combat.combatants) {
      const t = c.token;
      if (!t || !ids.has(t.id)) continue;
      const u = { _id: c.id };
      if (c._source.name) u.name = t.name;
      const img = c.actor?.img ?? t.actor?.img;
      if (c._source.img && img) u.img = img;
      if (Object.keys(u).length > 1) updates.push(u);
    }
    if (!updates.length) continue;
    try {
      await combat.updateEmbeddedDocuments('Combatant', updates);
    } catch (err) {
      console.warn(`${MODULE_ID} | could not sync combatants`, err);
    }
  }
}

