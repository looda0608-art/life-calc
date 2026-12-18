/* 생활계산기 공통 스크립트 — 숫자 포맷·복사·탭·토스트 */
(function () {
  'use strict';

  var LC = window.LC || (window.LC = {});
  /* 공유 링크는 '#' 해시로만 만든다(색인되지 않음). 예전 '?query' 링크도 계속 읽는다. */
  LC.hashParams = function () {
    var h = (location.hash || '').replace(/^#/, '');
    if (h && h.indexOf('=') > 0) {
      try { return new URLSearchParams(h); } catch (e) {}
    }
    return new URLSearchParams(location.search);
  };
  LC.writeHash = function (qs) {
    try { history.replaceState(null, '', location.pathname + location.search + (qs ? '#' + qs : '')); } catch (e) {}
  };

  /* ---------- 숫자 ---------- */
  LC.num = function (v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var n = parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  };
  LC.comma = function (n, digits) {
    n = Number(n) || 0;
    digits = digits == null ? 0 : digits;
    var s = Math.abs(n).toFixed(digits);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (n < 0 ? '-' : '') + parts.join('.');
  };
  /* 원 단위 */
  LC.won = function (n) { return LC.comma(Math.round(n)) + '원'; };
  /* 만원 단위 (큰 금액 요약용) */
  LC.man = function (n) {
    n = Math.round(n);
    if (Math.abs(n) < 10000) return LC.comma(n) + '원';
    var eok = Math.floor(Math.abs(n) / 100000000);
    var man = Math.round((Math.abs(n) % 100000000) / 10000);
    var out = '';
    if (eok > 0) out += LC.comma(eok) + '억 ';
    if (man > 0 || eok === 0) out += LC.comma(man) + '만';
    return (n < 0 ? '-' : '') + out.trim() + '원';
  };
  LC.pct = function (v, digits) { return LC.comma(v, digits == null ? 1 : digits) + '%'; };
  LC.floor10 = function (n) { return Math.floor(n / 10) * 10; };
  LC.floor1000 = function (n) { return Math.floor(n / 1000) * 1000; };

  /* ---------- 입력필드: 천단위 자동 콤마 ---------- */
  LC.bindMoney = function (root) {
    (root || document).querySelectorAll('input[data-money]').forEach(function (el) {
      if (el.dataset.bound) return;
      el.dataset.bound = '1';
      var fmt = function () {
        var raw = el.value.replace(/[^0-9.\-]/g, '');
        if (raw === '' || raw === '-') { el.value = raw; return; }
        var neg = raw.charAt(0) === '-';
        if (neg) raw = raw.slice(1);
        var p = raw.split('.');
        p[0] = p[0].replace(/^0+(?=\d)/, '');
        p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        el.value = (neg ? '-' : '') + p.join('.');
      };
      el.addEventListener('input', fmt);
      fmt();
    });
  };
  LC.val = function (id) {
    var el = document.getElementById(id);
    return el ? LC.num(el.value) : 0;
  };
  LC.str = function (id) {
    var el = document.getElementById(id);
    return el ? String(el.value).trim() : '';
  };
  LC.checked = function (id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
  };
  LC.set = function (id, v) {
    var el = document.getElementById(id);
    if (el) el.value = v;
  };

  /* ---------- 토스트 ---------- */
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove('on'); }, 1900);
  }
  LC.toast = toast;

  /* ---------- 복사 ---------- */
  LC.copy = function (text, label) {
    var done = function () { toast((label || '결과를') + ' 복사했어요'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
    } else { fallback(text, done); }
  };
  function fallback(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('복사에 실패했어요'); }
    document.body.removeChild(ta);
  }
  /* 결과영역의 텍스트를 그대로 복사 */
  LC.bindCopy = function (btnId, getText, label) {
    var b = document.getElementById(btnId);
    if (!b) return;
    b.addEventListener('click', function () { LC.copy(getText(), label); });
  };

  /* ---------- 탭 ---------- */
  LC.bindTabs = function (onChange) {
    document.querySelectorAll('[data-tabs]').forEach(function (wrap) {
      var btns = wrap.querySelectorAll('button[data-tab]');
      btns.forEach(function (b) {
        b.addEventListener('click', function () {
          btns.forEach(function (x) { x.classList.toggle('on', x === b); });
          var name = b.dataset.tab;
          document.querySelectorAll('[data-tabpane]').forEach(function (p) {
            p.hidden = p.dataset.tabpane !== name;
          });
          if (onChange) onChange(name);
        });
      });
    });
  };

  /* ---------- 세그먼트(단일선택) ---------- */
  LC.bindSeg = function (groupId, onChange) {
    var wrap = document.getElementById(groupId);
    if (!wrap) return;
    wrap.querySelectorAll('button[data-val]').forEach(function (b) {
      b.addEventListener('click', function () {
        wrap.querySelectorAll('button[data-val]').forEach(function (x) { x.classList.toggle('on', x === b); });
        if (onChange) onChange(b.dataset.val);
      });
    });
  };
  LC.segVal = function (groupId, dflt) {
    var wrap = document.getElementById(groupId);
    if (!wrap) return dflt;
    var on = wrap.querySelector('button[data-val].on');
    return on ? on.dataset.val : dflt;
  };

  /* ---------- 네비 현재 표시 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var path = location.pathname.replace(/\/index\.html$/, '/').replace(/\/+$/, '');
    document.querySelectorAll('.nav a').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      href = href.replace(/\/index\.html$/, '/').replace(/\.\.?\//g, '/').replace(/\/+$/, '');
      if (!href || href === '/' || href === '.') return;
      if ((path + '/').endsWith(href + '/')) a.classList.add('on');
    });
    LC.bindMoney(document);
  });
})();
