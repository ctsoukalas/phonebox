<#
.SYNOPSIS
  Keeps this fork of PhoneBox up to date: merges upstream's main into the local main, rebuilds and restarts the
  agent, rebuilds and installs the phone app when it changed, and pushes the result to the fork.

.DESCRIPTION
  1. Stops when the working tree has uncommitted changes (untracked files are ignored), or when main is not checked out.
  2. Fetches `upstream` and merges upstream/main into main (a merge commit; never a rebase or a forced push).
  3. On a merge conflict, three things are resolved automatically: README.md's widget/template counts (only a block
     whose sides differ in nothing but those numbers; the numbers are counted from widgets.json and templates.json),
     any conflict git's rerere has seen resolved before (the script turns rerere on), and a conflict where the fork
     only inserted lines into an upstream file (scripts\resolve-fork-insertions.py: upstream's version with the
     fork's lines put back beside the line upstream kept; the agent build then checks the C#). If that resolves every
     file, the merge is committed and tools\check-release.py is run. Otherwise it aborts the merge, so the checkout
     is exactly as before, logs the conflicted files and shows a Windows notification. Resolve those by hand once
     (git merge upstream/main, fix, commit): rerere remembers it.
     Fork features stay out of upstream's lines (see docs/EXTRA-WIDGETS.md), which is what keeps conflicts rare.
  4. When the merge brought changes: rebuilds the agent and restarts it through scripts\install.ps1 (the source
     install: dotnet publish to a staging folder, stop, copy to %LOCALAPPDATA%\PhoneBox\app, start).
  5. When anything under android/ changed: builds the APK (gradlew assembleRelease, as install.ps1 -Apk does) and
     installs it with adb when exactly one authorised phone is connected; otherwise it skips this with a note.
  6. Pushes main to `origin` (the fork).
  7. Logs everything to %LOCALAPPDATA%\PhoneBox\update-logs\update-YYYY-MM-DD.log.

  Exit codes: 0 done (or nothing to do), 1 stopped before merging (dirty tree, wrong branch, fetch failed),
  2 merge conflict (merge aborted), 3 a step after the merge failed (see the log; nothing was pushed if the agent
  build failed).

.EXAMPLE
  .\scripts\update-phonebox.ps1
  .\scripts\update-phonebox.ps1 -NoPush          # merge and rebuild, but do not push
  .\scripts\update-phonebox.ps1 -Serial R58M123  # pick the phone when several are connected
#>
param(
    [switch]$NoPush,   # do everything but the push
    [switch]$NoApk,    # never build or install the phone app
    [string]$Serial    # adb serial of the phone when several devices are connected
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$branch = 'main'
$logDir = Join-Path $env:LOCALAPPDATA 'PhoneBox\update-logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$log = Join-Path $logDir ('update-' + (Get-Date -Format 'yyyy-MM-dd') + '.log')

function Write-Log([string]$message, [string]$level = 'INFO') {
    $line = '{0} [{1}] {2}' -f (Get-Date -Format 'HH:mm:ss'), $level, $message
    Add-Content -LiteralPath $log -Value $line -Encoding UTF8
    if ($level -eq 'ERROR') { Write-Host $line -ForegroundColor Red }
    elseif ($level -eq 'WARN') { Write-Host $line -ForegroundColor Yellow }
    else { Write-Host $line }
}

# Runs a native program, logs every line it prints (stdout and stderr) and returns its exit code. Windows PowerShell
# 5.1 turns stderr lines into errors under 'Stop' (git prints progress there), so they are read with 'Continue'.
function Invoke-Logged([string]$exe, [string[]]$arguments) {
    Write-Log ("> $exe " + ($arguments -join ' '))
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { & $exe @arguments 2>&1 | ForEach-Object { Write-Log ("  $_") }; $code = $LASTEXITCODE }
    finally { $ErrorActionPreference = $old }
    return $code
}
function Get-Git([string[]]$arguments) {
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $out = & git -C $root @arguments 2>$null; if ($LASTEXITCODE) { throw "git $($arguments -join ' ') failed ($LASTEXITCODE)" } }
    finally { $ErrorActionPreference = $old }
    # the comma keeps a one-line answer an array, so [0] is the line and not its first character
    return , @($out | ForEach-Object { "$_" })
}

# A Windows toast (WinRT, as the PowerShell app); a tray balloon where toasts are unavailable.
function Show-Notification([string]$title, [string]$text) {
    try {
        [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
        [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
        $esc = { param($s) [Security.SecurityElement]::Escape($s) }
        $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
        $xml.LoadXml("<toast><visual><binding template=`"ToastGeneric`"><text>$(& $esc $title)</text><text>$(& $esc $text)</text></binding></visual></toast>")
        $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
        [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
    } catch {
        try {
            Add-Type -AssemblyName System.Windows.Forms, System.Drawing
            $icon = New-Object System.Windows.Forms.NotifyIcon
            $icon.Icon = [System.Drawing.SystemIcons]::Information; $icon.Visible = $true
            $icon.ShowBalloonTip(10000, $title, $text, 'Info'); Start-Sleep 10; $icon.Dispose()
        } catch { Write-Log "Could not show a notification: $($_.Exception.Message)" 'WARN' }
    }
}
function Stop-Update([int]$code, [string]$message, [switch]$notify) {
    Write-Log $message $(if ($code -eq 0) { 'INFO' } else { 'ERROR' })
    if ($notify) { Show-Notification 'PhoneBox update' $message }
    Write-Log "=== Finished (exit $code) ==="
    exit $code
}

# README.md's "**N widgets**, **N templates**" line conflicts whenever upstream adds a widget or template, because the
# fork's count is upstream's plus its own widgets. A conflicted block is taken from upstream only when the two sides
# differ in nothing but those numbers; the numbers are then counted from widgets.json and templates.json (what
# tools\check-release.py checks). Returns $true when README.md has no conflict markers left.
function Resolve-ReadmeCounts {
    $path = Join-Path $root 'README.md'
    $text = [IO.File]::ReadAllText($path)
    $norm = { param($s) $s -replace '\*\*\d+ widgets\*\*', '**N widgets**' -replace '\*\*\d+ templates\*\*', '**N templates**' }
    $pattern = '(?ms)^<<<<<<< [^\r\n]*\r?\n(.*?)^(?:\|\|\|\|\|\|\| [^\r\n]*\r?\n.*?)?^=======\r?\n(.*?)^>>>>>>> [^\r\n]*\r?\n'
    $text = [regex]::Replace($text, $pattern, {
        param($m)
        if ((& $norm $m.Groups[1].Value) -ceq (& $norm $m.Groups[2].Value)) { $m.Groups[2].Value } else { $m.Value }
    })
    if ($text -match '(?m)^(<<<<<<<|>>>>>>>) ') { return $false }
    try {
        # an argument, not the pipeline: Windows PowerShell 5.1 sends a JSON array down a pipeline as one object
        $widgets = (ConvertFrom-Json ([IO.File]::ReadAllText((Join-Path $root 'agent\PhoneBox.Agent\widgets.json')))).Count
        $templates = (ConvertFrom-Json ([IO.File]::ReadAllText((Join-Path $root 'agent\PhoneBox.Agent\templates.json')))).Count
        if (-not $widgets -or -not $templates) { throw 'an empty catalog' }
    } catch { Write-Log "README.md: could not count the catalog ($($_.Exception.Message))" 'WARN'; return $false }
    $text = $text -replace '\*\*\d+ widgets\*\*', "**$widgets widgets**" -replace '\*\*\d+ templates\*\*', "**$templates templates**"
    [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding $false))
    return $true
}

Write-Log "=== PhoneBox update in $root ==="

# --- 1. preconditions ---------------------------------------------------------------------------------------------
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Stop-Update 1 'git is not installed' -notify }
$current = (Get-Git @('rev-parse', '--abbrev-ref', 'HEAD'))[0]
if ($current -ne $branch) { Stop-Update 1 "The checkout is on '$current', not '$branch'; nothing was changed." -notify }
if (Test-Path (Join-Path $root '.git\MERGE_HEAD')) { Stop-Update 1 'A merge is already in progress; finish or abort it first.' -notify }
$dirty = Get-Git @('status', '--porcelain', '--untracked-files=no')
if ($dirty.Count) {
    Write-Log 'Uncommitted changes:'; $dirty | ForEach-Object { Write-Log "  $_" }
    Stop-Update 1 'You have uncommitted changes; commit or stash them. Nothing was changed.' -notify
}
$remotes = Get-Git @('remote')
if ($remotes -notcontains 'upstream') { Stop-Update 1 "No 'upstream' remote: git remote add upstream https://github.com/ersinkoc/phonebox.git" -notify }

# --- 2. fetch and merge -------------------------------------------------------------------------------------------
if ((Invoke-Logged git @('-C', $root, 'fetch', '--prune', 'upstream')) -ne 0) { Stop-Update 1 'Fetching upstream failed (offline?); nothing was changed.' -notify }
$before = (Get-Git @('rev-parse', 'HEAD'))[0]
$behind = [int](Get-Git @('rev-list', '--count', "HEAD..upstream/$branch"))[0]
Write-Log "Local $branch is at $($before.Substring(0, 8)); upstream has $behind new commit(s)."

if ($behind -gt 0) {
    # rerere: a conflict resolved once (by hand or below) is resolved the same way the next time it comes up
    [void](Get-Git @('config', 'rerere.enabled', 'true'))
    [void](Get-Git @('config', 'rerere.autoupdate', 'true'))
    if ((Invoke-Logged git @('-C', $root, 'merge', '--no-ff', '--no-edit', "upstream/$branch")) -ne 0) {
        $conflicts = Get-Git @('diff', '--name-only', '--diff-filter=U')
        if ($conflicts -contains 'README.md' -and (Resolve-ReadmeCounts)) {
            [void](Get-Git @('add', 'README.md'))
            Write-Log 'README.md: resolved the widget/template count conflict (upstream text, counts from widgets.json and templates.json).'
            $conflicts = Get-Git @('diff', '--name-only', '--diff-filter=U')
        }
        # the fork only inserts hook lines into upstream's files: a conflict next to one of them is upstream's version
        # with those lines put back (scripts\resolve-fork-insertions.py; it leaves anything else alone)
        if ($conflicts.Count) {
            [void](Invoke-Logged python (@((Join-Path $PSScriptRoot 'resolve-fork-insertions.py')) + $conflicts))
            $conflicts = Get-Git @('diff', '--name-only', '--diff-filter=U')
        }
        if (-not $conflicts.Count -and -not (Test-Path (Join-Path $root '.git\MERGE_HEAD'))) {
            Stop-Update 2 'The merge stopped without conflicted files; check git status.' -notify
        }
        if (-not $conflicts.Count) {
            if ((Invoke-Logged git @('-C', $root, 'commit', '--no-edit')) -ne 0) { Stop-Update 2 'Conflicts were resolved automatically, but the merge commit failed; check git status.' -notify }
            Write-Log 'Every conflict was resolved automatically (README counts, rerere and/or the fork''s inserted lines); merge committed.' 'WARN'
            if ((Invoke-Logged python @((Join-Path $root 'tools\check-release.py'))) -ne 0) { Write-Log 'tools\check-release.py failed after the automatic resolution; check it.' 'WARN' }
        }
    }
    if (Test-Path (Join-Path $root '.git\MERGE_HEAD')) {
        $conflicts = Get-Git @('diff', '--name-only', '--diff-filter=U')
        Write-Log 'Merge conflict in:' 'ERROR'
        $conflicts | ForEach-Object { Write-Log "  $_" 'ERROR' }
        [void](Invoke-Logged git @('-C', $root, 'merge', '--abort'))
        $after = (Get-Git @('rev-parse', 'HEAD'))[0]
        $state = if ($after -eq $before -and -not (Get-Git @('status', '--porcelain', '--untracked-files=no')).Count) { 'The merge was aborted; your checkout is unchanged.' }
                 else { 'WARNING: the checkout is not back where it was; check git status.' }
        Write-Log $state
        $list = ($conflicts | Select-Object -First 4) -join ', '
        if ($conflicts.Count -gt 4) { $list += " and $($conflicts.Count - 4) more" }
        Stop-Update 2 "Upstream merge conflicts in $list. $state Log: $log" -notify
    }
}
$changed = if ($behind -gt 0) { Get-Git @('diff', '--name-only', $before, 'HEAD') } else { @() }
Write-Log "$($changed.Count) file(s) changed by the merge."

$failed = @()
# --- 4. rebuild and restart the agent -----------------------------------------------------------------------------
$agentOk = $true
if ($changed.Count) {
    Write-Log 'Rebuilding and restarting the agent (scripts\install.ps1)'
    try {
        & (Join-Path $PSScriptRoot 'install.ps1') *>&1 | ForEach-Object { Write-Log ("  $_") }
        Write-Log 'Agent rebuilt and restarted.'
    } catch {
        $agentOk = $false; $failed += 'agent build'
        Write-Log "Agent rebuild failed: $($_.Exception.Message). The installed agent was left as it was." 'ERROR'
    }
} else { Write-Log 'Nothing new from upstream: the agent is not rebuilt.' }

# --- 5. the phone app -----------------------------------------------------------------------------------------------
$androidChanged = @($changed | Where-Object { $_ -like 'android/*' })
if ($NoApk) { Write-Log 'Phone app: skipped (-NoApk).' }
elseif (-not $androidChanged.Count) { Write-Log 'Phone app: nothing under android/ changed, so the APK is not rebuilt.' }
else {
    Write-Log "Phone app: $($androidChanged.Count) file(s) under android/ changed; building the APK."
    try {
        if (-not $env:JAVA_HOME) {
            $jdk = Get-ChildItem "$env:ProgramFiles\Microsoft" -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
            if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
        }
        if (-not $env:ANDROID_HOME -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
        if (-not $env:JAVA_HOME) { throw 'JDK 17 not found (winget install Microsoft.OpenJDK.17)' }
        Push-Location (Join-Path $root 'android')
        # no Gradle or Kotlin daemon: an unattended morning run must not leave ~600 MB of idle Java behind for hours
        try { $code = Invoke-Logged '.\gradlew.bat' @('assembleRelease', '--console=plain', '-q', '--no-daemon', '-Pkotlin.compiler.execution.strategy=in-process') } finally { Pop-Location }
        if ($code -ne 0) { throw "the Android build failed (exit code $code)" }
        $apk = Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'
        Write-Log "APK built: $apk"

        . (Join-Path $PSScriptRoot 'install-apk.ps1')
        $adb = (Get-Command adb -ErrorAction SilentlyContinue).Source
        if (-not $adb) {
            $adb = @("$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe") +
                (Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Directory -Filter 'Google.PlatformTools*' -ErrorAction SilentlyContinue |
                    ForEach-Object { Join-Path $_.FullName 'platform-tools\adb.exe' }) | Where-Object { Test-Path $_ } | Select-Object -First 1
        }
        if (-not $adb) { Write-Log 'Phone app: adb not found, so the APK was built but not installed.' 'WARN' }
        else {
            $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
            try { $devices = @(& $adb devices 2>$null | Select-Object -Skip 1 | Where-Object { $_ -match "`tdevice$" } | ForEach-Object { ($_ -split "`t")[0] }) }
            finally { $ErrorActionPreference = $old }
            $target = if ($Serial) { $Serial } elseif ($devices.Count -eq 1) { $devices[0] } else { $null }
            if (-not $target -or ($devices -notcontains $target)) {
                $why = if ($devices.Count -gt 1) { "several phones are connected ($($devices -join ', ')); pass -Serial" } else { 'no authorised phone is connected' }
                Write-Log "Phone app: built but not installed because $why. Install it later with .\scripts\install.ps1 -Apk" 'WARN'
            } else {
                Write-Log "Installing the APK on $target"
                $result = Install-PhoneBoxApk -Adb $adb -ApkPath $apk -Serial $target
                Write-Log "  $result"
                $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
                try { & $adb -s $target shell am start -n net.oxog.phonebox.deskpanel/.MainActivity 2>&1 | Out-Null } finally { $ErrorActionPreference = $old }
                Write-Log 'Phone app installed and started.'
            }
        }
    } catch {
        $failed += 'phone app'
        Write-Log "Phone app: $($_.Exception.Message)" 'ERROR'
    }
}

# --- 6. push to the fork --------------------------------------------------------------------------------------------
$ahead = [int](Get-Git @('rev-list', '--count', "origin/$branch..HEAD"))[0]
if ($NoPush) { Write-Log 'Push: skipped (-NoPush).' }
elseif (-not $agentOk) { Write-Log 'Push: skipped because the agent did not build; fix the build, then push.' 'WARN' }
elseif ($ahead -eq 0) { Write-Log "Push: origin/$branch is already up to date." }
elseif ((Invoke-Logged git @('-C', $root, 'push', 'origin', $branch)) -ne 0) { $failed += 'push'; Write-Log 'Push to origin failed.' 'ERROR' }
else { Write-Log "Pushed $ahead commit(s) to origin/$branch." }

if ($failed.Count) { Stop-Update 3 ("Merged upstream, but these steps failed: " + ($failed -join ', ') + ". Log: $log") -notify }
if ($behind -gt 0) { Show-Notification 'PhoneBox updated' "Merged $behind upstream commit(s)$(if ($androidChanged.Count) { ' including the phone app' })." }
Stop-Update 0 $(if ($behind -gt 0) { "Done: merged $behind upstream commit(s)." } else { 'Done: already up to date with upstream.' })
