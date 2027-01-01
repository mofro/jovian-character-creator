/**
 * File: js/rules.js
 * Character creation rules from the Silhouette CORE rulebook.
 *
 * Every number or formula the app uses to price or limit a character lives here.
 *
 * HOUSE RULES: none are active. To add one, put the member to replace in HOUSE_RULES
 * below; nothing else needs to change. For example, a table that charges double for
 * the skills flagged `complex` in data/skills.json could override skillLevelCost.
 */

export const BOOK_RULES = {
    // Section 2.1.2, 2.2.1 (PC columns) and 2.4 (recommended flaw limits)
    gameSettings: {
        gritty: { name: 'Gritty Game', characterPoints: 20, skillPoints: 40, flawPoints: 12 },
        adventurous: { name: 'Adventurous Game', characterPoints: 30, skillPoints: 50, flawPoints: 12 },
        cinematic: { name: 'Cinematic Game', characterPoints: 50, skillPoints: 70, flawPoints: 20 }
    },

    // Section 2.1.2: (rating + 1) squared; below -1 the same amount is given back
    attributeCost(rating) {
        return Math.sign(rating + 1) * (rating + 1) ** 2;
    },

    // Section 2.2.1. The skill is passed in so a house rule can price skills differently.
    maxSkillLevel: 10,
    skillLevelCost(level, skill) {
        return level ** 2;
    },

    // Section 2.2.2: the first level of Complexity is free
    maxSkillComplexity: 5,
    skillComplexityCost(complexity) {
        return complexity <= 1 ? 0 : complexity ** 2;
    },

    // Section 2.2: skills such as Language need a field, except in these settings
    settingsWithoutFields: ['cinematic'],

    // Reference section A, Language: everyone gets their native language for free
    nativeLanguageLevel(knowledge) {
        return knowledge >= 1 ? 3 : 2;
    },

    // Section 2.2.3
    specializationCost: 5,

    // Section 2.1.2: a leftover Character Point becomes a Skill Point or an Emergency Die
    skillPointsPerCharacterPoint: 1,

    // Reference section C, Age. Applied to characters with the matching flaw.
    ageLimits: {
        'age-young': { attributes: { BLD: 0, KNO: 0 }, skillLevel: 3, skillComplexity: 3 },
        'age-old': { attributes: { AGI: 0, FIT: 0 } }
    },

    // Reference sections B and C: Thick-Skinned and Thin-Skinned
    staminaModifiers: { 'thick-skinned': 5, 'thin-skinned': -5 }
};

const HOUSE_RULES = {};

/**
 * Combine the book rules with overrides
 * @param {Object} overrides - Members of BOOK_RULES to replace
 * @returns {Object} Rules to use
 */
export function createRules(overrides = {}) {
    return Object.freeze({ ...BOOK_RULES, ...overrides });
}

export const rules = createRules(HOUSE_RULES);
