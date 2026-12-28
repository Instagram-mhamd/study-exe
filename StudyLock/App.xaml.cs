using System.Windows;
using System.Windows.Threading;
using StudyLock.Services;

namespace StudyLock;

public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        DispatcherUnhandledException += OnDispatcherUnhandledException;
        AppDomain.CurrentDomain.UnhandledException += OnDomainUnhandledException;
        AppDomain.CurrentDomain.ProcessExit += (_, _) => NativeLockService.EmergencyRestoreSystem();
        SessionEnding += (_, _) => NativeLockService.EmergencyRestoreSystem();
        Exit += (_, _) => NativeLockService.EmergencyRestoreSystem();
    }

    private void OnDispatcherUnhandledException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        NativeLockService.EmergencyRestoreSystem();
        MessageBox.Show(
            $"حدث خطأ غير متوقع وتم فك القفل تلقائياً لحماية النظام.\n\nالتفاصيل: {e.Exception.Message}",
            "StudyLock — تنبيه أمان",
            MessageBoxButton.OK,
            MessageBoxImage.Warning);
        e.Handled = true;
    }

    private void OnDomainUnhandledException(object sender, UnhandledExceptionEventArgs e)
    {
        NativeLockService.EmergencyRestoreSystem();
    }
}
