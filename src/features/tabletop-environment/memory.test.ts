import {execFileSync} from "node:child_process";
import {test} from "node:test";

test("a later pin cannot publish a changed square under memory or reuse its previous proof",()=>{
  // The site uses server-only for the projector. Isolate the server export
  // condition so the shared test process keeps its normal browser exports.
  execFileSync(process.execPath,[
    "--conditions=react-server","--import","tsx","scripts/tabletop-environment-memory.ts"
  ],{windowsHide:true});
});
