# TexRay

[Deutsch](README.de.md)

Desktop LaTeX editor for Windows with a visual editing mode. You edit text, headings, formulas, tables and images much like in a word processor; the document is stored as plain LaTeX. PDFs are compiled with [Tectonic](https://tectonic-typesetting.github.io/). Built with Tauri, CodeMirror 6 and KaTeX.

Installers and the changelog are available at https://texray.org.

## Building from source (Windows)

1. Run **setup.bat**. It installs whatever is missing: Node.js, the Microsoft C++ Build Tools, Rust and Tectonic.
2. Run **start.bat**. It starts TexRay in development mode. The first start compiles the app and takes a few minutes.
3. Optional: **installer.bat** builds an installer (`src-tauri\target\release\bundle\nsis`).

Other commands:

```bat
node build.mjs      :: bundle the editor (src/) into dist/index.html
npm run dev         :: run the app in development mode
cd src-tauri && cargo check
```

## Updates

TexRay checks https://texray.org for new versions at start-up and updates itself. Updates are signed, and the app only installs updates with a valid signature. Only the developers hold the signing key; without it, `installer.bat` builds a normal installer but no update files.

## Keyboard shortcuts

| Action | Shortcut |
|---|---|
| Open | Ctrl+O |
| Save and build PDF | Ctrl+S |
| Save as | Ctrl+Shift+S |
| Bold / italic / underline | Ctrl+B / Ctrl+I / Ctrl+U |
| Link | Ctrl+K |
| Inline formula / formula block | Ctrl+M / Ctrl+Shift+M |

The PDF is saved next to the `.tex` file. For the very first PDF, Tectonic downloads the LaTeX packages it needs.

## Project structure

| Path | Contents |
|---|---|
| `src/` | Editor (CodeMirror 6, KaTeX), bundled by `build.mjs` into `dist/index.html` |
| `src/main.js` | Editor core: LaTeX ↔ editor conversion, automatic packages and macros |
| `src/i18n.js`, `src/lang/` | Translations (German is the source language) |
| `src-tauri/` | Desktop part in Rust: files, images, compiling with Tectonic and Biber, updates |
| `src-tauri/src/sandkasten.rs` | Write protection for Tectonic and Biber, so documents cannot write files elsewhere on the PC |
| `scripts/release.mjs` | Version numbers, `latest.json` and changelog for releases |
| `funktionstest/` | Sample documents for testing |

## License

TexRay is released under the [MIT License](LICENSE). Tectonic, KaTeX, CodeMirror and the other libraries keep their own licenses. The spell-checking dictionaries in `src-tauri/woerterbuecher/` are separate data files under the GPL (German) and LGPL (English), see the README there.
