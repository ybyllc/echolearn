'use strict';
const $ = (q) => document.querySelector(q),
  $$ = (q) => Array.from(document.querySelectorAll(q)),
  esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const main = $('#main'),
  modal = $('#modal'),
  btn = (a, t, c = '', ic = '', extra = '') =>
    `<button data-do="${a}" class="${c}" ${extra}>${ic ? icon(ic, 18, ic == 'play') : ''}${t}</button>`;
const tool = (a, i, t, c = '') => btn(a, '', 'tool ' + c, i, `aria-label="${t}" title="${t}"`);
const tag = (t, c = '') => `<span class="tag ${c}">${t}</span>`,
  bar = (p) => `<div class="bar"><b style="width:${Math.min(100, p)}%"></b></div>`;
const today = (add = 0) => {
  let d = new Date();
  d.setDate(d.getDate() + add);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((i) => String(i).padStart(2, '0')).join('-');
};
const stamp = (t) =>
  [Math.floor(t / 60), Math.floor(t % 60)].map((i) => String(i).padStart(2, '0')).join(':');
const norm = (t) =>
  String(t)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .trim();
const sum = (a) => a.reduce((s, v) => s + v, 0),
  percent = (n, m) => (m ? Math.round((100 * n) / m) + '%' : '—');
let S,
  rev,
  page = 'home',
  saveQ = Promise.resolve(),
  saveErr = false,
  removing = false,
  toastTimer,
  active = Date.now(),
  sessionSecs = 0;
let actions = {},
  keys = {},
  flow = null,
  quiz = null,
  view = 'blind',
  idx = 0,
  playing = false;
const mat = (id = S.current) => S.materials.find((m) => m.id === id);
const line = (i = idx, id = S.current) => mat(id).lines[i],
  ref = (i = idx, id = S.current) => id + '_' + i;
const split = (r) => [r.split('_')[0], +r.split('_')[1]],
  from = (r) => line(split(r)[1], split(r)[0]);
const allLines = () => S.materials.flatMap((m) => m.lines.map((l, i) => ({ ...l, r: ref(i, m.id), m, i })));
const due = () =>
  S.cards
    .filter((c) => c.due && c.due <= today())
    .sort(
      (a, b) =>
        Number(b.level === 0) - Number(a.level === 0) || b.errors - a.errors || a.due.localeCompare(b.due),
    );
function toast(t) {
  if (modal.open) {
    $('#modalNotice')?.remove();
    modal.insertAdjacentHTML('beforeend', '<div id="modalNotice">' + esc(t) + '</div>');
    const n = $('#modalNotice');
    setTimeout(() => n?.remove(), 3500);
    return;
  }
  $('#toast').textContent = t;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3300);
}
// Enqueue immutable snapshots so a slow write cannot overwrite a newer answer.
function save() {
  const state = removing ? null : structuredClone(S);
  saveQ = saveQ
    .then(async () => {
      rev = (await api('state', { rev, state: state || structuredClone(S) })).rev;
      saveErr = false;
      $('#warn')?.remove();
    })
    .catch((e) => {
      saveErr = true;
      if (!$('#warn'))
        document.body.insertAdjacentHTML(
          'afterbegin',
          '<div id="warn">保存失败 · ' + esc(e.message) + ' ' + btn('save', '重试') + '</div>',
        );
    });
  return saveQ;
}
function event(t, o = {}) {
  S.events.push({ t, mid: S.current, date: today(), at: Date.now(), ...o });
  save();
}
function dialog(title, body, cls = '') {
  modal.className = cls;
  modal.innerHTML = `<div class="between"><h2>${title}</h2>${tool('close', 'x', '关闭')}</div>${body}`;
  if (!modal.open) modal.showModal();
}
function close() {
  modal.close();
  modal.innerHTML = '';
}
function options(items, sel) {
  return items
    .map((x) => {
      const [v, t] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(v)}" ${sel == v ? 'selected' : ''}>${esc(t)}</option>`;
    })
    .join('');
}
const pages = [
  ['home', '今日学习', 'home'],
  ['library', '素材库', 'lib'],
  ['study', '精学工作台', 'head'],
  ['knowledge', '知识库', 'book'],
  ['report', '学习报告', 'chart'],
];
function nav() {
  $('#nav').innerHTML =
    `<div class="wrap between"><button class="logo" data-do="nav:home"><img src="icon.svg" width="37">EchoLearn</button><nav>${pages.map(([p, t, i]) => btn('nav:' + p, t, p === page ? 'selected' : '', i)).join('')}</nav><div class="row controls">${btn('search', '<span>搜索</span><kbd>⌘ K</kbd>', 'search', 'search')}${tool('settings', 'settings', '学习设置')}<button class="face" data-do="settings" aria-label="个人偏好"><svg width="36" height="36" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#ffdc6b"/><path d="M6 23v-3a14 14 0 1 1 28 0v3" stroke="#222638" stroke-width="2.5" fill="none"/><path d="M7 19v8m26-8v8m-18-8v2m10-2v2" stroke="#222638" stroke-width="4" stroke-linecap="round"/><path d="M15 27q5 5 10 0" fill="none" stroke="#222638" stroke-width="2" stroke-linecap="round"/></svg></button></div></div>`;
}
function go(p) {
  if (sessionSecs) save();
  close();
  stop();
  if (recording) finishRecording();
  page = p;
  quiz = null;
  flow = null;
  idx = S.progress[S.current]?.idx || 0;
  view = 'blind';
  window.scrollTo(0, 0);
  render();
}
function render() {
  nav();
  document.documentElement.classList.toggle('dark', !!S.dark);
  ({ home, study, library, knowledge, report, quiz: question, output: outputPage, summary })[page]();
}
function title(t, sub = '', right = '') {
  return `<div class="between title"><div class="row wrapline"><h1>${t}</h1><span class="muted">${sub}</span></div>${right}</div>`;
}
const importBtn = () => btn('import', '导入素材', 'primary', 'plus');
function coverFile(m) {
  if (m.id === 'bestbuy') return 'store.jpg';
  if (m.episode === 2) return 'coffee.jpg';
  if (m.episode === 3) return 'gas.jpg';
  return '';
}
function sourceCover(m, special) {
  const art = special ? `<img alt="" src="${coverFile(m)}">` : icon('head', 160);
  if (!/^https?:\/\//i.test(m.url || '')) return art;
  return `<a class="sourceCover" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer"
    aria-label="打开原视频：${esc(m.title)}">${art}<span>原视频 ↗</span></a>`;
}
function home() {
  let d = new Date(),
    m = mat(),
    mins = Math.floor((S.times[today()] || 0) / 60),
    p = Math.min(100, Math.round((mins / S.goal) * 100)),
    offset = (d.getDay() + 6) % 7;
  let done = m.lines.filter((l, i) => S.marks[ref(i)]).length,
    n = due().length,
    g = Object.keys(S.marks).filter((r) => [2, 3].includes(S.marks[r].v)),
    top = commonReason();
  let current = S.pending?.mid === m.id ? { quiz: true } : S.progress[m.id]?.flow,
    special = !!coverFile(m),
    has = !!m.src;
  const groups = [
    ['理解与精听', [
      ['head',has ? '听力理解' : '阅读理解','先做 5 题，再逐句核对','comprehension'],
      ['head','重点精听',g.length ? '回听已标记的薄弱句' : '精选 3 句深入练习','focus'],
      ['wave',has ? '全文精听' : '逐句阅读','自由选句、查词和提问','mode:free'],
      ...(has ? [['play','连续听全文','从当前句开始连播','launch:listen']] : []),
      ['chat','本句提问','离线查看本句重点','launch:ask'],
      ['book','个人笔记','记下当前句的难点','launch:note'],
      ...(has ? [['repeat','片段循环','设定 A–B 反复听','launch:loop']] : []),
      ['spark','原句解析','查看词义、用法和听力难点','launch:detail'],
    ]],
    ['听写与表达', [
      ['edit','关键词挖空','补全 1–5 个词，逐空检查','launch:blank'],
      ...(has ? [['edit','整句听写','听原声，写下完整句子','single'],['mic','跟读对比','录音对比，练习影子跟读','practice']] : []),
      ['chat','换场景造句','把当前表达用到新场景','output'],
      ['wave','视频复述','用英语回忆内容和细节','express:1'],
      ['chat','角色对话','模拟对话并自评','express:2'],
    ]],
    ['检测与复习', [
      ['box','当堂小测','填空、选择与表达回忆','test'],
      ['book','确认生词','挑选当前句的生词加入知识库','vocab'],
      ['refresh','间隔复习',n ? '复习今天到期的卡片' : S.cards.length ? '提前复习已收藏的卡片' : '先在知识库中积累表达',n ? 'review' : S.cards.length ? 'ahead' : 'reviewIntro'],
      ['book','知识库','查看收藏、笔记与听力盲区','nav:knowledge'],
      ['chart','学习报告','查看学习时间和答题表现','nav:report'],
      ...(top ? [['bolt','专项训练','针对常见错因再次练习','weak']] : []),
    ]],
  ];
  const shortcuts = has ? ['focus','launch:blank','single','practice'] : ['focus','launch:blank','output','vocab'];
  const entries = groups.flatMap(([,items]) => items);
  const tiles = items => `<div class="featureGrid">${items.map(([ic,t,desc,action]) =>
    btn(action, `<b>${icon(ic,18)}${t}</b><small>${desc}</small>`, 'featureTile')).join('')}</div>`;
  main.innerHTML =
    title(
      '今日学习',
      `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 星期${'日一二三四五六'[d.getDay()]}`,
      importBtn(),
    ) +
    `
 <div class="dashboard">
 <section class="hero ${special ? '' : 'plain'}">${sourceCover(m, special)}
 <div class="copy"><div class="row eyebrow">${icon('wave', 16)} ${current ? '继续学习' : has?'原声课程':'今日素材'}</div>
 <h2>${esc(m.title)}</h2>
 <div class="meta"><strong>${esc(m.tag || (special ? '购物英语' : '日常英语'))}</strong>${special ? ' ' + esc(m.topic || '选购电子产品') : ''}<span>·</span>${has ? stamp(Math.round(m.duration)) : m.lines.length + ' 句'}</div>
 <div class="row heroBtns">${btn(current ? 'resume' : 'comprehension', current?.quiz ? '继续答题' : current ? '继续学习' : '开始学习', 'ink', 'play')}${btn('mode:free', '全文模式', 'subtle')}</div></div>
 </section>
 <section class="panel goal"><div class="between"><h2>今日目标</h2>${tool('settings', 'edit', '设置目标')}</div>
 <div class="row ringRow"><div class="ring" style="--p:${p}%"><strong>${p}%</strong></div><div><div class="numbers"><b>${mins}</b> / ${S.goal} 分钟</div><span class="muted">${mins >= S.goal ? '今天的目标已完成' : mins ? '还差 ' + (S.goal - mins) + ' 分钟达标' : '今天从一句原声开始'}</span></div></div>
 <div class="week">${[...'一二三四五六日']
   .map((v, i) => {
     const day = today(i - offset),
       learned = (S.times[day] || 0) >= 60;
     return `<div class="${offset === i ? 'now' : ''}">${v}<b class="${learned ? 'learned' : ''}">${learned ? icon('check', 13) : ''}</b></div>`;
   })
   .join('')}</div>
 </section>
 <div><div class="between heading"><h2>常用练习</h2>${btn('guide', '学习建议', 'link')}</div>
 <section class="panel featureMenu">
 ${tiles(shortcuts.map(action => entries.find(item => item[3] === action)))}
 <details class="morePractice"><summary>更多练习</summary>
 ${groups.map(([heading,items]) => `<section><h3>${heading}</h3>${tiles(items.filter(item => !shortcuts.includes(item[3])))}</section>`).join('')}
 </details></section></div>
 <div><div class="between heading"><h2>间隔复习</h2>${btn('nav:knowledge', '知识库 ' + icon('right', 15), 'link')}</div>
 <section class="panel due"><div class="between"><div><span class="muted">今日待复习</span><div class="numbers"><b>${n}</b> 项</div></div><div class="stack"><i></i><i></i><i>${icon('refresh', 30)}</i></div></div>
 <p>${n ? '每轮最多 5 项，先练最近出错的内容。' : S.cards.length ? '下次复习 · ' + esc(S.cards.map((c) => c.due).sort()[0]) : '练习中收藏的表达和错题会在这里按时提醒你。'}</p>
 ${btn(n ? 'review' : S.cards.length ? 'ahead' : 'test', n ? '开始复习' : S.cards.length ? '提前练习' : '先做一组小测', 'soft full', n ? 'refresh' : 'bolt')}</section>
 <button data-do="${top ? 'weak' : 'guide'}" class="panel tip">${icon('spark', 22)}<div><b>${top ? '专项训练 · ' + esc(top) : '听完视频，下一步怎么学？'}</b><small>${top ? '从盲区中抽取原声复测' : '了解听后诊断的三个步骤'}</small></div>${icon('right', 17)}</button></div></div>`;
}
function commonReason() {
  const tally = {};
  for (const x of Object.values(S.marks))
    if (x.reason && (x.diagnosed || [2, 3].includes(x.v))) tally[x.reason] = (tally[x.reason] || 0) + 1;
  return Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
}
const modes = [
  ['quick', '快速学习', '先答题，再逐句听 3 句', '5–10 分钟'],
  ['standard', '标准学习', '先答理解题，再逐句盲听 5 句', '15–25 分钟'],
  ['deep', '深度精学', '逐句学习、解析、听写和跟读', '30 分钟以上'],
  ['free', '自由学习', '打开全文，选择任意片段', '不限时'],
];
Object.assign(actions, {
  nav: go,
  close,
  save,
  reviewIntro: () => dialog('间隔复习', '<p>还没有复习卡片。先收藏表达或标记没听懂的句子，明天就可以在这里回听。</p>' + btn('mode:free','去选句','primary full')),
  modes: () =>
    dialog(
      '选择学习模式',
      modes
        .map(([a, t, s, d]) =>
          btn('mode:' + a, `<div><b>${t}</b><small>${s}</small></div><small>${d}</small>`, 'route'),
        )
        .join(''),
    ),
  guide: () =>
    dialog(
      '泛听之后，做一次小诊断',
      `<h3>1　先复述，再抽听</h3><p>关掉字幕，用一句话说出视频主题，再回忆两个细节。抽 3–5 句，先做理解题，再逐句盲听自评。听懂的直接过。</p><h3>2　找出卡住的那一处</h3><p>看文字就懂，优先听声音怎么连起来。看了也不懂，再查表达或句型。挑一句模仿，换个情境自己说一遍。</p><h3>3　隔天再听</h3><p>今天只留一两个值得记的表达。明天先不看字幕试一次，能听清、能换场景用，就继续看新内容。</p>${btn('mode:quick', '开始 3 句诊断', 'primary full', 'play')}`,
    ),
});
document.addEventListener('click', async (e) => {
  active = Date.now();
  const b = e.target.closest('[data-do]');
  if (removing || !b || b.disabled) return;
  const [name, ...args] = b.dataset.do.split(':');
  try {
    await actions[name](...args);
  } catch (err) {
    console.error(err);
    toast(err.message);
  }
});
modal.addEventListener('click', (e) => {
  if (e.target === modal && e.clientX < modal.getBoundingClientRect().left) close();
});
document.addEventListener('keydown', (e) => {
  active = Date.now();
  if (e.isComposing || e.repeat) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    actions.search();
    return;
  }
  if (modal.open || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))
    return;
  if (e.key === 'Enter' && e.target.tagName === 'BUTTON') return;
  const k = e.key.toLowerCase();
  let a = (keys[page] || {})[k];
  if (a) {
    e.preventDefault();
    a();
  }
});
setInterval(() => {
  if (!S || !['study', 'quiz', 'output'].includes(page) || document.hidden || Date.now() - active > 90000)
    return;
  S.times[today()] = (S.times[today()] || 0) + 1;
  sessionSecs++;
  if (sessionSecs % 15 === 0) save();
}, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && S && sessionSecs) save();
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
window.addEventListener('load', async () => {
  try {
    ({ state: S, rev } = await api('state'));
    idx = S.progress[S.current]?.idx || 0;
    gap = S.gap ?? 0.65;
    render();

  } catch (e) {
    main.textContent = '打开失败 · ' + e.message;
  }
});
