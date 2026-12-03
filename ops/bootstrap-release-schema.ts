/** Exact reviewed release identities. No range or inferred future-schema trust. */
export function bootstrapReleaseSupported(journal:{entries:{tag:string}[]}){
 const tags:Record<number,string>={162:"0161_atlas_expanded_numerical_terrain",163:"0162_atlas_source_rights",164:"0163_atlas_refinement_expansion",165:"0164_atlas_crossing_refinement",166:"0165_atlas_shared_relief",167:"0166_atlas_shared_erosion",168:"0167_atlas_source_capacity",173:"0172_world_continuity_unit_updates",174:"0173_world_pixel_maps"};
 return tags[journal.entries.length]!==undefined&&tags[journal.entries.length]===journal.entries.at(-1)?.tag;
}
