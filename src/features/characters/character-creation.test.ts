import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  canAccessSupernaturalSkillAtLevel,
  canAccessSpellAtLevel,
  characterAggregateToDraft,
  evaluateCharacterReadiness,
  getBaseInitiative,
  getCharacterManaProfiles,
  getCharacterBaseMagic,
  getCharacterMovementBaseValue,
  getCharacterSkillPointsById,
  getCharacterSkillRanks,
  getMovementInitiative,
  getCharacterSkillGroupKey,
  getCreationPurchasedSkillMaximum,
  getEffectiveSkillPoints,
  getRacialSkillGrant,
  getRaceAttributeCap,
  getSkillRank,
  getSkillUnlockThreshold,
  getSpecialAbilityRollTarget,
  isSkillAllowedByCampaign,
  reconcileRacialSkillAnchors,
  removeSkillAllocationDescendants,
} from "./character-rules";
import {
  CHARACTER_CREATION_TABS,
  getCharacterCreationTabs,
} from "./character-creation";
import type {
  CharacterAggregate,
  CharacterDraft,
  CharacterRaceAggregate,
  CharacterSkillReference,
} from "./models";
import { resolveRandomCharacterRaceId } from "./random-character";
import { RACE_SIZE_OPTIONS } from "@/db/race-schema";

function readSource(relativePath: string) {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

function skill(
  id: number,
  name: string,
  options: Partial<CharacterSkillReference> = {},
): CharacterSkillReference {
  return {
    id,
    name,
    classification: "standard",
    tier: 1,
    primaryAttribute: "STR",
    secondaryAttribute: null,
    definition: `${name} definition`,
    spellLevel: null,
    manaCost: null,
    spellDocumentJson: null,
    ...options,
  };
}

function race(skillLinks: CharacterRaceAggregate["skillLinks"] = []): CharacterRaceAggregate {
  return {
    race: {
      id: 4,
      name: "Tideborn",
      size: "Medium",
      baseMagic: 2,
      ageMin: 16,
      ageMax: 90,
      ageRangeText: "16-90",
      physicalDescription: "",
      racialQuirkName: "Tidal Memory",
      quirkSuccessEffect: "",
      quirkFailureEffect: "",
    },
    attributeCaps: [{ attributeKey: "Strength", maxValue: 42 }],
    movementModes: [{ movementMode: "Walk", baseValue: 3, notes: "" }],
    skillLinks,
  };
}

test("Race Size does not scale caps or Mana, and Base Magic 3 multiplies Skill Mana 5 to 15", () => {
  const catalog = [skill(1, "Spellcraft", { classification: "magic" }), skill(2, "Channeling", { classification: "magic" })];
  const draft = { skillAllocations: [
    { draftId: 1, skillId: 1, parentDraftId: null, points: 1 },
    { draftId: 2, skillId: 2, parentDraftId: null, points: 5 },
  ] };
  const character = { ...draft, attributes: { STR: 30, DEX: 31, CON: 32, INT: 33, WIS: 34, CHR: 35 } } as CharacterDraft;
  const originalAttributes = { ...character.attributes };
  const normalRanks = getCharacterSkillRanks(character, catalog, race());
  for (const size of RACE_SIZE_OPTIONS) {
    const ancestry = race(); ancestry.race.size = size; ancestry.race.baseMagic = 3;
    assert.equal(getRaceAttributeCap(ancestry, "STR"), 42);
    const [profile] = getCharacterManaProfiles(draft, catalog, ancestry);
    assert.equal(profile.sourceSkillPoints, 5); assert.equal(profile.baseMagic, 3); assert.equal(profile.manaPool, 15);
    assert.equal(getCharacterManaProfiles(draft, catalog, ancestry, 1)[0].manaPool, 16.25);
    assert.equal(getCharacterMovementBaseValue(ancestry.movementModes[0].baseValue), 3);
    assert.deepEqual(getCharacterSkillRanks(character, catalog, ancestry), normalRanks, `${size} does not scale Attribute-derived ranks`);
    assert.deepEqual(character.attributes, originalAttributes);
  }
});

test("Character Creation exposes the exact final tab sequence", () => {
  assert.deepEqual(CHARACTER_CREATION_TABS, [
    { id: "identity", label: "Identity" },
    { id: "appearance", label: "Appearance" },
    { id: "attributes", label: "Attributes" },
    { id: "skills", label: "Skills & Abilities" },
    { id: "story", label: "Story & Personality" },
    { id: "equipment", label: "Equipment" },
    { id: "god", label: "G.O.D." },
  ]);
  assert.deepEqual(
    getCharacterCreationTabs(false).map(({ label }) => label),
    ["Identity", "Appearance", "Attributes", "Skills & Abilities", "Story & Personality", "Equipment"],
  );
  const labels: readonly string[] = getCharacterCreationTabs(false).map(({ label }) => label);
  assert.equal(labels.includes("Race") || labels.includes("Review"), false);
});

test("Skill roots group by Attribute, Special Ability, and Other", () => {
  assert.equal(getCharacterSkillGroupKey(skill(1, "Athletics", { primaryAttribute: "DEX" })), "DEX");
  assert.equal(getCharacterSkillGroupKey(skill(2, "Night Sight", { classification: "Special Ability" })), "SPECIAL");
  assert.equal(getCharacterSkillGroupKey(skill(3, "Untethered", { primaryAttribute: null })), "OTHER");
});

test("Campaign systems and tier limits govern branches including racial grants", () => {
  const standard = skill(1, "Athletics");
  const tierTwo = skill(2, "Acrobatics", { tier: 2 });
  const special = skill(3, "Night Sight", { classification: "Special Ability" });
  assert.equal(isSkillAllowedByCampaign(standard, standard, ["Tier 1"]), true);
  assert.equal(isSkillAllowedByCampaign(tierTwo, standard, ["Tier 1"]), false);
  assert.equal(isSkillAllowedByCampaign(special, special, ["Tier 1"]), false);
  assert.equal(isSkillAllowedByCampaign(special, special, ["Tier 1"], true, true), false);
});

test("supernatural branches use system progression instead of ordinary Tier 2 and Tier 3 flags", () => {
  const roots = [
    ["Spellcraft", "Spellcraft", "spell"],
    ["Talismanism", "Talismanism", "spell"],
    ["Faith", "Faith", "spell"],
    ["Psionic Focus", "Psyonics", "psionic skill"],
    ["Resonant Performance", "Bardic Resonance", "reverberation"],
  ] as const;

  for (const [rootName, system, tierThreeClassification] of roots) {
    const root = skill(10, rootName, { classification: "magic access", tier: 1 });
    const tierTwo = skill(11, `${rootName} Branch`, {
      classification: "sphere",
      tier: 2,
    });
    const tierThree = skill(12, `${rootName} Power`, {
      classification: tierThreeClassification,
      tier: 3,
      spellLevel: "Apprentice",
    });
    const allowedSystems = ["Tier 1", system] as const;

    assert.equal(
      isSkillAllowedByCampaign(root, root, [system]),
      false,
      `${rootName} still requires the Campaign's Tier 1 root permission`,
    );
    assert.equal(
      isSkillAllowedByCampaign(tierTwo, root, allowedSystems),
      true,
      `${rootName} Tier 2 branches should use supernatural progression`,
    );
    assert.equal(
      isSkillAllowedByCampaign(tierThree, root, allowedSystems),
      true,
      `${rootName} Tier 3 branches should be left to Mana/mastery access`,
    );
  }
});

test("recursive racial anchors preserve their parent path and descendants prune together", () => {
  let nextDraftId = 10;
  const racial = race([{ skillId: 2, skillName: "Acrobatics", skillClassification: "standard", linkType: "racial", value: 2 }]);
  const anchored = reconcileRacialSkillAnchors(
    [],
    racial,
    [{ skillId: 2, relatedSkillId: 1, relationshipType: "parent", sortOrder: 0 }],
    () => nextDraftId++,
  );
  assert.deepEqual(anchored, [
    { draftId: 10, skillId: 1, parentDraftId: null, points: 0 },
    { draftId: 11, skillId: 2, parentDraftId: 10, points: 0 },
  ]);
  assert.deepEqual(removeSkillAllocationDescendants(anchored, 10), [anchored[0]]);
  assert.deepEqual(getRacialSkillGrant(racial, 2), { granted: true, minimum: 2 });
  assert.equal(getEffectiveSkillPoints(3, racial, 2), 5);
});

test("creation maxima, ranks, and roll targets retain final rules", () => {
  const standard = skill(1, "Athletics");
  const special = skill(2, "Night Sight", { classification: "Special Ability" });
  assert.equal(getCreationPurchasedSkillMaximum(standard, 25, 75, 5), 25);
  assert.equal(getCreationPurchasedSkillMaximum(special, 25, 75, 90), 10);
  assert.equal(getSkillRank(0, 4, null, 1), 0);
  assert.equal(getSkillRank(5, 4, null, 1), 9);
  assert.equal(getSkillRank(3, 4, 9, 2), 12);
  assert.equal(getSpecialAbilityRollTarget(37), 63);
  assert.equal(getRaceAttributeCap(race(), "STR"), 42);
});

test("Derived Ability progression context uses stored Skill points, not calculated Rank", () => {
  const values = getCharacterSkillPointsById({
    skillAllocations: [
      { draftId: 1, skillId: 123, parentDraftId: null, points: 99 },
      { draftId: 2, skillId: 123, parentDraftId: 50, points: 80 },
    ],
  });
  assert.equal(values.get(123), 99);
  assert.ok(getSkillRank(99, 25, null, 1) > 100);
  assert.ok(getSkillRank(99, 0, 140, 5) > 100);
});

test("magic roots unlock at one point and Mana controls spell access", () => {
  const spellcraft = skill(1, "Spellcraft", { classification: "magic" });
  const channeling = skill(2, "Channeling", { classification: "magic" });
  const apprenticeSpell = skill(3, "Glow", { classification: "spell", spellLevel: "Apprentice" });
  const masterSpell = skill(4, "Storm Gate", { classification: "spell", spellLevel: "Master" });
  assert.equal(getSkillUnlockThreshold(skill(9, "Athletics"), 5), 5);
  assert.equal(getSkillUnlockThreshold(spellcraft, 5), 1);
  const profiles = getCharacterManaProfiles(
    { skillAllocations: [
      { draftId: 1, skillId: 1, parentDraftId: null, points: 1 },
      { draftId: 2, skillId: 2, parentDraftId: null, points: 6 },
    ] },
    [spellcraft, channeling, apprenticeSpell, masterSpell],
    race(),
  );
  assert.equal(profiles[0]?.manaPool, 12);
  assert.equal(profiles[0]?.spellAccessLevel, "Novice");
  assert.equal(canAccessSpellAtLevel(apprenticeSpell, profiles[0]?.spellAccessLevel ?? null), true);
  assert.equal(canAccessSpellAtLevel(masterSpell, profiles[0]?.spellAccessLevel ?? null), false);
  assert.equal(canAccessSupernaturalSkillAtLevel(apprenticeSpell, spellcraft, "Novice"), true);
  assert.equal(canAccessSupernaturalSkillAtLevel(masterSpell, spellcraft, "Novice"), false);

  const upgradedProfiles = getCharacterManaProfiles(
    { skillAllocations: [
      { draftId: 1, skillId: 1, parentDraftId: null, points: 1 },
      { draftId: 2, skillId: 2, parentDraftId: null, points: 6 },
    ] },
    [spellcraft, channeling, apprenticeSpell, masterSpell],
    race(),
    2,
  );
  assert.equal(getCharacterBaseMagic(2, 2), 2.5);
  assert.equal(upgradedProfiles[0]?.baseMagic, 2.5);
  assert.equal(upgradedProfiles[0]?.manaPool, 15);
});

test("Base Movement upgrades stack across every racial movement mode", () => {
  const movementModes = [
    { movementMode: "Walk", baseValue: 3 },
    { movementMode: "Swim", baseValue: 5.5 },
  ];
  assert.deepEqual(
    movementModes.map((mode) => getCharacterMovementBaseValue(mode.baseValue, 3)),
    [3.75, 6.25],
  );
});

test("Base Movement quarter-steps and initiative use the effective movement value", () => {
  assert.equal(getCharacterMovementBaseValue(5, 0), 5);
  assert.equal(getCharacterMovementBaseValue(5, 1), 5.25);
  assert.equal(getCharacterMovementBaseValue(5, 2), 5.5);
  assert.equal(getCharacterMovementBaseValue(5, 4), 6);
  assert.equal(getBaseInitiative(25), 6);
  assert.equal(getMovementInitiative(25, getCharacterMovementBaseValue(5, 2)), 33);
});

test("Base Magic quarter-steps feed the existing mana calculation", () => {
  const spellcraft = skill(1, "Spellcraft", { classification: "magic" });
  const channeling = skill(2, "Channeling", { classification: "magic" });
  assert.equal(getCharacterBaseMagic(2, 0), 2);
  assert.equal(getCharacterBaseMagic(2, 1), 2.25);
  assert.equal(getCharacterBaseMagic(2, 2), 2.5);
  assert.equal(getCharacterBaseMagic(2, 4), 3);

  const profiles = getCharacterManaProfiles(
    { skillAllocations: [
      { draftId: 1, skillId: 1, parentDraftId: null, points: 1 },
      { draftId: 2, skillId: 2, parentDraftId: null, points: 16 },
    ] },
    [spellcraft, channeling],
    race(),
    2,
  );
  assert.equal(profiles[0]?.baseMagic, 2.5);
  assert.equal(profiles[0]?.sourceSkillPoints, 16);
  assert.equal(profiles[0]?.manaPool, 40);
});

test("an exact-instance firearm purchased in the Starting Equipment Store permits completion", () => {
  const selectedRace = race();
  const runtimeProfile = {
    useMode: "none" as const,
    quantityPerUse: null,
    maximumCharges: null,
    chargesPerUse: null,
    rechargeNotes: "",
    activationLabel: "Use",
    useNotes: "",
  };
  const draft = {
    name: "Ready Adventurer",
    profile: {
      raceId: selectedRace.race.id,
      age: 30,
      sex: "Human",
      heightFeet: 6,
      heightInches: 0,
      weight: 180,
      skinColor: "Brown",
      eyeColor: "Green",
      hairColor: "Black",
      deity: "None",
      definingMarks: "None",
      personality: "Steady",
      goals: "Explore",
      secrets: "None",
      backstory: "Prepared for the road.",
      motivations: "Discovery",
      fame: 0,
      experience: 0,
      totalExperience: 0,
      quintessence: 0,
      totalQuintessence: 0,
      hpMultiplierSteps: 0,
      baseMovementSteps: 0,
      baseMagicSteps: 0,
      fatePoints: 0,
      creditsRemaining: 90,
    },
    attributes: { STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHR: 0 },
    skillAllocations: [],
    items: [],
    itemInstances: [{
      draftId: -1,
      instanceId: null,
      itemId: 81,
      unitCostCredits: 10,
    }],
    currencyHoldings: [],
  } satisfies CharacterDraft;
  const aggregate = {
    profile: { creditsRemaining: 100 },
    items: [],
    itemInstances: [],
    campaign: {
      attributePoints: 0,
      skillPoints: 0,
      maxStartingSkill: 25,
      pointsToUnlockNextTier: 5,
      maxPointsInSkill: 75,
      startingCreditAmount: 100,
      fatePointMethod: "Assigned",
      allowedSystems: [],
    },
    skillCatalog: [],
    skillRelationships: [],
    authorizedItems: [{
      id: 81,
      name: "Exact Test Firearm",
      catalogScope: "equipment",
      credits: 10,
      runtimeProfile,
      isFirearm: true,
    }],
  } as unknown as CharacterAggregate;

  const readiness = evaluateCharacterReadiness(draft, aggregate, selectedRace);
  assert.equal(readiness.equipmentComplete, true);
  assert.equal(readiness.ready, true);
  assert.equal(readiness.issues.includes("Starting possessions must be priced and authorized by this Campaign."), false);
});

test("a saved aggregate reopens as the same editable draft record", () => {
  const profile = {
    characterId: 11,
    raceId: 4,
    age: 31,
    sex: "Female",
    heightFeet: 5,
    heightInches: 8,
    weight: 145,
    skinColor: "Bronze",
    eyeColor: "Green",
    hairColor: "Black",
    deity: "None",
    definingMarks: "Wave tattoo",
    personality: "Patient",
    goals: "Chart the coast",
    secrets: "Hidden map",
    backstory: "Sailed from the north.",
    motivations: "Discovery",
    fame: 2,
    experience: 3,
    totalExperience: 5,
    quintessence: 1,
    totalQuintessence: 2,
    hpMultiplierSteps: 0,
    baseMovementSteps: 3,
    baseMagicSteps: 2,
    fatePoints: 4,
    creditsRemaining: 70,
    creationCompletedAt: null,
    createdAt: "created",
    updatedAt: "updated",
  };
  const aggregate = {
    character: { name: "Mara Tidewalker" },
    profile,
    attributes: [
      { attributeKey: "STR", value: 30 },
      { attributeKey: "DEX", value: 31 },
      { attributeKey: "CON", value: 32 },
      { attributeKey: "INT", value: 33 },
      { attributeKey: "WIS", value: 34 },
      { attributeKey: "CHR", value: 35 },
    ],
    skillAllocations: [{ id: 41, skillId: 7, parentAllocationId: null, points: 5 }],
    items: [{ itemId: 8, quantity: 2, unitCostCredits: 15 }],
    itemInstances: [],
    currencyHoldings: [],
    campaign: { currencySystem: "Credits", derivedCurrencies: [] },
  } as unknown as CharacterAggregate;
  const reopened = characterAggregateToDraft(aggregate);
  assert.equal(reopened.name, "Mara Tidewalker");
  assert.deepEqual(reopened.profile, {
    raceId: 4,
    age: 31,
    sex: "Female",
    heightFeet: 5,
    heightInches: 8,
    weight: 145,
    skinColor: "Bronze",
    eyeColor: "Green",
    hairColor: "Black",
    deity: "None",
    definingMarks: "Wave tattoo",
    personality: "Patient",
    goals: "Chart the coast",
    secrets: "Hidden map",
    backstory: "Sailed from the north.",
    motivations: "Discovery",
    fame: 2,
    experience: 3,
    totalExperience: 5,
    quintessence: 1,
    totalQuintessence: 2,
    hpMultiplierSteps: 0,
    baseMovementSteps: 3,
    baseMagicSteps: 2,
    fatePoints: 4,
    creditsRemaining: 70,
  });
  assert.equal(reopened.attributes.CHR, 35);
  assert.deepEqual(reopened.skillAllocations, [{ draftId: 41, skillId: 7, parentDraftId: null, points: 5 }]);
  assert.deepEqual(reopened.items, [{ itemId: 8, quantity: 2, unitCostCredits: 15 }]);
});

test("guided Race surprise selects only a Campaign-allowed Race", () => {
  const allowed = [{ id: 3, name: "Human" }, { id: 7, name: "Dwarf" }];
  assert.equal(resolveRandomCharacterRaceId(allowed, null, () => 0), 3);
  assert.equal(resolveRandomCharacterRaceId(allowed, null, () => 0.99), 7);
  assert.equal(resolveRandomCharacterRaceId(allowed, 7), 7);
  assert.equal(resolveRandomCharacterRaceId(allowed, 9), null);
});

test("Character editor uses the recursive final workflow, authorized store, and server Race record", () => {
  const editor = readSource("src/app/characters/character-editor.tsx");
  const actions = readSource("src/app/characters/actions.ts");
  const guided = readSource("src/app/realms/characters/[characterId]/random/guided/random-character-workspace.tsx");
  assert.match(editor, /function SkillBranch/);
  assert.match(editor, /getAllowedRaceForCharacter/);
  assert.match(editor, /aggregate\.authorizedItems/);
  assert.match(editor, /CharacterSheet/);
  assert.equal(editor.includes("Parent Path"), false);
  assert.equal(editor.includes("Add Skill"), false);
  assert.match(actions, /requireCharacterAccess/);
  assert.match(actions, /if \(!canEditRecord && aggregate\.profile\.creationCompletedAt\)/);
  assert.match(actions, /if \(completeCreation && !readiness\.ready\)/);
  assert.match(actions, /tx\.delete\(campaignCharacterSkillAllocation\)/);
  assert.match(actions, /tx\.insert\(campaignCharacterSkillAllocation\)/);
  assert.match(guided, />Surprise Me<\/option>/);
  assert.match(guided, /raceId: raceId \? Number\(raceId\) : null/);
});

test("character race actions keep Player, Race NPC, and Creature NPC sources distinct", () => {
  const actions = readSource("src/app/characters/actions.ts");
  assert.match(actions, /const effectiveAllowedRaceRows = core\.isNpc\s*\?\s*core\.npcKind === "race"\s*\?\s*campaignRaceRows\s*:\s*\[\]\s*:\s*allowedRaceRows;/);
  assert.match(actions, /if \(characterRow\.isNpc && characterRow\.npcKind === "creature"\) \{[\s\S]*?throw new Error\("Creature NPCs do not use Race selection\."\);/);
  assert.match(actions, /const raceSource = characterRow\.isNpc && characterRow\.npcKind === "race" \? campaignRace : campaignAllowedRace;/);
});
