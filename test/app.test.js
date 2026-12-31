import { after, afterEach, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { server } from '../scripts/serve.js';

let browser, page, url, errors;

before(async () => {
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${server.address().port}/`;
    browser = await chromium.launch();
});
after(async () => {
    await browser?.close();
    server.close();
});
beforeEach(async () => {
    page = await (await browser.newContext()).newPage();
    errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await open();
});
afterEach(async () => {
    await page.context().close();
    assert.deepEqual(errors, []);
});

const open = async () => {
    await page.goto(url);
    await page.locator('#character-summary-container h2').waitFor({ state: 'attached' });
};
const tab = name => page.click(`.tab-button[data-tab=${name}]`);
const footer = () => page.textContent('#footer-skill-points-display');
const saveData = () => page.evaluate(() => window.jovianApp.characterState.toSaveData());
const summary = async label => page.locator('#character-summary-container dl > div')
    .filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd').first().textContent();
const times = async (count, action) => { for (let i = 0; i < count; i++) await action(); };

const add = async (kind, id, option) => {
    await tab('perks-flaws');
    await page.click(`#${kind}s-tab`);
    const card = page.locator(`.perks-flaws-item[data-id=${id}]`);
    if (option) await card.locator('select').last().selectOption(option);
    await card.locator('.add-btn').click();
};
const raiseSkill = async (name, level, complexity = 1) => {
    await tab('skills');
    await page.fill('#skill-search', name);
    const card = page.locator('.skill-item').filter({ has: page.getByText(name, { exact: true }) });
    await times(level, () => card.locator('[data-action=increase-level]').click());
    await times(complexity - 1, () => card.locator('[data-action=increase-complexity]').click());
};

test('perks and flaws change the skill point pool', async () => {
    await add('perk', 'military-rank', 'junior-officer');
    assert.equal(await footer(), '0/42 (42 remaining)');
    await add('flaw', 'curse', 'moderate');
    assert.equal(await footer(), '0/46 (46 remaining)');
    await page.click('.setting-card[data-setting=cinematic]');
    assert.equal(await footer(), '0/66 (66 remaining)');
});

test('a selected option can be changed in place', async () => {
    await add('perk', 'military-rank', 'junior-officer');
    const select = page.locator('[data-id=military-rank] select');
    assert.equal(await select.inputValue(), 'junior-officer');
    await select.selectOption('enlisted');
    assert.equal(await footer(), '0/48 (48 remaining)');
});

test('perks cannot overspend and the player is told why', async () => {
    await page.click('.setting-card[data-setting=gritty]');
    for (const [id, option] of [['lucky'], ['military-rank', 'general-officer'], ['wealthy', 'rating-5']]) {
        await add('perk', id, option);
    }
    assert.equal(await footer(), '0/3 (3 remaining)');
    await add('perk', 'common-sense');
    assert.equal(await footer(), '0/3 (3 remaining)');
    assert.match(await page.locator('.notification.warning').last().textContent(), /Not enough skill points/);
});

test('typing in search keeps focus', async () => {
    await tab('perks-flaws');
    await page.click('#perk-search');
    await page.keyboard.type('luck');
    assert.equal(await page.inputValue('#perk-search'), 'luck');
    assert.equal(await page.locator('.perks-flaws-item').count(), 1);
});

test('leftover Character Points convert, and spent ones cannot be taken back', async () => {
    await page.fill('#convert-points', '5');
    await page.press('#convert-points', 'Tab');
    assert.equal(await footer(), '0/55 (55 remaining)');
    assert.match(await page.textContent('#emergency-dice-display'), /15 left/);
    await page.fill('#convert-points', '99');
    await page.press('#convert-points', 'Tab');
    assert.equal(await page.inputValue('#convert-points'), '5');
});

test('Build above +3 costs points', async () => {
    await page.click('.setting-card[data-setting=cinematic]');
    await times(5, () => page.click('#bld-increase'));
    assert.equal(await page.textContent('#character-points-display'), '45/50');
});

test('save, reload, export and import round-trip', async () => {
    await page.click('#agi-increase');
    await raiseSkill('Archery', 2, 2);
    await add('perk', 'military-rank', 'enlisted');
    await add('flaw', 'poor-senses', 'sight');
    await page.fill('#character-name', 'Kira <b>"X"</b>');
    await page.fill('#character-faction', 'Jovian Confederation');
    await page.click('#save-character');
    const original = await saveData();

    await open();
    await page.selectOption('#load-character-select', original.basic.name);
    await page.click('#load-character');
    assert.deepEqual(await saveData(), original);

    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-character')]);
    const buffer = await readFile(await download.path());
    await page.click('#reset-character');
    assert.equal((await saveData()).perks.length, 0);
    await page.setInputFiles('#import-file', { name: 'c.json', mimeType: 'application/json', buffer });
    await page.locator('.notification', { hasText: 'Imported' }).waitFor();
    assert.deepEqual(await saveData(), original);

    await page.setInputFiles('#import-file', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
    await page.locator('.notification.error').waitFor();
    assert.deepEqual(await saveData(), original);
});

test('moving to a grittier setting reports overspending instead of hiding it', async () => {
    await page.click('.setting-card[data-setting=cinematic]');
    await times(3, () => page.click('#agi-increase'));
    await page.click('.setting-card[data-setting=gritty]');
    await tab('summary');
    assert.match(await page.textContent('.summary-status'), /Character Points are overspent by 5/);
    await tab('attributes');
    await page.click('#agi-decrease');
    assert.equal(await page.textContent('#character-points-display'), '18/20');
});

test('age limits and Thick-Skinned are applied', async () => {
    await page.click('#kno-increase');
    await add('flaw', 'age-young');
    await add('perk', 'thick-skinned');
    await tab('summary');
    assert.match(await page.textContent('.summary-status'), /KNO may not be above 0/);
    assert.equal(await summary('Stamina'), '30');
});

test('specializations cost points, survive a reload and can be removed', async () => {
    await raiseSkill('Small Arms', 1);
    const card = page.locator('.skill-item', { hasText: 'Small Arms' });
    await card.locator('.spec-input').fill('Rifles');
    await card.locator('.add-spec-btn').click();
    assert.equal(await footer(), '6/50 (44 remaining)');
    await card.locator('.spec-input').fill('rifles');
    await page.keyboard.press('Enter');
    assert.equal(await footer(), '6/50 (44 remaining)');
    assert.equal(await card.locator('.spec-tag').count(), 1);

    const data = await saveData();
    await page.click('#reset-character');
    await page.evaluate(saved => window.jovianApp.characterState.loadCharacter(saved), data);
    assert.deepEqual(await saveData(), data);

    await card.locator('.spec-remove').click();
    assert.equal(await footer(), '1/50 (49 remaining)');
});

test('sciences need a specialization to go above 3', async () => {
    await raiseSkill('Natural Sciences', 4);
    await tab('summary');
    assert.match(await page.textContent('.summary-status'), /Natural Sciences needs a specialization/);
    await tab('skills');
    await page.fill('.skill-item .detail-input', 'Physical');
    await page.fill('.spec-input', 'Physics');
    await page.click('.add-spec-btn');
    await tab('summary');
    assert.doesNotMatch(await page.textContent('.summary-status'), /needs a specialization/);
});

test('a skill with a field can be taken more than once', async () => {
    await raiseSkill('Language', 1);
    await tab('summary');
    assert.match(await page.textContent('.summary-status'), /Language needs a field/);

    await tab('skills');
    const fields = page.locator('.skill-item .detail-input');
    await fields.first().click();
    await page.keyboard.type('Russian');
    assert.equal(await fields.first().inputValue(), 'Russian');
    await page.getByRole('button', { name: 'Add another Language' }).click();
    await page.locator('.skill-item').nth(1).locator('[data-action=increase-level]').click();
    await page.locator('.skill-item').nth(1).locator('[data-action=increase-level]').click();
    await fields.nth(1).fill('russian');
    await tab('summary');
    assert.match(await page.textContent('.summary-status'), /taken twice/);
    await tab('skills');
    await fields.nth(1).fill('Japanese');
    assert.equal(await footer(), '5/50 (45 remaining)');
    await tab('summary');
    assert.equal(await summary('Language \\(Russian\\)'), '1/1');
    assert.equal(await summary('Language \\(Japanese\\)'), '2/1');

    const data = await saveData();
    await page.click('#reset-character');
    await page.evaluate(saved => window.jovianApp.characterState.loadCharacter(saved), data);
    assert.deepEqual(await saveData(), data);

    await tab('skills');
    await page.getByRole('button', { name: 'Remove this Language' }).click();
    assert.equal(await footer(), '1/50 (49 remaining)');
});

test('Cinematic games do not require fields', async () => {
    await page.click('.setting-card[data-setting=cinematic]');
    await raiseSkill('Language', 1);
    await tab('summary');
    assert.doesNotMatch(await page.textContent('.summary-status'), /needs a field/);
});

test('contacts and phobias can be taken more than once, each with a detail', async () => {
    await add('perk', 'connections-contacts', 'rating-2');
    await add('perk', 'connections-contacts', 'rating-3');
    const card = page.locator('.perks-flaws-item[data-id=connections-contacts]');
    await card.locator('.detail-input').first().click();
    await page.keyboard.type('Quark');
    // Clicking straight from the box to a button must work first time
    await card.locator('.detail-input').nth(1).fill('Garak');
    await card.locator('.add-btn').click();
    assert.equal(await card.locator('.detail-input').count(), 3);
    await card.locator('.remove-btn').nth(2).click();

    await add('flaw', 'phobia', 'mild');
    await add('flaw', 'phobia', 'severe');
    assert.equal(await footer(), '0/51 (51 remaining)');
    await tab('summary');
    assert.equal(await summary('Connections: Contact: Rating 2 \\(Quark\\)'), '-2 SP');

    const data = await saveData();
    await page.click('#reset-character');
    await page.evaluate(saved => window.jovianApp.characterState.loadCharacter(saved), data);
    assert.deepEqual(await saveData(), data);
    await tab('perks-flaws');
    await page.locator('#selected-perks-list .remove-btn').first().click();
    assert.deepEqual((await saveData()).perks.map(p => p.detail), ['Garak']);
});

test('version 1 saves still load', async () => {
    await page.evaluate(() => window.jovianApp.characterState.loadCharacter({
        version: 1, basic: { name: 'Old' }, setting: 'adventurous', attributes: { AGI: 1 },
        skills: [{ id: 'language', level: 2, complexity: 1, specializations: ['English'] }],
        perks: [{ id: 'connections-allies', option: 'rating-3' }], flaws: [], convertedCharacterPoints: 0
    }));
    const data = await saveData();
    assert.equal(data.version, 2);
    assert.deepEqual(data.skills, [{ id: 'language', field: '', level: 2, complexity: 1, specializations: ['English'] }]);
    assert.deepEqual(data.perks, [{ id: 'connections-allies', option: 'rating-3', detail: '' }]);
});

test('the native language is free, saved, and better for educated characters', async () => {
    await page.fill('#character-nativeLanguage', 'Bajoran');
    await tab('summary');
    assert.equal(await summary('Bajoran \\(native, free\\)'), '2/1');
    assert.equal(await footer(), '0/50 (50 remaining)');
    await tab('attributes');
    await page.click('#kno-increase');
    await tab('summary');
    assert.equal(await summary('Bajoran \\(native, free\\)'), '3/1');

    const data = await saveData();
    await page.click('#reset-character');
    assert.equal(await page.inputValue('#character-nativeLanguage'), '');
    await page.evaluate(saved => window.jovianApp.characterState.loadCharacter(saved), data);
    assert.equal(await page.inputValue('#character-nativeLanguage'), 'Bajoran');
});

// The book's own example character, as far as the app's skill and flaw lists allow
test('Taran, the worked example from the rulebook', async () => {
    for (const code of ['agi', 'fit', 'cre', 'wil', 'per', 'per']) await page.click(`#${code}-increase`);
    assert.equal(await page.textContent('#character-points-display'), '30/30');

    const taran = [
        ['Archery', 2, 2], ['Combat Sense', 2], ['Craft', 2], ['Defense', 2], ['Athletics', 2],
        ['Hand-to-Hand Combat', 1], ['Navigation (Land)', 1], ['Medicine', 1], ['Melee', 1],
        ['Notice', 2], ['Stealth', 2, 2], ['Survival', 2, 2], ['Demolition/Traps', 1]
    ];
    for (const skill of taran) await raiseSkill(...skill);
    assert.equal(await footer(), '49/50 (1 remaining)');

    await tab('skills');
    await page.fill('#skill-search', 'Craft');
    await page.fill('.skill-item .detail-input', 'Survival gear');
    await page.fill('#skill-search', 'Survival');
    await page.locator('.skill-item').filter({ has: page.getByText('Survival', { exact: true }).first() })
        .locator('.detail-input').last().fill('Forest');
    await add('flaw', 'curse', 'moderate');
    await add('perk', 'acute-sense-sight');
    await raiseSkill('Notice', 0, 2);
    assert.equal(await footer(), '53/53 (0 remaining)');

    await tab('summary');
    const expected = {
        Strength: '0', Health: '+1', Stamina: '30', 'Unarmed Damage': '4', 'Armed Damage': '4',
        'Flesh Wound': '15', 'Deep Wound': '30', 'Instant Death': '60', 'System Shock': '6'
    };
    for (const [label, value] of Object.entries(expected)) assert.equal(await summary(label), value, label);
    assert.match(await page.textContent('.summary-status'), /ready to play/);
});
