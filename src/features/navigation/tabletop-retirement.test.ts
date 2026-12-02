import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

import { getAccessDestinationCards } from "./access-directory";
import {
  getContextNavigationItems,
  getNavigationBreadcrumbs,
  getRoleDestinations,
  type SerrianAppRole,
} from "./authenticated-navigation";

const retiredPages = [
  ["src/app/heavens/tabletop/page.tsx", "requireGodOrAdminAccessContext"],
  ["src/app/realms/tabletop/page.tsx", "requirePlayer"],
  ["src/app/realms/characters/[characterId]/encounter/page.tsx", "requirePlayer"],
] as const;
const roleSets: SerrianAppRole[][] = [
  [], ["admin"], ["god"], ["player"], ["admin", "god"],
  ["admin", "player"], ["god", "player"], ["admin", "god", "player"],
];
const retiredHref = /\/(?:heavens|realms)\/tabletop(?:[/?#]|$)|\/realms\/characters\/[^/]+\/encounter(?:[/?#]|$)/;

test("all role combinations retain their paths without legacy Tabletop destinations", () => {
  for (const roles of roleSets) {
    for (const destination of [...getRoleDestinations(roles), ...getAccessDestinationCards(roles)]) {
      assert.doesNotMatch(destination.href, retiredHref);
    }
  }
  for (const context of ["admin", "heavens", "realms", "worlds"] as const) {
    const items = getContextNavigationItems(context, "/realms/characters/42/spellbook");
    assert.equal(items.filter(({ href }) => href === "/commons").length, 1);
    for (const item of items) assert.doesNotMatch(item.href, retiredHref);
  }
  for (const url of ["/realms/tabletop", "/heavens/tabletop", "/realms/characters/42/encounter"]) {
    for (const item of getNavigationBreadcrumbs(url, url.startsWith("/heavens") ? "heavens" : "realms")) {
      assert.doesNotMatch(item.href, retiredHref);
    }
  }
});

test("retired routes authenticate, ignore every query, and redirect every role before loading gameplay", async () => {
  for (const [file, requiredGuard] of retiredPages) {
    for (const roles of roleSets) {
      let checks = 0;
      const redirect = (destination: string): never => { throw new Error(`redirect:${destination}`); };
      const guard = async () => {
        checks++;
        const permitted = requiredGuard === "requirePlayer"
          ? roles.includes("player")
          : roles.includes("god") || roles.includes("admin");
        if (!permitted) throw new Error("access denied");
        return { roles };
      };
      const routeModule = { exports: {} as { default: (props: unknown) => Promise<unknown> } };
      const code = ts.transpileModule(readFileSync(file, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText;
      runInNewContext(code, {
        exports: routeModule.exports,
        require: (specifier: string) => {
          if (specifier === "next/navigation") return { redirect };
          if (specifier === "@/lib/server-access") return { [requiredGuard]: guard };
          throw new Error(`Retired route must not load gameplay: ${specifier}`);
        },
      });
      const unread = { then: () => { throw new Error("Retired routes must not read URL input"); } };
      await assert.rejects(routeModule.exports.default({ params: unread, searchParams: unread }), {
        message: "redirect:/access",
      });
      assert.equal(checks, 1, `${file}: authentication must still run for ${roles.join(",") || "anonymous"}`);
    }
  }
});

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : /\.[jt]sx?$/.test(file) ? [file] : [];
  });
}

test("no mounted route can import the preserved legacy page or Tabletop screen implementations", () => {
  const forbidden = new Set([
    "src/app/heavens/tabletop/legacy-page.tsx",
    "src/app/realms/tabletop/legacy-page.tsx",
    "src/app/heavens/tabletop/tabletop-workspace.tsx",
    "src/app/realms/tabletop/player-tabletop-workspace.tsx",
    "src/features/combat-screen/combat-route.tsx",
    "src/features/combat-screen/combat-screen.tsx",
  ].map((file) => path.resolve(file)));
  const queue = sourceFiles("src/app").filter((file) => /(?:^|[\\/])(?:page|layout|route)\.[jt]sx?$/.test(file));
  const visited = new Set<string>();
  while (queue.length) {
    const file = path.resolve(queue.pop()!);
    if (visited.has(file)) continue;
    visited.add(file);
    assert.equal(forbidden.has(file), false, `Mounted import graph reached retired UI: ${file}`);
    const imports = ts.preProcessFile(readFileSync(file, "utf8"), true, true).importedFiles;
    for (const { fileName } of imports) {
      const target = fileName.startsWith("@/") ? path.resolve("src", fileName.slice(2))
        : fileName.startsWith(".") ? path.resolve(path.dirname(file), fileName) : null;
      if (!target) continue;
      const resolved = [target, `${target}.ts`, `${target}.tsx`, path.join(target, "index.ts"), path.join(target, "index.tsx")]
        .find((candidate) => /\.[jt]sx?$/.test(candidate) && existsSync(candidate));
      if (resolved) queue.push(resolved);
    }
  }
  assert.ok(visited.size > 100, "Traverse the actual mounted application dependency graph");
});

test("Character and Realms quick actions no longer offer the retired interface", () => {
  for (const file of ["src/app/characters/character-editor.tsx", "src/app/realms/realms-dashboard.tsx"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /Player Tabletop|TABLETOP CONSOLE|tabletopHref|\/realms\/tabletop/);
  }
});
