(function () {
  'use strict';

  var CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTIWARPAgTpm8kiqYjSIFcmXoKA3i_nPwx0fpY1cF6x35AcY4YnOqkn7DAxiWLSM7VX0yv4IPf6J3nY/pub?gid=1004&single=true&output=csv';
  var SNAPSHOT_DATE = '09.12.2026';
  var KEY_STATE = 'zayavka.state.v1', KEY_CAT = 'zayavka.catalog.v1';

  var $ = function (id) { return document.getElementById(id); };
  var state = { event: '', person: '', from: '', to: '', qty: {}, shureAnt: 'active', senAnt: 'yes', iemAnt: 'yes', bp: {}, atChannel: false };
  var cat = null, catSource = '', lastCalc = null;
  var searchText = {};

  /* ---------- память устройства ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* без памяти тоже работает */ } }
  function loadState() {
    var raw = lsGet(KEY_STATE);
    if (!raw) return;
    try {
      var s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        state.event = s.event || ''; state.person = s.person || '';
        state.from = s.from || ''; state.to = s.to || '';
        state.qty = s.qty && typeof s.qty === 'object' ? s.qty : {};
        state.bp = s.bp && typeof s.bp === 'object' ? s.bp : {};
        state.shureAnt = ['active', 'passive', 'none'].indexOf(s.shureAnt) >= 0 ? s.shureAnt : 'active';
        state.atChannel = s.atChannel === true;
        state.senAnt = s.senAnt === 'no' ? 'no' : 'yes'; state.iemAnt = s.iemAnt === 'no' ? 'no' : 'yes';
      }
    } catch (e) { /* игнорируем */ }
  }
  function saveState() { lsSet(KEY_STATE, JSON.stringify(state)); }

  /* ---------- каталог ---------- */
  function parseCatalogText(text) {
    var grid = Engine.parseCSV(text);
    if (grid.length < 50 || String(grid[0][2] || '').trim() !== 'Позиция') throw new Error('Это не таблица каталога');
    return Engine.buildCatalog(grid);
  }
  function fmtTime(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString('ru-RU') + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  function fetchCatalog() {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 9000);
    return fetch(CSV_URL, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
  }
  function useCatalog(text, source, ts) {
    cat = parseCatalogText(text);
    catSource = source;
    var el = $('catalog-status');
    el.classList.toggle('warn', source !== 'online');
    if (source === 'online') el.textContent = 'Каталог из таблицы склада, обновлён ' + fmtTime(ts);
    else if (source === 'cache') el.textContent = 'Нет связи с таблицей. Каталог из памяти устройства от ' + fmtTime(ts) + '. Остатки могли измениться.';
    else el.textContent = 'Нет связи с таблицей. Встроенный каталог от ' + SNAPSHOT_DATE + '. Остатки могли измениться.';
  }
  function initCatalog() {
    var cached = lsGet(KEY_CAT), cachedObj = null;
    if (cached) { try { cachedObj = JSON.parse(cached); } catch (e) { cachedObj = null; } }
    // сначала быстро показываем то, что есть, потом обновляем онлайн
    try {
      if (cachedObj && cachedObj.text) useCatalog(cachedObj.text, 'cache', cachedObj.ts);
      else useCatalog(window.CATALOG_SNAPSHOT, 'snapshot', Date.now());
    } catch (e) { useCatalog(window.CATALOG_SNAPSHOT, 'snapshot', Date.now()); }
    renderAll();
    return fetchCatalog().then(function (text) {
      var test = parseCatalogText(text); // проверка
      void test;
      var ts = Date.now();
      lsSet(KEY_CAT, JSON.stringify({ text: text, ts: ts }));
      useCatalog(text, 'online', ts);
      renderAll();
    }).catch(function () { /* остаёмся на том, что показано */ });
  }

  /* ---------- ввод ---------- */
  function sectionLists() {
    return window.SECTIONS.map(function (sec) {
      return {
        title: sec.title, msgs: sec.msgs || [],
        groups: sec.groups.map(function (g) {
          var names = Engine.listFromRefs(cat, g.refs).filter(function (n) { return cat.byName[n]; });
          return { title: g.title, big: g.big, names: names };
        })
      };
    });
  }

  function calcByName() {
    lastCalc = Engine.compute(cat, state.qty, { shureAnt: state.shureAnt, senAnt: state.senAnt, iemAnt: state.iemAnt, bp: state.bp, atChannel: state.atChannel });
    var m = {};
    lastCalc.calc.forEach(function (c) { m[c.item.name] = c; });
    return m;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function itemRow(name, c) {
    var q = state.qty[name] || 0;
    var it = cat.byName[name];
    var row = el('div', 'item' + (q > 0 ? ' on' : ''));
    row.dataset.name = name;
    var main = el('div', 'item-main');
    main.appendChild(el('span', 'item-name', name));
    var meta = el('span', 'item-meta');
    meta.dataset.meta = '1';
    main.appendChild(meta);
    row.appendChild(main);
    var st = el('div', 'stepper');
    var minus = el('button', '', '−'); minus.type = 'button'; minus.setAttribute('aria-label', 'Меньше: ' + name);
    var input = el('input'); input.type = 'number'; input.inputMode = 'numeric'; input.min = '0'; input.value = q || '';
    input.placeholder = '0'; input.setAttribute('aria-label', 'Количество: ' + name);
    var plus = el('button', '', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Больше: ' + name);
    st.appendChild(minus); st.appendChild(input); st.appendChild(plus);
    row.appendChild(st);
    function set(n) { setQty(name, n); input.value = state.qty[name] || ''; }
    var step = isPair(name) ? 2 : 1;
    minus.addEventListener('click', function () { set(Math.max(state.qty[name] || 0, totalOf(name)) - step); });
    plus.addEventListener('click', function () { set(Math.max(state.qty[name] || 0, totalOf(name)) + step); });
    input.addEventListener('change', function () { set(parseInt(input.value, 10) || 0); });
    void it;
    return row;
  }

  function totalOf(name) {
    var c = lastCalc && lastCalc.calc.filter(function (x) { return x.item.name === name; })[0];
    return c ? c.total : 0;
  }
  function isPair(name) { return !!(lastCalc && lastCalc.pairs && lastCalc.pairs.indexOf(name) >= 0); }
  function setQty(name, n) {
    n = Math.max(0, Math.min(999, Math.round(n)));
    if (isPair(name) && n % 2) n += 1;
    if (n) state.qty[name] = n; else delete state.qty[name];
    saveState();
    refreshFast();
  }


  /* ---------- личные пресеты (только на этом устройстве) ---------- */
  var KEY_PRE = 'zayavka.presets.v1';
  function getPresets() {
    try { var a = JSON.parse(lsGet(KEY_PRE) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function putPresets(a) { lsSet(KEY_PRE, JSON.stringify(a)); }
  function preMsg(t, bad) {
    var b = $('pre-msg'); b.hidden = !t; b.textContent = t || '';
    b.className = 'pre-msg' + (bad ? ' bad' : '');
  }
  function fmtShort(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
  }
  function plural(n, a, b, c) {
    var m = n % 100, d = n % 10;
    return (m > 10 && m < 20) ? c : d === 1 ? a : (d >= 2 && d <= 4) ? b : c;
  }
  function renderPresets() {
    var list = $('pre-list'); list.innerHTML = '';
    var ps = getPresets();
    if (!ps.length) { list.appendChild(el('p', 'hint', 'Пока нет сохранённых пресетов.')); return; }
    ps.forEach(function (p, i) {
      var n = Object.keys(p.qty || {}).length;
      var row = el('div', 'pre-item');
      var main = el('div', 'pre-main');
      main.appendChild(el('span', 'pre-name', p.name));
      main.appendChild(el('span', 'pre-meta', n + ' ' + plural(n, 'позиция', 'позиции', 'позиций') + (p.t ? ' · ' + fmtShort(p.t) : '')));
      row.appendChild(main);
      var load = el('button', 'ghost', 'Загрузить'); load.type = 'button';
      var del = el('button', 'ghost', '✕'); del.type = 'button'; del.setAttribute('aria-label', 'Удалить пресет ' + p.name);
      var armedLoad = false, armedDel = false;
      load.addEventListener('click', function () {
        if (Object.keys(state.qty).length && !armedLoad) { armedLoad = true; load.textContent = 'Заменить?'; return; }
        applyPreset(i);
      });
      del.addEventListener('click', function () {
        if (!armedDel) { armedDel = true; del.textContent = 'Удалить?'; return; }
        var a = getPresets(); a.splice(i, 1); putPresets(a); preMsg('Пресет удалён'); renderPresets();
      });
      row.appendChild(load); row.appendChild(del);
      list.appendChild(row);
    });
  }
  function applyPreset(i) {
    var p = getPresets()[i];
    if (!p) return;
    if (!cat) { preMsg('Каталог ещё не загружен — попробуйте через несколько секунд.', true); return; }
    var q = {}, skipped = 0;
    Object.keys(p.qty || {}).forEach(function (name) {
      var n = Math.round(Number(p.qty[name]) || 0);
      if (n > 0 && cat.byName[name]) q[name] = Math.min(999, n); else skipped++;
    });
    state.qty = q;
    state.shureAnt = ['active', 'passive', 'none'].indexOf(p.shureAnt) >= 0 ? p.shureAnt : 'active';
    state.senAnt = p.senAnt === 'no' ? 'no' : 'yes'; state.iemAnt = p.iemAnt === 'no' ? 'no' : 'yes';
    state.bp = p.bp && typeof p.bp === 'object' ? p.bp : {};
    saveState(); renderAll(); show('input');
    var ok = Object.keys(q).length;
    preMsg('Загружено: ' + ok + ' ' + plural(ok, 'позиция', 'позиции', 'позиций') + '.' +
      (skipped ? ' Пропущено ' + skipped + ': таких позиций уже нет в каталоге.' : ''), skipped > 0);
    renderPresets();
  }
  function savePreset() {
    var name = $('pre-name').value.trim();
    if (!name) { preMsg('Введите название пресета.', true); return; }
    if (!Object.keys(state.qty).length) { preMsg('Сначала выберите позиции — сохранять пока нечего.', true); return; }
    var a = getPresets(), item = {
      name: name, qty: JSON.parse(JSON.stringify(state.qty)), shureAnt: state.shureAnt, senAnt: state.senAnt, iemAnt: state.iemAnt,
      bp: JSON.parse(JSON.stringify(state.bp || {})), t: new Date().toISOString()
    };
    var idx = -1; a.forEach(function (x, i) { if (x.name.toLowerCase() === name.toLowerCase()) idx = i; });
    if (idx >= 0) a[idx] = item; else a.push(item);
    putPresets(a);
    $('pre-name').value = '';
    preMsg(idx >= 0 ? 'Пресет «' + name + '» обновлён.' : 'Пресет «' + name + '» сохранён.');
    renderPresets();
  }
  function exportPresets() {
    var a = getPresets();
    if (!a.length) { preMsg('Нечего сохранять: пресетов пока нет.', true); return; }
    var blob = new Blob([JSON.stringify({ app: 'babochka', v: 1, presets: a }, null, 1)], { type: 'application/json' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob); link.download = 'Бабочка-пресеты.json';
    document.body.appendChild(link); link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 1000);
    preMsg('Файл сохранён. Его можно отправить на другое устройство и загрузить там кнопкой «Загрузить из файла».');
  }
  function importPresets(file) {
    if (!file) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var d = JSON.parse(String(rd.result)), inc = Array.isArray(d) ? d : d.presets;
        if (!Array.isArray(inc)) throw new Error('формат');
        var a = getPresets(), added = 0;
        inc.forEach(function (p) {
          if (!p || typeof p.name !== 'string' || !p.name.trim() || !p.qty || typeof p.qty !== 'object') return;
          var item = { name: p.name.trim().slice(0, 60), qty: p.qty, shureAnt: p.shureAnt, senAnt: p.senAnt === 'no' ? 'no' : 'yes', iemAnt: p.iemAnt === 'no' ? 'no' : 'yes', bp: p.bp && typeof p.bp === 'object' ? p.bp : {}, t: p.t || new Date().toISOString() };
          var idx = -1; a.forEach(function (x, i) { if (x.name.toLowerCase() === item.name.toLowerCase()) idx = i; });
          if (idx >= 0) a[idx] = item; else a.push(item);
          added++;
        });
        putPresets(a);
        preMsg(added ? 'Из файла загружено пресетов: ' + added + '.' : 'В файле не нашлось пресетов.', !added);
        renderPresets();
      } catch (e) { preMsg('Не удалось прочитать файл: это не файл пресетов «Бабочки».', true); }
      $('pre-import').value = '';
    };
    rd.readAsText(file);
  }

  function renderAll() {
    $('f-event').value = state.event; $('f-person').value = state.person;
    $('f-from').value = state.from; $('f-to').value = state.to;
    $('f-where').checked = state.atChannel;
    var host = $('sections');
    var open = {};
    Array.prototype.forEach.call(host.querySelectorAll('details.sec'), function (d) { open[d.dataset.i] = d.open; });
    host.innerHTML = '';
    sectionLists().forEach(function (sec, i) {
      var d = el('details', 'sec'); d.dataset.i = i;
      if (open[i]) d.open = true;
      var s = el('summary');
      s.appendChild(el('span', 'sec-title', (i + 1) + '. ' + sec.title));
      var badge = el('span', 'badge'); badge.dataset.badge = i; badge.hidden = true;
      s.appendChild(badge);
      d.appendChild(s);
      var body = el('div', 'sec-body');
      sec.msgs.forEach(function (key) {
        if (key === 'SHURE_ANT' || key === 'SHURE_AUTO' || key === 'RACK_AUTO' || key === 'IEM_AUTO') return;
        var m = el('div', 'sec-msg'); m.dataset.msg = key; m.hidden = true; body.appendChild(m);
      });
      sec.groups.forEach(function (g, gi) {
        if (g.title) body.appendChild(el('div', 'grp-title', g.title));
        if (g.big) body.appendChild(bigGroup(i + '-' + gi, g));
        else g.names.forEach(function (n) { body.appendChild(itemRow(n)); });
        if (g.title.indexOf('Shure ULXD') === 0) {
        }
      });
      d.appendChild(body);
      d._names = [].concat.apply([], sec.groups.map(function (g) { return g.names; }));
      host.appendChild(d);
    });
    makeAntBlocks();
    makeBpBlocks();
    refreshFast();
  }

  // вопрос «что подключаем к боди-пакам» — под первым выбранным боди-паком своей марки
  var BP_ROWS = { sh: { rows: [70], label: 'Shure' }, se: { rows: [72, 74], label: 'Sennheiser' } };
  var bpBlocks = {};
  function makeBpBlocks() {
    bpBlocks = {};
    Object.keys(BP_ROWS).forEach(function (pre) {
      bpBlocks[pre] = [];
      Array.prototype.forEach.call(document.querySelectorAll('#sections .item'), function (row) {
        if (row.closest('[data-big]')) return;
        var it = cat.byName[row.dataset.name];
        if (!it || BP_ROWS[pre].rows.indexOf(it.row) < 0) return;
        var box = bpSelector(pre, BP_ROWS[pre].label);
        row.parentNode.insertBefore(box, row.nextSibling);
        bpBlocks[pre].push({ row: row, box: box });
      });
    });
  }
  function placeBpBlocks() {
    Object.keys(bpBlocks).forEach(function (pre) {
      var host = null;
      bpBlocks[pre].forEach(function (e) { if (!host && (state.qty[e.row.dataset.name] || 0) > 0) host = e.row; });
      bpBlocks[pre].forEach(function (e) { e.box._show = e.row === host; });
    });
  }
  var BP_KINDS = [['Dpa', 'Микрофон DPA'], ['Head', 'Гарнитура'], ['Inst', 'Инструмент']];
  function bpSelector(pre, label) {
    var box = el('div', 'bp-sel'); box.dataset.pre = pre; box.hidden = true;
    box.appendChild(el('div', 'grp-title', 'Что подключаем к боди-пакам ' + label + '?'));
    var info = el('div', 'bp-info'); info.dataset.bpinfo = pre; box.appendChild(info);
    BP_KINDS.forEach(function (k) {
      var key = pre + k[0], row = el('div', 'bp-row');
      row.appendChild(el('span', 'bp-lbl', k[1]));
      var st = el('div', 'stepper');
      var m = el('button', '', '−'), pl = el('button', '', '+'), inp = el('input');
      m.type = pl.type = 'button'; inp.type = 'number'; inp.min = '0'; inp.inputMode = 'numeric'; inp.placeholder = '0';
      inp.dataset.bpkey = key;
      function put(n) { n = Math.max(0, Math.min(99, Math.round(n) || 0)); if (n) state.bp[key] = n; else delete state.bp[key]; saveState(); refreshFast(); }
      m.addEventListener('click', function () { put((state.bp[key] || 0) - 1); });
      pl.addEventListener('click', function () { put((state.bp[key] || 0) + 1); });
      inp.addEventListener('change', function () { put(parseInt(inp.value, 10) || 0); });
      st.appendChild(m); st.appendChild(inp); st.appendChild(pl); row.appendChild(st); box.appendChild(row);
    });
    box.appendChild(el('div', 'hint', 'Микрофон DPA: добавится адаптер MicroDot. Гарнитура: ничего. Инструмент: ' + (pre === 'se' ? 'добавится кабель Jack – miniJack.' : 'для Shure кабель автоматически не добавляется.')));
    return box;
  }

  // блоки вопроса про внешние антенны: появляются под первым выбранным рэком своей группы
  var ANT_KINDS = {
    shure: { rows: [96, 97, 98], key: 'shureAnt', radio: 'shant', msg: 'SHURE_AUTO', title: 'Антенны Shure (добавляются к рэку Shure)',
      opts: [['active', 'Активные'], ['passive', 'Пассивные'], ['none', 'Без внешних антенн (полуволновые)']] },
    sen: { rows: [90, 91, 154], key: 'senAnt', radio: 'senant', msg: 'RACK_AUTO', title: 'Внешние антенны для рэка Sennheiser со сплиттером',
      opts: [['yes', 'Нужны: 2 антенны A 2003-UHF, 2 провода BNC и планка'], ['no', 'Без внешних антенн']] },
    iem: { rows: [94, 95], key: 'iemAnt', radio: 'iemant', msg: 'IEM_AUTO', title: 'Внешняя антенна для рэка IEM с комбайнером',
      opts: [['yes', 'Нужна: 1 антенна A 2003-UHF на каждый рэк'], ['no', 'Без внешних антенн']] }
  };
  var antBlocks = {};
  // у каждого рэка своей группы заранее есть свой (скрытый) блок под строкой; показывается один — под первым выбранным рэком
  function makeAntBlocks() {
    antBlocks = {};
    Object.keys(ANT_KINDS).forEach(function (k) {
      var K = ANT_KINDS[k]; antBlocks[k] = [];
      Array.prototype.forEach.call(document.querySelectorAll('#sections .item'), function (row) {
        if (row.closest('[data-big]')) return;
        var it = cat.byName[row.dataset.name];
        if (!it || K.rows.indexOf(it.row) < 0) return;
        var box = el('div', 'shure-sel'); box.hidden = true; box.style.display = 'none';
        box.appendChild(el('div', 'grp-title', K.title));
        K.opts.forEach(function (o) {
          var l = el('label', 'radio'), r = el('input'); r.type = 'radio'; r.value = o[0]; r.dataset.ant = k;
          r.checked = state[K.key] === o[0];
          r.addEventListener('change', function () { if (!r.checked) return; state[K.key] = o[0]; saveState(); refreshFast(); });
          l.appendChild(r); l.appendChild(el('span', '', ' ' + o[1])); box.appendChild(l);
        });
        var sm = el('div', 'sec-msg'); sm.dataset.msg = K.msg; sm.hidden = true; box.appendChild(sm);
        row.parentNode.insertBefore(box, row.nextSibling);
        antBlocks[k].push({ row: row, box: box });
      });
    });
  }
  function placeAntBlocks() {
    Object.keys(ANT_KINDS).forEach(function (k) {
      var K = ANT_KINDS[k], list = antBlocks[k] || [], host = null;
      list.forEach(function (e) { if (!host && (state.qty[e.row.dataset.name] || 0) > 0) host = e.row; });
      list.forEach(function (e) {
        var show = e.row === host;
        e.box.hidden = !show; e.box.style.display = show ? '' : 'none';
        Array.prototype.forEach.call(e.box.querySelectorAll('input'), function (r) { r.checked = state[K.key] === r.value; });
      });
    });
  }

  function bigGroup(key, g) {
    var wrap = el('div');
    var box = el('div', 'search-box');
    var inp = el('input'); inp.type = 'search'; inp.placeholder = 'Найти позицию…'; inp.value = searchText[key] || '';
    inp.setAttribute('aria-label', 'Поиск по каталогу');
    box.appendChild(inp); wrap.appendChild(box);
    var list = el('div'); wrap.appendChild(list);
    function draw() {
      list.innerHTML = '';
      var q = inp.value.trim().toLowerCase();
      searchText[key] = inp.value;
      var selected = g.names.filter(function (n) { return state.qty[n]; });
      var found = q ? g.names.filter(function (n) { return n.toLowerCase().indexOf(q) >= 0 && !state.qty[n]; }).slice(0, 25) : [];
      if (selected.length) { list.appendChild(el('div', 'grp-title', 'Выбрано')); selected.forEach(function (n) { list.appendChild(itemRow(n)); }); }
      if (q) {
        list.appendChild(el('div', 'grp-title', found.length ? 'Найдено' : 'Ничего не найдено'));
        found.forEach(function (n) { list.appendChild(itemRow(n)); });
      } else if (!selected.length) list.appendChild(el('p', 'hint', 'Введите часть названия, чтобы найти нужную позицию из всего каталога.'));
      refreshFast();
    }
    inp.addEventListener('input', draw);
    wrap._redraw = draw;
    wrap.dataset.big = key;
    draw();
    return wrap;
  }

  function refreshFast() {
    if (!cat) return;
    var byName = calcByName();
    // строки позиций
    Array.prototype.forEach.call(document.querySelectorAll('#sections .item'), function (row) {
      var name = row.dataset.name, q = state.qty[name] || 0, c = byName[name], it = cat.byName[name];
      var tot = c ? c.total : q, auto = tot > q;
      row.classList.toggle('on', tot > 0);
      row.classList.toggle('auto', auto);
      var inp = row.querySelector('input');
      if (document.activeElement !== inp) inp.value = q || '';
      inp.placeholder = auto ? String(tot) : '0';
      var meta = row.querySelector('[data-meta]');
      var txt = it && it.track ? 'склад ' + it.stock + ' · канал ' + it.channel : 'без учёта остатков';
      if (isPair(name)) txt += ' · только парами (2, 4, 6…)';
      if (auto) txt += ' · ✓ уже добавлено автоматически: ' + tot + ' — дополнительно брать не нужно';
      var over = c && c.short > 0 && q > 0;
      if (over) txt += ' · не хватает ' + c.short;
      meta.textContent = txt;
      row.classList.toggle('over', !!over);
    });
    // значки разделов
    Array.prototype.forEach.call(document.querySelectorAll('#sections details.sec'), function (d) {
      var n = (d._names || []).filter(function (x) { return state.qty[x]; }).length;
      var b = d.querySelector('.badge');
      b.hidden = !n; b.textContent = n;
    });
    // что подключаем к боди-пакам
    var bpi = lastCalc.bp;
    placeBpBlocks();
    Array.prototype.forEach.call(document.querySelectorAll('.bp-sel'), function (b) {
      var pre = b.dataset.pre, n = bpi[pre + 'N'];
      b.hidden = !(n && b._show);
      if (!n || !b._show) return;
      ['Dpa', 'Head', 'Inst'].forEach(function (k) {
        var inp = b.querySelector('input[data-bpkey=' + pre + k + ']');
        if (document.activeElement !== inp) inp.value = bpi[pre + k] || '';
      });
      var free = bpi[pre + 'Free'];
      var t = el('span', '', 'Боди-паков: ' + n + (free > 0 ? ' · не указано: ' + free : ' · всё указано ✓'));
      var info = b.querySelector('[data-bpinfo=' + pre + ']'); info.innerHTML = ''; info.appendChild(t);
      info.className = 'bp-info' + (free > 0 ? ' ask' : '');
    });
    // переключатель антенн Shure: только при выбранном рэке Shure
    placeAntBlocks();
    // сообщения в разделах
    var m = lastCalc.messages;
    Array.prototype.forEach.call(document.querySelectorAll('#sections .sec-msg'), function (box) {
      var t = box.dataset.msg === 'N3N4' ? m.N3N4 : m[box.dataset.msg];
      box.hidden = !t; box.textContent = t ? (/_AUTO$/.test(box.dataset.msg) ? 'ℹ ' : '⚠ ') + t : '';
      box.classList.toggle('info', /_AUTO$/.test(box.dataset.msg));
    });
    var count = Object.keys(state.qty).length;
    var bar = count ? 'Выбрано позиций: ' + count : 'Позиции не выбраны';
    if (m.inputErrors) bar += ' · ⚠ проверьте ввод';
    if (m.BP_AUTO) bar += ' · ℹ ' + m.BP_AUTO.replace(/^К боди-пакам автоматически добавлено: /, 'к боди-пакам добавлено: ').replace(/\.$/, '');
    if (m.IEM_AUTO) bar += ' · ℹ добавлены антенны для IEM';
    if (m.SHURE_AUTO) bar += ' · ℹ добавлены антенны Shure, провода BNC и планка';
    if (m.RACK_AUTO) bar += ' · ℹ добавлены антенны, провода BNC и планка';
    $('bar-text').textContent = bar;
  }

  /* ---------- просмотр и экспорт ---------- */
  function fmtDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
  }
  function reqData() {
    var r = Engine.compute(cat, state.qty, { shureAnt: state.shureAnt, senAnt: state.senAnt, iemAnt: state.iemAnt, bp: state.bp, atChannel: state.atChannel });
    return {
      event: state.event.trim(), person: state.person.trim(),
      dateFrom: fmtDate(state.from), dateTo: fmtDate(state.to), where: state.atChannel ? 'ЕС (на канале)' : 'Выезд',
      warehouse: r.warehouse, channel: r.channel, result: r
    };
  }
  function fileName(d) {
    function clean(t) { return String(t || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim(); }
    var m = /^(\d{2})\.(\d{2})\.\d{2}(\d{2})$/.exec(d.dateFrom || '');
    var parts = [];
    if (m) parts.push(m[1] + '.' + m[2] + '.' + m[3]);
    if (clean(d.event)) parts.push(clean(d.event));
    if (clean(d.person)) parts.push(clean(d.person));
    var base = parts.length ? parts.join(' ') : 'Заявка';
    return base.slice(0, 100).trim() + '.docx';
  }
  function textVersion(d) {
    var L = ['Заявка на оборудование со склада ХПЧ', '',
      'Мероприятие, локация: ' + d.event, 'Место работы: ' + d.where, 'Ответственный: ' + d.person,
      'Дата получения: ' + d.dateFrom, 'Дата возврата: ' + d.dateTo, '', 'СО СКЛАДА'];
    d.warehouse.forEach(function (r, i) { L.push((i + 1) + '. ' + r.name + ' — ' + r.qty + ' ' + r.unit + (r.note ? ' (' + r.note + ')' : '')); });
    if (d.channel.length) {
      L.push('', 'С КАНАЛА');
      d.channel.forEach(function (r, i) { L.push((i + 1) + '. ' + r.name + ' — ' + r.qty + ' ' + r.unit + (r.note ? ' (' + r.note + ')' : '')); });
    }
    return L.join('\n');
  }
  function makeBlob(d) {
    var doc = DocxExport.build(window.docx, d);
    return window.docx.Packer.toBlob(doc);
  }

  function msgBox(cls, title, text) {
    var b = el('div', 'msg ' + cls);
    b.appendChild(el('strong', '', title));
    b.appendChild(document.createTextNode(text));
    return b;
  }

  function tableEl(title, rows, mark) {
    var w = el('div');
    w.appendChild(el('div', 'tbl-title', title));
    var wrap = el('div', 'tbl-wrap');
    var t = el('table');
    var h = el('tr');
    ['№', 'Позиция', 'Шт.', 'Ед.', 'Примечание'].forEach(function (x) { h.appendChild(el('th', '', x)); });
    t.appendChild(h);
    rows.forEach(function (r, i) {
      var tr = el('tr');
      tr.appendChild(el('td', 'c', String(i + 1)));
      tr.appendChild(el('td', '', r.name));
      tr.appendChild(el('td', 'c', String(r.qty)));
      tr.appendChild(el('td', 'c', r.unit));
      tr.appendChild(el('td', '', r.note));
      t.appendChild(tr);
    });
    wrap.appendChild(t); w.appendChild(wrap);
    return w;
  }

  function renderReview() {
    var d = reqData(), r = d.result, host = $('review');
    host.innerHTML = '';
    if (!d.warehouse.length && !d.channel.length) {
      host.appendChild(msgBox('warn', 'Заявка пуста', 'Вернитесь и выберите позиции.'));
      return;
    }
    var missing = [];
    if (!d.event) missing.push('мероприятие');
    if (!d.person) missing.push('ответственный');
    if (!d.dateFrom) missing.push('дата получения');
    if (!d.dateTo) missing.push('дата возврата');
    if (missing.length) host.appendChild(msgBox('warn', 'Не заполнено', missing.join(', ') + '.'));
    if (r.messages.inputErrors) host.appendChild(msgBox('err', 'Проверьте ввод', r.messages.inputErrors));
    if (r.messages.shortage) host.appendChild(msgBox('warn', 'Не хватает на складе и на канале', r.messages.shortage.replace(/^⚠ НЕ ХВАТАЕТ: /, '')));
    if (r.messages.channel) host.appendChild(msgBox('info', 'Позиции с канала', 'Проверьте занятость на канале: ' + d.channel.length + ' поз.'));
    if (r.warnings.length) host.appendChild(msgBox('warn', 'Каталог изменился', r.warnings.join(' ')));

    var sheet = el('div', 'sheet');
    sheet.appendChild(el('h2', '', 'Заявка на оборудование со склада ХПЧ'));
    var dl = el('dl', 'meta');
    [['Мероприятие, локация:', d.event], ['Место работы:', d.where], ['Ответственный:', d.person], ['Дата получения:', d.dateFrom], ['Дата возврата:', d.dateTo]]
      .forEach(function (p) { dl.appendChild(el('dt', '', p[0])); dl.appendChild(el('dd', '', p[1])); });
    sheet.appendChild(dl);
    sheet.appendChild(tableEl('СО СКЛАДА', d.warehouse, 'Отметка склада'));
    if (d.channel.length) sheet.appendChild(tableEl('С КАНАЛА', d.channel, 'Отметка канала'));
    sheet.appendChild(el('p', 'sig', 'Оборудование получил в исправном состоянии ______________ (Фамилия и подпись)'));
    host.appendChild(sheet);

    var act = el('div', 'actions');
    var canShare = !!(navigator.canShare && navigator.share);
    var b1 = el('button', 'primary', canShare ? 'Отправить файл Word…' : 'Скачать файл Word (.docx)');
    b1.type = 'button';
    var b2 = el('button', 'ghost', 'Скачать .docx'); b2.type = 'button';
    var b3 = el('button', 'ghost', 'Скопировать текстом'); b3.type = 'button';
    var note = el('p', 'hint'); note.setAttribute('role', 'status');
    function say(t) { note.textContent = t; }
    function download() {
      return makeBlob(d).then(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = fileName(d);
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        say('Файл «' + fileName(d) + '» подготовлен.');
      });
    }
    b1.addEventListener('click', function () {
      makeBlob(d).then(function (blob) {
        var file = new File([blob], fileName(d), { type: blob.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        if (canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], title: fileName(d) }).catch(function (e) { if (e && e.name !== 'AbortError') return download(); });
        }
        return download();
      }).catch(function () { say('Не удалось собрать файл. Попробуйте ещё раз.'); });
    });
    b2.addEventListener('click', function () { download().catch(function () { say('Не удалось собрать файл.'); }); });
    b3.addEventListener('click', function () {
      var t = textVersion(d);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { say('Текст скопирован.'); }, function () { say('Не удалось скопировать.'); });
      } else say('Копирование недоступно в этом браузере.');
    });
    act.appendChild(b1);
    if (canShare) act.appendChild(b2);
    act.appendChild(b3); act.appendChild(note);
    host.appendChild(act);
  }

  function show(view) {
    $('view-input').hidden = view !== 'input';
    $('view-review').hidden = view !== 'review';
    $('bar').hidden = view !== 'input';
    if (view === 'review') renderReview();
    window.scrollTo(0, 0);
  }

  /* ---------- события ---------- */
  function bind() {
    [['f-event', 'event'], ['f-person', 'person'], ['f-from', 'from'], ['f-to', 'to']].forEach(function (p) {
      $(p[0]).addEventListener('input', function () { state[p[1]] = this.value; saveState(); });
    });
    $('f-where').addEventListener('change', function () { state.atChannel = this.checked; saveState(); refreshFast(); });
    $('f-event').addEventListener('input', function () {
      // слово «ЕС» в названии мероприятия само ставит галку (снять можно вручную)
      if (!state.atChannel && /(^|[^a-zа-яё0-9])(ес|ec)([^a-zа-яё0-9]|$)/i.test(this.value)) {
        state.atChannel = true; $('f-where').checked = true; saveState(); refreshFast();
      }
    });
    $('f-from').addEventListener('change', function () {
      if (!state.to) { state.to = state.from; $('f-to').value = state.to; saveState(); }
    });
    $('btn-open').addEventListener('click', function () { show('review'); });
    $('btn-back').addEventListener('click', function () { show('input'); });
    $('btn-help').addEventListener('click', function () { $('help').hidden = false; });
    $('help-close').addEventListener('click', function () { $('help').hidden = true; });
    $('btn-presets').addEventListener('click', function () { preMsg(''); renderPresets(); $('presets').hidden = false; });
    $('pre-close').addEventListener('click', function () { $('presets').hidden = true; });
    $('pre-save').addEventListener('click', savePreset);
    $('pre-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') savePreset(); });
    $('pre-export').addEventListener('click', exportPresets);
    $('pre-import').addEventListener('change', function () { importPresets(this.files && this.files[0]); });
    $('btn-new').addEventListener('click', function () { $('confirm').hidden = false; });
    $('confirm-no').addEventListener('click', function () { $('confirm').hidden = true; });
    $('confirm-yes').addEventListener('click', function () {
      state.event = ''; state.from = ''; state.to = ''; state.atChannel = false; state.qty = {}; searchText = {};
      saveState(); $('confirm').hidden = true; renderAll(); show('input');
    });
  }

  loadState();
  bind();
  $('bar').hidden = false;
  initCatalog();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
