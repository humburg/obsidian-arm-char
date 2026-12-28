# Ars Magica Character Sheet

An interactive Ars Magica character sheet plugin for [Obsidian](https://obsidian.md), supporting both desktop and mobile (Obsidian 1.0.0+).

> [!NOTE]
> This plugin is currently in early development (`v0.1.0`). Interactive character sheets for Magi, Companions, and Grogs are available now, while laboratory and covenant sheet views are under active development.

## Installation from GitHub

Choose one of the methods below to install the plugin in your Obsidian vault.

### Option 1: Install with BRAT (recommended for beta updates)

[BRAT (Beta Reviewers Auto-update Tester)](https://github.com/TfTHacker/obsidian42-brat) lets you install plugins directly from GitHub releases and keep them up to date automatically.

1. In Obsidian, open **Settings → Community plugins**, select **Browse**, and install and enable **BRAT**.
2. Open the Command Palette (`Ctrl+P` / `Cmd+P`) and run **BRAT: Add a beta plugin for testing**.
3. Enter the repository URL:
   ```text
   https://github.com/humburg/obsidian-arm-char
   ```
4. Select **Add plugin**.
5. Open **Settings → Community plugins** and enable **Ars Magica Character Sheet**.

### Option 2: Manual installation from a GitHub release

1. Go to the [Releases page](https://github.com/humburg/obsidian-arm-char/releases) and download `main.js`, `manifest.json`, and `styles.css` from the latest release.
2. In your vault folder, create the plugin directory:
   ```text
   <Vault>/.obsidian/plugins/arm-char/
   ```
3. Copy `main.js`, `manifest.json`, and `styles.css` into that folder.
4. Restart or reload Obsidian.
5. Open **Settings → Community plugins** and enable **Ars Magica Character Sheet**.

### Option 3: Build and install from source

If no GitHub release is published yet, or if you want the latest development build, you can build the plugin locally (requires [Node.js](https://nodejs.org/) 22.12 or newer).

1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/humburg/obsidian-arm-char.git
   cd obsidian-arm-char
   npm install
   ```
2. Build the production bundle:
   ```bash
   npm run build
   ```
3. Copy the generated `main.js` and `styles.css` files along with `manifest.json` into your vault's plugin folder:
   ```text
   <Vault>/.obsidian/plugins/arm-char/
   ```
4. Restart or reload Obsidian, then enable **Ars Magica Character Sheet** in **Settings → Community plugins**.

## How to use in Obsidian

### Enable the plugin

1. Open **Settings → Community plugins**.
2. If **Restricted mode** is enabled, select **Turn on community plugins**.
3. Under **Installed plugins**, locate **Ars Magica Character Sheet** and toggle it on.

### Configure settings

Open **Settings → Ars Magica Character Sheet** (under **Community plugins**) to configure how the plugin interacts with your vault:

- **Reference notes folder**: Optional path to the vault folder containing your Ars Magica reference notes (such as abilities, virtues, flaws, spells, guidelines, armor, and weapons). Leave this blank to discover reference notes anywhere in your vault using their frontmatter category.
- **Designed spells folder**: Optional override folder where newly designed spell notes are saved by default (for example, `Homebrew/Spells` to keep custom spells separate from downloaded compendium notes). Leave this blank to save into your reference notes `spells` subfolder. Notes in this folder are automatically indexed as spells.
- **Compendium notes**: Select **Download compendium** to download the latest Ars Magica compendium release into your vault.
- **Automatically open sheet view**: When enabled (default), notes with an `arm_sheet` frontmatter property open directly in the interactive sheet view.
- **Default sheet mode**: Choose whether sheets open in **Edit mode** (default) or **Play mode**.
- **Update sheet links on rename**: When enabled (default), automatically updates wikilinks inside `arm-data` blocks when referenced vault notes are renamed.

### Downloading compendium notes

You can download the Open License Ars Magica compendium notes directly into your vault:

1. Open the Command Palette (`Ctrl+P` / `Cmd+P`) and select **Ars Magica Character Sheet: Download compendium notes** — or select **Download compendium** in **Settings → Ars Magica Character Sheet**.
2. Choose a **Target folder** (pre-filled with your configured **Reference notes folder**, or `Ars Magica Compendium` if blank).
3. Choose how to handle **Existing files** (**Skip existing files**, **Overwrite existing files**, or **Ask for each conflict**).
4. Select **Download**.

> [!NOTE]
> Network access is only used when you explicitly run the compendium download. The plugin sends read-only `GET` requests to GitHub (`https://github.com/humburg/obsidian-ars-magica`) to fetch the latest release archive (`obsidian-ars-magica-notes.zip`); no vault data is sent.

### Using character sheets

1. Open the Command Palette (`Ctrl+P` / `Cmd+P`) and select **Ars Magica Character Sheet: Create new character sheet**.
2. Enter a character name, choose **Magus** (and select or enter a House), **Companion**, or **Grog**, and optionally specify a target folder.
3. Select **Create character** to create a hybrid Markdown note (with `arm_sheet: character` frontmatter and a structured `arm-data` YAML block) and open it directly in the interactive sheet view.

You can switch between the interactive sheet view and the underlying Markdown note at any time using the **Open as Markdown** / **Open as Ars Magica sheet** view header button or the **Toggle Ars Magica sheet view** command. Freeform prose outside the `arm-data` block is preserved byte-for-byte when saving changes from the sheet.

#### Sheet layout & calculations 

The character sheet uses a persistent header (name, type, House, Covenant, Laboratory, Saga, Player, Age, Size, Confidence, Soak, Warping, Decrepitude, and active wound/fatigue penalties) paired with tabbed sections modeled on the official Ars Magica 5th Edition sheet:

- **Character**: Characteristics (with optional descriptions and aging points), Abilities (scores computed from the 5× XP pyramid with specialty suggestions), Virtues & flaws (with point totals and automatic **Affinity** and **Puissant** bonuses), Decrepitude & warping, and optional Identity & background details.
- **Combat & social**: Size-adjusted Wound ranges and clickable wound boxes, interactive Fatigue ladder (with Long-term fatigue), Combat summary (Soak, Load, Burden, Encumbrance), Weapons (auto-computed Init, Atk, Dfn, Dam, and Strength requirement warnings), Armor & equipment, Personality traits, and Reputations.
- **Magic** *(Magus only)*: Magic resistance breakdown, 3-column Magical arts grid (5 Techniques and 10 Forms computed from the 1× XP pyramid), Base casting formulas and Hermetic totals (Fast casting speed, Determining effect, Base targeting, Concentration, Magic resistance, Multiple casting), Basic lab total, and optional Longevity ritual & twilight scars.
- **Spells** *(Magus only)*: Searchable, Technique/Form-filterable grimoire organized by Form and Technique, displaying per-TeFo casting and spontaneous totals, **Guidelines** previews, a **Spont** spontaneous spell designer, spell cards (Arts & Level, R/D/T, Requisites, Mastery score & abilities, live Casting Totals), and a transient session **Aura** control shared with the **Magic** tab.

#### Designing and adding spells

1. **Adding existing and General spells**: In **Edit mode** on the **Spells** tab, select **+ Add spell**. The modal opens with **Technique** and **Form** filters pre-filled from the **Spells** tab's active filters.
   - Fixed-level spells are added immediately on selection.
   - **General** guideline spells (marked `Gen`, such as *Aegis of the Hearth* or *Demon's Eternal Oblivion*) open a **Set spell level** step where you enter your desired level, toggle **Include R/D/T magnitudes** (uncheck for guidelines that already bake in their R/D/T), and review non-blocking level warnings before adding. You can also adjust a General spell's level later on its card in **Edit mode**.
   - Any spell above Level 50 is automatically tagged as a **Ritual** (including Artes Liberales and Philosophiae in its Casting Total).
2. **Designing a new formulaic or ritual spell**: Inside the **Add spell** modal, select **+ Design new spell** (any search text is carried over as the initial **Spell name**, and active Technique/Form filters set the initial Arts).
   - Select **Technique** and **Form** to browse and apply a matching vault **Guideline** (or enter a **Base level** manually).
   - Configure **Range**, **Duration** (including Ritual-only **Year**), **Target** (including Ritual-only **Boundary** and Intellego-only sensory targets), **Additional magnitudes**, optional **Requisites**, and **Description**.
   - Toggle **Ritual** manually for effects such as permanent Momentary Creo spells. **Year** duration, **Boundary** target, Ritual guidelines, and spells above Level 50 automatically mark the spell as a **Ritual**, and any Ritual below Level 20 is automatically raised to **Level 20**.
   - Check the live **Final spell level**, **Casting total**, and **Basic lab total** (with estimated seasons to invent) in the summary.
   - Confirm or adjust **Save note to folder** (pre-filled from **Settings → Ars Magica Character Sheet → Designed spells folder**, or `<Reference notes folder>/spells` if blank), then select **Create & add spell**. The plugin creates a compendium-compatible Markdown spell note in your vault and immediately adds it to the character's grimoire.
3. **Designing a spontaneous spell**: On the **Spells** tab (in either **Play mode** or **Edit mode**), select **Spont** on any Technique/Form section (uncheck **Hide empty** to view all 50 combinations).
   - Pick a **Guideline** or enter a **Base level**, choose spontaneous-legal **Range**, **Duration**, **Target**, and **Additional magnitudes**, and optionally expand **Casting options** (Standard / Fast cast / Ceremonial mode, Words & Gestures, Raw Vis, Requisites, Penetration, and character Virtues/Flaws).
   - Review the live **No fatigue** and **With fatigue** casting feasibility, required stress die, and botch dice.

#### Play mode vs. edit mode

- **Play mode**: Streamlined for use at the table. Empty optional fields (such as characteristic descriptions, bio details, aging/warping effects, longevity notes, and equipment notes) are hidden automatically. Wounds, Fatigue levels, Confidence points, Warping/Decrepitude points, equipped armor/weapons, and the session Aura remain directly interactive, and all referenced Abilities, Virtues, Flaws, Spells, Armor, and Weapons support native Obsidian wikilink navigation and hover previews.
- **Edit mode**: Unlocks all character fields, inline stat/XP editing, and searchable vault reference pickers (with custom entry support for homebrew or unlinked items).

> [!TIP]
> Interactive sheet views for `laboratory` and `covenant` notes are planned for upcoming releases.

## Local development

For contributors working on the plugin:

```bash
npm install      # Install dependencies
npm run dev      # Watch and compile src/ into main.js and styles.css
npm run build    # Type-check and create a production build
npm run test     # Run unit tests
npm run lint     # Check code style and Obsidian plugin rules
```

For convenient local testing with Hot Reload, create a gitignored `.env` file in the repository root pointing to your test vault's plugin directory:

```dotenv
OBSIDIAN_PLUGIN_DIR=/path/to/your/vault/.obsidian/plugins/arm-char
```

When `OBSIDIAN_PLUGIN_DIR` is set (via `.env` or your shell environment), `npm run dev` and `npm run build` automatically copy `main.js`, `manifest.json`, `styles.css`, and a `.hotreload` marker file into that folder on every build.

## Support

If you find this plugin useful, you can support development on [Ko-fi](https://ko-fi.com/darkforesttales).
