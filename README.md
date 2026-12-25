# Ars Magica Character Sheet

An interactive Ars Magica character sheet plugin for [Obsidian](https://obsidian.md), supporting both desktop and mobile (Obsidian 1.0.0+).

> [!NOTE]
> This plugin is currently in early development (`v0.1.0`). The plugin scaffolding and settings are in place, while the interactive character, laboratory, and covenant sheet views are under active development.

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
- **Automatically open sheet view**: When enabled (default), notes with an `arm_sheet` frontmatter property open directly in the interactive sheet view.
- **Default sheet mode**: Choose whether sheets open in **Edit mode** (default) or **Play mode**.
- **Update sheet links on rename**: When enabled (default), automatically updates wikilinks inside `arm-data` blocks when referenced vault notes are renamed.

### Using character sheets

Interactive sheet views for `character`, `laboratory`, and `covenant` notes (driven by `arm_sheet` frontmatter and `arm-data` blocks) are currently under development. Once implemented, opening a note marked with `arm_sheet` will display the interactive sheet in your chosen default mode (**Edit mode** or **Play mode**).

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
