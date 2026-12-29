using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Threading;

namespace StudyLock.Services;

public sealed class NativeLockService
{
    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_KEYUP = 0x0101;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const int WM_SYSKEYUP = 0x0105;

    private const int VK_TAB = 0x09;
    private const int VK_SHIFT = 0x10;
    private const int VK_CONTROL = 0x11;
    private const int VK_MENU = 0x12; // Alt
    private const int VK_ESCAPE = 0x1B;
    private const int VK_D = 0x44;
    private const int VK_L = 0x4C;
    private const int VK_M = 0x4D;
    private const int VK_N = 0x4E;
    private const int VK_T = 0x54;
    private const int VK_LWIN = 0x5B;
    private const int VK_RWIN = 0x5C;
    private const int VK_APPS = 0x5D;
    private const int VK_F4 = 0x73;
    private const int VK_F6 = 0x75;

    private const uint LLKHF_ALTDOWN = 0x20;
    private const uint WM_CLOSE = 0x0010;

    private static readonly IntPtr HWND_TOP = IntPtr.Zero;
    private static readonly IntPtr HWND_TOPMOST = new(-1);
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOZORDER = 0x0004;
    private const uint SWP_NOACTIVATE = 0x0010;
    private const uint SWP_SHOWWINDOW = 0x0040;

    private const int SM_CXSCREEN = 0;
    private const int SM_CYSCREEN = 1;

    private const int SW_HIDE = 0;
    private const int SW_SHOW = 5;
    private const int SW_RESTORE = 9;

    private static readonly Dictionary<string, string[]> SiteKeywords = new(StringComparer.OrdinalIgnoreCase)
    {
        ["gemini"] = new[] { "gemini", "جيميني" },
        ["notebooklm"] = new[] { "notebooklm" },
        ["aistudio"] = new[] { "google ai studio", "ai studio", "aistudio" },
        ["youtube"] = new[] { "youtube", "يوتيوب" }
    };

    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    // Keep static delegate reference alive so the GC never collects the Win32 hook callback.
    private static readonly LowLevelKeyboardProc KeyboardProcDelegate = HookCallback;
    private static IntPtr _hookId = IntPtr.Zero;
    private static readonly HashSet<IntPtr> HiddenTaskbarHandles = new();
    private static readonly Dictionary<string, IntPtr> SiteWindowHandles = new(StringComparer.OrdinalIgnoreCase);

    private static string? _activeSiteKey;
    private static string? _pendingSiteKey;
    private static HashSet<IntPtr> _handlesBeforeLaunch = new();
    private static DateTime _pendingLaunchUtc = DateTime.MinValue;

    private static DispatcherTimer? _taskManagerWatcher;
    private static readonly object StateLock = new();
    private static bool _isLocked;

    public bool IsLocked => _isLocked;

    public void EngageLock()
    {
        lock (StateLock)
        {
            if (_isLocked)
            {
                return;
            }

            _isLocked = true;
            InstallKeyboardHook();
            HideAllTaskbars();
            StartTaskManagerWatcher();
        }
    }

    public void ReleaseLock()
    {
        EmergencyRestoreSystem();
    }

    /// <summary>
    /// Switches to the already-open Chrome app window for the requested site (zero reload, zero duplicates).
    /// Only launches a new Chrome process if no existing window for that site exists.
    /// Docks the active Chrome window full-width directly below the floating top bar and hides inactive ones.
    /// </summary>
    public static bool SwitchOrLaunchChromeSite(string siteKey, string url, int barHeightPx)
    {
        lock (StateLock)
        {
            _activeSiteKey = siteKey;

            // 1. Try reusing the tracked handle first
            IntPtr existingHandle = GetValidTrackedHandle(siteKey);

            // 2. If not tracked or stale, try discovering an already-open Chrome window for this site
            if (existingHandle == IntPtr.Zero)
            {
                existingHandle = FindExistingChromeWindowForSite(siteKey);
                if (existingHandle != IntPtr.Zero)
                {
                    SiteWindowHandles[siteKey] = existingHandle;
                }
            }

            if (existingHandle != IntPtr.Zero)
            {
                _pendingSiteKey = null;
                HideOtherManagedWindows(siteKey);
                DockAndFocusWindow(existingHandle, barHeightPx);
                return true;
            }

            // 3. Guard against double-clicking while this exact site is already launching
            if (string.Equals(_pendingSiteKey, siteKey, StringComparison.OrdinalIgnoreCase) &&
                (DateTime.UtcNow - _pendingLaunchUtc).TotalSeconds < 6)
            {
                return true;
            }

            // 4. Hide currently visible site windows so the desktop stays clean during launch
            HideOtherManagedWindows(siteKey);

            // Snapshot existing Chrome windows so we can capture the exact newly spawned handle
            _handlesBeforeLaunch = GetAllChromeTopLevelWindows();
            _pendingSiteKey = siteKey;
            _pendingLaunchUtc = DateTime.UtcNow;

            return LaunchChromeAppWithBounds(url, barHeightPx);
        }
    }

    /// <summary>
    /// Re-shows and re-docks the currently active site window after dismissing an overlay (e.g. Cancel emergency unlock).
    /// </summary>
    public static void RestoreActiveSiteWindow(int barHeightPx)
    {
        lock (StateLock)
        {
            if (string.IsNullOrEmpty(_activeSiteKey))
            {
                return;
            }

            IntPtr hwnd = GetValidTrackedHandle(_activeSiteKey);
            if (hwnd != IntPtr.Zero)
            {
                HideOtherManagedWindows(_activeSiteKey);
                DockAndFocusWindow(hwnd, barHeightPx);
            }
        }
    }

    /// <summary>
    /// Called periodically on the UI timer to:
    /// 1) Capture newly launched Chrome site window handles and dock them immediately.
    /// 2) Keep the active Chrome window full-width/full-height below the 45px bar (prevents shrinking).
    /// 3) Close any unauthorized visible Chrome window/tab immediately via WM_CLOSE.
    /// </summary>
    public static void MonitorAndEnforceChromeWindows(int barHeightPx, bool lockOverlaysActive)
    {
        if (!_isLocked)
        {
            return;
        }

        lock (StateLock)
        {
            // Clean up any stale handles whose windows were closed by the user
            List<string> staleKeys = SiteWindowHandles
                .Where(kvp => kvp.Value == IntPtr.Zero || !IsWindow(kvp.Value))
                .Select(kvp => kvp.Key)
                .ToList();
            foreach (string key in staleKeys)
            {
                SiteWindowHandles.Remove(key);
            }

            // Capture newly spawned Chrome app window if a site launch is pending
            if (!string.IsNullOrEmpty(_pendingSiteKey))
            {
                if ((DateTime.UtcNow - _pendingLaunchUtc).TotalSeconds > 12)
                {
                    _pendingSiteKey = null;
                    _handlesBeforeLaunch.Clear();
                }
                else
                {
                    IntPtr captured = TryCapturePendingLaunchWindow(_pendingSiteKey);
                    if (captured != IntPtr.Zero)
                    {
                        string siteKey = _pendingSiteKey;
                        SiteWindowHandles[siteKey] = captured;
                        _pendingSiteKey = null;
                        _handlesBeforeLaunch.Clear();

                        if (string.Equals(_activeSiteKey, siteKey, StringComparison.OrdinalIgnoreCase) && !lockOverlaysActive)
                        {
                            HideOtherManagedWindows(siteKey);
                            DockAndFocusWindow(captured, barHeightPx);
                        }
                        else
                        {
                            ShowWindow(captured, SW_HIDE);
                        }
                    }
                }
            }

            // Keep the active site window full-size directly beneath the 45px top bar (avoid shrinking/overlapping)
            if (!lockOverlaysActive && !string.IsNullOrEmpty(_activeSiteKey))
            {
                IntPtr activeHwnd = GetValidTrackedHandle(_activeSiteKey);
                if (activeHwnd != IntPtr.Zero)
                {
                    EnsureDockedBelowBarIfNeeded(activeHwnd, barHeightPx);
                }
            }
        }

        // Enforce that no unauthorized visible Chrome windows stay open
        uint currentPid = (uint)Environment.ProcessId;
        HashSet<IntPtr> trackedHandlesSnapshot;
        lock (StateLock)
        {
            trackedHandlesSnapshot = new HashSet<IntPtr>(SiteWindowHandles.Values);
        }

        EnumWindows((hWnd, _) =>
        {
            if (hWnd == IntPtr.Zero || !IsWindowVisible(hWnd))
            {
                return true;
            }

            GetWindowThreadProcessId(hWnd, out uint windowPid);
            if (windowPid == 0 || windowPid == currentPid)
            {
                return true;
            }

            if (!IsChromeTopLevelWindow(hWnd, windowPid))
            {
                return true;
            }

            // Never touch our intentionally tracked site windows while they are still initializing
            string title = GetWindowTitle(hWnd);
            if (string.IsNullOrWhiteSpace(title))
            {
                return true;
            }

            if (!IsAllowedChromeTitle(title))
            {
                // If an unauthorized site opened inside a tracked handle or a new window, close it immediately
                if (trackedHandlesSnapshot.Contains(hWnd))
                {
                    lock (StateLock)
                    {
                        var keyToRemove = SiteWindowHandles.FirstOrDefault(x => x.Value == hWnd).Key;
                        if (!string.IsNullOrEmpty(keyToRemove))
                        {
                            SiteWindowHandles.Remove(keyToRemove);
                        }
                    }
                }

                PostMessage(hWnd, WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
            }

            return true;
        }, IntPtr.Zero);
    }

    /// <summary>
    /// Pins the floating bar to exact pixel coordinates across the top of the primary monitor
    /// without stealing keyboard focus while typing in Chrome.
    /// </summary>
    public static void PinTopBarNoActivate(IntPtr windowHandle, int barHeightPx)
    {
        if (windowHandle == IntPtr.Zero)
        {
            return;
        }

        int screenWidth = GetSystemMetrics(SM_CXSCREEN);
        SetWindowPos(windowHandle, HWND_TOPMOST, 0, 0, screenWidth, barHeightPx, SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }

    public static void PinWindowFullScreen(IntPtr windowHandle)
    {
        if (windowHandle == IntPtr.Zero)
        {
            return;
        }

        int screenWidth = GetSystemMetrics(SM_CXSCREEN);
        int screenHeight = GetSystemMetrics(SM_CYSCREEN);
        SetWindowPos(windowHandle, HWND_TOPMOST, 0, 0, screenWidth, screenHeight, SWP_SHOWWINDOW);
    }

    public static void EnsureTopmostNoActivate(IntPtr windowHandle)
    {
        if (windowHandle != IntPtr.Zero)
        {
            SetWindowPos(windowHandle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }
    }

    /// <summary>
    /// Idempotent emergency restoration called on normal unlock, emergency unlock,
    /// app exit, Windows session end, or unhandled exception.
    /// Restores any hidden managed Chrome windows so nothing stays invisible after exiting.
    /// </summary>
    public static void EmergencyRestoreSystem()
    {
        lock (StateLock)
        {
            StopTaskManagerWatcher();
            UninstallKeyboardHook();
            RestoreAllTaskbars();
            RestoreManagedChromeWindows();
            _isLocked = false;
            _activeSiteKey = null;
            _pendingSiteKey = null;
            _handlesBeforeLaunch.Clear();
        }
    }

    private static bool LaunchChromeAppWithBounds(string url, int barHeightPx)
    {
        try
        {
            int screenWidth = GetSystemMetrics(SM_CXSCREEN);
            int screenHeight = GetSystemMetrics(SM_CYSCREEN);
            int contentHeight = Math.Max(400, screenHeight - barHeightPx);

            string chromePath = FindChromeExecutablePath();
            var startInfo = new ProcessStartInfo
            {
                FileName = chromePath,
                Arguments = $"--profile-directory=\"Default\" --app=\"{url}\" --window-position=0,{barHeightPx} --window-size={screenWidth},{contentHeight}",
                UseShellExecute = true
            };

            Process.Start(startInfo);
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static IntPtr GetValidTrackedHandle(string siteKey)
    {
        if (SiteWindowHandles.TryGetValue(siteKey, out IntPtr hwnd) && hwnd != IntPtr.Zero && IsWindow(hwnd))
        {
            return hwnd;
        }

        SiteWindowHandles.Remove(siteKey);
        return IntPtr.Zero;
    }

    private static IntPtr FindExistingChromeWindowForSite(string siteKey)
    {
        if (!SiteKeywords.TryGetValue(siteKey, out string[]? keywords))
        {
            return IntPtr.Zero;
        }

        IntPtr found = IntPtr.Zero;
        uint currentPid = (uint)Environment.ProcessId;

        // EnumWindows checks BOTH visible and intentionally hidden managed windows
        EnumWindows((hWnd, _) =>
        {
            if (hWnd == IntPtr.Zero)
            {
                return true;
            }

            GetWindowThreadProcessId(hWnd, out uint windowPid);
            if (windowPid == 0 || windowPid == currentPid)
            {
                return true;
            }

            if (!IsChromeTopLevelWindow(hWnd, windowPid))
            {
                return true;
            }

            string title = GetWindowTitle(hWnd);
            if (string.IsNullOrWhiteSpace(title))
            {
                return true;
            }

            string lower = title.ToLowerInvariant();
            foreach (string keyword in keywords)
            {
                if (lower.Contains(keyword))
                {
                    found = hWnd;
                    return false; // Stop enumerating
                }
            }

            return true;
        }, IntPtr.Zero);

        return found;
    }

    private static HashSet<IntPtr> GetAllChromeTopLevelWindows()
    {
        var handles = new HashSet<IntPtr>();
        uint currentPid = (uint)Environment.ProcessId;

        EnumWindows((hWnd, _) =>
        {
            if (hWnd == IntPtr.Zero)
            {
                return true;
            }

            GetWindowThreadProcessId(hWnd, out uint windowPid);
            if (windowPid == 0 || windowPid == currentPid)
            {
                return true;
            }

            if (IsChromeTopLevelWindow(hWnd, windowPid))
            {
                handles.Add(hWnd);
            }

            return true;
        }, IntPtr.Zero);

        return handles;
    }

    private static IntPtr TryCapturePendingLaunchWindow(string siteKey)
    {
        // First, always prefer an exact title match for the requested site
        // so fast switching between Gemini/NotebookLM/AI Studio never mismatches handles.
        IntPtr byTitle = FindExistingChromeWindowForSite(siteKey);
        if (byTitle != IntPtr.Zero && !SiteWindowHandles.Values.Contains(byTitle))
        {
            return byTitle;
        }

        // Wait briefly for the page title to populate before binding blindly
        if ((DateTime.UtcNow - _pendingLaunchUtc).TotalSeconds < 2.5)
        {
            return IntPtr.Zero;
        }

        uint currentPid = (uint)Environment.ProcessId;
        IntPtr candidate = IntPtr.Zero;

        EnumWindows((hWnd, _) =>
        {
            if (hWnd == IntPtr.Zero || !IsWindowVisible(hWnd))
            {
                return true;
            }

            if (_handlesBeforeLaunch.Contains(hWnd) || SiteWindowHandles.Values.Contains(hWnd))
            {
                return true;
            }

            GetWindowThreadProcessId(hWnd, out uint windowPid);
            if (windowPid == 0 || windowPid == currentPid)
            {
                return true;
            }

            if (!IsChromeTopLevelWindow(hWnd, windowPid))
            {
                return true;
            }

            string title = GetWindowTitle(hWnd);
            if (!string.IsNullOrWhiteSpace(title) && !IsAllowedChromeTitle(title))
            {
                return true;
            }

            candidate = hWnd;
            return false;
        }, IntPtr.Zero);

        return candidate;
    }

    private static void HideOtherManagedWindows(string keepSiteKey)
    {
        foreach (KeyValuePair<string, IntPtr> entry in SiteWindowHandles)
        {
            if (string.Equals(entry.Key, keepSiteKey, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (entry.Value != IntPtr.Zero && IsWindow(entry.Value) && IsWindowVisible(entry.Value))
            {
                ShowWindow(entry.Value, SW_HIDE);
            }
        }
    }

    private static void RestoreManagedChromeWindows()
    {
        foreach (IntPtr hwnd in SiteWindowHandles.Values)
        {
            if (hwnd != IntPtr.Zero && IsWindow(hwnd))
            {
                ShowWindow(hwnd, SW_SHOW);
            }
        }

        SiteWindowHandles.Clear();
    }

    private static void DockAndFocusWindow(IntPtr hWnd, int barHeightPx)
    {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd))
        {
            return;
        }

        if (IsIconic(hWnd))
        {
            ShowWindow(hWnd, SW_RESTORE);
        }
        else if (!IsWindowVisible(hWnd))
        {
            ShowWindow(hWnd, SW_SHOW);
        }

        int screenWidth = GetSystemMetrics(SM_CXSCREEN);
        int screenHeight = GetSystemMetrics(SM_CYSCREEN);
        int targetHeight = Math.Max(400, screenHeight - barHeightPx);

        SetWindowPos(hWnd, HWND_TOP, 0, barHeightPx, screenWidth, targetHeight, SWP_SHOWWINDOW);

        // Reliably bring the switched Chrome app window to the foreground on Windows 10/11
        IntPtr foreground = GetForegroundWindow();
        uint foreThread = foreground != IntPtr.Zero ? GetWindowThreadProcessId(foreground, out _) : 0;
        uint currentThread = GetCurrentThreadId();
        bool attached = false;

        try
        {
            if (foreThread != 0 && foreThread != currentThread)
            {
                attached = AttachThreadInput(currentThread, foreThread, true);
            }

            BringWindowToTop(hWnd);
            SetForegroundWindow(hWnd);
        }
        finally
        {
            if (attached)
            {
                AttachThreadInput(currentThread, foreThread, false);
            }
        }
    }

    private static void EnsureDockedBelowBarIfNeeded(IntPtr hWnd, int barHeightPx)
    {
        if (IsIconic(hWnd))
        {
            ShowWindow(hWnd, SW_RESTORE);
        }

        if (!IsWindowVisible(hWnd))
        {
            ShowWindow(hWnd, SW_SHOW);
        }

        int screenWidth = GetSystemMetrics(SM_CXSCREEN);
        int screenHeight = GetSystemMetrics(SM_CYSCREEN);
        int targetHeight = Math.Max(400, screenHeight - barHeightPx);

        if (GetWindowRect(hWnd, out RECT rect))
        {
            int currentWidth = rect.Right - rect.Left;
            int currentHeight = rect.Bottom - rect.Top;

            bool needsResizeOrMove =
                Math.Abs(rect.Left) > 8 ||
                Math.Abs(rect.Top - barHeightPx) > 8 ||
                Math.Abs(currentWidth - screenWidth) > 16 ||
                Math.Abs(currentHeight - targetHeight) > 16;

            if (needsResizeOrMove)
            {
                SetWindowPos(hWnd, HWND_TOP, 0, barHeightPx, screenWidth, targetHeight, SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
            }
        }
    }

    private static bool IsChromeTopLevelWindow(IntPtr hWnd, uint windowPid)
    {
        var className = new StringBuilder(64);
        if (GetClassName(hWnd, className, className.Capacity) == 0 ||
            className.ToString() != "Chrome_WidgetWin_1")
        {
            return false;
        }

        return IsChromeProcess(windowPid);
    }

    private static string GetWindowTitle(IntPtr hWnd)
    {
        int titleLength = GetWindowTextLength(hWnd);
        if (titleLength <= 0)
        {
            return string.Empty;
        }

        var titleBuilder = new StringBuilder(titleLength + 1);
        GetWindowText(hWnd, titleBuilder, titleBuilder.Capacity);
        return titleBuilder.ToString().Trim();
    }

    private static bool IsAllowedChromeTitle(string title)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            return true;
        }

        string lower = title.ToLowerInvariant();
        if (lower.Contains("new tab") || lower.Contains("علامة تبويب جديدة"))
        {
            return false;
        }

        foreach (string[] keywords in SiteKeywords.Values)
        {
            foreach (string keyword in keywords)
            {
                if (lower.Contains(keyword))
                {
                    return true;
                }
            }
        }

        return false;
    }

    private static bool IsChromeProcess(uint pid)
    {
        try
        {
            using Process process = Process.GetProcessById((int)pid);
            return string.Equals(process.ProcessName, "chrome", StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    private static string FindChromeExecutablePath()
    {
        string[] candidates =
        {
            System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
            System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
            System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe")
        };

        foreach (string path in candidates)
        {
            if (!string.IsNullOrEmpty(path) && System.IO.File.Exists(path))
            {
                return path;
            }
        }

        return "chrome.exe";
    }

    private static void InstallKeyboardHook()
    {
        if (_hookId != IntPtr.Zero)
        {
            return;
        }

        using Process currentProcess = Process.GetCurrentProcess();
        using ProcessModule? currentModule = currentProcess.MainModule;
        IntPtr moduleHandle = currentModule is not null
            ? GetModuleHandle(currentModule.ModuleName)
            : IntPtr.Zero;

        _hookId = SetWindowsHookEx(WH_KEYBOARD_LL, KeyboardProcDelegate, moduleHandle, 0);
    }

    private static void UninstallKeyboardHook()
    {
        if (_hookId != IntPtr.Zero)
        {
            UnhookWindowsHookEx(_hookId);
            _hookId = IntPtr.Zero;
        }
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0 && _isLocked)
        {
            int message = wParam.ToInt32();
            bool isKeyDown = message == WM_KEYDOWN || message == WM_SYSKEYDOWN;
            bool isKeyUp = message == WM_KEYUP || message == WM_SYSKEYUP;

            if (isKeyDown || isKeyUp)
            {
                var hookStruct = Marshal.PtrToStructure<KBDLLHOOKSTRUCT>(lParam);
                int vkCode = (int)hookStruct.vkCode;

                bool altDown = (hookStruct.flags & LLKHF_ALTDOWN) != 0 ||
                               (GetAsyncKeyState(VK_MENU) & 0x8000) != 0;
                bool ctrlDown = (GetAsyncKeyState(VK_CONTROL) & 0x8000) != 0;
                bool shiftDown = (GetAsyncKeyState(VK_SHIFT) & 0x8000) != 0;

                // Block Windows keys (Left/Right) and Menu key on both press and release
                bool isWindowsKey = vkCode == VK_LWIN || vkCode == VK_RWIN || vkCode == VK_APPS;

                // Block Alt+Tab, Alt+Esc, Alt+F4, Alt+D (Chrome address bar)
                bool isAltCombo = altDown && (vkCode == VK_TAB || vkCode == VK_ESCAPE || vkCode == VK_F4 || vkCode == VK_D);

                // Block Ctrl+Esc / Ctrl+Shift+Esc
                bool isCtrlEscape = ctrlDown && vkCode == VK_ESCAPE;

                // Block Chrome shortcuts: Ctrl+T, Ctrl+N (and Ctrl+Shift+N), Ctrl+Shift+M, Ctrl+L, F6
                bool isChromeShortcut = isKeyDown && (
                    vkCode == VK_F6 ||
                    (ctrlDown && (vkCode == VK_T || vkCode == VK_N || vkCode == VK_L)) ||
                    (ctrlDown && shiftDown && vkCode == VK_M)
                );

                if (isWindowsKey || isAltCombo || isCtrlEscape || isChromeShortcut)
                {
                    return (IntPtr)1; // Suppress key event
                }
            }
        }

        return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    private static void HideAllTaskbars()
    {
        HiddenTaskbarHandles.Clear();

        IntPtr primaryTray = FindWindow("Shell_TrayWnd", null);
        if (primaryTray != IntPtr.Zero)
        {
            ShowWindow(primaryTray, SW_HIDE);
            HiddenTaskbarHandles.Add(primaryTray);
        }

        EnumWindows((hWnd, _) =>
        {
            var className = new StringBuilder(64);
            if (GetClassName(hWnd, className, className.Capacity) > 0 &&
                className.ToString() == "Shell_SecondaryTrayWnd")
            {
                ShowWindow(hWnd, SW_HIDE);
                HiddenTaskbarHandles.Add(hWnd);
            }

            return true;
        }, IntPtr.Zero);
    }

    private static void RestoreAllTaskbars()
    {
        foreach (IntPtr handle in HiddenTaskbarHandles)
        {
            if (handle != IntPtr.Zero)
            {
                ShowWindow(handle, SW_SHOW);
            }
        }

        HiddenTaskbarHandles.Clear();

        IntPtr primaryTray = FindWindow("Shell_TrayWnd", null);
        if (primaryTray != IntPtr.Zero)
        {
            ShowWindow(primaryTray, SW_SHOW);
        }
    }

    private static void StartTaskManagerWatcher()
    {
        StopTaskManagerWatcher();

        _taskManagerWatcher = new DispatcherTimer
        {
            Interval = TimeSpan.FromMilliseconds(250)
        };

        _taskManagerWatcher.Tick += (_, _) => CloseTaskManagerIfRunning();
        _taskManagerWatcher.Start();
        CloseTaskManagerIfRunning();
    }

    private static void StopTaskManagerWatcher()
    {
        if (_taskManagerWatcher is not null)
        {
            _taskManagerWatcher.Stop();
            _taskManagerWatcher = null;
        }
    }

    private static void CloseTaskManagerIfRunning()
    {
        try
        {
            foreach (Process process in Process.GetProcessesByName("Taskmgr"))
            {
                using (process)
                {
                    try
                    {
                        if (!process.HasExited)
                        {
                            process.Kill();
                        }
                    }
                    catch
                    {
                        // Ignore AccessDenied if Taskmgr was launched elevated without admin rights
                    }
                }
            }
        }
        catch
        {
            // Ignore transient enumeration errors
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KBDLLHOOKSTRUCT
    {
        public uint vkCode;
        public uint scanCode;
        public uint flags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string? lpModuleName);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int nIndex);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr FindWindow(string lpClassName, string? lpWindowName);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, [MarshalAs(UnmanagedType.Bool)] bool fAttach);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
