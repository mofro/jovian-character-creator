import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRules, rules } from '../js/rules.js';
import PerksFlawsManager from '../js/perksFlawsManager.js';
import SkillManager from '../js/skillManager.js';

const load = async name => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url)));
const perksFlaws = await load('perks-flaws');
const skills = await load('skills');

test('attribute costs match the book table', () => {
    const table = { 5: 36, 4: 25, 3: 16, 2: 9, 1: 4, 0: 1, '-1': 0, '-2': -1, '-3': -4, '-4': -9, '-5': -16 };
    for (const [rating, cost] of Object.entries(table)) {
        assert.equal(rules.attributeCost(Number(rating)), cost, `rating ${rating}`);
    }
});

test('skill and complexity costs match the book tables', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 10].map(l => rules.skillLevelCost(l)), [1, 4, 9, 16, 25, 36, 100]);
    assert.deepEqual([1, 2, 3, 4, 5].map(c => rules.skillComplexityCost(c)), [0, 4, 9, 16, 25]);
});

test('no house rules are active: complex skills cost the same as others', () => {
    const manager = new SkillManager(skills, 50);
    const cost = complex => manager.calculateSkillCost({ complex, level: 3, complexity: 1, specializations: [] });
    assert.equal(cost(true), cost(false));
});

test('a house rule can replace a single book rule', () => {
    const house = createRules({ skillLevelCost: (level, skill) => level ** 2 * (skill.complex ? 2 : 1) });
    assert.equal(house.skillLevelCost(3, { complex: true }), 18);
    assert.equal(house.specializationCost, rules.specializationCost);
});

test('flaw limit and options are enforced', () => {
    const manager = new PerksFlawsManager(perksFlaws, 12);
    assert.equal(manager.addFlaw('curse').ok, false);
    assert.equal(manager.addFlaw('curse', 'nonsense').ok, false);
    assert.equal(manager.addFlaw('curse', 'severe').ok, true);
    assert.equal(manager.addFlaw('lame', 'permanent').ok, true);
    assert.equal(manager.addFlaw('destitute').ok, false);
    assert.equal(manager.getFlawPoints().used, 12);
});

test('spent flaw points cannot be taken back', () => {
    let remaining = 0;
    const manager = new PerksFlawsManager(perksFlaws, 12, cost => cost <= 0 || remaining >= cost);
    manager.addFlaw('goal');
    assert.equal(manager.removeFlaw('goal').ok, false);
    remaining = 3;
    assert.equal(manager.removeFlaw('goal').ok, true);
});

test('saved perks are rebuilt from the definitions', () => {
    const manager = new PerksFlawsManager(perksFlaws, 12);
    manager.setCharacterPerksFlaws(
        [{ id: 'lucky', name: 'Free!', points: 0 }, { id: 'lucky' }, { id: 'unknown' }],
        [{ id: 'poor-senses', option: 'sight' }]
    );
    assert.deepEqual(manager.getCharacterPerks().map(p => [p.name, p.points]), [['Lucky', 10]]);
    assert.equal(manager.getCharacterFlaws()[0].option, 'sight');
});

test('only repeatable picks repeat, and Poor Senses must differ', () => {
    const manager = new PerksFlawsManager(perksFlaws, 20);
    assert.equal(manager.addFlaw('goal').ok, true);
    assert.equal(manager.addFlaw('goal').ok, true);
    assert.deepEqual(manager.getCharacterFlaws().map(f => f.key), ['goal', 'goal#2']);
    assert.equal(manager.addFlaw('lame', 'permanent').ok, true);
    assert.equal(manager.addFlaw('lame', 'permanent').ok, false);
    assert.equal(manager.addFlaw('poor-senses', 'sight').ok, true);
    assert.equal(manager.addFlaw('poor-senses', 'sight').ok, false);
    assert.equal(manager.addFlaw('poor-senses', 'hearing').ok, true);
});

test('Addiction is worth a third of its rating, and older saves keep their 3 points', () => {
    const manager = new PerksFlawsManager(perksFlaws, 20);
    for (const [option, points] of [['rating-3', 1], ['rating-5', 2], ['rating-15', 5]]) {
        assert.equal(manager.resolve('flaw', 'addiction', option).points, points);
    }
    manager.setCharacterPerksFlaws([], [{ id: 'addiction', option: null, detail: 'Coffee' }]);
    assert.equal(manager.getFlawPoints().used, 3);
    assert.equal(manager.getCharacterFlaws()[0].detail, 'Coffee');
});

test('every definition has usable points', () => {
    const values = [...perksFlaws.perks.map(p => p.cost), ...perksFlaws.flaws.map(f => f.value)]
        .flatMap(points => (typeof points === 'object' ? Object.values(points) : [points]));
    assert.ok(values.every(Number.isInteger));
});

test('every perk and flaw in the book list is available', () => {
    const names = [...perksFlaws.perks, ...perksFlaws.flaws].map(entry => entry.name).join('|');
    const book = [
        'Accelerated Healing', 'Acute Sense: Hearing', 'Acute Sense: Sight', 'Acute Sense: Smell/Taste', 'Ambidextrous',
        'Animal Companion', 'Animal Kinship', 'Authority', 'Common Sense', 'Connections: Ally', 'Connections: Contact',
        'Double Jointed', 'Fake Identity', 'Famous', 'Favor', 'Immunity', 'Influence', 'Intuition', 'Light Sleeper',
        'Longevity', 'Lucky', 'Machine-Touch', 'Perfect Pitch', 'Photographic Memory', 'Property', 'Quick Learner',
        'Radiation Resistance', 'Military Rank', 'Civilian or Paramilitary Rank', 'Sense of Direction', 'Sense of Time',
        'Strong Immune System', 'Subordinate', 'Thick-Skinned', 'Wealthy',
        'Addiction', 'Age: Young', 'Age: Old', 'Amnesiac', 'Animal Antipathy', 'Bad Luck', 'Beliefs', 'Bloodlust',
        'Code of Honor', 'Criminal Background', 'Curse', 'Debt', 'Dedicated', 'Dependent', 'Destitute', 'Flashbacks',
        'Goal', 'Heavy Sleeper', 'Infamous', 'Insomniac', 'Lame', 'Liar', 'Mechanical Ineptitude', 'Motion Sickness',
        'Nemesis', 'Obligation', 'One-Armed', 'Paranoid', 'Phobia', 'Poor Senses', 'Quirk', 'Radiation Vulnerability',
        'Secret', 'Sickly', 'Slow Healing', 'Slow Learner', 'Social Stigma', 'Split Personality', 'Thin-Skinned',
        'Wanted', 'Weak Immune System'
    ];
    assert.deepEqual(book.filter(name => !names.includes(name)), []);
});

test('every skill in the book list is available', () => {
    const names = skills.skills.map(skill => skill.name).join('|');
    const book = [
        'Animal Handling', 'Archery', 'Athletics', 'Business', 'Combat Sense', 'Craft', 'Defense', 'Demolition/Traps',
        'Disguise', 'Etiquette', 'Forgery', 'Gambling', 'Gunnery', 'Hand-to-Hand', 'Heavy Weapons',
        'Information Warfare', 'Interrogation', 'Investigation', 'Language', 'Leadership', 'Medicine', 'Melee',
        'Natural Sciences', 'Navigation (Land)', 'Navigation (Sea)', 'Navigation (Air)', 'Navigation (Urban)',
        'Navigation (Space)', 'Negotiation', 'Notice', 'Personal Flight Device', 'Performance Art', 'Pilot (Mecha',
        'Pilot (Ground)', 'Pilot (Naval)', 'Pilot (Air)', 'Pilot (Space)', 'Riding', 'Seduction', 'Sleight-of-Hand',
        'Small Arms', 'Social Sciences', 'Stealth', 'Streetwise', 'Survival', 'Teaching', 'Technical Sciences',
        'Tinker', 'Throwing', 'Trivia/Lore', 'Visual Art', 'Zero-G'
    ];
    assert.deepEqual(book.filter(name => !names.includes(name)), []);
});
