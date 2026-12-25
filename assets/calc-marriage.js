/* 혼인신고 12월 vs 1월 손익분기 계산기
   - 2026.12.31 이전 신고: 혼인세액공제 1인 50만 원(조특법 제92조, 산출세액 한도) + 지방소득세 10% 효과 = 110%
   - 2027.1.1 이후 신고: 혼인지원금 부부 100만 원(2027 예산 편성·건강가정기본법 개정안 심사 중) × 지급확률 가정
   - 12월 신고 시 배우자 기본공제(150만 원) 추가 가능(배우자 소득금액 100만 원 이하) */
(function () {
  'use strict';
  var LC = window.LC;

  var CREDIT = 500000;        /* 혼인세액공제 1인 */
  var GRANT = 1000000;        /* 혼인지원금 부부 */
  var SPOUSE_DED = 1500000;   /* 배우자 기본공제 */
  var LOCAL = 1.1;            /* 소득세가 줄면 지방소득세(결정세액의 10%)도 함께 줄어든다 */

  /* ---------- 2026년 귀속 근로소득세 추정 (간이 근사) ---------- */
  var BR = [
    [14000000, 0.06, 0], [50000000, 0.15, 1260000], [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000], [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000], [1000000000, 0.42, 35940000], [Infinity, 0.45, 65940000]
  ];
  function bracketTax(base) {
    if (!(base > 0)) return 0;
    for (var i = 0; i < BR.length; i++) {
      if (base <= BR[i][0]) return Math.max(0, base * BR[i][1] - BR[i][2]);
    }
    return 0;
  }
  function bracketRate(base) {
    if (!(base > 0)) return 0.06;
    for (var i = 0; i < BR.length; i++) {
      if (base <= BR[i][0]) return BR[i][1];
    }
    return 0.45;
  }
  function laborDeduction(G) {
    var d;
    if (G <= 5000000) d = G * 0.7;
    else if (G <= 15000000) d = 3500000 + (G - 5000000) * 0.4;
    else if (G <= 45000000) d = 7500000 + (G - 15000000) * 0.15;
    else if (G <= 100000000) d = 12000000 + (G - 45000000) * 0.05;
    else d = 14750000 + (G - 100000000) * 0.02;
    return Math.min(d, 20000000);
  }
  function wageTaxCredit(calcTax, G) {
    var c = calcTax <= 1300000 ? calcTax * 0.55 : 1300000 * 0.55 + (calcTax - 1300000) * 0.30;
    var cap;
    if (G <= 33000000) cap = 740000;
    else if (G <= 70000000) cap = Math.max(660000, 740000 - (G - 33000000) * 0.008);
    else if (G <= 120000000) cap = Math.max(500000, 660000 - (G - 70000000) * 0.5);   /* 소득세법 제59조 제2항: ×1/2 */
    else cap = Math.max(200000, 500000 - (G - 120000000) * 0.5);
    return Math.max(0, Math.min(c, cap));
  }
  function floor10(n) { return Math.floor((n + 1e-6) / 10) * 10; }

  /* 총급여 → 2026년 귀속 결정세액 추정 */
  function estAnnual(gross, dependents) {
    if (!(gross > 0)) return { gross: 0, base: 0, out: 0, decision: 0, marginal: 0.06, insurance: 0 };
    var m = gross / 12;
    var penM = floor10(Math.min(Math.max(m, 410000), 6590000) * 0.0475);
    var healthM = floor10(Math.min(m * 0.03595, 4591740));   /* 4,591,740원은 보수월액이 아니라 보험료(본인부담)의 상한 */
    var ltcM = floor10(healthM * 0.1314);
    var empM = floor10(m * 0.009);
    var pension = penM * 12;                          /* 연금보험료공제 */
    var special = (healthM + ltcM + empM) * 12;       /* 특별소득공제(건강·장기요양·고용보험료) */
    var insurance = pension + special;
    var personal = (1 + (dependents || 0)) * 1500000;
    function settle(deduct, standardCredit) {
      var base = Math.max(0, Math.floor((gross - laborDeduction(gross) - deduct - personal) / 1000) * 1000);
      var out = Math.round(bracketTax(base));
      var credit = Math.min(wageTaxCredit(out, gross), out);
      return { base: base, out: out, decision: Math.max(0, floor10(out - credit - standardCredit)) };
    }
    /* 표준세액공제 13만 원은 특별소득공제(건강·고용보험료 등)를 신청하지 않은 경우에만 받는다(소득세법 제59조의4 제9항).
       둘을 함께 빼지 않고, 결정세액이 더 작아지는 쪽을 고른다. */
    var withSpecial = settle(insurance, 0);
    var withStandard = settle(pension, 130000);
    var best = withStandard.decision < withSpecial.decision ? withStandard : withSpecial;
    return {
      gross: gross, base: best.base, out: best.out, decision: best.decision,
      marginal: bracketRate(best.base), insurance: insurance
    };
  }

  /* 결정세액 → 한계세율 추정 (배우자 기본공제 절세액 계산용) */
  function marginalFromDecision(decision) {
    if (!(decision > 0)) return 0.06;
    var outEst = decision + 730000; /* 근로소득세액공제 + 표준세액공제 13만 원 가정 */
    for (var i = 0; i < BR.length; i++) {
      var base = (outEst + BR[i][2]) / BR[i][1];
      var prev = i === 0 ? 0 : BR[i - 1][0];
      if (base <= BR[i][0] && base > prev) return BR[i][1];
    }
    return 0.45;
  }

  /* 차액 표기 — 어느 쪽이 얼마나 유리한지 한눈에: 12월 +20만원 / 1월 +20만원 / 0원 */
  function diffTag(n) {
    if (n === 0) return '0원';
    var a = Math.abs(n);
    var amt = (a >= 10000 && a % 10000 === 0) ? LC.man(a) : LC.won(a);
    return (n > 0 ? '1월 +' : '12월 +') + amt;
  }

  /* ---------- 상태 ---------- */
  function readState() {
    var mode = LC.segVal('segMode', 'gross');
    var s = {
      mode: mode, grossSelf: 0, grossSpouse: 0, depSelf: 0, depSpouse: 0,
      decSelf: 0, decSpouse: 0, rate: 0.06, prob: 90
    };
    s.usedSelf = LC.checked('chkUsedSelf');
    s.usedSpouse = LC.checked('chkUsedSpouse');
    s.spouseDed = LC.checked('chkSpouseDed');
    var probEl = document.getElementById('inProb');
    s.prob = probEl ? Number(probEl.value) || 90 : 90;

    if (mode === 'gross') {
      s.grossSelf = LC.val('inGrossSelf');
      s.grossSpouse = LC.val('inGrossSpouse');
      s.depSelf = LC.val('inDepSelf');
      s.depSpouse = LC.val('inDepSpouse');
      var a = estAnnual(s.grossSelf, s.depSelf);
      var b = estAnnual(s.grossSpouse, s.depSpouse);
      s.decSelf = a.decision; s.decSpouse = b.decision;
      s.rate = s.decSelf >= s.decSpouse ? a.marginal : b.marginal;
      /* 배우자 기본공제 절세액 = 부양가족 1명을 더했을 때 줄어드는 결정세액(근로소득세액공제 변동까지 반영) */
      var hold = s.decSelf >= s.decSpouse ? { g: s.grossSelf, d: s.depSelf, e: a } : { g: s.grossSpouse, d: s.depSpouse, e: b };
      s.dedExact = Math.max(0, hold.e.decision - estAnnual(hold.g, (hold.d || 0) + 1).decision);
      s.est = true;
    } else {
      s.decSelf = LC.val('inDecSelf');
      s.decSpouse = LC.val('inDecSpouse');
      s.rate = marginalFromDecision(Math.max(s.decSelf, s.decSpouse));
      /* 공유 링크로 받은 결정세액을 그대로 두었다면 보낸 쪽이 계산한 절세액을 쓴다(같은 링크 = 같은 결과) */
      if (SHARED && SHARED.a === s.decSelf && SHARED.b === s.decSpouse) s.dedExact = SHARED.d;
      s.est = false;
    }
    return s;
  }

  function compute(s) {
    var creditSelf = s.usedSelf ? 0 : Math.min(CREDIT, Math.max(0, s.decSelf));
    var creditSpouse = s.usedSpouse ? 0 : Math.min(CREDIT, Math.max(0, s.decSpouse));
    var dedRaw = s.spouseDed ? (s.dedExact != null ? s.dedExact : Math.round(SPOUSE_DED * s.rate)) : 0;
    /* 한 사람의 소득세 감소액은 그 사람의 결정세액을 넘을 수 없다:
       배우자 기본공제를 받는 쪽(결정세액이 큰 쪽)이 혼인세액공제를 채우고 남은 결정세액까지만 인정한다 */
    var room = s.decSelf >= s.decSpouse ? s.decSelf - creditSelf : s.decSpouse - creditSpouse;
    var dedSaving = Math.min(dedRaw, Math.max(0, room));
    var subCredit = creditSelf + creditSpouse + dedSaving;   /* 소득세 감소분 */
    var localTax = Math.round((subCredit * 0.1) / 10) * 10;  /* 지방소득세 함께 감소 */
    var decTotal = subCredit + localTax;
    var janFull = GRANT;
    var janTotal = Math.round((janFull * s.prob) / 100);
    var diff = janTotal - decTotal;
    var breakEvenCredit = Math.round(janTotal / LOCAL);
    return {
      creditSelf: creditSelf, creditSpouse: creditSpouse, dedSaving: dedSaving, dedCapped: dedSaving < dedRaw,
      subCredit: subCredit, localTax: localTax, decTotal: decTotal,
      janFull: janFull, janTotal: janTotal, diff: diff, breakEvenCredit: breakEvenCredit,
      noTaxSelf: !(s.decSelf > 0), noTaxSpouse: !(s.decSpouse > 0)
    };
  }

  /* ---------- 렌더 ---------- */
  var LAST = null;
  var SHARED = null;   /* 공유 링크로 받은 {a, b, d} */

  /* 히어로 배지의 D-day는 고정 문구가 아니라 오늘 날짜(한국 시간)로 계산한다 */
  function ddayBadge() {
    var el = document.getElementById('mtBadge');
    if (!el) return;
    var now = new Date();
    var kst = new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60000);
    var today = Date.UTC(kst.getFullYear(), kst.getMonth(), kst.getDate());
    var left = Math.round((Date.UTC(2026, 11, 31) - today) / 86400000);
    if (left > 0) el.textContent = 'D-' + left + ' · 2026.12.31 신고분까지 세액공제';
    else if (left === 0) el.textContent = 'D-DAY · 오늘(2026.12.31) 신고분까지 세액공제';
    else el.textContent = '혼인세액공제 신고 기한(2026.12.31) 종료';
  }

  function render() {
    var s = readState();
    var c = compute(s);
    LAST = { s: s, c: c };
    var body = document.getElementById('mtBody');
    var probLbl = document.getElementById('probOut');
    if (probLbl) probLbl.textContent = s.prob + '%';

    if (s.mode === 'gross' && !(s.grossSelf > 0) && !(s.grossSpouse > 0)) {
      body.innerHTML = '<div class="res-hero"><div class="lbl">부부의 연봉 또는 결정세액을 입력해 주세요</div><div class="big neutral">—</div><div class="sub">한 사람만 입력해도 계산됩니다</div></div>';
      return;
    }
    if (s.mode === 'dec' && !(s.decSelf > 0) && !(s.decSpouse > 0) && !s.spouseDed) {
      body.innerHTML = '<div class="res-hero"><div class="lbl">부부의 결정세액을 입력해 주세요</div><div class="big neutral">—</div><div class="sub">원천징수영수증의 결정세액(혼인세액공제 반영 전)</div></div>';
      return;
    }

    var vLabel, vBig, vPill, vPillCls, vColor;
    if (c.diff > 0) {
      vLabel = '1월 1일 이후 신고가 유리';
      vBig = '+' + LC.won(c.diff);
      vPill = '혼인지원금 지급확률 ' + s.prob + '% 가정 · 지급 근거 법 심사 중';
      vPillCls = 'warn';
      vColor = 'pos';
    } else if (c.diff < 0) {
      vLabel = '12월 31일 이전 신고가 유리';
      vBig = '+' + LC.won(-c.diff);
      vPill = '세액공제는 현행법 확정 · 2027년 1~2월 입금';
      vPillCls = '';
      vColor = 'pos';
    } else {
      vLabel = '금액이 같습니다 — 확정성으로 판단';
      vBig = '0원';
      vPill = '세액공제는 시행 중 · 지원금은 지급 근거 법 심사 중';
      vPillCls = 'warn';
      vColor = 'neutral';
    }

    var html = '<div class="res-hero">' +
      '<div class="lbl">' + vLabel + '</div>' +
      '<div class="big ' + vColor + '">' + vBig + '</div>' +
      '<div class="sub">12월 신고 <b>' + LC.won(c.decTotal) + '</b> vs 1월 신고 <b>' + LC.won(c.janTotal) + '</b></div>' +
      '<div class="pill ' + vPillCls + '">' + vPill + '</div>' +
      '</div>';

    /* 표 */
    html += '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>항목</th><th>12/31 이전</th><th>1/1 이후</th></tr></thead><tbody>';
    html += '<tr><td class="k">본인 몫</td><td>' + LC.won(c.creditSelf) + '</td><td>' + LC.won(GRANT / 2) + '</td></tr>';
    html += '<tr><td class="k">배우자 몫</td><td>' + LC.won(c.creditSpouse) + '</td><td>' + LC.won(GRANT / 2) + '</td></tr>';
    if (s.spouseDed) {
      html += '<tr><td class="k">배우자 기본공제<small style="color:var(--muted)"> ' + (s.dedExact != null ? '150만 공제 전후 결정세액 차이' : '150만×' + (s.rate * 100).toFixed(0) + '%') + '</small></td><td>' + LC.won(c.dedSaving) + '</td><td>—</td></tr>';
    }
    html += '<tr><td class="k">소계</td><td>' + LC.won(c.subCredit) + '</td><td>' + LC.won(c.janFull) + '</td></tr>';
    html += '<tr><td class="k">지방소득세 10%</td><td>+' + LC.won(c.localTax) + '</td><td>—</td></tr>';
    if (s.prob < 100) {
      html += '<tr><td class="k">지급확률 ' + s.prob + '%</td><td>—</td><td>−' + LC.won(c.janFull - c.janTotal) + '</td></tr>';
    }
    html += '<tr class="sum"><td>합계</td><td>' + LC.won(c.decTotal) + '</td><td>' + LC.won(c.janTotal) + '</td></tr>';
    html += '<tr><td class="k">차액</td><td>' + (c.diff < 0 ? '+' + LC.won(-c.diff) : (c.diff === 0 ? '0원' : '—')) + '</td><td>' + (c.diff > 0 ? '+' + LC.won(c.diff) : (c.diff === 0 ? '0원' : '—')) + '</td></tr>';
    html += '<tr><td class="k">입금 시점</td><td>2027년 1~2월</td><td>2027년 하반기</td></tr>';
    html += '<tr><td class="k">지급 근거</td><td>현행법</td><td>법안 심사 중</td></tr>';
    html += '</tbody></table></div>';
    html += '<p class="tip" style="margin-top:6px">1월 쪽은 혼인지원금 100만 원 × 지급확률 ' + s.prob + '%입니다. 접수처·서류·기한 등 <b>신청 지침은 아직 확정되지 않았습니다</b>.</p>';

    /* 막대 비교 */
    var mx = Math.max(c.decTotal, c.janTotal, 1);
    html += '<div style="margin-top:14px">' +
      '<div class="bar-row"><div class="bar-label"><span>12/31 이전 · 세액공제+지방소득세</span><b>' + LC.won(c.decTotal) + '</b></div><div class="bar alt"><i style="width:' + Math.max(2, c.decTotal / mx * 100) + '%"></i></div></div>' +
      '<div class="bar-row"><div class="bar-label"><span>1/1 이후 · 혼인지원금 × ' + s.prob + '%</span><b>' + LC.won(c.janTotal) + '</b></div><div class="bar"><i style="width:' + Math.max(2, c.janTotal / mx * 100) + '%"></i></div></div>' +
      '</div>';

    /* 지표 */
    html += '<div class="stats" style="margin-top:14px">' +
      '<div class="stat accent"><div class="k">손익분기</div><div class="v">' + LC.man(c.breakEvenCredit) + '</div></div>' +
      '<div class="stat ' + (c.diff > 0 ? 'warn' : 'accent-b') + '"><div class="k">차액</div><div class="v">' + diffTag(c.diff) + '</div></div>' +
      '<div class="stat"><div class="k">세액공제 인정</div><div class="v">' + LC.won(c.creditSelf + c.creditSpouse) + '</div></div>' +
      '<div class="stat ' + (c.diff > 0 ? 'warn' : '') + '"><div class="k">지원금 미지급 시</div><div class="v">' + LC.won(c.decTotal) + '</div></div>' +
      '</div>';

    /* 해석 */
    var n = [];
    if (c.diff > 0) {
      var why = (c.noTaxSelf || c.noTaxSpouse)
        ? '낼 세금이 그만큼 없어서'
        : (s.usedSelf || s.usedSpouse ? '이미 공제를 받은 이력이 있어서' : '한도 밖으로 넘치는 몫이 있어서');
      n.push('세액공제로 <b>실제 인정되는 금액이 손익분기(' + LC.man(c.breakEvenCredit) + ')에 못 미칩니다</b>(현재 ' + LC.won(c.creditSelf + c.creditSpouse) + '). 세액공제는 산출세액을 넘을 수 없고 ' + why + ' 남는 몫은 다음 해로 넘어가지 않고 사라집니다. 소득과 무관하게 100만 원을 주는 <b>1월 신고 쪽이 ' + LC.won(c.diff) + ' 더 많습니다</b>.');
      n.push('다만 지원금은 <b>지급 근거 법(건강가정기본법 개정안)이 국회 심사 중</b>이고 신청 지침도 나오지 않았습니다. 예산 1,663억 원은 2026년 12월 2일 의결로 확보됐지만, 법이 통과되지 않으면 지급 시기와 소급 여부가 흔들립니다. 이 위험까지 감수할지가 마지막 판단입니다.');
    } else if (c.diff < 0) {
      n.push('12월 신고 쪽 혼인세액공제 인정액은 본인 ' + LC.won(c.creditSelf) + ' · 배우자 ' + LC.won(c.creditSpouse) + '이고, 여기에 <b>지방소득세 10%</b>가 함께 줄어 실제 감소액은 ' + LC.won(c.decTotal) + '입니다.' + (c.dedSaving > 0 ? ' 배우자 기본공제 절세 ' + LC.won(c.dedSaving) + '까지 더해졌습니다.' : '') + ' 1월 신고의 혼인지원금 기대값 ' + LC.won(c.janTotal) + '보다 <b>' + LC.won(-c.diff) + ' 많아 12월이 유리합니다</b>.');
      n.push('세액공제는 <b>현행법으로 확정</b>돼 있고 돈도 2027년 1~2월 연말정산에서 바로 돌아옵니다. 지원금은 법 통과와 하반기 지급을 기다려야 하므로 금액과 확정성 모두 12월 쪽이 낫습니다.');
    } else {
      n.push('부부 합계 결정세액이 <b>손익분기(' + LC.man(c.breakEvenCredit) + ') 부근</b>이라 두 날짜의 금액이 사실상 같습니다. 세액공제 100만 원에 지방소득세 10%를 더하면 ' + LC.won(c.decTotal) + '이고, 지원금은 확률 ' + s.prob + '%로 ' + LC.won(c.janTotal) + '입니다.');
      n.push('세액공제는 현행법으로 이미 시행 중이고 2027년 1~2월에 돌아옵니다. 지원금은 예산만 확정됐고 지급 근거 법이 소관위에 계류 중이며 지급은 2027년 하반기입니다. <b>같은 금액이면 12월 신고</b>가 무난합니다.');
    }
    if (c.noTaxSelf || c.noTaxSpouse) {
      n.push((c.noTaxSelf ? '본인' : '배우자') + '의 결정세액이 0원이라 그 몫의 세액공제 50만 원은 쓰이지 못합니다. 12월 신고의 실익이 그만큼 줄어듭니다.');
    }
    if (s.spouseDed) {
      n.push('배우자 기본공제 150만 원은 <b>12월 31일까지 혼인신고</b>해야 그해(2026년 귀속) 연말정산에 넣을 수 있습니다. 배우자 소득금액이 100만 원(총급여 500만 원)을 넘으면 받을 수 없으니 맞벌이라면 체크를 풀어야 합니다.' + (c.dedCapped ? ' 다만 소득세는 결정세액보다 더 줄어들 수 없어, 혼인세액공제를 채우고 남은 결정세액(' + LC.won(c.dedSaving) + ')까지만 절세액으로 반영했습니다.' : '') + (s.dedExact == null ? ' 결정세액만으로는 세율 구간을 알 수 없어 ' + (s.rate * 100).toFixed(0) + '%로 추정했습니다. 과세표준이 구간 경계(1,400만·5,000만·8,800만 원) 근처라면 "연봉으로 추정" 쪽 결과가 더 정확합니다.' : ''));
    }
    n.push('지방소득세는 소득세 결정세액의 10%라, 소득세를 줄이면 지방소득세도 함께 줄어 <b>공제 효과가 110%</b>가 됩니다(지방세법 제103조의15).');
    var notes = '<ul class="advice-list">';
    n.forEach(function (t, i) {
      notes += '<li><span class="n">' + (i + 1) + '</span><div>' + t + '</div></li>';
    });
    notes += '</ul>';
    html += '<div class="sec">왜 이렇게 나오나</div>' + notes;

    body.innerHTML = html;

    LC.lastCopy = '[혼인신고 손익분기] 2026-12-16 기준\n' +
      '12/31 이전 신고: 세액공제 본인 ' + LC.won(c.creditSelf) + ' + 배우자 ' + LC.won(c.creditSpouse) +
      (c.dedSaving > 0 ? ' + 배우자공제 ' + LC.won(c.dedSaving) : '') +
      ' + 지방소득세 ' + LC.won(c.localTax) + ' = ' + LC.won(c.decTotal) + '\n' +
      '1/1 이후 신고: 혼인지원금 ' + LC.won(c.janFull) + ' × ' + s.prob + '% = ' + LC.won(c.janTotal) + ' (2027년 하반기)\n' +
      '→ ' + (c.diff > 0 ? '차액 1월 +' + LC.won(c.diff) + ' (1월 신고 유리)' : (c.diff < 0 ? '차액 12월 +' + LC.won(-c.diff) + ' (12월 신고 유리)' : '차액 0원 — 금액 동일, 확정성 기준 12월')) +
      '\n※ 손익분기 = 부부 세액공제 인정 ' + LC.man(c.breakEvenCredit);
  }

  /* ---------- 공유 링크 ---------- */
  function shareUrl() {
    var s = readState();
    var used = (s.usedSelf ? 1 : 0) + (s.usedSpouse ? 2 : 0);
    var q = '?a=' + Math.round(s.decSelf) + '&b=' + Math.round(s.decSpouse) +
      '&p=' + s.prob + '&used=' + used + '&sd=' + (s.spouseDed ? 1 : 0) +
      (s.spouseDed && s.dedExact != null ? '&d=' + Math.round(s.dedExact) : '');
    LC.writeHash(q.replace(/^\?/, ''));
    return location.origin + location.pathname.replace(/index\.html$/, '') + '#' + q.replace(/^\?/, '');
  }
  function applyQuery() {
    var q = LC.hashParams();
    if (!q.has('a') && !q.has('b')) return false;
    var a = Number(q.get('a')) || 0, b = Number(q.get('b')) || 0;
    var d = Number(q.get('d'));
    SHARED = (q.has('d') && d >= 0 && d <= 675000) ? { a: a, b: b, d: d } : null;   /* 150만 × 45%가 상한 */
    /* 결정세액 직접 입력 모드로 전환 */
    var wrapG = document.getElementById('wrapGross'), wrapD = document.getElementById('wrapDec');
    if (wrapG && wrapD) { wrapG.hidden = true; wrapD.hidden = false; }
    var seg = document.getElementById('segMode');
    if (seg) {
      seg.querySelectorAll('button[data-val]').forEach(function (x) { x.classList.toggle('on', x.dataset.val === 'dec'); });
    }
    LC.set('inDecSelf', String(a));
    LC.set('inDecSpouse', String(b));
    var p = Number(q.get('p'));
    if (p >= 50 && p <= 100) {
      var el = document.getElementById('inProb');
      if (el) el.value = String(p);
    }
    var used = Number(q.get('used')) || 0;
    var c1 = document.getElementById('chkUsedSelf'), c2 = document.getElementById('chkUsedSpouse'), c3 = document.getElementById('chkSpouseDed');
    if (c1) c1.checked = !!(used & 1);
    if (c2) c2.checked = !!(used & 2);
    if (c3) c3.checked = q.get('sd') === '1';
    return true;
  }

  /* ---------- 결과 이미지(1080×1350) ---------- */
  function saveCard() {
    if (!LAST) return;
    var s = LAST.s, c = LAST.c;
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
    g.fillText('생활계산기 · 혼인신고 손익분기', 72, 108);
    g.fillStyle = '#e9f1fa'; g.font = '800 62px ' + F;
    g.fillText('12월 31일 vs 1월 1일', 72, 190);
    g.fillStyle = '#8497ac'; g.font = '400 25px ' + F;
    g.fillText('2026.12.16 기준 · 조특법 제92조 / 2027 혼인지원금', 72, 236);

    var vTxt = c.diff > 0 ? '1월 1일 이후 신고가 유리' : (c.diff < 0 ? '12월 31일 이전 신고가 유리' : '금액 동일 · 확정성 기준 12월');
    var vAmt = c.diff > 0 ? '1월 +' + LC.won(c.diff) : (c.diff < 0 ? '12월 +' + LC.won(-c.diff) : '0원');
    g.fillStyle = 'rgba(17,28,46,.92)';
    g.strokeStyle = 'rgba(91,147,247,.55)'; g.lineWidth = 2;
    roundRect(g, 72, 288, W - 144, 208, 26); g.fill(); g.stroke();
    g.fillStyle = '#b6c5d6'; g.font = '700 28px ' + F;
    g.fillText(vTxt, 108, 348);
    g.fillStyle = c.diff === 0 ? '#5b93f7' : '#2ee6a8'; g.font = '800 76px ' + F;
    g.fillText(vAmt, 108, 434);

    var cw = (W - 144 - 28) / 2;
    card(g, 72, 536, cw, 470, '12/31 이전 신고', '혼인세액공제', [
      ['본인', LC.won(c.creditSelf)],
      ['배우자', LC.won(c.creditSpouse)],
      ['소계', LC.won(c.subCredit)],
      ['지방소득세 10%', '+' + LC.won(c.localTax)],
      ['합계', LC.won(c.decTotal)],
      ['입금', '2027년 1~2월']
    ], '#5b93f7');
    var rightRows = [
      ['본인', LC.won(GRANT / 2)],
      ['배우자', LC.won(GRANT / 2)],
      ['소계', LC.won(c.janFull)]
    ];
    if (c.janFull - c.janTotal > 0) rightRows.push(['× ' + s.prob + '%', '−' + LC.won(c.janFull - c.janTotal)]);
    rightRows.push(['합계', LC.won(c.janTotal)], ['입금', '2027년 하반기']);
    card(g, 72 + cw + 28, 536, cw, 470, '1/1 이후 신고', '혼인지원금', rightRows, '#2ee6a8');

    g.fillStyle = '#0f1722'; g.strokeStyle = '#1e2b3c'; g.lineWidth = 1;
    roundRect(g, 72, 1048, W - 144, 118, 20); g.fill(); g.stroke();
    g.fillStyle = '#8497ac'; g.font = '700 24px ' + F;
    g.fillText('손익분기', 108, 1096);
    g.fillStyle = '#e9f1fa'; g.font = '800 32px ' + F;
    g.fillText('부부 세액공제 인정 ' + LC.man(c.breakEvenCredit), 108, 1140);

    g.fillStyle = '#66788f'; g.font = '400 22px ' + F;
    g.fillText('loodatools.com/life-calc/marriage-timing', 72, 1236);
    g.fillStyle = '#4a5c72'; g.font = '400 19px ' + F;
    g.fillText('혼인지원금은 2027년 예산(2026.12.2. 의결) 기준이고 지급 근거 법·신청 지침은', 72, 1280);
    g.fillText('확정 전입니다. 계산 결과는 참고용 추정치입니다.', 72, 1310);

    var d = new Date();
    var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    var a = document.createElement('a');
    a.download = '혼인신고-손익분기-' + stamp + '.png';
    a.href = cv.toDataURL('image/png');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    if (window.gtag) { try { window.gtag('event', 'card_download', { source: 'marriage_timing' }); } catch (e) {} }
    LC.toast('결과 이미지를 저장했어요 (1080×1350)');
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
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
      var isTotal = i === rows.length - 2;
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
      } else {
        ry += 44;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    ddayBadge();
    applyQuery();
    LC.bindSeg('segMode', function (v) {
      document.getElementById('wrapGross').hidden = v !== 'gross';
      document.getElementById('wrapDec').hidden = v !== 'dec';
      render();
    });
    document.querySelectorAll('#mtForm input').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    var b = document.getElementById('btnSave');
    if (b) b.addEventListener('click', saveCard);
    var sh = document.getElementById('btnShare');
    if (sh) sh.addEventListener('click', function () {
      if (window.gtag) { try { window.gtag('event', 'share_link', { source: 'marriage_timing' }); } catch (e) {} }
      LC.copy(shareUrl(), '결과 링크를');
    });
    var smp = document.getElementById('btnSample');
    if (smp) smp.addEventListener('click', function () {
      /* 예시: 맞벌이 부부 결정세액 본인 120만 · 배우자 80만, 지급확률 90% */
      var wg = document.getElementById('wrapGross'), wd = document.getElementById('wrapDec');
      if (wg && wd) { wg.hidden = true; wd.hidden = false; }
      var seg = document.getElementById('segMode');
      if (seg) seg.querySelectorAll('button[data-val]').forEach(function (x) { x.classList.toggle('on', x.dataset.val === 'dec'); });
      LC.set('inDecSelf', LC.comma(1200000));
      LC.set('inDecSpouse', LC.comma(800000));
      var p = document.getElementById('inProb'); if (p) p.value = 90;
      ['chkUsedSelf', 'chkUsedSpouse', 'chkSpouseDed'].forEach(function (id) { var c = document.getElementById(id); if (c) c.checked = false; });
      render();
      LC.toast('예시 조건을 채웠어요');
      if (window.gtag) { try { window.gtag('event', 'sample_fill', { source: 'marriage_timing' }); } catch (e) {} }
    });
    render();
  });
})();
