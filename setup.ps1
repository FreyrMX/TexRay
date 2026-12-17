# TexRay – einmaliges Setup für Windows
# Installiert (falls nötig): Node.js, Microsoft C++ Build Tools, Rust, Tectonic und die npm-Pakete.

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Has($cmd) { $null -ne (Get-Command $cmd -ErrorAction SilentlyContinue) }
function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
                [Environment]::GetEnvironmentVariable("Path", "User") + ";" +
                "$env:USERPROFILE\.cargo\bin"
}
function Step($n, $text) { Write-Host ""; Write-Host "[$n/5] $text" -ForegroundColor Cyan }
function WingetInstall($id, $extra) {
    if (-not (Has winget)) {
        Write-Host "winget fehlt. Bitte '$id' manuell installieren und setup.bat erneut starten." -ForegroundColor Red
        exit 1
    }
    $wargs = @("install", "-e", "--id", $id, "--accept-source-agreements", "--accept-package-agreements") + $extra
    & winget @wargs
}

Write-Host "=== TexRay Setup ===" -ForegroundColor Green
Write-Host "Windows fragt eventuell nach Administratorrechten. Das ist normal."

# 1) Node.js
Step 1 "Node.js"
if (Has node) { Write-Host "OK: $(node --version)" }
else { WingetInstall "OpenJS.NodeJS.LTS" @(); Refresh-Path }

# 2) Microsoft C++ Build Tools (für Rust unter Windows nötig)
Step 2 "Microsoft C++ Build Tools"
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$hasVC = $false
if (Test-Path $vswhere) {
    $vc = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if ($vc) { $hasVC = $true }
}
if ($hasVC) { Write-Host "OK: bereits installiert" }
else {
    Write-Host "Wird installiert (gross, ca. 10-20 Minuten) ..."
    WingetInstall "Microsoft.VisualStudio.2022.BuildTools" @("--override", "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended")
}

# 3) Rust
Step 3 "Rust"
Refresh-Path
if (-not (Has cargo)) { WingetInstall "Rustlang.Rustup" @(); Refresh-Path }
if (Has rustup) { rustup default stable-msvc | Out-Null }
if (Has cargo) { Write-Host "OK: $(cargo --version)" }
else { Write-Host "Rust ist installiert, aber noch nicht im PATH. Bitte Fenster schliessen und setup.bat erneut starten." -ForegroundColor Yellow; exit 1 }

# 4) Tectonic (macht aus LaTeX ein PDF)
Step 4 "Tectonic"
$bin = Join-Path $PSScriptRoot "src-tauri\binaries\tectonic-x86_64-pc-windows-msvc.exe"
if (Test-Path $bin) { Write-Host "OK: bereits vorhanden" }
else {
    $headers = @{ "User-Agent" = "texray-setup" }
    $releases = Invoke-RestMethod "https://api.github.com/repos/tectonic-typesetting/tectonic/releases?per_page=40" -Headers $headers
    $asset = $releases | Where-Object { -not $_.prerelease } | ForEach-Object { $_.assets } |
             Where-Object { $_.name -match '^tectonic-[\d\.]+-x86_64-pc-windows-msvc\.zip$' } | Select-Object -First 1
    if (-not $asset) { Write-Host "Keine Tectonic-Version gefunden." -ForegroundColor Red; exit 1 }
    Write-Host "Lade $($asset.name) ..."
    $tmp = Join-Path $env:TEMP "texray-tectonic"
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
    New-Item -ItemType Directory $tmp | Out-Null
    $zip = Join-Path $tmp "tectonic.zip"
    Invoke-WebRequest $asset.browser_download_url -OutFile $zip -Headers $headers
    Expand-Archive $zip -DestinationPath $tmp -Force
    $exe = Get-ChildItem $tmp -Recurse -Filter "tectonic.exe" | Select-Object -First 1
    New-Item -ItemType Directory (Split-Path $bin) -Force | Out-Null
    Copy-Item $exe.FullName $bin
    Write-Host "OK: Tectonic gespeichert"
}

# 5) npm-Pakete
Step 5 "npm-Pakete"
npm install
if ($LASTEXITCODE -ne 0) { Write-Host "npm install ist fehlgeschlagen." -ForegroundColor Red; exit 1 }

Write-Host ""
Write-Host "=== Fertig! ===" -ForegroundColor Green
Write-Host "start.bat      -> TexRay starten (beim ersten Mal dauert das Kompilieren einige Minuten)"
Write-Host "installer.bat  -> Installationsprogramm erstellen"
