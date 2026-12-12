using System; using System.IO; using System.Text; using System.Threading; using System.Diagnostics; using System.Drawing; using System.Drawing.Drawing2D;
using System.Runtime.InteropServices; using System.Windows.Forms; using System.Collections.Generic; using System.Collections.Specialized; using System.Text.RegularExpressions;

/* AssetFlow helper v4: shortcuts, instant clipboard, and the search window (a real Windows window that is already open, just hidden,
   so Ctrl+Space shows it at once and typing is instant). Talks to the AssetFlow panel through its input/output lines. */
/* colours of the search window; the panel sends "theme bg field name dim acc line" (hex) when you pick a theme in Settings > Look */
public static class AfTheme {
  public static Color Bg = Color.FromArgb(29, 29, 31), Field = Color.FromArgb(42, 42, 45), Name = Color.FromArgb(235, 235, 235), Text = Color.White,
    Dim = Color.FromArgb(142, 142, 147), Acc = Color.FromArgb(10, 132, 255), SelDim = Color.FromArgb(220, 233, 255), Line = Color.FromArgb(70, 70, 75);
  public static string FontName = "Segoe UI";
  static HashSet<string> installed;
  /* "sf": SF Pro if it's installed, else Windows' closest modern UI font */
  static string PickFont(string want) { string[] c = want == "sf" ? new string[] { "SF Pro Text", "SF Pro", "SF Pro Display", "Segoe UI Variable Text", "Segoe UI" } : new string[] { "Segoe UI" };
    try { if (installed == null) { installed = new HashSet<string>(StringComparer.OrdinalIgnoreCase); foreach (FontFamily ff in FontFamily.Families) installed.Add(ff.Name); }
      foreach (string n in c) if (installed.Contains(n)) return n; } catch { } return "Segoe UI"; }
  static Color Hex(string h) { h = h.Trim().TrimStart('#'); return Color.FromArgb(Convert.ToInt32(h.Substring(0, 2), 16), Convert.ToInt32(h.Substring(2, 2), 16), Convert.ToInt32(h.Substring(4, 2), 16)); }
  static Color Mix(Color a, Color b, float t) { return Color.FromArgb((int)(a.R + (b.R - a.R) * t), (int)(a.G + (b.G - a.G) * t), (int)(a.B + (b.B - a.B) * t)); }
  public static bool Parse(string s) { try { string[] p = s.Trim().Split(' '); if (p.Length < 6) return false;
      Color bg = Hex(p[0]), fi = Hex(p[1]), nm = Hex(p[2]), dm = Hex(p[3]), ac = Hex(p[4]), ln = Hex(p[5]);
      Bg = bg; Field = fi; Name = nm; Dim = dm; Acc = ac; Line = ln; Text = Mix(nm, Color.White, 0.5f); SelDim = Mix(ac, Color.White, 0.82f);
      FontName = PickFont(p.Length > 6 ? p[6].Trim() : ""); return true; } catch { return false; } } }

public class AfItem { public string Id, Name, Group, Hint, Low, LowAll, Kind; }

public class AfList : Control {
  public List<AfItem> Items = new List<AfItem>(); public int Sel = 0, Off = 0, RowH = 30, Nums = 0; public float K = 1f;
  public Action<AfItem> OnPick; public Font NameFont, SmallFont; public string EmptyText = "";
  public AfList() { DoubleBuffered = true; SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true); }
  public int Rows { get { return Math.Max(1, ClientSize.Height / RowH); } }
  public void SetItems(List<AfItem> l) { Items = l; Sel = 0; Off = 0; Invalidate(); }
  public void Step(int d) { if (Items.Count == 0) return; Sel = Math.Max(0, Math.Min(Items.Count - 1, Sel + d)); if (Sel < Off) Off = Sel; if (Sel >= Off + Rows) Off = Sel - Rows + 1; Invalidate(); }
  public AfItem Current { get { return Sel >= 0 && Sel < Items.Count ? Items[Sel] : null; } }
  static Color KindColor(string k) {
    if (k == "fx") return Color.FromArgb(191, 90, 242); if (k == "mine") return Color.FromArgb(255, 204, 0); if (k == "anim" || k == "look") return Color.FromArgb(10, 132, 255);
    if (k == "feel") return Color.FromArgb(100, 210, 255); if (k == "act") return Color.FromArgb(255, 159, 10); if (k == "seq") return Color.FromArgb(48, 209, 88); if (k == "bin") return Color.FromArgb(172, 142, 104); if (k == "as") return Color.FromArgb(255, 105, 180); return Color.FromArgb(142, 142, 147); }
  protected override void OnPaint(PaintEventArgs e) {
    Graphics g = e.Graphics; g.Clear(BackColor); g.SmoothingMode = SmoothingMode.AntiAlias;
    if (Items.Count == 0) { TextRenderer.DrawText(g, EmptyText, SmallFont, ClientRectangle, AfTheme.Dim, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter); return; }
    int pad = (int)(10 * K);
    for (int i = Off; i < Items.Count && i < Off + Rows + 1; i++) {
      AfItem it = Items[i]; Rectangle r = new Rectangle(0, (i - Off) * RowH, ClientSize.Width, RowH); bool sel = i == Sel;
      if (sel) { using (GraphicsPath p = Round(new Rectangle(r.X, r.Y + 1, r.Width - 1, r.Height - 2), (int)(7 * K))) using (SolidBrush b = new SolidBrush(AfTheme.Acc)) g.FillPath(b, p); }
      int d = (int)(7 * K); using (SolidBrush bb = new SolidBrush(sel ? Color.White : KindColor(it.Kind))) g.FillEllipse(bb, r.X + pad, r.Y + (r.Height - d) / 2, d, d);
      string grp = it.Group + (string.IsNullOrEmpty(it.Hint) ? "" : "  ·  " + it.Hint) + (i < Nums ? "   Alt+" + (i + 1) : "");
      Size gs = TextRenderer.MeasureText(g, grp, SmallFont, new Size(int.MaxValue, RowH), TextFormatFlags.NoPadding | TextFormatFlags.SingleLine);
      int gw = Math.Min(gs.Width, r.Width / 2);
      TextRenderer.DrawText(g, grp, SmallFont, new Rectangle(r.Right - pad - gw, r.Y, gw, r.Height), sel ? AfTheme.SelDim : AfTheme.Dim, TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis);
      int nx = r.X + pad * 2 + d; TextRenderer.DrawText(g, it.Name, NameFont, new Rectangle(nx, r.Y, r.Right - pad * 2 - gw - nx, r.Height), sel ? Color.White : AfTheme.Name, TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis); } }
  public static GraphicsPath Round(Rectangle r, int rad) { GraphicsPath p = new GraphicsPath(); int d = rad * 2; p.AddArc(r.X, r.Y, d, d, 180, 90); p.AddArc(r.Right - d, r.Y, d, d, 270, 90); p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90); p.AddArc(r.X, r.Bottom - d, d, d, 90, 90); p.CloseFigure(); return p; }
  protected override void OnMouseMove(MouseEventArgs e) { int i = Off + e.Y / RowH; if (i >= 0 && i < Items.Count && i != Sel) { Sel = i; Invalidate(); } }
  protected override void OnMouseClick(MouseEventArgs e) { int i = Off + e.Y / RowH; if (i >= 0 && i < Items.Count && OnPick != null) { Sel = i; OnPick(Items[i]); } }
  protected override void OnMouseWheel(MouseEventArgs e) { int n = Math.Max(0, Items.Count - Rows); Off = Math.Max(0, Math.Min(n, Off - Math.Sign(e.Delta) * 3)); Invalidate(); }
}

public class AfPalette : Form {
  [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int v, int size);
  public TextBox Box; public AfList Lst; Label foot; Panel field, gap; public float K = 1f;
  public List<AfItem> All = new List<AfItem>(); public List<string> Recent = new List<string>();
  public Action<AfItem> OnRun; public Action OnHidden, OnEscape; bool shown;
  int S(float v) { return (int)Math.Round(v * K); }
  protected override CreateParams CreateParams { get { CreateParams c = base.CreateParams; c.ClassStyle |= 0x20000; c.ExStyle |= 0x80; return c; } }   // drop shadow; no taskbar button
  public AfPalette() {
    FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; TopMost = true; StartPosition = FormStartPosition.Manual; KeyPreview = true; Text = "AssetFlow search";
    BackColor = AfTheme.Bg; using (Graphics g = CreateGraphics()) K = g.DpiX / 96f;
    Size = new Size(S(580), S(408)); Padding = new Padding(S(10));
    Font f = new Font("Segoe UI", 12f), nf = new Font("Segoe UI", 9.75f), sf = new Font("Segoe UI", 8.25f);
    field = new Panel(); field.BackColor = AfTheme.Field; field.Padding = new Padding(S(10), S(8), S(10), S(6)); field.Dock = DockStyle.Top; field.Height = S(44);
    Box = new TextBox(); Box.BorderStyle = BorderStyle.None; Box.BackColor = field.BackColor; Box.ForeColor = AfTheme.Text; Box.Font = f; Box.Dock = DockStyle.Fill; field.Controls.Add(Box);
    foot = new Label(); foot.Dock = DockStyle.Bottom; foot.Height = S(24); foot.ForeColor = AfTheme.Dim; foot.Font = sf; foot.TextAlign = ContentAlignment.MiddleLeft;
    foot.Text = "↑↓ pick     Enter do it     Esc close";
    gap = new Panel(); gap.Dock = DockStyle.Top; gap.Height = S(8); gap.BackColor = BackColor;
    Lst = new AfList(); Lst.Dock = DockStyle.Fill; Lst.BackColor = BackColor; Lst.K = K; Lst.RowH = S(30); Lst.NameFont = nf; Lst.SmallFont = sf; Lst.EmptyText = "Nothing called that. Try fewer letters.";
    Controls.Add(Lst); Controls.Add(gap); Controls.Add(field); Controls.Add(foot);
    Box.TextChanged += delegate { Filter(); };
    KeyDown += KeyNav;
    Lst.OnPick = delegate(AfItem it) { Run(it); };
    Deactivate += delegate { HidePal(); };
    Paint += delegate(object s, PaintEventArgs e) { using (Pen p = new Pen(AfTheme.Line)) e.Graphics.DrawRectangle(p, 0, 0, Width - 1, Height - 1); };
    if (!IsHandleCreated) CreateHandle(); try { int v = 2; DwmSetWindowAttribute(Handle, 33, ref v, 4); } catch { }   // rounded corners on Windows 11
    Filter(); }
  string fontNow = "Segoe UI";
  public void ApplyTheme() { if (AfTheme.FontName != fontNow) { try { fontNow = AfTheme.FontName; Box.Font = new Font(fontNow, 12f); Lst.NameFont = new Font(fontNow, 9.75f); Lst.SmallFont = new Font(fontNow, 8.25f); foot.Font = Lst.SmallFont; } catch { } }
    BackColor = AfTheme.Bg; field.BackColor = AfTheme.Field; Box.BackColor = AfTheme.Field; Box.ForeColor = AfTheme.Text;
    foot.ForeColor = AfTheme.Dim; foot.BackColor = AfTheme.Bg; gap.BackColor = AfTheme.Bg; Lst.BackColor = AfTheme.Bg; Invalidate(true); }
  void KeyNav(object s, KeyEventArgs e) {
    if (e.KeyCode == Keys.Escape || (e.Control && e.KeyCode == Keys.Space)) { e.Handled = e.SuppressKeyPress = true; HidePal(); if (OnEscape != null) OnEscape(); }
    else if (e.KeyCode == Keys.Down) { e.Handled = e.SuppressKeyPress = true; Lst.Step(1); }
    else if (e.KeyCode == Keys.Up) { e.Handled = e.SuppressKeyPress = true; Lst.Step(-1); }
    else if (e.KeyCode == Keys.PageDown) { e.Handled = e.SuppressKeyPress = true; Lst.Step(Lst.Rows); }
    else if (e.KeyCode == Keys.PageUp) { e.Handled = e.SuppressKeyPress = true; Lst.Step(-Lst.Rows); }
    else if (e.KeyCode == Keys.Enter) { e.Handled = e.SuppressKeyPress = true; Run(Lst.Current); }
    else if (e.Alt && !e.Control && e.KeyCode >= Keys.D1 && e.KeyCode <= Keys.D9) { e.Handled = e.SuppressKeyPress = true; int n = e.KeyCode - Keys.D1; if (n < Lst.Nums && n < Lst.Items.Count) Run(Lst.Items[n]); }   // Alt+1…9: your favourite / most used files, straight in
    else if (e.Control && !e.Alt && e.KeyCode == Keys.A) { e.Handled = e.SuppressKeyPress = true; Box.Focus(); Box.SelectAll(); }   // the plain Windows text box ignores Ctrl+A
    else if (e.Control && !e.Alt && e.KeyCode == Keys.Back) { e.Handled = e.SuppressKeyPress = true;   // Ctrl+Backspace: delete the last word (instead of typing a box character)
      if (Box.SelectionLength > 0) Box.SelectedText = "";
      else { int p = Box.SelectionStart, i = p; string t = Box.Text; while (i > 0 && t[i - 1] == ' ') i--; while (i > 0 && t[i - 1] != ' ') i--; if (i < p) { Box.Text = t.Remove(i, p - i); Box.SelectionStart = i; } } } }
  void Run(AfItem it) { if (it == null) return; Recent.Remove(it.Id); Recent.Insert(0, it.Id); if (Recent.Count > 30) Recent.RemoveAt(30); HidePal(); if (OnRun != null) OnRun(it); }
  public void HidePal() { if (!shown) return; shown = false; Hide(); if (OnHidden != null) OnHidden(); }
  public void Popup(Rectangle area) {
    Rectangle wa = Screen.FromRectangle(area).WorkingArea; int x = area.Left + (area.Width - Width) / 2, y = area.Top + (int)(area.Height * 0.16);
    Location = new Point(Math.Max(wa.Left, Math.Min(wa.Right - Width, x)), Math.Max(wa.Top, Math.Min(wa.Bottom - Height, y)));
    Box.Text = ""; Filter(); shown = true; Show(); Activate(); Box.Focus(); }
  public bool IsOpen { get { return shown; } }
  static double Score(AfItem it, string[] words, List<string> recent) { double s = 0;
    foreach (string w in words) { int i = it.Low.IndexOf(w, StringComparison.Ordinal);
      if (i == 0) s += 100; else if (i > 0 && " -_:(·/".IndexOf(it.Low[i - 1]) >= 0) s += 80; else if (i > 0) s += 55; else if (it.LowAll.IndexOf(w, StringComparison.Ordinal) >= 0) s += 30;
      else { int j = 0; foreach (char ch in it.Low) { if (ch == w[j]) { j++; if (j == w.Length) break; } } if (j < w.Length) return -1; s += 12; } }
    int r = recent.IndexOf(it.Id); if (r >= 0) s += 40 - r * 2; return s - it.Low.Length * 0.05; }
  public void Filter() {
    string q = Box.Text.Trim().ToLowerInvariant(); string[] words = q.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries); List<AfItem> outl = new List<AfItem>();
    if (words.Length == 0) {
      foreach (AfItem x in All) { if (outl.Count >= 9) break; if (x.Kind == "as") outl.Add(x); }   // your favourite and most used files first (Alt+1…9)
      int nf = outl.Count;
      foreach (string id in Recent) { AfItem f = All.Find(delegate(AfItem x) { return x.Id == id; }); if (f != null && f.Kind != "as" && outl.Count < nf + 8) outl.Add(f); }
      foreach (AfItem x in All) { if (outl.Count >= nf + 14) break; if ((x.Kind == "act" || x.Kind == "nav") && !outl.Contains(x)) outl.Add(x); }
      Lst.Nums = nf; }
    else { List<KeyValuePair<double, AfItem>> sc = new List<KeyValuePair<double, AfItem>>();
      foreach (AfItem x in All) { double v = Score(x, words, Recent); if (v >= 0) sc.Add(new KeyValuePair<double, AfItem>(v, x)); }
      sc.Sort(delegate(KeyValuePair<double, AfItem> a, KeyValuePair<double, AfItem> b) { return b.Key.CompareTo(a.Key); });
      for (int i = 0; i < sc.Count && i < 60; i++) outl.Add(sc[i].Value); Lst.Nums = 0; }
    Lst.EmptyText = All.Count == 0 ? "Loading the list…" : "Nothing called that. Try fewer letters."; Lst.SetItems(outl); }
  public void SetItems(List<AfItem> l, List<string> rec) { All = l; if (rec != null) Recent = rec; Filter(); }
}

public class AfToast : Form {
  Label l; protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams { get { CreateParams c = base.CreateParams; c.ExStyle |= 0x80 | 0x08000000 | 0x8; return c; } }   // tool window, never takes focus, on top
  public AfToast() { FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; TopMost = true; StartPosition = FormStartPosition.Manual;
    l = new Label(); l.Dock = DockStyle.Fill; l.TextAlign = ContentAlignment.MiddleCenter; l.Font = new Font("Segoe UI", 9.75f); Controls.Add(l); }
  public void Set(string msg, bool err, float k) { BackColor = err ? Color.FromArgb(58, 20, 20) : Color.FromArgb(20, 48, 30); l.ForeColor = err ? Color.FromArgb(255, 208, 208) : Color.FromArgb(214, 245, 223); l.Text = msg;
    Size sz = TextRenderer.MeasureText(msg, l.Font); Size = new Size(Math.Min((int)(640 * k), sz.Width + (int)(32 * k)), sz.Height + (int)(18 * k)); }
}

public class AfHelper4 : NativeWindow {
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint vk);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
  public struct RECT { public int Left, Top, Right, Bottom; }
  string[] names, labels; uint[] mods, vks; bool on; int parent; uint lastPid; bool lastIsPr; System.Windows.Forms.Timer t; static object outLock = new object();
  AfPalette pal; IntPtr prevFg = IntPtr.Zero; string tmpDir; bool smart; uint premSeq = 0;
  static void Say(string s) { lock (outLock) { Console.Out.WriteLine(s); Console.Out.Flush(); } }
  public static void Dpi() { try { SetProcessDPIAware(); } catch { } }
  public AfHelper4(int parentPid, string spec) {
    parent = parentPid; CreateHandle(new CreateParams());
    tmpDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AssetFlow\\pasted"); try { Directory.CreateDirectory(tmpDir); } catch { }
    if (Regex.IsMatch(spec, "(^|;)paste=Ctrl\\+V(;|$)", RegexOptions.IgnoreCase)) { smart = true; spec += ";copy=Ctrl+C;cut=Ctrl+X"; }
    string[] parts = spec.Split(';'); names = new string[parts.Length]; labels = new string[parts.Length]; mods = new uint[parts.Length]; vks = new uint[parts.Length];
    for (int i = 0; i < parts.Length; i++) { string[] kv = parts[i].Split('='); names[i] = kv[0].Trim(); labels[i] = kv.Length > 1 ? kv[1].Trim() : "";
      foreach (string k0 in labels[i].Split('+')) { string k = k0.Trim().ToUpper();
        if (k == "ALT") mods[i] |= 1; else if (k == "CTRL" || k == "CONTROL") mods[i] |= 2; else if (k == "SHIFT") mods[i] |= 4; else if (k == "WIN") mods[i] |= 8;
        else if (k == "SPACE") vks[i] = 0x20; else if (k.Length == 1) vks[i] = (uint)k[0]; else if (k.StartsWith("F") && k.Length <= 3) { int f; if (int.TryParse(k.Substring(1), out f)) vks[i] = (uint)(0x6F + f); } } }
    try { pal = new AfPalette(); pal.OnRun = delegate(AfItem it) { Say("run " + it.Id); Back(); }; pal.OnHidden = delegate { }; pal.OnEscape = delegate { Back(); }; }
    catch (Exception e) { pal = null; Say("log search window failed: " + e.Message); }   // shortcuts and paste still work without it
    t = new System.Windows.Forms.Timer(); t.Interval = 120; t.Tick += Tick; t.Start();
    Thread rd = new Thread(ReadInput); rd.IsBackground = true; rd.Start();
    Say(pal != null ? "ok palette" : "ok"); }
  /* a small note near the bottom of Premiere for a moment: what the search just did (or why it couldn't) */
  Form toastF; System.Windows.Forms.Timer toastT;
  void Toast(string msg, bool err) {
    if (toastF == null) { toastF = new AfToast(); toastT = new System.Windows.Forms.Timer(); toastT.Interval = 2600; toastT.Tick += delegate { toastT.Stop(); toastF.Hide(); }; }
    AfToast f = (AfToast)toastF; f.Set(msg, err, pal.K); RECT r; Rectangle area = Screen.PrimaryScreen.WorkingArea;
    if (prevFg != IntPtr.Zero && GetWindowRect(prevFg, out r) && r.Right - r.Left > 200) area = new Rectangle(r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top);
    f.Location = new Point(area.Left + (area.Width - f.Width) / 2, area.Bottom - f.Height - (int)(60 * pal.K)); f.Show(); toastT.Stop(); toastT.Start(); }
  void Back() { IntPtr p = prevFg; if (p != IntPtr.Zero) SetForegroundWindow(p); }
  bool PremiereInFront() { uint pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid); if (pid == lastPid) return lastIsPr; lastPid = pid; lastIsPr = false;
    try { string n = Process.GetProcessById((int)pid).ProcessName.ToLower(); lastIsPr = n.Contains("premiere") || n.Contains("cephtmlengine"); } catch { } return lastIsPr; }
  void Tick(object s, EventArgs e) {
    if (parent > 0) { try { Process p = Process.GetProcessById(parent); if (p.HasExited) Quit(); } catch { Quit(); } }
    bool want = PremiereInFront(); if (want == on) return; on = want;
    for (int i = 0; i < names.Length; i++) { if (vks[i] == 0) continue;
      if (on) { if (!RegisterHotKey(Handle, i + 1, mods[i] | 0x4000, vks[i])) Say("busy " + labels[i]); } else UnregisterHotKey(Handle, i + 1); } }
  void Quit() { for (int i = 0; i < names.Length; i++) UnregisterHotKey(Handle, i + 1); Environment.Exit(0); }
  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x0312) { int id = (int)m.WParam - 1; if (id >= 0 && id < names.Length) {
        if (names[id] == "cmd") { if (pal != null) ShowPalette(); else Say("cmd"); }
        else if (names[id] == "paste") PasteKey(id);
        else if (names[id] == "copy" || names[id] == "cut") { Forward(id); System.Windows.Forms.Timer w = new System.Windows.Forms.Timer(); w.Interval = 400; w.Tick += delegate { w.Stop(); w.Dispose(); premSeq = GetClipboardSequenceNumber(); }; w.Start(); }
        else Say(names[id]); } }
    base.WndProc(ref m); }
  void ShowPalette() {
    if (pal.IsOpen) { pal.HidePal(); return; }
    prevFg = GetForegroundWindow(); RECT r; Rectangle area = Screen.PrimaryScreen.WorkingArea;
    if (prevFg != IntPtr.Zero && GetWindowRect(prevFg, out r) && r.Right - r.Left > 200) area = new Rectangle(r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top);
    pal.Popup(area); Say("shown");
    if (GetForegroundWindow() != pal.Handle) {   // Windows can refuse focus to a background app: borrow the front window's input for a moment
      uint pid; uint ft = GetWindowThreadProcessId(GetForegroundWindow(), out pid), me = GetCurrentThreadId();
      AttachThreadInput(me, ft, true); SetForegroundWindow(pal.Handle); pal.Activate(); pal.Box.Focus(); AttachThreadInput(me, ft, false); } }
  /* Ctrl+Shift+V is also Premiere's own "Paste Insert". If you copied clips inside Premiere, Premiere gets the key as usual; anything else is pasted by AssetFlow. */
  /* Ctrl+V (smart): AssetFlow takes it only for things Premiere can't paste itself: pictures, screenshots, files, GIF / picture / video links.
     Text, and clips you copied inside Premiere, go to Premiere as usual (so typing and Premiere's own copy & paste keep working).
     Ctrl+Shift+V: AssetFlow pastes anything (text becomes a title, colours a colour card) except clips copied inside Premiere (its Paste Insert). */
  void PasteKey(int id) {
    string fmts = ""; bool premiere = false;
    try { IDataObject d = Clipboard.GetDataObject(); if (d != null) { string[] f = d.GetFormats(false); fmts = string.Join(",", f);
        foreach (string x in f) if (Regex.IsMatch(x, "premiere|adobe|mediacore|dvaclip|pproclip|dynamiclink", RegexOptions.IgnoreCase)) premiere = true; } } catch { }
    if (!premiere && premSeq != 0 && GetClipboardSequenceNumber() == premSeq) premiere = true;   // the last thing copied was in Premiere
    string j = premiere ? "" : ReadClip(Path.Combine(tmpDir, "clip_" + DateTime.Now.Ticks + ".png"));
    bool mine = !premiere && !j.Contains("\"kind\":\"empty\"") && !j.Contains("\"kind\":\"error\"");
    if (mine && smart && j.StartsWith("{\"kind\":\"text\"")) mine = Regex.IsMatch(j, "^\\{\"kind\":\"text\",\"text\":\"\\s*https?://[^\\s\"]*(\\.(gif|png|jpe?g|webp|mp4|mov|webm)(\\?[^\\s\"]*)?|(tenor|giphy|imgur)\\.com/[^\\s\"]*)\\s*\"\\}$", RegexOptions.IgnoreCase);
    if (mine && smart && j.StartsWith("{\"kind\":\"html\"") && !Regex.IsMatch(j, "\\.(gif|mp4|webm)", RegexOptions.IgnoreCase)) mine = false;   // copied text from a web page: that's typing, let Premiere paste it
    if (!mine) { Forward(id); return; }
    Say("pasteclip " + j); }
  void Forward(int id) {
    UnregisterHotKey(Handle, id + 1); byte vk = (byte)vks[id];
    bool needC = (mods[id] & 2) != 0 && GetAsyncKeyState(0x11) >= 0, needS = (mods[id] & 4) != 0 && GetAsyncKeyState(0x10) >= 0, needA = (mods[id] & 1) != 0 && GetAsyncKeyState(0x12) >= 0;
    if (needC) keybd_event(0x11, 0, 0, UIntPtr.Zero); if (needS) keybd_event(0x10, 0, 0, UIntPtr.Zero); if (needA) keybd_event(0x12, 0, 0, UIntPtr.Zero);
    keybd_event(vk, 0, 0, UIntPtr.Zero); keybd_event(vk, 0, 2, UIntPtr.Zero);
    if (needA) keybd_event(0x12, 0, 2, UIntPtr.Zero); if (needS) keybd_event(0x10, 0, 2, UIntPtr.Zero); if (needC) keybd_event(0x11, 0, 2, UIntPtr.Zero);
    System.Windows.Forms.Timer re = new System.Windows.Forms.Timer(); re.Interval = 250;
    re.Tick += delegate { re.Stop(); re.Dispose(); if (on && !RegisterHotKey(Handle, id + 1, mods[id] | 0x4000, vks[id])) Say("busy " + labels[id]); }; re.Start(); }
  /* "Paste on same track": AssetFlow targeted the tracks, now Premiere's own Paste (Ctrl+V). If Ctrl+V is AssetFlow's paste shortcut,
     it goes through Forward so the shortcut doesn't catch it. */
  void SendPaste() { int id = -1; for (int i = 0; i < vks.Length; i++) if (vks[i] == 0x56 && mods[i] == 2) id = i;
    if (id >= 0 && on) { Forward(id); return; }
    keybd_event(0x11, 0, 0, UIntPtr.Zero); keybd_event(0x56, 0, 0, UIntPtr.Zero); keybd_event(0x56, 0, 2, UIntPtr.Zero); keybd_event(0x11, 0, 2, UIntPtr.Zero); }
  void ReadInput() { string line; List<AfItem> pend = null; int want = 0;
    try { while ((line = Console.In.ReadLine()) != null) {
      if (pend != null) { string[] p = line.Split('\t'); if (p.Length >= 2) { AfItem it = new AfItem(); it.Id = p[0]; it.Name = p[1]; it.Group = p.Length > 2 ? p[2] : ""; it.Hint = p.Length > 3 ? p[3] : "";
            it.Low = it.Name.ToLowerInvariant(); it.LowAll = it.Low + " " + it.Group.ToLowerInvariant(); int c = it.Id.IndexOf(':'); it.Kind = c > 0 ? it.Id.Substring(0, c) : ""; pend.Add(it); }
        if (--want <= 0) { List<AfItem> done = pend; pend = null; pal.BeginInvoke((MethodInvoker)delegate { pal.SetItems(done, null); }); } continue; }
      if (line.StartsWith("items ")) { int.TryParse(line.Substring(6).Trim(), out want); pend = new List<AfItem>(); if (want <= 0) pend = null; }
      else if (line.StartsWith("recent")) { List<string> r = new List<string>(line.Length > 7 ? line.Substring(7).Split('\t') : new string[0]); pal.BeginInvoke((MethodInvoker)delegate { pal.Recent = r; }); }
      else if (line.StartsWith("theme ")) { if (AfTheme.Parse(line.Substring(6))) pal.BeginInvoke((MethodInvoker)delegate { pal.ApplyTheme(); }); }
      else if (line == "show") pal.BeginInvoke((MethodInvoker)delegate { ShowPalette(); });
      else if (line == "pastekey") { if (pal != null) pal.BeginInvoke((MethodInvoker)delegate { SendPaste(); }); else SendPaste(); }
      else if (line.StartsWith("toast ")) { string[] tp = line.Substring(6).Split(new char[] { '\t' }, 2); string kind = tp[0], msg = tp.Length > 1 ? tp[1] : ""; pal.BeginInvoke((MethodInvoker)delegate { Toast(msg, kind == "err"); }); }
      else if (line.StartsWith("clip ")) { string outp = line.Substring(5).Trim(); string res = "";
        Thread th = new Thread(delegate() { res = ReadClip(outp); }); th.SetApartmentState(ApartmentState.STA); th.Start(); th.Join(8000);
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
