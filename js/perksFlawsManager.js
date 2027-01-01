/**
 * File: js/perksFlawsManager.js
 * Data management for perks and flaws in the Jovian Chronicles Character Creator
 *
 * Definitions come from data/perks-flaws.json. A perk's `cost` (or a flaw's `value`)
 * is either a number or a map of option key to number. The chosen option is stored by
 * key, because several options can share a price. Definitions marked `repeatable` can be
 * taken more than once; `defaultOption` fills in for saves made before a definition had
 * options; `detailPrompt` asks the player to say who or what a pick is about.
 */

import { cleanDetail, uniqueKey } from './picks.js';

const OK = { ok: true };
const fail = reason => ({ ok: false, reason });

/** Which definition field holds the points for each kind */
const POINTS_FIELD = { perk: 'cost', flaw: 'value' };

const isVariable = points => typeof points === 'object' && points !== null;

export default class PerksFlawsManager {
    /**
     * @param {Object} perksFlawsData - { perks, flaws } definitions
     * @param {number} maxFlawPoints - Maximum allowed flaw points
     * @param {Function} canSpend - (skillPoints) => boolean, whether the pool can absorb a cost
     */
    constructor(perksFlawsData, maxFlawPoints, canSpend = () => true) {
        this.perksFlawsData = {
            perks: perksFlawsData?.perks || [],
            flaws: perksFlawsData?.flaws || []
        };
        this.maxFlawPoints = maxFlawPoints;
        this.canSpend = canSpend;
        this.characterPerks = [];
        this.characterFlaws = [];
    }

    getAvailablePerks() { return [...this.perksFlawsData.perks]; }
    getAvailableFlaws() { return [...this.perksFlawsData.flaws]; }
    getCharacterPerks() { return [...this.characterPerks]; }
    getCharacterFlaws() { return [...this.characterFlaws]; }

    getPerkCategories() { return this.categoriesOf(this.perksFlawsData.perks); }
    getFlawCategories() { return this.categoriesOf(this.perksFlawsData.flaws); }

    categoriesOf(definitions) {
        return [...new Set(definitions.map(d => d.category).filter(Boolean))].sort();
    }

    /**
     * Build a character's copy of a definition with its chosen option resolved
     * @param {string} kind - 'perk' or 'flaw'
     * @param {string} id - Definition ID
     * @param {string|null} option - Option key, required when the points are variable
     * @param {string} detail - Who or what it is about
     * @returns {Object|null} The entry, or null if the ID or option is unknown
     */
    resolve(kind, id, option, detail = '') {
        const definition = this.perksFlawsData[`${kind}s`].find(d => d.id === id);
        if (!definition) return null;

        const base = { ...definition, detail: definition.detailPrompt ? cleanDetail(detail) : '' };
        const points = definition[POINTS_FIELD[kind]];
        if (!isVariable(points)) {
            return { ...base, option: null, points: Math.abs(points) };
        }
        if (!Object.hasOwn(points, option)) return null;
        return { ...base, option, points: Math.abs(points[option]) };
    }

    /** Whether another pick of this entry would only repeat one the character already has */
    isDuplicate(entry, picks) {
        const same = picks.filter(pick => pick.id === entry.id && pick.key !== entry.key);
        if (!entry.repeatable) return same.length > 0;
        // Without a detail to tell them apart, the option must differ
        return !entry.detailPrompt && same.some(pick => pick.option === entry.option);
    }

    addPerk(id, option = null, detail = '') {
        const perk = this.resolve('perk', id, option, detail);
        if (!perk) return fail('Choose a valid option for that perk.');
        if (this.isDuplicate(perk, this.characterPerks)) return fail('That perk is already selected.');
        if (!this.canSpend(perk.points)) return fail(`Not enough skill points for ${perk.name} (${perk.points} SP).`);
        this.characterPerks.push({ ...perk, key: uniqueKey(id, this.characterPerks) });
        return OK;
    }

    updatePerk(key, option) {
        const index = this.characterPerks.findIndex(p => p.key === key);
        const current = this.characterPerks[index];
        const perk = current && this.resolve('perk', current.id, option, current.detail);
        if (!perk) return fail('Choose a valid option for that perk.');
        perk.key = key;
        if (this.isDuplicate(perk, this.characterPerks)) return fail('That perk is already selected.');
        if (!this.canSpend(perk.points - current.points)) {
            return fail(`Not enough skill points for that ${perk.name} option.`);
        }
        this.characterPerks[index] = perk;
        return OK;
    }

    removePerk(key) {
        this.characterPerks = this.characterPerks.filter(p => p.key !== key);
        return OK;
    }

    addFlaw(id, option = null, detail = '') {
        const flaw = this.resolve('flaw', id, option, detail);
        if (!flaw) return fail('Choose a valid option for that flaw.');
        if (this.isDuplicate(flaw, this.characterFlaws)) return fail('That flaw is already selected.');
        if (this.getFlawPoints().used + flaw.points > this.maxFlawPoints) {
            return fail(`${flaw.name} would exceed the ${this.maxFlawPoints}-point flaw limit.`);
        }
        this.characterFlaws.push({ ...flaw, key: uniqueKey(id, this.characterFlaws) });
        return OK;
    }

    updateFlaw(key, option) {
        const index = this.characterFlaws.findIndex(f => f.key === key);
        const current = this.characterFlaws[index];
        const flaw = current && this.resolve('flaw', current.id, option, current.detail);
        if (!flaw) return fail('Choose a valid option for that flaw.');
        flaw.key = key;
        if (this.isDuplicate(flaw, this.characterFlaws)) return fail('That flaw is already selected.');
        const change = flaw.points - current.points;
        if (change > 0 && this.getFlawPoints().used + change > this.maxFlawPoints) {
            return fail(`That option would exceed the ${this.maxFlawPoints}-point flaw limit.`);
        }
        if (!this.canSpend(-change)) return fail(`The points from ${flaw.name} are already spent.`);
        this.characterFlaws[index] = flaw;
        return OK;
    }

    /** Removing a flaw takes back the points it granted, so they must be unspent */
    removeFlaw(key) {
        const flaw = this.characterFlaws.find(f => f.key === key);
        if (!flaw) return OK;
        if (!this.canSpend(flaw.points)) {
            return fail(`The points from ${flaw.name} are already spent. Free up ${flaw.points} SP first.`);
        }
        this.characterFlaws = this.characterFlaws.filter(f => f.key !== key);
        return OK;
    }

    /**
     * @param {string} kind - 'perk' or 'flaw'
     * @param {string} key - Key of the pick
     * @param {string} detail - Who or what it is about
     */
    setDetail(kind, key, detail) {
        const list = kind === 'perk' ? 'characterPerks' : 'characterFlaws';
        this[list] = this[list].map(pick => (pick.key === key ? { ...pick, detail: cleanDetail(detail) } : pick));
    }

    /**
     * Replace all selections, e.g. when loading a character. Entries are rebuilt from the
     * definitions, so saved names and costs are never trusted; unknown entries are dropped.
     * @param {Array<{id: string, option: string|null, detail: string}>} perks
     * @param {Array<{id: string, option: string|null, detail: string}>} flaws
     */
    setCharacterPerksFlaws(perks = [], flaws = []) {
        const rebuild = (kind, entries) => entries.reduce((picks, saved) => {
            const definition = this.perksFlawsData[`${kind}s`].find(d => d.id === saved.id);
            const option = saved.option ?? definition?.defaultOption ?? null;
            const entry = this.resolve(kind, saved.id, option, saved.detail);
            if (entry && !this.isDuplicate(entry, picks)) {
                picks.push({ ...entry, key: uniqueKey(entry.id, picks) });
            }
            return picks;
        }, []);
        this.characterPerks = rebuild('perk', perks);
        this.characterFlaws = rebuild('flaw', flaws);
    }

    resetPerksFlaws() {
        this.characterPerks = [];
        this.characterFlaws = [];
    }

    /**
     * @returns {{perksCost: number, flawsPoints: number, netAdjustment: number}}
     */
    calculatePointsAdjustment() {
        const sum = entries => entries.reduce((total, entry) => total + entry.points, 0);
        const perksCost = sum(this.characterPerks);
        const flawsPoints = sum(this.characterFlaws);
        return { perksCost, flawsPoints, netAdjustment: flawsPoints - perksCost };
    }

    getFlawPoints() {
        const used = this.calculatePointsAdjustment().flawsPoints;
        return { used, max: this.maxFlawPoints, remaining: this.maxFlawPoints - used };
    }

    filterPerksByCategory(category) { return this.filter(this.perksFlawsData.perks, category); }
    filterFlawsByCategory(category) { return this.filter(this.perksFlawsData.flaws, category); }
    searchPerks(query) { return this.search(this.perksFlawsData.perks, query); }
    searchFlaws(query) { return this.search(this.perksFlawsData.flaws, query); }

    filter(definitions, category) {
        if (!category || category === 'all') return [...definitions];
        return definitions.filter(d => d.category?.toLowerCase() === category.toLowerCase());
    }

    search(definitions, query) {
        const text = (query || '').toLowerCase();
        return definitions.filter(d =>
            d.name.toLowerCase().includes(text) || d.description?.toLowerCase().includes(text)
        );
    }
}
