import { redirect } from "next/navigation";

import { requireGodOrAdminAccessContext } from "@/lib/server-access";

import { listCampaignsForGod } from "./actions";
import "./campaigns.css";
import { CampaignWorkspace } from "./campaign-workspace";

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; section?: string }>;
}) {
  const access=await requireGodOrAdminAccessContext().catch(() => redirect("/access"));
  const query = await searchParams;
  const requestedCampaignId = Number(query.campaign);
  const initialCampaignId = Number.isInteger(requestedCampaignId) && requestedCampaignId > 0
    ? requestedCampaignId
    : null;
  const campaigns = await listCampaignsForGod();
  return (
    <CampaignWorkspace
      key={access.session.user.id}
      actorId={access.session.user.id}
      initialCampaigns={campaigns}
      initialCampaignId={initialCampaignId}
      initialTab={query.section==="creatures"?"creatures":"rules"}
    />
  );
}
