(() => {
    const $ = id => document.getElementById(id);
    const GRADE_NAMES = {
        7:"الصف الأول الإعدادي",8:"الصف الثاني الإعدادي",9:"الصف الثالث الإعدادي",
        10:"الصف الأول الثانوي",11:"الصف الثاني الثانوي",12:"الصف الثالث الثانوي"
    };
    let currentUser = null;
    let lastRankingRefreshAt = 0;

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
            await loadGradeRanking(select.value);
            const refreshIfDue = () => {
                if (!document.hidden && Date.now() - lastRankingRefreshAt >= 60 * 60 * 1000) {
                    void loadGradeRanking(select.value);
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
