import {GoogleGenerativeAI} from '@google/generative-ai';
const retryAt=new Map<string,number>();const lastLog=new Map<string,number>();

function providerModel(){
  const key=process.env.GEMINI_API_KEY;
  if(!key)throw new Error('GEMINI_API_KEY is not configured');
  return new GoogleGenerativeAI(key).getGenerativeModel({model:process.env.GEMINI_MODEL??'gemini-3.8-flash'});
}
function reportFailure(feature:string,error:unknown){
  const value=error instanceof Error?error.message:String(error);
  const cause=error instanceof Error?(error as Error&{cause?:{code?:string;name?:string}}).cause:undefined;
  const safe=value.replace(/AIza[\w-]{20,}/g,'[redacted]').replace(/(key|token|authorization)=([^\s&]+)/gi,'$1=[redacted]').slice(0,300);
  retryAt.set(feature,Date.now()+10_000);const now=Date.now();if(now-(lastLog.get(feature)??0)<30_000)return;lastLog.set(feature,now);
  console.error(`[Gemini] ${feature} failed; retry cooldown 10s`,{name:error instanceof Error?error.name:'UnknownError',cause:cause?.code??cause?.name,message:safe});
}
export async function askGemini(instruction:string,context:string,question:string,feature='Ask Match'){
  try{if((retryAt.get(feature)??0)>Date.now())throw new Error('Gemini request in provider cooldown');const result=await providerModel().generateContent(`${instruction}\nVERIFIED DATA:\n${context}\nREQUEST:\n${question}`,{timeout:12_000});return result.response.text().trim()}
  catch(error){reportFailure(feature,error);throw error}
}
export async function moderate(text:string){
  if(!process.env.GEMINI_API_KEY)return{approved:!/(kill yourself|\b(?:idiot|moron)\b|\b(?:nazi|terrorist)\b)/i.test(text),reason:'development_fallback'};
  const result=await askGemini('Classify the user message for targeted harassment, hate, threats, explicit sexual content, or encouragement of self harm. Return exactly APPROVE or REJECT.','',text,'chat moderation');
  return{approved:/^approve$/i.test(result),reason:'gemini'};
}
export async function ballCommentary(context:string){return askGemini('Write one short cricket commentary sentence grounded only in verified data. Never add player facts or match context.','',context,'ball commentary')}
