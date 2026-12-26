param(
  [Parameter(Mandatory)] [string] $FromTag,
  [Parameter(Mandatory)] [string] $ToVersion,
  [Parameter(Mandatory)] [string] $InstallerPath,
  [string] $EvidenceDir = 'evidence',
  [int] $DialogTimeoutSeconds = 300,
  [int] $InstallTimeoutSeconds = 180
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class UpdateE2EWin32
{
    public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumProc cb, IntPtr lParam);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdc, uint flags);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();

    public static string Title(IntPtr hWnd)
    {
        var sb = new StringBuilder(1024);
        GetWindowText(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }

    public static List<IntPtr> TopWindows(uint pid)
    {
        var list = new List<IntPtr>();
        EnumWindows((h, l) => {
            uint p;
            GetWindowThreadProcessId(h, out p);
            if (p == pid) list.Add(h);
            return true;
        }, IntPtr.Zero);
        return list;
    }

    public static List<IntPtr> ChildWindows(IntPtr parent)
    {
        var list = new List<IntPtr>();
        EnumChildWindows(parent, (h, l) => { list.Add(h); return true; }, IntPtr.Zero);
        return list;
    }
}
"@

[UpdateE2EWin32]::SetProcessDPIAware() | Out-Null
New-Item -ItemType Directory -Force -Path $EvidenceDir | Out-Null

$from = $FromTag.TrimStart('v')
$to = $ToVersion.TrimStart('v')
$installer = (Resolve-Path -LiteralPath $InstallerPath).Path

function Get-LintelEntries {
  $roots = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  @(Get-ItemProperty -Path $roots -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -match '^Lintel(\s|$)' })
}

function Get-InstalledVersion {
  $versions = Get-LintelEntries | ForEach-Object { $_.DisplayVersion } | Where-Object { $_ }
  if (-not $versions) { return $null }
  ($versions | Sort-Object { [version]$_ } -Descending | Select-Object -First 1)
}

function Get-LintelExe {
  $entry = Get-LintelEntries | Select-Object -First 1
  $candidates = @()
  if ($entry -and $entry.DisplayIcon) {
    $candidates += ($entry.DisplayIcon -replace ',\s*\d+$', '').Trim('"')
  }
  $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\Lintel\Lintel.exe')
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)) { return $candidate }
  }
  return $null
}

function Wait-Until {
  param([scriptblock] $Condition, [int] $Seconds, [string] $What)
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    if (& $Condition) { return }
    Start-Sleep -Milliseconds 500
  }
  throw "tempo esgotado esperando: $What"
}

function Get-VisibleWindows([int] $ProcessId) {
  [UpdateE2EWin32]::TopWindows([uint32]$ProcessId) |
    Where-Object { [UpdateE2EWin32]::IsWindowVisible($_) }
}

function Save-ScreenScreenshot([string] $Path) {
  $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  $graphics = [System.Drawing.Graphics]::FromImage($bmp)
  $graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
  $graphics.Dispose()
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

function Save-WindowScreenshot([IntPtr] $Handle, [string] $Path) {
  $rect = New-Object UpdateE2EWin32+RECT
  if (-not [UpdateE2EWin32]::GetWindowRect($Handle, [ref]$rect)) { return $false }
  $width = $rect.Right - $rect.Left
  $height = $rect.Bottom - $rect.Top
  if ($width -le 0 -or $height -le 0) { return $false }
  $bmp = New-Object System.Drawing.Bitmap $width, $height
  $graphics = [System.Drawing.Graphics]::FromImage($bmp)
  $hdc = $graphics.GetHdc()
  try {
    $ok = [UpdateE2EWin32]::PrintWindow($Handle, $hdc, 2)
  } finally {
    $graphics.ReleaseHdc($hdc)
    $graphics.Dispose()
  }
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  return $ok
}

Write-Host "Etapa: instalar $from pelo instalador do Release ($installer)"
$install = Start-Process -FilePath $installer -ArgumentList '/S' -PassThru
if (-not $install.WaitForExit($InstallTimeoutSeconds * 1000)) { throw 'tempo esgotado na instalação inicial' }
if ($install.ExitCode -ne 0) { throw "instalador $from terminou com código $($install.ExitCode)" }
Wait-Until { (Get-InstalledVersion) -eq $from } 60 "versão $from instalada"

$versionBefore = Get-InstalledVersion
$exePath = Get-LintelExe
if (-not $exePath) { throw 'não achei o Lintel.exe instalado' }
$exeDir = Split-Path -Parent $exePath
Write-Host "Lintel instalado: $exePath (DisplayVersion=$versionBefore)"
Write-Host "Lintel.exe antes: $(([System.Diagnostics.FileVersionInfo]::GetVersionInfo($exePath)).ProductVersion)"

$updateYml = Join-Path $exeDir 'resources\app-update.yml'
$cacheDirName = 'lintel-updater'
if (Test-Path -LiteralPath $updateYml) {
  Write-Host 'app-update.yml:'
  Get-Content -LiteralPath $updateYml | ForEach-Object { Write-Host "  $_" }
  $match = Select-String -LiteralPath $updateYml -Pattern '^updaterCacheDirName:\s*(.+)$'
  if ($match) { $cacheDirName = $match.Matches[0].Groups[1].Value.Trim() }
}
$pendingDir = Join-Path $env:LOCALAPPDATA "$cacheDirName\pending"

function Show-PendingInfo {
  if (Test-Path -LiteralPath $pendingDir) {
    Write-Host "Cache do updater ($pendingDir):"
    Get-ChildItem -LiteralPath $pendingDir | ForEach-Object { Write-Host "  $($_.Name) ($($_.Length) bytes)" }
    $infoFile = Join-Path $pendingDir 'update-info.json'
    if (Test-Path -LiteralPath $infoFile) {
      Write-Host 'update-info.json:'
      Get-Content -LiteralPath $infoFile | ForEach-Object { Write-Host "  $_" }
    }
  } else {
    Write-Host "Cache do updater não encontrado em $pendingDir"
  }
}

Write-Host "Etapa: abrir $exePath e esperar o diálogo de atualização"
$appStdout = Join-Path $EvidenceDir 'app-saida.log'
$appStderr = Join-Path $EvidenceDir 'app-erro.log'
$app = Start-Process -FilePath $exePath -WorkingDirectory $exeDir -PassThru -RedirectStandardOutput $appStdout -RedirectStandardError $appStderr

$dialog = $null
$deadline = (Get-Date).AddSeconds($DialogTimeoutSeconds)
while ((Get-Date) -lt $deadline) {
  if ($app.HasExited) { throw "o Lintel fechou antes de mostrar o diálogo (código $($app.ExitCode))" }
  foreach ($handle in Get-VisibleWindows $app.Id) {
    if ([UpdateE2EWin32]::Title($handle) -eq 'Atualização pronta') {
      $dialog = $handle
      break
    }
  }
  if ($dialog) { break }
  Start-Sleep -Milliseconds 500
}
if (-not $dialog) {
  $titles = (Get-VisibleWindows $app.Id | ForEach-Object { [UpdateE2EWin32]::Title($_) }) -join ', '
  Show-PendingInfo
  foreach ($log in @($appStdout, $appStderr)) {
    if ((Test-Path -LiteralPath $log) -and (Get-Item -LiteralPath $log).Length -gt 0) {
      Write-Host "$(Split-Path -Leaf $log):"
      Get-Content -LiteralPath $log | ForEach-Object { Write-Host "  $_" }
    }
  }
  throw "diálogo 'Atualização pronta' não apareceu em $DialogTimeoutSeconds s (janelas: $titles)"
}

Write-Host "Diálogo encontrado (hwnd=$($dialog.ToInt64()))"
Show-PendingInfo

Start-Sleep -Milliseconds 800
[UpdateE2EWin32]::ShowWindow($dialog, 5) | Out-Null
[UpdateE2EWin32]::SetForegroundWindow($dialog) | Out-Null
Start-Sleep -Milliseconds 500

$screenPng = Join-Path $EvidenceDir 'dialog-tela.png'
$windowPng = Join-Path $EvidenceDir 'dialog-janela.png'
Save-ScreenScreenshot -Path $screenPng
$printed = Save-WindowScreenshot -Handle $dialog -Path $windowPng
Write-Host "Screenshots salvos: $screenPng, $windowPng (PrintWindow=$printed)"

$childTexts = @()
foreach ($child in [UpdateE2EWin32]::ChildWindows($dialog)) {
  $text = [UpdateE2EWin32]::Title($child)
  if ($text) { $childTexts += $text }
}
if ($childTexts) { Write-Host "Textos do diálogo: $($childTexts -join ' | ')" }

Write-Host "Etapa: fechar o diálogo (Depois) e a janela principal para o app sair limpo"
[UpdateE2EWin32]::PostMessage($dialog, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
$deadline = (Get-Date).AddSeconds(15)
while ((Get-Date) -lt $deadline -and [UpdateE2EWin32]::IsWindow($dialog)) {
  Start-Sleep -Milliseconds 200
}
if ([UpdateE2EWin32]::IsWindow($dialog)) { throw 'o diálogo de atualização não fechou' }
if ($app.HasExited) { throw "o Lintel fechou junto com o diálogo (código $($app.ExitCode))" }

$mainWindow = $null
$deadline = (Get-Date).AddSeconds(15)
while ((Get-Date) -lt $deadline -and -not $mainWindow) {
  foreach ($handle in Get-VisibleWindows $app.Id) {
    if ([UpdateE2EWin32]::Title($handle) -eq 'Lintel') {
      $mainWindow = $handle
      break
    }
  }
  if (-not $mainWindow) { Start-Sleep -Milliseconds 300 }
}
if (-not $mainWindow) {
  $titles = (Get-VisibleWindows $app.Id | ForEach-Object { [UpdateE2EWin32]::Title($_) }) -join ', '
  throw "janela principal do Lintel não encontrada (janelas: $titles)"
}
[UpdateE2EWin32]::PostMessage($mainWindow, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
if (-not $app.WaitForExit(30000)) { throw 'o Lintel não fechou depois de WM_CLOSE' }
Write-Host "Lintel fechou com código $($app.ExitCode)"

Write-Host "Etapa: esperar o updater instalar $to"
$completed = $false
$deadline = (Get-Date).AddSeconds($InstallTimeoutSeconds)
while ((Get-Date) -lt $deadline) {
  $versionAfter = Get-InstalledVersion
  $installerRunning = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'Lintel-Setup*' })
  if ($versionAfter -eq $to -and $installerRunning.Count -eq 0) { $completed = $true; break }
  Start-Sleep -Milliseconds 1000
}
$versionAfter = Get-InstalledVersion
$exeAfter = Get-LintelExe
$exeVersionAfter = if ($exeAfter) { ([System.Diagnostics.FileVersionInfo]::GetVersionInfo($exeAfter)).ProductVersion } else { $null }

Write-Host "Versão antes=$versionBefore depois=$versionAfter Lintel.exe=$exeVersionAfter"
$stillRunning = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'Lintel*' } | ForEach-Object { $_.ProcessName }) -join ', '
if ($stillRunning) { Write-Host "Processos Lintel restantes: $stillRunning" }

$summary = @(
  "from=$FromTag (instalada: $versionBefore)"
  "to=$to (instalada: $versionAfter)"
  "exe=$exeAfter"
  "exe.ProductVersion=$exeVersionAfter"
  "dialogo=$($childTexts -join ' | ')"
) -join "`n"
Set-Content -LiteralPath (Join-Path $EvidenceDir 'resultado.txt') -Value $summary -Encoding UTF8

if (-not $completed) { throw "tempo esgotado esperando o instalador concluir a atualização para $to" }
if (-not $exeAfter) { throw 'Lintel.exe ausente depois da atualização' }
if ($versionAfter -ne $to) { throw "versão instalada continuou $versionAfter; esperado $to" }
if ([string]::IsNullOrWhiteSpace($exeVersionAfter) -or $exeVersionAfter -ne $to) { throw "Lintel.exe ficou em $exeVersionAfter; esperado $to" }

Write-Host "OK: $FromTag instalada e atualizada sozinha para $to"
