# Screenshots of a flow page: the whole picture, every step at both sizes, and the picture with dimming off,
# at the two sizes the page must fit (1440x860, 1200x760) plus a narrow one (760).
# Usage: powershell -File shoot.ps1 -Page C:\path\page.html -Steps 9 -Out C:\path\shots [-Book 2]   (shoot each bookmark into its own folder)
param([Parameter(Mandatory)][string]$Page, [Parameter(Mandatory)][int]$Steps, [Parameter(Mandatory)][string]$Out, [int]$Book = 0)
$ErrorActionPreference = 'Stop'
node (Join-Path $PSScriptRoot 'check.mjs') $Page  # rule check first
if ($LASTEXITCODE) { exit 1 }
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
New-Item -ItemType Directory -Force $Out | Out-Null
$url = 'file:///' + ((Resolve-Path $Page).Path -replace '\\', '/')
$q = if ($Book) { "?book=$Book&" } else { '?' }
function Shot($name, $size, $suffix) {
  $file = Join-Path $Out "$name.png"
  $ErrorActionPreference = 'Continue'  # Edge writes harmless sign-in errors to stderr
  & $edge --headless=new --disable-gpu --hide-scrollbars "--window-size=$size" --virtual-time-budget=3000 "--screenshot=$file" "$url$suffix" 2>$null | Out-Null
  $file
}
Shot 'all-1440' '1440,860' $q
Shot 'all-1200' '1200,760' $q
Shot 'all-760' '760,1400' $q
Shot 'nodim' '1440,860' "${q}nodim#1"
1..$Steps | ForEach-Object { Shot ('step{0:d2}' -f $_) '1440,860' "$q#$_"; Shot ('step{0:d2}-1200' -f $_) '1200,760' "$q#$_"; Shot ('more{0:d2}' -f $_) '1440,860' "${q}more#$_" }
