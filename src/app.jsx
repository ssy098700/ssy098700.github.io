/* D2C 업무일지 v3 — 원본 코드: src/app.jsx, 빌드: node build.mjs → index.html */
const {useState, useEffect, useCallback, useRef, useMemo} = React

/* ================= 설정 ================= */
const SB_URL = 'https://zxfytktctzgkssxbqbyj.supabase.co'
const SB_KEY = 'sb_publishable_815pQE6fA0sXIBS3RcmDAA_6FptB6NS'
const DEFAULT_TAGS = ['물류','마케팅','광고','CS','리서치','시딩','브로드캐스팅','KPI','캠페인','가격정책','브랜드관리','기타']
const DAYS_KO = ['일','월','화','수','목','금','토']
const TAG_PALETTE = ['#F08A4B','#2DB38A','#4A8FE7','#9B6BF2','#EC5F9A','#E8604C','#7DB33A','#E0A72B','#5B7BE0','#C27A5A','#26A9B5','#8C7BB8','#E07070','#52A860','#C9A23F','#6F86E0','#C263B5','#3FA3C4']
const FLAGS = ['#FF5A5F','#FF9F43','#FECA57','#2DB38A','#4A8FE7','#9B6BF2']

/* ================= 로컬 저장 ================= */
const LS = {
  get(k,fb){ try{ const v=localStorage.getItem(k); return v==null?fb:JSON.parse(v) }catch(e){ return fb } },
  getRaw(k,fb=''){ try{ const v=localStorage.getItem(k); return v==null?fb:v }catch(e){ return fb } },
  set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)) }catch(e){} },
  setRaw(k,v){ try{ localStorage.setItem(k,v) }catch(e){} },
}

/* ================= 날짜 ================= */
function toDate(d=new Date()){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
function parseD(s){ return new Date(s+'T00:00:00') }
function addDays(s,n){ const d=parseD(s); d.setDate(d.getDate()+n); return toDate(d) }
function weekStart(d=new Date()){ const dt=new Date(d),day=dt.getDay(); dt.setDate(dt.getDate()-day+(day===0?-6:1)); return toDate(dt) }
function nextWorkday(s){ let n=addDays(s,1); while([0,6].includes(parseD(n).getDay())) n=addDays(n,1); return n }
function fmtDate(s){ const d=parseD(s); return `${d.getMonth()+1}/${d.getDate()} (${DAYS_KO[d.getDay()]})` }
function fmtLong(s){ const d=parseD(s); return `${d.getMonth()+1}월 ${d.getDate()}일 ${DAYS_KO[d.getDay()]}요일` }
function fmtTime(iso){ const d=new Date(iso); const h=d.getHours(); return `${h<12?'오전':'오후'} ${h%12||12}:${String(d.getMinutes()).padStart(2,'0')}` }
function greeting(){ const h=new Date().getHours(); if(h<6) return ['🌙','늦은 시간까지 고생 많아요']; if(h<11) return ['☀️','좋은 아침이에요']; if(h<14) return ['🍱','점심 맛있게 드셨어요?']; if(h<18) return ['☕','오후도 힘내요']; return ['🌆','오늘 하루 수고했어요'] }

/* ================= 색 ================= */
function rgba(hex,a){ const h=(hex||'#888888').replace('#',''); return `rgba(${parseInt(h.slice(0,2),16)},${parseInt(h.slice(2,4),16)},${parseInt(h.slice(4,6),16)},${a})` }
function hashStr(s){ let h=0; for(let i=0;i<s.length;i++) h=s.charCodeAt(i)+((h<<5)-h); return Math.abs(h) }
function tagColor(tag,colors){ if(colors&&colors[tag]) return colors[tag]; const i=DEFAULT_TAGS.indexOf(tag); return TAG_PALETTE[i>=0?i:hashStr(tag||'')%TAG_PALETTE.length] }
function chipStyle(c){ return {color:c,background:rgba(c,.12)} }

/* ================= DB (Supabase) — 예전 버전과 같은 형식 ================= */
const H = {'apikey':SB_KEY,'Authorization':`Bearer ${SB_KEY}`}
async function dbLoadAll(){
  const r=await fetch(`${SB_URL}/rest/v1/worklog?select=*&order=date_key.desc&limit=2000`,{headers:H})
  if(!r.ok) throw new Error('load '+r.status)
  const d=await r.json(); return Array.isArray(d)?d:[]
}
async function dbSave(row){
  const r=await fetch(`${SB_URL}/rest/v1/worklog?on_conflict=week_key,date_key`,{method:'POST',headers:{...H,'Content-Type':'application/json','Prefer':'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row)})
  return r.ok
}
function parseExtra(raw){
  const base={issue:'',priority:'',memo:''}
  if(!raw) return base
  try{ const p=JSON.parse(raw); if(p&&typeof p==='object'&&!Array.isArray(p)) return {...base,...p} }catch(e){}
  return {...base,memo:raw}
}

/* ================= 복사용 문구 ================= */
function line(t){ return `- ${t.text}${t.memo&&t.memo.trim()?` (${t.memo.trim().replace(/\n+/g,' / ')})`:''}` }
function buildCopy(tasks,extra){
  const done=tasks.filter(t=>t.done), doing=tasks.filter(t=>!t.done)
  const out=['[오늘 완료]',done.length?done.map(line).join('\n'):'- 없음','','[진행 중]',doing.length?doing.map(line).join('\n'):'- 없음']
  if(extra.issue&&extra.issue.trim()) out.push('','[이슈·도움 요청]',extra.issue.trim())
  if(extra.priority&&extra.priority.trim()) out.push('','[내일 최우선]',extra.priority.trim())
  return out.join('\n')
}
async function copyText(t){
  try{ await navigator.clipboard.writeText(t); return true }catch(e){
    const ta=document.createElement('textarea'); ta.value=t; document.body.appendChild(ta); ta.select()
    const ok=document.execCommand('copy'); ta.remove(); return ok
  }
}
function parseLine(s,defTag,allTags){
  let text=s.trim(), tag=defTag
  text=text.replace(/(^|\s)#(\S+)/g,(m,sp,t)=>{ if(allTags.includes(t)){ tag=t; return sp } return m })
  return {text:text.replace(/^[-•·*]\s*/,'').replace(/\s+/g,' ').trim(),tag}
}

/* ================= 작은 부품 ================= */
function useOutside(open,close){
  const ref=useRef()
  useEffect(()=>{ if(!open) return; const h=e=>{ if(ref.current&&!ref.current.contains(e.target)) close() }; document.addEventListener('mousedown',h); return()=>document.removeEventListener('mousedown',h) },[open])
  return ref
}
/* 잠깐 멈추면 저장 — 화면을 떠날 때 남은 저장은 바로 실행 */
function useDebounced(fn,ms){
  const t=useRef(); const f=useRef(fn); const pending=useRef(null); f.current=fn
  useEffect(()=>()=>{ clearTimeout(t.current); if(pending.current){ const a=pending.current; pending.current=null; f.current(...a) } },[])
  return useCallback((...a)=>{ clearTimeout(t.current); pending.current=a; t.current=setTimeout(()=>{ pending.current=null; f.current(...a) },ms) },[ms])
}
function TagPicker({tag,ctx,onPick,children,align='left'}){
  const [open,setOpen]=useState(false); const ref=useOutside(open,()=>setOpen(false))
  return (
    <span ref={ref} style={{position:'relative'}}>
      <span onClick={e=>{e.stopPropagation();setOpen(!open)}}>{children}</span>
      {open&&<div className="pop" style={{top:'100%',[align]:0,marginTop:6}} onClick={e=>e.stopPropagation()}>
        <div className="pop-label">분류</div>
        <div className="pop-tags">{ctx.allTags.map(t=><button key={t} className="chip btnlike" style={{...chipStyle(tagColor(t,ctx.tagColors)),outline:t===tag?`2px solid ${tagColor(t,ctx.tagColors)}`:'none'}} onClick={()=>{onPick(t);setOpen(false)}}>{t}</button>)}</div>
      </div>}
    </span>
  )
}
function Ring({pct,done,total}){
  const R=32,C=2*Math.PI*R
  return (
    <div className="ring">
      <svg width="76" height="76"><circle cx="38" cy="38" r={R} fill="none" stroke="#ECEAF7" strokeWidth="8"/>
        <circle cx="38" cy="38" r={R} fill="none" stroke="url(#rg)" strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C*(1-pct/100)} style={{transition:'stroke-dashoffset .5s ease'}}/>
        <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stopColor="#6B5CFF"/><stop offset="1" stopColor="#22B07D"/></linearGradient></defs></svg>
      <div className="ring-num"><div>{done}/{total}<small>완료</small></div></div>
    </div>
  )
}

/* ================= 업무 카드 ================= */
function TaskCard({task,ctx,onChange,onDelete,onDefer,drag}){
  const [edit,setEdit]=useState(false); const [text,setText]=useState(task.text)
  const [memoOpen,setMemoOpen]=useState(false); const [memo,setMemo]=useState(task.memo||'')
  const [flagOpen,setFlagOpen]=useState(false); const flagRef=useOutside(flagOpen,()=>setFlagOpen(false))
  useEffect(()=>{ setText(task.text) },[task.text])
  useEffect(()=>{ setMemo(task.memo||'') },[task.memo])
  const commit=()=>{ setEdit(false); const t=text.trim(); if(t&&t!==task.text) onChange({text:t}); else setText(task.text) }
  const saveMemo=()=>{ setMemoOpen(false); if(memo!==(task.memo||'')) onChange({memo}) }
  const c=tagColor(task.tag,ctx.tagColors)
  return (
    <div className={`card${task.highlight?' flag':''}${drag.dragging?' dragging':''}`} style={{'--flag':task.highlight}}
      draggable={!edit&&!memoOpen} onDragStart={drag.onDragStart} onDragEnd={drag.onDragEnd} onDragOver={drag.onDragOver} onDrop={drag.onDrop}>
      <button className={`check${task.done?' on':''}`} onClick={()=>onChange(task.done?{done:false,doneAt:null}:{done:true,doneAt:new Date().toISOString()})} title={task.done?'진행 중으로 되돌리기':'완료!'}>{task.done&&<i className="ti ti-check"/>}</button>
      <div className="card-body">
        {edit?<input className="text-edit" autoFocus value={text} onChange={e=>setText(e.target.value)} onBlur={commit}
            onKeyDown={e=>{ if(e.key==='Enter'&&!e.nativeEvent.isComposing) commit(); if(e.key==='Escape'){ setText(task.text); setEdit(false) } }}/>
          :<div className="card-text" onDoubleClick={()=>setEdit(true)} title="더블클릭해서 고치기">{task.text}</div>}
        <div className="card-meta">
          <TagPicker tag={task.tag} ctx={ctx} onPick={t=>onChange({tag:t})}><span className="chip btnlike" style={chipStyle(c)}>{task.tag||'기타'}</span></TagPicker>
          {task.done&&task.doneAt&&<span className="chip time"><i className="ti ti-check" style={{fontSize:11}}/>{fmtTime(task.doneAt)}</span>}
          {!task.done&&task.carriedFrom&&<span className="chip carry">{task.fromPriority?'🎯 최우선':'↪'} {fmtDate(task.carriedFrom)}부터</span>}
        </div>
        {memoOpen?<textarea className="memo-edit" autoFocus rows={2} value={memo} onChange={e=>setMemo(e.target.value)} onBlur={saveMemo} placeholder="메모 (결과, 숫자, 참고사항)"
            onKeyDown={e=>{ if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)) saveMemo() }}/>
          :task.memo?<div className="memo" onClick={()=>setMemoOpen(true)}>{task.memo}</div>:null}
      </div>
      <div className="card-acts">
        {!task.memo&&!memoOpen&&<button className="icon-btn sm" title="메모 달기" onClick={()=>setMemoOpen(true)}><i className="ti ti-note"/></button>}
        <span ref={flagRef} style={{position:'relative'}}>
          <button className="icon-btn sm" title="중요 표시" onClick={()=>setFlagOpen(!flagOpen)}><i className={`ti ti-flag${task.highlight?'-filled':''}`} style={task.highlight?{color:task.highlight}:null}/></button>
          {flagOpen&&<div className="pop" style={{right:0,top:'100%',marginTop:4,minWidth:0}}>
            <div className="swatches">{FLAGS.map(f=><div key={f} className={`swatch${task.highlight===f?' on':''}`} style={{background:f}} onClick={()=>{onChange({highlight:f});setFlagOpen(false)}}/>)}
              <div className="swatch" title="지우기" style={{background:'#fff',display:'grid',placeItems:'center'}} onClick={()=>{onChange({highlight:null});setFlagOpen(false)}}><i className="ti ti-x" style={{fontSize:11,color:'#999'}}/></div></div>
          </div>}
        </span>
        {onDefer&&!task.done&&<button className="icon-btn sm" title="다음 근무일로 미루기" onClick={onDefer}><i className="ti ti-calendar-share"/></button>}
        <button className="icon-btn sm danger" title="삭제" onClick={onDelete}><i className="ti ti-trash"/></button>
      </div>
    </div>
  )
}

/* ================= 입력 ================= */
function AddBar({date,ctx,onAdd}){
  const [text,setText]=useState('')
  const [tag,setTag]=useState(()=>LS.getRaw('d2c:lastTag','기타'))
  const ref=useRef()
  useEffect(()=>{ const el=ref.current; if(!el) return; el.style.height='auto'; el.style.height=el.scrollHeight+'px' },[text])
  useEffect(()=>{ const h=e=>{ if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)){ e.preventDefault(); ref.current?.focus() } }; window.addEventListener('keydown',h); return()=>window.removeEventListener('keydown',h) },[])
  const lines=text.split('\n').map(l=>l.trim()).filter(Boolean)
  const submit=()=>{ if(!lines.length) return; onAdd(lines.map(l=>({...parseLine(l,tag,ctx.allTags),done:false})).filter(x=>x.text)); setText('') }
  const c=tagColor(tag,ctx.tagColors)
  return (
    <div>
      <div className="add">
        <i className="ti ti-circle-plus"/>
        <textarea ref={ref} rows={1} value={text} onChange={e=>setText(e.target.value)} autoFocus
          onKeyDown={e=>{ if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){ e.preventDefault(); submit() } }}
          placeholder={date===toDate()?'오늘 할 일을 적어 보세요':`${fmtDate(date)}에 할 일 추가`}/>
        <TagPicker tag={tag} ctx={ctx} align="right" onPick={t=>{ setTag(t); LS.setRaw('d2c:lastTag',t) }}>
          <button className="tag-btn" style={chipStyle(c)}>{tag}<i className="ti ti-chevron-down" style={{fontSize:12}}/></button>
        </TagPicker>
        <button className="add-go" disabled={!lines.length} onClick={submit} title="추가"><i className="ti ti-arrow-up"/></button>
      </div>
      <div className="add-hint"><span><span className="kbd">Enter</span> 추가</span><span>여러 줄 붙여넣으면 한 번에 추가</span><span><span className="kbd">#광고</span> 처럼 쓰면 분류 지정</span><span>카드 더블클릭으로 수정</span></div>
    </div>
  )
}

/* ================= 오늘 ================= */
function TodayView({date,setDate,store,ctx,notify}){
  const row=store.get(date); const tasks=row?.tasks||[]
  const items=tasks.map((t,i)=>({t,i}))
  const doing=items.filter(x=>!x.t.done)
  const done=items.filter(x=>x.t.done).sort((a,b)=>(b.t.doneAt||'').localeCompare(a.t.doneAt||''))
  const pct=tasks.length?Math.round(done.length/tasks.length*100):0
  const [drag,setDrag]=useState(null) // 원래 index
  const [over,setOver]=useState(null) // 'doing' | 'done'
  const [emo,msg]=greeting()
  const isToday=date===toDate()

  const dropTo=(col,beforeIdx)=>{
    if(drag==null) return
    const t=tasks[drag]; const wantDone=col==='done'
    if(t.done!==wantDone) store.updateTask(date,drag,wantDone?{done:true,doneAt:new Date().toISOString()}:{done:false,doneAt:null})
    else if(beforeIdx!=null&&beforeIdx!==drag) store.reorder(date,drag,beforeIdx)
    setDrag(null); setOver(null)
  }
  const card=({t,i})=><TaskCard key={i+'|'+t.text} task={t} ctx={ctx}
    onChange={p=>store.updateTask(date,i,p)} onDelete={()=>store.deleteTask(date,i)} onDefer={()=>store.moveTask(date,i,nextWorkday(date))}
    drag={{dragging:drag===i,onDragStart:e=>{e.dataTransfer.effectAllowed='move';setDrag(i)},onDragEnd:()=>{setDrag(null);setOver(null)},
      onDragOver:e=>e.preventDefault(),onDrop:e=>{e.preventDefault();e.stopPropagation();dropTo(t.done?'done':'doing',i)}}}/>
  const colProps=col=>({onDragOver:e=>{e.preventDefault(); if(over!==col) setOver(col)},onDragLeave:e=>{ if(!e.currentTarget.contains(e.relatedTarget)) setOver(null) },onDrop:e=>{e.preventDefault();dropTo(col,null)}})
  return (
    <div className="page">
      <div className="hero">
        <div>
          <div className="hello">{isToday?<>{emo} {msg}</>:<><i className="ti ti-history"/> 지난 기록 보는 중 <button className="btn sm" onClick={()=>setDate(toDate())}>오늘로</button></>}</div>
          <div className="big-date">
            <button className="icon-btn nav" onClick={()=>setDate(addDays(date,-1))}><i className="ti ti-chevron-left"/></button>
            {fmtLong(date)}
            <button className="icon-btn nav" onClick={()=>setDate(addDays(date,1))}><i className="ti ti-chevron-right"/></button>
          </div>
          <div className="sub">{!tasks.length?'아직 적은 일이 없어요. 가볍게 하나부터 시작해요.':doing.length?<>할 일 <b>{doing.length}개</b> 남았어요{done.length?<> · <b>{done.length}개</b> 끝!</>:''}</>:<>오늘 할 일을 <b>전부</b> 끝냈어요 👏</>}</div>
        </div>
        <div className="hero-right">
          <Ring pct={pct} done={done.length} total={tasks.length}/>
          <button className="btn dark" disabled={!tasks.length} onClick={async()=>{ if(await copyText(buildCopy(tasks,parseExtra(row?.notes)))) notify('복사했어요! 회사 일지에 붙여넣으세요 📋') }}><i className="ti ti-copy"/>일지 복사</button>
        </div>
      </div>

      <AddBar date={date} ctx={ctx} onAdd={its=>store.addTasks(date,its)}/>
      <div className="board">
        <div className={`col${over==='doing'?' over':''}`} {...colProps('doing')}>
          <div className="col-head"><span className="col-dot" style={{background:'var(--accent)'}}/><span className="col-title">진행 중</span><span className="col-count">{doing.length}</span></div>
          <div className="cards">{doing.map(card)}</div>
          {!doing.length&&<div className="col-empty"><span className="em">{tasks.length?'🎉':'🌱'}</span>{tasks.length?'남은 일이 없어요!':'위에 할 일을 적으면 여기 쌓여요'}</div>}
        </div>
        <div className={`col done-col${over==='done'?' over':''}`} {...colProps('done')}>
          <div className="col-head"><span className="col-dot" style={{background:'var(--done)'}}/><span className="col-title">오늘 완료</span><span className="col-count">{done.length}</span></div>
          <div className="cards">{done.map(card)}</div>
          {!done.length&&<div className="col-empty"><span className="em">✨</span>동그라미를 누르거나<br/>카드를 여기로 끌어오면 완료!</div>}
        </div>
      </div>
      {tasks.length>0&&!doing.length&&isToday&&<div className="celebrate"><span className="em">🎉</span><div>오늘 할 일 끝!<small>'일지 복사' 눌러서 회사 일지에 붙여넣으면 마무리예요.</small></div></div>}
      <DayNotes key={date} date={date} store={store}/>
    </div>
  )
}
function DayNotes({date,store}){
  const [ex,setEx]=useState(()=>parseExtra(store.get(date)?.notes))
  const [saved,setSaved]=useState('')
  const save=useDebounced(async(d,n,k)=>{ await store.saveExtra(d,n); setSaved(k); setTimeout(()=>setSaved(''),1200) },600)
  const upd=(k,v)=>{ const n={...ex,[k]:v}; setEx(n); save(date,n,k) }
  return (
    <div className="extras">
      <div className="panel"><div className="panel-title">🎯 내일 최우선 {saved==='priority'?<span className="saved">저장됨</span>:<span className="saved" style={{color:'var(--text-3)',fontWeight:600}}>다음 근무일 아침에 할 일로 자동 등록</span>}</div>
        <textarea value={ex.priority} onChange={e=>upd('priority',e.target.value)} placeholder={"한 줄에 하나씩 (1~3개)\n예: MY 캠페인 오픈"}/></div>
      <div className="panel"><div className="panel-title">💬 이슈 · 메모 {saved==='issue'&&<span className="saved">저장됨</span>}</div>
        <textarea value={ex.issue} onChange={e=>upd('issue',e.target.value)} placeholder="막힌 것, 확인 받을 것, 기억할 것"/></div>
    </div>
  )
}

/* ================= 주간 (Sunsama 스타일) ================= */
function WeekView({ws,setWs,store,ctx}){
  const days=Array.from({length:5},(_,i)=>addDays(ws,i)), today=toDate()
  const [drag,setDrag]=useState(null); const [over,setOver]=useState(null)
  const all=days.flatMap(d=>store.get(d)?.tasks||[]); const dn=all.filter(t=>t.done).length
  const s=parseD(ws), e=parseD(addDays(ws,4))
  return (
    <div className="page" style={{maxWidth:1400}}>
      <div className="week-head">
        <div className="week-title">
          <button className="icon-btn" onClick={()=>setWs(addDays(ws,-7))}><i className="ti ti-chevron-left"/></button>
          {s.getMonth()+1}월 {s.getDate()}일 – {e.getMonth()+1===s.getMonth()+1?'':`${e.getMonth()+1}월 `}{e.getDate()}일
          <button className="icon-btn" onClick={()=>setWs(addDays(ws,7))}><i className="ti ti-chevron-right"/></button>
          {ws!==weekStart()&&<button className="btn sm" onClick={()=>setWs(weekStart())}>이번 주</button>}
        </div>
        <div className="muted" style={{fontWeight:700}}>이번 주 {all.length}개 중 <span style={{color:'var(--done)'}}>{dn}개 완료</span></div>
      </div>
      <div className="week">
        {days.map(d=>{ const ts=(store.get(d)?.tasks||[]).map((t,i)=>({t,i})).sort((a,b)=>a.t.done-b.t.done); const n=ts.filter(x=>x.t.done).length; const dt=parseD(d)
          return <div key={d} className={`wday${d===today?' today':''}${over===d?' over':''}`}
            onDragOver={e=>{e.preventDefault(); setOver(d)}} onDragLeave={e=>{ if(!e.currentTarget.contains(e.relatedTarget)) setOver(null) }}
            onDrop={e=>{e.preventDefault(); if(drag&&drag.d!==d) store.moveTask(drag.d,drag.i,d); setDrag(null); setOver(null)}}>
            <div className="wday-head" onClick={()=>ctx.go('today',d)} title="이 날 열기"><span className="wday-num">{dt.getDate()}</span><span className="wday-dow">{DAYS_KO[dt.getDay()]}요일{d===today?' · 오늘':''}</span></div>
            <div className="wday-bar"><div style={{width:ts.length?`${n/ts.length*100}%`:0}}/></div>
            {ts.map(({t,i})=><div key={i+'|'+t.text} className={`mini${t.done?' done':''}`} draggable onDragStart={()=>setDrag({d,i})} onDragEnd={()=>{setDrag(null);setOver(null)}}>
              <button className={`check${t.done?' on':''}`} onClick={()=>store.updateTask(d,i,t.done?{done:false,doneAt:null}:{done:true,doneAt:new Date().toISOString()})}>{t.done&&<i className="ti ti-check"/>}</button>
              <span className="mini-text">{t.text}</span>
              <span className="mini-dot" style={{background:tagColor(t.tag,ctx.tagColors)}} title={t.tag}/>
              <button className="mini-del" onClick={()=>store.deleteTask(d,i)}><i className="ti ti-x"/></button>
            </div>)}
            <div className="wday-add"><input placeholder="+ 추가" onKeyDown={e=>{ if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.target.value.trim()){ store.addTasks(d,[{...parseLine(e.target.value,LS.getRaw('d2c:lastTag','기타'),ctx.allTags),done:false}]); e.target.value='' } }}/></div>
          </div> })}
      </div>
      <div className="small muted" style={{marginTop:8}}>카드를 다른 요일로 끌어 놓으면 날짜가 바뀌어요 · 날짜 숫자를 누르면 그날 보드로 가요</div>
    </div>
  )
}

/* ================= 기록 (달력 + 검색) ================= */
function HistoryView({store,ctx}){
  const [month,setMonth]=useState(()=>toDate().slice(0,7))
  const [sel,setSel]=useState(toDate())
  const [q,setQ]=useState('')
  const by={}; store.rows.forEach(r=>{ if(r.date_key&&!r.date_key.startsWith('__')) by[r.date_key]=r.tasks||[] })
  const [y,m]=month.split('-').map(Number)
  const first=new Date(y,m-1,1).getDay(), days=new Date(y,m,0).getDate()
  const cells=[...Array((first+6)%7).fill(null),...Array.from({length:days},(_,i)=>`${month}-${String(i+1).padStart(2,'0')}`)]
  const lv=n=>n===0?'':n<=2?'lv1':n<=4?'lv2':n<=7?'lv3':'lv4'
  const shift=k=>{ const d=new Date(y,m-1+k,1); setMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`) }
  const selTasks=by[sel]||[]
  const hits=useMemo(()=>{ const s=q.trim().toLowerCase(); if(!s) return []; const out=[]
    Object.entries(by).forEach(([d,ts])=>ts.forEach(t=>{ if(`${t.text} ${t.memo||''}`.toLowerCase().includes(s)) out.push({d,t}) }))
    return out.sort((a,b)=>b.d.localeCompare(a.d)).slice(0,200) },[q,store.rows])
  const hl=txt=>{ const s=q.trim(); const i=txt.toLowerCase().indexOf(s.toLowerCase()); if(!s||i<0) return txt; return <>{txt.slice(0,i)}<mark>{txt.slice(i,i+s.length)}</mark>{txt.slice(i+s.length)}</> }
  return (
    <div className="page">
      <div className="search"><i className="ti ti-search muted"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="지난 업무 검색 (예: 시딩, 샘플, 말레이시아)"/>{q&&<button className="icon-btn sm" onClick={()=>setQ('')}><i className="ti ti-x"/></button>}</div>
      {q.trim()?<div className="day-detail">
        <div className="dd-title">검색 결과 <span className="muted small">{hits.length}건</span></div>
        <div style={{marginTop:10}}>{!hits.length&&<div className="muted" style={{padding:20,textAlign:'center'}}>찾는 업무가 없어요</div>}
          {hits.map((h,i)=><div key={i} className="s-row" onClick={()=>ctx.go('today',h.d)}><span className="s-date">{fmtDate(h.d)}</span>
            <i className={`ti ${h.t.done?'ti-circle-check':'ti-circle'}`} style={{color:h.t.done?'var(--done)':'var(--text-3)',marginTop:2}}/>
            <div className="grow"><b style={{fontWeight:600}}>{hl(h.t.text)}</b>{h.t.memo&&<div className="small muted">{hl(h.t.memo)}</div>}</div>
            <span className="chip" style={chipStyle(tagColor(h.t.tag,ctx.tagColors))}>{h.t.tag}</span></div>)}</div>
      </div>:
      <div className="hist">
        <div className="cal">
          <div className="cal-head"><button className="icon-btn" onClick={()=>shift(-1)}><i className="ti ti-chevron-left"/></button><span className="cal-title">{y}년 {m}월</span><button className="icon-btn" onClick={()=>shift(1)}><i className="ti ti-chevron-right"/></button></div>
          <div className="cal-grid">
            {['월','화','수','목','금','토','일'].map(d=><div key={d} className="cal-dow">{d}</div>)}
            {cells.map((d,i)=>{ if(!d) return <div key={i} className="cal-cell empty"/>; const ts=by[d]||[]; const n=ts.filter(t=>t.done).length
              return <div key={d} className={`cal-cell ${d===sel?'sel':lv(n)}${d===toDate()?' today':''}`} onClick={()=>setSel(d)}>
                <span className="cal-num">{Number(d.slice(8))}</span>{ts.length>0&&<span className="cal-cnt">{n}/{ts.length}</span>}</div> })}
          </div>
          <div className="row small muted" style={{marginTop:12,gap:6}}>완료 적음 <span className="cal-cell lv1" style={{width:14,height:14,minHeight:0,padding:0}}/><span className="cal-cell lv2" style={{width:14,height:14,minHeight:0,padding:0}}/><span className="cal-cell lv3" style={{width:14,height:14,minHeight:0,padding:0}}/><span className="cal-cell lv4" style={{width:14,height:14,minHeight:0,padding:0}}/> 많음</div>
        </div>
        <div className="day-detail">
          <div className="dd-title">{fmtLong(sel)}<button className="btn sm" onClick={()=>ctx.go('today',sel)}>보드로 열기<i className="ti ti-arrow-right"/></button></div>
          {!selTasks.length?<div className="muted" style={{padding:'30px 0',textAlign:'center'}}>이 날은 기록이 없어요</div>:<>
            <div className="dd-sec">완료 {selTasks.filter(t=>t.done).length}</div>
            {selTasks.filter(t=>t.done).map((t,i)=><div key={i} className="dd-item"><i className="ti ti-circle-check" style={{color:'var(--done)'}}/><span>{t.text}</span></div>)}
            <div className="dd-sec">못 끝냄 {selTasks.filter(t=>!t.done).length}</div>
            {selTasks.filter(t=>!t.done).map((t,i)=><div key={i} className="dd-item"><i className="ti ti-circle" style={{color:'var(--text-3)'}}/><span>{t.text}</span></div>)}
            <div style={{marginTop:14}}><button className="btn sm" onClick={async()=>{ await copyText(buildCopy(selTasks,parseExtra(store.rows.find(r=>r.date_key===sel)?.notes))) }}><i className="ti ti-copy"/>이 날 일지 복사</button></div>
          </>}
        </div>
      </div>}
    </div>
  )
}

/* ================= 설정 ================= */
function Settings({ctx,onClose}){
  const [tab,setTab]=useState('tags')
  const [newTag,setNewTag]=useState('')
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e=>e.stopPropagation()}>
        <div className="modal-head"><b>설정</b><button className="icon-btn" onClick={onClose}><i className="ti ti-x"/></button></div>
        <div className="modal-body">
          <div className="seg">{[['tags','분류 · 색']].map(([k,l])=><button key={k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}</button>)}</div>
          {tab==='tags'&&<>
            <div className="row" style={{margin:'14px 0'}}><input className="input grow" value={newTag} onChange={e=>setNewTag(e.target.value)} placeholder="새 분류 이름"/><button className="btn sm dark" style={{padding:'8px 14px'}} disabled={!newTag.trim()||ctx.allTags.includes(newTag.trim())} onClick={()=>{ctx.addTag(newTag.trim());setNewTag('')}}>추가</button></div>
            {ctx.allTags.map(t=>{ const c=tagColor(t,ctx.tagColors)
              return <div key={t} className="row" style={{marginBottom:9}}>
                <span className="chip" style={{...chipStyle(c),minWidth:86,justifyContent:'center'}}>{t}</span>
                <div className="swatches grow" style={{flexWrap:'wrap'}}>{TAG_PALETTE.map(p=><div key={p} className={`swatch${c===p?' on':''}`} style={{background:p,width:17,height:17}} onClick={()=>ctx.setTagColor(t,p)}/>)}</div>
                {!DEFAULT_TAGS.includes(t)&&<button className="icon-btn sm danger" onClick={()=>ctx.removeTag(t)}><i className="ti ti-trash"/></button>}
              </div> })}
          </>}
        </div>
      </div>
    </div>
  )
}

/* ================= 데이터 저장소 ================= */
/* 저장 방식 (2026-12-11 수정): 창 여러 개·핸드폰에서 같이 써도 서로 지우지 않게
   저장할 때마다 서버의 최신 내용을 먼저 받아서, 그 위에 이번 변경만 적용한다. */
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36)
const keyOf=t=>t.id||('t:'+String(t.text||'').trim())
function findIn(list,t){ const k=keyOf(t); let i=list.findIndex(x=>keyOf(x)===k); if(i<0&&!t.id) i=list.findIndex(x=>String(x.text||'').trim()===String(t.text||'').trim()); if(i<0&&t.id) i=list.findIndex(x=>!x.id&&String(x.text||'').trim()===String(t.text||'').trim()); return i }
async function dbGetRow(dk){
  const r=await fetch(`${SB_URL}/rest/v1/worklog?select=*&date_key=eq.${dk}`,{headers:H})
  if(!r.ok) throw new Error('load '+r.status); const d=await r.json(); return Array.isArray(d)&&d[0]?d[0]:null
}
function useStore(notify){
  const [rows,setRowsState]=useState([])
  const ref=useRef([])
  const queue=useRef(Promise.resolve())
  const setRows=fn=>{ ref.current=typeof fn==='function'?fn(ref.current):fn; setRowsState(ref.current) }
  const get=dk=>ref.current.find(r=>r.date_key===dk)
  const put=row=>setRows(p=>p.some(r=>r.date_key===row.date_key)?p.map(r=>r.date_key===row.date_key?row:r):[...p,row])
  // 하나씩 차례로: 최신 받기 → 변경 적용 → 저장
  function mutate(dk,fnTasks,fnNotes){
    const run=async()=>{
      let fresh
      try{ fresh=await dbGetRow(dk) }catch(e){ notify('인터넷 연결을 확인해 주세요. 저장하지 않았어요','err'); return false }
      const tasks=fnTasks([...(fresh?.tasks||[])].map(t=>t.id?t:{...t,id:uid()}))
      const notes=fnNotes?fnNotes(fresh?.notes||''):(fresh?.notes||'')
      const payload={week_key:weekStart(parseD(dk)),date_key:dk,tasks,notes,updated_at:new Date().toISOString()}
      put(payload)
      const ok=await dbSave(payload); if(!ok) notify('저장이 안 됐어요. 인터넷 연결을 확인해 주세요','err'); return ok
    }
    const p=queue.current.then(run,run); queue.current=p; return p
  }
  const local=(dk,fn)=>{ const ex=get(dk); put({...(ex||{week_key:weekStart(parseD(dk)),date_key:dk,notes:''}),tasks:fn([...(ex?.tasks||[])])}) }  // 화면 먼저 반영
  const taskAt=(dk,i)=>(get(dk)?.tasks||[])[i]
  return {
    rows,get,
    // carryOver 전용: 최신 목록 앞에 없는 것만 붙임
    save:(dk,_t,_n,add)=>mutate(dk,t=>[...add.filter(x=>!t.some(y=>String(y.text||'').trim()===String(x.text||'').trim())).map(x=>({...x,id:uid()})),...t]),
    async load(){ const d=await dbLoadAll(); setRows(d); return d },
    async addTasks(dk,items){ if(!items.length) return; items=items.map(t=>({...t,id:uid()})); local(dk,t=>[...t,...items])
      await mutate(dk,t=>[...t,...items]); if(items.length>1) notify(`${items.length}개 추가했어요`) },
    async updateTask(dk,i,patch){ const old=taskAt(dk,i); if(!old) return; local(dk,t=>{t[i]={...t[i],...patch};return t})
      await mutate(dk,t=>{ const j=findIn(t,old); if(j>=0) t[j]={...t[j],...patch}; return t }) },
    async deleteTask(dk,i){ const rm=taskAt(dk,i); if(!rm) return; local(dk,t=>{t.splice(i,1);return t})
      await mutate(dk,t=>{ const j=findIn(t,rm); if(j>=0) t.splice(j,1); return t })
      notify('삭제했어요','ok',()=>mutate(dk,t=>{ t.splice(Math.min(i,t.length),0,rm); return t })) },
    async reorder(dk,from,to){ if(from===to) return; const m=taskAt(dk,from), target=taskAt(dk,to); if(!m) return
      local(dk,t=>{const [x]=t.splice(from,1); t.splice(to>from?to-1:to,0,x); return t})
      await mutate(dk,t=>{ const a=findIn(t,m); if(a<0) return t; const [x]=t.splice(a,1); let b=target?findIn(t,target):t.length; if(b<0) b=t.length; t.splice(b,0,x); return t }) },
    async moveTask(from,i,to){ if(from===to) return; const m=taskAt(from,i); if(!m) return
      local(from,t=>{t.splice(i,1);return t})
      await mutate(from,t=>{ const j=findIn(t,m); if(j>=0) t.splice(j,1); return t })
      await mutate(to,t=>[...t,{...m,carriedFrom:m.carriedFrom||from}]); notify(`${fmtDate(to)}로 옮겼어요`) },
    async saveExtra(dk,extra){ await mutate(dk,t=>t,()=>JSON.stringify(extra)) },
  }
}

/* ================= 앱 ================= */
function App(){
  const [view,setView]=useState('today')
  const [date,setDate]=useState(toDate())
  const [ws,setWs]=useState(weekStart())
  const [loading,setLoading]=useState(true)
  const [toast,setToast]=useState(null)
  const [settings,setSettings]=useState(false)
  const [,setTick]=useState(0)
  const [customTags,setCustomTags]=useState(()=>LS.get('d2c:tags',[]))
  const [tagColors,setTagColors]=useState(()=>LS.get('d2c:tagColors',{}))
  const toastT=useRef()
  function notify(msg,type='ok',undo){ clearTimeout(toastT.current); setToast({msg,type,undo}); toastT.current=setTimeout(()=>setToast(null),undo?5000:2400) }
  const store=useStore(notify)
  const allTags=[...DEFAULT_TAGS,...customTags.filter(t=>!DEFAULT_TAGS.includes(t))]

  // 새 날 아침: 지난 근무일의 못 끝낸 일 + '내일 최우선'에 적은 것 → 오늘 '진행 중'으로
  async function carryOver(){
    const today=toDate(); if(LS.getRaw('d2c:carryCheckDate','')===today) return
    const mark=()=>LS.setRaw('d2c:carryCheckDate',today)
    const prev=store.rows.filter(r=>r.date_key&&r.date_key<today&&!r.date_key.startsWith('__')&&((Array.isArray(r.tasks)&&r.tasks.length)||parseExtra(r.notes).priority.trim()))
      .sort((a,b)=>b.date_key.localeCompare(a.date_key))[0]
    if(!prev){ mark(); return }
    const cur=store.get(today)?.tasks||[]
    const have=new Set(cur.map(t=>(t.text||'').trim()))
    const add=[]
    const push=t=>{ const k=(t.text||'').trim(); if(k&&!have.has(k)){ have.add(k); add.push(t) } }
    parseExtra(prev.notes).priority.split('\n').map(l=>l.replace(/^\s*(\d+[.)]|[-•·*])\s*/,'').trim()).filter(Boolean)
      .forEach(text=>push({text,tag:'기타',done:false,highlight:'#FF5A5F',fromPriority:true,carriedFrom:prev.date_key}))
    ;(prev.tasks||[]).filter(t=>!t.done&&!t.fromRoutine).forEach(t=>push({...t,done:false,doneAt:null,carriedFrom:t.carriedFrom||prev.date_key}))
    if(!add.length){ mark(); return }
    if(await store.save(today,null,null,add)){ mark(); notify(`지난 근무일에서 ${add.length}개를 오늘로 가져왔어요`) }
  }
  // 예전 버전에서 쓰던 샵도라·루틴 체크 기록은 이 PC에서 정리
  useEffect(()=>{ try{ Object.keys(localStorage).filter(k=>/^d2c:(shopdora|routineCheck:|routineTemplate|notion)/.test(k)).forEach(k=>localStorage.removeItem(k)) }catch(e){} },[])
  useEffect(()=>{ (async()=>{ try{ await store.load() }catch(e){ notify('데이터를 못 불러왔어요. 새로고침해 주세요','err') } setLoading(false) })() },[])
  useEffect(()=>{ const typing=()=>['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)
    const refresh=()=>{ if(document.visibilityState==='visible'&&!typing()) store.load().catch(()=>{}) }
    window.addEventListener('focus',refresh); document.addEventListener('visibilitychange',refresh); const t=setInterval(refresh,30000)
    return()=>{ window.removeEventListener('focus',refresh); document.removeEventListener('visibilitychange',refresh); clearInterval(t) } },[])
  useEffect(()=>{ if(!loading) carryOver() },[loading])
  useEffect(()=>{ const t=setInterval(()=>{ if(!loading&&LS.getRaw('d2c:carryCheckDate','')!==toDate()){ carryOver(); setDate(toDate()) } },60000); return()=>clearInterval(t) },[loading,store.rows])

  const ctx={allTags,tagColors,
    go:(v,d)=>{ if(d) setDate(d); setView(v); window.scrollTo(0,0) },
    bump:()=>setTick(x=>x+1),
    addTag:t=>{ const n=[...customTags,t]; setCustomTags(n); LS.set('d2c:tags',n) },
    removeTag:t=>{ const n=customTags.filter(x=>x!==t); setCustomTags(n); LS.set('d2c:tags',n) },
    setTagColor:(t,c)=>{ const n={...tagColors,[t]:c}; setTagColors(n); LS.set('d2c:tagColors',n) },
  }
  const TABS=[['today','ti-layout-kanban','오늘'],['week','ti-calendar-week','주간'],['history','ti-calendar-stats','기록']]
  return (
    <>
      <header className="top"><div className="top-in">
        <div className="logo"><span className="logo-mark"><i className="ti ti-sparkles"/></span><span>업무일지</span></div>
        <nav className="tabs">{TABS.map(([k,ic,l])=><button key={k} className={`tab${view===k?' on':''}`} onClick={()=>{ if(k==='today'&&view==='today') setDate(toDate()); setView(k) }}><i className={`ti ${ic}`}/>{l}</button>)}</nav>
        <button className="icon-btn" title="설정" onClick={()=>setSettings(true)}><i className="ti ti-settings"/></button>
      </div></header>
      {loading?<div className="loading"><i className="ti ti-loader-2"/>불러오는 중…</div>:<>
        {view==='today'&&<TodayView date={date} setDate={setDate} store={store} ctx={ctx} notify={notify}/>}
        {view==='week'&&<WeekView ws={ws} setWs={setWs} store={store} ctx={ctx}/>}
        {view==='history'&&<HistoryView store={store} ctx={ctx}/>}
      </>}
      {settings&&<Settings ctx={ctx} onClose={()=>setSettings(false)}/>}
      {toast&&<div className={`toast ${toast.type}`}><i className={`ti ${toast.type==='err'?'ti-alert-circle':'ti-circle-check'}`}/>{toast.msg}{toast.undo&&<button onClick={()=>{ toast.undo(); setToast(null) }}>되돌리기</button>}</div>}
    </>
  )
}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>)
