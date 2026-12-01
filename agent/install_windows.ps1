# DeckPad: instalación en Windows (una sola vez).
# - Crea el entorno de Python e instala dependencias
# - Abre los puertos en el firewall (TCP 8765 interfaz, UDP 8766 descubrimiento)
# - Programa el arranque automático y oculto al iniciar sesión
# - Arranca el agente ya
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "`n== DeckPad: instalación ==`n" -ForegroundColor Cyan

# 0. Convertir la carpeta en un clon de GitHub para que se actualice sola (git pull al arrancar)
$repo = "https://github.com/ivansanchezbal/deckpad.git"
$root = Split-Path $PSScriptRoot -Parent
$ErrorActionPreference = "Continue"   # git escribe en stderr aunque todo vaya bien
if (Get-Command git -ErrorAction SilentlyContinue) {
    if (-not (Test-Path (Join-Path $root ".git"))) {
        Write-Host "Enlazando la carpeta con GitHub (actualizaciones automáticas)..."
        Push-Location $root
        git init -q
        git remote add origin $repo 2>$null
        git fetch -q origin main
        if ($LASTEXITCODE -eq 0) {
            git reset -q --hard origin/main
            git branch -q -M main
            git branch -q --set-upstream-to=origin/main main
            Write-Host "Listo: DeckPad se actualizará solo al arrancar."
        } else {
            Remove-Item -Recurse -Force .git
            Write-Host "No pude descargar de GitHub; sigo sin actualizaciones automáticas." -ForegroundColor Yellow
        }
        Pop-Location
    }
} else {
    Write-Host "Consejo: instala Git (winget install Git.Git) y repite para tener actualizaciones automáticas." -ForegroundColor Yellow
}

$ErrorActionPreference = "Stop"

# 1. Python + dependencias
if (-not (Test-Path ".venv\Scripts\python.exe")) {
    $py = if (Get-Command py -ErrorAction SilentlyContinue) { "py" } elseif (Get-Command python -ErrorAction SilentlyContinue) { "python" } else { $null }
    if (-not $py) { Write-Host "No encuentro Python. Instala Python 3.11+ desde python.org (marca 'Add to PATH')." -ForegroundColor Red; exit 1 }
    Write-Host "Creando entorno de Python..."
    if ($py -eq "py") { & py -3 -m venv .venv } else { & python -m venv .venv }
}
Write-Host "Instalando dependencias..."
& .venv\Scripts\python.exe -m pip install -q --disable-pip-version-check -r requirements.txt

# 2. Firewall (pide permiso de administrador una vez)
Write-Host "Abriendo puertos en el firewall (acepta el aviso de Windows)..."
$fw = 'netsh advfirewall firewall delete rule name="DeckPad TCP" >nul & ' +
      'netsh advfirewall firewall delete rule name="DeckPad UDP" >nul & ' +
      'netsh advfirewall firewall add rule name="DeckPad TCP" dir=in action=allow protocol=TCP localport=8765 profile=private,domain & ' +
      'netsh advfirewall firewall add rule name="DeckPad UDP" dir=in action=allow protocol=UDP localport=8766 profile=private,domain'
try { Start-Process cmd -Verb RunAs -WindowStyle Hidden -Wait -ArgumentList "/c $fw" }
catch { Write-Host "No se abrió el firewall (aviso cancelado). Vuelve a ejecutar el instalador." -ForegroundColor Yellow }
$public = Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object NetworkCategory -eq "Public"
if ($public) {
    Write-Host "OJO: tu red '$($public.Name)' está como PÚBLICA y el firewall bloqueará la tableta." -ForegroundColor Yellow
    Write-Host "     Cámbiala a privada: Configuración > Red e Internet > (tu conexión) > Red privada." -ForegroundColor Yellow
}

# 3. Arranque automático oculto (pythonw = sin ventana)
$startup = [Environment]::GetFolderPath("Startup")
$lnk = Join-Path $startup "DeckPad.lnk"
$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$s.TargetPath = Join-Path $PSScriptRoot ".venv\Scripts\pythonw.exe"
$s.Arguments = '"' + (Join-Path $PSScriptRoot "deckpad.py") + '"'
$s.WorkingDirectory = $PSScriptRoot
$s.WindowStyle = 7
$s.Description = "DeckPad agent"
$s.Save()
Write-Host "Arranque automático configurado: $lnk"

# 4. Arrancar ya (cerrando una instancia anterior si la hay)
Get-CimInstance Win32_Process -Filter "Name='pythonw.exe' OR Name='python.exe'" |
    Where-Object { $_.CommandLine -like "*deckpad.py*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Process -FilePath $s.TargetPath -ArgumentList $s.Arguments -WorkingDirectory $PSScriptRoot
Write-Host "`nDeckPad está funcionando en segundo plano." -ForegroundColor Green
Write-Host "Se abrirá una página con el PIN para la tableta (solo la primera vez).`n"
Start-Sleep -Seconds 3
