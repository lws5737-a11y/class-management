// Real app UI + real XLSX library. All Firebase I/O is replaced by an isolated local fixture.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';

const root=resolve(import.meta.dirname,'..'), output=resolve(root,'.ui-artifacts/volleyball');
await mkdir(output,{recursive:true});
const mock = `
const auth={currentUser:{uid:'vb-fixture'}},db={},provider={};
const firestorePersistenceReady=Promise.resolve(true),firestorePersistenceState={enabled:true};
const onAuthStateChanged=()=>{},signInWithPopup=()=>{},signOut=()=>{};
let fixtureListener=null;
const doc=()=>({});
const emitFixture=()=>{const data=JSON.parse(localStorage.getItem('__vb_cloud'));if(data&&fixtureListener)fixtureListener({exists:()=>true,data:()=>structuredClone(data),metadata:{hasPendingWrites:false,fromCache:false}});};
const updateDoc=async(ref,payload)=>{localStorage.setItem('__vb_cloud',JSON.stringify(payload));setTimeout(emitFixture,40);};
const setDoc=updateDoc;
const onSnapshot=(ref,options,callback)=>{fixtureListener=callback;setTimeout(emitFixture,0);return()=>{fixtureListener=null;};};
`;
const bootstrap=`
userId='vb-fixture';hasLoadedRemoteData=true;
if(localStorage.getItem('__vb_cloud'))applyAppPayload(JSON.parse(localStorage.getItem('__vb_cloud')));
else {
classData=Object.fromEntries(['4-1','4-2'].map(cls=>[cls,Array.from({length:28},(_,i)=>createStudentRecord(i+1,i===1?'남궁긴이름테스트':'가상학생'+String(i+1).padStart(2,'0'),i%2?'여':'남'))]));
localStorage.setItem('__vb_cloud',JSON.stringify(createAppPayload()));
}
window.__vbState=()=>structuredClone(createAppPayload());
window.__vbSnapshot=emitFixture;
window.__vbFlush=()=>saveData({immediate:true});
window.__vbBackup=(classes,scope,source)=>buildExcelBackup(classes,scope,source);
document.getElementById('login-screen').classList.add('hidden');window.showClassSelectionScreen();setupFirestoreListener();
window.print=()=>{window.__printRequested=true;};
`;
const server=createServer(async(req,res)=>{
    const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));
    if(!file.startsWith(root+'\\')&&!file.startsWith(root+'/')){res.writeHead(403).end();return;}
    try{
        let data=await readFile(file);
        if(path==='/app.js')data=mock+data.toString().replace(/^import .*firebase.*;\r?\n/gm,'').replace(/^import .*https:.*;\r?\n/gm,'')+bootstrap;
        res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'})[extname(file)]||'application/octet-stream');res.end(data);
    }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,...(process.env.UI_BROWSER_CHANNEL?{channel:process.env.UI_BROWSER_CHANNEL}:{})});
try{
 for(const width of [320,390,768,1440]){
    const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,deviceScaleFactor:1});
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{const host=new URL(route.request().url()).hostname;return ['127.0.0.1','cdn.tailwindcss.com','cdn.sheetjs.com','fonts.googleapis.com','fonts.gstatic.com'].includes(host)?route.continue():route.abort();});
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(()=>!!window.XLSX);
    const choose=async cls=>{if(await page.locator('#app-container').isVisible())await page.locator('#current-class-display').click();await page.getByRole('button',{name:`${cls} 학급 선택`,exact:true}).click();await page.locator('#tab-volleyball').click();};
    await choose('4-1');
    await page.getByLabel('가상학생01 패스 연결 횟수',{exact:true}).fill('12');
    await page.locator('#volleyball-section h2').click();
    await page.waitForTimeout(550);
    await page.getByRole('button',{name:'균형 팀 편성 및 대진표 생성',exact:true}).click();
    await page.evaluate(()=>window.__vbFlush());
    const original=await page.evaluate(()=>window.__vbState().volleyball['4-1'].events[0]);
    const source=original.teams.find(t=>t.members.some(m=>m.no===1)),target=original.teams.find(t=>t.id!==source.id);
    const member=()=>page.locator('.vb-member-button[data-student-no="1"]');
    const drag=async target=>{
      await member().evaluate(e=>e.scrollIntoView({block:'center'}));
      const r=await member().boundingBox(),t=await target.boundingBox();
      const from={x:r.x+r.width/2,y:r.y+r.height/2},to={x:t.x+t.width/2,y:t.y+t.height/2};
      if(width<768){
        const cdp=await context.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});await page.waitForTimeout(1100);
        await target.evaluate(e=>e.scrollIntoView({block:'center'}));const dest=await target.boundingBox();to.x=dest.x+dest.width/2;to.y=dest.y+dest.height/2;
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[to]});await page.waitForTimeout(100);
        assert.equal(await page.locator('.vb-drop-target').count(),1);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
      }else{await page.mouse.move(from.x,from.y);await page.mouse.down();await page.waitForTimeout(1100);await target.evaluate(e=>e.scrollIntoView({block:'center'}));const dest=await target.boundingBox();to.x=dest.x+dest.width/2;to.y=dest.y+dest.height/2;await page.mouse.move(to.x,to.y,{steps:8});await page.mouse.up();}
      await page.waitForTimeout(150);
      assert.equal(await page.locator('.vb-drag-ghost').count(),0);
      assert.equal(await page.locator('#vb-member-dialog').count(),0);
    };
    await drag(page.locator('.vb-team-card[data-team-id="'+target.id+'"] h3'));
    let current=await page.evaluate(()=>window.__vbState().volleyball['4-1'].events[0]);
    assert.equal(current.teams.find(t=>t.id===target.id).members.at(-1).no,1);
    const exchange=current.teams.find(t=>t.id===source.id).members[0];
    await drag(page.locator('.vb-member-button[data-student-no="'+exchange.no+'"]'));
    current=await page.evaluate(()=>window.__vbState().volleyball['4-1'].events[0]);
    assert.equal(current.teams.find(t=>t.id===source.id).members[0].no,1);
    assert.equal(current.teams.find(t=>t.id===target.id).members.at(-1).no,exchange.no);
    const sameTeam=current.teams.find(t=>t.id===source.id).members[1];
    await drag(page.locator('.vb-member-button[data-student-no="'+sameTeam.no+'"]'));
    await page.evaluate(()=>window.__vbFlush());
    current=await page.evaluate(()=>window.__vbState().volleyball['4-1'].events[0]);
    assert.equal(current.teams.find(t=>t.id===source.id).members[1].no,1);
    await page.reload();await choose('4-1');
    assert.deepEqual(await page.evaluate(()=>window.__vbState().volleyball['4-1'].events[0]),current);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.locator('.vb-team-grid').scrollIntoViewIfNeeded();
    await page.screenshot({path:resolve(output,`members-${width}.png`)});
    assert.deepEqual(errors,[]);console.log(`PASS ${width}px pass counts, hold/click, move, swap, reload`);await context.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
