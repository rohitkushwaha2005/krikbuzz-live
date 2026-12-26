export type Delivery = { runs:number; extras:number; extraType?:'wide'|'no-ball'|'bye'|'leg-bye'; wicket?:boolean; dismissalType?:string };
export function tally(d:Delivery) { const totalRuns=d.runs+d.extras; const legal=d.extraType!=='wide'&&d.extraType!=='no-ball'; return {totalRuns,legal,wicket:Boolean(d.wicket)}; }
export function overs(balls:number) { return `${Math.floor(balls/6)}.${balls%6}`; }
export function runRate(runs:number,legalBalls:number) { return legalBalls ? Number((runs*6/legalBalls).toFixed(2)) : 0; }
export function bucket(runs:number):'0-5'|'6-10'|'11+' { return runs<=5?'0-5':runs<=10?'6-10':'11+'; }
export function points(predicted:string, actual:string) { const order=['0-5','6-10','11+']; const diff=Math.abs(order.indexOf(predicted)-order.indexOf(actual)); return diff===0?10:diff===1?3:0; }
export function randomDelivery():Delivery { const n=Math.random(); if(n<.08)return {runs:0,extras:1,extraType:'wide'}; if(n<.12)return {runs:0,extras:1,extraType:'no-ball'}; if(n<.16)return {runs:0,extras:1,extraType:'bye'}; if(n<.21)return {runs:0,extras:0,wicket:true,dismissalType:'bowled'}; const r=Math.random(); return {runs:r<.38?0:r<.67?1:r<.78?2:r<.83?3:r<.95?4:6,extras:0}; }
