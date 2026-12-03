/** Read-only structural proof for the specifically reviewed historical 0172.
 * No ledger edits, DDL, DML or migration execution. Also runs in the old image
 * through the installed updater's stdin diagnostic, without modifying it. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export async function checkContinuityUnitSchema(client, publishedSql) {
  const lf = publishedSql.replaceAll("\r\n", "\n");
  assert.equal(createHash("sha256").update(lf).digest("hex"), "56b78b1389735f0fb07633b6d048266537898a6a2421e17103ae15bc37c2043c", "SCHEMA_0172_SOURCE");
  assert.equal((await client.query("show transaction_read_only")).rows[0].transaction_read_only, "on", "SCHEMA_0172_READ_ONLY");
  const columns = (await client.query("select a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull required,pg_get_expr(d.adbin,d.adrelid) default_value from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=to_regclass('public.world_continuity_unit') and a.attnum>0 and not a.attisdropped order by a.attnum")).rows;
  assert.deepEqual(columns, ["context_id", "unit_key", "release_id", "source_hash", "local_hash", "updated_at"].map(name => ({ name, type: name === "updated_at" ? "timestamp with time zone" : "text", required: true, default_value: name === "updated_at" ? "now()" : null })), "SCHEMA_0172_COLUMNS");
  const constraints = (await client.query("select k.contype type,k.convalidated validated,k.condeferrable deferred_capable,k.condeferred initially_deferred,array(select a.attname::text from unnest(k.conkey) with ordinality v(num,ord) join pg_attribute a on a.attrelid=k.conrelid and a.attnum=v.num order by v.ord) columns,case when k.confrelid=0 then null else (select n.nspname||'.'||c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.oid=k.confrelid) end referenced_table,array(select a.attname::text from unnest(k.confkey) with ordinality v(num,ord) join pg_attribute a on a.attrelid=k.confrelid and a.attnum=v.num order by v.ord) referenced_columns,k.confdeltype delete_action,k.confupdtype update_action,pg_get_expr(k.conbin,k.conrelid) expression from pg_constraint k where k.conrelid=to_regclass('public.world_continuity_unit') order by k.contype,k.conkey::text")).rows;
  // PG18 records the six NOT NULL constraints in pg_constraint as well.
  assert.equal(constraints.length, 11, "SCHEMA_0172_CONSTRAINTS");
  assert(constraints.every(row => row.validated && !row.deferred_capable && !row.initially_deferred), "SCHEMA_0172_VALIDATED");
  assert.deepEqual(constraints.filter(row => row.type === "n").flatMap(row => row.columns).sort(), columns.map(row => row.name).sort(), "SCHEMA_0172_NOT_NULL");
  assert.deepEqual(constraints.filter(row => row.type === "p").map(row => row.columns), [["context_id", "unit_key"]], "SCHEMA_0172_PRIMARY_KEY");
  const check = constraints.find(row => row.type === "c");
  assert.equal(check?.expression, "(source_hash ~ '^[a-f0-9]{64}$'::text)", "SCHEMA_0172_HASH_CHECK");
  const fks = constraints.filter(row => row.type === "f").map(row => ({ columns: row.columns, table: row.referenced_table, target: row.referenced_columns, delete: row.delete_action, update: row.update_action })).sort((a, b) => a.columns[0].localeCompare(b.columns[0]));
  assert.deepEqual(fks, [
    { columns: ["context_id"], table: "public.world_campaign_continuity", target: ["context_id"], delete: "r", update: "a" },
    { columns: ["local_hash"], table: "public.world_source_blob", target: ["hash"], delete: "r", update: "a" },
    { columns: ["release_id"], table: "public.world_source_release", target: ["id"], delete: "r", update: "a" },
  ], "SCHEMA_0172_FOREIGN_KEYS");
  const indexes = (await client.query("select i.indisvalid valid,i.indisready ready,i.indisunique unique_index,am.amname method,pg_get_expr(i.indpred,i.indrelid) predicate,array(select a.attname::text from unnest(i.indkey) with ordinality v(num,ord) join pg_attribute a on a.attrelid=i.indrelid and a.attnum=v.num order by v.ord) columns from pg_index i join pg_class c on c.oid=i.indexrelid join pg_am am on am.oid=c.relam where c.oid=to_regclass('public.world_continuity_unit_release') and i.indrelid=to_regclass('public.world_continuity_unit')")).rows;
  assert.deepEqual(indexes, [{ valid: true, ready: true, unique_index: false, method: "btree", predicate: null, columns: ["context_id", "release_id"] }], "SCHEMA_0172_INDEX");
  const functions = (await client.query("select p.prosrc source,p.prosecdef security_definer,p.prorettype::regtype::text result,p.provolatile volatility,p.pronargs arguments,l.lanname language,p.proconfig configuration from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang where n.nspname='public' and p.proname='world_continuity_unit_guard'")).rows;
  const body = /CREATE FUNCTION world_continuity_unit_guard\(\) RETURNS trigger LANGUAGE plpgsql AS \$\$([\s\S]*?)\$\$;/.exec(lf)?.[1];
  assert(body, "SCHEMA_0172_FUNCTION_SOURCE");
  assert.deepEqual(functions.map(row => ({ ...row, source: row.source.replaceAll("\r\n", "\n").trim() })), [{ source: body.trim(), security_definer: false, result: "trigger", volatility: "v", arguments: 0, language: "plpgsql", configuration: null }], "SCHEMA_0172_FUNCTION");
  const triggers = (await client.query("select t.tgname name,t.tgenabled enabled,t.tgtype::int type,n.nspname function_schema,p.proname function_name,t.tgnargs arguments,t.tgqual is null no_condition,t.tgattr::text columns from pg_trigger t join pg_proc p on p.oid=t.tgfoid join pg_namespace n on n.oid=p.pronamespace where t.tgrelid=to_regclass('public.world_continuity_unit') and not t.tgisinternal order by t.tgname")).rows;
  assert.deepEqual(triggers, [{ name: "world_continuity_unit_identity", enabled: "O", type: 31, function_schema: "public", function_name: "world_continuity_unit_guard", arguments: 0, no_condition: true, columns: "" }], "SCHEMA_0172_TRIGGER");
  return { passed: true, readOnly: true, migration: "0172_world_continuity_unit_updates", columns: columns.length, constraints: constraints.length, index: true, functionBodyExact: true, triggerEnabled: true };
}
