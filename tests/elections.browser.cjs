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
   elecApplyToParliament()
   check(parties.reduce((sum,p)=>sum+(p.seatsHouse||0),0)===seats,"apply seats")
   const before=simState.presElectionRecords.length
   simState.presElectionMode='runoff'
   runPresidentialElection()
   applyPresidentialWinner()
   check(simState.president.partyId===simState.presElectionLastResult.winnerPartyId,'president')
   setPmDirectElectionEnabled(true)
   simState.presElectionMode='electoral'
   runPmElection()
   commitUndoBatch()
   applyPmElectionWinner()
   const winner=simState.pmElectionLastResult.winnerPartyId
   check(simState.pm.partyId===winner,'pm')
   commitUndoBatch()
   performUndo()
   check(simState.presElectionRecords.length===before+1,'undo')
   performRedo()
   setAppState(JSON.parse(JSON.stringify(getAppState())))
   check(simState.presElectionRecords.length===before+2 && simState.pm.partyId===winner,'restore')
   return {seats,records:simState.presElectionRecords.length}
  })
  console.log(result);assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
