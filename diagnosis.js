'use strict';
// Align words in order, retaining repetitions. Treat a joined or split pair as one edit.
function wordDiff(expected, input) {
  const words = text => norm(text).split(' ').filter(Boolean);
  const a = words(expected), b = words(input);
  if ((a.length+1)*(b.length+1)>500000) return null;
  const d = Array.from({length:a.length+1},()=>new Uint32Array(b.length+1));
  const join = (i,j) => i>=2 && j && a[i-2]+a[i-1]===b[j-1];
  const separate = (i,j) => j>=2 && i && b[j-2]+b[j-1]===a[i-1];
  for(let i=0;i<=a.length;i++) for(let j=0;j<=b.length;j++){
    if(!i || !j) d[i][j]=i+j;
    else d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(a[i-1]!==b[j-1]),
      join(i,j)?d[i-2][j-1]+1:Infinity,separate(i,j)?d[i-1][j-2]+1:Infinity);
  }
  const result=[];
  let i=a.length,j=b.length;
  while(i||j){
    const cost=d[i][j];
    let op='错写',x=1,y=1;
    if(i&&j&&a[i-1]===b[j-1]) op='';
    else if(join(i,j)&&cost===1+d[i-2][j-1]){op='合写';x=2}
    else if(separate(i,j)&&cost===1+d[i-1][j-2]){op='拆写';y=2}
    else if(i&&cost===d[i-1][j]+1){op='漏写';y=0}
    else if(j&&cost===d[i][j-1]+1){op='多写';x=0}
    result.push({op,expected:a.slice(i-x,i).join(' '),heard:b.slice(j-y,j).join(' ')});
    i-=x;j-=y;
  }
  return result.reverse();
}
function diagnoseAttempt(t,obj){
  obj.id=crypto.randomUUID();
  obj.type=t.type;
  if(t.type!=='full'||obj.ok||!obj.input)return;
  const diff=wordDiff(obj.answer,obj.input);
  if(!diff)return;
  obj.errors=diff.filter(x=>x.op);
  if(!mat(obj.mid).src)return;
  const weak=obj.errors.find(x=>x.op==='合写'||(x.op==='漏写'&&/^(a|an|the|to|of|for|at|and|or|have|has|is|are|was|were|can|do|it|in|on)$/.test(x.expected)));
  if(weak && diff.some(x=>!x.op))obj.suggested='连读或弱读';
}
function diagnosisPanel(t,e){
  if(e.ok||!mat(e.mid).src||!['full','choice','gap'].includes(t.type))return '';
  const diff=e.errors?.length?wordDiff(e.answer,e.input):null;
  const markup=diff?diff.map(x=>x.op?
    '<span class="wordEdit"><strong>'+esc(x.expected||'＋')+'</strong><small>'+x.op+(x.heard?' · '+esc(x.heard):'')+'</small></span>':
    '<span>'+esc(x.expected)+'</span>').join(' '):'';
  const suggestion=e.suggested&&!e.reason?btn('acceptReason','确认「'+esc(e.suggested)+'」','soft'):'';
  return `<section class="diagnostic note">
    ${markup?'<b>听写对照</b><div class="wordDiff">'+markup+'</div><small>上方为原词，下方标注差异和你的写法。</small>':''}
    <div class="between wrapline"><b>为什么没听清？</b><select aria-label="确认错因" id="diagnosisReason">${options([['','暂不判断'],...reasons],e.reason||'')}</select></div>
    ${suggestion?'<div class="row wrapline"><small>可能有弱读或词界连在一起，建议重听确认。</small>'+suggestion+'</div>':''}
    ${e.reason?'<small>已记录 · '+esc(e.reason)+'</small>':''}</section>`;
}
function confirmReason(value){
  const e=quiz?.last;
  if(!e||!e.id||e.ok||(value&&!reasons.includes(value)))return;
  const attempt=S.events.find(x=>x.id===e.id);
  if(!attempt)return;
  attempt.reason=e.reason=value;
  const m=S.marks[e.r]||{};
  if(!('priorMark' in e))e.priorMark=S.marks[e.r]?{...m}:null;
  if(value){
    S.marks[e.r]={...m,diagnosed:true,reason:value,diagnosisId:e.id};
  }else if(m.diagnosisId===e.id){
    if(e.priorMark)S.marks[e.r]=e.priorMark;
    else delete S.marks[e.r];
  }
  save();question();
}
actions.acceptReason=()=>confirmReason(quiz.last.suggested);
document.addEventListener('change',e=>{if(e.target.id==='diagnosisReason')confirmReason(e.target.value)});
function trainRefs(rs,reason){
  const sets=new Map(), selected=[];
  const practiced=new Map();
  for(const e of S.events)if(e.t==='attempt'&&e.kind?.startsWith('盲区'))practiced.set(e.r,e.at);
  rs=[...rs].sort((a,b)=>(practiced.get(a)||0)-(practiced.get(b)||0));
  for(const r of new Set(rs)){
    const id=split(r)[0];
    if(!mat(id)?.src)continue;
    if(!sets.has(id))sets.set(id,[]);
    sets.get(id).push(r);
  }
  while(sets.size&&selected.length<5){
    for(const [id,rows] of sets){
      selected.push(rows.shift());
      if(!rows.length)sets.delete(id);
      if(selected.length===5)break;
    }
  }
  if(!selected.length)return toast('暂无可用原声');
  startQuiz(selected,['熟词生义','句子结构','单词不认识'].includes(reason)?'盲区理解':'盲区听写');
}
let practiceGroups=[], repeatedWords=[];
actions.trainWord=i=>trainRefs([...repeatedWords[i][1]]);
function blindGroups(rs){
  const groups=new Map();
  for(const r of rs){
    const reason=S.marks[r]?.reason||'未分类';
    if(!groups.has(reason))groups.set(reason,[]);
    groups.get(reason).push(r);
  }
  practiceGroups=[...groups].sort((a,b)=>b[1].length-a[1].length);
  const refs=new Set(rs), mistakes=new Map();
  for(const e of S.events){
    if(!refs.has(e.r)||e.retry||!e.errors)continue;
    for(const {expected} of e.errors){
      if(!expected)continue;
      if(!mistakes.has(expected))mistakes.set(expected,new Set());
      mistakes.get(expected).add(e.r);
    }
  }
  repeatedWords=[...mistakes].filter(([,rows])=>rows.size>1).sort((a,b)=>b[1].size-a[1].size).slice(0,8);
  const wordButtons=repeatedWords.map(([word,rows],i)=>btn('trainWord:'+i,esc(word)+' · '+rows.size+' 句','soft')).join('');
  const intro=wordButtons?'<section class="panel spaced"><h3>多句听写中反复出错</h3><div class="row wrapline">'+wordButtons+'</div><small>选择词语，回听不同原句并听写。</small></section>':'';
  return intro+practiceGroups.map(([reason,rows],i)=>{
    const count=new Set(rows.map(r=>split(r)[0])).size;
    return `<section class="panel spaced"><div class="between wrapline"><div><b>${esc(reason)}</b> · ${rows.length} 句 · ${count} 份素材</div>
      ${rows.some(r=>mat(split(r)[0]).src)?btn('trainGroup:'+i,rows.length>=5?'专项训练 · 5 句':'开始练习','soft','head'):''}</div>
      <details><summary>查看原句和出处</summary>${rows.map(snippet).join('')}</details></section>`;
  }).join('');
}
actions.trainGroup=i=>trainRefs(practiceGroups[i][1],practiceGroups[i][0]);
actions.blindLibrary=()=>{category='听力盲区';searching='';go('knowledge')};
function diagnosisReport(es){
  const fresh=[],words=new Map();
  let failures=0,confirmed=0;
  for(const e of es){
    if(!e.r||e.t!=='attempt'||e.retry||!mat(e.mid)?.src)continue;
    if(e.fresh&&e.type==='choice')fresh.push(e);
    if(!e.ok&&e.type){
      failures++;if(e.reason)confirmed++;
      for(const w of new Set((e.errors||[]).flatMap(x=>x.expected.split(' ')).filter(Boolean)))words.set(w,(words.get(w)||0)+1);
    }
  }
  const hits=fresh.filter(e=>e.ok&&!e.hint).length;
  const frequent=[...words].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const cohorts=new Map(), checks=[], checked=new Set();
  const inRange=new Set(es);
  for(const e of S.events){
    if(e.t!=='attempt'||!e.card||e.retry||e.skill==='speak')continue;
    const start=cohorts.get(e.card);
    if(!start){if(e.ok&&!e.hint)cohorts.set(e.card,e);continue}
    const days=(Date.parse(e.date)-Date.parse(start.date))/86400000;
    if(days>=30&&!checked.has(e.card)){
      checked.add(e.card);if(days<=37)checks.push(e);
    }
  }
  const sample=checks.filter(e=>inRange.has(e));
  const seconds=sum(es.filter(e=>e.t==='heard').map(e=>e.seconds));
  return `<section class="panel spaced"><div class="between wrapline"><h2>听力诊断</h2>${btn('blindLibrary','按错因练习','soft','head')}</div>
    <div class="row wrapline diagnosticStats"><b>新句独立答对　${percent(hits,fresh.length)} <small>${hits} / ${fresh.length} 题</small></b>
    <b>已确认错因　${confirmed} / ${failures} 题</b><b>原声实听　${Math.floor(seconds/60)} 分 ${Math.floor(seconds%60)} 秒</b></div>
    <p>30 天复测独立答对　${percent(sample.filter(e=>e.ok&&!e.hint).length,sample.length)} · ${sample.length} 张卡片</p><small>复测取首次独立答对后第 30～37 天内的首次作答。新句和实听从本版开始统计。新句仅计首次接触时的听力理解题，使用提示不算独立答对。实听时长包含重听，不含暂停和个人录音。</small>
    ${frequent.length?'<p>反复写漏或写错的词　'+frequent.map(([w,n])=>esc(w)+' × '+n).join('　')+'</p>':''}</section>`;
}
// Track advancing media time rather than time spent on the page.
function measureOriginal(player,r){
  let previous=0,seconds=0;
  const sample=()=>{
    const delta=player.currentTime-previous;
    if(delta>0&&!player.seeking)seconds+=delta/player.playbackRate;
    previous=player.currentTime;
  };
  function flush(next){
    sample();
    if(seconds>0.02)event('heard',{r,mid:split(r)[0],seconds:Math.round(seconds*1000)/1000});
    seconds=0;
    if(next)r=next;
  }
  player.addEventListener('seeking',()=>{previous=player.currentTime});
  player.addEventListener('seeked',()=>{previous=player.currentTime});
  player.addEventListener('timeupdate',sample);
  player.addEventListener('pause',()=>flush());
  player.flushListening=flush;
}
