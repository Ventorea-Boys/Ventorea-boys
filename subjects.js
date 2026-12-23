(() => {
"use strict";
const $=id=>document.getElementById(id);
const client=window.SupabaseClient;
const PROJECT_ID="vxvedvozfyjgyvwutjdr";
const BUCKET="study-pdfs";
let user=null, selectedDocument=null, selectedLocalFile=null, busy=false, latestSummary="", summaryFolders=[], savedSummaries=[], activeSavedFolder="all";
const say=(message,error=false)=>{ $("learningMessage").textContent=message; $("learningMessage").style.color=error?"#ff9a9a":""; };
function setBusy(value){busy=value;["summaryButton","askButton","generateExamButton"].forEach(id=>$(id).disabled=value);}
async function loadDocuments(){
 const {data,error}=await client.from("study_documents").select("id,title,file_size,status,created_at,storage_path").order("created_at",{ascending:false});
 if(error)throw error;
 const list=$("documentsList");list.replaceChildren();
 if(!data?.length){const p=document.createElement("p");p.className="learning-muted";p.textContent="لم ترفع أي محاضرات بعد.";list.append(p);return;}
 data.forEach(doc=>{
  const card=document.createElement("article");card.className="learning-doc";
  const title=document.createElement("strong");title.textContent=doc.title;
  const meta=document.createElement("p");meta.className="learning-muted";meta.textContent=(doc.file_size/1048576).toFixed(1)+" ميجابايت · "+doc.status;
  const choose=document.createElement("button");choose.className="learning-button";choose.type="button";choose.textContent=selectedDocument?.id===doc.id?"المحاضرة المحددة":"اختيار المحاضرة";
  choose.addEventListener("click",()=>{selectedDocument=doc;latestSummary="";$("summarySavePanel").hidden=true;loadDocuments();say("تم اختيار المحاضرة: "+doc.title);});
  card.append(title,meta,choose);list.append(card);
 });
}
async function uploadPdf(file){
 if(!file)return;
 if(file.type!=="application/pdf"&&!file.name.toLowerCase().endsWith(".pdf"))throw new Error("اختر ملف PDF فقط.");
 if(file.size>50*1024*1024)throw new Error("حجم الملف أكبر من 50 ميجابايت.");
 const path=user.id+"/"+crypto.randomUUID()+".pdf";
 const {data:{session},error:sessionError}=await client.auth.getSession();
 if(sessionError||!session?.access_token)throw new Error("انتهت جلسة الدخول. سجّل الدخول مجددًا.");
 $("uploadStatus").textContent="جارٍ رفع الملف...";
 return new Promise((resolve,reject)=>{
  const upload=new tus.Upload(file,{
   endpoint:"https://"+PROJECT_ID+".supabase.co/storage/v1/upload/resumable",
   retryDelays:[0,3000,5000,10000,20000],
   headers:{authorization:"Bearer "+session.access_token,apikey:"sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVQfZlb6"},
   uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,chunkSize:6*1024*1024,
   metadata:{bucketName:BUCKET,objectName:path,contentType:"application/pdf",cacheControl:"3600"},
   onError:error=>reject(new Error("فشل رفع الملف إلى التخزين: "+(error?.message||String(error)))),
   onProgress:(sent,total)=>{$("uploadProgress").style.width=((sent/total)*100).toFixed(1)+"%";$("uploadStatus").textContent="تم رفع "+Math.round(sent/total*100)+"٪";},
   onSuccess:async()=>{
    try{
     const {data:createdDocument,error}=await client.from("study_documents").insert({user_id:user.id,title:file.name,storage_path:path,mime_type:"application/pdf",file_size:file.size,status:"uploaded"}).select("id,title,file_size,status,created_at,storage_path").single();
     if(error)throw error;
     selectedDocument=createdDocument;selectedLocalFile=file;latestSummary="";publishAssistantContext();
     $("uploadStatus").textContent="اكتمل رفع المحاضرة. التلخيص سيعمل محليًا على جهازك.";
     await loadDocuments();resolve();
    }catch(error){reject(error);}
   }
  });
  upload.findPreviousUploads().then(previous=>{if(previous.length)upload.resumeFromPreviousUpload(previous[0]);upload.start();}).catch(reject);
 });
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
  const content=document.createElement("p");content.className="saved-summary-text";content.textContent=item.summary_text;const actions=document.createElement("div");actions.className="saved-summary-actions";
  const pdf=document.createElement("button");pdf.type="button";pdf.textContent="تنزيل الملخص بصيغة PDF";pdf.addEventListener("click",()=>printSummaryDocument(item.title,item.summary_text));
  const remove=document.createElement("button");remove.type="button";remove.className="danger";remove.textContent="حذف";remove.addEventListener("click",async()=>{if(!confirm("هل تريد حذف هذا الملخص؟"))return;const {error}=await client.from("study_summaries").delete().eq("id",item.id).eq("user_id",user.id);if(error){say(error.message,true);return;}savedSummaries=savedSummaries.filter(x=>x.id!==item.id);renderSavedSummaries();say("تم حذف الملخص.");});
  actions.append(pdf,remove);card.append(meta,folder,content,actions);root.append(card);
 });
}
async function createSummaryFolder(){const name=prompt("اكتب اسم المجلد الجديد");if(!name?.trim())return;const {data,error}=await client.from("study_summary_folders").insert({user_id:user.id,name:name.trim()}).select("id,name").single();if(error)throw error;summaryFolders.push(data);await loadSummaryFolders();$("summaryFolderSelect").value=data.id;$("savedSummaryFolderFilter").value=activeSavedFolder;say("تم إنشاء المجلد.");}
async function saveCurrentSummary(){if(!latestSummary||!selectedDocument)throw new Error("أنشئ ملخصًا أولًا.");const folderId=$("summaryFolderSelect").value||null;const title="ملخص: "+(selectedDocument.title||"المحاضرة").replace(/\.pdf$/i,"");const {error}=await client.from("study_summaries").insert({user_id:user.id,document_id:selectedDocument.id,folder_id:folderId,title,summary_text:latestSummary,language:"ar"});if(error)throw error;await loadSavedSummaries();say("تم حفظ الملخص في ملخصاتي المحفوظة أسفل الصفحة.");}
function printSummaryDocument(title,body){const popup=window.open("","_blank","width=900,height=700");if(!popup){say("اسمح بفتح نافذة الطباعة، ثم اختر حفظ كملف PDF.",true);return;}const escape=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));popup.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>'+escape(title)+'</title><style>body{font-family:Arial,sans-serif;direction:rtl;padding:36px;color:#182033;line-height:2}h1{font-size:24px;border-bottom:2px solid #3478f6;padding-bottom:12px}pre{font-family:Arial,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:2}@media print{body{padding:0}}</style></head><body><h1>'+escape(title)+'</h1><pre>'+escape(body)+'</pre></body></html>');popup.document.close();popup.onload=()=>{popup.focus();popup.print();};}
function printCurrentSummary(){if(!latestSummary)return;printSummaryDocument("ملخص: "+(selectedDocument?.title||"المحاضرة"),latestSummary);}
function renderExam(exam){
 const output=$("aiOutput");output.replaceChildren();const heading=document.createElement("h3");heading.textContent=exam.title||"اختبار المحاضرة";output.append(heading);const form=document.createElement("form");form.id="generatedExamForm";
 exam.questions.forEach((q,index)=>{const field=document.createElement("fieldset");field.className="learning-doc";field.style.margin="14px 0";const legend=document.createElement("legend");legend.textContent=(index+1)+". "+q.question;field.append(legend);q.options.forEach((option,choice)=>{const label=document.createElement("label");label.style.display="block";label.style.padding="9px";const radio=document.createElement("input");radio.type="radio";radio.name="answer-"+index;radio.value=String(choice);label.append(radio,document.createTextNode(" "+option));field.append(label);});form.append(field);});
 const actions=document.createElement("div");actions.className="learning-actions";const submit=document.createElement("button");submit.type="submit";submit.textContent="تسليم الاختبار";const quit=document.createElement("button");quit.type="button";quit.textContent="إنهاء الاختبار الآن";quit.style.background="#a83242";actions.append(submit,quit);form.append(actions);output.append(form);
 const close=async mode=>{submit.disabled=true;quit.disabled=true;const answers=exam.questions.map((_,index)=>{const selected=form.querySelector('input[name="answer-'+index+'"]:checked');return selected?Number(selected.value):-1;});const {data,error}=await client.functions.invoke("study-assistant",{body:{mode,attempt_id:exam.attempt_id,answers}});if(error)throw error;if(data?.error)throw new Error(data.error);output.replaceChildren();const result=document.createElement("div");result.className="learning-doc";result.textContent=mode==="abandon"?"تم إنهاء الاختبار. درجتك 0٪.":("نتيجتك: "+data.score+"٪ ("+data.correct+" من "+data.total+")");output.append(result);if(mode==="submit"&&Array.isArray(data.feedback)){data.feedback.forEach((item,index)=>{const review=document.createElement("section");review.className="learning-doc";review.style.margin="14px 0";const title=document.createElement("h4");title.textContent=(index+1)+". "+item.question;review.append(title);const status=document.createElement("p");status.textContent=item.is_correct?"✓ إجابة صحيحة":"✗ إجابة غير صحيحة";status.style.color=item.is_correct?"#36b37e":"#e05b68";review.append(status);const chosen=document.createElement("p");chosen.textContent="إجابتك: "+(item.selected_index>=0?item.options[item.selected_index]||"إجابة غير معروفة":"لم تختر إجابة");review.append(chosen);const correctAnswer=document.createElement("p");correctAnswer.textContent="الإجابة الصحيحة: "+item.correct_answer;correctAnswer.style.fontWeight="700";review.append(correctAnswer);const reason=document.createElement("p");reason.textContent="السبب: "+(item.explanation||"لم يتوفر تفسير لهذا السؤال.");review.append(reason);output.append(review);});}say(mode==="abandon"?"تم تسجيل الانسحاب بدرجة صفر.":"تم حفظ نتيجتك وتحديث مستواك.");};
 form.addEventListener("submit",async event=>{event.preventDefault();try{await close("submit");}catch(error){say(error.message,true);submit.disabled=false;quit.disabled=false;}});quit.addEventListener("click",async()=>{if(!confirm("هل تريد إنهاء الاختبار؟ سيتم تسجيل درجتك صفرًا."))return;try{await close("abandon");}catch(error){say(error.message,true);submit.disabled=false;quit.disabled=false;}});
}
async function summarizePdfLocally(file,onProgress){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL("./pdf-ai-worker.js",document.baseURI),{type:"module"});
  const id=crypto.randomUUID();
  let settled=false;
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timeout);worker.terminate();error?reject(error):resolve(value);};
  const timeout=setTimeout(()=>finish(new Error("انتهت مهلة التلخيص المحلي. جرّب ملفًا أقصر أو أعد المحاولة.")),20*60*1000);
  worker.onmessage=event=>{
   const data=event.data||{};
   if(data.id!==id)return;
   if(data.type==="progress"){onProgress?.(data.text||"جارٍ التلخيص محليًا...");return;}
   if(data.type==="done"){finish(null,data.summary||"");return;}
   if(data.type==="error")finish(new Error(data.error||"تعذر تلخيص PDF محليًا."));
  };
  worker.onerror=event=>finish(new Error(event.message||"تعطل محرك تلخيص PDF المحلي."));
  worker.onmessageerror=()=>finish(new Error("تعذر استقبال نتيجة محرك التلخيص. أعد المحاولة."));
  worker.postMessage({id,type:"summarize",file,language:document.documentElement.lang?.toLowerCase().startsWith("ar")?"Arabic":"English",modelId:localStorage.getItem("efham-pdf-model")||"qwen-0.5b"});
 });
}
async function requestAI(mode){
 if(busy)return;
 if(!selectedDocument)throw new Error("اختر محاضرة أولًا.");
 const question=$("aiRequest").value.trim();
 const count=Number($("questionCount").value);
 if(mode==="exam"&&(!Number.isInteger(count)||count<1||count>200))throw new Error("أدخل عددًا من 1 إلى 200 سؤال.");
 if(mode==="ask"&&!question)throw new Error("اكتب سؤالك أولًا.");
 if(mode==="summary"){latestSummary="";$("summarySavePanel").hidden=true;}
 setBusy(true);
 $("aiOutput").textContent=mode==="summary"?"جارٍ تحليل ملف PDF وتجهيز الملخص...":"جارٍ تجهيز طلبك...";
 try{
  let data;
  if(mode==="summary"){
   let pdfFile=selectedLocalFile;
   if(!pdfFile){
    if(!selectedDocument.storage_path)throw new Error("ملف المحاضرة غير متاح. أعد رفع ملف PDF.");
    const {data:signedData,error:signedError}=await client.storage.from(BUCKET).createSignedUrl(selectedDocument.storage_path,600);
    if(signedError||!signedData?.signedUrl)throw new Error(signedError?.message||"تعذر الوصول إلى ملف PDF.");
    const pdfResponse=await fetch(signedData.signedUrl);
    if(!pdfResponse.ok)throw new Error("تعذر تنزيل ملف PDF إلى المتصفح.");
    pdfFile=new File([await pdfResponse.blob()],selectedDocument.title||"lecture.pdf",{type:"application/pdf"});
   }
   const resultText=await summarizePdfLocally(pdfFile,message=>{$("aiOutput").textContent=message;});
   if(!resultText.trim())throw new Error("لم ينتج النموذج ملخصًا. قد يكون الملف ممسوحًا ضوئيًا أو بلا نص قابل للاستخراج.");
   $("aiOutput").textContent=resultText;
   latestSummary=resultText;
   $("summarySavePanel").hidden=false;
  }else{
   const {data:edgeData,error}=await client.functions.invoke("study-assistant",{body:{document_id:selectedDocument.id,mode,question,question_count:mode==="exam"?count:undefined}});
   if(error){let detail="";try{detail=await error.context?.json?.();}catch{}throw new Error(detail?.error||error.message||"تعذر الاتصال بالمساعد.");}
   if(edgeData?.error)throw new Error(edgeData.error);
   const resultText=typeof edgeData?.result==="string"?edgeData.result:JSON.stringify(edgeData?.result,null,2);
   $("aiOutput").textContent=resultText;
   data=edgeData;
  }
 }finally{setBusy(false);}
}

function setupPdfModelPicker(){
 const section=$("pdf-summarizer");
 if(!section||$("pdfModelSelect"))return;
 const wrapper=document.createElement("div");
 wrapper.style.cssText="margin:18px 0;padding:14px;border:1px solid rgba(100,150,255,.25);border-radius:12px";
 const label=document.createElement("label");
 label.htmlFor="pdfModelSelect";
 label.textContent="اختر نموذج التلخيص المحلي";
 const select=document.createElement("select");
 select.id="pdfModelSelect";
 select.className="learning-select";
 const options=[
  {value:"qwen-0.5b",text:"Qwen 0.5B، أخف وأسرع، جودة أساسية"},
  {value:"qwen-3b",text:"Qwen 3B، أقوى، تنزيل ووقت تشغيل أكبر"}
 ];
 options.forEach(item=>{const option=document.createElement("option");option.value=item.value;option.textContent=item.text;select.append(option);});
 select.value=localStorage.getItem("efham-pdf-model")||"qwen-0.5b";
 const note=document.createElement("p");
 note.className="learning-muted";
 note.textContent="Qwen 0.5B يعمل على المعالج. Qwen 3B يحتاج WebGPU ويعمل على معالج الرسوميات المدعوم. التنزيل الأول يحتاج اتصالًا بالإنترنت، وقد يفشل Qwen 3B إذا لم تتوفر ذاكرة رسومية كافية.";
 select.addEventListener("change",()=>{localStorage.setItem("efham-pdf-model",select.value);say("تم اختيار نموذج "+select.options[select.selectedIndex].text+".");});
 wrapper.append(label,select,note);
 const h3=section.querySelector("h3");
 if(h3)h3.after(wrapper);else section.prepend(wrapper);
}

async function initializeSubjectsPage(){
 setupPdfModelPicker();
 try{await Auth.ready;user=await Auth.getCurrentUser();if(!user){location.href="./login";return;}$("userAvatar").textContent=(user.name||"ط").charAt(0);const {data:activeAttempts}=await client.from("exam_attempts").select("id").eq("user_id",user.id).eq("status","in_progress");for(const attempt of(activeAttempts||[])){await client.functions.invoke("study-assistant",{body:{mode:"abandon",attempt_id:attempt.id}});}await loadDocuments();await loadSummaryFolders();await loadSavedSummaries();}
 catch(error){say(error.message||"تعذر تحميل الصفحة.",true);}
 $("pdfFile").addEventListener("change",async e=>{try{selectedLocalFile=e.target.files?.[0]||null;$("uploadProgress").style.width="0%";$("uploadStatus").textContent="جارٍ بدء الرفع...";await uploadPdf(e.target.files?.[0]);}catch(error){selectedLocalFile=null;$("uploadStatus").textContent="فشل رفع الملف: "+(error.message||"خطأ غير معروف");$("uploadStatus").style.color="#ff9a9a";say(error.message||"تعذر رفع الملف.",true);}finally{e.target.value="";}});
 $("summaryButton").addEventListener("click",()=>requestAI("summary").catch(e=>say(e.message,true)));$("saveSummaryButton").addEventListener("click",()=>saveCurrentSummary().catch(e=>say(e.message,true)));$("downloadSummaryButton").addEventListener("click",printCurrentSummary);$("createSummaryFolderButton").addEventListener("click",()=>createSummaryFolder().catch(error=>say(error.message,true)));$("newSummaryFolderButton").addEventListener("click",()=>createSummaryFolder().catch(error=>say(error.message,true)));$("savedSummaryFolderFilter").addEventListener("change",()=>{activeSavedFolder=$("savedSummaryFolderFilter").value;renderSavedSummaries();});$("askButton").addEventListener("click",()=>requestAI("ask").catch(e=>say(e.message,true)));$("generateExamButton").addEventListener("click",()=>requestAI("exam").catch(e=>say(e.message,true)));$("logoutButton").addEventListener("click",()=>Auth.logout());$("menuButton").addEventListener("click",()=>{$("sidebar").classList.toggle("open");});
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializeSubjectsPage, { once: true });
else initializeSubjectsPage();
})();