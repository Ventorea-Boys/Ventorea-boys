/* StudyHub bilingual interface. Language preference: studyhub-language */
(function () {
  const KEY = "studyhub-language";
  const translations = {
  "التعليم في مصر": "Education in Egypt",
  "الرئيسية": "Home",
  "المميزات": "Features",
  "المواد": "Subjects",
  "عن المنصة": "About",
  "سجّل دخولك": "Log in",
  "ابدأ دلوقتي": "Get started",
  "لوحة التحكم": "Dashboard",
  "افتح القائمة": "Open menu",
  "بداية مذاكرتك من هنا": "Your study journey starts here",
  "ذاكر بذكاء،": "Study smarter,",
  "وحقّق أكتر.": "achieve more.",
  "أهلاً بيك في StudyHub Egypt، منصتك التعليمية المحلية. ذاكر دروسك، حل اختبارات، وتابع تقدمك حتى لو مفيش إنترنت.": "Welcome to StudyHub Egypt, your local learning platform. Study lessons, take quizzes, and track your progress—even offline.",
  "يلا نبدأ مذاكرة ←": "Start studying ←",
  "اعرف المميزات": "Explore features",
  "كل مذاكرتك في مكان واحد": "All your studying in one place",
  "رتّب دروسك، افتح موادك، واتدرّب في أي وقت.": "Organize lessons, open subjects, and practice anytime.",
  "طريقة أسهل عشان تتابع مذاكرتك.": "An easier way to track your studies.",
  "هتلاقي إيه هنا؟": "What will you find here?",
  "كل اللي محتاجه عشان تذاكر": "Everything you need to study",
  "StudyHub بيجمع دروسك وموادك وأنشطتك التعليمية في مكان واحد.": "StudyHub brings your lessons, materials, and learning activities together in one place.",
  "مواد تعليمية": "Learning materials",
  "افتح ملخصات وملاحظات ومواد تعليمية مترتبة.": "Access organized summaries, notes, and learning materials.",
  "اختبارات تفاعلية": "Interactive quizzes",
  "حل أسئلة، راجع إجاباتك، وشوف نتيجتك.": "Answer questions, review your answers, and see your results.",
  "متابعة تقدمك": "Track your progress",
  "تابع الدروس اللي خلصتها ونتايج اختباراتك.": "Track completed lessons and quiz results.",
  "مذاكرة من غير إنترنت": "Study offline",
  "بياناتك ومحتواك بيتحفظوا على جهازك وتقدر تستخدمهم أوفلاين.": "Your data and content are saved on your device and available offline.",
  "حساب للطالب": "Student account",
  "اعمل حساب محلي وخلي تقدمك الدراسي مترتب.": "Create an account and keep your academic progress organized.",
  "مواد مترتبة": "Organized subjects",
  "هتلاقي كل درس ومادة تحت المادة الدراسية بتاعته.": "Find every lesson and resource under its subject.",
  "المواد الدراسية": "School subjects",
  "اختار المادة اللي هتذاكرها": "Choose a subject to study",
  "افتح أي مادة وابدأ من مكانك.": "Open any subject and pick up where you left off.",
  "الإنجليزي": "English",
  "كلمات وقواعد وقراءة.": "Vocabulary, grammar, and reading.",
  "العربي": "Arabic",
  "لغة ونحو وقراءة.": "Language, grammar, and reading.",
  "البرمجة": "Programming",
  "أساسيات البرمجة والكمبيوتر.": "Programming and computer basics.",
  "التاريخ": "History",
  "أحداث تاريخية ومراجعة.": "Historical events and revision.",
  "عن StudyHub": "About StudyHub",
  "خلّي مذاكرتك أرتب وأسهل": "Make studying easier and more organized",
  "StudyHub Egypt معمول عشان يساعدك ترتب مذاكرتك، تفتح موادك التعليمية، وتتدرّب لوحدك حتى من غير إنترنت.": "StudyHub Egypt helps you organize your studies, access learning materials, and practice—even without internet.",
  "جاهز تبدأ؟": "Ready to get started?",
  "اعمل حسابك وابدأ رتّب رحلتك الدراسية.": "Create an account and organize your learning journey.",
  "اعمل حسابك ←": "Create your account ←",
  "المنصة": "Platform",
  "تسجيل الدخول": "Log in",
  "إنشاء حساب": "Create account",
  "معلومات": "Information",
  "الشروط والأحكام": "Terms of Service",
  "سياسة الخصوصية": "Privacy Policy",
  "جميع الحقوق محفوظة.": "All rights reserved.",
  "الملف الشخصي": "Profile",
  "منصة تعليمية محلية تساعدك تذاكر وتتابع تقدمك من غير إنترنت.": "A local learning platform that helps you study and track progress offline.",
  "كل الحقوق محفوظة.": "All rights reserved.",
  "معمول عشانك.": "Made for you.",
  "تسجيل الدخول | StudyHub Egypt": "Log in | StudyHub Egypt",
  "مرحباً بعودتك!": "Welcome back!",
  "سجّل دخولك عشان تكمّل مذاكرتك.": "Log in to continue studying.",
  "البريد الإلكتروني": "Email address",
  "كلمة المرور": "Password",
  "أدخل كلمة المرور": "Enter your password",
  "إظهار كلمة المرور": "Show password",
  "إظهار": "Show",
  "إخفاء": "Hide",
  "افتكرني على الجهاز ده": "Remember me on this device",
  "نسيت كلمة المرور؟": "Forgot password?",
  "أو": "or",
  "معندكش حساب؟": "Don't have an account?",
  "إنشاء حساب جديد": "Create a new account",
  "إنشاء حساب | StudyHub Egypt": "Create account | StudyHub Egypt",
  "اعمل حسابك وابدأ رحلتك في المذاكرة.": "Create your account and start your learning journey.",
  "الاسم الكامل": "Full name",
  "أدخل اسمك": "Enter your name",
  "أنشئ كلمة مرور": "Create a password",
  "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.": "Password must be at least 8 characters long.",
  "تأكيد كلمة المرور": "Confirm password",
  "أعد كتابة كلمة المرور": "Re-enter your password",
  "أوافق على استخدام المنصة محلياً على جهازي.": "I agree to use the platform locally on my device.",
  "إنشاء الحساب": "Create account",
  "عندك حساب بالفعل؟": "Already have an account?",
  "ضعيفة جداً": "Very weak",
  "ضعيفة": "Weak",
  "متوسطة": "Medium",
  "جيدة": "Good",
  "قوية": "Strong",
  "قوية جداً": "Very strong",
  "لوحة التحكم | StudyHub Egypt": "Dashboard | StudyHub Egypt",
  "القائمة الرئيسية": "Main menu",
  "المواد التعليمية": "Learning materials",
  "الاختبارات": "Quizzes",
  "تسجيل الخروج": "Log out",
  "مساحتك للمذاكرة": "Your study space",
  "حالة الاتصال": "Connection status",
  "أهلاً بيك في StudyHub!": "Welcome to StudyHub!",
  "جاهز تكمّل مذاكرتك؟ رحلتك التعليمية بتبدأ من هنا.": "Ready to continue studying? Your learning journey starts here.",
  "إحصائياتك": "Your statistics",
  "المواد المتاحة": "Available subjects",
  "اختبارات خلصتها": "Quizzes completed",
  "متوسط درجاتك": "Average score",
  "دروس خلصتها": "Lessons completed",
  "موادي الدراسية": "My subjects",
  "شوف الكل ←": "View all ←",
  "البرمجة والكمبيوتر": "Programming and computers",
  "أحداث تاريخية ومراجعة": "Historical events and revision",
  "تقدمك في المذاكرة": "Your study progress",
  "نسبة إنجازك": "Your completion rate",
  "نسبة إنجاز المذاكرة": "Study completion rate",
  "آخر نشاطاتك": "Recent activity",
  "لسه مفيش نشاط": "No activity yet",
  "ابدأ ذاكر أو حل اختبار، وهتلاقي نشاطك هنا.": "Start studying or take a quiz, and your activity will appear here.",
  "متصل بالإنترنت": "Online",
  "من غير إنترنت": "Offline",
  "المواد التعليمية | StudyHub Egypt": "Learning materials | StudyHub Egypt",
  "مكتبة التعلم": "Learning library",
  "دوّر على ملخصاتك وموادك التعليمية.": "Find your summaries and learning materials.",
  "دوّر على مادة تعليمية": "Search learning materials",
  "دوّر بالاسم أو المحتوى...": "Search by name or content...",
  "اختار مادة": "Choose a subject",
  "جميع المواد": "All subjects",
  "عدد الملفات: 0": "Files: 0",
  "لا توجد مواد تعليمية حالياً": "No learning materials yet",
  "المواد التعليمية اللي محفوظة على جهازك هتظهر هنا.": "Learning materials saved on your device will appear here.",
  "لا توجد نتائج": "No results found",
  "جرّب تغيير كلمات البحث أو اختيار مادة أخرى.": "Try changing your search or choosing another subject.",
  "بدون عنوان": "Untitled",
  "لا يوجد وصف متاح.": "No description available.",
  "مادة غير محددة": "Unspecified subject",
  "فتح المحتوى": "Open content",
  "المحتوى": "Content",
  "إغلاق": "Close",
  "الملف الشخصي | StudyHub Egypt": "Profile | StudyHub Egypt",
  "إعدادات حسابك": "Account settings",
  "راجع معلومات حسابك وتقدمك الدراسي.": "Review your account information and academic progress.",
  "الطالب": "Student",
  "الدروس المكتملة": "Completed lessons",
  "التقدم الدراسي": "Academic progress",
  "معلومات الحساب": "Account information",
  "الاسم": "Name",
  "تاريخ إنشاء الحساب": "Account creation date",
  "حفظ التغييرات": "Save changes",
  "الاختبارات | StudyHub Egypt": "Quizzes | StudyHub Egypt",
  "اختبر معلوماتك": "Test your knowledge",
  "تدرّب وراجع مستواك الدراسي.": "Practice and review your academic level.",
  "دوّر على اختبار...": "Search for a quiz...",
  "مفيش اختبارات دلوقتي": "No quizzes right now",
  "الاختبارات المحفوظة على جهازك هتظهر هنا.": "Quizzes saved on your device will appear here.",
  "الاختبار": "Quiz",
  "سلّم الاختبار": "Submit quiz",
  "ارجع للاختبارات": "Back to quizzes",
  "نتيجة الاختبار": "Quiz result",
  "لم نعثر على اختبارات مطابقة لبحثك.": "No quizzes matched your search.",
  "اختبار بدون عنوان": "Untitled quiz",
  "اختبر معلوماتك.": "Test your knowledge.",
  "ابدأ الاختبار": "Start quiz",
  "هذا الاختبار لا يحتوي على أسئلة.": "This quiz has no questions.",
  "السؤال": "Question",
  "المواد الدراسية | StudyHub Egypt": "Subjects | StudyHub Egypt",
  "اختر مادة وابدأ مراجعة دروسك.": "Choose a subject and start reviewing your lessons.",
  "ابحث عن مادة...": "Search for a subject...",
  "البحث عن مادة": "Search subjects",
  "عدد المواد: 0": "Subjects: 0",
  "جارٍ تحميل المواد...": "Loading subjects...",
  "العودة للمواد": "Back to subjects",
  "الدروس": "Lessons",
  "عدد المواد:": "Subjects:",
  "لا توجد مواد دراسية": "No subjects available",
  "لم نعثر على مواد تطابق بحثك.": "No subjects matched your search.",
  "جارٍ تحميل الدروس...": "Loading lessons...",
  "فتح المادة": "Open subject",
  "عدد الدروس:": "Lessons:",
  "تعذر تحميل عدد الدروس": "Could not load lesson count",
  "لا توجد دروس في هذه المادة حالياً.": "There are no lessons in this subject yet.",
  "لا يوجد وصف لهذا الدرس.": "No description for this lesson.",
  "علّمت الدرس إني خلصته": "Mark lesson as complete",
  "خلصت الدرس ✓": "Lesson completed ✓",
  "تمام! اتحفظ تقدمك في الدرس.": "Done! Your lesson progress was saved.",
  "محصلش حفظ لتقدمك. جرّب تاني.": "Your progress wasn't saved. Please try again.",
  "حدث خطأ أثناء تحميل الدروس.": "An error occurred while loading lessons.",
  "حدث خطأ أثناء تحميل المواد الدراسية.": "An error occurred while loading subjects.",
  "أنت غير متصل بالإنترنت": "You're offline",
  "لا تقلق. بعض الصفحات أو الملفات غير متاحة حالياً. يمكنك العودة إلى الصفحة الرئيسية ومتابعة استخدام المحتوى المحفوظ على جهازك.": "Don't worry. Some pages or files are currently unavailable. You can return to the home page and continue using content saved on your device.",
  "العودة إلى الصفحة الرئيسية": "Back to home",
  "أنت غير متصل بالشبكة. استمر في استخدام المحتوى المحفوظ محلياً.": "You're offline. You can keep using locally saved content.",
  "تم تسجيل الدخول بنجاح.": "Successfully logged in.",
  "حدث خطأ أثناء تسجيل الدخول.": "An error occurred while logging in.",
  "جارٍ تسجيل الدخول...": "Logging in...",
  "البريد الإلكتروني أو كلمة المرور غير صحيحة.": "Incorrect email address or password.",
  "استعادة كلمة المرور غير متاحة حالياً في النسخة المحلية.": "Password recovery is not currently available in this local version.",
  "يرجى إدخال اسم يتراوح بين حرفين و50 حرفاً.": "Please enter a name between 2 and 50 characters.",
  "يجب الموافقة على الشروط والأحكام.": "You must agree to the terms and conditions.",
  "جارٍ إنشاء الحساب...": "Creating account...",
  "تم إنشاء الحساب بنجاح.": "Account created successfully.",
  "تعذر إنشاء الحساب.": "Could not create account.",
  "حدث خطأ أثناء إنشاء الحساب.": "An error occurred while creating the account.",
  "كمّل البيانات المطلوبة.": "Please complete the required fields.",
  "اكتب بريد إلكتروني صحيح.": "Please enter a valid email address.",
  "كلمتا المرور غير متطابقتين.": "Passwords do not match.",
  "كلمة المرور لازم تكون من 8 إلى 128 حرفاً.": "Password must be between 8 and 128 characters.",
  "متصل": "Online",
  "غير متصل": "Offline",
  "متصل بالشبكة": "Connected",
  "غير متصل بالإنترنت": "No internet connection",
  "عاد اتصال الشبكة.": "Connection restored.",
  "حدث خطأ أثناء تحميل المواد التعليمية.": "An error occurred while loading learning materials."
};
  const lang = (() => { try { return localStorage.getItem(KEY) || "ar"; } catch (_) { return "ar"; } })();
  const isEnglish = lang === "en";
  document.documentElement.lang = isEnglish ? "en" : "ar-EG";
  document.documentElement.dir = isEnglish ? "ltr" : "rtl";
  if (!isEnglish) {
    const addEnglishSwitch = () => {
      if (document.getElementById("studyhub-language-switch")) return;
      const button = document.createElement("button");
      button.id = "studyhub-language-switch";
      button.type = "button";
      button.textContent = "English";
      button.setAttribute("aria-label", "Switch to English");
      button.style.cssText = "position:fixed;z-index:99999;bottom:18px;left:18px;padding:10px 16px;border:1px solid #ffffff35;border-radius:999px;background:#2563eb;color:#fff;font:600 14px Arial,sans-serif;cursor:pointer;box-shadow:0 4px 18px #0004";
      button.addEventListener("click", () => { try { localStorage.setItem(KEY, "en"); } catch (_) {} location.reload(); });
      document.body.appendChild(button);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addEnglishSwitch, { once: true }); else addEnglishSwitch();
    return;
  }
  const translateText = value => {
    const trimmed = value.trim();
    if (translations[trimmed]) return value.replace(trimmed, translations[trimmed]);
    let result = value;
    for (const [ar, en] of Object.entries(translations)) {
      if (ar.length > 5 && result.includes(ar)) result = result.replaceAll(ar, en);
    }
    return result;
  };
  const walk = root => {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const translated = translateText(node.nodeValue);
      if (translated !== node.nodeValue) node.nodeValue = translated;
    });
    if (root.querySelectorAll) {
      root.querySelectorAll("[placeholder],[aria-label],[title],input[type=submit],input[type=button]").forEach(el => {
        ["placeholder","aria-label","title","value"].forEach(attr => {
          if (el.hasAttribute(attr)) {
            const old = el.getAttribute(attr);
            const next = translateText(old);
            if (next !== old) el.setAttribute(attr,next);
          }
        });
      });
    }
  };
  const apply = () => { walk(document.body); const title = translateText(document.title); if (title !== document.title) document.title = title; };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",apply,{once:true}); else apply();
  const addLanguageSwitch = () => {
    if (document.getElementById("studyhub-language-switch")) return;
    const button = document.createElement("button");
    button.id = "studyhub-language-switch";
    button.type = "button";
    button.textContent = "العربية";
    button.setAttribute("aria-label", "Switch to Arabic");
    button.style.cssText = "position:fixed;z-index:99999;bottom:18px;left:18px;padding:10px 16px;border:1px solid #ffffff35;border-radius:999px;background:#2563eb;color:#fff;font:600 14px Arial,sans-serif;cursor:pointer;box-shadow:0 4px 18px #0004";
    button.addEventListener("click", () => {
      try { localStorage.setItem(KEY, "ar"); } catch (_) {}
      location.reload();
    });
    document.body.appendChild(button);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addLanguageSwitch, { once: true });
  else addLanguageSwitch();
  new MutationObserver(records => records.forEach(record => {
    if (record.type === "childList") record.addedNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        const next = translateText(node.nodeValue);
        if (next !== node.nodeValue) node.nodeValue = next;
      } else if (node.nodeType === Node.ELEMENT_NODE) walk(node);
    });
    else if (record.type === "characterData") {
      const next = translateText(record.target.nodeValue);
      if (next !== record.target.nodeValue) record.target.nodeValue = next;
    }
  })).observe(document.documentElement,{subtree:true,childList:true,characterData:true});
  window.StudyHubI18n = {
    language: lang,
    t: value => translations[value] || value,
    setLanguage(next) {
      try { localStorage.setItem(KEY,next); } catch (_) {}
      location.reload();
    }
  };
})();