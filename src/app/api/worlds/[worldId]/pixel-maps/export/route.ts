import { z } from "zod";
import { pixelMapExportOptions, PIXEL_EXPORT_MAX_BYTES } from "@/features/map-rendering/pixel-map-export";
import { worldRequest } from "@/features/worlds/http";
import { WorldError } from "@/features/worlds/world-errors";
import { preparePixelMapExport } from "@/features/worlds/pixel-map-export-source";
import { renderPixelMapOutput } from "@/features/worlds/pixel-map-export-render";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let inProgress = 0;

export async function GET(request: Request, { params }: { params: Promise<{ worldId: string }> }) {
  return worldRequest(request, false, async userId => {
    const worldId = z.uuid().parse((await params).worldId);
    if (request.headers.get("X-World-Actor") !== userId) throw new WorldError("Open the export controls from this signed-in World.", 403);
    const input = new URL(request.url).searchParams.get("options");
    if (!input || input.length > 4_096) throw new WorldError("Open the Atlas export controls and choose a bounded export.", 400);
    let payload: unknown;
    try { payload = JSON.parse(input); }
    catch { throw new WorldError("The Atlas export settings are invalid. Reopen the export controls and try again.", 400); }
    const options = pixelMapExportOptions.parse(payload);
    if (inProgress >= 2) throw new WorldError("Atlas is already preparing exports. Try again once one finishes.", 429);
    inProgress++;
    try {
      const source = await preparePixelMapExport(userId, worldId, options);
      const result = await renderPixelMapOutput(source, options);
      if (result.bytes.length > PIXEL_EXPORT_MAX_BYTES) throw new WorldError("The export exceeds 32 MiB. Use fewer layers, a smaller area or a lower resolution.", 413);
      await source.recheck();
      const stem = source.title.replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 90) || "atlas-map";
      return new Response(new Uint8Array(result.bytes), {
        headers: {
          "Content-Type": result.contentType,
          "Content-Disposition": `attachment; filename="${stem}-r${options.revision}.${options.format}"`,
          "Content-Security-Policy": "default-src 'none'; img-src data:; sandbox",
        },
      });
    } finally {
      inProgress--;
    }
  });
}
