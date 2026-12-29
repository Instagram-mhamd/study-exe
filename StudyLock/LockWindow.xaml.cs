using System.ComponentModel;
using System.Media;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using StudyLock.Models;
using StudyLock.Services;

namespace StudyLock;

public partial class LockWindow : Window
{
    private const double FloatingBarLogicalHeight = 45;

    private const string GeminiKey = "gemini";
    private const string GeminiUrl = "https://gemini.google.com";

    private const string NotebookLmKey = "notebooklm";
    private const string NotebookLmUrl = "https://notebooklm.google.com";

    private const string AiStudioKey = "aistudio";
    private const string AiStudioUrl = "https://aistudio.google.com";

    private const string YouTubeKey = "youtube";
    private const string YouTubeUrl = "https://www.youtube.com";

    private readonly string _subject;
    private readonly int _initialMinutes;
    private readonly SessionStorageService _storageService;
    private readonly NativeLockService _lockService = new();
    private readonly DateTime _sessionStartedAt;
    private readonly DispatcherTimer _countdownTimer;
    private readonly DispatcherTimer _chromeMonitorTimer;

    private int _extendedMinutes;
    private DateTime _segmentStartedUtc;
    private DateTime _targetEndUtc;
    private bool _allowClose;
    private bool _timeUpShown;
    private bool _isExpandedOverlay;
    private IntPtr _windowHandle = IntPtr.Zero;

    public LockWindow(string subject, int durationMinutes, SessionStorageService storageService)
    {
        InitializeComponent();

        _subject = subject;
        _initialMinutes = durationMinutes;
        _storageService = storageService;
        _sessionStartedAt = DateTime.Now;
        _segmentStartedUtc = DateTime.UtcNow;
        _targetEndUtc = _segmentStartedUtc.AddMinutes(durationMinutes);

        SubjectTitleText.Text = _subject;

        _countdownTimer = new DispatcherTimer
        {
            Interval = TimeSpan.FromMilliseconds(250)
        };
        _countdownTimer.Tick += CountdownTimer_Tick;

        // Monitors every 500ms: captures pending Chrome window, keeps active site full-size below bar,
        // and closes any unauthorized Chrome tabs/windows immediately.
        _chromeMonitorTimer = new DispatcherTimer
        {
            Interval = TimeSpan.FromMilliseconds(500)
        };
        _chromeMonitorTimer.Tick += ChromeMonitorTimer_Tick;

        Loaded += LockWindow_Loaded;
        Closing += LockWindow_Closing;
        PreviewKeyDown += LockWindow_PreviewKeyDown;
    }

    private int GetBarPhysicalHeightPx()
    {
        DpiScale dpi = VisualTreeHelper.GetDpi(this);
        return Math.Max(45, (int)Math.Ceiling(FloatingBarLogicalHeight * dpi.DpiScaleY));
    }

    private void LockWindow_Loaded(object sender, RoutedEventArgs e)
    {
        _windowHandle = new WindowInteropHelper(this).Handle;
        PositionAsTopFloatingBar();

        _lockService.EngageLock();
        UpdateTimerDisplay();
        _countdownTimer.Start();
        _chromeMonitorTimer.Start();

        // Automatically open (or reuse if already running) Gemini docked below the 45px bar
        OpenOrSwitchSite(GeminiKey, GeminiUrl, GeminiNavButton);
    }

    private void LockWindow_Closing(object? sender, CancelEventArgs e)
    {
        // Strictly block closing until the timer reaches 00:00 and the user clicks Finish & Save
        if (!_allowClose)
        {
            e.Cancel = true;
            return;
        }

        _countdownTimer.Stop();
        _chromeMonitorTimer.Stop();
        _lockService.ReleaseLock();
    }

    private void LockWindow_PreviewKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.System && e.SystemKey == Key.F4)
        {
            e.Handled = true;
        }
    }

    private void PositionAsTopFloatingBar()
    {
        _isExpandedOverlay = false;
        WindowState = WindowState.Normal;
        Left = 0;
        Top = 0;
        Width = SystemParameters.PrimaryScreenWidth;
        Height = FloatingBarLogicalHeight;
        Topmost = true;
        NativeLockService.PinTopBarNoActivate(_windowHandle, GetBarPhysicalHeightPx());
    }

    private void ExpandToFullScreenOverlay()
    {
        _isExpandedOverlay = true;
        WindowState = WindowState.Normal;
        Topmost = true;
        NativeLockService.PinWindowFullScreen(_windowHandle);
        Activate();
    }

    private void ChromeMonitorTimer_Tick(object? sender, EventArgs e)
    {
        if (_allowClose)
        {
            return;
        }

        int barHeightPx = GetBarPhysicalHeightPx();

        if (!_isExpandedOverlay)
        {
            NativeLockService.EnsureTopmostNoActivate(_windowHandle);
        }

        NativeLockService.MonitorAndEnforceChromeWindows(barHeightPx, _isExpandedOverlay);
    }

    private void GeminiNavButton_Click(object sender, RoutedEventArgs e)
    {
        OpenOrSwitchSite(GeminiKey, GeminiUrl, GeminiNavButton);
    }

    private void NotebookLmNavButton_Click(object sender, RoutedEventArgs e)
    {
        OpenOrSwitchSite(NotebookLmKey, NotebookLmUrl, NotebookLmNavButton);
    }

    private void AiStudioNavButton_Click(object sender, RoutedEventArgs e)
    {
        OpenOrSwitchSite(AiStudioKey, AiStudioUrl, AiStudioNavButton);
    }

    private void YouTubeNavButton_Click(object sender, RoutedEventArgs e)
    {
        OpenOrSwitchSite(YouTubeKey, YouTubeUrl, YouTubeNavButton);
    }

    private void OpenOrSwitchSite(string siteKey, string url, Button activeButton)
    {
        var defaultStyle = (Style)FindResource("TopBarSiteButtonStyle");
        var activeStyle = (Style)FindResource("TopBarSiteButtonActiveStyle");

        GeminiNavButton.Style = defaultStyle;
        NotebookLmNavButton.Style = defaultStyle;
        AiStudioNavButton.Style = defaultStyle;
        YouTubeNavButton.Style = defaultStyle;
        activeButton.Style = activeStyle;

        int barHeightPx = GetBarPhysicalHeightPx();
        bool ok = NativeLockService.SwitchOrLaunchChromeSite(siteKey, url, barHeightPx);
        if (!ok)
        {
            MessageBox.Show(
                "تعذّر تشغيل متصفح Google Chrome. تأكد من تثبيته على الجهاز ثم حاول مجدداً.",
                "StudyLock",
                MessageBoxButton.OK,
                MessageBoxImage.Warning);
        }

        NativeLockService.EnsureTopmostNoActivate(_windowHandle);
    }

    private void CountdownTimer_Tick(object? sender, EventArgs e)
    {
        UpdateTimerDisplay();
    }

    private void UpdateTimerDisplay()
    {
        DateTime nowUtc = DateTime.UtcNow;
        TimeSpan remaining = _targetEndUtc - nowUtc;
        double totalDurationSeconds = Math.Max(1, (_targetEndUtc - _segmentStartedUtc).TotalSeconds);

        if (remaining <= TimeSpan.Zero)
        {
            TimerText.Text = "00:00";
            ProgressBarFill.Width = ActualWidth > 0 ? ActualWidth : SystemParameters.PrimaryScreenWidth;
            if (!_timeUpShown)
            {
                EnterTimeUpState();
            }
            return;
        }

        double elapsedRatio = Math.Clamp((nowUtc - _segmentStartedUtc).TotalSeconds / totalDurationSeconds, 0.0, 1.0);
        double barWidth = ActualWidth > 0 ? ActualWidth : SystemParameters.PrimaryScreenWidth;
        ProgressBarFill.Width = barWidth * elapsedRatio;

        int totalSeconds = (int)Math.Ceiling(remaining.TotalSeconds);
        TimeSpan displaySpan = TimeSpan.FromSeconds(totalSeconds);
        TimerText.Text = displaySpan.TotalHours >= 1
            ? $"{(int)displaySpan.TotalHours:00}:{displaySpan.Minutes:00}:{displaySpan.Seconds:00}"
            : $"{displaySpan.Minutes:00}:{displaySpan.Seconds:00}";
    }

    private void EnterTimeUpState()
    {
        _timeUpShown = true;
        _countdownTimer.Stop();

        PlayCompletionSound();

        int totalMinutesSoFar = _initialMinutes + _extendedMinutes;
        TimeUpSummaryText.Text = $"أتممت {totalMinutesSoFar} دقيقة في مادة «{_subject}». اختر تمديد الوقت أو إنهاء وحفظ الجلسة.";

        ExpandToFullScreenOverlay();
        FloatingBarPanel.Visibility = Visibility.Collapsed;
        TimeUpOverlay.Visibility = Visibility.Visible;
        ExtendErrorText.Text = string.Empty;

        ExtraMinutesTextBox.Focus();
        ExtraMinutesTextBox.SelectAll();
    }

    private static void PlayCompletionSound()
    {
        try
        {
            SystemSounds.Exclamation.Play();
        }
        catch
        {
            // Ignore audio device errors
        }

        _ = Task.Run(() =>
        {
            try
            {
                Console.Beep(880, 180);
                Thread.Sleep(90);
                Console.Beep(1046, 180);
                Thread.Sleep(90);
                Console.Beep(1318, 260);
            }
            catch
            {
                // Ignore if console beep is unavailable
            }
        });
    }

    private void ExtendPresetButton_Click(object sender, RoutedEventArgs e)
    {
        if (sender is Button button && button.Tag is string minutesText)
        {
            ExtraMinutesTextBox.Text = minutesText;
            ExtendErrorText.Text = string.Empty;
        }
    }

    private void ExtendSessionButton_Click(object sender, RoutedEventArgs e)
    {
        ExtendSession();
    }

    private void ExtraMinutesTextBox_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter)
        {
            e.Handled = true;
            ExtendSession();
        }
    }

    private void ExtendSession()
    {
        if (!int.TryParse(ExtraMinutesTextBox.Text.Trim(), out int extraMinutes) ||
            extraMinutes < 1 ||
            extraMinutes > 360)
        {
            ExtendErrorText.Text = "أدخل عدداً صحيحاً من 1 إلى 360 دقيقة.";
            ExtraMinutesTextBox.Focus();
            ExtraMinutesTextBox.SelectAll();
            return;
        }

        _extendedMinutes += extraMinutes;
        _segmentStartedUtc = DateTime.UtcNow;
        _targetEndUtc = _segmentStartedUtc.AddMinutes(extraMinutes);
        _timeUpShown = false;

        TimeUpOverlay.Visibility = Visibility.Collapsed;
        FloatingBarPanel.Visibility = Visibility.Visible;
        PositionAsTopFloatingBar();
        NativeLockService.RestoreActiveSiteWindow(GetBarPhysicalHeightPx());
        NativeLockService.EnsureTopmostNoActivate(_windowHandle);

        UpdateTimerDisplay();
        _countdownTimer.Start();
    }

    private void FinishAndSaveButton_Click(object sender, RoutedEventArgs e)
    {
        int totalMinutes = _initialMinutes + _extendedMinutes;
        SaveAndClose(totalMinutes);
    }

    private void SaveAndClose(int totalDurationMinutes)
    {
        var session = new StudySession
        {
            Subject = _subject,
            StartedAt = _sessionStartedAt,
            EndedAt = DateTime.Now,
            InitialMinutes = _initialMinutes,
            ExtendedMinutes = _extendedMinutes,
            DurationMinutes = totalDurationMinutes,
            CompletedNormally = true,
            ExitReason = "مكتملة"
        };

        try
        {
            _storageService.AddSession(session);
        }
        catch
        {
            // Never trap the user inside the lock screen if disk write fails
        }

        _allowClose = true;
        _countdownTimer.Stop();
        _chromeMonitorTimer.Stop();
        _lockService.ReleaseLock();
        Close();
    }
}
