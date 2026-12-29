'use strict';
let paused = false,
  audio = new Audio(),
  rate = 1,
  repeat = 1,
  autoNext = false,
  gap = 0.65,
  runId = 0,
  recording = null,
  ab = null,
  modeRec = '逐句跟读';
const reasons = [
  '单词不认识',
  '认识但听不出',
  '连读或弱读',
  '语速太快',
  '熟词生义',
  '句子结构',
  '背景音干扰',
  '字幕可能有误',
  '自评与答题不符',
];
const labels = ['未判断', '听懂了', '大概懂', '没听懂', '值得学', '跳过'];
const skillNames = { listen: '原声听辨', read: '阅读理解', spell: '英文拼写', speak: '主动表达' };
const source = (r) => mediaURL(mat(split(r)[0]).src);
const currentRef = () => (page === 'quiz' ? quiz.list[quiz.n].r : ref());
// Keep the original text nodes intact for phrase selection and saved marks.
let guide;
function clearGuide() {
  guide?.layer.remove();
  guide = null;
}
function followSpeech(t) {
  const el = $('#sentence');
  if (!el) return clearGuide();
  if (guide?.el !== el) {
    clearGuide();
    const l = from(currentRef());
    const words = [...l.en.matchAll(/\S+/g)];
    if (!words.length) return;
    const [mid, index] = split(currentRef());
    const seed = null;
    const times = seed?.[0] === l.en ? seed[1] : l.times || [];
    const cues = [];
    for (let i = 0; i < words.length; i++) {
      const ms = times[i];
      if (i && times.length && (ms == null || ms < l.a*1000 || ms >= l.b*1000)) continue;
      if (!times.length && i % 3) continue;
      const at = i === 0 ? l.a : times.length ? ms/1000 : l.a + (l.b-l.a)*i/words.length;
      if (cues.length && at - cues[cues.length-1].at < 0.13) continue;
      cues.push({ at, start: words[i].index });
    }
    const layer = document.createElement('div');
    layer.className = 'speechGuide';
    layer.setAttribute('aria-hidden', 'true');
    el.after(layer);
    guide = {el, layer, cues};
  }
  const {layer, cues} = guide;
  let i = 0;
  while (i+1 < cues.length && t >= cues[i+1].at) i++;
  if (guide.index === i && guide.width === el.offsetWidth) return;
  guide.index = i;
  guide.width = el.offsetWidth;
  const start = cues[i].start;
  const end = el.textContent.slice(0,cues[i+1]?.start ?? el.textContent.length).trimEnd().length;
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let offset = 0, node;
  while ((node = walker.nextNode())) {
    const limit = offset + node.length;
    if (start >= offset && start < limit) range.setStart(node, start-offset);
    if (end <= limit) {
      range.setEnd(node,end-offset);
      break;
    }
    offset = limit;
  }
  layer.replaceChildren();
  const base = layer.getBoundingClientRect();
  for (const rect of range.getClientRects()) {
    const bar = document.createElement('i');
    bar.style.cssText = `left:${rect.left-base.left}px;top:${rect.bottom-base.top+1}px;width:${rect.width}px`;
    layer.append(bar);
  }
}
window.addEventListener('resize', () => {
  if (guide) {
    guide.index = -1;
    followSpeech(audio.currentTime);
  }
});
function stop() {
  runId++;
  if(audio.demo) speechSynthesis.cancel();
  clearGuide();
  audio.pause();
  playing = false;
  paused = false;
  $$('.playerPlay').forEach((b) => (b.innerHTML = icon('play', 22, true)));
}
function play(r = currentRef(), speed = rate, range = null, file = '', after = null, loops = repeat) {
  stop();
  const l = from(r),
    src = file ? mediaURL(file) : source(r);
  if (src === '') return toast('此素材没有原声，可使用阅读、造句与回忆练习。');
  const id = runId;
  const fullLine = page === 'study' && !file && !range && !after && !ab && !recording && r === ref();
  let [a, b] = range || (!file && r === ref() && page === 'study' && ab) ||
    [file ? 0 : l.a, file ? Infinity : l.b];
  if(src==='speech') return speakDemo(r,speed,after,loops,fullLine,id);
  audio = new Audio(src);
  audio.fullLine = fullLine;
  let n = 0;
  playing = true;
  $$('.playerPlay').forEach((b) => (b.innerHTML = icon('pause', 22, true)));
  function cycle() {
    if (id !== runId) return;
    let ending = false;
    if (!n) audio.playbackRate = speed;
    audio.currentTime = a;
    const end = () => {
      if (ending || id !== runId) return;
      ending = true;
      audio.pause();
      if (++n < loops && !(fullLine && autoNext)) setTimeout(cycle, gap * 1000);
      else {
        stop();
        if (fullLine && autoNext) setContinuous(false);
        after?.();
      }
    };
    const tick = () => {
      if (ending || id !== runId) return;
      if (paused) return setTimeout(tick, 100);
      const t = audio.currentTime;
      if (fullLine && autoNext) {
        const next = flow ? flow.list[flow.pos + 1] : idx + 1;
        const target = next == null ? null : line(next);
        // Consecutive captions share the original timeline, including overlaps.
        const adjacent = next === idx + 1 && target && target.a >= a;
        if (target && t >= (adjacent ? target.a : b)) {
          if (modal.open || document.activeElement.matches('input, textarea') || recording) {
            setContinuous(false);
          } else {
            idx = next;
            if (flow) flow.pos++;
            a = target.a;
            b = target.b;
            if (!adjacent) audio.currentTime = a;
            if (flow?.stage === 'blind') view = 'blind';
            modeRec = '逐句跟读';
            remember();
            study();
            return setTimeout(tick, 23);
          }
        }
      }
      if (!file && (page === 'study' || page === 'quiz')) followSpeech(t);
      if ($('#wave')) {
        const count = (100 * (t - a)) / (b - a);
        $('#wave')
          .querySelectorAll('i')
          .forEach((el, i) => el.classList.toggle('heard', i < count));
      }
      if ($('#pos')) $('#pos').textContent = stamp(t);
      const following = fullLine && autoNext && (!flow || flow.list[flow.pos + 1] === idx + 1)
        ? line(idx + 1) : null;
      if (t >= b - 0.02 && !(following && following.a >= a)) end();
      else setTimeout(tick, 23);
    };
    audio.onended = end;
    // Starting the position monitor before playback also covers pauses during buffering.
    const begin = () =>
      audio.play().catch((e) => {
        if (id !== runId || e.name === 'AbortError') return;
        stop();
        toast('播放失败，请检查原声文件或再次点击播放。');
      });
    audio.resumeSegment = begin;
    begin();
    tick();
  }
  cycle();
}
function keyOf(l) {
  if (l.key && l.en.toLowerCase().includes(l.key.toLowerCase())) return l.key;
  const words = l.en.match(/[A-Za-z]+(?:['’][a-z]+)?|\d+/g) || [l.en];
  return words.filter((w) => !S.known.includes(norm(w))).sort((a, b) => b.length - a.length)[0] || words[0];
}
function masked(l, k = keyOf(l)) {
  const pos = l.en.toLowerCase().indexOf(k.toLowerCase());
  return pos < 0
    ? '______'
    : esc(l.en.slice(0, pos)) + '<mark>______</mark>' + esc(l.en.slice(pos + k.length));
}
function picks(n = 5, m = mat()) {
  const marked = (i) => S.marks[ref(i, m.id)],
    score = (l, i) =>
      (marked(i) ? [0, -45, 24, 40, 12, -99][marked(i).v] : 30) +
      (l.focus ? 65 : l.key ? 12 : 0) +
      (l.en.split(' ').length >= 6 ? 5 : 0) -
      (S.known.includes(norm(keyOf(l))) ? 20 : 0);
  const arr = m.lines
    .map((l, i) => ({ i, w: score(l, i) }))
    .filter((x) => marked(x.i)?.v !== 5)
    .sort((a, b) => b.w - a.w);
  if (
    n <= 5 && coverFile(m) &&
    m.lines.filter((l) => l.focus).length === 5 &&
    !m.lines.some((l, i) => marked(i))
  ) {
    const a = arr
      .filter((x) => m.lines[x.i].focus)
      .map((x) => x.i)
      .sort((a, b) => a - b);
    return n === 3 ? [a[0], a[2], a[4]] : a.slice(0, n);
  }
  return (arr.length ? arr : m.lines.map((l, i) => ({ i }))).slice(0, n).map((x) => x.i);
}
function remember() {
  if (S.pending?.mid === S.current) delete S.pending;
  S.progress[S.current] = { idx, flow: flow ? structuredClone(flow) : null, view };
  save();
}
function openLine(i, v = 'blind', f = null, autoplay = false) {
  if (recording) return toast('请先结束录音');
  if (!autoplay || v === 'blank') autoNext = false;
  modeRec = '逐句跟读';
  close();
  stop();
  ab = null;
  page = 'study';
  idx = +i;
  flow = f;
  view = v === 'blank' ? 'blank' : 'blind';
  remember();
  render();
  if (autoplay && mat().src) play();
}
function setSource(id) {
  S.current = id;
  save();
}
actions.comprehension = () => {
  const m = mat();
  const max = picks(m.lines.length).length;
  const presets = [3, 5].filter(n => n <= max);
  dialog(m.src ? '听力理解' : '阅读理解', `
    <p>先答题，再逐句核对。错题重试不计入所选题数。</p>
    <div class="row wrapline">${presets.map(n => btn('mode:' + (n === 3 ? 'quick' : 'standard'), n + ' 题', 'soft')).join('')}</div>
    <form id="countForm" class="bottom">
      <label for="questionCount">自定义题数（1–${max}）</label>
      <div class="row"><input id="questionCount" type="number" inputmode="numeric" required min="1" max="${max}" step="1" value="${Math.min(5,max)}">
      <button type="submit" class="primary">开始练习</button></div>
    </form>`);
  $('#countForm').onsubmit = e => {
    e.preventDefault();
    mode('custom', $('#questionCount').valueAsNumber);
  };
};
function mode(a, count) {
  const list = picks(a === 'custom' ? count : a === 'quick' ? 3 : 5);
  if (['deep', 'free'].includes(a))
    return openLine(S.progress[S.current]?.idx || 0);
  startQuiz(
    list.map((i) => ref(i)),
    mat().src ? '听力理解' : '阅读理解',
    { list, pos: 0, stage: 'preview', mode: a, answers: {} },
  );
}
function move(d, auto = true) {
  if (flow) {
    let p = flow.pos + d;
    if (p < 0) return;
    if (p >= flow.list.length) return endBatch();
    return openLine(flow.list[p], 'blind', { ...flow, pos: p }, auto);
  }
  let v = idx + d;
  if (v < 0 || v >= mat().lines.length) return toast('已到达素材边界');
  openLine(v, view, null, auto);
}
function mark(v) {
  if (recording) return toast('请先结束录音');
  const r = ref(),
    m = S.marks[r] || {},
    a = +v;
  S.marks[r] = { ...m, v: a, first: m.first || a, reason: [2, 3].includes(a) ? m.reason : '' };
  if ([2, 3, 4].includes(a)) addCard(r, null, null, a === 4 ? '表达' : '听力盲区', false);
  if (flow) flow.answers[idx] = a;
  event('mark', { r, v: a, assisted: view !== 'blind' });
  if (flow?.stage === 'blind') move(1);
  else {
    remember();
    study();
    toast('已标记 · ' + labels[a]);
  }
}
function endBatch() {
  stop();
  if (flow.stage === 'blind') {
    if (flow.pretested) {
      quiz = { title: '诊断结果', results: flow.results, origin: flow };
      delete S.progress[S.current];
      save();
      page = 'summary';
      render();
      window.scrollTo(0, 0);
      return;
    }
    const rs = flow.list.filter((i) => flow.answers[i] && flow.answers[i] !== 5).map((i) => ref(i));
    if (rs.length) return startQuiz(rs, '诊断核对', flow);
    toast('本组已跳过');
    delete S.progress[S.current];
    save();
    go('home');
  } else
    startQuiz(
      flow.list.map((i) => ref(i)),
      '当堂小测',
    );
}
const waveCache = new Map();
function waveform(l) {
  const src = mat(split(currentRef())[0]).src,
    token = src + '-' + l.a + '-' + l.b;
  const bars = (values) => values.map((v) => '<i style="height:' + v + '%"></i>').join('');
  if (!waveCache.has(token))
    api('wave', { file: src, a: l.a, b: l.b })
      .then((values) => {
        waveCache.set(token, values);
        if ($('#wave')?.dataset.key === token) $('#wave').innerHTML = bars(values);
      })
      .catch(() => {});
  return (
    '<div id="wave" data-key="' +
    esc(token) +
    '" aria-hidden="true">' +
    bars(waveCache.get(token) || Array(100).fill(8)) +
    '</div>'
  );
}
function setContinuous(enabled) {
  autoNext = enabled;
  const button = $('[data-do="continuous"]');
  if (button) button.setAttribute('aria-pressed', String(enabled));
}
actions.continuous = () => {
  if (recording) return toast('请先结束录音');
  if (autoNext) {
    setContinuous(false);
    stop();
    return;
  }
  const restart = ab || repeat > 1 || !audio.fullLine;
  ab = null;
  repeat = 1;
  setContinuous(true);
  if (view === 'blank') view = 'blind';
  study();
  if (restart || (!playing && !paused)) play();
  else if (paused) actions.play();
};
function sentenceNav(back, bottom = false) {
  if (page !== 'study') return '';
  const last = flow && flow.pos === flow.list.length - 1;
  const finish = flow?.stage === 'blind' ? (flow.pretested ? '查看结果' : '核对理解') : '当堂小测';
  const label = back ? '上一句' : last ? finish : '下一句';
  const disabled = back ? !(flow ? flow.pos : idx) : !flow && idx === mat().lines.length - 1;
  const title = label + (back ? ' ←' : ' →');
  return btn(back ? 'prev' : 'next', icon(back ? 'left' : 'right', 20) + '<span>' + label + '</span>',
    bottom ? (back ? 'light' : 'primary') : 'sentenceNav', '', `aria-label="${label}" title="${title}" ${disabled ? 'disabled' : ''}`);
}

const discussions = new WeakMap();
function discussion(l = line()) {
  if (!discussions.has(l)) discussions.set(l, { turns: [], draft: '' });
  return discussions.get(l);
}
function askPanel() {
  const d = discussion();
  return `<div class="bottom" id="askPanel">
    <div id="dialogue" role="log">${d.turns.map(t =>
      '<p class="asked">'+esc(t.question)+'</p><p>'+esc(t.reply || '正在结合原句回答…')+'</p>').join('')}</div>
    <div class="row"><input id="askText" maxlength="500" autocomplete="off" aria-label="针对本句提问" placeholder="离线查词 · 输入本句关键词" value="${esc(d.draft)}">
    ${btn('sendAsk', '发送', 'primary', '', d.busy ? 'disabled' : '')}</div>
  </div>`;
}
function updateAsk(focus = false) {
  $('#askPanel').outerHTML = askPanel();
  const log = $('#dialogue');
  if (log) log.scrollTop = log.scrollHeight;
  if (focus) $('#askText')?.focus();
}
actions.sendAsk = async () => {
  const l = line(), d = discussion(l), question = d.draft.trim();
  if (d.busy || !question) return $('#askText').focus();
  const history = d.turns.filter(t => t.reply && !t.failed).slice(-3).map(t =>
    ({ question: t.question.slice(0,200), reply: t.reply.slice(0,400) }));
  const turn = { question };
  d.turns.push(turn);
  d.busy = true;
  d.draft = '';
  updateAsk(true);
  try {
    const data = { question, sentence: l.en.slice(0,1200), scene: l.scene, history };
    const result = await api('assist', { task: 'question', model: S.model, data });
    if (!result.reply) throw Error('没有收到回答，请重试。');
    turn.reply = result.reply;
  } catch (e) {
    turn.failed = true;
    turn.reply = e.message;
    if (!d.draft) d.draft = question;
  } finally {
    d.busy = false;
    if (page === 'study' && line() === l) {
      const log = $('#dialogue');
      log.lastElementChild.textContent = turn.reply;
      log.scrollTop = log.scrollHeight;
      $('#askPanel [data-do="sendAsk"]').disabled = false;
      if (!$('#askText').value) $('#askText').value = d.draft;
    }
  }
};
document.addEventListener('input', e => {
  if (e.target.id === 'askText') discussion().draft = e.target.value;
});
document.addEventListener('keydown', e => {
  if (e.target.id !== 'askText' || e.isComposing || e.repeat) return;
  if (e.key === 'Enter') actions.sendAsk();
  if (e.key === 'Escape') e.target.blur();
});

function player(r) {
  let l = from(r);
  if (!mat(split(r)[0]).src) return `<div class="note between">文本素材 · 阅读与回忆</div>`;
  return `<div class="audio"><div class="row">${btn('play', icon(playing ? 'pause' : 'play', 22, true), 'playerPlay primary', '', 'aria-label="播放或暂停"')}${waveform(l)}<span class="mono"><span id="pos">${stamp(l.a)}</span> / ${stamp(l.b)}</span></div><div class="row wrapline">
 ${btn('replay', '重播', 'mini', 'refresh')}${btn('slow', '慢听', 'mini', 'wave')}
 <label class="speedSlider"><input type="range" min="0.5" max="1.5" step="0.05" id="speed" aria-label="播放速度" value="${rate}"><output for="speed">${rate}×</output></label>
 <select id="loops" aria-label="播放次数">${options(
   [1, 2, 3, 4, 5].map((v) => [v, v === 1 ? '单次' : '循环 ' + v + ' 次']),
   repeat,
 )}</select>
 ${page === 'study' ? btn('continuous', '自动连播', 'mini continuous', 'play', 'aria-pressed="' + autoNext + '"') : ''}
 ${page === 'study' && source(r)!=='speech' ? btn('ab', ab ? '清除 A–B' : 'A–B', 'mini', 'repeat') : ''}</div></div>`;
}
let blankCount = 3;
function gaps(l) {
  const words = [...l.en.matchAll(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g)];
  const start = l.en.toLowerCase().indexOf(keyOf(l).toLowerCase());
  const score = (w) => (w.index >= start && w.index < start + keyOf(l).length ? 100 : 0) + w[0].length;
  return words
    .sort((a, b) => score(b) - score(a))
    .slice(0, blankCount)
    .sort((a, b) => a.index - b.index);
}
function cloze(l, interactive = false) {
  let pos = 0,
    html = '';
  const fields = gaps(l);
  fields.forEach((w, i) => {
    html +=
      esc(l.en.slice(pos, w.index)) +
      (interactive
        ? `<input class="slot" aria-label="第 ${i + 1} 空" autocomplete="off" autocapitalize="off" spellcheck="false" style="width:${Math.max(5, w[0].length + 2)}ch">`
        : '____');
    pos = w.index + w[0].length;
  });
  html += esc(l.en.slice(pos));
  if (!interactive) return html;
  if (!fields.length) return '这句没有可挖空的英文单词。';
  return `<div class="between wrapline"><label>挖空数量 <select id="gapCount">${options(
    [1, 2, 3, 4, 5].map((n) => [n, n + ' 个']),
    blankCount,
  )}</select></label><small>本句 ${fields.length} 空 · 空格换空 · 回车检查</small></div>
  <div class="en">${html}</div><div class="row wrapline">${btn('checkSlots', '检查答案', 'primary')}${btn('showSlots', '查看答案', 'light')}${btn('resetSlots', '重做', 'subtle')}</div><div id="slotResult" role="status"></div>`;
}
function gradeSlots(show = false) {
  const fields = gaps(line());
  let correct = 0;
  const results = $$('.slot').map((el, i) => {
    const word = fields[i][0],
      ok = norm(word) === norm(el.value);
    el.setAttribute('aria-invalid', String(!ok));
    if (ok) correct++;
    return i + 1 + ' ' + (ok ? '✓' : el.value.trim() ? '✗' : '未填') + (show ? ' ' + esc(word) : '');
  });
  $('#slotResult').innerHTML = `<b>答对 ${correct} / ${fields.length}</b>　${results.join('　')}`;
  if (!show) $('.slot[aria-invalid=true]')?.focus();
}
Object.assign(actions, {
  checkSlots: () => gradeSlots(),
  showSlots: () => gradeSlots(true),
  resetSlots: () => {
    study();
    $('.slot')?.focus();
  },
  listenBatch: () => {
    const f = quiz.origin;
    openLine(f.list[0], 'blind', { ...f, stage: 'blind', pretested: true, results: quiz.results }, true);
    window.scrollTo(0, 0);
  },
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'gapCount') {
    blankCount = +e.target.value;
    actions.resetSlots();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.matches('.slot')) {
    e.target.removeAttribute('aria-invalid');
    $('#slotResult').textContent = '';
  }
});
document.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.target.matches('.slot')) {
    if (e.key === 'Enter') gradeSlots();
    if (e.key === ' ') {
      e.preventDefault();
      const fields = $$('.slot');
      if (!e.repeat) fields[fields.indexOf(e.target) + 1]?.focus();
    }
  }
  if (e.target.id === 'lineNumber') {
    if (e.key === 'Escape') e.target.blur();
    if (e.key !== 'Enter') return;
    const n = Number(e.target.value), max = flow ? flow.list.length : mat().lines.length;
    if (!/^\d+$/.test(e.target.value) || n < 1 || n > max) {
      e.target.select();
      return toast('请输入 1 到 ' + max + ' 的整数');
    }
    const i = flow ? flow.list[n - 1] : n - 1;
    actions.jump(i);
  }
});
function readable(l) {
  let end = 0,
    html = '';
  for (const p of l.unheard || []) {
    if (p.start < end || l.en.slice(p.start, p.end) !== p.text) continue;
    html += esc(l.en.slice(end, p.start)) + `<mark data-phrase="${p.start}">${esc(p.text)}</mark>`;
    end = p.end;
  }
  return `<div class="lookupWrap"><div id="lookup" hidden></div><div class="en" id="sentence">${html + esc(l.en.slice(end))}</div></div>`;
}
let picked, selectionTimer;
const lookupCache = new Map();
function contextualMeaning(l, text, start) {
  const data = { sentence: l.en, selected: text, start };
  const key = JSON.stringify([S.model, data]);
  if (!lookupCache.has(key)) {
    if (lookupCache.size >= 300) lookupCache.delete(lookupCache.keys().next().value);
    const request = api('assist', { model: S.model, task: 'lookup', data })
      .then(result => result.meaning)
      .catch(err => { lookupCache.delete(key); throw err; });
    lookupCache.set(key, request);
  }
  return lookupCache.get(key);
}
function lookupPhrase(start, end) {
  const l = from(currentRef()),
    box = $('#lookup');
  if (!box) return;
  const text = l.en.slice(start, end);
  const saved = l.unheard?.find((p) => p.start === start && p.text === text);
  const p = (picked = {
    start,
    end,
    text,
    meaning:
      saved?.meaning ||
      (norm(text) === norm(l.key) && l.meaning) ||
      l.chunks?.find((c) => norm(c[0]) === norm(text))?.[3] ||
      '',
  });
  box.hidden = false;
  const r = currentRef();
  let card = S.cards.find(c => c.refs.includes(r) && norm(c.k) === norm(text));
  const favorite = () => btn('savePhrase', card ? '已收藏' : '收藏', 'soft', card ? 'check' : 'save', card ? 'disabled' : '');
  box.innerHTML = `<div class="between"><div><b>${esc(text)}</b>　<span>${esc(p.meaning || '正在查词…')}</span></div>
    ${btn('dismissWord', '×', 'wordClose', '', 'aria-label="关闭"')}</div>
    <div class="row">${favorite()}${btn(saved ? 'unflag' : 'flag', saved ? '取消标记' : '没听懂', 'light', 'head')}</div>`;
  actions.savePhrase = () => {
    if (card || !box.isConnected) return;
    card = addCard(r, text, p.meaning);
    box.querySelector('[data-do="savePhrase"]').outerHTML = favorite();
  };
  if (!p.meaning)
    contextualMeaning(l, text, start)
      .then(meaning => {
        p.meaning = meaning;
        if (picked === p) box.querySelector('span').textContent = p.meaning;
        if (card && !card.meaning) card.meaning = p.meaning;
        if (card || l.unheard?.includes(p)) save();
      })
      .catch(() => {
        if (picked === p) box.querySelector('span').textContent = '本地翻译不可用，仍可标记';
      });
}
document.addEventListener('selectionchange', () => {
  clearTimeout(selectionTimer);
  selectionTimer = setTimeout(() => {
    const el = $('#sentence'),
      s = getSelection();
    if (!el || !s.rangeCount || s.isCollapsed || !el.contains(s.anchorNode) || !el.contains(s.focusNode))
      return;
    const range = s.getRangeAt(0),
      before = range.cloneRange();
    before.selectNodeContents(el);
    before.setEnd(range.startContainer, range.startOffset);
    let a = before.toString().length,
      b = a + range.toString().length;
    const words = [...from(currentRef()).en.matchAll(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g)].filter(
      (w) => w.index < b && w.index + w[0].length > a,
    );
    if (words.length) {
      const last = words[words.length - 1];
      lookupPhrase(words[0].index, last.index + last[0].length);
    }
  }, 180);
});
document.addEventListener('click', (e) => {
  const mark = e.target.closest('#sentence mark');
  const row = e.target.closest('[data-caption]');
  if (row && !mark && !e.target.closest('#lookup') && getSelection().isCollapsed)
    return actions.reveal(row.dataset.caption);
  if (mark && getSelection().isCollapsed) {
    const p = from(currentRef()).unheard.find((x) => x.start === +mark.dataset.phrase);
    lookupPhrase(p.start, p.end);
  }
});
actions.dismissWord = () => {
  $('#lookup').hidden = true;
  getSelection().removeAllRanges();
};
actions.unflag = () => {
  from(currentRef()).unheard = from(currentRef()).unheard.filter((p) => p.start !== picked.start);
  save();
  refreshCaption();
};
actions.flag = () => {
  const l = from(currentRef());
  l.unheard = [
    ...(l.unheard || []).filter((p) => p.end <= picked.start || p.start >= picked.end),
    picked,
  ].sort((a, b) => a.start - b.start);
  save();
  refreshCaption();
  toast('已标记，点击高亮词可再次查看');
};

function captionMode() {
  return page === 'quiz' ? quiz.caption ?? 'blind' : view;
}
function refreshCaption() {
  if (page !== 'quiz') return study();
  $('.quiz .caption').outerHTML = captions(from(currentRef()));
  if (playing || paused) followSpeech(audio.currentTime);
}
function captions(l) {
  const view = captionMode();
  if (view === 'blank')
    return `<div class="caption">${cloze(l, true)}${btn('sub:blind', '返回原句', 'soft gapButton backSentence', 'left')}</div>`;
  const row = (lang, text, content) => {
    const clear = view === 'both' || view === lang;
    const label = lang === 'en' ? '英文原文' : '中文释义';
    return `<div data-caption="${lang}" class="captionLine ${clear ? '' : 'obscured'}" role="button" tabindex="0" aria-label="${clear ? '隐藏' : '显示'}${label}">${clear ? content : `<div class="${lang}" aria-hidden="true">${esc(text)}</div><span class="captionLabel">${label}</span>`}</div>`;
  };
  const zh = l.zh || '暂无翻译，可通过解析或编辑补充';
  return `<div class="caption">
    ${row('en', l.en, readable(l))}
    ${row('zh', zh, '<div class="zh">' + esc(zh) + '</div>')}
    ${page === 'quiz'
      ? '<small>点击单行显示或隐藏 · 划选英文查词或标记没听懂' + (quiz.last ? '' : quiz.usedCaption ? ' · 已使用字幕提示' : ' · 答题前看字幕计为提示') + '</small>'
      : `    <div class="between wrapline"><small>点击单行显示或隐藏 · 划选英文查词</small>${btn('sub:blank', '关键词挖空', 'soft gapButton', 'edit')}</div>`}
  </div>`;
}
document.addEventListener('keydown', (e) => {
  if (e.target.dataset.caption && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) actions.reveal(e.target.dataset.caption);
  }
}, true);
document.addEventListener('input', e => {
  if (e.target.id !== 'speed') return;
  rate = e.target.valueAsNumber;
  audio.playbackRate = rate;
  e.target.nextElementSibling.value = rate + '×';
  if (rate < 1) trackHint(2);
});
function pickLine() {
  const number = $('#lineNumber');
  number.select();
  if ($('#lineGrid')) return;
  const list = flow ? flow.list : mat().lines.map((_, i) => i);
  number.setAttribute('aria-expanded', 'true');
  number.insertAdjacentHTML('afterend', `<span id="lineGrid" class="lineGrid">${list.map((i, j) => {
    const title = [mat().src ? stamp(line(i).a) : '', line(i).scene, labels[S.marks[ref(i)]?.v]].filter(Boolean).join(' · ');
    return btn('jump:' + i, j + 1, i === idx ? 'primary' : 'light', '',
      `title="${esc(title)}" aria-label="第 ${j+1} 句" aria-current="${i === idx}"`);
  }).join('')}</span>`);
  const grid = $('#lineGrid');
  const selected = grid.querySelector('[aria-current="true"]');
  if (selected) grid.scrollTop = selected.offsetTop - grid.clientHeight / 2 + selected.offsetHeight / 2;
}
function closePicker() {
  $('#lineGrid')?.remove();
  $('#lineNumber')?.setAttribute('aria-expanded','false');
}
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('.linePicker')) closePicker();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#lineGrid')) closePicker();
});
actions.launch = kind => {
  openLine(idx, kind === 'blank' ? 'blank' : 'blind');
  if (kind === 'ask') $('#askText').focus();
  if (kind === 'note') actions.note();
  if (kind === 'loop') actions.ab();
  if (kind === 'listen') actions.continuous();
  if (kind === 'detail') {
    actions.sub('both');
    $('.workspace .spaced')?.scrollIntoView({block:'center'});
  }
};
actions.express = mode => {
  actions.output();
  actions.format(mode);
};
function study() {
  const m = mat(),
    l = line(),
    r = ref(),
    mark = S.marks[r],
    blind = flow?.stage === 'blind';
  const status = flow ? (blind ? (m.src ? '盲听诊断' : '阅读诊断') : '重点精听') : '全文精听';
  main.innerHTML =
    title(status, esc(m.title), btn('modes', '切换模式', 'white', 'layers')) +
    `
 <div class="workspace"><div>
 <section class="panel">
 <div class="between wrapline"><b><span class="linePicker"><input id="lineNumber" aria-expanded="false" aria-controls="lineGrid" aria-label="点击选句，或输入序号回车跳转" title="点击选句，或输入序号回车跳转" inputmode="numeric" enterkeyhint="go" autocomplete="off" value="${flow ? flow.pos + 1 : idx + 1}"></span> / ${flow ? flow.list.length : m.lines.length}　${esc(l.scene || m.tag)}</b><div class="row">${mark ? tag(labels[mark.v]) : ''}${tool('edit', 'edit', '编辑字幕与时间')}${tool('collect', 'save', '收藏表达')}</div></div>
 <div class="sentencePlayer">${sentenceNav(true)}${player(r)}${sentenceNav(false)}</div>
 ${captions(l)}
 <div class="judge">${labels
   .slice(1)
   .map((t, i) =>
     btn(
       'mark:' + (i + 1),
       (i < 3 ? '<kbd>' + (i + 1) + '</kbd> ' : '') + t,
       'jud' + i + (mark?.v === i + 1 ? ' active' : ''),
       i === 3 ? 'star' : '',
     ),
   )
   .join('')}</div>
 ${!blind && [2, 3].includes(mark?.v) ? `<div class="note">为什么没听清？ <select id="reason">${options([['', '选择原因'], ...reasons], mark.reason)}</select></div>` : ''}
 <div class="between bottom lowerNav">${sentenceNav(true,true)}${sentenceNav(false,true)}</div>
 ${askPanel()}
 </section>
 ${view === 'blank' ? '' : view !== 'both' ? '<p class="muted center">空格 播放 / 暂停　 A 重播　 S 慢听　 E 英文　 C 中文　 ← → 切句</p>' : details(l, r)}
 ${view === 'blank' ? '' : recordingPanel(l, r)}
 <div class="row wrapline spaced">${btn('test','当堂小测','soft','bolt')}${flow ? btn('endBatch', blind ? '结束本组' : '进入当堂小测','light') : btn('output','场景表达','light','chat')}</div>
 </div></div>`;
  if (paused && audio.fullLine) followSpeech(audio.currentTime);
  const number = $('#lineNumber');
  number.onclick = pickLine;
  number.onfocus = () => number.select();
  number.parentElement.onfocusout = e => {
    if (!e.currentTarget.contains(e.relatedTarget)) closePicker();
  };
  number.onblur = () => { number.value = number.defaultValue; };
  if (view === 'blank') $('.slot')?.focus({ preventScroll: true });
}
function details(l, r) {
  return `<section class="panel spaced"><div class="between"><h2>按需解析</h2><div class="row">${l.uncertain ? tag('转写待核对', 'orange') : ''}</div></div>
 ${l.chunks ? `<details><summary>意群拆解 · 分段听</summary>${l.chunks.map(([s, a, b, z], i) => btn('chunk:' + i, '<div>' + esc(s) + '<small>' + esc(z) + '</small></div>', 'route', 'play')).join('')}</details>` : ''}
 <details open><summary>实用表达</summary><div class="between wrapline"><b class="word">${esc(keyOf(l))}</b>${esc(l.meaning || '候选词 · 可编辑释义')}${btn('collect', '收入知识库', 'light', 'plus')}</div><p>${esc(l.usage)}</p></details>
 ${l.listen ? '<details><summary>听力难点</summary><p>' + esc(l.listen) + '</p></details>' : ''}
 ${l.example ? '<details><summary>换个场景</summary><p>' + esc(l.task) + '</p>' + esc(l.example) + '</details>' : ''}
 <div class="row wrapline bottom">${btn('output', '场景表达', 'primary', 'chat')}${btn('vocab', '确认生词', 'light', 'book')}${btn('note', '个人笔记', 'light', 'edit')}${btn('single', '听写', 'light', 'head')}</div>${S.notes[r] ? '<p>' + esc(S.notes[r]) + '</p>' : ''}</section>`;
}
function recordingPanel(l, r) {
  const rec = S.records[r] || [];
  return mat().src
     ? `<section class="panel spaced" id="rec"><div class="between"><h2>跟读对比</h2><select id="recType">${options(['逐句跟读', '意群跟读', '影子跟读'], modeRec)}</select></div><p>先听，再按 R 录音。影子跟读会同步播放原声，建议戴耳机。</p><div class="row wrapline">${btn('replay', '播放原声', 'light', 'play')}${btn('record', recording ? '结束录音' : '开始录音', 'primary', 'mic', 'id="recordBtn"')}</div>
 ${rec.map((a, i) => `<div class="note"><div class="between"><b>${i ? '最近一次' : '首次录音'} · ${a.seconds}s</b><div class="row">${btn('compare:' + i, '对比', 'light')}${tool('delRec:' + i, 'trash', '删除录音')}</div></div><audio controls src="${esc(mediaURL(a.file))}"></audio>${a.text ? '<p>识别结果　' + esc(a.text) + '</p><p>可能漏读　' + esc(missing(a.target || l.en, a.text)) + '</p>' : ''}</div>`).join('')}</section>`
     : '';
}
function missing(expected, said) {
  let w = norm(said).split(' ');
  return (
    norm(expected)
      .split(' ')
      .filter((x) => {
        let i = w.indexOf(x);
        if (i < 0) return true;
        w.splice(i, 1);
        return false;
      })
      .join(' · ') || '未发现明显漏词，识别结果仅供参考。'
  );
}
let chunkRange = null;
async function record() {
  if (recording) return finishRecording();
  const r = ref(),
    c = modeRec === '意群跟读' ? chunkRange : null;
  if (modeRec === '意群跟读' && c?.r !== r) return toast('请先点击要练的意群。');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (r !== ref() || page !== 'study') {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    let recorder = new MediaRecorder(stream),
      chunks = [],
      start = Date.now();
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const seconds = Math.round((Date.now() - start) / 100) / 10;
      try {
        const f = await api('record', new Blob(chunks, { type: recorder.mimeType }), true);
        const a = (S.records[r] ??= []),
          old = a.length === 2 ? a.pop() : null;
        a.push({ ...f, seconds, target: c?.text || line(split(r)[1], split(r)[0]).en, range: c?.range });
        event('record', { r });
        await saveQ;
        if (old && !saveErr) await api('remove', old);
        if (page === 'study' && ref() === r) study();
        toast('录音已保存至本机');
      } catch (e) {
        toast(e.message);
      }
    };
    stop();
    recorder.start();
    recording = recorder;
    if (modeRec === '影子跟读') play(r, rate, null, '', null, 1);
    $('#recordBtn').textContent = '结束录音';
    setTimeout(() => {
      if (recording === recorder) finishRecording();
    }, 120000);
  } catch (e) {
    toast('录音不可用，请检查浏览器麦克风权限。');
  }
}
function finishRecording() {
  if (!recording) return;
  stop();
  recording.stop();
  recording = null;
  if ($('#recordBtn')) $('#recordBtn').textContent = '保存中…';
}
function edit() {
  let l = line();
  dialog(
    '编辑字幕与时间',
    `<label>英文<textarea id="en">${esc(l.en)}</textarea></label><label>中文<textarea id="zh">${esc(l.zh)}</textarea></label><div class="cols"><label>开始秒数<input type="number" step=".01" id="a" value="${l.a}"></label><label>结束秒数<input type="number" step=".01" id="b" value="${l.b}"></label></div><label>目标表达<input id="phrase" value="${esc(l.key)}"></label><label>语境含义<input id="meaning" value="${esc(l.meaning)}"></label><p>改写英文或时间后会清除旧意群。改写英文后需重新生成句子解析。已收藏的卡片保留原记录。</p>${btn('applyEdit', '保存修改', 'primary full')}`,
  );
}
function applyEdit() {
  let en = $('#en').value.trim(),
    zh = $('#zh').value.trim(),
    key = $('#phrase').value.trim(),
    meaning = $('#meaning').value.trim(),
    a = +$('#a').value,
    b = +$('#b').value,
    l = line();
  if (
    !en ||
    !en.toLowerCase().includes(key.toLowerCase()) ||
    a < 0 ||
    b < a ||
    (mat().src && (b <= a || b > mat().duration + 0.2))
  )
    return toast('请检查时间范围，目标表达须来自原句。');
  if (l.a !== a || l.b !== b || l.en !== en) { delete l.chunks; delete l.times; }
  if (l.en !== en) for (const k of ['q', 'choices', 'task', 'example', 'listen', 'usage']) delete l[k];
  Object.assign(l, { en, zh, key, meaning, a, b, uncertain: false });
  close();
  save();
  study();
}
function abEdit() {
  if (ab) {
    ab = null;
    return study();
  }
  dialog(
    '区间复读',
    `<p>输入相对原素材的起止秒数。</p><div class="cols"><input id="aa" type="number" step=".1" value="${line().a}"><input id="bb" type="number" step=".1" value="${line().b}"></div>${btn('applyAB', '循环播放', 'primary full')}`,
  );
}
function weakRefs() {
  return Object.entries(S.marks)
    .filter(([r, x]) => [2, 3].includes(x.v))
    .map(([r]) => r);
}
function focusRefs(rs) {
  if (!rs.length) rs = picks(3).map((i) => ref(i));
  let id = split(rs[0])[0];
  setSource(id);
  let list = rs
    .filter((r) => split(r)[0] === id)
    .map((r) => split(r)[1])
    .slice(0, 5);
  openLine(list[0], 'blind', { stage: 'focus', list, answers: {}, pos: 0 }, true);
}
function targets() {
  return picks(5).map((i) => ref(i));
}
Object.assign(actions, {
  mode,
  mark,
  endBatch,
  edit,
  applyEdit,
  record,
  ab: abEdit,
  resume: () => {
    if (S.pending?.mid === S.current) {
      quiz = structuredClone(S.pending.quiz);
      quiz.began = Date.now();
      S.pending.quiz = quiz;
      page = 'quiz';
      render();
      if (!quiz.last) autoPlayQuestion();
      return;
    }
    const p = S.progress[S.current];
    openLine(p.idx, p.view, p.flow, true);
  },
  focus: () => focusRefs(weakRefs()),
  weak: () =>
    startQuiz(
      weakRefs()
        .filter((r) => S.marks[r].reason === commonReason())
        .slice(0, 5),
      '专项训练',
    ),
  practice: () => {
    openLine(picks(1)[0]);
    if (mat().src) $('#rec')?.scrollIntoView({ behavior: 'smooth' });
    else actions.output();
  },
  test: () => startQuiz(targets(), '当堂小测'),
  single: () => startQuiz([ref()], '整句听写'),
  play: () => {
    if (playing) {
      audio.pause();
      paused = true;
      playing = false;
      $$('.playerPlay').forEach((b) => (b.innerHTML = icon('play', 22, true)));
    } else if (paused) {
      paused = false;
      playing = true;
      audio.resumeSegment();
      $$('.playerPlay').forEach((b) => (b.innerHTML = icon('pause', 22, true)));
    } else {
      trackHint(1);
      play();
    }
  },
  replay: () => {
    trackHint(1);
    play();
  },
  slow: () => {
    trackHint(2);
    play(currentRef(), 0.75);
  },
  prev: () => move(-1),
  next: () => move(1),
  reveal: (lang) => {
    const view = captionMode();
    if (view === 'blank') return;
    const other = lang === 'en' ? 'zh' : 'en';
    const focused = document.activeElement?.dataset.caption;
    const next = view === 'both' ? other : view === lang ? 'blind' : view === other ? 'both' : lang;
    if (page === 'quiz') {
      quiz.caption = next;
      if (!quiz.last) quiz.usedCaption = true;
      save();
      refreshCaption();
    } else actions.sub(next);
    if (focused) $('[data-caption="' + lang + '"]').focus({ preventScroll: true });
  },
  sub: (v) => {
    if (v === 'blank') autoNext = false;
    view = v;
    remember();
    study();
  },
  jump: (i) => openLine(+i, view, flow ? { ...flow, pos: flow.list.indexOf(+i) } : null, true),
  applyAB: () => {
    let a = +$('#aa').value,
      b = +$('#bb').value;
    if (a < 0 || b <= a || b > mat().duration) return toast('请输入有效区间');
    ab = [a, b];
    autoNext = false;
    repeat = Math.max(2, repeat);
    close();
    study();
    play();
  },
  chunk: (i) => {
    const [text, a, b] = line().chunks[i];
    modeRec = '意群跟读';
    if ($('#recType')) $('#recType').value = modeRec;
    chunkRange = { r: ref(), text, range: [a, b] };
    play(ref(), rate, [a, b]);
  },
  compare: (i) => {
    const r = ref(),
      a = S.records[r][i];
    play(r, 1, a.range, '', () => play(r, 1, null, a.file, null, 1), 1);
  },
  check: async (i) => {
    const a = S.records[ref()][i];
    toast('本地识别录音中…');
    a.text =
      (await api('check', await (await fetch(mediaURL(a.file))).blob(), true)).text || '未识别出声音';
    save();
    if (page === 'study') study();
  },
  delRec: async (i) => {
    if (!confirm('确定删除这次录音？')) return;
    let [x] = S.records[ref()].splice(i, 1);
    await save();
    if (!saveErr) await api('remove', x);
    study();
  },
  explain: async () => {
    let l = line();
    toast('正在用本机模型解析…');
    const res = await api('assist', { task: 'explain', data: l.en, model: S.model });
    if (!l.en.toLowerCase().includes((res.key || '').toLowerCase())) {
      delete res.key;
      delete res.meaning;
    }
    Object.assign(l, res);
    save();
    if (page === 'study' && line() === l) study();
    toast('解析已保存');
  },
  note: () =>
    dialog(
      '个人笔记',
      '<p>' +
        esc(line().en) +
        '</p><textarea id="note">' +
        esc(S.notes[ref()]) +
        '</textarea>' +
        btn('saveNote', '保存笔记', 'primary full'),
    ),
  saveNote: () => {
    S.notes[ref()] = $('#note').value.trim();
    save();
    close();
    study();
  },
});
document.addEventListener('change', (e) => {
  let v = e.target.value;
  switch (e.target.id) {
    case 'loops':
      if (autoNext) {
        setContinuous(false);
        stop();
      }
      repeat = +v;
      e.target.blur();
      break;
    case 'reason':
      S.marks[ref()].reason = v;
      save();
      toast('已记录');
      break;
    case 'recType':
      modeRec = v;
      break;
  }
});
keys.study = {
  ' ': actions.play,
  a: actions.replay,
  s: actions.slow,
  d: actions.next,
  arrowright: actions.next,
  arrowleft: actions.prev,
  r: record,
  e: () => actions.reveal('en'),
  c: () => actions.reveal('zh'),
  b: () => actions.collect(),
  1: () => mark(1),
  2: () => mark(2),
  3: () => mark(3),
};
function matching(r, k, meaning) {
  return S.cards.find(
    (c) =>
      norm(c.k) === norm(k) &&
      (!meaning ||
        !c.meaning ||
        norm(c.meaning) === norm(meaning) ||
        (c.refs.includes(r) && c.meaning === meaning)),
  );
}
function addCard(r, k, meaning, type = '表达', notify = true) {
  const l = from(r);
  k = k || keyOf(l);
  meaning = meaning ?? (norm(k) === norm(l.key) ? l.meaning : '');
  let c = matching(r, k, meaning);
  if (!c) {
    c = {
      id: crypto.randomUUID(),
      k,
      meaning: meaning || '',
      type,
      refs: [r],
      due: today(1),
      created: today(),
      level: 0,
      skills: {},
      errors: 0,
    };
    S.cards.unshift(c);
  }
  if (!c.meaning && meaning) c.meaning = meaning;
  if (!c.refs.includes(r)) c.refs.push(r);
  if (notify) {
    save();
    toast('已收入知识库 · ' + c.due + ' 复习');
  }
  return c;
}
// A retry reinforces the same memory. Only a later, unaided recall advances the interval.
function schedule(c, skill, ok, hint, ms, retry) {
  let h = (c.skills[skill] ??= { ok: 0, count: 0, solo: 0 });
  h.count++;
  if (ok) h.ok++;
  const independent = ok && !hint && !retry;
  if (independent) h.solo++;
  let grade = !ok ? '忘记' : !independent ? '困难' : ms < 7000 && h.solo >= 3 ? '熟练' : '掌握';
  if (!ok) c.errors++;
  const days = [1, 3, 7, 14, 30, 60, 90];
  if (!ok || retry) c.level = 0;
  else if (hint) c.level = Math.max(0, c.level - 1);
  else if (c.last !== today() && c.last && c.due <= today())
    c.level = Math.min(6, c.level + (grade === '熟练' ? 2 : 1));
  c.last = today();
  if (!independent || c.due <= today()) c.due = today(hint || retry ? 1 : days[c.level]);
  h.last = grade;
  return grade;
}
const shuffle = (a) => {
  let b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
function startQuiz(rs, title, origin = null, cards = []) {
  if (recording) return toast('请先结束录音');
  if (!rs.length) return toast('还没有可用的练习。');
  close();
  stop();
  let list = rs.map((r, i) => {
    const l = from(r),
      m = mat(split(r)[0]),
      card = cards[i],
      k = card?.k || keyOf(l);
    const meaning = card ? card.meaning : l.meaning;
    let type = title === '整句听写' ? 'full' : origin && l.choices ? 'choice' : 'gap';
    if (!l.choices && origin && l.zh) {
      const others = shuffle([...new Set(m.lines.map((s) => s.zh).filter((s) => s && s !== l.zh))]).slice(
        0,
        2,
      );
      if (others.length === 2) type = 'choice';
    }
    if (
      !origin &&
      type === 'gap' &&
      meaning &&
      (card ? (card.skills.listen?.solo || 0) > (card.skills.spell?.solo || 0) : i % 3 === 1)
    )
      type = 'recall';
    if (!origin && i % 3 === 2 && l.choices && !card) type = 'choice';
    if (type === 'gap' && !l.en.toLowerCase().includes(k.toLowerCase())) type = 'recall';
    const choices = l.choices || [
      l.zh,
      ...shuffle([...new Set(m.lines.map((s) => s.zh).filter((s) => s && s !== l.zh))]).slice(0, 2),
    ];
    return {
      r,
      k,
      meaning,
      cardId: card?.id,
      type,
      answer: type === 'choice' ? choices[0] : type === 'full' ? l.en : k,
      choices: shuffle(choices),
      skill: type === 'choice' ? (m.src ? 'listen' : 'read') : type === 'gap' && m.src ? 'listen' : 'spell',
      retry: false,
    };
  });
  quiz = {
    title,
    list,
    origin,
    n: 0,
    results: [],
    hint: 0,
    began: Date.now(),
    start: Date.now(),
    initial: list.length,
  };
  page = 'quiz';
  S.pending = { mid: S.current, quiz };
  save();
  window.scrollTo(0, 0);
  render();
  autoPlayQuestion();
}
function trackHint(n) {
  if (page === 'quiz' && !quiz.last) {
    quiz.hint = Math.max(quiz.hint, n);
    const b = $('[data-do="hint"]');
    if (b) b.innerHTML = icon('spark', 18) + ' 提示 ' + quiz.hint + '/5';
  }
}
function autoPlayQuestion() {
  let t = quiz.list[quiz.n];
  if (t.type !== 'recall' && source(t.r) !== '') play(t.r, 1, null, '', null, 1);
}
function question() {
  const q = quiz,
    t = q.list[q.n],
    l = from(t.r),
    has = !!mat(split(t.r)[0]).src;
  const listenChoice = has && t.type === 'choice';
  const hint = q.hint,
    ans = t.answer,
    answered = q.last;
  const prompt =
    t.type === 'choice'
      ? l.q || '哪一项最符合这句话的意思？'
      : t.type === 'full'
        ? has
          ? '听写整句'
          : '还原英文原句'
        : t.type === 'gap'
          ? has
            ? '听原声，补全缺失的表达'
            : '根据上下文补全表达'
          : '回忆原句中的英文表达';
  main.innerHTML = `<div class="narrow">${title(esc(q.title), q.n + 1 + ' / ' + q.list.length, btn('nav:home', '结束练习', 'white'))}
 <section class="panel quiz">${bar((100 * (q.n + (answered ? 1 : 0))) / q.list.length)}
 <div class="between">${tag(skillNames[t.skill], 'blue')}${t.retry ? tag('错题再试', 'orange') : ''}<small>${esc(mat(split(t.r)[0]).title)} · ${stamp(l.a)}</small></div>
 <h2>${prompt}</h2>
 ${has && t.type !== 'recall' ? player(t.r) : !has && t.type === 'choice' ? '<div class="en">' + esc(l.en) + '</div>' : ''}
 ${t.type === 'gap' ? '<div class="en">' + masked(l, t.k) + '</div>' : t.type === 'recall' ? '<h3>' + esc(t.meaning || l.zh || '根据提示回忆') + '</h3><p>' + esc(l.zh) + '</p>' : !has && t.type === 'full' ? esc(l.zh) : ''}
 ${
   answered
     ? `<div class="note ${answered.ok ? 'green' : 'orange'}"><b>${answered.ok ? (answered.hint ? '借助提示答对了' : t.retry ? '这次答对了' : '回答正确') : '再留意一下'} · ${answered.grade}</b><p>你的答案　${esc(answered.input || '未作答')}</p><b>${esc(ans)}</b>${q.origin?.stage === 'preview' || listenChoice ? '' : `<div class="en">${esc(l.en)}</div>${esc(l.zh)}<p>${esc(l.listen || l.usage || t.meaning)}</p>`}${answered.due ? '下次复习　' + answered.due : ''}</div>${btn('advance', q.n === q.list.length - 1 ? (q.origin?.stage === 'preview' ? '开始逐句盲听' : '查看结果') : '下一题', 'primary full', 'arrow')}`
     : `
 ${t.type === 'choice' ? t.choices.map((s, i) => btn('choose:' + i, '<kbd>' + 'ABC'[i] + '</kbd>' + esc(s), 'choice')).join('') : '<input id="answer" autocomplete="off" placeholder="输入英文，回车提交" value="' + esc(q.input) + '">'}
 ${
   hint
     ? `<div class="note">提示 ${hint} / 5　${esc(
         hint === 1 && has
           ? '重听原声'
           : hint === 2 && has
             ? '慢速重听'
             : hint < 3
               ? '语境 · ' + (l.scene || l.zh || l.en.slice(0, 14))
               : hint === 3
                 ? t.type === 'choice'
                   ? keyOf(l)
                   : norm(ans)
                       .split(' ')
                       .map((w) => w[0] + '…')
                       .join(' ')
                 : hint === 4
                   ? t.type === 'choice'
                     ? l.en
                     : ans.slice(0, Math.ceil(ans.length * 0.6)) + '…'
                   : ans,
       )}</div>`
     : ''
 }
 <div class="between bottom"><div class="row">${btn('hint', '提示 ' + hint + '/5', 'light', 'spark')}${btn('forget', '想不起来', 'subtle')}</div>${t.type === 'choice' ? '' : btn('submit', '提交答案', 'primary')}</div>`
 }
 ${listenChoice ? captions(l) : ''}</section></div>`;
  $('#answer')?.focus();
}
function submit(input) {
  const q = quiz;
  if (q.last) return;
  if (q.usedCaption) q.hint = Math.max(q.hint, 4);
  let t = q.list[q.n],
    l = from(t.r),
    ok = !!input && norm(input) === norm(t.answer),
    ms = Date.now() - q.began;
  let c = S.cards.find((c) => c.id === t.cardId) || matching(t.r, t.k, t.meaning);
  if (!q.origin || !ok || q.hint || c) c = c || addCard(t.r, t.k, t.meaning, ok ? '表达' : '错题', false);
  if (c && !c.refs.includes(t.r)) c.refs.push(t.r);
  if (!ok && q.origin && q.origin.stage !== 'preview' && S.marks[t.r]?.v === 1) {
    S.marks[t.r].v = 2;
    S.marks[t.r].reason = '自评与答题不符';
  }
  let grade = c ? schedule(c, t.skill, ok, q.hint, ms, t.retry) : '掌握';
  if (!ok && !t.retry)
    q.list.splice(Math.min(q.list.length, q.n + 3), 0, { ...t, retry: true, choices: shuffle(t.choices) });
  let obj = {
    r: t.r,
    mid: split(t.r)[0],
    skill: t.skill,
    kind: q.title,
    ok,
    hint: q.hint,
    retry: t.retry,
    input,
    answer: t.answer,
    grade,
    due: c?.due,
    card: c?.id,
    ms,
  };
  q.last = obj;
  q.results.push(obj);
  event('attempt', obj);
  stop();
  question();
}
function advance() {
  let q = quiz;
  if (!q.last) return;
  stop();
  if (++q.n === q.list.length) {
    delete S.pending;
    save();
    if (q.origin?.stage === 'preview') return actions.listenBatch();
    if (q.origin || S.progress[S.current]?.flow?.stage === 'focus') {
      delete S.progress[S.current];
      save();
    }
    page = 'summary';
    render();
    return;
  }
  q.input = '';
  q.last = null;
  q.hint = 0;
  q.caption = 'blind';
  q.usedCaption = false;
  q.began = Date.now();
  S.pending = { mid: S.current, quiz: q };
  save();
  question();
  autoPlayQuestion();
}
function summary() {
  let first = quiz.results.filter((t) => !t.retry),
    solo = first.filter((t) => t.ok && !t.hint),
    weak = first.filter((t) => !t.ok || t.hint || [2, 3, 4].includes(quiz.origin?.answers[split(t.r)[1]])),
    guesses = first.filter((t) => !t.ok && quiz.origin?.answers[split(t.r)[1]] === 1);
  quiz.focus = (weak.length ? weak : first.slice(0, 1)).map((t) => t.r);
  main.innerHTML = `<div class="narrow">${title('本组结果', esc(quiz.title), btn('nav:home', '返回今日学习', 'white'))}<section class="panel quiz">
 <h2>首次独立答对 ${solo.length} / ${first.length} 题</h2>${bar((solo.length / first.length) * 100)}
 <p>${guesses.length ? '有 ' + guesses.length + ' 句细节题答错，复听时自评听懂。建议重听后再看字幕。' : weak.length ? '有 ' + weak.length + ' 句值得回听。先挑一句，找到卡住的位置就够了。' : '这一组可以通过。试着用其中一个表达说一句自己的话。'}</p>
 ${first.map((t) => `<div class="result"><div class="between">${tag(t.grade, t.ok && !t.hint ? 'green' : 'orange')}<small>${t.due ? '复习 ' + t.due : '通过'} · 提示 ${t.hint} 级</small></div><p>${esc(from(t.r).en)}</p>${esc(from(t.r).zh)} ${btn('source:' + t.r, '逐句看', 'link')}</div>`).join('')}
 <div class="row wrapline bottom">${btn('remedy', weak.length ? '精听薄弱句' : '选一句精听', 'primary', 'head')}${btn('transfer', '换场景表达', 'light', 'chat')}${btn('vocab', '确认生词', 'light', 'book')}${btn('nav:report', '学习报告', 'light', 'chart')}</div></section></div>`;
}
function review(ahead = false) {
  const cs = (ahead ? [...S.cards].sort((a, b) => a.due.localeCompare(b.due)) : due()).slice(
    0,
    Math.min(5, Math.max(1, Math.ceil(S.goal / 2))),
  );
  startQuiz(
    cs.map((c) => c.refs[(c.skills.listen?.count || 0) % c.refs.length]),
    ahead ? '提前练习' : '到期复习',
    null,
    cs,
  );
}
Object.assign(actions, {
  advance,
  review: () => review(),
  ahead: () => review(true),
  remedy: () => focusRefs(quiz.focus),
  transfer: () => {
    let [id, i] = split(quiz.focus[0]);
    setSource(id);
    idx = i;
    actions.output();
  },
  choose: (i) => submit(quiz.list[quiz.n].choices[i]),
  submit: () => {
    if ($('#answer').value.trim()) submit($('#answer').value.trim());
    else toast('请先输入答案');
  },
  forget: () => submit(''),
  hint: () => {
    if (quiz.last) return;
    quiz.input = $('#answer')?.value;
    quiz.hint = Math.min(5, quiz.hint + 1);
    save();
    question();
    if (quiz.hint <= 2 && source(currentRef()) !== '')
      play(currentRef(), quiz.hint === 1 ? 1 : 0.75, null, '', null, 1);
  },
});
keys.quiz = { h: actions.hint, ' ': actions.play, a: actions.replay, s: actions.slow, enter: advance };
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'answer' && !e.isComposing) actions.submit();
});
