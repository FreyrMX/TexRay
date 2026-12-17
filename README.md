# TexRay

LaTeX schreiben, ohne dass es sich wie Programmieren anfühlt. Desktop-App mit Tauri, PDF-Erstellung mit Tectonic.

## Loslegen (Windows)

1. **setup.bat** doppelklicken. Installiert einmalig Node.js, die Microsoft C++ Build Tools, Rust und Tectonic (nur was fehlt).
2. **start.bat** doppelklicken. Startet TexRay. Beim ersten Mal wird die App kompiliert (einige Minuten).
3. Optional: **installer.bat** erstellt ein Installationsprogramm (`TexRay_0.1.0_x64-setup.exe`).

## Automatische Updates

TexRay sucht beim Start auf https://texray.org nach einer neuen Version und aktualisiert sich selbst. Die Updates sind signiert, die App installiert nur Updates mit gültiger Signatur. Den Schlüssel dafür haben nur die Entwickler; `installer.bat` baut ohne Schlüssel einen normalen Installer, aber keine eigenen Update-Dateien.

Fertige Installer und alle Änderungen pro Version gibt es auf https://texray.org.

## Bedienung

| Aktion | Tastenkürzel |
|---|---|
| Öffnen | Strg+O |
| Speichern + PDF erstellen | Strg+S |
| Speichern unter | Strg+Shift+S |
| Nur PDF erstellen | Strg+Enter |
| Fett / Kursiv | Strg+B / Strg+I |
| Formel / Formelblock | Strg+M / Strg+Shift+M |

Das PDF landet neben der `.tex`-Datei. Beim allerersten PDF lädt Tectonic die nötigen LaTeX-Pakete aus dem Internet.

## Aufbau

- `src/` – Editor (CodeMirror 6 + KaTeX), wird von `build.mjs` zu `dist/index.html` gebündelt
- `src-tauri/` – Desktop-Teil in Rust: Dateien öffnen/speichern, Tectonic aufrufen

## Lizenz

TexRay steht unter der [MIT-Lizenz](LICENSE). Tectonic, KaTeX, CodeMirror und die übrigen Bibliotheken behalten ihre eigenen Lizenzen.
