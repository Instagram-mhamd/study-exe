# StudyLock — قفل الدراسة للويندوز

تطبيق سطح مكتب أصلي لنظام Windows 64-bit مبني بلغة **C#** وإطار **WPF** على **.NET 8.0**.

## المميزات الأساسية
- **أيقونة أصلية مدمجة** (`Assets\studylock.ico`) تظهر في ملف `StudyLock.exe` وشريط المهام وسطح المكتب.
- **واجهة عربية داكنة RTL** احترافية بلون رمادي محايد (`Graphite`) مع عدّاد يومي للدقائق وبحث فوري في السجل.
- **شريط علوي عائم (45px)** فوق متصفح Google Chrome الحقيقي بالملف الشخصي `"Default"` مع شريط تقدّم حي أسفل الشريط وأزرار تنقّل سريعة للمواقع الأربعة فقط:
  - `Gemini` (`https://gemini.google.com`)
  - `NotebookLM` (`https://notebooklm.google.com`)
  - `AI Studio` (`https://aistudio.google.com`)
  - `YouTube` (`https://www.youtube.com`)
- **تبديل فوري بدون إعادة تحميل أو تكرار النوافذ**: يحتفظ التطبيق بمعرّف نافذة واحدة لكل موقع ويُخفي البقية مؤقتاً ثم يُظهرها فوراً بنفس المحادثة أو الفيديو، مع تثبيت النافذة النشطة بكامل مساحة الشاشة أسفل الشريط.
- **قفل صارم بدون فك قفل طارئ**: لا يمكن إنهاء الجلسة إلا بعد وصول العداد إلى `00:00` واختيار **إنهاء وحفظ الجلسة** (أو تمديد الوقت).
- **حماية Win32**: اعتراض اختصارات النظام (`LWin`/`RWin`, `Alt+Tab`, `Alt+Esc`, `Alt+F4`, `Ctrl+Esc`) واختصارات Chrome (`Ctrl+T`, `Ctrl+N`, `Ctrl+Shift+N`, `Ctrl+Shift+M`, `Ctrl+L`, `F6`, `Alt+D`)، وإخفاء شريط المهام وإغلاق `Taskmgr` تلقائياً، وإغلاق أي نافذة Chrome غير مصرح بها.
- **تخزين محلي دائم** في `study_sessions.json` بجانب ملف التشغيل باستخدام `AppContext.BaseDirectory`.

## البناء المحلي لإخراج ملف `.exe` واحد مستقل
```bash
dotnet publish StudyLock/StudyLock.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o ./publish
```
