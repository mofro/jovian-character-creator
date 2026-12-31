// attributeManager.js - Manages attributes data and operations

import { rules } from './rules.js';

/**
 * Attribute Manager Class
 * Handles attribute data, calculations, and operations
 */
export default class AttributeManager {
    /**
     * Initialize the AttributeManager
     * @param {Object} config - Configuration object
     * @param {number} config.maxCharacterPoints - Maximum character points available
     * @param {function} config.onUpdate - Callback function when attributes change
     */
    constructor(config = {}) {
        // Set default values
        this.maxCharacterPoints = config.maxCharacterPoints || 30; // Default for Adventurous games
        this.usedCharacterPoints = 0;
        this.onUpdate = config.onUpdate || function() {};
        
        // Define attribute ranges
        this.normalRange = { min: -3, max: 3 };
        this.buildRange = { min: -5, max: 5 };
        
        // Define attributes with their details
        this.attributes = {
            AGI: {
                name: "Agility",
                abbr: "AGI",
                value: 0,
                description: "Physical coordination and dexterity",
                category: "physical",
                range: this.normalRange,
                tooltip: "Coordination, speed and reaction time. Pilots and fighters rely on it."
            },
            APP: {
                name: "Appearance",
                abbr: "APP",
                value: 0,
                description: "Physical attractiveness and presence",
                category: "social",
                range: this.normalRange,
                tooltip: "Good looks, and how they color other people's reactions."
            },
            BLD: {
                name: "Build",
                abbr: "BLD",
                value: 0,
                description: "Physical size and mass",
                category: "physical",
                range: this.buildRange,
                tooltip: "How big and heavy the character is, rather than how strong. The only attribute that runs from -5 to +5."
            },
            CRE: {
                name: "Creativity",
                abbr: "CRE",
                value: 0,
                description: "Mental agility and problem-solving",
                category: "mental",
                range: this.normalRange,
                tooltip: "Quick, inventive thinking when things do not go to plan."
            },
            FIT: {
                name: "Fitness",
                abbr: "FIT",
                value: 0,
                description: "Physical conditioning and endurance",
                category: "physical",
                range: this.normalRange,
                tooltip: "Stamina, suppleness and general physical condition."
            },
            INF: {
                name: "Influence",
                abbr: "INF",
                value: 0,
                description: "Leadership and persuasiveness",
                category: "social",
                range: this.normalRange,
                tooltip: "Charm and force of personality. Leaders and negotiators rely on it."
            },
            KNO: {
                name: "Knowledge",
                abbr: "KNO",
                value: 0,
                description: "Education and memory",
                category: "mental",
                range: this.normalRange,
                tooltip: "Education and memory."
            },
            PER: {
                name: "Perception",
                abbr: "PER",
                value: 0,
                description: "Awareness of surroundings",
                category: "mental",
                range: this.normalRange,
                tooltip: "How much the character notices. Scouts and investigators rely on it."
            },
            PSY: {
                name: "Psyche",
                abbr: "PSY",
                value: 0,
                description: "Mental stability and empathy",
                category: "psychological",
                range: this.normalRange,
                tooltip: "Luck, mood and emotional sensitivity."
            },
            WIL: {
                name: "Willpower",
                abbr: "WIL",
                value: 0,
                description: "Mental fortitude and determination",
                category: "psychological",
                range: this.normalRange,
                tooltip: "Discipline, resolve and the ability to push through pain."
            }
        };

        // Character Points set aside for conversion to Skill Points
        this.reservedPoints = 0;

        // Calculate initial used character points
        this.recalculatePoints();
    }

    /**
     * Get all attributes data
     * @returns {Object} The attributes object
     */
    getAttributes() {
        return this.attributes;
    }

    /**
     * Get used and maximum character points
     * @returns {Object} Object containing used and max character points
     */
    getCharacterPoints() {
        return {
            used: this.usedCharacterPoints,
            max: this.maxCharacterPoints
        };
    }

    /**
     * Set a specific attribute value
     * @param {string} attr - Attribute code (e.g., 'AGI')
     * @param {number} value - New value for the attribute
     * @returns {boolean} True if successful, false otherwise
     */
    setAttribute(attr, value) {
        // Check if attribute exists
        if (!this.attributes[attr]) {
            console.error(`Attribute ${attr} does not exist`);
            return false;
        }

        // Check if value is within range
        const range = this.attributes[attr].range;
        if (value < range.min || value > range.max) {
            console.error(`Value ${value} is outside valid range for ${attr}`);
            return false;
        }

        // Calculate point cost difference
        const oldValue = this.attributes[attr].value;
        const oldCost = this.getAttributeCost(oldValue);
        const newCost = this.getAttributeCost(value);
        const costDifference = newCost - oldCost;

        // Check if we have enough points for the increase
        if (!this.canAfford(costDifference)) {
            return false;
        }

        // Update attribute and recalculate
        this.attributes[attr].value = value;
        this.recalculatePoints();
        this.onUpdate();
        return true;
    }

    /**
     * Increase an attribute by 1
     * @param {string} attr - Attribute code (e.g., 'AGI')
     * @returns {boolean} True if successful, false otherwise
     */
    increaseAttribute(attr) {
        const currentValue = this.attributes[attr].value;
        const maxValue = this.attributes[attr].range.max;
        
        if (currentValue < maxValue) {
            return this.setAttribute(attr, currentValue + 1);
        }
        return false;
    }

    /**
     * Decrease an attribute by 1
     * @param {string} attr - Attribute code (e.g., 'AGI')
     * @returns {boolean} True if successful, false otherwise
     */
    decreaseAttribute(attr) {
        const currentValue = this.attributes[attr].value;
        const minValue = this.attributes[attr].range.min;
        
        if (currentValue > minValue) {
            return this.setAttribute(attr, currentValue - 1);
        }
        return false;
    }

    /**
     * Calculate the cost of an attribute value
     * @param {number} value - Attribute value
     * @returns {number} Cost in character points
     */
    getAttributeCost(value) {
        return rules.attributeCost(value);
    }

    /**
     * Recalculate total used character points
     */
    recalculatePoints() {
        let total = 0;
        
        // Sum up costs for all attributes
        for (const attr in this.attributes) {
            const value = this.attributes[attr].value;
            const cost = this.getAttributeCost(value);
            total += cost;
        }
        
        this.usedCharacterPoints = total;
    }

    /**
     * Reset all attributes to default values
     */
    resetAttributes() {
        // Reset each attribute to 0
        for (const attr in this.attributes) {
            this.attributes[attr].value = 0;
        }
        
        // Recalculate points
        this.recalculatePoints();
        this.onUpdate();
    }

    /**
     * Set attribute values from a provided object
     * @param {Object} attributesData - Object with attribute codes as keys and values
     */
    setAttributesFromData(attributesData) {
        if (!attributesData) return;
        
        for (const attr in this.attributes) {
            const { min, max } = this.attributes[attr].range;
            const value = Math.trunc(Number(attributesData[attr])) || 0;
            this.attributes[attr].value = Math.min(max, Math.max(min, value));
        }
        
        this.recalculatePoints();
        this.onUpdate();
    }

    /**
     * Get all attribute values as a simple object
     * @returns {Object} Object with attribute codes as keys and values
     */
    getAttributeValues() {
        const values = {};
        
        for (const attr in this.attributes) {
            values[attr] = this.attributes[attr].value;
        }
        
        return values;
    }

    /**
     * Whether a change in cost fits the budget. Refunds always do, even when overspent.
     * @param {number} costDifference - Change in Character Points used
     * @returns {boolean}
     */
    canAfford(costDifference) {
        return costDifference <= 0 ||
            this.usedCharacterPoints + costDifference <= this.maxCharacterPoints - this.reservedPoints;
    }

    /**
     * @param {number} max - Maximum character points
     * @param {number} reserved - Points set aside for conversion to Skill Points
     */
    setBudget(max, reserved) {
        this.maxCharacterPoints = max;
        this.reservedPoints = reserved;
    }
}
