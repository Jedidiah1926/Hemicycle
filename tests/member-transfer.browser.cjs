const {chromium}=require('playwright'), assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto((process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000')+'/main.html');
  await p.evaluate(()=>startFromPresetOnBoot('builtin:korea'));
  await p.waitForFunction(()=>!!activeSlotId && parties.length>3);
  await p.waitForTimeout(900);
  const result=await p.evaluate(()=>{
   const check=(cond,key)=>{if(!cond)throw Error(key)};
   commitUndoBatch();
   const src=parties.find(x=>listMembers.house[x.id]?.length>0);
   const dst=parties.find(x=>x.id!==src.id && x.inHouse && x.ideologyId!==9999 && x.status!=='dissolved' && listMembers.house[x.id]?.length);
   const id=listMembers.house[src.id][0].id, before=src.seatsHouse+dst.seatsHouse;
   const has=pid=>listMembers.house[pid]?.some(x=>x.id===id);
   updateListMemberParty('house',String(src.id),id,String(dst.id));
   check(has(dst.id)&&!has(src.id),'move');check(src.seatsHouse+dst.seatsHouse===before,'seats');
   commitUndoBatch(); performUndo();check(has(src.id)&&!has(dst.id),'undo');
   performRedo();check(has(dst.id)&&!has(src.id),'redo');
   const current=JSON.parse(JSON.stringify(getAppState())); setAppState(current);
   check(has(dst.id)&&!has(src.id),'restore');
   const ind=getIndependentParty();
   updateListMemberParty('house',dst.id,id,String(ind.id));
   check(independents.some(x=>x.id===id),'independent');
   return 'move, seats, undo, redo, restore, independent OK'
  });
  console.log(result);assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
