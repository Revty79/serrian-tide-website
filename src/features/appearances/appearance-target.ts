import { z } from "zod";
import { spriteLayerOrder } from "./sprite-artwork";
import type { RaceSpriteFoundation } from "./sprite-appearance";

export const appearanceTargetKind = z.enum(["race", "character", "creature", "item"]);
export type AppearanceTarget = { kind: z.infer<typeof appearanceTargetKind>; id: number };

const reviewedFamilies: Readonly<Record<string, string>> = {
  Human: "humanoid", "Devout Human": "humanoid", "Scholarly Human": "humanoid", "Versatile Human": "humanoid", "Wayfaring Human": "humanoid",
  Elf: "elflike", "High Elf": "elflike", "Dark Elf": "elflike", "Night Elf": "elflike", "Moonshade Elf": "elflike", "Gold Elf": "elflike", "Grey Elf": "elflike", "Wild Elf": "elflike", "Harbinger Elf": "elflike",
  Dwarf: "stocky", "Hill Dwarf": "stocky", "Mountain Dwarf": "stocky", "Forge Dwarf": "stocky", "Deep Dwarf": "stocky",
  "Féarai Elf": "winged-elf", Gnome: "gnome", "Tinker Gnome": "gnome", "Trickwire Gnome": "gnome",
  Goblin: "goblin", Smallfolk: "smallfolk", "Half-Elf": "half-elven", "Half-Orc": "half-orcish",
  Orc: "orcish", "Naga Orang": "draconic", "Gold Naga Orang": "draconic", "Red Naga Orang": "draconic", "Black Naga Orang": "draconic", "Blue Naga Orang": "draconic", "Silver Naga Orang": "draconic", "Brass Naga Orang": "draconic", "Grey Naga Orang": "draconic",
  Changeling: "humanoid", "Shift-Folk": "humanoid", "Shift-Folk (Feline)": "humanoid", "Shift-Folk (Lupine)": "humanoid", "Shift-Folk (Ursine)": "humanoid", "Shift-Folk (Vulpine)": "humanoid",
};

const reviewedScalePalettes: Readonly<Record<string, string>> = {
  "Black Naga Orang": "Onyx", "Blue Naga Orang": "Cobalt", "Brass Naga Orang": "Brass",
  "Gold Naga Orang": "Gold", "Grey Naga Orang": "Gunmetal", "Red Naga Orang": "Crimson",
  "Silver Naga Orang": "Silver",
};

export function reviewedRaceScalePalette(name: string) {
  return Object.hasOwn(reviewedScalePalettes, name) ? reviewedScalePalettes[name] : undefined;
}

export function reviewedRaceSpriteFoundation(name: string, sourceSystem: string | null, isSystemCanon = false): RaceSpriteFoundation | null {
  if ((!isSystemCanon && sourceSystem !== "serrian-tide-race-sheet") || !Object.hasOwn(reviewedFamilies, name)) return null;
  return { version: 1, bodyFamily: reviewedFamilies[name], defaultBody: null, optionalComponents: [...spriteLayerOrder], forms: [] };
}

const reviewedFormFamilies: Readonly<Record<string, string>> = {
  "39dc0719389e2bd0c95baa876ef5592f": "quadruped", // Feline Animal Form
  "6d9a690df81bcc1d40fe0d3b9975863d": "bestial", // Feline Hybrid Form
  "b101b984042d7fb273a0fc85184d76e8": "bestial", // Lupine Hybrid Form
  "3e08515349b66e4f4d6d489601446237": "bestial", // Ursine Hybrid Form
  "e7f7ea87d9c780cc6493661a96551de0": "bestial", // Vulpine Hybrid Form
  "8189570514318e3362334860be75113f": "beast-form", // Feline Beast Form
  "f7ffe3f9ce84dfbe05565edc5cf521be": "beast-form", // Lupine Beast Form
  "ae507254fbe7bed991bc778698e640b8": "beast-form", // Ursine Beast Form
  "9287a4b388ef2a09b89b01f650a06497": "beast-form", // Vulpine Beast Form
  "530f7cfff8167a1255b7146683dfab91": "quadruped", // Wolf Form
  "bb9ce503c2cddee48b335668e728c5f3": "quadruped", // Bear Form
  "80fc7e8786d96022fd781c8ab53640bf": "quadruped", // Fox Form
};

export function reviewedRaceFormFamilies(formKeys: readonly string[]) {
  return formKeys.filter(key => Object.hasOwn(reviewedFormFamilies, key)).map(formKey => ({ formKey, bodyFamily: reviewedFormFamilies[formKey] }));
}
