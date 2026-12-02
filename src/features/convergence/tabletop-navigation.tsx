"use client";
import { createContext, useContext, type ReactNode } from "react";

export type ConvergenceTabletopMode = "prepare" | "run-active" | "player";
const Context = createContext<ConvergenceTabletopMode | null>(null);
export function ConvergenceTabletopProvider({ mode, children }: { mode: ConvergenceTabletopMode; children: ReactNode }) {
  return <Context.Provider value={mode}>{children}</Context.Provider>;
}
export function useConvergenceTabletop() {
  const mode = useContext(Context);
  return {
    mode,
    preparation: mode === "prepare",
    godPath: mode ? `/convergence/god/${mode === "run-active" ? "run-active" : "prepare"}` : "/heavens/tabletop",
    playerPath: mode ? "/convergence/play" : "/realms/tabletop",
  };
}
