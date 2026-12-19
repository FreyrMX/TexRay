# TexRay

[English](README.md)

Desktop-LaTeX-Editor für Windows mit visuellem Bearbeitungsmodus. Text, Überschriften, Formeln, Tabellen und Bilder bearbeitet man ähnlich wie in einer Textverarbeitung; gespeichert wird das Dokument als normales LaTeX. PDFs erstellt [Tectonic](https://tectonic-typesetting.github.io/). Gebaut mit Tauri, CodeMirror 6 und KaTeX.

Installer und Changelog gibt es auf https://texray.org.

## Selbst bauen (Windows)

1. **setup.bat** ausführen. Installiert, was fehlt: Node.js, die Microsoft C++ Build Tools, Rust und Tectonic.
2. **start.bat** ausführen. Startet TexRay im Entwicklungsmodus. Beim ersten Mal wird die App kompiliert, das dauert einige Minuten.
3. Optional: **installer.bat** erstellt ein Installationsprogramm (`src-tauri\target\release\bundle\nsis`).

Weitere Befehle:

```bat
node build.mjs      :: Editor (src/) zu dist/index.html bündeln
npm run dev         :: App im Entwicklungsmodus starten
cd src-tauri && cargo check
```

## Updates

TexRay sucht beim Start auf https://texray.org nach einer neuen Version und aktualisiert sich selbst. Die Updates sind signiert, die App installiert nur Updates mit gültiger Signatur. Den Schlüssel dafür haben nur die Entwickler; ohne ihn baut `installer.bat` einen normalen Installer, aber keine Update-Dateien.

## Tastenkürzel

| Aktion | Tastenkürzel |
|---|---|
| Öffnen | Strg+O |
| Speichern und PDF erstellen | Strg+S |
| Speichern unter | Strg+Shift+S |
| Fett / Kursiv / Unterstrichen | Strg+B / Strg+I / Strg+U |
| Link | Strg+K |
| Formel / Formelblock | Strg+M / Strg+Shift+M |

Das PDF landet neben der `.tex`-Datei. Beim allerersten PDF lädt Tectonic die nötigen LaTeX-Pakete aus dem Internet.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/` | Editor (CodeMirror 6, KaTeX), wird von `build.mjs` zu `dist/index.html` gebündelt |
| `src/main.js` | Kern des Editors: LaTeX ↔ Editor, automatische Pakete und Makros |
| `src/i18n.js`, `src/lang/` | Übersetzungen (Deutsch ist die Quellsprache) |
| `src-tauri/` | Desktop-Teil in Rust: Dateien, Bilder, Kompilieren mit Tectonic und Biber, Updates |
| `src-tauri/src/sandkasten.rs` | Schreibschutz für Tectonic und Biber, damit Dokumente keine Dateien anderswo auf dem PC schreiben können |
| `scripts/release.mjs` | Versionsnummern, `latest.json` und Changelog für Releases |
| `funktionstest/` | Beispieldokumente zum Testen |

## Lizenz

TexRay steht unter der [MIT-Lizenz](LICENSE). Tectonic, KaTeX, CodeMirror und die übrigen Bibliotheken behalten ihre eigenen Lizenzen. Die Wörterbücher der Rechtschreibprüfung in `src-tauri/woerterbuecher/` sind eigene Datendateien unter der GPL (Deutsch) und LGPL (Englisch), siehe die README dort.
