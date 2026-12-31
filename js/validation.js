/**
 * File: js/validation.js
 * Book-rule checks that need the whole character rather than a single choice
 */

import { skillLabel } from './format.js';
import { rules } from './rules.js';

/**
 * @param {CharacterState} characterState
 * @returns {string[]} Problems for the player or GM to resolve; empty when the character is legal
 */
export function findProblems(characterState) {
    const { attributes, setting, skills, perksFlaws } = characterState.getState();
    const characterPoints = characterState.getCharacterPoints();
    const skillPoints = characterState.getSkillPoints();
    const problems = [];

    if (characterPoints.remaining < 0) {
        problems.push(`Character Points are overspent by ${-characterPoints.remaining}.`);
    }
    if (skillPoints.remaining < 0) {
        problems.push(`Skill Points are overspent by ${-skillPoints.remaining}.`);
    }
    if (skillPoints.remaining > 0) {
        problems.push(`${skillPoints.remaining} Skill Points are unspent. The book requires spending all of them.`);
    }

    const flawPoints = perksFlaws.flaws.reduce((sum, flaw) => sum + flaw.points, 0);
    const { flawPoints: maxFlawPoints } = characterState.getLimits();
    if (flawPoints > maxFlawPoints) {
        problems.push(`Flaws total ${flawPoints} points; the limit for this setting is ${maxFlawPoints}.`);
    }

    const seen = new Set();
    skills.filter(skill => skill.fieldPrompt).forEach(skill => {
        const label = skillLabel(skill);
        if (!skill.field) {
            if (!rules.settingsWithoutFields.includes(setting)) {
                problems.push(`${skill.name} needs a field: ${skill.fieldPrompt}`);
            }
        } else if (seen.has(label.toLowerCase())) {
            problems.push(`${label} is taken twice.`);
        }
        seen.add(label.toLowerCase());
    });

    skills.forEach(skill => {
        const limit = skill.specializeAbove;
        if (limit && skill.specializations.length === 0 && (skill.level > limit || skill.complexity > limit)) {
            problems.push(`${skillLabel(skill)} needs a specialization to go above ${limit}.`);
        }
    });

    perksFlaws.flaws.forEach(({ id, name }) => {
        const limits = rules.ageLimits[id];
        if (!limits) return;
        Object.entries(limits.attributes).forEach(([code, max]) => {
            if (attributes[code] > max) problems.push(`${name}: ${code} may not be above ${max}.`);
        });
        skills.forEach(skill => {
            if (skill.level > limits.skillLevel || skill.complexity > limits.skillComplexity) {
                problems.push(`${name}: ${skillLabel(skill)} may not be above ${limits.skillLevel}/${limits.skillComplexity}.`);
            }
        });
    });
    if (perksFlaws.flaws.filter(({ id }) => rules.ageLimits[id]).length > 1) {
        problems.push('A character cannot be both young and old.');
    }

    return problems;
}
