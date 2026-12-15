(() => {
"use strict";
const $=id=>document.getElementById(id);
const client=window.SupabaseClient;
let user=null,folders=[],summaries=[],activeFolder="all";
const say=(message,error=false)=>{ $("summariesMessage").textContent=message; $("summariesMessage").classList.toggle("error",error); };
const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function printSummary(title,body){
 const popup=window.open("","_blank","width=900,height=700");
 if(!popup){say("اسمح بفتح النافذة لطباعة الملخص كملف PDF.",true);return;}
 popup.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>'+escapeHtml(title)+'</title><style>body{font-family:Arial,sans-serif;direction:rtl;padding:36px;color:#182033;line-height:2}h1{font-size:24px;border-bottom:2px solid #3478f6;padding-bottom:12px}pre{font-family:Arial,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:2}footer{margin-top:35px;color:#64748b;font-size:12px}@media print{body{padding:0}}</style></head><body><h1>'+escapeHtml(title)+'</h1><pre>'+escapeHtml(body)+'</pre><footer>إفهم · ملخص تم إنشاؤه بالذكاء الاصطناعي</footer><script>window.onload=()=>{window.print()}<\/script></body></html>');
 popup.document.close();
}
async function load(){
 const [folderResult,summaryResult]=await Promise.all([
  client.from("study_summary_folders").select("id,name,created_at").order("created_at",{ascending:false}),
  client.from("study_summaries").select("id,title,summary_text,language,folder_id,document_id,created_at").order("created_at",{ascending:false})
 ]);
 if(folderResult.error)throw folderResult.error;
 if(summaryResult.error)throw summaryResult.error;
 folders=folderResult.data||[];summaries=summaryResult.data||[];
 renderFolders();renderSummaries();
}
function renderFolders(){
 const root=$("folderChips");root.replaceChildren();
 const all=document.createElement("button");all.type="button";all.textContent="كل الملخصات";all.dataset.folder="all";all.className=activeFolder==="all"?"active":"";root.append(all);
 folders.forEach(folder=>{const b=document.createElement("button");b.type="button";b.textContent=folder.name;b.dataset.folder=folder.id;b.className=activeFolder===folder.id?"active":"";root.append(b);});
 root.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{activeFolder=b.dataset.folder;renderFolders();renderSummaries();}));
}
function renderSummaries(){
 const root=$("summariesList");root.replaceChildren();
 const rows=summaries.filter(s=>activeFolder==="all"||s.folder_id===activeFolder);
 $("summaryCount").textContent=rows.length+" ملخص";
 if(!rows.length){const p=document.createElement("p");p.className="summary-muted";p.textContent="لا توجد ملخصات هنا بعد. افتح المواد الدراسية وأنشئ ملخصًا ثم احفظه.";root.append(p);return;}
 rows.forEach(summary=>{
  const card=document.createElement("article");card.className="saved-summary";
  const head=document.createElement("div");head.className="saved-summary-head";
  const title=document.createElement("h4");title.textContent=summary.title;
  const date=document.createElement("small");date.textContent=new Date(summary.created_at).toLocaleDateString("ar-EG");
  head.append(title,date);
  const folder=document.createElement("select");folder.className="summary-folder-select";folder.setAttribute("aria-label","مجلد الملخص");
  const none=document.createElement("option");none.value="";none.textContent="بدون مجلد";folder.append(none);
  folders.forEach(f=>{const o=document.createElement("option");o.value=f.id;o.textContent=f.name;folder.append(o);});
  folder.value=summary.folder_id||"";
  folder.addEventListener("change",async()=>{const {error}=await client.from("study_summaries").update({folder_id:folder.value||null}).eq("id",summary.id).eq("user_id",user.id);if(error){say(error.message,true);return;}summary.folder_id=folder.value||null;say("تم نقل الملخص إلى المجلد.");if(activeFolder!=="all"&&activeFolder!==summary.folder_id)renderSummaries();});
  const content=document.createElement("p");content.className="saved-summary-content";content.textContent=summary.summary_text;
  const actions=document.createElement("div");actions.className="summary-actions";
  const pdf=document.createElement("button");pdf.type="button";pdf.textContent="طباعة / حفظ PDF";pdf.addEventListener("click",()=>printSummary(summary.title,summary.summary_text));
  const remove=document.createElement("button");remove.type="button";remove.className="danger";remove.textContent="حذف";remove.addEventListener("click",async()=>{if(!confirm("هل تريد حذف هذا الملخص؟"))return;const {error}=await client.from("study_summaries").delete().eq("id",summary.id).eq("user_id",user.id);if(error){say(error.message,true);return;}summaries=summaries.filter(s=>s.id!==summary.id);renderSummaries();say("تم حذف الملخص.");});
  actions.append(pdf,remove);card.append(head,folder,content,actions);root.append(card);
 });
}
$("folderForm").addEventListener("submit",async event=>{
 event.preventDefault();const name=$("folderName").value.trim();if(!name)return;
 const {data,error}=await client.from("study_summary_folders").insert({user_id:user.id,name}).select("id,name,created_at").single();
 if(error){say(error.message,true);return;}folders.unshift(data);$("folderName").value="";renderFolders();say("تم إنشاء المجلد.");
});
document.addEventListener("DOMContentLoaded",async()=>{
 try{await Auth.ready;user=await Auth.getCurrentUser();if(!user){location.href="./login";return;}$("userAvatar").textContent=(user.name||"ط").charAt(0);await load();}
 catch(error){say(error.message||"تعذر تحميل ملخصاتك.",true);}
 $("logoutButton").addEventListener("click",()=>Auth.logout());
 $("menuButton").addEventListener("click",()=>{$("sidebar").classList.toggle("open");});
});
})();