export function competitionGenders(format) {
    return format === '동성' ? ['남', '여'] : [format];
}

export function divisionAbility(skill) {
    if (!skill) return null;
    const value = 'passes' in skill ? skill.passes : skill.under == null && skill.over == null ? null : Number(skill.under || 0) + Number(skill.over || 0);
    return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
}

export function splitDivisions(students, skills, gender) {
    const eligible = students.filter(s => s.attendance && (gender === '혼성' || gender === '동성' || s.gender === gender));
    const assignments = {};
    let upper = 0, lower = 0;
    for (const sex of [...new Set(eligible.map(s => s.gender))]) {
        const ranked = eligible.filter(s => s.gender === sex && divisionAbility(skills[s.no]) !== null)
            .sort((a,b) => divisionAbility(skills[b.no])-divisionAbility(skills[a.no]) || a.no-b.no);
        const cut = Math.floor(ranked.length/2) + (ranked.length%2 && upper<=lower ? 1 : 0);
        ranked.forEach((s,i) => { assignments[s.no] = i<cut ? 0 : 1; });
        upper += cut; lower += ranked.length-cut;
    }
    eligible.forEach(s => { if (!(s.no in assignments)) assignments[s.no] = null; });
    return assignments;
}

export function buildDivisionTeams(students, skills, assignments, counts, gender, makeTeams) {
    const eligible = students.filter(s => s.attendance && (gender === '혼성' || gender === '동성' || s.gender === gender));
    if (eligible.some(s => ![0,1].includes(assignments[s.no]))) throw new Error('미측정 학생의 소속 리그를 먼저 지정하세요.');
    return [0,1].map(d => competitionGenders(gender).flatMap((sex,index) => {
        const teams = makeTeams(eligible.filter(s=>assignments[s.no]===d),skills,counts[d],sex);
        return gender === '동성' ? teams.map(t=>({...t,id:t.id+index*counts[d],name:`${sex}학생 ${t.name}`,sex})) : teams;
    }));
}

// Drafts stay local until both competitions are created in one save.
export function createDivisionEditor({state,makeTeams,makeLeague,commit,onCreated}) {
    const drafts = new Map();
    const fingerprint = () => JSON.stringify({students:state().students.map(s=>[s.no,s.name,s.gender,s.attendance]),skills:state().data.skills});
    return function attach(host, {title,gender,mode}) {
        const className=state().className;
        let draft=drafts.get(className);
        if(!draft){draft={names:['챌린지 리그','성장 리그'],counts:[2,2],assignments:null,teams:null};drafts.set(className,draft);}
        if(draft.gender)gender.value=draft.gender;
        if(draft.title!==undefined)title.value=draft.title;
        if(draft.mode)mode.value=draft.mode;
        title.addEventListener('input',()=>{draft.title=title.value;});
        mode.addEventListener('change',()=>{draft.mode=mode.value;});
        const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
        const run=fn=>()=>{try{fn();}catch(e){alert(e.message);}};
        const button=(text,fn)=>{const b=el('button',text);b.type='button';b.className='ui-secondary';b.onclick=run(fn);return b;};
        const box=el('div');box.className='vb-division-editor';host.append(box);
        function invalidate(){draft.gender=gender.value;draft.assignments=null;draft.teams=null;draw();}
        gender.addEventListener('change',invalidate);
        function draw(){
            box.replaceChildren(el('p','패스 연결 횟수 기준으로 남녀 각각 상·하위 절반을 나눕니다. 동점은 번호순이며 미측정 학생은 직접 리그를 지정합니다. 같은 조건에서 측정한 기록을 사용하세요.'));
            for(let d=0;d<2;d++){
                const line=el('div');line.className='vb-tools';
                const name=el('input');name.value=draft.names[d];name.maxLength=40;name.setAttribute('aria-label',`${d+1}부 리그 이름`);name.oninput=()=>draft.names[d]=name.value;
                const count=el('select');count.setAttribute('aria-label',`${d+1}부 팀 수`);
                for(let n=2;n<=8;n++){const option=el('option',gender.value==='동성'?`남녀 각각 ${n}팀`:`${n}팀`);option.value=n;count.append(option);}count.value=draft.counts[d];
                count.onchange=()=>{draft.counts[d]=Number(count.value);draft.teams=null;draw();};
                line.append(el('strong',`${d+1}부`),name,count);box.append(line);
            }
            box.append(button('실력별 리그 자동 배정',()=>{
                draft.assignments=splitDivisions(state().students,state().data.skills||{},gender.value);
                draft.fingerprint=fingerprint();draft.gender=gender.value;draft.teams=null;draw();
            }));
            if(!draft.assignments)return;
            if(draft.fingerprint!==fingerprint() || draft.gender!==gender.value){box.append(el('p','명단·출석·능력이 변경되었습니다. 자동 배정을 다시 실행하세요.'));return;}
            const students=state().students.filter(s=>s.no in draft.assignments);
            const counts=[0,1].map(d=>students.filter(s=>draft.assignments[s.no]===d).length);
            box.append(el('p',`1부 ${counts[0]}명 · 2부 ${counts[1]}명 · 미지정 ${students.length-counts[0]-counts[1]}명`));
            box.append(el('p','학생별 리그를 조정한 다음 리그 안에서 균형 팀을 만드세요. 팀 편성 후에도 소속 팀을 변경할 수 있습니다.'));
            const list=el('div');list.className='vb-division-students';
            for(const s of students){
                const row=el('label');row.className='vb-division-student';
                const value=divisionAbility(state().data.skills?.[s.no]);
                row.append(el('span',`${s.no}. ${s.name} · ${s.gender} · ${value===null?'미측정':value+'회'}`));
                const select=el('select');select.setAttribute('aria-label',`${s.name} 리그·팀 이동`);
                const add=(value,text)=>{const o=el('option',text);o.value=value;select.append(o);};
                if(!draft.teams){
                    add('','리그 지정');draft.names.forEach((name,d)=>add(String(d),`${d+1}부 ${name}`));select.value=draft.assignments[s.no]??'';
                    select.onchange=()=>{draft.assignments[s.no]=select.value===''?null:Number(select.value);draw();};
                }else{
                    draft.teams.forEach((teams,d)=>teams.filter(t=>!t.sex || t.sex===s.gender).forEach(t=>add(`${d}:${t.id}`,`${draft.names[d]} · ${t.name}`)));
                    draft.teams.forEach((teams,d)=>teams.forEach(t=>{if(t.members.some(m=>m.no===s.no))select.value=`${d}:${t.id}`;}));
                    select.onchange=()=>{
                        const [d,id]=select.value.split(':').map(Number);
                        draft.teams.flat().forEach(t=>{t.members=t.members.filter(m=>m.no!==s.no);});
                        draft.teams[d].find(t=>t.id===id).members.push({no:s.no,name:s.name,gender:s.gender});draft.assignments[s.no]=d;draw();
                    };
                }
                row.append(select);list.append(row);
            }
            box.append(list,button('리그별 균형 팀 편성',()=>{
                if(draft.fingerprint!==fingerprint())throw new Error('자료가 변경되었습니다. 자동 배정부터 다시 실행하세요.');
                draft.teams=buildDivisionTeams(state().students,state().data.skills||{},draft.assignments,draft.counts,gender.value,makeTeams);draw();
            }));
            if(!draft.teams)return;
            draft.teams.forEach((teams,d)=>{box.append(el('h3',`${d+1}부 ${draft.names[d]}`));teams.forEach(t=>box.append(el('p',`${t.name} (${t.members.length}명): ${t.members.map(s=>s.name).join(', ')}`)));});
            box.append(button('리그 대회 생성',()=>{
                if(draft.fingerprint!==fingerprint())throw new Error('자료가 변경되었습니다. 자동 배정부터 다시 실행하세요.');
                if(draft.names.some(n=>!n.trim()) || draft.names[0].trim()===draft.names[1].trim())throw new Error('서로 다른 리그 이름을 입력하세요.');
                if(draft.teams.flat().some(t=>!t.members.length))throw new Error('학생이 없는 팀이 있습니다. 팀 소속을 조정하세요.');
                const fresh=structuredClone(state().data);fresh.events ||= [];
                const batchId=gender.value==='동성'?crypto.randomUUID():null;
                const events=draft.teams.flatMap((division,d)=>competitionGenders(gender.value).map(sex=>{
                    const teams=division.filter(t=>!t.sex || t.sex===sex).map((t,i)=>({...t,id:i+1}));
                    return {id:crypto.randomUUID(),...(batchId && {batchId}),name:`${title.value.trim()||'빅발리볼'} · ${draft.names[d].trim()}${gender.value==='동성'?` · ${sex}학생부`:''}`,createdAt:new Date().toISOString(),mode:mode.value,bracketVersion:2,
                    teams:teams.map(t=>({...t,power:t.members.reduce((sum,s)=>sum+(divisionAbility(fresh.skills?.[s.no])||0),0)})),matches:makeLeague(teams),scores:{}};
                }));
                fresh.events.push(...events);drafts.delete(className);onCreated(events[0].id);commit(fresh);
            }));
        }
        draw();
    };
}
