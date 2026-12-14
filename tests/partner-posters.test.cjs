const fs = require('node:fs');
const ts = require('typescript');
const assert = require('node:assert/strict');
const test = require('node:test');
const A='11111111-1111-1111-1111-111111111111', B='22222222-2222-2222-2222-222222222222';
function harness({targets=[A,B],available={[A]:0,[B]:3},invalid=false,reservations=[],closed=[],expired=false,visible=true}={}) {
  let update;
  const db={from(table){
    const filters={}; let one=false;
    const q={ select(){return q},eq(k,v){filters[k]=v;return q},in(k,v){filters[k]=v;return q},or(){filters.expiration=true;return q},order(){return q},range(){return q},update(v){update=v;return q},single(){one=true;return q},maybeSingle(){one=true;return q},then(resolve){
      let data;
      if(table==='products') data={id:'product'};
      if(table==='partner_posters') data=one?{product_slug:'test',...update}:[{id:'poster',departure_ids:targets,image_path:'poster.png'}].filter(()=>visible && !expired);
      if(table==='departures') data=one?{id:filters.id,product_id:'product',departure_date:'2099-01-01',seat:available[filters.id],status:closed.includes(filters.id)?'마감':'예약가능'}:invalid?[]:Array.isArray(filters.id)?filters.id.map(id=>({id})):[{id:A},{id:B}];
      if(table==='reservations') data=reservations;
      return Promise.resolve({data,error:null}).then(resolve);
    }}; return q;
  }, storage:{from(){return {createSignedUrl:async()=>({data:{signedUrl:'https://example.invalid/poster'},error:null})}}}};
  function load(file){const exports={};new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(id=>{
    if(id==='next/server')return {NextResponse:{json:(body,opts)=>({body,status:opts?.status??200})}};
    if(id==='@/lib/supabaseAdmin')return {supabaseAdmin:db};
    if(id==='@/lib/auth/server')return {getAdminUser:async()=>({id:'admin'}),unauthorized:()=>({status:401})};
    if(id.startsWith('@/'))return load(id.slice(2)+'.ts');
    return require(id);
  },exports);return exports;}
  return {load,update:()=>update};
}
test('public API keeps poster when any date has seats; hides when all closed',async()=>{
  for(const [available,count] of [[{[A]:0,[B]:3},1],[{[A]:0,[B]:0},0],[{[A]:2,[B]:0},1]]){
    const h=harness({available});const response=await h.load('app/api/partner/posters/route.ts').GET(new Request('https://example.invalid?slug=test'));
    assert.equal(response.status,200); assert.equal(response.body.posters.length,count);
  }
});
test('legacy targets, clearing selection, deleted dates and lookup errors',async()=>{
  const {posterDepartureIds,hasAvailablePosterDeparture}=harness().load('lib/partner-poster-departures.ts');
  assert.deepEqual(posterDepartureIds({departure_id:A}),[A]);
  assert.deepEqual(posterDepartureIds({departure_id:A,departure_ids:[]}),[]);
  assert.deepEqual(posterDepartureIds({departure_ids:[A,A,B]}),[A,B]);
  assert.equal(await hasAvailablePosterDeparture([],async()=>false),true);
  assert.equal(await hasAvailablePosterDeparture([A,B],async id=>{if(id===A)throw Error('unavailable');return true}),true);
  assert.equal(await hasAvailablePosterDeparture([A,B],async()=>false),false);
});
const request=body=>new Request('https://example.invalid/api',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'poster',title:'특가',is_visible:true,...body})});
test('PATCH saves/deduplicates multiple targets; explicit empty clears legacy',async()=>{
  for(const ids of [[A,B,A],[]]){
    const h=harness();const response=await h.load('app/api/admin/partner-posters/route.ts').PATCH(request({departure_ids:ids}));
    assert.equal(response.status,200);assert.deepEqual(h.update().departure_ids,[...new Set(ids)]);assert.equal(h.update().departure_id,ids[0]??null);
  }
});
test('PATCH rejects invalid ids and another product before update',async()=>{
  for(const [ids,invalid] of [[[A],true],[['bad-id'],false],['bad',false]]){
    const h=harness({invalid});assert.equal((await h.load('app/api/admin/partner-posters/route.ts').PATCH(request({departure_ids:ids}))).status,400);assert.equal(h.update(),undefined);
  }
});
test('PATCH preserves targets when only changing title/public setting',async()=>{
  const h=harness();assert.equal((await h.load('app/api/admin/partner-posters/route.ts').PATCH(request({}))).status,200);assert.ok(!('departure_ids' in h.update()));
});

test('shared seats include pending and guides, exclude cancellation, and reopen',async()=>{
  const booking={status:'대기',people_count:3,people:[{count:4}]};
  for(const [reservations, count] of [[[booking],0],[[{...booking,status:'취소'}],1]]){
    const h=harness({available:{[A]:4,[B]:4},reservations});
    const r=await h.load('app/api/partner/posters/route.ts').GET(new Request('https://example.invalid?slug=test'));
    assert.equal(r.body.posters.length,count);
  }
});
test('manual departure close, poster hidden and expiration remain effective',async()=>{
  for(const options of [{closed:[A,B]},{visible:false},{expired:true}]){
    const h=harness({...options,available:{[A]:10,[B]:10}});
    const r=await h.load('app/api/partner/posters/route.ts').GET(new Request('https://example.invalid?slug=test'));
    assert.equal(r.body.posters.length,0);
  }
});
