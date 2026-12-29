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
    description: 'ملف مشروع .NET 8.0 WPF مع الأيقونة المدمجة studylock.ico وإخراج win-x64 مستقل واحد.',
    content: csproj,
  },
  {
    path: 'StudyLock/App.xaml',
    name: 'App.xaml',
    group: 'الواجهة الرئيسية',
    language: 'xml',
    description: 'نظام ألوان Graphite الداكن مع لمسة Amber وحالات الأزرار وجدول DataGrid.',
    content: appXaml,
  },
  {
    path: 'StudyLock/App.xaml.cs',
    name: 'App.xaml.cs',
    group: 'الواجهة الرئيسية',
    language: 'csharp',
    description: 'استعادة تلقائية لشريط المهام وخطاف لوحة المفاتيح والنوافذ عند أي خطأ أو إغلاق غير متوقع.',
    content: appXamlCs,
  },
  {
    path: 'StudyLock/MainWindow.xaml',
    name: 'MainWindow.xaml',
    group: 'الواجهة الرئيسية',
    language: 'xml',
    description: 'واجهة Workbench عربية RTL مع الأيقونة المخصصة، وعداد اليوم، وبحث فوري في السجل.',
    content: mainWindowXaml,
  },
  {
    path: 'StudyLock/MainWindow.xaml.cs',
    name: 'MainWindow.xaml.cs',
    group: 'الواجهة الرئيسية',
    language: 'csharp',
    description: 'التحقق من المدخلات وحساب دقائق اليوم وتشغيل شريط القفل العلوي وتحديث السجل.',
    content: mainWindowXamlCs,
  },
  {
    path: 'StudyLock/LockWindow.xaml',
    name: 'LockWindow.xaml',
    group: 'شاشة القفل',
    language: 'xml',
    description: 'شريط علوي عائم (45px) مع شريط تقدّم حي وأزرار Gemini وNotebookLM وAI Studio وYouTube.',
    content: lockWindowXaml,
  },
  {
    path: 'StudyLock/LockWindow.xaml.cs',
    name: 'LockWindow.xaml.cs',
    group: 'شاشة القفل',
    language: 'csharp',
    description: 'قفل صارم بدون فك طارئ، وتبديل فوري بين النوافذ الأربعة، وشاشة تمديد أو إنهاء عند 00:00.',
    content: lockWindowXamlCs,
  },
  {
    path: 'StudyLock/Services/NativeLockService.cs',
    name: 'NativeLockService.cs',
    group: 'الحماية والخدمات',
    language: 'csharp',
    description: 'حماية Win32 API وتتبّع نافذة واحدة لكل موقع وإخفاء البقية وإغلاق أي نافذة غير مصرح بها.',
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
    description: 'ملخص المشروع وأمر البناء المحلي ومزايا القفل والتبديل الفوري.',
    content: readmeMd,
  },
];

export const BINARY_ASSET_PATHS = [
  { url: '/studylock.ico', zipPath: 'StudyLock/Assets/studylock.ico' },
  { url: '/favicon.png', zipPath: 'StudyLock/Assets/studylock_256.png' },
];

export const PUBLISH_COMMAND =
  'dotnet publish StudyLock/StudyLock.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o ./publish';
