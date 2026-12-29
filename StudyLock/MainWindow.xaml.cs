using System.Windows;
using System.Windows.Controls;
using StudyLock.Models;
using StudyLock.Services;

namespace StudyLock;

public partial class MainWindow : Window
{
    private readonly SessionStorageService _storageService = new();
    private List<StudySession> _allSessions = new();

    public MainWindow()
    {
        InitializeComponent();
        StoragePathText.Text = _storageService.FilePath;
        LoadHistory();
    }

    private void LoadHistory()
    {
        _allSessions = _storageService.LoadSessions();

        TotalSessionsText.Text = _allSessions.Count.ToString();
        TotalMinutesText.Text = _allSessions.Sum(s => s.DurationMinutes).ToString();

        ApplySearchFilter();
    }

    private void ApplySearchFilter()
    {
        string query = SearchTextBox.Text.Trim();
        List<StudySession> filtered = string.IsNullOrEmpty(query)
            ? _allSessions
            : _allSessions
                .Where(s => s.Subject.Contains(query, StringComparison.OrdinalIgnoreCase) ||
                            s.ExitReason.Contains(query, StringComparison.OrdinalIgnoreCase))
                .ToList();

        SessionsDataGrid.ItemsSource = filtered;
        EmptyStatePanel.Visibility = filtered.Count == 0
            ? Visibility.Visible
            : Visibility.Collapsed;
    }

    private void SearchTextBox_TextChanged(object sender, TextChangedEventArgs e)
    {
        ApplySearchFilter();
    }

    private void PresetButton_Click(object sender, RoutedEventArgs e)
    {
        if (sender is Button button && button.Tag is string minutesText)
        {
            DurationTextBox.Text = minutesText;
            ValidationMessageText.Text = string.Empty;
        }
    }

    private void StartStudyButton_Click(object sender, RoutedEventArgs e)
    {
        string subject = SubjectTextBox.Text.Trim();
        if (string.IsNullOrWhiteSpace(subject))
        {
            ValidationMessageText.Text = "يرجى إدخال اسم المادة قبل بدء الجلسة.";
            SubjectTextBox.Focus();
            return;
        }

        if (!int.TryParse(DurationTextBox.Text.Trim(), out int minutes) || minutes < 1 || minutes > 720)
        {
            ValidationMessageText.Text = "يرجى إدخال مدة صحيحة بين 1 و 720 دقيقة.";
            DurationTextBox.Focus();
            DurationTextBox.SelectAll();
            return;
        }

        ValidationMessageText.Text = string.Empty;

        var lockWindow = new LockWindow(subject, minutes, _storageService);
        Hide();

        try
        {
            lockWindow.ShowDialog();
        }
        finally
        {
            NativeLockService.EmergencyRestoreSystem();
            Show();
            Activate();
            LoadHistory();
            SubjectTextBox.Clear();
        }
    }
}
