(() => {
"use strict";
const ADMIN_EMAILS=["yoyo.mohammed.zakarea@gmail.com","alielbar615@gmail.com"], $=id=>document.getElementById(id), client=window.SupabaseClient;
const labels={"session_started":"تسجيل دخول","session_ended":"تسجيل خروج","auth_failed":"محاولة دخول فاشلة","account_created":"أنشأ حسابًا","profile_updated":"عدّل الملف الشخصي","document_uploaded":"رفع ملف PDF","document_upload_failed":"فشل رفع PDF","document_renamed":"غيّر اسم ملف PDF","document_replaced":"استبدل ملف PDF","document_replace_failed":"فشل استبدال PDF","document_deleted":"حذف ملف PDF","document_delete_failed":"فشل حذف PDF","summary_requested":"طلب ملخصًا","summary_started":"بدأ إنشاء ملخص","summary_completed":"اكتمل الملخص","summary_failed":"فشل الملخص","question_asked":"سأل الذكاء الاصطناعي","pdf_extraction_started":"بدأ استخراج PDF","pdf_extraction_completed":"اكتمل استخراج PDF","pdf_extraction_failed":"فشل استخراج PDF","system_error":"خطأ في النظام","summary_saved":"حفظ ملخصًا","summary_deleted":"حذف ملخصًا","folder_created":"أنشأ مجلدًا","quiz_generated":"أنشأ اختبارًا","quiz_submitted":"أكمل اختبارًا","quiz_abandoned":"ترك اختبارًا","lesson_completed":"أكمل درسًا"}, words={"loading":"جارٍ تحميل المستخدمين والسجلات...","loaded":"تم تحميل المستخدمين والسجلات.","refresh":"تعذر تحديث بيانات الإدارة.","noUsers":"لا يوجد مستخدمون يطابقون البحث.","noActions":"لا توجد إجراءات تطابق البحث.","noActivity":"لا يوجد نشاط مسجل","users":"مستخدم","actions":"إجراء ضمن أحدث 500 سجل","units":["بايت","ك.ب","م.ب","ج.ب","ت.ب"],"student":"طالب","action":"إجراء","allUsers":"كل المستخدمين","allActions":"كل الإجراءات","permission":"ليس لديك صلاحية لعرض صفحة الإدارة.","loadError":"تعذر تحميل صفحة الإدارة. "}, locale="ar-EG";
Object.assign(labels,{"moderation_warn":"تحذير","moderation_temp_ban":"حظر مؤقت","moderation_permanent_ban":"حظر دائم","moderation_unban":"إلغاء الحظر","moderation_deactivate":"تعطيل حساب","moderation_reactivate":"إعادة تفعيل","moderation_delete":"حذف حساب"});
let users=[],logs=[];
function setStatus(message,error=false){$("adminStatus").textContent=message;$("adminStatus").classList.toggle("error",error);}
function userMap(){return new Map(users.map(user=>[user.id,user]));}
function formatDate(value){if(!value)return "—";const d=new Date(value);return Number.isNaN(d.getTime())?"—":d.toLocaleString(locale);}
function formatBytes(value){let n=Math.max(0,Number(value)||0),i=0;while(n>=1024&&i<words.units.length-1){n/=1024;i++;}return new Intl.NumberFormat(locale,{maximumFractionDigits:i?1:0}).format(n)+" "+words.units[i];}
function cell(row,text,cls=""){const td=document.createElement("td");td.textContent=text||"—";if(cls)td.className=cls;row.append(td);return td;}
function renderDirectory(){
 const root=$("directoryRows");root.replaceChildren();const term=$("searchFilter").value.trim().toLocaleLowerCase();
 const rows=users.filter(u=>!term||[u.full_name,u.email,u.phone,u.id].some(v=>String(v||"").toLocaleLowerCase().includes(term)));
 $("directoryCount").textContent=rows.length+" "+words.users;
 if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=7;td.className="admin-empty";td.textContent=words.noUsers;tr.append(td);root.append(tr);return;}
 const latest=new Map(),counts=new Map();logs.forEach(log=>{if(!log.user_id)return;counts.set(log.user_id,(counts.get(log.user_id)||0)+1);if(!latest.has(log.user_id))latest.set(log.user_id,log);});
 rows.forEach(user=>{const tr=document.createElement("tr"),name=cell(tr,user.full_name||words.student),id=document.createElement("small");id.className="admin-user-id";id.textContent=String(user.id||"").slice(0,8);name.append(id);cell(tr,user.email||"—","admin-contact");cell(tr,user.phone||"—","admin-contact");cell(tr,formatBytes(user.storage_used_bytes));cell(tr,formatDate(user.created_at));const log=latest.get(user.id),activity=cell(tr,"","admin-activity-summary");activity.textContent="";if(log){const label=document.createElement("span");label.textContent=(labels[log.event_type]||words.action)+" · "+formatDate(log.created_at);activity.append(label);const count=document.createElement("small");count.className="admin-secondary";count.textContent=(counts.get(user.id)||0)+" "+words.actions;activity.append(count);}else activity.textContent=words.noActivity;
 const actionCell=document.createElement("td"),manage=document.createElement("button");manage.type="button";manage.className="admin-manage-button";manage.textContent="إدارة";manage.addEventListener("click",()=>manageUser(user));actionCell.append(manage);tr.append(actionCell);root.append(tr);});
}
async function manageUser(user){
 const choice=window.prompt("اختر إجراءً: 1 تحذير، 2 حظر مؤقت، 3 حظر دائم، 4 إلغاء الحظر، 5 تعطيل الحساب، 6 إعادة التفعيل، 7 حذف نهائي");if(choice===null)return;
 const actions={"1":"warn","2":"temp_ban","3":"permanent_ban","4":"unban","5":"deactivate","6":"reactivate","7":"delete"};
 const action=actions[String(choice).trim()];if(!action){window.alert("اختيار غير صالح.");return;}
 let reason="",message="",days,confirmation;
 if(action!=="unban"&&action!=="delete"){reason=window.prompt("اكتب سبب الإجراء:")||"";if(!reason.trim())return;}
 if(action==="warn"){message=window.prompt("اكتب نص التحذير:",reason)||"";if(!message.trim())return;}
 if(action==="temp_ban"){days=Number(window.prompt("مدة الحظر بالأيام: 1 أو 3 أو 7 أو 14 أو 30 أو 90","7"));if(![1,3,7,14,30,90].includes(days)){window.alert("اختيار غير صالح.");return;}}
 if(action==="delete"){confirmation=window.prompt("اكتب DELETE لتأكيد الحذف النهائي:");if(confirmation!=="DELETE")return;reason=window.prompt("اكتب سبب الإجراء:")||"";}
 if(!window.confirm("هل تريد تنفيذ هذا الإجراء؟"))return;
 setStatus("جارٍ تنفيذ الإجراء...");
 try{const {data,error}=await client.functions.invoke("admin-user-action",{body:{action,user_id:user.id,reason,message,days,confirmation}});
 if(error)throw error; if(!data?.success)throw new Error(data?.error||"Request failed");
 window.alert("تم تنفيذ الإجراء.");await loadData();
 }catch(error){window.alert("تعذر تنفيذ الإجراء: "+(error?.message||String(error)));setStatus(error?.message||"تعذر تنفيذ الإجراء: ",true);}
}
function detail(log){const a=[];if(log.reason)a.push(log.reason);if(log.metadata?.message)a.push(log.metadata.message);if(log.metadata?.days)a.push(String(log.metadata.days)+" يوم");if(log.attempted_email)a.push("البريد: "+log.attempted_email);if(Number.isFinite(log.file_size_bytes))a.push("الحجم "+(log.file_size_bytes/1048576).toFixed(1)+" ميجابايت");if(Number.isFinite(log.question_count))a.push(log.question_count+" سؤال");if(Number.isFinite(log.score_percentage))a.push("النتيجة "+log.score_percentage+"٪");return a.join(" · ")||"—";}
function render(){
 const chosenUser=$("userFilter").value,chosenEvent=$("eventFilter").value,term=$("searchFilter").value.trim().toLocaleLowerCase(),map=userMap();
 const rows=logs.filter(log=>{const u=map.get(log.user_id),name=u?.full_name||words.student,id=String(log.user_id||"");return(!chosenUser||log.user_id===chosenUser)&&(!chosenEvent||log.event_type===chosenEvent)&&(!term||name.toLocaleLowerCase().includes(term)||String(u?.email||"").toLowerCase().includes(term)||String(u?.phone||"").toLowerCase().includes(term)||id.toLowerCase().includes(term));});
 const root=$("activityRows");root.replaceChildren();
 if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.className="admin-empty";td.textContent=words.noActions;tr.append(td);root.append(tr);renderDirectory();return;}
 rows.forEach(log=>{const tr=document.createElement("tr"),action=document.createElement("td"),badge=document.createElement("span");badge.className="admin-event";badge.textContent=labels[log.event_type]||words.action;action.append(badge);const who=document.createElement("td"),name=document.createElement("span"),id=document.createElement("small");name.className="admin-user-name";name.textContent=map.get(log.user_id)?.full_name||words.student;id.className="admin-user-id";id.textContent=String(log.user_id||"—").slice(0,8);who.append(name,id);const details=document.createElement("td");details.textContent=detail(log);const time=document.createElement("td");time.textContent=formatDate(log.created_at);tr.append(action,who,details,time);root.append(tr);});renderDirectory();
}
function stats(){const today=new Date().toLocaleDateString("en-CA");$("userCount").textContent=String(users.length);$("logCount").textContent=String(logs.length);$("todayCount").textContent=String(logs.filter(x=>new Date(x.created_at).toLocaleDateString("en-CA")===today).length);}
async function loadData(){setStatus(words.loading);const [dir,activity,moderation]=await Promise.all([client.functions.invoke("admin-user-directory"),client.from("admin_activity_logs").select("id,user_id,event_type,file_size_bytes,question_count,score_percentage,attempted_email,created_at").order("created_at",{ascending:false}).limit(500),client.functions.invoke("admin-user-action",{body:{action:"history"}})]);if(dir.error)throw dir.error;if(activity.error)throw activity.error;if(moderation.error)throw moderation.error;users=Array.isArray(dir.data?.users)?dir.data.users:[];logs=[...(activity.data||[]),...(moderation.data?.logs||[]).map(x=>({id:"mod-"+x.id,user_id:x.target_user_id,event_type:"moderation_"+x.action,reason:x.reason,metadata:x.metadata,created_at:x.created_at}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,500);
 const uf=$("userFilter"),ef=$("eventFilter");uf.replaceChildren();const au=document.createElement("option");au.value="";au.textContent=words.allUsers;uf.append(au);users.forEach(u=>{const o=document.createElement("option");o.value=u.id;o.textContent=(u.full_name||words.student)+" · "+String(u.id||"").slice(0,8);uf.append(o);});ef.replaceChildren();const ae=document.createElement("option");ae.value="";ae.textContent=words.allActions;ef.append(ae);Object.entries(labels).forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;ef.append(o);});stats();render();setStatus(words.loaded);}
async function runNvidiaModelTest(){
 const button=$("runNvidiaModelTest"),root=$("nvidiaModelTestResults");
 if(!button||!root)return;
 button.disabled=true;button.textContent="جارٍ اختبار النماذج...";
 root.hidden=false;root.textContent="قد يستغرق الاختبار بضع دقائق. لا تغلق الصفحة.";
 try{
  const {data:sessionData,error:sessionError}=await client.auth.getSession();
  if(sessionError)throw sessionError;
  const token=sessionData.session?.access_token;
  if(!token)throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى.");
  const response=await fetch("/api/nvidia-model-diagnostics",{method:"POST",headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(payload.error||("HTTP "+response.status));
  root.replaceChildren();
  const summary=document.createElement("p");
  const passed=payload.results.filter(x=>x.ok).length;
  summary.textContent="نجح "+passed+" من "+payload.results.length+" نماذج. زمن الاختبار لكل نموذج موضح أدناه.";
  root.append(summary);
  payload.results.forEach(result=>{
   const item=document.createElement("div");
   item.style.cssText="padding:12px 0;border-top:1px solid rgba(148,163,184,.22)";
   const title=document.createElement("strong");
   title.textContent=(result.ok?"✓ ":"✕ ")+result.model+" · "+(result.elapsedMs/1000).toFixed(1)+" ثانية"+(result.status?" · HTTP "+result.status:"");
   item.append(title);
   const detail=document.createElement("p");
   detail.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0";
   detail.textContent=result.ok?(result.output||"وصل رد فارغ"):(result.error||"فشل غير معروف");
   item.append(detail);
   if(result.deprecated){const note=document.createElement("small");note.textContent="هذا النموذج معلن كمتوقف في كتالوج NVIDIA.";item.append(note);}
   root.append(item);
  });
 }catch(error){root.hidden=false;root.textContent="تعذر إكمال الاختبار: "+(error?.message||String(error));}
 finally{button.disabled=false;button.textContent="اختبار النماذج الآن";}
}
async function init(){try{await window.Auth.ready;const user=await window.Auth.getCurrentUser();if(!user){location.href="./login";return;}if(!ADMIN_EMAILS.includes((user.email||"").trim().toLowerCase())){$("adminGate").textContent=words.permission;return;}$("adminGate").hidden=true;$("adminContent").hidden=false;await loadData();}catch(e){$("adminGate").textContent=words.loadError+(e?.message||"");$("adminGate").hidden=false;}}
$("userFilter").addEventListener("change",render);$("eventFilter").addEventListener("change",render);$("searchFilter").addEventListener("input",render);$("refreshButton").addEventListener("click",()=>loadData().catch(e=>setStatus(e.message||words.refresh,true)));$("runNvidiaModelTest").addEventListener("click",runNvidiaModelTest);$("logoutButton").addEventListener("click",()=>window.Auth.logout());$("menuButton").addEventListener("click",()=>{$("sidebar").classList.toggle("open");});init();
})();