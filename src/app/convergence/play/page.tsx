import { visibleReceipts } from "@/features/tabletop-multiplayer/receipts";
import { LiveProvider } from "@/features/tabletop-multiplayer/connection";
import { playerMaterialsInTransaction } from "@/features/tabletop-session/read";
import { Companion } from "@/features/convergence/workspace/companion";
import { convergenceFoundation } from "@/features/convergence/foundation-service";
import { readPlayerEncounterHistory } from "@/features/convergence/encounter-history-service";
import { CombatComingSoon } from "@/features/convergence/combat-coming-soon";
import { ConvergenceTabletopProvider } from "@/features/convergence/tabletop-navigation";
import { FoundationPage, type FoundationQuery } from "../foundation-page";

import { getCharacter } from "@/app/characters/actions";
import {
  assemblePlayerTabletopDerivedAbilities,
  assemblePlayerTabletopItems,
  assemblePlayerTabletopSpells,
  boundPlayerCalledCheckWorkspace,
  boundPlayerRollHistory,
  resolvePlayerTabletopPresence,
  type PlayerTabletopConsoleView,
} from "@/features/tabletop-operations/player-tabletop-console";
import {
  listPlayerTabletopCharacters,
  readPlayerTabletopStateInTransaction,
} from "@/features/tabletop-operations/player-tabletop-console-service";
import { readSourceUseRequestsInTransaction } from "@/features/tabletop-operations/source-use-service";
import { readPlayerCloseoutAwardsInTransaction } from "@/features/tabletop-operations/closeout-award-service";
import { readPlayerShopVisitInTransaction } from "@/features/tabletop-operations/shop-visit-service";
import { db } from "@/db";
import { readShopCommerceInTransaction } from "@/features/tabletop-operations/shop-commerce-service";


import { PlayerTabletopWorkspace } from "@/app/realms/tabletop/player-tabletop-workspace";
import styles from "@/app/realms/tabletop/player-tabletop.module.css";

export const metadata = { title: "Play | Convergence" };
export default async function PlayPage({ searchParams }: { searchParams: Promise<FoundationQuery & { combat?: string | string[]; companion?: string }> }) {
  const query = await searchParams;
  const foundation = await convergenceFoundation("player", query);
  if (!foundation.eligible || !foundation.selectedCampaign || !foundation.selectedCharacter) return <FoundationPage mode="player" query={query}/>;
  const access = foundation.session;
  const characters = (await listPlayerTabletopCharacters()).filter(c => c.campaignId === foundation.selectedCampaign!.id);
  const characterId = foundation.selectedCharacter.id;
  const combatEncounters = await readPlayerEncounterHistory(characterId, access.user.id);
  if (query.combat !== undefined) return <main className={styles.page}><CombatComingSoon campaignId={foundation.selectedCampaign.id} characterId={characterId} role="player"/></main>;
  const sourceUses = await db.transaction((tx) => readSourceUseRequestsInTransaction(tx, { role: "player", userId: access.user.id }, { characterId }));
  const closeoutAwards = await db.transaction((tx) => readPlayerCloseoutAwardsInTransaction(tx, characterId, access.user.id));
  // A transfer can commit while Play renders. Read the hierarchy and its
  // permission-scoped data from one snapshot, including the ledger pop-out.
  const campaignId = foundation.selectedCampaign.id;
  const [aggregate, {runtime, reader, shopVisit, shopCommerce}] = await Promise.all([
    getCharacter(characterId, false),
    db.transaction(async tx => {
      const runtime = await readPlayerTabletopStateInTransaction(tx, characterId, access.user.id);
      const {session, scene, rostered} = runtime.hierarchy;
      const reader = await playerMaterialsInTransaction(tx, {
        campaign: campaignId, user: access.user.id, player: characterId,
        session: rostered ? session?.id : undefined,
        scene: rostered ? scene?.id : undefined,
      });
      const shopVisit = await readPlayerShopVisitInTransaction(tx, characterId, access.user.id);
      const shopCommerce = shopVisit ? await readShopCommerceInTransaction(tx, {
        campaignId: shopVisit.campaignId,
        shopId: shopVisit.shop.id,
        characterId,
        viewerUserId: access.user.id,
        godView: false,
      }) : null;
      return { runtime, reader, shopVisit, shopCommerce };
    }, { isolationLevel: "repeatable read", accessMode: "read only" }),
  ]);
  const presence = resolvePlayerTabletopPresence({
    hasActiveSession: runtime.hierarchy.session !== null,
    rostered: runtime.hierarchy.rostered,
    sceneMember: runtime.hierarchy.scene !== null,
    hasActiveEncounter: runtime.hierarchy.encounter?.encounterType === "combat",
    encounterParticipant: runtime.hierarchy.encounter?.participating ?? false,
  });
  const view: PlayerTabletopConsoleView = {
    identity: runtime.identity,
    presence: runtime.hierarchy.encounter?.encounterType === "combat" ? {...presence, label: "Combat - Coming Soon", detail: "This Character retains unfinished legacy combat. Execution is unavailable; history and persistent state are preserved.", liveActionsAllowed: false, noncombatSourceUseAllowed: false} : presence,
    session: runtime.hierarchy.session ? {
      ...runtime.hierarchy.session,
      rostered: runtime.hierarchy.rostered,
    } : null,
    scene: runtime.hierarchy.scene,
    locations: runtime.locations,
    health: runtime.health,
    mana: runtime.mana,
    effects: runtime.effects,
    items: assemblePlayerTabletopItems({
      aggregate,
      equipment: runtime.equipment,
      charges: runtime.charges,
      effectDetails: runtime.itemEffects,
      firearmStates: [],
    }),
    spells: assemblePlayerTabletopSpells(aggregate),
    derivedAbilities: assemblePlayerTabletopDerivedAbilities(aggregate),
    calledChecks: boundPlayerCalledCheckWorkspace(runtime.calledChecks),
    calledCheckHistory: runtime.calledCheckHistory.flatMap((workspace) => {
      const bounded = boundPlayerCalledCheckWorkspace(workspace);
      return bounded ? [bounded] : [];
    }),
    rolls: boundPlayerRollHistory(runtime.rolls),
    recentSessions: runtime.recentSessions,
    derivedAbilityUses: runtime.derivedAbilityUses,
  };

  if (query.companion === "ledger") return <Companion shared={reader.live?.cards} campaign={view.identity.campaignId}
    title={view.identity.characterName} character={characterId} rolls={visibleReceipts(view.rolls,reader.live?.cards)}/>;
  const skills = aggregate.skillAllocations.filter(skill=>skill.points>0).map(skill=>({
    id:skill.id, name:skill.skillName, points:skill.points,
  }));

  if(query.companion==="sheet")return <Companion campaign={view.identity.campaignId} character={characterId}
    title={view.identity.characterName} rolls={[]}>
    <section><h2>Health and Mana</h2>
      {view.health.tracks.map(t=><p key={t.key}>{t.name} · {t.remainingHp??"—"} / {t.maximumHp??"—"} HP · {t.damage} damage</p>)}
      {view.mana.pools.map(m=><p key={m.system}>{m.system} · {m.currentMana} / {m.maximumMana} Mana</p>)}
    </section>
    <section><h2>Skills</h2>
      {skills.map(s=><p key={s.id}>{s.name} · {s.points} points</p>)}
      {!skills.length&&<p>No points assigned.</p>}
    </section>
    <section><h2>Inventory</h2>
      {view.items.map(i=><p key={i.ownershipKey}>{i.name} × {i.quantity} · {i.equipmentState}</p>)}
      {!view.items.length&&<p>No items carried.</p>}
    </section>
    <section><h2>Spells and abilities</h2>
      {view.spells.map(s=><p key={s.key}>{s.name} · {s.available?s.activationLabel:"Unavailable"}</p>)}
      {view.derivedAbilities.map(a=><p key={a.id}>{a.name} · {a.availability}</p>)}
      {!view.spells.length&&!view.derivedAbilities.length&&<p>None recorded.</p>}
    </section>
  </Companion>;

  return <LiveProvider character={characterId} campaign={view.identity.campaignId} live={reader.live}><ConvergenceTabletopProvider mode="player"><PlayerTabletopWorkspace reader={reader} key={characterId} account={access.user.id} skills={skills} campaigns={foundation.campaigns.map(({id,name})=>({id,name}))} characters={characters} view={view} specialAbilityMechanics={aggregate.specialAbilityMechanics} equipmentState={runtime.equipment} shopVisit={shopVisit} shopCommerce={shopCommerce} combatEncounters={combatEncounters} combatUnavailable={runtime.hierarchy.encounter?.encounterType === "combat"} sourceUses={sourceUses} closeoutAwards={closeoutAwards} /></ConvergenceTabletopProvider></LiveProvider>;
}
