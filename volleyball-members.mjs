export function changeTeamMember(event, studentNo, targetTeamId, targetNo=null) {
 const next=structuredClone(event), source=next.teams.find(t=>t.members.some(s=>s.no===studentNo)), target=next.teams.find(t=>t.id===targetTeamId);
 if(!source||!target)throw new Error('다른 팀을 선택하세요.');
 const from=source.members.findIndex(s=>s.no===studentNo);
 if(targetNo!==null){const to=target.members.findIndex(s=>s.no===targetNo);if(to<0)throw new Error('교환할 학생이 변경되었습니다.');[source.members[from],target.members[to]]=[target.members[to],source.members[from]];}
 else {if(source===target)return next;if(source.members.length<=1)throw new Error('팀에 최소 한 명은 남아야 합니다. 위치 교환을 이용하세요.');target.members.push(source.members.splice(from,1)[0]);}
 return next;
}
export function memberButton({student,passes,grid,teamId,apply}) {
 const b=document.createElement('button');b.type='button';b.className='vb-member-button';b.dataset.studentNo=student.no;b.dataset.teamId=teamId;
 b.dataset.gender=student.gender || '';
 b.textContent=student.name+' · '+(passes==null?'미측정':passes+'회');b.setAttribute('aria-label',b.textContent+', 0.5초간 눌러 드래그 이동 또는 교환');
 let timer,origin,active=false,pointer,ghost,target,frame,x,y,scrolling=false,lastY;
 const highlight=()=>{grid.querySelectorAll('.vb-drop-target').forEach(e=>e.classList.remove('vb-drop-target'));target=null;
  const hit=document.elementFromPoint(x,y),card=hit?.closest('.vb-team-card');
  if(card&&grid.contains(card)){const member=hit.closest('.vb-member-button');if(member!==b){target=member||card;target.classList.add('vb-drop-target');}}
 };
 const cleanup=()=>{clearTimeout(timer);cancelAnimationFrame(frame);active=false;origin=null;delete b.dataset.pressing;b.classList.remove('vb-drag-source');ghost?.remove();ghost=null;grid.querySelectorAll('.vb-drop-target').forEach(e=>e.classList.remove('vb-drop-target'));if(pointer!==undefined&&b.hasPointerCapture(pointer))b.releasePointerCapture(pointer);};
 const tick=()=>{if(!active)return;if(!b.isConnected){cleanup();return;}const delta=y<60?-8:y>innerHeight-60?8:0;if(delta)window.scrollBy(0,delta);highlight();frame=requestAnimationFrame(tick);};
 b.addEventListener('pointerdown',e=>{if(e.button!==0)return;pointer=e.pointerId;scrolling=false;lastY=e.clientY;b.setPointerCapture(pointer);origin={x:e.clientX,y:e.clientY};x=e.clientX;y=e.clientY;b.dataset.pressing='true';
  timer=setTimeout(()=>{if(!b.isConnected)return cleanup();active=true;b.setPointerCapture(pointer);b.classList.add('vb-drag-source');ghost=b.cloneNode(true);ghost.className='vb-drag-ghost';ghost.removeAttribute('aria-label');ghost.setAttribute('aria-hidden','true');document.body.append(ghost);ghost.style.left=x+'px';ghost.style.top=y+'px';tick();},500);
 });
 b.addEventListener('touchmove',e=>{if(active)e.preventDefault();},{passive:false});
 b.addEventListener('pointermove',e=>{if(e.pointerId!==pointer||!origin)return;x=e.clientX;y=e.clientY;if(!active){if(Math.hypot(x-origin.x,y-origin.y)>10){clearTimeout(timer);delete b.dataset.pressing;scrolling=true;}if(scrolling&&e.pointerType==='touch')window.scrollBy(0,lastY-y);lastY=y;return;}e.preventDefault();ghost.style.left=x+'px';ghost.style.top=y+'px';highlight();});
 b.addEventListener('pointerup',e=>{if(e.pointerId!==pointer)return;const dest=active?target:null;cleanup();if(dest){const no=dest.dataset.studentNo;try{apply(Number(dest.dataset.teamId),no===undefined?null:Number(no));}catch(error){alert(error.message);}}});
 ['pointercancel','lostpointercapture'].forEach(type=>b.addEventListener(type,cleanup));
 b.addEventListener('pointerleave',()=>{if(!active)cleanup();});
 b.addEventListener('keydown',e=>{if(e.key==='Escape')cleanup();});
 b.addEventListener('contextmenu',e=>e.preventDefault());b.addEventListener('click',e=>e.preventDefault());return b;
}
