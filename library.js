'use strict';
let searching = '',
  category = '全部',
  sorting = '最近导入',
  libFilter = '全部',
  translationBusy = false;
function library() {
  main.innerHTML =
    title('素材库', S.materials.length + ' 份素材', importBtn()) +
    `
 <div class="row wrapline filters"><input id="libSearch" placeholder="搜索标题、标签或字幕"><select id="libFilter">${options(['全部', '收藏', '未开始', '学习中', '已完成'], libFilter)}</select><select id="sorting">${options(['最近导入', '标题排序', '进度优先'], sorting)}</select></div><div class="grid" id="materials"></div>`;
  $('#libSearch').oninput = showMaterials;
  $('#libFilter').onchange = (e) => {
    libFilter = e.target.value;
    showMaterials();
  };
  $('#sorting').onchange = (e) => {
    sorting = e.target.value;
    showMaterials();
  };
  showMaterials();
}
function progress(m) {
  return m.lines.filter((l, i) => !!S.marks[ref(i, m.id)]).length;
}
function showMaterials() {
  let q = $('#libSearch').value.trim().toLowerCase();
  let list = S.materials.filter(
    (m) =>
      [m.title, m.tag, ...m.lines.map((l) => l.en + ' ' + l.zh)].join(' ').toLowerCase().includes(q) &&
      {
        全部: true,
        收藏: m.fav,
        未开始: !progress(m),
        学习中: progress(m) > 0 && progress(m) < m.lines.length,
        已完成: progress(m) === m.lines.length,
      }[libFilter],
  );
  if (sorting === '标题排序') list.sort((a, b) => a.title.localeCompare(b.title));
  if (sorting === '进度优先')
    list.sort((a, b) => progress(b) / b.lines.length - progress(a) / a.lines.length);
  $('#materials').innerHTML =
    list
      .map((m) => {
        const n = progress(m),
          w = m.lines.reduce((a, x) => a + x.en.split(/\s+/).length, 0),
          gap = m.lines.filter((l) => !l.zh).length;
        return `<section class="panel material"><div class="thumb">${coverFile(m) ? `<img src="${coverFile(m)}" alt="${esc(m.title)}">` : icon(m.src ? 'head' : 'book', 64)}</div><div class="between"><h2>${coverFile(m) ? String(m.episode || 1).padStart(2, '0') + ' · ' : ''}${esc(m.title)}</h2>${tool('fav:' + m.id, 'star', '收藏素材', m.fav ? 'favorite' : '')}</div><p>${esc(m.tag)} · ${m.lines.length} 句 · ${m.src ? stamp(Math.round(m.duration)) + ' · 约 ' + Math.round((w * 60) / m.duration) + ' WPM' : '文本'}</p>
 <div class="between"><span>已标记 ${n} 句</span>${percent(n, m.lines.length)}</div>${bar((100 * n) / m.lines.length)}
 <div class="row wrapline">${btn('learn:' + m.id, S.progress[m.id] ? '继续学习' : '开始学习', 'primary')}${btn('full:' + m.id, '全文', 'light')}${tool('materialEdit:' + m.id, 'edit', '编辑素材')}${m.url && /^https:\/\//.test(m.url) ? '<a href="' + esc(m.url) + '" target="_blank" rel="noreferrer">原视频 ↗</a>' : ''}</div>
 </section>`;
      })
      .join('') || empty('没有符合条件的素材');
}
function empty(t) {
  return '<div class="panel empty">' + icon('layers', 32) + '<p>' + t + '</p></div>';
}
function settings() {
  dialog(
    '学习设置',
    `<div class="cols"><label>每日目标（分钟）<input id="goal" type="number" min="1" max="240" value="${S.goal}"></label><label>循环间隔（秒）<input type="number" id="gap" step=".1" value="${gap}"></label></div>
 <label class="row"><input id="dark" type="checkbox" ${S.dark ? 'checked' : ''}>深色模式</label>
 <p>网页体验版 · 数据仅保存在当前浏览器。清除网站数据会移除进度与导入的素材。首次联网缓存完成后可离线播放三集原声。AI 和转写请使用 Mac 版。</p>
 ${btn('applySettings','保存设置','primary full')}`);
}
Object.assign(actions, {
  import: showImport, doImport, settings,
  applySettings: () => {
    let n = +$('#goal').value;
    if (n < 1 || n > 240 || !Number.isInteger(n)) return toast('目标请填 1–240 的整数');
    S.goal = n;
    gap = S.gap = Math.max(0, Math.min(10, +$('#gap').value));
    S.dark = $('#dark').checked;
    save();
    close();
    render();

  },
  fav: (id) => {
    mat(id).fav = !mat(id).fav;
    save();
    showMaterials();
  },
  learn: (id) => {
    setSource(id);
    if (S.progress[id]) actions.resume();
    else mode('standard');
  },
  full: (id) => {
    setSource(id);
    openLine(0);
  },
  materialEdit: (id) =>
    dialog(
      '编辑素材',
      '<label>标题<input id="mt" value="' +
        esc(mat(id).title) +
        '"></label><label>分类标签<input id="mg" value="' +
        esc(mat(id).tag) +
        '"></label>' +
        btn('updateMat:' + id, '保存', 'primary full') +
        btn('removeEntry:material:' + id, '删除素材', 'dangerLink full', 'trash'),
    ),
  updateMat: (id) => {
    mat(id).title = $('#mt').value.trim() || mat(id).title;
    mat(id).tag = $('#mg').value;
    save();
    close();
    library();
  },
  source: (r) => {
    let [id, i] = split(r);
    setSource(id);
    openLine(i, 'blind', null, true);
  },
});
function sources(c) {
  const k = ' ' + norm(c.k) + ' ';
  return [
    ...new Set([
      ...c.refs,
      ...allLines()
        .filter((l) => (' ' + norm(l.en) + ' ').includes(k))
        .map((l) => l.r),
    ]),
  ];
}
function snippet(r) {
  const [id, i] = split(r),
    m = mat(id),
    l = m.lines[i];
  return `<div class="snippet"><div><small>${esc(m.title)} · ${stamp(l.a)}　${esc(S.marks[r]?.reason || '')}</small><b>${esc(l.en)}</b><p>${esc(l.zh)}</p>${S.notes[r] ? '<p>笔记　' + esc(S.notes[r]) + '</p>' : ''}</div><div class="row">${m.src ? tool('listen:' + r, 'play', '播放原声') : ''}${tool('source:' + r, 'right', '逐句精听')}</div></div>`;
}
function search() {
  dialog(
    '全局搜索',
    '<input type="search" id="query" placeholder="搜表达、释义、字幕、笔记或自己的造句…"><div id="hits"></div>',
    'wide',
  );
  $('#query').oninput = () => {
    const q = $('#query').value.toLowerCase().trim();
    const relevant = S.cards.filter((c) => (c.k + c.meaning).toLowerCase().includes(q));
    let rs = allLines()
      .filter((l) =>
        [l.en, l.zh, l.m.title, l.m.tag, l.meaning, S.notes[l.r]].join(' ').toLowerCase().includes(q),
      )
      .map((l) => l.r);
    const results = S.events.filter((t) => t.input && t.input.toLowerCase().includes(q)).slice(-10);
    $('#hits').innerHTML = !q
      ? ''
      : relevant
          .slice(0, 12)
          .map((c) => btn('card:' + c.id, esc(c.k + ' · ' + c.meaning), 'soft'))
          .join('') +
        results.map((e) => '<p>我的回答　' + esc(e.input) + '</p>').join('') +
        (rs.slice(0, 100).map(snippet).join('') || '<p>没有匹配的原句</p>');
  };
  $('#query').focus();
}
function collect() {
  let l = line(),
    selection = getSelection().toString().trim();
  let k = selection && l.en.includes(selection) ? selection : keyOf(l);
  dialog(
    '收藏到知识库',
    `<p>${esc(l.en)}</p><label>英文表达<input id="kw" value="${esc(k)}"></label><label>此处的意思<input id="meaning" value="${esc(k === l.key ? l.meaning : '')}"></label><select id="kt">${options(['表达', '生词', '句型', '听力盲区'], k.includes(' ') ? '表达' : '生词')}</select>${btn('add', '收藏并加入复习', 'primary full')}`,
  );
}
let vocabItems = [];
function vocab() {
  let rs = page === 'summary' ? quiz.results.map((t) => t.r) : flow ? flow.list.map((i) => ref(i)) : [ref()];
  let seen = new Set();
  vocabItems = [];
  for (let r of rs) {
    let l = from(r);
    for (let word of [keyOf(l), ...(l.en.match(/[A-Za-z]{5,}/g) || [])]) {
      if (seen.has(norm(word)) || S.known.includes(norm(word))) continue;
      seen.add(norm(word));
      vocabItems.push({ r, word, meaning: norm(word) === norm(l.key) ? l.meaning : '' });
    }
  }
  dialog(
    '后置生词确认',
    '<p>只收值得再练的词。标为认识后，将降低后续推荐频率。</p>' +
      (vocabItems
        .map(
          ({ r, word, meaning }, i) =>
            `<div class="between vocab" id="v${i}"><div><b>${esc(word)}</b><small>${esc(meaning)}</small></div><div class="row">${btn('known:' + i, '认识', 'light')}${btn('newWord:' + i, '收录', 'soft')}</div></div>`,
        )
        .join('') || '<p>这组没有新候选词。</p>'),
  );
}
// Commit a revision-checked copy before changing the live library or removing media.
function removalPlan(state, kind, id) {
  const material = kind === 'material';
  const item = (material ? state.materials : state.cards).find(x => x.id === id);
  if (!item) throw Error('这条记录已不存在，请刷新。');
  if (material && state.materials.length === 1)
    throw Error('当前工作台需要一份素材。请先导入其他素材，再删除最后一份。');
  const belongs = r => material && r?.startsWith(id + '_');
  const affected = c => material ? c.refs.every(belongs) : c.id === id;
  const removed = new Set(state.cards.filter(affected).map(c => c.id));
  const shared = material ? state.cards.filter(c => !removed.has(c.id) && c.refs.some(belongs)).length : 0;
  const recordings = Object.keys(state.records).filter(belongs).flatMap(r => state.records[r]);
  const files = [...new Set([material && item.src, ...recordings.map(x => x.file)].filter(Boolean))];
  const notes = Object.keys(state.notes).filter(r => belongs(r) && state.notes[r]).length;
  const pending = state.pending;
  const reset = pending && ((material && pending.mid === id) ||
    pending.quiz.list.some(t => belongs(t.r) || removed.has(t.cardId)));
  const summary = material
    ? `将移除该素材、学习进度、相关答题记录、${notes} 条笔记、${recordings.length} 段录音和 ${removed.size} 个仅来自本素材的词条。另有 ${shared} 个词条保留其他出处。不会删除电脑上的原始文件。`
    : '将移除此词条的所有收录出处和复习安排。原始素材、划词标记和历史答题记录保留。';
  return {
    name: material ? item.title : item.k, files,
    summary: summary + (reset ? ' 与此项关联的未完成小测将结束。' : ''),
    apply(s) {
      if (reset) delete s.pending;
      s.cards = s.cards.filter(c => !removed.has(c.id));
      if (!material) return;
      s.materials = s.materials.filter(m => m.id !== id);
      if (s.current === id) s.current = s.materials[0].id;
      delete s.progress[id];
      for (const map of [s.notes, s.marks, s.records])
        for (const r of Object.keys(map)) if (belongs(r)) delete map[r];
      for (const c of s.cards) c.refs = c.refs.filter(r => !belongs(r));
      s.events = s.events.filter(e => !belongs(e.r) && (e.r || e.mid !== id));
      for (const e of s.events) if (e.mid === id) e.mid = split(e.r)[0];
    },
  };
}
actions.removeEntry = (kind, id, step = 'first') => {
  const material = kind === 'material', final = step === 'final';
  let plan;
  try { plan = removalPlan(S, kind, id); }
  catch (err) { return dialog('无法删除', '<p>' + esc(err.message) + '</p>'); }
  const label = material ? '素材' : '词条';
  dialog(final ? '最后确认' : '删除' + label + '？', `
    <p class="removalName">${esc(plan.name)}</p><p>${plan.summary}</p>
    ${final ? '<label>此操作无法撤销，请输入「删除」<input id="confirmText" autocomplete="off"></label>' : ''}
    <div class="between bottom">${btn('close','取消','light')}
    ${material && !final ? btn('removeEntry:material:'+id+':final','继续删除','dangerAction') :
      btn('commitRemoval:'+kind+':'+id,'确认删除'+label,'dangerAction','trash',final ? 'disabled' : '')}</div>`);
  if (final) {
    const input = $('#confirmText');
    input.oninput = () => { modal.querySelector('.dangerAction').disabled = input.value.trim() !== '删除'; };
    input.focus();
  }
};
actions.commitRemoval = async (kind,id) => {
  if (removing || !modal.open || (kind === 'material' && $('#confirmText')?.value.trim() !== '删除')) return;
  const button = modal.querySelector('.dangerAction');
  if (!button || button.dataset.do !== 'commitRemoval:'+kind+':'+id) return;
  button.disabled = true;
  removing = true;
  let files;
  try {
    const commit = saveQ.then(async () => {
      if (saveErr) throw Error('存在未保存的修改。请先处理页面顶部的保存提示。');
      const plan = removalPlan(S,kind,id);
      const state = structuredClone(S);
      plan.apply(state);
      rev = (await api('state',{rev,state})).rev;
      plan.apply(S);
      files = plan.files;
    });
    saveQ = commit.catch(() => {});
    await commit;
  } catch (err) {
    dialog('删除未确认', '<p>'+esc(err.message)+'</p><p>未清理音频文件。请核对最新记录后再试。</p>');
    return;
  } finally {
    removing = false;
  }
  stop();
  close();
  if (kind === 'material') {
    if (reportId === id) reportId = '';
    idx = S.progress[S.current]?.idx || 0;
    flow = null;
    showMaterials();
  } else knowledge();
  let failed = false;
  for (const file of files) {
    try { await api('remove',{file}); } catch { failed = true; }
  }
  toast(failed ? '记录已删除，部分本地音频未能清理' : '已删除' + (kind === 'material' ? '素材' : '词条'));
};

function knowledge() {
  main.innerHTML =
    title('知识库', S.cards.length + ' 个词条', btn('export', '导出学习资料', 'white', 'download')) +
    `
 <div class="row wrapline filters"><input id="filter" placeholder="搜索单词、短语或释义" value="${esc(searching)}"><select id="cat">${options(['全部', '待复习', '生词', '表达', '句型', '听力盲区', '错题', '个人笔记', '跟读录音', '主动表达'], category)}</select>${due().length ? btn('review', '开始复习', 'primary') : ''}</div><div id="items"></div>`;
  $('#filter').oninput = (e) => {
    searching = e.target.value;
    items();
  };
  $('#cat').onchange = (e) => {
    category = e.target.value;
    items();
  };
  items();
}
function items() {
  let q = searching.trim().toLowerCase(),
    xs = [];
  if (['个人笔记', '跟读录音', '听力盲区'].includes(category)) {
    let rs =
      category === '听力盲区'
        ? weakRefs()
        : category === '跟读录音'
          ? Object.keys(S.records).filter((k) => S.records[k].length)
          : Object.keys(S.notes).filter((k) => S.notes[k]);
    if (category === '听力盲区')
      rs = [...new Set([...rs, ...S.cards.filter((c) => c.type === category).flatMap((c) => c.refs)])];
    if (category === '听力盲区') {
      const matches = rs.filter(r => [mat(split(r)[0]).title,from(r).en,from(r).zh,S.marks[r]?.reason].join(' ').toLowerCase().includes(q));
      $('#items').innerHTML = blindGroups(matches) || empty('暂无匹配的听力盲区');
      return;
    }
    xs = rs
      .filter((r) =>
        [from(r).en, from(r).zh, S.notes[r], S.marks[r]?.reason].join(' ').toLowerCase().includes(q),
      )
      .map(snippet);
  } else if (['主动表达', '错题'].includes(category)) {
    xs = S.events
      .filter(
        (e) =>
          (category === '错题' ? e.t === 'attempt' && !e.ok : e.skill === 'speak') &&
          [e.input, from(e.r).en, e.answer].join(' ').toLowerCase().includes(q),
      )
      .reverse()
      .map(
        (e) =>
          '<p>' +
          e.date +
          '　' +
          esc(e.input || '想不起来') +
          '　' +
          esc(e.answer || '') +
          '</p>' +
          (e.comment ? '<div class="note">' + esc(e.comment) + '</div>' : '') +
          snippet(e.r),
      );
  } else {
    xs = S.cards
      .filter(
        (c) =>
          (category === '全部' || c.type === category || (category === '待复习' && c.due <= today())) &&
          (c.k + ' ' + c.meaning).toLowerCase().includes(q),
      )
      .map(c => `<div class="wordEntry">
        ${btn('card:' + c.id, `<b>${esc(c.k)}</b><span>${esc(c.meaning || '暂无释义')}</span>
          <small>${c.refs.length} 处 · ${c.due <= today() ? '今日复习' : esc(c.due)}</small>`, 'wordInfo')}
        ${tool('removeEntry:card:' + c.id, 'trash', '删除词条', 'dangerLink')}
      </div>`);
  }
  $('#items').innerHTML = xs.length
    ? '<section class="panel">' + xs.join('') + '</section>'
    : empty('这里还没有匹配的记录。' + btn('nav:study', '打开精学工作台', 'link'));
}
function card(id) {
  const c = S.cards.find((x) => x.id === id),
    rs = sources(c);
  dialog(
    esc(c.k),
    `<p>${esc(c.meaning || '暂未填写释义')} ${tool('changeMeaning:' + id, 'edit', '编辑释义')}</p>
 ${tag('收录 ' + c.created)} ${tag('复习 ' + c.due, 'blue')} ${tag('答错 ' + c.errors + ' 次', 'orange')}
 <div class="cols">${Object.entries(skillNames)
   .map(([s, t]) => '<p>' + t + '　' + (c.skills[s]?.last || '未测') + '</p>')
   .join('')}</div>
 ${btn('train:' + id, '单独回测', 'primary', 'bolt')} ${btn('use:' + id, '练习造句', 'light', 'chat')}
 ${btn('removeEntry:card:' + id, '删除词条', 'dangerLink', 'trash')}
 <h3>相关语境 · ${rs.length} 处</h3><small>相同字词在不同场景可能有不同含义。</small>${rs.map(snippet).join('')}
 <h3>历史回答</h3>${
   S.events
     .filter((e) => e.card === c.id)
     .reverse()
     .slice(0, 20)
     .map((e) => '<p>' + e.date + ' · ' + esc(e.grade) + '　' + esc(e.input || '未作答') + '</p>')
     .join('') || '暂无'
 }`,
    'wide',
  );
}
function download(type) {
  if (!S.cards.length) return toast('请先收录知识卡。');
  const rows = S.cards.map((c) => [
    c.k,
    c.meaning,
    from(c.refs[0]).en,
    mat(split(c.refs[0])[0]).title,
    stamp(from(c.refs[0]).a),
    c.due,
    S.notes[c.refs[0]] || '',
  ]);
  let content =
    type === 'md'
      ? rows
          .map((r) => '## ' + r[0] + ' · ' + r[1] + '\n\n' + r[2] + '\n\n' + r.slice(3).join(' · '))
          .join('\n\n')
      : type === 'tsv'
        ? rows.map((r) => [r[0], r[1] + ' — ' + r[2]].join('\t').replace(/[\r\n]/g, ' ')).join('\n')
        : '\ufeff' +
          [['表达', '释义', '原句', '素材', '时间', '复习', '笔记'], ...rows]
            .map((r) =>
              r
                .map(
                  (v) =>
                    '"' +
                    String(v)
                      .replace(/^[=+@-]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(','),
            )
            .join('\r\n');
  let a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  a.download = 'EchoLearn-' + today() + '.' + type;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
Object.assign(actions, {
  collect,
  vocab,
  card,
  search,
  download,
  listen: (r) => play(r),
  export: () =>
    dialog(
      '导出知识卡',
      '<p>可将 TSV 文件作为双面卡片导入 Anki。</p><div class="row">' +
        ['md', 'csv', 'tsv'].map((k) => btn('download:' + k, k.toUpperCase(), 'light')).join('') +
        '</div>',
    ),
  add: () => {
    const k = $('#kw').value.trim();
    if (!k || !line().en.toLowerCase().includes(k.toLowerCase())) return toast('请填写原句中的连续词语');
    addCard(ref(), k, $('#meaning').value.trim(), $('#kt').value);
    close();
  },
  newWord: (i) => {
    const { r, word, meaning } = vocabItems[i];
    addCard(r, word, meaning, '生词');
    $('#v' + i).remove();
  },
  known: (i) => {
    S.known.push(norm(vocabItems[i].word));
    save();
    $('#v' + i).remove();
  },
  changeMeaning: (id) => {
    let c = S.cards.find((c) => c.id === id),
      v = prompt('编辑语境释义', c.meaning);
    if (v !== null) {
      c.meaning = v.trim();
      save();
      card(id);
      items();
    }
  },
  train: (id) => {
    const c = S.cards.find((c) => c.id === id);
    startQuiz([c.refs[0]], '单独回测', null, [c]);
  },
  use: (id) => {
    const c = S.cards.find((c) => c.id === id);
    let [mid, i] = split(c.refs[0]);
    setSource(mid);
    idx = i;
    actions.output(c);
  },
});
let outputState = {},
  period = 7,
  reportId = '';
function outputPage() {
  const l = line(),
    o = outputState;
  main.innerHTML = `<div class="narrow">${title('主动表达', esc(mat().title), btn('source:' + ref(), '回到原句', 'white'))}<section class="panel quiz">
 <div class="seg">${['换场景造句', '视频复述', '角色对话'].map((t, i) => btn('format:' + i, t, i === o.mode ? 'on' : '')).join('')}</div>
 <h2>${esc(o.prompt)}</h2>
 ${o.messages.map((msg, i) => '<p class="note">' + (i % 2 ? '陪练　' : '我　') + esc(msg) + '</p>').join('')}
 <textarea id="story" placeholder="先开口说一遍，再输入你的英文…">${esc(o.input)}</textarea>
 <div class="row wrapline">${btn('sample', '查看参考', 'light')}</div>
 <p id="feedback">${esc(o.reply)}</p>
 ${o.sample ? '<div class="note">参考表达　' + esc(o.mode === 1 ? l.en : o.example || l.en) + '</div>' : ''}
 <h3>这次表达得怎么样？</h3><p>按意思是否完整、搭配是否自然自评。看过参考会记为使用提示。</p><div class="row">${btn('assess:1', '能说出来', 'primary', 'check')}${btn('assess:0', '还需练习', 'light', 'refresh')}</div></section></div>`;
}
function setFormat(n) {
  let l = line(),
    k = outputState.c?.k || keyOf(l),
    other = outputState.c && norm(k) !== norm(l.key);
  outputState = {
    c: outputState.c,
    mode: +n,
    messages: [],
    example: other ? '' : l.example,
    prompt: [
      (!other && l.task) || '换一个生活场景，用 “' + k + '” 造一句话。',
      '不用字幕，用一到三句话复述这段素材，加入一个你记得的细节。',
      '围绕「' + (l.scene || mat().tag) + '」用英语开启一段对话。',
    ][+n],
  };
  outputPage();
}
async function feedback(chat) {
  let o = outputState;
  o.input = $('#story').value.trim();
  if (!o.input && !o.messages.length) return toast('请先写下你的回答');
  if (o.wait) return;
  o.wait = true;
  $('#feedback').textContent = '本机模型思考中…';
  try {
    let { reply } = await api('assist', {
      task: chat ? 'chat' : 'feedback',
      model: S.model,
      data: { task: o.prompt, dialogue: o.messages, answer: o.input, target: o.c?.k || keyOf(line()) },
    });
    if (chat) {
      o.messages.push(o.input, reply);
      o.input = '';
    } else {
      o.reply = reply.replaceAll('**', '');
      o.assisted = true;
    }
    if (page === 'output' && o === outputState) outputPage();
  } finally {
    o.wait = false;
    if ($('#feedback')?.textContent === '本机模型思考中…') $('#feedback').textContent = '';
  }
}
function assess(v) {
  let o = outputState,
    input = [...o.messages.filter((x, i) => !(i % 2)), $('#story').value].join(' ').trim();
  if (!input && +v) return toast('请先记录你的回答');
  let c = o.c || addCard(ref(), null, null, '表达', false),
    hint = o.assisted || o.sample ? 5 : 0;
  let grade = schedule(c, 'speak', +v === 1, hint, 15000, false);
  event('attempt', {
    r: ref(),
    card: c.id,
    skill: 'speak',
    ok: +v === 1,
    hint,
    kind: '主动表达',
    grade,
    input,
    comment: o.reply,
    dialogue: o.messages,
    due: c.due,
  });
  go('knowledge');
  toast('已保存表达 · ' + c.due + ' 复习');
}
Object.assign(actions, {
  output: (c) => {
    if (recording) return toast('请先结束录音');
    close();
    stop();
    page = 'output';
    outputState = { c };
    nav();
    setFormat(0);
    window.scrollTo(0, 0);
  },
  format: setFormat,
  talk: () => feedback(true),
  feedback: () => feedback(false),
  assess,
  sample: () => {
    outputState.input = $('#story').value;
    outputState.sample = true;
    outputPage();
  },
});
function report() {
  const es = S.events.filter((e) => e.date >= today(1 - period) && (!reportId || e.mid === reportId)),
    as = es.filter((e) => e.t === 'attempt' && !e.retry);
  let seen = new Set(),
    first = S.events.filter((e) => {
      if (e.t !== 'mark' || seen.has(e.r) || e.v === 5 || e.assisted || !mat(e.mid).src) return false;
      seen.add(e.r);
      return es.includes(e);
    });
  let rates = (a) => percent(a.filter((e) => e.ok && !e.hint).length, a.length);
  const blocks = [
    ['首次盲听自评听懂', percent(first.filter((e) => e.v === 1).length, first.length), first.length + ' 句'],
    [
      '独立答对',
      rates(as.filter((e) => e.skill !== 'speak')),
      as.filter((e) => e.skill !== 'speak').length + ' 题',
    ],
    [
      '到期回忆',
      rates(as.filter((e) => e.kind === '到期复习')),
      as.filter((e) => e.kind === '到期复习').length + ' 题',
    ],
    [
      '主动表达自评',
      rates(as.filter((e) => e.skill === 'speak')),
      as.filter((e) => e.skill === 'speak').length + ' 次',
    ],
  ];
  const series = Array.from({ length: period }, (_, i) => {
    let date = today(i + 1 - period);
    return { date, count: as.filter((e) => e.date === date).length, seconds: S.times[date] || 0 };
  });
  const max = Math.max(1, ...series.map((x) => (reportId ? x.count : x.seconds)));
  let weak = weakRefs().filter((r) => !reportId || split(r)[0] === reportId);
  main.innerHTML =
    title(
      '学习报告',
      '',
      `<div class="row"><select id="reportMat">${options([['', '全部素材'], ...S.materials.map((m) => [m.id, m.title])], reportId)}</select><select id="period">${options(
        [7, 30, 90].map((n) => [n, '近 ' + n + ' 天']),
        period,
      )}</select></div>`,
    ) +
    `${diagnosisReport(es)}<div class="stats">${blocks.map(([k, v, t]) => `<section class="panel"><span class="muted">${k}</span><h1>${v}</h1><small>${t}</small></section>`).join('')}</div>
 <section class="panel spaced"><div class="between"><h2>${reportId ? '答题次数' : '有效学习时间'}</h2><b>${reportId ? as.length + ' 次' : Math.floor(sum(series.map((e) => e.seconds)) / 60) + ' 分钟'}</b></div>
 <div class="chart">${series.map((e) => `<i title="${e.date}　${e.count} 次${reportId ? '' : ' · ' + e.seconds + ' 秒'}" style="height:${(100 * (reportId ? e.count : e.seconds)) / max}%"></i>`).join('')}</div><div class="between"><small>${series[0].date}</small><small>今天</small></div>
 <p>独立答对只计首次作答且未使用提示的客观题。横向比较时，尽量选择语速和难度相近的素材。</p></section>
 <div class="cols spaced"><section class="panel"><h2>当前听力盲区 · ${weak.length}</h2>
 ${
   [...reasons, '未分类']
     .map((t) => [t, weak.filter((r) => (S.marks[r].reason || '未分类') === t).length])
     .filter((a) => a[1])
     .map(([t, n]) => `<p>${t} · ${n} 句</p>${bar((100 * n) / weak.length)}`)
     .join('') || '<p>标记「大概懂」或「没听懂」后，这里会汇总原因。</p>'
 }
 ${weak.length ? btn('reportWeak', '练习这些句子', 'soft spaced') : ''}</section><section class="panel"><h2>最近练习</h2>${
   as
     .slice(-6)
     .reverse()
     .map((e) =>
       btn(
         'source:' + e.r,
         '<small>' + e.date.slice(5) + '</small>' + esc(e.kind) + ' · ' + esc(e.grade),
         'route',
       ),
     )
     .join('') || '<p>完成一组练习后，在这里回看答题表现。</p>'
 }</section></div>`;
  $('#reportMat').onchange = (e) => {
    reportId = e.target.value;
    report();
  };
  $('#period').onchange = (e) => {
    period = +e.target.value;
    report();
  };
  actions.reportWeak = () => trainRefs(weak);
}
