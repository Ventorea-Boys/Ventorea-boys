import requestGuard from "../lib/request-guard.cjs";
const { authorizeAndLimit } = requestGuard;
const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
export const config = { maxDuration: 120 };

function send(res,status,error){return res.status(status).json({error});}

export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return send(res,405,"طريقة الطلب غير مدعومة.");
 if(!await authorizeAndLimit(req,res,"cloudflare-vision",20,600))return;
 let body=req.body;
 if(typeof body==="string"){try{body=JSON.parse(body);}catch{return send(res,400,"صيغة الطلب غير صالحة.");}}
 const images=Array.isArray(body?.images)?body.images:[];
 const lesson=body?.lesson&&typeof body.lesson==="object"?body.lesson:{};
 if(images.length<1||images.length>4)return send(res,400,"ارفع من صورة واحدة إلى 4 صور.");
 if(images.some(image=>typeof image!=="string"||image.length>1500000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)))return send(res,400,"إحدى الصور غير صالحة أو حجمها كبير.");
 const accountId=process.env.CLOUDFLARE_ACCOUNT_ID,key=process.env.CLOUDFLARE_API_TOKEN;
 if(!accountId||!key)return send(res,503,"خدمة Cloudflare AI غير مفعّلة حاليًا.");
 const details=[lesson.grade,lesson.term,lesson.subject,lesson.topic].filter(value=>typeof value==="string"&&value.trim()).join("، ");
 const content=[{type:"text",text:"اقرأ صور صفحات درس دراسي باللغة العربية. استخرج النص التعليمي الظاهر بدقة وبنفس ترتيب الصور. احتفظ بالعناوين والتعريفات والقوانين والمعادلات والأرقام والأمثلة. لا تلخص ولا تضف معلومات ولا تخمن الكلمات غير الواضحة، واكتب [غير واضح] عند تعذر القراءة. بيانات الدرس إن توفرت: "+details}];
 for(const image of images)content.push({type:"image_url",image_url:{url:image}});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),100000);
 try{
  const upstream=await fetch("https://api.cloudflare.com/client/v4/accounts/"+accountId+"/ai/v1/chat/completions",{
   method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
   body:JSON.stringify({model:MODEL,stream:false,max_tokens:5000,temperature:0.1,messages:[{role:"user",content}]}),
   signal:controller.signal
  });
  const payload=await upstream.json().catch(()=>null);
  if(!upstream.ok){console.error("Cloudflare vision request failed",{status:upstream.status});return send(res,upstream.status===429?429:502,upstream.status===401||upstream.status===403?"رفض Cloudflare المفتاح أو صلاحياته.":"تعذر قراءة الصور من Cloudflare AI.");}
  const text=payload?.choices?.[0]?.message?.content;
  if(typeof text!=="string"||!text.trim())return send(res,502,"لم يتمكن نموذج الصور من استخراج نص واضح.");
  return res.status(200).json({text:text.trim()});
 }catch(error){
  console.error("Cloudflare vision error",{name:error?.name||"Error"});
  return send(res,502,controller.signal.aborted?"انتهت مهلة قراءة الصور. حاول بصور أقل أو أصغر.":"تعذر الوصول إلى خدمة قراءة الصور.");
 }finally{clearTimeout(timer);}
}
