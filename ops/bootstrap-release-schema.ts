/** Exact reviewed release identities. No range or inferred future-schema trust. */
export function bootstrapReleaseSupported(journal:{entries:{tag:string}[]}){
 const tags:Record<number,string>={162:"0161_atlas_expanded_numerical_terrain",163:"0162_atlas_source_rights",164:"0163_atlas_refinement_expansion",165:"0164_atlas_crossing_refinement",166:"0165_atlas_shared_relief",167:"0166_atlas_shared_erosion",168:"0167_atlas_source_capacity",173:"0172_world_continuity_unit_updates",174:"0173_world_pixel_maps",175:"0174_artwork_library",176:"0175_artwork_draft_forward_repair",177:"0176_large_map_windows",178:"0177_map_geographic_construction",179:"0178_map_settlement_structures",180:"0179_connected_maps_and_construction",181:"0180_map_floor_plans",182:"0181_map_levels"};
 return tags[journal.entries.length]!==undefined&&Object.entries(tags).every(([count,tag])=>Number(count)>journal.entries.length||journal.entries[Number(count)-1]?.tag===tag);
}
