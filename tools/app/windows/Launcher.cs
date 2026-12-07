// 冬夜的窗 · Windows 启动器
// 双击后：在本机开一个只给自己用的小网页服务（只听 127.0.0.1），再用 Edge（不行就换 Chrome）
// 的“应用窗口”打开它——没有地址栏、没有标签页，看起来就是一个独立程序。窗口关掉，服务也跟着停。
// 网页文件放在同目录的 app\ 文件夹里。由 tools/app/build_apps.py 用系统自带的 csc.exe 编译。
//
// 网页的地址固定是 http://winterwindow.localhost/ ：这个窗口把小服务当作“代理”，所有请求都交给它，
// 所以地址里不带端口。浏览器按“地址”存她的进度（拆过的格子、挂过的球……），端口每次不一样也不会丢。
//
// 打开的顺序：Edge 应用窗口 → Chrome 应用窗口 → 同样的窗口但直接连端口（公司电脑的策略不让用代理时）
// → 默认浏览器。每一种都要等到网页真的来要首页了才算成功（30 秒内），不然关掉它换下一种。
// 已经开着时再双击：把已有的窗口叫到最前面，不再开第二个（两个窗口会互相盖掉进度）。
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Management;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("冬夜的窗")]
[assembly: AssemblyProduct("冬夜的窗")]
[assembly: AssemblyDescription("冬夜的窗")]
[assembly: AssemblyVersion("1.2.1.0")]
[assembly: AssemblyFileVersion("1.2.1.0")]

static class WinterWindow
{
    const string Title = "冬夜的窗";
    const string Host = "winterwindow.localhost";
    const string ShowEvent = "Local\\WinterWindow.Show";
    const string AckEvent = "Local\\WinterWindow.Ack";
    // tried first (the address carries the port only in the direct and default-browser ways)
    const int FirstPort = 41225;
    const int MaxConnections = 64;

    static string root, data;
    static int port;
    static int active;
    // set when the page itself is asked for by the way being tried (its address carries w=N): the window really is showing it
    static readonly ManualResetEvent ready = new ManualResetEvent(false);
    static volatile int attempt = -1;

    // one way of opening the window: which browser, through the proxy or straight to the port, which profile
    sealed class Way
    {
        public string Exe, Profile;
        public bool Direct;
        public int N;
        public string Url {
            get {
                return (Direct ? "http://127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture) : "http://" + Host)
                    + "/?app&w=" + N.ToString(CultureInfo.InvariantCulture);
            }
        }
    }

    // times on a clock that a changed system time cannot move
    static readonly Stopwatch clock = Stopwatch.StartNew();
    static long Now() { return clock.ElapsedMilliseconds; }

    // what is open now (guarded by gate)
    static readonly object gate = new object();
    static Way way;                 // the way that worked
    static Process win;             // the browser process last started for it
    static bool inBrowser;          // fell back to the default browser
    static bool closing;
    static long holdUntil = long.MinValue;   // keep serving at least until then (a window on its way), in Now() ms
    static long lastStart = long.MinValue / 2; // when the window was last started, in Now() ms
    static int busy;                // second double-clicks being handled: do not close meanwhile
    static int tries;               // numbers the tries (w=N)

    static readonly Dictionary<string, string> Mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" }, { ".htm", "text/html; charset=utf-8" },
        { ".js", "text/javascript; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
        { ".json", "application/json; charset=utf-8" }, { ".webmanifest", "application/manifest+json; charset=utf-8" },
        { ".txt", "text/plain; charset=utf-8" }, { ".md", "text/plain; charset=utf-8" },
        { ".svg", "image/svg+xml" }, { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".jpeg", "image/jpeg" },
        { ".webp", "image/webp" }, { ".gif", "image/gif" }, { ".ico", "image/x-icon" },
        { ".woff2", "font/woff2" }, { ".woff", "font/woff" }, { ".ttf", "font/ttf" },
        { ".mp4", "video/mp4" }, { ".m4v", "video/mp4" }, { ".mov", "video/quicktime" }, { ".webm", "video/webm" },
        { ".mp3", "audio/mpeg" }, { ".m4a", "audio/mp4" }, { ".aac", "audio/aac" }, { ".ogg", "audio/ogg" }, { ".wav", "audio/wav" },
    };

    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);

    [STAThread]
    static void Main(string[] args)
    {
        string here = AppDomain.CurrentDomain.BaseDirectory;
        root = Path.GetFullPath(Path.Combine(here, "app"));
        if (!File.Exists(Path.Combine(root, "index.html"))) {
            MessageBox.Show("没找到旁边的 app 文件夹。\n\n如果是压缩包，请先把整个压缩包解压出来，再双击里面的「" + Title + "」。",
                Title, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WinterWindow");
        Directory.CreateDirectory(data);

        bool first;
        using (var one = new Mutex(true, "Local\\WinterWindow.App", out first)) {
            if (!first) {
                if (Knock()) return;
                // the first copy did not answer (it is just closing, or stuck): wait for it to finish, then be the first
                try { if (!one.WaitOne(30000)) return; } catch (AbandonedMutexException) { }
            }
            var ack = new EventWaitHandle(false, EventResetMode.AutoReset, AckEvent);
            var show = new EventWaitHandle(false, EventResetMode.AutoReset, ShowEvent);

            TcpListener http = Listen(FirstPort) ?? Listen(0);
            if (http == null) {
                MessageBox.Show("打不开本机的小服务。重启一下电脑再试试。", Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }
            port = ((IPEndPoint)http.LocalEndpoint).Port;
            try { File.WriteAllText(Path.Combine(data, "port.txt"), port.ToString(CultureInfo.InvariantCulture)); } catch (Exception) { }
            new Thread(() => Serve(http)) { IsBackground = true }.Start();

            // (for testing the packaged files: --serve-only keeps the server up without a window)
            if (Array.IndexOf(args, "--serve-only") >= 0) { Thread.Sleep(Timeout.Infinite); return; }

            // a second double-click knocks here
            new Thread(() => { while (true) { show.WaitOne(); try { Activate(ack); } catch (Exception) { } } }) { IsBackground = true }.Start();

            Way opened = Open();
            // normally the browser holds its profile from the start; one that handed the window over to a browser already
            // running on another profile (a company policy can do that) leaves without ever holding it
            bool handedOver = false;
            if (opened != null) {
                for (int t = 0; t < 5000; t += 250) {
                    if (ProfileInUse(opened.Profile)) break;
                    if (Exited(win)) { handedOver = true; break; }
                    Thread.Sleep(250);
                }
            }
            if (handedOver) {
                // the window opened in a browser that was already running on another profile (a company policy can do
                // that): there is no way to tell when it closes, so stay by the clock like the default-browser way
                lock (gate) { inBrowser = true; }
                Tray(false);
            } else if (opened != null) {
                // done when the window has closed and the browser has let go of the profile
                // (it may hand over to another process of its own, and takes a few seconds to finish)
                while (true) {
                    Thread.Sleep(1000);
                    lock (gate) {
                        if (busy > 0 || Now() < holdUntil || !Exited(win) || ProfileInUse(way.Profile)) continue;
                        closing = true;
                        break;
                    }
                }
            } else {
                // no Edge or Chrome that works: the default browser, and a small icon by the clock to close it with
                lock (gate) { inBrowser = true; }
                try { Process.Start("http://127.0.0.1:" + port + "/?app"); } catch (Exception) { }
                Tray(true);
            }
            try { http.Stop(); } catch (Exception) { }
        }
    }

    static TcpListener Listen(int p)
    {
        try { var l = new TcpListener(IPAddress.Loopback, p); l.Start(64); return l; } catch (Exception) { return null; }
    }

    /* ---------- opening the window ---------- */

    // the ways to try, best first
    static List<Way> Ways()
    {
        var exes = new List<string>();
        string force = Environment.GetEnvironmentVariable("WINTERWINDOW_BROWSERS");   // for testing: a;b;c
        if (!string.IsNullOrEmpty(force)) {
            foreach (string s in force.Split(';')) if (s.Trim().Length > 0) exes.Add(s.Trim());
        } else {
            string edge = FirstFile(Candidates("Microsoft\\Edge\\Application\\msedge.exe", "msedge.exe"));
            string chrome = FirstFile(Candidates("Google\\Chrome\\Application\\chrome.exe", "chrome.exe"));
            if (edge != null) exes.Add(edge);
            if (chrome != null) exes.Add(chrome);
        }
        var ways = new List<Way>();
        foreach (bool direct in new[] { false, true })
            foreach (string exe in exes)
                ways.Add(new Way {
                    Exe = exe, Direct = direct,
                    // Edge and Chrome cannot share one profile folder
                    Profile = Path.Combine(data, Path.GetFileName(exe).Equals("chrome.exe", StringComparison.OrdinalIgnoreCase) ? "profile-chrome" : "profile"),
                });
        return ways;
    }

    static List<string> Candidates(string sub, string appPath)
    {
        string pf86 = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? "";
        string pf = Environment.GetEnvironmentVariable("ProgramW6432") ?? Environment.GetEnvironmentVariable("ProgramFiles") ?? "";
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var list = new List<string>();
        foreach (string b in new[] { pf86, pf, local }) if (b.Length > 0) list.Add(Path.Combine(b, sub));
        list.Add(AppPath(appPath));
        return list;
    }

    static string FirstFile(List<string> list)
    {
        foreach (string p in list) if (!string.IsNullOrEmpty(p) && File.Exists(p)) return p;
        return null;
    }

    static string AppPath(string name)
    {
        foreach (var hive in new[] { Microsoft.Win32.Registry.LocalMachine, Microsoft.Win32.Registry.CurrentUser }) {
            try {
                using (var k = hive.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + name)) {
                    if (k != null) { var v = k.GetValue("") as string; if (!string.IsNullOrEmpty(v)) return v.Trim('"'); }
                }
            } catch (Exception) { }
        }
        return null;
    }

    // tries each way until one shows the page; null if none did
    static Way Open()
    {
        foreach (Way w in Ways()) {
            // a window left over from last time (this launcher was closed by force) still points at the old port: close it first
            if (ProfileInUse(w.Profile)) { EndStale(w.Profile); WaitFree(w.Profile, 5000); }
            // a late request from the try before (w=N-1) does not count for this one
            w.N = Interlocked.Increment(ref tries);
            attempt = w.N;
            ready.Reset();
            Process p = Start(w);
            if (p == null) continue;
            var sw = Stopwatch.StartNew();
            bool ok = false, gone = false;
            while (sw.ElapsedMilliseconds < 30000) {
                if (ready.WaitOne(250)) { ok = true; break; }
                // gone at once without leaving a window behind (a broken install, an update in progress)
                if (sw.ElapsedMilliseconds > 3000 && Exited(p) && !ProfileInUse(w.Profile)) { gone = true; break; }
            }
            if (ok) { lock (gate) { way = w; win = p; lastStart = Now(); holdUntil = lastStart + 10000; } return w; }
            // it started but never asked for the page (a policy that overrides the proxy, a crash): close it, try the next
            if (!gone) { EndStale(w.Profile); try { p.Kill(); } catch (Exception) { } WaitFree(w.Profile, 5000); }
        }
        return null;
    }

    static Process Start(Way w)
    {
        string a = "--app=\"" + w.Url + "\"";
        if (!w.Direct)
            // every request of this window goes to the little server (which answers only for the app's own name);
            // "<-loopback>" lets the *.localhost name go there too instead of straight to this computer
            a += " --proxy-server=\"http://127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture) + "\" --proxy-bypass-list=\"<-loopback>\"";
        a += " --user-data-dir=\"" + w.Profile + "\""
            + " --no-first-run --no-default-browser-check --disable-sync --hide-crash-restore-bubble"
            // the browser's own updates and checks would only knock on this little server and be turned away
            + " --disable-background-networking"
            + " --autoplay-policy=no-user-gesture-required --start-maximized"
            // the files are on this computer already: no need for a second copy in the browser's cache
            + " --disk-cache-size=33554432";
        string extra = Environment.GetEnvironmentVariable("WINTERWINDOW_BROWSER_ARGS");
        if (!string.IsNullOrEmpty(extra)) a += " " + extra;
        try {
            return Process.Start(new ProcessStartInfo(w.Exe, a) { UseShellExecute = false });
        } catch (Exception) { return null; }
    }

    static bool Exited(Process p)
    {
        if (p == null) return true;
        try { return p.HasExited; } catch (Exception) { return true; }
    }

    /* ---------- a second double-click ---------- */

    // in the second copy: ask the first one to show its window. True when it has taken that on; false when it
    // did not answer (it is just closing), and then this copy opens the window itself once the first has gone
    static bool Knock()
    {
        for (int i = 0; i < 50; i++) {
            try {
                using (var a = EventWaitHandle.OpenExisting(AckEvent))
                using (var e = EventWaitHandle.OpenExisting(ShowEvent)) {
                    a.Reset();
                    AllowSetForegroundWindow(-1);   // the first copy may bring its window to the front
                    e.Set();
                    return a.WaitOne(5000);
                }
            } catch (WaitHandleCannotBeOpenedException) {
                Thread.Sleep(100);   // the first copy is just starting
            } catch (Exception) { return false; }
        }
        return false;
    }

    // in the first copy. Decides under the lock; the slow parts (looking for the window, waiting for the browser)
    // run outside it, so a browser that hangs cannot hold up the rest
    static void Activate(EventWaitHandle ack)
    {
        Way w; bool browser; long started;
        lock (gate) {
            if (closing) return;   // no answer: the second copy takes over
            busy++;
            w = way; browser = inBrowser; started = lastStart;
        }
        try {
            try { ack.Set(); } catch (Exception) { }
            if (browser) { try { Process.Start("http://127.0.0.1:" + port + "/?app"); } catch (Exception) { } return; }
            if (w == null) return;   // still opening: the window is on its way
            IntPtr h = WindowOf(w);
            if (h != IntPtr.Zero) {
                if (IsIconic(h)) ShowWindowAsync(h, 9);   // SW_RESTORE
                SetForegroundWindow(h);
                return;
            }
            // started again just now and the page has not come yet: it is on its way
            if (Now() - started < 15000 && !ready.WaitOne(0)) return;
            // no window: the last one was just closed and the browser is still finishing (or it stays on in the
            // background). Let it finish, then open the window again on the same server.
            WaitFree(w.Profile, 25000);
            lock (gate) {
                w.N = Interlocked.Increment(ref tries);
                attempt = w.N;
                ready.Reset();
                lastStart = Now();
                holdUntil = Math.Max(holdUntil, lastStart + 15000);
            }
            Process p = Start(w);
            if (p != null) lock (gate) win = p;
        } finally {
            lock (gate) busy--;
        }
    }

    static IntPtr WindowOf(Way w)
    {
        try {
            if (!Exited(win)) { win.Refresh(); if (win.MainWindowHandle != IntPtr.Zero) return win.MainWindowHandle; }
        } catch (Exception) { }
        foreach (int pid in BrowserPids(w.Profile, true)) {
            try {
                using (var p = Process.GetProcessById(pid)) if (p.MainWindowHandle != IntPtr.Zero) return p.MainWindowHandle;
            } catch (Exception) { }
        }
        return IntPtr.Zero;
    }

    /* ---------- the profile ---------- */

    // Edge and Chrome keep "lockfile" in the profile open for as long as they run
    static bool ProfileInUse(string profile)
    {
        string lf = Path.Combine(profile, "lockfile");
        if (!File.Exists(lf)) return false;
        try { using (new FileStream(lf, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { } return false; }
        catch (IOException) { return true; }
        catch (Exception) { return false; }
    }

    static void WaitFree(string profile, int ms)
    {
        for (int t = 0; t < ms && ProfileInUse(profile); t += 250) Thread.Sleep(250);
    }

    // the browser processes started on this app's own profile (mainOnly: not its helper processes)
    static List<int> BrowserPids(string profile, bool mainOnly)
    {
        var pids = new List<int>();
        try {
            using (var s = new ManagementObjectSearcher("SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name='msedge.exe' OR Name='chrome.exe'")) {
                foreach (ManagementBaseObject p in s.Get()) {
                    string cl = p["CommandLine"] as string;
                    if (cl == null || cl.IndexOf("--user-data-dir=\"" + profile + "\"", StringComparison.OrdinalIgnoreCase) < 0) continue;
                    if (mainOnly && cl.IndexOf("--type=", StringComparison.Ordinal) >= 0) continue;
                    pids.Add(Convert.ToInt32(p["ProcessId"], CultureInfo.InvariantCulture));
                }
            }
        } catch (Exception) { }
        return pids;
    }

    static void EndStale(string profile)
    {
        foreach (int pid in BrowserPids(profile, false)) {
            try { using (var p = Process.GetProcessById(pid)) p.Kill(); } catch (Exception) { }
        }
    }

    static void Tray(bool balloon)
    {
        Application.EnableVisualStyles();
        var icon = new NotifyIcon();
        try { icon.Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { icon.Icon = System.Drawing.SystemIcons.Application; }
        icon.Text = Title + "（正在运行）";
        var menu = new ContextMenuStrip();
        menu.Items.Add("看完了，关掉" + Title, null, (s, e) => { lock (gate) closing = true; icon.Visible = false; Application.Exit(); });
        icon.ContextMenuStrip = menu;
        icon.Visible = true;
        icon.ShowBalloonTip(6000, Title, balloon ? "已经在浏览器里打开了。看完后右键这里的小图标关掉。" : "看完后右键这里的小图标关掉。", ToolTipIcon.Info);
        Application.Run();
        icon.Dispose();
    }

    /* ---------- the little web server (GET and HEAD of files, with ranges for the videos) ---------- */
    static void Serve(TcpListener l)
    {
        while (true) {
            TcpClient c;
            try { c = l.AcceptTcpClient(); } catch (Exception) { return; }
            if (Interlocked.Increment(ref active) > MaxConnections) {
                Interlocked.Decrement(ref active);
                try { c.Close(); } catch (Exception) { }
                continue;
            }
            new Thread(Connection) { IsBackground = true }.Start(c);
        }
    }

    static void Connection(object o)
    {
        var c = (TcpClient)o;
        try {
            c.NoDelay = true;
            NetworkStream ns = c.GetStream();
            // a reader that stops reading (a paused video) lets go of its connection after a minute; it asks again when it needs more
            ns.WriteTimeout = 60000;
            byte[] buf = new byte[16384];
            int have = 0;
            while (true) {
                int end;
                var sw = Stopwatch.StartNew();
                while ((end = HeadEnd(buf, have)) < 0) {
                    if (have == buf.Length) { Reply(ns, 431, null, false); return; }
                    // waiting for the next request on a kept-open connection: 90 s; one request's header: 20 s at most
                    int left = have == 0 ? 90000 : 20000 - (int)sw.ElapsedMilliseconds;
                    if (left <= 0) return;
                    ns.ReadTimeout = left;
                    int n = ns.Read(buf, have, buf.Length - have);
                    if (n <= 0) return;
                    if (have == 0) sw.Restart();
                    have += n;
                }
                string head = Encoding.ASCII.GetString(buf, 0, end);
                int used = end + 4;
                Buffer.BlockCopy(buf, used, buf, 0, have - used);
                have -= used;
                if (!Answer(ns, head)) return;
            }
        } catch (Exception) {
            // the page went away mid-file (a video skipped, the window closed): nothing to do
        } finally {
            try { c.Close(); } catch (Exception) { }
            Interlocked.Decrement(ref active);
        }
    }

    static int HeadEnd(byte[] b, int n)
    {
        for (int i = 3; i < n; i++)
            if (b[i] == '\n' && b[i - 1] == '\r' && b[i - 2] == '\n' && b[i - 3] == '\r') return i - 3;
        return -1;
    }

    // the w=N in the page's address: which try asked for it (-1: none)
    static int Token(string target)
    {
        int q = target.IndexOf('?');
        if (q < 0) return -1;
        foreach (string part in target.Substring(q + 1).Split('&', '#')) {
            int n;
            if (part.StartsWith("w=", StringComparison.Ordinal)
                && int.TryParse(part.Substring(2), NumberStyles.None, CultureInfo.InvariantCulture, out n)) return n;
        }
        return -1;
    }

    static bool HostOk(string host)
    {
        if (string.IsNullOrEmpty(host)) return false;
        host = host.ToLowerInvariant();
        string ps = ":" + port.ToString(CultureInfo.InvariantCulture);
        return host == Host || host == Host + ":80" || host == "127.0.0.1" + ps || host == "localhost" + ps;
    }

    // returns whether the connection stays open for the next request
    static bool Answer(Stream ns, string head)
    {
        string[] lines = head.Split(new[] { "\r\n" }, StringSplitOptions.None);
        string[] rl = lines[0].Split(' ');
        if (rl.Length != 3 || (rl[2] != "HTTP/1.1" && rl[2] != "HTTP/1.0")) { Reply(ns, 400, null, false); return false; }
        string method = rl[0], target = rl[1];
        var h = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        int hosts = 0;
        for (int i = 1; i < lines.Length; i++) {
            int k = lines[i].IndexOf(':');
            if (k <= 0) { Reply(ns, 400, null, false); return false; }
            string name = lines[i].Substring(0, k);
            if (name.Trim() != name) { Reply(ns, 400, null, false); return false; }
            if (name.Equals("Host", StringComparison.OrdinalIgnoreCase)) hosts++;
            h[name] = lines[i].Substring(k + 1).Trim();
        }
        // HTTP/1.1 always names exactly one host
        if (hosts > 1 || (hosts == 0 && rl[2] == "HTTP/1.1")) { Reply(ns, 400, null, false); return false; }
        // as the window's proxy: nothing goes out to the internet from here
        if (method == "CONNECT") { Reply(ns, 405, null, false); return false; }
        string absHost = null;
        if (target.StartsWith("http://", StringComparison.OrdinalIgnoreCase)) {
            Uri u;
            if (!Uri.TryCreate(target, UriKind.Absolute, out u) || u.UserInfo.Length > 0) { Reply(ns, 400, null, false); return false; }
            absHost = u.IsDefaultPort ? u.Host : u.Host + ":" + u.Port.ToString(CultureInfo.InvariantCulture);
            target = u.PathAndQuery;
        } else if (!target.StartsWith("/")) { Reply(ns, 400, null, false); return false; }
        string v;
        string conn = h.TryGetValue("Connection", out v) ? v.ToLowerInvariant() : "";
        bool keep = rl[2] == "HTTP/1.1" ? conn.IndexOf("close", StringComparison.Ordinal) < 0 : conn.IndexOf("keep-alive", StringComparison.Ordinal) >= 0;
        // nothing here takes a request body
        if ((h.TryGetValue("Content-Length", out v) && v != "0") || h.ContainsKey("Transfer-Encoding")) { Reply(ns, 400, null, false); return false; }
        // only this app's own address (a web page elsewhere cannot reach in through a renamed address);
        // through the proxy, the address in the request line is the one that counts
        if (!HostOk(absHost ?? (h.TryGetValue("Host", out v) ? v : null))) { Reply(ns, 403, null, false); return false; }
        if (method != "GET" && method != "HEAD") { Reply(ns, 405, null, keep); return keep; }

        int q = target.IndexOfAny(new[] { '?', '#' });
        string path = Uri.UnescapeDataString(q < 0 ? target : target.Substring(0, q));
        string rel = path.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
        if (rel.Length == 0 || rel.EndsWith(Path.DirectorySeparatorChar.ToString())) rel += "index.html";
        string full = null;
        if (rel.IndexOf(':') < 0 && rel.IndexOf('\0') < 0) {
            try { full = Path.GetFullPath(Path.Combine(root, rel)); } catch (Exception) { full = null; }
        }
        if (full == null || !full.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) || !File.Exists(full)) {
            Reply(ns, 404, null, keep); return keep;
        }
        // the window being tried has come for the page itself: it works
        if (method == "GET" && rel.Equals("index.html", StringComparison.OrdinalIgnoreCase) && Token(target) == attempt) ready.Set();

        var fi = new FileInfo(full);
        long len = fi.Length;
        string type;
        if (!Mime.TryGetValue(fi.Extension, out type)) type = "application/octet-stream";
        DateTime mod = fi.LastWriteTimeUtc;
        string tag = "\"" + len.ToString("x", CultureInfo.InvariantCulture) + "-" + mod.Ticks.ToString("x", CultureInfo.InvariantCulture) + "\"";
        string date = mod.ToString("R", CultureInfo.InvariantCulture);
        var hd = new List<string> {
            "Content-Type: " + type,
            "Cache-Control: no-cache",
            "ETag: " + tag,
            "Last-Modified: " + date,
            "Accept-Ranges: bytes",
            "X-Content-Type-Options: nosniff",
        };
        if (h.TryGetValue("If-None-Match", out v) && v == tag) { Reply(ns, 304, hd, keep); return keep; }

        long start = 0, end = len - 1;
        int status = 200;
        string range;
        // ranges only for GET, and only of the same file the reader started on (If-Range)
        bool useRange = method == "GET" && h.TryGetValue("Range", out range) && range.StartsWith("bytes=") && range.IndexOf(',') < 0
            && (!h.TryGetValue("If-Range", out v) || v == tag || v == date);
        if (useRange) {
            string spec = h["Range"].Substring(6);
            int dash = spec.IndexOf('-');
            string sa = dash < 0 ? spec.Trim() : spec.Substring(0, dash).Trim();
            string sb = dash < 0 ? "" : spec.Substring(dash + 1).Trim();
            long a, b;
            bool bad = dash < 0;
            if (bad) { }
            else if (sa.Length == 0) {
                // "bytes=-500": the last 500 bytes
                if (long.TryParse(sb, NumberStyles.None, CultureInfo.InvariantCulture, out b) && b > 0) start = Math.Max(0, len - b); else bad = true;
            } else if (long.TryParse(sa, NumberStyles.None, CultureInfo.InvariantCulture, out a)) {
                start = a;
                if (sb.Length > 0) {
                    if (long.TryParse(sb, NumberStyles.None, CultureInfo.InvariantCulture, out b) && b >= a) end = Math.Min(b, len - 1); else bad = true;
                }
            } else bad = true;
            if (bad) { start = 0; end = len - 1; }   // a range it cannot read is ignored: the whole file
            else if (start >= len) {
                hd.Add("Content-Range: bytes */" + len);
                Reply(ns, 416, hd, keep); return keep;
            } else {
                status = 206;
                hd.Add("Content-Range: bytes " + start + "-" + end + "/" + len);
            }
        }
        long count = Math.Max(0, end - start + 1);
        Reply(ns, status, hd, keep, count);
        if (method == "HEAD" || count == 0) return keep;
        using (var fs = new FileStream(full, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 65536)) {
            fs.Seek(start, SeekOrigin.Begin);
            byte[] buf = new byte[65536];
            while (count > 0) {
                int n = fs.Read(buf, 0, (int)Math.Min(buf.Length, count));
                if (n <= 0) return false;   // the file got shorter: the promised length cannot be kept
                ns.Write(buf, 0, n);
                count -= n;
            }
        }
        return keep;
    }

    static void Reply(Stream ns, int status, List<string> headers, bool keep, long length = 0)
    {
        string reason;
        switch (status) {
            case 200: reason = "OK"; break;
            case 206: reason = "Partial Content"; break;
            case 304: reason = "Not Modified"; break;
            case 400: reason = "Bad Request"; break;
            case 403: reason = "Forbidden"; break;
            case 404: reason = "Not Found"; break;
            case 405: reason = "Method Not Allowed"; break;
            case 416: reason = "Range Not Satisfiable"; break;
            case 431: reason = "Request Header Fields Too Large"; break;
            default: reason = "Error"; break;
        }
        var sb = new StringBuilder();
        sb.Append("HTTP/1.1 ").Append(status).Append(' ').Append(reason).Append("\r\n");
        if (headers != null) foreach (string line in headers) sb.Append(line).Append("\r\n");
        if (status != 304) sb.Append("Content-Length: ").Append(length.ToString(CultureInfo.InvariantCulture)).Append("\r\n");
        if (status == 405) sb.Append("Allow: GET, HEAD\r\n");
        sb.Append(keep ? "Connection: keep-alive\r\n" : "Connection: close\r\n");
        sb.Append("\r\n");
        byte[] b = Encoding.ASCII.GetBytes(sb.ToString());
        ns.Write(b, 0, b.Length);
    }
}
