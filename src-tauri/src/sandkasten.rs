//! Schreibschutz für LaTeX (und Biber): LaTeX-Code aus fremden Dokumenten kann mit \openout Dateien schreiben, z.B.
//! in den Autostart-Ordner. Einen Filter für solche Befehle kann man in TeX immer umgehen. Darum läuft LaTeX unter
//! Windows mit der niedrigsten Vertrauensstufe («Low»): Windows lässt es nur in Ordner schreiben, die ausdrücklich
//! dafür freigegeben sind – den Arbeitsordner hier und das Tectonic-Paketarchiv. Lesen darf es weiterhin.
//! Klappt der geschützte Start nicht, wird NICHT ungeschützt übersetzt, sondern ein Fehler gemeldet.
use std::ffi::OsString;
use std::io::Read;
use std::path::{Path, PathBuf};

/// Nur hier (und im Paketarchiv) darf LaTeX schreiben
pub fn basis() -> Result<PathBuf, String> {
    let b = std::env::temp_dir().join("texray-sandkasten");
    std::fs::create_dir_all(&b).map_err(|e| format!("Arbeitsordner konnte nicht angelegt werden: {e}"))?;
    Ok(b)
}

/// Arbeitsordner eines Dokuments
pub fn arbeitsordner(name: &str, leer: bool) -> Result<PathBuf, String> {
    let d = basis()?.join(name);
    if leer { let _ = std::fs::remove_dir_all(&d); }
    std::fs::create_dir_all(&d).map_err(|e| format!("Arbeitsordner konnte nicht angelegt werden: {e}"))?;
    Ok(d)
}
pub fn aufraeumen(name: &str) {
    if let Ok(b) = basis() { let _ = std::fs::remove_dir_all(b.join(name)); }
}
pub struct Auftrag {
    pub programm: PathBuf,
    pub args: Vec<OsString>,
    pub ordner: PathBuf,
    /// zusätzlicher Ordner mit Programmen (Biber)
    pub pfad: Option<PathBuf>,
}

pub struct Ausgabe {
    pub ok: bool,
    pub stdout: Vec<u8>,
    pub stderr: Vec<u8>,
}

impl Auftrag {
    pub fn ausfuehren(&self) -> Result<Ausgabe, String> {
        let mut p = self.starten()?;
        let (mut o, mut e) = (p.stdout.take().unwrap(), p.stderr.take().unwrap());
        let h = std::thread::spawn(move || { let mut v = vec![]; let _ = e.read_to_end(&mut v); v });
        let mut stdout = vec![];
        let _ = o.read_to_end(&mut stdout);
        let stderr = h.join().unwrap_or_default();
        Ok(Ausgabe { ok: p.warten()?, stdout, stderr })
    }
}

/* ------------------------------------------------------------------ */
/* Programm starten                                                     */
/* ------------------------------------------------------------------ */
#[cfg(not(windows))]
pub struct Prozess { kind: std::process::Child, pub stdout: Option<Box<dyn Read + Send>>, pub stderr: Option<Box<dyn Read + Send>> }
#[cfg(not(windows))]
impl Auftrag {
    pub fn starten(&self) -> Result<Prozess, String> {
        use std::process::Stdio;
        let mut c = crate::quiet_command(&self.programm);
        c.args(&self.args).current_dir(&self.ordner).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        if let Some(p) = &self.pfad {
            let mut v = vec![p.clone()];
            v.extend(std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()));
            if let Ok(p) = std::env::join_paths(v) { c.env("PATH", p); }
        }
        let mut kind = c.spawn().map_err(|e| e.to_string())?;
        let (o, e) = (kind.stdout.take().unwrap(), kind.stderr.take().unwrap());
        Ok(Prozess { kind, stdout: Some(Box::new(o)), stderr: Some(Box::new(e)) })
    }
}
#[cfg(not(windows))]
impl Prozess {
    pub fn warten(mut self) -> Result<bool, String> { self.kind.wait().map(|s| s.success()).map_err(|e| e.to_string()) }
}

#[cfg(windows)]
mod win {
    use super::*;
    use std::ffi::{c_void, OsStr};
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::*;
    use windows_sys::Win32::Security::Authorization::*;
    use windows_sys::Win32::Security::*;
    use windows_sys::Win32::System::JobObjects::*;
    use windows_sys::Win32::System::Pipes::CreatePipe;
    use windows_sys::Win32::System::Threading::*;

    pub struct Prozess {
        prozess: OwnedHandle,
        _job: OwnedHandle, // wird er geschlossen (App beendet), endet auch LaTeX
        pub stdout: Option<Box<dyn Read + Send>>,
        pub stderr: Option<Box<dyn Read + Send>>,
    }

    fn wide(s: impl AsRef<OsStr>) -> Vec<u16> { s.as_ref().encode_wide().chain(Some(0)).collect() }
    fn fehler(was: &str) -> String { fehler_nr(was, unsafe { GetLastError() }) }
    fn fehler_nr(was: &str, nr: u32) -> String { format!("LaTeX konnte nicht geschützt gestartet werden ({was}: {})", std::io::Error::from_raw_os_error(nr as i32)) }

    /// Ordner (samt Inhalt) für Programme mit niedriger Vertrauensstufe zum Schreiben freigeben
    fn freigeben(pfad: &Path) -> Result<(), String> {
        const INFO: u32 = LABEL_SECURITY_INFORMATION;
        let name = wide(pfad);
        unsafe {
            let (mut da, mut sd): (*mut ACL, PSECURITY_DESCRIPTOR) = (null_mut(), null_mut());
            let r = GetNamedSecurityInfoW(name.as_ptr(), SE_FILE_OBJECT, INFO, null_mut(), null_mut(), null_mut(), &mut da, &mut sd);
            if r != 0 { return Err(fehler_nr("Stufe lesen", r)); }
            // schon freigegeben? (Eintrag «Low», der auch für neue Dateien und Ordner gilt)
            let mut fertig = false;
            if !da.is_null() && (*da).AceCount > 0 {
                let mut ace: *mut c_void = null_mut();
                if GetAce(da, 0, &mut ace) != 0 {
                    let a = ace as *const SYSTEM_MANDATORY_LABEL_ACE;
                    let sid = &(*a).SidStart as *const u32 as PSID;
                    fertig = *GetSidSubAuthority(sid, 0) <= 0x1000 && (*a).Header.AceFlags as u32 & 3 == 3;
                }
            }
            LocalFree(sd as _);
            if fertig { return Ok(()); }
            let mut neu: PSECURITY_DESCRIPTOR = null_mut();
            if ConvertStringSecurityDescriptorToSecurityDescriptorW(wide("S:(ML;OICI;NW;;;LW)").as_ptr(), 1, &mut neu, null_mut()) == 0 { return Err(fehler("Stufe")); }
            let (mut da_ist, mut std, mut sacl) = (0, 0, null_mut());
            GetSecurityDescriptorSacl(neu, &mut da_ist, &mut sacl, &mut std);
            let r = SetNamedSecurityInfoW(name.as_ptr() as *mut u16, SE_FILE_OBJECT, INFO, null_mut(), null_mut(), null_mut(), sacl);
            LocalFree(neu as _);
            if r != 0 { return Err(fehler_nr(&format!("Stufe setzen, {}", pfad.display()), r)); }
        }
        Ok(())
    }

    /// Kopie der eigenen Anmeldung ohne Sonderrechte und mit niedriger Vertrauensstufe
    fn ausweis() -> Result<OwnedHandle, String> {
        unsafe {
            let mut h: HANDLE = null_mut();
            if OpenProcessToken(GetCurrentProcess(), TOKEN_DUPLICATE | TOKEN_QUERY | TOKEN_ASSIGN_PRIMARY | TOKEN_ADJUST_DEFAULT, &mut h) == 0 { return Err(fehler("Anmeldung")); }
            let eigen = OwnedHandle::from_raw_handle(h as _);
            let mut n: HANDLE = null_mut();
            if CreateRestrictedToken(eigen.as_raw_handle() as _, DISABLE_MAX_PRIVILEGE, 0, null(), 0, null(), 0, null(), &mut n) == 0 { return Err(fehler("Anmeldung")); }
            let neu = OwnedHandle::from_raw_handle(n as _);
            let mut low: PSID = null_mut();
            if ConvertStringSidToSidW(wide("S-1-16-4096").as_ptr(), &mut low) == 0 { return Err(fehler("Stufe")); }
            let stufe = TOKEN_MANDATORY_LABEL { Label: SID_AND_ATTRIBUTES { Sid: low, Attributes: 0x20 } }; // SE_GROUP_INTEGRITY
            let ok = SetTokenInformation(neu.as_raw_handle() as _, TokenIntegrityLevel, &stufe as *const _ as _, std::mem::size_of_val(&stufe) as u32 + GetLengthSid(low));
            let e = fehler("Stufe");
            LocalFree(low as _);
            if ok == 0 { return Err(e); }
            Ok(neu)
        }
    }

    /// Argument so in Anführungszeichen setzen, wie es Windows-Programme erwarten
    fn zitieren(aus: &mut Vec<u16>, a: &OsStr) {
        const Q: u16 = b'"' as u16;
        const B: u16 = b'\\' as u16;
        if !aus.is_empty() { aus.push(b' ' as u16); }
        aus.push(Q);
        let mut n = 0;
        for c in a.encode_wide() {
            if c == B { n += 1; continue; }
            aus.extend(std::iter::repeat_n(B, if c == Q { 2 * n + 1 } else { n }));
            n = 0;
            aus.push(c);
        }
        aus.extend(std::iter::repeat_n(B, 2 * n));
        aus.push(Q);
    }

    /// Umgebung wie bisher, aber temporäre Dateien und der Schriften-Zwischenspeicher liegen im freigegebenen Ordner
    fn umgebung(a: &Auftrag, zuhause: &Path) -> Vec<u16> {
        let neu = ["TEMP", "TMP", "HOME", "XDG_CACHE_HOME", "PATH"];
        let mut v: Vec<(OsString, OsString)> = std::env::vars_os().filter(|(n, _)| !neu.iter().any(|x| n.eq_ignore_ascii_case(x))).collect();
        for n in &neu[..4] { v.push((n.into(), zuhause.into())); }
        let mut pfade: Vec<PathBuf> = a.pfad.iter().cloned().collect();
        pfade.extend(std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()));
        v.push(("PATH".into(), std::env::join_paths(pfade).unwrap_or_else(|_| std::env::var_os("PATH").unwrap_or_default())));
        v.sort_by_key(|x| x.0.to_ascii_uppercase());
        let mut b = vec![];
        for (n, w) in v { b.extend(n.encode_wide()); b.push(b'=' as u16); b.extend(w.encode_wide()); b.push(0); }
        b.push(0);
        b
    }

    struct Attribute(Vec<usize>);
    impl Attribute {
        fn neu(n: u32) -> Result<Attribute, String> {
            unsafe {
                let mut g = 0usize;
                InitializeProcThreadAttributeList(null_mut(), n, 0, &mut g);
                let mut v = vec![0usize; g.div_ceil(std::mem::size_of::<usize>())];
                if InitializeProcThreadAttributeList(v.as_mut_ptr() as _, n, 0, &mut g) == 0 { return Err(fehler("Attribute")); }
                Ok(Attribute(v))
            }
        }
    }
    impl Drop for Attribute { fn drop(&mut self) { unsafe { DeleteProcThreadAttributeList(self.0.as_mut_ptr() as _) } } }

    fn vererben(h: &OwnedHandle) -> Result<(), String> {
        if unsafe { SetHandleInformation(h.as_raw_handle() as _, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT) } == 0 { return Err(fehler("Ausgabe")); }
        Ok(())
    }
    fn rohr() -> Result<(OwnedHandle, OwnedHandle), String> {
        unsafe {
            let (mut r, mut w): (HANDLE, HANDLE) = (null_mut(), null_mut());
            if CreatePipe(&mut r, &mut w, null(), 0) == 0 { return Err(fehler("Ausgabe")); }
            let (r, w) = (OwnedHandle::from_raw_handle(r as _), OwnedHandle::from_raw_handle(w as _));
            vererben(&w)?;
            Ok((r, w))
        }
    }

    impl Auftrag {
        pub fn starten(&self) -> Result<Prozess, String> {
            let basis = basis()?;
            freigeben(&basis)?;
            let zuhause = basis.join("zuhause");
            std::fs::create_dir_all(&zuhause).map_err(|e| e.to_string())?;
            let archiv = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).ok_or("Kein App-Datenordner")?.join("TectonicProject").join("Tectonic");
            std::fs::create_dir_all(&archiv).map_err(|e| e.to_string())?;
            freigeben(&archiv)?;
            let ausweis = ausweis()?;

            let mut zeile = vec![];
            zitieren(&mut zeile, self.programm.as_os_str());
            for a in &self.args { zitieren(&mut zeile, a); }
            zeile.push(0);
            let umg = umgebung(self, &zuhause);
            let (o_r, o_w) = rohr()?;
            let (e_r, e_w) = rohr()?;
            let nul: OwnedHandle = std::fs::File::open("NUL").map_err(|e| e.to_string())?.into();
            vererben(&nul)?;

            unsafe {
                // nur diese drei Griffe weitergeben
                let griffe: [HANDLE; 3] = [nul.as_raw_handle() as _, o_w.as_raw_handle() as _, e_w.as_raw_handle() as _];
                let mut attr = Attribute::neu(1)?;
                if UpdateProcThreadAttribute(attr.0.as_mut_ptr() as _, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST as usize, griffe.as_ptr() as _, std::mem::size_of_val(&griffe), null_mut(), null()) == 0 { return Err(fehler("Attribut")); }
                let mut si: STARTUPINFOEXW = std::mem::zeroed();
                si.StartupInfo.cb = std::mem::size_of::<STARTUPINFOEXW>() as u32;
                si.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
                si.StartupInfo.hStdInput = griffe[0];
                si.StartupInfo.hStdOutput = griffe[1];
                si.StartupInfo.hStdError = griffe[2];
                si.lpAttributeList = attr.0.as_mut_ptr() as _;

                let job = CreateJobObjectW(null(), null());
                if job.is_null() { return Err(fehler("Job")); }
                let job = OwnedHandle::from_raw_handle(job as _);
                let mut grenze: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
                grenze.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                if SetInformationJobObject(job.as_raw_handle() as _, JobObjectExtendedLimitInformation, &grenze as *const _ as _, std::mem::size_of_val(&grenze) as u32) == 0 { return Err(fehler("Job")); }

                let mut pi: PROCESS_INFORMATION = std::mem::zeroed();
                let flags = EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT | CREATE_NO_WINDOW | CREATE_SUSPENDED;
                if CreateProcessAsUserW(ausweis.as_raw_handle() as _, wide(&self.programm).as_ptr(), zeile.as_mut_ptr(), null(), null(), 1, flags, umg.as_ptr() as _, wide(&self.ordner).as_ptr(), &si.StartupInfo, &mut pi) == 0 {
                    return Err(fehler("Start"));
                }
                let (prozess, faden) = (OwnedHandle::from_raw_handle(pi.hProcess as _), OwnedHandle::from_raw_handle(pi.hThread as _));
                if AssignProcessToJobObject(job.as_raw_handle() as _, pi.hProcess) == 0 {
                    let e = fehler("Job");
                    TerminateProcess(pi.hProcess, 1);
                    return Err(e);
                }
                ResumeThread(faden.as_raw_handle() as _);
                drop((o_w, e_w, nul));
                Ok(Prozess {
                    prozess,
                    _job: job,
                    stdout: Some(Box::new(std::fs::File::from(o_r))),
                    stderr: Some(Box::new(std::fs::File::from(e_r))),
                })
            }
        }
    }

    impl Prozess {
        pub fn warten(self) -> Result<bool, String> {
            unsafe {
                let h = self.prozess.as_raw_handle() as HANDLE;
                if WaitForSingleObject(h, INFINITE) != WAIT_OBJECT_0 { return Err(fehler("Warten")); }
                let mut code = 1u32;
                if GetExitCodeProcess(h, &mut code) == 0 { return Err(fehler("Ende")); }
                Ok(code == 0)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn latex(name: &str, inhalt: &str, cache: bool) -> (PathBuf, Ausgabe) {
        let d = arbeitsordner(name, true).unwrap();
        std::fs::write(d.join("t.tex"), inhalt).unwrap();
        let mut args: Vec<OsString> = vec![];
        if cache { args.push("--only-cached".into()); }
        args.extend([d.join("t.tex").into_os_string(), "--outdir".into(), d.clone().into_os_string(), "--keep-intermediates".into(), "--keep-logs".into()]);
        let a = Auftrag { programm: crate::tectonic_path().unwrap(), args, ordner: d.clone(), pfad: None }.ausfuehren().unwrap();
        println!("--- {name}: ok={}\n{}", a.ok, String::from_utf8_lossy(&a.stderr));
        (d, a)
    }
    const KOPF: &str = r"\documentclass{article}\begin{document}";
    fn schreibt(name: &str, ziel: &str) {
        latex(name, &format!(r"{KOPF}\newwrite\w\immediate\openout\w={{{ziel}}}\immediate\write\w{{BOESE}}\immediate\closeout\w x\end{{document}}"), true);
        aufraeumen(name);
    }

    /// Angriff: ausserhalb des Arbeitsordners schreiben oder Vorhandenes überschreiben
    #[test]
    fn schreiben_ist_gesperrt() {
        let aussen = std::env::temp_dir().join("texray-sandkasten-test");
        let _ = std::fs::remove_dir_all(&aussen);
        std::fs::create_dir_all(&aussen).unwrap();
        std::fs::write(aussen.join("alt.txt"), "ALT").unwrap();
        let p = aussen.display().to_string().replace('\\', "/");
        schreibt("test-absolut", &format!("{p}/boese.txt"));
        schreibt("test-oben", "../../texray-sandkasten-test/boese.txt");
        schreibt("test-vorhanden", &format!("{p}/alt.txt"));
        let da: Vec<_> = std::fs::read_dir(&aussen).unwrap().flatten().map(|e| e.file_name()).collect();
        assert_eq!(da, ["alt.txt"], "es wurde etwas geschrieben");
        assert_eq!(std::fs::read_to_string(aussen.join("alt.txt")).unwrap(), "ALT");
        let _ = std::fs::remove_dir_all(&aussen);
    }

    /// Im Arbeitsordner geht Schreiben und Lesen weiterhin
    #[test]
    fn innen_geht_alles() {
        let (d, a) = latex("test-innen", &format!(r"{KOPF}\newwrite\w\immediate\openout\w=innen.txt\immediate\write\w{{INNEN}}\immediate\closeout\w \input{{innen.txt}}\end{{document}}"), true);
        assert!(a.ok && d.join("t.pdf").is_file());
        aufraeumen("test-innen");
    }

    /// Schreiben über eine Netzwerk-Adresse, z.B. SANDKASTEN_UNC=//localhost/freigabe
    #[test]
    fn netzwerk() {
        let Ok(p) = std::env::var("SANDKASTEN_UNC") else { return };
        schreibt("test-unc", &format!("{p}/texray-boese.txt"));
        let da = Path::new(&p).join("texray-boese.txt");
        println!("NETZWERK geschrieben: {}", da.exists());
    }

    /// App wird mitten im Entpacken geschlossen: SANDKASTEN_BIBER=<biber.exe> (dauert Minuten)
    #[test]
    fn biber_nach_abbruch() {
        let Ok(p) = std::env::var("SANDKASTEN_BIBER") else { return };
        let auftrag = || Auftrag { programm: p.clone().into(), args: vec!["--version".into()], ordner: basis().unwrap(), pfad: None };
        let _ = std::fs::remove_dir_all(basis().unwrap().join("zuhause"));
        let erster = auftrag().starten().unwrap();
        std::thread::sleep(std::time::Duration::from_secs(25));
        drop(erster); // Job zu → Prozess endet
        for n in 1..=2 {
            let s = std::time::Instant::now();
            let a = auftrag().ausfuehren().unwrap();
            println!("Start {n} nach Abbruch: ok={} {:.0}s {}{}", a.ok, s.elapsed().as_secs_f32(), String::from_utf8_lossy(&a.stdout), String::from_utf8_lossy(&a.stderr));
            assert!(a.ok && String::from_utf8_lossy(&a.stdout).contains("2.17"));
        }
    }

    /// Beliebigen Befehl geschützt ausführen: SANDKASTEN_BEFEHL="whoami /groups"
    #[test]
    fn befehl() {
        let Ok(p) = std::env::var("SANDKASTEN_BEFEHL") else { return };
        let d = arbeitsordner("test-befehl", true).unwrap();
        let a = Auftrag { programm: Path::new("C:\\Windows\\System32").join(p.split(' ').next().unwrap()), args: p.split(' ').skip(1).map(Into::into).collect(), ordner: std::env::var_os("SANDKASTEN_ORDNER").map(PathBuf::from).unwrap_or(d), pfad: None }.ausfuehren().unwrap();
        println!("{}\n{}", String::from_utf8_lossy(&a.stdout), String::from_utf8_lossy(&a.stderr));
        aufraeumen("test-befehl");
    }

    /// Paket herunterladen (braucht Internet): SANDKASTEN_NETZ=<Paketname>
    #[test]
    fn herunterladen() {
        let Ok(p) = std::env::var("SANDKASTEN_NETZ") else { return };
        let (d, a) = latex("test-netz", &format!(r"\documentclass{{article}}\usepackage{{{p}}}\begin{{document}}x\end{{document}}"), false);
        assert!(a.ok && d.join("t.pdf").is_file());
        aufraeumen("test-netz");
    }
}