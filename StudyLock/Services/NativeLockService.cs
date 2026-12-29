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

    private static readonly IntPtr HWND_TOPMOST = new(-1);
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOACTIVATE = 0x0010;

    private const int SW_HIDE = 0;
    private const int SW_SHOW = 5;

    private static readonly string[] AllowedChromeTitleKeywords =
    {
        "gemini",
        "جيميني",
        "notebooklm",
        "google ai studio",
        "ai studio",
        "aistudio"
    };

    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    // Keep static delegate reference alive so the GC never collects the Win32 hook callback.
    private static readonly LowLevelKeyboardProc KeyboardProcDelegate = HookCallback;
    private static IntPtr _hookId = IntPtr.Zero;
    private static readonly HashSet<IntPtr> HiddenTaskbarHandles = new();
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
    /// Launches real Google Chrome using the "Default" profile in locked app mode (no address bar).
    /// </summary>
    public static bool LaunchChromeApp(string url)
    {
        try
        {
            string chromePath = FindChromeExecutablePath();
            var startInfo = new ProcessStartInfo
            {
                FileName = chromePath,
                Arguments = $"--profile-directory=\"Default\" --app=\"{url}\"",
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

    /// <summary>
    /// Ensures only Chrome windows belonging to Gemini, NotebookLM, or Google AI Studio stay open.
    /// Any other Chrome tab/window is closed immediately via WM_CLOSE.
    /// </summary>
    public static void EnforceAllowedChromeWindows()
    {
        if (!_isLocked)
        {
            return;
        }

        uint currentPid = (uint)Environment.ProcessId;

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

            var className = new StringBuilder(64);
            if (GetClassName(hWnd, className, className.Capacity) == 0 ||
                className.ToString() != "Chrome_WidgetWin_1")
            {
                return true;
            }

            if (!IsChromeProcess(windowPid))
            {
                return true;
            }

            int titleLength = GetWindowTextLength(hWnd);
            if (titleLength <= 0)
            {
                // Ignore empty/initializing windows while the page starts loading
                return true;
            }

            var titleBuilder = new StringBuilder(titleLength + 1);
            GetWindowText(hWnd, titleBuilder, titleBuilder.Capacity);
            string title = titleBuilder.ToString().Trim();

            if (!IsAllowedChromeTitle(title))
            {
                PostMessage(hWnd, WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
            }

            return true;
        }, IntPtr.Zero);
    }

    /// <summary>
    /// Pins the floating bar above Chrome without stealing keyboard focus while typing.
    /// </summary>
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
    /// </summary>
    public static void EmergencyRestoreSystem()
    {
        lock (StateLock)
        {
            StopTaskManagerWatcher();
            UninstallKeyboardHook();
            RestoreAllTaskbars();
            _isLocked = false;
        }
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

        foreach (string keyword in AllowedChromeTitleKeywords)
        {
            if (lower.Contains(keyword))
            {
                return true;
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

        // Also hide secondary monitor taskbars if present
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

        // Extra safeguard: ensure primary Shell_TrayWnd is visible even if tracked list was empty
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

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string? lpModuleName);

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr FindWindow(string lpClassName, string? lpWindowName);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsWindowVisible(IntPtr hWnd);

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
