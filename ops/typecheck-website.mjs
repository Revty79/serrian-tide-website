// Production has one TypeScript program, including Next's generated route
// validators. Release cached semantic types between groups without changing
// what is visible to the compiler or excluding any dependency.
import assert from "node:assert/strict";
import {fork} from "node:child_process";
import {createHash} from "node:crypto";
import path from "node:path";
import {fileURLToPath} from "node:url";

const script=fileURLToPath(import.meta.url);
const groups=["maps","application"];
const argumentsForBuild=["--project","tsconfig.website.json","--noEmit","--incremental","false"];

export function verifyCoverage(results){
  assert.equal(results.length,groups.length);
  const [first]=results;
  const checked=new Set();
  for(const [index,row] of results.entries()){
    assert.equal(row.group,groups[index]);
    assert.equal(row.digest,first.digest,"Compiler inputs changed between checks");
    assert.deepEqual(row.files,first.files);
    assert.ok(row.checked.length>0,"Empty production check");
    for(const file of row.checked){
      assert.ok(!checked.has(file),"Duplicate production check");
      checked.add(file);
    }
  }
  assert.equal(first.files.length,checked.size);
  assert.ok(first.files.every(f=>checked.has(f)),"Missing production check");
  return checked.size;
}

async function check(group){
  const {default:ts}=await import("typescript");
  const root=process.cwd();
  function reject(diagnostics){
    if(!diagnostics.length)return;
    console.error(ts.formatDiagnostics(diagnostics,{
      getCanonicalFileName:file=>file,getCurrentDirectory:()=>root,getNewLine:()=>"\n"
    }));
    throw Error("Production TypeScript diagnostics");
  }
  const parsed=ts.getParsedCommandLineOfConfigFile(path.resolve("tsconfig.website.json"),
    {noEmit:true,incremental:false},{...ts.sys,onUnRecoverableConfigFileDiagnostic:d=>reject([d])});
  assert.ok(parsed);
  reject(parsed.errors);
  // Fail closed if the release configuration ever needs an additional
  // emit or declaration phase, or a project-reference build.
  const options=parsed.options;
  assert.ok(options.strict&&options.noEmit&&!options.noCheck&&!options.declaration&&!options.composite&&
    !options.emitDeclarationOnly&&!parsed.projectReferences?.length&&!options.listFilesOnly);
  const program=ts.createProgram({rootNames:parsed.fileNames,options});
  assert.deepEqual(program.getRootFileNames(),parsed.fileNames);
  for(const f of parsed.fileNames)assert.ok(program.getSourceFile(f),"Missing production input "+f);
  reject(program.getConfigFileParsingDiagnostics());
  reject(program.getSyntacticDiagnostics());
  reject(program.getOptionsDiagnostics());
  reject(program.getGlobalDiagnostics());
  const hash=createHash("sha256").update(JSON.stringify([ts.version,options,parsed.fileNames]));
  const sources=program.getSourceFiles(),files=[],checked=[],diagnostics=[];
  for(const file of sources){
    const name=path.relative(root,file.fileName).split(path.sep).join("/");
    files.push(name);
    hash.update(JSON.stringify([name,file.text.length])).update(file.text);
    const selected=/^src\/features\/(worlds|map-rendering)\//.test(name)?"maps":"application";
    if(selected!==group)continue;
    // TypeScript's program-wide semantic pass calls this for each SourceFile.
    // Keep imported code, global augmentations and generated routes in the
    // same full program in both processes, including non-root files.
    diagnostics.push(...program.getSemanticDiagnostics(file));
    checked.push(name);
  }
  reject(diagnostics);
  reject(program.emit().diagnostics);
  console.log("Production TypeScript",group,checked.length,"of",files.length,
    "files,",parsed.fileNames.length,"roots, peak RSS",process.resourceUsage().maxRSS,"KiB");
  return {group,files,checked,digest:hash.digest("hex")};
}

function worker(group){
  return new Promise((resolve,reject)=>{
    const child=fork(script,["--worker",group],{windowsHide:true,stdio:["ignore","inherit","inherit","ipc"]});
    const reports=[];
    child.on("message",r=>reports.push(r));
    child.once("error",reject);
    child.once("close",(code,signal)=>{
      if(code!==0||signal||reports.length!==1)return reject(Error("Production check failed for "+group));
      resolve(reports[0]);
    });
  });
}

if(process.argv[1]&&path.resolve(process.argv[1])===script){
  const args=process.argv.slice(2);
  if(args[0]==="--worker"&&process.send){
    assert.ok(args.length===2&&groups.includes(args[1]));
    const result=await check(args[1]);
    process.send(result);
  }else{
    assert.deepEqual(args,argumentsForBuild);
    const results=[];
    for(const group of groups)results.push(await worker(group));
    console.log("Production TypeScript verified",verifyCoverage(results),"files",results[0].digest);
  }
}
