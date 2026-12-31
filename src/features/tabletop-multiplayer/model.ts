export type LiveStamp = { session: number; revision: number; scene?: number };
export type Physical = "allow" | "confirm" | "website";
export type Mode = Physical | "inherit";
export const policyLabel = {
  inherit: "Use Session setting",
  allow: "Accept physical rolls",
  confirm: "Confirm physical rolls first",
  website: "Website rolls only",
} satisfies Record<Mode, string>;
export type ResponseInput = {
  idempotencyKey: string;
  method: "random" | "entered";
  enteredTotal?: number | null;
} & ({ kind:"general"; visibility:"table"|"private"; label?:string } |
     { kind:"called"|"high"; requestId:number });
export type Submission = {
  player:number; scene?:number; encounter:number|null; input:ResponseInput; fingerprint:string;
};
export const sheetParts=["Health and Mana","Attributes","Skills","Inventory and equipment","Spells and abilities"] as const;
export type Part=typeof sheetParts[number];
export type Audience = {people:{id:number;owner:string;since?:string}[];since?:string;enabled?:boolean;policy?:number;parts?:Part[]};
export type Policy = {mode: Mode};
export type Review = {accepted:boolean; roll?:number};
export type Channels = {
  pause: {paused:boolean;scenes?:number[];characters?:number[]}; physical: Policy; audience: Audience; submission: Submission; review: Review;
};
export type Channel = keyof Channels;
export type Decision<K extends Channel> = {
  actor: string; revision:number; details:Channels[K]; subject:string; at:string;
};
export function physicalMode(session?:Mode, personal?:Mode):Physical {
  if (personal && personal !== "inherit") return personal;
  return session && session !== "inherit" ? session : "allow";
}
export function canCommit(paused:boolean, current:number, submitted:number) {
  return !paused && current === submitted;
}
export type LiveIntent=LiveStamp & {key:string};
