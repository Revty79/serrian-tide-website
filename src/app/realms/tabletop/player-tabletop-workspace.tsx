"use client";
import { visibleReceipts } from "@/features/tabletop-multiplayer/receipts";
import { PlayerResults, SheetSharing } from "@/features/tabletop-multiplayer/panel";
import { CombatComingSoon } from "@/features/convergence/combat-coming-soon";
import { useConvergenceTabletop } from "@/features/convergence/tabletop-navigation";
import type { Reader } from "@/features/tabletop-session/read";
import { Conversation, Hand, PastConversations } from "@/features/tabletop-session/story";
import { ContextPicker, usePanel } from "@/features/convergence/workspace/frame";
import { savedSkills, type Choice } from "@/features/convergence/workspace/favorites";
import { PlayTable, type Tool } from "@/features/convergence/workspace/play-table";
import { Scratchpad } from "@/features/convergence/workspace/utilities";
import Link from "next/link";

import { PlayerCalledCheckPanel } from "@/app/realms/characters/[characterId]/player-called-check-panel";
import type {
  PlayerTabletopCharacterOption,
  PlayerTabletopConsoleView,
} from "@/features/tabletop-operations/player-tabletop-console";
import { TabletopLiveRefresh } from "@/features/tabletop-operations/tabletop-live-refresh";
import type { ShopVisitView } from "@/features/tabletop-operations/shop-visit-service";
import type { ShopCommerceView } from "@/features/tabletop-operations/shop-commerce-service";
import { buildPlayerTabletopAlerts, type PlayerTabletopEncounter } from "@/features/tabletop-operations/player-tabletop-navigation";

import {
  PlayerTabletopDice,
  PlayerTabletopItemUse,
  PlayerTabletopSpellUse,
} from "./player-tabletop-actions";
import styles from "./player-tabletop.module.css";
import { PlayerShopVisit } from "./player-shop-visit";
import { PlayerAlerts } from "./player-tabletop-tabs";
import { PlayerTabletopCampaign } from "./player-tabletop-campaign";
import { PlayerTabletopEquipment } from "./player-tabletop-equipment";
import type { CharacterEquipmentStateView } from "@/features/items/equipment-state";
import type { SourceUseRequestView } from "@/features/tabletop-operations/source-use";
import { SourceUseQueue } from "@/features/tabletop-operations/source-use-queue";
import type { PlayerCloseoutAward } from "@/features/tabletop-operations/closeout-awards";
import { CharacterSpecialAbilityReference } from "@/features/special-abilities/character-reference";
import type { CharacterSpecialAbilityView } from "@/features/special-abilities/character-models";

function dateTime(value: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function titleCase(value: string): string {
  return value.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Section({
  id,
  eyebrow,
  title,
  detail,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return <section className={styles.section} aria-labelledby={id}>
    <header className={styles.sectionHeader}>
      <div><p className={styles.eyebrow}>{eyebrow}</p><h2 id={id}>{title}</h2></div>
      {detail ? <p>{detail}</p> : null}
    </header>
    {children}
  </section>;
}

export function PlayerTabletopWorkspace({
  reader={live:null,lines:[],hands:[],past:[],archive:[],adjustments:[]}, account="", campaigns=[], skills=[], specialAbilityMechanics,
  combatEncounters = [],
  combatUnavailable = false,
  characters,
  view,
  shopVisit,
  shopCommerce,
  equipmentState,
  sourceUses,
  closeoutAwards,
}: {
  reader?: Reader; account?:string; campaigns?:{id:number; name:string}[]; skills?:{id:number; name:string; points:number}[];
  specialAbilityMechanics?: CharacterSpecialAbilityView;
  characters: readonly PlayerTabletopCharacterOption[];
  combatEncounters?: readonly PlayerTabletopEncounter[];
  combatUnavailable?: boolean;
  view: PlayerTabletopConsoleView;
  shopVisit: ShopVisitView | null;
  shopCommerce: ShopCommerceView | null;
  equipmentState: CharacterEquipmentStateView;
  sourceUses: SourceUseRequestView[];
  closeoutAwards: PlayerCloseoutAward[];
}) {
  const { playerPath } = useConvergenceTabletop();
  const alerts = buildPlayerTabletopAlerts(view.identity.characterId, [], view.calledChecks, playerPath);
  const openUses = sourceUses.filter(({ status }) => status === "pending" || status === "approved");
  const sourceSessionId = view.session?.rostered ? view.session.id : null;
  const activeConditions = view.effects.conditions.filter(({ resolvedAt }) => resolvedAt === null);
  const activeModifiers = view.effects.modifiers.filter(({ endedAt }) => endedAt === null);
  const priorEffects = [
    ...view.effects.conditions.filter(({ resolvedAt }) => resolvedAt !== null).map((entry) => ({
      key: `condition:${entry.id}`,
      name: entry.name,
      detail: entry.resolutionNote || "Resolved condition",
      at: entry.resolvedAt!,
    })),
    ...view.effects.modifiers.filter(({ endedAt }) => endedAt !== null).map((entry) => ({
      key: `modifier:${entry.id}`,
      name: entry.label,
      detail: entry.endNote || "Ended modifier",
      at: entry.endedAt!,
    })),
  ].sort((left, right) => right.at.localeCompare(left.at)).slice(0, 30);
  const [selected,select] = usePanel("tab","");
  const {campaignId, characterId, characterName} = view.identity;
  const waiting = alerts.filter(item=>item.requiresInput).length;
  const scope={campaign:campaignId,player:characterId,session:sourceSessionId??undefined,scene:view.scene?.id};
  const hands=<div className="stt-flow">{reader.hands.length ? reader.hands.map(card=><Hand card={card} key={card.id} scope={scope}/>):<p>No shared handouts yet.</p>}</div>;
  const favorites:Choice[]=[
    {key:"roll",group:"Checks",name:"Percentile roll",tool:"rolls"},
    {key:"requests",group:"Checks",name:"Pending checks",tool:"rolls"},
    {key:"speak",group:"Common actions",name:"Send a message",tool:"conversation"},
    {key:"review",group:"Common actions",name:"Review injuries",tool:"status"},
    {key:"write",group:"Common actions",name:"Take notes",tool:"notes"},
    ...savedSkills(skills),
    ...view.items.map(item=>({key:"item:"+item.ownershipKey,group:"Equipment",name:item.name,tool:"equipment"})),
    ...view.spells.filter(s=>s.available).map(s=>({key:"spell:"+s.key,group:"Spells",name:s.name,tool:"spells"})),
    ...view.derivedAbilities.map(a=>({key:"ability:"+a.id,group:"Abilities",name:a.name,tool:"abilities"})),
  ];
  const tools: Tool[] = [
    {id:"conversation",label:"Session Chat",body:<Conversation key={view.scene?.id} lines={reader.lines} scope={scope}/>},
    {id:"handouts",label:"Handouts",count:reader.hands.length,body:hands},
    {id:"alerts",label:"Alerts",count:alerts.length+openUses.length,body:
      <PlayerAlerts {...{alerts,select,characterId}} hasShop={!!shopVisit} sourceRequestCount={openUses.length}
        sourceRequests={openUses.length ? <SourceUseQueue requests={openUses} role="player" combatActive={!view.presence.noncombatSourceUseAllowed}/> : null}/>},
    {id:"notes",label:"Notes",body:<Scratchpad/>},
    {id:"skills",label:"Skills",body:<><h3>Assigned skills</h3><p>Saved allocations · see your sheet for applied modifiers.</p>
      <ul className="ct-list">{skills.length ? skills.map(item=><li id={"action-skill:"+item.id} tabIndex={-1} key={item.id}>{item.name}<b>{item.points} points</b></li>) : <li>No saved allocations.</li>}</ul>
      <Link className="st-button" href={`/realms/characters/${characterId}`}>View Character Sheet</Link></>},
    {id:"table",label:"Table",body:<>

      <Section id="tabletop-context" eyebrow="LIVE CONTEXT" title="At the table">
        <div className={styles.contextGrid}>
          <article>
            <PlayerTabletopCampaign name={view.identity.campaignName} overview={view.identity.campaignOverview} />
          </article>
          <article><span>Character</span><h3>{view.identity.characterName}</h3><p>{[view.identity.raceName, view.identity.age ? `Age ${view.identity.age}` : null, view.identity.sex].filter(Boolean).join(" · ") || "No public profile details"}</p><Link href={`/realms/characters/${view.identity.characterId}`}>Open full Character Sheet</Link></article>
          <article><span>Session</span><h3>{view.session?.title ?? "No active Session"}</h3><p>{view.session ? `${view.session.rostered ? "Rostered" : "Not rostered"} · started ${dateTime(view.session.startedAt)}` : "Persistent Character tools remain available."}</p></article>
          <article><span>Scene</span><h3>{view.scene?.title ?? "No active Scene"}</h3><p>{view.scene ? [view.scene.locationLabel, view.scene.description].filter(Boolean).join(" · ") || "No public Scene description" : "This Character has no active Scene membership."}</p></article>
        </div>
      </Section>

      {view.scene ? <Section
        id="tabletop-scene-locations"
        eyebrow="SCENE DIRECTORY"
        title="Revealed locations"
      >
        {view.locations.towns.length || view.locations.shops.length ? <div className={styles.locationDirectory}>
          {view.locations.towns.map((town) => <article className={styles.locationTown} key={town.id}>
            <header><div><span>{town.category}</span><h3>{town.name}</h3></div><strong>{town.shops.length + town.places.length + town.npcs.length} revealed</strong></header>
            {town.overview ? <p>{town.overview}</p> : null}
            <div className={styles.locationColumns}>
              <section><h4>Shops</h4>{town.shops.length ? town.shops.map((shop) => <div className={styles.locationEntry} key={shop.id}>
                <div><strong>{shop.name}</strong><span>{shop.category} · {titleCase(shop.storefrontState)}</span></div>
                {shop.description ? <p>{shop.description}</p> : null}
                {shop.staff.length ? <ul>{shop.staff.map((member) => <li key={member.npcCharacterId}><strong>{member.name}</strong>{[member.roleLabel, member.responsibilityLabel, member.isPrimaryContact ? "Primary contact" : null].filter(Boolean).join(" · ")}</li>)}</ul> : null}
              </div>) : <p>No Shops have been revealed.</p>}</section>
              <section><h4>Places of interest</h4>{town.places.length ? town.places.map((place) => <div className={styles.locationEntry} key={place.id}><div><strong>{place.name}</strong><span>{place.category || "Place"}</span></div>{place.description ? <p>{place.description}</p> : null}</div>) : <p>No places have been revealed.</p>}</section>
              <section><h4>People</h4>{town.npcs.length ? town.npcs.map((npc) => <div className={styles.locationEntry} key={npc.id}><div><strong>{npc.name}</strong><span>{npc.roleLabel || "Associated NPC"}</span></div></div>) : <p>No associated NPCs have been revealed.</p>}</section>
            </div>
          </article>)}
          {view.locations.shops.length ? <article className={styles.locationTown}>
            <header><div><span>INDEPENDENT PLACEMENTS</span><h3>Other Shops</h3></div><strong>{view.locations.shops.length}</strong></header>
            <div className={styles.locationColumns}>{view.locations.shops.map((shop) => <section className={styles.locationEntry} key={shop.id}><div><strong>{shop.name}</strong><span>{shop.category} · {titleCase(shop.storefrontState)}</span></div>{shop.description ? <p>{shop.description}</p> : null}</section>)}</div>
          </article> : null}
        </div> : <p className={styles.emptyCopy}>No Scene locations have been revealed to players.</p>}
      </Section> : null}
    </>},
    {id:"rolls",label:"Dice tray",count:waiting,body:<>
      <div className="ct-free"><Section id="tabletop-dice" eyebrow="ROLL TRAY" title="General Rolls">
        <PlayerTabletopDice characterId={view.identity.characterId} enabled={view.presence.liveActionsAllowed && !reader.live?.paused} />
      </Section></div>
      <PlayerResults scope={scope}/>
      {view.calledChecks ? <div id="action-requests" tabIndex={-1}><PlayerCalledCheckPanel view={view.calledChecks} /></div> : null}
    </>},
    {id:"status",label:"Status",body:<>
      <SheetSharing scope={scope}/>
        <Section id="tabletop-state" eyebrow="ACTIVE STATE" title="Health, Mana & effects">
          <div className={styles.resourceList}>
            {view.health.tracks.map((track) => <article key={track.key}><h3>{track.name}</h3><strong>{track.remainingHp ?? "—"} / {track.maximumHp ?? "—"} HP</strong><span>{track.damage} damage{track.overDamage ? ` · ${track.overDamage} over-damage` : ""}</span></article>)}
            {view.mana.pools.map((pool) => <article key={pool.system}><h3>{pool.system}</h3><strong>{pool.currentMana} / {pool.maximumMana} Mana</strong><span>{pool.sourceSkillName} · {pool.sourceSkillPoints}%</span></article>)}
          </div>
          <div className={styles.effectGrid}>
            <div><h3>Conditions</h3>{activeConditions.length ? <ul>{activeConditions.map((entry) => <li key={entry.id}><strong>{entry.name}</strong><span>{entry.description || entry.duration.label} · {entry.source.name}</span></li>)}</ul> : <p>None active.</p>}</div>
            <div><h3>Modifiers</h3>{activeModifiers.length ? <ul>{activeModifiers.map((entry) => <li key={entry.id}><strong>{entry.amount >= 0 ? "+" : ""}{entry.amount} {titleCase(entry.channel)}</strong><span>{entry.label} · {entry.targetKey} · {entry.duration.label}</span></li>)}</ul> : <p>None active.</p>}</div>
          </div>
        </Section>

    </>},
    {id:"equipment",label:"Equipment",body:<>
      <Section id="tabletop-items" eyebrow="OWNED SOURCES" title="Items & equipment">
        <PlayerTabletopEquipment initial={equipmentState} combatId={null} />
        {view.items.length ? <div className={styles.cardGrid}>{view.items.map((item) => <article className={styles.sourceCard} tabIndex={-1} id={"action-item:"+item.ownershipKey} key={item.ownershipKey}>
          <header><div><span>{item.category}</span><h3>{item.name}</h3></div><strong>{item.quantity > 1 ? `×${item.quantity}` : item.equipmentState}</strong></header>
          {item.description ? <p>{item.description}</p> : null}
          <dl><div><dt>Equipment</dt><dd>{item.equipmentState}</dd></div>{item.maximumCharges !== null ? <div><dt>Charges</dt><dd>{item.currentCharges ?? "—"} / {item.maximumCharges}</dd></div> : null}</dl>
          {item.effects.length ? <ul>{item.effects.map((effect, index) => <li key={index}>{effect}</li>)}</ul> : null}
          {item.requiresGodRuling ? <p className={styles.ruling}>G.O.D. ruling required before use.</p> : null}
          {!item.legacyAggregateFirearm && item.runtimeProfile.useMode !== "none" ? <PlayerTabletopItemUse characterId={view.identity.characterId} item={item} sessionId={sourceSessionId} disabled={!view.presence.noncombatSourceUseAllowed} /> : null}
        </article>)}</div> : <p className={styles.emptyCopy}>No owned Items are recorded for this Character.</p>}
      </Section>
    </>},
    {id:"spells",label:"Spells",body:<>
      <Section id="tabletop-spells" eyebrow="KNOWN MAGIC" title="Spells">
        {view.spells.length ? <div className={styles.cardGrid}>{view.spells.map((spell) => <article className={styles.sourceCard} tabIndex={-1} id={"action-spell:"+spell.key} key={spell.key}>
          <header><div><span>{spell.sourceLabel} · {spell.tradition}</span><h3>{spell.name}</h3></div><strong>{spell.manaCost === null ? "Review" : `${spell.manaCost} Mana`}</strong></header>
          {spell.lineageLabel ? <p className={styles.lineage}>{spell.lineageLabel}</p> : null}
          <p>{spell.activationLabel}</p>
          {spell.effects.length ? <ul>{spell.effects.map((effect, index) => <li key={index}>{effect}</li>)}</ul> : null}
          {spell.issues.map((issue, index) => <p className={styles.ruling} key={index}>{issue}</p>)}
          {!spell.available ? <p className={styles.ruling}>This Character does not currently resolve the required casting source.</p> : null}
          {spell.requiresGodRuling ? <p className={styles.ruling}>Missing or manual mechanics require a G.O.D. ruling.</p> : null}
          {spell.available && spell.castSource && view.presence.noncombatSourceUseAllowed ? <PlayerTabletopSpellUse characterId={view.identity.characterId} source={spell.castSource} label={spell.name} requiresGodRuling={spell.requiresGodRuling} sessionId={sourceSessionId} /> : null}
        </article>)}</div> : <p className={styles.emptyCopy}>No known or personal Spells are recorded for this Character.</p>}
      </Section>
    </>},
    {id:"abilities",label:"Abilities",body:<>
      {specialAbilityMechanics && <Section id="tabletop-special-abilities" eyebrow="SAVED CHARACTER REFERENCE" title="Special Abilities"><CharacterSpecialAbilityReference view={specialAbilityMechanics} /></Section>}
      <Section id="tabletop-abilities" eyebrow="DERIVED ABILITIES" title="Possessed abilities">
        {view.derivedAbilities.length ? <div className={styles.cardGrid}>{view.derivedAbilities.map((ability) => <article className={styles.sourceCard} tabIndex={-1} id={"action-ability:"+ability.id} key={ability.id}>
          <header><div><span>{titleCase(ability.activation)}</span><h3>{ability.name}</h3></div><strong>{ability.availability}</strong></header>
          <p>{ability.description}</p>
          {[...ability.requirements, ...ability.costs, ...ability.limits, ...ability.effects].length ? <ul>{[...ability.requirements, ...ability.costs, ...ability.limits, ...ability.effects].map((detail, index) => <li key={index}>{detail}</li>)}</ul> : null}
          {ability.requiresGodRuling ? <p className={styles.ruling}>Manual mechanics require a G.O.D. ruling.</p> : null}
        </article>)}</div> : <p className={styles.emptyCopy}>No Derived Abilities are currently possessed.</p>}
      </Section>
    </>},
    {id:"history",label:"History",body:<>
      <Section id="tabletop-award-history" eyebrow="CLOSEOUTS" title="Scene & Session awards">
        {closeoutAwards.length ? <ol className={styles.awardHistory}>{closeoutAwards.map((award) => <li key={award.id}>
          <strong>{award.sceneTitle ? `Scene: ${award.sceneTitle}` : `Session: ${award.sessionTitle}`}</strong>
          <span>{award.experience} XP · {award.fame} Fame · {award.quintessence} Quintessence</span>
          <small>{dateTime(award.awardedAt)}</small>{award.note ? <p>{award.note}</p> : null}
        </li>)}</ol> : <p>No closeout awards recorded.</p>}
      </Section>
      <PastConversations reader={reader}/>
      <Section id="tabletop-source-history" eyebrow="SOURCE USES" title="Spell & item requests"><SourceUseQueue role="player" requests={sourceUses.filter(({ status }) => status !== "pending" && status !== "approved")} /></Section>
      <Section id="tabletop-history" eyebrow="RECENT RECORD" title="History">
        <div className={styles.historyGrid}>
          <div><h3>Completed table requests</h3>{view.calledCheckHistory.some((entry) => entry.calledChecks.length || entry.highLow.length) ? view.calledCheckHistory.map((entry) => <section key={entry.session.id}><h4>{entry.session.title}</h4><ol>{entry.calledChecks.map((request) => <li key={`check:${request.id}`}><strong>{titleCase(request.status)} · {request.purpose}</strong><span>{request.sourceLabel}{request.resolution ? ` · Roll ${request.resolution.resultTotal} · ${request.resolution.succeeded ? "Success" : "Failure"}` : ""}{request.rulingText ? ` · G.O.D. ruling: ${request.rulingText}` : ""}</span></li>)}{entry.highLow.map((request) => <li key={`high-low:${request.id}`}><strong>{titleCase(request.status)} · {request.purpose}</strong><span>High / Low{request.calledSide ? ` · Called ${titleCase(request.calledSide)}` : ""}{request.result ? ` · Roll ${request.result.resultTotal} · ${titleCase(request.result.rolledSide)}` : ""}{request.rulingText ? ` · G.O.D. ruling: ${request.rulingText}` : ""}</span></li>)}</ol></section>) : <p>No visible requests in completed Sessions.</p>}</div>
          <div><h3>Roll ledger</h3>{view.rolls.length ? <ol>{view.rolls.map((roll) => <li key={roll.id}><strong>{roll.effectiveResultTotal} · {roll.label}</strong><span>{titleCase(roll.purposeKind)} · {titleCase(roll.visibility)} · {dateTime(roll.createdAt)}{roll.status === "voided" ? " · Voided" : ""}</span></li>)}</ol> : <p>No visible Rolls in recent rostered Sessions.</p>}</div>
          <div><h3>Effect history</h3>{priorEffects.length ? <ol>{priorEffects.map((entry) => <li key={entry.key}><strong>{entry.name}</strong><span>{entry.detail} · {dateTime(entry.at)}</span></li>)}</ol> : <p>No resolved Conditions or ended Modifiers.</p>}</div>
          <div><h3>Ability uses</h3>{view.derivedAbilityUses.length ? <ol>{view.derivedAbilityUses.map((entry) => <li key={entry.id}><strong>{entry.abilityName}</strong><span>{entry.effectSummary || entry.manualSteps || "Recorded use"} · {dateTime(entry.usedAt)}</span></li>)}</ol> : <p>No recent Derived Ability uses.</p>}</div>
          <div><h3>Sessions</h3>{view.recentSessions.length ? <ol>{view.recentSessions.map((session) => <li key={session.id}><strong>#{session.sequenceNumber} · {session.title}</strong><span>{titleCase(session.status)} · {dateTime(session.startedAt)}</span>{session.sceneTitles.length ? <small>Scenes: {session.sceneTitles.join(", ")}</small> : null}</li>)}</ol> : <p>No rostered Session history.</p>}</div>
        </div>
      </Section>
      <Section id="tabletop-encounter-history" eyebrow="ENCOUNTERS" title="Encounter records">
        {combatEncounters.length ? <ul className={styles.encounterRecords}>{combatEncounters.map((entry) => <li key={entry.id}>
          <strong>{entry.title}</strong><span>{titleCase(entry.status)}</span>
        </li>)}</ul> : <p className={styles.emptyCopy}>No encounter records.</p>}
      </Section>
    </>},
  ];
  if (shopVisit) tools.push({id:"shop",label:"Shop",body:<PlayerShopVisit characterId={view.identity.characterId} visit={shopVisit} commerce={shopCommerce!}/>});
  return <PlayTable role="player" favorites={favorites} scope={scope} account={account} campaign={campaignId} title={characterName} tools={tools} rolls={visibleReceipts(view.rolls,reader.live?.cards)} selected={selected} select={select}
    context={<>
      {campaigns.length>0 && <ContextPicker label="Campaign" id={campaignId} options={campaigns} href={id=>`${playerPath}?campaign=${id}`}/>}
      <ContextPicker label="Campaign Character" id={characterId} options={characters.map(item=>({id:item.characterId,name:item.characterName}))}
        href={id=>`${playerPath}?campaign=${campaignId}&character=${id}`}/>
      {reader.live?.paused && <strong role="status">Play paused · Chat and inspection available</strong>}
      <strong>{view.session?.title ?? "Waiting for an active Session"}</strong>
    </>}
    actions={<>
      <Link className="st-button" href={`/realms/characters/${view.identity.characterId}`}>Character Sheet</Link>
      <Link className="st-button" href={`/convergence/communication?campaign=${view.identity.campaignId}`}>Campaign Communication</Link>
      {shopVisit && <button className="st-button is-primary" onClick={()=>select("shop")}>In {shopVisit.shop.name}</button>}
    </>}
    live={<TabletopLiveRefresh mode="player" characterId={view.identity.characterId} scope="console" />}
    status={<section className="ct-stat" aria-label="Current Character and Session status">
      <button className="st-button" onClick={()=>select("status")}><b>{characterName}</b>
        <span className="ct-hp">HP {view.health.total.remainingHp ?? "—"} / {view.health.total.maximumHp ?? "—"}</span>
        <span className="ct-mp">Mana {view.mana.pools.length ? view.mana.pools.reduce((sum,pool)=>sum+pool.currentMana,0) : "—"}</span>
        {activeConditions.length} {activeConditions.length===1?"condition":"conditions"}
      </button>
      <button className="st-button is-secondary" onClick={()=>select("alerts")}>{waiting} checks · {openUses.length} requests</button>
    </section>}
    story={<>
      <span className="ct-kicker">{view.presence.label}</span>
      <h2>{view.scene?.title || view.session?.title || view.identity.campaignName}</h2>
      <strong>{view.scene?.locationLabel}</strong>
      <p>{view.scene?.description || view.presence.detail}</p>
      {combatUnavailable ? <CombatComingSoon campaignId={view.identity.campaignId} characterId={view.identity.characterId} role="player"/> : null}
      <div className="ct-actions">
        {view.scene && <button className="st-button" onClick={()=>select("conversation")}>Open Session Chat</button>}
        {!!reader.hands.length && <button className="st-button" onClick={()=>select("handouts")}>View shared handouts · {reader.hands.length}</button>}
        <button className="st-button is-primary" onClick={()=>select("table")}>At the table</button>
        {waiting>0 && <button className="st-button is-secondary" onClick={()=>select("rolls")}>Respond to checks</button>}
        <button className="st-button" onClick={()=>select("history")}>History &amp; rewards</button>
      </div>
      {reader.hands.filter(card=>card.picture).slice(0,1).map(card=><Hand key={card.id} scope={scope} card={card}/>)}
      {reader.lines[0] && <p><b>{reader.lines[0].speaker} · {reader.lines[0].author}</b> {reader.lines[0].content}</p>}
    </>}
    materials={<>{hands}<h3>{view.scene?.title ?? view.identity.campaignName}</h3>
      <p>{view.scene?.description || view.presence.detail}</p>
      <button className="st-button is-primary" onClick={()=>select("table")}>Campaign and revealed places</button></>}/>;
}
