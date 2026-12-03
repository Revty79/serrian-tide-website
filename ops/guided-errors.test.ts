import assert from "node:assert/strict";
import {test} from "node:test";
import {guidedFailureCode} from "./guided-errors";
test("guided diagnostics retain fixed actionable categories and redact arbitrary assertion/SQL/transport details",()=>{
 assert.equal(guidedFailureCode(Object.assign(Error("PARTIAL_OR_UNEXPECTED_SOURCE_SCHEMA\n+ private database fixture"),{code:"ERR_ASSERTION"})),"PARTIAL_OR_UNEXPECTED_SOURCE_SCHEMA");
 assert.equal(guidedFailureCode(Error("GUIDED_MIGRATION_REFUSED: UNREVIEWED_MIGRATION")),"UNREVIEWED_MIGRATION");
 for(const message of ["postgresql://owner:secret@private.invalid/database","query failed: secret SQL","UNREVIEWED_MIGRATION with secret detail"]){assert.equal(guidedFailureCode(Error(message)),"GUIDED_SOURCE_REFUSED");}
 assert.equal(guidedFailureCode({code:"WRITERS_ACTIVE",query:"secret SQL"}),"WRITERS_ACTIVE");
 assert.equal(guidedFailureCode({code:"ECONNREFUSED secret credential"}),"GUIDED_SOURCE_REFUSED");
});
