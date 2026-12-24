(() => {
"use strict";
const ADMIN_EMAIL="yoyo.mohammed.zakarea@gmail.com";
const $=id=>document.getElementById(id);
const client=window.SupabaseClient;
const labels={
 session_started:"تسجيل دخول", session_ended:"تسجيل خروج", auth_failed:"محاولة دخول فاشلة",
 account_created:"أنشأ حسابًا",
 profile_updated:"عدّل الملف الشخصي",
 document_uploaded:"رفع ملف PDF", document_upload_failed:"فشل رفع PDF",
 document_renamed:"غيّر اسم ملف PDF",
 document_replaced:"استبدل ملف PDF", document_replace_failed:"فشل استبدال PDF",
 document_deleted:"حذف ملف PDF", document_delete_failed:"فشل حذف PDF",
 summary_requested:"طلب ملخصًا", summary_started:"بدأ إنشاء ملخص", summary_completed:"اكتمل الملخص", summary_failed:"فشل الملخص",
 question_asked:"سأل الذكاء الاصطناعي", pdf_extraction_started:"بدأ استخراج PDF", pdf_extraction_completed:"اكتمل استخراج PDF", pdf_extraction_failed:"فشل استخراج PDF", system_error:"خطأ في النظام",
 summary_saved:"حفظ ملخصًا",
 summary_deleted:"حذف ملخصًا",
 folder_created:"أنشأ مجلد ملخصات",
 quiz_generated:"أنشأ اختبارًا",
 quiz_submitted:"أكمل اختبارًا",
 quiz_abandoned:"ترك اختبارًا",
 lesson_completed:"أكمل درسًا"
};
let profiles=[],logs=[];
function setStatus(message,error=false){$("adminStatus").textContent=message;$("adminStatus").classList.toggle("error",error);}
function userMap(){return new Map(profiles.map(profile=>[profile.id,profile]));}
function describe(log){
 const parts=[];
 if(log.attempted_email)parts.push("البريد: "+log.attempted_email);
 if(Number.isFinite(log.file_size_bytes))parts.push("الحجم "+(log.file_size_bytes/1048576).toFixed(1)+" ميجابايت");
 if(Number.isFinite(log.question_count))parts.push(log.question_count+" سؤال");
 if(Number.isFinite(log.score_percentage))parts.push("النتيجة "+log.score_percentage+"٪");
 return parts.join(" · ")||"—";
}
function render(){
 const selectedUser=$("userFilter").value,selectedEvent=$("eventFilter").value,term=$("searchFilter").value.trim().toLocaleLowerCase();
 const byId=userMap();
 const rows=logs.filter(log=>{
  const profile=byId.get(log.user_id),name=profile?.full_name||"طالب";
  return (!selectedUser||log.user_id===selectedUser)&&(!selectedEvent||log.event_type===selectedEvent)&&(!term||name.toLocaleLowerCase().includes(term)||log.user_id.toLowerCase().includes(term));
 });
 const root=$("activityRows");root.replaceChildren();
 if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.className="admin-empty";td.textContent="لا توجد إجراءات تطابق البحث.";tr.append(td);root.append(tr);return;}
 rows.forEach(log=>{
  const tr=document.createElement("tr");
  const action=document.createElement("td"),badge=document.createElement("span");badge.className="admin-event";badge.textContent=labels[log.event_type]||"إجراء";action.append(badge);
  const userCell=document.createElement("td"),name=document.createElement("span"),id=document.createElement("small");name.className="admin-user-name";name.textContent=byId.get(log.user_id)?.full_name||(log.event_type==="auth_failed"?"محاولة دخول غير مسجلة":"طالب");id.className="admin-user-id";id.textContent=log.user_id?log.user_id.slice(0,8):"—";userCell.append(name,id);
  const detail=document.createElement("td");detail.textContent=describe(log);
  const dateCell=document.createElement("td"),date=document.createElement("span");date.className="admin-time";date.textContent=new Date(log.created_at).toLocaleString("ar-EG");dateCell.append(date);
  tr.append(action,userCell,detail,dateCell);root.append(tr);
 });
}
function updateStats(){
 const today=new Date().toLocaleDateString("en-CA");
 $("userCount").textContent=String(profiles.length);
 $("logCount").textContent=String(logs.length);
 $("todayCount").textContent=String(logs.filter(row=>new Date(row.created_at).toLocaleDateString("en-CA")===today).length);
}
async function loadData(){
 setStatus("جارٍ تحميل السجلات...");
 const [profileResult,logResult]=await Promise.all([
  client.from("profiles").select("id,full_name,created_at").order("created_at",{ascending:false}).limit(500),
  client.from("admin_activity_logs").select("id,user_id,event_type,file_size_bytes,question_count,score_percentage,attempted_email,created_at").order("created_at",{ascending:false}).limit(500)
 ]);
 if(profileResult.error)throw profileResult.error;
 if(logResult.error)throw logResult.error;
 profiles=profileResult.data||[];logs=logResult.data||[];
 const userFilter=$("userFilter"),eventFilter=$("eventFilter");
 userFilter.replaceChildren();const allUsers=document.createElement("option");allUsers.value="";allUsers.textContent="كل المستخدمين";userFilter.append(allUsers);
 profiles.forEach(profile=>{const option=document.createElement("option");option.value=profile.id;option.textContent=(profile.full_name||"طالب")+" · "+profile.id.slice(0,8);userFilter.append(option);});
 eventFilter.replaceChildren();const allEvents=document.createElement("option");allEvents.value="";allEvents.textContent="كل الإجراءات";eventFilter.append(allEvents);
 Object.entries(labels).forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;eventFilter.append(option);});
 updateStats();render();setStatus("تم تحميل السجل.");
}
async function initialize(){
 try{
  await window.Auth.ready;
  const user=await window.Auth.getCurrentUser();
  if(!user){location.href="./login";return;}
  if((user.email||"").trim().toLowerCase()!==ADMIN_EMAIL){$("adminGate").textContent="ليس لديك صلاحية لعرض صفحة الإدارة.";return;}
  $("adminGate").hidden=true;$("adminContent").hidden=false;
  await loadData();
 }catch(error){$("adminGate").textContent="تعذر تحميل صفحة الإدارة. "+(error?.message||"");$("adminGate").hidden=false;}
}
$("userFilter").addEventListener("change",render);
$("eventFilter").addEventListener("change",render);
$("searchFilter").addEventListener("input",render);
$("refreshButton").addEventListener("click",()=>loadData().catch(error=>setStatus(error.message||"تعذر تحديث السجل.",true)));
$("logoutButton").addEventListener("click",()=>window.Auth.logout());
$("menuButton").addEventListener("click",()=>{$("sidebar").classList.toggle("open");});
initialize();
})();
