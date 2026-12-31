import type {WornArmorRuntimeContext as Armor} from "./equipment-state";

const key=(value:string)=>value.normalize("NFC").trim().replace(/\s+/g," ").toLowerCase();

// A single legacy piece remains usable without an assigned mechanical layer.
export function distinctLayers(pieces:readonly Armor[]) {
  if(pieces.some(piece=>piece.activeQuantity!==1))return false;
  if(pieces.length<2)return true;
  const names=pieces.map(piece=>key(piece.layer??""));
  return names.every(Boolean)&&new Set(names).size===pieces.length;
}
export function combinedArmor(pieces:readonly Armor[]){
  if(!distinctLayers(pieces)||pieces.some(piece=>piece.baseSoak===null))return null;
  return pieces.reduce((sum,piece)=>sum+piece.baseSoak!,0);
}
export function checkWornLayers(pieces:readonly Armor[],changed:string){
  const piece=pieces.find(entry=>entry.ownershipKey===changed);
  if(!piece)return;
  if(piece.activeQuantity>1)throw new Error("Wear only one copy of "+piece.itemName+" on this layer.");
  const coverage=new Set(piece.coveredLocationKeys.map(key));
  for(const other of pieces){
    if(piece===other)continue;
    if(!coverage.size||!other.coveredLocationKeys.length)throw new Error("Check both pieces’ coverage before wearing them together.");
    if(other.coveredLocationKeys.some(location=>coverage.has(key(location)))&&!distinctLayers([piece,other])){
      throw new Error(piece.itemName+" and "+other.itemName+" cover the same part. Choose different protection layers or remove one piece.");
    }
  }
}
