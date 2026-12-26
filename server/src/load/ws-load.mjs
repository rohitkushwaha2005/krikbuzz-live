import WebSocket from 'ws';
const base=process.env.WS_URL??'ws://localhost:4000/ws?matchId=demo';
const clients=Number(process.env.CLIENTS??50), duration=Number(process.env.DURATION_MS??30000);
const api=(process.env.API_URL??'http://localhost:4000').replace(/\/$/,'');const snapshot=await fetch(`${api}/api/matches/demo`).then(r=>r.json());const since=snapshot.lastSeq??0;
const sockets=[], events=Array.from({length:clients},()=>[]), start=Date.now();
await Promise.all(Array.from({length:clients},(_,i)=>new Promise((resolve,reject)=>{const url=`${base}${base.includes('?')?'&':'?'}since=${since}`;const ws=new WebSocket(url);sockets.push(ws);ws.once('open',resolve);ws.once('error',reject);ws.on('message',data=>{try{const event=JSON.parse(String(data));if(event.type==='ball')events[i].push({seq:event.seq,latency:Date.now()-event.sentAt})}catch{}})})));
await new Promise(r=>setTimeout(r,duration));for(const ws of sockets)ws.close();
const all=new Set(events.flatMap(e=>e.map(x=>x.seq)));const baseline=[...events[0].map(x=>x.seq)];const missing=events.reduce((n,e)=>n+baseline.filter(seq=>!e.some(x=>x.seq===seq)).length,0);const duplicates=events.reduce((n,e)=>n+e.length-new Set(e.map(x=>x.seq)).size,0);const outOfOrder=events.reduce((n,e)=>n+e.slice(1).filter((x,i)=>x.seq<=e[i].seq).length,0);const latencies=events.flatMap(e=>e.map(x=>x.latency));
console.log(JSON.stringify({clients,durationMs:Date.now()-start,uniqueEvents:all.size,missingEvents:missing,duplicateEvents:duplicates,outOfOrderEvents:outOfOrder,maxEndToEndLatencyMs:Math.max(0,...latencies),deliverySuccessRate:baseline.length?((clients*baseline.length-missing)/(clients*baseline.length)):null},null,2));
