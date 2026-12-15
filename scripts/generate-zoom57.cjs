#!/usr/bin/env node
// Run with Node from the HandloomHaat repository root. Local files only.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { createHash, randomUUID } = require('node:crypto');
const { parseArgs } = require('node:util');
const { values: args } = parseArgs({options: {
  'all-views': {type:'boolean'}, 'dry-run': {type:'boolean'},
  'sample': {type:'boolean'}, output: {type:'string'}
}});
const root = process.cwd();
const project = createRequire(path.join(root,'package.json'));
const pipeline = path.join(root,'data','catalog','image pipeline');
const source = path.join(pipeline,'Zoom57');
const mode = args['all-views'] ? 'all-views' : 'fronts';
const output = path.resolve(args.output || path.join(pipeline,'generated',mode+(args.sample?'-sample':'')));
const hash = b => createHash('sha256').update(b).digest('hex');
function check(ok,msg) { if(!ok) throw Error(msg); }
async function main() {
  check(fs.existsSync(path.join(source,'products.csv')), 'Run from the repository root. Missing '+source);
  check(!output.toLowerCase().startsWith(source.toLowerCase()),'Keep generated files outside Zoom57.');
  project('tsx/cjs');
  const sharp = project('sharp');
  const {parse} = project('csv-parse/sync');
  const processor = './src/modules/media/image-processor.ts';
  const {processProductImage} = project(processor);
  const {IMAGE_VARIANTS,TRY_ON_CONFIG} = project('./src/modules/media/image-config.ts');
  const recipe = hash(JSON.stringify([IMAGE_VARIANTS,TRY_ON_CONFIG,sharp.versions,hash(fs.readFileSync(project.resolve(processor)))]));
  function csv(name) {
    return parse(fs.readFileSync(path.join(source,name+'.csv')), {columns:true,bom:true,skip_empty_lines:true,trim:true});
  }
  const audit = new Map(csv('image-audit').map(a=>[a.file,a]));
  const products = new Map();
  for(const p of csv('products')) {
    const code = p.product_code;
    check(/^HH-[A-Z]{3}-\d{3}$/.test(code),'Invalid product code '+code);
    const front = code+'-front-1920.jpg';
    check(['yes','no'].includes(p.try_on_allowed) && p.try_on_image_file===(p.try_on_allowed==='yes'?front:''),'Check try-on settings for '+code);
    const files = p.image_files.split('|');
    const views = args['all-views'] ? ['front','detail'] : ['front'];
    const jobs = views.map(view=>{
      const file = code+'-'+view+'-1920.jpg';
      check(files.includes(file),'Missing gallery reference '+file);
      return {code,view,file,tryOn:p.try_on_image_file===file};
    });
    check(!products.has(code)||JSON.stringify(products.get(code))===JSON.stringify(jobs),'Conflicting SKU rows for '+code);
    products.set(code,jobs);
  }
  check(products.size===57,'Expected 57 distinct Zoom57 products, found '+products.size);
  const all = [...products.values()].flat();
  const jobs = args.sample ? [all.find(j=>j.tryOn)||all[0]] : all;
  const inputs = new Map();
  const specs = job => Object.entries({...IMAGE_VARIANTS,...(job.tryOn?{'try-on':TRY_ON_CONFIG}:{})})
    .map(([name,c])=>({name,width:c.width,height:c.height,format:name==='try-on'?'jpeg':'webp',file:name+(name==='try-on'?'.jpg':'.webp')}));
  for(const j of jobs) {
    const a = audit.get(j.file);
    const file = path.join(source,'images',j.file);
    const bytes = fs.readFileSync(file);
    const meta = await sharp(bytes).metadata();
    check(a && a.product_code===j.code && a.view===j.view && hash(bytes)===a.sha256,'Source audit mismatch: '+j.file);
    check(meta.width===1920 && meta.height===2400 && meta.format==='jpeg','Invalid baseline: '+j.file);
    inputs.set(j.file,{file,sha256:a.sha256});
  }
  const expected = jobs.reduce((n,j)=>n+specs(j).length,0);
  console.log(jobs.length+' baselines, '+expected+' outputs. Destination: '+output);
  if(args['dry-run']) return;
  let created=0, reused=0;
  const records=[];
  for(const j of jobs) {
    const src=inputs.get(j.file);
    const version=hash([src.sha256,recipe,j.tryOn].join(':')).slice(0,24);
    const relative=['products',j.code,path.parse(j.file).name,version].join('/');
    const folder=path.join(output,relative);
    const list=specs(j);
    const cached=fs.existsSync(folder);
    let dest=folder;
    if(!cached) {
      const input=fs.readFileSync(src.file);
      check(hash(input)===src.sha256,'Source changed during run: '+j.file);
      const {variants,warnings}=await processProductImage(input,j.tryOn);
      check(!warnings.length && variants.length===list.length,j.file+' incomplete: '+warnings.join(', '));
      dest=folder+'.partial-'+randomUUID();
      fs.mkdirSync(dest,{recursive:true});
      for(const spec of list) {
        const v=variants.find(x=>x.name===spec.name);
        check(v,'Missing '+spec.name+' for '+j.file);
        fs.writeFileSync(path.join(dest,spec.file),v.buffer,{flag:'wx'});
      }
    }
    for(const spec of list) {
      const data=fs.readFileSync(path.join(dest,spec.file));
      const m=await sharp(data).metadata();
      check(m.width===spec.width && m.height===spec.height && m.format===spec.format,'Invalid output '+dest+'/'+spec.file);
      records.push({product_code:j.code,view:j.view,source:j.file,source_sha256:src.sha256,variant:spec.name,path:relative+'/'+spec.file,width:m.width,height:m.height,bytes:data.length,sha256:hash(data)});
    }
    if(!cached) { fs.renameSync(dest,folder); created+=list.length; }
    else reused+=list.length;
    console.log((cached?'Reused ':'Generated ')+j.file+' ('+records.length+'/'+expected+')');
  }
  check(records.length===expected,'Incomplete run');
  const keys=Object.keys(records[0]);
  const manifest=path.join(output,'manifest.csv');
  const tmp=manifest+'.'+randomUUID();
  fs.writeFileSync(tmp,[keys.join(','),...records.map(row=>keys.map(k=>row[k]).join(','))].join('\r\n')+'\r\n');
  fs.renameSync(tmp,manifest);
  console.log({created,reused,manifest});
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
