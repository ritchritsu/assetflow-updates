# AssetFlow: read the Windows clipboard for "Paste anything". Prints one JSON line.
#   files -> {"kind":"files","files":[...]}   picture -> {"kind":"image","file":Out}
#   web page bit -> {"kind":"html","src":...,"text":...}   text -> {"kind":"text","text":...}
param([string]$Out)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Say($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)) }
try {
  $d = [Windows.Forms.Clipboard]::GetDataObject()
  if ($d -eq $null) { Say @{ kind = "empty" }; exit 0 }
  $f = @(); if ([Windows.Forms.Clipboard]::ContainsFileDropList()) { $f = @([Windows.Forms.Clipboard]::GetFileDropList()) }
  if ($f.Count -gt 0) { Say @{ kind = "files"; files = $f }; exit 0 }
  # a web page copy: an animated GIF / video link beats the still frame Windows keeps
  $html = ""; if ($d.GetDataPresent("HTML Format")) { $html = [string]$d.GetData("HTML Format") }
  $src = ""; if ($html -match '<img[^>]+src="([^"]+)"') { $src = [Net.WebUtility]::HtmlDecode($matches[1]) }
  if ($src -match '^https?://.+\.(gif|mp4|webm)(\?|$)') { Say @{ kind = "html"; src = $src; text = "" }; exit 0 }
  # a picture: the PNG stream keeps transparency, the bitmap is the fallback
  if ($d.GetDataPresent("PNG")) { $s = $d.GetData("PNG"); if ($s -is [IO.MemoryStream]) { [IO.File]::WriteAllBytes($Out, $s.ToArray()); Say @{ kind = "image"; file = $Out }; exit 0 } }
  if ([Windows.Forms.Clipboard]::ContainsImage()) { $im = [Windows.Forms.Clipboard]::GetImage(); $im.Save($Out, [Drawing.Imaging.ImageFormat]::Png); $im.Dispose(); Say @{ kind = "image"; file = $Out }; exit 0 }
  if ($src) { Say @{ kind = "html"; src = $src; text = "" }; exit 0 }
  if ([Windows.Forms.Clipboard]::ContainsText()) { Say @{ kind = "text"; text = [Windows.Forms.Clipboard]::GetText() }; exit 0 }
  Say @{ kind = "empty" }
} catch { Say @{ kind = "error"; error = $_.Exception.Message } }
