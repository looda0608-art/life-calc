/* 2026·2027 퇴직금 · 실업급여(구직급여) 통합 계산기 */
(function () {
  'use strict';
  var LC = window.LC;
  var DAY = 86400000;

  /* ---------- 날짜 유틸 ---------- */
  function parseDate(s) {
    if (!s) return null;
    var p = String(s).split('-');
    if (p.length !== 3) return null;
    var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
    if (!y || !m || !d) return null;
    var t = Date.UTC(y, m - 1, d);
    if (isNaN(t)) return null;
    return t;
  }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function addMonths(t, n) {
    var d = new Date(t);
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate();
    var ny = y + Math.floor(m / 12), nm = ((m % 12) + 12) % 12;
    var max = daysInMonth(ny, nm + 1);
    if (day > max) day = max;
    return Date.UTC(ny, nm, day);
  }
  function fmtDate(t) {
    if (t == null) return '';
    var d = new Date(t);
    var y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1), day = String(d.getUTCDate());
    return y + '.' + (m.length < 2 ? '0' + m : m) + '.' + (day.length < 2 ? '0' + day : day);
  }
  /* 3개월 임금 산정 기간: 퇴직일 3개월 전 ~ 퇴직일 전날 */
  function threeMonthDays(retireT) {
    if (retireT == null) return { days: 92, start: null, end: null };
    var start = addMonths(retireT, -3);
    var end = retireT - DAY;
    var days = Math.round((end - start) / DAY) + 1;
    return { days: days > 0 ? days : 92, start: start, end: end };
  }

  /* ---------- 실업급여 요율 ---------- */
  /* 이직일이 속한 해의 최저임금·상한·하한. 2027년부터 상한 = 최저임금×8×1.374의 60%(고용보험법 시행령 제68조①, 대통령령 제37052호, 2027-01-01 시행) */
  var EI_RATE = {
    2023: { wage: 9620, min: 61568, max: 66000, baseMax: 110000 },
    2024: { wage: 9860, min: 63104, max: 66000, baseMax: 110000 },
    2025: { wage: 10030, min: 64192, max: 66000, baseMax: 110000 },
    2026: { wage: 10320, min: 66048, max: 68100, baseMax: 113500 },
    2027: { wage: 10700, min: 68480, max: 70568, baseMax: 117614.4 }
  };
  function eiRateFor(t) {
    /* 입력값은 마지막 근무일 '다음 날'(피보험자격 상실일)이지만, 상·하한과 최저임금은 이직일(마지막 근무일)이
       속한 해로 정한다 — 고용보험법 제14조제1항(이직한 날의 다음 날 상실)·제45조제4항(이직일 당시 최저임금) */
    var y = t ? new Date(t - DAY).getUTCFullYear() : 2026;
    if (y < 2023) y = 2023;
    if (y > 2027) y = 2027;
    var r = EI_RATE[y];
    r.year = y;
    return r;
  }

  /* 소정급여일수 (고용보험법 별표1, 2019.10.1 이후 이직자) */
  function benefitDays(months, over50) {
    if (months < 12) return 120;
    if (over50) {
      if (months < 36) return 180;
      if (months < 60) return 210;
      if (months < 120) return 240;
      return 270;
    }
    if (months < 36) return 150;
    if (months < 60) return 180;
    if (months < 120) return 210;
    return 240;
  }

  /* ---------- 퇴직소득세 ---------- */
  function serviceDeduction(years) {
    if (years <= 5) return years * 1000000;
    if (years <= 10) return 5000000 + (years - 5) * 2000000;
    if (years <= 20) return 15000000 + (years - 10) * 2500000;
    return 40000000 + (years - 20) * 3000000;
  }
  function convertDeduction(cv) {
    if (cv <= 8000000) return cv;
    if (cv <= 70000000) return 8000000 + (cv - 8000000) * 0.6;
    if (cv <= 100000000) return 45200000 + (cv - 70000000) * 0.55;
    if (cv <= 300000000) return 61700000 + (cv - 100000000) * 0.45;
    return 151700000 + (cv - 300000000) * 0.35;
  }
  var BRACKETS = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];
  function basicTax(base) {
    if (base <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) return base * BRACKETS[i][1] - BRACKETS[i][2];
    }
    return 0;
  }

  /* ---------- 퇴직금 ---------- */
  function computeQuit() {
    var hireT = parseDate(LC.str('qHire'));
    var quitT = parseDate(LC.str('qQuit'));
    var wages = LC.val('qWages');
    var bonus = LC.val('qBonus');
    var annual = LC.val('qAnnual');
    var ordinary = LC.val('qOrdinary');
    var tm = threeMonthDays(quitT);
    var days = LC.val('qDays') || tm.days;

    var r = {
      hireT: hireT, quitT: quitT, periodStart: tm.start, periodEnd: tm.end,
      wages: wages, bonus: bonus, annual: annual, ordinary: ordinary, days: days,
      valid: true, message: ''
    };
    if (hireT == null || quitT == null) { r.valid = false; r.message = '입사일과 퇴직일을 입력해 주세요'; return r; }
    if (quitT <= hireT) { r.valid = false; r.message = '퇴직일이 입사일보다 빠릅니다'; return r; }
    if (!(wages > 0)) { r.valid = false; r.message = '퇴직 전 3개월 임금 총액을 입력해 주세요'; return r; }

    r.serviceDays = Math.round((quitT - hireT) / DAY);
    r.serviceYearsExact = r.serviceDays / 365;
    /* 세법상 근속연수: 1월 미만은 1월, 1년 미만 월수는 1년 */
    var a = new Date(hireT), b = new Date(quitT);
    var months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (b.getUTCDate() > a.getUTCDate()) months += 1;
    if (months < 1) months = 1;
    r.serviceMonths = months;
    r.taxYears = Math.ceil(months / 12);

    r.bonusAdd = bonus * 3 / 12;
    r.annualAdd = annual * 3 / 12;
    r.payTotal = wages + r.bonusAdd + r.annualAdd;
    r.avgDaily = days > 0 ? r.payTotal / days : 0;
    r.useOrdinary = ordinary > r.avgDaily;
    r.baseDaily = r.useOrdinary ? ordinary : r.avgDaily;
    r.severance = r.baseDaily * 30 * (r.serviceDays / 365);
    /* 계속근로 1년은 일수(365일)가 아니라 역(曆)으로 센다: 입사일의 1년 뒤 같은 날 이후가 퇴직일(다음 날 기준)이어야 한다.
       윤일(2/29)을 낀 해는 365일을 채워도 하루가 모자란다 */
    r.underYear = quitT < Date.UTC(a.getUTCFullYear() + 1, a.getUTCMonth(), a.getUTCDate());

    /* 퇴직소득세 */
    var income = r.severance;
    r.svcDeduct = Math.min(serviceDeduction(r.taxYears), income);
    var afterSvc = Math.max(0, income - r.svcDeduct);
    r.converted = r.taxYears > 0 ? afterSvc * 12 / r.taxYears : 0;
    r.convDeduct = Math.min(convertDeduction(r.converted), r.converted);
    r.taxBase = Math.max(0, r.converted - r.convDeduct);
    r.convTax = basicTax(r.taxBase);
    r.incomeTax = Math.floor(r.convTax / 12 * r.taxYears / 10) * 10;
    r.localTax = Math.floor(r.incomeTax * 0.1 / 10) * 10;
    r.totalTax = r.incomeTax + r.localTax;
    r.net = r.severance - r.totalTax;
    r.effRate = r.severance > 0 ? r.totalTax / r.severance * 100 : 0;
    r.monthlyAvg = r.serviceMonths > 0 ? r.payTotal / 3 : 0;
    return r;
  }

  function quitRow(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }

  function renderQuit() {
    var r = computeQuit();
    var el = document.getElementById('qResult');
    if (!el) return;
    if (!r.valid) {
      el.innerHTML = '<div class="res-hero"><div class="lbl">' + r.message + '</div><div class="big neutral">—</div></div>';
      LC.lastQuitCopy = '';
      return;
    }
    var html = '';
    html += '<div class="res-hero">' +
      '<div class="lbl">법정 퇴직금 (세전)</div>' +
      '<div class="big pos">' + LC.won(r.severance) + '</div>' +
      '<div class="sub">재직 ' + LC.comma(r.serviceDays) + '일 · 근속 ' + LC.comma(r.serviceYearsExact, 2) + '년 · 1일 평균임금 <b>' + LC.won(r.avgDaily) + '</b></div>' +
      '<div class="pill' + (r.totalTax > 0 ? '' : ' warn') + '">세후 실수령 <b>' + LC.won(r.net) + '</b> · 퇴직소득세 ' + LC.won(r.totalTax) + '</div>' +
      '</div>';

    if (r.underYear) {
      html += '<div class="note bad"><h4>계속근로 1년 미만 — 법정 퇴직금이 발생하지 않습니다</h4>근로자퇴직급여 보장법 제4조는 계속근로기간 1년 미만이거나 4주간 평균 근로시간이 15시간 미만인 근로자를 퇴직급여 적용 대상에서 제외합니다. 아래 금액은 “1년을 채웠다면”의 참고값입니다.</div>';
    }

    html += '<div class="stats">' +
      '<div class="stat"><div class="k">재직일수</div><div class="v">' + LC.comma(r.serviceDays) + '일</div></div>' +
      '<div class="stat accent-b"><div class="k">1일 평균임금</div><div class="v">' + LC.won(r.avgDaily) + '</div></div>' +
      '<div class="stat accent"><div class="k">세후 실수령</div><div class="v">' + LC.man(r.net) + '</div></div>' +
      '<div class="stat warn"><div class="k">세금 실효율</div><div class="v">' + LC.pct(r.effRate, 2) + '</div></div>' +
      '</div>';

    html += '<div class="sec">① 평균임금 산정</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += quitRow('산정 기간', fmtDate(r.periodStart) + ' ~ ' + fmtDate(r.periodEnd) + ' (' + LC.comma(r.days) + '일)');
    html += quitRow('3개월 임금 총액', LC.won(r.wages));
    html += quitRow('연간 상여금 × 3/12', LC.won(r.bonusAdd));
    html += quitRow('연차수당 × 3/12', LC.won(r.annualAdd));
    html += quitRow('평균임금 산정 총액', LC.won(r.payTotal), 'sum');
    html += quitRow('1일 평균임금 = 총액 ÷ ' + LC.comma(r.days) + '일', LC.won(r.avgDaily), 'sum');
    if (r.ordinary > 0) {
      html += quitRow('1일 통상임금(입력)', LC.won(r.ordinary) + (r.useOrdinary ? ' — 평균임금보다 큼' : ' — 평균임금보다 작음'));
    }
    html += '</tbody></table></div>';
    html += '<p class="tip">평균임금이 통상임금보다 낮으면 통상임금을 기준으로 계산합니다(근로기준법 제2조 제2항). 이번 계산은 <b>' + (r.useOrdinary ? '통상임금' : '평균임금') + '</b> 기준입니다.</p>';

    html += '<div class="sec">② 퇴직금</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += quitRow('1일 기준임금', LC.won(r.baseDaily));
    html += quitRow('× 30일', LC.won(r.baseDaily * 30));
    html += quitRow('× 재직일수 ÷ 365 (' + LC.comma(r.serviceDays) + '일 / 365)', LC.comma(r.serviceDays / 365, 4));
    html += quitRow('법정 퇴직금 (세전)', LC.won(r.severance), 'sum');
    html += '</tbody></table></div>';

    html += '<div class="sec">③ 퇴직소득세</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += quitRow('퇴직소득금액', LC.won(r.severance));
    html += quitRow('근속연수공제 (' + r.taxYears + '년)', '− ' + LC.won(r.svcDeduct));
    html += quitRow('환산급여 = (퇴직소득 − 근속연수공제) × 12 ÷ ' + r.taxYears, LC.won(r.converted));
    html += quitRow('환산급여공제', '− ' + LC.won(r.convDeduct));
    html += quitRow('퇴직소득 과세표준', LC.won(r.taxBase), 'sum');
    html += quitRow('환산산출세액 (기본세율)', LC.won(r.convTax));
    html += quitRow('퇴직소득세 = 환산산출세액 ÷ 12 × ' + r.taxYears, LC.won(r.incomeTax));
    html += quitRow('지방소득세 (10%)', LC.won(r.localTax));
    html += quitRow('총 세액', LC.won(r.totalTax), 'sum');
    html += quitRow('세후 실수령액', LC.won(r.net), 'sum');
    html += '</tbody></table></div>';

    var notes = '';
    notes += '<li><span class="n">1</span><div>퇴직금은 <b>평균임금 30일분 × 재직일수/365</b>입니다. 3개월 임금총액에 상여금·연차수당의 3/12을 더해 1일 평균임금을 만듭니다.</div></li>';
    notes += '<li><span class="n">2</span><div>퇴직소득세는 퇴직금을 한꺼번에 과세하지 않고 <b>근속연수로 나눠 1년치로 환산</b>한 뒤 세율을 매기고 다시 근속연수를 곱합니다. 그래서 같은 금액이면 근속연수가 길수록 세금이 줄어듭니다.</div></li>';
    notes += '<li><span class="n">3</span><div>퇴직금을 <b>IRP·연금계좌로 받으면</b> 당장 원천징수되지 않고 과세가 이연됩니다. 이후 연금으로 받으면 일시금 세액의 70%(1~10년 차)·60%(11~20년 차)·50%(21년 차 이후)만 냅니다.</div></li>';
    notes += '<li><span class="n">4</span><div>퇴직금은 퇴직일부터 <b>14일 이내</b>에 지급해야 하고, 늦어지면 지연일수에 대한 이자(연 20%)가 붙습니다. 중간정산을 받은 기간은 근속연수에서 빠질 수 있으니 원천징수영수증으로 확인하세요.</div></li>';
    html += '<div class="sec">확인할 점</div><ul class="advice-list">' + notes + '</ul>';
    el.innerHTML = html;

    LC.lastQuitCopy = '[생활계산기] 퇴직금 계산\n' +
      '입사 ' + fmtDate(r.hireT) + ' → 퇴직 ' + fmtDate(r.quitT) + ' (재직 ' + r.serviceDays + '일, 근속 ' + LC.comma(r.serviceYearsExact, 2) + '년)\n' +
      '3개월 임금 ' + LC.won(r.wages) + ' + 상여 ' + LC.won(r.bonusAdd) + ' + 연차수당 ' + LC.won(r.annualAdd) + ' = ' + LC.won(r.payTotal) + ' / ' + r.days + '일\n' +
      '1일 평균임금 ' + LC.won(r.avgDaily) + '\n' +
      '법정 퇴직금(세전) ' + LC.won(r.severance) + '\n' +
      '퇴직소득세 ' + LC.won(r.incomeTax) + ' + 지방소득세 ' + LC.won(r.localTax) + ' = ' + LC.won(r.totalTax) + '\n' +
      '세후 실수령 ' + LC.won(r.net) + ' (실효 ' + LC.pct(r.effRate, 2) + ')\n' +
      '※ 추정치입니다. 실제 금액은 회사 원천징수영수증으로 확인하세요.';
  }

  /* ---------- 실업급여 ---------- */
  function computeEI() {
    var t = parseDate(LC.str('eQuit'));
    var age = LC.val('eAge');
    var yrs = LC.val('eYears');
    var mos = LC.val('eMonths');
    var hours = LC.val('eHours') || 8;
    if (hours > 8) hours = 8;   /* 최저기초일액의 1일 소정근로시간은 8시간까지만 인정(급여기초임금일액 산정규정) */
    var wages = LC.val('eWages');
    var tm = threeMonthDays(t);
    var days = LC.val('eDays') || tm.days;
    var disabled = LC.checked('eDisabled');

    var r = {
      quitT: t, age: age, years: yrs, months: mos, hours: hours, wages: wages, days: days,
      disabled: disabled, valid: true, message: ''
    };
    if (t == null) { r.valid = false; r.message = '이직일(마지막 근무일 다음 날)을 입력해 주세요'; return r; }
    if (!(wages > 0)) { r.valid = false; r.message = '이직 전 3개월 임금 총액을 입력해 주세요'; return r; }

    var rate = eiRateFor(t);
    r.rate = rate;
    r.insMonths = yrs * 12 + mos;
    r.over50 = age >= 50 || disabled;
    r.avgDaily = days > 0 ? wages / days : 0;
    r.baseMax = rate.baseMax;
    r.baseCapped = Math.min(r.avgDaily, rate.baseMax);
    r.sixty = r.baseCapped * 0.6;
    r.minBase = rate.wage * hours;
    r.minPay = r.minBase * 0.8;
    r.maxPay = rate.max;
    r.dayPay = r.sixty;
    r.applied = '평균임금의 60%';
    if (r.sixty >= r.maxPay) { r.dayPay = r.maxPay; r.applied = '상한액 적용'; }
    if (r.sixty <= r.minPay || r.dayPay < r.minPay) { r.dayPay = r.minPay; r.applied = '하한액 적용'; }
    if (r.minPay > r.maxPay) { r.dayPay = r.minPay; r.applied = '하한액 적용 (하한 > 상한)'; }
    r.dayPay = Math.floor(r.dayPay);

    r.benefitDays = benefitDays(r.insMonths, r.over50);
    r.total = r.dayPay * r.benefitDays;
    r.month30 = r.dayPay * 30;
    r.earlyMax = Math.floor(r.benefitDays / 2) * r.dayPay;
    r.capHit = r.avgDaily >= r.baseMax;
    r.floorHit = r.sixty <= r.minPay;
    return r;
  }

  function renderEI() {
    var r = computeEI();
    var el = document.getElementById('eResult');
    if (!el) return;
    if (!r.valid) {
      el.innerHTML = '<div class="res-hero"><div class="lbl">' + r.message + '</div><div class="big neutral">—</div></div>';
      LC.lastEICopy = '';
      return;
    }
    var rate = r.rate;
    var html = '';
    html += '<div class="res-hero">' +
      '<div class="lbl">1일 구직급여액 (' + rate.year + '년 이직 기준)</div>' +
      '<div class="big neutral">' + LC.won(r.dayPay) + '</div>' +
      '<div class="sub">소정급여일수 <b>' + r.benefitDays + '일</b> · 예상 총 수급액 <b>' + LC.won(r.total) + '</b></div>' +
      '<div class="pill">' + r.applied + '</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat accent"><div class="k">총 예상 수급액</div><div class="v">' + LC.man(r.total) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">30일 환산</div><div class="v">' + LC.man(r.month30) + '</div></div>' +
      '<div class="stat"><div class="k">소정급여일수</div><div class="v">' + r.benefitDays + '일</div></div>' +
      '<div class="stat warn"><div class="k">조기재취업수당 최대</div><div class="v">' + LC.man(r.earlyMax) + '</div></div>' +
      '</div>';

    html += '<div class="sec">① 기초일액 (평균임금)</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += quitRow('3개월 임금 총액', LC.won(r.wages));
    html += quitRow('3개월 총일수', LC.comma(r.days) + '일');
    html += quitRow('1일 평균임금', LC.won(r.avgDaily));
    html += quitRow('기초일액 상한 ' + LC.won(rate.baseMax) + ' 적용', LC.won(r.baseCapped) + (r.capHit ? ' (상한 도달)' : ''), 'sum');
    html += quitRow('최저기초일액 = ' + LC.won(rate.wage) + ' × ' + r.hours + '시간', LC.won(r.minBase));
    html += '</tbody></table></div>';

    html += '<div class="sec">② 구직급여일액</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += quitRow('기초일액의 60%', LC.won(r.sixty));
    html += quitRow('하한액 = 최저기초일액 × 80%', LC.won(r.minPay));
    html += quitRow('상한액', LC.won(r.maxPay) + (rate.year >= 2027 ? ' (최저임금×8×1.374×60%)' : ' (기초일액 상한×60%)'));
    html += quitRow('적용 구직급여일액', LC.won(r.dayPay), 'sum');
    html += '</tbody></table></div>';
    html += '<p class="tip">' + rate.year + '년 이직자는 하한 <b>' + LC.won(r.minPay) + '</b>, 상한 <b>' + LC.won(r.maxPay) + '</b> 사이에서 정해집니다(1일 소정근로 ' + r.hours + '시간 기준). 하한액은 최저임금 ' + LC.won(rate.wage) + '의 80%입니다.</p>';

    html += '<div class="sec">③ 소정급여일수와 총액</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += quitRow('고용보험 가입기간', r.insMonths + '개월 (' + LC.comma(r.insMonths / 12, 1) + '년)');
    html += quitRow('이직 당시 만 나이', r.age + '세' + (r.disabled ? ' · 장애인' : ''));
    html += quitRow('적용 구간', (r.insMonths < 12 ? '1년 미만' : r.insMonths < 36 ? '1~3년 미만' : r.insMonths < 60 ? '3~5년 미만' : r.insMonths < 120 ? '5~10년 미만' : '10년 이상') + ' · ' + (r.over50 ? '50세 이상/장애인' : '50세 미만'));
    html += quitRow('소정급여일수', r.benefitDays + '일', 'sum');
    html += quitRow('1일 구직급여액', LC.won(r.dayPay));
    html += quitRow('총 예상 수급액 = 일액 × 일수', LC.won(r.total), 'sum');
    html += quitRow('조기재취업수당 (잔여 1/2 가정)', LC.won(r.earlyMax));
    html += '</tbody></table></div>';

    var notes = '';
    notes += '<li><span class="n">1</span><div>수급자격 인정 후 <b>7일 대기기간</b>에는 급여가 나오지 않고, 이직일 다음 날부터 <b>12개월</b> 안에 남은 일수를 다 받아야 합니다.</div></li>';
    notes += '<li><span class="n">2</span><div>수급요건은 ① 이직 전 18개월 중 피보험단위기간 <b>180일 이상</b> ② 비자발적 이직 ③ 근로 의사·능력 ④ 재취업 노력입니다. 권고사직·계약만료·정리해고는 인정되고, 자발적 사직은 원칙적으로 인정되지 않습니다.</div></li>';
    notes += '<li><span class="n">3</span><div>퇴직금과 실업급여는 <b>별개</b>입니다. 퇴직금은 회사가, 실업급여는 고용보험이 지급하므로 둘 다 받을 수 있습니다.</div></li>';
    notes += '<li><span class="n">4</span><div>2027년 이직자는 최저임금 10,700원이 반영돼 하한이 <b>68,480원</b>(10,700×8×80%)이고, 상한은 급여기초 임금일액 상한 117,614.4원(10,700×8×1.374)의 60%인 <b>70,568원</b>입니다(고용보험법 시행령 제68조 제1항, 대통령령 제37052호, 2026-12-31 공포 · 2027-01-01 시행). 2026년 이직자의 상한 68,100원(113,500×60%)보다 2,468원 오릅니다.</div></li>';
    notes += '<li><span class="n">5</span><div>실업급여는 <b>비과세</b>입니다. 다만 조기재취업수당을 받은 뒤 12개월 이상 재직해야 수당이 확정되고, 수급 중 소득이 있으면 신고해야 합니다.</div></li>';
    html += '<div class="sec">확인할 점</div><ul class="advice-list">' + notes + '</ul>';
    el.innerHTML = html;

    LC.lastEICopy = '[생활계산기] 실업급여(구직급여) 계산\n' +
      '이직일 ' + LC.str('eQuit') + ' · 만 ' + r.age + '세 · 가입 ' + r.insMonths + '개월\n' +
      '3개월 임금 ' + LC.won(r.wages) + ' / ' + r.days + '일 → 1일 평균임금 ' + LC.won(r.avgDaily) + '\n' +
      '1일 구직급여액 ' + LC.won(r.dayPay) + ' (' + r.applied + ')\n' +
      '소정급여일수 ' + r.benefitDays + '일 → 총 ' + LC.won(r.total) + '\n' +
      '30일 환산 ' + LC.won(r.month30) + ' · 조기재취업수당 최대 ' + LC.won(r.earlyMax) + '\n' +
      '※ 추정치입니다. 실제 수급액은 고용센터 결정으로 확인하세요.';
  }

  /* ---------- 초기화 ---------- */
  var activeTab = 'quit';

  function autoDaysFor(inputId, daysId) {
    var t = parseDate(LC.str(inputId));
    if (t == null) return;
    var tm = threeMonthDays(t);
    var el = document.getElementById(daysId);
    if (el) el.value = String(tm.days);
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);

    var qQuit = document.getElementById('qQuit');
    if (qQuit) qQuit.addEventListener('change', function () { autoDaysFor('qQuit', 'qDays'); renderQuit(); });
    var eQuit = document.getElementById('eQuit');
    if (eQuit) eQuit.addEventListener('change', function () { autoDaysFor('eQuit', 'eDays'); renderEI(); });

    document.querySelectorAll('#qForm input').forEach(function (el) {
      el.addEventListener('input', renderQuit);
      el.addEventListener('change', renderQuit);
    });
    document.querySelectorAll('#eForm input').forEach(function (el) {
      el.addEventListener('input', renderEI);
      el.addEventListener('change', renderEI);
    });

    var tabs = document.querySelectorAll('[data-tab]');
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        tabs.forEach(function (x) { x.classList.toggle('on', x === b); });
        activeTab = b.dataset.tab;
        document.querySelectorAll('[data-tabpane]').forEach(function (p) {
          p.hidden = p.dataset.tabpane !== activeTab;
        });
        if (activeTab === 'quit') renderQuit(); else renderEI();
      });
    });

    LC.bindCopy('btnCopy', function () {
      return (activeTab === 'quit' ? LC.lastQuitCopy : LC.lastEICopy) || '';
    });

    autoDaysFor('qQuit', 'qDays');
    autoDaysFor('eQuit', 'eDays');
    renderQuit();
    renderEI();
  });
})();
