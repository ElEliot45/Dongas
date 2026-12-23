# Actualiza este servidor cuando hay cambios en main, sin cortar partidas.
#   -Instalar     crea la tarea programada (cada 5 minutos)
#   -Desinstalar  la quita
#   -Ahora        despliega sin esperar a que terminen las partidas
param([switch]$Instalar, [switch]$Desinstalar, [switch]$Ahora)
$ErrorActionPreference = 'Stop'

$Tarea = 'Dongas - desplegar'
$Estado = 'http://127.0.0.1:8787/estado'
$Repo = Split-Path $PSScriptRoot -Parent
$Log = Join-Path $Repo 'desplegar.log'
$Marca = Join-Path $Repo '.git\desplegado' # último commit desplegado con éxito
Set-Location $Repo

if ($Desinstalar) {
  Unregister-ScheduledTask -TaskName $Tarea -Confirm:$false
  Write-Host 'Tarea quitada.'
  exit 0
}

foreach ($programa in 'git', 'docker') {
  if (-not (Get-Command $programa -ErrorAction SilentlyContinue)) { throw "No encuentro '$programa' en el PATH de Windows." }
}

if ($Instalar) {
  $accion = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory $Repo `
    -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  $reloj = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
  $ajustes = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $Tarea -Action $accion -Trigger $reloj -Settings $ajustes -Force | Out-Null
  Write-Host "Tarea '$Tarea' creada. Registro: $Log"
  exit 0
}

function Anotar($texto) {
  [IO.File]::AppendAllText($Log, "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $texto`r`n")
  Write-Host $texto
}
function Ejecutar($comando) { # con cmd: PowerShell 5.1 toma como error lo que git y docker escriben en stderr
  cmd /c "$comando >> `"$Log`" 2>&1"
  if ($LASTEXITCODE -ne 0) { throw "falló: $comando" }
}

if ((Test-Path $Log) -and (Get-Item $Log).Length -gt 1MB) { Move-Item $Log "$Log.1" -Force }

try {
  Ejecutar 'git fetch -q origin main'
  $nuevo = git rev-parse origin/main
  $actual = if (Test-Path $Marca) { (Get-Content $Marca -Raw).Trim() }
  if ($nuevo -eq $actual -and -not $Ahora) { exit 0 }

  # Si no contesta (apagado o versión sin /estado) no hay partida que cuidar
  $jugando = try { (Invoke-RestMethod $Estado -TimeoutSec 5).jugadores } catch { 0 }
  if ($jugando -gt 0 -and -not $Ahora) { Anotar "$($nuevo.Substring(0, 7)) espera: $jugando jugando"; exit 0 }

  Anotar "Desplegando $($nuevo.Substring(0, 7))"
  Ejecutar 'git merge --ff-only origin/main'
  Ejecutar 'docker compose up -d --build --wait dongas'
  Ejecutar 'docker compose up -d' # el túnel, si su configuración cambió
  Set-Content $Marca $nuevo -Encoding ascii
  Anotar 'Listo'
} catch {
  Anotar "ERROR $_"
  exit 1
}
# Imágenes viejas, solo las de este proyecto
cmd /c 'docker image prune -f --filter label=com.docker.compose.project=dongas >nul 2>&1'
exit 0
