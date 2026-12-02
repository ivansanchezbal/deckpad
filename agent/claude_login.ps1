# Instala Claude Code (si falta), lo añade al PATH e inicia sesión.
# Lo necesitan los widgets "Plan Claude" y "Claude Code hoy" de DeckPad.
$ErrorActionPreference = "Continue"
$bin = Join-Path $env:USERPROFILE ".local\bin"
$exe = Join-Path $bin "claude.exe"

if (-not (Test-Path $exe)) {
    Write-Host "Instalando Claude Code..." -ForegroundColor Cyan
    Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
}
if (-not (Test-Path $exe)) {
    Write-Host "No se pudo instalar Claude Code. Haz una captura de esta ventana." -ForegroundColor Red
    Read-Host "Pulsa Enter para cerrar"
    exit 1
}

# Añadir al PATH del usuario (para poder escribir 'claude' en el futuro)
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (($userPath -split ";") -notcontains $bin) {
    [Environment]::SetEnvironmentVariable("Path", ($userPath.TrimEnd(";") + ";" + $bin), "User")
    Write-Host "Claude Code añadido al PATH." -ForegroundColor Green
}

$cred = Join-Path $env:USERPROFILE ".claude\.credentials.json"
if (Test-Path $cred) {
    Write-Host "`nYa tienes sesión iniciada en Claude Code. No hace falta hacer nada más." -ForegroundColor Green
    Read-Host "Pulsa Enter para cerrar"
    exit 0
}

Write-Host ""
Write-Host "Ahora se abre Claude Code:" -ForegroundColor Cyan
Write-Host "  1. Si pregunta por el tema de colores, pulsa Enter."
Write-Host "  2. Elige la opción de tu CUENTA DE CLAUDE (suscripción) con las flechas y Enter."
Write-Host "  3. Se abre el navegador: pulsa Autorizar."
Write-Host "  4. Cuando veas que ha iniciado sesión, cierra esta ventana."
Write-Host ""
& $exe
