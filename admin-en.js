(() => {
"use strict";
const ADMIN_EMAIL="yoyo.mohammed.zakarea@gmail.com";
const $=id=>document.getElementById(id);
const client=window.SupabaseClient;
const labels={
 session_started:"Started a session",
 account_created:"Created an account",
 profile_updated:"Updated profile",
 document_uploaded:"Uploaded a PDF",
 document_renamed:"Renamed a PDF",
 document_replaced:"Replaced a PDF",
 document_deleted:"Deleted a PDF",
 summary_requested:"Requested a summary",
 question_asked:"Asked AI a question",
 summary_saved:"Saved a summary",
 summary_deleted:"Deleted a summary",
 folder_created:"Created a summary folder",
 quiz_generated:"Generated a quiz",
 quiz_submitted:"Completed a quiz",
 quiz_abandoned:"Left a quiz",
 lesson_completed:"Completed a lesson"
};
let profiles=[],logs=[];
function setStatus(message,error=false){$("adminStatus").textContent=message;$("adminStatus").classList.toggle("error",error);}
function userMap(){return new Map(profiles.map(profile=>[profile.id,profile]));}
function describe(log){
 const parts=[];
 if(Number.isFinite(log.file_size_bytes))parts.push("File size "+(log.file_size_bytes/1048576).toFixed(1)+" MB");
 if(Number.isFinite(log.question_count))parts.push(log.question_count+" questions");
 if(Number.isFinite(log.score_percentage))parts.push("Score "+log.score_percentage+"%");
 return parts.join(" · ")||"—";
}
function render(){
 const selectedUser=$("userFilter").value,selectedEvent=$("eventFilter").value,term=$("searchFilter").value.trim().toLocaleLowerCase();
 const byId=userMap();
 const rows=logs.filter(log=>{
  const profile=byId.get(log.user_id),name=profile?.full_name||"Student";
  return (!selectedUser||log.user_id===selectedUser)&&(!selectedEvent||log.event_type===selectedEvent)&&(!term||name.toLocaleLowerCase().includes(term)||log.user_id.toLowerCase().includes(term));
 });
 const root=$("activityRows");root.replaceChildren();
 if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.className="admin-empty";td.textContent="No actions match this filter.";tr.append(td);root.append(tr);return;}
 rows.forEach(log=>{
  const tr=document.createElement("tr");
  const action=document.createElement("td"),badge=document.createElement("span");badge.className="admin-event";badge.textContent=labels[log.event_type]||"Action";action.append(badge);
  const userCell=document.createElement("td"),name=document.createElement("span"),id=document.createElement("small");name.className="admin-user-name";name.textContent=byId.get(log.user_id)?.full_name||"Student";id.className="admin-user-id";id.textContent=log.user_id.slice(0,8);userCell.append(name,id);
  const detail=document.createElement("td");detail.textContent=describe(log);
  const dateCell=document.createElement("td"),date=document.createElement("span");date.className="admin-time";date.textContent=new Date(log.created_at).toLocaleString("en-US");dateCell.append(date);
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
 setStatus("Loading activity...");
 const [profileResult,logResult]=await Promise.all([
  client.from("profiles").select("id,full_name,created_at").order("created_at",{ascending:false}).limit(500),
  client.from("admin_activity_logs").select("id,user_id,event_type,file_size_bytes,question_count,score_percentage,created_at").order("created_at",{ascending:false}).limit(500)
 ]);
 if(profileResult.error)throw profileResult.error;
 if(logResult.error)throw logResult.error;
 profiles=profileResult.data||[];logs=logResult.data||[];
 const userFilter=$("userFilter"),eventFilter=$("eventFilter");
 userFilter.replaceChildren();const allUsers=document.createElement("option");allUsers.value="";allUsers.textContent="All users";userFilter.append(allUsers);
 profiles.forEach(profile=>{const option=document.createElement("option");option.value=profile.id;option.textContent=(profile.full_name||"Student")+" · "+profile.id.slice(0,8);userFilter.append(option);});
 eventFilter.replaceChildren();const allEvents=document.createElement("option");allEvents.value="";allEvents.textContent="All actions";eventFilter.append(allEvents);
 Object.entries(labels).forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;eventFilter.append(option);});
 updateStats();render();setStatus("Activity log loaded.");
}
async function initialize(){
 try{
  await window.Auth.ready;
  const user=await window.Auth.getCurrentUser();
  if(!user){location.href="./login";return;}
  if((user.email||"").trim().toLowerCase()!==ADMIN_EMAIL){$("adminGate").textContent="You don't have permission to view this page.";return;}
  $("adminGate").hidden=true;$("adminContent").hidden=false;
  await loadData();
 }catch(error){$("adminGate").textContent="Could not load the admin page. "+(error?.message||"");$("adminGate").hidden=false;}
}
$("userFilter").addEventListener("change",render);
$("eventFilter").addEventListener("change",render);
$("searchFilter").addEventListener("input",render);
$("refreshButton").addEventListener("click",()=>loadData().catch(error=>setStatus(error.message||"Could not refresh the log.",true)));
$("logoutButton").addEventListener("click",()=>window.Auth.logout());
$("menuButton").addEventListener("click",()=>{$("sidebar").classList.toggle("open");});
initialize();
})();
