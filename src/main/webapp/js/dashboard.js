// Analytics dashboard: draws every chart from the JSON the server embeds in #dashData.
// Plain SVG and DOM, no chart library and no network requests. All text from the data
// is written with textContent, so student and subject names cannot inject markup.
(function () {
  'use strict';

  var node = document.getElementById('dashData');
  if (!node) return;

  var data = JSON.parse(node.textContent);
  var ctx = node.getAttribute('data-ctx') || '';
  var PASS = data.summary.passMark;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var GRADE_COLORS = {
    'O': '#2ea043', 'A+': '#58a6ff', 'A': '#a371f7', 'B+': '#38bdf8',
    'B': '#e3b341', 'C': '#fb923c', 'D': '#f472b6', 'F': '#ff4d4d'
  };
  var SERIES = {
    average: { label: 'Average', cls: 's-avg' },
    highest: { label: 'Highest', cls: 's-high' },
    lowest: { label: 'Lowest', cls: 's-low' },
    passRate: { label: 'Pass rate', cls: 's-pass' }
  };

  var state = { subject: '', band: -1, metric: 'all' };

  // ---------- small helpers ----------

  function $(id) { return document.getElementById(id); }

  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function h(tag, cls, text, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function s(tag, attrs, parent, text) {
    var e = document.createElementNS(SVG_NS, tag);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function pct(v) { return v.toFixed(1) + '%'; }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function shorten(t, n) { return t.length > n ? t.slice(0, n - 1) + '\u2026' : t; }
  function round1(v) { return Math.round(v * 10) / 10; }

  // ---------- tooltip ----------

  var tip = $('dashTip');

  function placeTip(e) {
    var x = e.clientX + 14, y = e.clientY + 14;
    if (x + tip.offsetWidth > window.innerWidth - 8) x = e.clientX - tip.offsetWidth - 14;
    if (y + tip.offsetHeight > window.innerHeight - 8) y = e.clientY - tip.offsetHeight - 14;
    tip.style.left = Math.max(4, x) + 'px';
    tip.style.top = Math.max(4, y) + 'px';
  }

  function showTip(e, title, body) {
    clear(tip);
    h('strong', null, title, tip);
    if (body) h('span', null, body, tip);
    tip.hidden = false;
    if (e.clientX !== undefined && (e.clientX || e.clientY)) {
      placeTip(e);
    } else if (e.target && e.target.getBoundingClientRect) {   // keyboard focus
      var r = e.target.getBoundingClientRect();
      placeTip({ clientX: r.left + r.width / 2, clientY: r.top });
    }
  }

  function hideTip() { tip.hidden = true; }

  function hover(target, title, body) {
    target.addEventListener('mouseenter', function (e) { showTip(e, title, body); });
    target.addEventListener('mousemove', function (e) { if (!tip.hidden) placeTip(e); });
    target.addEventListener('mouseleave', hideTip);
    target.addEventListener('focus', function (e) { showTip(e, title, body); });
    target.addEventListener('blur', hideTip);
  }

  // ---------- data for the selected view ----------

  // One entry per student that has a value in the selected view, best first.
  function values() {
    var out = [];
    data.students.forEach(function (st) {
      var v = null;
      if (!state.subject) {
        v = st.pct;
      } else {
        st.subjects.forEach(function (sj) {
          if (sj.name.toLowerCase() === state.subject.toLowerCase()) v = sj.pct;
        });
      }
      if (v !== null) out.push({ id: st.id, name: st.name, value: v, rank: st.rank, grade: st.grade });
    });
    if (state.subject) {
      out.sort(function (a, b) { return (b.value - a.value) || a.name.localeCompare(b.name); });
      // dense ranking: tied scores share a rank, next distinct score gets the next rank (1,1,1,2,3)
      var rank = 0, prev = null;
      out.forEach(function (row) {
        if (prev === null || Math.abs(prev - row.value) > 1e-9) rank++;
        row.rank = rank;
        prev = row.value;
      });
    }
    return out;
  }

  function viewLabel() { return state.subject ? state.subject : 'Overall percentage'; }

  // ---------- 1. Performance distribution (histogram) ----------

  function renderHistogram() {
    var host = $('histogram');
    clear(host);
    var vals = values();

    var bands = [];
    for (var i = 0; i < 10; i++) bands.push({ lo: i * 10, hi: i === 9 ? 100 : i * 10 + 9, list: [] });
    vals.forEach(function (v) { bands[Math.min(9, Math.floor(v.value / 10))].list.push(v); });

    var max = 0;
    bands.forEach(function (b) { if (b.list.length > max) max = b.list.length; });
    var step = Math.max(1, Math.ceil(max / 4));
    var yMax = step * 4;

    var W = 640, H = 300, ml = 40, mr = 10, mt = 18, mb = 44;
    var pw = W - ml - mr, ph = H - mt - mb, bw = pw / 10;

    var svg = s('svg', {
      viewBox: '0 0 ' + W + ' ' + H, 'class': 'dc-svg', role: 'img',
      'aria-label': 'Histogram: number of students in each ten-point score range, ' + viewLabel()
    }, host);

    for (var t = 0; t <= 4; t++) {
      var gy = mt + ph - (t * step / yMax) * ph;
      s('line', { x1: ml, x2: W - mr, y1: gy, y2: gy, 'class': 'dc-grid' }, svg);
      s('text', { x: ml - 8, y: gy + 4, 'class': 'dc-tick', 'text-anchor': 'end' }, svg, String(t * step));
    }

    bands.forEach(function (b, idx) {
      var n = b.list.length;
      var x = ml + idx * bw;
      var bh = (n / yMax) * ph;
      var label = b.lo + '\u2013' + b.hi + '%';

      if (n > 0) {
        s('rect', {
          x: x + 5, y: mt + ph - bh, width: bw - 10, height: bh, rx: 4,
          'class': 'dc-bar' + (b.lo < PASS ? ' fail' : '') + (state.band === idx ? ' sel' : '')
        }, svg);
        s('text', { x: x + bw / 2, y: mt + ph - bh - 6, 'class': 'dc-val', 'text-anchor': 'middle' }, svg, String(n));
      }
      s('text', { x: x + bw / 2, y: H - mb + 18, 'class': 'dc-tick', 'text-anchor': 'middle' }, svg, b.lo + '\u2013' + b.hi);

      // Transparent hit area over the whole column: easy to hover, click and tab to.
      var hit = s('rect', {
        x: x, y: mt, width: bw, height: ph, 'class': 'dc-hit', tabindex: 0, role: 'button',
        'aria-label': label + ': ' + plural(n, 'student')
      }, svg);
      hover(hit, label, plural(n, 'student') + (n ? ' \u2013 click for names' : ''));
      hit.addEventListener('click', function () { state.band = state.band === idx ? -1 : idx; renderHistogram(); });
      hit.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.band = state.band === idx ? -1 : idx; renderHistogram(); }
      });
    });

    var px = ml + 4 * bw;   // 40% boundary
    s('line', { x1: px, x2: px, y1: mt - 6, y2: mt + ph, 'class': 'dc-pass' }, svg);
    s('text', { x: px + 5, y: mt + 4, 'class': 'dc-note' }, svg, 'Pass mark ' + PASS + '%');
    s('text', { x: ml + pw / 2, y: H - 6, 'class': 'dc-axis', 'text-anchor': 'middle' }, svg, 'Score range (%)');
    s('text', { x: 12, y: mt + ph / 2, 'class': 'dc-axis', 'text-anchor': 'middle', transform: 'rotate(-90 12 ' + (mt + ph / 2) + ')' }, svg, 'Students');

    var detail = $('bandDetail');
    clear(detail);
    if (state.band < 0) {
      h('p', 'readonly-note', 'Select a bar to see which students scored in that range.', detail);
    } else {
      var b = bands[state.band];
      h('p', 'band-title', b.lo + '\u2013' + b.hi + '%: ' + plural(b.list.length, 'student'), detail);
      var row = h('div', 'name-chips', null, detail);
      b.list.forEach(function (v) {
        var a = h('a', 'name-chip', v.name + ' \u00b7 ' + pct(v.value), row);
        a.href = ctx + '/students?action=view&id=' + encodeURIComponent(v.id);
      });
    }
    $('distView').textContent = viewLabel();
  }

  // ---------- 2. Subject-wise comparison ----------

  function renderSubjectLegend(keys) {
    var host = $('subjectLegend');
    clear(host);
    keys.forEach(function (k) {
      var item = h('span', null, null, host);
      h('i', 'sw ' + SERIES[k].cls, null, item);
      item.appendChild(document.createTextNode(SERIES[k].label));
    });
    var p = h('span', null, null, host);
    h('i', 'sw passline', null, p);
    p.appendChild(document.createTextNode('Pass mark ' + PASS + '%'));
  }

  function renderSubjects() {
    var host = $('subjectChart');
    clear(host);
    var keys = state.metric === 'all' ? ['average', 'highest', 'lowest'] : [state.metric];
    renderSubjectLegend(keys);

    if (!data.subjects.length) {
      h('p', 'empty', 'No subject data yet.', host);
      return;
    }

    var barH = 11, barGap = 3, rowPad = 14;
    var rowH = keys.length * (barH + barGap) + rowPad;
    var labelW = 150, W = 640, x0 = labelW, pw = W - labelW - 44;
    var top = 8, bottom = 30;
    var H = top + data.subjects.length * rowH + bottom;

    var svg = s('svg', {
      viewBox: '0 0 ' + W + ' ' + H, 'class': 'dc-svg', role: 'img',
      'aria-label': 'Bar chart comparing subjects by ' + keys.map(function (k) { return SERIES[k].label.toLowerCase(); }).join(', ')
    }, host);

    for (var t = 0; t <= 5; t++) {
      var gx = x0 + (t * 20 / 100) * pw;
      s('line', { x1: gx, x2: gx, y1: top, y2: H - bottom, 'class': 'dc-grid' }, svg);
      s('text', { x: gx, y: H - bottom + 16, 'class': 'dc-tick', 'text-anchor': 'middle' }, svg, String(t * 20));
    }

    data.subjects.forEach(function (sub, i) {
      var y = top + i * rowH;
      var lab = s('text', { x: x0 - 10, y: y + (rowH - rowPad / 2) / 2 + 4, 'class': 'dc-label', 'text-anchor': 'end' }, svg, shorten(sub.name, 20));
      s('title', {}, lab, sub.name);

      keys.forEach(function (k, j) {
        var v = sub[k];
        var by = y + j * (barH + barGap);
        var w = Math.max(0, Math.min(100, v)) / 100 * pw;
        var bar = s('rect', {
          x: x0, y: by, width: Math.max(w, 1), height: barH, rx: 3, 'class': 'dc-hbar ' + SERIES[k].cls,
          tabindex: 0, 'aria-label': sub.name + ', ' + SERIES[k].label + ' ' + pct(v)
        }, svg);
        s('text', { x: x0 + w + 6, y: by + barH - 2, 'class': 'dc-val small' }, svg, round1(v) + '%');

        var detail = sub.count + ' students';
        if (k === 'highest') detail = sub.highestScorer;
        if (k === 'lowest') detail = sub.lowestScorer;
        hover(bar, sub.name + ' \u2013 ' + SERIES[k].label, pct(v) + ' \u00b7 ' + detail);
      });
    });

    var px = x0 + (PASS / 100) * pw;
    s('line', { x1: px, x2: px, y1: top, y2: H - bottom, 'class': 'dc-pass' }, svg);
  }

  // ---------- 3. Grade distribution (donut) ----------

  function renderGrades() {
    var host = $('gradeDonut'), legend = $('gradeLegend');
    clear(host); clear(legend);

    var total = 0;
    data.grades.forEach(function (g) { total += g.count; });

    var size = 220, c = size / 2, r = 78, sw = 30, circ = 2 * Math.PI * r;
    var svg = s('svg', {
      viewBox: '0 0 ' + size + ' ' + size, 'class': 'dc-svg donut-svg', role: 'img',
      'aria-label': 'Donut chart of grade distribution for ' + plural(total, 'student')
    }, host);
    s('circle', { cx: c, cy: c, r: r, fill: 'none', 'class': 'dc-track', 'stroke-width': sw }, svg);

    var centerBig = s('text', { x: c, y: c + 4, 'class': 'dc-center', 'text-anchor': 'middle' }, svg, String(total));
    var centerSmall = s('text', { x: c, y: c + 24, 'class': 'dc-center-sub', 'text-anchor': 'middle' }, svg, 'students');

    var segments = [], rows = [];
    var visible = data.grades.filter(function (g) { return g.count > 0; });
    var acc = 0;

    function focusGrade(grade) {
      segments.forEach(function (seg) { seg.el.classList.toggle('dim', !!grade && seg.grade !== grade); });
      rows.forEach(function (row) { row.el.classList.toggle('dim', !!grade && row.grade !== grade); });
      var g = null;
      data.grades.forEach(function (x) { if (x.grade === grade) g = x; });
      if (g) {
        centerBig.textContent = 'Grade ' + g.grade;
        centerSmall.textContent = plural(g.count, 'student') + ' \u00b7 ' + Math.round(g.count / total * 100) + '%';
      } else {
        centerBig.textContent = String(total);
        centerSmall.textContent = 'students';
      }
    }

    visible.forEach(function (g) {
      var len = g.count / total * circ;
      var gap = visible.length > 1 ? Math.min(3, len * 0.3) : 0;
      var seg = s('circle', {
        cx: c, cy: c, r: r, fill: 'none', stroke: GRADE_COLORS[g.grade] || '#8b98ad', 'stroke-width': sw,
        'stroke-dasharray': Math.max(len - gap, 0.5) + ' ' + (circ - Math.max(len - gap, 0.5)),
        'stroke-dashoffset': -acc, transform: 'rotate(-90 ' + c + ' ' + c + ')',
        'class': 'dc-seg', tabindex: 0,
        'aria-label': 'Grade ' + g.grade + ': ' + plural(g.count, 'student')
      }, svg);
      acc += len;
      segments.push({ grade: g.grade, el: seg });
      seg.addEventListener('mouseenter', function () { focusGrade(g.grade); });
      seg.addEventListener('mouseleave', function () { focusGrade(null); });
      seg.addEventListener('focus', function () { focusGrade(g.grade); });
      seg.addEventListener('blur', function () { focusGrade(null); });
    });

    data.grades.forEach(function (g) {
      var li = h('li', g.count === 0 ? 'zero' : '', null, legend);
      var dot = h('i', 'sw', null, li);
      dot.style.background = GRADE_COLORS[g.grade] || '#8b98ad';
      h('span', 'lg-name', 'Grade ' + g.grade, li);
      h('span', 'lg-count', String(g.count), li);
      h('span', 'lg-pct', total ? Math.round(g.count / total * 100) + '%' : '0%', li);
      rows.push({ grade: g.grade, el: li });
      if (g.count > 0) {
        li.addEventListener('mouseenter', function () { focusGrade(g.grade); });
        li.addEventListener('mouseleave', function () { focusGrade(null); });
      }
    });
  }

  // ---------- 4. Top 5 and bottom 5 ----------

  function rankRows(host, list) {
    clear(host);
    list.forEach(function (v) {
      var li = h('li', 'rank-row', null, host);
      h('span', 'rk-rank', String(v.rank), li);
      var a = h('a', 'rk-name', v.name, li);
      a.href = ctx + '/students?action=view&id=' + encodeURIComponent(v.id);
      var track = h('span', 'rk-track', null, li);
      var fill = h('span', 'rk-fill', null, track);
      fill.style.width = Math.max(0, Math.min(100, v.value)) + '%';
      h('span', 'rk-val', pct(v.value), li);
    });
  }

  function renderRankings() {
    var vals = values();
    var n = Math.min(5, vals.length);
    rankRows($('topList'), vals.slice(0, n));
    rankRows($('bottomList'), vals.slice(vals.length - n).reverse());
    $('topView').textContent = viewLabel();
    $('botView').textContent = viewLabel();
    $('overlapNote').hidden = vals.length >= 10;
  }

  // sample commit 
  // ---------- 5. Class average ----------

  function renderAverage() {
    var vals = values();
    $('avgView').textContent = viewLabel();

    var sum = 0;
    vals.forEach(function (v) { sum += v.value; });
    var avg = vals.length ? sum / vals.length : 0;

    // gauge
    var gauge = $('avgGauge');
    clear(gauge);
    var size = 180, c = size / 2, r = 66, sw = 16, circ = 2 * Math.PI * r;
    var svg = s('svg', {
      viewBox: '0 0 ' + size + ' ' + size, 'class': 'dc-svg gauge-svg', role: 'img',
      'aria-label': 'Class average ' + pct(avg) + ', ' + viewLabel()
    }, gauge);
    s('circle', { cx: c, cy: c, r: r, fill: 'none', 'class': 'dc-track', 'stroke-width': sw }, svg);
    s('circle', {
      cx: c, cy: c, r: r, fill: 'none', 'class': 'dc-gauge', 'stroke-width': sw, 'stroke-linecap': 'round',
      'stroke-dasharray': (Math.min(100, avg) / 100 * circ) + ' ' + circ,
      transform: 'rotate(-90 ' + c + ' ' + c + ')'
    }, svg);
    s('text', { x: c, y: c + 6, 'class': 'dc-center', 'text-anchor': 'middle' }, svg, pct(avg));
    s('text', { x: c, y: c + 26, 'class': 'dc-center-sub', 'text-anchor': 'middle' }, svg, 'class average');

    var above = 0, failing = 0;
    vals.forEach(function (v) {
      if (v.value >= avg) above++;
      if (v.value < PASS) failing++;
    });
    var facts = $('avgFacts');
    clear(facts);
    [
      [String(above), 'at or above the average'],
      [String(vals.length - above), 'below the average'],
      [String(failing), 'below the ' + PASS + '% pass mark']
    ].forEach(function (f) {
      var li = h('li', null, null, facts);
      h('strong', null, f[0], li);
      li.appendChild(document.createTextNode(' ' + f[1]));
    });

    // one bar per student with a dashed line at the class average
    var rowsHost = $('avgRows');
    clear(rowsHost);
    vals.slice().sort(function (a, b) { return b.value - a.value || a.name.localeCompare(b.name); }).forEach(function (v) {
      var row = h('div', 'avg-row', null, rowsHost);
      h('span', 'av-name', v.name, row);
      var track = h('span', 'av-track', null, row);
      var cls = v.value < PASS ? 'fail' : (v.value >= avg ? 'above' : 'below');
      var fill = h('span', 'av-fill ' + cls, null, track);
      fill.style.width = Math.max(0, Math.min(100, v.value)) + '%';
      var line = h('span', 'av-avg', null, track);
      line.style.left = Math.min(100, avg) + '%';
      var diff = v.value - avg;
      h('span', 'av-val', pct(v.value) + '  (' + (diff >= 0 ? '+' : '\u2212') + Math.abs(diff).toFixed(1) + ')', row);
    });
  }

  // ---------- wiring ----------

  function renderAll() {
    renderHistogram();
    renderRankings();
    renderAverage();
  }

  var select = $('dashSubject');
  data.subjects.forEach(function (sub) {
    var o = document.createElement('option');
    o.value = sub.name;
    o.textContent = sub.name;
    select.appendChild(o);
  });
  select.addEventListener('change', function () {
    state.subject = select.value;
    state.band = -1;
    renderAll();
  });

  var metricBar = $('subjectMetric');
  metricBar.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-metric]') : null;
    if (!b) return;
    state.metric = b.getAttribute('data-metric');
    Array.prototype.forEach.call(metricBar.querySelectorAll('button'), function (x) {
      x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
    });
    renderSubjects();
  });

  window.addEventListener('scroll', hideTip, { passive: true });

  renderAll();
  renderSubjects();
  renderGrades();
})();