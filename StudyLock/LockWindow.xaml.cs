using System.ComponentModel;
using System.Media;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Threading;
using StudyLock.Models;
using StudyLock.Services;

namespace StudyLock;

public partial class LockWindow : Window
{
    private const double FloatingBarHeight = 45;
    private const string GeminiUrl = "https://gemini.google.com";
    private const string NotebookLmUrl = "https://notebooklm.google.com";
    private const string AiStudioUrl = "https://aistudio.google.com";

    private readonly string _subject;
    private readonly int _initialMinutes;
    private readonly SessionStorageService _storageService;
    private readonly NativeLockService _lockService = new();
    private readonly DateTime _sessionStartedAt;
    private readonly DispatcherTimer _countdownTimer;
    private readonly DispatcherTimer _chromeMonitorTimer;

    private int _extendedMinutes;
    private DateTime _targetEndUtc;
    private bool _allowClose;
    private bool _timeUpShown;
    private bool _isExpandedOverlay;
    private MathChallenge? _currentChallenge;
    private IntPtr _windowHandle = IntPtr.Zero;

    public LockWindow(string subject, int durationMinutes, SessionStorageService storageService)
    {
        InitializeComponent();

        _subject = subject;
        _initialMinutes = durationMinutes;
        _storageService = storageService;
        _sessionStartedAt = DateTime.Now;
        _targetEndUtc = DateTime.UtcNow.AddMinutes(durationMinutes);

        SubjectTitleText.Text = _subject;

        _countdownTimer = new DispatcherTimer
        {
            Interval = TimeSpan.FromMilliseconds(250)
        };
        _countdownTimer.Tick += CountdownTimer_Tick;

        // Monitor every 500ms that only allowed Chrome sites (Gemini, NotebookLM, Google AI Studio) remain open
        _chromeMonitorTimer = new DispatcherTimer
        {
            Interval = TimeSpan.FromMilliseconds(500)
        };
        _chromeMonitorTimer.Tick += ChromeMonitorTimer_Tick;

        Loaded += LockWindow_Loaded;
        Closing += LockWindow_Closing;
        PreviewKeyDown += LockWindow_PreviewKeyDown;
    }

    private void LockWindow_Loaded(object sender, RoutedEventArgs e)
    {
        _windowHandle = new WindowInteropHelper(this).Handle;
        PositionAsTopFloatingBar();

        _lockService.EngageLock();
        UpdateTimerDisplay();
        _countdownTimer.Start();
        _chromeMonitorTimer.Start();

        // Automatically open Gemini on session start in real Google Chrome (Default profile, app mode)
        OpenAllowedSite(GeminiUrl, GeminiNavButton);
    }

    private void LockWindow_Closing(object? sender, CancelEventArgs e)
    {
        // Block Alt+F4 and external window close requests while locked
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
        Height = FloatingBarHeight;
        Topmost = true;
        NativeLockService.EnsureTopmostNoActivate(_windowHandle);
    }

    private void ExpandToFullScreenOverlay()
    {
        _isExpandedOverlay = true;
        WindowState = WindowState.Normal;
        Left = 0;
        Top = 0;
        Width = SystemParameters.PrimaryScreenWidth;
        Height = SystemParameters.PrimaryScreenHeight;
        Topmost = true;
        Activate();
    }

    private void ChromeMonitorTimer_Tick(object? sender, EventArgs e)
    {
        if (_allowClose)
        {
            return;
        }

        // Keep the 45px bar pinned above Chrome without stealing keyboard focus while typing
        if (!_isExpandedOverlay)
        {
            NativeLockService.EnsureTopmostNoActivate(_windowHandle);
        }

        NativeLockService.EnforceAllowedChromeWindows();
    }

    private void GeminiNavButton_Click(object sender, RoutedEventArgs e)
    {
        OpenAllowedSite(GeminiUrl, GeminiNavButton);
    }

    private void NotebookLmNavButton_Click(object sender, RoutedEventArgs e)
    {
        OpenAllowedSite(NotebookLmUrl, NotebookLmNavButton);
    }

    private void AiStudioNavButton_Click(object sender, RoutedEventArgs e)
    {
        OpenAllowedSite(AiStudioUrl, AiStudioNavButton);
    }

    private void OpenAllowedSite(string url, System.Windows.Controls.Button activeButton)
    {
        var defaultStyle = (Style)FindResource("TopBarSiteButtonStyle");
        var activeStyle = (Style)FindResource("TopBarSiteButtonActiveStyle");

        GeminiNavButton.Style = defaultStyle;
        NotebookLmNavButton.Style = defaultStyle;
        AiStudioNavButton.Style = defaultStyle;
        activeButton.Style = activeStyle;

        bool launched = NativeLockService.LaunchChromeApp(url);
        if (!launched)
        {
            MessageBox.Show(
                "تعذّر تشغيل متصفح Google Chrome. تأكد من تثبيته على الجهاز ثم حاول مجدداً.",
                "StudyLock",
                MessageBoxButton.OK,
                MessageBoxImage.Warning);
        }
    }

    private void CountdownTimer_Tick(object? sender, EventArgs e)
    {
        UpdateTimerDisplay();
    }

    private void UpdateTimerDisplay()
    {
        TimeSpan remaining = _targetEndUtc - DateTime.UtcNow;
        if (remaining <= TimeSpan.Zero)
        {
            TimerText.Text = "00:00";
            if (!_timeUpShown)
            {
                EnterTimeUpState();
            }
            return;
        }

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
        TimeUpSummaryText.Text = $"أتممت {totalMinutesSoFar} دقيقة في مادة «{_subject}». اختر إجراءً للمتابعة:";

        ExpandToFullScreenOverlay();
        FloatingBarPanel.Visibility = Visibility.Collapsed;
        EmergencyOverlay.Visibility = Visibility.Collapsed;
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
        _targetEndUtc = DateTime.UtcNow.AddMinutes(extraMinutes);
        _timeUpShown = false;

        TimeUpOverlay.Visibility = Visibility.Collapsed;
        FloatingBarPanel.Visibility = Visibility.Visible;
        PositionAsTopFloatingBar();

        UpdateTimerDisplay();
        _countdownTimer.Start();
    }

    private void FinishAndSaveButton_Click(object sender, RoutedEventArgs e)
    {
        int totalMinutes = _initialMinutes + _extendedMinutes;
        SaveAndClose(totalMinutes, completedNormally: true, exitReason: "مكتملة");
    }

    private void EmergencyTriggerButton_Click(object sender, RoutedEventArgs e)
    {
        LoadNewMathChallenge();
        MathErrorText.Text = string.Empty;

        ExpandToFullScreenOverlay();
        FloatingBarPanel.Visibility = Visibility.Collapsed;
        EmergencyOverlay.Visibility = Visibility.Visible;
        MathAnswerTextBox.Focus();
    }

    private void CancelEmergencyUnlock_Click(object sender, RoutedEventArgs e)
    {
        EmergencyOverlay.Visibility = Visibility.Collapsed;
        if (_timeUpShown)
        {
            TimeUpOverlay.Visibility = Visibility.Visible;
        }
        else
        {
            FloatingBarPanel.Visibility = Visibility.Visible;
            PositionAsTopFloatingBar();
        }
    }

    private void MathAnswerTextBox_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter)
        {
            e.Handled = true;
            VerifyMathAnswer();
        }
    }

    private void ConfirmEmergencyUnlock_Click(object sender, RoutedEventArgs e)
    {
        VerifyMathAnswer();
    }

    private void VerifyMathAnswer()
    {
        if (_currentChallenge is null)
        {
            LoadNewMathChallenge();
            return;
        }

        string input = MathAnswerTextBox.Text.Trim();
        if (int.TryParse(input, out int userAnswer) && userAnswer == _currentChallenge.CorrectAnswer)
        {
            int elapsedMinutes = Math.Max(1, (int)Math.Round((DateTime.Now - _sessionStartedAt).TotalMinutes));
            SaveAndClose(elapsedMinutes, completedNormally: false, exitReason: "فك قفل طارئ");
            return;
        }

        // Wrong answer: immediately regenerate a brand-new math problem
        LoadNewMathChallenge();
        MathErrorText.Text = "إجابة خاطئة — تم تغيير المسألة الرياضية فوراً.";
        MathAnswerTextBox.Focus();
    }

    private void LoadNewMathChallenge()
    {
        _currentChallenge = MathChallengeGenerator.Generate();
        MathExpressionText.Text = $"{_currentChallenge.Expression} = ?";
        MathAnswerTextBox.Clear();
    }

    private void SaveAndClose(int totalDurationMinutes, bool completedNormally, string exitReason)
    {
        var session = new StudySession
        {
            Subject = _subject,
            StartedAt = _sessionStartedAt,
            EndedAt = DateTime.Now,
            InitialMinutes = _initialMinutes,
            ExtendedMinutes = _extendedMinutes,
            DurationMinutes = totalDurationMinutes,
            CompletedNormally = completedNormally,
            ExitReason = exitReason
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
