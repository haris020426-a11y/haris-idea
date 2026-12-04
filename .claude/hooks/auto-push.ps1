# Auto commit + push ke branch saudagar-overseas-ads-manager.
# Dipanggil oleh hook Claude Code (UserPromptSubmit & Stop). Tak pernah gagalkan hook.
param([string]$Event = "auto")

$ErrorActionPreference = "SilentlyContinue"
$Branch = "saudagar-overseas-ads-manager"
$Repo = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$git = Join-Path $env:ProgramFiles "Git\cmd\git.exe"
if (-not (Test-Path $git)) { $git = "git" }
$env:GIT_TERMINAL_PROMPT = "0"

# Hanya jalan kalau tengah atas branch yang betul
$current = (& $git -C $Repo branch --show-current) 2>$null
if ($current -ne $Branch) { exit 0 }

& $git -C $Repo add -A 2>$null | Out-Null
& $git -C $Repo diff --cached --quiet 2>$null
if ($LASTEXITCODE -ne 0) {
    $stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
    & $git -C $Repo commit -q -m "Auto ($Event): $stamp" 2>$null | Out-Null
}

# Push kalau ada commit yang belum naik
& $git -C $Repo push -q -u origin $Branch 2>$null | Out-Null
exit 0
