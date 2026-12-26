param(
    [switch]$Remove
)

$startupDir = [Environment]::GetFolderPath("Startup")
$shortcutPath = Join-Path $startupDir "ULTRON Windows Agent.lnk"

if ($Remove) {
    if (Test-Path $shortcutPath) {
        Remove-Item $shortcutPath -Force
        Write-Host "Removed ULTRON Windows Agent auto-start shortcut." -ForegroundColor Yellow
    } else {
        Write-Host "No ULTRON Windows Agent auto-start shortcut found." -ForegroundColor Gray
    }
    exit 0
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
$vbsPath = Join-Path $scriptDir "start-windows-agent-hidden.vbs"
$configPath = Join-Path $projectRoot "data\windows-agent.json"

if (-not (Test-Path $configPath)) {
    Write-Host "WARNING: data\windows-agent.json not found yet." -ForegroundColor Yellow
    Write-Host "Pair your PC first with:" -ForegroundColor Cyan
    Write-Host "  node scripts/windows-agent.mjs --pair <CODE> --url <YOUR_URL> --name `"My Windows PC`""
}

$wsh = New-Object -ComObject WScript.Shell
$shortcut = $wsh.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "wscript.exe"
$shortcut.Arguments = "`"$vbsPath`""
$shortcut.WorkingDirectory = $projectRoot
$shortcut.Description = "Starts ULTRON Windows Companion Agent silently at login"
$shortcut.Save()

Write-Host "SUCCESS: Auto-start enabled!" -ForegroundColor Green
Write-Host "Shortcut created at: $shortcutPath"
Write-Host "To remove later, run: powershell -ExecutionPolicy Bypass -File scripts/setup-windows-autostart.ps1 -Remove"
