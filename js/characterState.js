/**
 * File: js/characterState.js
 * Single source of truth for the character being created.
 *
 * The UI components report choices through the update methods. Every change publishes a
 * specific event followed by 'state:changed'; the app re-renders from the latter.
 */

import { rules } from './rules.js';

const STORAGE_KEY = 'jovianChronicles_characters';
// Version 2 added skill fields, perk and flaw details, and repeated picks. Version 1 still loads.
const SAVE_VERSION = 2;
const READABLE_VERSIONS = [1, 2];
const DEFAULT_SETTING = 'adventurous';

const blankState = setting => ({
    basic: { name: '', concept: '', faction: '', nativeLanguage: '' },
    setting,
    attributes: {},
    skills: [],
    perksFlaws: { perks: [], flaws: [] },
    points: {
        characterPointsUsed: 0,
        characterPointsConverted: 0,
        skillPointsUsed: 0,
        perksFlawsModifier: 0
    },
    secondaryTraits: {}
});

export class CharacterState {
    /**
     * @param {Object} eventBus - EventBus instance for communication
     */
    constructor(eventBus) {
        this.eventBus = eventBus;
        this.state = blankState(DEFAULT_SETTING);
    }

    getState() {
        return { ...this.state };
    }

    /** Limits for the current game setting */
    getLimits() {
        return rules.gameSettings[this.state.setting];
    }

    publishChange(event, data) {
        this.eventBus.publish(event, data);
        this.eventBus.publish('state:changed', this.state);
    }

    /**
     * @param {Object} basicInfo - Any of name, concept, faction and nativeLanguage
     */
    updateBasic(basicInfo) {
        this.state.basic = { ...this.state.basic, ...basicInfo };
        this.publishChange('basic:updated', this.state.basic);
    }

    /**
     * @param {string} setting - 'gritty', 'adventurous' or 'cinematic'
     */
    changeGameSetting(setting) {
        if (!Object.hasOwn(rules.gameSettings, setting)) {
            throw new Error(`Unknown game setting: ${setting}`);
        }
        this.state.setting = setting;
        this.publishChange('setting:changed', { setting });
    }

    /**
     * @param {Object} attributes - Rating by attribute code
     * @param {number} usedPoints - Character Points used
     */
    updateAttributes(attributes, usedPoints) {
        this.state.attributes = { ...attributes };
        this.state.points.characterPointsUsed = usedPoints;
        this.publishChange('attributes:updated', this.state.attributes);
    }

    /**
     * @param {Array} skills - Purchased skills
     * @param {number} usedPoints - Skill Points used
     */
    updateSkills(skills, usedPoints) {
        this.state.skills = [...skills];
        this.state.points.skillPointsUsed = usedPoints;
        this.publishChange('skills:updated', this.state.skills);
    }

    /**
     * @param {Array} perks - Character perks
     * @param {Array} flaws - Character flaws
     * @param {number} pointsModifier - Skill Points from flaws minus the cost of perks
     */
    updatePerksFlaws(perks, flaws, pointsModifier) {
        this.state.perksFlaws = { perks: [...perks], flaws: [...flaws] };
        this.state.points.perksFlawsModifier = pointsModifier;
        this.publishChange('perksFlaws:updated', this.state.perksFlaws);
    }

    /**
     * Derived from the rest of the state, so this does not publish 'state:changed'
     * @param {Object} traits - Secondary traits
     */
    updateSecondaryTraits(traits) {
        this.state.secondaryTraits = { ...traits };
        this.eventBus.publish('secondaryTraits:updated', this.state.secondaryTraits);
    }

    /**
     * `remaining` is negative when overspent, e.g. after moving to a grittier setting
     * @returns {{used: number, converted: number, max: number, remaining: number}}
     */
    getCharacterPoints() {
        const { characterPointsUsed: used, characterPointsConverted: converted } = this.state.points;
        const max = this.getLimits().characterPoints;
        return { used, converted, max, remaining: max - used - converted };
    }

    /**
     * @returns {{used: number, base: number, modifier: number, converted: number, max: number, remaining: number}}
     */
    getSkillPoints() {
        const { skillPointsUsed: used, perksFlawsModifier: modifier, characterPointsConverted } = this.state.points;
        const base = this.getLimits().skillPoints;
        const converted = characterPointsConverted * rules.skillPointsPerCharacterPoint;
        const max = base + modifier + converted;
        return { used, base, modifier, converted, max, remaining: max - used };
    }

    /** Whether the pool can absorb a cost. Refunds are always allowed. */
    canSpendSkillPoints(cost) {
        return cost <= 0 || this.getSkillPoints().remaining >= cost;
    }

    /**
     * Choose how many leftover Character Points become Skill Points.
     * The rest become Emergency Dice.
     * @param {number} amount - Character Points to convert
     * @returns {{ok: boolean, reason?: string}}
     */
    convertCharacterPoints(amount) {
        const { converted, remaining } = this.getCharacterPoints();
        const change = amount - converted;
        if (!Number.isInteger(amount) || amount < 0) {
            return { ok: false, reason: 'Enter a whole number of Character Points.' };
        }
        if (change > 0 && change > remaining) {
            return { ok: false, reason: 'You do not have that many Character Points left.' };
        }
        if (!this.canSpendSkillPoints(-change * rules.skillPointsPerCharacterPoint)) {
            return { ok: false, reason: 'Those converted points are already spent on skills or perks.' };
        }
        this.state.points.characterPointsConverted = amount;
        this.publishChange('points:converted', amount);
        return { ok: true };
    }

    /**
     * The character's choices as plain data. Derived values (costs, secondary traits,
     * point totals) are left out and recalculated on load, so a save cannot go stale.
     * This is the shape to keep if storage later moves to a database.
     * @returns {Object} Serializable character
     */
    toSaveData() {
        const pick = entry => ({ id: entry.id, option: entry.option, detail: entry.detail });
        return {
            version: SAVE_VERSION,
            basic: { ...this.state.basic },
            setting: this.state.setting,
            attributes: { ...this.state.attributes },
            skills: this.state.skills.map(({ id, field, level, complexity, specializations }) =>
                ({ id, field, level, complexity, specializations: [...specializations] })),
            perks: this.state.perksFlaws.perks.map(pick),
            flaws: this.state.perksFlaws.flaws.map(pick),
            convertedCharacterPoints: this.state.points.characterPointsConverted
        };
    }

    /**
     * Check and tidy saved data of unknown origin
     * @param {Object} data - Parsed save data
     * @returns {Object} Data safe to load
     * @throws {Error} With a user-readable message if it is not a character
     */
    parseSaveData(data) {
        if (!data || typeof data !== 'object' || data.version === undefined) {
            throw new Error('This is not a character saved by this version of the app.');
        }
        if (!READABLE_VERSIONS.includes(data.version)) {
            throw new Error(`Unsupported character version: ${data.version}`);
        }
        if (!Object.hasOwn(rules.gameSettings, data.setting)) {
            throw new Error(`Unknown game setting: ${data.setting}`);
        }
        const text = value => (typeof value === 'string' ? value : '');
        const list = value => (Array.isArray(value) ? value.filter(v => v && typeof v === 'object') : []);
        return {
            basic: {
                name: text(data.basic?.name),
                concept: text(data.basic?.concept),
                faction: text(data.basic?.faction),
                nativeLanguage: text(data.basic?.nativeLanguage)
            },
            setting: data.setting,
            attributes: data.attributes && typeof data.attributes === 'object' ? { ...data.attributes } : {},
            skills: list(data.skills),
            perks: list(data.perks),
            flaws: list(data.flaws),
            convertedCharacterPoints: Math.max(0, Math.trunc(Number(data.convertedCharacterPoints)) || 0)
        };
    }

    readSaved() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            return Array.isArray(saved) ? saved : [];
        } catch (error) {
            console.error('Could not read saved characters:', error);
            return [];
        }
    }

    /**
     * Save to localStorage, replacing any character with the same name
     * @returns {boolean} Whether the save was successful
     */
    saveCharacter() {
        const { name } = this.state.basic;
        if (!name) return false;

        const saved = this.readSaved();
        const index = saved.findIndex(c => c.basic?.name === name);
        const now = new Date().toISOString();
        const character = {
            ...this.toSaveData(),
            created: saved[index]?.created || now,
            lastModified: now
        };
        if (index === -1) saved.push(character);
        else saved[index] = character;

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
        } catch (error) {
            console.error('Error saving character:', error);
            return false;
        }
        this.eventBus.publish('character:saved', { name });
        return true;
    }

    /**
     * Load a character. Subscribers to 'character:loaded' apply it to the managers,
     * which report back through the normal update methods.
     * @param {Object} data - Parsed save data
     * @throws {Error} With a user-readable message if the data is not usable
     */
    loadCharacter(data) {
        const character = this.parseSaveData(data);
        this.updateBasic(character.basic);
        this.changeGameSetting(character.setting);
        this.state.points.characterPointsConverted = character.convertedCharacterPoints;
        this.eventBus.publish('character:loaded', character);
    }

    /**
     * @returns {Array<{name: string, faction: string}>} Loadable saved characters
     */
    getSavedCharacters() {
        return this.readSaved()
            .filter(c => READABLE_VERSIONS.includes(c.version) && c.basic?.name)
            .map(c => ({ name: c.basic.name, faction: c.basic.faction }));
    }

    /**
     * Load a saved character by name
     * @param {string} name - Character name
     */
    loadSavedCharacter(name) {
        this.loadCharacter(this.readSaved().find(c => c.basic?.name === name));
    }

    /**
     * Start over in the same game setting
     */
    resetCharacter() {
        this.state = blankState(this.state.setting);
        this.publishChange('character:reset', this.state);
    }
}
