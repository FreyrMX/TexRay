//! Projektordner (Dokumente\TexRay): Projekte und Dateien verwalten.
//! Alle Änderungen (anlegen, umbenennen, verschieben, löschen) sind nur innerhalb dieses Ordners erlaubt.

use serde::{Deserialize, Serialize};
use std::path::{Component, Path, PathBuf};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

const SETTINGS: &str = ".texray.json";

/// Dokumente\TexRay (wird bei Bedarf angelegt)
pub fn root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .document_dir()
        .or_else(|_| app.path().home_dir())
        .map_err(|e| e.to_string())?;
    let r = base.join("TexRay");
    std::fs::create_dir_all(&r).map_err(|e| format!("Projektordner konnte nicht angelegt werden: {e}"))?;
    Ok(r)
}

/// Pfad muss im Projektordner liegen (und darf nicht der Projektordner selbst sein)
fn inside(app: &tauri::AppHandle, p: &Path) -> Result<PathBuf, String> {
    let r = dunce::canonicalize(root(app)?).map_err(|e| e.to_string())?;
    // Bei noch nicht existierenden Pfaden den Elternordner prüfen
    let (base, rest) = if p.exists() { (p.to_path_buf(), None) } else { (p.parent().unwrap_or(p).to_path_buf(), p.file_name().map(|s| s.to_os_string())) };
    let mut c = dunce::canonicalize(&base).map_err(|_| "Pfad nicht gefunden".to_string())?;
    if let Some(n) = rest { c.push(n); }
    if !c.starts_with(&r) || c == r {
        return Err("Nur innerhalb des TexRay-Projektordners erlaubt".into());
    }
    Ok(c)
}

/// Datei-/Ordnername prüfen: keine Pfadteile, keine unter Windows verbotenen Zeichen
pub fn clean_name(name: &str) -> Result<String, String> {
    let n: String = name.trim().chars().filter(|c| !c.is_control()).collect();
    let n = n.trim_end_matches(['.', ' ']).to_string();
    if n.is_empty() || n == "." || n == ".." {
        return Err("Ungültiger Name".into());
    }
    if n.chars().any(|c| matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|')) {
        return Err("Der Name darf keines dieser Zeichen enthalten: \\ / : * ? \" < > |".into());
    }
    let stem = n.split('.').next().unwrap_or("").to_ascii_uppercase();
    if ["CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "LPT1", "LPT2"].contains(&stem.as_str()) {
        return Err("Dieser Name ist unter Windows reserviert".into());
    }
    if n.chars().count() > 80 {
        return Err("Name zu lang (höchstens 80 Zeichen)".into());
    }
    Ok(n)
}

/// Freien Namen finden: „Name“, „Name (2)“, … bzw. „datei.tex“, „datei-2.tex“, …
fn free_path(dir: &Path, name: &str, is_dir: bool) -> PathBuf {
    let p = dir.join(name);
    if !p.exists() {
        return p;
    }
    let (stem, ext) = match (is_dir, name.rfind('.')) {
        (false, Some(i)) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    for n in 2.. {
        let cand = if is_dir { dir.join(format!("{stem} ({n})")) } else { dir.join(format!("{stem}-{n}{ext}")) };
        if !cand.exists() {
            return cand;
        }
    }
    unreachable!()
}

#[derive(Serialize, Deserialize, Default)]
struct Settings {
    #[serde(default)]
    main: Option<String>,
}

fn read_settings(dir: &Path) -> Settings {
    std::fs::read_to_string(dir.join(SETTINGS)).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

/// Hauptdatei eines Projekts: Einstellung, sonst main.tex, sonst erste .tex mit \documentclass
fn main_file(dir: &Path) -> Option<PathBuf> {
    if let Some(m) = read_settings(dir).main {
        let p = dir.join(m);
        if p.is_file() {
            return Some(p);
        }
    }
    let m = dir.join("main.tex");
    if m.is_file() {
        return Some(m);
    }
    let mut texs: Vec<PathBuf> = std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|e| e == "tex")).collect();
    texs.sort();
    texs.iter().find(|p| std::fs::read_to_string(p).is_ok_and(|s| s.contains("\\documentclass"))).cloned().or_else(|| texs.first().cloned())
}

#[derive(Serialize)]
pub struct ProjectInfo {
    name: String,
    path: String,
    main: Option<String>,
    modified: u64,
}

fn info(dir: &Path) -> ProjectInfo {
    let modified = std::fs::metadata(dir).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
    ProjectInfo {
        name: dir.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default(),
        path: dir.to_string_lossy().into_owned(),
        main: main_file(dir).map(|p| p.to_string_lossy().into_owned()),
        modified,
    }
}

#[tauri::command]
pub fn projects_root(app: tauri::AppHandle) -> Result<String, String> {
    Ok(root(&app)?.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn list_projects(app: tauri::AppHandle) -> Result<Vec<ProjectInfo>, String> {
    let r = root(&app)?;
    let mut v: Vec<ProjectInfo> = std::fs::read_dir(&r)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter(|e| e.path().is_dir() && !e.file_name().to_string_lossy().starts_with('.'))
        .map(|e| info(&e.path()))
        .collect();
    v.sort_by(|a, b| b.modified.cmp(&a.modified));
    Ok(v)
}

/// Neues Projekt mit Hauptdatei main.tex
#[tauri::command]
pub fn create_project(app: tauri::AppHandle, name: String, content: String, bib: Option<String>) -> Result<ProjectInfo, String> {
    let r = root(&app)?;
    let dir = free_path(&r, &clean_name(&name)?, true);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::write(dir.join("main.tex"), content).map_err(|e| e.to_string())?;
    // Leere Literaturdatei – wird bei \printbibliography automatisch eingebunden
    let bib = bib.unwrap_or_else(|| "% Literatur für dieses Projekt (BibTeX-Format, z.B. aus Zotero oder Google Scholar kopieren)\n\n".into());
    std::fs::write(dir.join("references.bib"), bib).map_err(|e| e.to_string())?;
    Ok(info(&dir))
}

/// Projekt zu einer Datei finden (oberster Ordner unterhalb von Dokumente\TexRay)
#[tauri::command]
pub fn project_of(app: tauri::AppHandle, path: String) -> Result<Option<ProjectInfo>, String> {
    let r = dunce::canonicalize(root(&app)?).map_err(|e| e.to_string())?;
    let Ok(p) = dunce::canonicalize(&path) else { return Ok(None) };
    let Ok(rel) = p.strip_prefix(&r) else { return Ok(None) };
    let Some(Component::Normal(first)) = rel.components().next() else { return Ok(None) };
    let dir = r.join(first);
    Ok(if dir.is_dir() { Some(info(&dir)) } else { None })
}

#[derive(Serialize)]
pub struct Entry {
    name: String,
    path: String,
    dir: bool,
    children: Vec<Entry>,
}

/// Hilfsdateien von LaTeX und die erzeugte PDF der Hauptdatei ausblenden
fn hidden(name: &str, main_stem: &str) -> bool {
    let l = name.to_lowercase();
    name.starts_with('.')
        || [".aux", ".log", ".synctex.gz", ".out", ".toc", ".fls", ".fdb_latexmk", ".bbl", ".blg", ".lof", ".lot", ".xdv"].iter().any(|e| l.ends_with(e))
        || (!main_stem.is_empty() && l == format!("{main_stem}.pdf"))
}

fn walk(dir: &Path, main_stem: &str, depth: u32) -> Vec<Entry> {
    let Ok(rd) = std::fs::read_dir(dir) else { return vec![] };
    let mut v: Vec<Entry> = rd
        .flatten()
        .filter(|e| !hidden(&e.file_name().to_string_lossy(), main_stem))
        .map(|e| {
            let p = e.path();
            let is_dir = p.is_dir();
            Entry {
                name: e.file_name().to_string_lossy().into_owned(),
                path: p.to_string_lossy().into_owned(),
                dir: is_dir,
                children: if is_dir && depth < 8 { walk(&p, "", depth + 1) } else { vec![] },
            }
        })
        .collect();
    v.sort_by(|a, b| b.dir.cmp(&a.dir).then(a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    v
}

#[tauri::command]
pub fn project_tree(app: tauri::AppHandle, project: String) -> Result<Vec<Entry>, String> {
    let dir = inside(&app, Path::new(&project))?;
    let stem = main_file(&dir).and_then(|m| m.file_stem().map(|s| s.to_string_lossy().to_lowercase())).unwrap_or_default();
    Ok(walk(&dir, &stem, 0))
}

#[tauri::command]
pub fn create_entry(app: tauri::AppHandle, parent: String, name: String, dir: bool) -> Result<String, String> {
    let parent = inside(&app, Path::new(&parent))?;
    if !parent.is_dir() {
        return Err("Ordner nicht gefunden".into());
    }
    let mut name = clean_name(&name)?;
    if !dir && !name.contains('.') {
        name.push_str(".tex");
    }
    let p = parent.join(&name);
    if p.exists() {
        return Err("Es gibt schon eine Datei oder einen Ordner mit diesem Namen".into());
    }
    if dir {
        std::fs::create_dir(&p).map_err(|e| e.to_string())?;
    } else {
        std::fs::write(&p, "").map_err(|e| e.to_string())?;
    }
    Ok(p.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn rename_entry(app: tauri::AppHandle, path: String, name: String) -> Result<String, String> {
    let p = inside(&app, Path::new(&path))?;
    let target = p.parent().ok_or("Ungültiger Pfad")?.join(clean_name(&name)?);
    if target == p {
        return Ok(path);
    }
    // nur Gross-/Kleinschreibung geändert: unter Windows erlaubt
    if target.exists() && target.to_string_lossy().to_lowercase() != p.to_string_lossy().to_lowercase() {
        return Err("Es gibt schon eine Datei oder einen Ordner mit diesem Namen".into());
    }
    std::fs::rename(&p, &target).map_err(|e| format!("Umbenennen fehlgeschlagen: {e}"))?;
    fix_main_after_move(&p, &target);
    Ok(target.to_string_lossy().into_owned())
}

/// Wenn die eingestellte Hauptdatei umbenannt/verschoben wurde, Einstellung nachführen
fn fix_main_after_move(from: &Path, to: &Path) {
    for anc in from.ancestors().skip(1) {
        let s = anc.join(SETTINGS);
        if s.is_file() {
            let st = read_settings(anc);
            if let Some(m) = st.main {
                if anc.join(&m) == from {
                    if let Ok(rel) = to.strip_prefix(anc) {
                        let _ = std::fs::write(&s, serde_json::json!({ "main": rel.to_string_lossy().replace('\\', "/") }).to_string());
                    }
                }
            }
            break;
        }
    }
}

#[tauri::command]
pub fn move_entry(app: tauri::AppHandle, path: String, target_dir: String) -> Result<String, String> {
    let p = inside(&app, Path::new(&path))?;
    let t = inside(&app, Path::new(&target_dir))?;
    if !t.is_dir() {
        return Err("Ziel ist kein Ordner".into());
    }
    if t.starts_with(&p) {
        return Err("Ein Ordner kann nicht in sich selbst verschoben werden".into());
    }
    let name = p.file_name().ok_or("Ungültiger Pfad")?.to_string_lossy().into_owned();
    let dest = t.join(&name);
    if dest == p {
        return Ok(path);
    }
    if dest.exists() {
        return Err("Im Zielordner gibt es schon etwas mit diesem Namen".into());
    }
    std::fs::rename(&p, &dest).map_err(|e| format!("Verschieben fehlgeschlagen: {e}"))?;
    fix_main_after_move(&p, &dest);
    Ok(dest.to_string_lossy().into_owned())
}

/// Löschen = in den Papierkorb verschieben (lässt sich in Windows wiederherstellen)
#[tauri::command]
pub fn delete_entry(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let p = inside(&app, Path::new(&path))?;
    trash::delete(&p).map_err(|e| format!("Löschen fehlgeschlagen: {e}"))
}

/// Ganzes Projekt in den Papierkorb
#[tauri::command]
pub fn delete_project(app: tauri::AppHandle, project: String) -> Result<(), String> {
    let p = inside(&app, Path::new(&project))?;
    let r = dunce::canonicalize(root(&app)?).map_err(|e| e.to_string())?;
    if p.parent() != Some(r.as_path()) {
        return Err("Kein Projekt".into());
    }
    trash::delete(&p).map_err(|e| format!("Löschen fehlgeschlagen: {e}"))
}

#[tauri::command]
pub fn set_main(app: tauri::AppHandle, project: String, path: String) -> Result<(), String> {
    let dir = inside(&app, Path::new(&project))?;
    let f = inside(&app, Path::new(&path))?;
    let rel = f.strip_prefix(&dir).map_err(|_| "Datei gehört nicht zum Projekt")?;
    std::fs::write(dir.join(SETTINGS), serde_json::json!({ "main": rel.to_string_lossy().replace('\\', "/") }).to_string()).map_err(|e| e.to_string())
}

/// Dateien von ausserhalb in einen Projektordner kopieren (Dateiauswahl)
#[tauri::command]
pub async fn import_files(app: tauri::AppHandle, target_dir: String) -> Result<Vec<String>, String> {
    let t = inside(&app, Path::new(&target_dir))?;
    let Some(files) = app.dialog().file().blocking_pick_files() else {
        return Ok(vec![]);
    };
    let mut out = vec![];
    for f in files {
        let src = f.into_path().map_err(|e| e.to_string())?;
        let orig = src.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "datei".into());
        // Leerzeichen machen in LaTeX Ärger
        let name: String = orig.chars().map(|c| if c.is_whitespace() { '_' } else { c }).collect();
        let dest = free_path(&t, &clean_name(&name)?, false);
        std::fs::copy(&src, &dest).map_err(|e| format!("{orig}: {e}"))?;
        out.push(dest.to_string_lossy().into_owned());
    }
    Ok(out)
}

/// Text in eine Projektdatei schreiben (Autosave)
#[tauri::command]
pub fn write_project_file(app: tauri::AppHandle, path: String, content: String) -> Result<(), String> {
    let p = inside(&app, Path::new(&path))?;
    let tmp = p.with_extension("texray-tmp");
    std::fs::write(&tmp, content).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    std::fs::rename(&tmp, &p).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))
}

/// Bild als data:-URL (Vorschau im Dateibaum)
#[tauri::command]
pub fn preview_file(app: tauri::AppHandle, path: String) -> Result<String, String> {
    use base64::Engine;
    let p = inside(&app, Path::new(&path))?;
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "pdf" => "application/pdf",
        _ => return Err("Keine Vorschau".into()),
    };
    let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
    if bytes.len() > 25_000_000 {
        return Err("Datei zu gross für die Vorschau".into());
    }
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}


/* ------------------------------------------------------------------ */
/* Labels und Literatur aus allen Dateien des Projekts                  */
/* ------------------------------------------------------------------ */

#[derive(Serialize, Clone)]
pub struct Key {
    /// "label", "bibitem" oder "bib"
    kind: String,
    key: String,
    /// section, subsection, figure, table, equation … (nur bei Labels)
    what: String,
    /// Titel der Überschrift, Bildunterschrift oder Literaturangabe
    title: String,
    file: String,
    rel: String,
    /// Wird die Datei von der Hauptdatei aus eingebunden?
    included: bool,
}

/// Kommentare (ab unmaskiertem %) entfernen, Zeilen bleiben erhalten
fn strip_comments(s: &str) -> String {
    s.lines()
        .map(|l| {
            let b = l.as_bytes();
            let mut i = 0;
            while i < b.len() {
                if b[i] == b'\\' { i += 2; continue; }
                if b[i] == b'%' { return &l[..i]; }
                i += 1;
            }
            l
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// Inhalt der geschweiften Klammer ab Position `open` (dort steht '{')
fn brace_arg(s: &str, open: usize) -> Option<(String, usize)> {
    let b = s.as_bytes();
    if b.get(open) != Some(&b'{') { return None; }
    let mut depth = 0i32;
    let mut i = open;
    while i < b.len() {
        match b[i] {
            b'\\' => { i += 2; continue; }
            b'{' => depth += 1,
            b'}' => { depth -= 1; if depth == 0 { return Some((s[open + 1..i].to_string(), i + 1)); } }
            _ => {}
        }
        i += 1;
    }
    None
}

/// LaTeX-Befehle grob entfernen, für eine lesbare Kurzfassung
fn plain(s: &str, max: usize) -> String {
    let mut out = String::new();
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '\\' => { while chars.peek().is_some_and(|c| c.is_ascii_alphabetic()) { chars.next(); } if chars.peek() == Some(&' ') { chars.next(); } }
            '{' | '}' | '~' => { if c == '~' { out.push(' '); } }
            '\n' | '\t' => out.push(' '),
            _ => out.push(c),
        }
    }
    let t = out.split_whitespace().collect::<Vec<_>>().join(" ");
    if t.chars().count() > max { format!("{}…", t.chars().take(max).collect::<String>()) } else { t }
}

fn find_all<'a>(s: &'a str, pat: &'a str) -> impl Iterator<Item = usize> + 'a {
    s.match_indices(pat).map(|(i, _)| i)
}

fn scan_tex(text: &str, out: &mut Vec<Key>, file: &str, rel: &str) {
    let t = strip_comments(text);
    // Labels
    for i in find_all(&t, "\\label{") {
        let Some((key, _)) = brace_arg(&t, i + 6) else { continue };
        let before = &t[..i];
        let mut what = String::new();
        let mut title = String::new();
        // Überschrift direkt davor (gleiche oder vorherige Zeile)?
        let window_start = before.rfind('\n').map(|p| before[..p].rfind('\n').map(|q| q + 1).unwrap_or(0)).unwrap_or(0);
        let win = &before[window_start..];
        for cmd in ["subsubsection", "subsection", "section", "chapter"] {
            let pat = format!("\\{cmd}{{");
            if let Some(p) = win.rfind(&pat) {
                if let Some((tt, end)) = brace_arg(win, p + pat.len() - 1) {
                    if win[end..].trim().is_empty() { what = cmd.into(); title = plain(&tt, 80); break; }
                }
            }
        }
        if what.is_empty() {
            // innerhalb welcher Umgebung?
            let mut best: Option<(usize, &str)> = None;
            for env in ["figure", "table", "equation", "align", "gather", "multline"] {
                for star in ["", "*"] {
                    let b = format!("\\begin{{{env}{star}}}");
                    let e = format!("\\end{{{env}{star}}}");
                    if let Some(p) = before.rfind(&b) {
                        let closed = before[p..].contains(&e);
                        if !closed && best.is_none_or(|(q, _)| p > q) { best = Some((p, env)); }
                    }
                }
            }
            if let Some((p, env)) = best {
                what = match env { "figure" => "figure", "table" => "table", _ => "equation" }.into();
                // Bildunterschrift in derselben Umgebung
                let rest = &t[p..];
                let env_end = rest.find("\\end{").map(|x| p + x).unwrap_or(t.len());
                if let Some(c) = t[p..env_end].find("\\caption{") {
                    if let Some((cap, _)) = brace_arg(&t, p + c + 8) { title = plain(&cap, 80); }
                }
            }
        }
        out.push(Key { kind: "label".into(), key, what, title, file: file.into(), rel: rel.into(), included: true });
    }
    // Literaturverzeichnis von Hand: \bibitem[..]{key} Text
    let items: Vec<usize> = find_all(&t, "\\bibitem").collect();
    for (n, &i) in items.iter().enumerate() {
        let mut j = i + 8;
        if t[j..].starts_with('[') { if let Some(c) = t[j..].find(']') { j += c + 1; } }
        let Some((key, end)) = brace_arg(&t, j) else { continue };
        let stop = items.get(n + 1).copied().unwrap_or_else(|| t[end..].find("\\end{thebibliography}").map(|x| end + x).unwrap_or(t.len()));
        out.push(Key { kind: "bibitem".into(), key: key.trim().into(), what: String::new(), title: plain(&t[end..stop.max(end)], 90), file: file.into(), rel: rel.into(), included: true });
    }
}

fn scan_bib(text: &str, out: &mut Vec<Key>, file: &str, rel: &str) {
    let b = text.as_bytes();
    for i in find_all(text, "@") {
        let rest = &text[i + 1..];
        let typ: String = rest.chars().take_while(|c| c.is_ascii_alphabetic()).collect();
        let lt = typ.to_lowercase();
        if typ.is_empty() || ["comment", "string", "preamble"].contains(&lt.as_str()) { continue; }
        let k0 = i + 1 + typ.len();
        let Some(off) = text[k0..].find(['{', '(']) else { continue };
        if !text[k0..k0 + off].trim().is_empty() { continue; }
        let open = k0 + off;
        let Some(comma) = text[open..].find(',') else { continue };
        let key = text[open + 1..open + comma].trim().to_string();
        if key.is_empty() || key.contains(char::is_whitespace) { continue; }
        // Eintrag bis zur passenden Klammer
        let end = if b[open] == b'{' { brace_arg(text, open).map(|x| x.1).unwrap_or(text.len()) } else { text[open..].find(')').map(|x| open + x).unwrap_or(text.len()) };
        let body = &text[open..end];
        let field = |name: &str| -> String {
            let lb = body.to_lowercase();
            let mut from = 0;
            while let Some(p) = lb[from..].find(name) {
                let p = from + p;
                let ok_before = p == 0 || !lb.as_bytes()[p - 1].is_ascii_alphanumeric();
                let after = lb[p + name.len()..].trim_start();
                if ok_before && after.starts_with('=') {
                    let vstart = body.len() - after.len() + 1;
                    let v = body[vstart..].trim_start();
                    let vs = body.len() - v.len();
                    if v.starts_with('{') { if let Some((x, _)) = brace_arg(body, vs) { return plain(&x, 90); } }
                    if v.starts_with('"') { if let Some(q) = v[1..].find('"') { return plain(&v[1..1 + q], 90); } }
                    return plain(v.split([',', '\n']).next().unwrap_or(""), 90);
                }
                from = p + name.len();
            }
            String::new()
        };
        let (author, title, year) = (field("author"), field("title"), field("year"));
        let mut desc = String::new();
        if !author.is_empty() { desc.push_str(&plain(author.split(" and ").next().unwrap_or(""), 30)); if author.contains(" and ") { desc.push_str(" et al."); } }
        if !year.is_empty() { desc.push_str(&format!(" ({year})")); }
        if !title.is_empty() { if !desc.is_empty() { desc.push_str(": "); } desc.push_str(&title); }
        out.push(Key { kind: "bib".into(), key, what: lt, title: desc.trim().into(), file: file.into(), rel: rel.into(), included: true });
    }
}

fn collect_files(dir: &Path, depth: u32, out: &mut Vec<PathBuf>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if name.starts_with('.') { continue; }
        if p.is_dir() { if depth < 6 { collect_files(&p, depth + 1, out); } }
        else if p.extension().is_some_and(|x| x == "tex" || x == "bib") { out.push(p); }
    }
}

/// Von der Hauptdatei aus eingebundene Dateien (\input, \include, \subfile, \bibliography, \addbibresource)
fn included_files(root: &Path, main: &Path) -> std::collections::HashSet<PathBuf> {
    let mut seen = std::collections::HashSet::new();
    let mut todo = vec![main.to_path_buf()];
    let norm = |p: PathBuf| dunce::canonicalize(&p).unwrap_or(p);
    while let Some(f) = todo.pop() {
        let f = norm(f);
        if !seen.insert(f.clone()) { continue; }
        let Ok(text) = std::fs::read_to_string(&f) else { continue };
        let t = strip_comments(&text);
        for (cmd, ext) in [("\\input{", "tex"), ("\\include{", "tex"), ("\\subfile{", "tex"), ("\\bibliography{", "bib"), ("\\addbibresource{", "bib")] {
            for i in find_all(&t, cmd) {
                let Some((arg, _)) = brace_arg(&t, i + cmd.len() - 1) else { continue };
                for part in arg.split(',') {
                    let part = part.trim();
                    if part.is_empty() { continue; }
                    let mut p = root.join(part.replace('/', std::path::MAIN_SEPARATOR_STR));
                    if p.extension().is_none() { p.set_extension(ext); }
                    if ext == "bib" { seen.insert(norm(p)); } else { todo.push(p); }
                }
            }
        }
    }
    seen
}

#[tauri::command]
pub fn project_keys(app: tauri::AppHandle, project: String) -> Result<Vec<Key>, String> {
    let dir = inside(&app, Path::new(&project))?;
    let mut files = vec![];
    collect_files(&dir, 0, &mut files);
    files.truncate(400);
    let main = main_file(&dir);
    let inc = main.as_ref().map(|m| included_files(&dir, m));
    let mut out = vec![];
    for f in files {
        let Ok(text) = std::fs::read_to_string(&f) else { continue };
        if text.len() > 3_000_000 { continue; }
        let file = f.to_string_lossy().into_owned();
        let rel = f.strip_prefix(&dir).map(|r| r.to_string_lossy().replace('\\', "/")).unwrap_or_default();
        let start = out.len();
        if f.extension().is_some_and(|x| x == "bib") { scan_bib(&text, &mut out, &file, &rel); } else { scan_tex(&text, &mut out, &file, &rel); }
        let included = inc.as_ref().is_none_or(|s| s.contains(&dunce::canonicalize(&f).unwrap_or(f.clone())));
        for k in &mut out[start..] { k.included = included; }
    }
    Ok(out)
}

#[derive(Serialize)]
pub struct FileText { file: String, text: String }

/// Inhalt aller .tex-Dateien (für die automatische Paket-Erkennung über das ganze Projekt)
#[tauri::command]
pub fn project_texts(app: tauri::AppHandle, project: String) -> Result<Vec<FileText>, String> {
    let dir = inside(&app, Path::new(&project))?;
    let mut files = vec![];
    collect_files(&dir, 0, &mut files);
    let mut total = 0usize;
    let mut out = vec![];
    for f in files.into_iter().filter(|f| f.extension().is_some_and(|x| x == "tex")) {
        let Ok(text) = std::fs::read_to_string(&f) else { continue };
        total += text.len();
        if total > 4_000_000 { break; }
        out.push(FileText { file: f.to_string_lossy().into_owned(), text: strip_comments(&text) });
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keys() {
        let mut v = vec![];
        scan_tex("\\section{Ergebnisse \\& mehr}\n\\label{sec:erg}\n% \\label{alt}\n\\begin{figure}\n\\caption{Ein {Graph}}\\label{fig:g}\n\\end{figure}\n\\begin{thebibliography}{9}\n\\bibitem{knuth} D. Knuth, \\emph{The TeXbook}, 1984.\n\\bibitem[L]{lamport} Lamport\n\\end{thebibliography}", &mut v, "f", "f.tex");
        let k: Vec<(String, String, String, String)> = v.iter().map(|k| (k.kind.clone(), k.key.clone(), k.what.clone(), k.title.clone())).collect();
        assert_eq!(k[0], ("label".into(), "sec:erg".into(), "section".into(), "Ergebnisse & mehr".into()));
        assert_eq!(k[1], ("label".into(), "fig:g".into(), "figure".into(), "Ein Graph".into()));
        assert_eq!(k[2].1, "knuth"); assert_eq!(k[2].3, "D. Knuth, The TeXbook, 1984.");
        assert_eq!(k[3].1, "lamport");
        assert_eq!(k.len(), 4);
        let mut b = vec![];
        scan_bib("@article{ein2020,\n  author = {Einstein, Albert and Bohr, Niels},\n  title = {On {Things}},\n  year = 2020,\n}\n@comment{x, y}\n@book{b1, title=\"Buch\"}", &mut b, "r.bib", "r.bib");
        assert_eq!(b.len(), 2);
        assert_eq!(b[0].key, "ein2020"); assert_eq!(b[0].title, "Einstein, Albert et al. (2020): On Things");
        assert_eq!(b[1].title, "Buch");
    }
    #[test]
    fn included() {
        let d = std::env::temp_dir().join("texray-inc-test");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join("kap")).unwrap();
        std::fs::write(d.join("main.tex"), "\\input{kap/a}\n% \\input{b}\n\\bibliography{lit}").unwrap();
        std::fs::write(d.join("kap/a.tex"), "\\include{c}").unwrap();
        for f in ["b.tex", "c.tex", "lit.bib"] { std::fs::write(d.join(f), "").unwrap(); }
        let s = included_files(&d, &d.join("main.tex"));
        let has = |f: &str| s.contains(&dunce::canonicalize(d.join(f)).unwrap());
        assert!(has("kap/a.tex") && has("c.tex") && has("lit.bib") && has("main.tex"));
        assert!(!has("b.tex"));
    }
    #[test]
    fn names() {
        assert!(clean_name("Kapitel 1.tex").is_ok());
        assert!(clean_name("../x").is_err());
        assert!(clean_name("a/b").is_err());
        assert!(clean_name("con.tex").is_err());
        assert!(clean_name("  ").is_err());
        assert_eq!(clean_name("Bericht. ").unwrap(), "Bericht");
    }
    #[test]
    fn hide() {
        assert!(hidden("main.pdf", "main"));
        assert!(!hidden("bild.pdf", "main"));
        assert!(hidden("main.synctex.gz", "main"));
        assert!(hidden(".texray.json", "main"));
    }
    #[test]
    fn free() {
        let d = std::env::temp_dir().join("texray-free-test");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("a.tex"), "").unwrap();
        assert_eq!(free_path(&d, "a.tex", false), d.join("a-2.tex"));
        std::fs::create_dir(d.join("P")).unwrap();
        assert_eq!(free_path(&d, "P", true), d.join("P (2)"));
    }
}

#[derive(Serialize)]
pub struct SharedFile {
    rel: String,
    text: Option<String>,
    data: Option<String>,
}

/// Alle Dateien eines Projekts zum Teilen lesen (Text als Text, Bilder & Co. als Base64; Hilfsdateien nicht)
#[tauri::command]
pub fn read_project_files(app: tauri::AppHandle, project: String) -> Result<Vec<SharedFile>, String> {
    use base64::Engine;
    let dir = inside(&app, Path::new(&project))?;
    let main_stem = main_file(&dir).and_then(|m| m.file_stem().map(|s| s.to_string_lossy().into_owned())).unwrap_or_default();
    let mut out = vec![];
    let mut total: u64 = 0;
    fn collect(base: &Path, d: &Path, stem: &str, depth: u32, out: &mut Vec<PathBuf>) {
        let Ok(rd) = std::fs::read_dir(d) else { return };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if hidden(&name, if d == base { stem } else { "" }) { continue; }
            let p = e.path();
            if p.is_dir() { if depth < 8 { collect(base, &p, stem, depth + 1, out); } } else { out.push(p); }
        }
    }
    let mut files = vec![];
    collect(&dir, &dir, &main_stem, 0, &mut files);
    for p in files {
        let rel = p.strip_prefix(&dir).map_err(|e| e.to_string())?.to_string_lossy().replace('\\', "/");
        let bytes = std::fs::read(&p).map_err(|e| format!("{rel}: {e}"))?;
        total += bytes.len() as u64;
        if total > 40 * 1024 * 1024 {
            return Err("Das Projekt ist zu gross zum Teilen (höchstens 40 MB)".into());
        }
        let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
        let is_text = matches!(ext.as_str(), "tex" | "bib" | "sty" | "cls" | "txt" | "md" | "csv" | "bst" | "dat" | "py" | "m" | "r" | "json" | "svg");
        match (is_text, String::from_utf8(bytes.clone())) {
            (true, Ok(t)) => out.push(SharedFile { rel, text: Some(t), data: None }),
            _ => out.push(SharedFile { rel, text: None, data: Some(base64::engine::general_purpose::STANDARD.encode(&bytes)) }),
        }
    }
    Ok(out)
}

/// Datei eines geteilten Projekts schreiben (Unterordner werden angelegt; nur innerhalb des Projekts)
#[tauri::command]
pub fn write_shared_file(app: tauri::AppHandle, project: String, rel: String, text: Option<String>, data: Option<String>) -> Result<String, String> {
    use base64::Engine;
    let dir = inside(&app, Path::new(&project))?;
    let rel_path = Path::new(&rel);
    if rel.is_empty() || rel_path.components().any(|c| !matches!(c, Component::Normal(_))) {
        return Err("Ungültiger Dateiname".into());
    }
    for c in rel_path.components() {
        if let Component::Normal(n) = c { clean_name(&n.to_string_lossy())?; }
    }
    let target = dir.join(rel_path);
    if let Some(parent) = target.parent() { std::fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
    let bytes = match (text, data) {
        (Some(t), _) => t.into_bytes(),
        (None, Some(d)) => base64::engine::general_purpose::STANDARD.decode(d.as_bytes()).map_err(|e| e.to_string())?,
        _ => return Err("Kein Inhalt".into()),
    };
    let tmp = target.with_extension("texray-tmp");
    std::fs::write(&tmp, bytes).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    std::fs::rename(&tmp, &target).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    Ok(target.to_string_lossy().into_owned())
}

/// Treffer der Suche über alle Projekte
#[derive(Serialize)]
pub struct SearchHit { pub project: String, pub path: String, pub rel: String, pub line: usize, pub text: String }

/// Volltextsuche in allen .tex- und .bib-Dateien aller Projekte (Gross-/Kleinschreibung egal)
#[tauri::command]
pub async fn search_projects(app: tauri::AppHandle, query: String) -> Result<Vec<SearchHit>, String> {
    let q = query.trim().to_lowercase();
    if q.chars().count() < 2 { return Ok(vec![]); }
    let r = root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut hits = Vec::new();
        let mut projekte: Vec<PathBuf> = std::fs::read_dir(&r).map_err(|e| e.to_string())?.flatten()
            .map(|e| e.path()).filter(|p| p.is_dir() && !p.file_name().map(|n| n.to_string_lossy().starts_with('.')).unwrap_or(true)).collect();
        projekte.sort();
        for proj in projekte {
            let name = proj.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            let mut stack = vec![(proj.clone(), 0usize)];
            while let Some((dir, depth)) = stack.pop() {
                let Ok(rd) = std::fs::read_dir(&dir) else { continue };
                for e in rd.flatten() {
                    let p = e.path();
                    let fname = e.file_name().to_string_lossy().into_owned();
                    if fname.starts_with('.') { continue; }
                    if p.is_dir() { if depth < 6 { stack.push((p, depth + 1)); } continue; }
                    let ext = p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
                    if ext != "tex" && ext != "bib" { continue; }
                    if e.metadata().map(|m| m.len() > 4_000_000).unwrap_or(true) { continue; }
                    let Ok(text) = std::fs::read_to_string(&p) else { continue };
                    let rel = p.strip_prefix(&proj).map(|x| x.to_string_lossy().replace('\\', "/")).unwrap_or_default();
                    for (i, l) in text.lines().enumerate() {
                        if l.to_lowercase().contains(&q) {
                            let t: String = l.trim().chars().take(220).collect();
                            hits.push(SearchHit { project: name.clone(), path: p.to_string_lossy().into_owned(), rel: rel.clone(), line: i + 1, text: t });
                            if hits.len() >= 300 { return Ok(hits); }
                        }
                    }
                }
            }
        }
        Ok(hits)
    }).await.map_err(|e| e.to_string())?
}
