import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  CROSSROADS_ACCESS_CARD,
  getAccessDestinationCards,
} from "./access-directory";
import type { SerrianAppRole } from "./authenticated-navigation";

const expectedByRole: Array<{
  role: SerrianAppRole;
  titles: string[];
}> = [
  { role: "player", titles: ["THE REALMS", "THE COMMONS", "CONVERGENCE"] },
  { role: "god", titles: ["THE HEAVENS", "WORLDS", "THE COMMONS", "CONVERGENCE"] },
  { role: "admin", titles: ["ADMIN", "WORLDS", "THE COMMONS", "CONVERGENCE"] },
];

test("single-role Paths reserves Worlds for G.O.D. and Admin accounts", () => {
  for (const expectation of expectedByRole) {
    const cards = getAccessDestinationCards([expectation.role]);
    assert.deepEqual(cards.map(({ title }) => title), expectation.titles);
    assert.equal(cards.filter(({ href }) => href === "/commons").length, 1);
  }
});

test("multi-role Paths stays ordered and never duplicates the universal destination", () => {
  const cards = getAccessDestinationCards(["player", "god", "admin", "player"]);
  assert.deepEqual(cards.map(({ title }) => title), [
    "ADMIN",
    "THE HEAVENS",
    "THE REALMS",
    "WORLDS",
    "THE COMMONS",
    "CONVERGENCE",
  ]);
  assert.equal(cards.filter(({ key }) => key === "crossroads").length, 1);
  assert.equal(new Set(cards.map(({ key }) => key)).size, cards.length);
});

test("Crossroads has a stable non-role identity and roleless Users receive no usable card", () => {
  assert.equal(CROSSROADS_ACCESS_CARD.key, "crossroads");
  assert.equal(CROSSROADS_ACCESS_CARD.href, "/commons");
  assert.equal(CROSSROADS_ACCESS_CARD.role, undefined);
  assert.deepEqual(getAccessDestinationCards([]).map(({ href }) => href), ["/convergence"]);
});

test("Paths centers partial rows and scales from four columns down to one", () => {
  const css = readFileSync("src/features/navigation/directory/dashboard.module.css", "utf8");
  assert.deepEqual(Array.from(css.matchAll(/--columns: (\d)/g), m => Number(m[1])), [4, 3, 2, 1]);
  assert.match(css, /\.grid\s*\{[^}]*flex-wrap: wrap;[^}]*justify-content: center;/);
  assert.match(css, /flex: 0 0 var\(--card-width\)/);
});

test("Paths renders stable card keys and no longer redirects a single-role User", () => {
  const page = readFileSync(join(process.cwd(), "src/app/access/page.tsx"), "utf8");
  assert.match(page, /getAccessDestinationCards/);
  const directory = readFileSync("src/features/navigation/directory/dashboard.tsx", "utf8");
  assert.ok(page.includes("cards={availableOptions}"));
  assert.ok(directory.includes("data-card-count={cards.length}"));
  assert.ok(directory.includes("key={card.key}"));
  assert.doesNotMatch(page, /searchParams|NODE_ENV/);
  assert.doesNotMatch(page, /availableOptions\.length === 1/);
  assert.doesNotMatch(page, /redirect\(availableOptions\[0\]\.href\)/);
});

test("Crossroads remains a header destination instead of being embedded in gameplay content", () => {
  const prohibitedContentRoots = [
    "src/app/characters",
    "src/app/realms/characters",
    "src/app/heavens/campaigns",
    "src/app/heavens/tabletop",
  ];

  for (const root of prohibitedContentRoots) {
    const files = readdirSync(join(process.cwd(), root), {
      recursive: true,
      withFileTypes: true,
    });

    for (const file of files) {
      if (!file.isFile() || !file.name.endsWith(".tsx")) {
        continue;
      }
      const sourcePath = join(file.parentPath, file.name);
      const source = readFileSync(sourcePath, "utf8");
      assert.doesNotMatch(
        source,
        /(?:href\s*=\s*["']\/chat(?:[?"']|$)|<ChatWorkspace\b)/,
        `${sourcePath} must not embed Crossroads controls or workspace content`,
      );
    }
  }
});

test("Crossroads runtime implementation stays outside Character and tabletop mechanical domains", () => {
  const prohibitedRuntimeRoots = [
    "src/features/active-state",
    "src/features/characters",
    "src/features/creatures",
    "src/features/items",
    "src/features/mechanical-effects",
    "src/features/spell-construction",
    "src/features/tabletop-operations",
  ];

  for (const root of prohibitedRuntimeRoots) {
    const files = readdirSync(join(process.cwd(), root), {
      recursive: true,
      withFileTypes: true,
    });
    for (const file of files) {
      if (!file.isFile() || !/\.(?:ts|tsx)$/.test(file.name)) continue;
      const sourcePath = join(file.parentPath, file.name);
      const source = readFileSync(sourcePath, "utf8");
      assert.doesNotMatch(
        source,
        /@\/features\/chat|@\/app\/chat|<ChatWorkspace\b|<ChatLiveConnection\b/,
        `${sourcePath} must not depend on the Crossroads runtime`,
      );
    }
  }
});
