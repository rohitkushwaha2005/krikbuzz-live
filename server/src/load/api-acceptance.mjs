import dotenv from 'dotenv';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
dotenv.config({path:resolve(import.meta.dirname,'../../../.env')});
const base=process.env.API_URL??'http://127.0.0.1:4000';
const report=[];
async function call(path,{method='GET',body,token}={}){const r=await fetch(base+path,{method,headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});let data;try{data=await r.json()}catch{data=null}return{status:r.status,data}}
function check(name,actual,expected){report.push({name,status:actual,expected,passed:actual===expected})}
const health=await call('/api/health');check('health',health.status,200);
const stamp=Date.now(),email=`qa-${stamp}@example.test`,password=`Qa-${randomBytes(18).toString('base64url')}`;
const signup=await call('/api/auth/signup',{method:'POST',body:{name:'QA Fan',email,password}});check('signup',signup.status,201);
const badSignup=await call('/api/auth/signup',{method:'POST',body:{name:'x',email:'bad-email',password:'short'}});check('signup validation',badSignup.status,400);
const login=await call('/api/auth/login',{method:'POST',body:{email,password}});check('login',login.status,200);const fan=login.data?.token;
const invalidLogin=await call('/api/auth/login',{method:'POST',body:{email,password:'wrong'}});check('bad credentials',invalidLogin.status,401);
const matches=await call('/api/matches');check('matches',matches.status,200);
const match=await call('/api/matches/demo');check('match detail',match.status,200);
const badSince=await call('/api/matches/demo/balls?since=-1');check('invalid balls cursor',badSince.status,400);
const balls=await call('/api/matches/demo/balls?since=0');check('balls',balls.status,200);
const ballsSince10=await call('/api/matches/demo/balls?since=10');check('balls since cursor',ballsSince10.status,200);
const leaderboard=await call('/api/matches/demo/leaderboard');check('leaderboard',leaderboard.status,200);
const unauthorizedPrediction=await call('/api/matches/demo/predictions',{method:'POST',body:{innings:1,over:1,bucket:'6-10'}});check('prediction auth required',unauthorizedPrediction.status,401);
const unauthorizedChat=await call('/api/matches/demo/chat',{method:'POST',body:{text:'QA chat check'}});check('chat auth required',unauthorizedChat.status,401);
const chat=await call('/api/matches/demo/chat',{method:'POST',token:fan,body:{text:'QA runtime verification message'}});check('approved chat',chat.status,201);
const abusive=await call('/api/matches/demo/chat',{method:'POST',token:fan,body:{text:'kill yourself'}});check('fallback moderation rejects abusive text',abusive.status,422);
const chatBurst=await Promise.all(Array.from({length:4},(_,i)=>call('/api/matches/demo/chat',{method:'POST',token:fan,body:{text:`rate test ${i}`}}).then(x=>x.status)));check('chat 5 per 10 seconds limit',chatBurst.includes(429)?429:chatBurst.at(-1),429);
const chatHistory=await call('/api/matches/demo/chat');check('chat history',chatHistory.status,200);
const ask=await call('/api/matches/demo/ask',{method:'POST',body:{question:'What is the current score?'}});check('ask match',ask.status,200);
const unsupported=await call('/api/matches/demo/ask',{method:'POST',body:{question:'Which team won the 2011 World Cup?'}});check('unsupported ask refused',unsupported.status,200);
const fanSim=await call('/api/matches/demo/simulate',{method:'POST',token:fan});check('fan simulator denied',fanSim.status,403);
const adminLogin=await call('/api/auth/login',{method:'POST',body:{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}});check('admin login',adminLogin.status,200);
const adminToken=adminLogin.data?.token;
const adminSim=await call('/api/matches/demo/simulate',{method:'POST',token:adminToken});check('admin simulator',adminSim.status,200);
const adminStatus=await call('/api/admin/status',{token:adminToken});check('admin status',adminStatus.status,200);
let predictionResult='not available within wait';
if(fan){const deadline=Date.now()+18000;while(Date.now()<deadline){const m=(await call('/api/matches/demo')).data;const over=(m.currentOver??0)+1;const seq=Math.max(0,m.lastSeq-12);const recent=(await call(`/api/matches/demo/balls?since=${seq}`)).data?.balls??[];if(!recent.some(b=>b.innings===m.currentInnings&&b.over===over)){const p=await call('/api/matches/demo/predictions',{method:'POST',token:fan,body:{innings:m.currentInnings,over,bucket:'6-10'}});predictionResult=p.status;if(p.status===201){const duplicate=await call('/api/matches/demo/predictions',{method:'POST',token:fan,body:{innings:m.currentInnings,over,bucket:'0-5'}});check('duplicate prediction rejected',duplicate.status,409)}break}await new Promise(r=>setTimeout(r,150))}}
report.push({name:'valid prediction',status:predictionResult,expected:201,passed:predictionResult===201});
console.log(JSON.stringify(report,null,2));if(report.some(x=>!x.passed))process.exitCode=1;
