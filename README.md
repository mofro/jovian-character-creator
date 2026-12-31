# Jovian Chronicles Character Creator

**[Open the app](https://mofro.github.io/jovian-character-creator/)**

A web-based character creation tool for the **Jovian Chronicles** tabletop role-playing game, built using the **SilCORE system**. This application allows players and Game Masters (GMs) to create, customize, and manage characters with ease, supporting multiple game modes and dynamic data-driven customization.

## Features

- **Character Attributes**: Allocate points to primary attributes like Agility (AGI), Fitness (FIT), and Willpower (WIL) based on the selected game mode.
- **Skills Management**: Add and customize skills, including levels, complexity, and specializations, with an intuitive UI.
- **Perks & Flaws**: Select perks (benefits) and flaws (drawbacks) to further define your character, with point validation.
- **Game Modes**: Supports multiple game settings (e.g., Gritty, Adventurous, Cinematic) with predefined point limits.
- **Secondary Traits**: Automatically calculates derived stats based on primary attributes and skills.
- **Save & Load**: Save characters locally and load them later. Export and import character data for sharing or backup.
- **Dynamic Data**: Uses JSON files for skills, perks, and flaws, making it easy to update or expand the system.

## Getting Started

### Running locally

Requires Node.js 20 or later. The app loads its data with `fetch`, so opening
`index.html` directly from disk does not work.

```bash
git clone https://github.com/mofro/jovian-character-creator.git
cd jovian-character-creator
npm start          # http://localhost:3000
```

### Tests

```bash
npm install
npx playwright install chromium
npm test
```

### Usage

1. **Select a Game Mode**: Choose between Gritty, Adventurous, or Cinematic modes to set point limits.
2. **Allocate Attributes**: Distribute character points across primary attributes.
3. **Add Skills**: Select and customize skills, including levels and specializations.
4. **Choose Perks & Flaws**: Add perks and flaws to further define your character.
5. **Review Summary**: View a detailed summary of your character, including secondary traits.
6. **Save or Export**: Save your character locally or export it for sharing.

### How it fits together

A choice flows one way: a UI component asks its manager to make the change, then reports
the result to `CharacterState`. The state publishes `state:changed`, and `app.js` redraws
everything from it. Redrawing never reports back, so there are no update loops.

### House rules

The app follows the Silhouette CORE book. Costs and limits are in `BOOK_RULES` in
`js/rules.js`. No house rules are active; to add one, put the replacement in `HOUSE_RULES`
in the same file.

### Save format

Saves and exports contain only the player's choices, plus a `version` number. Costs and
secondary traits are recalculated on load. Version 2 added skill fields, perk and flaw details,
and repeated picks; version 1 files still load.

### File Structure

```
Jovian Chronicles Character Creator/
│
├── index.html                    # Main HTML file
├── package.json                  # npm start, npm test
│
├── css/                          # One stylesheet per component, plus base.css
│
├── js/
│   ├── app.js                    # Wires the components to CharacterState
│   ├── characterState.js         # Single source of truth, budgets, save data
│   ├── eventBus.js               # Publish/subscribe
│   ├── rules.js                  # Book costs and limits, HOUSE_RULES override point
│   ├── validation.js             # Whole-character rule checks
│   ├── format.js                 # Display helpers
│   ├── picks.js                  # Helpers for repeatable picks
│   ├── attributeManager.js       # Attributes data    ├ attributesUI.js
│   ├── skillManager.js           # Skills data        ├ skillsUI.js
│   ├── perksFlawsManager.js      # Perks/flaws data   ├ perksFlawsUI.js
│   ├── secondaryTraitsManager.js # Derived traits     ├ secondaryTraitsUI.js
│   └── summaryUI.js              # Character Summary tab
│
├── data/                         # skills.json, perks-flaws.json
├── scripts/serve.js              # Local server
└── test/                         # Rule and browser tests
```

### Contributing

Contributions are welcome! To contribute:

1. Fork the repository.
2. Create a new branch: ``git checkout -b feature/your-feature-name``
3. Commit your changes: ``git commit -m "Add your feature description"``
4. Push to your branch: ``git push origin feature/your-feature-name``
5. Open a pull request.

#### License

The code is licensed under the MIT License; see `LICENSE`. That covers the code only, not the
game it supports.

### Legal

An unofficial, non-commercial fan project. Jovian Chronicles, Silhouette and related names belong
to their respective owners, who have not endorsed it. No rulebook text is included, and you need
the rulebook to play.

### Acknowledgments

- Inspired by the Jovian Chronicles RPG and the SilCORE system.
- Special thanks to the tabletop RPG community for their support and feedback.

### Contact

Please open an issue on this repository.
