import test from "node:test";
import assert from "node:assert/strict";
import visionHandler from "../api/vision-study.js";
import studyHandler from "../api/nvidia-study.js";

function jsonResponse(){
 let status=0,payload=null;
 return {setHeader(){},status(value){status=value;return this;},json(value){payload=value;return this;},get statusCode(){return status;},get payload(){return payload;}};
}

async function withStudyEnv(run){
 const keys=["CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","SUPABASE_SERVICE_ROLE_KEY"];
 const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 const originalFetch=globalThis.fetch;
 process.env.CLOUDFLARE_ACCOUNT_ID="test-account";
 process.env.CLOUDFLARE_API_TOKEN="test-token";
 process.env.SUPABASE_SERVICE_ROLE_KEY="test-service-role";
 try{return await run((handlerFetch)=>{globalThis.fetch=handlerFetch;});}
 finally{
  globalThis.fetch=originalFetch;
  for(const key of keys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
 }
}

test("photo OCR endpoint authenticates, sends images to Cloudflare Vision, and returns extracted text",async()=>{
 await withStudyEnv(async setFetch=>{
  let requestBody=null;
  setFetch(async(url,options={})=>{
   if(String(url).includes("/auth/v1/user"))return Response.json({id:"test-user"});
   if(String(url).includes("/rpc/consume_ai_api_rate_limit"))return Response.json(true);
   requestBody=JSON.parse(options.body);
   return Response.json({choices:[{message:{content:"عنوان الدرس\nالنص المستخرج"}}]});
  });
  const response=jsonResponse();
  await visionHandler({method:"POST",headers:{authorization:"Bearer test-jwt"},body:{images:["data:image/jpeg;base64,SGVsbG8="],lesson:{grade:"الثاني الثانوي",term:"الأول",subject:"الفيزياء",topic:"الحركة"}}},response);
  assert.equal(response.statusCode,200);
  assert.match(response.payload.text,/النص المستخرج/);
  assert.equal(requestBody.model,"@cf/meta/llama-4-scout-17b-16e-instruct");
  assert.equal(requestBody.messages[0].content[1].type,"image_url");
 });
});

test("topic summary searches Cloudflare Web Search, grounds GLM, and streams verified sources",async()=>{
 await withStudyEnv(async setFetch=>{
  let modelRequest=null,searchRequest=null;
  setFetch(async(url,options={})=>{
   const target=String(url);
   if(target.includes("/auth/v1/user"))return Response.json({id:"test-user"});
   if(target.includes("/rpc/consume_ai_api_rate_limit"))return Response.json(true);
   if(target.endsWith("/ai/websearch/")){
    searchRequest={url:target,body:JSON.parse(options.body)};
    return Response.json({items:[{title:"مصدر تعليمي",url:"https://example.edu/lesson",description:"شرح الدرس وتعريفاته"}]});
   }
   modelRequest=JSON.parse(options.body);
   const event='data: {"choices":[{"delta":{"content":"ملخص الدرس"}}]}\\n\\ndata: [DONE]\\n\\n';
   return new Response(event,{headers:{"Content-Type":"text/event-stream"}});
  });
  let output="";
  const response={setHeader(){},on(){},write(chunk){output+=Buffer.from(chunk).toString();},end(){},status(code){this.statusCode=code;return this;},json(value){this.payload=value;return this;}};
  await studyHandler({method:"POST",headers:{authorization:"Bearer test-jwt"},body:{mode:"lesson-summary",text:"",lesson:{grade:"الثاني الثانوي",term:"الأول",subject:"الفيزياء",topic:"الحركة بعجلة منتظمة"}}},response);
  assert.equal(response.statusCode,200);
  assert.match(searchRequest.url,/\\/ai\\/websearch\\/$/);
  assert.equal(searchRequest.body.provider,"ceramic");
  assert.equal(searchRequest.body.options.gateway.id,"default");
  assert.match(searchRequest.body.query,/الحركة بعجلة منتظمة/);
  assert.equal(modelRequest.model,"@cf/zai-org/glm-4.7-flash");
  assert.match(modelRequest.messages[1].content,/الثاني الثانوي/);
  assert.match(modelRequest.messages[1].content,/شرح الدرس وتعريفاته/);
  assert.match(output,/ملخص الدرس/);
  assert.match(output,/efham_sources/);
  assert.match(output,/https:\\/\\/example.edu\\/lesson/);
 });
});
