import { describe, expect, it } from 'vitest';
import { BASE,BATCH,EDGES,glossary,makeFrames,money,scenes,snapshot,type Scenario } from './model';
import { labKind } from './scene';
import { taskDefs } from './content';
import { cacheKey, isoDate } from './CourseLabs';
const SCENARIOS:Scenario[]=['normal','before-commit','after-commit','replay','redis'];
describe('ShopFlow : invariants métier et orchestration',()=>{
 it('conserve exactement les dépendances du DAG demandé',()=>{
  expect(EDGES).toEqual([['wait_source','preflight'],['preflight','load_orders'],['load_orders','load_events'],['load_orders','refresh_cache'],['load_events','rebuild_queue'],['rebuild_queue','verify_result'],['refresh_cache','verify_result']]);
 });
 it('formate les montants en français sans modifier la valeur',()=>{expect(money(5425)).toBe('5 425,00');expect(money(2025)).toBe('2 025,00')});
 it('réconcilie les grains et les montants',()=>{
  expect(BATCH.source).toBe(BATCH.accepted+BATCH.rejected+BATCH.duplicates);
  expect(BATCH.orderIds).toHaveLength(6);
  expect(BATCH.events.source).toBe(BATCH.events.inserted+BATCH.events.duplicates+BATCH.events.rejected);
  expect(BATCH.cache.reduce((sum,r)=>sum+r.amount,0)).toBe(BATCH.revenue);
 });
 for(const scenario of SCENARIOS)for(const first of [false,true]){
  it(`${scenario}, cache premier=${first} : ne vérifie qu’après les deux branches`,()=>{
   const frames=makeFrames(scenario,first);
   for(let i=0;i<frames.length;i++){
    const s=snapshot(frames,i,scenario);
    if(s.verified){expect(s.tasks.refresh_cache).toBe('success');expect(s.tasks.rebuild_queue).toBe('success');}
    if(s.tasks.rebuild_queue==='success')expect(s.tasks.load_events).toBe('success');
    if(s.tasks.load_events!=='waiting')expect(s.tasks.load_orders).toBe('success');
   }
   const final=snapshot(frames,frames.length-1,scenario);
   expect([final.orders,final.lines,final.revenue,final.eventCount]).toEqual([16,20,5425,9]);
   expect(final.queue).toBe(true);expect(final.verified).toBe(true);
  });
 }
 it('une panne après commit conserve les écritures et reprend sans double chargement',()=>{
  const frames=makeFrames('after-commit');
  const failed=snapshot(frames,frames.findIndex(f=>f.id==='after-fail'),'after-commit');
  expect(failed.tasks.load_orders).toBe('error');expect(failed.committed).toBe(true);
  expect([failed.orders,failed.lines,failed.revenue]).toEqual([16,20,5425]);
  const retry=snapshot(frames,frames.findIndex(f=>f.id==='idempotent'),'after-commit');
  expect([retry.orders,retry.lines,retry.revenue]).toEqual([16,20,5425]);
  expect(retry.logs.filter(l=>l.task==='load_orders').map(l=>l.status)).toEqual(['error','success']);
 });
 it('une panne avant commit annule tout, puis le retry charge le lot une seule fois',()=>{
  const frames=makeFrames('before-commit');
  const failed=snapshot(frames,frames.findIndex(f=>f.id==='before-fail'),'before-commit');
  expect(failed.tasks.load_orders).toBe('error');expect(failed.committed).toBe(false);
  expect([failed.orders,failed.lines,failed.revenue]).toEqual([BASE.orders,BASE.lines,BASE.revenue]);
  const retry=snapshot(frames,frames.findIndex(f=>f.id==='before-retry'),'before-commit');
  expect(retry.tasks.load_orders).toBe('retry');expect(retry.orders).toBe(BASE.orders);
  const done=snapshot(frames,frames.findIndex(f=>f.id==='commit'),'before-commit');
  expect([done.orders,done.lines,done.revenue]).toEqual([16,20,5425]);
  expect(done.logs.filter(l=>l.task==='load_orders').map(l=>l.status)).toEqual(['error','success']);
 });
 it('chaque scénario parcourt les neuf scènes, avec les exemples du cours',()=>{
  const added=['history','latest','cache-miss','invalidate','windows','weighted','gaps','grain','rank','lag','ntile','cte','plan'];
  expect(scenes).toHaveLength(9);
  for(const scenario of SCENARIOS){
   const frames=makeFrames(scenario);
   expect([...new Set(frames.map(f=>f.scene))].sort((a,b)=>a-b)).toEqual([0,1,2,3,4,5,6,7,8]);
   for(let i=1;i<frames.length;i++)expect(frames[i].scene).toBeGreaterThanOrEqual(frames[i-1].scene);
   for(const id of added)expect(frames.some(f=>f.id===id)).toBe(true);
   // The last two scenes take the whole canvas, each with its own panel, never the default one.
   for(const f of frames.filter(f=>f.scene>=7)){expect(f.wide).toBe(true);expect(labKind(f)).not.toBe('observe');}
   for(const f of frames)expect(f.detail.length).toBeLessThanOrEqual(170);
  }
 });
 it('chaque terme proposé dans les définitions existe dans le glossaire',()=>{
  for(const terms of Object.values(taskDefs))for(const t of terms)expect(glossary[t],t).toBeTruthy();
 });
 it('la clé du cache suit le format du cours',()=>{
  expect(isoDate('8 octobre 2026')).toBe('2026-10-08');
  expect(cacheKey(BATCH.cache[1].date)).toBe('shopflow:v1:revenue:2026-10-08');
  expect(isoDate('date libre')).toBe('date libre');
 });
 it('le rejeu commence avec les données persistantes déjà chargées',()=>{
  const s=snapshot(makeFrames('replay'),0,'replay');
  expect([s.orders,s.lines,s.revenue,s.eventCount]).toEqual([16,20,5425,9]);
  expect(s.verified).toBe(false);
 });
 it('Redis échoue sans effacer PostgreSQL ni MongoDB et bloque le contrôle',()=>{
  const frames=makeFrames('redis');const n=frames.findIndex(f=>f.gate);
  expect(n).toBeGreaterThan(0);const s=snapshot(frames,n,'redis');
  expect([s.orders,s.lines,s.revenue,s.eventCount]).toEqual([16,20,5425,9]);
  expect(s.tasks.refresh_cache).toBe('error');expect(s.tasks.rebuild_queue).toBe('error');
  expect(s.verified).toBe(false);expect(s.cache).toBe(false);expect(s.queue).toBe(false);
 });
});
