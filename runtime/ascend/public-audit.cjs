const fs=require('fs'),{chromium}=require('playwright'),axe=require('axe-core'),base='https://apparitioninstruments.co.uk', out='audit/';
fs.mkdirSync(out,{recursive:true});
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
let map=await (await fetch(base+'/sitemap.xml')).text();
let routes=[...new Set(['/', '/components/','/products/cde-022/','/circuit-forge/','/interactive-tools/','/services/','/luthier-hub/','/account/','/wiring-kits/','/les-paul-kits/','/wiring-generator/','/components/potentiometers/','/components/treble-bleeds/','/components/capacitors/','/treble-bleed-designer/','/news/','/products/pot-short-cts-a/','/products/bleed-duncan/','/circuit-forge/?mode=signal','/wiring-generator/?build=guided','/basket/','/checkout/','/grimoire/','/wiring-diagrams/','/products/','/products/sbe-600/','/circuit-forge/projects/','/wiring-kits/build/','/wiring-kits/specification/',...Array.from(map.matchAll(/<loc>([^<]+)<\/loc>/g),m=>new URL(m[1]).pathname)])];
async function run(width){
const c=await b.newContext({viewport:{width,height:width===390?844:960},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
await c.addInitScript(()=>{window.perf={shift:0,lcp:0,long:0};for(const type of ['layout-shift','largest-contentful-paint','longtask'])new PerformanceObserver(l=>{for(const e of l.getEntries()){if(type==='layout-shift'&&!e.hadRecentInput)perf.shift+=e.value;if(type.startsWith('largest'))perf.lcp=e.startTime;if(type==='longtask')perf.long=Math.max(perf.long,e.duration)}}).observe({type,buffered:true})});
const results=[];for(const [i,path]of routes.entries()){
let p=await c.newPage(),r={path,i,width,errors:[]};results.push(r);
try{
p.setDefaultTimeout(14000);let cd=await c.newCDPSession(p);await cd.send('Network.enable');await cd.send('Network.setCacheDisabled',{cacheDisabled:true});let req={},size=0;
cd.on('Network.loadingFinished',e=>{size+=e.encodedDataLength});p.on('pageerror',e=>r.errors.push(e.message.slice(0,130)));p.on('response',res=>{if(res.status()>=400)r.errors.push([res.status(),new URL(res.url()).pathname])});
let resp=await p.goto(base+path,{waitUntil:'domcontentloaded'});r.status=resp.status();await p.waitForLoadState('load',{timeout:7500}).catch(()=>{});await p.waitForTimeout(i<29?1550:500);
r.kb=Math.round(size/1024);
Object.assign(r,await p.evaluate(()=>{
let q=s=>[...document.querySelectorAll(s)],resources=performance.getEntriesByType('resource'),links=q('main a[href]').map(a=>a.href).filter(a=>a.startsWith(location.origin)).map(a=>new URL(a).pathname);
return {url:location.pathname,title:document.title,h1:q('h1').map(a=>a.innerText.slice(0,90)),desc:q('meta[name=description]')[0]?.content?.length,canonical:q('link[rel=canonical]')[0]?.href,overflow:document.documentElement.scrollWidth-innerWidth,images:q('img').filter(a=>a.complete&&!a.naturalWidth).map(a=>a.getAttribute('src')?.slice(0,75)),text:document.body.innerText.slice(0,940),links:[...new Set(links)],...window.perf,requests:resources.length,js:resources.filter(z=>z.name.split('?')[0].endsWith('.mjs')).length,largest:resources.sort((a,b)=>b.transferSize-a.transferSize).slice(0,6).map(z=>[new URL(z.name).pathname,z.transferSize]),ttfb:performance.getEntriesByType('navigation')[0].responseStart}
}));
await p.screenshot({path:out+width+'-'+i+'.jpg',quality:78,timeout:9000});
if(i<21&&width===390){await p.evaluate(axe.source);r.axe=await p.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target.join(' ').slice(0,100)]))}
if(i===3){let v=p.locator('#sf-instrument [data-knob=neckVolume]').first();if(await v.isVisible()){r.knob=await v.evaluate(async e=>{let start=performance.now();e.value='5';e.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(d=>requestAnimationFrame(()=>requestAnimationFrame(d)));return performance.now()-start})}}
}catch(e){r.fail=e.message.slice(0,150)}
await p.close();fs.writeFileSync(out+width+'.json',JSON.stringify(results));if(i%10===0)console.log(width,i,r.status,r.kb)
}await c.close()}
await Promise.all([run(390),run(1440)]);await b.close()
})().catch(e=>{console.error(e);process.exit(1)})