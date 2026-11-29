import {createHash} from 'node:crypto';

export const SHELL_FILES=Object.freeze(['./','./index.html','./yoru-no-suizokukan.html','./manifest.webmanifest','./assets/icon-192.png','./assets/icon-512.png']);
export function serviceWorkerRevision(files){
 const hash=createHash('sha256');
 for(const [name,data] of [...files].sort(([a],[b])=>a<b?-1:a>b?1:0)){const bytes=Buffer.from(data);hash.update(name+'\0'+bytes.length+'\0');hash.update(bytes);}
 return hash.digest('hex').slice(0,16);
}
export function renderServiceWorker({template,profile,version,revision,publicFiles}){
 if(!['demo','normal'].includes(profile)||!/^[0-9A-Za-z.+-]+$/.test(version)||!/^[a-f0-9]{16}$/.test(revision))throw Error('Invalid service worker identity');
 const allowed=[...new Set([...SHELL_FILES,...publicFiles.filter(file=>file!=='sw.js'&&file!=='build-info.json').map(file=>'./'+file)])];
 if(allowed.some(file=>file!=='./'&&!/^\.\/[A-Za-z0-9_/-]+\.[A-Za-z0-9]+$/.test(file)))throw Error('Invalid public cache path');
 const values={APP_PROFILE:profile,APP_VERSION:version,APP_REVISION:revision,PRECACHE_FILES:JSON.stringify(SHELL_FILES),STATIC_FILES:JSON.stringify(allowed)};
 for(const [name,value] of Object.entries(values)){
  if(!template.includes(`%%${name}%%`))throw Error(`Missing service worker marker: ${name}`);
  template=template.replaceAll(`%%${name}%%`,()=>value);
 }
 if(/%%[A-Z_]+%%/.test(template))throw Error('Unresolved service worker marker');
 return template;
}
