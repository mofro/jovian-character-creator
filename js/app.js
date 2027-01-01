/**
 * File: js/app.js
 * Main application script for the Jovian Chronicles Character Creator
 */

import { eventBus } from './eventBus.js';
import { CharacterState } from './characterState.js';
import AttributesUI from './attributesUI.js';
import SkillsUI from './skillsUI.js';
import PerksFlawsUI from './perksFlawsUI.js';
import SecondaryTraitsUI from './secondaryTraitsUI.js';
import SummaryUI from './summaryUI.js';
import { rules } from './rules.js';

class JovianCharacterCreator {
    constructor() {
        this.eventBus = eventBus;
        this.characterState = new CharacterState(this.eventBus);
        this.skillsData = null;
        this.perksFlawsData = null;
        this.init();
    }

    async init() {
        try {
            // Wait for the DOM to fully load
            if (document.readyState !== 'complete') {
                await new Promise(resolve => window.addEventListener('load', resolve));
            }
    
            await this.loadData();
            // Initialize UI components
            this.initUI();
    
            // Set up event listeners
            this.setupEventListeners();
        } catch (error) {
            console.error('Initialization error:', error);
            this.showError('Error initializing application. Please refresh and try again.');
        }
    }

    /**
     * Fetch the skill, perk and flaw definitions
     */
    async loadData() {
        const load = async url => {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`);
            return response.json();
        };
        [this.skillsData, this.perksFlawsData] = await Promise.all([
            load('data/skills.json'),
            load('data/perks-flaws.json')
        ]);
    }

    initUI() {
        const byId = id => document.getElementById(id);
        const state = this.characterState;
        const warn = message => this.showMessage(message, 'warning');

        this.attributesUI = new AttributesUI(byId('attributes-tab'), {
            maxCharacterPoints: state.getCharacterPoints().max,
            onUpdate: (attributes, used) => state.updateAttributes(attributes, used),
            onConvert: amount => {
                const result = state.convertCharacterPoints(amount);
                if (!result.ok) warn(result.reason);
            }
        });

        this.skillsUI = new SkillsUI(byId('skills-tab'), {
            skillsData: this.skillsData,
            maxSkillPoints: state.getSkillPoints().max,
            onUpdate: (skills, used) => state.updateSkills(skills, used),
            onError: warn
        });

        this.perksFlawsUI = new PerksFlawsUI(byId('perks-flaws-tab'), this.perksFlawsData, {
            maxFlawPoints: state.getLimits().flawPoints,
            canSpend: cost => state.canSpendSkillPoints(cost),
            onUpdate: (perks, flaws, modifier) => state.updatePerksFlaws(perks, flaws, modifier),
            onError: warn
        });

        this.secondaryTraitsUI = new SecondaryTraitsUI(byId('secondary-traits-tab'), {
            attributesManager: this.attributesUI.getAttributeManager(),
            skillsManager: this.skillsUI.getSkillManager(),
            onUpdate: traits => state.updateSecondaryTraits(traits)
        });

        this.summaryUI = new SummaryUI(byId('character-summary-container'), state);

        this.setupTabNavigation();
    }

    /**
     * Pass the state's budgets and modifiers to the components and redraw them.
     * This only renders, so it cannot trigger another state change.
     */
    refresh() {
        const { max, converted } = this.characterState.getCharacterPoints();
        this.attributesUI.setBudget(max, converted);
        this.skillsUI.setMaxSkillPoints(this.characterState.getSkillPoints().max);
        this.perksFlawsUI.setMaxFlawPoints(this.characterState.getLimits().flawPoints);

        const { perks, flaws } = this.characterState.getState().perksFlaws;
        this.secondaryTraitsUI.setStaminaModifier(
            [...perks, ...flaws].reduce((sum, { id }) => sum + (rules.staminaModifiers[id] || 0), 0)
        );

        this.updateFooterPointsDisplay();
        this.summaryUI.update();
    }

    /**
     * Set up event listeners
     */
    setupEventListeners() {
        const settingCards = document.querySelectorAll('.setting-card');
        settingCards.forEach(card => {
            card.addEventListener('click', () => this.characterState.changeGameSetting(card.dataset.setting));
        });
        this.eventBus.subscribe('setting:changed', ({ setting }) => {
            settingCards.forEach(card => card.classList.toggle('selected', card.dataset.setting === setting));
        });

        this.eventBus.subscribe('state:changed', () => this.refresh());

        this.setupSaveLoad();
        this.refresh();
    }

    /**
     * Wire up the character details and the save, load, export, import and reset controls
     */
    setupSaveLoad() {
        const byId = id => document.getElementById(id);
        const fields = ['name', 'concept', 'faction', 'nativeLanguage'];

        fields.forEach(field => {
            byId(`character-${field}`).addEventListener('input', event => {
                this.characterState.updateBasic({ [field]: event.target.value.trim() });
            });
        });

        const attempt = (action, success) => {
            try {
                action();
                this.showMessage(success(), 'success');
            } catch (error) {
                this.showMessage(error.message, 'error');
            }
        };
        const currentName = () => this.characterState.getState().basic.name;

        byId('save-character').addEventListener('click', () => {
            if (!currentName()) {
                this.showMessage('Please enter a character name', 'error');
            } else if (this.characterState.saveCharacter()) {
                this.showMessage(`Character "${currentName()}" saved`, 'success');
            } else {
                this.showMessage('The browser could not save this character. Try Export instead.', 'error');
            }
        });

        byId('load-character').addEventListener('click', () => {
            const name = byId('load-character-select').value;
            if (!name) {
                this.showMessage('Please select a character to load', 'warning');
                return;
            }
            attempt(() => this.characterState.loadSavedCharacter(name), () => `Character "${name}" loaded`);
        });

        byId('export-character').addEventListener('click', () => this.exportCharacter());

        byId('import-character').addEventListener('click', () => byId('import-file').click());
        byId('import-file').addEventListener('change', async event => {
            const [file] = event.target.files;
            event.target.value = ''; // so the same file can be chosen again
            if (!file) return;
            let data;
            try {
                data = JSON.parse(await file.text());
            } catch {
                this.showMessage('That file is not valid JSON.', 'error');
                return;
            }
            attempt(() => this.characterState.loadCharacter(data), () => `Imported "${currentName() || 'unnamed character'}"`);
        });

        byId('reset-character').addEventListener('click', () => {
            if (confirm('Reset the character? All unsaved changes will be lost.')) {
                this.characterState.resetCharacter();
                this.showMessage('Character reset', 'info');
            }
        });

        this.eventBus.subscribe('character:saved', ({ name }) => {
            this.loadSavedCharacters();
            byId('load-character-select').value = name;
        });

        this.eventBus.subscribe('character:reset', () => {
            fields.forEach(field => { byId(`character-${field}`).value = ''; });
            this.attributesUI.resetAttributes();
            this.skillsUI.resetSkills();
            this.perksFlawsUI.resetPerksFlaws();
        });

        this.eventBus.subscribe('character:loaded', character => {
            fields.forEach(field => { byId(`character-${field}`).value = character.basic[field]; });
            this.attributesUI.setAttributeValues(character.attributes);
            this.skillsUI.setCharacterSkills(character.skills);
            this.perksFlawsUI.setCharacterPerksFlaws(character.perks, character.flaws);
        });

        this.loadSavedCharacters();
    }

    /**
     * Download the current character as a JSON file
     */
    exportCharacter() {
        const character = this.characterState.toSaveData();
        const fileName = character.basic.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'character';
        const url = URL.createObjectURL(new Blob([JSON.stringify(character, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${fileName}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    /**
     * Load saved characters into the select dropdown
     */
    loadSavedCharacters() {
        const selectElement = document.getElementById('load-character-select');
        if (!selectElement) return;
        
        // Clear select options except the default
        while (selectElement.options.length > 1) {
            selectElement.remove(1);
        }
        
        // Get saved characters
        const savedCharacters = this.characterState.getSavedCharacters();
        
        // Add options for each saved character
        savedCharacters.forEach(character => {
            const option = document.createElement('option');
            option.value = character.name;
            option.textContent = character.name;
            
            // Add faction if available
            if (character.faction) {
                option.textContent += ` (${character.faction})`;
            }
            
            selectElement.appendChild(option);
        });
    }

    updateFooterPointsDisplay() {
        const { used, max, remaining } = this.characterState.getSkillPoints();
        const display = document.getElementById('footer-skill-points-display');
        display.textContent = remaining < 0
            ? `${used}/${max} (overspent by ${-remaining})`
            : `${used}/${max} (${remaining} remaining)`;
        display.classList.toggle('overspent', remaining < 0);
    }

    /**
     * Show a message to the user
     * @param {string} message - Message text
     * @param {string} type - Message type (success, error, warning, info)
     */
    showMessage(message, type = "info") {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        // Create close button
        const closeBtn = document.createElement('button');
        closeBtn.className = 'notification-close';
        closeBtn.innerHTML = '&times;';
        closeBtn.addEventListener('click', () => {
            document.body.removeChild(notification);
        });
        
        notification.appendChild(closeBtn);
        
        // Add to body
        document.body.appendChild(notification);
        
        // Auto-remove after 3 seconds
        setTimeout(() => {
            if (document.body.contains(notification)) {
                document.body.removeChild(notification);
            }
        }, 3000);
    }

    /**
     * Show an error message
     * @param {string} message - Error message
     */
    showError(message) {
        this.showMessage(message, "error");
    }

    setupTabNavigation() {
        const buttons = document.querySelectorAll('.tab-button');
        const panes = document.querySelectorAll('.tab-pane');
        buttons.forEach(button => {
            button.addEventListener('click', () => {
                buttons.forEach(b => b.classList.toggle('active', b === button));
                panes.forEach(p => p.classList.toggle('active', p.id === `${button.dataset.tab}-tab`));
            });
        });
    }
}

// Initialize the application when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.jovianApp = new JovianCharacterCreator();
});