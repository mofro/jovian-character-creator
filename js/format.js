/**
 * File: js/format.js
 * Small display helpers shared by the UI components
 */

const ACRONYMS = new Set(['nco', '2d', '3d']);

/** 'junior-nco' -> 'Junior NCO' */
export function optionLabel(key) {
    return key
        .split('-')
        .map(word => {
            if (/^\d+$/.test(word)) return Number(word).toLocaleString('en-US');
            return ACRONYMS.has(word) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1);
        })
        .join(' ');
}

/** Entry name with its option and detail, e.g. 'Phobia: Mild (spiders)' */
export function entryLabel(entry) {
    const name = entry.option ? `${entry.name}: ${optionLabel(entry.option)}` : entry.name;
    return entry.detail ? `${name} (${entry.detail})` : name;
}

/** Skill name with its field, e.g. 'Language (Russian)' */
export function skillLabel(skill) {
    return skill.field ? `${skill.name} (${skill.field})` : skill.name;
}

/** 5 -> '+5', -5 -> '-5' */
export function signed(value) {
    return value > 0 ? `+${value}` : `${value}`;
}

/** Create an element with a class and text. Text is never parsed as HTML. */
export function element(tag, className = '', text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== '') node.textContent = text;
    return node;
}

/** Whether the player is typing a detail inside this container */
export function isEditingDetail(container) {
    const active = document.activeElement;
    return container.contains(active) && active.classList.contains('detail-input');
}
