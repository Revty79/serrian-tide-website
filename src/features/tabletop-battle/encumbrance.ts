/** A partial increment has no published rounding rule. Keep it explicit. */
export function movementPercent(load:number,capacity:number):number|null {
  if(!Number.isFinite(load)||load<0||!Number.isFinite(capacity)||capacity<0)return null;
  if(load<=capacity)return 100;
  if(load>=capacity*1.5)return 0;
  const steps=(load-capacity)*10/capacity;
  if(Math.abs(steps-Math.round(steps))>1e-9)return null;
  return Math.max(0,100-20*Math.round(steps));
}
