// Synthetic UI checks only. Measure inside panels, not just the document: the
// game intentionally clips its outer shell, which can hide broken controls.
async function settleLayout(page){
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
async function resizeForLayout(page,viewport){
 await page.setViewportSize(viewport);
 // Rapid automation can read the previous frame's vw/dvh/media-query layout
 // even after the protocol has updated innerWidth. Wait for the known shell
 // dimensions, and FAIL if they never respond; do not waive any overflow.
 await page.waitForFunction(({width,height})=>{
  if(innerWidth!==width||innerHeight!==height)return false;
  const shell=document.querySelector('.game-shell');if(!shell)return true;
  const r=shell.getBoundingClientRect(),expectedWidth=width<=600?width:Math.min(width,430),expectedHeight=width<=600?height:Math.min(height,900);
  return Math.abs(r.width-expectedWidth)<1&&Math.abs(r.height-expectedHeight)<1;
 },viewport,{timeout:5000});
 await settleLayout(page);
}
async function inspectLayout(page){
 await settleLayout(page);
 return page.evaluate(()=>{
  const issues=[],seen=new Set(),tolerance=1.5;
  const name=el=>el.id?'#'+el.id:el.tagName.toLowerCase()+(el.classList.length?'.'+[...el.classList].join('.'):'')+(el.dataset.action?'[data-action='+el.dataset.action+']':'');
  const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('[inert],[hidden]');
  const report=(kind,el,detail)=>{const value={kind,element:name(el),detail};const key=JSON.stringify(value);if(!seen.has(key)){seen.add(key);issues.push(value);}};
  const rect=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
  const inside=(a,b)=>a.left>=b.left-tolerance&&a.right<=b.right+tolerance;
  // Only these deliberately swipeable lists may extend beyond their viewport.
  // Do NOT exempt sheets or panels merely because overflow computes to auto.
  const scrollStrip=el=>el.closest('.room-switcher,.filters,.fish-list,.food-choices,.layout-item-list,.dex-status-filters,.dex-size-filters');
  const panelSelector='.director-progress,.exhibit-empty,.bottom-nav,.dex-filter-panel,.camera-bar,.name-edit,.collection-row,.settings-group,.backup-compare>div,.layout-controls,.modal-actions,.dex-filter-grid>label,.control-box,.fields,.dialog-head';
  const shell=document.querySelector('.game-shell');
  if(shell){const r=rect(shell);if(r.left<-tolerance||r.right>innerWidth+tolerance||r.top<-tolerance||r.bottom>innerHeight+tolerance)report('shell-outside-viewport',shell,r);}
  if(document.documentElement.scrollWidth>document.documentElement.clientWidth+tolerance)report('document-overflow',document.documentElement,{scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth});
  for(const el of document.querySelectorAll('button,input,select,textarea,summary,a[href]')){
   if(!visible(el)||el.type==='hidden')continue;
   const r=rect(el);if(r.width<1||r.height<1)continue;
   const root=el.closest('.sheet,.screen-content,.title-screen,.topbar,.bottom-nav,.dialog,main,header');
   if(!scrollStrip(el)){
    if(root&&!inside(r,rect(root)))report('outside-container',el,{container:name(root),control:r,containerBounds:rect(root)});
    for(let parent=el.parentElement;parent&&parent!==root;parent=parent.parentElement){
     if(parent.matches(panelSelector)&&!inside(r,rect(parent)))report('outside-panel',el,{panel:name(parent),control:r,panelBounds:rect(parent)});
    }
   }
   if(el.tagName==='BUTTON'&&el.scrollWidth>el.clientWidth+tolerance)report('button-content-overflow',el,{scrollWidth:el.scrollWidth,clientWidth:el.clientWidth});
   const frame=el.closest('.topbar,.bottom-nav,.title-screen,.sheet-bar,.dialog-head');
   // Title-bottom is scrollable on short screens; check its own viewport below.
   if(frame&&!el.closest('.title-bottom')&&!(r.top>=rect(frame).top-tolerance&&r.bottom<=rect(frame).bottom+tolerance))report('outside-fixed-height',el,{frame:name(frame),control:r,frameBounds:rect(frame)});
  }
  for(const el of document.querySelectorAll('.sheet,.screen-content,.director-progress,.exhibit-empty,.bottom-nav,.dex-filter-panel,.camera-bar,.settings-group,.layout-controls,.name-edit,.move-list,.pair-row,.dex-filter-grid,.backup-compare,.control-box,.fields,.dialog,.card,.hero,h1,h2,h3,p,label')){
   if(!visible(el)||scrollStrip(el)||el.clientWidth<1)continue;
   if(el.scrollWidth>el.clientWidth+tolerance)report('content-overflow',el,{scrollWidth:el.scrollWidth,clientWidth:el.clientWidth});
  }
  for(const selector of ['.bottom-nav','.director-progress-head','.setting-row','.detail-location','.page-title-row','.tank-under-actions','.pair-row','.dex-filter-actions','.journey-progress-head','.topbar','.hero','.dialog-head','.move-option']){
   for(const group of document.querySelectorAll(selector)){
    if(!visible(group))continue;const children=[...group.children].filter(el=>visible(el)&&getComputedStyle(el).position!=='absolute');
    for(let i=0;i<children.length;i++)for(let j=i+1;j<children.length;j++){
     const a=rect(children[i]),b=rect(children[j]);
     if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>tolerance&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>tolerance)report('overlapping-siblings',group,{first:name(children[i]),second:name(children[j])});
    }
   }
  }
  const titleTop=document.querySelector('.title-top'),titleBottom=document.querySelector('.title-bottom');
  if(titleTop&&titleBottom&&rect(titleTop).bottom>rect(titleBottom).top+tolerance)report('title-text-overlap',titleBottom,{top:rect(titleTop),bottom:rect(titleBottom)});
  return issues;
 });
}
module.exports={inspectLayout,settleLayout,resizeForLayout};
