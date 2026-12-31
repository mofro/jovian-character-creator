/**
 * File: js/perksFlawsUI.js
 * UI component for perks and flaws management in the Jovian Chronicles Character Creator
 */

import PerksFlawsManager from './perksFlawsManager.js';
import { MAX_DETAIL_LENGTH } from './picks.js';
import { element, entryLabel, isEditingDetail, optionLabel, signed } from './format.js';

/**
 * PerksFlawsUI Class
 * Handles the UI elements for perks and flaws section
 */
export default class PerksFlawsUI {
    /**
     * Initialize the PerksFlawsUI
     * @param {HTMLElement} container - Container element for the perks and flaws UI
     * @param {Object} perksFlawsData - Perks and flaws data
     * @param {Object} config
     * @param {number} config.maxFlawPoints - Maximum allowed flaw points
     * @param {Function} config.canSpend - (skillPoints) => boolean
     * @param {Function} config.onUpdate - Called with (perks, flaws, pointsModifier) on change
     * @param {Function} config.onError - Called with a message when a choice is refused
     */
    constructor(container, perksFlawsData, { maxFlawPoints, canSpend, onUpdate, onError }) {
        this.container = container;
        this.perksFlawsManager = new PerksFlawsManager(perksFlawsData, maxFlawPoints, canSpend);
        this.onUpdateCallback = onUpdate;
        this.onError = onError || (() => {});

        // First, clear the container to prevent duplication
        this.container.innerHTML = '';

        // Tab state
        this.activeTab = 'perks'; // 'perks' or 'flaws'

        // Filter and search state
        this.perkCategory = 'all';
        this.flawCategory = 'all';
        this.perkSearchQuery = '';
        this.flawSearchQuery = '';

        // Create UI elements
        this.createUI();

        // Update UI with initial state
        this.updateUI();
    }

    /**
     * Create the initial UI elements
     */
    createUI() {
        // Create section header
        const header = document.createElement('div');
        header.className = 'section-header';
        header.innerHTML = `
            <h2>Perks & Flaws</h2>
            <div class="points">
                <span id="perks-flaws-points-display">0 SP</span>
            </div>
        `;
        this.container.appendChild(header);

        // Create tabs
        const tabs = document.createElement('div');
        tabs.className = 'perks-flaws-tabs';
        tabs.innerHTML = `
            <button id="perks-tab" class="tab-btn active">Perks</button>
            <button id="flaws-tab" class="tab-btn">Flaws</button>
        `;
        this.container.appendChild(tabs);

        // Add event listeners for tabs
        const perksTab = tabs.querySelector('#perks-tab');
        const flawsTab = tabs.querySelector('#flaws-tab');

        perksTab.addEventListener('click', () => {
            this.activeTab = 'perks';
            perksTab.classList.add('active');
            flawsTab.classList.remove('active');
            this.updateUI();
        });

        flawsTab.addEventListener('click', () => {
            this.activeTab = 'flaws';
            flawsTab.classList.add('active');
            perksTab.classList.remove('active');
            this.updateUI();
        });

        // Create content container
        const content = document.createElement('div');
        content.className = 'perks-flaws-content';
        this.container.appendChild(content);
        this.contentContainer = content;

        // Create selected perks and flaws summary
        const summary = document.createElement('div');
        summary.className = 'perks-flaws-summary';
        summary.innerHTML = `
            <h3>Selected Perks & Flaws</h3>
            <div class="selected-perks-flaws">
                <div class="selected-perks">
                    <h4>Perks</h4>
                    <ul id="selected-perks-list" class="selected-list"></ul>
                </div>
                <div class="selected-flaws">
                    <h4>Flaws</h4>
                    <ul id="selected-flaws-list" class="selected-list"></ul>
                </div>
            </div>
            <div class="perks-flaws-totals">
                <div class="total-item">
                    <span>Perks Cost:</span>
                    <span id="perks-cost">0 SP</span>
                </div>
                <div class="total-item">
                    <span>Flaws Points:</span>
                    <span id="flaws-points">0 SP</span>
                </div>
                <div class="total-item total-net">
                    <span>Net Adjustment:</span>
                    <span id="net-adjustment">0 SP</span>
                </div>
            </div>
        `;
        this.container.appendChild(summary);
    }

    /**
     * Update the UI based on current state
     */
    updateUI() {
        this.updateContentContainer();
        this.updateSelectedSummary();
        this.updatePointsDisplay();
    }

    /**
     * Render, then report the current perks and flaws to the application state
     */
    commit() {
        this.updateUI();

        if (this.onUpdateCallback) {
            const perksFlawsData = this.getPerksFlawsData();
            this.onUpdateCallback(
                perksFlawsData.perks || [],
                perksFlawsData.flaws || [],
                perksFlawsData.pointsModifier || 0
            );
        }
    }

    /**
     * Update the content container based on active tab
     */
    updateContentContainer() {
        // Redrawing would replace the box being typed in
        if (isEditingDetail(this.contentContainer)) return;

        // Clear existing content
        this.contentContainer.innerHTML = '';

        if (this.activeTab === 'perks') {
            this.renderPerksContent();
        } else {
            this.renderFlawsContent();
        }
    }

    /**
     * Render perks content
     */
    renderPerksContent() {
        // Create controls
        const controls = document.createElement('div');
        controls.className = 'perks-flaws-controls';
        controls.innerHTML = `
            <div class="filter-group">
                <label for="perk-category-filter">Category</label>
                <select id="perk-category-filter">
                    <option value="all">All Categories</option>
                    ${this.perksFlawsManager.getPerkCategories().map(category => 
                        `<option value="${category.toLowerCase()}" ${this.perkCategory === category.toLowerCase() ? 'selected' : ''}>${category}</option>`
                    ).join('')}
                </select>
            </div>
            
            <div class="filter-group">
                <label for="perk-search">Search</label>
                <input type="text" id="perk-search" placeholder="Search perks..." value="${this.perkSearchQuery}">
            </div>
        `;
        this.contentContainer.appendChild(controls);
        
        // Add event listeners for controls
        const categoryFilter = controls.querySelector('#perk-category-filter');
        categoryFilter.addEventListener('change', () => {
            this.perkCategory = categoryFilter.value;
            this.renderPerksList(perksList);
        });
        
        const searchInput = controls.querySelector('#perk-search');
        searchInput.addEventListener('input', () => {
            this.perkSearchQuery = searchInput.value;
            this.renderPerksList(perksList);
        });
        
        const perksList = document.createElement('div');
        perksList.className = 'perks-flaws-list';
        this.renderPerksList(perksList);
        this.contentContainer.appendChild(perksList);
    }

    /**
     * Fill the perk list from the current category and search text.
     * Separate from the controls so typing does not rebuild the search box.
     * @param {HTMLElement} perksList - List element to fill
     */
    renderPerksList(perksList) {
        perksList.innerHTML = '';

        const matches = new Set(this.perksFlawsManager.searchPerks(this.perkSearchQuery));
        const perks = this.perksFlawsManager
            .filterPerksByCategory(this.perkCategory)
            .filter(perk => matches.has(perk));
        
        // If no perks to display
        if (perks.length === 0) {
            const noPerksMessage = document.createElement('div');
            noPerksMessage.className = 'no-items-message';
            noPerksMessage.textContent = 'No perks match your criteria.';
            perksList.appendChild(noPerksMessage);
        } else {
            // Create perk items
            perks.forEach(perk => {
                const perkItem = this.createPerkItem(perk);
                perksList.appendChild(perkItem);
            });
        }
    }

    /**
     * Render flaws content
     */
    renderFlawsContent() {
        // Create controls
        const controls = document.createElement('div');
        controls.className = 'perks-flaws-controls';
        
        // Add flaw points tracker
        const flawPoints = this.perksFlawsManager.getFlawPoints();
        const flawPointsTracker = document.createElement('div');
        flawPointsTracker.className = 'flaw-points-tracker';
        flawPointsTracker.innerHTML = `
            <span>Flaw Points:</span>
            <span id="flaw-points-display">${flawPoints.used}/${flawPoints.max}</span>
        `;
        controls.appendChild(flawPointsTracker);
        
        // Add filters
        controls.innerHTML += `
            <div class="filter-group">
                <label for="flaw-category-filter">Category</label>
                <select id="flaw-category-filter">
                    <option value="all">All Categories</option>
                    ${this.perksFlawsManager.getFlawCategories().map(category => 
                        `<option value="${category.toLowerCase()}" ${this.flawCategory === category.toLowerCase() ? 'selected' : ''}>${category}</option>`
                    ).join('')}
                </select>
            </div>
            
            <div class="filter-group">
                <label for="flaw-search">Search</label>
                <input type="text" id="flaw-search" placeholder="Search flaws..." value="${this.flawSearchQuery}">
            </div>
        `;
        this.contentContainer.appendChild(controls);
        
        // Add event listeners for controls
        const categoryFilter = controls.querySelector('#flaw-category-filter');
        categoryFilter.addEventListener('change', () => {
            this.flawCategory = categoryFilter.value;
            this.renderFlawsList(flawsList);
        });
        
        const searchInput = controls.querySelector('#flaw-search');
        searchInput.addEventListener('input', () => {
            this.flawSearchQuery = searchInput.value;
            this.renderFlawsList(flawsList);
        });
        
        const flawsList = document.createElement('div');
        flawsList.className = 'perks-flaws-list';
        this.renderFlawsList(flawsList);
        this.contentContainer.appendChild(flawsList);
    }

    /**
     * Fill the flaw list from the current category and search text.
     * Separate from the controls so typing does not rebuild the search box.
     * @param {HTMLElement} flawsList - List element to fill
     */
    renderFlawsList(flawsList) {
        flawsList.innerHTML = '';

        const matches = new Set(this.perksFlawsManager.searchFlaws(this.flawSearchQuery));
        const flaws = this.perksFlawsManager
            .filterFlawsByCategory(this.flawCategory)
            .filter(flaw => matches.has(flaw));
        
        // If no flaws to display
        if (flaws.length === 0) {
            const noFlawsMessage = document.createElement('div');
            noFlawsMessage.className = 'no-items-message';
            noFlawsMessage.textContent = 'No flaws match your criteria.';
            flawsList.appendChild(noFlawsMessage);
        } else {
            // Create flaw items
            flaws.forEach(flaw => {
                const flawItem = this.createFlawItem(flaw);
                flawsList.appendChild(flawItem);
            });
        }
    }

    createPerkItem(perk) {
        return this.createItem('perk', perk, perk.cost, this.perksFlawsManager.getCharacterPerks());
    }

    createFlawItem(flaw) {
        return this.createItem('flaw', flaw, flaw.value, this.perksFlawsManager.getCharacterFlaws());
    }

    /**
     * Create the card for one perk or flaw
     * @param {string} kind - 'perk' or 'flaw'
     * @param {Object} definition - Perk or flaw definition
     * @param {number|Object} points - Fixed points, or a map of option key to points
     * @param {Array} selections - The character's current perks or flaws
     * @returns {HTMLElement} Card element
     */
    createItem(kind, definition, points, selections) {
        const picks = selections.filter(entry => entry.id === definition.id);
        const options = typeof points === 'object' ? Object.entries(points) : null;
        const word = kind === 'perk' ? 'Cost' : 'Value';

        const item = element('div', `perks-flaws-item${picks.length ? ' selected' : ''}`);
        item.dataset.id = definition.id;

        const header = element('div', 'item-header');
        header.appendChild(element('h4', 'item-name', definition.name));
        const prices = options?.map(([, value]) => value).sort((a, b) => Math.abs(a) - Math.abs(b));
        const range = prices ? `${prices[0]} to ${prices[prices.length - 1]}` : points;
        header.appendChild(element('div', `item-${kind === 'perk' ? 'cost' : 'value'}`, `${word}: ${range} SP`));
        item.appendChild(header);

        if (definition.description) {
            item.appendChild(element('div', 'item-description', definition.description));
        }

        picks.forEach(pick => {
            item.appendChild(this.createControls(kind, definition, options, pick));
            if (definition.detailPrompt) item.appendChild(this.createDetailInput(kind, pick));
        });
        if (picks.length === 0 || definition.repeatable) {
            item.appendChild(this.createControls(kind, definition, options, null, picks.length > 0));
        }

        return item;
    }

    /**
     * Create the option menu and button for one pick, or for adding a new one
     * @param {string} kind - 'perk' or 'flaw'
     * @param {Object} definition - Perk or flaw definition
     * @param {Array|null} options - [key, points] pairs when the points are variable
     * @param {Object|null} pick - The pick to change or remove, or null to add one
     * @param {boolean} isAnother - Whether the character already has one
     * @returns {HTMLElement}
     */
    createControls(kind, definition, options, pick, isAnother = false) {
        const controls = element('div', 'item-controls');
        let select = null;
        if (options) {
            select = element('select', kind === 'perk' ? 'cost-select' : 'value-select');
            select.setAttribute('aria-label', `${definition.name} option`);
            options.forEach(([key, value]) => {
                const option = element('option', '', `${optionLabel(key)} (${value} SP)`);
                option.value = key;
                select.appendChild(option);
            });
            if (pick) {
                select.value = pick.option;
                select.addEventListener('change', () => this.apply('update', kind, pick.key, select.value));
            }
            const group = element('div', 'select-group');
            group.appendChild(select);
            controls.appendChild(group);
        }

        const label = pick ? 'Remove' : isAnother ? 'Add another' : 'Add';
        const button = element('button', `action-btn ${pick ? 'remove-btn' : 'add-btn'}`, label);
        button.addEventListener('click', () => {
            if (pick) this.apply('remove', kind, pick.key);
            else this.apply('add', kind, definition.id, select?.value ?? null);
        });
        controls.appendChild(button);
        return controls;
    }

    /** Create the box that says who or what a pick is about */
    createDetailInput(kind, pick) {
        const input = element('input', 'detail-input');
        input.value = pick.detail;
        input.placeholder = pick.detailPrompt;
        input.maxLength = MAX_DETAIL_LENGTH;
        input.setAttribute('aria-label', `${pick.name}: ${pick.detailPrompt}`);
        input.addEventListener('input', () => {
            this.perksFlawsManager.setDetail(kind, pick.key, input.value);
            this.commit();
        });
        return input;
    }

    /**
     * Run a manager action, then either commit it or explain why it was refused
     * @param {string} action - 'add', 'update' or 'remove'
     * @param {string} kind - 'perk' or 'flaw'
     * @param {string} target - Definition ID when adding, otherwise the key of the pick
     * @param {string|null} option - Chosen option key
     */
    apply(action, kind, target, option) {
        const method = `${action}${kind === 'perk' ? 'Perk' : 'Flaw'}`;
        const result = this.perksFlawsManager[method](target, option);
        if (result.ok) {
            this.commit();
        } else {
            this.onError(result.reason);
            this.updateUI(); // put a refused dropdown change back
        }
    }

    /**
     * Update the selected perks and flaws summary
     */
    updateSelectedSummary() {
        this.renderSelected('perk', this.perksFlawsManager.getCharacterPerks());
        this.renderSelected('flaw', this.perksFlawsManager.getCharacterFlaws());
    }

    renderSelected(kind, entries) {
        const list = document.getElementById(`selected-${kind}s-list`);
        list.innerHTML = '';

        if (entries.length === 0) {
            list.appendChild(element('li', 'empty-item', `No ${kind}s selected`));
            return;
        }

        entries.forEach(entry => {
            const item = element('li', 'selected-item');
            item.appendChild(element('span', 'item-name', entryLabel(entry)));
            item.appendChild(element('span', 'item-cost', `${kind === 'perk' ? -entry.points : signed(entry.points)} SP`));
            const remove = element('button', 'remove-btn small', '×');
            remove.setAttribute('aria-label', `Remove ${entryLabel(entry)}`);
            remove.addEventListener('click', () => this.apply('remove', kind, entry.key));
            item.appendChild(remove);
            list.appendChild(item);
        });
    }

    /**
     * Update the points display
     */
    updatePointsDisplay() {
        const points = this.perksFlawsManager.calculatePointsAdjustment();
        
        // Update points in the header
        const pointsDisplay = document.getElementById('perks-flaws-points-display');
        if (pointsDisplay) {
            const sign = points.netAdjustment > 0 ? '+' : '';
            pointsDisplay.textContent = `${sign}${points.netAdjustment} SP`;
            
            // Add a class to style positive/negative values
            pointsDisplay.className = points.netAdjustment >= 0 ? 'points positive' : 'points negative';
        }
        
        // Update points in the summary
        const perksCount = document.getElementById('perks-cost');
        const flawsPoints = document.getElementById('flaws-points');
        const netAdjustment = document.getElementById('net-adjustment');
        
        if (perksCount && flawsPoints && netAdjustment) {
            perksCount.textContent = `${points.perksCost} SP`;
            flawsPoints.textContent = `${points.flawsPoints} SP`;
            
            const sign = points.netAdjustment > 0 ? '+' : '';
            netAdjustment.textContent = `${sign}${points.netAdjustment} SP`;
            netAdjustment.className = points.netAdjustment >= 0 ? 'total-item positive' : 'total-item negative';
        }
    }

    /**
     * Set character perks and flaws
     * @param {Array} perks - Character perks
     * @param {Array} flaws - Character flaws
     */
    setCharacterPerksFlaws(perks, flaws) {
        this.perksFlawsManager.setCharacterPerksFlaws(perks, flaws);
        this.commit();
    }

    /**
     * Set maximum flaw points
     * @param {number} max - Maximum flaw points
     */
    setMaxFlawPoints(max) {
        this.perksFlawsManager.maxFlawPoints = max;
        this.updateUI();
    }

    /**
     * Get the current perks, flaws, and points adjustment
     * @returns {Object} Perks, flaws, and points adjustment
     */
    getPerksFlawsData() {
        const perks = this.perksFlawsManager.getCharacterPerks() || [];
        const flaws = this.perksFlawsManager.getCharacterFlaws() || [];
        const pointsAdjustment = this.perksFlawsManager.calculatePointsAdjustment() || { netAdjustment: 0 };
        
        return {
            perks,
            flaws,
            pointsModifier: pointsAdjustment.netAdjustment || 0
        };
    }

    /**
     * Reset all perks and flaws
     */
    resetPerksFlaws() {
        if (this.perksFlawsManager) {
            this.perksFlawsManager.resetPerksFlaws();
            this.commit();
        }
    }
}