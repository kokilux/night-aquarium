import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,access,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {runBrowserSuites} from '../../tools/run-browser-suite.mjs';

async function fixture(t){
 const root=await mkdtemp(path.join(tmpdir(),'yoru-browser-runner-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const tests=path.join(root,'tests/current');await mkdir(tests,{recursive:true});
 for(const [name,script] of [['pass',"console.log('pass marker');"],['fail',"console.error('failure marker');process.exitCode=7;"],['never',"require('node:fs').writeFileSync('should-not-run','bad');"],['slow','setInterval(()=>{},1000);']])await writeFile(path.join(tests,name+'.e2e.cjs'),script);
 return {root,stdout:{write:()=>true},stderr:{write:()=>true}};
}
test('browser runner retains logs, serial ordering and the failing suite exit status',async t=>{
 const options=await fixture(t);assert.equal(await runBrowserSuites(['pass.e2e.cjs','fail.e2e.cjs','never.e2e.cjs'],options),7);
 assert.match(await readFile(path.join(options.root,'test-results/pass.e2e.cjs.log'),'utf8'),/pass marker/);
 assert.match(await readFile(path.join(options.root,'test-results/fail.e2e.cjs.log'),'utf8'),/failure marker/);
 await assert.rejects(access(path.join(options.root,'should-not-run')));
});
test('responsive UI audit is mandatory in both browser CI jobs and builds both real profiles',async()=>{
 const root=new URL('../../',import.meta.url),pkg=JSON.parse(await readFile(new URL('package.json',root),'utf8'));
 assert.equal(pkg.scripts['test:ui'],'node tools/run-browser-suite.mjs collection-progression.e2e.cjs reward-navigation.e2e.cjs responsive-ui.e2e.cjs');
 const workflow=await readFile(new URL('../.github/workflows/release-check.yml',root),'utf8'),matrix=workflow.split('  portable-save:')[1];
 assert.ok(matrix);assert.match(matrix,/browser: \[chromium, webkit\]/);
 for(const command of ['npm run build:pages','npm run build:release','npm run test:portable'])assert.ok(matrix.indexOf(command)>=0&&matrix.indexOf(command)<matrix.indexOf('npm run test:ui'));
 assert.match(matrix,/^ {6}- run: npm run test:ui$/m);assert.ok(!matrix.includes('continue-on-error: true'));
});
test('browser runner bounds hung tests and refuses paths outside current suites',async t=>{
 const options=await fixture(t);assert.equal(await runBrowserSuites(['slow.e2e.cjs'],{...options,timeoutMs:200}),124);
 assert.match(await readFile(path.join(options.root,'test-results/slow.e2e.cjs.log'),'utf8'),/Timeout/);
 await assert.rejects(runBrowserSuites(['../archive-retired/old.e2e.cjs'],options),/filenames/);
 await assert.rejects(runBrowserSuites([],options),/filenames/);
});
