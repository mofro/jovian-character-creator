/**
 * File: js/summaryUI.js
 * Read-only character sheet, drawn entirely from CharacterState
 */

import { element, entryLabel, signed, skillLabel } from './format.js';
import { rules } from './rules.js';
import { findProblems } from './validation.js';

export default class SummaryUI {
    /**
     * @param {HTMLElement} container
     * @param {CharacterState} characterState
     */
    constructor(container, characterState) {
        this.container = container;
        this.characterState = characterState;
    }

    update() {
        const { basic, attributes, skills, perksFlaws, secondaryTraits: traits } = this.characterState.getState();
        const characterPoints = this.characterState.getCharacterPoints();
        const skillPoints = this.characterState.getSkillPoints();

        const heading = element('div', 'summary-heading');
        heading.append(
            element('h2', '', basic.name || 'Unnamed character'),
            element('p', '', [basic.concept, basic.faction, this.characterState.getLimits().name].filter(Boolean).join(' · '))
        );

        const grid = element('div', 'summary-grid');
        grid.append(
            this.section('Attributes', Object.entries(attributes).map(([code, value]) => [code, signed(value)])),
            this.section('Secondary Traits', [
                ['Strength', signed(traits.STR)],
                ['Health', signed(traits.HLT)],
                ['Stamina', traits.STA],
                ['Unarmed Damage', traits.UD],
                ['Armed Damage', traits.AD],
                ['Flesh Wound', traits.fleshWound],
                ['Deep Wound', traits.deepWound],
                ['Instant Death', traits.instantDeath],
                ['System Shock', traits.systemShock]
            ]),
            this.section('Skills (Level/Complexity)', [[
                `${basic.nativeLanguage || 'Native language'} (native, free)`,
                `${rules.nativeLanguageLevel(attributes.KNO)}/1`
            ], ...skills.map(skill => [
                skill.specializations.length ? `${skillLabel(skill)}: ${skill.specializations.join(', ')}` : skillLabel(skill),
                `${skill.level}/${skill.complexity}`
            ])]),
            this.section('Perks', perksFlaws.perks.map(perk => [entryLabel(perk), `${-perk.points} SP`]), 'No perks'),
            this.section('Flaws', perksFlaws.flaws.map(flaw => [entryLabel(flaw), `+${flaw.points} SP`]), 'No flaws'),
            this.section('Points', [
                ['Character Points', `${characterPoints.used}/${characterPoints.max}`],
                ['Turned into Skill Points', characterPoints.converted],
                ['Emergency Dice', Math.max(0, characterPoints.remaining)],
                ['Skill Points', `${skillPoints.used}/${skillPoints.max}`]
            ])
        );

        this.container.replaceChildren(heading, this.problems(), grid);
    }

    problems() {
        const problems = findProblems(this.characterState);
        const box = element('div', `summary-status ${problems.length ? 'has-problems' : 'is-ready'}`);
        if (problems.length === 0) {
            box.textContent = 'This character follows the rules and is ready to play.';
            return box;
        }
        const list = element('ul');
        problems.forEach(problem => list.appendChild(element('li', '', problem)));
        box.append(element('strong', '', 'Before you play:'), list);
        return box;
    }

    /**
     * @param {string} title
     * @param {Array<[string, string|number]>} rows
     * @param {string} emptyText - Shown when there are no rows
     */
    section(title, rows, emptyText = '') {
        const section = element('section', 'summary-section');
        section.appendChild(element('h3', '', title));
        if (rows.length === 0) {
            section.appendChild(element('p', 'summary-empty', emptyText));
            return section;
        }
        const list = element('dl');
        rows.forEach(([label, value]) => {
            const row = element('div');
            row.append(element('dt', '', label), element('dd', '', String(value)));
            list.appendChild(row);
        });
        section.appendChild(list);
        return section;
    }
}
