// Read-only release verification. Accept only the provider's email markup
// for the one public contact link, with every other source byte identical.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const source=fs.readFileSync('static/privacy/index.html','utf8');
const served=fs.readFileSync('served','utf8');
const contacts=source.match(/<a href="mailto:[^"]+">[^<]+<\/a>/g);
assert.equal(contacts?.length,1);
const [contact]=contacts;
const [prefix,suffix]=source.split(contact);
const script=/<script\b[^>]*\bsrc="(\/cdn-cgi\/scripts\/[a-f0-9]+\/cloudflare-static\/email-decode\.min\.js)"[^>]*><\/script>/g;
const scripts=[...served.matchAll(script)];
assert.equal(scripts.length,1,'Expected the Cloudflare email helper exactly once');
const html=served.replace(script,'');
assert(html.startsWith(prefix)&&html.endsWith(suffix),'Outside the protected contact link, HTML must match exactly');
const mail=html.slice(prefix.length,-suffix.length);
assert(/^<a href="\/cdn-cgi\/l\/email-protection(?:#[a-f0-9]+)?"[^>]*>(?:<span [^>]*>)?[^<>]*(?:<\/span>)?<\/a>$/.test(mail)&&mail.includes('data-cfemail=')&&mail.includes('__cf_email__'),'Unexpected contact markup');
const url='https://apparitioninstruments.co.uk/privacy/';
const helper=new URL(scripts[0][1],url).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try{
  const page=await browser.newPage({serviceWorkers:'block'});
  // Let the site render its own email link. Block all unrelated requests.
  await page.route('**/*',r=>{
   if(r.request().url()===url)return r.fulfill({contentType:'text/html; charset=utf-8',body:served});
   if(r.request().url()===helper&&r.request().resourceType()==='script')return r.continue();
   return r.abort();
  });
  await page.goto(url,{waitUntil:'load',timeout:25000});
  const result=await page.evaluate(source=>{
   const target=new DOMParser().parseFromString(source,'text/html');
   const a=target.querySelector('main a[href^="mailto:"]'),b=document.querySelector('main a[href^="mailto:"]');
   return {textOK:document.querySelector('main').textContent===target.querySelector('main').textContent,
    linkOK:!!b&&a.textContent===b.textContent&&a.getAttribute('href')===b.getAttribute('href')};
  },source);
  assert(result.linkOK&&result.textOK,'The privacy page and its email link must render identically');
  console.log('Verified Cloudflare email markup, exact surrounding bytes, rendered policy text and mailto destination');
 }finally{await browser.close()}
})().catch(error=>{console.error(error.message);process.exitCode=1});
