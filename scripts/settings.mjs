import { MODULE_ID } from './constants.mjs';

export function registerSettings() {
  game.settings.register(MODULE_ID, 'enabled', {
    name: 'PFM.Settings.Enabled.Name',
    hint: 'PFM.Settings.Enabled.Hint',
    scope: 'world', config: true, type: Boolean, default: true, requiresReload: true
  });
  game.settings.register(MODULE_ID, 'illusionEnabled', {
    name: 'PFM.Settings.IllusionEnabled.Name',
    hint: 'PFM.Settings.IllusionEnabled.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'breakOnNonAttack', {
    name: 'PFM.Settings.BreakOnNonAttack.Name',
    hint: 'PFM.Settings.BreakOnNonAttack.Hint',
    scope: 'world', config: true, type: Boolean, default: false
  });
  game.settings.register(MODULE_ID, 'illusionCombatFree', {
    name: 'PFM.Settings.IllusionCombatFree.Name',
    hint: 'PFM.Settings.IllusionCombatFree.Hint',
    scope: 'world', config: true, type: Boolean, default: false
  });
  game.settings.register(MODULE_ID, 'abilityNames', {
    name: 'PFM.Settings.AbilityNames.Name',
    hint: 'PFM.Settings.AbilityNames.Hint',
    scope: 'world', config: true, type: String, default: 'Illusion, Trugbild'
  });
  game.settings.register(MODULE_ID, 'dittoEnabled', {
    name: 'PFM.Settings.DittoEnabled.Name',
    hint: 'PFM.Settings.DittoEnabled.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'dittoPlayers', {
    name: 'PFM.Settings.DittoPlayers.Name',
    hint: 'PFM.Settings.DittoPlayers.Hint',
    scope: 'world', config: true, type: Boolean, default: false
  });
  game.settings.register(MODULE_ID, 'dittoCopyTypes', {
    name: 'PFM.Settings.DittoCopyTypes.Name',
    hint: 'PFM.Settings.DittoCopyTypes.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'dittoCopySkills', {
    name: 'PFM.Settings.DittoCopySkills.Name',
    hint: 'PFM.Settings.DittoCopySkills.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'dittoCopyAbility', {
    name: 'PFM.Settings.DittoCopyAbility.Name',
    hint: 'PFM.Settings.DittoCopyAbility.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'dittoKeepHpWill', {
    name: 'PFM.Settings.DittoKeepHpWill.Name',
    hint: 'PFM.Settings.DittoKeepHpWill.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'transformNames', {
    name: 'PFM.Settings.TransformNames.Name',
    hint: 'PFM.Settings.TransformNames.Hint',
    scope: 'world', config: true, type: String, default: 'Transform, Wandler, Imposter, Doppelgänger'
  });
  game.settings.register(MODULE_ID, 'megaEnabled', {
    name: 'PFM.Settings.MegaEnabled.Name',
    hint: 'PFM.Settings.MegaEnabled.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'megaCheckRequirements', {
    name: 'PFM.Settings.MegaCheck.Name',
    hint: 'PFM.Settings.MegaCheck.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'keyStoneNames', {
    name: 'PFM.Settings.KeyStoneNames.Name',
    hint: 'PFM.Settings.KeyStoneNames.Hint',
    scope: 'world', config: true, type: String, default: 'Key Stone, Schlüsselstein, Mega Ring, Mega-Ring, Mega-Armband'
  });
  game.settings.register(MODULE_ID, 'megaAnimation', {
    name: 'PFM.Settings.MegaAnimation.Name',
    hint: 'PFM.Settings.MegaAnimation.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'maxEnabled', {
    name: 'PFM.Settings.MaxEnabled.Name',
    hint: 'PFM.Settings.MaxEnabled.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'maxCheckRequirements', {
    name: 'PFM.Settings.MaxCheck.Name',
    hint: 'PFM.Settings.MaxCheck.Hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'dynamaxBandNames', {
    name: 'PFM.Settings.BandNames.Name',
    hint: 'PFM.Settings.BandNames.Hint',
    scope: 'world', config: true, type: String, default: 'Dynamax Band, Dynamax-Band, Dyna-Band'
  });
  game.settings.register(MODULE_ID, 'maxDuration', {
    name: 'PFM.Settings.MaxDuration.Name',
    hint: 'PFM.Settings.MaxDuration.Hint',
    scope: 'world', config: true, type: Number, default: 3, range: { min: 1, max: 10, step: 1 }
  });
  game.settings.register(MODULE_ID, 'dynamaxScale', {
    name: 'PFM.Settings.DynamaxScale.Name',
    hint: 'PFM.Settings.DynamaxScale.Hint',
    scope: 'world', config: true, type: Number, default: 2, range: { min: 1, max: 5, step: 0.25 }
  });
  game.settings.register(MODULE_ID, 'gigamaxScale', {
    name: 'PFM.Settings.GigamaxScale.Name',
    hint: 'PFM.Settings.GigamaxScale.Hint',
    scope: 'world', config: true, type: Number, default: 2.5, range: { min: 1, max: 5, step: 0.25 }
  });
  game.settings.register(MODULE_ID, 'catalog', {
    scope: 'world', config: false, type: Array, default: []
  });
}

export const moduleOn = () => game.settings.get(MODULE_ID, 'enabled');
export const illusionOn = () => moduleOn() && game.settings.get(MODULE_ID, 'illusionEnabled');
export const dittoOn = () => moduleOn() && game.settings.get(MODULE_ID, 'dittoEnabled');
export const megaOn = () => moduleOn() && game.settings.get(MODULE_ID, 'megaEnabled');
export const maxOn = () => moduleOn() && game.settings.get(MODULE_ID, 'maxEnabled');
