// Explicit one-time setup. Default is read-only; --apply adds only missing rows.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require('@next/env').loadEnvConfig(process.cwd());
const { createClient } = require('@supabase/supabase-js');
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
function load(file) {
  const output = {};
  new Function('exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},
  }).outputText)(output,name=>name.endsWith('.json') ? require(path.resolve(path.dirname(file),name)) : load(path.resolve(path.dirname(file),`${name}.ts`)));
  return output;
}
const {baekdu2027Dates:dates,baekdu2027Courses:courses}=load('data/baekdu-2027.ts');
async function run() {
  assert.equal(dates.length,42);
  const apply=process.argv.includes('--apply');
  const existing=await db.from('products').select('id').eq('slug','baekdu-2027').maybeSingle();
  if(existing.error) throw existing.error;
  let productId=existing.data?.id;
  if(!productId && apply) {
    const base=await db.from('products').select('country,city,airline,thumbnail,hero_image,sort').eq('slug','baekdu').single();
    if(base.error) throw base.error;
    const created=await db.from('products').insert({
      ...base.data,slug:'baekdu-2027',title:'백두산 2027',subtitle:'청주 출발 · 3박4일 / 4박5일 · 가격 미정',
      price:0,price_from:0,is_visible:true,is_best:false,hero_visible:false,special_visible:false,
      hero_heading:'2027 백두산',hero_description:'2027년 6~10월 출발 예정 · 가격 미정 · 배정 30석 예정',
    }).select('id').single();
    if(created.error) throw created.error;
    productId=created.data.id;
  }
  let existingDepartures=[];
  if(productId) {
    const result=await db.from('departures').select('departure_date,course,variant').eq('product_id',productId);
    if(result.error) throw result.error;
    existingDepartures=result.data;
  }
  const key=d=>`${d.departure_date}|${d.course}|${d.variant}`;
  const keys=new Set(existingDepartures.map(key));
  const planned=dates.flatMap(d=>courses.filter(c=>c.course===d.course).map(c=>({
    product_id:productId,departure_date:d.date,course:c.course,variant:c.variant,
    seat:30,price:0,price_note:'미정',airline:'ZE',status:'예약가능',is_special:false,
    departure_schedule:'ZE831 청주 11:20 → 연길 12:45 (예정)',
    return_schedule:'ZE832 연길 13:45 → 청주 18:05 (예정)',
  })));
  assert.equal(planned.length,63); // 21 Saturday + 21 Tuesday x 2 shared courses
  const missing=planned.filter(d=>!keys.has(key(d)));
  console.log(JSON.stringify({mode:apply?'apply':'preview',productExists:!!existing.data,dates:42,courseRows:planned.length,missing:missing.length,seatPerDate:30,price:'미정'}));
  if(apply && missing.length) {
    const inserted=await db.from('departures').insert(missing).select('id');
    if(inserted.error) throw inserted.error;
    console.log('Added departures:',inserted.data.length);
  }
}
run().catch(e=>{console.error(e.message || e);process.exitCode=1;});
