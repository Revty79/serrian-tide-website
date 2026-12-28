import type {ArtworkPackage,PackageAsset} from "./artwork-package";

/** Bind the whole source of an illustration as well as the existing tile layout. */
export function constructionArtworkPin(asset:PackageAsset) {
 const {id,version,slicing:{framePixels,columns,rows}}=asset;
 return {id,version,framePixels,columns,rows,
  ...(asset.mapImage?{image:{width:asset.width,height:asset.height}}:{})};
}

/** Only the new, unpublished definitions follow an explicitly edited asset.
 * Both committed collection versions and placed-map pins remain untouched. */
export function reviseConstructionArtwork(current:ArtworkPackage,base:ArtworkPackage,next:PackageAsset):ArtworkPackage{
 if(current.collection.id!==base.collection.id)throw Error("Keep this update bound to its original collection.");
 if(current.version!==2)throw Error("Choose a construction collection update.");
 const prior=base.assets.find(a=>a.id===next.id);if(!prior)throw Error("This artwork is outside the original collection update. Retain the draft and prepare a complete package.");
 const asset={...next,version:prior.version+1};
 return{...current,assets:current.assets.map(a=>a.id===asset.id?asset:a),constructions:current.constructions.map(d=>{
  if(!d.document.artwork.some(a=>a.id===asset.id))return d;
  const original=base.version===2?base.constructions.find(p=>p.id===d.id):undefined;
  return{...d,version:Math.max(d.version,(original?.version??0)+1),document:{...d.document,artwork:d.document.artwork.map(a=>a.id===asset.id?constructionArtworkPin(asset):a)}};
 })};
}
