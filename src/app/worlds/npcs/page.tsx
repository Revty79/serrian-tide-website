import { redirect } from "next/navigation";

import { requireGodOrAdminAccessContext } from "@/lib/server-access";

import "@/app/heavens/npcs/npcs.css";
import { listNpcCampaigns } from "@/app/heavens/npcs/actions";
import { NpcWorkspace } from "@/app/heavens/npcs/npc-workspace";

export default async function NpcsPage() {
  const access = await requireGodOrAdminAccessContext().catch(() => redirect("/access"));
  const campaigns = await listNpcCampaigns();
  return <NpcWorkspace campaigns={campaigns} isAdmin={access.roles.includes("admin")} actorId={access.session.user.id} />;
}
