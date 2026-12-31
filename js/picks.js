/**
 * File: js/picks.js
 * Helpers for things a character can take more than once
 */

export const MAX_DETAIL_LENGTH = 60;

/**
 * A key that tells one pick from another with the same ID: 'language', 'language#2', ...
 * Keys only live while the app is open; saves store the IDs in order.
 * @param {string} id - Definition ID
 * @param {Array<{key: string}>} picks - Current picks
 * @returns {string} Unused key
 */
export function uniqueKey(id, picks) {
    const used = new Set(picks.map(pick => pick.key));
    let key = id;
    for (let n = 2; used.has(key); n++) key = `${id}#${n}`;
    return key;
}

/** Tidy a player-entered detail, or anything found in its place in a save */
export function cleanDetail(value) {
    return typeof value === 'string' ? value.trim().slice(0, MAX_DETAIL_LENGTH) : '';
}
