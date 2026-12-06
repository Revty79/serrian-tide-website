import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import figures from "../data/sprites/movement-v1/manifest.json";
import parts from "../data/sprites/movement-v1/components.json";
import wardrobe from "../data/sprites/movement-v1/wardrobe.json";
import compact from "../data/sprites/movement-v1/compact-wardrobe.json";
import defaults from "../data/sprites/movement-v1/official-defaults.json";
import { reviewedRaceFormFamilies, reviewedRaceScalePalette, reviewedRaceSpriteFoundation } from "../src/features/appearances/appearance-target";
import { artworkPackageV3 } from "../src/features/map-rendering/artwork-package";

type CatalogIdentity = { id: number; is_system_canon: boolean; source_system: string | null };
type Race = CatalogIdentity & { name: string; size: string; parent_race_id: number | null; physical_description: string; physical_characteristics: string; anatomy_json: unknown };
type Creature = CatalogIdentity & { canonical_id: string; canonical_name: string; size: string; family: string; creature_type: string; description: string };
type Equipment = CatalogIdentity & { canonical_id: string; name: string; equipment_group: string; category: string; subtype: string; family: string; description: string };
type Form = { key: string; name: string; description: string };
type Catalog = {
  ledger: number;
  races: Race[];
  raceForms: (Form & { race_id: number; transformation_json: unknown; mechanics_json: unknown; access_mode: string })[];
  raceMovement: { race_id: number; movement_mode: string }[];
  creatures: Creature[];
  creatureForms: (Form & { creature_id: number })[];
  creatureMovement: { creature_id: number; variant_id: number | null; movement_mode: string }[];
  equipment: Equipment[];
  equipmentLocations: { item_id: number; location_code: string; location_name: string }[];
  equipmentWeapons: { item_id: number; weapon_type: string; handedness: string }[];
  appearances?: { race_id: number | null; creature_id: number | null; item_id?: number | null; document: unknown }[];
};

const assets = [figures, parts, wardrobe, compact].flatMap(manifest => artworkPackageV3.parse(manifest).assets);
const bodyAndParts = new Map(assets.map(asset => [path.basename(asset.file.path, ".png"), asset]));
const itemDefaults: Readonly<Record<string, string[]>> = defaults.equipment;
const creatureDefaults: Readonly<Record<string, string>> = defaults.creatures;
const formDefaults: Readonly<Record<string, string>> = defaults.raceForms;
const cell = (value: string) => value.replaceAll("|", "\\|").replace(/\s+/g, " ").trim() || "Unspecified";

function nameFor(key: string) {
  const item = bodyAndParts.get(key);
  if (!item) throw new Error(`No reviewed directional asset matches ${key}.`);
  return item.name;
}

function visualRole(item: Equipment, locations: string[], handedness: string[]) {
  if (locations.length > 0) return locations.join(", ");
  if (handedness.length > 0 || item.equipment_group === "weapon") return "Held gear. Review the profile and grip.";
  if (item.category === "Clothing" || item.category === "Accessory") return "Worn layer. Review the fitting location.";
  return "Review whether this equipment should be visible when used.";
}

async function main() {
  const file = process.argv[2] ?? "artifacts/sprite-appearances/corrective-catalog-audit.json";
  const audit: Catalog = JSON.parse(await readFile(file, "utf8"));
  const assigned = audit.appearances ?? [];
  const races = audit.races.map(race => {
    const family = reviewedRaceSpriteFoundation(race.name, race.source_system, race.is_system_canon)?.bodyFamily ?? null;
    const bodies = assets.filter(entry => entry.sprite.bodyFamily === family && entry.sprite.kind === "body");
    const components = assets.filter(entry => entry.sprite.kind === "layer" && entry.sprite.bodyFamily === family);
    const baseMovement = [...new Set(audit.raceMovement.filter(row => row.race_id === race.id).map(row => row.movement_mode))];
    const forms = audit.raceForms.filter(form => form.race_id === race.id);
    const specialized = reviewedRaceFormFamilies(forms.map(form => form.key));
    return {
      name: race.name, canon: race.is_system_canon, size: race.size, recordedPhysicalDescription: race.physical_description,
      recordedPhysicalCharacteristics: race.physical_characteristics, anatomy: race.anatomy_json, baseMovement,
      reviewedFamily: family, lineagePalette: reviewedRaceScalePalette(race.name) ?? null,
      wearableLocations: ["Head, torso and limbs where the saved body anatomy and item permit."],
      foundations: bodies.map(body => ({ label: body.name, tags: body.tags, alignment: body.sprite.alignment, locomotion: body.sprite.locomotion })),
      components: components.map(part => ({ label: part.name, alignment: part.sprite.alignment, category: part.sprite.kind === "layer" && part.sprite.component })),
      savedAssignment: assigned.find(entry => entry.race_id === race.id)?.document ?? null,
      forms: forms.map(form => ({
        ...form, family: specialized.find(entry => entry.formKey === form.key)?.bodyFamily ?? null,
        starter: Object.hasOwn(formDefaults, form.key) ? nameFor(formDefaults[form.key]) : null,
      })),
      gaps: [
        ...(!bodies.length ? ["Body foundation"] : []),
        ...(!components.some(entry => entry.sprite.kind === "layer" && entry.sprite.component === "hair") ? ["Hairstyles or anatomy-specific equivalents"] : []),
        ...(!components.some(entry => entry.sprite.kind === "layer" && entry.sprite.component === "coloration") ? ["Independent skin, fur or scale palettes"] : []),
        ...(!components.some(entry => entry.sprite.kind === "layer" && entry.sprite.component === "clothing") ? ["Independent clothing choices"] : []),
        "Review individual features, markings, additional physiques and item fits against the saved race description.",
      ],
    };
  });
  const creatures = audit.creatures.map(creature => {
    const slug = creature.is_system_canon && Object.hasOwn(creatureDefaults, creature.canonical_id) ? creatureDefaults[creature.canonical_id] : null;
    const matching = assets.find(asset => asset.sprite.kind === "complete" && asset.name.toLowerCase() === creature.canonical_name.toLowerCase());
    return {
      identity: creature.canonical_id, name: creature.canonical_name, canon: creature.is_system_canon, size: creature.size, family: creature.family,
      type: creature.creature_type, recordedDescription: creature.description,
      movement: audit.creatureMovement.filter(row => row.creature_id === creature.id && row.variant_id === null).map(row => row.movement_mode),
      forms: audit.creatureForms.filter(row => row.creature_id === creature.id),
      savedAssignment: assigned.find(entry => entry.creature_id === creature.id)?.document ?? null,
      reviewedMigrationDefault: slug && nameFor(slug), matchingApprovedSheet: matching?.name ?? null,
      review: slug ? "Exact icon default on a matching unassigned canon record" : matching ? "Select this matching sheet after authorization" : "Review reusable body family or produce a distinct sheet",
    };
  });
  const equipment = audit.equipment.map(item => {
    const locations = audit.equipmentLocations.filter(entry => entry.item_id === item.id).map(entry => entry.location_name);
    const weaponProfiles = audit.equipmentWeapons.filter(entry => entry.item_id === item.id);
    const variants = item.is_system_canon && Object.hasOwn(itemDefaults, item.canonical_id) ? itemDefaults[item.canonical_id] : [];
    return {
      identity: item.canonical_id, name: item.name, canon: item.is_system_canon, group: item.equipment_group, category: item.category,
      subtype: item.subtype, family: item.family, recordedDescription: item.description, locations, weaponProfiles,
      visualRole: visualRole(item, locations, weaponProfiles.map(entry => entry.handedness)),
      savedAssignment: assigned.find(entry => entry.item_id === item.id)?.document ?? null,
      reviewedVariants: variants.map(slug => {
        const asset = bodyAndParts.get(slug)!;
        const sprite = asset.sprite;
        return { name: asset.name, bodyFamily: sprite.bodyFamily, alignment: sprite.alignment, slot: sprite.kind === "layer" ? sprite.equipment?.slot : undefined };
      }),
      gap: variants.length ? "Review additional anatomies and fitting variants" : "No reviewed default. Assign compatible artwork if visually useful.",
    };
  });
  const destination = path.dirname(file);
  const output = { sourceLedger: audit.ledger, races, creatures, equipment };
  await writeFile(path.join(destination, "sprite-production-inventory.json"), JSON.stringify(output, null, 2) + "\n");
  const sections = [
    "# Serrian Tide sprite production inventory",
    `Read-only DEV catalog snapshot at migration ledger ${audit.ledger}. Matching package defaults and saved assignments are listed separately. Size, anatomy, equipment and form permissions come from their saved definitions.`,
    "## Playable races",
    "| Race | Size and family | Animated foundations | Forms | Artwork gaps |",
    "| --- | --- | --- | --- | --- |",
    ...races.map(race => `| ${cell(race.name)} | ${cell(race.size)} · ${race.reviewedFamily ?? "Review required"} | ${cell(race.foundations.map(body => body.label).join(", "))} | ${cell(race.forms.map(form => `${form.name} (${form.starter ?? "individual artwork"})`).join(", "))} | ${cell(race.gaps.join(". "))} |`),
    "\n## Creature definitions",
    "| Creature | Actual family and size | Artwork | Production requirement |",
    "| --- | --- | --- | --- |",
    ...creatures.map(creature => `| ${cell(creature.name)} | ${cell(creature.family)} · ${cell(creature.size)} | ${creature.savedAssignment ? "Saved" : cell(creature.reviewedMigrationDefault ?? creature.matchingApprovedSheet ?? "Unassigned")} | ${cell(creature.review)} |`),
    "\n## Equipment definitions",
    "| Equipment | Category | Location or visual role | Directional variants |",
    "| --- | --- | --- | --- |",
    ...equipment.map(entry => `| ${cell(entry.name)} | ${cell(entry.category)} | ${cell(entry.visualRole)} | ${cell(entry.reviewedVariants.map(variant => variant.name).join(", ") || entry.gap)} |`),
  ];
  await writeFile(path.join(destination, "sprite-production-inventory.md"), sections.join("\n") + "\n");
  console.log(JSON.stringify({ raceRecords: races.length, missingRaceFoundations: races.filter(race => !race.foundations.length).length, creatureRecords: creatures.length, equipmentRecords: equipment.length, officialSpriteSheets: assets.length }));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
