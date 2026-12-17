//! Word-Export (.docx) mit Pandoc. Pandoc wird beim ersten Export einmalig heruntergeladen
//! (nach %LOCALAPPDATA%\ch.texray.app\pandoc), ein vorhandenes Pandoc im PATH wird bevorzugt.

use std::path::{Path, PathBuf};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

/// Versionen in dieser Reihenfolge versuchen (falls eine einmal nicht mehr verfügbar ist)
const PANDOC_VERSIONS: [&str; 3] = ["3.12.1", "3.10", "3.9"];

/// SHA-256 der offiziellen Windows-Archive von github.com/jgm/pandoc (Version → Prüfsumme).
/// Ein heruntergeladenes Archiv wird nur entpackt und ausgeführt, wenn es exakt passt.
const PANDOC_SHA256: [(&str, &str); 3] = [
    ("3.12.1", "6ef431cb20b2c24a0371fc19200dc49d452be54b1b5c9239f3462841ef53e587"),
    ("3.10", "bb808d00fd58762299d64582a9b4c3e4b106cd929e62c5f19bcdcb496f1e54ae"),
    ("3.9", "edccdaa95b5a33b3320187f0e291d58a232e21318a8081750bd31f847e598d18"),
];

/// SHA-256 einer Datei als Kleinbuchstaben-Hex
fn sha256_file(p: &Path) -> Result<String, String> {
    use sha2::{Digest, Sha256};
    use std::io::Read;
    let mut f = std::fs::File::open(p).map_err(|e| e.to_string())?;
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 16];
    loop {
        let n = f.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 { break; }
        h.update(&buf[..n]);
    }
    Ok(h.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

/// Prüft ein heruntergeladenes Archiv gegen die erwartete Prüfsumme und löscht es bei Abweichung
fn verify(archive: &Path, expected: &str) -> Result<(), String> {
    let got = sha256_file(archive)?;
    if got.eq_ignore_ascii_case(expected) {
        Ok(())
    } else {
        let _ = std::fs::remove_file(archive);
        Err("Die heruntergeladene Datei stimmt nicht mit der erwarteten Prüfsumme überein und wurde verworfen".into())
    }
}

fn pandoc_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("pandoc"))
}

fn find_exe(dir: &Path, depth: u32) -> Option<PathBuf> {
    let name = if cfg!(windows) { "pandoc.exe" } else { "pandoc" };
    for e in std::fs::read_dir(dir).ok()?.flatten() {
        let p = e.path();
        if p.is_file() && p.file_name().is_some_and(|n| n == name) { return Some(p); }
        if p.is_dir() && depth < 3 { if let Some(f) = find_exe(&p, depth + 1) { return Some(f); } }
    }
    None
}

fn works(p: &Path) -> bool {
    crate::quiet_command(p).arg("--version").output().is_ok_and(|o| o.status.success())
}

/// Pandoc suchen: zuerst das heruntergeladene, dann eines im PATH
fn locate(app: &tauri::AppHandle) -> Option<PathBuf> {
    if let Ok(d) = pandoc_dir(app) { if let Some(p) = find_exe(&d, 0) { if works(&p) { return Some(p); } } }
    let sys = PathBuf::from("pandoc");
    if works(&sys) { return Some(sys); }
    None
}

#[tauri::command]
pub async fn pandoc_available(app: tauri::AppHandle) -> bool {
    tauri::async_runtime::spawn_blocking(move || locate(&app).is_some()).await.unwrap_or(false)
}

/// Pandoc herunterladen und entpacken (Windows: curl.exe und tar.exe sind eingebaut)
#[tauri::command]
pub async fn install_pandoc(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = pandoc_dir(&app)?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let mut last = String::new();
        for v in PANDOC_VERSIONS {
            let file = if cfg!(windows) { format!("pandoc-{v}-windows-x86_64.zip") } else { format!("pandoc-{v}-linux-amd64.tar.gz") };
            let url = format!("https://github.com/jgm/pandoc/releases/download/{v}/{file}");
            let archive = dir.join(&file);
            let out = crate::quiet_command(Path::new("curl")).args(["-L", "--fail", "--silent", "--show-error", "-o"]).arg(&archive).arg(&url).output();
            match out {
                Ok(o) if o.status.success() => {}
                Ok(o) => { last = String::from_utf8_lossy(&o.stderr).trim().to_string(); let _ = std::fs::remove_file(&archive); continue; }
                Err(e) => return Err(format!("curl konnte nicht gestartet werden: {e}")),
            }
            if cfg!(windows) {
                let Some((_, sum)) = PANDOC_SHA256.iter().find(|(ver, _)| *ver == v) else { continue };
                if let Err(e) = verify(&archive, sum) { last = e; continue; }
            }
            let unpack = crate::quiet_command(Path::new("tar")).arg("-xf").arg(&archive).arg("-C").arg(&dir).output();
            let _ = std::fs::remove_file(&archive);
            match unpack {
                Ok(o) if o.status.success() => {}
                Ok(o) => return Err(format!("Entpacken fehlgeschlagen: {}", String::from_utf8_lossy(&o.stderr).trim())),
                Err(e) => return Err(format!("tar konnte nicht gestartet werden: {e}")),
            }
            return if find_exe(&dir, 0).is_some_and(|p| works(&p)) { Ok(()) } else { Err("Pandoc wurde entpackt, startet aber nicht".into()) };
        }
        Err(format!("Pandoc konnte nicht heruntergeladen werden. {last}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(serde::Deserialize)]
pub struct TmpImage { name: String, data: String }

/// LaTeX → Word. `path` = Hauptdatei (für Bilder, \input und .bib), `name` = Vorschlag für den Dateinamen
#[tauri::command]
pub async fn export_docx(app: tauri::AppHandle, content: String, path: Option<String>, name: String, images: Option<Vec<TmpImage>>) -> Result<Option<String>, String> {
    let Some(fp) = app.dialog().file().add_filter("Word (.docx)", &["docx"]).set_file_name(format!("{name}.docx")).blocking_save_file() else {
        return Ok(None);
    };
    let mut out = fp.into_path().map_err(|e| e.to_string())?;
    if out.extension().is_none() { out.set_extension("docx"); }
    let pandoc = locate(&app).ok_or("Pandoc fehlt")?;
    let dir = path.as_ref().and_then(|p| Path::new(p).parent().map(Path::to_path_buf)).unwrap_or_else(std::env::temp_dir);
    tauri::async_runtime::spawn_blocking(move || {
        // Temporäre Datei im Projektordner, damit \input, Bilder und .bib gefunden werden (beginnt mit . → im Dateibaum versteckt)
        let tmp = dir.join(".texray-export.tex");
        std::fs::write(&tmp, &content).map_err(|e| e.to_string())?;
        // PDF-Grafiken als PNG (von der App gezeichnet), nur Namen „.texray-bild-N.png“ erlaubt
        let mut tmp_imgs = vec![];
        for im in images.unwrap_or_default() {
            let ok = im.name.starts_with(".texray-bild-") && im.name.ends_with(".png") && !im.name.contains(['/', '\\']);
            if !ok { continue; }
            use base64::Engine;
            if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(im.data.as_bytes()) {
                let p = dir.join(&im.name);
                if std::fs::write(&p, bytes).is_ok() { tmp_imgs.push(p); }
            }
        }
        let mut cmd = crate::quiet_command(&pandoc);
        cmd.arg(&tmp).args(["-f", "latex", "-t", "docx", "-o"]).arg(&out).arg(format!("--resource-path={}", dir.display())).current_dir(&dir);
        if content.contains("\\bibliography{") || content.contains("\\addbibresource") { cmd.arg("--citeproc"); }
        let res = cmd.output();
        let _ = std::fs::remove_file(&tmp);
        for p in tmp_imgs { let _ = std::fs::remove_file(p); }
        let o = res.map_err(|e| format!("Pandoc konnte nicht gestartet werden: {e}"))?;
        if !o.status.success() {
            return Err(format!("Word-Export fehlgeschlagen: {}", String::from_utf8_lossy(&o.stderr).trim()));
        }
        Ok(Some(out.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/* ------------------------------------------------------------------ */
/* Biber für biblatex (\printbibliography)                              */
/* ------------------------------------------------------------------ */
/// Biber muss zur biblatex-Version im Tectonic-Paketarchiv passen (biblatex 3.17 → Biber 2.17)
const BIBER_VERSION: &str = "2.17";
/// SHA-256 von biber-MSWIN64.zip 2.17 (Original von SourceForge, auch auf dem TexRay-Server).
/// Ein Archiv mit anderer Prüfsumme wird verworfen und nicht ausgeführt.
const BIBER_SHA256: Option<&str> = Some("c103bffc5ae0a7f513e7c26b6d394e9be6cf41952959c5d604ee2e6581b5dea2");
const BIBER_URLS: [&str; 2] = [
    "https://texray.org/biber-MSWIN64.zip",
    "https://sourceforge.net/projects/biblatex-biber/files/biblatex-biber/2.17/binaries/Windows/biber-MSWIN64.zip/download",
];

pub fn biber_dir(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|d| d.join("biber"))
}

fn find_named(dir: &Path, name: &str, depth: u32) -> Option<PathBuf> {
    for e in std::fs::read_dir(dir).ok()?.flatten() {
        let p = e.path();
        if p.is_file() && p.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case(name)) { return Some(p); }
        if p.is_dir() && depth < 3 { if let Some(f) = find_named(&p, name, depth + 1) { return Some(f); } }
    }
    None
}

/// Biber entpackt sich beim ersten Start (dauert Minuten). Nie zweimal gleichzeitig: wer ihn braucht, wartet hier.
static BIBER_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Ordner mit einer funktionierenden biber.exe in der richtigen Version
pub fn biber_ready(app: &tauri::AppHandle) -> Option<PathBuf> {
    let exe = find_named(&biber_dir(app)?, if cfg!(windows) { "biber.exe" } else { "biber" }, 0)?;
    // auch hier mit Schreibschutz: Biber entpackt sich beim ersten Start in den Arbeitsordner, in den auch LaTeX
    // schreiben darf. Von dort darf nie etwas ungeschützt gestartet werden.
    let _guard = BIBER_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let ordner = crate::sandkasten::arbeitsordner("biber", false).ok()?;
    let out = crate::sandkasten::Auftrag { programm: exe.clone(), args: vec!["--version".into()], ordner, pfad: None }.ausfuehren().ok()?;
    let v = String::from_utf8_lossy(&out.stdout).to_string();
    if v.contains(BIBER_VERSION) { exe.parent().map(Path::to_path_buf) } else { None }
}

#[tauri::command]
pub async fn biber_available(app: tauri::AppHandle) -> bool {
    tauri::async_runtime::spawn_blocking(move || biber_ready(&app).is_some()).await.unwrap_or(false)
}

#[tauri::command]
pub async fn install_biber(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = biber_dir(&app).ok_or("Kein App-Datenordner")?;
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let archive = dir.join("biber.zip");
        let mut last = String::new();
        for url in BIBER_URLS {
            let out = crate::quiet_command(Path::new("curl")).args(["-L", "--fail", "--silent", "--show-error", "-A", "curl", "-o"]).arg(&archive).arg(url).output();
            match out {
                Ok(o) if o.status.success() => {}
                Ok(o) => { last = String::from_utf8_lossy(&o.stderr).trim().to_string(); continue; }
                Err(e) => return Err(format!("curl konnte nicht gestartet werden: {e}")),
            }
            if let Some(sum) = BIBER_SHA256 {
                if let Err(e) = verify(&archive, sum) { last = e; continue; }
            }
            let unpack = crate::quiet_command(Path::new("tar")).arg("-xf").arg(&archive).arg("-C").arg(&dir).output();
            let _ = std::fs::remove_file(&archive);
            if !unpack.is_ok_and(|o| o.status.success()) { last = "Entpacken fehlgeschlagen".into(); continue; }
            if biber_ready(&app).is_some() { return Ok(()); }
            last = format!("heruntergeladenes Biber ist nicht Version {BIBER_VERSION}");
        }
        Err(format!("Biber konnte nicht eingerichtet werden: {last}"))
    })
    .await
    .map_err(|e| e.to_string())?
}
