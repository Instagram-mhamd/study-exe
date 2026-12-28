# StudyLock — قفل الدراسة للويندوز

تطبيق سطح مكتب أصلي لنظام Windows 64-bit مبني بلغة **C#** وإطار **WPF** على **.NET 8.0**.

## المميزات الأساسية
- **واجهة عربية داكنة RTL** عصرية (`FlowDirection="RightToLeft"`).
- **تخزين محلي دائم** في ملف `study_sessions.json` بجانب `StudyLock.exe` باستخدام `AppContext.BaseDirectory`.
- **قفل صارم أصلي (Win32 API)**:
  - `SetWindowsHookEx(WH_KEYBOARD_LL)` لتعطيل `LWin`/`RWin` و`Alt+Tab` و`Alt+Esc` و`Ctrl+Esc` و`Ctrl+Shift+Esc` و`Alt+F4`.
  - منع إغلاق النافذة عبر حدث `Closing`.
  - إخفاء شريط مهام ويندوز (`Shell_TrayWnd` والشاشات الإضافية `Shell_SecondaryTrayWnd`) وإعادته تلقائياً عند الخروج.
  - مراقبة وإغلاق مدير المهام (`Taskmgr`) تلقائياً أثناء القفل.
  - استعادة أمان تلقائية عند أي خطأ أو إغلاق غير متوقع للتطبيق (`App.xaml.cs`).
- **نهاية الوقت**: صوت تنبيه وخياران فقط (تمديد الجلسة أو إنهاء وحفظ الجلسة بالمدة الإجمالية).
- **فك قفل طارئ**: تمرين رياضيات عشوائي `(عدد من خانتين × عدد من خانتين) + عدد من 3 خانات` يتجدد فوراً عند كل إجابة خاطئة.

## البناء المحلي لإخراج ملف `.exe` واحد مستقل
```bash
dotnet publish StudyLock/StudyLock.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o ./publish
```

> **ملاحظة:** لكي يتمكن التطبيق من إغلاق `Taskmgr` حتى لو فُتح بصلاحيات مسؤول (Administrator)، يمكنك تشغيل `StudyLock.exe` بصلاحيات المسؤول عند الحاجة. اختصار النظام `Ctrl+Alt+Del` محمي من نواة ويندوز نفسها ولا يمكن لأي تطبيق عادي تعطيله عبر Hook، لذا يُعالج التطبيق فتح `Taskmgr` تلقائياً عبر إغلاقه الفوري.
