import {requireWorldsAccessContext} from "@/lib/server-access";
import {ArtworkManager} from "@/features/worlds/artwork-manager";
import {AuthenticatedNavigation} from "@/app/authenticated-navigation";
export default async function MyArtworkPage(){const access=await requireWorldsAccessContext();return <><AuthenticatedNavigation context="worlds" roles={access.roles} username={access.session.user.username??access.session.user.name}/><main className="mx-auto w-full max-w-screen-2xl p-4 sm:p-8"><ArtworkManager actorId={access.session.user.id} canManage={access.roles.some(role=>role==="god"||role==="admin")}/></main></>;}
