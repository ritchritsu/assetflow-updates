# AssetFlow helper (runs hidden while AssetFlow is open):
#  - shortcuts: listens for its keys ONLY while Premiere is the window in front, prints the name of each key pressed
#  - clipboard: "clip <file>" on its input -> prints "clip {json}" at once (no new PowerShell per paste)
#  - search: Ctrl+Space shows AssetFlow's search as a real window that's already loaded (instant); the list comes in on "items" lines
# Compiled once into a small DLL next to AssetFlow's data, so later starts are quick. Stops by itself when AssetFlow closes.
param([int]$ParentPid, [string]$Keys = "paste=Ctrl+Shift+V;cmd=Ctrl+Space")
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
try { [Console]::InputEncoding = New-Object Text.UTF8Encoding $false } catch { }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$src = @"
using System; using System.IO; using System.Text; using System.Threading; using System.Diagnostics; using System.Runtime.InteropServices; using System.Windows.Forms; using System.Collections.Specialized; using System.Text.RegularExpressions;
public class AfHelper3 : NativeWindow {
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint vk);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  string[] names, labels; uint[] mods, vks; bool on; int parent; uint lastPid; bool lastIsPr; System.Windows.Forms.Timer t; static object outLock = new object();
  static void Say(string s) { lock (outLock) { Console.Out.WriteLine(s); Console.Out.Flush(); } }
  public AfHelper3(int parentPid, string spec) {
    parent = parentPid; CreateHandle(new CreateParams());
    string[] parts = spec.Split(';'); names = new string[parts.Length]; labels = new string[parts.Length]; mods = new uint[parts.Length]; vks = new uint[parts.Length];
    for (int i = 0; i < parts.Length; i++) { string[] kv = parts[i].Split('='); names[i] = kv[0].Trim(); labels[i] = kv.Length > 1 ? kv[1].Trim() : "";
      foreach (string k0 in labels[i].Split('+')) { string k = k0.Trim().ToUpper();
        if (k == "ALT") mods[i] |= 1; else if (k == "CTRL" || k == "CONTROL") mods[i] |= 2; else if (k == "SHIFT") mods[i] |= 4; else if (k == "WIN") mods[i] |= 8;
        else if (k == "SPACE") vks[i] = 0x20; else if (k.Length == 1) vks[i] = (uint)k[0]; else if (k.StartsWith("F") && k.Length <= 3) { int f; if (int.TryParse(k.Substring(1), out f)) vks[i] = (uint)(0x6F + f); } } }
    t = new System.Windows.Forms.Timer(); t.Interval = 150; t.Tick += Tick; t.Start();
    Thread rd = new Thread(ReadInput); rd.IsBackground = true; rd.Start();
    Say("ok"); }
  bool PremiereInFront() { uint pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid); if (pid == lastPid) return lastIsPr; lastPid = pid; lastIsPr = false;
    try { string n = Process.GetProcessById((int)pid).ProcessName.ToLower(); lastIsPr = n.Contains("premiere") || n.Contains("cephtmlengine"); } catch { } return lastIsPr; }
  void Tick(object s, EventArgs e) {
    if (parent > 0) { try { Process p = Process.GetProcessById(parent); if (p.HasExited) Quit(); } catch { Quit(); } }
    bool want = PremiereInFront(); if (want == on) return; on = want;
    for (int i = 0; i < names.Length; i++) { if (vks[i] == 0) continue;
      if (on) { if (!RegisterHotKey(Handle, i + 1, mods[i] | 0x4000, vks[i])) Say("busy " + labels[i]); } else UnregisterHotKey(Handle, i + 1); } }
  void Quit() { for (int i = 0; i < names.Length; i++) UnregisterHotKey(Handle, i + 1); Environment.Exit(0); }
  protected override void WndProc(ref Message m) { if (m.Msg == 0x0312) { int id = (int)m.WParam - 1; if (id >= 0 && id < names.Length) Say(names[id]); } base.WndProc(ref m); }
  void ReadInput() { string line; try { while ((line = Console.In.ReadLine()) != null) {
      if (line.StartsWith("clip ")) { string outp = line.Substring(5).Trim(); string res = "";
        Thread th = new Thread(() => { res = ReadClip(outp); }); th.SetApartmentState(ApartmentState.STA); th.Start(); th.Join(8000);
        Say("clip " + (res == "" ? "{\"kind\":\"error\",\"error\":\"clipboard busy\"}" : res)); } } } catch { } Quit(); }
  static string J(string s) { StringBuilder b = new StringBuilder("\""); foreach (char c in s ?? "") { if (c == '"') b.Append("\\\""); else if (c == '\\') b.Append("\\\\"); else if (c < 32) b.Append("\\u" + ((int)c).ToString("x4")); else b.Append(c); } return b.Append('"').ToString(); }
  static string ReadClip(string outp) {
    try { IDataObject d = null; for (int k = 0; k < 5 && d == null; k++) { try { d = Clipboard.GetDataObject(); } catch { Thread.Sleep(60); } }
      if (d == null) return "{\"kind\":\"empty\"}";
      if (Clipboard.ContainsFileDropList()) { StringCollection f = Clipboard.GetFileDropList(); if (f.Count > 0) { StringBuilder b = new StringBuilder("{\"kind\":\"files\",\"files\":["); for (int i = 0; i < f.Count; i++) { if (i > 0) b.Append(','); b.Append(J(f[i])); } return b.Append("]}").ToString(); } }
      string html = d.GetDataPresent("HTML Format") ? Convert.ToString(d.GetData("HTML Format")) : ""; string src = "";
      Match mm = Regex.Match(html ?? "", "<img[^>]+src=\"([^\"]+)\"", RegexOptions.IgnoreCase); if (mm.Success) src = System.Net.WebUtility.HtmlDecode(mm.Groups[1].Value);
      if (Regex.IsMatch(src, "^https?://.+\\.(gif|mp4|webm)(\\?|$)", RegexOptions.IgnoreCase)) return "{\"kind\":\"html\",\"src\":" + J(src) + ",\"text\":\"\"}";
      if (d.GetDataPresent("PNG")) { MemoryStream ms = d.GetData("PNG") as MemoryStream; if (ms != null) { File.WriteAllBytes(outp, ms.ToArray()); return "{\"kind\":\"image\",\"file\":" + J(outp) + "}"; } }
      if (Clipboard.ContainsImage()) { System.Drawing.Image im = Clipboard.GetImage(); im.Save(outp, System.Drawing.Imaging.ImageFormat.Png); im.Dispose(); return "{\"kind\":\"image\",\"file\":" + J(outp) + "}"; }
      if (src != "") return "{\"kind\":\"html\",\"src\":" + J(src) + ",\"text\":\"\"}";
      if (Clipboard.ContainsText()) return "{\"kind\":\"text\",\"text\":" + J(Clipboard.GetText()) + "}";
      return "{\"kind\":\"empty\"}"; }
    catch (Exception e) { return "{\"kind\":\"error\",\"error\":" + J(e.Message) + "}"; } }
}
"@
$dir = Join-Path $env:LOCALAPPDATA "AssetFlow"; New-Item -ItemType Directory -Force -Path $dir | Out-Null
$refs = @("System.Windows.Forms", "System.Drawing")
# v4: the search window lives here too (instant). Its source sits next to this script; it's built once per version into a small DLL.
$cs4 = Join-Path $PSScriptRoot "af_helper4.cs"; $h = $null
if (Test-Path $cs4) {
  try { $src4 = [IO.File]::ReadAllText($cs4, [Text.Encoding]::UTF8)
    $md5 = [BitConverter]::ToString([Security.Cryptography.MD5]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($src4))).Replace("-", "").Substring(0, 10)
    $dll4 = Join-Path $dir ("af_helper4_" + $md5 + ".dll")
    if (!(Test-Path $dll4)) { Add-Type -TypeDefinition $src4 -ReferencedAssemblies $refs -OutputAssembly $dll4 -OutputType Library -IgnoreWarnings }
    Add-Type -Path $dll4; [AfHelper4]::Dpi(); $h = New-Object AfHelper4 $ParentPid, $Keys }
  catch { $m = ($_.Exception.Message -replace "[\r\n]+", " | "); if ($m.Length -gt 600) { $m = $m.Substring(0, 600) }; [Console]::Out.WriteLine("log helper v4 failed, using v3: " + $m); [Console]::Out.Flush(); $h = $null } }
if ($h -eq $null) {
  $dll = Join-Path $dir "af_helper3.dll"
  try { if (!(Test-Path $dll)) { Add-Type -TypeDefinition $src -ReferencedAssemblies $refs -OutputAssembly $dll -OutputType Library }
    Add-Type -Path $dll }
  catch { Add-Type -TypeDefinition $src -ReferencedAssemblies $refs }
  $h = New-Object AfHelper3 $ParentPid, $Keys }
[System.Windows.Forms.Application]::Run()
