import "server-only";
import {sql} from "drizzle-orm";
import {ordinaryExportObject,ordinaryMapGeography} from "@/features/worlds/pixel-map-geography";
import {type Tx,rows} from "@/features/tabletop-session/authority";
import type {Source} from "./source";

// Reference only the selected version's own associations. Current labels
// are scoped to its World. Campaign towns and shops have unrelated identities.
export async function worldDirectory(tx:Tx,world:string,source:Source,geography:string|null,context:string|null){
  const doc=ordinaryMapGeography(source.document,source.hidden,true);
  const layers=new Set(doc.layers.filter(l=>l.visible&&l.opacity>0).map(l=>l.id));
  const structures=doc.objects.filter(o=>o.structure&&layers.has(o.layer)&&ordinaryExportObject(o,source.hidden));
  const features=(doc.geography??[]).filter(f=>layers.has(f.layer));
  const links=new Map<string,string>();
  function link(id:string|null,kind:string){
    if(id&&!source.hidden.has(id))links.set(id,kind);
  }
  link(geography,"Map location");
  for(const f of features)link(f.geographyId,"Place");
  for(const o of structures){
    const s=o.structure!;
    link(s.geographyId,"Location");link(s.townId,"Town");link(s.placeId,"Place");link(s.shopId,"Shop");
  }
  const entries=await linkedLocations(tx,world,context,[...links.keys()],source.hidden);
  return {layers:layers.size,features:features.length,artwork:doc.artwork.length,images:doc.images?.length??0,
    ...entries,
    structures:structures.map(o=>({name:o.structure!.name,kind:o.structure!.classification,x:o.x,y:o.y})),
    family:doc.family,scale:doc.calibration,level:doc.level?.order,parent:doc.parent?.mapId};
}

type Place={id:string;name:string;kind:string;town:number|null;shop:number|null};
type Contact={id:string;name:string;role:string;place:string};

// Follow explicit World relationships one level down. A shop on another map
// with the same name is unrelated. Never open a visit or copy funds, inventory,
// residents or secrets to the party as a side effect of choosing a map.
async function linkedLocations(tx:Tx,world:string,context:string|null,ids:string[],hidden:Set<string>){
  const matches=ids.length?await rows<Place>(tx,sql`
    with roots as (select id from world_geography where world_id=${world} and archived_at is null
      and id=any(${sql.param(ids)}::text[])),
    relevant as (select id from roots
      union select p.geography_id from world_town_place p join roots r on r.id=p.town_id where p.world_id=${world}
      union select l.shop_id from world_shop_location l where l.world_id=${world} and l.removed_at is null
        and (l.town_id in (select id from roots) or l.place_id in (select id from roots))
        and (l.place_id is null or not (l.place_id=any(${sql.param([...hidden])}::text[]))))
    select g.id,g.name,case when t.geography_id is not null then 'Town' when s.geography_id is not null then 'Shop'
      when p.geography_id is not null then 'Place' else 'Location' end kind,
      m.town_id town,m.shop_id shop
    from relevant r join world_geography g on r.id=g.id
    left join world_settlement_profile t on t.geography_id=g.id and t.world_id=g.world_id
    left join world_shop s on s.geography_id=g.id and s.world_id=g.world_id
    left join world_town_place p on p.geography_id=g.id and p.world_id=g.world_id
    left join world_gameplay_mapping m on m.world_id=g.world_id and m.context_id=${context} and m.definition_id=g.id
      and m.family=case when t.geography_id is not null then 'town' when s.geography_id is not null then 'shop' else 'place' end
    where g.world_id=${world} and g.archived_at is null and not(g.id=any(${sql.param([...hidden])}::text[]))
    order by g.id in (select id from roots) desc,g.name,g.id limit 301`):[];
  const places=matches.slice(0,300);
  const contacts=places.length?await rows<Contact>(tx,sql`
    with people as (select v.entity_id,i.name from world_lore_head h
      join world_timeline t on t.id=h.timeline_id and t.is_primary
      join world_lore_version v on v.id=h.version_id join world_individual_version i on i.version_id=v.id
      where h.world_id=${world} and h.mode in ('authored','inherited','interpretation') and not v.archived and v.visibility='ordinary')
    select p.id,coalesce(i.name,r.name) name,p.role,g.name as place from world_place_person p
    join world_geography g on g.id=p.geography_id and g.world_id=p.world_id
    left join world_town_resident r on r.id=p.resident_id and r.world_id=p.world_id
    left join people i on i.entity_id=coalesce(p.individual_id,r.lore_id)
    where p.world_id=${world} and p.geography_id=any(${sql.param(places.map(p=>p.id))}::text[])
      and (p.resident_id is null or (r.id is not null and r.archived_at is null))
      and (i.name is not null or (r.name is not null and p.individual_id is null and r.lore_id is null))
    order by g.name,p.sort_order,p.id limit 301`):[];
  return {places:places.map(({kind,name,town,shop})=>({kind,name,town,shop})),
    contacts:contacts.slice(0,300),more:matches.length>300||contacts.length>300};
}
