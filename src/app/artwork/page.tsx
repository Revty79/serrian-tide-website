import { AuthenticatedNavigation } from "@/app/authenticated-navigation";
import { ArtworkManager } from "@/features/worlds/artwork-manager";
import { requireArtworkAccessContext } from "@/lib/server-access";

export default async function MyArtworkPage() {
  const { session, roles } = await requireArtworkAccessContext();
  const privateSpritesOnly = !roles.some(role => role === "god" || role === "admin");
  return <>
    <AuthenticatedNavigation context={privateSpritesOnly ? "realms" : "worlds"} roles={roles} username={session.user.username ?? session.user.name} />
    <main className="mx-auto w-full max-w-screen-2xl p-4 sm:p-8">
      <ArtworkManager actorId={session.user.id} privateSpritesOnly={privateSpritesOnly} />
    </main>
  </>;
}
