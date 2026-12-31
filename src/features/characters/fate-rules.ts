export const fatePolicies = ["full","half-up","half-down"] as const;
export type FatePolicy = typeof fatePolicies[number];

export function fatePolicy(value:unknown):FatePolicy {
  const policy=fatePolicies.find(option=>option===value);
  if(!policy)throw new Error("Choose how a 1d10 roll awards Fate Points.");
  return policy;
}
export function fateAward(face:number,policy:FatePolicy){
  if(!Number.isInteger(face)||face<1||face>10)throw new Error("Expected a d10 face.");
  switch(fatePolicy(policy)){
    case "full": return face;
    case "half-up": return Math.ceil(face/2);
    case "half-down": return Math.floor(face/2);
  }
}
export const fateLabels:Record<FatePolicy,string>={
  full:"Full roll", "half-up":"Half, rounded up", "half-down":"Half, rounded down",
};
