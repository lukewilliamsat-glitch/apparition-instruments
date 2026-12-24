// Rebuild from the signed, unmodified release before applying the site overlay.
// Both UI entry points still load independently so that the circuit editor
// stays usable if the optional instrument stage fails.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {gzipSync} = require('node:zlib');
const esbuild = require('esbuild');
assert.equal(esbuild.version, '0.25.12');

const root = path.resolve('static');
const overlay = path.join(__dirname, 'site');
const prefix = 'visual/velocity/signal-67';
const dest = path.join(root, prefix);
const page = 'circuit-forge/index.html';
const app = 'circuit-forge/app.mjs';
const stage = 'circuit-forge/ii/stage.mjs';
const expected = new Set([app, stage, 'core.mjs']);
function write(rel, data) {
  const file = path.join(overlay, rel);
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.writeFileSync(file, data);
}
async function build() {
  const result = await esbuild.build({
    absWorkingDir:root, outdir:dest, write:false, metafile:true,
    entryPoints:[app, stage], outbase:root, entryNames:'[dir]/[name]',
    chunkNames:'core', outExtension:{'.js':'.mjs'},
    bundle:true, splitting:true, format:'esm', target:'es2022',
    platform:'browser', treeShaking:true, minify:true, charset:'utf8',
    legalComments:'inline',
    plugins:[{name:'local-forge', setup(builder) {
      builder.onResolve({filter:/^\./}, args=>{
        // Each source path in this release has exactly one file on disk.
        // Version tags used by different generations of importers should not
        // create separate bundled instances of the same dependency.
        const [file, suffix=''] = args.path.split(/(?=\?)/);
        const absolute = path.resolve(args.resolveDir,file);
        const rel = path.relative(root,absolute);
        assert.ok(!rel.startsWith('..') && fs.statSync(absolute).isFile(), rel);
        if (args.kind==='dynamic-import') {
          // Keep existing account, engineering and 3D entry points lazy.
          if (rel===stage) return {path:path.join(dest,stage),namespace:'file',external:true};
          return {path:absolute,namespace:'file',external:true,suffix};
        }
        // This module computes the site's deployment root from its own URL.
        if (rel==='deployment.mjs') return {path:absolute,namespace:'file',external:true,suffix};
        return {path:absolute};
      });
    }}]
  });

  let bytes=0, zipped=0;
  const outputs = new Set(result.outputFiles.map(x=>x.path));
  for(const out of result.outputFiles) {
    const rel = path.relative(dest,out.path);
    assert.ok(expected.delete(rel),'Unexpected Forge asset '+rel);
    // Check that all generated imports still resolve inside the static tree.
    for(const edge of result.metafile.outputs[path.relative(root,out.path)].imports){
      const specifier=edge.path.split('?')[0];
      const absolute=path.resolve(edge.external ? path.dirname(out.path) : root,specifier);
      assert.ok(absolute.startsWith(root+path.sep) && (outputs.has(absolute)||fs.existsSync(absolute)),
        'Invalid import from '+rel+' to '+edge.path);
    }
    write(prefix+'/'+rel,out.contents);
    bytes+=out.contents.byteLength;
    zipped+=gzipSync(out.contents).length;
  }
  assert.equal(expected.size,0);
  let html = fs.readFileSync(path.join(root,page),'utf8');
  const entry='/'+app+'?v=sf3';
  assert.equal(html.split(entry).length,3,'Expected app script and preload');
  html=html.replaceAll(entry,'/'+prefix+'/'+app);
  // Let the preload scanner start the shared code in parallel with the app.
  // The instrument module itself is still requested only by its controller.
  html=html.replace('</head>','<link rel="modulepreload" href="/'+prefix+'/core.mjs"></head>');
  write(page,html);
  console.log('Forge:',Object.keys(result.metafile.inputs).length,'sources,',outputs.size,'outputs,',bytes,'bytes,',zipped,'gzip bytes');
}
build().catch(error=>{console.error(error);process.exitCode=1});
