# AssetFlow: one-off check of what Premiere offers for applying your real presets.
# Saves what's on the clipboard (copy an effect in Effect Controls first) and Premiere's window layout as Windows sees it.
param([string]$out, [string]$name = '')
$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force -Path $out | Out-Null
Add-Type -AssemblyName System.Windows.Forms
$log = New-Object System.Text.StringBuilder
try {
  $d = [System.Windows.Forms.Clipboard]::GetDataObject(); $i = 0
  foreach ($f in $d.GetFormats($false)) { $i++
    $x = $null; try { $x = $d.GetData($f) } catch { }
    $t = 'null'; if ($x -ne $null) { $t = $x.GetType().FullName }
    $n = 0; $safe = ($f -replace '[^\w\-]', '_')
    try {
      if ($x -is [System.IO.MemoryStream]) { $b = $x.ToArray(); $n = $b.Length; [IO.File]::WriteAllBytes((Join-Path $out "clip_${i}_$safe.bin"), $b) }
      elseif ($x -is [string]) { $n = $x.Length; [IO.File]::WriteAllText((Join-Path $out "clip_${i}_$safe.txt"), $x) }
    } catch { }
    [void]$log.AppendLine("$i`t$f`t$t`t$n") }
} catch { [void]$log.AppendLine("clipboard error: $_") }
[IO.File]::WriteAllText((Join-Path $out 'clip_formats.txt'), $log.ToString())

$sb = New-Object System.Text.StringBuilder
try {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  $p = Get-Process | Where-Object { $_.ProcessName -like 'Adobe Premiere Pro*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
  [void]$sb.AppendLine("process: $($p.ProcessName) $($p.MainModule.FileVersionInfo.FileVersion) title=$($p.MainWindowTitle)")
  $root = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
  $w = [System.Windows.Automation.TreeWalker]::RawViewWalker
  $script:count = 0; $t0 = Get-Date
  $hits = New-Object System.Text.StringBuilder
  function Walk($e, $dep) {
    if ($script:count -gt 5000 -or $dep -gt 30 -or ((Get-Date) - $t0).TotalSeconds -gt 45) { return }
    $script:count++
    try { $c = $e.Current; $r = $c.BoundingRectangle
      $line = "$($c.ControlType.ProgrammaticName)|$($c.Name)|$($c.ClassName)|$($c.AutomationId)|$([int]$r.X),$([int]$r.Y),$([int]$r.Width),$([int]$r.Height)"
      [void]$sb.AppendLine((' ' * $dep) + $line)
      if (($name -ne '' -and $c.Name -like "*$name*") -or $c.Name -match '^(Effects|Effect Controls|Search|Find)' -or $c.ControlType.ProgrammaticName -eq 'ControlType.Edit') { [void]$hits.AppendLine("$dep $line") } } catch { }
    $ch = $null; try { $ch = $w.GetFirstChild($e) } catch { }
    while ($ch -ne $null) { Walk $ch ($dep + 1); try { $ch = $w.GetNextSibling($ch) } catch { $ch = $null } } }
  Walk $root 0
  [void]$sb.AppendLine("nodes: $script:count")
} catch { [void]$sb.AppendLine("uia error: $_") }
[IO.File]::WriteAllText((Join-Path $out 'uia.txt'), $sb.ToString())
try { [IO.File]::WriteAllText((Join-Path $out 'uia_hits.txt'), $hits.ToString()) } catch { }
# your keyboard shortcuts (to know which keys open the Effects panel and its search here)
try { $k = Get-ChildItem -Path (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Adobe\Premiere Pro') -Recurse -Filter *.kys -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($k) { Copy-Item $k.FullName (Join-Path $out 'shortcuts.kys') -Force } } catch { }
