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
    const check=(condition,msg)=>{if(!condition) throw Error(msg)}
    const api=HemiKit.mods.compact.api
    const t=api.newTalk({type:'confidence',cabinet:false,rule:true})
    const ally=parties.find(x=>x.inHouse && String(x.id)!==String(t.lead) && x.ideologyId!==9999)
    api.join(t,ally.id)
    const pact=api.settle(t)
    const current=()=>coalitions.find(c=>c.id===pact.coal)
    const id=ally.id
    check(current().isRuling && current().externalSupporters.includes(id),'settlement')
    commitUndoBatch()
    toggleCoalitionMember(String(pact.coal),String(id),true)
    updateCoalition(pact.coal,'leadPartyId',String(id))
    check(current().leadPartyId===id && !current().externalSupporters.includes(id),'lead')
    commitUndoBatch()
    performUndo()
    check(current().externalSupporters.includes(id),'undo')
    performRedo()
    check(current().leadPartyId===id,'redo')
    setPartyCoalition(id,'e:'+pact.coal)
    setAppState(JSON.parse(JSON.stringify(getAppState())))
    check(current().leadPartyId==null && current().externalSupporters.includes(id),'restore')
    return 'coalition settlement, leadership, undo, redo, restore OK'
  })
  console.log(result);assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
