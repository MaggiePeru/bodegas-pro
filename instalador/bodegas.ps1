<#
  BODEGAS PRO - Instalador y herramientas para la computadora de la bodega (Windows 10/11).
  Se abre con los archivos .bat de esta carpeta (piden permiso de administrador solos):
    INSTALAR-EN-BODEGA.bat   -Accion Instalar    Instala o ACTUALIZA (detecta solo si ya estaba instalado)
    RESPALDAR-AHORA.bat      -Accion Respaldar   Saca una copia de seguridad en este momento
    RESTAURAR-RESPALDO.bat   -Accion Restaurar   Recupera los datos de una copia de seguridad
    REINICIAR-SISTEMA.bat    -Accion Reiniciar   Apaga y vuelve a prender el sistema
  Compatible con Windows PowerShell 5.1 (el que trae Windows). Guardado como UTF-8 con BOM.
#>
param([ValidateSet('Instalar', 'Respaldar', 'Restaurar', 'Reiniciar')][string]$Accion = 'Instalar')

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
try { $Host.UI.RawUI.WindowTitle = "Bodegas Pro - $Accion" } catch { }

# ------------------------------------------------------------------ Rutas y nombres
$Destino       = 'C:\BodegasPro'
$Origen        = Split-Path -Parent $PSScriptRoot
$Api           = Join-Path $Destino 'apps\api'
$ArchivoEnv    = Join-Path $Api '.env'
$Registros     = Join-Path $Destino 'registros'
$Respaldos     = Join-Path $Destino 'respaldos'
$DatosInstal   = Join-Path $Destino 'datos-instalacion.txt'
$TareaSistema  = 'Bodegas Pro - Sistema'
$TareaRespaldo = 'Bodegas Pro - Copia de seguridad'
$NombreBD      = 'bodegas_pro'
$UsuarioBD     = 'bodegas'

# ------------------------------------------------------------------ Mensajes
function Paso([string]$n, [string]$t) { Write-Host ''; Write-Host " [$n] $t" -ForegroundColor Cyan }
function Bien([string]$t)  { Write-Host "      OK  $t" -ForegroundColor Green }
function Aviso([string]$t) { Write-Host "      !   $t" -ForegroundColor Yellow }
function Info([string]$t)  { Write-Host "          $t" }
function Fallar([string]$t) {
  Write-Host ''
  Write-Host "      X   $t" -ForegroundColor Red
  Write-Host ''
  Write-Host '      No se cambió nada más. Toma una foto de esta ventana para pedir ayuda.' -ForegroundColor Yellow
  Write-Host "      Registro detallado: $Registros"
  Read-Host '      Presiona Enter para cerrar' | Out-Null
  exit 1
}
function Preguntar([string]$t, [string]$porDefecto) {
  $r = Read-Host "      $t [$porDefecto]"
  if ([string]::IsNullOrWhiteSpace($r)) { return $porDefecto }
  return $r.Trim()
}
function SiNo([string]$t, [bool]$porDefecto) {
  $d = 'N'; if ($porDefecto) { $d = 'S' }
  while ($true) {
    $r = Preguntar "$t (S/N)" $d
    if ($r -match '^[sS]') { return $true }
    if ($r -match '^[nN]') { return $false }
  }
}
function TextoPlano([Security.SecureString]$s) {
  $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}
function PedirClave([string]$t) {
  while ($true) {
    $a = TextoPlano (Read-Host "      $t (mínimo 8 caracteres)" -AsSecureString)
    if ($a.Length -lt 8) { Aviso 'Muy corta. Usa al menos 8 caracteres.'; continue }
    $b = TextoPlano (Read-Host '      Escríbela otra vez' -AsSecureString)
    if ($a -ne $b) { Aviso 'No coinciden. Intenta de nuevo.'; continue }
    return $a
  }
}

# ------------------------------------------------------------------ Utilidades
function Azar([int]$largo) {
  $letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  $b = New-Object byte[] $largo
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return -join ($b | ForEach-Object { $letras[$_ % $letras.Length] })
}
function Hex([int]$bytes) {
  $b = New-Object byte[] $bytes
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return -join ($b | ForEach-Object { $_.ToString('x2') })
}
function GuardarTexto([string]$ruta, [string]$texto) {
  [IO.File]::WriteAllText($ruta, $texto, (New-Object Text.UTF8Encoding $false))
}
function SoloAdministradores([string]$ruta) {
  # SIDs fijos (no dependen del idioma de Windows): S-1-5-32-544 Administradores, S-1-5-18 SYSTEM
  & icacls.exe $ruta /inheritance:r /grant:r '*S-1-5-32-544:F' '*S-1-5-18:F' | Out-Null
}
function LeerEnv {
  $h = @{}
  if (Test-Path $ArchivoEnv) {
    foreach ($linea in [IO.File]::ReadAllLines($ArchivoEnv)) {
      if ($linea -match '^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$') {
        $v = $matches[2]
        if ($v.Length -ge 2 -and (($v.StartsWith("'") -and $v.EndsWith("'")) -or ($v.StartsWith('"') -and $v.EndsWith('"')))) { $v = $v.Substring(1, $v.Length - 2) }
        $h[$matches[1]] = $v
      }
    }
  }
  return $h
}
function ActualizarPath {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
# Ejecuta un programa externo, sin que PowerShell 5.1 confunda sus avisos con errores. Devuelve código y salida.
function Nativo([string]$exe, [string[]]$argumentos) {
  $anterior = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $salida = & $exe @argumentos 2>&1 | ForEach-Object { "$_" }; $codigo = $LASTEXITCODE }
  finally { $ErrorActionPreference = $anterior }
  return @{ Codigo = $codigo; Salida = (($salida | Where-Object { $_ }) -join "`n") }
}
# Ejecuta mostrando la salida en pantalla (para instalaciones largas)
function Visible([string]$exe, [string[]]$argumentos, [string]$carpeta, [string]$mensaje) {
  $anterior = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  Push-Location $carpeta
  try { & $exe @argumentos; $codigo = $LASTEXITCODE } finally { Pop-Location; $ErrorActionPreference = $anterior }
  if ($codigo -ne 0) { Fallar "$mensaje (código $codigo)." }
}
function NodeOk {
  $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not $cmd) { return $false }
  $v = (Nativo $cmd.Source @('-v')).Salida
  if ($v -notmatch '^v(\d+)\.(\d+)') { return $false }
  $a = [int]$matches[1]; $b = [int]$matches[2]
  return ($a -gt 22) -or ($a -eq 22 -and $b -ge 12) -or ($a -eq 20 -and $b -ge 19)
}
function PuertoLibre([int[]]$candidatos) {
  foreach ($p in $candidatos) {
    if (-not (Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue)) { return $p }
  }
  return $null
}
function DireccionesLocales([int]$puerto) {
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)' -and $_.InterfaceAlias -notmatch 'vEthernet|VirtualBox|VMware|WSL|Docker|Bluetooth' } |
    ForEach-Object { "http://$($_.IPAddress):$puerto" }
}

# ------------------------------------------------------------------ Sistema (tareas programadas)
function DetenerSistema {
  if (Get-ScheduledTask -TaskName $TareaSistema -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $TareaSistema -ErrorAction SilentlyContinue
  }
  foreach ($f in @('supervisor.pid', 'servidor.pid')) {
    $ruta = Join-Path $Registros $f
    if (Test-Path $ruta) {
      $id = ([IO.File]::ReadAllText($ruta)).Trim()
      if ($id -match '^\d+$') {
        $p = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue
        if ($p -and $p.ProcessName -eq 'node') { Nativo 'taskkill.exe' @('/PID', $id, '/T', '/F') | Out-Null }
      }
      Remove-Item $ruta -Force -ErrorAction SilentlyContinue
    }
  }
  Start-Sleep -Seconds 2
}
function PuertoWeb { $e = LeerEnv; if ($e['PORT'] -match '^\d+$') { return [int]$e['PORT'] } return 3000 }
function EsperarSistema([int]$segundos) {
  $url = "http://localhost:$(PuertoWeb)/api/configuracion/publica"
  $fin = (Get-Date).AddSeconds($segundos)
  while ((Get-Date) -lt $fin) {
    try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 $url; if ($r.StatusCode -eq 200) { return $true } } catch { }
    Start-Sleep -Seconds 2
  }
  return $false
}
function IniciarSistema {
  Start-ScheduledTask -TaskName $TareaSistema
  if (EsperarSistema 150) { Bien 'Bodegas Pro está funcionando.' }
  else {
    Aviso 'El sistema tarda en responder. Últimas líneas del registro:'
    Get-ChildItem $Registros -Filter 'sistema-*.log' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 |
      ForEach-Object { Get-Content $_.FullName -Tail 15 | ForEach-Object { Info $_ } }
  }
}
function NodeExe { (Get-Command node.exe).Source }

function RegistrarTareas {
  $node = NodeExe
  $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest

  # 1) El sistema: arranca con Windows (antes de que alguien inicie sesión) y se reinicia si se cae
  $accion = New-ScheduledTaskAction -Execute $node -Argument "`"$Api\scripts\supervisor.js`"" -WorkingDirectory $Api
  $ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
  Register-ScheduledTask -TaskName $TareaSistema -Action $accion -Trigger (New-ScheduledTaskTrigger -AtStartup) `
    -Principal $principal -Settings $ajustes -Description 'Mantiene Bodegas Pro funcionando (no lo borres).' -Force | Out-Null

  # 2) Copia de seguridad: todos los días a las 13:00 y 21:30 (si la PC estaba apagada, se hace al prenderla)
  $accionR = New-ScheduledTaskAction -Execute $node -Argument "`"$Api\scripts\respaldo.js`"" -WorkingDirectory $Api
  $ajustesR = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1)
  $disparos = @((New-ScheduledTaskTrigger -Daily -At '13:00'), (New-ScheduledTaskTrigger -Daily -At '21:30'))
  Register-ScheduledTask -TaskName $TareaRespaldo -Action $accionR -Trigger $disparos -Principal $principal `
    -Settings $ajustesR -Description 'Copia de seguridad diaria de Bodegas Pro.' -Force | Out-Null
}

function CrearAccesos([bool]$alIniciarSesion) {
  $shell = New-Object -ComObject WScript.Shell
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $argumentos = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Destino\instalador\abrir.ps1`""
  $icono = "$Destino\instalador\bodegas-pro.ico"
  $lugares = @(
    (Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'Bodegas Pro.lnk'),
    (Join-Path ([Environment]::GetFolderPath('CommonPrograms')) 'Bodegas Pro.lnk')
  )
  $inicio = Join-Path ([Environment]::GetFolderPath('CommonStartup')) 'Bodegas Pro.lnk'
  if ($alIniciarSesion) { $lugares += $inicio } elseif (Test-Path $inicio) { Remove-Item $inicio -Force }
  foreach ($l in $lugares) {
    $a = $shell.CreateShortcut($l)
    $a.TargetPath = $ps; $a.Arguments = $argumentos; $a.WorkingDirectory = $Destino
    $a.IconLocation = $icono; $a.Description = 'Abrir Bodegas Pro'; $a.WindowStyle = 7
    $a.Save()
  }
}

function AbrirFirewall([int]$puerto) {
  Get-NetFirewallRule -DisplayName 'Bodegas Pro*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue
  New-NetFirewallRule -DisplayName 'Bodegas Pro (celulares y tablets)' -Direction Inbound -Protocol TCP -LocalPort $puerto `
    -Action Allow -Profile Private, Domain | Out-Null
  $publicas = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' -and $_.IPv4Connectivity -ne 'Disconnected' })
  foreach ($red in $publicas) {
    Aviso "La red '$($red.Name)' está como PÚBLICA: Windows no dejará entrar a los celulares y tablets."
    if (SiNo "¿Es la red (Wi-Fi o cable) de la bodega? ¿La marco como PRIVADA?" $true) {
      Set-NetConnectionProfile -InterfaceIndex $red.InterfaceIndex -NetworkCategory Private
      Bien "La red '$($red.Name)' ahora es privada."
    }
  }
}

# ------------------------------------------------------------------ PostgreSQL
function PostgresInstalado {
  $s = Get-CimInstance Win32_Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'postgresql*' } | Sort-Object Name -Descending | Select-Object -First 1
  if (-not $s) { return $null }
  if ($s.PathName -notmatch '^"?(.+?\\bin)\\pg_ctl\.exe') { return $null }
  $bin = $matches[1]
  $puerto = 5432
  if ($s.PathName -match '-D\s+"([^"]+)"') {
    $conf = Join-Path $matches[1] 'postgresql.conf'
    if (Test-Path $conf) {
      $linea = Select-String -Path $conf -Pattern '^\s*port\s*=\s*(\d+)' | Select-Object -First 1
      if ($linea) { $puerto = [int]$linea.Matches[0].Groups[1].Value }
    }
  }
  return @{ Servicio = $s.Name; Bin = $bin; Puerto = $puerto; Estado = $s.State }
}
function Psql($pg, [string]$sql) {
  $env:PGPASSWORD = $pg.Clave
  try { return Nativo (Join-Path $pg.Bin 'psql.exe') @('-h', 'localhost', '-p', "$($pg.Puerto)", '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', $sql) }
  finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
}
function PrepararPostgres {
  $pg = PostgresInstalado
  if ($pg) {
    Bien "PostgreSQL ya está instalado en esta computadora (puerto $($pg.Puerto))."
    if ($pg.Estado -ne 'Running') { Start-Service -Name $pg.Servicio }
    for ($i = 1; $i -le 3; $i++) {
      $pg.Clave = TextoPlano (Read-Host '      Escribe la contraseña del usuario "postgres" de ESE PostgreSQL' -AsSecureString)
      if ((Psql $pg 'SELECT 1').Codigo -eq 0) { $pg.Nuevo = $false; return $pg }
      Aviso 'Contraseña incorrecta.'
    }
    Fallar 'No se pudo entrar al PostgreSQL que ya estaba instalado. Pide la contraseña a quien lo instaló.'
  }
  if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) {
    Fallar 'Falta "Instalador de aplicación" (winget). Actualízalo desde Microsoft Store, o instala PostgreSQL 16 desde https://www.postgresql.org/download/windows/ y vuelve a abrir este instalador.'
  }
  $puerto = PuertoLibre @(5432, 5433, 5434, 5435, 5436)
  if (-not $puerto) { Fallar 'No hay un puerto libre para PostgreSQL (5432 a 5436).' }
  $clave = Azar 24
  Info 'Descargando e instalando PostgreSQL 16 (unos minutos; no cierres esta ventana)...'
  $override = "--mode unattended --unattendedmodeui none --superpassword $clave --serverport $puerto"
  Visible 'winget.exe' @('install', '--id', 'PostgreSQL.PostgreSQL.16', '--exact', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--override', $override) $env:TEMP 'No se pudo instalar PostgreSQL'
  $pg = PostgresInstalado
  if (-not $pg) { Fallar 'PostgreSQL se instaló pero no aparece su servicio. Reinicia la computadora y vuelve a abrir el instalador.' }
  if ($pg.Estado -ne 'Running') { Start-Service -Name $pg.Servicio }
  $pg.Clave = $clave; $pg.Nuevo = $true
  if ((Psql $pg 'SELECT 1').Codigo -ne 0) { Fallar 'PostgreSQL se instaló pero no acepta la conexión.' }
  Bien "PostgreSQL 16 instalado (puerto $($pg.Puerto))."
  return $pg
}
function PrepararBaseDeDatos($pg) {
  $claveApp = Azar 28
  $existeRol = (Psql $pg "SELECT 1 FROM pg_roles WHERE rolname = '$UsuarioBD'").Salida.Trim() -eq '1'
  if ($existeRol) { $r = Psql $pg "ALTER ROLE $UsuarioBD WITH LOGIN PASSWORD '$claveApp'" }
  else { $r = Psql $pg "CREATE ROLE $UsuarioBD LOGIN PASSWORD '$claveApp'" }
  if ($r.Codigo -ne 0) { Fallar "No se pudo crear el usuario de la base de datos: $($r.Salida)" }

  $existeBD = (Psql $pg "SELECT 1 FROM pg_database WHERE datname = '$NombreBD'").Salida.Trim() -eq '1'
  if ($existeBD) {
    Aviso "Ya existía una base de datos '$NombreBD': se conserva con todos sus datos."
    Psql $pg "ALTER DATABASE $NombreBD OWNER TO $UsuarioBD" | Out-Null
  } else {
    # Orden alfabético en español (á, ñ...) con ICU; si este PostgreSQL no lo permite, orden simple
    $r = Psql $pg "CREATE DATABASE $NombreBD OWNER $UsuarioBD ENCODING 'UTF8' TEMPLATE template0 LOCALE_PROVIDER icu ICU_LOCALE 'es-PE' LOCALE 'C'"
    if ($r.Codigo -ne 0) { $r = Psql $pg "CREATE DATABASE $NombreBD OWNER $UsuarioBD ENCODING 'UTF8' TEMPLATE template0 LOCALE 'C'" }
    if ($r.Codigo -ne 0) { Fallar "No se pudo crear la base de datos: $($r.Salida)" }
  }
  Bien "Base de datos '$NombreBD' lista."
  return "postgresql://${UsuarioBD}:$claveApp@localhost:$($pg.Puerto)/$NombreBD"
}

# ------------------------------------------------------------------ Acciones
function Respaldar {
  Paso '1/1' 'Sacando una copia de seguridad...'
  Visible (NodeExe) @("$Api\scripts\respaldo.js") $Api 'No se pudo sacar la copia de seguridad'
  Bien "Listo. Las copias están en $Respaldos"
}

function Restaurar {
  Write-Host ''
  Write-Host '  RECUPERAR DATOS DE UNA COPIA DE SEGURIDAD' -ForegroundColor Yellow
  Write-Host '  Se reemplazarán TODAS las ventas, productos y datos actuales por los de la copia que elijas.'
  Write-Host '  (Antes se guarda una copia del estado actual, por si te equivocas.)'
  Paso '1/3' 'Deteniendo el sistema...'
  DetenerSistema
  Paso '2/3' 'Elige la copia...'
  $anterior = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  Push-Location $Api; & (NodeExe) "$Api\scripts\restaurar.js"; $codigo = $LASTEXITCODE; Pop-Location
  $ErrorActionPreference = $anterior
  Paso '3/3' 'Volviendo a encender el sistema...'
  IniciarSistema
  if ($codigo -eq 0) { Bien 'Datos recuperados.' } else { Aviso 'No se recuperó nada (ver el mensaje de arriba). El sistema sigue con sus datos de antes.' }
}

function Reiniciar {
  Paso '1/2' 'Deteniendo el sistema...'
  DetenerSistema
  Paso '2/2' 'Encendiendo el sistema...'
  IniciarSistema
}

function Instalar {
  $version = '?'
  if (Test-Path (Join-Path $Origen 'VERSION')) { $version = ([IO.File]::ReadAllText((Join-Path $Origen 'VERSION'))).Trim() }
  $actualizando = Test-Path $ArchivoEnv
  Write-Host ''
  Write-Host '  =====================================================' -ForegroundColor Green
  if ($actualizando) { Write-Host "    BODEGAS PRO $version - ACTUALIZACIÓN" -ForegroundColor Green }
  else { Write-Host "    BODEGAS PRO $version - INSTALACIÓN EN LA BODEGA" -ForegroundColor Green }
  Write-Host '  =====================================================' -ForegroundColor Green
  if (-not [Environment]::Is64BitOperatingSystem) { Fallar 'Bodegas Pro necesita Windows de 64 bits.' }

  # ---------- Preguntas, todas al principio (después se puede dejar trabajando solo)
  $resp = @{}
  if (-not $actualizando) {
    Paso 'Datos' 'Responde estas preguntas (Enter acepta lo que está entre corchetes):'
    $resp.Nombre = Preguntar 'Nombre de la bodega' 'Mi Bodega'
    Info 'Contraseña del DUEÑO (usuario: admin). Puede ver ganancias, cambiar precios y anular ventas.'
    $resp.ClaveAdmin = PedirClave 'Contraseña del dueño'
    Info 'Contraseña del VENDEDOR (usuario: vendedor). Solo vende, fía y maneja su caja.'
    $resp.ClaveVendedor = PedirClave 'Contraseña del vendedor'
    $resp.Catalogo = SiNo '¿Cargar el catálogo de 213 productos peruanos (sin stock)?' $true
    $resp.Ejemplo = SiNo '¿Es solo una PRUEBA con stock y ventas de ejemplo?' $false
    $resp.Copia = ''
    if ($env:OneDrive -and (Test-Path $env:OneDrive)) {
      if (SiNo "¿Guardar también una copia de cada respaldo en OneDrive ($env:OneDrive)?" $true) { $resp.Copia = Join-Path $env:OneDrive 'Respaldos Bodegas Pro' }
    }
    if (-not $resp.Copia) {
      $c = Preguntar 'Carpeta para una copia extra de los respaldos (USB, nube...). Vacío = ninguna' ''
      if ($c) { $resp.Copia = $c }
    }
    $resp.AlIniciar = SiNo '¿Abrir Bodegas Pro solo al encender la computadora?' $true
    Write-Host ''
    Info 'Listo. Desde aquí el instalador trabaja solo (unos 10 a 20 minutos la primera vez).'
  } else {
    $resp.AlIniciar = Test-Path (Join-Path ([Environment]::GetFolderPath('CommonStartup')) 'Bodegas Pro.lnk')
  }

  # ---------- 1. Node.js
  Paso '1/9' 'Node.js (el motor del sistema)'
  if (NodeOk) { Bien "Node.js $((Nativo (NodeExe) @('-v')).Salida) ya está instalado." }
  else {
    if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) {
      Fallar 'Falta "Instalador de aplicación" (winget). Actualízalo desde Microsoft Store, o instala Node.js LTS desde https://nodejs.org y vuelve a abrir este instalador.'
    }
    Info 'Descargando e instalando Node.js LTS...'
    Visible 'winget.exe' @('install', '--id', 'OpenJS.NodeJS.LTS', '--exact', '--silent', '--accept-package-agreements', '--accept-source-agreements') $env:TEMP 'No se pudo instalar Node.js'
    ActualizarPath
    if (-not (NodeOk)) { Fallar 'Node.js se instaló pero Windows aún no lo encuentra. Reinicia la computadora y vuelve a abrir el instalador.' }
    Bien 'Node.js instalado.'
  }

  # ---------- 2. Detener lo anterior (actualización) y copiar archivos
  Paso '2/9' "Copiando el programa a $Destino"
  if ($actualizando) {
    Info 'Copia de seguridad antes de actualizar...'
    $r = Nativo (NodeExe) @("$Api\scripts\respaldo.js", '--motivo', 'antes-de-actualizar')
    if ($r.Codigo -ne 0) { Fallar "No se pudo sacar la copia de seguridad previa, así que no se actualiza nada: $($r.Salida)" }
    Bien 'Copia de seguridad hecha.'
    DetenerSistema
  }
  New-Item -ItemType Directory -Force -Path $Destino, $Registros, $Respaldos | Out-Null
  if ((Resolve-Path $Origen).Path.TrimEnd('\') -ne $Destino) {
    $r = Nativo 'robocopy.exe' @($Origen, $Destino, '/E', '/XD', 'node_modules', 'dist', 'registros', 'respaldos', '.git', 'generated', '/XF', '.env', 'datos-instalacion.txt', '/R:1', '/W:1', '/NFL', '/NDL', '/NJH', '/NJS', '/NP')
    if ($r.Codigo -ge 8) { Fallar "No se pudieron copiar los archivos: $($r.Salida)" }
    Get-ChildItem $Destino -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\node_modules\\' } | Unblock-File -ErrorAction SilentlyContinue
  }
  Bien 'Archivos en su lugar.'

  # ---------- 3. PostgreSQL y configuración (solo instalación nueva)
  Paso '3/9' 'Base de datos (PostgreSQL)'
  if (-not $actualizando) {
    $pg = PrepararPostgres
    $url = PrepararBaseDeDatos $pg
    $puertoWeb = PuertoLibre @(3000, 3080, 3333, 8080)
    if (-not $puertoWeb) { Fallar 'No hay un puerto libre para el sistema (3000, 3080, 3333 u 8080).' }
    $stock = 'false'; if ($resp.Ejemplo) { $stock = 'true' }
    $catalogo = 'false'; if ($resp.Catalogo) { $catalogo = 'true' }
    $env_ = @(
      '# Bodegas Pro - configuración de ESTA computadora (la creó el instalador). No la compartas.',
      "DATABASE_URL='$url'",
      "JWT_ACCESS_SECRET='$(Hex 48)'",
      "JWT_REFRESH_SECRET='$(Hex 48)'",
      "JWT_ACCESS_TTL='15m'",
      "JWT_REFRESH_TTL='30d'",
      "PORT=$puertoWeb",
      "STOCK_DE_EJEMPLO=$stock",
      "CARGAR_CATALOGO=$catalogo",
      "PG_BIN='$($pg.Bin)'",
      "RESPALDO_COPIA='$($resp.Copia)'",
      'RESPALDO_DIAS=30',
      "REGISTROS_CARPETA='$Registros'",
      "RESPALDO_CARPETA='$Respaldos'"
    ) -join "`r`n"
    GuardarTexto $ArchivoEnv ($env_ + "`r`n")
    SoloAdministradores $ArchivoEnv
    $datos = @(
      'BODEGAS PRO - Datos de la instalación (guárdalos en un lugar seguro)',
      "Fecha: $(Get-Date -Format 'yyyy-MM-dd HH:mm')",
      "PostgreSQL: $($pg.Bin)  puerto $($pg.Puerto)"
    )
    if ($pg.Nuevo) { $datos += "Contraseña del usuario 'postgres' (administrador de la base): $($pg.Clave)" }
    else { $datos += "Se usó un PostgreSQL que ya estaba instalado (su contraseña no se guarda aquí)." }
    $datos += "Base de datos: $NombreBD   usuario: $UsuarioBD   (su contraseña está en $ArchivoEnv)"
    GuardarTexto $DatosInstal (($datos -join "`r`n") + "`r`n")
    SoloAdministradores $DatosInstal
    Bien "Configuración guardada (datos de soporte en $DatosInstal)."
  } else {
    Bien 'Se mantiene la base de datos y la configuración actuales.'
  }

  # ---------- 4. Piezas del programa
  Paso '4/9' 'Instalando las piezas del programa (varios minutos)'
  Visible 'npm.cmd' @('install', '--no-audit', '--no-fund') $Destino 'No se pudieron instalar las piezas. Revisa la conexión a internet'
  Bien 'Piezas instaladas.'

  # ---------- 5. Tablas y reglas de seguridad
  Paso '5/9' 'Preparando las tablas y las reglas de seguridad'
  Visible 'npm.cmd' @('run', 'preparar') $Destino 'No se pudieron preparar las tablas'
  Bien 'Tablas listas.'

  # ---------- 6. Usuarios y catálogo (solo la primera vez)
  Paso '6/9' 'Usuarios, datos del negocio y catálogo'
  if (-not $actualizando) {
    $env:SEED_ADMIN_PASSWORD = $resp.ClaveAdmin
    $env:SEED_VENDEDOR_PASSWORD = $resp.ClaveVendedor
    $env:SEED_NOMBRE_NEGOCIO = $resp.Nombre
    try { Visible 'npx.cmd' @('ts-node', 'prisma/seed.ts') $Api 'No se pudieron crear los usuarios iniciales' }
    finally { Remove-Item Env:SEED_ADMIN_PASSWORD, Env:SEED_VENDEDOR_PASSWORD, Env:SEED_NOMBRE_NEGOCIO -ErrorAction SilentlyContinue }
    Bien 'Usuarios admin y vendedor creados con las contraseñas que elegiste.'
  } else { Bien 'Se mantienen los usuarios y datos actuales.' }

  # ---------- 7. Compilar
  Paso '7/9' 'Preparando la pantalla'
  Visible 'npm.cmd' @('run', 'compilar') $Destino 'No se pudo preparar la pantalla'
  Bien 'Pantalla lista.'

  # ---------- 8. Arranque automático, respaldos, red y accesos directos
  Paso '8/9' 'Arranque automático, copias de seguridad y conexión de celulares'
  RegistrarTareas
  Bien 'El sistema arrancará solo al encender la computadora, sin ventanas.'
  Bien 'Copias de seguridad automáticas: todos los días a las 13:00 y 21:30.'
  try { AbrirFirewall (PuertoWeb); Bien 'Celulares y tablets del mismo Wi-Fi podrán entrar.' }
  catch { Aviso "No se pudo abrir el paso para celulares en el Firewall ($($_.Exception.Message)). La computadora funciona igual." }
  try { CrearAccesos $resp.AlIniciar; Bien 'Ícono "Bodegas Pro" en el escritorio y en el menú Inicio.' }
  catch { Aviso "No se pudieron crear los accesos directos ($($_.Exception.Message)). Abre http://localhost:$(PuertoWeb) en el navegador." }

  # ---------- 9. Encender y comprobar
  Paso '9/9' 'Encendiendo Bodegas Pro'
  IniciarSistema
  if (-not $actualizando) {
    $r = Nativo (NodeExe) @("$Api\scripts\respaldo.js", '--motivo', 'instalacion')
    if ($r.Codigo -eq 0) { Bien 'Primera copia de seguridad hecha (las copias funcionan).' } else { Aviso "La copia de seguridad de prueba falló: $($r.Salida)" }
  }

  $puerto = PuertoWeb
  Write-Host ''
  Write-Host '  =====================================================' -ForegroundColor Green
  Write-Host '    ¡LISTO! Bodegas Pro quedó instalado.' -ForegroundColor Green
  Write-Host '  =====================================================' -ForegroundColor Green
  Info "En esta computadora: ícono 'Bodegas Pro' del escritorio (o http://localhost:$puerto)"
  $dirs = @(DireccionesLocales $puerto)
  if ($dirs.Count) { Info "Celulares y tablets (mismo Wi-Fi): $($dirs -join '   o   ')" }
  Info 'También: Ajustes > Celulares y tablets muestra un código QR para escanear.'
  if (-not $actualizando) { Info 'Usuarios: admin (dueño) y vendedor, con las contraseñas que elegiste.' }
  Info "Copias de seguridad: $Respaldos"
  Write-Host ''
  Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') -ArgumentList "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Destino\instalador\abrir.ps1`"" -WindowStyle Hidden
}

# ------------------------------------------------------------------ Inicio
try {
  if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Fallar 'Este programa necesita permiso de administrador. Ábrelo con el archivo .bat (lo pide solo).'
  }
  if ($Accion -ne 'Instalar' -and -not (Test-Path $ArchivoEnv)) { Fallar 'Bodegas Pro no está instalado en esta computadora. Usa primero INSTALAR-EN-BODEGA.bat' }
  switch ($Accion) {
    'Instalar'  { Instalar }
    'Respaldar' { Respaldar }
    'Restaurar' { Restaurar }
    'Reiniciar' { Reiniciar }
  }
} catch {
  Fallar "Error inesperado: $($_.Exception.Message)"
}
Read-Host '      Presiona Enter para cerrar' | Out-Null
