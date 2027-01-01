(() => {
"use strict";
const $=id=>document.getElementById(id);
const client=window.SupabaseClient;
const PROJECT_ID="vxvedvozfyjgyvwutjdr";
const BUCKET="study-pdfs";
let user=null, selectedDocument=null, selectedLocalFile=null, busy=false, latestSummary="", latestSummaryTitle="ملخص إفهم", summaryFolders=[], savedSummaries=[], activeSavedFolder="all", selectedLessonImages=[];
const say=(message,error=false)=>{ $("learningMessage").textContent=message; $("learningMessage").style.color=error?"#ff9a9a":""; };
function setBusy(value){busy=value;["summaryButton","askButton","generateExamButton","photoSummaryButton","generateQuestionsButton"].forEach(id=>{if($(id))$(id).disabled=value;});document.querySelectorAll(".document-actions button").forEach(button=>button.disabled=value);}
async function walletApi(path,options={}){if(!window.EfhamWallet?.api)throw new Error("خدمة المحفظة غير متاحة. حدّث الصفحة.");return window.EfhamWallet.api(path,options);}
function showPdfCost(text,isError=false){const box=$("pdfCostInfo");if(!box)return;box.textContent=text;box.style.color=isError?"#ff9a9a":"";}
// Dynamic PDF pricing: the server analyses the stored file and returns the
// exact credit cost. The student confirms before any credit is deducted.
const PDF_FEATURE_KEYS={ask:"ai_tutor",summary:"pdf_summaries",exam:"ai_exams",questions:"question_generator"};
async function ensurePdfProcessingPaid(mode){
 if(!selectedDocument) return;
 const featureKey=PDF_FEATURE_KEYS[mode]||"pdf_summaries";
 const quote=await walletApi("quote-pdf",{method:"POST",body:{document_id:selectedDocument.id}});
 const featurePrice=Number(quote.prices?.[featureKey]?.credits||0);
 const featureLabel=quote.prices?.[featureKey]?.label_ar||{ai_tutor:"المساعد الذكي",pdf_summaries:"ملخص PDF",ai_exams:"الاختبار الذكي",question_generator:"مولّد الأسئلة"}[featureKey]||"الميزة";
 const pdfCost=Number(quote.quote?.credits||0);
 const total=pdfCost+featurePrice;
 const breakdown=(quote.quote?.breakdown||[]).map(part=>part.label+" "+part.credits).join("، ");
 if(quote.already_paid){
  showPdfCost("تمت تغطية تكلفة معالجة هذا الملف مسبقًا ("+pdfCost+" رصيد). تكلفة "+featureLabel+": "+featurePrice+" رصيد.");
  return;
 }
 const confirmed=window.confirm(
  "تكلفة معالجة ملف PDF: "+pdfCost+" رصيد\n"+
  "تكلفة "+featureLabel+": "+featurePrice+" رصيد\n"+
  "الإجمالي: "+total+" رصيد\n"+
  "تفاصيل التسعير: "+(breakdown||"حسب حجم الملف وعدد صفحاته")+"\n\n"+
  "هل تريد الاستمرار؟ سيتم خصم الرصيد من محفظتك."
 );
 if(!confirmed){showPdfCost("تم إلغاء العملية قبل خصم أي رصيد.",true);throw new Error("تم إلغاء العملية قبل خصم الرصيد.");}
 const result=await walletApi("confirm-pdf-quote",{method:"POST",body:{quote_id:quote.quote.id}});
 showPdfCost("تم خصم "+pdfCost+" رصيد لمعالجة الملف"+(result.debited?"":" (كان مدفوعًا مسبقًا)")+". تكلفة "+featureLabel+": "+featurePrice+" رصيد.");
}
function newOperationId(){try{return crypto.randomUUID();}catch{return "op-"+Date.now()+"-"+Math.random().toString(16).slice(2,10);}}
async function loadDocuments(){
 const {data,error}=await client.from("study_documents").select("id,title,file_size,status,created_at,storage_path").order("created_at",{ascending:false});
 if(error)throw error;
 const list=$("documentsList");list.replaceChildren();
 if(!data?.length){const p=document.createElement("p");p.className="learning-muted";p.textContent="لم ترفع أي محاضرات بعد.";list.append(p);return;}
 data.forEach(doc=>{
  const card=document.createElement("article");card.className="learning-doc document-card";
  const title=document.createElement("strong");title.textContent=doc.title;
  const meta=document.createElement("p");meta.className="learning-muted";meta.textContent=(doc.file_size/1048576).toFixed(1)+" ميجابايت · "+doc.status;
  const choose=document.createElement("button");choose.className="learning-button";choose.type="button";choose.textContent=selectedDocument?.id===doc.id?"المحاضرة المحددة":"اختيار المحاضرة";
  choose.addEventListener("click",()=>{selectedDocument=doc;selectedLocalFile=null;latestSummary="";$("summarySavePanel").hidden=true;loadDocuments();say("تم اختيار المحاضرة: "+doc.title);});
  const actions=document.createElement("div");actions.className="document-actions";
  const rename=document.createElement("button");rename.className="learning-button";rename.type="button";rename.textContent="تعديل الاسم";rename.addEventListener("click",()=>renameDocument(doc).catch(error=>say(error.message||"تعذر تعديل الاسم.",true)));
  const replace=document.createElement("button");replace.className="learning-button";replace.type="button";replace.textContent="استبدال PDF";replace.addEventListener("click",()=>pickReplacementPdf(doc));
  const remove=document.createElement("button");remove.className="learning-button document-delete";remove.type="button";remove.textContent="حذف";remove.addEventListener("click",()=>deleteDocument(doc).catch(error=>say(error.message||"تعذر حذف المحاضرة.",true)));
  actions.append(rename,replace,remove);card.append(title,meta,choose,actions);list.append(card);
 });
}
function validatePdf(file){
 if(file.type!=="application/pdf"&&!file.name.toLowerCase().endsWith(".pdf"))throw new Error("اختر ملف PDF فقط.");
 if(file.size>50000000)throw new Error("حجم الملف أكبر من 50 ميجابايت.");
}
async function uploadStoragePdf(file,statusLabel){
 const path=user.id+"/"+crypto.randomUUID()+".pdf";
 try{await Auth.ready;}catch(error){console.warn("Auth initialization before PDF upload failed:",error);}
 $("uploadStatus").textContent=statusLabel;
 // Use Supabase's native Storage client. It refreshes auth tokens automatically,
 // unlike manually attaching a possibly stale token to a separate TUS request.
 let result=await client.storage.from(BUCKET).upload(path,file,{
  contentType:"application/pdf",cacheControl:"3600",upsert:false
 });
 if(result.error&&/token|jwt|auth|session|expired/i.test(result.error.message||"")){
  const refreshed=await client.auth.refreshSession();
  if(refreshed.error||!refreshed.data?.session?.access_token){
   throw new Error("انتهت جلسة الدخول وتعذر تجديدها. سجّل الدخول مرة أخرى ثم أعد رفع الملف.");
  }
  result=await client.storage.from(BUCKET).upload(path,file,{
   contentType:"application/pdf",cacheControl:"3600",upsert:false
  });
 }
 if(result.error)throw new Error("فشل رفع الملف إلى التخزين: "+(result.error.message||"خطأ غير معروف"));
 return path;
}
async function uploadPdf(file){
 if(!file)return;
 try {
 validatePdf(file);
 const path=await uploadStoragePdf(file,"جارٍ رفع الملف...");
 let createdDocument;
 try{
  const {data,error}=await client.from("study_documents").insert({user_id:user.id,title:file.name,storage_path:path,mime_type:"application/pdf",file_size:file.size,status:"uploaded"}).select("id,title,file_size,status,created_at,storage_path").single();
  if(error)throw error;
  createdDocument=data;
  void window.AdminActivity?.record("document_uploaded",{file_size_bytes:file.size});
 }catch(error){await client.storage.from(BUCKET).remove([path]).catch(()=>{});throw error;}
 selectedDocument=createdDocument;selectedLocalFile=file;latestSummary="";cachedPdfText=null;
 $("uploadStatus").textContent="اكتمل رفع المحاضرة. سيُرسل نصها إلى Cloudflare AI عند طلب التلخيص.";
 try{await loadDocuments();}catch{say("تم رفع المحاضرة، لكن تعذر تحديث قائمة الملفات. حدّث الصفحة.",true);}
 } catch(error) { void window.AdminActivity?.record("document_upload_failed"); void window.AdminActivity?.record("system_error"); throw error; }
}
async function renameDocument(doc){
 if(busy)throw new Error("انتظر انتهاء العملية الحالية.");
 const entered=prompt("اكتب الاسم الجديد للمحاضرة",doc.title);
 if(entered===null)return;
 const title=entered.trim();
 if(!title)throw new Error("اكتب اسمًا للمحاضرة.");
 if(title.length>180)throw new Error("الاسم طويل جدًا. استخدم 180 حرفًا أو أقل.");
 setBusy(true);
 try{
  const {data,error}=await client.from("study_documents").update({title}).eq("id",doc.id).eq("user_id",user.id).select("id,title,file_size,status,created_at,storage_path").single();
  if(error)throw error;
  if(selectedDocument?.id===doc.id)selectedDocument=data;
  void window.AdminActivity?.record("document_renamed");
  await loadDocuments();say("تم تعديل اسم المحاضرة.");
 }finally{setBusy(false);}
}
function pickReplacementPdf(doc){
 const picker=document.createElement("input");picker.type="file";picker.accept="application/pdf,.pdf";picker.style.position="fixed";picker.style.left="-10000px";document.body.append(picker);
 picker.addEventListener("change",()=>{const file=picker.files?.[0];picker.remove();replaceDocumentPdf(doc,file).catch(error=>say(error.message||"تعذر استبدال الملف.",true));},{once:true});
 window.addEventListener("focus",()=>setTimeout(()=>picker.remove(),1000),{once:true});
 picker.click();
}
async function replaceDocumentPdf(doc,file){
 if(!file)return;
 if(busy)throw new Error("انتظر انتهاء العملية الحالية.");
 validatePdf(file);
 if(!confirm("سيتم استبدال ملف PDF الحالي. هل تريد المتابعة؟"))return;
 setBusy(true);
 let newPath="",saved=false;
 try{
  newPath=await uploadStoragePdf(file,"جارٍ استبدال ملف المحاضرة...");
  const {data:updated,error}=await client.from("study_documents").update({storage_path:newPath,file_size:file.size,mime_type:"application/pdf",status:"uploaded",extracted_text:null,summary:null,updated_at:new Date().toISOString()}).eq("id",doc.id).eq("user_id",user.id).select("id,title,file_size,status,created_at,storage_path").single();
  if(error)throw error;
  saved=true;
  void window.AdminActivity?.record("document_replaced",{file_size_bytes:file.size});
  let oldFileError=null;
  if(doc.storage_path){const removed=await client.storage.from(BUCKET).remove([doc.storage_path]);oldFileError=removed.error||null;}
  if(selectedDocument?.id===doc.id){selectedDocument=updated;selectedLocalFile=file;cachedPdfText=null;latestSummary="";$("summarySavePanel").hidden=true;}
  $("uploadProgress").style.width="100%";
  let listError=false;try{await loadDocuments();}catch{listError=true;}
  if(listError)say("تم الاستبدال، لكن تعذر تحديث القائمة. حدّث الصفحة.",true);
  else if(oldFileError)say("تم الاستبدال، لكن تعذر حذف النسخة القديمة من التخزين.",true);
  else say("تم استبدال ملف المحاضرة.");
 }catch(error){
  if(newPath&&!saved)await client.storage.from(BUCKET).remove([newPath]).catch(()=>{});
  void window.AdminActivity?.record("document_replace_failed"); void window.AdminActivity?.record("system_error");
  throw error;
 }finally{setBusy(false);}
}
async function deleteDocument(doc){
 if(busy)throw new Error("انتظر انتهاء العملية الحالية.");
 if(!confirm("هل تريد حذف ملف المحاضرة «"+doc.title+"»؟"))return;
 setBusy(true);
 try{
  if(doc.storage_path){const removed=await client.storage.from(BUCKET).remove([doc.storage_path]);if(removed.error)throw removed.error;}
  const {error}=await client.from("study_documents").delete().eq("id",doc.id).eq("user_id",user.id);
  if(error)throw error;
  void window.AdminActivity?.record("document_deleted");
  if(selectedDocument?.id===doc.id){selectedDocument=null;selectedLocalFile=null;cachedPdfText=null;latestSummary="";$("summarySavePanel").hidden=true;}
  await loadDocuments();say("تم حذف المحاضرة. الملخصات المحفوظة ونتائج الاختبارات باقية.");
 }catch(error){void window.AdminActivity?.record("document_delete_failed");void window.AdminActivity?.record("system_error");throw error;}finally{setBusy(false);}
}

async function loadSummaryFolders(){
 const {data,error}=await client.from("study_summary_folders").select("id,name").order("name");if(error)throw error;
 summaryFolders=data||[];const select=$("summaryFolderSelect"),filter=$("savedSummaryFolderFilter");select.replaceChildren();filter.replaceChildren();
 const none=document.createElement("option");none.value="";none.textContent="بدون مجلد";select.append(none);
 const all=document.createElement("option");all.value="all";all.textContent="كل الملخصات";filter.append(all);
 summaryFolders.forEach(folder=>{const option=document.createElement("option");option.value=folder.id;option.textContent=folder.name;select.append(option);const filterOption=document.createElement("option");filterOption.value=folder.id;filterOption.textContent=folder.name;filter.append(filterOption);});filter.value=activeSavedFolder;
}
async function loadSavedSummaries(){
 const {data,error}=await client.from("study_summaries").select("id,title,summary_text,folder_id,document_id,created_at").order("created_at",{ascending:false});if(error)throw error;savedSummaries=data||[];renderSavedSummaries();
}
function renderSavedSummaries(){
 const root=$("savedSummariesList");root.replaceChildren();const rows=savedSummaries.filter(item=>activeSavedFolder==="all"||item.folder_id===activeSavedFolder);
 if(!rows.length){const empty=document.createElement("p");empty.className="learning-muted";empty.textContent="لا توجد ملخصات محفوظة في هذا القسم بعد.";root.append(empty);return;}
 rows.forEach(item=>{
  const card=document.createElement("article");card.className="saved-summary-card";const meta=document.createElement("div");meta.className="saved-summary-meta";
  const title=document.createElement("h4");title.textContent=item.title;const date=document.createElement("span");date.textContent=new Date(item.created_at).toLocaleDateString("ar-EG");meta.append(title,date);
  const folder=document.createElement("select");folder.className="learning-select";folder.setAttribute("aria-label","مجلد الملخص");const none=document.createElement("option");none.value="";none.textContent="بدون مجلد";folder.append(none);
  summaryFolders.forEach(f=>{const o=document.createElement("option");o.value=f.id;o.textContent=f.name;folder.append(o);});folder.value=item.folder_id||"";
  folder.addEventListener("change",async()=>{const {error}=await client.from("study_summaries").update({folder_id:folder.value||null}).eq("id",item.id).eq("user_id",user.id);if(error){say(error.message,true);return;}item.folder_id=folder.value||null;say("تم نقل الملخص إلى المجلد.");if(activeSavedFolder!=="all"&&activeSavedFolder!==item.folder_id)renderSavedSummaries();});
  const content=document.createElement("div");content.className="saved-summary-text";content.textContent=item.summary_text;renderSummaryMarkup(content,item.summary_text);const actions=document.createElement("div");actions.className="saved-summary-actions";
  const download=document.createElement("button");download.type="button";download.textContent="تنزيل الملخص";download.addEventListener("click",()=>downloadSummaryDocument(item.title,item.summary_text));
  const pdf=document.createElement("button");pdf.type="button";pdf.textContent="حفظ كـ PDF";pdf.addEventListener("click",()=>printSummaryDocument(item.title,item.summary_text));
  const remove=document.createElement("button");remove.type="button";remove.className="danger";remove.textContent="حذف";remove.addEventListener("click",async()=>{if(!confirm("هل تريد حذف هذا الملخص؟"))return;const {error}=await client.from("study_summaries").delete().eq("id",item.id).eq("user_id",user.id);if(error){say(error.message,true);return;}savedSummaries=savedSummaries.filter(x=>x.id!==item.id);void window.AdminActivity?.record("summary_deleted");renderSavedSummaries();say("تم حذف الملخص.");});
  actions.append(download,pdf,remove);card.append(meta,folder,content,actions);root.append(card);
 });
}
async function createSummaryFolder(){const name=prompt("اكتب اسم المجلد الجديد");if(!name?.trim())return;const {data,error}=await client.from("study_summary_folders").insert({user_id:user.id,name:name.trim()}).select("id,name").single();if(error)throw error;void window.AdminActivity?.record("folder_created");summaryFolders.push(data);await loadSummaryFolders();$("summaryFolderSelect").value=data.id;$("savedSummaryFolderFilter").value=activeSavedFolder;say("تم إنشاء المجلد.");}
async function saveCurrentSummary(){if(!latestSummary)throw new Error("أنشئ ملخصًا أولًا.");const folderId=$("summaryFolderSelect").value||null;const title=latestSummaryTitle||("ملخص: "+(selectedDocument?.title||"الدرس").replace(/\.pdf$/i,""));const {error}=await client.from("study_summaries").insert({user_id:user.id,document_id:selectedDocument?.id||null,folder_id:folderId,title,summary_text:latestSummary,language:"ar"});if(error)throw error;void window.AdminActivity?.record("summary_saved");await loadSavedSummaries();say("تم حفظ الملخص في ملخصاتي المحفوظة أسفل الصفحة.");}
let summaryMarkdownPromise=null;
function getSummaryMarkdown(){if(!summaryMarkdownPromise)summaryMarkdownPromise=import("./study-response.mjs?v=quiz-aids-details-20261224").catch(()=>null);return summaryMarkdownPromise;}
function renderSummaryMarkup(target,body){getSummaryMarkdown().then(module=>{if(!target.isConnected)return;if(module?.renderStudyMarkdown)module.renderStudyMarkdown(body,target);else target.textContent=body;});}
function escapeSummaryHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function summaryHtml(title,bodyHtml){const safeTitle=escapeSummaryHtml(title);const date=new Date().toLocaleDateString("ar-EG",{year:"numeric",month:"long",day:"numeric"});return '<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+safeTitle+'</title><style>@page{size:A4;margin:18mm}*{box-sizing:border-box}body{margin:0;color:#17233b;background:#f2f5fb;font-family:Tahoma,Arial,sans-serif;line-height:1.9}.sheet{max-width:850px;min-height:100vh;margin:24px auto;padding:54px 62px;background:#fff;box-shadow:0 18px 60px #152b5017}.hero{position:relative;overflow:hidden;padding:30px 34px;border-radius:20px;background:linear-gradient(130deg,#10284b,#234e87 65%,#207f8c);color:#fff}.hero:after{content:"";position:absolute;width:200px;height:200px;border:1px solid #ffffff38;border-radius:50%;top:-105px;left:-45px;box-shadow:0 0 0 28px #ffffff0d,0 0 0 60px #ffffff09}.brand{font-weight:700;letter-spacing:.03em;color:#d6f5ff}.brand-mark{display:inline-grid;place-items:center;width:34px;height:34px;margin-inline-end:7px;border-radius:11px;background:#fff;color:#1a5d83}.hero h1{position:relative;z-index:1;margin:20px 0 6px;font-size:28px;line-height:1.5}.date{color:#d6e6fa;font-size:13px}.content{padding:22px 8px 8px}.content h2,.content h3,.content h4{color:#194e78;line-height:1.55;margin:1.45em 0 .55em;break-after:avoid}.content h2{font-size:22px;border-right:4px solid #37a3a0;padding-right:12px}.content h3{font-size:18px}.content p{margin:.65em 0}.content ul,.content ol{padding-inline-start:1.5em}.content li{padding-inline-start:4px;margin:.35em 0}.content strong{color:#123d66}.content blockquote{margin:1em 0;padding:12px 18px;border-right:4px solid #42a6a1;background:#edf8f7;border-radius:8px}.content table{width:100%;border-collapse:collapse;margin:18px 0;font-size:14px}.content th,.content td{border:1px solid #dce4ef;padding:9px 11px;text-align:right}.content th{background:#edf4fc;color:#214b78}.content tr:nth-child(even) td{background:#fafcff}.content pre{padding:14px;background:#f3f6fa;border-radius:10px;white-space:pre-wrap;direction:ltr;text-align:left}.content code{font-family:Consolas,monospace}.content hr{border:0;border-top:1px solid #dbe5f1;margin:24px 0}.footer{margin-top:40px;padding-top:14px;border-top:1px solid #e4eaf2;color:#70809a;font-size:12px;text-align:center}.study-response-math-block{overflow-wrap:anywhere;text-align:center;margin:1em 0}@media(max-width:700px){.sheet{margin:0;padding:18px;box-shadow:none}.hero{padding:24px 20px}.hero h1{font-size:23px}}@media print{body{background:#fff}.sheet{max-width:none;min-height:0;margin:0;padding:0;box-shadow:none}.hero{print-color-adjust:exact;-webkit-print-color-adjust:exact}.content h2,.content h3{break-after:avoid}.content table,.content blockquote{break-inside:avoid}.footer{margin-top:24px}}</style></head><body><article class="sheet"><header class="hero"><div class="brand"><span class="brand-mark">إ</span>إفهم · ملخص دراسي</div><h1>'+safeTitle+'</h1><div class="date">ملخص منظم للمراجعة · '+date+'</div></header><main class="content">'+bodyHtml+'</main><footer class="footer">إفهم · خطوة أوضح لفهم الدرس</footer></article></body></html>';}
async function summaryMarkup(body){const host=document.createElement("div");const module=await getSummaryMarkdown();if(module?.renderStudyMarkdown)module.renderStudyMarkdown(body,host);else{const pre=document.createElement("pre");pre.textContent=body;host.append(pre);}return host.innerHTML;}
function safeSummaryFilename(title){const stem=String(title||"ملخص إفهم").replace(/\.pdf$/i,"").replace(/[^\p{L}\p{N}_-]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,90);return stem||"ملخص-إفهم";}
async function downloadSummaryDocument(title,body){try{const file=new Blob(["\uFEFF",summaryHtml(title,await summaryMarkup(body))],{type:"text/html;charset=utf-8"});const url=URL.createObjectURL(file);const link=document.createElement("a");link.href=url;link.download=safeSummaryFilename(title)+".html";link.hidden=true;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);say("تم تنزيل ملف الملخص. افتحه من التنزيلات أو اطبعه بصيغة PDF.");}catch{say("تعذر تنزيل الملخص. حاول مرة أخرى.",true);}}
function printSummaryDocument(title,body){const popup=window.open("","_blank","width=900,height=700");if(!popup){say("اسمح بفتح نافذة الملخص ثم اختر حفظ كملف PDF.",true);return;}summaryMarkup(body).then(markup=>{popup.onload=()=>{popup.focus();popup.print();};popup.document.open();popup.document.write(summaryHtml(title,markup));popup.document.close();}).catch(()=>{popup.close();say("تعذر تجهيز الملخص للطباعة.",true);});}
function printCurrentSummary(){if(!latestSummary)return;printSummaryDocument(latestSummaryTitle||("ملخص: "+(selectedDocument?.title||"الدرس").replace(/\.pdf$/i,"")),latestSummary);}
function renderExamStudyAid(question){
 const aside=document.createElement("aside");aside.className="exam-question-aid";
 const heading=document.createElement("h4");heading.textContent="تصور ومثال";aside.append(heading);
 const rawVisual=String(question.visual||"").trim().replaceAll("→","->");
 const nodes=rawVisual.split("->").map(value=>value.trim()).filter(Boolean);
 if(nodes.length>=2&&nodes.length<=6){
  const flow=document.createElement("div");flow.className="study-response-flow";flow.setAttribute("role","list");flow.setAttribute("aria-label","مخطط بصري للسؤال");
  nodes.forEach((value,index)=>{
   const node=document.createElement("div");node.className="study-response-flow-node";node.setAttribute("role","listitem");
   const number=document.createElement("span");number.className="study-response-flow-step";number.setAttribute("aria-hidden","true");number.textContent=String(index+1);
   const label=document.createElement("span");label.textContent=value;node.append(number,label);flow.append(node);
   if(index<nodes.length-1){const arrow=document.createElement("span");arrow.className="study-response-flow-arrow";arrow.setAttribute("aria-hidden","true");arrow.textContent="←";flow.append(arrow);}
  });
  aside.append(flow);
 }else if(rawVisual){const visual=document.createElement("p");visual.className="exam-question-visual-text";visual.textContent=rawVisual;aside.append(visual);}
 const example=document.createElement("p");example.className="exam-question-example";
 const exampleLabel=document.createElement("strong");exampleLabel.textContent="مثال: ";
 example.append(exampleLabel,document.createTextNode(String(question.example||question.explanation||"راجع العلاقة بين المفهوم وخطوات تطبيقه.")));aside.append(example);
 return aside;
}
function renderExam(exam, output=$("aiOutput")){
 output.replaceChildren();const heading=document.createElement("h3");heading.textContent=exam.title||"اختبار المحاضرة";output.append(heading);const form=document.createElement("form");form.id="generatedExamForm";
 exam.questions.forEach((q,index)=>{
  const field=document.createElement("fieldset");field.className="learning-doc";field.style.margin="14px 0";
  const legend=document.createElement("legend");legend.textContent=(index+1)+". "+q.question;
  const layout=document.createElement("div");layout.className="exam-question-layout";
  const choices=document.createElement("div");choices.className="exam-question-choices";
  q.options.forEach((option,choice)=>{const label=document.createElement("label");label.style.display="block";label.style.padding="9px";const radio=document.createElement("input");radio.type="radio";radio.name="answer-"+index;radio.value=String(choice);label.append(radio,document.createTextNode(" "+option));choices.append(label);});
  layout.append(choices,renderExamStudyAid(q));field.append(legend,layout);form.append(field);
 });
 const actions=document.createElement("div");actions.className="learning-actions";const submit=document.createElement("button");submit.type="submit";submit.textContent="تسليم الاختبار";const quit=document.createElement("button");quit.type="button";quit.textContent="إنهاء الاختبار الآن";quit.style.background="#a83242";actions.append(submit,quit);form.append(actions);output.append(form);
 const close=async mode=>{
  submit.disabled=true;quit.disabled=true;
  const answers=exam.questions.map((_,index)=>{const selected=form.querySelector('input[name="answer-'+index+'"]:checked');return selected?Number(selected.value):-1;});
  const {data,error}=await client.functions.invoke("study-assistant",{body:{mode,attempt_id:exam.attempt_id,answers}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  output.replaceChildren();const result=document.createElement("div");result.className="learning-doc";result.textContent=mode==="abandon"?"تم إنهاء الاختبار. درجتك 0٪.":("نتيجتك: "+data.score+"٪ ("+data.correct+" من "+data.total+")");output.append(result);
  if(mode==="submit"&&Array.isArray(data.feedback)){data.feedback.forEach((item,index)=>{
   const review=document.createElement("section");review.className="learning-doc";review.style.margin="14px 0";
   const title=document.createElement("h4");title.textContent=(index+1)+". "+item.question;review.append(title);
   const status=document.createElement("p");status.textContent=item.is_correct?"✓ إجابة صحيحة":"✗ إجابة غير صحيحة";status.style.color=item.is_correct?"#36b37e":"#e05b68";review.append(status);
   const chosen=document.createElement("p");chosen.textContent="إجابتك: "+(item.selected_index>=0?item.options[item.selected_index]||"إجابة غير معروفة":"لم تختر إجابة");review.append(chosen);
   const correctAnswer=document.createElement("p");correctAnswer.textContent="الإجابة الصحيحة: "+item.correct_answer;correctAnswer.style.fontWeight="700";review.append(correctAnswer);
   const reason=document.createElement("p");reason.textContent="السبب: "+(item.explanation||"لم يتوفر تفسير لهذا السؤال.");review.append(reason);
   review.append(renderExamStudyAid(item));output.append(review);
  });}
  say(mode==="abandon"?"تم تسجيل الانسحاب بدرجة صفر.":"تم حفظ نتيجتك وتحديث مستواك.");
 };
 form.addEventListener("submit",async event=>{event.preventDefault();try{await close("submit");}catch(error){say(error.message,true);submit.disabled=false;quit.disabled=false;}});
 quit.addEventListener("click",async()=>{if(!confirm("هل تريد إنهاء الاختبار؟ سيتم تسجيل درجتك صفرًا."))return;try{await close("abandon");}catch(error){say(error.message,true);submit.disabled=false;quit.disabled=false;}});
}
let cachedPdfText = null;
async function getStudyText(onProgress) {
 if (cachedPdfText?.id === selectedDocument.id) return cachedPdfText.text;
 let file = selectedLocalFile;
 if (!file) {
  if (!selectedDocument.storage_path) throw new Error("ملف المحاضرة غير متاح. أعد رفع PDF.");
  const {data,error}=await client.storage.from(BUCKET).createSignedUrl(selectedDocument.storage_path,600);
  if(error||!data?.signedUrl) throw new Error(error?.message||"تعذر الوصول إلى الملف.");
  const response=await fetch(data.signedUrl);
  if(!response.ok) throw new Error("تعذر تنزيل ملف المحاضرة.");
  file=new File([await response.blob()],selectedDocument.title||"lecture.pdf",{type:"application/pdf"});
 }
 const {extractPdfText}=await import("./study-nvidia.mjs?v=wallet-credits-20270101");
 const text=await extractPdfText(file,onProgress);
 cachedPdfText={id:selectedDocument.id,text};
 return text;
}

let responseViewPromise=null;
function getResponseView(){
 if(!responseViewPromise) responseViewPromise=import("./study-response.mjs?v=20261224-mathfix")
  .then(({createStudyResponse})=>createStudyResponse($("aiOutput")))
  .catch(error=>{responseViewPromise=null;throw error;});
 return responseViewPromise;
}
async function invokeStudy(body){
 // PDF parsing and long exam generation may leave an old access token in the tab.
 // Refresh once and retry when the Edge Function reports an expired/invalid session.
 let result=await client.functions.invoke("study-assistant",{body});
 if(result.error){
  let detail="";
  try{detail=await result.error.context?.json?.();}catch{}
  const message=String(detail?.error||result.error.message||"");
  if(/جلسة الدخول غير صالحة|انتهت جلسة الدخول|invalid.*session|expired.*token|jwt expired/i.test(message)){
   const refreshed=await client.auth.refreshSession();
   if(refreshed.error||!refreshed.data?.session?.access_token){
    throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى ثم أعد المحاولة.");
   }
   result=await client.functions.invoke("study-assistant",{body});
  }
 }
 if(result.error){
  let detail="";try{detail=await result.error.context?.json?.();}catch{}
  const failure=new Error(detail?.error||result.error.message||"تعذر الاتصال بالمساعد.");
  failure.retryable=!result.error.context;throw failure;
 }
 if(result.data?.error)throw new Error(result.data.error);
 return result.data;
}
async function generateLectureExam(count,view,purpose="ai_exams",operationId=""){
 const text=await getStudyText(view.progress);
 let attemptId="",generated=0;
 try{
  view.progress("جارٍ إنشاء دفعة الأسئلة الأولى...");
  let result=await invokeStudy({mode:"exam",document_id:selectedDocument.id,question_count:count,text,purpose,operation_id:operationId});
  attemptId=result?.attempt_id||"";
  if(!attemptId)throw new Error("تعذر بدء الاختبار.");
  for(let batch=0;batch<=Math.ceil(count/6);batch++){
   if(result.complete&&Array.isArray(result.questions)&&result.questions.length===count)return result;
   const next=Number(result.generated_count);
   if(!Number.isInteger(next)||next<=generated||next>=count)throw new Error("لم يكتمل إنشاء الاختبار.");
   generated=next;
   view.progress("تم إنشاء "+generated+" من "+count+" سؤالًا...");
   const body={mode:"exam-continue",attempt_id:attemptId,offset:generated,text,operation_id:operationId};
   try{result=await invokeStudy(body);}
   catch(error){if(!error.retryable)throw error;result=await invokeStudy(body);}
  }
  throw new Error("لم يكتمل إنشاء الاختبار.");
 }catch(error){
  if(attemptId){
   try{
    const recovered=await invokeStudy({mode:"exam-cancel",attempt_id:attemptId,operation_id:operationId});
    if(recovered?.complete&&Array.isArray(recovered.questions)&&recovered.questions.length===count)return recovered;
   }catch{}
  }
  throw error;
 }
}
async function getVisionAccessToken(){
 let {data,error}=await client.auth.getSession();
 if(error)console.warn("Could not read session for image summary:",error.message);
 let session=data?.session;
 if(!session?.access_token||!session.expires_at||session.expires_at*1000<Date.now()+60000){
  const refreshed=await client.auth.refreshSession();
  if(refreshed.error||!refreshed.data?.session?.access_token)throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى.");
  session=refreshed.data.session;
 }
 return session.access_token;
}
async function compressLessonImage(file){
 if(!file.type.startsWith("image/")||!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("استخدم صور JPG أو PNG أو WebP.");
 if(file.size>10000000)throw new Error("حجم كل صورة يجب أن يكون أقل من 10 ميجابايت.");
 const bitmap=await createImageBitmap(file);
 try{
  const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext("2d");ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.78));
  if(!blob)throw new Error("تعذر تجهيز الصورة.");
  if(blob.size>600000)throw new Error("إحدى الصور كبيرة بعد الضغط. اختر صورة أصغر أو ارفع صورًا أقل.");
  return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("تعذر قراءة الصورة."));reader.readAsDataURL(blob);});
 }finally{bitmap.close?.();}
}
async function extractLessonImages(files,onProgress){
 const images=[];
 for(let i=0;i<files.length;i++){onProgress("تجهيز الصورة "+(i+1)+" من "+files.length+"...");images.push(await compressLessonImage(files[i]));}
 const token=await getVisionAccessToken();
 onProgress("يقرأ الذكاء الاصطناعي نصوص الصور...");
 const response=await fetch("/api/vision-study",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({images}),signal:AbortSignal.timeout(150000)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"تعذر استخراج النص من الصور.");
 if(typeof data.text!=="string"||!data.text.trim())throw new Error("لم يتمكن الذكاء الاصطناعي من قراءة النصوص. جرّب صورًا أوضح.");
 return data.text.trim();
}
async function requestAI(mode){
 if(busy)return;
 const question=$("aiRequest").value.trim();
 const count=Number($("questionCount").value);
 if((mode==="exam"||mode==="questions")&&(!selectedDocument||!Number.isInteger(count)||count<1||count>200))throw new Error("اختر محاضرة وأدخل عددًا من 1 إلى 200 سؤال.");
 if(mode==="ask"&&(!selectedDocument||!question))throw new Error("اختر محاضرة واكتب سؤالك أولًا.");
 if(mode==="summary"&&!selectedDocument)throw new Error("اختر محاضرة محفوظة أو ارفع ملف PDF أو صور الدرس أولًا.");
 if(mode==="summary"||mode==="photo-summary"){latestSummary="";$("summarySavePanel").hidden=true;}
 setBusy(true);let view;
 try{
  view=await getResponseView();view.start("جارٍ تجهيز طلبك...");
  const operationId=newOperationId();
  if(mode!=="photo-summary") await ensurePdfProcessingPaid(mode);
  const {summarizeText,askAboutText}=await import("./study-nvidia.mjs?v=wallet-credits-20270101");
  if(mode==="summary"||mode==="ask"){
   const text=await getStudyText(view.progress);
   const answer=mode==="summary"?await summarizeText(text,view.progress,view.update,operationId):await askAboutText(text,question,view.update,operationId);
   view.finish(answer);
   if(mode==="summary"){latestSummaryTitle="ملخص: "+(selectedDocument?.title||"المحاضرة").replace(/\.pdf$/i,"");void window.AdminActivity?.record("summary_requested");latestSummary=answer;$("summarySavePanel").hidden=false;}
   else void window.AdminActivity?.record("question_asked");
  }else if(mode==="photo-summary"){
   if(!selectedLessonImages.length)throw new Error("اختر صورة واحدة على الأقل.");
   view.progress("جارٍ قراءة صور الدرس...");
   const source=await extractLessonImages(selectedLessonImages,view.progress);
   const context="النص المستخرج من صور الطالب:\n"+source;
   const answer=await summarizeText(context,view.progress,view.update);
   latestSummaryTitle="ملخص الدرس المصوّر";latestSummary=answer;view.finish(answer);$("summarySavePanel").hidden=false;void window.AdminActivity?.record("summary_requested");
  }else if(mode==="exam"||mode==="questions"){
   const purpose=mode==="questions"?"question_generator":"ai_exams";
   const data=await generateLectureExam(count,view,purpose,operationId);void window.AdminActivity?.record("quiz_generated",{question_count:count});view.custom(output=>renderExam(data,output));
  }
 }catch(error){if(view)view.fail(error.message);else $("aiOutput").textContent=error.message||"تعذر عرض الإجابة.";throw error;}
 finally{setBusy(false);}
}

async function initializeSubjectsPage(){
 try{await Auth.ready;user=await Auth.getCurrentUser();if(!user){location.href="./login";return;}$("userAvatar").textContent=(user.name||"ط").charAt(0);const {data:activeAttempts}=await client.from("exam_attempts").select("id").eq("user_id",user.id).eq("status","in_progress");for(const attempt of(activeAttempts||[])){await client.functions.invoke("study-assistant",{body:{mode:"abandon",attempt_id:attempt.id}});}await loadDocuments();await loadSummaryFolders();await loadSavedSummaries();}
 catch(error){say(error.message||"تعذر تحميل الصفحة.",true);}
 $("pdfFile").addEventListener("change",async e=>{try{selectedLocalFile=e.target.files?.[0]||null;$("uploadProgress").style.width="0%";$("uploadStatus").textContent="جارٍ بدء الرفع...";await uploadPdf(e.target.files?.[0]);}catch(error){selectedLocalFile=null;$("uploadStatus").textContent="فشل رفع الملف: "+(error.message||"خطأ غير معروف");$("uploadStatus").style.color="#ff9a9a";say(error.message||"تعذر رفع الملف.",true);}finally{e.target.value="";}});
 $("lessonImages").addEventListener("change",e=>{selectedLessonImages=Array.from(e.target.files||[]);if(selectedLessonImages.length>4){selectedLessonImages=[];e.target.value="";$("lessonImagesPreview").textContent="اختر 4 صور أو أقل.";say("يمكنك اختيار 4 صور كحد أقصى.",true);return;}$("lessonImagesPreview").textContent=selectedLessonImages.length?selectedLessonImages.map(file=>file.name).join("، "):"لم تختر صورًا بعد.";});
 $("photoSummaryButton").addEventListener("click",()=>requestAI("photo-summary").catch(e=>say(e.message,true)));
 $("summaryButton").addEventListener("click",()=>requestAI("summary").catch(e=>say(e.message,true)));$("saveSummaryButton").addEventListener("click",()=>saveCurrentSummary().catch(e=>say(e.message,true)));$("downloadSummaryButton").addEventListener("click",()=>downloadSummaryDocument(latestSummaryTitle||("ملخص: "+(selectedDocument?.title||"الدرس").replace(/\.pdf$/i,"")),latestSummary));$("printSummaryButton").addEventListener("click",printCurrentSummary);$("createSummaryFolderButton").addEventListener("click",()=>createSummaryFolder().catch(error=>say(error.message,true)));$("newSummaryFolderButton").addEventListener("click",()=>createSummaryFolder().catch(error=>say(error.message,true)));$("savedSummaryFolderFilter").addEventListener("change",()=>{activeSavedFolder=$("savedSummaryFolderFilter").value;renderSavedSummaries();});$("askButton").addEventListener("click",()=>requestAI("ask").catch(e=>say(e.message,true)));$("generateExamButton").addEventListener("click",()=>requestAI("exam").catch(e=>say(e.message,true)));$("generateQuestionsButton")?.addEventListener("click",()=>requestAI("questions").catch(e=>say(e.message,true)));$("logoutButton").addEventListener("click",()=>Auth.logout());$("menuButton").addEventListener("click",()=>{$("sidebar").classList.toggle("open");});
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializeSubjectsPage, { once: true });
else initializeSubjectsPage();
})();

