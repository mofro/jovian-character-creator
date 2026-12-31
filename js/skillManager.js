/**
 * File: js/skillManager.js
 * Data management for skills in the Jovian Chronicles Character Creator
 */

import { cleanDetail, uniqueKey } from './picks.js';
import { rules } from './rules.js';

/**
 * SkillManager Class
 * Handles the data and logic for skills management
 */
export default class SkillManager {
    /**
     * Initialize the SkillManager
     * @param {Object} skillsData - Skills data object containing categories and skills arrays
     * @param {number} maxSkillPoints - Maximum skill points (default: 50)
     */
    constructor(skillsData, maxSkillPoints) {
        // Normalize and validate skillsData
        this.skillsData = this.normalizeSkillsData(skillsData);
        this.maxSkillPoints = maxSkillPoints || 50; // Default to adventurous game
        
        // Initialize character skills from the skills data
        this.characterSkills = this.initializeCharacterSkills();
    }
    
    /**
     * Normalize skills data to a consistent structure
     * @param {Object} data - Input skills data (potentially inconsistently structured)
     * @returns {Object} Normalized skills data with categories and skills arrays
     */
    normalizeSkillsData(data) {
        // Handle null or undefined data
        if (!data) {
            return { categories: [], skills: [] };
        }
        
        // Handle double nesting (when data.skillsData exists)
        if (data.skillsData) {
            return this.normalizeSkillsData(data.skillsData);
        }
        
        // Handle case where data is already correctly structured
        if (Array.isArray(data.skills)) {
            return {
                categories: Array.isArray(data.categories) ? data.categories : [],
                skills: data.skills
            };
        }
        
        // Handle case where data might be just the skills array
        if (Array.isArray(data)) {
            return {
                categories: [],
                skills: data
            };
        }
        
        // Fallback for unexpected formats
        console.warn('Unexpected skills data format:', data);
        return { categories: [], skills: [] };
    }
    
    /**
     * Initialize character skills from skills data
     * @returns {Array} Array of character skills with default values
     */
    initializeCharacterSkills() {
        // Deep validation of skills data structure
        if (!this.skillsData || 
            !this.skillsData.skills || 
            !Array.isArray(this.skillsData.skills) || 
            this.skillsData.skills.length === 0) {
            console.warn('Invalid or missing skills data. Using empty skills array.');
            return [];
        }
        
        // Map skills data to character skills format with validation
        return this.skillsData.skills
            .filter(skill => {
                // Validate required fields
                if (!skill.id || !skill.name) {
                    console.warn(`Skipping invalid skill entry: Missing required fields.`, skill);
                    return false;
                }
                return true;
            })
            .map(skill => ({
                key: skill.id,
                id: skill.id,
                name: skill.name,
                category: skill.category || 'General',
                description: skill.description || '',
                complex: Boolean(skill.complex),
                level: 0,
                complexity: 1, // All skills start with complexity 1 for free
                field: '',
                fieldPrompt: skill.fieldPrompt || null, // set on skills that need a field
                suggestedFields: skill.fields || [],
                specializations: [],
                suggestedSpecializations: skill.specializations || [],
                specializeAbove: skill.specializeAbove ?? null,
                cost: 0, // Initial cost is 0
                relatedAttributes: Array.isArray(skill.relatedAttributes) ? 
                    skill.relatedAttributes : []
            }));
    }

    /**
     * Get the list of skill categories
     * @returns {Array} List of categories
     */
    getCategories() {
        // First check if we have categories in the data structure
        if (this.skillsData && Array.isArray(this.skillsData.categories)) {
            return [...this.skillsData.categories];
        }
        
        // Fallback: extract unique categories from skills
        if (this.skillsData && Array.isArray(this.skillsData.skills)) {
            const categories = new Set();
            this.skillsData.skills.forEach(skill => {
                if (skill.category) {
                    categories.add(skill.category);
                }
            });
            return [...categories].sort();
        }
        
        // Return empty array if no data is available
        return [];
    }

    /**
     * Get all character skills
     * @returns {Array} Character skills
     */
    getCharacterSkills() {
        return [...this.characterSkills];
    }

    /**
     * Get only the skills the character has spent points on
     * @returns {Array} Purchased skills
     */
    getPurchasedSkills() {
        return this.characterSkills
            .filter(skill => this.calculateSkillCost(skill) > 0)
            .map(skill => ({ ...skill, specializations: [...skill.specializations] }));
    }

    /**
     * Set character skills (used when loading a character)
     * @param {Array} skills - Character skills
     */
    setCharacterSkills(skills) {
        if (!Array.isArray(skills)) {
            console.error('Invalid skills array');
            return;
        }
        
        // Reset all skills
        this.characterSkills = this.initializeCharacterSkills();
        
        // Update with the provided skills
        const loadedIds = new Set();
        skills.forEach(loaded => {
            let skill = this.characterSkills.find(s => s.key === loaded.id && s.id === loaded.id);
            if (skill && loadedIds.has(loaded.id)) skill = this.addInstance(loaded.id);
            if (!skill) return;
            loadedIds.add(loaded.id);

            const whole = (value, min, max) => Math.min(max, Math.max(min, Math.trunc(Number(value)) || min));
            const specializations = Array.isArray(loaded.specializations) ? loaded.specializations : [];
            skill.level = whole(loaded.level, 0, rules.maxSkillLevel);
            skill.complexity = whole(loaded.complexity, 1, rules.maxSkillComplexity);
            skill.field = skill.fieldPrompt ? cleanDetail(loaded.field) : '';
            skill.specializations = [...new Set(specializations.map(cleanDetail).filter(Boolean))];
            skill.cost = this.calculateSkillCost(skill);
        });
    }

    /**
     * Add another copy of a skill that covers one field at a time, such as Language
     * @param {string} id - Skill ID
     * @returns {Object|null} The new skill, or null if it cannot be taken twice
     */
    addInstance(id) {
        const last = this.characterSkills.findLastIndex(s => s.id === id);
        const source = this.characterSkills[last];
        if (!source?.fieldPrompt) return null;
        const copy = {
            ...source,
            key: uniqueKey(id, this.characterSkills),
            field: '',
            level: 0,
            complexity: 1,
            specializations: [],
            cost: 0
        };
        this.characterSkills.splice(last + 1, 0, copy);
        return copy;
    }

    /** Remove an added copy. The original entry always stays in the list. */
    removeInstance(skillKey) {
        this.characterSkills = this.characterSkills.filter(s => s.key !== skillKey || s.key === s.id);
    }

    setField(skillKey, field) {
        const skill = this.characterSkills.find(s => s.key === skillKey);
        if (skill?.fieldPrompt) skill.field = cleanDetail(field);
    }

    /**
     * Calculate the cost of a skill
     * @param {Object} skill - Skill object
     * @returns {number} Skill cost
     */
    calculateSkillCost(skill) {
        const levelCost = rules.skillLevelCost(skill.level, skill);
        const complexityCost = rules.skillComplexityCost(skill.complexity);
        const specializationCost = (skill.specializations?.length || 0) * rules.specializationCost;
        
        // Return total cost
        return levelCost + complexityCost + specializationCost;
    }

    /**
     * Get the total skill points used and maximum
     * @returns {Object} Skill points info
     */
    getSkillPoints() {
        // Calculate total used points
        const used = this.characterSkills.reduce((total, skill) => {
            return total + this.calculateSkillCost(skill);
        }, 0);
    
        // Negative when overspent, so the UI can say so
        const remaining = this.maxSkillPoints - used;
    
        return {
            used,
            max: this.maxSkillPoints,
            remaining: remaining // Explicitly calculate remaining
        };
    }

    /**
     * Check if a skill level can be increased
     * @param {string} skillKey - Key of the character's skill
     * @returns {boolean} Whether the skill can be increased
     */
    canIncreaseSkillLevel(skillKey) {
        const skillIndex = this.characterSkills.findIndex(s => s.key === skillKey);
        if (skillIndex === -1) {
            return false;
        }
        
        const skill = this.characterSkills[skillIndex];
        
        if (skill.level >= rules.maxSkillLevel) {
            return false;
        }
        
        // Calculate the cost of increasing the level
        const currentCost = this.calculateSkillCost(skill);
        
        // Create a copy of the skill with the increased level
        const increasedSkill = { ...skill, level: skill.level + 1 };
        const increasedCost = this.calculateSkillCost(increasedSkill);
        
        // Calculate additional cost
        const additionalCost = increasedCost - currentCost;
        
        // Get current skill points
        const points = this.getSkillPoints();
        
        // Check if we have enough points
        return points.remaining >= additionalCost;
    }

    /**
     * Increase a skill's level
     * @param {string} skillKey - Key of the character's skill
     * @returns {boolean} Whether the increase was successful
     */
    increaseSkillLevel(skillKey) {
        const skillIndex = this.characterSkills.findIndex(s => s.key === skillKey);
        if (skillIndex === -1) {
            return false;
        }
    
        const skill = this.characterSkills[skillIndex];
        
        // Check if there are enough points to increase the skill level
        if (!this.canIncreaseSkillLevel(skillKey)) {
            return false;
        }
    
        // Calculate cost before and after increase
        const currentCost = this.calculateSkillCost(skill);
        const increasedSkill = { ...skill, level: skill.level + 1 };
        const increasedCost = this.calculateSkillCost(increasedSkill);
    
        // Increase the level and update cost
        this.characterSkills[skillIndex].level++;
        this.characterSkills[skillIndex].cost = increasedCost;
    
        return true;
    }

    /**
     * Decrease a skill's level
     * @param {string} skillKey - Key of the character's skill
     * @returns {boolean} Whether the decrease was successful
     */
    decreaseSkillLevel(skillKey) {
        const skillIndex = this.characterSkills.findIndex(s => s.key === skillKey);
        if (skillIndex === -1) {
            return false;
        }
    
        const skill = this.characterSkills[skillIndex];
    
        // Can't decrease below 0
        if (skill.level <= 0) {
            return false;
        }
    
        // Calculate cost before and after decrease
        const currentCost = this.calculateSkillCost(skill);
        const decreasedSkill = { ...skill, level: skill.level - 1 };
        const decreasedCost = this.calculateSkillCost(decreasedSkill);
    
        // Decrease the level and update cost
        this.characterSkills[skillIndex].level--;
        this.characterSkills[skillIndex].cost = decreasedCost;
    
        return true;
    }

    /**
     * Check if a skill complexity can be increased
     * @param {string} skillKey - Key of the character's skill
     * @returns {boolean} Whether the complexity can be increased
     */
    canIncreaseSkillComplexity(skillKey) {
        const skillIndex = this.characterSkills.findIndex(s => s.key === skillKey);
        if (skillIndex === -1) {
            return false;
        }
        
        const skill = this.characterSkills[skillIndex];
        
        if (skill.complexity >= rules.maxSkillComplexity) {
            return false;
        }
        
        // Calculate the cost of increasing the complexity
        const currentCost = this.calculateSkillCost(skill);
        
        // Create a copy of the skill with the increased complexity
        const increasedSkill = { ...skill, complexity: skill.complexity + 1 };
        const increasedCost = this.calculateSkillCost(increasedSkill);
        
        // Calculate additional cost
        const additionalCost = increasedCost - currentCost;
        
        // Get current skill points
        const points = this.getSkillPoints();
        
        // Check if we have enough points
        return points.remaining >= additionalCost;
    }

    /**
     * Increase a skill's complexity
     * @param {string} skillKey - Key of the character's skill
     * @returns {boolean} Whether the increase was successful
     */
    increaseSkillComplexity(skillKey) {
        if (!this.canIncreaseSkillComplexity(skillKey)) {
            return false;
        }
        
        const skillIndex = this.characterSkills.findIndex(s => s.key === skillKey);
        if (skillIndex === -1) {
            return false;
        }
        
        // Increase the complexity
        this.characterSkills[skillIndex].complexity++;
        
        // Recalculate cost
        this.characterSkills[skillIndex].cost = this.calculateSkillCost(this.characterSkills[skillIndex]);
        
        return true;
    }

    /**
     * Decrease a skill's complexity
     * @param {string} skillKey - Key of the character's skill
     * @returns {boolean} Whether the decrease was successful
     */
    decreaseSkillComplexity(skillKey) {
        const skillIndex = this.characterSkills.findIndex(s => s.key === skillKey);
        if (skillIndex === -1) {
            return false;
        }
        
        const skill = this.characterSkills[skillIndex];
        
        // Can't decrease below complexity 1 (which is free)
        if (skill.complexity <= 1) {
            return false;
        }
        
        // Decrease the complexity
        this.characterSkills[skillIndex].complexity--;
        
        // Recalculate cost
        this.characterSkills[skillIndex].cost = this.calculateSkillCost(this.characterSkills[skillIndex]);
        
        return true;
    }

    /**
     * Add a specialization to a skill
     * @param {string} skillKey - Key of the character's skill
     * @param {string} specialization - Specialization name
     * @returns {{ok: boolean, reason?: string}}
     */
    addSpecialization(skillKey, specialization) {
        const skill = this.characterSkills.find(s => s.key === skillKey);
        const name = cleanDetail(specialization);
        if (!skill || skill.level < 1) {
            return { ok: false, reason: 'Raise the skill to level 1 before specializing.' };
        }
        if (!name) {
            return { ok: false, reason: 'Enter a specialization.' };
        }
        if (skill.specializations.some(s => s.toLowerCase() === name.toLowerCase())) {
            return { ok: false, reason: `${skill.name} already has that specialization.` };
        }
        if (this.getSkillPoints().remaining < rules.specializationCost) {
            return { ok: false, reason: `A specialization costs ${rules.specializationCost} SP.` };
        }
        skill.specializations.push(name);
        skill.cost = this.calculateSkillCost(skill);
        return { ok: true };
    }

    /**
     * Remove a specialization from a skill
     * @param {string} skillKey - Key of the character's skill
     * @param {string} specialization - Specialization name
     * @returns {boolean} Whether the removal was successful
     */
    removeSpecialization(skillKey, specialization) {
        const skillIndex = this.characterSkills.findIndex(s => s.key === skillKey);
        if (skillIndex === -1) {
            return false;
        }
        
        const skill = this.characterSkills[skillIndex];
        
        // Check if the specialization exists
        const specIndex = skill.specializations.indexOf(specialization);
        if (specIndex === -1) {
            return false;
        }
        
        // Remove the specialization
        this.characterSkills[skillIndex].specializations.splice(specIndex, 1);
        
        // Recalculate cost
        this.characterSkills[skillIndex].cost = this.calculateSkillCost(this.characterSkills[skillIndex]);
        
        return true;
    }

   /**
     * Get skills data needed for secondary traits calculation
     * @returns {Object} Skills data for traits
     */
    getSkillsForTraits() {
        // Find the hand-to-hand and melee skills with validation
        const handToHand = this.characterSkills.find(skill => skill.id === 'hand-to-hand');
        const melee = this.characterSkills.find(skill => skill.id === 'melee');
        
        return {
            handToHand: handToHand ? { level: handToHand.level || 0 } : { level: 0 },
            melee: melee ? { level: melee.level || 0 } : { level: 0 }
        };
    }

    /**
     * Set the maximum skill points
     * @param {number} maxPoints - Maximum skill points
     */
    setMaxSkillPoints(maxPoints) {
        if (!Number.isFinite(maxPoints)) {
            console.error('Invalid maxSkillPoints value:', maxPoints);
            return;
        }
        
        this.maxSkillPoints = maxPoints;
        
        // Return the updated skill points
        return this.getSkillPoints();
    }
    

    /**
     * Reset all skills to initial state
     */
    resetSkills() {
        this.characterSkills = this.initializeCharacterSkills();
    }
}