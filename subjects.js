(() => {
"use strict";
const $=id=>document.getElementById(id);
const client=window.SupabaseClient;
const PROJECT_ID="vxvedvozfyjgyvwutjdr";
const BUCKET="study-pdfs";
let user=null, selectedDocument=null, busy=false, latestSummary="";
const say=(message,error=false)=>{ $("learningMessage").textContent=message; $("learningMessage").style.color=error?"#ff9a9a":""; };
function setBusy(value){busy=value;["summaryButton","askButton","generateExamButton"].forEach(id=>$(id).disabled=value);}
async function loadDocuments(){
 const {data,error}=await client.from("study_documents").select("id,title,file_size,status,created_at").order("created_at",{ascending:false});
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
 if(file.size>100*1024*1024)throw new Error("حجم الملف أكبر من 100 ميجابايت، وهو الحد الحالي للتلخيص بالذكاء الاصطناعي.");
 const path=user.id+"/"+crypto.randomUUID()+".pdf";
 const {data:{session},error:sessionError}=await client.auth.getSession();
 if(sessionError||!session?.access_token)throw new Error("انتهت جلسة الدخول. سجّل الدخول مجددًا.");
 $("uploadStatus").textContent="جارٍ رفع الملف...";
 return new Promise((resolve,reject)=>{
  const upload=new tus.Upload(file,{
   endpoint:"https://"+PROJECT_ID+".storage.supabase.co/storage/v1/upload/resumable",
   retryDelays:[0,3000,5000,10000,20000],
   headers:{authorization:"Bearer "+session.access_token,apikey:"sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVQfZlb6"},
   uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,chunkSize:6*1024*1024,
   metadata:{bucketName:BUCKET,objectName:path,contentType:"application/pdf",cacheControl:"3600"},
   onError:error=>reject(error),
   onProgress:(sent,total)=>{$("uploadProgress").style.width=((sent/total)*100).toFixed(1)+"%";$("uploadStatus").textContent="تم رفع "+Math.round(sent/total*100)+"٪";},
   onSuccess:async()=>{
    try{
     const {error}=await client.from("study_documents").insert({user_id:user.id,title:file.name,storage_path:path,mime_type:"application/pdf",file_size:file.size,status:"uploaded"});
     if(error)throw error;
     $("uploadStatus").textContent="اكتمل رفع المحاضرة.";
     await loadDocuments();resolve();
    }catch(error){reject(error);}
   }
  });
  upload.findPreviousUploads().then(previous=>{if(previous.length)upload.resumeFromPreviousUpload(previous[0]);upload.start();}).catch(reject);
 });
}


async function loadSummaryFolders(){
 const {data,error}=await client.from("study_summary_folders").select("id,name").order("name");
 if(error)throw error;
 const select=$("summaryFolderSelect");select.replaceChildren();
 const none=document.createElement("option");none.value="";none.textContent="بدون مجلد";select.append(none);
 (data||[]).forEach(folder=>{const option=document.createElement("option");option.value=folder.id;option.textContent=folder.name;select.append(option);});
}
async function saveCurrentSummary(){
 if(!latestSummary||!selectedDocument)throw new Error("أنشئ ملخصًا أولًا.");
 const folderId=$("summaryFolderSelect").value||null;
 const title="ملخص: "+(selectedDocument.title||"المحاضرة").replace(/\.pdf$/i,"");
 const {error}=await client.from("study_summaries").insert({
  user_id:user.id,document_id:selectedDocument.id,folder_id:folderId,
  title,summary_text:latestSummary,language:"ar"
 });
 if(error)throw error;
 say("تم حفظ الملخص في ملخصاتي الذكية.");
}
function printCurrentSummary(){
 if(!latestSummary)return;
 const popup=window.open("","_blank","width=900,height=700");
 if(!popup){say("اسمح بفتح النافذة لطباعة الملخص كملف PDF.",true);return;}
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const title="ملخص: "+(selectedDocument?.title||"المحاضرة");
 popup.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>'+escape(title)+'</title><style>body{font-family:Arial,sans-serif;direction:rtl;padding:36px;color:#182033;line-height:2}h1{font-size:24px;border-bottom:2px solid #3478f6;padding-bottom:12px}pre{font-family:Arial,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:2}@media print{body{padding:0}}</style></head><body><h1>'+escape(title)+'</h1><pre>'+escape(latestSummary)+'</pre></body></html>');
 popup.document.close();
 popup.onload=()=>popup.print();
}

function renderExam(exam){
 const output=$("aiOutput");output.replaceChildren();
 const heading=document.createElement("h3");heading.textContent=exam.title||"اختبار المحاضرة";output.append(heading);
 const form=document.createElement("form");form.id="generatedExamForm";
 exam.questions.forEach((q,index)=>{
  const field=document.createElement("fieldset");field.className="learning-doc";field.style.margin="14px 0";
  const legend=document.createElement("legend");legend.textContent=(index+1)+". "+q.question;field.append(legend);
  q.options.forEach((option,choice)=>{
   const label=document.createElement("label");label.style.display="block";label.style.padding="9px";
   const radio=document.createElement("input");radio.type="radio";radio.name="answer-"+index;radio.value=String(choice);
   label.append(radio,document.createTextNode(" "+option));field.append(label);
  });
  form.append(field);
 });
 const actions=document.createElement("div");actions.className="learning-actions";
 const submit=document.createElement("button");submit.type="submit";submit.textContent="تسليم الاختبار";
 const quit=document.createElement("button");quit.type="button";quit.textContent="إنهاء الاختبار الآن";quit.style.background="#a83242";
 actions.append(submit,quit);form.append(actions);output.append(form);
 const close=async mode=>{
  submit.disabled=true;quit.disabled=true;
  const answers=exam.questions.map((_,index)=>{const selected=form.querySelector('input[name="answer-'+index+'"]:checked');return selected?Number(selected.value):-1;});
  const {data,error}=await client.functions.invoke("study-assistant",{body:{mode,attempt_id:exam.attempt_id,answers}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  output.replaceChildren();
  const result=document.createElement("div");result.className="learning-doc";
  result.textContent=mode==="abandon"?"تم إنهاء الاختبار. درجتك 0٪.":("نتيجتك: "+data.score+"٪ ("+data.correct+" من "+data.total+")");
  output.append(result);
  if(mode==="submit"&&Array.isArray(data.feedback)){
   data.feedback.forEach((item,index)=>{
    const review=document.createElement("section");review.className="learning-doc";review.style.margin="14px 0";
    const title=document.createElement("h4");title.textContent=(index+1)+". "+item.question;review.append(title);
    const status=document.createElement("p");status.textContent=item.is_correct?"✓ إجابة صحيحة":"✗ إجابة غير صحيحة";status.style.color=item.is_correct?"#36b37e":"#e05b68";review.append(status);
    const chosen=document.createElement("p");chosen.textContent="إجابتك: "+(item.selected_index>=0?item.options[item.selected_index]||"إجابة غير معروفة":"لم تختر إجابة");review.append(chosen);
    const correctAnswer=document.createElement("p");correctAnswer.textContent="الإجابة الصحيحة: "+item.correct_answer;correctAnswer.style.fontWeight="700";review.append(correctAnswer);
    const reason=document.createElement("p");reason.textContent="السبب: "+(item.explanation||"لم يتوفر تفسير لهذا السؤال.");review.append(reason);
    output.append(review);
   });
  }
  say(mode==="abandon"?"تم تسجيل الانسحاب بدرجة صفر.":"تم حفظ نتيجتك وتحديث مستواك.");
 };
 form.addEventListener("submit",async event=>{event.preventDefault();try{await close("submit");}catch(error){say(error.message,true);submit.disabled=false;quit.disabled=false;}});
 quit.addEventListener("click",async()=>{if(!confirm("هل تريد إنهاء الاختبار؟ سيتم تسجيل درجتك صفرًا."))return;try{await close("abandon");}catch(error){say(error.message,true);submit.disabled=false;quit.disabled=false;}});
}

async function requestAI(mode){
 if(busy)return;
 if(!selectedDocument)throw new Error("اختر محاضرة أولًا.");
 const question=$("aiRequest").value.trim();
 const count=Number($("questionCount").value);
 if(mode==="exam"&&(!Number.isInteger(count)||count<1||count>200))throw new Error("أدخل عددًا من 1 إلى 200 سؤال.");
 if(mode==="ask"&&!question)throw new Error("اكتب سؤالك أولًا.");
 if(mode==="summary"){latestSummary="";$("summarySavePanel").hidden=true;}
 setBusy(true);$("aiOutput").textContent="جارٍ تجهيز طلبك...";
 try{
  const {data,error}=await client.functions.invoke("study-assistant",{body:{document_id:selectedDocument.id,mode,question,question_count:mode==="exam"?count:undefined}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  if(mode==="exam"){renderExam(data);return;}
  const resultText=typeof data?.result==="string"?data.result:JSON.stringify(data?.result,null,2);
  $("aiOutput").textContent=resultText;
  if(mode==="summary"){
   latestSummary=resultText;
   $("summarySavePanel").hidden=false;
  }
 }finally{setBusy(false);}
}
document.addEventListener("DOMContentLoaded",async()=>{
 try{
  await Auth.ready;user=await Auth.getCurrentUser();if(!user){location.href="./login";return;}
  $("userAvatar").textContent=(user.name||"ط").charAt(0);
  const {data:activeAttempts}=await client.from("exam_attempts").select("id").eq("user_id",user.id).eq("status","in_progress");
  for(const attempt of (activeAttempts||[])){await client.functions.invoke("study-assistant",{body:{mode:"abandon",attempt_id:attempt.id}});}
  await loadDocuments();
  await loadSummaryFolders();
 }catch(error){say(error.message||"تعذر تحميل الصفحة.",true);}
 $("pdfFile").addEventListener("change",async e=>{try{await uploadPdf(e.target.files?.[0]);}catch(error){say(error.message||"تعذر رفع الملف.",true);}finally{e.target.value="";}});
 $("summaryButton").addEventListener("click",()=>requestAI("summary").catch(e=>say(e.message,true)));
 $("saveSummaryButton").addEventListener("click",()=>saveCurrentSummary().catch(e=>say(e.message,true)));
 $("downloadSummaryButton").addEventListener("click",printCurrentSummary);
 $("createSummaryFolderButton").addEventListener("click",async()=>{const name=prompt("اكتب اسم المجلد الجديد");if(!name?.trim())return;try{const {data,error}=await client.from("study_summary_folders").insert({user_id:user.id,name:name.trim()}).select("id,name").single();if(error)throw error;const option=document.createElement("option");option.value=data.id;option.textContent=data.name;$("summaryFolderSelect").append(option);$("summaryFolderSelect").value=data.id;say("تم إنشاء المجلد.");}catch(error){say(error.message,true);}});
 $("askButton").addEventListener("click",()=>requestAI("ask").catch(e=>say(e.message,true)));
 $("generateExamButton").addEventListener("click",()=>requestAI("exam").catch(e=>say(e.message,true)));
 $("logoutButton").addEventListener("click",()=>Auth.logout());
 $("menuButton").addEventListener("click",()=>{$("sidebar").classList.toggle("open");});
});
})();