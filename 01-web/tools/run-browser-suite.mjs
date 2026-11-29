// Run browser scripts serially and retain their real exit codes and diagnostics.
import {spawn} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {access,mkdir} from 'node:fs/promises';
import {once} from 'node:events';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
export async function runBrowserSuites(names,{root=ROOT,timeoutMs=180_000,stdout=process.stdout,stderr=process.stderr}={}){
 if(!names.length||names.some(name=>!/^[a-z0-9-]+\.e2e\.cjs$/.test(name)))throw Error('Provide current browser test filenames, not paths or commands');
 const output=path.join(root,'test-results');await mkdir(output,{recursive:true});
 for(const name of names){
  const source=path.join(root,'tests/current',name);await access(source);
  const log=createWriteStream(path.join(output,name+'.log'));await once(log,'open');
  log.write(`Suite: ${name}\nNode: ${process.version}\n`);stdout.write(`\n=== ${name} ===\n`);
  const child=spawn(process.execPath,['--require',path.join(ROOT,'tools/browser-diagnostics.cjs'),source],{cwd:root,env:{...process.env,YORU_DIAGNOSTICS_DIR:path.join(output,name),YORU_SCREENSHOT_DIR:path.join(output,name)},stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32'});
  child.stdout.on('data',chunk=>{stdout.write(chunk);log.write(chunk);});child.stderr.on('data',chunk=>{stderr.write(chunk);log.write(chunk);});
  let timedOut=false,killTimer;
  const stop=signal=>{try{if(process.platform==='win32')child.kill(signal);else process.kill(-child.pid,signal);}catch{ /* Process may already have exited. */ }};
  const timer=setTimeout(()=>{timedOut=true;log.write(`Timeout after ${timeoutMs}ms\n`);stop('SIGTERM');killTimer=setTimeout(()=>stop('SIGKILL'),5000);},timeoutMs);
  const code=await new Promise(resolve=>{child.once('error',error=>log.write(error.stack+'\n'));child.once('close',(code,signal)=>{log.write(`Exit: ${code}; signal: ${signal||'none'}\n`);resolve(timedOut?124:Number.isInteger(code)&&code>=0?code:1);});});
  clearTimeout(timer);clearTimeout(killTimer);log.end();await once(log,'finish');
  if(code!==0)return code;
 }
 return 0;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{process.exitCode=await runBrowserSuites(process.argv.slice(2));}catch(error){console.error(error);process.exitCode=1;}
}
