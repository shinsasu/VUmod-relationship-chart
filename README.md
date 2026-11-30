# Relationship Chart (`relationship-chart`)

An interactive **Bunnyboard** mod for **Venus University** (`v0.9.2` / Venus Extracurriculars `kit 0.7.0`) that adds a **RELATIONS** tab displaying a live SVG relationship network graph for the player and all NPCs.

**Author:** Shin  
**Version:** see [`vxmod.json`](vxmod.json) / [Releases](https://github.com/shinsasu/VUmod-relationship-chart/releases)  
**Scope:** `anytime` (safe to toggle on/off at any point; does not modify save data)

---

## Features

- **New Bunnyboard Tab (`RELATIONS`)**: Adds a dedicated relationship graph tab directly inside the in-game Bunnyboard.
- **Interactive SVG Network Graph**:
  - **Player-centered layout**: Pins the player node at the top-center, with up to 24 NPCs arranged cleanly in 1–2 arcs below.
  - **Color-coded relationship edges**: Lovers/dating (pink), crushes (yellow), friends (green), neutral (grey), and enemies (red).
  - **Visual relationship cues**: Dashed lines for FWB / cheated / one-sided states, and directional arrows on crushes pointing from holder to target.
- **Filter Pills**: Focus the graph using **All**, **Romance & Crushes**, **Friends**, **Enemies & Drama**, or **Player Only**.
- **Right-Side Inspector Panel**:
  - **Campus Overview** (default): Summary counts across the cast (lovers, NPC couples, crushes, etc.).
  - **Character Inspector** (click any node): Shows disposition/relationship tag, affection score, milestones/flags, and all NPC↔NPC connections for that character.
  - **Edge Inspector** (click any link): Shows detailed pair status, affinity score (`-6` to `+6` / zone), dating/crush/ended/cheated flags, and encounter history.
- **Save-Safe (`anytime` scope)**: Purely visual/read-only—can be enabled or disabled from Main Menu → **Mods** without affecting saves.

---

## Installation (Players)

1. Download the latest `relationship-chart-<version>.zip` from [Releases](https://github.com/shinsasu/VUmod-relationship-chart/releases).
2. Extract it into the game's `data\mods\` folder (next to `Venus University.exe`; create `mods` if it isn't there). The zip already contains the right folders, so you end up with:
   ```
   data\mods\relationship-chart\<version>\vxmod.json
                                          renderer.js
   ```
   Using Windows' **Extract All…**? It suggests a new folder named after the zip. Change the destination to the `data\mods` folder itself.
3. Launch the game and make sure **Relationship Chart** is enabled in **Main Menu → Mods**.

### Updating

Extract the new zip the same way. It adds a new version folder next to the old one, and the game automatically uses the highest version. You can delete the old version folder afterwards, but you don't have to.

> The version folder is required: the game does not load a mod placed directly in `data\mods\relationship-chart\`.

### Alternative: link a folder

If you'd rather keep mods somewhere else, the **Mods** screen can also load a mod from any folder you link at the bottom of the screen. The link takes effect on the next restart. Link the folder that directly contains `vxmod.json` (for example `...\relationship-chart\0.1.3\` from the zip). There's no version folder rule here.

- **Updating:** the link points at one exact folder, so either copy the new files over the old ones, or link the new version's folder instead.
- A linked folder replaces an installed copy of the same mod while it's linked, and the game reloads it automatically when its files change.

---

## Development & Building

```bash
npm install
npm run typecheck
npm run build      # outputs dist/ (vxmod.json, renderer.js with the CSS bundled in, README.md)
npm run package    # also creates release/relationship-chart-<version>.zip
```

To test locally in a Venus Extracurriculars dev build, add the absolute path to `dist/` in your game settings `devModFolders` array (or load the packaged zip).

### Releasing

Never edit the version by hand in only one file: `npm run build` refuses to run if `package.json` and `vxmod.json` disagree.

```bash
npm version patch          # bumps package.json + lock, syncs vxmod.json, commits, tags vX.Y.Z
git push --follow-tags     # the v* tag triggers .github/workflows/release.yml, which builds and attaches the zip
```

Tags use the `vX.Y.Z` form (no dot after `v`).
