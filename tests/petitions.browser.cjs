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
  p.setDefaultTimeout(8000)
  await p.evaluate(()=>switchSubTab('vote','elecSettings'))
  const field=k=>p.locator('[data-procedure="'+k+'"]')
  for(const k of ['early','machine','opaque','mail']) await field(k).check()
  assert.match(await p.locator('#votingProcedure output').innerText(),/40\/40/)
  await field('machineCheck').check()
  assert.match(await p.locator('#votingProcedure output').innerText(),/30\/40/)
  const result=await p.evaluate(async()=>{
   const check=(cond,key)=>{if(!cond)throw Error(key)}
   document.querySelectorAll('[name=elecTarget]').forEach(el=>el.checked=el.value==='house')
   document.getElementById('elecModeDistrict').checked=true
   document.getElementById('elecModeProportional').checked=true
   setElecCountMode('auto')
   const list=parties.filter(p=>partyRunsInChamber(p,'house'))
   for(const [i,party] of list.entries()) simState.elecStore.house[party.id]={prob:[40,35,25][i]||0,err:0}
   const count=elecRun(false)
   elecFinishNow()
   await count
   const result=simState.elecLastResults.house
   check(result?.districtResults.length>0,'no district results')
   const seats=result.seatMap.reduce((n,p)=>n+p.n,0)
   check(seats===Number(document.getElementById('houseTotal').value),'seat total '+seats)
   const m=HemiKit.mods.links
   m.D.on=true
   const original=simState.elecRecords[0]
   m.def.on.recount(original.id)
   check(original.review.count && !original.review.count.mismatch,'clean count')
   check(original.review.count.fromVotes,'returns missing')
   const d=original.review.returns.districts[0]
   d.votes=[{id:list.find(p=>p.id!==d.declared[0]).id,w:100}]
   m.def.on.petition(original.id)
   check(original.review.status==='hearing' && original.review.count.mismatch,'hearing')
   check(electionFrozen(result.recordId),'blocked')
   const tick=days=>m.def.day({days,before:HemiKit.nowKey(),now:HemiKit.keyAdd(HemiKit.nowKey(),days),months:0})
   tick(10)
   setAppState(JSON.parse(JSON.stringify(getAppState())))
   tick(11)
   const old=simState.elecRecords[0]
   check(old.review.status==='voided','void '+JSON.stringify(old.review.status))
   document.getElementById('elecModeDistrict').checked=false
   m.def.on.prepareRepeat(old.id)
   check(getElecMode()==='mixed' && getElecTargets().join()==='house','restore mode')
   const replacement=elecRun(false)
   elecFinishNow()
   await replacement
   const next=simState.elecRecords[0]
   check(next.review.replaces===old.id,'replacement')
   m.def.on.petition(next.id)
   tick(21)
   check(next.review.status==='upheld','suspicion is not evidence')
   elecApplyToParliament()
   check(parties.reduce((sum,p)=>sum+(p.seatsHouse||0),0)===seats,"apply seats")
   return {seats}
  })
  console.log(result);assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
