/* 청년미래적금 2027 3차 개편 — 유형 판정 + 3년 만기 수령액 계산기 */
(function () {
  'use strict';
  var LC = window.LC;

  var MONTHS = 36;
  var MAX_MONTHLY = 500000;
  var MIN_MONTHLY = 1000;
  var TAX = 0.154;               /* 이자소득세 14% + 지방소득세 1.4% */
  var RATE = { general: 6, pref: 15, prefOld: 12, local: 25 };

  function clamp(v, a, b) { return Math.min(Math.max(v, a), b); }

  /* 적금 단리 이자: 매월 같은 금액을 넣고 월할 계산 (n(n+1)/2) */
  function interest(monthly, ratePct, months) {
    return monthly * (ratePct / 100) / 12 * (months * (months + 1) / 2);
  }

  function won(n) { return LC.won(n); }

  function read() {
    return {
      emp: LC.segVal('segEmp', 'none'),
      age: LC.val('inAge'),
      mil: LC.val('inMil'),
      local: LC.checked('chkLocal'),
      income: LC.val('inIncome'),
      house: LC.val('inHouse'),
      fin: LC.checked('chkFin'),
      doyak: LC.checked('chkDoyak'),
      monthly: LC.val('inMonthly'),
      base: LC.val('inRateBase'),
      bonus: LC.val('inRateBonus'),
      market: LC.val('inMarket')
    };
  }

  /* 가입 가능 여부 + 기여금 유형 판정 */
  function judge(i) {
    var reasons = [];
    var ok = true;
    var age = i.age - clamp(i.mil || 0, 0, 6);

    if (!(i.age > 0)) {
      return { ok: false, age: 0, rate: 0, label: '만 나이를 입력하세요', tone: 'neutral', reasons: ['만 나이를 입력하면 유형과 기여금이 판정됩니다.'] };
    }
    /* 병역 기간은 상한(만 34세)을 넘긴 사람을 구제하는 차감이다. 하한(만 19세)은 실제 나이로 본다.
       만 34세는 35세 생일 전까지이므로 차감 나이가 34.5처럼 소수여도 35 미만이면 충족이다. */
    if (i.age < 19) { ok = false; reasons.push('만 ' + Math.floor(i.age) + '세 — 만 19세 미만은 가입 대상이 아닙니다.'); }
    else if (age >= 35) { ok = false; reasons.push('병역 차감 후 만 ' + Math.floor(age) + '세 — 만 34세를 넘으면 가입할 수 없습니다(병역은 최대 6년까지 차감).'); }
    if (ok) reasons.push((i.age >= 35 ? '병역 차감 후 만 ' + Math.floor(age) : '만 ' + Math.floor(i.age)) + '세 — 연령 요건(만 19~34세) 충족.');
    if (i.fin) { ok = false; reasons.push('직전 3개 과세기간 중 1회 이상 금융소득종합과세 대상자라면 가입할 수 없습니다(2027년 신청자는 2024~2026년 과세기간 기준).'); }
    if (i.doyak) { ok = false; reasons.push('청년도약계좌와 중복 가입은 안 됩니다. 도약계좌 만기 후에도 청년미래적금 신규 가입은 막혀 있습니다.'); }
    if (!ok) {
      return { ok: false, age: age, rate: 0, label: '가입 불가', tone: 'bad', reasons: reasons };
    }

    var rate = RATE.general;
    var label = '일반형';
    var prefOk = false;

    if (i.emp === 'sme') {
      prefOk = i.income <= 36000000 && i.house <= 150;
      if (prefOk) { rate = RATE.pref; label = '우대형'; }
      else reasons.push('중소기업 재직자 우대형은 총급여 3,600만 원·가구 중위소득 150% 이하일 때 적용됩니다. 지금 입력값으로는 일반형 6%입니다.' + (i.income <= 36000000 && i.house <= 200 ? ' 다만 본인과 배우자만으로 구성된 2인 가구는 200%까지 우대형으로 심사합니다(2026년 기준). 해당하면 모집 공고를 확인하세요.' : ''));
    } else if (i.emp === 'new') {
      prefOk = i.income <= 60000000 && i.house <= 200;
      if (prefOk) { rate = RATE.pref; label = '우대형'; }
      else reasons.push('중소기업 신규 취업자 우대형은 총급여 6,000만 원·가구 중위소득 200% 이하일 때 적용됩니다. 지금 입력값으로는 일반형 6%입니다.');
    } else if (i.emp === 'biz') {
      prefOk = i.income <= 100000000 && i.house <= 150;
      if (prefOk) { rate = RATE.pref; label = '우대형'; }
      else reasons.push('소상공인 우대형은 연매출 1억 원·가구 중위소득 150% 이하일 때 적용됩니다. 지금 입력값으로는 일반형 6%입니다.' + (i.income <= 100000000 && i.house <= 200 ? ' 다만 본인과 배우자만으로 구성된 2인 가구는 200%까지 우대형으로 심사합니다(2026년 기준). 해당하면 모집 공고를 확인하세요.' : ''));
    } else {
      reasons.push('소득요건이 폐지되어 일반형 6%로는 누구나 가입할 수 있습니다(소득·가구 기준 없음).');
    }

    if (i.local && (i.emp === 'sme' || i.emp === 'new') && !prefOk) {
      reasons.push('지방 중소기업 25%는 우대형 요건을 채운 가입자에게 붙는 지급률입니다. 위 소득·가구 요건을 채우면 25%가 되고, 세부 요건은 3차 모집 공고에서 확정됩니다.');
    } else if (i.local && (i.emp === 'sme' || i.emp === 'new')) {
      rate = RATE.local;
      label = '지방 중소기업 우대';
      reasons.push('비수도권 중소기업 재직이면 25% 트랙이 적용됩니다. 15%와 25%는 더해지지 않고 25% 하나만 붙습니다.');
      reasons.push('지방 트랙의 지역 범위(본사·사업장·실근무지)와 소득·가구 요건은 3차 모집 공고에서 확정됩니다. 요건을 못 채우면 15%나 6%로 내려갈 수 있습니다.');
    } else if (i.local && i.emp === 'biz') {
      reasons.push('지방 중소기업 25% 트랙은 중소기업 재직·신규 취업자 대상입니다. 소상공인은 우대형 15%까지입니다.');
    } else if (i.emp === 'sme' || i.emp === 'new') {
      reasons.push('지방(비수도권) 중소기업에 다니면 25%(월 최대 12만 5,000원)까지 올라갑니다. 위 체크를 켜서 비교해 보세요.');
    }

    if (rate >= RATE.pref) {
      reasons.push('우대형은 만기 한 달 전까지 중소기업 재직 29개월 이상·이직 2회 이내를 채워야 유지됩니다. 못 채우면 전 기간이 6%로 조정됩니다.');
    }
    return { ok: true, age: age, rate: rate, label: label, tone: rate >= RATE.local ? 'pos' : (rate >= RATE.pref ? 'pos' : 'neutral'), reasons: reasons };
  }

  function scenario(monthly, ratePct, baseRate) {
    var principal = monthly * MONTHS;
    var intr = interest(monthly, baseRate, MONTHS);
    var contrib = monthly * (ratePct / 100) * MONTHS;
    return {
      principal: principal, interest: intr, contrib: contrib,
      total: principal + intr + contrib, taxSave: intr * TAX
    };
  }

  function render() {
    var i = read();
    var j = judge(i);
    var monthly = clamp(i.monthly || 0, MIN_MONTHLY, MAX_MONTHLY);
    var eff = clamp((i.base || 0) + (i.bonus || 0), 0, 12);
    var body = document.getElementById('resultBody');

    if (!(i.age > 0)) {
      body.innerHTML = '<div class="res-hero"><div class="lbl">만 나이를 입력해 주세요</div><div class="big neutral">—</div>' +
        '<div class="sub">나이·병역·재직 형태를 넣으면 내 유형(6%·15%·25%)이 바로 나옵니다.</div></div>';
      return;
    }

    var mine = scenario(monthly, j.rate, eff);
    var marketIntr = interest(monthly, i.market || 0, MONTHS) * (1 - TAX);
    var marketTotal = monthly * MONTHS + marketIntr;
    var marketOnly = scenario(monthly, 0, i.market || 0); /* 시중적금: 기여금 0, 과세 */

    var html = '<div class="res-hero">' +
      '<div class="lbl">내 유형 · 정부기여금</div>' +
      '<div class="big ' + j.tone + '">' + j.label + (j.ok ? ' ' + j.rate + '%' : '') + '</div>' +
      '<div class="sub">' + (j.ok
        ? '월 <b>' + won(monthly) + '</b> × 36개월 → 3년 기여금 <b>' + won(mine.contrib) + '</b>'
        : '아래 사유를 확인하세요.') + '</div>' +
      (j.ok ? '<div class="pill">3년 만기 수령액 <b>' + won(mine.total) + '</b></div>' : '<div class="pill bad">가입 불가</div>') +
      '</div>';

    if (!j.ok) {
      var out = '<ul class="advice-list">';
      j.reasons.forEach(function (r, n) { out += '<li><span class="n">' + (n + 1) + '</span><div>' + r + '</div></li>'; });
      out += '</ul><div class="note warn"><h4>그래도 확인할 것</h4><p>연령·병역 계산과 금융소득종합과세 이력은 서민금융진흥원(1397) 심사에서 최종 확정됩니다. 병역 기간은 최대 6년까지 차감되니, 경계선이라면 병역 이행 여부를 꼭 넣어 보세요.</p></div>';
      body.innerHTML = html + out;
      LC.lastCopy = '[청년미래적금] 가입 불가 — ' + j.reasons.join(' / ');
      return;
    }

    html += '<div class="stats">' +
      '<div class="stat accent"><div class="k">3년 만기 수령액</div><div class="v">' + LC.man(mine.total) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">정부기여금(3년)</div><div class="v">' + LC.man(mine.contrib) + '</div></div>' +
      '<div class="stat"><div class="k">내 원금</div><div class="v">' + LC.man(mine.principal) + '</div></div>' +
      '<div class="stat warn"><div class="k">비과세 절세액</div><div class="v">' + LC.man(mine.taxSave) + '</div></div>' +
      '</div>';

    html += '<div class="sec">만기 구성</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('원금 (' + won(monthly) + ' × 36개월)', won(mine.principal));
    html += row('이자 (연 ' + LC.comma(eff, 2) + '% 단리 · 비과세)', won(mine.interest));
    html += row('정부기여금 (' + j.rate + '%, 월 최대 ' + won(MAX_MONTHLY * j.rate / 100) + ')', won(mine.contrib));
    html += row('만기 수령액', won(mine.total), 'sum');
    html += row('같은 이자를 과세로 받았다면 (15.4%)', '−' + won(mine.taxSave));
    html += '</tbody></table></div>';

    html += '<div class="sec">시중 적금과 비교</div><div class="tbl-wrap"><table class="tbl">' +
      '<thead><tr><th>구분</th><th>만기 수령액</th><th>차이</th></tr></thead><tbody>';
    html += '<tr><td class="k">청년미래적금 ' + j.rate + '%' + (eff ? ' (기본+우대 ' + LC.comma(eff, 2) + '%)' : '') + '</td><td class="v pos">' + won(mine.total) + '</td><td class="v">—</td></tr>';
    html += '<tr><td class="k">시중 적금 연 ' + LC.comma(i.market || 0, 2) + '% (이자 15.4% 과세)</td><td class="v">' + won(marketTotal) + '</td><td class="v pos">+' + won(mine.total - marketTotal) + '</td></tr>';
    html += '<tr><td class="k">참고: 일반형 6%만 받는 경우</td><td class="v">' + won(scenario(monthly, RATE.general, eff).total) + '</td><td class="v">' + won(mine.total - scenario(monthly, RATE.general, eff).total) + '</td></tr>';
    html += '</tbody></table></div>';

    html += '<div class="sec">유형별 비교 (월 ' + won(monthly) + ')</div><div class="tbl-wrap"><table class="tbl">' +
      '<thead><tr><th>유형</th><th>3년 기여금</th><th>만기 수령액</th></tr></thead><tbody>';
    [{ r: RATE.prefOld, n: '우대형 12% (2026년 가입)', old: true },
     { r: RATE.general, n: '일반형 6%' },
     { r: RATE.pref, n: '우대형 15% (2027년)' },
     { r: RATE.local, n: '지방 중소기업 25% (2027년 신설)' }].forEach(function (x) {
      var s = scenario(monthly, x.r, eff);
      var cls = x.r === j.rate ? ' class="sum"' : '';
      html += '<tr' + cls + '><td class="k">' + x.n + '</td><td>' + won(s.contrib) + '</td><td class="v">' + won(s.total) + '</td></tr>';
    });
    html += '</tbody></table></div>';

    html += '<div class="sec">월 납입액별 정부기여금 (3년)</div><div class="tbl-wrap"><table class="tbl compact">' +
      '<thead><tr><th>월 납입</th><th>일반형 6%</th><th>우대형 15%</th><th>지방 중소기업 25%</th></tr></thead><tbody>';
    [100000, 200000, 300000, 400000, 500000].forEach(function (m) {
      html += '<tr><td class="k">' + LC.comma(m) + '원</td><td>' + won(m * 0.06 * 36) + '</td><td>' + won(m * 0.15 * 36) + '</td><td class="v">' + won(m * 0.25 * 36) + '</td></tr>';
    });
    html += '</tbody></table></div>';

    var notes = '<ul class="advice-list">';
    j.reasons.slice(0, 4).forEach(function (r, n) {
      notes += '<li><span class="n">' + (n + 1) + '</span><div>' + r + '</div></li>';
    });
    notes += '<li><span class="n">✓</span><div>만기액은 <b>기본금리 + 우대금리</b> 기준입니다. 2027년 3차 공고 전이라 기관별 금리(기본 5%, 우대 2~3%p)는 바뀔 수 있습니다.</div></li>';
    notes += '<li><span class="n">!</span><div>기여금에는 이자가 붙지 않고, 중도해지하면 기여금을 받지 못하며 비과세로 돌려받은 세액은 추징됩니다(사망·해외이주 등 예외).</div></li>';
    notes += '</ul>';
    html += '<div class="sec">확인할 점</div>' + notes;

    body.innerHTML = html;

    LC.lastCopy = '[청년미래적금 2027] ' + j.label + ' ' + j.rate + '%\n' +
      '월 ' + won(monthly) + ' × 36개월\n' +
      '원금 ' + won(mine.principal) + ' / 이자 ' + won(mine.interest) + ' / 기여금 ' + won(mine.contrib) + '\n' +
      '만기 ' + won(mine.total) + ' (시중 적금 대비 +' + won(mine.total - marketTotal) + ')\n' +
      '※ 2026-12-02 예산 1조 4,000억 확정·3차 공고 전 개편안 기준';
  }

  function row(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    LC.bindSeg('segEmp', render);
    document.querySelectorAll('#youthForm input, #youthForm select').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    render();
  });
})();
