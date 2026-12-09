# AssetFlow: put one of your presets on the selected clips the real way, through Premiere's own Effects panel
# (Premiere lets no plugin apply a preset, so this does what you'd do: Effects panel, search the name, double-click it).
# Prints one JSON line. AssetFlow then checks in Premiere that the named preset really landed, and copies it over if not.
param([string]$name, [string]$out = '', [string]$mode = 'apply')
$src = @'
using System; using System.Text; using System.Threading; using System.Drawing; using System.Diagnostics; using System.Runtime.InteropServices; using System.Collections.Generic;
public static class AfApply {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint tid, ref GTI g);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, int x, int y, uint d, UIntPtr e);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out PT p);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RC r);
  [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, string l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, StringBuilder l);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern IntPtr SetFocus(IntPtr h);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern short VkKeyScan(char c);
  [StructLayout(LayoutKind.Sequential)] public struct RC { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct GTI { public int cb, flags; public IntPtr act, focus, cap, menu, move, caret; public RC rc; }
  static string Cls(IntPtr h) { StringBuilder s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
  static string Txt(IntPtr h) { StringBuilder s = new StringBuilder(256); GetWindowText(h, s, 256); return s.ToString(); }
  static string J(string s) { StringBuilder b = new StringBuilder("\""); foreach (char c in s ?? "") { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32) b.Append(' '); else b.Append(c); } return b.Append('"').ToString(); }
  static void Key(byte vk, bool shift) { if (shift) keybd_event(0x10, 0, 0, UIntPtr.Zero); keybd_event(vk, 0, 0, UIntPtr.Zero); keybd_event(vk, 0, 2, UIntPtr.Zero); if (shift) keybd_event(0x10, 0, 2, UIntPtr.Zero); }
  static IntPtr Focus(uint tid) { GTI g = new GTI(); g.cb = Marshal.SizeOf(typeof(GTI)); return GetGUIThreadInfo(tid, ref g) ? g.focus : IntPtr.Zero; }
  /* the panel frame a window sits in */
  static IntPtr Frame(IntPtr h) { IntPtr best = IntPtr.Zero; for (IntPtr p = h; p != IntPtr.Zero; p = GetParent(p)) { string t = Txt(p); if (t == "DroverLord - TabPanel Window") best = p; if (t == "DroverLord - Frame Window") return best != IntPtr.Zero ? best : p; } return best; }
  static List<IntPtr> Edits(IntPtr root) { List<IntPtr> L = new List<IntPtr>(); EnumChildWindows(root, delegate(IntPtr h, IntPtr l) { if (Cls(h) == "Edit" && IsWindowVisible(h)) L.Add(h); return true; }, IntPtr.Zero); return L; }
  /* "find": only put the name in the Effects panel's search (no mouse), so you drag the real preset on yourself */
  static string Type(IntPtr ed, uint tid, string name) {
    uint me = GetCurrentThreadId(); bool at = AttachThreadInput(me, tid, true); SetFocus(ed); if (at) AttachThreadInput(me, tid, false); Thread.Sleep(60);
    keybd_event(0x11, 0, 0, UIntPtr.Zero); Key(0x41, false); keybd_event(0x11, 0, 2, UIntPtr.Zero); Key(0x2E, false); Thread.Sleep(40);   // Ctrl+A, Delete
    foreach (char c in name) { short v = VkKeyScan(c); if (v == -1) continue; Key((byte)(v & 0xff), (v & 0x100) != 0); Thread.Sleep(4); }
    Thread.Sleep(120); StringBuilder now = new StringBuilder(512); SendMessage(ed, 0x000D, (IntPtr)512, now); return now.ToString(); }
  public static string Find(string name) {
    try { SetProcessDPIAware(); } catch { }
    IntPtr fg = GetForegroundWindow(); uint pid; uint tid = GetWindowThreadProcessId(fg, out pid);
    string pn = ""; try { pn = Process.GetProcessById((int)pid).ProcessName; } catch { }
    if (!pn.StartsWith("Adobe Premiere Pro")) return "{\"ok\":false,\"why\":\"Premiere isn't the window in front\"}";
    for (int w = 0; w < 30 && (GetAsyncKeyState(0x10) < 0 || GetAsyncKeyState(0x11) < 0 || GetAsyncKeyState(0x12) < 0); w++) Thread.Sleep(30);
    Key(0x37, true); Thread.Sleep(300);   // Shift+7: Effects panel
    IntPtr frame = Frame(Focus(tid));
    List<IntPtr> E = frame != IntPtr.Zero ? Edits(frame) : new List<IntPtr>();
    if (E.Count != 1) { Key(0x46, true); Thread.Sleep(150); IntPtr f2 = Focus(tid); if (Cls(f2) == "Edit") { E.Clear(); E.Add(f2); } }   // Shift+F: the panel's search box
    if (E.Count != 1) return "{\"ok\":false,\"why\":\"couldn't find the Effects panel's search box\"}";
    string got = Type(E[0], tid, name);
    if (got != name) { got = Type(E[0], tid, name); }
    return got == name ? "{\"ok\":true}" : "{\"ok\":false,\"why\":\"the search box shows " + J(got).Trim('"') + "\"}"; }
  public static string Run(string name, string outDir) {
    try { SetProcessDPIAware(); } catch { }
    IntPtr fg = GetForegroundWindow(); uint pid; uint tid = GetWindowThreadProcessId(fg, out pid);
    string pn = ""; try { pn = Process.GetProcessById((int)pid).ProcessName; } catch { }
    if (!pn.StartsWith("Adobe Premiere Pro")) return "{\"ok\":false,\"why\":\"Premiere isn't the window in front (" + pn + ")\"}";
    for (int w = 0; w < 30 && (GetAsyncKeyState(0x10) < 0 || GetAsyncKeyState(0x11) < 0 || GetAsyncKeyState(0x12) < 0 || GetAsyncKeyState(1) < 0); w++) Thread.Sleep(50);   // keys / mouse let go first
    Key(0x37, true); Thread.Sleep(450);   // Shift+7: Effects panel
    IntPtr f1 = Focus(tid), frame = Frame(f1);
    if (frame == IntPtr.Zero) return "{\"ok\":false,\"why\":\"Effects panel didn't take focus\",\"focus\":" + J(Cls(f1) + "/" + Txt(f1)) + "}";
    List<IntPtr> E = Edits(frame);
    if (E.Count != 1) return "{\"ok\":false,\"why\":\"search box not found\",\"edits\":" + E.Count + "}";
    IntPtr ed = E[0]; StringBuilder old = new StringBuilder(512); SendMessage(ed, 0x000D, (IntPtr)512, old);   // WM_GETTEXT
    RC fr, er; GetWindowRect(frame, out fr); GetWindowRect(ed, out er);
    /* Premiere filters only on real typing: click into its search box, clear it, type the name */
    PT keep0; GetCursorPos(out keep0);
    SetCursorPos((er.L + er.R) / 2, (er.T + er.B) / 2); Thread.Sleep(40); mouse_event(2, 0, 0, 0, UIntPtr.Zero); mouse_event(4, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(120);
    SetCursorPos(keep0.X, keep0.Y);
    keybd_event(0x11, 0, 0, UIntPtr.Zero); Key(0x41, false); keybd_event(0x11, 0, 2, UIntPtr.Zero); Key(0x2E, false); Thread.Sleep(80);   // Ctrl+A, Delete
    foreach (char c in name) { short v = VkKeyScan(c); if (v == -1) continue; byte vk = (byte)(v & 0xff); bool sh = (v & 0x100) != 0; Key(vk, sh); Thread.Sleep(8); }
    Thread.Sleep(900);
    StringBuilder now = new StringBuilder(512); SendMessage(ed, 0x000D, (IntPtr)512, now);
    int x0 = fr.L + 2, x1 = fr.L + (int)((fr.R - fr.L) * 0.7), y0 = er.B + 6, y1 = fr.B - 30;
    if (x1 - x0 < 60 || y1 - y0 < 30) return "{\"ok\":false,\"why\":\"Effects panel too small\"}";
    List<int[]> rows = new List<int[]>();
    using (Bitmap bm = new Bitmap(x1 - x0, y1 - y0)) {
      using (Graphics g = Graphics.FromImage(bm)) g.CopyFromScreen(x0, y0, 0, 0, bm.Size);
      int top = -1, left = 99999, gap = 0;
      for (int y = 0; y < bm.Height; y++) { int lx = -1;
        for (int x = 0; x < bm.Width; x++) { Color c = bm.GetPixel(x, y); int mx = Math.Max(c.R, Math.Max(c.G, c.B)), mn = Math.Min(c.R, Math.Min(c.G, c.B)); if (mx > 140 && mx - mn < 70) { lx = x; break; } }
        if (lx >= 0) { if (top < 0) { top = y; left = lx; } else left = Math.Min(left, lx); gap = 0; }
        else if (top >= 0 && ++gap > 2) { if (y - gap - top >= 5) rows.Add(new int[] { top, y - gap, left }); top = -1; left = 99999; gap = 0; } }
      if (top >= 0) rows.Add(new int[] { top, bm.Height - 1, left });
      if (outDir != "") { try { bm.Save(System.IO.Path.Combine(outDir, "apply.png")); } catch { } } }
    StringBuilder rs = new StringBuilder("["); for (int i = 0; i < rows.Count; i++) rs.Append((i > 0 ? "," : "") + "[" + rows[i][0] + "," + rows[i][1] + "," + rows[i][2] + "]"); rs.Append("]");
    int best = -1, minL = 99999; for (int i = 0; i < rows.Count; i++) { minL = Math.Min(minL, rows[i][2]); if (best < 0 || rows[i][2] > rows[best][2]) best = i; }
    if (rows.Count < 2 || best < 0 || rows[best][2] < minL + 8) { SendMessage(ed, 0x000C, IntPtr.Zero, old.ToString()); return "{\"ok\":false,\"why\":\"preset not in the Effects panel\",\"typed\":" + J(now.ToString()) + ",\"rows\":" + rs + "}"; }
    int cx = x0 + rows[best][2] + 28, cy = y0 + (rows[best][0] + rows[best][1]) / 2;
    PT keep; GetCursorPos(out keep); string how = "double-click";
    SetCursorPos(cx, cy); Thread.Sleep(40);
    mouse_event(2, 0, 0, 0, UIntPtr.Zero); mouse_event(4, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(70);
    mouse_event(2, 0, 0, 0, UIntPtr.Zero); mouse_event(4, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(450);
    IntPtr fg2 = GetForegroundWindow(); uint pid2; GetWindowThreadProcessId(fg2, out pid2);
    if (fg2 != fg && pid2 == pid) {   /* some Premiere versions open the preset's Properties on a double-click: close it and drag the preset onto Effect Controls instead */
      Key(0x1B, false); Thread.Sleep(300); how = "drag";
      Key(0x35, true); Thread.Sleep(450);   // Shift+5: Effect Controls
      IntPtr ec = Frame(Focus(tid)); RC r2;
      if (ec == IntPtr.Zero || ec == frame || !GetWindowRect(ec, out r2)) { SetCursorPos(keep.X, keep.Y); return "{\"ok\":false,\"why\":\"double-click opened a dialog and Effect Controls isn't beside the Effects panel\",\"rows\":" + rs + "}"; }
      int tx = r2.L + (r2.R - r2.L) / 3, ty = r2.T + (r2.B - r2.T) / 2;
      SetCursorPos(cx, cy); Thread.Sleep(60); mouse_event(2, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(80);
      for (int k = 1; k <= 20; k++) { SetCursorPos(cx + (tx - cx) * k / 20, cy + (ty - cy) * k / 20); Thread.Sleep(25); }
      Thread.Sleep(150); mouse_event(4, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(200); }
    SetCursorPos(keep.X, keep.Y);
    return "{\"ok\":true,\"how\":\"" + how + "\",\"x\":" + cx + ",\"y\":" + cy + ",\"rows\":" + rs + ",\"old\":" + J(old.ToString()) + "}"; }
}
'@
try {
  $dir = Join-Path $env:LOCALAPPDATA "AssetFlow"; New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $md5 = [BitConverter]::ToString([Security.Cryptography.MD5]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($src))).Replace("-", "").Substring(0, 10)
  $dll = Join-Path $dir ("af_apply_" + $md5 + ".dll")
  if (!(Test-Path $dll)) { Add-Type -TypeDefinition $src -ReferencedAssemblies System.Drawing -OutputAssembly $dll -OutputType Library }
  Add-Type -Path $dll
  if ($mode -eq 'find') { [Console]::Out.WriteLine([AfApply]::Find($name)) } else { [Console]::Out.WriteLine([AfApply]::Run($name, $out)) }
} catch { $m = ($_.Exception.Message -replace '[\r\n"\\]+', ' '); [Console]::Out.WriteLine('{"ok":false,"why":"' + $m + '"}') }
