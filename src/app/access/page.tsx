import { Dashboard } from "@/features/navigation/directory/dashboard";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { db } from "@/db";
import { userRole } from "@/db/authorization-schema";
import { hasWorldsInvitationAccess } from "@/features/worlds/world-collaboration-service";
import {
  getAccessDestinationCards,
} from "@/features/navigation/access-directory";

export default async function AccessPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const assignedRoles = await db
    .select({
      role: userRole.role,
    })
    .from(userRole)
    .where(eq(userRole.userId, session.user.id));

  const availableOptions = getAccessDestinationCards(
    assignedRoles.map((entry) => entry.role),
    assignedRoles.some(entry=>entry.role==="god"||entry.role==="admin")?false:await hasWorldsInvitationAccess(session.user.id),
  );

  return <Dashboard username={session.user.name} cards={availableOptions} />;
}
