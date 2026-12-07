import {requireAdmin} from "@/lib/server-access";
import {ArtworkManager} from "@/features/worlds/artwork-manager";
import {OfficialArtworkLibrary} from "@/features/worlds/official-artwork-library";
import Link from "next/link";
import {z} from "zod";

export default async function OfficialArtworkPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const session=await requireAdmin();
  const params=await searchParams;
  const collection=z.uuid().safeParse(params.collection).data;
  const version=z.coerce.number().int().positive().max(1000000).safeParse(params.version).data;
  const asset=z.uuid().safeParse(params.asset).data;
  return <main className="mx-auto w-full max-w-[104rem] p-3 sm:p-6">
    {params.workshop==="1"?<>
      <Link className="st-button is-secondary mb-4" href="/admin/artwork">Back to artwork library</Link>
      <ArtworkManager actorId={session.user.id} official initialCollection={collection} initialVersion={version} initialAsset={asset}/>
    </>:<OfficialArtworkLibrary actorId={session.user.id}/>}
  </main>;
}
