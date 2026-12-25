/* 2027 실수령액 & 프리랜서 2.2% 계산기 — 직장인 2026 vs 2027 · 원천징수 3.3% vs 2.2% · 시급·주휴수당 */
(function () {
  'use strict';
  var LC = window.LC;

  /* ---- 소득세 계산 공통(2026·2027 동일 세율 가정) ---- */
  var BR = [
    [14000000, 0.06, 0], [50000000, 0.15, 1260000], [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000], [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000], [1000000000, 0.42, 35940000], [Infinity, 0.45, 65940000]
  ];
  function bracket(base) {
    if (base <= 0) return { rate: 0.06, tax: 0 };
    for (var i = 0; i < BR.length; i++) {
      if (base <= BR[i][0]) return { rate: BR[i][1], tax: Math.max(0, base * BR[i][1] - BR[i][2]) };
    }
    return { rate: 0.45, tax: base * 0.45 - 65940000 };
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

  /* ---- 요율 ---- */
  var RATE = {
    2026: { pension: 0.0475, health: 0.03595, ltc: 0.1314, emp: 0.009, minWage: 10320 },
    2027: { pension: 0.0500, health: 0.03595, ltc: 0.1390, emp: 0.009, minWage: 10700 }
  };

  /* 직장인 월 실수령 계산 */
  function employee(monthlyGross, meal, dependents, year, empRate) {
    var r = RATE[year];
    var taxFree = Math.min(meal || 0, 200000);
    var taxable = Math.max(0, monthlyGross - taxFree);
    var penBase = Math.min(Math.max(taxable, 410000), 6590000);
    var pension = floor10(penBase * r.pension);
    var health = floor10(Math.min(taxable * r.health, 4591740));
    var ltc = floor10(health * r.ltc);
    var emp = floor10(taxable * (empRate || r.emp));
    var insurance = pension + health + ltc + emp;

    var annual = taxable * 12;
    var personal = (1 + (dependents || 0)) * 1500000;
    var penAnnual = pension * 12, healthAnnual = (health + ltc) * 12;
    var whBase = Math.floor(Math.max(0, annual - laborDeduction(annual) - penAnnual - healthAnnual - personal) / 1000) * 1000;
    var whCalc = Math.round(bracket(whBase).tax);
    var incomeTax = floor10(Math.max(0, whCalc - wageTaxCredit(whCalc, annual)) / 12);
    var localTax = floor10(incomeTax * 0.1);
    var net = monthlyGross - insurance - incomeTax - localTax;

    return {
      gross: monthlyGross, taxFree: taxFree, taxable: taxable,
      pension: pension, health: health, ltc: ltc, emp: emp, insurance: insurance,
      incomeTax: incomeTax, localTax: localTax,
      deduction: insurance + incomeTax + localTax, net: net,
      annualNet: net * 12, annualGross: monthlyGross * 12
    };
  }

  /* 시급 → 월 소정근로시간·주휴수당 */
  function hourlyCalc(hourly, weekly) {
    weekly = Math.min(Math.max(weekly || 40, 1), 52);
    var juhyu = weekly >= 15 ? Math.min(weekly / 5, 8) : 0;
    var monthHours = Math.round((weekly + juhyu) * 365 / 7 / 12);
    var juhyuMonth = hourly * juhyu * 365 / 7 / 12;
    var monthly = hourly * monthHours;
    return { weekly: weekly, juhyu: juhyu, monthHours: monthHours, juhyuMonth: juhyuMonth, monthly: monthly, weeklyPay: hourly * (weekly + juhyu) };
  }

  function row(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }
  function sign(n) { return (n > 0 ? '+' : (n < 0 ? '−' : '')) + LC.won(Math.abs(n)); }

  /* ---------- 탭 1: 직장인 ---------- */
  function renderEmployee() {
    var mode = LC.segVal('segSalary', 'monthly');
    var dep = LC.val('inDep');
    var meal = LC.val('inMeal');
    var monthly;
    if (mode === 'yearly') monthly = (LC.val('inYearly') || 0) / 12;
    else monthly = LC.val('inMonthly') || 0;

    var body = document.getElementById('empBody');
    if (!(monthly > 0)) {
      body.innerHTML = '<div class="res-hero"><div class="lbl">월급(세전)을 입력해 주세요</div><div class="big neutral">—</div></div>';
      return;
    }
    var a = employee(monthly, meal, dep, 2026);
    var b = employee(monthly, meal, dep, 2027, 0.009);
    var c = employee(monthly, meal, dep, 2027, 0.010);
    var useGov = LC.checked('chkEmpGov');
    var cur = useGov ? c : b;

    var html = '<div class="res-hero">' +
      '<div class="lbl">2027년 월 실수령액 (세전 ' + LC.won(monthly) + ')</div>' +
      '<div class="big pos">' + LC.won(cur.net) + '</div>' +
      '<div class="sub">2026년 ' + LC.won(a.net) + ' 대비 <b>' + sign(cur.net - a.net) + '</b> · 공제율 ' + LC.pct(cur.deduction / monthly * 100, 1) + '</div>' +
      '<div class="pill' + (cur.net < a.net ? ' warn' : '') + '">연 환산 ' + LC.man(cur.annualNet) + ' (' + sign(cur.annualNet - a.annualNet) + ')</div>' +
      '</div>';

    var cols = [['2026년', a], ['2027년 현행 0.9%', b], ['2027년 정부안 1.0%', c]];
    html += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>항목</th>';
    cols.forEach(function (x) { html += '<th>' + x[0] + '</th>'; });
    html += '</tr></thead><tbody>';
    html += '<tr><td class="k">세전 월급</td>' + cols.map(function (x) { return '<td>' + LC.won(x[1].gross) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td class="k">국민연금 (4.75%→5%)</td>' + cols.map(function (x) { return '<td>−' + LC.won(x[1].pension) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td class="k">건강보험 (3.595%)</td>' + cols.map(function (x) { return '<td>−' + LC.won(x[1].health) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td class="k">장기요양 (건보×13.14%→13.90%)</td>' + cols.map(function (x) { return '<td>−' + LC.won(x[1].ltc) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td class="k">고용보험</td>' + cols.map(function (x) { return '<td>−' + LC.won(x[1].emp) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td class="k">소득세(간이세액 근사)</td>' + cols.map(function (x) { return '<td>−' + LC.won(x[1].incomeTax) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td class="k">지방소득세</td>' + cols.map(function (x) { return '<td>−' + LC.won(x[1].localTax) + '</td>'; }).join('') + '</tr>';
    html += '<tr class="sum"><td>월 실수령액</td>' + cols.map(function (x) { return '<td>' + LC.won(x[1].net) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td class="k">2026년 대비</td>' + cols.map(function (x) { return '<td>' + sign(x[1].net - a.net) + '</td>'; }).join('') + '</tr>';
    html += '</tbody></table></div>';

    html += '<div class="stats" style="margin-top:14px">' +
      '<div class="stat accent-b"><div class="k">4대보험료 (2027 · 현행)</div><div class="v">' + LC.won(b.insurance) + '</div></div>' +
      '<div class="stat warn"><div class="k">2026년 대비 보험료 증가</div><div class="v">' + sign(b.insurance - a.insurance) + '</div></div>' +
      '<div class="stat"><div class="k">공제 합계 (2027)</div><div class="v">' + LC.won(b.deduction) + '</div></div>' +
      '<div class="stat accent"><div class="k">공제율</div><div class="v">' + LC.pct(b.deduction / monthly * 100, 1) + '</div></div>' +
      '</div>';

    var notes = '<ul class="advice-list">';
    notes += '<li><span class="n">1</span><div>국민연금이 2026년 9.5%에서 2027년 <b>10%</b>로 올라 근로자 부담이 4.75%→5%가 됩니다. 2033년 13%까지 매년 0.5%p씩 오르는 일정입니다.</div></li>';
    notes += '<li><span class="n">2</span><div>건강보험은 7.19% 동결, 장기요양은 건강보험료의 13.14%→<b>13.90%</b>로 인상됩니다(장기요양위원회 2026-10-30 의결, 시행령 개정 전).</div></li>';
    notes += '<li><span class="n">3</span><div>고용보험 1.0%는 정부안(2026-09-01)일 뿐 <b>입법예고·공포 전</b>입니다. 2027년 첫 급여명세서에서 0.9%인지 1.0%인지 확인하면 반영 여부를 알 수 있습니다.</div></li>';
    notes += '<li><span class="n">4</span><div>소득세는 근로소득공제·기본공제·국민연금·건강보험료·근로소득세액공제만 반영한 간이세액 근사입니다. 카드·월세·연금저축 공제는 연말정산에서 돌려받습니다.</div></li>';
    notes += '</ul>';
    html += '<div class="sec">확인할 점</div>' + notes;

    body.innerHTML = html;
    LC.copyEmp = '[2027 실수령액] 세전 ' + LC.won(monthly) + '\n2026 ' + LC.won(a.net) + ' → 2027 ' + LC.won(cur.net) + ' (' + sign(cur.net - a.net) + ')\n보험료 ' + LC.won(a.insurance) + ' → ' + LC.won(cur.insurance) + '\n※ 국민연금 10%·건강 7.19%·장기요양 13.90%·고용 ' + (useGov ? '1.0%(정부안)' : '0.9%') + ' 기준';
  }

  /* ---------- 탭 2: 프리랜서 ---------- */
  function renderFreelance() {
    var amount = LC.val('inFee') || 0;
    var body = document.getElementById('freeBody');
    if (!(amount > 0)) {
      body.innerHTML = '<div class="res-hero"><div class="lbl">용역 대금을 입력해 주세요</div><div class="big neutral">—</div></div>';
      return;
    }
    var oldTax = Math.floor(amount * 0.033);
    var newTax = Math.floor(amount * 0.022);
    var oldNet = amount - oldTax;
    var newNet = amount - newTax;
    var gain = newNet - oldNet;

    var html = '<div class="res-hero">' +
      '<div class="lbl">2027년 1월 지급분부터 실수령액</div>' +
      '<div class="big pos">' + LC.won(newNet) + '</div>' +
      '<div class="sub">3.3% ' + LC.won(oldNet) + ' → 2.2% <b>' + LC.won(newNet) + '</b> (' + sign(gain) + ')</div>' +
      '<div class="pill">연 ' + LC.man(gain * 12) + ' 더 받음</div>' +
      '</div>';

    html += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>구분</th><th>~2026.12.31. 지급</th><th>2027.1.1.~ 지급</th></tr></thead><tbody>';
    html += '<tr><td class="k">소득세</td><td>3% ' + LC.won(Math.floor(amount * 0.03)) + '</td><td class="v">2% ' + LC.won(Math.floor(amount * 0.02)) + '</td></tr>';
    html += '<tr><td class="k">지방소득세</td><td>0.3% ' + LC.won(amount * 0.003) + '</td><td class="v">0.2% ' + LC.won(amount * 0.002) + '</td></tr>';
    html += '<tr><td class="k">원천징수 합계</td><td>−' + LC.won(oldTax) + '</td><td class="v">−' + LC.won(newTax) + '</td></tr>';
    html += '<tr class="sum"><td>실수령액</td><td>' + LC.won(oldNet) + '</td><td>' + LC.won(newNet) + '</td></tr>';
    html += '</tbody></table></div>';

    html += '<div class="sec">금액별 실수령 차이</div><div class="tbl-wrap"><table class="tbl">' +
      '<thead><tr><th>용역 대금</th><th>3.3% 실수령</th><th>2.2% 실수령</th><th>차액</th></tr></thead><tbody>';
    [1000000, 3000000, 5000000, 10000000].forEach(function (m) {
      var o = m - Math.floor(m * 0.033), n = m - Math.floor(m * 0.022);
      html += '<tr><td class="k">' + LC.comma(m) + '원</td><td>' + LC.won(o) + '</td><td>' + LC.won(n) + '</td><td class="v pos">+' + LC.won(n - o) + '</td></tr>';
    });
    html += '</tbody></table></div>';

    var notes = '<ul class="advice-list">';
    notes += '<li><span class="n">1</span><div>기준은 <b>일한 날이 아니라 돈을 준 날</b>입니다. 2026년 12월에 일했어도 2027년 1월에 지급하면 2.2%가 적용됩니다(부칙 제16조).</div></li>';
    notes += '<li><span class="n">2</span><div>미리 떼는 세금만 줄어드는 것입니다. 실제 세금은 2028년 5월 종합소득세 신고에서 정산되므로, 환급이 그만큼 줄거나 더 낼 수 있습니다. 늘어난 입금액의 일부는 따로 모아 두세요.</div></li>';
    notes += '<li><span class="n">3</span><div>의료보건 용역, 보험모집인·방문판매원·음료품 계약배달 판매원은 <b>3.3%가 그대로</b>입니다. 강연료·원고료 같은 기타소득(8.8%)도 별개입니다.</div></li>';
    notes += '<li><span class="n">4</span><div>사업자등록이 없어도 원천징수 대상 인적용역이면 적용됩니다. 반대로 직원·사업장을 갖춰 과세사업자가 되면 원천징수 자체가 없습니다.</div></li>';
    notes += '</ul>';
    html += '<div class="sec">주의할 점</div>' + notes;

    body.innerHTML = html;
    LC.copyFree = '[프리랜서 2027] 대금 ' + LC.won(amount) + '\n3.3% ' + LC.won(oldNet) + ' → 2.2% ' + LC.won(newNet) + ' (+' + LC.won(gain) + ')\n※ 2027.1.1. 이후 지급분부터, 5월 종합소득세에서 정산';
  }

  /* ---------- 탭 3: 시급·주휴수당 ---------- */
  function renderHourly() {
    var hourly = LC.val('inHourly') || 0;
    var weekly = LC.val('inWeekly') || 40;
    var body = document.getElementById('hourlyBody');
    if (!(hourly > 0)) {
      body.innerHTML = '<div class="res-hero"><div class="lbl">시급을 입력해 주세요</div><div class="big neutral">—</div></div>';
      return;
    }
    var h17 = hourlyCalc(hourly, weekly);
    var h26 = hourlyCalc(RATE[2026].minWage, weekly);
    var hMin = hourlyCalc(RATE[2027].minWage, weekly);

    var under = hourly < RATE[2027].minWage;
    var html = '<div class="res-hero">' +
      '<div class="lbl">2027년 기준 월 환산 (주휴 포함)</div>' +
      '<div class="big ' + (under ? 'neg' : 'pos') + '">' + LC.won(h17.monthly) + '</div>' +
      '<div class="sub">시급 ' + LC.won(hourly) + ' × ' + LC.comma(h17.monthHours) + '시간 (주 ' + weekly + 'h + 주휴 ' + LC.comma(h17.juhyu, 1) + 'h)</div>' +
      '<div class="pill' + (under ? ' bad' : '') + '">' + (under ? '2027년 최저임금 10,700원 미달' : '주휴수당 월 ' + LC.won(h17.juhyuMonth)) + '</div>' +
      '</div>';

    html += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>구분</th><th>2026년 (10,320원)</th><th>2027년 (10,700원)</th></tr></thead><tbody>';
    html += '<tr><td class="k">월 소정근로시간</td><td>' + LC.comma(h26.monthHours) + 'h</td><td>' + LC.comma(hMin.monthHours) + 'h</td></tr>';
    html += '<tr><td class="k">최저임금 월 환산</td><td>' + LC.won(h26.monthly) + '</td><td class="v">' + LC.won(hMin.monthly) + '</td></tr>';
    html += '<tr><td class="k">주휴수당 (월)</td><td>' + LC.won(h26.juhyuMonth) + '</td><td>' + LC.won(hMin.juhyuMonth) + '</td></tr>';
    html += '<tr class="sum"><td>인상 차액</td><td>—</td><td>+' + LC.won(hMin.monthly - h26.monthly) + '</td></tr>';
    html += '</tbody></table></div>';

    html += '<div class="stats" style="margin-top:14px">' +
      '<div class="stat accent"><div class="k">내 월 환산</div><div class="v">' + LC.man(h17.monthly) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">주휴수당 (월)</div><div class="v">' + LC.won(h17.juhyuMonth) + '</div></div>' +
      '<div class="stat"><div class="k">주급 (주휴 포함)</div><div class="v">' + LC.won(h17.weeklyPay) + '</div></div>' +
      '<div class="stat warn"><div class="k">최저임금 대비</div><div class="v">' + sign(hourly - RATE[2027].minWage) + '</div></div>' +
      '</div>';

    var notes = '<ul class="advice-list">';
    notes += '<li><span class="n">1</span><div>2027년 최저임금은 시급 <b>10,700원</b>, 월 환산 <b>2,236,300원</b>(주 40시간·209시간)입니다. 2026년 10,320원보다 380원(3.7%) 올랐습니다.</div></li>';
    notes += '<li><span class="n">2</span><div>주휴수당은 주 15시간 이상 근무하고 소정근로일을 개근해야 발생합니다. 1주 주휴시간은 주 근로시간÷5(최대 8시간)입니다.</div></li>';
    notes += '<li><span class="n">3</span><div>월 환산은 (주 근로 + 주휴) × 365 ÷ 7 ÷ 12로 계산합니다. 주 40시간이면 (40+8)×4.345 ≒ 209시간입니다.</div></li>';
    notes += '<li><span class="n">4</span><div>2026년 최저임금 미달로 임금을 못 받았다면 3년 이내에 노동청(1350)에 진정할 수 있습니다.</div></li>';
    notes += '</ul>';
    html += '<div class="sec">확인할 점</div>' + notes;

    body.innerHTML = html;
    LC.copyHourly = '[2027 시급] ' + LC.won(hourly) + ' × ' + LC.comma(h17.monthHours) + 'h = ' + LC.won(h17.monthly) + '\n주휴수당 월 ' + LC.won(h17.juhyuMonth) + '\n※ 최저임금 10,700원, 주 ' + weekly + '시간';
  }

  /* 복사 버튼은 하나인데 결과 패널이 탭 3개다. 세 렌더가 모두 LC.lastCopy를 덮어쓰면
     어떤 탭을 보고 있든 마지막(시급) 결과가 복사되므로, 보이는 탭의 복사문을 고른다. */
  function activeTab() {
    var b = document.querySelector('[data-tabs] button[data-tab].on');
    return b ? b.getAttribute('data-tab') : 'emp';
  }
  function pickCopy() {
    var t = activeTab();
    LC.lastCopy = (t === 'free' ? LC.copyFree : t === 'hourly' ? LC.copyHourly : LC.copyEmp) || '';
  }

  function render() {
    renderEmployee();
    renderFreelance();
    renderHourly();
    pickCopy();
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    LC.bindTabs(render);
    LC.bindSeg('segSalary', function (v) {
      document.getElementById('wrapMonthly').hidden = v !== 'monthly';
      document.getElementById('wrapYearly').hidden = v !== 'yearly';
      render();
    });
    document.querySelectorAll('#salaryForm input, #freeForm input, #hourlyForm input').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    render();
  });
})();
