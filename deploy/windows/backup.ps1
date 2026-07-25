<#
.SYNOPSIS
  Respaldo de la base de datos y de las fotos. Pensado para correr solo, todos
  los días, desde el Programador de tareas de Windows.

.DESCRIPTION
  Puntos importantes de este script:

  - Usa "pg_dump -f archivo" en vez de redirección con ">". En Windows
    PowerShell 5.1, ">" guarda en UTF-16, lo que produce un .sql corrupto que
    psql no puede restaurar. Dejando que pg_dump escriba el archivo él mismo,
    la codificación es la correcta.
  - Saca la contraseña del DATABASE_URL del .env, así no queda duplicada en dos
    sitios (ni escrita dentro de una tarea programada).
  - Comprueba que el volcado no salga vacío: un respaldo roto que parece bueno
    es peor que no tener respaldo.
  - Borra los respaldos más viejos que -RetentionDays para no llenar el disco.

.PARAMETER AppRoot
  Carpeta del proyecto (donde está el .env). Por defecto C:\iglesia-app.

.PARAMETER BackupRoot
  Dónde dejar los respaldos. Por defecto C:\respaldos. Se crea si no existe.

.PARAMETER RetentionDays
  Cuántos días conservar. Por defecto 30.

.EXAMPLE
  .\backup.ps1
  .\backup.ps1 -BackupRoot "D:\respaldos" -RetentionDays 60
#>

param(
    [string]$AppRoot = "C:\iglesia-app",
    [string]$BackupRoot = "C:\respaldos",
    [int]$RetentionDays = 30
)

$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"

function Write-Step($t) { Write-Host "==> $t" -ForegroundColor Cyan }

# ---------------------------------------------------------------------------
# Leer la conexión desde el .env (una sola fuente de verdad para la contraseña)
# ---------------------------------------------------------------------------
$envFile = Join-Path $AppRoot ".env"
if (-not (Test-Path $envFile)) { throw "No encuentro $envFile" }

$dbLine = Select-String -Path $envFile -Pattern '^\s*DATABASE_URL\s*=' | Select-Object -First 1
if (-not $dbLine) { throw "No hay DATABASE_URL en $envFile" }

$dbUrl = ($dbLine.Line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")

# postgresql://usuario:clave@host:puerto/basededatos?params
if ($dbUrl -notmatch '^postgres(?:ql)?://([^:]+):([^@]+)@([^:/]+):(\d+)/([^?]+)') {
    throw "No pude interpretar DATABASE_URL. Formato esperado: postgresql://usuario:clave@host:puerto/base"
}
$dbUser = $Matches[1]
$dbPass = [Uri]::UnescapeDataString($Matches[2])
$dbHost = $Matches[3]
$dbPort = $Matches[4]
$dbName = $Matches[5]

# ---------------------------------------------------------------------------
# Localizar pg_dump (la versión instalada puede variar)
# ---------------------------------------------------------------------------
$pgDump = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\pg_dump.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
if (-not $pgDump) {
    $cmd = Get-Command pg_dump.exe -ErrorAction SilentlyContinue
    if ($cmd) { $pgDump = Get-Item $cmd.Source }
}
if (-not $pgDump) { throw "No encuentro pg_dump.exe. ¿Está instalado PostgreSQL?" }

New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null

# ---------------------------------------------------------------------------
# Base de datos
# ---------------------------------------------------------------------------
Write-Step "Respaldando la base de datos '$dbName'"
$sqlFile = Join-Path $BackupRoot "db-$stamp.sql"

$env:PGPASSWORD = $dbPass
try {
    # -f deja que pg_dump escriba el archivo: nada de redirección de PowerShell.
    & $pgDump.FullName -U $dbUser -h $dbHost -p $dbPort -f $sqlFile $dbName
    if ($LASTEXITCODE -ne 0) { throw "pg_dump terminó con código $LASTEXITCODE" }
} finally {
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

if (-not (Test-Path $sqlFile)) { throw "pg_dump no generó ningún archivo." }
$sqlSize = (Get-Item $sqlFile).Length
if ($sqlSize -lt 1KB) { throw "El volcado pesa solo $sqlSize bytes: algo salió mal." }

# Comprobación de cordura: un dump real empieza con comentarios de pg_dump.
$head = Get-Content $sqlFile -TotalCount 5 -ErrorAction SilentlyContinue
if (-not ($head -join "`n").Contains("PostgreSQL database dump")) {
    throw "El archivo no parece un volcado de PostgreSQL válido. Revísalo: $sqlFile"
}
Write-Host ("  OK: {0} ({1:N0} KB)" -f (Split-Path $sqlFile -Leaf), ($sqlSize / 1KB)) -ForegroundColor Green

# ---------------------------------------------------------------------------
# Fotos (solo si se usa el modo disco y ya hay alguna)
# ---------------------------------------------------------------------------
Write-Step "Respaldando las fotos"
$uploadsDir = Join-Path $AppRoot "uploads"
if (-not (Test-Path $uploadsDir)) {
    Write-Host "  No hay carpeta 'uploads' todavía (nadie ha subido fotos). Se salta." -ForegroundColor DarkGray
} else {
    $photoCount = (Get-ChildItem $uploadsDir -Recurse -File -ErrorAction SilentlyContinue | Measure-Object).Count
    if ($photoCount -eq 0) {
        Write-Host "  La carpeta 'uploads' está vacía. Se salta." -ForegroundColor DarkGray
    } else {
        $zipFile = Join-Path $BackupRoot "fotos-$stamp.zip"
        Compress-Archive -Path (Join-Path $uploadsDir "*") -DestinationPath $zipFile -Force
        $zipSize = (Get-Item $zipFile).Length
        Write-Host ("  OK: {0} ({1} fotos, {2:N0} KB)" -f (Split-Path $zipFile -Leaf), $photoCount, ($zipSize / 1KB)) -ForegroundColor Green
    }
}

# ---------------------------------------------------------------------------
# Limpieza de respaldos viejos
# ---------------------------------------------------------------------------
Write-Step "Borrando respaldos de más de $RetentionDays días"
$cutoff = (Get-Date).AddDays(-$RetentionDays)
$old = Get-ChildItem $BackupRoot -File -Include "db-*.sql", "fotos-*.zip" -ErrorAction SilentlyContinue |
    Where-Object { $_.LastWriteTime -lt $cutoff }
if ($old) {
    $old | Remove-Item -Force
    Write-Host "  Borrados: $($old.Count)" -ForegroundColor DarkGray
} else {
    Write-Host "  Nada que borrar." -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "Respaldo completo en $BackupRoot" -ForegroundColor Green
Get-ChildItem $BackupRoot -File | Sort-Object LastWriteTime -Descending | Select-Object -First 5 Name, @{n='KB';e={[math]::Round($_.Length/1KB)}}, LastWriteTime | Format-Table -AutoSize
