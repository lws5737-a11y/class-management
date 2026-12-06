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
    await page.getByLabel('편성 방식',{exact:true}).selectOption('실력별 리그 편성');
    await page.getByRole('button',{name:'실력별 리그 자동 배정',exact:true}).click();
    assert.equal(await page.getByLabel('가상학생01 리그·팀 이동',{exact:true}).inputValue(),'');
    page.once('dialog',async d=>{assert.match(d.message(),/미측정/);await d.accept();});
    await page.getByRole('button',{name:'리그별 균형 팀 편성',exact:true}).click();
    const assignments=page.locator('.vb-division-student select');
    for(let i=0;i<28;i++)await assignments.nth(i).selectOption(i<14?'0':'1');
    await page.getByRole('button',{name:'리그별 균형 팀 편성',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'두 리그 대회 생성',exact:true}).count(),1);
    await page.getByLabel('가상학생01 리그·팀 이동',{exact:true}).selectOption('1:1');
    await page.getByLabel('1부 리그 이름',{exact:true}).fill('도전 리그');
    await page.getByLabel('대회 이름',{exact:true}).fill('수준별 검증');
    await page.screenshot({path:resolve(output,`divisions-${width}.png`),fullPage:true});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByRole('button',{name:'두 리그 대회 생성',exact:true}).click();
    await page.evaluate(()=>window.__vbFlush());
    const saved=await page.evaluate(()=>window.__vbState().volleyball['4-1']);
    assert.equal(saved.events.length,2);
    assert.match(saved.events[0].name,/도전 리그/);
    assert.equal(saved.events[0].teams.flatMap(t=>t.members).length,13);
    assert.equal(saved.events[1].teams.flatMap(t=>t.members).length,15);
    assert.equal(new Set(saved.events.flatMap(e=>e.teams.flatMap(t=>t.members.map(m=>m.no)))).size,28);
    await page.locator('.vb-match input').first().fill('3:1');
    await page.locator('.vb-match').first().getByRole('button',{name:'결과 저장',exact:true}).click();
    await page.evaluate(()=>window.__vbFlush());
    await page.reload();await choose('4-1');
    const restored=await page.evaluate(()=>window.__vbState().volleyball['4-1']);
    assert.equal(restored.events.length,2);
    assert.equal(restored.events[0].matches.filter(m=>m.score).length,1);
    assert.equal(restored.events[1].matches.filter(m=>m.score).length,0);
    assert.deepEqual(errors,[]);
    console.log(`PASS ${width}px division assignment, missing-data guard, manual move, two events, isolated scores, reload`);
    await context.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
