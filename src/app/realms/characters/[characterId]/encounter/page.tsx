import { redirect } from "next/navigation";

import { requirePlayer } from "@/lib/server-access";

export default async function RetiredPlayerEncounterPage() {
  await requirePlayer().catch(() => redirect("/access"));
  redirect("/access");
}
