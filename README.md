# Relationship Chart (`relationship-chart`)

An interactive **Bunnyboard** mod for **Venus University** (`v0.9.2` / Venus Extracurriculars `kit 0.7.0`) that adds a **RELATIONS** tab displaying a live SVG relationship network graph for the player and all NPCs.

**Author:** Shin  
**Version:** 0.1.0  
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

1. Download `relationship-chart-0.1.0.zip` from [Releases](https://github.com/shinsasu/VUmod-relationship-chart/releases).
2. Install it via the game's **Mods** menu (or extract the zip into your mods folder so `vxmod.json`, `renderer.js`, and `style.css` sit inside `<mods>/relationship-chart/0.1.0/`).
3. Launch the game, ensure **Relationship Chart** is enabled in **Main Menu → Mods**, load a save, and open **Bunnyboard → RELATIONS**.

---

## Development & Building

```bash
npm install
npm run typecheck
npm run build      # outputs dist/ (vxmod.json, renderer.js, style.css, README.md)
npm run package    # also creates release/relationship-chart-0.1.0.zip
```

To test locally in a Venus Extracurriculars dev build, add the absolute path to `dist/` in your game settings `devModFolders` array (or load the packaged zip).
