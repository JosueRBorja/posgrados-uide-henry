$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not $env:HOST) { $env:HOST = '127.0.0.1' }
$env:PORT = '3443'
if (Get-NetTCPConnection -LocalAddress $env:HOST -LocalPort 3443 -State Listen -ErrorAction SilentlyContinue) {
  Write-Output 'Ya hay un servidor escuchando en esta dirección.'
  exit 0
}
node server.mjs
