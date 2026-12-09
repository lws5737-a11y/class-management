export function changeTeamMember(event, studentNo, targetTeamId, targetNo=null) {
 const next=structuredClone(event), source=next.teams.find(t=>t.members.some(s=>s.no===studentNo)), target=next.teams.find(t=>t.id===targetTeamId);
 if(!source||!target||source===target)throw new Error('다른 팀을 선택하세요.');
 const from=source.members.findIndex(s=>s.no===studentNo);
 if(targetNo!==null){const to=target.members.findIndex(s=>s.no===targetNo);if(to<0)throw new Error('교환할 학생이 변경되었습니다.');[source.members[from],target.members[to]]=[target.members[to],source.members[from]];}
 else {if(source.members.length<=1)throw new Error('팀에 최소 한 명은 남아야 합니다. 위치 교환을 이용하세요.');target.members.push(source.members.splice(from,1)[0]);}
 return next;
}
export function memberButton({student,passes,open}) {
 const b=document.createElement('button');b.type='button';b.className='vb-member-button';b.textContent=`${student.name} · ${passes==null?'미측정':passes+'회'}`;b.setAttribute('aria-label',`${b.textContent}, 팀 이동 또는 교환`);
 let timer,origin,held=false;const cancel=()=>{clearTimeout(timer);delete b.dataset.pressing;};
 b.addEventListener('pointerdown',e=>{if(e.button!==0)return;cancel();b.dataset.pressing='true';held=false;origin={x:e.clientX,y:e.clientY};timer=setTimeout(()=>{held=true;if(b.isConnected)open();},1000);});
 b.addEventListener('pointermove',e=>{if(origin&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>10)cancel();});
 ['pointerup','pointercancel','pointerleave'].forEach(t=>b.addEventListener(t,cancel));
 b.addEventListener('contextmenu',e=>e.preventDefault());
 b.addEventListener('click',e=>{if(!held&&(e.pointerType!=='touch'||e.detail===0))open();held=false;});return b;
}
export function showMemberDialog({event,student,apply}) {
 document.getElementById('vb-member-dialog')?.remove();const d=document.createElement('dialog');d.id='vb-member-dialog';d.className='vb-member-dialog';
 const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;d.append(e);return e;};
 add('h3',`${student.name} · 팀 이동 / 위치 교환`).id='vb-member-dialog-title';d.setAttribute('aria-labelledby','vb-member-dialog-title');
 add('p','같은 대회 안에서 이동·교환합니다. 이동은 팀 마지막 위치로, 교환은 상대 학생의 위치로 적용됩니다.');
 const source=event.teams.find(t=>t.members.some(s=>s.no===student.no));
 const choice=(label,target,no=null)=>{const b=add('button',label);b.type='button';b.onclick=()=>{try{if(apply(target,no)!==false)d.close();}catch(e){alert(e.message);}};};
 for(const t of event.teams.filter(t=>t.id!==source.id)){add('h4',t.name);choice(`${t.name}으로 이동`,t.id);for(const s of t.members)choice(`${s.name}와 위치 교환`,t.id,s.no);}
 const close=add('button','닫기');close.type='button';close.onclick=()=>d.close();const openedAt=Date.now();let freshPress=false;d.addEventListener('pointerdown',()=>{freshPress=true;});d.addEventListener('click',e=>{if(e.detail!==0&&!freshPress){e.preventDefault();e.stopImmediatePropagation();}},true);d.addEventListener('click',e=>{if(e.target===d&&Date.now()-openedAt>500)d.close();});d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();
}
