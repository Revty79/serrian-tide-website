import { redirect } from "next/navigation";

import { requirePlayer } from "@/lib/server-access";

// No query parameter or account role re-enables the preserved legacy interface.
export default async function RetiredPlayerTabletopPage() {
  await requirePlayer().catch(() => redirect("/access"));
  redirect("/access");
}
