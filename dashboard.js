/* Efham personalized student dashboard */
const Dashboard = (() => {
    let currentUser = null;
    let studentProfile = null;
    const $ = id => document.getElementById(id);
    const DAYS = [
        ["saturday","السبت"],["sunday","الأحد"],["monday","الاثنين"],
        ["tuesday","الثلاثاء"],["wednesday","الأربعاء"],["thursday","الخميس"],["friday","الجمعة"]
    ];
    const TRACK_SUBJECTS = {
        medicine: ["اللغة العربية","اللغة الأجنبية الأولى","التاريخ المصري","الأحياء","الكيمياء","الفيزياء","الرياضيات","الثقافة المالية"],
        engineering: ["اللغة العربية","اللغة الأجنبية الأولى","التاريخ المصري","الرياضيات","الفيزياء","الكيمياء","البرمجة والذكاء الاصطناعي","الثقافة المالية"],
        business: ["اللغة العربية","اللغة الأجنبية الأولى","التاريخ المصري","الرياضيات","المحاسبة","إدارة الأعمال","الثقافة المالية"],
        arts: ["اللغة العربية","اللغة الأجنبية الأولى","التاريخ المصري","علم النفس","اللغة الأجنبية الثانية","الثقافة المالية"]
    };
    const GENERAL_SUBJECTS = ["اللغة العربية","اللغة الإنجليزية","الرياضيات","العلوم","الدراسات الاجتماعية","اللغة الأجنبية الثانية","تكنولوجيا المعلومات","التربية الدينية","التربية الفنية","التربية الرياضية"];
    function updateElement(id,value){const el=$(id);if(el)el.textContent=value;}
    function loadUser(user){
        const first=(user.name||"طالب").trim().split(/\s+/)[0];
        updateElement("welcomeMessage",`أهلاً يا ${first}!`);
        updateElement("userAvatar",first.charAt(0)||"ط");
        const avatar=$("userAvatar");if(avatar)avatar.title=user.name||"طالب";
    }
    async function loadWarnings(){
        const section=$("accountWarnings"),container=$("accountWarningList");
        if(!section||!container||!currentUser)return;
        const {data,error}=await SupabaseClient.from("user_warnings")
            .select("id,message,created_at")
            .eq("user_id",currentUser.id)
            .order("created_at",{ascending:false})
            .limit(10);
        if(error){console.warn("Could not load account warnings:",error.message);return;}
        container.replaceChildren();
        if(!data?.length){section.hidden=true;return;}
        data.forEach(warning=>{
            const item=document.createElement("article");
            item.style.cssText="padding:12px 0;border-bottom:1px solid rgba(255,255,255,.08)";
            const message=document.createElement("p");
            message.textContent=warning.message;
            message.style.cssText="margin:0 0 6px;color:#fff;line-height:1.8";
            const date=document.createElement("small");
            date.textContent=warning.created_at?new Date(warning.created_at).toLocaleString("ar-EG"):"";
            date.style.color="#aab8d0";
            item.append(message,date);container.append(item);
        });
        section.hidden=false;
    }
    async function loadStatistics(){
        if(!currentUser)return;
        const statistics=await StudyHubDB.getStatistics(currentUser.id);
        const results=statistics.quizResults||[];
        const average=results.length?Math.round(results.reduce((sum,r)=>sum+r.percentage,0)/results.length):0;
        const lessons=await StudyHubDB.getAll("lessons");
        const percentage=lessons.length?Math.round((statistics.completedLessons/lessons.length)*100):0;
        updateElement("subjectsCount",studentProfile?.selected_subjects?.length||0);
        updateElement("quizzesCount",results.length);updateElement("averageScore",percentage?average+"%":average+"%");
        updateElement("completedLessons",statistics.completedLessons);updateElement("progressPercentage",percentage+"%");
        if($("progressFill"))$("progressFill").style.width=percentage+"%";
        if($("progressBar"))$("progressBar").setAttribute("aria-valuenow",percentage);
    }
    async function loadSubjects(){
        const container=$("subjectsGrid");if(!container)return;
        const names=studentProfile?.selected_subjects||[];
        container.replaceChildren();
        names.forEach((name,index)=>{
            const link=document.createElement("a");link.className="subject-card";link.href="./subjects";
            const icon=document.createElement("div");icon.className="subject-icon";icon.textContent=["📘","📚","🧮","🧬","💻","🌍"][index%6];
            const title=document.createElement("h3");title.textContent=name;
            const desc=document.createElement("p");desc.textContent="مادة ضمن خطتك الدراسية";
            link.append(icon,title,desc);container.appendChild(link);
        });
        if(!names.length){const p=document.createElement("p");p.textContent="أكمل إعداد خطتك الدراسية لعرض موادك هنا.";container.appendChild(p);}
    }
    async function loadActivity(){
        const container=$("activityList");if(!container||!currentUser)return;
        const activities=await StudyHubDB.find("activity",a=>a.userId===currentUser.id);
        activities.sort((a,b)=>new Date(b.date)-new Date(a.date));container.replaceChildren();
        if(!activities.length){const empty=document.createElement("div");empty.className="empty-state";const h=document.createElement("h3");h.textContent="لا توجد أنشطة حديثة";const p=document.createElement("p");p.textContent="ابدأ الدراسة أو أجب عن اختبار، وستظهر أنشطتك هنا.";empty.append(h,p);container.append(empty);return;}
        activities.slice(0,5).forEach(a=>{const item=document.createElement("div");item.className="activity-item";const icon=document.createElement("div");icon.className="activity-icon";icon.textContent=a.type==="quiz"?"✎":"📖";const details=document.createElement("div");details.className="activity-details";const h=document.createElement("h4");h.textContent=a.title||"نشاط دراسي";const p=document.createElement("p");p.textContent=a.date?new Date(a.date).toLocaleString("ar-EG"):"من قريب";details.append(h,p);item.append(icon,details);container.append(item);});
    }
    function buildPlan(){
        const section=$("studyPlanSection"),grid=$("studyPlanGrid");if(!section||!grid||!studentProfile?.onboarding_completed)return;
        const days=DAYS.filter(([key])=>(studentProfile.available_days||[]).includes(key));
        const subjects=studentProfile.selected_subjects||[];
        const hours=Number(studentProfile.study_hours_per_day)||1;
        grid.replaceChildren();
        days.forEach(([key,label],dayIndex)=>{
            const card=document.createElement("article");card.className="study-plan-day";
            const heading=document.createElement("h4");heading.textContent=label;card.append(heading);
            const count=Math.min(subjects.length,Math.max(1,Math.ceil(hours)));
            for(let i=0;i<count;i++){
                const subject=subjects[(dayIndex*count+i)%subjects.length];
                const row=document.createElement("div");row.className="study-plan-subject";
                const name=document.createElement("span");name.textContent=subject;
                const duration=document.createElement("span");duration.textContent=(hours/count).toLocaleString("ar-EG",{maximumFractionDigits:1})+" ساعة";
                row.append(name,duration);card.append(row);
            }
            grid.append(card);
        });
        updateElement("studyPlanSummary",`الصف ${studentProfile.grade} · ${subjects.length} مواد · ${hours.toLocaleString("ar-EG")} ساعة يوميًا في ${days.length} أيام أسبوعيًا`);
        section.hidden=false;
    }
    function subjectsFor(grade,track){
        return Number(grade)<=9?GENERAL_SUBJECTS:TRACK_SUBJECTS[track]||[];
    }
    function renderSubjectChoices(grade,track,selected=[]){
        const wrap=$("subjectOptions");if(!wrap)return;wrap.replaceChildren();
        const available=subjectsFor(grade,track);
        // Preparatory grades use the general curriculum. Preselect those subjects
        // so students are not blocked by an empty subject selection.
        const defaults=Number(grade)>=7&&Number(grade)<=9?available:[];
        const chosen=selected.length?selected:defaults;
        available.forEach((name,index)=>{
            const label=document.createElement("label");label.className="onboarding-option";
            const input=document.createElement("input");input.type="checkbox";input.name="studentSubject";input.value=name;input.checked=chosen.includes(name);
            const text=document.createElement("span");text.textContent=name;label.append(input,text);wrap.append(label);
        });
    }
    function openOnboarding(){
        const modal=$("studyOnboarding");if(!modal)return;
        modal.classList.add("open");document.body.style.overflow="hidden";
        const grade=$("studentGrade"),track=$("academicTrack");
        grade.value=studentProfile?.grade?String(studentProfile.grade):"";
        track.value=studentProfile?.academic_track||"";
        $("trackField").hidden=!(Number(grade.value)>=10);
        renderSubjectChoices(grade.value,track.value,studentProfile?.selected_subjects||[]);
        document.querySelectorAll('#dayOptions input').forEach(input=>input.checked=(studentProfile?.available_days||[]).includes(input.value));
        $("studyHours").value=studentProfile?.study_hours_per_day||2;
    }
    function closeOnboarding(){const modal=$("studyOnboarding");if(modal){modal.classList.remove("open");document.body.style.overflow="";}}
    function setupOnboarding(){
        $("studentGrade").addEventListener("change",()=>{
            const grade=Number($("studentGrade").value);
            $("trackField").hidden=grade<10;
            if(grade<10)$("academicTrack").value="";
            renderSubjectChoices(grade,$("academicTrack").value,[]);
        });
        $("academicTrack").addEventListener("change",()=>renderSubjectChoices($("studentGrade").value,$("academicTrack").value,[]));
        $("studyOnboardingForm").addEventListener("submit",async event=>{
            event.preventDefault();
            const grade=Number($("studentGrade").value),track=$("academicTrack").value;
            const selected=[...document.querySelectorAll('input[name="studentSubject"]:checked')].map(x=>x.value);
            const days=[...document.querySelectorAll("#dayOptions input:checked")].map(x=>x.value);
            const hours=Number($("studyHours").value),message=$("onboardingMessage"),button=$("saveStudyPlanButton");
            message.textContent="";
            if(![7,8,9,10,11,12].includes(grade)){message.textContent="اختر صفًا من الصف السابع إلى الصف الثاني عشر.";return;}
            if(grade>=10&&!track){message.textContent="اختر مسارك الدراسي.";return;}
            if(!selected.length){message.textContent="اختر مادة واحدة على الأقل.";return;}
            if(!days.length){message.textContent="اختر يومًا واحدًا على الأقل للمذاكرة.";return;}
            if(!Number.isFinite(hours)||hours<0.5||hours>12){message.textContent="اختر عدد ساعات من نصف ساعة إلى 12 ساعة.";return;}
            button.disabled=true;button.textContent="جارٍ حفظ خطتك...";
            try{
                const {data:{user},error:userError}=await SupabaseClient.auth.getUser();if(userError||!user)throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى.");
                const {data,error}=await SupabaseClient.from("profiles").update({
                    grade,academic_track:grade>=10?track:null,selected_subjects:selected,
                    available_days:days,study_hours_per_day:hours,onboarding_completed:true,
                    updated_at:new Date().toISOString()
                }).eq("id",user.id).select("id,grade,academic_track,selected_subjects,available_days,study_hours_per_day,onboarding_completed").single();
                if(error)throw error;
                studentProfile=data;closeOnboarding();await refresh();buildPlan();
            }catch(error){console.error("Study plan save failed:",error);message.textContent=error.message||"تعذر حفظ الخطة. حاول مرة أخرى.";}
            finally{button.disabled=false;button.textContent="حفظ وإنشاء الجدول";}
        });
        $("editStudyPlanButton")?.addEventListener("click",openOnboarding);
    }
    const PROFILE_CACHE_PREFIX="efham-student-profile:";
    function isOfflineFailure(error){
        if(!navigator.onLine)return true;
        return !!error&&(error.name==="AuthRetryableFetchError"||error.name==="TypeError"||/fetch|network|failed to/i.test(String(error.message||"")));
    }
    function readCachedProfile(userId){
        try{const raw=localStorage.getItem(PROFILE_CACHE_PREFIX+userId);return raw?JSON.parse(raw):null;}catch{return null;}
    }
    function writeCachedProfile(userId,profile){
        try{localStorage.setItem(PROFILE_CACHE_PREFIX+userId,JSON.stringify(profile));}catch{}
    }
    async function loadStudentProfile(){
        let data=null,error=null;
        try{({data,error}=await SupabaseClient.from("profiles").select("grade,academic_track,selected_subjects,available_days,study_hours_per_day,onboarding_completed").eq("id",currentUser.id).maybeSingle());}
        catch(caught){error=caught;}
        if(error){
            const cached=isOfflineFailure(error)?readCachedProfile(currentUser.id):null;
            if(!cached)throw error;
            data=cached;
        }else writeCachedProfile(currentUser.id,data);
        studentProfile=data;
        if(!studentProfile?.onboarding_completed||new URLSearchParams(location.search).get("setup")==="1")openOnboarding();
        else buildPlan();
    }
    // Each section loads independently so one offline failure does not blank the page
    async function refresh(){
        await Promise.all([loadStatistics(),loadSubjects(),loadActivity(),loadWarnings()].map(task=>
            task.catch(error=>console.warn("Dashboard section unavailable:",error?.message||error))));
    }
    async function init(){
        try{
            if(!window.Auth||!window.StudyHubDB||!window.SupabaseClient)throw new Error("تعذر تحميل مكونات المنصة.");
            await Auth.ready;currentUser=await Auth.getCurrentUser();if(!currentUser){location.href="./login";return;}
            await StudyHubDB.init();loadUser(currentUser);setupOnboarding();await loadStudentProfile();await refresh();
        }catch(error){console.error("Dashboard init failed:",error);updateElement("welcomeMessage","حدث خطأ أثناء تحميل لوحة التحكم: "+(error?.message||String(error)));}
    }
    return {init,refresh,getCurrentUser:()=>currentUser,openOnboarding};
})();
document.addEventListener("DOMContentLoaded",()=>Dashboard.init());
window.StudyHubDashboard=Dashboard;
