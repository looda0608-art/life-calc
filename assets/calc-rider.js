/* 라이더 유상운송보험 손익분기 & 최대 11% 할인 계산기
   - 2026.12.3. 생활물류서비스산업발전법(법률 제21178호) 유상운송보험 가입 확인 전면 시행
   - 시간제(ON-OFF·바로공제 등) vs 월(30일)·연간 공제보험/민간 보험 손익분기
   - 교통안전 할인: 항목별 5%(2026.9.21. 확대), 중복 적용 총 한도 11% / 민간은 주행실습 5%
   - 건당 실질 순수익: 원천징수 3.3%(~2026 지급분) / 2.2%(2027.1.1. 지급분~) */
(function () {
  'use strict';
  var LC = window.LC;

  var ITEM_PCT = 5;         /* 항목별 할인율 — 주행실습·DTG·전면번호판 각 5% */
  var COOP_CAP_PCT = 11;    /* 공제조합 교통안전 할인 총 한도(단순 합 15%가 아님) */
  var PRIVATE_PCT = 5;      /* 민간 보험사 주행실습 이수 최대 5% */

  function sign(n) { return (n > 0 ? '+' : (n < 0 ? '−' : '')) + LC.won(Math.abs(n)); }

  /* ---------- 입력 검증 (비현실값·0원을 무경고 통과시키지 않는다) ---------- */
  /* '·' 뒤에서 줄이 끊겨 단어가 나뉘지 않도록 주요 복합어를 한 덩어리로 묶는다 */
  function nwWrap(h) {
    return h.replace(/월간·연간[가-힣]*/g, function (m) { return '<span class="nw">' + m + '</span>'; })
            .replace(/겨울·장마철[가-힣]*/g, function (m) { return '<span class="nw">' + m + '</span>'; })
            .replace(/성수기·명절/g, function (m) { return '<span class="nw">' + m + '</span>'; });
  }
  var FIELDS = {
    hours: ['inMonthHours', 'inMonthHours3'],
    days: ['inMonthDays', 'inMonthDays3'],
    rate: ['inHourRate'],
    ann: ['inAnnual', 'inAnn2']
  };
  function markBad(tokens) {
    Object.keys(FIELDS).forEach(function (f) {
      FIELDS[f].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        var bad = tokens.indexOf(f) >= 0;
        var inp = el.closest ? el.closest('.inp') : null;
        if (inp) inp.classList.toggle('bad', bad);
        if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
      });
    });
  }
  function validate1(s) {
    var out = [];
    if (!(s.hours > 0)) out.push({ f: 'hours', msg: '월 배달 시간을 입력해 주세요' });
    if (!(s.days > 0)) out.push({ f: 'days', msg: '월 배달 일수를 입력해 주세요' });
    if (!(s.rate > 0)) out.push({ f: 'rate', msg: '시간제 보험료를 입력해 주세요' });
    if (!(s.ann > 0)) out.push({ f: 'ann', msg: '연간 보험료를 입력해 주세요 — 0원이면 월간·연간과 비교할 수 없습니다' });
    if (out.length) return out;
    if (s.days > 31) out.push({ f: 'days', msg: '월 배달 일수는 1~31일이어야 합니다 — 한 달은 최대 31일입니다' });
    if (s.hours > s.days * 24) out.push({ f: 'hours', msg: '하루 24시간을 넘을 수 없습니다 — 월 배달 시간과 일수를 확인해 주세요' });
    return out;
  }
  function invalidHero(issue, sub) {
    return '<div class="res-hero"><div class="lbl bad">' + issue.msg + '</div><div class="big neutral">—</div>' +
      '<div class="sub">' + (sub || '빨간 테두리 칸을 고쳐 주세요 · 기본값은 배민커넥트 바로공제보험 시간당 690원 기준입니다') + '</div></div>';
  }
  /* 모바일 고정 요약줄: 지금 보고 있는 탭의 핵심 수치 */
  var VIEW = { time: null, disc: null, net: null };
  function setView(tab, k, v, bad) { VIEW[tab] = { k: k, v: v, bad: !!bad }; }
  function activeTab() {
    var b = document.querySelector('[data-tabs] button.on');
    return b ? b.dataset.tab : 'time';
  }
  function applySticky() {
    var bar = document.getElementById('riSticky');
    if (!bar) return;
    var w = VIEW[activeTab()];
    var kEl = document.getElementById('riStickyK'), vEl = document.getElementById('riStickyV');
    if (w) {
      bar.hidden = false;
      if (kEl) kEl.textContent = w.k;
      if (vEl) { vEl.textContent = w.v; vEl.classList.toggle('neutral', !!w.bad); }
    } else {
      bar.hidden = true;
    }
    var btns = ['btnSave', 'btnShare', 'btnCopy'];
    for (var i = 0; i < btns.length; i++) {
      var b = document.getElementById(btns[i]);
      if (b) b.disabled = !!(w && w.bad);
    }
  }

  /* ---------- 할인율 ---------- */
  function discountRate(company, practice, plate, dtg) {
    if (company === 'private') return practice ? PRIVATE_PCT : 0;
    var n = (practice ? 1 : 0) + (plate ? 1 : 0) + (dtg ? 1 : 0);
    return Math.min(n * ITEM_PCT, COOP_CAP_PCT);
  }

  /* ---------- 상태 ---------- */
  function state1() {
    var s = {
      hours: LC.val('inMonthHours'),
      days: LC.val('inMonthDays'),
      rate: LC.val('inHourRate'),
      cap: LC.val('inDailyCap'),
      ann: LC.val('inAnnual'),
      company: LC.segVal('segCompany', 'coop'),
      practice: LC.checked('chkPractice'),
      plate: LC.checked('chkPlate'),
      dtg: LC.checked('chkDtg')
    };
    if (!(s.days > 0)) s.days = 0;
    s.disc = discountRate(s.company, s.practice, s.plate, s.dtg);
    s.items = (s.practice ? 1 : 0) + (s.plate ? 1 : 0) + (s.dtg ? 1 : 0);
    s.annDisc = s.ann * (1 - s.disc / 100);          /* 할인 반영 연 보험료 */
    s.annMonth = s.annDisc / 12;                      /* 월 환산 */
    s.hoursPerDay = s.days > 0 ? s.hours / s.days : 0;
    s.timeCost = timeCost(s.hours, s.rate, s.cap, s.days);
    s.timePerHour = s.hours > 0 ? s.timeCost / s.hours : s.rate;
    s.diff = s.timeCost - s.annMonth;                /* + 면 시간제가 비쌈 = 연간 유리 */
    s.be = breakEven(s);
    return s;
  }

  /* 시간제 월 보험료 — 하루 상한(일정액제)이 있으면 min(시간×단가, 일수×상한) */
  function timeCost(hours, rate, cap, days) {
    var t = hours * rate;
    if (cap > 0 && days > 0) t = Math.min(t, days * cap);
    return t;
  }

  /* 손익분기: 시간제 비용 = 연간 월 환산 */
  function breakEven(s) {
    var r = { annMonth: s.annMonth, never: false, hours: 0, perDay: 0 };
    if (!(s.rate > 0)) { r.never = true; return r; }
    if (s.cap > 0 && s.days > 0 && s.annMonth >= s.days * s.cap) { r.never = true; return r; }
    r.hours = s.annMonth / s.rate;
    r.perDay = s.days > 0 ? r.hours / s.days : 0;
    return r;
  }

  /* ---------- 탭 1: 손익분기 ---------- */
  function renderTime(s1, issues) {
    var s = s1 || state1();
    var body = document.getElementById('riBody');
    if (issues && issues.length) {
      body.innerHTML = invalidHero(issues[0]);
      setView('time', issues[0].msg, '—', true);
      return;
    }
    var annualWins = s.diff > 0;
    var gap = Math.abs(s.diff);
    var perDayNow = s.hoursPerDay;

    var hero = '<div class="res-hero">' +
      '<div class="lbl">월 ' + LC.comma(s.hours) + '시간(하루 ' + LC.comma(perDayNow, 1) + '시간 × ' + LC.comma(s.days) + '일) 기준 · ' +
      (annualWins ? '월간·연간이 유리' : '시간제가 유리') + '</div>' +
      '<div class="big ' + (annualWins ? 'pos' : '') + '">' + LC.won(gap) + ' <span style="font-size:.5em;font-weight:700">/월 차이</span></div>' +
      '<div class="sub">시간제 <b>' + LC.won(s.timeCost) + '</b> vs 월간·연간 환산 <b>' + LC.won(s.annMonth) + '</b></div>';
    if (s.be.never) {
      hero += '<div class="pill warn">하루 상한 덕분에 시간제가 항상 유리 — 월 배달시간을 더 늘려도 연간이 역전하지 않습니다</div>';
    } else {
      hero += '<div class="pill' + (annualWins ? '' : ' warn') + '">손익분기 월 <b>' + LC.comma(s.be.hours, 1) + '시간</b>' +
        (s.days > 0 ? ' (하루 ' + LC.comma(s.be.perDay, 1) + '시간 × ' + LC.comma(s.days) + '일)' : '') + '</div>';
    }
    hero += '</div>';

    var html = hero;

    /* 비교 표 */
    html += '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>구분</th><th>시간제</th><th>월간·연간</th></tr></thead><tbody>';
    html += '<tr><td class="k">월 보험료</td><td>' + LC.won(s.timeCost) + '</td><td class="v">' + LC.won(s.annMonth) + '</td></tr>';
    html += '<tr><td class="k">연 보험료</td><td>' + LC.won(s.timeCost * 12) + '</td><td class="v">' + LC.won(s.annDisc) + '</td></tr>';
    html += '<tr><td class="k">적용 시간당 단가</td><td>' + LC.won(s.timePerHour) + '</td><td>' + LC.won(s.annMonth / (s.hours > 0 ? s.hours : 1)) + '</td></tr>';
    html += '<tr><td class="k">할인율</td><td>—</td><td class="v">' + LC.pct(s.disc, 0) + (s.disc > 0 ? ' (−' + LC.won(s.ann - s.annDisc) + ')' : '') + '</td></tr>';
    html += '<tr class="sum"><td>' + (annualWins ? '월간·연간이 절감' : '시간제가 절감') + '</td><td>' + (annualWins ? '—' : LC.won(gap)) + '</td><td>' + (annualWins ? LC.won(gap) : '—') + '</td></tr>';
    html += '<tr><td class="k">연 환산 차액</td><td colspan="2">' + (annualWins ? '+' : '−') + ' ' + LC.won(gap * 12) + ' (' + (annualWins ? '월간·연간 쪽이 연간 ' + LC.won(gap * 12) + ' 적게 냄' : '시간제 쪽이 연간 ' + LC.won(gap * 12) + ' 적게 냄') + ')</td></tr>';
    html += '</tbody></table></div>';

    /* 지표 */
    html += '<div class="stats" style="margin-top:14px">' +
      '<div class="stat accent"><div class="k">시간제 실효 단가</div><div class="v">' + LC.won(s.timePerHour) + '/h</div></div>' +
      '<div class="stat ' + (annualWins ? 'accent-b' : '') + '"><div class="k">월간·연간 월 환산</div><div class="v">' + LC.won(s.annMonth) + '</div></div>' +
      '<div class="stat"><div class="k">손익분기</div><div class="v">' + (s.be.never ? '역전 없음' : '월 ' + LC.comma(s.be.hours, 1) + '시간') + '</div></div>' +
      '<div class="stat warn"><div class="k">' + (annualWins ? '연간 절감액' : '연간 추가 부담') + '</div><div class="v">' + LC.won(gap * 12) + '</div></div>' +
      '</div>';

    /* 월 배달시간별 표 */
    var steps = [20, 40, 60, 80, 100, 120, 160, 200];
    html += '<div class="sec">월 배달시간별로 어디가 싼가</div><div class="tbl-wrap"><table class="tbl compact">' +
      '<thead><tr><th>월 시간</th><th>하루</th><th>시간제</th><th>월간·연간</th><th>유리한 쪽</th></tr></thead><tbody>';
    steps.forEach(function (h) {
      var tc = timeCost(h, s.rate, s.cap, s.days);
      var win = tc > s.annMonth ? '월간·연간' : '시간제';
      html += '<tr' + (Math.abs(h - s.hours) < 0.5 ? ' class="sum"' : '') + '><td class="k">' + LC.comma(h) + '시간</td>' +
        '<td>' + LC.comma(h / s.days, 1) + 'h</td><td>' + LC.won(tc) + '</td><td>' + LC.won(s.annMonth) + '</td>' +
        '<td class="v">' + win + '<br><span style="font-size:12px;font-weight:600;color:var(--muted)">' + LC.won(Math.abs(tc - s.annMonth)) + ' 차</span></td></tr>';
    });
    html += '</tbody></table></div>';

    /* 해석 */
    var n = [];
    if (s.be.never) {
      n.push('하루 상한액이 ' + LC.won(s.cap) + '이라 하루 ' + LC.comma(s.cap / s.rate, 1) + '시간을 넘기면 그날 보험료는 더 오르지 않습니다. 월 <b>' + LC.comma(s.days) + '일 × ' + LC.won(s.cap) + ' = ' + LC.won(s.days * s.cap) + '</b>이 시간제 최대치이고, 월간·연간 환산 ' + LC.won(s.annMonth) + '보다 작아 <b>아무리 오래 타도 시간제가 유리</b>합니다.');
    } else if (annualWins) {
      n.push('지금 조건(월 ' + LC.comma(s.hours) + '시간)은 손익분기 ' + LC.comma(s.be.hours, 1) + '시간을 넘었습니다. 시간제로 내면 월 ' + LC.won(s.timeCost) + ', 월간·연간이면 월 ' + LC.won(s.annMonth) + '이라 <b>월 ' + LC.won(gap) + ', 연 ' + LC.won(gap * 12) + ' 차이</b>가 납니다.');
      n.push('단, 월간·연간 보험은 <b>그 달에 한 번도 안 타도 나가는 고정비</b>입니다. 겨울·장마철에 쉬는 달이 있거나 그만둘 가능성이 있으면 그 몫을 빼고 다시 계산하세요. 시간제는 <b>배차를 수락한 순간부터 배달 완료까지</b>만 과금되어 대기 시간은 들어가지 않습니다.');
    } else {
      n.push('지금 조건(월 ' + LC.comma(s.hours) + '시간)은 손익분기 ' + LC.comma(s.be.hours, 1) + '시간보다 적습니다. 시간제로 내면 월 ' + LC.won(s.timeCost) + ', 월간·연간이면 월 ' + LC.won(s.annMonth) + '이라 <b>시간제가 월 ' + LC.won(gap) + ' 저렴</b>합니다.');
      n.push('월 <b>' + LC.comma(s.be.hours, 1) + '시간</b>(하루 ' + LC.comma(s.be.perDay, 1) + '시간 × ' + LC.comma(s.days) + '일)을 넘겨 타기 시작하면 월간·연간으로 바꾸는 게 낫습니다. 성수기·명절 전후처럼 갑자기 시간이 늘어나는 달은 그 달만 시간제로 두는 편이 낫습니다.');
    }
    if (s.disc > 0) {
      n.push('할인 ' + LC.pct(s.disc, 0) + '를 반영해 월간·연간 보험료를 ' + LC.won(s.ann) + ' → ' + LC.won(s.annDisc) + '으로 계산했습니다. 손익분기 시간이 ' + LC.comma(s.ann / 12 / s.rate, 1) + '시간 → ' + LC.comma(s.be.hours, 1) + '시간으로 ' + LC.comma(s.ann / 12 / s.rate - s.be.hours, 1) + '시간 낮아졌습니다.');
    } else {
      n.push('교통안전 할인을 하나도 안 받은 상태입니다. 주행실습 교육·전면번호판·DTG 중 하나만 해도 5%가 빠져 손익분기 시간이 ' + LC.comma((s.ann - s.ann * 0.05) / 12 / s.rate, 1) + '시간으로 내려갑니다. <b>② 할인 시뮬레이터</b>에서 조합별로 비교해 보세요.');
    }
    n.push('시간제 보험은 <b>가정용(비유상운송) 책임보험이 먼저 가입돼 있어야</b> 그 위에 얹을 수 있습니다. 렌탈 이륜차는 대여 이륜차용 상품을 따로 써야 하고, 아예 가정용 보험이 없으면 월간·연간 종합보험으로 한 번에 가입해야 합니다.');
    var notes = '<ul class="advice-list">';
    n.forEach(function (t, i) { notes += '<li><span class="n">' + (i + 1) + '</span><div>' + t + '</div></li>'; });
    notes += '</ul>';
    html += '<div class="sec">이 숫자를 읽는 법</div>' + notes;

    body.innerHTML = nwWrap(html);

    setView('time', (s.be.never ? '하루 상한 덕분에 시간제가 항상 유리' : (annualWins ? '월간·연간이 유리' : '시간제가 유리') + ' · 손익분기 월 ' + LC.comma(s.be.hours, 1) + '시간'), LC.won(gap) + ' /월 차이', false);

    COPY.time = '[라이더 유상운송보험 손익분기] 2026-12-16 기준\n' +
      '월 ' + LC.comma(s.hours) + '시간(하루 ' + LC.comma(perDayNow, 1) + 'h × ' + LC.comma(s.days) + '일)\n' +
      '시간제 ' + LC.won(s.timeCost) + '/월 (실효 ' + LC.won(s.timePerHour) + '/h)\n' +
      '월간·연간 ' + LC.won(s.annMonth) + '/월 (연 ' + LC.won(s.ann) + ', 할인 ' + LC.pct(s.disc, 0) + ')\n' +
      '→ ' + (annualWins ? '월간·연간이 월 ' + LC.won(gap) + ' 유리' : '시간제가 월 ' + LC.won(gap) + ' 유리') + '\n' +
      '손익분기 ' + (s.be.never ? '역전 없음' : '월 ' + LC.comma(s.be.hours, 1) + '시간') + '\n' +
      '※ 2026.12.3. 유상운송보험 의무화 · 참고용 추정치';
  }

  /* ---------- 탭 2: 할인 시뮬레이터 ---------- */
  function state2() {
    var s = {
      ann: LC.val('inAnn2'),
      company: LC.segVal('segCompany2', 'coop'),
      practice: LC.checked('chkPractice2'),
      plate: LC.checked('chkPlate2'),
      dtg: LC.checked('chkDtg2')
    };
    s.disc = discountRate(s.company, s.practice, s.plate, s.dtg);
    s.items = (s.practice ? 1 : 0) + (s.plate ? 1 : 0) + (s.dtg ? 1 : 0);
    s.annDisc = s.ann * (1 - s.disc / 100);
    s.save = s.ann - s.annDisc;
    return s;
  }

  function renderDiscount(issues) {
    var s = state2();
    var body = document.getElementById('discBody');
    if (!(s.ann > 0)) {
      var msg = '연간 보험료(1년치)를 입력해 주세요';
      body.innerHTML = '<div class="res-hero"><div class="lbl bad">' + msg + '</div><div class="big neutral">—</div></div>';
      setView('disc', msg, '—', true);
      return;
    }
    var privateMode = s.company === 'private';
    var html = '<div class="res-hero">' +
      '<div class="lbl">교통안전 할인 반영 보험료</div>' +
      '<div class="big pos">' + LC.won(s.annDisc) + '</div>' +
      '<div class="sub">할인 전 ' + LC.won(s.ann) + ' → <b>' + LC.pct(s.disc, 0) + '</b> 할인 · 연 ' + LC.won(s.save) + ' 절감 (월 ' + LC.won(s.save / 12) + ')</div>' +
      '<div class="pill' + (s.disc >= COOP_CAP_PCT ? '' : ' warn') + '">' +
      (privateMode ? '민간 보험사는 주행실습 교육 이수 시 최대 5% (회사별 상이)' :
        (s.disc >= COOP_CAP_PCT ? '세 항목 모두 이행 — 총 한도 11% 도달' : '항목별 5%씩, 세 개면 11% 한도')) +
      '</div></div>';

    /* 항목 표 */
    html += '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>할인 항목</th><th>조건</th><th>할인율</th></tr></thead><tbody>';
    html += '<tr><td class="k">주행실습 포함 교통안전교육</td><td>' + (s.practice ? '이수' : '미이수') + '</td><td class="v">' + (s.practice ? ITEM_PCT : 0) + '%</td></tr>';
    html += '<tr><td class="k">이륜차 전면번호판</td><td>' + (privateMode ? '민간 상품 미적용' : (s.plate ? '부착' : '미부착')) + '</td><td class="v">' + (!privateMode && s.plate ? ITEM_PCT : 0) + '%</td></tr>';
    html += '<tr><td class="k">디지털운행기록장치(DTG)</td><td>' + (privateMode ? '민간 상품 미적용' : (s.dtg ? '장착' : '미장착')) + '</td><td class="v">' + (!privateMode && s.dtg ? ITEM_PCT : 0) + '%</td></tr>';
    html += '<tr class="sum"><td>합계(한도 ' + (privateMode ? '5' : COOP_CAP_PCT) + '%)</td><td>' + (privateMode ? '주행실습만 반영' : '항목 ' + s.items + '개') + '</td><td>' + LC.pct(s.disc, 0) + '</td></tr>';
    html += '</tbody></table></div>';

    /* 조합별 표 */
    if (!privateMode) {
      var base = s.ann;
      var rows = [
        ['아무것도 안 함', 0, 0, 0],
        ['교육', 1, 0, 0],
        ['전면번호판', 0, 1, 0],
        ['DTG', 0, 0, 1],
        ['교육+번호판', 1, 1, 0],
        ['교육+DTG', 1, 0, 1],
        ['번호판+DTG', 0, 1, 1],
        ['교육+번호판+DTG', 1, 1, 1]
      ];
      html += '<div class="sec">조합별 연 보험료 <span style="font-weight:600;color:var(--muted)">입력한 ' + LC.won(base) + ' 기준</span></div>';
      html += '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>이행 항목</th><th>할인율</th><th>연 보험료</th><th>월 환산</th><th>연 절감</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        var d = Math.min((r[1] + r[2] + r[3]) * ITEM_PCT, COOP_CAP_PCT);
        var pay = base * (1 - d / 100);
        var on = (r[1] === (s.practice ? 1 : 0) && r[2] === (s.plate ? 1 : 0) && r[3] === (s.dtg ? 1 : 0));
        html += '<tr' + (on ? ' class="sum"' : '') + '><td class="k">' + r[0] + '</td><td>' + d + '%</td><td>' + LC.won(pay) + '</td><td>' + LC.won(pay / 12) + '</td><td class="v">' + LC.won(base - pay) + '</td></tr>';
      });
      html += '</tbody></table></div>';
      html += '<p class="tip">항목별 5%를 단순히 더하면 15%지만, 특별약관상 <b>교통안전 관련 할인 총 한도가 11%</b>입니다. 그래서 세 개를 모두 해도 11%까지만 깎입니다.</p>';
    } else {
      html += '<p class="tip">민간 손해보험사는 회사별로 조건이 다릅니다. 2026년 12월 현재 <b>주행실습 교육 이수자에게 최대 5%</b> 할인하는 상품이 있고, 번호판·DTG 할인은 공제조합 상품에만 있습니다. 가입 전에 보험사에 확인하세요.</p>';
    }

    var n = [];
    n.push('할인율이 확대된 것은 <b>2026년 9월 21일</b>부터입니다. 기존에는 교육 3%·DTG 3%·전면번호판 1.5%였는데 각각 <b>5%</b>로 올랐습니다(국토교통부·배달서비스공제조합).');
    n.push('적용 대상은 공제조합의 <b>유상운송 월(30일) 공제보험</b>에 새로 가입하거나 갱신하는 계약입니다. 이미 가입했다면 특별약관을 따로 신청해야 소급해서 붙습니다(공제조합 앱·누리집).');
    n.push('교육은 아무 교육이나 안 되고 <b>전문기관의 「배달업 종사자 교통안전」 주행실습 교육</b>을 이수해야 합니다. DTG는 인증기관의 성능시험·인증을 마친 제품이어야 하고, 번호판은 법령대로 이륜차 앞쪽에 단 번호판(시범사업 스티커형 포함)이 대상입니다.');
    n.push('전기 이륜차는 별도로 공제보험료 할인 폭이 커졌습니다(1% → 17.5%). 35세·종합보험 기준 공제보험 연 65만 원 수준으로, 내연기관(약 79만 원)보다 14만 원가량 쌉니다.');
    var notes = '<ul class="advice-list">';
    n.forEach(function (t, i) { notes += '<li><span class="n">' + (i + 1) + '</span><div>' + t + '</div></li>'; });
    notes += '</ul>';
    html += '<div class="sec">할인 받는 조건</div>' + notes;

    body.innerHTML = nwWrap(html);

    setView('disc', (privateMode ? '민간 보험사 주행실습 할인 ' : '교통안전 할인 ') + LC.pct(s.disc, 0) + ' 반영 보험료', LC.won(s.annDisc) + ' /년', false);

    COPY.disc = '[유상운송보험 할인] 연 ' + LC.won(s.ann) + ' → ' + LC.won(s.annDisc) + ' (' + LC.pct(s.disc, 0) + ', 연 ' + LC.won(s.save) + ' 절감)\n' +
      '교육 ' + (s.practice ? 'O' : 'X') + ' · 번호판 ' + (s.plate ? 'O' : 'X') + ' · DTG ' + (s.dtg ? 'O' : 'X') + '\n' +
      '※ 공제조합 월(30일) 공제보험, 2026.9.21. 이후 신규·갱신 계약, 총 한도 11%';
  }

  /* ---------- 탭 3: 건당 실질 순수익 ---------- */
  function state3(s1) {
    var s = {
      perHour: LC.val('inOrdersPerHour'),
      fee: LC.val('inOrderFee'),
      tax: LC.segVal('segTax', '33'),
      hours: LC.val('inMonthHours3'),
      days: LC.val('inMonthDays3'),
      fuel: LC.val('inFuel'),
      etc: LC.val('inEtc'),
      which: LC.segVal('segWhich', 'auto')
    };
    s.taxRate = s.tax === '22' ? 0.022 : (s.tax === '0' ? 0 : 0.033);
    s.gross = s.perHour * s.hours * s.fee;
    s.orders = s.perHour * s.hours;
    s.withhold = s.gross * s.taxRate;
    s.insTime = timeCost(s.hours, s1.rate, s1.cap, s1.days || s.days);
    s.insAnn = s1.ann * (1 - s1.disc / 100) / 12;
    if (s.which === 'time') s.ins = s.insTime;
    else if (s.which === 'annual') s.ins = s.insAnn;
    else s.ins = Math.min(s.insTime, s.insAnn);
    s.variable = s.fuel + s.etc;
    s.net = s.gross - s.withhold - s.ins - s.variable;
    s.hourly = s.hours > 0 ? s.net / s.hours : 0;
    s.hourlyBefore = s.hours > 0 ? (s.gross - s.withhold - s.variable) / s.hours : 0;
    s.perOrder = s.orders > 0 ? s.net / s.orders : 0;
    s.perDay = s.days > 0 ? s.net / s.days : 0;
    s.insShare = s.gross > 0 ? s.ins / s.gross * 100 : 0;
    return s;
  }

  function renderNet(s1, issues) {
    var s = state3(s1);
    var body = document.getElementById('netBody');
    if (issues && issues.length) {
      body.innerHTML = invalidHero(issues[0], '① 시간제 vs 연간 탭과 연결된 입력값입니다 · 빨간 테두리 칸을 고쳐 주세요');
      setView('net', issues[0].msg, '—', true);
      return;
    }
    if (!(s.gross > 0) || !(s.hours > 0)) {
      var msg = '시간당 배달 건수·건당 단가를 입력해 주세요';
      body.innerHTML = '<div class="res-hero"><div class="lbl bad">' + msg + '</div><div class="big neutral">—</div></div>';
      setView('net', msg, '—', true);
      return;
    }
    var html = '<div class="res-hero">' +
      '<div class="lbl">보험료·원천징수·유류비를 뺀 실질 순수익 (월)</div>' +
      '<div class="big ' + (s.net > 0 ? 'pos' : 'neg') + '">' + LC.won(Math.round(s.net)) + '</div>' +
      '<div class="sub">실질 시급 <b>' + LC.won(s.hourly) + '</b> · 건당 <b>' + LC.won(s.perOrder) + '</b> · 하루 ' + LC.won(s.perDay) + '</div>' +
      '<div class="pill">보험료 빼기 전 시급 ' + LC.won(s.hourlyBefore) + ' → 보험 반영 후 ' + LC.won(s.hourly) + ' (−' + LC.won(s.hourlyBefore - s.hourly) + ')</div>' +
      '</div>';

    html += '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>항목</th><th>월 금액</th><th>1건당</th></tr></thead><tbody>';
    html += '<tr><td class="k">배달 수입 (' + LC.comma(s.orders, 0) + '건)</td><td>' + LC.won(s.gross) + '</td><td>' + LC.won(s.fee) + '</td></tr>';
    html += '<tr><td class="k">원천징수 ' + LC.pct(s.taxRate * 100, 1) + '</td><td>−' + LC.won(s.withhold) + '</td><td>−' + LC.won(s.fee * s.taxRate) + '</td></tr>';
    html += '<tr><td class="k">유상운송보험 (' + (s.which === 'auto' ? (s.insTime <= s.insAnn ? '시간제' : '월간·연간') : (s.which === 'time' ? '시간제' : '월간·연간')) + ')</td><td>−' + LC.won(s.ins) + '</td><td>−' + LC.won(s.orders > 0 ? s.ins / s.orders : 0) + '</td></tr>';
    html += '<tr><td class="k">유류비</td><td>−' + LC.won(s.fuel) + '</td><td>−' + LC.won(s.orders > 0 ? s.fuel / s.orders : 0) + '</td></tr>';
    html += '<tr><td class="k">기타(리스·정비·통신)</td><td>−' + LC.won(s.etc) + '</td><td>−' + LC.won(s.orders > 0 ? s.etc / s.orders : 0) + '</td></tr>';
    html += '<tr class="sum"><td>실질 순수익</td><td>' + LC.won(Math.round(s.net)) + '</td><td>' + LC.won(s.perOrder) + '</td></tr>';
    html += '</tbody></table></div>';

    html += '<div class="stats" style="margin-top:14px">' +
      '<div class="stat accent"><div class="k">실질 시급</div><div class="v">' + LC.won(s.hourly) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">건당 실질 순수익</div><div class="v">' + LC.won(s.perOrder) + '</div></div>' +
      '<div class="stat"><div class="k">하루 순수익</div><div class="v">' + LC.won(s.perDay) + '</div></div>' +
      '<div class="stat warn"><div class="k">보험료가 수입에서 차지</div><div class="v">' + LC.pct(s.insShare, 1) + '</div></div>' +
      '</div>';

    var n = [];
    n.push('시간제 보험료는 <b>배차 수락부터 배달 완료까지</b>만 과금됩니다. 앱을 켜 두고 대기하는 시간은 들어가지 않으므로, 실제 과금 시간은 화면에 찍히는 접속 시간보다 짧습니다.');
    n.push('원천징수 ' + LC.pct(s.taxRate * 100, 1) + '는 <b>미리 떼는 세금</b>입니다. 2027년 1월 1일 지급분부터 인적용역 사업소득 원천징수가 3%→2%로 내려가 지방소득세까지 3.3%→2.2%가 되지만, 1년 실제 세금은 2028년 5월 종합소득세 신고에서 정해집니다. 환급이 줄거나 더 낼 수 있으니 늘어난 입금액 일부는 남겨 두세요.');
    n.push('유류비·정비비·리스료는 <b>사업 경비</b>로 필요경비에 넣을 수 있습니다. 종합소득세 신고 때 경비율(단순경비율 또는 장부)로 정산되므로, 카드·세금계산서를 모아 두면 세금이 줄어듭니다.');
    n.push('건당 단가가 낮은 배민·쿠팡이츠 묶음 배달은 <b>건당 실질 순수익</b>이 떨어집니다. 시간당 건수를 올리는 것보다 건당 단가가 높은 심부름·퀵을 섞는 편이 시급에 유리할 수 있습니다.');
    var notes = '<ul class="advice-list">';
    n.forEach(function (t, i) { notes += '<li><span class="n">' + (i + 1) + '</span><div>' + t + '</div></li>'; });
    notes += '</ul>';
    html += '<div class="sec">이 계산에 없는 것</div>' + notes;

    body.innerHTML = nwWrap(html);

    setView('net', '실질 시급 ' + LC.won(s.hourly) + ' · 건당 ' + LC.won(s.perOrder), LC.won(Math.round(s.net)) + ' /월', false);

    COPY.net = '[라이더 실질 순수익] 월 ' + LC.comma(s.hours) + '시간 · ' + LC.comma(s.orders, 0) + '건\n' +
      '수입 ' + LC.won(s.gross) + ' − 원천징수 ' + LC.won(s.withhold) + ' − 보험 ' + LC.won(s.ins) +
      ' − 유류 ' + LC.won(s.fuel) + ' − 기타 ' + LC.won(s.etc) + '\n' +
      '= 순수익 ' + LC.won(Math.round(s.net)) + ' · 실질 시급 ' + LC.won(s.hourly) + ' · 건당 ' + LC.won(s.perOrder) + '\n' +
      '※ 2026-12-16 기준 · 참고용';
  }

  function renderAll() {
    var s1 = state1();
    var issues = validate1(s1);
    markBad(issues.map(function (x) { return x.f; }));
    renderTime(s1, issues);
    renderDiscount(issues);
    renderNet(s1, issues);
    LAST = s1;
    applySticky();
    LC.lastCopy = (COPY.time || '') + '\n\n' + (COPY.net || '');
  }

  /* ---------- 결과 이미지(1080×1350) ---------- */
  var LAST = null;
  var COPY = {};

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  function card(g, x, y, w, h, title, sub, rows, accent) {
    var F = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g.fillStyle = '#0f1722'; g.strokeStyle = '#1e2b3c'; g.lineWidth = 1;
    roundRect(g, x, y, w, h, 22); g.fill(); g.stroke();
    g.fillStyle = accent; g.fillRect(x, y, w, 6);
    g.fillStyle = '#8497ac'; g.font = '700 22px ' + F;
    g.fillText(title, x + 30, y + 58);
    g.fillStyle = '#c9d7e7'; g.font = '800 28px ' + F;
    g.fillText(sub, x + 30, y + 96);
    var ry = y + 152;
    rows.forEach(function (r, i) {
      var isTotal = i === rows.length - 1;
      g.fillStyle = isTotal ? '#e9f1fa' : '#8497ac';
      g.font = (isTotal ? '800 ' : '400 ') + (isTotal ? 26 : 23) + 'px ' + F;
      g.fillText(r[0], x + 30, ry);
      g.fillStyle = isTotal ? accent : '#d3dfec';
      g.font = (isTotal ? '800 ' : '700 ') + (isTotal ? 30 : 23) + 'px ' + F;
      g.textAlign = 'right';
      g.fillText(r[1], x + w - 30, ry);
      g.textAlign = 'left';
      if (isTotal) {
        g.strokeStyle = '#243549'; g.beginPath();
        g.moveTo(x + 30, ry + 16); g.lineTo(x + w - 30, ry + 16); g.stroke();
        ry += 58;
      } else { ry += 44; }
    });
  }

  function saveCard() {
    if (!LAST || validate1(LAST).length) { LC.toast('먼저 빨간 테두리 입력칸을 고쳐 주세요'); return; }
    var s = LAST, s3 = state3(s);
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    var F = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif';

    g.fillStyle = '#070b12'; g.fillRect(0, 0, W, H);
    var rg = g.createRadialGradient(140, -80, 0, 140, -80, 900);
    rg.addColorStop(0, 'rgba(91,147,247,.30)'); rg.addColorStop(1, 'rgba(7,11,18,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, 900);
    var rg2 = g.createRadialGradient(940, 60, 0, 940, 60, 760);
    rg2.addColorStop(0, 'rgba(46,230,168,.20)'); rg2.addColorStop(1, 'rgba(7,11,18,0)');
    g.fillStyle = rg2; g.fillRect(0, 0, W, 800);

    g.fillStyle = '#2ee6a8'; g.font = '700 26px ' + F;
    g.fillText('생활계산기 · 라이더 유상운송보험', 72, 108);
    g.fillStyle = '#e9f1fa'; g.font = '800 60px ' + F;
    g.fillText('시간제 vs 월간·연간', 72, 186);
    g.fillStyle = '#8497ac'; g.font = '400 25px ' + F;
    g.fillText('2026.12.3. 가입 의무화 · 교통안전 할인 최대 11% 반영', 72, 232);

    var annualWins = s.diff > 0;
    var gap = Math.abs(s.diff);
    var vTxt = s.be.never ? ('월 ' + LC.comma(s.hours) + '시간 → 시간제가 유리')
      : (annualWins ? ('월 ' + LC.comma(s.hours) + '시간 → 월간·연간이 유리') : ('월 ' + LC.comma(s.hours) + '시간 → 시간제가 유리'));
    var vAmt = s.be.never ? LC.won(gap) : (annualWins ? '+' + LC.won(gap) : '−' + LC.won(gap));
    g.fillStyle = 'rgba(17,28,46,.92)';
    g.strokeStyle = 'rgba(91,147,247,.55)'; g.lineWidth = 2;
    roundRect(g, 72, 282, W - 144, 200, 26); g.fill(); g.stroke();
    g.fillStyle = '#b6c5d6'; g.font = '700 28px ' + F;
    g.fillText(vTxt, 108, 340);
    g.fillStyle = '#2ee6a8'; g.font = '800 70px ' + F;
    g.fillText(vAmt + ' /월', 108, 420);

    var cw = (W - 144 - 28) / 2;
    card(g, 72, 520, cw, 430, '시간제 보험', LC.won(s.rate) + '/시간', [
      ['월 보험료', LC.won(s.timeCost)],
      ['연 보험료', LC.won(s.timeCost * 12)],
      ['실효 단가', LC.won(s.timePerHour) + '/h'],
      ['과금 기준', '배차~완료'],
      ['연 환산', LC.man(s.timeCost * 12)]
    ], '#5b93f7');
    card(g, 72 + cw + 28, 520, cw, 430, '월간·연간 보험', (s.disc > 0 ? s.disc + '% 할인 ' : '') + '월 환산', [
      ['할인 전', LC.won(s.ann)],
      ['할인 반영', LC.won(s.annDisc)],
      ['월 환산', LC.won(s.annMonth)],
      ['손익분기', s.be.never ? '역전 없음' : '월 ' + LC.comma(s.be.hours, 0) + '시간'],
      ['연 환산', LC.man(s.annDisc)]
    ], '#2ee6a8');

    g.fillStyle = '#0f1722'; g.strokeStyle = '#1e2b3c'; g.lineWidth = 1;
    roundRect(g, 72, 984, W - 144, 148, 20); g.fill(); g.stroke();
    g.fillStyle = '#8497ac'; g.font = '700 24px ' + F;
    g.fillText('건당 실질 순수익 · 실질 시급', 108, 1032);
    g.fillStyle = '#e9f1fa'; g.font = '800 40px ' + F;
    g.fillText(LC.won(s3.perOrder) + ' /건', 108, 1092);
    g.fillStyle = '#2ee6a8'; g.font = '800 34px ' + F;
    g.textAlign = 'right'; g.fillText(LC.won(s3.hourly) + ' /시간', W - 108, 1092); g.textAlign = 'left';

    g.fillStyle = '#66788f'; g.font = '400 22px ' + F;
    g.fillText('loodatools.com/life-calc/rider-insurance', 72, 1206);
    g.fillStyle = '#4a5c72'; g.font = '400 19px ' + F;
    g.fillText('2026.12.3. 생활물류서비스산업발전법 시행 · 공제조합 월(30일) 공제보험 할인 반영', 72, 1250);
    g.fillText('보험료는 나이·배기량·사고이력에 따라 달라지는 참고 추정치입니다.', 72, 1282);

    var d = new Date();
    var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    var a = document.createElement('a');
    a.download = '라이더-유상운송보험-손익분기-' + stamp + '.png';
    a.href = cv.toDataURL('image/png');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    if (window.gtag) { try { window.gtag('event', 'card_download', { source: 'rider_insurance', value: Math.round(gap) }); } catch (e) {} }
    LC.toast('결과 이미지를 저장했어요 (1080×1350)');
  }

  /* ---------- 공유 링크 ---------- */
  function shareUrl() {
    var s = state1();
    var q = '?h=' + Math.round(s.hours) + '&d=' + Math.round(s.days) + '&r=' + Math.round(s.rate) +
      '&c=' + Math.round(s.cap) + '&a=' + Math.round(s.ann) + '&co=' + s.company +
      '&p=' + (s.practice ? 1 : 0) + '&pl=' + (s.plate ? 1 : 0) + '&dt=' + (s.dtg ? 1 : 0);
    LC.writeHash(q.replace(/^\?/, ''));
    return location.origin + location.pathname.replace(/index\.html$/, '') + '#' + q.replace(/^\?/, '');
  }
  function applyQuery() {
    var q = LC.hashParams();
    if (!q.has('h') && !q.has('a')) return false;
    if (q.has('h')) LC.set('inMonthHours', q.get('h'));
    if (q.has('d')) LC.set('inMonthDays', q.get('d'));
    if (q.has('r')) LC.set('inHourRate', q.get('r'));
    if (q.has('c')) LC.set('inDailyCap', q.get('c'));
    if (q.has('a')) { LC.set('inAnnual', q.get('a')); LC.set('inAnn2', q.get('a')); }
    if (q.has('h')) { LC.set('inMonthHours3', q.get('h')); }
    if (q.has('d')) { LC.set('inMonthDays3', q.get('d')); }
    var co = q.get('co') === 'private' ? 'private' : 'coop';
    setSeg('segCompany', co); setSeg('segCompany2', co);
    var p = q.get('p') === '1', pl = q.get('pl') === '1', dt = q.get('dt') === '1';
    var c1 = document.getElementById('chkPractice'), c2 = document.getElementById('chkPlate'), c3 = document.getElementById('chkDtg');
    var d1 = document.getElementById('chkPractice2'), d2 = document.getElementById('chkPlate2'), d3 = document.getElementById('chkDtg2');
    if (c1) c1.checked = p; if (c2) c2.checked = pl; if (c3) c3.checked = dt;
    if (d1) d1.checked = p; if (d2) d2.checked = pl; if (d3) d3.checked = dt;
    return true;
  }
  function setSeg(id, val) {
    var wrap = document.getElementById(id);
    if (!wrap) return;
    wrap.querySelectorAll('button[data-val]').forEach(function (x) { x.classList.toggle('on', x.dataset.val === val); });
  }

  /* ---------- 프리셋 버튼 ---------- */
  function bindPresets() {
    document.querySelectorAll('[data-set]').forEach(function (b) {
      b.addEventListener('click', function () {
        var target = b.getAttribute('data-set');
        var v = Number(b.getAttribute('data-val2')) || 0;
        var co = b.getAttribute('data-co');
        var el = document.getElementById(target);
        if (el) el.value = LC.comma(v);
        if (target === 'inAnnual') { var m2 = document.getElementById('inAnn2'); if (m2) m2.value = LC.comma(v); }
        if (target === 'inAnn2') { var m1 = document.getElementById('inAnnual'); if (m1) m1.value = LC.comma(v); }
        if (target === 'inAnnual' && co) setSeg('segCompany', co);
        if (target === 'inAnnual' && co) setSeg('segCompany2', co);
        if (target === 'inAnn2' && co) { setSeg('segCompany2', co); setSeg('segCompany', co); }
        document.querySelectorAll('[data-set="' + target + '"]').forEach(function (x) { x.classList.toggle('on', x === b); });
        renderAll();
      });
    });
  }

  /* ---------- 탭 간 입력 동기화 (①과 ②③이 같은 조건을 보도록) ---------- */
  function mirrorInput(a, b) {
    var ea = document.getElementById(a), eb = document.getElementById(b);
    if (!ea || !eb) return;
    var copy = function (from, to) {
      if (to.type === 'checkbox') to.checked = from.checked;
      else to.value = to.hasAttribute('data-money') ? LC.comma(LC.num(from.value)) : from.value;
    };
    ea.addEventListener('input', function () { copy(ea, eb); });
    ea.addEventListener('change', function () { copy(ea, eb); });
    eb.addEventListener('input', function () { copy(eb, ea); });
    eb.addEventListener('change', function () { copy(eb, ea); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    applyQuery();
    mirrorInput('inAnnual', 'inAnn2');
    mirrorInput('chkPractice', 'chkPractice2');
    mirrorInput('chkPlate', 'chkPlate2');
    mirrorInput('chkDtg', 'chkDtg2');
    mirrorInput('inMonthHours', 'inMonthHours3');
    mirrorInput('inMonthDays', 'inMonthDays3');
    bindPresets();
    var ids = ['inMonthHours', 'inMonthDays', 'inHourRate', 'inDailyCap', 'inAnnual',
      'inAnn2', 'inOrdersPerHour', 'inOrderFee', 'inMonthHours3', 'inMonthDays3', 'inFuel', 'inEtc'];
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', renderAll);
      el.addEventListener('change', renderAll);
    });
    document.querySelectorAll('#riderForm input[type="checkbox"], #discForm input[type="checkbox"]').forEach(function (el) {
      el.addEventListener('change', renderAll);
    });
    LC.bindSeg('segCompany', function (val) { setSeg('segCompany2', val); renderAll(); });
    LC.bindSeg('segCompany2', function (val) { setSeg('segCompany', val); renderAll(); });
    LC.bindSeg('segTax', renderAll);
    LC.bindSeg('segWhich', renderAll);
    LC.bindTabs(renderAll);
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    var b = document.getElementById('btnSave');
    if (b) b.addEventListener('click', saveCard);
    var sh = document.getElementById('btnShare');
    if (sh) sh.addEventListener('click', function () {
      if (window.gtag) { try { window.gtag('event', 'share_link', { source: 'rider_insurance' }); } catch (e) {} }
      LC.copy(shareUrl(), '결과 링크를');
    });
    renderAll();
  });
})();
