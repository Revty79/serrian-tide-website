import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

function read(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

const schema = read("src/db/shop-schema.ts");
const migration = read("drizzle/0035_campaign_shop_foundation.sql");
const actions = read("src/app/heavens/shops/actions.ts");
const workspace = read("src/app/heavens/shops/shop-workspace.tsx");

test("0035 adds the normalized Shop root, staff, and offering tables with restrictive relationships", () => {
  for (const table of ["shop", "shop_staff_assignment", "shop_offering"]) {
    assert.match(migration, new RegExp(`CREATE TABLE "${table}"`));
  }
  assert.match(schema, /shop_id_campaign_uq/);
  assert.match(schema, /shop_staff_assignment_shop_campaign_fk/);
  assert.match(schema, /shop_staff_assignment_npc_campaign_fk/);
  assert.match(schema, /shop_staff_assignment_shop_npc_uq/);
  assert.match(schema, /shop_staff_assignment_one_primary_uq/);
  assert.match(schema, /shop_offering_shop_campaign_fk/);
  assert.match(schema, /shop_offering_shop_item_uq/);
  assert.match(migration, /ON DELETE restrict/);
  assert.doesNotMatch(migration, /\b(?:DROP TABLE|DROP COLUMN|DELETE FROM|TRUNCATE)\b/i);
});

test("Shop defaults and constraints are approval-safe, closed, nonnegative, and archive-aware", () => {
  for (const seam of [
    `DEFAULT 'closed'`,
    `DEFAULT 'god-approval-required'`,
    `DEFAULT 'add-to-shop-stock'`,
    `DEFAULT 'character-owner-accepts'`,
    "shop_balance_valid",
    "shop_archive_state_valid",
    "shop_offering_stock_valid",
    "shop_offering_selling_price_valid",
    "shop_offering_buying_price_valid",
  ]) assert.match(migration, new RegExp(seam));
});

test("database guards enforce persistent NPC eligibility and active Campaign-authorized Items", () => {
  assert.match(migration, /shop_staff_assignment_npc_eligibility_guard/);
  assert.match(migration, /candidate"\."is_npc" = true/);
  assert.match(migration, /candidate"\."npc_build_mode" IN \('simple', 'detailed'\)/);
  assert.match(migration, /candidate"\."archived_at" IS NULL/);
  assert.match(migration, /shop_offering_item_eligibility_guard/);
  assert.match(migration, /FROM "campaign_inventory_item"/);
  assert.match(migration, /catalog_item"\."archived_at" IS NULL/);
  assert.match(migration, /campaign_inventory_item_shop_dependency_guard/);
  assert.match(migration, /active Shop/);
  assert.match(migration, /shop_restore_offering_eligibility_guard/);
});

test("every Shop action authenticates and scopes mutations to Campaign and Shop identity", () => {
  for (const exportedAction of [
    "listShopCampaigns",
    "listShops",
    "getShop",
    "createShop",
    "saveShopCore",
    "addShopStaff",
    "updateShopStaff",
    "removeShopStaff",
    "addShopOffering",
    "updateShopOffering",
    "removeShopOffering",
    "reorderShopOfferings",
    "deleteShop",
    "archiveShop",
    "restoreShop",
  ]) assert.match(actions, new RegExp(`export async function ${exportedAction}`));
  assert.match(actions, /requireGodOrAdminAccessContext/);
  assert.match(actions, /assertOwnedRootManager/);
  assert.match(actions, /eq\(shop\.campaignId, campaignId\)/);
  assert.match(actions, /assertShopEditable/);
  assert.match(actions, /eq\(campaignCharacter\.campaignId, normalized\.campaignId\)/);
  assert.match(actions, /eq\(campaignInventoryItem\.campaignId, input\.campaignId\)/);
  assert.doesNotMatch(actions, /saveCharacter|campaignCharacterItem\)|creditsRemaining/);
});

test("new staff and offerings reject archived or cross-Campaign sources at service boundaries", () => {
  assert.match(actions, /isEligibleShopNpc/);
  assert.match(actions, /active persistent Race or Creature NPC from this Campaign/);
  assert.match(actions, /requireEligibleOfferingItem/);
  assert.match(actions, /isNull\(item\.archivedAt\)/);
  assert.match(actions, /inArray\(item\.catalogScope, \["equipment", "inventory"\]\)/);
  assert.match(actions, /This NPC is already assigned to the Shop/);
  assert.match(read("src/features/campaigns/definition-constructor-service.ts"), /This Item already has a listing in the Shop/);
});

test("Campaign inventory removal reports the active Shop dependency before deleting authorization", () => {
  const campaignActions = read("src/app/heavens/campaigns/actions.ts");
  const campaignDeletePlan = read("src/features/lifecycle/campaign-delete-plan.ts");
  const dependencyIndex = campaignActions.indexOf("shopDependencies");
  const deleteIndex = campaignActions.indexOf("await tx.delete(campaignInventoryItem)");
  assert.ok(dependencyIndex >= 0 && dependencyIndex < deleteIndex);
  assert.match(campaignActions, /eq\(shopOffering\.enabled, true\)/);
  assert.match(campaignActions, /isNull\(shop\.archivedAt\)/);
  assert.match(campaignActions, /Disable or remove the Shop offering first/);
  assert.match(campaignActions, /onConflictDoUpdate/);
  assert.ok(
    campaignDeletePlan.indexOf('{ tableName: "shop_offering"')
      < campaignDeletePlan.indexOf('{ tableName: "campaign_inventory_item"'),
    "Campaign graph deletion must remove Shop offerings before Campaign Item authorization.",
  );
});

test("archive and restore preserve children, close the storefront, and write lifecycle audit", () => {
  const archive = actions.slice(actions.indexOf("export async function archiveShop"));
  assert.match(archive, /storefrontState: "closed"/);
  assert.match(archive, /entityKind: "shop"/);
  assert.match(archive, /action: "archive"/);
  assert.match(archive, /action: "restore"/);
  assert.match(archive, /enabled offerings are unavailable/);
  assert.doesNotMatch(archive, /delete\(shop|delete\(shopOffering|delete\(shopStaffAssignment/);
});

test("permanent Shop deletion is guarded, exact-confirmed, audited, and limited to the Shop aggregate", () => {
  const deletion = actions.slice(
    actions.indexOf("export async function deleteShop"),
    actions.indexOf("export async function archiveShop"),
  );
  assert.ok((deletion.match(/assertPermanentDeletionEnabled\(\)/g) ?? []).length >= 2);
  assert.match(deletion, /requireCampaignManager\(campaignId\)/);
  assert.match(deletion, /assertExactConfirmation\(current\.name, confirmationName\)/);
  assert.match(deletion, /action: "delete"/);
  assert.match(deletion, /entityKind: "shop"/);
  assert.match(deletion, /staffAssignments:/);
  assert.match(deletion, /offerings:/);
  assert.match(deletion, /tx\.delete\(shop\)/);
  assert.doesNotMatch(deletion, /delete\(campaign\)|delete\(item\)|delete\(campaignCharacter\)/);
});

test("Shop authoring is retired from Heavens with a guarded Worlds bookmark redirect", () => {
  const heavens = read("src/app/heavens/page.tsx");
  const navigation = read("src/features/navigation/authenticated-navigation.ts");
  const page = read("src/app/heavens/shops/page.tsx");
  assert.doesNotMatch(heavens, /title: "SHOP BUILDER"/);
  assert.doesNotMatch(navigation, /label: "Shops", href: "\/heavens\/shops"/);
  assert.match(page, /requireGodOrAdminAccessContext/);
  assert.match(page, /redirect\("\/worlds\/towns\?section=shops"\)/);
  assert.doesNotMatch(page, /<ShopWorkspace/);
});

test("Shop Builder covers Character-store browsing, pricing, stock, staff, ordering, lifecycle, and scroll preservation", () => {
  for (const seam of [
    "matchesShopSearch",
    "filterShopCatalogItems",
    "SHOP_CATALOG_FILTER_OPTIONS",
    "matchesShopCatalogFilter",
    "compareCampaignInventoryItems",
    "getCharacterWeaponDamage",
    "armorType",
    "coverage",
    "Already Listed",
    "Add to Shop",
    "Add Selected",
    "Remove Selected",
    "Available Campaign Items",
    "Listed in Shop",
    "formatCampaignMoney",
    "Canonical fallback",
    "Effective buying price",
    "service-narrative",
    "unlimitedStock",
    "limitedQuantity",
    "sellingPriceOverrideCredits",
    "buyingPriceOverrideCredits",
    "Primary contact",
    "reorderShopOfferings",
    "archiveShop",
    "restoreShop",
    "deleteShop",
    "Permanently Delete Shop",
    "useInPlaceScrollPreservation",
    `data-preserve-scroll="shop-catalog-available"`,
    `data-preserve-scroll="shop-catalog-listed"`,
  ]) assert.match(workspace + readFileSync("src/features/shops/shop-catalog-details.ts", "utf8"), new RegExp(seam));
  for (const browseField of [
    "weaponType",
    "damageType",
    "ammunitionItemName",
    "ammunitionDamageType",
    "armorType",
    "coverage",
  ]) assert.match(actions, new RegExp(`${browseField}:`));
  assert.match(actions, /leftJoin\(weaponProfile/);
  assert.match(actions, /leftJoin\(armorProfile/);
  assert.match(workspace, /Archived NPC · retained for history/);
  assert.match(workspace, /This Shop is archived and read-only/);
  assert.match(workspace, /<label className="shops-field"><span>Campaign<\/span><select/);
  assert.doesNotMatch(workspace, /Checkout|Purchase Request|Complete Sale|Buy Now/);
});

test("the Shop authoring foundation remains normalized while placement is lifecycle-aware", () => {
  assert.doesNotMatch(schema, /townId|shopTown|shop_town/i);
  assert.match(actions, /previewShopPlacementDependencies/);
  const combined = schema;
  for (const forbidden of [
    /shopTransaction|shop_transaction|transactionLedger/i,
    /profit|payroll|tax|automaticRestock|operatingSchedule/i,
  ]) assert.doesNotMatch(combined, forbidden);
});

test("0035 remains the exact Shop migration and 0036 follows it", () => {
  const journal = JSON.parse(read("drizzle/meta/_journal.json")) as { entries: Array<{ idx: number; tag: string }> };
  assert.ok(journal.entries.length >= 47, "Published migrations remain in the forward-only ledger.");
  assert.equal(journal.entries[34]?.tag, "0034_verification_user_delete_guard");
  assert.deepEqual(journal.entries[35], {
    idx: 35,
    version: "7",
    when: 1788645605338,
    tag: "0035_campaign_shop_foundation",
    breakpoints: true,
  });
  assert.equal(journal.entries[36]?.tag, "0036_campaign_town_builder");
  assert.equal(journal.entries[37]?.tag, "0037_site_appearance");
  assert.equal(journal.entries[38]?.tag, "0038_tabletop_location_placement");
  assert.equal(journal.entries[39]?.tag, "0039_tabletop_shop_visits");
  assert.equal(journal.entries[40]?.tag, "0040_tabletop_shop_transactions");
});
