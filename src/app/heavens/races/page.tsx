import { redirect } from "next/navigation";

import { requireGodOrAdminAccessContext } from "@/lib/server-access";

import "../skills/skills.css";
import { listRaces } from "./actions";
import "./races.css";
import { RaceWorkspace } from "./race-workspace";

export default async function RacesPage() {
  const { session, roles } = await requireGodOrAdminAccessContext()
    .catch(() => redirect("/access"));

  const initialLibrary = await listRaces({ page: 1, pageSize: 40 });

  return (
    <RaceWorkspace
      canManageCanon={roles.includes("admin")}
      initialLibrary={initialLibrary}
      actorId={session.user.id}
      username={session.user.username ?? session.user.name ?? "G.O.D."}
    />
  );
}
