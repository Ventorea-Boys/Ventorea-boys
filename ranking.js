(() => {
    const $ = id => document.getElementById(id);
    const GRADE_NAMES = {
        7:"الصف الأول الإعدادي",8:"الصف الثاني الإعدادي",9:"الصف الثالث الإعدادي",
        10:"الصف الأول الثانوي",11:"الصف الثاني الثانوي",12:"الصف الثالث الثانوي"
    };
    let currentUser = null;
    let lastRankingRefreshAt = 0;
    let lastSectionRankingRefreshAt = 0;

    function makeAvatar(name,url){
        if(url){const image=document.createElement("img");image.className="ranking-avatar";image.src=url;image.alt="";image.referrerPolicy="no-referrer";image.onerror=()=>{const fallback=document.createElement("div");fallback.className="ranking-avatar";fallback.textContent=(name||"ط").trim().charAt(0);image.replaceWith(fallback);};return image;}
        const fallback=document.createElement("div");fallback.className="ranking-avatar";fallback.textContent=(name||"ط").trim().charAt(0).toUpperCase();return fallback;
    }

    function renderRows(rows,userId){
        const list=$("rankingList");list.replaceChildren();
        if(!rows.length){
            const empty=document.createElement("div");empty.className="ranking-empty";
            const title=document.createElement("strong");title.textContent="لا توجد نتائج لهذا الصف بعد";
            const description=document.createElement("span");description.textContent="سيظهر الطلاب هنا بعد اختيار صفهم وإكمال اختبار واحد على الأقل.";
            empty.append(title,description);list.append(empty);return;
        }
        rows.forEach((student,index)=>{
            const row=document.createElement("div");row.className="ranking-row"+(student.user_id===userId?" me":"");
            const position=document.createElement("div");position.className="ranking-position";position.textContent=String(index+1);
            const identity=document.createElement("div");identity.className="ranking-student";identity.append(makeAvatar(student.full_name,student.avatar_url));
            const nameWrap=document.createElement("div");nameWrap.style.minWidth="0";
            const name=document.createElement("div");name.className="ranking-name";name.textContent=student.full_name||"طالب";nameWrap.append(name);
            if(student.user_id===userId){const you=document.createElement("div");you.className="ranking-you";you.textContent="أنت";nameWrap.append(you);}
            identity.append(nameWrap);
            const average=document.createElement("div");average.className="ranking-value";average.textContent=Math.round(Number(student.average_percentage))+"%";
            const avgLabel=document.createElement("small");avgLabel.textContent="المتوسط";average.append(avgLabel);
            const level=document.createElement("div");level.className="ranking-value";level.textContent="المستوى "+String(student.level||1);
            const levelLabel=document.createElement("small");levelLabel.textContent=String(student.level_points||0)+" نقاط";level.append(levelLabel);
            const exams=document.createElement("div");exams.className="ranking-value";exams.textContent=String(student.exams_count);
            const examsLabel=document.createElement("small");examsLabel.textContent="اختبارات";exams.append(examsLabel);
            row.append(position,identity,level,average,exams);list.append(row);
        });
    }

    async function loadSectionRanking(){
        const root=$("sectionRankingList");
        if(!root)return;
        root.replaceChildren();
        const loading=document.createElement("div");loading.className="ranking-loading";loading.textContent="جارٍ تحميل ترتيب الأقسام...";root.append(loading);
        try{
            const response=await fetch("/api/section-ranking",{cache:"no-store"});
            if(!response.ok)throw new Error("Section ranking request failed");
            const payload=await response.json();
            const rows=Array.isArray(payload.rankings)?payload.rankings:[];
            root.replaceChildren();
            if(!rows.length){
                const empty=document.createElement("div");empty.className="ranking-empty";
                const title=document.createElement("strong");title.textContent="لا توجد بيانات كافية حتى الآن";
                const description=document.createElement("span");description.textContent="سيظهر ترتيب الأقسام بعد تسجيل نشاط دراسي من الطلاب.";
                empty.append(title,description);root.append(empty);
            }else{
                rows.forEach((section,index)=>{
                    const row=document.createElement("div");row.className="section-ranking-row";
                    const position=document.createElement("div");position.className="ranking-position";position.textContent=String(index+1);
                    const title=document.createElement("strong");title.textContent=section.section_title||section.section_key;
                    const students=document.createElement("div");students.className="section-ranking-count";students.textContent=String(section.student_count||0);
                    const studentsLabel=document.createElement("small");studentsLabel.textContent="طلاب";students.append(studentsLabel);
                    const usage=document.createElement("div");usage.className="section-ranking-count";usage.textContent=String(section.usage_count||0);
                    const usageLabel=document.createElement("small");usageLabel.textContent="نشاط";usage.append(usageLabel);
                    row.append(position,title,students,usage);root.append(row);
                });
            }
            const updated=$("sectionRankingUpdated");
            if(updated)updated.textContent=payload.updatedAt?"آخر تحديث: "+new Date(payload.updatedAt).toLocaleString("ar-EG"):"لم يُحدّث بعد";
            lastSectionRankingRefreshAt=Date.now();
        }catch(error){
            console.error("Section ranking load failed:",error);
            root.replaceChildren();
            const empty=document.createElement("div");empty.className="ranking-empty";
            const title=document.createElement("strong");title.textContent="تعذر تحميل ترتيب الأقسام";
            const description=document.createElement("span");description.textContent="تحقق من اتصالك ثم حاول مرة أخرى.";
            empty.append(title,description);root.append(empty);
            lastSectionRankingRefreshAt=Date.now();
        }
    }

    async function loadGradeRanking(grade){
        const list=$("rankingList");list.innerHTML='<div class="ranking-loading">جارٍ تحميل تصنيف الصف...</div>';
        $("rankingGradeTitle").textContent="تصنيف "+GRADE_NAMES[grade];
        try{
            const {data,error}=await SupabaseClient.from("student_rankings")
                .select("user_id,full_name,avatar_url,grade,exams_count,average_percentage,best_percentage,level,level_points")
                .eq("grade",Number(grade))
                .order("level",{ascending:false})
                .order("level_points",{ascending:false})
                .order("average_percentage",{ascending:false})
                .limit(100);
            if(error)throw error;
            const rows=data||[];
            $("rankingStudents").textContent=String(rows.length);
            $("rankingExams").textContent=String(rows.reduce((sum,row)=>sum+Number(row.exams_count||0),0));
            const average=rows.length?Math.round(rows.reduce((sum,row)=>sum+Number(row.average_percentage||0),0)/rows.length):0;
            $("rankingAverage").textContent=rows.length?average+"%":"—";
            renderRows(rows,currentUser?.id||null);
            lastRankingRefreshAt = Date.now();
        }catch(error){
            console.error("Grade ranking load failed:",error);list.replaceChildren();
            const empty=document.createElement("div");empty.className="ranking-empty";
            const title=document.createElement("strong");title.textContent="تعذر تحميل التصنيف";
            const description=document.createElement("span");description.textContent="تحقق من اتصالك بالإنترنت ثم أعد تحميل الصفحة.";
            empty.append(title,description);list.append(empty);
            lastRankingRefreshAt = Date.now();
        }
    }

    async function init(){
        try{
            try{await Auth.ready;currentUser=await Auth.getCurrentUser();}catch(_){}
            const avatar=$("rankingUserAvatar"),logout=$("logoutButton");
            if(logout&&currentUser)logout.hidden=false;
            if(avatar&&currentUser){avatar.hidden=false;if(currentUser.avatarUrl){const image=document.createElement("img");image.src=currentUser.avatarUrl;image.alt="";image.style.cssText="width:100%;height:100%;object-fit:cover;border-radius:50%";avatar.append(image);}else avatar.textContent=(currentUser.name||"ط").trim().charAt(0).toUpperCase();}
            const select=$("rankingGradeSelect");
            if(currentUser){
                const {data:profile,error}=await SupabaseClient.from("profiles").select("grade").eq("id",currentUser.id).maybeSingle();
                if(error)throw error;
                if(profile?.grade&&GRADE_NAMES[profile.grade])select.value=String(profile.grade);
            }
            select.addEventListener("change",()=>loadGradeRanking(select.value));
            await Promise.all([loadGradeRanking(select.value),loadSectionRanking()]);
            const refreshIfDue = () => {
                if (!document.hidden && Date.now() - lastRankingRefreshAt >= 60 * 60 * 1000) {
                    void loadGradeRanking(select.value);
                }
                if (!document.hidden && Date.now() - lastSectionRankingRefreshAt >= 60 * 60 * 1000) {
                    void loadSectionRanking();
                }
            };
            window.setInterval(refreshIfDue, 60 * 60 * 1000);
            document.addEventListener("visibilitychange", refreshIfDue);
        }catch(error){
            console.error("Ranking initialization failed:",error);
            const list=$("rankingList");list.replaceChildren();
            const empty=document.createElement("div");empty.className="ranking-empty";
            const title=document.createElement("strong");title.textContent="تعذر تحميل التصنيف";
            const description=document.createElement("span");description.textContent="تحقق من اتصالك بالإنترنت ثم أعد تحميل الصفحة.";
            empty.append(title,description);list.append(empty);
        }
    }
    document.addEventListener("DOMContentLoaded",init);
})();
