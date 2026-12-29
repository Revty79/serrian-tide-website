import Link from "next/link";
import { CardPanel } from "@/components/cards";
import { ContextSelectForm } from "@/components/context-select-form";
import { notFound, redirect } from "next/navigation";
import { ChatWorkspace } from "@/app/chat/chat-workspace";
import { convergenceIdentity } from "@/features/convergence/foundation-service";
import { convergenceSelectionId } from "@/features/convergence/foundation";
import { getChatWorkspaceBootstrap, listAccessibleChatRooms } from "@/features/chat/chat-service";
import { ChatError } from "@/features/chat/chat";
import { commonsHref } from "@/features/chat/chat-routes";
import styles from "../convergence.module.css";

export const metadata = { title: "Campaign Communication | Convergence | Serrian Tide" };

export default async function CampaignCommunication({ searchParams }: { searchParams: Promise<{ campaign?: string | string[]; room?: string | string[] }> }) {
  const { session, roles } = await convergenceIdentity();
  if (!roles.length) return <main className={styles.page}><h1>Campaign Communication</h1><CardPanel className={styles.section}><h2>Chat access is not assigned</h2><p>This account needs an existing Player, G.O.D. or Administrator role to use Chat.</p></CardPanel><Link href="/convergence">Back to Convergence</Link></main>;
  const query = await searchParams;
  let campaignId: number | null;
  try { campaignId = convergenceSelectionId(query.campaign); } catch { notFound(); }
  const directory = await listAccessibleChatRooms(session.user.id).catch((error) => {
    if (error instanceof ChatError && error.code === "ACCESS_DENIED") redirect("/access");
    throw error;
  });
  const campaigns = [...new Map(directory.campaignRooms.map((room) => [room.campaignId, room.campaignName])).entries()];
  if (campaignId === null) return <main className={styles.page}>
    <header className={styles.header}><p className={styles.eyebrow}>Convergence</p><h1>Campaign Communication</h1></header>
    <CardPanel className={styles.section}><h2>Choose a Campaign</h2><p>Existing Campaign owners and members can use their authorized channels without an active gameplay Session.</p>
      {campaigns.length ? <ContextSelectForm className={styles.form} action="/convergence/communication" fallbackLabel="Open Campaign Communication"><label className="st-field">Campaign<select className="st-control" name="campaign" required defaultValue=""><option value="" disabled>Choose a Campaign</option>{campaigns.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label></ContextSelectForm> : <p>No Campaign conversations are currently available to this account.</p>}
    </CardPanel><nav className={styles.links} aria-label="Communication return navigation"><Link href="/convergence">Back to Convergence</Link><Link href="/commons">The Commons</Link><Link href="/access">Return to Pathways</Link></nav>
  </main>;
  if (!campaigns.some(([id]) => id === campaignId)) notFound();
  const requestedRoomSlug = typeof query.room === "string" ? query.room : null;
  const communityRoom = [...directory.globalRooms, ...directory.directConversations].find((room) => room.slug === requestedRoomSlug);
  if (communityRoom) redirect(commonsHref(communityRoom.slug));
  if (requestedRoomSlug && !directory.campaignRooms.some((room) => room.campaignId === campaignId && room.slug === requestedRoomSlug)) notFound();
  const home = { kind: "campaign" as const, campaignId };
  const bootstrap = await getChatWorkspaceBootstrap(session.user.id, requestedRoomSlug, home);
  return <ChatWorkspace key={campaignId} initialBootstrap={bootstrap} home={home} />;
}
