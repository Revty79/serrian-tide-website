import assert from "node:assert/strict";
import test from "node:test";
import {jsonbDefaultLiteral,normalizeSqlOperatorSpacing,indexExpressionForComparison} from "../../../scripts/runtime-schema-defaults.mjs";

test("JSONB defaults preserve exact JSON text and SQL-escaped apostrophes for database comparison",()=>{
  assert.equal(jsonbDefaultLiteral(`'{"name":"Navigator''s journal","n":9007199254740993}'`),`{"name":"Navigator's journal","n":9007199254740993}`);
  assert.equal(jsonbDefaultLiteral(`'null'`),"null");
  assert.equal(jsonbDefaultLiteral(`'[]'`),"[]");
});
test("explicit index operator classes are checked against the observed catalog identity",()=>{
  const expected="lower(name) text_pattern_ops";
  assert.equal(indexExpressionForComparison("lower(name)",expected,"text_pattern_ops"),expected);
  assert.notEqual(indexExpressionForComparison("lower(name)",expected,"text_ops"),expected);
  assert.notEqual(indexExpressionForComparison("lower(name)",expected,undefined),expected);
  assert.equal(indexExpressionForComparison("id","id","int4_ops"),"id");
});
test("SQL layout comparison keeps literal data, ordering and different operators distinct",()=>{
  assert.equal(normalizeSqlOperatorSpacing("state = 'pending'"),"state='pending'");
  assert.equal(normalizeSqlOperatorSpacing("note = 'a = b'"),"note='a = b'");
  assert.notEqual(normalizeSqlOperatorSpacing("amount >= 1"),normalizeSqlOperatorSpacing("amount > 1"));
  assert.notEqual(normalizeSqlOperatorSpacing("amount > = 1"),normalizeSqlOperatorSpacing("amount >= 1"));
  assert.equal(normalizeSqlOperatorSpacing("payload ->> 'title', '' || ' '"),"payload->>'title',''||' '");
  assert.equal(normalizeSqlOperatorSpacing("note = 'a,  b ->> c'"),"note='a,  b ->> c'");
});
test("nonliteral SQL defaults retain the original exact comparison and are never evaluated as supplied SQL",()=>{
  for(const input of [null,undefined,0,"null","jsonb_build_object('a',1)","'{}' || '{}'","E'{}'","'{}'::text","'broken'quote'"]) assert.equal(jsonbDefaultLiteral(input),null);
});
