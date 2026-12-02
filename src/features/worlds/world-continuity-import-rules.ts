import type {WorldSnapshotRow} from "./world-continuity-codec";
/** Preserve the existing authoring services' semantic constraints when selected
 * source definitions meet retained local relationships. No automatic merge. */
export function sourceImportRuleIssues(current:readonly WorldSnapshotRow[],incoming:readonly WorldSnapshotRow[],ids:ReadonlyMap<string,string>){
 const issues:string[]=[],identity=(id:unknown)=>typeof id==="string"?ids.get(id)??`incoming:${id}`:null;
 const geographies=new Map(current.filter(r=>r.tableName==="world_geography").map(r=>[String(r.payload.id),r.payload]));
 const changes=incoming.filter(r=>r.tableName==="world_geography");
 for(const row of changes)geographies.set(identity(row.payload.id)!,{...row.payload,id:identity(row.payload.id),parent_id:identity(row.payload.parent_id)});
 for(const row of changes){const node=geographies.get(identity(row.payload.id)!)!,name=String(node.name),seen=new Set<string>([String(node.id)]);let parent=node.parent_id,depth=0;
  while(parent){const id=String(parent),next=geographies.get(id);if(seen.has(id)){issues.push(`${name}: the selected update would create a geographic cycle with retained Campaign relationships. Review the accompanying parent changes.`);break;}if(++depth>64){issues.push(`${name}: the reviewed geographic ancestry exceeds the existing 64-parent limit.`);break;}seen.add(id);if(!next||!node.archived_at&&next.archived_at){issues.push(`${name}: select an available active parent or explicitly restore its definition first.`);break;}parent=next.parent_id;}
  if(node.archived_at&&[...geographies.values()].some(child=>child.parent_id===node.id&&!child.archived_at))issues.push(`${name}: move or archive its active geographic children before accepting this archive.`);
 }
 for(const row of incoming.filter(r=>r.tableName==="world_dating_system")){const old=current.find(r=>r.tableName===row.tableName&&r.payload.id===ids.get(String(row.payload.id)))?.payload;if(old?.referenced_at&&(old.epoch_year!==row.payload.epoch_year||old.numbering!==row.payload.numbering))issues.push(`${String(row.payload.name)}: this Campaign has already used the epoch and numbering. Retain/defer this change and create a separate reckoning through Chronology; existing dates cannot be reinterpreted.`);}
 const origin=incoming.find(r=>r.tableName==="world_day_reference")?.payload,existingOrigin=current.find(r=>r.tableName==="world_day_reference")?.payload;
 if(origin&&existingOrigin&&(origin.label!==existingOrigin.label||origin.description!==existingOrigin.description))issues.push("This Campaign has a different immutable elapsed-day origin. Retain/defer the source origin and its dependent dates; use a separate continuity when the origins cannot be reconciled by the existing calendar rules.");
 function target(table:string,id:unknown){const proposed=incoming.find(r=>r.tableName===table&&r.payload.id===id);return proposed?{payload:proposed.payload,source:true}: {payload:current.find(r=>r.tableName===table&&r.payload.id===ids.get(String(id)))?.payload,source:false};}
 for(const row of incoming.filter(r=>r.tableName==="world_chronology_preference"&&r.payload.default_dating_system_id)){const value=target("world_dating_system",row.payload.default_dating_system_id).payload;if(!value||value.archived_at)issues.push("Restore the proposed default dating system before accepting this default.");}
 for(const row of incoming.filter(r=>r.tableName==="world_calendar_preference"&&r.payload.default_version_id)){const version=target("world_calendar_version",row.payload.default_version_id);const calendar=version.source?target("world_calendar",version.payload?.calendar_id).payload:current.find(r=>r.tableName==="world_calendar"&&r.payload.id===version.payload?.calendar_id)?.payload;if(!version.payload||version.payload.archived_at||!calendar||calendar.archived_at)issues.push("Restore the proposed default Calendar and rules edition before accepting this default.");}
 return[...new Set(issues)];
}
