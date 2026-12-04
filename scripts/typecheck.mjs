import {spawn} from "node:child_process";
import {mkdtemp,writeFile,unlink,rmdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import ts from "typescript";

// Check every original tsconfig root, with the original compiler options.
// Separate application, feature-test and operator/tool graphs so no one
// compiler must retain all three worlds at once. No heap limit is raised.
// next.config.ts supplies Next's ambient CSS types even before next-env.d.ts
// exists in a fresh checkout; preserve that original framework context in all.
const root=process.cwd(),configFile=path.join(root,"tsconfig.json"),source=ts.readConfigFile(configFile,ts.sys.readFile);
if(source.error)throw Error(ts.flattenDiagnosticMessageText(source.error.messageText,"\n"));
const config=ts.parseJsonConfigFileContent(source.config,ts.sys,root);
if(config.errors.length)throw Error(config.errors.map(e=>ts.flattenDiagnosticMessageText(e.messageText,"\n")).join("\n"));
const groups={application:[],"feature-tests":[],tooling:[]},ambient=[];
for(const file of config.fileNames){
 const relative=path.relative(root,file).replaceAll("\\","/");
 if(relative.startsWith("../")||path.isAbsolute(relative))throw Error("Typecheck inputs must stay within the configured workspace.");
 if(relative.endsWith(".d.ts")||relative==="next.config.ts"){ambient.push(file);continue;}
 if(relative.startsWith("src/"))groups[/\.test\.tsx?$/.test(relative)?"feature-tests":"application"].push(file);
 else groups[relative.startsWith(".next")?"application":"tooling"].push(file);
}
const union=new Set([...ambient,...Object.values(groups).flat()]);
if(union.size!==config.fileNames.length||config.fileNames.some(f=>!union.has(f)))throw Error("Typecheck root coverage differs from the original tsconfig; no inputs may be omitted.");
console.log(`Typecheck: all ${union.size} original roots covered; ${ambient.length} shared framework/declaration inputs.`);
const directory=await mkdtemp(path.join(tmpdir(),"serrian-typecheck-")),created=[];
let failed=false;
try{
 for(const[name,files]of Object.entries(groups)){
  if(!files.length)throw Error(`Typecheck group ${name} unexpectedly has no inputs.`);
  const file=path.join(directory,`${name}.json`);created.push(file);
  await writeFile(file,JSON.stringify({extends:configFile,compilerOptions:{incremental:false},files:[...ambient,...files],include:[],exclude:[]}),"utf8");
  console.log(`Typecheck ${name}: ${files.length} roots plus shared framework/declaration inputs.`);
  const args=[...process.execArgv,path.join(root,"node_modules/typescript/bin/tsc"),"--noEmit","--project",file,...(process.argv.includes("--diagnostics")?["--extendedDiagnostics"]:[])];
  const code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{cwd:root,stdio:"inherit",windowsHide:true});child.once("error",reject);child.once("exit",(code,signal)=>resolve(signal?1:code??1));});
  if(code!==0)failed=true;
 }
}finally{
 // Only our three exact temporary files and then their empty directory.
 for(const file of created)await unlink(file).catch(error=>{if(error.code!=="ENOENT")throw error;});
 await rmdir(directory);
}
process.exitCode=failed?1:0;
