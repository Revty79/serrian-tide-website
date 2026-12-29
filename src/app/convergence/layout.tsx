import { redirect } from "next/navigation";
import { AuthenticatedNavigation } from "@/app/authenticated-navigation";
import { convergenceIdentity } from "@/features/convergence/foundation-service";

export default async function ConvergenceLayout({ children }: { children: React.ReactNode }) {
  const { session, roles } = await convergenceIdentity().catch(() => redirect("/login"));
  return <><div className="ct-website"><AuthenticatedNavigation context="convergence" roles={roles} username={session.user.displayUsername || session.user.username || session.user.name} /></div>{children}</>;
}
