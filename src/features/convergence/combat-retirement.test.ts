import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import surface from "./combat-action-surface.json";
import { assertNoncombatEncounterType, assertNoncombatRollRequest, combatComingSoonMessage } from "./retirement";

test("all original noncombat types remain usable; combat and bound action Rolls fail closed", () => {
  for (const kind of ["social", "exploration", "chase", "hazard", "other"]) assert.doesNotThrow(() => assertNoncombatEncounterType(kind));
  assert.throws(() => assertNoncombatEncounterType("combat"), { message: combatComingSoonMessage });
  for (const purposeKind of ["free", "attribute", "skill", "ability", "other"]) assert.doesNotThrow(() => assertNoncombatRollRequest({ purposeKind, pendingActionId: null, reactionId: null }));
  for (const input of [{ purposeKind: "attack" }, { purposeKind: "defense" }, { pendingActionId: 1 }, { reactionId: 1 }, { pendingActionId: 0 }]) assert.throws(() => assertNoncombatRollRequest(input), { message: combatComingSoonMessage });
});

test("retirement authenticates first and has no owner, role or environment bypass", async () => {
  const code = ts.transpileModule(readFileSync("src/features/convergence/combat-retirement.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const roles of [null, [], ["player"], ["god"], ["admin"], ["admin", "god", "player"]]) {
    let calls = 0;
    const exports: { requireCombatUnavailable?: () => Promise<never> } = {};
    runInNewContext(code, { exports, require(specifier: string) {
      if (specifier === "server-only") return {};
      if (specifier === "./retirement") return { combatComingSoonMessage };
      if (specifier === "@/lib/server-access") return { requireSession: async () => { calls++; if (roles === null) throw Error("Sign in required"); return { user: { id: "actor" }, roles }; } };
      throw Error(`Unexpected retirement dependency: ${specifier}`);
    } });
    assert.ok(exports.requireCombatUnavailable);
    await assert.rejects(exports.requireCombatUnavailable(), { message: roles === null ? "Sign in required" : combatComingSoonMessage });
    assert.equal(calls, 1);
  }
});

test("every inventoried combat network export refuses before reading its arguments or invoking the old body", () => {
  let checked = 0;
  for (const row of surface.modules) {
    const source = readFileSync(row.file, "utf8"), ast = ts.createSourceFile(row.file, source, ts.ScriptTarget.Latest, true);
    const declarations = ast.statements.filter(ts.isFunctionDeclaration).filter(n => n.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword));
    assert.deepEqual(declarations.map(n => n.name!.text).sort(), [...row.retired, ...row.retained].sort(), row.file);
    for (const name of row.retired) {
      const declaration = declarations.find(n => n.name?.text === name)!;
      assert.match(declaration.body!.statements[0].getText(ast), /^await requireCombatUnavailable\(\);$/, `${row.file}: ${name}`);
      checked++;
    }
    for (const name of row.retained) assert.doesNotMatch(declarations.find(n => n.name?.text === name)!.body!.statements[0].getText(ast), /requireCombatUnavailable/, name);
  }
  assert.equal(checked, 180);
  assert.deepEqual(surface.modules.flatMap(m => m.retained).sort(), ["finalizeEncounterCloseout", "getEncounterCloseout", "getEncounterCreatureCatalog", "spawnEncounterCreatures"].sort());
});

test("every inventoried combat action authenticates then refuses before any original execution, for every role", async () => {
  let count = 0;
  for (const role of ["anonymous", "player", "god", "admin", "admin-god-player", "roleless"]) {
    const guardExports: { requireCombatUnavailable?: () => Promise<never> } = {};
    const guard = ts.transpileModule(readFileSync("src/features/convergence/combat-retirement.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    let authentications = 0;
    runInNewContext(guard, { exports: guardExports, require(specifier: string) {
      if (specifier === "server-only") return {};
      if (specifier === "./retirement") return { combatComingSoonMessage };
      if (specifier === "@/lib/server-access") return { requireSession: async () => { authentications++; if (role === "anonymous") throw Error("Sign in"); return {user: {id:role}}; } };
      throw Error(`Unexpected guard dependency: ${specifier}`);
    } });
    for (const entry of surface.modules) {
      const source = readFileSync(entry.file, "utf8"), ast = ts.createSourceFile(entry.file, source, ts.ScriptTarget.Latest, true);
      const functions = ast.statements.filter(ts.isFunctionDeclaration).filter(fn => fn.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword));
      assert.deepEqual(functions.map(fn => fn.name!.text).sort(), [...entry.retired, ...entry.retained].sort(), entry.file);
      for (const name of entry.retired) {
        const fn = functions.find(fn => fn.name?.text === name)!;
        assert.equal(fn.body?.statements[0]?.getText(ast), "await requireCombatUnavailable();", `${entry.file}:${name}`);
        // Execute the real retained function body, with all later domain references absent.
        // An accidental fall-through fails instead of invoking a simulated domain service.
        const exports: Record<string, (...args: unknown[]) => Promise<unknown>> = {};
        const isolated = ts.transpileModule(`export ${fn.getText(ast).replace(/^export\s+/, "")}`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
        runInNewContext(isolated, { exports, requireCombatUnavailable: guardExports.requireCombatUnavailable });
        await assert.rejects(exports[name](), error => typeof error === "object" && error !== null && "message" in error && error.message === (role === "anonymous" ? "Sign in" : combatComingSoonMessage));
        count++;
      }
    }
    assert.equal(authentications, count / (role === "anonymous" ? 1 : ["anonymous", "player", "god", "admin", "admin-god-player", "roleless"].indexOf(role) + 1));
  }
  assert.ok(count >= 180 * 6);
});
