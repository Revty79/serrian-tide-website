import { redirect } from "next/navigation";

import { requireGodOrAdminAccessContext } from "@/lib/server-access";

import "../skills/skills.css";
import {
  listChallengeRatingReferences,
  listCreatureFacets,
  listCreatures,
} from "./actions";
import "./creatures.css";
import { CreatureWorkspace } from "./creature-workspace";

export default async function CreaturesPage() {
  const { session, roles } = await requireGodOrAdminAccessContext().catch(() => redirect("/access"));
  const [initialLibrary, initialFacets, initialReferences] = await Promise.all([
    listCreatures({ page: 1, pageSize: 40 }),
    listCreatureFacets(),
    listChallengeRatingReferences(),
  ]);

  return (
    <CreatureWorkspace
      canManageCanon={roles.includes("admin")}
      initialLibrary={initialLibrary}
      initialFacets={initialFacets}
      initialReferences={initialReferences}
      actorId={session.user.id}
      username={session.user.username ?? session.user.name ?? "G.O.D."}
    />
  );
}
