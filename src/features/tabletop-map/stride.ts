import type { Waypoint } from "./motion-path";
import type { TableToken } from "./sprite-token";
import { clearStep, facing, stepVector } from "./travel";

export type Position = Pick<TableToken,"x"|"y">;
type Leg = { from: Waypoint; to: Waypoint; start: number; end: number };
export type Gait = { queue: Leg[]; began: number; landed: number };

export function idle(): Gait {
  return { queue: [], began: 0, landed: -Infinity };
}

export function advance(gait:Gait, now:number) {
  while (gait.queue.length && gait.queue[0].end <= now) gait.landed = gait.queue.shift()!.end;
}

// Never connect two positions just because they are neighbors. An unbroken
// chain of accepted, witnessed steps has to start at the prior snapshot.
export function reconcile(gait:Gait, old:TableToken, next:TableToken, now:number,
  columns:number, wrap:boolean, visible:Set<number>, stop:boolean) {
  advance(gait,now);
  const route=next.path??[];
  const prior=old.path?.[old.path.length-1];
  const start=prior?route.findIndex(p=>p.stamp===prior.stamp&&p.x===old.x&&p.y===old.y):-1;
  const end=route[route.length-1];
  const sees=(p:Position)=>visible.has(p.y*columns+p.x);
  const safe=(from:Position,to:Position)=>sees(from)&&clearStep(from,to,columns,wrap,sees);
  if(stop||start<0||end.x!==next.x||end.y!==next.y||
    gait.queue.some(leg=>!safe(leg.from,leg.to)||!route.some(p=>p.stamp===leg.from.stamp))) {
    gait.queue.length=0;
    return;
  }
  const added=route.length-start-1;
  if(!added)return;
  // Catch up to a late observer without cutting corners. A new command
  // arriving mid-step joins the same track and doesn't reset its clock.
  let time=gait.queue[gait.queue.length-1]?.end??now;
  if(!gait.queue.length&&now-gait.landed>200)gait.began=now;
  const duration=Math.min(300,Math.max(80,(1200-(time-now))/added));
  for(let i=start+1;i<route.length;i++){
    const from=route[i-1],to=route[i];
    if(!safe(from,to)){gait.queue.length=0;return;}
    gait.queue.push({from,to,start:time,end:time+duration});
    time+=duration;
  }
}

export function position(gait:Gait,token:TableToken,now:number,width:number,wrap:boolean) {
  advance(gait,now);
  const leg=gait.queue[0];
  if(!leg)return {x:token.x,y:token.y,direction:token.facing,moving:false};
  const d=stepVector(leg.from,leg.to,width,wrap);
  const left=(leg.end-now)/(leg.end-leg.start);
  return {x:leg.to.x-d.x*left,y:leg.to.y-d.y*left,direction:facing(d),moving:true};
}
