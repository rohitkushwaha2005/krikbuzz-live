export type MatchEvent={type:string;seq?:number;ball?:unknown;message?:unknown;text?:string;[key:string]:unknown};
type Listener=(event:MatchEvent)=>void;
type StatusListener=(connected:boolean)=>void;
type Subscription={event:Listener;status:StatusListener};

class MatchSocket {
  private socket?:WebSocket;
  private subscriptions=new Map<string,Set<Subscription>>();
  private reconnectTimer?:ReturnType<typeof setTimeout>;
  private closeTimer?:ReturnType<typeof setTimeout>;
  private retryMs=500;
  private lastSeq=0;
  private closeWhenOpen=false;
  private intentionallyClosing=false;

  subscribe(matchId:string,since:number,onEvent:Listener,onStatus:StatusListener){
    this.lastSeq=Math.max(this.lastSeq,since);
    const entries=this.subscriptions.get(matchId)??new Set<Subscription>();
    const subscription={event:onEvent,status:onStatus};entries.add(subscription);this.subscriptions.set(matchId,entries);
    if(this.closeTimer){clearTimeout(this.closeTimer);this.closeTimer=undefined}
    this.closeWhenOpen=false;
    if(!this.socket||this.socket.readyState===WebSocket.CLOSED)this.connect(matchId);
    else if(this.socket.readyState===WebSocket.CLOSING)this.scheduleReconnect(matchId);
    return()=>{
      const current=this.subscriptions.get(matchId);current?.delete(subscription);if(current?.size===0)this.subscriptions.delete(matchId);
      if(this.subscriptions.size>0)return;
      if(this.reconnectTimer){clearTimeout(this.reconnectTimer);this.reconnectTimer=undefined}
      if(!this.socket)return;
      if(this.socket.readyState===WebSocket.CONNECTING){this.closeWhenOpen=true;return}
      if(this.socket.readyState===WebSocket.OPEN){this.closeTimer=setTimeout(()=>{this.closeTimer=undefined;if(this.subscriptions.size===0&&this.socket?.readyState===WebSocket.OPEN){this.intentionallyClosing=true;this.socket.close(1000,'No match viewers')}} ,0)}
    };
  }

  private notifyStatus(connected:boolean){for(const group of this.subscriptions.values())for(const sub of group)sub.status(connected)}
  private url(matchId:string){const api=new URL(import.meta.env.VITE_API_URL??`${location.protocol}//${location.hostname}:4000`);return `${api.protocol==='https:'?'wss:':'ws:'}//${api.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${this.lastSeq}`}
  private connect(matchId:string){
    if(this.subscriptions.size===0||this.socket?.readyState===WebSocket.CONNECTING||this.socket?.readyState===WebSocket.OPEN)return;
    if(this.socket?.readyState===WebSocket.CLOSING){this.scheduleReconnect(matchId);return}
    this.intentionallyClosing=false;this.closeWhenOpen=false;
    let socket:WebSocket;try{socket=new WebSocket(this.url(matchId))}catch{this.scheduleReconnect(matchId);return}this.socket=socket;
    socket.onopen=()=>{if(this.socket!==socket)return;this.retryMs=500;if(this.closeWhenOpen||this.subscriptions.size===0){this.intentionallyClosing=true;socket.close(1000,'No subscribers');return}this.notifyStatus(true)};
    socket.onmessage=message=>{if(this.socket!==socket)return;let event:MatchEvent;try{event=JSON.parse(String(message.data)) as MatchEvent}catch{return}if(event.type==='ball'&&typeof event.seq==='number'){if(event.seq<=this.lastSeq)return;this.lastSeq=event.seq}for(const group of this.subscriptions.values())for(const sub of group)sub.event(event)};
    socket.onerror=()=>{if(this.socket===socket)this.notifyStatus(false)};
    socket.onclose=()=>{if(this.socket!==socket)return;this.socket=undefined;this.notifyStatus(false);if(!this.intentionallyClosing&&this.subscriptions.size>0)this.scheduleReconnect(matchId)};
  }
  private scheduleReconnect(matchId:string){if(this.reconnectTimer||this.subscriptions.size===0)return;this.reconnectTimer=setTimeout(()=>{this.reconnectTimer=undefined;if(this.subscriptions.size>0)this.connect(matchId)},this.retryMs);this.retryMs=Math.min(this.retryMs*2,15000)}
}

export const matchSocket=new MatchSocket();
