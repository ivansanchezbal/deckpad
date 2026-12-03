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
Write-Host "Configurando el firewall (acepta el aviso de Windows)..."
$public = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object NetworkCategory -eq "Public")
$makePrivate = $false
foreach ($n in $public) {
    $r = Read-Host "Tu red '$($n.Name)' está como PÚBLICA y Windows bloqueará la tableta. ¿La paso a PRIVADA? (S/N)"
    if ($r -match '^[sS]') { $makePrivate = $true }
}
$elev = @'
$ErrorActionPreference = "SilentlyContinue"
Get-NetFirewallRule -DisplayName "DeckPad*" | Remove-NetFirewallRule
# Reglas de BLOQUEO de entrada que Windows crea si se cancela su aviso para Python
# (el .venv lanza el python base, así que pueden apuntar a cualquiera de los dos)
Get-NetFirewallApplicationFilter |
    Where-Object { $_.Program -like "__AGENT__*" -or $_.Program -like "*\python.exe" -or $_.Program -like "*\pythonw.exe" } |
    Get-NetFirewallRule | Where-Object { $_.Action -eq "Block" -and $_.Direction -eq "Inbound" } | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName "DeckPad TCP" -Direction Inbound -Protocol TCP -LocalPort 8765 -Action Allow -Profile Private,Domain | Out-Null
New-NetFirewallRule -DisplayName "DeckPad UDP" -Direction Inbound -Protocol UDP -LocalPort 8766 -Action Allow -Profile Private,Domain | Out-Null
if (__PRIVATE__) { Get-NetConnectionProfile | Where-Object NetworkCategory -eq "Public" | Set-NetConnectionProfile -NetworkCategory Private }
'@
$elev = $elev.Replace("__AGENT__", $PSScriptRoot).Replace("__PRIVATE__", $(if ($makePrivate) { '$true' } else { '$false' }))
$enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($elev))
try { Start-Process powershell -Verb RunAs -WindowStyle Hidden -Wait -ArgumentList "-NoProfile -EncodedCommand $enc" }
catch { Write-Host "No se configuró el firewall (aviso cancelado). Vuelve a ejecutar el instalador." -ForegroundColor Yellow }
if ($public.Count -gt 0 -and -not $makePrivate) {
    Write-Host "OJO: con la red como pública la tableta no podrá conectar." -ForegroundColor Yellow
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

# 3b. Vigilante: tarea programada que cada 5 min rearranca el agente si no responde
$pyw = Join-Path $PSScriptRoot ".venv\Scripts\pythonw.exe"
$dp = Join-Path $PSScriptRoot "deckpad.py"
schtasks /Create /F /SC MINUTE /MO 5 /TN "DeckPad vigilante" /TR "`"$pyw`" `"$dp`" --ensure" | Out-Null
Write-Host "Vigilante programado (cada 5 minutos)."

# 4. Arrancar ya (cerrando una instancia anterior si la hay)
Get-CimInstance Win32_Process -Filter "Name='pythonw.exe' OR Name='python.exe'" |
    Where-Object { $_.CommandLine -like "*deckpad.py*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Process -FilePath $s.TargetPath -ArgumentList $s.Arguments -WorkingDirectory $PSScriptRoot
Write-Host "`nDeckPad está funcionando en segundo plano." -ForegroundColor Green
Write-Host "Se abrirá una página con el PIN para la tableta (solo la primera vez).`n"
Start-Sleep -Seconds 3
