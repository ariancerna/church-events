<#
.SYNOPSIS
  Construye la app y la deja corriendo 24/7 como servicios de Windows
  (la app con Node + NSSM, el proxy con Caddy + NSSM).

.DESCRIPTION
  Corre esto DESPUÉS de:
    1. install-prereqs.ps1 (Node, PostgreSQL, Caddy, NSSM ya instalados)
    2. Tener el código del proyecto copiado en -AppRoot
    3. Tener el archivo .env ya configurado ahí dentro (ver .env.example)
    4. Tener Caddyfile copiado en -AppRoot\Caddyfile

  Es seguro volver a correrlo tras actualizar el código: reinstala
  dependencias, reconstruye, migra la base de datos y reinicia los servicios.

.PARAMETER AppRoot
  Carpeta donde está el proyecto. Si no se indica, se deduce de la ubicación
  del propio script (vive en proyecto\deploy\windows\), así que corriéndolo
  desde el proyecto no hay que pasar ninguna ruta, esté donde esté. Solo hace
  falta si copiaste el script fuera; en ese caso se asume C:\iglesia-app.

.PARAMETER Seed
  Si se pasa, corre el seed del administrador inicial (usa las variables
  SEED_ADMIN_* del .env). El seed nunca pisa una contraseña ya existente, así
  que es seguro dejarlo puesto incluso en actualizaciones posteriores.

.EXAMPLE
  # Primera vez:
  .\deploy\windows\setup-app.ps1 -Seed

  # Actualizaciones posteriores (tras un `git pull`):
  cd C:\iglesia-app
  .\deploy\windows\setup-app.ps1
#>

param(
    [string]$AppRoot = "",
    [switch]$Seed
)

$ErrorActionPreference = "Stop"

# El script vive en proyecto\deploy\windows\: la carpeta del proyecto es la de
# dos niveles arriba. Deducirla evita depender de que el VPS use exactamente
# C:\iglesia-app y de acordarse de pasar -AppRoot.
if (-not $AppRoot) {
    $guess = Resolve-Path (Join-Path $PSScriptRoot "..\..") -ErrorAction SilentlyContinue
    if ($guess -and (Test-Path (Join-Path $guess "package.json"))) {
        $AppRoot = $guess.Path
    } else {
        $AppRoot = "C:\iglesia-app"
    }
}
Write-Host "Proyecto: $AppRoot" -ForegroundColor DarkGray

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
    Write-Host "Corre este script como Administrador." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path "$AppRoot\package.json")) {
    Write-Host "No encuentro $AppRoot\package.json. Copia el proyecto ahí antes de seguir." -ForegroundColor Red
    exit 1
}
if (-not (Test-Path "$AppRoot\.env")) {
    Write-Host "Falta $AppRoot\.env. Copia .env.example a .env y complétalo antes de seguir." -ForegroundColor Red
    exit 1
}

$nssm = "C:\iglesia-tools\nssm\win64\nssm.exe"
if (-not (Test-Path $nssm)) {
    Write-Host "No encuentro NSSM en $nssm. Corre install-prereqs.ps1 primero." -ForegroundColor Red
    exit 1
}

Set-Location $AppRoot

<#
  Aborta si un comando externo falla.

  Hace falta explícitamente: $ErrorActionPreference NO detiene el script
  cuando un .exe o un .cmd (npm, prisma) devuelve un código distinto de cero.
  Sin esto, un build fallido pasaba desapercibido y el servicio se reiniciaba
  con el código viejo — parecía que el despliegue había funcionado.
#>
function Invoke-Step {
    param([Parameter(Mandatory)][string]$Titulo, [Parameter(Mandatory)][scriptblock]$Comando)
    Write-Step $Titulo
    & $Comando
    if ($LASTEXITCODE -ne 0) {
        Write-Host ""
        Write-Host "FALLO: '$Titulo' terminó con código $LASTEXITCODE." -ForegroundColor Red
        Write-Host "El despliegue se detiene aquí. La app sigue corriendo la versión anterior." -ForegroundColor Red
        exit 1
    }
}

# ---------------------------------------------------------------------------
# Detener la app ANTES de construir.
#
# Si el servicio sigue corriendo, tiene bloqueado query_engine-windows.dll.node
# y "prisma generate" falla con EPERM al intentar reemplazarlo.
# ---------------------------------------------------------------------------
$appServiceExists = Get-Service -Name "IglesiaApp" -ErrorAction SilentlyContinue
if ($appServiceExists -and $appServiceExists.Status -ne "Stopped") {
    Write-Step "Deteniendo IglesiaApp para poder reconstruir"
    & $nssm stop IglesiaApp confirm | Out-Null
    # Dar tiempo a que Windows libere el archivo del motor de Prisma.
    for ($i = 0; $i -lt 15; $i++) {
        Start-Sleep -Milliseconds 500
        if ((Get-Service IglesiaApp).Status -eq "Stopped") { break }
    }
    Write-Host "  Detenido." -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# Dependencias, build y migraciones
# ---------------------------------------------------------------------------
Invoke-Step "Instalando dependencias (npm install)" { npm install }
Invoke-Step "Construyendo la app (npm run build)" { npm run build }
Invoke-Step "Aplicando migraciones de la base de datos" { npm run db:deploy }

if ($Seed) {
    Invoke-Step "Creando/verificando el administrador inicial" { npm run db:seed }
}

# ---------------------------------------------------------------------------
# Servicio de la app (Node / next start), con NSSM
# ---------------------------------------------------------------------------
Write-Step "Configurando el servicio de la app (IglesiaApp)"

$npmCmd = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npmCmd) { $npmCmd = "C:\Program Files\nodejs\npm.cmd" }

$appService = Get-Service -Name "IglesiaApp" -ErrorAction SilentlyContinue
if ($appService) {
    Write-Host "  El servicio ya existe: se detiene para actualizar."
    & $nssm stop IglesiaApp confirm | Out-Null
} else {
    & $nssm install IglesiaApp $npmCmd start
}

& $nssm set IglesiaApp AppDirectory $AppRoot
& $nssm set IglesiaApp AppStdout "$AppRoot\logs\app.log"
& $nssm set IglesiaApp AppStderr "$AppRoot\logs\app-error.log"
& $nssm set IglesiaApp AppRotateFiles 1
& $nssm set IglesiaApp AppRotateBytes 10485760
& $nssm set IglesiaApp AppEnvironmentExtra "NODE_ENV=production"
& $nssm set IglesiaApp Start SERVICE_AUTO_START

# Que la app espere a que Postgres esté arriba antes de arrancar.
$pgService = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($pgService) {
    & $nssm set IglesiaApp DependOnService $pgService.Name
    Write-Host "  Dependencia configurada: espera a '$($pgService.Name)'."
}

Start-Service IglesiaApp
Write-Host "  Servicio IglesiaApp iniciado." -ForegroundColor Green

# ---------------------------------------------------------------------------
# Servicio de Caddy (proxy inverso + HTTPS automático)
# ---------------------------------------------------------------------------
Write-Step "Configurando el servicio de Caddy"

if (-not (Test-Path "$AppRoot\Caddyfile")) {
    Write-Host "  No hay Caddyfile en $AppRoot. Copia deploy\windows\Caddyfile ahí (ajusta el dominio si hace falta) y vuelve a correr este script." -ForegroundColor Yellow
} else {
    # install-prereqs.ps1 lo deja en esta ruta fija; si no está ahí, se prueba
    # el PATH por si se instaló de otra forma.
    $caddyExe = "C:\iglesia-tools\caddy\caddy.exe"
    if (-not (Test-Path $caddyExe)) {
        $caddyExe = (Get-Command caddy.exe -ErrorAction SilentlyContinue).Source
    }

    if (-not $caddyExe -or -not (Test-Path $caddyExe)) {
        Write-Host "  No encuentro caddy.exe. Corre install-prereqs.ps1 primero, o abre una terminal nueva (el PATH puede no estar actualizado en esta sesión)." -ForegroundColor Yellow
    } else {
        $caddyService = Get-Service -Name "Caddy" -ErrorAction SilentlyContinue
        if ($caddyService) {
            Write-Host "  El servicio ya existe: se detiene para actualizar."
            & $nssm stop Caddy confirm | Out-Null
        } else {
            # Se instala solo con la ruta al ejecutable; los argumentos se fijan
            # aparte con "set AppParameters" para no depender de cómo NSSM
            # reconstruya un argumento compuesto pasado en el "install".
            & $nssm install Caddy $caddyExe
        }
        & $nssm set Caddy AppParameters "run --config `"$AppRoot\Caddyfile`""
        & $nssm set Caddy AppDirectory $AppRoot
        & $nssm set Caddy AppStdout "$AppRoot\logs\caddy.log"
        & $nssm set Caddy AppStderr "$AppRoot\logs\caddy-error.log"
        & $nssm set Caddy Start SERVICE_AUTO_START

        Start-Service Caddy
        Write-Host "  Servicio Caddy iniciado." -ForegroundColor Green
    }
}

# ---------------------------------------------------------------------------
# Firewall
# ---------------------------------------------------------------------------
Write-Step "Abriendo los puertos 80 y 443 en el firewall"
if (-not (Get-NetFirewallRule -DisplayName "Iglesia HTTP" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "Iglesia HTTP" -Direction Inbound -LocalPort 80 -Protocol TCP -Action Allow | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName "Iglesia HTTPS" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "Iglesia HTTPS" -Direction Inbound -LocalPort 443 -Protocol TCP -Action Allow | Out-Null
}

Write-Step "Listo"
Write-Host @"
Servicios:
  Get-Service IglesiaApp, Caddy, postgresql*

Logs:
  $AppRoot\logs\app.log / app-error.log
  $AppRoot\logs\caddy.log / caddy-error.log

Si el DNS de inscripciones.jesucristofuentedevida.org ya apunta a la IP
pública de este servidor, en un rato debería responder en:
  https://inscripciones.jesucristofuentedevida.org
(Caddy pide el certificado solo, la primera vez que alguien entra o al
arrancar el servicio.)
"@ -ForegroundColor Green
