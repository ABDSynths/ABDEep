param([string]$OutDir = "$env:TEMP\factory_session_test")
$ErrorActionPreference = "Stop"
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
$wavDir = Join-Path $OutDir "wav"
$presetDir = Join-Path $OutDir "presets"
@mkdir = @()
@mkdir += "wav"
@mkdir += "presets"
foreach ($d in @mkdir) { $p = Join-Path $OutDir $d; if (!(Test-Path $p)) { New-Item -ItemType Directory -Path $p | Out-Null } }
if (!(Test-Path (Join-Path $OutDir "session_log.json"))) { "{}" | Set-Content -Path (Join-Path $OutDir "session_log.json") -Encoding UTF8 }
Write-Host "OUTDIR: $OutDir"
Write-Host "WAVDIR: $wavDir"
Write-Host "PRESETDIR: $presetDir"
Write-Host "LOG: $(Join-Path $OutDir session_log.json)"
Write-Host "ADAPTA: edita el bloque 'PASO_PROPIO' del script y vuelve a ejecutarlo."
exit 0
