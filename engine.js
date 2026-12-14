/* Расчёт заявки: те же правила, что в листе «Расчёт» таблицы.
   Работает и в браузере (глобальный Engine), и в Node (module.exports). */
(function (root) {
  'use strict';

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false, i = 0, c;
    text = String(text).replace(/^﻿/, '');
    while (i < text.length) {
      c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
          q = false; i++; continue;
        }
        cell += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === ',') { row.push(cell); cell = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
      cell += c; i++;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function colIndex(letters) {
    var n = 0;
    for (var i = 0; i < letters.length; i++) n = n * 26 + letters.charCodeAt(i) - 64;
    return n - 1;
  }
  function num(v) {
    if (v === undefined || v === null) return 0;
    var s = String(v).replace(/\s/g, '').replace(',', '.');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function gridCell(grid, letters, row) { // row — номер строки листа (с 1)
    var r = grid[row - 1];
    if (!r) return '';
    var v = r[colIndex(letters)];
    return v === undefined ? '' : String(v).trim();
  }

  /* ---------- Каталог ---------- */
  function buildCatalog(grid) {
    var items = [];
    for (var r = 2; r <= grid.length; r++) {
      var row = grid[r - 1];
      var name = (row[2] || '').trim();
      if (!name) continue;
      items.push({
        row: r,
        n: row[0],
        category: (row[1] || '').trim(),
        name: name,
        unit: (row[3] || '').trim(),
        stock: num(row[4]),
        channel: num(row[5]),
        total: row[6] === '' || row[6] === undefined ? num(row[4]) + num(row[5]) : num(row[6]),
        note: (row[7] || '').trim(),
        track: (row[9] || '').trim().toLowerCase() !== 'нет',
        order: num(row[10])
      });
    }
    var byRow = {}, byName = {};
    items.forEach(function (it) { byRow[it.row] = it; if (!byName[it.name]) byName[it.name] = it; });
    return { items: items, byRow: byRow, byName: byName, grid: grid };
  }

  /* Позиции каталога, на которые опираются автоправила.
     Как и в листе, правила привязаны к строкам каталога; имя нужно для проверки,
     что строка та же. */
  var RULE_ROWS = {
    amp: [10, 'Усилитель Lab Gruppen FP-2400Q'],
    monitor: [9, 'Монитор TurboSound TFM-212'],
    mat: [25, 'Коврик для барабанной установки'],
    drumA: [102, 'Барабанная установка Yamaha Stage Custom'],
    drumB: [103, 'Барабанная установка Sonor Force 507'],
    power: [140, 'Powercon, PowerLink'],
    sp4: [4, 'АС QSC KLA12-Top'],
    sp5: [5, 'Сабвуфер QSC KLA181-Sub'],
    sp7: [7, 'Сабвуфер TurboSound B-18DP-Sub'],
    sp8: [8, 'АС TurboSound NuQ-12 DP-Top'],
    bnc: [141, 'BNC-перемычки'],
    rack4: [90, 'Рэк №4 (4 приёмника G4 + сплиттер)'],
    rack5: [91, 'Рэк №5 (4 приёмника G4 + сплиттер)'],
    battAA: [151, 'Батарейки АА'],
    battAAA: [152, 'Батарейки ААА'],
    p2: [26, 'IEM проводной Behringer P2 (комплект)'],
    tape: [153, 'Тейп чёрный и цветной'],
    bncw: [139, 'Провода BNC'],
    ant: [79, 'Антенна Sennheiser A 2003-UHF'],
    plank: [120, 'Планка'],
    adSen: [155, 'Адаптер MicroDot – miniJack (Sennheiser)'],
    adShu: [156, 'Адаптер MicroDot – TA4F (Shure)'],
    cabJM: [136, 'Кабель Jack 6,3 (угловой) – MiniJack 3,5'],
    shAct: [82, 'Антенна Shure активная'],
    shPas: [83, 'Антенна Shure пассивная'],
    shureHH: [69, 'Р/микрофон Shure ULXD'],
    shureBP: [70, 'Боди-пак Shure ULXD'],
    shureR4: [96, 'Рэк №10 ULXD 4'],
    shureR6: [97, 'Рэк №11 ULXD 6'],
    shureR2: [98, 'Рэк №14 ULXD 2'],
    senAHH: [66, 'Р/микрофон Sennheiser ручка диапазон A'],
    senABP: [72, 'Боди-пак Sennh диапазон A'],
    senABP2: [73, null],
    senPlug: [81, 'Передатчик Sennheiser G4 Evolution Plug-On'],
    senBHH: [68, 'Р/микрофон Sennheiser ручка диапазон B'],
    senBBP: [74, 'Боди-пак Sennh диапазон B'],
    rack1: [87, 'Рэк №1 (4 приёмника G3)'],
    rack2: [88, 'Рэк №2 (4 приёмника G3)'],
    rack7: [93, 'Рэк №7 (2 приёмника G3)'],
    rack4b: [154, 'Рэк Sennheiser 4B + 4A'],
    rxG3: [80, 'Приёмник Sennheiser EM 300 G3'],
    rxG4: [75, 'Приёмник Sennheiser EM 300-500 G4-AW+'],
    iemRx: [77, 'Приёмник IEM Sennheiser EW 300 G3-G-X (боди-пак IEM)'],
    iemR3: [89, 'Рэк №3 (2 IEM)'],
    iemR8: [94, 'Рэк №8 (4 IEM)'],
    iemR9: [95, 'Рэк №9 (4 IEM)'],
    dpaLimit: [56, null]
  };
  var DPA_ROWS = [57, 58, 59, 60, 61, 62, 63, 64];

  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim().toLowerCase(); }

  /* Находит строку для правила; если в этой строке каталога другое имя — пробует найти по имени */
  function resolveRules(cat, warnings) {
    var out = {};
    Object.keys(RULE_ROWS).forEach(function (key) {
      var spec = RULE_ROWS[key], row = spec[0], exp = spec[1];
      var it = cat.byRow[row];
      if (exp && (!it || norm(it.name).indexOf(norm(exp).slice(0, 18)) !== 0)) {
        var alt = null;
        cat.items.forEach(function (x) { if (!alt && norm(x.name) === norm(exp)) alt = x; });
        if (alt) { it = alt; }
        else if (it) {
          warnings.push('Правило расчёта «' + key + '» ждёт позицию «' + exp + '», а в строке ' + row + ' каталога стоит «' + it.name + '». Проверьте расчёт.');
        } else {
          warnings.push('В каталоге нет позиции «' + exp + '» (строка ' + row + ') — автоправило «' + key + '» не сработает.');
        }
      }
      out[key] = it ? it.row : null;
    });
    return out;
  }

  /* ---------- Расчёт ---------- */
  function compute(cat, qty, opts) {
    opts = opts || {};
    var shureAnt = opts.shureAnt || 'active';
    var warnings = [];
    var R = resolveRules(cat, warnings);
    var E = {};
    function get(key) { return R[key] ? (E[R[key]] || 0) : 0; }
    cat.items.forEach(function (it) { E[it.row] = Math.max(0, num(qty[it.name])); });
    // АС и сабвуферы идут только парами: нечётное число округляем вверх
    var pairKeys = ['sp4', 'sp5', 'sp7', 'sp8'], pairs = [];
    pairKeys.forEach(function (k) {
      if (R[k]) { E[R[k]] = Math.ceil((E[R[k]] || 0) / 2) * 2; pairs.push(cat.byRow[R[k]].name); }
    });

    // автоматически добавляемые позиции
    function setMax(key, v) { if (R[key]) E[R[key]] = Math.max(E[R[key]] || 0, v); }
    setMax('amp', Math.ceil(get('monitor') / 4));
    setMax('mat', get('drumA') + get('drumB'));
    setMax('power', (get('sp4') + get('sp5') + get('sp7') + get('sp8') > 0) ? 1 : 0);
    var senAnt = opts.senAnt === 'no' ? 'no' : 'yes', iemAnt = opts.iemAnt === 'no' ? 'no' : 'yes';
    var rackOn = get('rack4') > 0 || get('rack5') > 0 || get('rack4b') > 0;
    var rackExt = rackOn && senAnt !== 'no';
    var rackBoth = get('rack4') > 0 && get('rack5') > 0;
    setMax('bnc', rackBoth ? 2 : 0);
    var shureOn = get('shureR4') + get('shureR6') + get('shureR2') > 0;
    var shureAnt = (opts && opts.shureAnt) || 'active';
    var shureExt = shureOn && shureAnt !== 'none';
    setMax('bncw', (rackExt ? 2 : 0) + (shureExt ? 2 : 0));
    // что подключаем к боди-пакам: DPA -> адаптер MicroDot, инструмент -> кабель Jack–miniJack (Sennheiser)
    var bp = opts.bp || {};
    var nSh = get('shureBP'), nSe = get('senABP') + get('senBBP');
    function cl(v, m) { return Math.max(0, Math.min(m, Math.floor(Number(v) || 0))); }
    var shDpa = cl(bp.shDpa, nSh), shInst = cl(bp.shInst, nSh - shDpa), shHead = cl(bp.shHead, nSh - shDpa - shInst);
    var seDpa = cl(bp.seDpa, nSe), seInst = cl(bp.seInst, nSe - seDpa), seHead = cl(bp.seHead, nSe - seDpa - seInst);
    setMax('adShu', shDpa);
    setMax('adSen', seDpa);
    setMax('cabJM', seInst);
    var bpInfo = { shN: nSh, seN: nSe, shDpa: shDpa, shInst: shInst, shHead: shHead, seDpa: seDpa, seInst: seInst, seHead: seHead,
      shFree: nSh - shDpa - shInst - shHead, seFree: nSe - seDpa - seInst - seHead };
    var iemRacks = get('iemR8') + get('iemR9');
    setMax('ant', (rackExt ? 2 : 0) + (iemAnt !== 'no' ? iemRacks : 0));
    setMax('plank', (rackExt ? 1 : 0) + (shureExt ? 1 : 0));
    setMax('shAct', shureOn && shureAnt === 'active' ? 2 : 0);
    setMax('shPas', shureOn && shureAnt === 'passive' ? 2 : 0);
    var tx = ['senAHH', 'senBHH', 'shureHH', 'shureBP', 'senABP', 'senBBP', 'iemRx', 'senPlug']
      .reduce(function (s, k) { return s + get(k); }, 0);
    if (!opts.atChannel) {   // на канале батарейки и тейп свои — автоматически не добавляем
      setMax('battAA', 2 * tx);
      setMax('battAAA', 2 * get('p2'));
      setMax('tape', 1);
    }

    // со склада / с канала / не хватает
    var calc = cat.items.map(function (it) {
      var e = E[it.row] || 0, f, g;
      if (!it.track) { f = e; g = 0; }
      else if (opts && opts.atChannel) { g = Math.min(e, it.channel); f = Math.min(e - g, it.stock); }
      else { f = Math.min(e, it.stock); g = Math.min(e - f, it.channel); }
      var h = e - f - g;
      return { item: it, total: e, stock: f, channel: g, short: h };
    });

    function pickSorted(filterFn) {
      return calc.filter(filterFn).sort(function (a, b) {
        return (a.item.order - b.item.order) || (a.item.row - b.item.row);
      });
    }
    var warehouse = pickSorted(function (c) { return c.stock > 0 || (c.stock === 0 && c.channel === 0 && c.short > 0); })
      .map(function (c) {
        var note = '';
        if (c.channel === 0 && c.short > 0) note = 'НЕ ХВАТАЕТ ' + c.short + (c.item.note ? ' | ' : '');
        note += c.item.note;
        return { name: c.item.name, qty: c.stock, unit: c.item.unit, note: note };
      });
    // «каб. 66» в каталоге — место на складе, к позициям на канале оно не относится
    function chanNote(t) {
      return String(t || '').split('|').map(function (x) { return x.trim(); })
        .map(function (x) { return x.replace(/(^|[,;]\s*)каб\.\s*\d+\s*(?=[,;]|$)/gi, '$1').replace(/^[,;\s]+|[,;\s]+$/g, ''); })
        .filter(Boolean).join(' | ');
    }
    var channel = pickSorted(function (c) { return c.channel > 0; })
      .map(function (c) {
        var cn = chanNote(c.item.note);
        var parts = [];
        if (c.short > 0) parts.push('НЕ ХВАТАЕТ ' + c.short);
        if (!opts.atChannel) parts.push('проверить занятость');
        if (cn) parts.push(cn);
        var note = parts.join(' | ');
        return { name: c.item.name, qty: c.channel, unit: c.item.unit, note: note };
      });

    // проверки радиосистем
    function sumKeys(keys) { return keys.reduce(function (s, k) { return s + get(k); }, 0); }
    function rackMsg(label, L, M) {
      if (L > M) return label + ': не хватает приёмников (рэков) — ' + (L - M) + ' шт.';
      return '';
    }
    var msg = {};
    msg.N2 = rackMsg('Shure ULXD', sumKeys(['shureHH', 'shureBP']),
      4 * get('shureR4') + 6 * get('shureR6') + 2 * get('shureR2'));
    msg.N3 = rackMsg('Sennheiser, диапазон A', sumKeys(['senAHH', 'senABP', 'senABP2', 'senPlug']),
      4 * get('rack1') + 4 * get('rack2') + 4 * get('rack4') + 4 * get('rack5') + 2 * get('rack7') + 4 * get('rack4b') + get('rxG3'));
    msg.N4 = rackMsg('Sennheiser, диапазон B', sumKeys(['senBHH', 'senBBP']), 4 * get('rack4b') + get('rxG4'));
    var iemL = get('iemRx'), iemM = 2 * get('iemR3') + 4 * get('iemR8') + 4 * get('iemR9');
    msg.N5 = (iemL > 0 && iemM === 0) ? 'IEM: бодипаки без рэка IEM (баз = 0)' : '';
    var dpaL = DPA_ROWS.reduce(function (s, r) { return s + (E[r] || 0); }, 0);
    var lim = R.dpaLimit ? cat.byRow[R.dpaLimit] : null;
    var dpaM = lim ? lim.total : 0;
    msg.N8 = dpaL > dpaM ? 'DPA 4099: микрофонов с креплениями ' + dpaL + ', а всего только ' + dpaM + ' — лишних ' + (dpaL - dpaM) + ' шт.' : '';
    msg.RACK_AUTO = !rackExt ? '' : 'Выбран рэк Sennheiser со сплиттером: автоматически добавлены 2 антенны Sennheiser A 2003-UHF, 2 провода BNC и 1 планка' + (rackBoth ? '; так как выбраны оба рэка — ещё 2 BNC-перемычки между сплиттерами' : '') + '.';
    msg.SHURE_AUTO = !shureOn || shureAnt === 'none' ? '' : 'Выбран рэк Shure: автоматически добавлены 2 антенны Shure ' + (shureAnt === 'active' ? 'активные' : 'пассивные') + ', 2 провода BNC и 1 планка. Чтобы работать на полуволновых, выберите «Без внешних антенн».';
    msg.IEM_AUTO = (iemRacks > 0 && iemAnt !== 'no') ? 'Выбран рэк IEM №8/№9: автоматически добавлено по 1 антенне Sennheiser A 2003-UHF на каждый рэк (' + iemRacks + ' шт.).' : '';
    var bpAdd = [];
    if (shDpa) bpAdd.push(shDpa + ' адаптер(а) MicroDot – TA4F (Shure)');
    if (seDpa) bpAdd.push(seDpa + ' адаптер(а) MicroDot – miniJack (Sennheiser)');
    if (seInst) bpAdd.push(seInst + ' кабель(я) Jack 6,3 – miniJack 3,5');
    msg.BP_AUTO = bpAdd.length ? 'К боди-пакам автоматически добавлено: ' + bpAdd.join(', ') + '.' : '';
    msg.BP_ASK = (bpInfo.shFree > 0 || bpInfo.seFree > 0)
      ? 'Укажите, что подключаете к боди-пакам' + (bpInfo.shFree > 0 ? ' Shure (' + bpInfo.shFree + ' шт.)' : '') + (bpInfo.seFree > 0 ? ' Sennheiser (' + bpInfo.seFree + ' шт.)' : '') + ' — от этого зависят адаптеры и кабели.' : '';
    msg.N3N4 = [msg.N3, msg.N4].filter(Boolean).join(' | ');
    msg.inputErrors = ['N2', 'N3', 'N4', 'N5', 'N8'].map(function (k) { return msg[k]; }).filter(Boolean).join(' | ');
    var shortList = calc.filter(function (c) { return c.short > 0; })
      .map(function (c) { return c.item.name + ' — на ' + c.short + ' шт. больше, чем есть'; });
    msg.shortage = shortList.length ? '⚠ НЕ ХВАТАЕТ: ' + shortList.join('; ') : '';
    msg.channel = (channel.length && !opts.atChannel) ? '⚠ Есть позиции с канала (' + channel.length + ') — проверьте занятость на канале' : '';

    return { bp: bpInfo, warehouse: warehouse, channel: channel, messages: msg, warnings: warnings, calc: calc, pairs: pairs };
  }

  /* ---------- Списки разделов «Ввода» ---------- */
  // позиции, которые заказываются только в составе рэков (в списках для выбора не показываются)
  var RACK_ONLY = /^Приёмник Shure ULXD/i;
  function listFromRefs(cat, refs) {
    var seen = {}, out = [];
    refs.forEach(function (r) {
      for (var row = r[1]; row <= r[2]; row++) {
        var v = gridCell(cat.grid, r[0], row);
        if (v && !seen[v] && !RACK_ONLY.test(v)) { seen[v] = 1; out.push(v); }
      }
    });
    return out;
  }

  var api = {
    parseCSV: parseCSV, buildCatalog: buildCatalog, compute: compute,
    listFromRefs: listFromRefs, num: num
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
