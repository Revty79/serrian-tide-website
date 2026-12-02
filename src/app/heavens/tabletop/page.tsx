import { redirect } from "next/navigation";

import { requireGodOrAdminAccessContext } from "@/lib/server-access";

// Pass 0.1: preserve legacy-page.tsx for evaluation, without mounting its interface.
export default async function RetiredGodTabletopPage() {
  await requireGodOrAdminAccessContext().catch(() => redirect("/access"));
  redirect("/access");
}
