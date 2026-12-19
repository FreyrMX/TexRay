//! Eigene Rechtschreibprüfung (ab 0.16): Hunspell-Wörterbücher aus `woerterbuecher/` (eigene Lizenzen, siehe README dort),
//! geprüft mit `spellbook`. Die Wörterbücher werden beim Start im Hintergrund geladen (Deutsch ≈ 0,2 s).
//! Der Editor schickt nur Wörter aus dem Fliesstext; Befehle, Formeln und Code filtert er vorher heraus.

use spellbook::Dictionary;
use std::path::PathBuf;
use std::sync::OnceLock;

static ORDNER: OnceLock<PathBuf> = OnceLock::new();
static DE: OnceLock<Option<Dictionary>> = OnceLock::new();
static EN: OnceLock<Option<Dictionary>> = OnceLock::new();

fn lade(datei: &str) -> Option<Dictionary> {
    let ordner = ORDNER.get()?;
    let aff = std::fs::read_to_string(ordner.join(format!("{datei}.aff"))).ok()?;
    let dic = std::fs::read_to_string(ordner.join(format!("{datei}.dic"))).ok()?;
    Dictionary::new(&aff, &dic).ok()
}

fn woerterbuch(sprache: &str) -> Option<&'static Dictionary> {
    match sprache {
        "de" => DE.get_or_init(|| lade("de_CH")).as_ref(),
        "en" => EN.get_or_init(|| lade("en_GB")).as_ref(),
        _ => None,
    }
}

/// Ordner der Wörterbücher setzen und beide im Hintergrund vorladen
pub fn starten(ordner: PathBuf) {
    let _ = ORDNER.set(ordner);
    std::thread::spawn(|| {
        woerterbuch("de");
        woerterbuch("en");
    });
}

/// Ein Wort richtig? Das Schweizer Wörterbuch kennt kein ß – Wörter mit ß gelten als richtig, wenn die ss-Form stimmt.
fn richtig(d: &Dictionary, wort: &str) -> bool {
    d.check(wort) || (wort.contains('ß') && d.check(&wort.replace('ß', "ss")))
}

/// Prüft eine Liste von Wörtern; Antwort in derselben Reihenfolge. Ohne Wörterbuch (andere Sprache): alles richtig.
#[tauri::command]
pub async fn rs_pruefe(sprache: String, woerter: Vec<String>) -> Vec<bool> {
    match woerterbuch(&sprache) {
        Some(d) => woerter.iter().map(|w| richtig(d, w)).collect(),
        None => vec![true; woerter.len()],
    }
}

/// Bis zu 6 Vorschläge für ein falsches Wort
#[tauri::command]
pub async fn rs_vorschlaege(sprache: String, wort: String) -> Vec<String> {
    let Some(d) = woerterbuch(&sprache) else { return vec![] };
    let mut v = Vec::new();
    d.suggest(&wort, &mut v);
    v.truncate(6);
    v
}

/// Gibt es für diese Sprache eine Prüfung? (Wörterbuch vorhanden und lesbar)
#[tauri::command]
pub async fn rs_bereit(sprache: String) -> bool {
    woerterbuch(&sprache).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bereit() {
        let _ = ORDNER.set(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("woerterbuecher"));
    }

    #[test]
    fn deutsch_mit_zusammensetzungen_und_ss() {
        bereit();
        let d = woerterbuch("de").expect("Wörterbuch de_CH");
        for w in ["Fallbeschleunigung", "heisst", "Strasse", "Straße", "Kegelschnitte", "Einleitung"] {
            assert!(richtig(d, w), "{w} sollte richtig sein");
        }
        assert!(!richtig(d, "schneler"));
        let mut v = Vec::new();
        d.suggest("schneler", &mut v);
        assert!(v.iter().any(|s| s == "schneller"), "{v:?}");
    }

    #[test]
    fn englisch_britisch() {
        bereit();
        let d = woerterbuch("en").expect("Wörterbuch en_GB");
        assert!(richtig(d, "colour"));
        assert!(!richtig(d, "recieve"));
    }

    #[test]
    fn andere_sprache_ohne_pruefung() {
        assert!(woerterbuch("fr").is_none());
    }
}
