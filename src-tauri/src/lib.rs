mod projects;
mod export;
mod sandkasten;
mod rechtschreibung;
use base64::Engine;
use serde::Serialize;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::Emitter;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::UpdaterExt;

#[derive(Serialize)]
struct Opened {
    path: String,
    content: String,
}

#[derive(Serialize)]
struct CompileResult {
    ok: bool,
    pdf: Option<String>,
    pdf_path: Option<String>,
    log: String,
    /// Anzahl Seiten (aus SyncTeX)
    pages: u32,
    /// Für Seite 2, 3, …: erste Zeile der .tex-Datei, die auf dieser Seite steht
    page_starts: Vec<u32>,
}

/// Liest die .synctex.gz-Datei und bestimmt pro Seite die kleinste Zeile der Hauptdatei,
/// die mindestens so gross ist wie der Seitenanfang davor.
fn page_starts_from_synctex(tex: &Path) -> (u32, Vec<u32>) {
    use std::io::Read;
    let gz = tex.with_extension("synctex.gz");
    let Ok(file) = std::fs::File::open(&gz) else { return (0, vec![]) };
    let mut text = String::new();
    if flate2::read::GzDecoder::new(file).read_to_string(&mut text).is_err() {
        return (0, vec![]);
    }
    let main_name = tex.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
    let mut main_tags: Vec<String> = vec![];
    let mut pages: Vec<Vec<u32>> = vec![];
    let mut current: Option<usize> = None;
    for line in text.lines() {
        if let Some(rest) = line.strip_prefix("Input:") {
            if let Some((tag, path)) = rest.split_once(':') {
                let p = path.replace('\\', "/").to_lowercase();
                if p.ends_with(&format!("/{main_name}")) || p == main_name || p.ends_with(&main_name) {
                    main_tags.push(tag.to_string());
                }
            }
            continue;
        }
        let first = line.as_bytes().first().copied().unwrap_or(b' ');
        if first == b'{' {
            current = Some(pages.len());
            pages.push(vec![]);
            continue;
        }
        if first == b'}' {
            current = None;
            continue;
        }
        let Some(pi) = current else { continue };
        if !matches!(first, b'x' | b'k' | b'g' | b'$' | b'h') {
            continue;
        }
        let body = &line[1..];
        let Some(head) = body.split(':').next() else { continue };
        let mut it = head.split(',');
        let (Some(tag), Some(ln)) = (it.next(), it.next()) else { continue };
        if !main_tags.iter().any(|t| t == tag) {
            continue;
        }
        if let Ok(n) = ln.parse::<u32>() {
            if n > 0 {
                pages[pi].push(n);
            }
        }
    }
    let mut starts = vec![];
    let mut prev = 0u32;
    for (i, lines) in pages.iter().enumerate() {
        if i == 0 {
            prev = lines.iter().copied().min().unwrap_or(0);
            continue;
        }
        let s = lines.iter().copied().filter(|&n| n >= prev).min().unwrap_or(prev);
        starts.push(s);
        prev = s;
    }
    (pages.len() as u32, starts)
}

fn exe_name() -> &'static str {
    if cfg!(windows) { "tectonic.exe" } else { "tectonic" }
}

/// Sucht Tectonic: neben der App (Sidecar), im Projektordner (Entwicklung), dann im PATH.
fn tectonic_path() -> Option<PathBuf> {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let p = dir.join(exe_name());
            if p.is_file() {
                return Some(p);
            }
        }
    }
    let dev_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("binaries");
    if let Ok(entries) = std::fs::read_dir(&dev_dir) {
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with("tectonic") && e.path().is_file() && e.metadata().map(|m| m.len() > 1000).unwrap_or(false) {
                return Some(e.path());
            }
        }
    }
    if let Some(paths) = std::env::var_os("PATH") {
        for d in std::env::split_paths(&paths) {
            let p = d.join(exe_name());
            if p.is_file() {
                return Some(p);
            }
        }
    }
    None
}

pub(crate) fn quiet_command(program: &Path) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    c
}

fn tex_filter() -> (&'static str, &'static [&'static str]) {
    ("LaTeX (.tex)", &["tex"])
}

#[tauri::command]
async fn open_file(app: tauri::AppHandle) -> Result<Option<Opened>, String> {
    let (name, ext) = tex_filter();
    let Some(fp) = app.dialog().file().add_filter(name, ext).blocking_pick_file() else {
        return Ok(None);
    };
    let path = fp.into_path().map_err(|e| e.to_string())?;
    let content = std::fs::read_to_string(&path).map_err(|e| format!("Datei konnte nicht gelesen werden: {e}"))?;
    Ok(Some(Opened { path: path.to_string_lossy().into_owned(), content }))
}

#[tauri::command]
fn read_path(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
async fn save_file(app: tauri::AppHandle, path: Option<String>, content: String) -> Result<Option<String>, String> {
    let target = match path {
        Some(p) => PathBuf::from(p),
        None => {
            let (name, ext) = tex_filter();
            let Some(fp) = app
                .dialog()
                .file()
                .add_filter(name, ext)
                .set_file_name("dokument.tex")
                .blocking_save_file()
            else {
                return Ok(None);
            };
            let mut p = fp.into_path().map_err(|e| e.to_string())?;
            if p.extension().is_none() {
                p.set_extension("tex");
            }
            p
        }
    };
    std::fs::write(&target, &content).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    Ok(Some(target.to_string_lossy().into_owned()))
}

/* Dateien, auf die das Dokument verweist (Bilder, Logo, zeichnungen.pdf, .bib): nur einfache, relative Namen */
fn verwendete_dateien(tex: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut add = |n: &str, ext: &[&str]| {
        let n = n.trim();
        if n.is_empty() || n.contains("..") || n.contains(':') || n.starts_with('/') || n.starts_with('\\') || n.contains('#') { return; }
        let mut kandidaten = vec![n.to_string()];
        if Path::new(n).extension().is_none() { kandidaten.extend(ext.iter().map(|e| format!("{n}.{e}"))); }
        for k in kandidaten { if !out.contains(&k) { out.push(k); } }
    };
    for (befehl, ext) in [("\\includegraphics", &["png", "jpg", "jpeg", "pdf"][..]), ("\\addbibresource", &[][..]), ("\\bibliography", &["bib"][..])] {
        let mut rest = tex;
        while let Some(i) = rest.find(befehl) {
            rest = &rest[i + befehl.len()..];
            let mut s = rest.trim_start();
            if s.starts_with('*') { s = &s[1..]; }
            if s.starts_with('[') { match s.find(']') { Some(j) => s = s[j + 1..].trim_start(), None => continue } }
            if !s.starts_with('{') { continue; }
            let Some(j) = s.find('}') else { continue };
            for n in s[1..j].split(',') { add(n, ext); }
        }
    }
    out
}

/// Fehlende Dateien aus dem alten Ordner in den Ordner des Dokuments kopieren (nie etwas überschreiben)
fn dateien_mitnehmen(tex: &str, von: &Path, nach: &Path) -> Vec<String> {
    let mut kopiert = Vec::new();
    if von == nach { return kopiert; }
    for n in verwendete_dateien(tex) {
        let (q, z) = (von.join(&n), nach.join(&n));
        if z.exists() || !q.is_file() { continue; }
        if let Some(p) = z.parent() { let _ = std::fs::create_dir_all(p); }
        if std::fs::copy(&q, &z).is_ok() { kopiert.push(n); }
    }
    kopiert
}

/* Nach „Speichern unter“ in einen anderen Ordner: Bilder usw. mitnehmen (from = alter Pfad, None = noch nie gespeichert) */
#[tauri::command]
fn bring_files(from: Option<String>, to: String, content: String) -> Vec<String> {
    let nach = doc_dir(&Some(to));
    let mut kopiert = dateien_mitnehmen(&content, &doc_dir(&from), &nach);
    if from.is_some() { kopiert.extend(dateien_mitnehmen(&content, &doc_dir(&None), &nach)); }
    kopiert
}

/* Export mit „Speichern unter“-Dialog: Text, Bytes (Base64) oder Kopie einer vorhandenen Datei (z.B. das erstellte PDF) */
#[tauri::command]
async fn save_export(app: tauri::AppHandle, name: String, ext: String, label: String, text: Option<String>, data: Option<String>, from: Option<String>) -> Result<Option<String>, String> {
    use base64::Engine;
    let ext = ext.trim_start_matches('.').to_string();
    if ext.is_empty() || !ext.chars().all(|c| c.is_ascii_alphanumeric()) { return Err("Ungültige Dateiendung".into()); }
    let safe: String = name.chars().map(|c| if r#"<>:"/\|?*"#.contains(c) || c.is_control() { '_' } else { c }).collect();
    let Some(fp) = app.dialog().file().add_filter(&label, &[ext.as_str()]).set_file_name(format!("{}.{}", safe.trim(), ext)).blocking_save_file() else {
        return Ok(None);
    };
    let mut out = fp.into_path().map_err(|e| e.to_string())?;
    if out.extension().is_none() { out.set_extension(&ext); }
    if let Some(src) = from {
        std::fs::copy(&src, &out).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    } else if let Some(d) = data {
        let bytes = base64::engine::general_purpose::STANDARD.decode(d).map_err(|e| e.to_string())?;
        std::fs::write(&out, bytes).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    } else {
        std::fs::write(&out, text.unwrap_or_default()).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    }
    Ok(Some(out.to_string_lossy().into_owned()))
}

/* Seite der TexRay-Website im Browser öffnen (nur diese Adresse, z.B. Neuigkeiten, Datenschutz) */
#[tauri::command]
fn open_web(path: String) -> Result<(), String> {
    if !path.chars().all(|c| c.is_ascii_alphanumeric() || "-_./#".contains(c)) || path.contains("..") { return Err("Ungültige Adresse".into()); }
    let url = format!("https://texray.org/{}", path.trim_start_matches('/'));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", &url]).creation_flags(0x08000000).spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    { std::process::Command::new("xdg-open").arg(&url).spawn().map_err(|e| e.to_string())?; }
    Ok(())
}

fn compile_blocking(content: String, path: Option<String>, preview: bool, biber: Option<PathBuf>, search: Option<String>) -> Result<CompileResult, String> {
    // Vorschau: in eigenem Temp-Ordner, die Datei des Nutzers bleibt unberührt
    let doc_folder = doc_dir(&path);
    // Ordner mit Bildern, Logo usw.: bei Teildateien ohne eigenes Dokument der Ordner der Datei bzw. Hauptdatei
    let such_ordner = match (&path, &search) {
        (None, Some(s)) if !s.is_empty() => doc_dir(&Some(s.clone())),
        _ => doc_folder.clone(),
    };
    // Bilder, die vor dem ersten Speichern eingefügt wurden, liegen noch im Temp-Ordner → in den Dokumentordner holen
    if path.is_some() { let _ = dateien_mitnehmen(&content, &doc_dir(&None), &doc_folder); }
    // LaTeX darf nur im Sandkasten schreiben (siehe sandkasten.rs): Übersetzt wird in einem eigenen Arbeitsordner je
    // Dokument (Hilfsdateien eines anderen Dokuments stören sonst), das fertige PDF kopiert TexRay neben das Dokument.
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    path.as_deref().unwrap_or("unbenannt").hash(&mut h);
    let arbeit = format!("{}-{:016x}", if preview { "vorschau" } else { "pdf" }, h.finish());
    let dir = sandkasten::arbeitsordner(&arbeit, !preview)?;
    // Datei des Nutzers (bei der Vorschau bleibt sie unberührt)
    let original = if preview { None } else {
        Some(match path {
            Some(p) => PathBuf::from(p),
            None => {
                std::fs::create_dir_all(&doc_folder).map_err(|e| e.to_string())?;
                doc_folder.join("unbenannt.tex")
            }
        })
    };
    if let Some(o) = &original { std::fs::write(o, &content).map_err(|e| e.to_string())?; }
    let tex = dir.join(original.as_deref().and_then(Path::file_name).unwrap_or("vorschau.tex".as_ref()));
    std::fs::write(&tex, &content).map_err(|e| e.to_string())?;

    let Some(tectonic) = tectonic_path() else {
        return Ok(CompileResult { ok: false, pdf: None, pdf_path: None, log: "TECTONIC_MISSING".into(), pages: 0, page_starts: vec![] });
    };

    // schnell: nur Zwischenspeicher (kein Internet), ein einziger TeX-Durchlauf, Hilfsdateien behalten
    let run = |fast: bool| -> Result<sandkasten::Ausgabe, String> {
        // Bilder usw. weiterhin im Ordner des Dokuments suchen
        let mut args: Vec<OsString> = vec!["-Z".into(), format!("search-path={}", such_ordner.display()).into()];
        if fast { args.extend(["--only-cached", "--reruns", "0", "--keep-intermediates"].map(Into::into)); }
        args.extend([tex.clone().into(), "--outdir".into(), dir.clone().into(), "--synctex".into()]);
        // Biber (für biblatex) im PATH des Tectonic-Prozesses bereitstellen
        sandkasten::Auftrag { programm: tectonic.clone(), args, ordner: dir.clone(), pfad: biber.clone() }.ausfuehren()
    };
    // Vorschau (nur Seitenumbrüche): zuerst der schnelle Weg; klappt er nicht (z.B. Paket noch nicht
    // heruntergeladen), normal wiederholen
    let mut out = run(preview)?;
    if preview && !out.ok {
        // veraltete Hilfsdateien (z.B. Inhaltsverzeichnis einer älteren Fassung) können den Lauf scheitern lassen → weg damit
        if let Ok(rd) = std::fs::read_dir(&dir) {
            for e in rd.flatten() {
                let p = e.path();
                if matches!(p.extension().and_then(|x| x.to_str()), Some("aux" | "toc" | "lof" | "lot" | "out" | "nav" | "snm" | "bcf" | "run.xml")) {
                    let _ = std::fs::remove_file(p);
                }
            }
        }
        out = run(false)?;
    }

    let mut log = String::from_utf8_lossy(&out.stdout).into_owned();
    log.push_str(&String::from_utf8_lossy(&out.stderr));

    let ok = out.ok;
    let (pages, page_starts) = page_starts_from_synctex(&tex);
    let mut pdf_path = tex.with_extension("pdf");
    if let Some(o) = &original {
        // PDF und SyncTeX neben das Dokument legen
        let ziel = o.with_extension("pdf");
        if ok && pdf_path.is_file() {
            std::fs::copy(&pdf_path, &ziel).map_err(|e| format!("Das PDF konnte nicht gespeichert werden (ist es in einem anderen Programm geöffnet?): {e}"))?;
            let _ = std::fs::copy(tex.with_extension("synctex.gz"), o.with_extension("synctex.gz"));
        }
        pdf_path = ziel;
        sandkasten::aufraeumen(&arbeit);
    }
    let pdf = if pdf_path.is_file() && ok && !preview {
        let bytes = std::fs::read(&pdf_path).map_err(|e| e.to_string())?;
        Some(base64::engine::general_purpose::STANDARD.encode(bytes))
    } else {
        None
    };
    Ok(CompileResult {
        ok,
        pdf,
        pdf_path: Some(pdf_path.to_string_lossy().into_owned()),
        log,
        pages,
        page_starts,
    })
}

/* ------------------------------------------------------------------ */
/* Pakete vorbereiten: ein Mini-Dokument übersetzen, damit Tectonic alle */
/* nötigen Dateien herunterlädt. Fortschritt kommt als Ereignis          */
/* «pkg-progress» { id, line } live ans Fenster.                         */
/* ------------------------------------------------------------------ */
#[derive(Serialize)]
struct PrepResult {
    ok: bool,
    secs: f32,
    downloads: u32,
    error: Option<String>,
    log: String,
}
#[derive(Serialize, Clone)]
struct PrepLine {
    id: String,
    line: String,
}
static PREP_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn prepare_blocking(app: tauri::AppHandle, id: String, tex: String) -> Result<PrepResult, String> {
    use std::io::{BufRead, BufReader};
    let _guard = PREP_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let safe: String = id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(40).collect();
    let arbeit = format!("paket-{safe}");
    let dir = sandkasten::arbeitsordner(&arbeit, true)?;
    let file = dir.join("paket.tex");
    std::fs::write(&file, &tex).map_err(|e| e.to_string())?;
    let Some(tectonic) = tectonic_path() else { return Err("TECTONIC_MISSING".into()) };
    let start = std::time::Instant::now();
    let mut child = sandkasten::Auftrag { programm: tectonic, args: vec![file.into(), "--outdir".into(), dir.clone().into()], ordner: dir, pfad: None }.starten()?;
    // stdout und stderr gleichzeitig lesen und jede Zeile sofort melden
    let mut readers = Vec::new();
    for pipe in [child.stdout.take(), child.stderr.take()].into_iter().flatten() {
        let app = app.clone();
        let id = id.clone();
        readers.push(std::thread::spawn(move || {
            let mut all = String::new();
            for line in BufReader::new(pipe).lines().map_while(Result::ok) {
                let _ = app.emit("pkg-progress", PrepLine { id: id.clone(), line: line.clone() });
                all.push_str(&line);
                all.push('\n');
            }
            all
        }));
    }
    let ok = child.warten()?;
    let log: String = readers.into_iter().filter_map(|h| h.join().ok()).collect::<Vec<_>>().join("");
    let downloads = log.lines().filter(|l| l.contains("downloading")).count() as u32;
    let error = if ok { None } else {
        log.lines().find(|l| l.starts_with('!')).or_else(|| log.lines().find(|l| l.contains("error:"))).map(|l| l.trim().to_string())
            .or_else(|| Some("Unbekannter Fehler".into()))
    };
    sandkasten::aufraeumen(&arbeit);
    // nur das Ende des Protokolls zurückgeben
    let tail: String = { let v: Vec<&str> = log.lines().collect(); v[v.len().saturating_sub(60)..].join("\n") };
    Ok(PrepResult { ok, secs: start.elapsed().as_secs_f32(), downloads, error, log: tail })
}

#[tauri::command]
async fn prepare_packages(app: tauri::AppHandle, id: String, tex: String) -> Result<PrepResult, String> {
    if tex.len() > 20_000 { return Err("zu lang".into()); }
    tauri::async_runtime::spawn_blocking(move || prepare_blocking(app, id, tex)).await.map_err(|e| e.to_string())?
}

/// Kleines Stück LaTeX (z.B. eine chemfig-Strukturformel) für die Schreibansicht zeichnen.
/// Ergebnis: PDF als Base64. Gleiche Eingabe → Ergebnis aus dem Zwischenspeicher.
static SNIPPET_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn snippet_blocking(content: String) -> Result<String, String> {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    content.hash(&mut h);
    let name = format!("s{:016x}", h.finish());
    let dir = std::env::temp_dir().join("texray-snippets");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let pdf = dir.join(format!("{name}.pdf"));
    let enc = |p: &Path| std::fs::read(p).map(|b| base64::engine::general_purpose::STANDARD.encode(b)).map_err(|e| e.to_string());
    if pdf.is_file() { return enc(&pdf); }
    let _guard = SNIPPET_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if pdf.is_file() { return enc(&pdf); }
    let Some(tectonic) = tectonic_path() else { return Err("TECTONIC_MISSING".into()) };
    let arbeit = sandkasten::arbeitsordner(&name, true)?;
    let tex = arbeit.join("stueck.tex");
    std::fs::write(&tex, &content).map_err(|e| e.to_string())?;
    let out = sandkasten::Auftrag { programm: tectonic, args: vec![tex.clone().into(), "--outdir".into(), arbeit.clone().into()], ordner: arbeit, pfad: None }.ausfuehren()?;
    let fertig = out.ok && std::fs::copy(tex.with_extension("pdf"), &pdf).is_ok();
    sandkasten::aufraeumen(&name);
    if fertig { return enc(&pdf); }
    let mut log = String::from_utf8_lossy(&out.stdout).into_owned();
    log.push_str(&String::from_utf8_lossy(&out.stderr));
    // die erste Fehlermeldung reicht
    let first = log.lines().find(|l| l.starts_with('!') || l.contains("error:")).unwrap_or("Fehler beim Zeichnen").trim().to_string();
    Err(first)
}

#[tauri::command]
async fn render_snippet(content: String) -> Result<String, String> {
    if content.len() > 20_000 { return Err("zu lang".into()); }
    tauri::async_runtime::spawn_blocking(move || snippet_blocking(content)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
async fn compile(app: tauri::AppHandle, content: String, path: Option<String>, preview: Option<bool>, search: Option<String>) -> Result<CompileResult, String> {
    let preview = preview.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        let biber = if content.contains("{biblatex}") { export::biber_ready(&app) } else { None };
        compile_blocking(content, path, preview, biber, search)
    })
        .await
        .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
struct PickedImage {
    name: String,
}

/// Ordner des Dokuments (oder der Temp-Ordner für ungespeicherte Dokumente)
fn doc_dir(path: &Option<String>) -> PathBuf {
    match path {
        Some(p) => PathBuf::from(p).parent().map(Path::to_path_buf).unwrap_or_else(std::env::temp_dir),
        None => std::env::temp_dir().join("texray"),
    }
}

#[tauri::command]
async fn pick_image(app: tauri::AppHandle, path: Option<String>) -> Result<Option<PickedImage>, String> {
    let Some(fp) = app
        .dialog()
        .file()
        .add_filter("PNG / JPG / PDF", &["png", "jpg", "jpeg", "pdf"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let src = fp.into_path().map_err(|e| e.to_string())?;
    copy_image(&src, &doc_dir(&path)).map(Some)
}

/// Bild in den Dokumentordner übernehmen (Leerzeichen im Namen ersetzen, gleiche Datei nicht doppelt kopieren)
fn copy_image(src: &Path, dir: &Path) -> Result<PickedImage, String> {
    let orig = src.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "bild.png".into());
    let clean: String = orig.chars().map(|c| if c.is_whitespace() { '_' } else { c }).collect();
    if src.parent() == Some(dir) && clean == orig {
        return Ok(PickedImage { name: clean });
    }
    let bytes = std::fs::read(src).map_err(|e| format!("Bild konnte nicht gelesen werden: {e}"))?;
    store_image(&bytes, &orig, dir)
}

fn store_image(bytes: &[u8], orig: &str, dir: &Path) -> Result<PickedImage, String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    // nur der Dateiname zählt (keine Pfade), Leerzeichen machen in LaTeX Ärger
    let base = Path::new(orig).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "bild.png".into());
    let clean: String = base.chars().map(|c| if c.is_whitespace() || matches!(c, '%' | '#' | '{' | '}' | '\\' | '$' | '&' | '~' | '^') { '_' } else { c }).collect();
    let stem = Path::new(&clean).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "bild".into());
    let ext = Path::new(&clean).extension().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default();
    if !matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "pdf") {
        return Err("Nur Bilder (PNG, JPG oder PDF) können eingefügt werden".into());
    }
    let mut name = format!("{stem}.{ext}");
    let mut n = 2;
    while dir.join(&name).exists() {
        if std::fs::read(dir.join(&name)).ok().as_deref() == Some(bytes) {
            return Ok(PickedImage { name });
        }
        name = format!("{stem}-{n}.{ext}");
        n += 1;
    }
    std::fs::write(dir.join(&name), bytes).map_err(|e| format!("Bild konnte nicht gespeichert werden: {e}"))?;
    Ok(PickedImage { name })
}

/// Bild, das aus dem Explorer (oder einem anderen Programm) ins Fenster gezogen wurde, speichern
#[tauri::command]
async fn import_image(name: String, data: String, path: Option<String>) -> Result<PickedImage, String> {
    use base64::Engine;
    if data.len() > 60 * 1024 * 1024 {
        return Err("Das Bild ist zu gross (höchstens 40 MB)".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(data.as_bytes()).map_err(|e| e.to_string())?;
    store_image(&bytes, &name, &doc_dir(&path))
}

/// Zeichnungen (Stift-Werkzeug): alle Zeichnungen eines Dokuments liegen in einer einzigen Datei
/// `zeichnungen.pdf` im Ordner des Dokuments. Sie wird bei jeder Änderung ganz neu geschrieben.
#[tauri::command]
async fn save_drawings(path: Option<String>, data: String) -> Result<String, String> {
    use base64::Engine;
    if data.len() > 120 * 1024 * 1024 {
        return Err("Die Zeichnungen sind zu gross".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(data.as_bytes()).map_err(|e| e.to_string())?;
    if !bytes.starts_with(b"%PDF-") {
        return Err("Ungültige Zeichnungsdatei".into());
    }
    let dir = doc_dir(&path);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    // erst in eine Hilfsdatei schreiben, dann umbenennen: bricht das Schreiben ab, bleibt die alte Datei ganz
    let tmp = dir.join("zeichnungen.pdf.tmp");
    std::fs::write(&tmp, &bytes).map_err(|e| format!("Zeichnungen konnten nicht gespeichert werden: {e}"))?;
    std::fs::rename(&tmp, dir.join("zeichnungen.pdf")).map_err(|e| format!("Zeichnungen konnten nicht gespeichert werden: {e}"))?;
    Ok("zeichnungen.pdf".into())
}

/// SyncTeX rückwärts: Zeile der Hauptdatei, die auf Seite `page` (ab 1) am nächsten bei (x, y) steht.
/// x und y in PostScript-Punkten (bp) ab der linken oberen Ecke der Seite.
#[tauri::command]
fn synctex_line(pdf_path: String, page: u32, x: f64, y: f64) -> Option<u32> {
    use std::io::Read;
    let pdf = PathBuf::from(&pdf_path);
    let gz = pdf.with_extension("synctex.gz");
    let file = std::fs::File::open(&gz).ok()?;
    let mut text = String::new();
    flate2::read::GzDecoder::new(file).read_to_string(&mut text).ok()?;
    let tex_name = pdf.with_extension("tex").file_name()?.to_string_lossy().to_lowercase();
    let mut main_tags: Vec<String> = vec![];
    let (mut unit, mut cur, mut best) = (1.0f64, 0u32, None::<(f64, u32)>);
    for line in text.lines() {
        if let Some(rest) = line.strip_prefix("Input:") {
            if let Some((tag, p)) = rest.split_once(':') {
                if p.replace('\\', "/").to_lowercase().ends_with(&tex_name) {
                    main_tags.push(tag.to_string());
                }
            }
            continue;
        }
        if let Some(u) = line.strip_prefix("Unit:") {
            unit = u.trim().parse().unwrap_or(1.0);
            continue;
        }
        if let Some(n) = line.strip_prefix('{') {
            cur = n.trim().parse().unwrap_or(0);
            continue;
        }
        if cur != page {
            continue;
        }
        let first = line.as_bytes().first().copied().unwrap_or(b' ');
        if !matches!(first, b'x' | b'k' | b'g' | b'$' | b'h' | b'v') {
            continue;
        }
        let mut parts = line[1..].split(':');
        let (Some(head), Some(pos)) = (parts.next(), parts.next()) else { continue };
        let mut it = head.split(',');
        let (Some(tag), Some(ln)) = (it.next(), it.next()) else { continue };
        if !main_tags.iter().any(|t| t == tag) {
            continue;
        }
        let Some((hs, vs)) = pos.split_once(',') else { continue };
        let (Ok(h), Ok(v), Ok(n)) = (hs.parse::<f64>(), vs.parse::<f64>(), ln.parse::<u32>()) else { continue };
        if n == 0 {
            continue;
        }
        // SyncTeX-Einheiten (sp × Unit) → bp
        let (px, py) = (h * unit / 65781.76, v * unit / 65781.76);
        // Zeilen (senkrecht) zählen mehr als die waagrechte Lage
        let d = (py - y).abs() * 4.0 + (px - x).abs();
        if best.map_or(true, |b| d < b.0) {
            best = Some((d, n));
        }
    }
    best.map(|b| b.1)
}

/// Bilder im Ordner des Dokuments, deren Name mit `prefix` beginnt (z.B. gespeicherte Unterschriften), neueste zuerst
#[tauri::command]
fn list_images(path: Option<String>, prefix: String) -> Result<Vec<String>, String> {
    let dir = doc_dir(&path);
    let Ok(rd) = std::fs::read_dir(&dir) else { return Ok(vec![]) };
    let mut out: Vec<(std::time::SystemTime, String)> = rd
        .filter_map(|e| e.ok())
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            let low = name.to_lowercase();
            if !low.starts_with(&prefix.to_lowercase()) || !(low.ends_with(".png") || low.ends_with(".jpg") || low.ends_with(".jpeg") || low.ends_with(".pdf")) {
                return None;
            }
            let t = e.metadata().and_then(|m| m.modified()).unwrap_or(std::time::UNIX_EPOCH);
            e.file_type().ok().filter(|f| f.is_file()).map(|_| (t, name))
        })
        .collect();
    out.sort_by(|a, b| b.0.cmp(&a.0));
    Ok(out.into_iter().take(24).map(|x| x.1).collect())
}

#[tauri::command]
fn read_image(path: Option<String>, name: String) -> Result<String, String> {
    let dir = doc_dir(&path);
    let mut file = dir.join(&name);
    if file.extension().is_none() {
        for ext in ["png", "jpg", "jpeg", "pdf"] {
            let c = dir.join(format!("{name}.{ext}"));
            if c.is_file() {
                file = c;
                break;
            }
        }
    }
    if !file.is_file() {
        return Err("Bild nicht gefunden".into());
    }
    // Nur Bilder im Ordner des Dokuments (oder darunter) – kein Zugriff per ../ oder absolutem Pfad
    let base = dunce::canonicalize(&dir).map_err(|_| "Bild nicht gefunden".to_string())?;
    let file = dunce::canonicalize(&file).map_err(|_| "Bild nicht gefunden".to_string())?;
    if !file.starts_with(&base) {
        return Err("Bilder müssen im Ordner des Dokuments liegen".into());
    }
    let ext = file.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "pdf" => "application/pdf", // wird im Editor mit pdf.js gezeichnet
        _ => return Err("Unbekanntes Bildformat".into()),
    };
    let bytes = std::fs::read(&file).map_err(|e| e.to_string())?;
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

/// Dateitypen, die beim Öffnen Code ausführen würden – diese werden nur im Explorer gezeigt
const RUNNABLE: [&str; 22] = [
    "exe", "com", "bat", "cmd", "scr", "pif", "msi", "msp", "ps1", "psm1", "vbs", "vbe", "js", "jse",
    "wsf", "wsh", "hta", "cpl", "lnk", "url", "jar", "reg",
];

#[tauri::command]
fn open_external(path: String) -> Result<(), String> {
    // Nur echte Dateien/Ordner – keine Adressen oder Protokolle (z.B. "ms-settings:")
    let p = dunce::canonicalize(&path).map_err(|_| "Datei nicht gefunden".to_string())?;
    let runnable = p.is_file()
        && p.extension().is_some_and(|e| RUNNABLE.contains(&e.to_string_lossy().to_lowercase().as_str()));
    #[cfg(windows)]
    {
        // Direkt über die Windows-Shell öffnen, ohne cmd.exe: Zeichen wie & oder ^ im Namen
        // können so nicht als Befehl ausgeführt werden.
        if runnable {
            // Pfade dürfen unter Windows kein " enthalten – Anführungszeichen sind daher sicher
            shell_open("explorer.exe", Some(&format!("/select,\"{}\"", p.display())))
        } else {
            shell_open(&p.to_string_lossy(), None)
        }
    }
    #[cfg(not(windows))]
    {
        if runnable {
            return Err("Programme werden aus Sicherheitsgründen nicht gestartet".into());
        }
        #[cfg(target_os = "macos")]
        let r = Command::new("open").arg(&p).spawn();
        #[cfg(not(target_os = "macos"))]
        let r = Command::new("xdg-open").arg(&p).spawn();
        r.map(|_| ()).map_err(|e| e.to_string())
    }
}

#[cfg(windows)]
fn shell_open(file: &str, params: Option<&str>) -> Result<(), String> {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    let verb = wide("open");
    let f = wide(file);
    let pa = params.map(wide);
    let r = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            f.as_ptr(),
            pa.as_ref().map_or(std::ptr::null(), |v| v.as_ptr()),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    // Rückgabewerte bis 32 sind Fehlercodes
    if r as usize > 32 { Ok(()) } else { Err(format!("Datei konnte nicht geöffnet werden (Fehler {})", r as usize)) }
}

/* ------------------------------------------------------------------ */
/* Updates                                                             */
/* ------------------------------------------------------------------ */
#[derive(Serialize)]
struct UpdateInfo {
    version: String,
    current: String,
    notes: Option<String>,
    /// Versionshinweise je Sprache aus latest.json, z.B. {"de": "...", "en": "..."}
    notes_i18n: Option<serde_json::Value>,
}

fn updater_error(e: tauri_plugin_updater::Error) -> String {
    match e {
        tauri_plugin_updater::Error::EmptyEndpoints => "NOT_CONFIGURED".into(),
        other => {
            // Die eigentliche Ursache (DNS, Verbindung, Zertifikat …) steckt in der Fehlerkette,
            // die oberste Meldung sagt nur «error sending request».
            let mut s = other.to_string();
            let mut src = std::error::Error::source(&other);
            while let Some(e) = src {
                let t = e.to_string();
                if !t.is_empty() && !s.contains(&t) {
                    s.push_str(" – ");
                    s.push_str(&t);
                }
                src = e.source();
            }
            s
        }
    }
}

/// Update-Prüfung mit einem zweiten Anlauf: Die erste Verbindung scheitert manchmal ohne erkennbaren Grund.
async fn check_retry(updater: &tauri_plugin_updater::Updater) -> Result<Option<tauri_plugin_updater::Update>, String> {
    match updater.check().await {
        Ok(u) => Ok(u),
        Err(tauri_plugin_updater::Error::EmptyEndpoints) => Err("NOT_CONFIGURED".into()),
        Err(_) => updater.check().await.map_err(updater_error),
    }
}

/// Im Installer gewählte Sprache (schreibt installer-hooks.nsh als Windows-Sprachcode neben die App)
#[tauri::command]
fn installer_language() -> Option<String> {
    let exe = std::env::current_exe().ok()?;
    let code = std::fs::read_to_string(exe.parent()?.join("sprache.txt")).ok()?;
    // Windows-Sprachkennung (LCID): die unteren 10 Bit sind die Hauptsprache
    let lcid: u32 = code.trim().parse().ok()?;
    let l = match lcid & 0x3ff {
        0x07 => "de", 0x04 => "zh", 0x39 => "hi", 0x0a => "es", 0x0c => "fr", 0x01 => "ar",
        0x16 => "pt", 0x19 => "ru", 0x10 => "it", 0x11 => "ja", 0x12 => "ko",
        _ => "en",
    };
    Some(l.into())
}

#[tauri::command]
fn app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
}

/// Updater, der dem Server die eigene App-Version mitteilt (für die Unterscheidung Update/Neuinstallation im Server-Protokoll)
/// pre = true: Vorabversion suchen (latest-pre.json). Wird nie von selbst angeboten, nur auf Knopfdruck.
fn texray_updater(app: &tauri::AppHandle, install: Option<String>, pre: bool) -> Result<tauri_plugin_updater::Updater, String> {
    let mut b = app.updater_builder()
        .header("X-TexRay-Version", app.package_info().version.to_string())
        .map_err(updater_error)?;
    if pre {
        let url = tauri::Url::parse("https://texray.org/latest-pre.json").map_err(|e| e.to_string())?;
        b = b.endpoints(vec![url]).map_err(updater_error)?;
    }
    // Installations-Kennung (vom Server vergeben), nur wenn sie harmlos aussieht
    if let Some(id) = install.filter(|i| !i.is_empty() && i.len() <= 40 && i.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')) {
        b = b.header("X-TexRay-Install", id).map_err(updater_error)?;
    }
    b.build().map_err(updater_error)
}

#[tauri::command]
async fn check_update(app: tauri::AppHandle, install: Option<String>, pre: Option<bool>) -> Result<Option<UpdateInfo>, String> {
    let updater = texray_updater(&app, install, pre.unwrap_or(false))?;
    let update = check_retry(&updater).await?;
    Ok(update.map(|u| UpdateInfo { version: u.version.clone(), current: u.current_version.clone(), notes: u.body.clone(), notes_i18n: u.raw_json.get("notes_i18n").cloned() }))
}

/// Versionshinweise zur gerade installierten Version (für „Was ist neu“ nach einem Update)
#[tauri::command]
async fn current_release_notes(app: tauri::AppHandle) -> Result<Option<UpdateInfo>, String> {
    let updater = app
        .updater_builder()
        .header("X-TexRay-Version", app.package_info().version.to_string())
        .map_err(updater_error)?
        .version_comparator(|current, remote| remote.version == current)
        .build()
        .map_err(updater_error)?;
    let update = updater.check().await.map_err(updater_error)?;
    Ok(update.map(|u| UpdateInfo { version: u.version.clone(), current: u.current_version.clone(), notes: u.body.clone(), notes_i18n: u.raw_json.get("notes_i18n").cloned() }))
}

#[tauri::command]
async fn install_update(app: tauri::AppHandle, install: Option<String>, pre: Option<bool>) -> Result<(), String> {
    let updater = texray_updater(&app, install, pre.unwrap_or(false))?;
    let Some(update) = check_retry(&updater).await? else {
        return Err("Kein Update gefunden".into());
    };
    let mut done: u64 = 0;
    let progress = app.clone();
    update
        .download_and_install(
            move |chunk, total| {
                done += chunk as u64;
                let _ = progress.emit("update-progress", (done, total));
            },
            || {},
        )
        .await
        .map_err(updater_error)?;
    // Unter Windows beendet sich die App schon beim Start des Installers; sonst neu starten
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Grösse, Position und «maximiert» des Fensters merken und beim nächsten Start wiederherstellen
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .build(),
        )
        .setup(|app| {
            // Ist das Fenster grösser als der freie Bildschirmbereich (z. B. kleiner Laptop-Bildschirm),
            // würde der untere Teil hinter der Taskleiste verschwinden – dann maximieren.
            use tauri::Manager;
            // Biber (falls eingerichtet) schon jetzt im Hintergrund starten: Er entpackt sich nach einem Update oder
            // nach dem Leeren des Temp-Ordners neu, und sonst würde das erste PDF darauf warten.
            let h = app.handle().clone();
            std::thread::spawn(move || export::biber_ready(&h));
            // Wörterbücher der eigenen Rechtschreibprüfung (Ressourcen, eigene Lizenzen) im Hintergrund laden
            if let Ok(r) = app.path().resource_dir() {
                rechtschreibung::starten(r.join("woerterbuecher"));
            }
            if let Some(w) = app.get_webview_window("main") {
                if let (Ok(Some(m)), Ok(size)) = (w.current_monitor(), w.outer_size()) {
                    let area = m.work_area();
                    if size.height > area.size.height || size.width > area.size.width {
                        let _ = w.maximize();
                    }
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![open_file, read_path, save_file, bring_files, save_export, open_web, compile, open_external, pick_image, import_image, read_image, list_images, app_version, check_update, install_update, installer_language, save_drawings, synctex_line, current_release_notes, render_snippet, prepare_packages,
            projects::projects_root, projects::list_projects, projects::create_project, projects::project_of, projects::project_tree,
            projects::create_entry, projects::rename_entry, projects::move_entry, projects::delete_entry, projects::delete_project,
            projects::set_main, projects::import_files, projects::read_project_files, projects::search_projects, projects::write_shared_file, projects::write_project_file, projects::preview_file, projects::project_keys, projects::project_texts,
            export::pandoc_available, export::install_pandoc, export::export_docx,
            export::biber_available, export::install_biber,
            rechtschreibung::rs_pruefe, rechtschreibung::rs_vorschlaege, rechtschreibung::rs_bereit])
        .run(tauri::generate_context!())
        .expect("TexRay konnte nicht gestartet werden");
}

#[cfg(test)]
mod tests {
    #[test]
    fn synctex_seiten() {
        let Ok(p) = std::env::var("SYNCTEX_TEST") else { return };
        let (pages, starts) = super::page_starts_from_synctex(std::path::Path::new(&p));
        println!("pages={pages} starts={starts:?}");
        assert!(pages >= 1);
    }
}

#[cfg(test)]
mod tests_uebersetzen {
    use super::*;
    /// Ganzer Weg wie in der App: Bilder und Teildateien aus dem Dokumentordner, PDF landet neben dem Dokument
    #[test]
    fn pdf_landet_neben_dem_dokument() {
        let o = std::env::temp_dir().join("texray-test ü");
        let _ = std::fs::remove_dir_all(&o);
        std::fs::create_dir_all(o.join("dok/kap")).unwrap();
        std::fs::write(o.join("dok/kap/eins.tex"), "Teil eins.").unwrap();
        std::fs::write(o.join("neben.tex"), "Daneben.").unwrap();
        let p = o.join("dok/Mein Text.tex");
        let t = r"\documentclass{article}\begin{document}\tableofcontents\section{A}\input{kap/eins}\input{../neben}\newpage Seite zwei\end{document}";
        for (name, vorschau) in [("Vorschau", true), ("PDF", false)] {
            let r = compile_blocking(t.into(), Some(p.to_string_lossy().into_owned()), vorschau, None, None).unwrap();
            println!("{name}: ok={} seiten={} {}", r.ok, r.pages, r.log);
            assert!(r.ok && r.pages == 2);
            assert_eq!(p.with_extension("pdf").is_file(), !vorschau);
        }
        let mut da: Vec<_> = std::fs::read_dir(o.join("dok")).unwrap().flatten().map(|e| e.file_name().into_string().unwrap()).collect();
        da.sort();
        assert_eq!(da, ["Mein Text.pdf", "Mein Text.synctex.gz", "Mein Text.tex", "kap"]);
        assert_eq!(synctex_line(p.with_extension("pdf").to_string_lossy().into_owned(), 2, 100.0, 100.0), Some(1));
        assert!(!snippet_blocking(t.replace("\\input{kap/eins}\\input{../neben}", "")).unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&o);
    }

    /// Echtes Dokument: TEXRAY_DOK=<Pfad zur .tex-Datei> (übersetzt eine Kopie des Textes als Vorschau)
    #[test]
    fn echtes_dokument() {
        let Ok(p) = std::env::var("TEXRAY_DOK") else { return };
        let t = std::fs::read_to_string(&p).unwrap();
        let biber = std::env::var_os("TEXRAY_BIBER").map(PathBuf::from);
        if let Some(b) = &biber {
            let a = sandkasten::Auftrag { programm: b.join("biber.exe"), args: vec!["--version".into()], ordner: sandkasten::basis().unwrap(), pfad: None }.ausfuehren().unwrap();
            println!("{}", String::from_utf8_lossy(&a.stdout));
            assert!(a.ok);
        }
        for _ in 0..2 {
            let s = std::time::Instant::now();
            let r = compile_blocking(t.clone(), Some(p.clone()), true, biber.clone(), None).unwrap();
            println!("ok={} seiten={} {:.1}s\n{}", r.ok, r.pages, s.elapsed().as_secs_f32(), r.log);
            assert!(r.ok);
        }
    }
}

#[cfg(test)]
mod tests_mitnehmen {
    use super::*;
    #[test]
    fn findet_bilder_logo_bib() {
        let t = r"\fancyhead[C]{\includegraphics[height=1.5cm]{Screenshot_1.png}} \includegraphics*[page=#1]{zeichnungen.pdf} \includegraphics{bild} \includegraphics{../geheim.png} \includegraphics{C:/x.png} \addbibresource{quellen.bib} \bibliography{a,b}";
        let v = verwendete_dateien(t);
        for n in ["Screenshot_1.png", "zeichnungen.pdf", "bild", "bild.png", "quellen.bib", "a.bib", "b.bib"] { assert!(v.contains(&n.to_string()), "{n} fehlt in {v:?}"); }
        assert!(!v.iter().any(|n| n.contains("geheim") || n.contains("C:")));
    }
}
