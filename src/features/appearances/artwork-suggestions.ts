import type { SpriteArtwork } from "./sprite-artwork";

type Equipment = NonNullable<Extract<SpriteArtwork,{kind:"layer"}>["equipment"]>;

export function suggestedEquippedArtwork(group: string | null | undefined, description: string): Equipment | undefined {
  const text = description.toLowerCase();
  if (!group) return undefined;
  if (/\b(shields?|bucklers?)\b/.test(text)) return { slot:"off-hand",state:"wielded" };
  if (group === "weapon" || /\b(tools?|staff|swords?|axes?)\b/.test(text)) return { slot:"main-hand",state:"wielded" };
  if (/\b(helms?|helmets?|hoods?|hats?|crowns?)\b/.test(text)) return { slot:"head",state:"worn",occludes:["hair"] };
  if (/\b(gloves?|gauntlets?)\b/.test(text)) return { slot:"hands",state:"worn" };
  if (/\b(boots?|sandals?|shoes?)\b/.test(text)) return { slot:"feet",state:"worn" };
  if (/\b(leggings?|greaves?|trousers?)\b/.test(text)) return { slot:"legs",state:"worn" };
  if (/\b(cloaks?|capes?|backpacks?|packs?|quivers?)\b/.test(text)) return { slot:"back",state:"worn" };
  if (/\b(belts?|pouches?)\b/.test(text)) return { slot:"waist",state:"worn" };
  if (group === "armor" || /\b(shirts?|clothes|clothing|coats?|jackets?|tunics?)\b/.test(text)) return { slot:"torso",state:"worn" };
  if (/\b(accessories|containers?|amulets?|necklaces?)\b/.test(text)) return { slot:"torso",state:"equipped" };
  return undefined;
}

export function suggestedCreatureArtwork(description: string): { family:string; locomotion:SpriteArtwork["locomotion"] } {
  const text = description.toLowerCase();
  if (/\b(snakes?|serpents?|limbless|slither|worms?)\b/.test(text)) return {family:"serpentine",locomotion:"slither"};
  if (/\b(arachnid|spiders?|scorpions?)\b/.test(text)) return {family:"arachnid",locomotion:"crawl"};
  if (/\b(primates?|apes?|monkeys?|knucklewalk)\b/.test(text)) return {family:"primate",locomotion:"primate"};
  if (/\b(avians?|birds?|bats?|fly|flies|flying)\b/.test(text)) return {family:"flying",locomotion:"fly"};
  if (/\b(float|floating|hover)\b/.test(text)) return {family:"unusual",locomotion:"float"};
  if (/\b(canines?|felines?|wolves|wolf|bears?|quadrupeds?|pangolins?|horses?)\b/.test(text)) return {family:"quadruped",locomotion:"quadruped"};
  if (/\b(humanoids?|bipeds?)\b/.test(text)) return {family:"humanoid",locomotion:"walk"};
  return {family:"unusual",locomotion:"none"};
}
