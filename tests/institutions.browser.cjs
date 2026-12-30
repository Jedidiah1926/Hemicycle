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
    const check=(ok,label)=>{if(!ok)throw Error(label)}
    simState.votingProcedure={mail:true,early:true,earlyCheck:true}
    PopVote.renderLocal()
    document.getElementById("pvLocalDoDistrict").checked=true
    PopVote.runLocal()
    check(PopVote.getState().local.last?.perception?.score===10,"local perception")
    PopVote.renderRef()
    document.getElementById('pvRefQuestion').value='Referendum'
    PopVote.runRef()
    const ref=PopVote.getState().ref.last
    check(ref.perception?.score===10,"referendum perception")
    check(ref && ref.yes+ref.no===ref.voters && ref.voters<=ref.electorate,'referendum')
    const {court,review,impeach}=HemiKit.mods
    for(let i=0;i<3;i++) court.api.seat({name:'Justice '+i})
    const judges=court.api.bench()
    const votes=Object.fromEntries(judges.map(j=>[j.id,{v:'yes',set:true}]))
    review.api.open('law','test-law','Test',90)
    const c=review.D.cases[0]
    c.votes=votes
    review.api.decide(c)
    check(c.result==='struck' && review.api.struck()['test-law'],'review')
    const j=judges[0]
    impeach.api.propose('judge',j.id,'Test')
    const motion=impeach.D.cases[0]
    motion.pv=Object.fromEntries(parties.map(x=>[x.id,'yes']))
    impeach.api.motion(motion)
    check(motion.status==='court' && j.status==='susp','suspension')
    impeach.api.remove(motion,false)
    check(j.status==='on' && motion.status==='dismissed','dismissal')
    const total=()=>parties.reduce((s,p)=>s+(p.seatsHouse||0),0)
    const before=total()
    setEmergencyHolder('dissolution','president')
    commitUndoBatch()
    changeEmergency({kind:'activate',key:'dissolution',active:true,chambers:chamberList()})
    check(total()===0 && emergencyPowers.dissolution.active,'dissolution')
    commitUndoBatch()
    performUndo()
    check(total()===before && !emergencyPowers.dissolution.active,'undo')
    performRedo()
    check(total()===0 && emergencyPowers.dissolution.active,'redo')
    setAppState(JSON.parse(JSON.stringify(getAppState())))
    check(PopVote.getState().ref.last.voters===ref.voters && emergencyPowers.dissolution.active,'restore')
    return 'referendum, judicial review, impeachment, dissolution, undo, redo and restore OK'
  })
  console.log(result);assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
