// Bundle only the public catalogue routes. Existing account, basket and checkout
// entry points and all data, identity, stock and verification transports stay separate.
const esbuild=require('esbuild'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
assert.equal(esbuild.version,'0.25.12');
const root=path.resolve('static'),site=path.join(__dirname,'site'),prefix='visual/velocity/catalogue-67',outdir=path.join(root,prefix);
const guide='components/value-guide.mjs',entry='storefront/entry.mjs';
const save=(rel,contents)=>{const to=path.join(site,rel);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,contents)};
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
assert.equal(fs.readFileSync(path.join(__dirname,'guide-source.mjs'),'utf8'),read(guide));
async function build(){
 const r=await esbuild.build({
  absWorkingDir:root,entryPoints:{listing:'components/components.mjs',detail:'products/app.mjs',guide},outdir,
  write:false,bundle:true,splitting:true,treeShaking:true,minify:true,metafile:true,format:'esm',
  outExtension:{'.js':'.mjs'},chunkNames:'part-[hash]',platform:'browser',target:'es2022',charset:'utf8',legalComments:'inline',
  plugins:[{name:'catalogue',setup(b){
   b.onResolve({filter:/^\./},a=>{
    const [file,suffix='']=a.path.split(/(?=\?)/),absolute=path.resolve(a.resolveDir,file),rel=path.relative(root,absolute);
    assert(!rel.startsWith('..')&&fs.statSync(absolute).isFile(),rel);
    // Leave the optional guide behind its own failure boundary. Share the
    // catalogue instance across all consumers, including deferred packs.
    if((rel===guide&&a.kind==='dynamic-import')||/^(admin|backend|operations)\//.test(rel)||['deployment.mjs','components/catalogue.mjs','basket-storage.mjs'].includes(rel)){
     return {path:path.posix.relative(prefix,rel)+(rel==='components/catalogue.mjs'?'?build=completion-1':suffix),external:true};
    }
    return {path:absolute}
   });
   b.onLoad({filter:/\.mjs$/},a=>{
    const rel=path.relative(root,a.path);
    if(['collection/design.mjs','products/app.mjs'].includes(rel))return {contents:fs.readFileSync(path.join(site,rel),'utf8'),loader:'js',resolveDir:path.dirname(a.path)};
   })
  }}]
 });
 const output=new Set(r.outputFiles.map(o=>o.path));
 for(const o of r.outputFiles){
  assert(o.path.startsWith(outdir+path.sep));
  for(const edge of r.metafile.outputs[path.relative(root,o.path)].imports){
   const target=path.resolve(edge.external?outdir:root,edge.path.split('?')[0]);
   assert(target.startsWith(root+path.sep)&&(output.has(target)||fs.existsSync(target)),edge.path);
  }
  save(path.relative(root,o.path),o.contents);
 }
 save(guide,"export * from '../"+prefix+"/guide.mjs';\n");
 const shell=read(entry).replace('../components/components.mjs?build=completion-1','../'+prefix+'/listing.mjs')
  .replace('../products/app.mjs?build=asc-d06df0cf305524','../'+prefix+'/detail.mjs');
 assert(shell.includes('/listing.mjs')&&shell.includes('/detail.mjs'));
 save('storefront/collection-67.mjs',shell);
 console.log('Shop modules',Object.keys(r.metafile.inputs).length,'to',output.size)
}
build().catch(e=>{console.error(e);process.exitCode=1})
