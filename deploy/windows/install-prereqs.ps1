<#
.SYNOPSIS
  Instala lo necesario para correr esta app directamente en Windows Server,
  sin Docker: Git, Node.js LTS, PostgreSQL, Caddy y NSSM.

.DESCRIPTION
  Pensado para un Windows Server 2022 recién formateado. Es seguro volver a
  correrlo: si algo ya está instalado, lo detecta y lo salta.

  NO usa winget: en Windows Server el paquete de winget más reciente depende
  de "Windows App Runtime", que casi nunca se instala limpio por sideloading
  manual ahí (es un problema conocido, no un error de configuración). En vez
  de eso, cada programa se descarga directo de la fuente oficial:
    - Node.js:    nodejs.org               (instalador .msi, silencioso)
    - Git:        github.com/git-for-windows/git  (instalador, silencioso)
    - Caddy:      github.com/caddyserver/caddy    (binario portable, sin instalador)
    - PostgreSQL: enterprisedb.com          (instalador, silencioso)
    - NSSM:       nssm.cc                   (binario portable, sin instalador)

  Node, Git y Caddy se resuelven a la ÚLTIMA versión disponible en cada
  corrida (consultando la fuente oficial), así el script no queda
  desactualizado con el tiempo. Si tu VPS no tiene salida a internet hacia
  GitHub, usa los parámetros -GitInstallerUrl / -CaddyZipUrl para darle un
  link ya conocido en vez de que lo busque solo.

.PARAMETER PostgresPassword
  Contraseña para el usuario "postgres" (el superusuario de la base de
  datos). Sin ella, el script descarga el instalador pero no lo corre — lo
  abres tú a mano para elegir la contraseña por el asistente gráfico.

.PARAMETER PostgresInstallerUrl
  Por si el link de EDB que trae el script por defecto deja de funcionar
  (las URLs de descarga de EDB cambian con cada versión). Consigue el link
  actual en https://www.postgresql.org/download/windows/ y pásalo aquí.

.PARAMETER GitInstallerUrl
.PARAMETER CaddyZipUrl
  Igual que arriba, pero para Git y Caddy, por si GitHub no es alcanzable
  desde el VPS o la API de GitHub está limitando las peticiones.

.PARAMETER AppRoot
  Dónde vivirá el proyecto. Este script CREA esa carpeta (aquí la ruta sí
  decide algo: el código todavía no existe). Por defecto C:\iglesia-app.
  Los otros scripts no la necesitan: deducen dónde están a partir de sí mismos.

.EXAMPLE
  # Como administrador, en PowerShell:
  .\install-prereqs.ps1 -PostgresPassword "una-clave-larga-y-aleatoria"
#>

param(
    [string]$PostgresPassword,
    [string]$PostgresInstallerUrl = "https://sbp.enterprisedb.com/getfile.jsp?fileid=1260309", # PostgreSQL 16.x Windows x64, verificado 2026-07
    [string]$GitInstallerUrl,
    [string]$CaddyZipUrl,
    [string]$AppRoot = "C:\iglesia-app"
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# IMPORTANTE: en Windows PowerShell 5.1, Invoke-WebRequest redibuja la barra de
# progreso en cada fragmento recibido, lo que hace que un archivo de cientos de
# MB tarde HORAS en vez de minutos. Apagar el progreso lo acelera muchísimo.
$ProgressPreference = "SilentlyContinue"

function Write-Step($text) {
    Write-Host ""
    Write-Host "==> $text" -ForegroundColor Cyan
}

function Test-IsAdmin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    $p = New-Object Security.Principal.WindowsPrincipal($id)
    return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not (Test-IsAdmin)) {
    Write-Host "Corre este script como Administrador (clic derecho en PowerShell -> Ejecutar como administrador)." -ForegroundColor Red
    exit 1
}

$ToolsRoot = "C:\iglesia-tools"
$DownloadsDir = "$ToolsRoot\downloads"

Write-Step "Creando carpetas base"
New-Item -ItemType Directory -Force -Path $AppRoot | Out-Null
New-Item -ItemType Directory -Force -Path "$AppRoot\logs" | Out-Null
New-Item -ItemType Directory -Force -Path $ToolsRoot | Out-Null
New-Item -ItemType Directory -Force -Path $DownloadsDir | Out-Null

# ---------------------------------------------------------------------------
# Descarga de archivos grandes
#
# Invoke-WebRequest en PowerShell 5.1 es lentísimo para archivos de cientos de
# MB. Se prueba primero BITS (el mismo motor que usa Windows Update: rápido,
# muestra progreso real y se puede reanudar) y, si no está disponible, se cae
# a WebClient, que también es mucho más rápido que Invoke-WebRequest.
# ---------------------------------------------------------------------------
function Get-LargeFile {
    param(
        [Parameter(Mandatory)][string]$Url,
        [Parameter(Mandatory)][string]$OutFile,
        [long]$MinimumBytes = 0
    )

    # Si ya existe y tiene un tamaño creíble, no se vuelve a descargar.
    if (Test-Path $OutFile) {
        $existing = (Get-Item $OutFile).Length
        if ($MinimumBytes -gt 0 -and $existing -ge $MinimumBytes) {
            Write-Host ("  Ya estaba descargado ({0:N0} MB), se reutiliza." -f ($existing / 1MB)) -ForegroundColor DarkGray
            return
        }
        Write-Host ("  Hay una descarga incompleta ({0:N0} MB), se borra y se reintenta." -f ($existing / 1MB)) -ForegroundColor Yellow
        Remove-Item $OutFile -Force
    }

    $started = Get-Date

    try {
        Import-Module BitsTransfer -ErrorAction Stop
        Write-Host "  Descargando con BITS (se puede reanudar si se corta)..."
        Start-BitsTransfer -Source $Url -Destination $OutFile -Description "Descarga de $([IO.Path]::GetFileName($OutFile))" -ErrorAction Stop
    } catch {
        Write-Host "  BITS no disponible ($($_.Exception.Message)). Usando WebClient..." -ForegroundColor DarkGray
        $client = New-Object System.Net.WebClient
        try {
            $client.DownloadFile($Url, $OutFile)
        } finally {
            $client.Dispose()
        }
    }

    if (-not (Test-Path $OutFile)) {
        throw "La descarga no produjo ningún archivo en $OutFile"
    }

    $size = (Get-Item $OutFile).Length
    if ($MinimumBytes -gt 0 -and $size -lt $MinimumBytes) {
        Remove-Item $OutFile -Force
        throw ("El archivo descargado pesa solo {0:N0} MB, se esperaban al menos {1:N0} MB. Puede ser una página de error en vez del instalador." -f ($size / 1MB), ($MinimumBytes / 1MB))
    }

    $secs = [math]::Max(((Get-Date) - $started).TotalSeconds, 1)
    Write-Host ("  Listo: {0:N0} MB en {1:N0}s ({2:N1} MB/s)" -f ($size / 1MB), $secs, ($size / 1MB / $secs)) -ForegroundColor Green
}

function Get-GitHubLatestAsset($repo, $namePattern) {
    $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/releases/latest" -Headers @{ "User-Agent" = "iglesia-app-setup" }
    $asset = $release.assets | Where-Object { $_.name -match $namePattern } | Select-Object -First 1
    if (-not $asset) {
        throw "No encontré ningún archivo que coincida con '$namePattern' en el último release de $repo."
    }
    return $asset.browser_download_url
}

# ---------------------------------------------------------------------------
# Node.js LTS
# ---------------------------------------------------------------------------
Write-Step "Node.js"
if (Get-Command node -ErrorAction SilentlyContinue) {
    Write-Host "  Ya está instalado: $(node --version)" -ForegroundColor DarkGray
} else {
    Write-Host "  Buscando la última versión LTS..."
    $index = Invoke-RestMethod -Uri "https://nodejs.org/dist/index.json"
    $latestLts = $index | Where-Object { $_.lts -ne $false } | Select-Object -First 1
    $nodeUrl = "https://nodejs.org/dist/{0}/node-{0}-x64.msi" -f $latestLts.version
    $nodeMsi = Join-Path $DownloadsDir ("node-{0}-x64.msi" -f $latestLts.version)

    Write-Host "  Descargando Node.js $($latestLts.version)..."
    Get-LargeFile -Url $nodeUrl -OutFile $nodeMsi -MinimumBytes 20MB

    Write-Host "  Instalando (silencioso)..."
    Start-Process "msiexec.exe" -ArgumentList @("/i", "`"$nodeMsi`"", "/quiet", "/norestart") -Wait

    Write-Host "  Node.js instalado." -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# Git
# ---------------------------------------------------------------------------
Write-Step "Git"
if (Get-Command git -ErrorAction SilentlyContinue) {
    Write-Host "  Ya está instalado: $(git --version)" -ForegroundColor DarkGray
} else {
    if (-not $GitInstallerUrl) {
        Write-Host "  Buscando la última versión en GitHub..."
        $GitInstallerUrl = Get-GitHubLatestAsset "git-for-windows/git" "-64-bit\.exe$"
    }
    $gitExe = "$DownloadsDir\git-installer.exe"
    Write-Host "  Descargando: $GitInstallerUrl"
    Get-LargeFile -Url $GitInstallerUrl -OutFile $gitExe -MinimumBytes 40MB

    Write-Host "  Instalando (silencioso)..."
    Start-Process $gitExe -ArgumentList @("/VERYSILENT", "/NORESTART", "/NOCANCEL", "/SP-", "/SUPPRESSMSGBOXES") -Wait

    Write-Host "  Git instalado." -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# Caddy (binario portable, sin instalador)
# ---------------------------------------------------------------------------
Write-Step "Caddy"
$caddyDir = "$ToolsRoot\caddy"
$caddyExePath = "$caddyDir\caddy.exe"
if (Test-Path $caddyExePath) {
    Write-Host "  Ya está descargado en $caddyExePath" -ForegroundColor DarkGray
} else {
    if (-not $CaddyZipUrl) {
        Write-Host "  Buscando la última versión en GitHub..."
        $CaddyZipUrl = Get-GitHubLatestAsset "caddyserver/caddy" "windows_amd64\.zip$"
    }
    $caddyZip = "$DownloadsDir\caddy-windows-amd64.zip"
    Write-Host "  Descargando: $CaddyZipUrl"
    Get-LargeFile -Url $CaddyZipUrl -OutFile $caddyZip -MinimumBytes 10MB

    New-Item -ItemType Directory -Force -Path $caddyDir | Out-Null
    Expand-Archive -Path $caddyZip -DestinationPath $caddyDir -Force

    if (-not (Test-Path $caddyExePath)) {
        throw "Se descomprimió Caddy pero no encuentro $caddyExePath. Revisa el contenido de $caddyDir."
    }

    # Se agrega la carpeta al PATH del sistema para poder escribir "caddy" a
    # secas en cualquier terminal (no es obligatorio: setup-app.ps1 siempre
    # usa la ruta completa igual).
    $machinePath = [Environment]::GetEnvironmentVariable("PATH", "Machine")
    if ($machinePath -notlike "*$caddyDir*") {
        [Environment]::SetEnvironmentVariable("PATH", "$machinePath;$caddyDir", "Machine")
    }

    Write-Host "  Caddy listo en $caddyExePath" -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# NSSM (para correr la app y Caddy como servicios de Windows)
# ---------------------------------------------------------------------------
Write-Step "NSSM"
$nssmDir = "$ToolsRoot\nssm"
if (Test-Path "$nssmDir\win64\nssm.exe") {
    Write-Host "  Ya está descargado." -ForegroundColor DarkGray
} else {
    try {
        $zipPath = "$DownloadsDir\nssm.zip"
        Get-LargeFile -Url "https://nssm.cc/release/nssm-2.24.zip" -OutFile $zipPath
        Expand-Archive -Path $zipPath -DestinationPath "$DownloadsDir\nssm-extract" -Force
        New-Item -ItemType Directory -Force -Path $nssmDir | Out-Null
        Copy-Item "$DownloadsDir\nssm-extract\nssm-2.24\*" $nssmDir -Recurse -Force
        Remove-Item $zipPath, "$DownloadsDir\nssm-extract" -Recurse -Force
        Write-Host "  NSSM listo en $nssmDir\win64\nssm.exe" -ForegroundColor Green
    } catch {
        Write-Host @"
  No se pudo descargar NSSM automáticamente ($($_.Exception.Message)).
  Descárgalo a mano desde https://nssm.cc/download y descomprímelo en
  $nssmDir (de forma que quede $nssmDir\win64\nssm.exe).
"@ -ForegroundColor Yellow
    }
}

# ---------------------------------------------------------------------------
# PostgreSQL
# ---------------------------------------------------------------------------
Write-Step "PostgreSQL"
$pgInstalled = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue
if ($pgInstalled) {
    Write-Host "  Ya hay un servicio de PostgreSQL instalado ($($pgInstalled.Name)), se salta." -ForegroundColor DarkGray
} else {
    $pgInstaller = "$DownloadsDir\postgresql-installer.exe"
    # ~350 MB. El -MinimumBytes evita quedarse con una descarga a medias: si el
    # archivo existente es más chico, lo borra y lo baja de nuevo.
    Write-Host "  Instalador de PostgreSQL 16 (~350 MB)..."
    Get-LargeFile -Url $PostgresInstallerUrl -OutFile $pgInstaller -MinimumBytes 300MB

    if ($PostgresPassword) {
        Write-Host "  Instalando PostgreSQL en modo silencioso..."
        Start-Process -FilePath $pgInstaller -ArgumentList @(
            "--mode", "unattended",
            "--unattendedmodeui", "minimal",
            "--superpassword", $PostgresPassword,
            "--servicename", "postgresql-x64-16",
            "--serverport", "5432"
        ) -Wait
        Write-Host "  PostgreSQL instalado. Usuario: postgres / la contraseña que diste." -ForegroundColor Green
    } else {
        Write-Host @"
  Instalador descargado en: $pgInstaller
  Vuelve a correr este script con -PostgresPassword "tu-clave" para instalarlo
  solo, o ábrelo a mano y sigue el asistente (anota la contraseña que pongas
  para el usuario "postgres" y el puerto, por defecto 5432).
"@ -ForegroundColor Yellow
    }
}

Write-Step "Listo"
Write-Host @"
Cierra esta ventana de PowerShell y abre una nueva para que el PATH tome los
programas recién instalados (git, node, caddy).

Siguiente paso: pon el código del proyecto en $AppRoot y sigue con
deploy\windows\setup-app.ps1 — ver DEPLOY-WINDOWS-SERVER.md.
"@ -ForegroundColor Green
