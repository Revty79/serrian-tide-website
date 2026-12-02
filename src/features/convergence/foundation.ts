export function convergenceSelectionId(value?: string | string[]): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || raw === "") return null;
  const id = Number(raw);
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(id)) throw new Error("Selection unavailable.");
  return id;
}

export function convergenceGodHref(workspace: "prepare" | "run-active", campaignId: number | null) {
  return `/convergence/god/${workspace}${campaignId === null ? "" : `?campaign=${campaignId}`}`;
}
