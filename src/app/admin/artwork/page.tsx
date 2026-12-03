import {requireAdmin} from "@/lib/server-access";
import {ArtworkManager} from "@/features/worlds/artwork-manager";
export default async function OfficialArtworkPage(){const session=await requireAdmin();return <main className="mx-auto w-full max-w-screen-2xl p-4 sm:p-8"><ArtworkManager actorId={session.user.id} official/></main>;}
