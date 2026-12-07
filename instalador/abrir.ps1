<#
  Abre Bodegas Pro como una aplicación (ventana propia de Microsoft Edge, sin barra de direcciones).
  Espera a que el sistema esté listo (por ejemplo, justo después de encender la computadora).
#>
$puerto = 3000
$archivoEnv = 'C:\BodegasPro\apps\api\.env'
try {
  foreach ($linea in [IO.File]::ReadAllLines($archivoEnv)) { if ($linea -match '^\s*PORT\s*=\s*(\d+)') { $puerto = [int]$matches[1] } }
} catch { }
$url = "http://localhost:$puerto"

$fin = (Get-Date).AddSeconds(120)
while ((Get-Date) -lt $fin) {
  try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "$url/api/configuracion/publica"; if ($r.StatusCode -eq 200) { break } } catch { }
  Start-Sleep -Seconds 2
}

$edge = $null
foreach ($clave in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe')) {
  try { $edge = (Get-ItemProperty -Path $clave -ErrorAction Stop).'(default)'; if ($edge) { break } } catch { }
}
if ($edge -and (Test-Path $edge)) { Start-Process -FilePath $edge -ArgumentList "--app=$url" }
else { Start-Process $url }
