import buildYml from '../../.github/workflows/build.yml?raw';
import csproj from '../../StudyLock/StudyLock.csproj?raw';
import appXaml from '../../StudyLock/App.xaml?raw';
import appXamlCs from '../../StudyLock/App.xaml.cs?raw';
import mainWindowXaml from '../../StudyLock/MainWindow.xaml?raw';
import mainWindowXamlCs from '../../StudyLock/MainWindow.xaml.cs?raw';
import lockWindowXaml from '../../StudyLock/LockWindow.xaml?raw';
import lockWindowXamlCs from '../../StudyLock/LockWindow.xaml.cs?raw';
import nativeLockServiceCs from '../../StudyLock/Services/NativeLockService.cs?raw';
import sessionStorageServiceCs from '../../StudyLock/Services/SessionStorageService.cs?raw';
import mathChallengeGeneratorCs from '../../StudyLock/Services/MathChallengeGenerator.cs?raw';
import studySessionCs from '../../StudyLock/Models/StudySession.cs?raw';
import readmeMd from '../../StudyLock/README.md?raw';

import type { ProjectFile } from '../types';

export const PROJECT_FILES: ProjectFile[] = [
  {
    path: '.github/workflows/build.yml',
    name: 'build.yml',
    group: 'البناء التلقائي',
    language: 'yaml',
    description: 'ملف GitHub Actions لبناء التطبيق وإخراج ملف StudyLock.exe المستقل في قسم Artifacts.',
    content: buildYml,
  },
  {
    path: 'StudyLock/StudyLock.csproj',
    name: 'StudyLock.csproj',
    group: 'إعداد المشروع',
    language: 'xml',
    description: 'ملف مشروع .NET 8.0 WPF مضبوط لإخراج ملف win-x64 واحد مستقل (PublishSingleFile).',
    content: csproj,
  },
  {
    path: 'StudyLock/App.xaml',
    name: 'App.xaml',
    group: 'الواجهة الرئيسية',
    language: 'xml',
    description: 'نظام الألوان الداكن وأنماط الأزرار وحقول الإدخال وجدول DataGrid.',
    content: appXaml,
  },
  {
    path: 'StudyLock/App.xaml.cs',
    name: 'App.xaml.cs',
    group: 'الواجهة الرئيسية',
    language: 'csharp',
    description: 'استعادة تلقائية لشريط المهام وخطاف لوحة المفاتيح عند أي إغلاق أو خطأ غير متوقع.',
    content: appXamlCs,
  },
  {
    path: 'StudyLock/MainWindow.xaml',
    name: 'MainWindow.xaml',
    group: 'الواجهة الرئيسية',
    language: 'xml',
    description: 'الواجهة العربية RTL مع إدخال اسم المادة والمدة وجدول سجل الجلسات.',
    content: mainWindowXaml,
  },
  {
    path: 'StudyLock/MainWindow.xaml.cs',
    name: 'MainWindow.xaml.cs',
    group: 'الواجهة الرئيسية',
    language: 'csharp',
    description: 'التحقق من المدخلات وتشغيل نافذة القفل الصارم وتحديث سجل الجلسات تلقائياً.',
    content: mainWindowXamlCs,
  },
  {
    path: 'StudyLock/LockWindow.xaml',
    name: 'LockWindow.xaml',
    group: 'شاشة القفل',
    language: 'xml',
    description: 'شاشة سوداء كاملة بلا حدود مع العداد، وخياري التمديد/الإنهاء، ولوحة التحدي الرياضي.',
    content: lockWindowXaml,
  },
  {
    path: 'StudyLock/LockWindow.xaml.cs',
    name: 'LockWindow.xaml.cs',
    group: 'شاشة القفل',
    language: 'csharp',
    description: 'منع الإغلاق، تنبيه انتهاء الوقت، تمديد الجلسة، وفك القفل الطارئ بالتحدي الرياضي.',
    content: lockWindowXamlCs,
  },
  {
    path: 'StudyLock/Services/NativeLockService.cs',
    name: 'NativeLockService.cs',
    group: 'الحماية والخدمات',
    language: 'csharp',
    description: 'دوال Win32 API لاعتراض اختصارات النظام وإخفاء شريط المهام وإغلاق Taskmgr تلقائياً.',
    content: nativeLockServiceCs,
  },
  {
    path: 'StudyLock/Services/SessionStorageService.cs',
    name: 'SessionStorageService.cs',
    group: 'الحماية والخدمات',
    language: 'csharp',
    description: 'قراءة وحفظ study_sessions.json بأمان بجانب ملف التشغيل باستخدام AppContext.BaseDirectory.',
    content: sessionStorageServiceCs,
  },
  {
    path: 'StudyLock/Services/MathChallengeGenerator.cs',
    name: 'MathChallengeGenerator.cs',
    group: 'الحماية والخدمات',
    language: 'csharp',
    description: 'مولد التمارين الرياضية العشوائية (عدد من خانتين × عدد من خانتين) + عدد من 3 خانات.',
    content: mathChallengeGeneratorCs,
  },
  {
    path: 'StudyLock/Models/StudySession.cs',
    name: 'StudySession.cs',
    group: 'النماذج',
    language: 'csharp',
    description: 'نموذج بيانات الجلسة الدراسية مع خصائص العرض المنسقة للتاريخ والمدة.',
    content: studySessionCs,
  },
  {
    path: 'StudyLock/README.md',
    name: 'README.md',
    group: 'التوثيق',
    language: 'markdown',
    description: 'ملخص المشروع وأمر البناء المحلي وملاحظات الأمان لنظام ويندوز.',
    content: readmeMd,
  },
];

export const PUBLISH_COMMAND =
  'dotnet publish StudyLock/StudyLock.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o ./publish';
