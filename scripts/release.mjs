// Hilfsskript für Updates: Einrichten, Version setzen, Release-Paket erstellen.
// Wird von updates-einrichten.ps1 und update-veroeffentlichen.ps1 aufgerufen.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const confPath = path.join(root, "src-tauri", "tauri.conf.json");
const cargoPath = path.join(root, "src-tauri", "Cargo.toml");
const pkgPath = path.join(root, "package.json");
export const keyPath = path.join(os.homedir(), ".texray", "updater.key");

const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const writeJson = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2) + "\n");
const fail = (msg) => { console.error("FEHLER: " + msg); process.exit(1); };

function currentVersion() { return readJson(confPath).version; }

function nextPatch(v) {
  const [a, b, c] = v.split(".").map((x) => parseInt(x, 10) || 0);
  return `${a}.${b}.${c + 1}`;
}

/* Vorabversionen: angezeigt als «pre-0.14.1-v1», intern (Tauri/Cargo, Semver) «0.14.1-pre.1».
   Semver ordnet 0.14.1-pre.1 < 0.14.1-pre.2 < 0.14.1 – wer eine Vorabversion hat, bekommt die fertige 0.14.1 als Update. */
const PRE_ANZEIGE = /^pre-(\d+\.\d+\.\d+)-v(\d+)$/i;
const PRE_SEMVER = /^(\d+\.\d+\.\d+)-pre\.(\d+)$/;
export function toSemver(v) { const m = PRE_ANZEIGE.exec(v); return m ? `${m[1]}-pre.${+m[2]}` : v; }
export function anzeige(v) { const m = PRE_SEMVER.exec(v); return m ? `pre-${m[1]}-v${m[2]}` : v; }
const istPre = (v) => PRE_SEMVER.test(toSemver(v));

function setVersion(v) {
  v = toSemver(String(v || "").trim());
  if (!/^\d+\.\d+\.\d+(-pre\.\d+)?$/.test(v)) fail(`„${v}“ ist keine gültige Version (Format: 1.2.3 oder für Vorabversionen pre-1.2.3-v1)`);
  const conf = readJson(confPath); conf.version = v; writeJson(confPath, conf);
  const pkg = readJson(pkgPath); pkg.version = v; writeJson(pkgPath, pkg);
  const cargo = fs.readFileSync(cargoPath, "utf8").replace(/^version = "[^"]*"/m, `version = "${v}"`);
  fs.writeFileSync(cargoPath, cargo);
  console.log("Version gesetzt: " + v);
}

function setup(url) {
  if (!url || !/^https:\/\//.test(url)) fail("Die Adresse muss mit https:// beginnen.");
  url = url.replace(/\/+$/, "");
  const pubPath = keyPath + ".pub";
  if (!fs.existsSync(pubPath)) fail("Öffentlicher Schlüssel fehlt: " + pubPath);
  const pubkey = fs.readFileSync(pubPath, "utf8").trim();
  const conf = readJson(confPath);
  conf.bundle.createUpdaterArtifacts = true;
  conf.plugins = conf.plugins || {};
  conf.plugins.updater = Object.assign({ windows: { installMode: "passive" } }, conf.plugins.updater, {
    pubkey,
    endpoints: [url + "/latest.json"],
  });
  writeJson(confPath, conf);
  fs.writeFileSync(path.join(root, "update-server.txt"), url + "\n");
  console.log("Update-Adresse eingetragen: " + url + "/latest.json");
}

function check() {
  const u = (readJson(confPath).plugins || {}).updater || {};
  if (!u.pubkey || !u.endpoints || !u.endpoints.length) fail("Updates sind noch nicht eingerichtet. Starte zuerst updates-einrichten.bat.");
  if (!fs.existsSync(keyPath)) fail("Privater Schlüssel fehlt: " + keyPath);
  const pub = fs.readFileSync(keyPath + ".pub", "utf8").trim();
  if (pub !== u.pubkey) fail("Der Schlüssel in tauri.conf.json passt nicht zu " + keyPath + ".pub");
}

/* ------------------------------------------------------------------ */
/* Automatische Übersetzung mit DeepL                                  */
/* ------------------------------------------------------------------ */
const deeplKeyPath = path.join(os.homedir(), ".texray", "deepl.key");
function deeplKey() {
  if (process.env.DEEPL_API_KEY) return process.env.DEEPL_API_KEY.trim();
  return fs.existsSync(deeplKeyPath) ? fs.readFileSync(deeplKeyPath, "utf8").replace(/^\uFEFF/, "").trim() : "";
}
const enFileFor = (file) => file.replace(/\.txt$/i, "") + "-en.txt";
/* Weitere Sprachen der App (DeepL-Zielsprachen); Ergebnis in release-notizen-weitere.json.
   Seit 18.12.2026 gibt es Patch Notes nur noch auf Deutsch und Englisch (Entscheid FreyrMX) – in den anderen Sprachen
   zeigen App und Website die englischen. Mit TEXRAY_ALLE_SPRACHEN=1 werden sie trotzdem übersetzt. */
const ALLE_WEITEREN = { zh: "ZH-HANS", hi: "HI", es: "ES", fr: "FR", ar: "AR", pt: "PT-BR", ru: "RU", it: "IT", ja: "JA", ko: "KO" };
const MORE_LANGS = process.env.TEXRAY_ALLE_SPRACHEN === "1" ? ALLE_WEITEREN : {};
const moreFileFor = (file) => file.replace(/\.txt$/i, "") + "-weitere.json";

async function translateNotes(file) {
  const key = deeplKey();
  if (!key) { console.error("Kein DeepL-Schlüssel gefunden (" + deeplKeyPath + ")."); process.exit(2); }
  const de = readNotes(file);
  const out = enFileFor(file);
  if (!de) { if (fs.existsSync(out)) fs.rmSync(out); console.log("Keine Notizen – nichts zu übersetzen."); return; }
  // Jede Zeile einzeln übersetzen, Aufzählungszeichen behalten
  const lines = de.split("\n").map((l) => { const m = /^(\s*[-•*]\s+)(.*)$/.exec(l); return m ? { pre: m[1], text: m[2] } : { pre: "", text: l }; });
  const host = process.env.DEEPL_API_URL || (key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com"); // DEEPL_API_URL nur für Tests
  const more = moreFileFor(file);
  if (fs.existsSync(more)) fs.rmSync(more);
  // eine Sprache übersetzen; Fehler liefert { error }
  const deepl = async (target) => {
    let res;
    try {
      res = await fetch(host + "/v2/translate", {
        method: "POST",
        headers: { "Authorization": "DeepL-Auth-Key " + key, "Content-Type": "application/json", "User-Agent": "TexRay-Release/1.0" },
        body: JSON.stringify({ text: lines.map((l) => l.text), source_lang: "DE", target_lang: target }),
      });
    } catch (e) { return { error: "DeepL nicht erreichbar: " + e.message }; }
    if (!res.ok) {
      const hint = res.status === 403 ? " (Schlüssel ungültig?)" : res.status === 456 ? " (Monatskontingent aufgebraucht)" : "";
      return { error: "DeepL-Fehler " + res.status + hint + ": " + (await res.text()).slice(0, 200) };
    }
    const data = await res.json();
    return { text: lines.map((l, i) => l.pre + ((data.translations[i] && data.translations[i].text) || l.text)).join("\n") };
  };
  const r = await deepl("EN-GB");
  if (r.error) { console.error(r.error); process.exit(1); }
  fs.writeFileSync(out, "# Englische Übersetzung (DeepL) – bei Bedarf anpassen. Zeilen mit # werden ignoriert.\n" + r.text + "\n");
  console.log("\nEnglische Übersetzung:\n" + r.text + "\n");
  // weitere Sprachen der App – fehlt eine, sehen diese Nutzer die englischen Hinweise
  if (!Object.keys(MORE_LANGS).length) { console.log("Weitere Sprachen: keine (nur Deutsch und Englisch)."); return; }
  const langs = {};
  const fehlt = [];
  for (const [code, target] of Object.entries(MORE_LANGS)) {
    const t = await deepl(target);
    if (t.error) fehlt.push(code + " (" + t.error.slice(0, 60) + ")"); else langs[code] = t.text;
  }
  fs.writeFileSync(more, JSON.stringify({ source: de, langs }, null, 2) + "\n");
  console.log("Weitere Sprachen übersetzt: " + (Object.keys(langs).join(", ") || "keine"));
  if (fehlt.length) console.log("Nicht übersetzt (dort erscheinen die englischen Hinweise): " + fehlt.join("; "));
}
/* Übersetzungen der weiteren Sprachen – nur wenn sie zu den aktuellen deutschen Notizen gehören */
function readMore(file, de) {
  try {
    const d = JSON.parse(fs.readFileSync(moreFileFor(file), "utf8"));
    return d && d.source === de && d.langs ? d.langs : {};
  } catch { return {}; }
}

/* Notizen aus der Textdatei: Zeilen mit # ignorieren, leere Punkte weglassen */
function readNotes(file) {
  if (!file || !fs.existsSync(file)) return "";
  return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ""))
    .filter((l) => !l.trim().startsWith("#"))
    .filter((l) => !/^\s*[-•*]\s*$/.test(l))
    .join("\n").trim();
}

function packageRelease(notes, notesEn, more = {}) {
  const conf = readJson(confPath);
  const v = conf.version;
  const pre = istPre(v), name = anzeige(v); // Vorabversion: Dateien heissen «…_pre-0.14.1-v1_…»
  const base = fs.readFileSync(path.join(root, "update-server.txt"), "utf8").trim().replace(/\/+$/, "");
  const nsisDir = path.join(root, "src-tauri", "target", "release", "bundle", "nsis");
  const exe = path.join(nsisDir, `${conf.productName}_${v}_x64-setup.exe`);
  const exeName = `${conf.productName}_${name}_x64-setup.exe`;
  const sig = exe + ".sig";
  if (!fs.existsSync(exe)) fail("Installer nicht gefunden: " + exe);
  if (!fs.existsSync(sig)) fail("Signatur nicht gefunden: " + sig + " (wurde mit Schlüssel gebaut?)");
  const out = path.join(root, "release");
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (/_x64-setup\.exe$/.test(f) && f !== exeName) fs.rmSync(path.join(out, f));
  fs.copyFileSync(exe, path.join(out, exeName));
  const latest = {
    version: v,
    notes: notes || "",
    notes_i18n: { de: notes || "", en: notesEn || notes || "", ...more },
    pub_date: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    platforms: {
      "windows-x86_64": {
        signature: fs.readFileSync(sig, "utf8").trim(),
        url: `${base}/${encodeURIComponent(exeName)}`,
      },
    },
  };
  // Vorabversionen nie in latest.json: die App bietet sie nicht von selbst an, man holt sie bei Bedarf (latest-pre.json)
  if (pre) latest.prerelease = true;
  const jsonName = pre ? "latest-pre.json" : "latest.json";
  for (const f of ["latest.json", "latest-pre.json"]) if (f !== jsonName && fs.existsSync(path.join(out, f))) fs.rmSync(path.join(out, f)); // nur die neue Datei wird auf den Server kopiert
  writeJson(path.join(out, jsonName), latest);
  updateChangelog(out, name, latest.pub_date, notes, notesEn, more, pre);
  console.log(`${pre ? "Vorabversion" : "Release"} ${name} bereit im Ordner: ${out} (${jsonName})`);
}

/* changelog.json: alle Versionen für die Webseite (neueste zuerst).
   Liegt im Ordner release/ und wird mit latest.json auf den Server kopiert. */
const bullets = (t) => (t || "").split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
function updateChangelog(out, version, date, notes, notesEn, more = {}, pre = false) {
  const file = path.join(out, "changelog.json");
  let log = [];
  const tryRead = (f) => { try { const d = JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")); return Array.isArray(d) ? d : null; } catch { return null; } };
  log = tryRead(file);
  if (!log) {
    // Fehlt die Datei im Projekt, die vom Server nehmen (update-ziel.txt)
    const zielFile = path.join(root, "update-ziel.txt");
    const ziel = fs.existsSync(zielFile) ? fs.readFileSync(zielFile, "utf8").trim() : "";
    log = (ziel && tryRead(path.join(ziel, "changelog.json"))) || [];
  }
  const entry = { version, date: date.slice(0, 10), notes: { de: bullets(notes), en: bullets(notesEn || notes) } };
  for (const [code, t] of Object.entries(more)) if (t) entry.notes[code] = bullets(t);
  if (pre) entry.pre = true; // Webseite: als «Vorabversion» markiert, auf der Startseite nicht gezeigt
  log = [entry, ...log.filter((e) => e && e.version !== version)];
  // Update-Bilder (assets/update-0-14-0.svg usw. auf der Website) im Changelog verlinken
  const zielFile = path.join(root, "update-ziel.txt");
  const ziel = fs.existsSync(zielFile) ? fs.readFileSync(zielFile, "utf8").trim() : "";
  for (const e of log) {
    const name = `update-${String(e.version).replace(/\./g, "-")}.svg`;
    if (ziel && fs.existsSync(path.join(ziel, "assets", name))) e.image = `/assets/${name}`;
  }
  writeJson(file, log);
  console.log(`Changelog aktualisiert (${log.length} Versionen)`);
}

const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case "version": console.log(currentVersion()); break;
  case "anzeige": console.log(anzeige(currentVersion())); break; // z.B. pre-0.14.1-v1
  case "next": console.log(nextPatch(currentVersion())); break;
  case "bump": setVersion(args[0]); break;
  case "setup": setup(args[0]); break;
  case "check": check(); break;
  case "package":
    if (args[0] === "--file") { const de = readNotes(args[1]); packageRelease(de, readNotes(enFileFor(args[1])), readMore(args[1], de)); }
    else packageRelease(args.join(" "));
    break;
  case "translate": await translateNotes(args[0]); break;
  case "save-deepl-key": {
    const k = (args[0] || "").trim();
    if (!k) fail("Kein Schlüssel angegeben.");
    fs.mkdirSync(path.dirname(deeplKeyPath), { recursive: true });
    fs.writeFileSync(deeplKeyPath, k + "\n");
    console.log("DeepL-Schlüssel gespeichert: " + deeplKeyPath);
    break;
  }
  default: fail("Unbekannter Befehl: " + cmd);
}
