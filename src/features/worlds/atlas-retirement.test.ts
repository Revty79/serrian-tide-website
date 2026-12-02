import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import { atlasRetirementMessage, isMapOnlyWorldsApi, isRetiredAtlasMutation, isRetiredTownMapCommand, normalizeWorldsQuery } from "./atlas-availability";

const worldId = "11111111-1111-4111-8111-111111111111";
const root = `/api/worlds/${worldId}`;

test("exclusive native authoring and historical dispatch are retired while shared writes remain available", () => {
  for (const tail of ["terrain", "terrain/regions", "terrain/transfers", "terrain/artwork", "terrain/geography/records", "terrain/hierarchy", "town-maps", "building-floors", "underground", "crafts", "assets", "templates", "atlas-history", "atlas-history/conditions"]) {
    for (const suffix of ["", "/"]) assert.equal(isRetiredAtlasMutation(`${root}/${tail}${suffix}`, new URLSearchParams()), true, tail);
  }
  assert.equal(isRetiredAtlasMutation(`${root}/%74errain/labels`, new URLSearchParams()), true);
  for (const tail of ["", "/history", "/towns", "/business", "/calendars", "/peoples", "/links", "/access", "/timelines", "/campaigns", "/milestones"]) {
    assert.equal(isRetiredAtlasMutation(root + tail, new URLSearchParams()), false, tail);
    assert.equal(isRetiredAtlasMutation(root + tail, new URLSearchParams({ historicalAtlas: "retained-scope" })), true, tail);
  }
  for (const route of ["/api/worlds", "/api/worlds/source-rights", "/api/worlds/invitations", "/api/worlds/canon"]) assert.equal(isRetiredAtlasMutation(route, new URLSearchParams()), false, route);
  for (const action of ["save", "archive", "restore", undefined]) assert.equal(isRetiredTownMapCommand({ action }), false);
  for (const action of ["place-new", "place", "remove"]) assert.equal(isRetiredTownMapCommand({ action }), true);
  assert.equal(isRetiredTownMapCommand(null), false);
});

test("bookmarks cannot select terrain, Town, interior, underground or craft editors; narrative context survives", () => {
  for (const tab of ["atlas", "maps", "map", "geography"]) {
    const original = new URLSearchParams({ tab, terrainMap: "map", townMap: "town", townMapCreate: "new", interiorFloor: "floor", interiorBuilding: "building", undergroundSite: "dungeon", undergroundLevel: "level", craft: "ship", atlasState: "state", atlasVersion: "version", timeline: "branch", atlasTimeline: "branch", atlasYear: "12", review: "1", knowledge: "ordinary", worldReturn: "/worlds/retained?tab=history" });
    const normalized = normalizeWorldsQuery(original);
    assert.equal(normalized.get("tab"), "atlas");
    for (const key of ["terrainMap", "townMap", "townMapCreate", "interiorFloor", "interiorBuilding", "undergroundSite", "undergroundLevel", "craft", "atlasState", "atlasVersion"]) assert.equal(normalized.has(key), false, key);
    for (const key of ["timeline", "atlasTimeline", "atlasYear", "review", "knowledge", "worldReturn"]) assert.equal(normalized.get(key), original.get(key), key);
    assert.equal(original.get("terrainMap"), "map");
  }
});

class WorldFailure extends Error { constructor(message: string, readonly status: number) { super(message); } }
type Handler = (request: Request, mutation: boolean, run: (userId: string) => Promise<unknown>) => Promise<Response>;
function httpFixture(role: "anonymous" | "outsider" | "owner" | "editor" | "viewer" | "administrator-review") {
  const exports: { worldRequest?: Handler } = {};
  const actualRequire = createRequire(import.meta.url);
  const code = ts.transpileModule(readFileSync("src/features/worlds/http.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { exports, Response, URL, console, Buffer, require(specifier: string) {
    if (specifier === "server-only") return {};
    if (specifier === "@/lib/server-access") return { requireSession: async () => { if (role === "anonymous") throw Error("Sign in"); return { user: { id: "actor" }, session: { id: "session" } }; } };
    if (specifier === "./world-service") return { WorldError: WorldFailure };
    if (specifier === "./atlas-availability") return { atlasRetirementMessage, isMapOnlyWorldsApi, isRetiredAtlasMutation };
    if (specifier === "./knowledge-preview") return { readOnlyPreview: () => false };
    if (specifier === "./world-permissions") return { worldEditorProofSchema: { parse: (value: unknown) => value } };
    if (specifier === "./world-authorization-context") return { withWorldRequestAuthority: async (_authority: unknown, run: () => Promise<unknown>) => run(), worldRequestAuthority: () => ({ reads: new Map() }) };
    if (specifier === "./world-access-service") return { authorizeWorldRead: async () => { if (role === "outsider") throw new WorldFailure("Unavailable", 404); return { permission: { role } }; }, revalidateWorldResponse: async () => {} };
    if (specifier === "./world-content-projection") return { projectWorldContent: () => { throw Error("Fixture must not invent a protected projection"); } };
    if (specifier === "./world-pinned-content") return { projectWorldPinnedContent: () => { throw Error("Fixture must not invent a protected projection"); } };
    return actualRequire(specifier);
  } });
  assert.ok(exports.worldRequest);
  return exports.worldRequest;
}

test("actual HTTP boundary authenticates and authorizes before refusing stale authoring without parsing or executing it", async () => {
  for (const [role, expected] of [["anonymous", 401], ["outsider", 404], ["viewer", 403], ["administrator-review", 403], ["owner", 410], ["editor", 410]] as const) {
    const handler = httpFixture(role);
    for (const route of [`${root}/terrain`, `${root}/%74errain/styles`, `${root}/history?historicalAtlas=old-context`]) {
      const request = new Request(`http://site.invalid${route}`, { method: "POST", headers: { host: "site.invalid", origin: "http://site.invalid" }, body: "unparsed retired payload" });
      let called = false;
      const response = await handler(request, true, async () => { called = true; throw Error("Retired operation executed"); });
      assert.equal(response.status, expected, `${role} ${route}`);
      assert.equal(called, false);
      assert.equal(request.bodyUsed, false);
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    }
  }
});

test("actual HTTP boundary preserves same-origin protection, authorized retained readers and ordinary shared writes", async () => {
  const handler = httpFixture("owner");
  let calls = 0;
  for (const [tail, method] of [["/terrain", "GET"], ["/assets/image", "GET"], ["/atlas-history", "GET"], ["/history", "POST"], ["/business", "POST"], ["/towns", "POST"]] as const) {
    const response = await handler(new Request(`http://site.invalid${root}${tail}`, { method, headers: { host: "site.invalid", origin: "http://site.invalid" } }), method === "POST", async actor => { assert.equal(actor, "actor"); calls++; return { retained: true }; });
    assert.equal(response.status, 200, tail);
    assert.equal(response.headers.get("X-World-Actor"), "actor");
  }
  assert.equal(calls, 6);
  const forged = await handler(new Request(`http://site.invalid${root}/terrain`, { method: "POST", headers: { host: "site.invalid", origin: "http://evil.invalid" } }), true, async () => { throw Error("Forged origin executed"); });
  assert.equal(forged.status, 403);
});

test("no mounted application route imports a retired Atlas editor", () => {
  function files(dir: string): string[] { return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(path.join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [path.join(dir, entry.name)] : []); }
  const forbidden = new Set(["terrain-editor", "atlas-workspace", "atlas-map-editor", "town-map-editor", "town-map-creation", "building-floor-editor", "interior-editor", "plan-editor", "historical-map-workspace"].map(name => path.resolve(`src/features/worlds/${name}.tsx`)));
  forbidden.add(path.resolve("src/features/combat-screen/combat-route.tsx"));
  forbidden.add(path.resolve("src/features/combat-screen/combat-screen.tsx"));
  const queue = files("src/app").filter(file => /(?:^|[\\/])(?:page|layout|route)\.tsx?$/.test(file));
  const visited = new Set<string>();
  while (queue.length) {
    const file = path.resolve(queue.pop()!);
    if (visited.has(file)) continue;
    visited.add(file);
    assert.equal(forbidden.has(file), false, `Mounted editor: ${file}`);
    const ast = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    for (const statement of ast.statements) {
      if ((!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) || !statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier) || (ts.isImportDeclaration(statement) && statement.importClause?.isTypeOnly) || (ts.isExportDeclaration(statement) && statement.isTypeOnly)) continue;
      const specifier = statement.moduleSpecifier.text;
      const base = specifier.startsWith("@/") ? path.resolve("src", specifier.slice(2)) : specifier.startsWith(".") ? path.resolve(path.dirname(file), specifier) : null;
      if (!base) continue;
      const next = [base + ".ts", base + ".tsx", path.join(base, "index.ts"), path.join(base, "index.tsx")].find(existsSync);
      if (next) queue.push(next);
    }
  }
  assert.ok(visited.size > 100);
});
