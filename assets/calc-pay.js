/* 시급제·잔업·특근 실수령액 계산기 */
(function () {
  'use strict';
  var LC = window.LC;

  /* ---- 세금 계산 공통 ---- */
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
    else if (G <= 120000000) cap = Math.max(500000, 660000 - (G - 70000000) * 0.005);
    else cap = Math.max(200000, 500000 - (G - 120000000) * 0.005);
    return Math.max(0, Math.min(c, cap));
  }
  function floor10(n) { return Math.floor(n / 10) * 10; }

  /* ---- 입력 ---- */
  var MODE = 'hourly';

  function monthlyHours(weekly) {
    var rest = Math.min(weekly, 40) / 5;
    return Math.round((weekly + rest) * 365 / 7 / 12);
  }

  function read() {
    return {
      mode: LC.segVal('segMode', 'hourly'),
      hourly: LC.val('inHourly'),
      monthlyBase: LC.val('inMonthlyBase'),
      yearly: LC.val('inYearly'),
      weekly: LC.val('inWeekly') || 40,
      ot: LC.val('inOT'),
      night: LC.val('inNight'),
      holiday: LC.val('inHoliday'),
      holidayOver: LC.val('inHolidayOver'),
      meal: LC.val('inMeal'),
      car: LC.val('inCar'),
      dependents: LC.val('inDep'),
      above5: LC.checked('chkAbove5')
    };
  }

  function compute(i) {
    var mh = monthlyHours(i.weekly);
    var hourly = i.hourly;
    if (i.mode === 'monthly') hourly = i.monthlyBase / mh;
    if (i.mode === 'yearly') hourly = i.yearly / 12 / mh;

    var basePay = hourly * mh;
    var mult = i.above5 ? 1 : 0;
    var otPay = i.above5 ? hourly * i.ot * 1.5 : hourly * i.ot * 1.0;
    var nightPay = hourly * i.night * 0.5 * (i.above5 ? 1 : 0);
    var holiOver = Math.min(i.holidayOver, i.holiday);
    var holiPay = i.above5
      ? hourly * (i.holiday - holiOver) * 1.5 + hourly * holiOver * 2.0
      : hourly * i.holiday * 1.0;

    var gross = basePay + otPay + nightPay + holiPay;
    var taxFree = Math.min(i.meal, 200000) + Math.min(i.car, 200000);
    var taxable = Math.max(0, gross - taxFree);

    /* 4대보험 (근로자 부담, 2026 기준) */
    var penBase = Math.min(Math.max(taxable, 410000), 6590000);
    var pension = floor10(penBase * 0.0475);
    var health = floor10(Math.min(taxable * 0.03595, 4591740));
    var ltc = floor10(health * 0.1314);
    var emp = floor10(taxable * 0.009);
    var insurance = pension + health + ltc + emp;

    /* 소득세: 연 환산 후 간이세액표 근사 */
    var annual = taxable * 12;
    var personal = (1 + i.dependents) * 1500000;
    var penAnnual = pension * 12, healthAnnual = (health + ltc) * 12;
    var whBase = Math.floor(Math.max(0, annual - laborDeduction(annual) - penAnnual - healthAnnual - personal) / 1000) * 1000;
    var whCalc = Math.round(bracket(whBase).tax);
    var incomeTax = floor10(Math.max(0, whCalc - wageTaxCredit(whCalc, annual)) / 12);
    var localTax = floor10(incomeTax * 0.1);

    var net = gross - insurance - incomeTax - localTax;
    var totalHours = mh + i.ot + i.night + i.holiday;
    var realHourly = totalHours > 0 ? net / totalHours : 0;

    return {
      mh: mh, hourly: hourly, basePay: basePay, otPay: otPay, nightPay: nightPay, holiPay: holiPay,
      gross: gross, taxFree: taxFree, taxable: taxable,
      pension: pension, health: health, ltc: ltc, emp: emp, insurance: insurance,
      incomeTax: incomeTax, localTax: localTax, net: net,
      totalHours: totalHours, realHourly: realHourly,
      annualNet: net * 12, annualGross: gross * 12,
      deductionRate: gross > 0 ? (gross - net) / gross * 100 : 0,
      overPay: otPay + nightPay + holiPay
    };
  }

  function render() {
    var i = read();
    /* 입력 방식별 필드 표시 */
    document.getElementById('wrapHourly').hidden = i.mode !== 'hourly';
    document.getElementById('wrapMonthly').hidden = i.mode !== 'monthly';
    document.getElementById('wrapYearly').hidden = i.mode !== 'yearly';

    var r = compute(i);
    if (!(r.hourly > 0)) {
      document.getElementById('resultBody').innerHTML =
        '<div class="res-hero"><div class="lbl">통상시급을 입력해 주세요</div><div class="big neutral">—</div>' +
        '<div class="sub">시급·월 기본급·연봉 중 하나만 넣으면 됩니다.</div></div>';
      return;
    }

    var html = '<div class="res-hero">' +
      '<div class="lbl">월 예상 실수령액</div>' +
      '<div class="big pos">' + LC.won(r.net) + '</div>' +
      '<div class="sub">세전 <b>' + LC.won(r.gross) + '</b> · 공제 <b>' + LC.won(r.gross - r.net) + '</b> (' + LC.pct(r.deductionRate, 1) + ')</div>' +
      '<div class="pill">연 환산 실수령 ' + LC.man(r.annualNet) + '</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat"><div class="k">적용 통상시급</div><div class="v">' + LC.won(r.hourly) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">월 소정근로시간</div><div class="v">' + LC.comma(r.mh) + '시간</div></div>' +
      '<div class="stat accent"><div class="k">실질 시급 (실수령÷총시간)</div><div class="v">' + LC.won(r.realHourly) + '</div></div>' +
      '<div class="stat warn"><div class="k">가산수당 합계</div><div class="v">' + LC.man(r.overPay) + '</div></div>' +
      '</div>';

    html += '<div class="sec">급여 구성</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('기본급 (' + LC.comma(r.mh) + 'h × 시급)', LC.won(r.basePay));
    html += row('연장근로수당', LC.won(r.otPay));
    html += row('야간근로 가산', LC.won(r.nightPay));
    html += row('휴일근로수당', LC.won(r.holiPay));
    html += '<tr class="sum"><td class="k">세전 총급여</td><td class="v" id="outGross">' + LC.won(r.gross) + '</td></tr>';
    html += row('비과세 (식대·자가운전)', '−' + LC.won(r.taxFree));
    html += row('과세소득', LC.won(r.taxable));
    html += '</tbody></table></div>';

    html += '<div class="sec">공제 내역</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('국민연금 (4.75%)', '−' + LC.won(r.pension));
    html += row('건강보험 (3.595%)', '−' + LC.won(r.health));
    html += row('장기요양 (건보료×13.14%)', '−' + LC.won(r.ltc));
    html += row('고용보험 (0.9%)', '−' + LC.won(r.emp));
    html += row('소득세 (간이세액)', '−' + LC.won(r.incomeTax));
    html += row('지방소득세 (10%)', '−' + LC.won(r.localTax));
    html += row('공제 합계', '−' + LC.won(r.gross - r.net), 'sum');
    html += row('월 실수령액', LC.won(r.net), 'sum');
    html += '</tbody></table></div>';

    var notes = '';
    if (!i.above5) notes += '<li><span class="n">!</span><div>5인 미만 사업장은 연장·야간·휴일 <b>가산수당(50~100%)이 적용되지 않습니다</b>. 실제로는 근로기준법 제56조가 5인 이상 사업장에만 적용됩니다.</div></li>';
    if (i.ot + i.night + i.holiday > 0) {
      notes += '<li><span class="n">1</span><div>가산수당이 붙은 시간은 월 <b>' + LC.comma(i.ot + i.night + i.holiday) +
        '시간</b>입니다. 이 중 야간(22시~06시)과 연장이 겹치면 가산이 중복되어 시급의 2.0배가 됩니다.</div></li>';
    }
    notes += '<li><span class="n">2</span><div>주휴수당은 월 소정근로시간(' + LC.comma(r.mh) + 'h)에 이미 포함되어 있습니다. 주 40시간이면 (40+8)×4.345 ≒ 209시간입니다.</div></li>';
    notes += '<li><span class="n">3</span><div>4대보험료는 실제로는 회사가 신고한 <b>보수월액</b> 기준이라 이 계산기의 과세소득과 조금 다를 수 있습니다. 연말에 보수총액 정산이 붙습니다.</div></li>';
    html += '<div class="sec">확인할 점</div><ul class="advice-list">' + notes + '</ul>';

    var copyText = '[생활계산기] 시급제 실수령액\n' +
      '통상시급 ' + LC.won(r.hourly) + ' × 월 소정 ' + LC.comma(r.mh) + 'h\n' +
      '세전 ' + LC.won(r.gross) + ' (연장 ' + LC.won(r.otPay) + ' / 야간 ' + LC.won(r.nightPay) + ' / 휴일 ' + LC.won(r.holiPay) + ')\n' +
      '4대보험 ' + LC.won(r.insurance) + ' / 소득세 ' + LC.won(r.incomeTax) + ' / 지방소득세 ' + LC.won(r.localTax) + '\n' +
      '월 실수령 ' + LC.won(r.net) + ' (실질 시급 ' + LC.won(r.realHourly) + ')\n' +
      '연 환산 실수령 ' + LC.won(r.annualNet) + '\n※ 2026년 요율·간이세액표 근사치, 참고용';

    document.getElementById('resultBody').innerHTML = html;
    LC.lastCopy = copyText;
  }

  function row(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    LC.bindSeg('segMode', function (v) { MODE = v; render(); });
    document.querySelectorAll('#payForm input, #payForm select').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    render();
  });
})();
