using System.ComponentModel;
using System.Media;
using System.Windows;
using System.Windows.Input;
using System.Windows.Threading;
using StudyLock.Models;
using StudyLock.Services;

namespace StudyLock;

public partial class LockWindow : Window
{
    private readonly string _subject;
    private readonly int _initialMinutes;
    private readonly SessionStorageService _storageService;
    private readonly NativeLockService _lockService = new();
    private readonly DateTime _sessionStartedAt;
    private readonly DispatcherTimer _countdownTimer;

    private int _extendedMinutes;
    private DateTime _targetEndUtc;
    private bool _allowClose;
    private bool _timeUpShown;
    private MathChallenge? _currentChallenge;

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

        Loaded += LockWindow_Loaded;
        Closing += LockWindow_Closing;
        Deactivated += LockWindow_Deactivated;
        PreviewKeyDown += LockWindow_PreviewKeyDown;
    }

    private void LockWindow_Loaded(object sender, RoutedEventArgs e)
    {
        _lockService.EngageLock();
        UpdateTimerDisplay();
        _countdownTimer.Start();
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
        _lockService.ReleaseLock();
    }

    private void LockWindow_Deactivated(object? sender, EventArgs e)
    {
        if (_allowClose)
        {
            return;
        }

        Dispatcher.BeginInvoke(DispatcherPriority.ApplicationIdle, () =>
        {
            if (!_allowClose)
            {
                Topmost = false;
                Topmost = true;
                Activate();
            }
        });
    }

    private void LockWindow_PreviewKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.System && e.SystemKey == Key.F4)
        {
            e.Handled = true;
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

        EmergencyPanel.Visibility = Visibility.Collapsed;
        CountdownPanel.Visibility = Visibility.Collapsed;
        TimeUpPanel.Visibility = Visibility.Visible;
        EmergencyTriggerButton.Visibility = Visibility.Collapsed;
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

        TimeUpPanel.Visibility = Visibility.Collapsed;
        CountdownPanel.Visibility = Visibility.Visible;
        EmergencyTriggerButton.Visibility = Visibility.Visible;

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

        CountdownPanel.Visibility = Visibility.Collapsed;
        EmergencyPanel.Visibility = Visibility.Visible;
        MathAnswerTextBox.Focus();
    }

    private void CancelEmergencyUnlock_Click(object sender, RoutedEventArgs e)
    {
        EmergencyPanel.Visibility = Visibility.Collapsed;
        if (_timeUpShown)
        {
            TimeUpPanel.Visibility = Visibility.Visible;
        }
        else
        {
            CountdownPanel.Visibility = Visibility.Visible;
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
        _lockService.ReleaseLock();
        Close();
    }
}
