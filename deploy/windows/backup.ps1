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
  - COPIA LOS RESPALDOS FUERA DEL SERVIDOR. Un respaldo guardado en el mismo
    disco que la base de datos no protege del caso más probable: que ese disco
    muera. Con -OffsiteDir o -RcloneRemote la copia sale de la máquina.

.PARAMETER AppRoot
  Carpeta del proyecto (donde está el .env). Si no se indica, el script deduce
  que es la carpeta que está dos niveles por encima de él mismo, que es donde
  vive dentro del proyecto (proyecto\deploy\windows\backup.ps1). Así funciona
  igual en el VPS (C:\iglesia-app) que en cualquier copia local, sin tocar nada.
  Solo hace falta indicarlo si copiaste el script fuera del proyecto.

.PARAMETER BackupRoot
  Dónde dejar los respaldos. Por defecto C:\respaldos. Se crea si no existe.

.PARAMETER RetentionDays
  Cuántos días conservar. Por defecto 30.

.PARAMETER OffsiteDir
  Carpeta de un cliente de nube que sincroniza sola (Google Drive para
  escritorio, OneDrive, Dropbox). Es la opción más simple: el script copia ahí
  y el cliente lo sube. Ejemplo:
    "C:\Users\iglesia\Mi unidad\respaldos-iglesia"

.PARAMETER RcloneRemote
  Destino de rclone, si prefieres subir sin instalar el cliente de la nube.
  Ejemplo: "gdrive:respaldos-iglesia". Requiere rclone configurado
  (rclone config). Sirve para Google Drive, OneDrive, Dropbox, S3, R2, B2…

.PARAMETER SkipOffsite
  Salta la copia externa a propósito (por ejemplo, en una prueba). Sin esto y
  sin destino configurado, el script AVISA en vez de terminar en silencio.

.EXAMPLE
  # En el VPS, desde la carpeta del proyecto:
  .\deploy\windows\backup.ps1 -OffsiteDir "C:\Users\iglesia\Mi unidad\respaldos"

  .\backup.ps1 -BackupRoot "D:\respaldos" -RetentionDays 60
  .\backup.ps1 -RcloneRemote "gdrive:respaldos-iglesia"
  .\backup.ps1 -AppRoot "C:\otra-ruta"     # solo si el script no está dentro del proyecto
#>

param(
    [string]$AppRoot = "",
    [string]$BackupRoot = "C:\respaldos",
    [int]$RetentionDays = 30,
    [string]$OffsiteDir = "",
    [string]$RcloneRemote = "",
    [switch]$SkipOffsite
)

$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"

# ---------------------------------------------------------------------------
# Dónde está el proyecto
#
# El script vive en proyecto\deploy\windows\, así que la carpeta del proyecto
# es la de dos niveles arriba. Deducirla en vez de escribirla evita el problema
# clásico: la ruta del VPS (C:\iglesia-app) no es la misma que la de la copia
# local, y un script con la ruta fija respalda la carpeta equivocada —o falla—
# según desde dónde se ejecute.
# ---------------------------------------------------------------------------
if (-not $AppRoot) {
    $guess = Resolve-Path (Join-Path $PSScriptRoot "..\..") -ErrorAction SilentlyContinue
    if ($guess -and (Test-Path (Join-Path $guess "package.json"))) {
        $AppRoot = $guess.Path
    } else {
        # El script se copió fuera del proyecto: se usa la ruta habitual del VPS.
        $AppRoot = "C:\iglesia-app"
    }
}
Write-Host "Proyecto: $AppRoot" -ForegroundColor DarkGray

function Write-Step($t) { Write-Host "==> $t" -ForegroundColor Cyan }

<#
Respaldos anteriores a una fecha.

Ojo con el comodín de la ruta: "Get-ChildItem C:\respaldos -Include *.sql" NO
devuelve nada. -Include solo se aplica si la ruta termina en comodín (o si se
usa -Recurse). Sin el "\*" esta limpieza no borraba absolutamente nada y la
carpeta crecía para siempre en silencio.
#>
function Get-OldBackups {
    param(
        [Parameter(Mandatory)][string]$Directory,
        [Parameter(Mandatory)][datetime]$Cutoff
    )
    Get-ChildItem -Path (Join-Path $Directory '*') -File `
        -Include "db-*.sql", "fotos-*.zip" -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTime -lt $Cutoff }
}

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

# Lo que habrá que copiar fuera del servidor al final.
$created = @($sqlFile)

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
        $created += $zipFile
    }
}

# ---------------------------------------------------------------------------
# Copia fuera del servidor
#
# Esta es la parte que de verdad protege. Todo lo anterior deja el respaldo en
# el MISMO disco que la base de datos: si ese disco falla, se pierden los dos a
# la vez. Aquí la copia sale de la máquina.
#
# Si la copia falla, el script termina con error. Un respaldo externo que falla
# en silencio durante meses es exactamente la situación que se quiere evitar.
# ---------------------------------------------------------------------------
Write-Step "Copiando fuera del servidor"

if ($SkipOffsite) {
    Write-Host "  Saltado a propósito (-SkipOffsite)." -ForegroundColor DarkGray
}
elseif (-not $OffsiteDir -and -not $RcloneRemote) {
    Write-Host "  AVISO: no hay copia externa configurada." -ForegroundColor Yellow
    Write-Host "  Los respaldos están solo en $BackupRoot, en este mismo servidor." -ForegroundColor Yellow
    Write-Host "  Si este disco falla, se pierde todo junto: base de datos y respaldos." -ForegroundColor Yellow
    Write-Host "  Usa -OffsiteDir (carpeta de Google Drive/OneDrive) o -RcloneRemote." -ForegroundColor Yellow
}
else {
    if ($OffsiteDir) {
        if (-not (Test-Path $OffsiteDir)) {
            # No se crea a ciegas: si la ruta no existe suele ser que el cliente
            # de la nube no está instalado o la carpeta cambió de sitio, y
            # crearla dejaría los respaldos en un directorio que nadie sincroniza.
            throw "La carpeta externa no existe: $OffsiteDir. ¿Está instalado el cliente de la nube y con esa ruta?"
        }

        foreach ($file in $created) {
            $name = Split-Path $file -Leaf
            $target = Join-Path $OffsiteDir $name
            Copy-Item -Path $file -Destination $target -Force

            # Comprobar el tamaño: una copia a medias en una carpeta que se
            # sincroniza es un respaldo inservible que parece bueno.
            $originalSize = (Get-Item $file).Length
            $copiedSize = (Get-Item $target).Length
            if ($copiedSize -ne $originalSize) {
                throw "La copia de $name salió incompleta ($copiedSize de $originalSize bytes)."
            }
            Write-Host ("  OK: {0} -> {1}" -f $name, $OffsiteDir) -ForegroundColor Green
        }

        # Misma retención fuera que dentro, para que no crezca sin límite.
        $oldOff = Get-OldBackups -Directory $OffsiteDir -Cutoff (Get-Date).AddDays(-$RetentionDays)
        if ($oldOff) {
            $oldOff | Remove-Item -Force
            Write-Host "  Borrados fuera: $($oldOff.Count)" -ForegroundColor DarkGray
        }
    }

    if ($RcloneRemote) {
        $rclone = Get-Command rclone.exe -ErrorAction SilentlyContinue
        if (-not $rclone) { throw "No encuentro rclone.exe. Instálalo y configúralo con 'rclone config'." }

        foreach ($file in $created) {
            $name = Split-Path $file -Leaf
            & $rclone.Source copyto $file "$RcloneRemote/$name"
            if ($LASTEXITCODE -ne 0) { throw "rclone falló al subir $name (código $LASTEXITCODE)." }
            Write-Host ("  OK: {0} -> {1}" -f $name, $RcloneRemote) -ForegroundColor Green
        }

        # rclone borra por antigüedad con su propio filtro de edad.
        & $rclone.Source delete $RcloneRemote --min-age "${RetentionDays}d"
        if ($LASTEXITCODE -ne 0) {
            # Que falle la limpieza no invalida el respaldo recién subido.
            Write-Host "  Aviso: no se pudieron borrar los respaldos viejos del destino remoto." -ForegroundColor Yellow
        }
    }
}

# ---------------------------------------------------------------------------
# Limpieza de respaldos viejos
# ---------------------------------------------------------------------------
Write-Step "Borrando respaldos de más de $RetentionDays días"
$cutoff = (Get-Date).AddDays(-$RetentionDays)
$old = Get-OldBackups -Directory $BackupRoot -Cutoff $cutoff
if ($old) {
    $old | Remove-Item -Force
    Write-Host "  Borrados: $($old.Count)" -ForegroundColor DarkGray
} else {
    Write-Host "  Nada que borrar." -ForegroundColor DarkGray
}

Write-Host ""
if ($OffsiteDir -or $RcloneRemote) {
    Write-Host "Respaldo completo en $BackupRoot y copiado fuera del servidor." -ForegroundColor Green
} else {
    Write-Host "Respaldo completo en $BackupRoot (SOLO en este servidor)." -ForegroundColor Yellow
}
Get-ChildItem $BackupRoot -File | Sort-Object LastWriteTime -Descending | Select-Object -First 5 Name, @{n='KB';e={[math]::Round($_.Length/1KB)}}, LastWriteTime | Format-Table -AutoSize
