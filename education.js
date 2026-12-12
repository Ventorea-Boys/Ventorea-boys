
/* ========================================
   STUDYHUB EGYPT
   EDUCATION MANAGEMENT SYSTEM
   100% OFFLINE
======================================== */

const Education = (() => {

    const DB = () => window.StudyHubDB;

    // Default subjects
    const DEFAULT_SUBJECTS = [
        {
            id: "english",
            oldName: "English",
            name: "الإنجليزي",
            description: "كلمات وقواعد وقراءة.",
            icon: "📘"
        },
        {
            id: "arabic",
            oldName: "Arabic",
            name: "العربي",
            description: "لغة ونحو وقراءة.",
            icon: "📚"
        },
        {
            id: "programming",
            oldName: "Programming",
            name: "البرمجة",
            description: "أساسيات البرمجة وعلوم الكمبيوتر.",
            icon: "💻"
        },
        {
            id: "history",
            oldName: "History",
            name: "التاريخ",
            description: "أحداث تاريخية ومراجعة.",
            icon: "🌍"
        }
    ];

    const SAMPLE_CONTENT = {
        english: {
            lessons: [
                ["lesson-english-1", "Present simple", "بنستخدم المضارع البسيط للعادات والحقائق. مثال: I study every day."],
                ["lesson-english-2", "Everyday vocabulary", "راجع الكلمات الجديدة وحاول تستخدم كل كلمة في جملة."],
                ["lesson-english-3", "الإملاء البسيط", "قسم الكلمة إلى أصوات ثم احفظ أشكال الكلمات الشائعة. مثال: school و morning و friend."]
            ],
            material: ["مراجعة قواعد الإنجليزي", "ملخص بسيط للمضارع البسيط والكلمات اليومية والإملاء الأساسي. مثال: She studies every day."],
            quiz: ["مراجعة الإنجليزي", [
                { question: "اختار الجملة الصح:", options: ["She study every day", "She studies every day"], correctAnswer: 1 },
                { question: "إيه معنى كلمة book؟", options: ["كتاب", "قلم"], correctAnswer: 0 },
                { question: "اختار الكلمة المناسبة: They ___ to school every day.", options: ["go", "goes"], correctAnswer: 0 },
                { question: "إيه معنى كلمة usually؟", options: ["عادةً", "أبدًا"], correctAnswer: 0 },
                { question: "مع he في المضارع البسيط، الفعل غالبًا بياخد إيه؟", options: ["s", "ing"], correctAnswer: 0 },
                { question: "إيه معنى كلمة friend؟", options: ["صديق", "مدرسة"], correctAnswer: 0 },
                { question: "اختار التهجئة الصحيحة للكلمة التي تعني الصباح:", options: ["morning", "mornning"], correctAnswer: 0 }
            ]]
        },
        arabic: {
            lessons: [
                ["lesson-arabic-1", "الجملة الاسمية", "الجملة الاسمية بتبدأ باسم، وليها مبتدأ وخبر."],
                ["lesson-arabic-2", "علامات الترقيم", "استخدم النقطة في نهاية الجملة، وعلامة الاستفهام في السؤال."],
                ["lesson-arabic-3", "المفرد والجمع", "المفرد يدل على واحد، والجمع يدل على اثنين فأكثر مثل طالب وطلاب."]
            ],
            material: ["مراجعة اللغة العربية", "ملخص الجملة الاسمية وعلامات الترقيم والمفرد والجمع. أمثلة: طالب وطالبات."],
            quiz: ["مراجعة العربي", [
                { question: "الجملة الاسمية بتبدأ بإيه؟", options: ["اسم", "فعل"], correctAnswer: 0 },
                { question: "أنهي علامة بنحطها في آخر السؤال؟", options: ["النقطة", "علامة الاستفهام"], correctAnswer: 1 },
                { question: "في جملة «الجو جميل»، كلمة «الجو» إعرابها إيه؟", options: ["مبتدأ", "خبر"], correctAnswer: 0 },
                { question: "الخبر في الجملة الاسمية بيعمل إيه؟", options: ["يكمل معنى المبتدأ", "يبدأ الجملة بفعل"], correctAnswer: 0 },
                { question: "أنهي علامة مناسبة لنهاية جملة خبرية؟", options: ["النقطة", "علامة الاستفهام"], correctAnswer: 0 },
                { question: "جمع كلمة «طالب» إيه؟", options: ["طلاب", "طالبان"], correctAnswer: 0 },
                { question: "كلمة تدل على واحد تسمى إيه؟", options: ["مفرد", "جمع"], correctAnswer: 0 }
            ]]
        },
        programming: {
            lessons: [
                ["lesson-programming-1", "يعني إيه خوارزمية؟", "الخوارزمية خطوات مرتبة بنستخدمها لحل مشكلة."],
                ["lesson-programming-2", "المتغيرات", "المتغير اسم بنخزن فيه قيمة زي رقم أو نص."],
                ["lesson-programming-3", "الشروط البسيطة", "نستخدم الشرط لاختيار أمر حسب النتيجة: إذا كانت النتيجة أكبر من ٥٠ اعرض «نجحت»."]
            ],
            material: ["مقدمة في البرمجة", "ملخص الخوارزميات والمتغيرات والشروط البسيطة. مثال: إذا كانت النتيجة أكبر من ٥٠ اعرض «نجحت»."],
            quiz: ["مراجعة البرمجة", [
                { question: "الخوارزمية عبارة عن إيه؟", options: ["خطوات لحل مشكلة", "نوع شاشة"], correctAnswer: 0 },
                { question: "بنستخدم المتغير عشان إيه؟", options: ["نخزن قيمة", "نرسم صورة بس"], correctAnswer: 0 },
                { question: "إيه الترتيب الأنسب لخوارزمية تحضير مشروب؟", options: ["خطوات مرتبة", "خطوات عشوائية"], correctAnswer: 0 },
                { question: "لو المتغير س = ٣ وزودنا عليه ٢، تبقى قيمته كام؟", options: ["٥", "٦"], correctAnswer: 0 },
                { question: "المدخلات في البرنامج هي إيه؟", options: ["بيانات بندخلها للبرنامج", "النتيجة المطبوعة فقط"], correctAnswer: 0 },
                { question: "الشرط بنستخدمه لإيه؟", options: ["اختيار أمر حسب حالة", "حذف كل البيانات"], correctAnswer: 0 },
                { question: "إذا كانت النتيجة ٤٠ والشرط أكبر من ٥٠، هل تنفذ جملة النجاح؟", options: ["لا", "نعم"], correctAnswer: 0 }
            ]]
        },
        history: {
            lessons: [
                ["lesson-history-1", "مصادر التاريخ", "من مصادر التاريخ الوثائق والآثار والروايات الموثوقة."],
                ["lesson-history-2", "الخط الزمني", "الخط الزمني بيرتب الأحداث حسب وقت حصولها."],
                ["lesson-history-3", "السبب والنتيجة", "سبّب الحدث نبحث عن السبب، ونتيجة الحدث نبحث عن أثره بعد حصوله."]
            ],
            material: ["مراجعة تاريخ", "ملخص مصادر التاريخ وترتيب الأحداث والتمييز بين السبب والنتيجة."],
            quiz: ["مراجعة التاريخ", [
                { question: "الخط الزمني بيرتب الأحداث حسب إيه؟", options: ["مكانها", "وقت حصولها"], correctAnswer: 1 },
                { question: "أنهي واحد من مصادر التاريخ؟", options: ["الآثار", "توقعات الطقس"], correctAnswer: 0 },
                { question: "الوثيقة التاريخية ممكن تساعدنا نعرف إيه؟", options: ["معلومات عن الماضي", "توقعات الجو بكرة"], correctAnswer: 0 },
                { question: "لو حدث أ حصل سنة ١٩٠٠ وحدث ب سنة ١٩٢٠، أنهي حصل الأول؟", options: ["أ", "ب"], correctAnswer: 0 },
                { question: "قبل ما نعتمد على رواية تاريخية، الأفضل إيه؟", options: ["نقارنها بمصادر موثوقة", "نعتبرها صحيحة من غير مراجعة"], correctAnswer: 0 },
                { question: "إيه اللي نبحث عنه عند سؤال: لماذا حدث الحدث؟", options: ["السبب", "النتيجة فقط"], correctAnswer: 0 },
                { question: "إيه أثر الحدث بعد حصوله يسمى إيه؟", options: ["النتيجة", "المصدر"], correctAnswer: 0 }
            ]]
        },
    };

    // Initialize educational content
    async function init() {

        await DB().init();

        let existing = await DB().getAll(DB().STORES.subjects);
        const removedSubjectIds = new Set([
            "mathematics",
            "science",
            "biology",
            "chemistry",
            "physics",
            "economics",
            "accounting",
            "psychology",
            "sociology"
        ]);
        const removedNames = new Set([
            "الرياضيات",
            "العلوم",
            "الأحياء",
            "الكيمياء",
            "الفيزياء",
            "الاقتصاد",
            "المحاسبة",
            "علم النفس",
            "علم الاجتماع",
            "Mathematics",
            "Science"
        ]);
        const removedSubjects = existing.filter(subject =>
            removedSubjectIds.has(subject.id) || removedNames.has(subject.name)
        );

        removedSubjects.forEach(subject => removedSubjectIds.add(subject.id));

        const [lessons, materials, quizzes, progress, quizResults] = await Promise.all([
            DB().getAll(DB().STORES.lessons),
            DB().getAll(DB().STORES.materials),
            DB().getAll(DB().STORES.quizzes),
            DB().getAll(DB().STORES.progress),
            DB().getAll(DB().STORES.quizResults)
        ]);

        await Promise.all([
            ...existing.filter(subject =>
                removedSubjectIds.has(subject.id) || removedNames.has(subject.name)
            ).map(subject =>
                DB().remove(DB().STORES.subjects, subject.id)
            ),
            ...lessons.filter(record =>
                removedSubjectIds.has(record.subjectId) ||
                String(record.id || "").startsWith("lesson-mathematics") ||
                String(record.id || "").startsWith("lesson-science")
            ).map(record => DB().remove(DB().STORES.lessons, record.id)),
            ...materials.filter(record =>
                removedSubjectIds.has(record.subjectId) ||
                String(record.id || "").startsWith("material-mathematics") ||
                String(record.id || "").startsWith("material-science")
            ).map(record => DB().remove(DB().STORES.materials, record.id)),
            ...quizzes.filter(record =>
                removedSubjectIds.has(record.subjectId) ||
                String(record.id || "").startsWith("quiz-mathematics") ||
                String(record.id || "").startsWith("quiz-science")
            ).map(record => DB().remove(DB().STORES.quizzes, record.id)),
            ...progress.filter(record => removedSubjectIds.has(record.subjectId))
                .map(record => DB().remove(DB().STORES.progress, record.id)),
            ...quizResults.filter(record => removedSubjectIds.has(record.subjectId))
                .map(record => DB().remove(DB().STORES.quizResults, record.id))
        ]);

        existing = existing.filter(subject =>
            !removedSubjectIds.has(subject.id) && !removedNames.has(subject.name)
        );
        const subjects = [];

        for (const seed of DEFAULT_SUBJECTS) {
            const current = existing.find(subject =>
                subject.id === seed.id ||
                subject.name === seed.name ||
                subject.name === seed.oldName
            );
            const subject = await DB().save(DB().STORES.subjects, {
                ...(current || {}),
                id: current ? current.id : seed.id,
                name: seed.name,
                description: seed.description,
                icon: seed.icon
            });
            subjects.push(subject);
        }

        for (let index = 0; index < subjects.length; index++) {
            const subject = subjects[index];
            const sample = SAMPLE_CONTENT[DEFAULT_SUBJECTS[index].id];

            for (const [id, title, content] of sample.lessons) {
                if (!await DB().get(DB().STORES.lessons, id)) {
                    await DB().save(DB().STORES.lessons, {
                        id,
                        subjectId: subject.id,
                        title,
                        content
                    });
                }
            }

            const materialId = `material-${subject.id}`;
            await DB().save(DB().STORES.materials, {
                ...(await DB().get(DB().STORES.materials, materialId) || {}),
                id: materialId,
                subjectId: subject.id,
                title: sample.material[0],
                description: sample.material[1],
                content: sample.material[1],
                type: "notes"
            });

            const quizId = `quiz-${subject.id}`;
            const existingQuiz = await DB().get(DB().STORES.quizzes, quizId);
            const existingQuestions = Array.isArray(existingQuiz?.questions)
                ? existingQuiz.questions
                : [];
            const addedQuestions = sample.quiz[1].filter(question =>
                !existingQuestions.some(existing =>
                    existing.question === question.question
                )
            );
            await DB().save(DB().STORES.quizzes, {
                ...(existingQuiz || {}),
                id: quizId,
                subjectId: subject.id,
                title: existingQuiz?.title || sample.quiz[0],
                description: existingQuiz?.description || "اختبر معلوماتك في الوحدة التدريبية.",
                questions: [...existingQuestions, ...addedQuestions]
            });
        }

        console.log("تم تجهيز مواد StudyHub التعليمية.");

        return true;
    }

    // Get all subjects
    async function getSubjects() {

        const subjects = await DB().getAll(DB().STORES.subjects);
        return subjects.filter(subject =>
            ["english", "arabic", "programming", "history"].includes(subject.id)
        );
    }

    // Get a subject
    async function getSubject(subjectId) {

        const subject = await DB().get(DB().STORES.subjects, subjectId);
        if (
            !subject ||
            !["english", "arabic", "programming", "history"].includes(subject.id)
        ) {
            return null;
        }
        return subject;
    }

    // Create a subject
    async function createSubject(name, description = "") {

        const subject = await DB().addSubject(
            name,
            description
        );

        await DB().addActivity(
            `اتضافت مادة: ${name}`,
            "subject",
            (await Auth.getCurrentUser())?.id
        );

        return subject;
    }

    // Add lesson
    async function createLesson(subjectId, title, content = "") {

        const subject = await getSubject(subjectId);

        if (!subject) {
            throw new Error("المادة دي مش موجودة.");
        }

        const lesson = await DB().addLesson(
            subjectId,
            title,
            content
        );

        await DB().addActivity(
            `اتضاف درس: ${title}`,
            "lesson",
            (await Auth.getCurrentUser())?.id
        );

        return lesson;
    }

    // Get lessons for a subject
    async function getLessons(subjectId) {

        return DB().find(
            DB().STORES.lessons,
            lesson => lesson.subjectId === subjectId
        );
    }

    // Add study material
    async function createMaterial(
        subjectId,
        title,
        content,
        type = "notes"
    ) {

        const subject = await getSubject(subjectId);

        if (!subject) {
            throw new Error("المادة دي مش موجودة.");
        }

        const material = await DB().addMaterial(
            subjectId,
            title,
            content,
            type
        );

        await DB().addActivity(
            `اتضافت مادة تعليمية: ${title}`,
            "material",
            (await Auth.getCurrentUser())?.id
        );

        return material;
    }

    // Get study materials
    async function getMaterials(subjectId) {
        const materials = await DB().getAll(DB().STORES.materials);
        return subjectId
            ? materials.filter(material => material.subjectId === subjectId)
            : materials;
    }

    // Complete lesson
    async function finishLesson(lessonId) {

        const user = await Auth.getCurrentUser();
        if (!user) {
            throw new Error("سجّل دخولك عشان نحفظ تقدمك.");
        }

        return DB().completeLesson(lessonId, user.id);
    }

    // Calculate subject progress
    async function getSubjectProgress(subjectId) {

        const user = await Auth.getCurrentUser();
        const lessons = await getLessons(subjectId);
        const progress = user
            ? await DB().getAll(DB().STORES.progress)
            : [];
        const completedIds = new Set(progress
            .filter(item =>
                item.userId === user?.id &&
                item.subjectId === subjectId &&
                item.completed
            )
            .map(item => item.lessonId));
        const completed = lessons.filter(
            lesson => completedIds.has(lesson.id)
        ).length;

        const total = lessons.length;

        return {
            completed,
            total,
            percentage: total > 0
                ? Math.round((completed / total) * 100)
                : 0
        };
    }

    // Get complete subject information
    async function getSubjectDetails(subjectId) {

        const subject = await getSubject(subjectId);

        if (!subject) {
            return null;
        }

        const [
            lessons,
            materials,
            progress
        ] = await Promise.all([
            getLessons(subjectId),
            getMaterials(subjectId),
            getSubjectProgress(subjectId)
        ]);

        return {
            subject,
            lessons,
            materials,
            progress
        };
    }

    // Search educational content
    async function search(query) {

        if (!query?.trim()) {
            return [];
        }

        const searchTerm = query.trim().toLowerCase();

        const [
            subjects,
            lessons,
            materials
        ] = await Promise.all([
            DB().getAll(DB().STORES.subjects),
            DB().getAll(DB().STORES.lessons),
            DB().getAll(DB().STORES.materials)
        ]);

        const subjectResults = subjects
            .filter(item =>
                item.name.toLowerCase().includes(searchTerm) ||
                item.description?.toLowerCase().includes(searchTerm)
            )
            .map(item => ({
                ...item,
                resultType: "subject"
            }));

        const lessonResults = lessons
            .filter(item =>
                item.title.toLowerCase().includes(searchTerm) ||
                item.content?.toLowerCase().includes(searchTerm)
            )
            .map(item => ({
                ...item,
                resultType: "lesson"
            }));

        const materialResults = materials
            .filter(item =>
                item.title.toLowerCase().includes(searchTerm) ||
                item.content?.toLowerCase().includes(searchTerm)
            )
            .map(item => ({
                ...item,
                resultType: "material"
            }));

        return [
            ...subjectResults,
            ...lessonResults,
            ...materialResults
        ];
    }

    // Delete subject
    async function deleteSubject(subjectId) {

        const subject = await getSubject(subjectId);

        if (!subject) {
            throw new Error("المادة دي مش موجودة.");
        }

        const lessons = await getLessons(subjectId);
        const materials = await getMaterials(subjectId);
        const quizzes = await DB().find(
            DB().STORES.quizzes,
            item => item.subjectId === subjectId
        );

        for (const item of lessons) {
            await DB().remove(
                DB().STORES.lessons,
                item.id
            );
        }

        for (const item of materials) {
            await DB().remove(DB().STORES.materials, item.id);
        }

        for (const item of quizzes) {
            await DB().remove(DB().STORES.quizzes, item.id);
        }

        await DB().remove(
            DB().STORES.subjects,
            subjectId
        );

        await DB().addActivity(
            `اتمسحت مادة: ${subject.name}`,
            "subject",
            (await Auth.getCurrentUser())?.id
        );

        return true;
    }

    return {
        init,
        getSubjects,
        getSubject,
        createSubject,
        createLesson,
        getLessons,
        createMaterial,
        getMaterials,
        finishLesson,
        getSubjectProgress,
        getSubjectDetails,
        search,
        deleteSubject
    };

})();

// Initialize automatically
Education.init().catch(error => {
    console.error("Education initialization failed:", error);
});

// Global access
window.StudyHubEducation = Education;
