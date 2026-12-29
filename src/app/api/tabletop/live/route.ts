import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { Client, type Notification } from "pg";

import { db } from "@/db";
import { session as authSession } from "@/db/auth-schema";
import { campaign, campaignPlayer } from "@/db/campaign-schema";
import { campaignCharacter } from "@/db/realm-schema";
import { userRole } from "@/db/authorization-schema";
import {
  LIVE_SESSION_REVOCATION_CHANNEL,
  liveSessionRevocationMatchesUser,
  parseLiveSessionRevocationPayload,
} from "@/features/authorization/live-session-revocation";
import { resolveActivePlayerEncounterInTransaction } from "@/features/tabletop-operations/player-encounter-service";
import {
  eventMatchesGodSubscription,
  eventMatchesPlayerSubscription,
  parseTabletopInvalidation,
  TABLETOP_LIVE_CHANNEL,
} from "@/features/tabletop-operations/tabletop-live-events";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function positiveQueryId(value: string | null, label: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${label} is invalid.`);
  return id;
}

type TabletopLiveEvent = NonNullable<ReturnType<typeof parseTabletopInvalidation>>;

type TabletopSubscriptionRequest =
  | { mode: "god"; campaignId: number }
  | { mode: "player"; characterId: number; consoleScope: boolean };

type TabletopSubscriptionAuthorization =
  | {
      authorized: true;
      membership: string;
      campaignId: number;
      accepts: (event: TabletopLiveEvent) => boolean;
    }
  | {
      authorized: false;
      status: 401 | 403;
    };

function parseTabletopSubscriptionRequest(url: URL): TabletopSubscriptionRequest | null {
  const mode = url.searchParams.get("mode");
  if (mode === "god") {
    return {
      mode,
      campaignId: positiveQueryId(url.searchParams.get("campaignId"), "Campaign"),
    };
  }
  if (mode === "player") {
    return {
      mode,
      characterId: positiveQueryId(url.searchParams.get("characterId"), "Character"),
      consoleScope: url.searchParams.get("scope") === "console",
    };
  }
  return null;
}

async function resolveTabletopSubscriptionAuthorization(
  authenticatedUserId: string,
  authenticatedSessionId: string,
  request: TabletopSubscriptionRequest,
): Promise<TabletopSubscriptionAuthorization> {
  return db.transaction(async (tx) => {
    const [activeSession] = await tx.select({ id: authSession.id })
      .from(authSession)
      .where(and(
        eq(authSession.id, authenticatedSessionId),
        eq(authSession.userId, authenticatedUserId),
        gt(authSession.expiresAt, new Date()),
      ))
      .limit(1);
    if (!activeSession) return { authorized: false, status: 401 };

    const roles = await tx.select({ role: userRole.role }).from(userRole)
      .where(eq(userRole.userId, authenticatedUserId));

    if (request.mode === "god") {
      if (!roles.some(({ role }) => role === "god")) {
        return { authorized: false, status: 403 };
      }
      const [authorizedCampaign] = await tx.select({ id: campaign.id }).from(campaign)
        .where(and(
          eq(campaign.id, request.campaignId),
          eq(campaign.createdByUserId, authenticatedUserId),
          isNull(campaign.archivedAt),
        ))
        .limit(1);
      if (!authorizedCampaign) return { authorized: false, status: 403 };
      return {
        authorized: true,
        campaignId: request.campaignId,
        membership: `owner-${request.campaignId}`,
        accepts: (event) => eventMatchesGodSubscription(event, request.campaignId),
      };
    }

    if (!roles.some(({ role }) => role === "player")) {
      return { authorized: false, status: 403 };
    }
    const [ownedCharacter] = await tx.select({
      campaignId: campaignCharacter.campaignId,
    }).from(campaignCharacter)
      .innerJoin(campaign, eq(campaign.id, campaignCharacter.campaignId))
      .innerJoin(campaignPlayer, and(
        eq(campaignPlayer.campaignId, campaignCharacter.campaignId),
        eq(campaignPlayer.userId, campaignCharacter.playerUserId),
      ))
      .where(and(
        eq(campaignCharacter.id, request.characterId),
        eq(campaignCharacter.playerUserId, authenticatedUserId),
        eq(campaignPlayer.userId, authenticatedUserId),
        eq(campaignPlayer.isNpcController, false),
        eq(campaignCharacter.isNpc, false),
        isNull(campaignCharacter.archivedAt),
        isNull(campaign.archivedAt),
      ))
      .limit(1);
    if (!ownedCharacter) return { authorized: false, status: 403 };
    const context = request.consoleScope
      ? null
      : await resolveActivePlayerEncounterInTransaction(
          tx,
          request.characterId,
          authenticatedUserId,
        );
    const subscription = {
      campaignId: ownedCharacter.campaignId,
      encounterId: request.consoleScope ? null : context?.encounterId ?? null,
      characterId: request.characterId,
    };
    const assignments = (await tx.execute(sql`select s.id, r.character_id, a.id as scene
      from campaign_session s left join campaign_session_roster r
        on r.session_id=s.id and r.character_id=${request.characterId}
      left join campaign_session_scene_member m on m.session_id=r.session_id and m.character_id=r.character_id
      left join campaign_session_scene a on a.id=m.scene_id and a.status='active'
      where s.campaign_id=${ownedCharacter.campaignId} and s.status='active'
      order by s.id,a.id`)).rows;
    return {
      authorized: true,
      campaignId: ownedCharacter.campaignId,
      membership: JSON.stringify(assignments),
      accepts: (event) => eventMatchesPlayerSubscription(event, subscription)
        && (event.category === "hierarchy" || assignments.some(row =>
          row.id === event.sessionId && row.character_id === request.characterId
          && (event.sceneId === null || event.sceneId === row.scene || event.category === "roll"))),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

function authorizationFailureResponse(
  authorization: Extract<TabletopSubscriptionAuthorization, { authorized: false }>,
): Response {
  return new Response(
    authorization.status === 401 ? "Unauthorized" : "Forbidden",
    { status: authorization.status },
  );
}

export async function GET(request: Request): Promise<Response> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("Unauthorized", { status: 401 });
  const url = new URL(request.url);
  const subscriptionRequest = parseTabletopSubscriptionRequest(url);
  if (!subscriptionRequest) {
    return new Response("Live subscription mode is invalid.", { status: 400 });
  }
  const initialAuthorization = await resolveTabletopSubscriptionAuthorization(
    session.user.id,
    session.session.id,
    subscriptionRequest,
  );
  if (!initialAuthorization.authorized) {
    return authorizationFailureResponse(initialAuthorization);
  }
  const peer = subscriptionRequest.mode === "player" && subscriptionRequest.consoleScope
    ? `serrian-tide-live-sse:p:${subscriptionRequest.characterId}` : "serrian-tide-live-sse";

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return new Response("Live synchronization is unavailable.", { status: 503 });
  const client = new Client({ connectionString, application_name: peer, connectionTimeoutMillis: 6000, query_timeout: 6000 });
  let revocationObserved = false;
  let closeClient: (() => Promise<void>) | null = null;
  const onRevocationNotification = (notification: Notification) => {
    if (notification.channel !== LIVE_SESSION_REVOCATION_CHANNEL) return;
    const event = parseLiveSessionRevocationPayload(notification.payload);
    if (!event || !liveSessionRevocationMatchesUser(event, session.user.id)) return;
    revocationObserved = true;
    void closeClient?.();
  };
  const closeUnstartedClient = async () => {
    client.off("notification", onRevocationNotification);
    await client.query(`UNLISTEN ${TABLETOP_LIVE_CHANNEL}`).catch(() => undefined);
    await client.query(`UNLISTEN ${LIVE_SESSION_REVOCATION_CHANNEL}`).catch(() => undefined);
    await client.end().catch(() => undefined);
  };
  client.on("notification", onRevocationNotification);

  let refreshedAuthorization: TabletopSubscriptionAuthorization;
  try {
    await client.connect();
    await client.query(`LISTEN ${TABLETOP_LIVE_CHANNEL}`);
    await client.query(`LISTEN ${LIVE_SESSION_REVOCATION_CHANNEL}`);
    refreshedAuthorization = await resolveTabletopSubscriptionAuthorization(
      session.user.id,
      session.session.id,
      subscriptionRequest,
    );
  } catch {
    await closeUnstartedClient();
    return new Response("Live synchronization is unavailable.", { status: 503 });
  }
  if (!refreshedAuthorization.authorized || revocationObserved) {
    await closeUnstartedClient();
    return refreshedAuthorization.authorized
      ? new Response("Unauthorized", { status: 401 })
      : authorizationFailureResponse(refreshedAuthorization);
  }
  const subscribedCampaign = refreshedAuthorization.campaignId;
  let membership = refreshedAuthorization.membership;

  const encoder = new TextEncoder();
  let closed = false;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (name: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      let pending: TabletopLiveEvent[] = [];
      let refreshAll = false;
      let checking = false;
      let pulse = true;
      let lastOnline = "";
      // Authorize again after every wait. A slow subscriber gets one fresh
      // snapshot request instead of an unbounded queue of old notifications.
      const drain = async () => {
        if (checking || closed) return;
        checking = true;
        try {
          while (!closed && (pending.length || pulse || refreshAll)) {
            const batch = pending;
            const tick = pulse;
            const reset = refreshAll;
            pending = [];
            pulse = refreshAll = false;
            const current = await resolveTabletopSubscriptionAuthorization(
              session.user.id, session.session.id, subscriptionRequest);
            if (closed || revocationObserved) return;
            if (!current.authorized || current.campaignId !== subscribedCampaign) {
              send("revoked", {});
              await cleanup();
              return;
            }
            if (current.membership !== membership || reset || batch.some(current.accepts)) {
              send("invalidation", {});
            }
            membership = current.membership;
            if (tick) {
              send("heartbeat", {});
              if (subscriptionRequest.mode === "god") {
                const online = await client.query<{id:number}>(`select distinct c.id from pg_stat_activity a
                  join campaign_character c on a.application_name='serrian-tide-live-sse:p:' || c.id::text
                  join campaign_player p on p.campaign_id=c.campaign_id and p.user_id=c.player_user_id
                  join campaign g on g.id=c.campaign_id
                  join user_role u on u.user_id=g.created_by_user_id and u.role='god'
                  where c.campaign_id=$1 and g.created_by_user_id=$2 and g.archived_at is null
                    and c.archived_at is null and not c.is_npc and not p.is_npc_controller
                    and a.datname=current_database() and a.usename=current_user order by c.id`,
                  [subscriptionRequest.campaignId, session.user.id]);
                const ids = online.rows.map(row => row.id);
                if (JSON.stringify(ids) !== lastOnline && !closed && !revocationObserved) {
                  lastOnline = JSON.stringify(ids);
                  send("presence", ids);
                }
              }
            }
          }
        } catch {
          void cleanup();
        } finally {
          checking = false;
        }
      };
      const onNotification = (notification: Notification) => {
        if (notification.channel !== TABLETOP_LIVE_CHANNEL || !notification.payload) return;
        try {
          const event = parseTabletopInvalidation(JSON.parse(notification.payload));
          if (!event || !initialAuthorization.authorized || event.campaignId !== initialAuthorization.campaignId) return;
          if (subscriptionRequest.mode === "player" && !eventMatchesPlayerSubscription(event, {
            characterId: subscriptionRequest.characterId, campaignId: initialAuthorization.campaignId, encounterId: null,
          })) return;
          if (pending.length < 64) pending.push(event);
          else refreshAll = true;
          void drain();
        } catch {
          // Invalid database notifications are ignored; they are never browser authority.
        }
      };
      const cleanup = async () => {
        if (closed) return;
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        client.off("notification", onRevocationNotification);
        client.off("notification", onNotification);
        client.off("error", onError);
        await client.query(`UNLISTEN ${TABLETOP_LIVE_CHANNEL}`).catch(() => undefined);
        await client.query(`UNLISTEN ${LIVE_SESSION_REVOCATION_CHANNEL}`).catch(() => undefined);
        await client.end().catch(() => undefined);
        try { controller.close(); } catch { /* stream already closed */ }
      };
      const onError = () => void cleanup();
      closeClient = async () => {
        if (!closed && revocationObserved) send("revoked", {});
        await cleanup();
      };
      client.on("notification", onNotification);
      client.on("error", onError);
      request.signal.addEventListener("abort", () => void cleanup(), { once: true });
      if (request.signal.aborted || revocationObserved) {
        void cleanup();
        return;
      }
      heartbeat = setInterval(() => {
        pulse = true;
        void drain();
      }, 8000);
      send("ready", { connected: true });
      void drain();
    },
    async cancel() {
      await closeClient?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
