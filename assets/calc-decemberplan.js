/* 2026·2027 실수령 비교 + 12월 연말정산 행동 시뮬레이터
   - ① 연봉 1회 입력 → 2026 vs 2027 월 실수령액 비교 + 항목별 변동 분해
        (국민연금 4.75%→5.0%, 건강보험 3.595% 동결, 장기요양 건보×13.14%→13.90%, 고용보험 0.9%·정부안 1.0%)
   - ② 12월 남은 기간 행동 시뮬레이터: 연금계좌 추가 납입(100만~900만) · 카드/체크카드 추가 지출(25% 문턱) · 월세 세액공제
   - 모든 계산은 브라우저 안에서만. 입력값 저장·전송 없음(공유 링크 URL에만 담김) */
(function () {
  'use strict';
  var LC = window.LC;

  /* ================= 기본세율 (소득세법 §55) ================= */
  var BRACKETS = [
    [14000000, 0.06, 0], [50000000, 0.15, 1260000], [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000], [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000], [1000000000, 0.42, 35940000], [Infinity, 0.45, 65940000]
  ];
  function taxOf(base) {
    if (base <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) return Math.max(0, base * BRACKETS[i][1] - BRACKETS[i][2]);
    }
    return Math.max(0, base * 0.45 - 65940000);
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
    /* 소득세법 §59② 3호·4호: (총급여 − 7천만/1억2천만) × 1/2 — 0.5%(0.005)가 아니다 */
    else if (G <= 120000000) cap = Math.max(500000, 660000 - (G - 70000000) * 0.5);
    else cap = Math.max(200000, 500000 - (G - 120000000) * 0.5);
    return Math.max(0, Math.min(c, cap));
  }
  function childCredit(n) {
    if (n <= 0) return 0;
    /* 소득세법 §59의2①(2025.1.1. 이후 발생 소득분): 1명 25만 · 2명 55만 · 3명 이상 55만 + 2명 초과 1명당 40만 */
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + (n - 2) * 400000;
  }
  function floor10(n) { return Math.floor(n / 10) * 10; }
  function floor1000(n) { return Math.floor(n / 1000) * 1000; }

  /* ================= 4대보험 근로자 부담률 (2026 / 2027) ================= */
  var RATE = {
    2026: { pension: 0.0475, health: 0.03595, ltc: 0.1314, emp: 0.009 },
    2027: { pension: 0.0500, health: 0.03595, ltc: 0.1390, emp: 0.009 }
  };

  /* 직장인 월 실수령 — salary-2027 계산기와 같은 모델
     국민연금 기준소득월액 상·하한 410,000~6,590,000 (2026.7~2027.6),
     건강보험 상한 4,591,740, 소득세는 연간 환산 후 근로소득공제·기본공제·4대보험·근로소득세액공제만 반영한 간이세액 근사 */
  function monthlyNet(monthlyGross, meal, dependents, year, empRate) {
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
    var whBase = floor1000(Math.max(0, annual - laborDeduction(annual) - penAnnual - healthAnnual - personal));
    var whCalc = Math.round(taxOf(whBase));
    var incomeTax = floor10(Math.max(0, whCalc - wageTaxCredit(whCalc, annual)) / 12);
    var localTax = floor10(incomeTax * 0.1);
    var net = monthlyGross - insurance - incomeTax - localTax;

    return {
      gross: monthlyGross, taxFree: taxFree, taxable: taxable,
      pension: pension, health: health, ltc: ltc, emp: emp, insurance: insurance,
      incomeTax: incomeTax, localTax: localTax, deduction: insurance + incomeTax + localTax,
      net: net, annualNet: net * 12, annualGross: monthlyGross * 12
    };
  }

  /* ================= 2026년 귀속 연말정산 엔진 ================= */
  var CAP = {
    penSaving: 6000000, penTotal: 9000000,
    rentCap2026: 10000000, rentCap2027: 14000000
  };

  function annualInsurance2026(G) {
    var m = G / 12;
    var penBase = Math.min(Math.max(m, 410000), 6590000);
    var pension = penBase * 0.0475 * 12;          /* 국민연금 9.5% 중 근로자 4.75% */
    var health = m * 0.03595 * 12;                /* 건강보험 7.19% 중 근로자 3.595% */
    var ltc = health * 0.1314;                    /* 장기요양 = 건강보험료 × 13.14% */
    var emp = m * 0.009 * 12;                     /* 고용보험 1.8% 중 근로자 0.9% */
    return { pension: pension, health: health, ltc: ltc, emp: emp, healthTotal: health + ltc + emp };
  }

  /* 신용카드 등 소득공제 (조특법 §126의2, 2026년 사용분 기준)
     문턱(총급여 25%)은 공제율이 낮은 사용분부터 차감 */
  function cardDeduction2026(G, s, children) {
    var credit = s.credit, debit = s.debit, market = s.market, transit = s.transit, culture = s.culture;
    var low = G <= 70000000;

    var S = credit * 0.15 + debit * 0.30 + market * 0.40 + transit * 0.40 + (low ? culture * 0.30 : 0);
    var T = G * 0.25;
    var catLow = debit + (low ? culture : 0);
    var D;
    if (T <= credit) D = T * 0.15;
    else if (T <= credit + catLow) D = credit * 0.15 + (T - credit) * 0.30;
    else D = credit * 0.15 + catLow * 0.30 + (T - credit - catLow) * 0.40;
    var base = Math.max(0, S - D);

    var baseLimit = low ? 3000000 : 2500000;
    if (children === 1) baseLimit = low ? 3500000 : 2750000;
    else if (children >= 2) baseLimit = low ? 4000000 : 3000000;

    var addTarget = market * 0.40 + transit * 0.40 + (low ? culture * 0.30 : 0);
    var addLimit = low ? 3000000 : 2000000;
    var over = Math.max(0, base - baseLimit);
    var add = Math.min(over, addTarget, addLimit);

    var total = credit + debit + market + transit + culture;
    return {
      total: total, credit: credit, debit: debit, market: market, transit: transit, culture: culture,
      rateSum: S, threshold: T, thresholdUsed: Math.min(T, total),
      remainToThreshold: Math.max(0, T - total),
      deduction: Math.min(base, baseLimit) + add,
      base: base, baseLimit: baseLimit, baseUsed: Math.min(base, baseLimit),
      baseRemain: Math.max(0, baseLimit - Math.min(base, baseLimit)),
      add: add, addLimit: addLimit, addTarget: addTarget,
      addRemain: Math.max(0, Math.min(addLimit, addTarget) - add)
    };
  }

  /* 연금계좌 세액공제 (소득세법 §59의3)
     연금저축 600만 + IRP 합산 900만 · 국세 15%(총급여 5,500만 이하) / 12%(초과)
     → 지방소득세 10%까지 합치면 16.5% / 13.2% */
  function pensionCredit(G, saving, irp) {
    var savingUse = Math.min(Math.max(0, saving), CAP.penSaving);
    var irpRoom = Math.max(0, CAP.penTotal - savingUse);
    var irpUse = Math.min(Math.max(0, irp), irpRoom);
    var base = savingUse + irpUse;
    var rate = G <= 55000000 ? 0.15 : 0.12;
    return {
      savingUse: savingUse, irpUse: irpUse, base: base, rate: rate,
      credit: base * rate, unused: Math.max(0, saving + irp - base)
    };
  }

  function makeOpts(s, over) {
    var o = {
      salary: s.G,
      dependents: s.dep,
      children: Math.min(s.children, s.dep + 1),
      married: s.married,
      card: { credit: s.credit, debit: s.debit, market: s.market, transit: s.transit, culture: s.culture },
      pensionSaving: s.pensionSaving,
      pensionIRP: s.pensionIRP,
      rentMonthly: s.rentMonthly,
      rentCap: CAP.rentCap2026,
      paidManual: s.paidManual,
      paid: s.paid
    };
    if (!over) return o;
    if (over.card) { for (var k in over.card) o.card[k] = over.card[k]; }
    if (over.addPen != null) o.pensionIRP += over.addPen;
    if (over.addCardAmount != null) o.card[over.cardType] += over.addCardAmount;
    if (over.rentZero) o.rentMonthly = 0;
    if (over.rentOverride != null) o.rentMonthly = over.rentOverride;
    if (over.rentCap != null) o.rentCap = over.rentCap;
    return o;
  }

  function computeOne(o, useStandard) {
    var G = o.salary;
    var ins = annualInsurance2026(G);
    var labor = laborDeduction(G);
    var wageIncome = Math.max(0, G - labor);

    var dep = Math.max(0, o.dependents);
    var personal = 1500000 * (1 + dep);

    var card = cardDeduction2026(G, o.card, o.children);
    var pensionDed = ins.pension;
    var healthDed = useStandard ? 0 : ins.healthTotal;   /* 특별소득공제 §52① */
    var incomeDed = Math.min(personal + pensionDed + healthDed + card.deduction, wageIncome);

    var taxBase = floor1000(Math.max(0, wageIncome - incomeDed));
    var calcTax = Math.round(taxOf(taxBase));

    var creditWage = Math.round(wageTaxCredit(calcTax, G));
    var creditChild = childCredit(o.children);
    var pen = pensionCredit(G, o.pensionSaving, o.pensionIRP);
    var creditPension = Math.round(pen.credit);

    var rentUsed = 0, rentRate = 0, creditRent = 0;
    if (!useStandard && o.rentMonthly > 0 && G <= 80000000) {
      rentUsed = Math.min(o.rentMonthly * 12, o.rentCap || CAP.rentCap2026);
      rentRate = G <= 55000000 ? 0.17 : 0.15;
      creditRent = Math.round(rentUsed * rentRate);
    }
    var creditMarriage = o.married ? 500000 : 0;
    var creditStandard = useStandard ? 130000 : 0;

    var creditSum = creditWage + creditChild + creditPension + creditRent + creditMarriage + creditStandard;
    var creditApplied = Math.min(creditSum, calcTax);
    var finalTax = Math.max(0, calcTax - creditApplied);

    return {
      G: G, ins: ins, labor: labor, wageIncome: wageIncome, personal: personal,
      pensionDed: pensionDed, healthDed: healthDed, incomeDed: incomeDed,
      taxBase: taxBase, calcTax: calcTax,
      card: card, pen: pen, rentUsed: rentUsed, rentRate: rentRate,
      creditWage: creditWage, creditChild: creditChild, creditPension: creditPension,
      creditRent: creditRent, creditMarriage: creditMarriage, creditStandard: creditStandard,
      creditSum: creditSum, creditApplied: creditApplied,
      creditLost: Math.max(0, creditSum - calcTax),
      finalTax: finalTax, useStandard: useStandard
    };
  }

  /* 기납부세액(원천징수) 추정 — 간이세액표가 반영하는 항목만 단순화 */
  function estimateWithholding2026(o) {
    var G = o.salary;
    var ins = annualInsurance2026(G);
    var base = floor1000(Math.max(0,
      G - laborDeduction(G) - 1500000 * (1 + Math.max(0, o.dependents)) -
      ins.pension - ins.healthTotal));
    var t = taxOf(base);
    var credit = wageTaxCredit(t, G) + 130000;
    return Math.max(0, Math.round(t - Math.min(t, credit)));
  }

  function compute(o) {
    if (!o.paidManual) o.paid = estimateWithholding2026(o);
    var a = computeOne(o, false);      /* 항목별 공제 */
    var b = computeOne(o, true);       /* 표준세액공제 13만 */
    var std = b.finalTax < a.finalTax;
    var r = std ? b : a;
    r.standard = std;
    r.altFinalTax = std ? a.finalTax : b.finalTax;
    r.paid = o.paid;
    r.paidLocal = Math.round(o.paid * 1.1);
    r.finalLocal = Math.round(r.finalTax * 1.1);
    r.diff = r.paidLocal - r.finalLocal;
    r.refund = r.diff >= 0;
    r.paidManual = !!o.paidManual;
    return r;
  }

  /* ================= 입력 읽기 ================= */
  function readInputs() {
    var mode = LC.segVal('segMode', 'yearly');
    var monthlyGross = mode === 'monthly' ? LC.val('inMonthly') : (LC.val('inYearly') / 12);
    var meal = LC.val('inMeal');
    var dep = Math.max(0, LC.val('inDep'));
    var taxFree = Math.min(meal, 200000);
    var taxableMonthly = Math.max(0, monthlyGross - taxFree);
    var G = taxableMonthly * 12;

    return {
      mode: mode, monthlyGross: monthlyGross, meal: meal, dep: dep, G: G,
      credit: LC.val('inCredit'), debit: LC.val('inDebit'),
      market: LC.val('inMarket'), transit: LC.val('inTransit'), culture: LC.val('inCulture'),
      pensionSaving: LC.val('inPS'), pensionIRP: LC.val('inIRP'),
      rentEntered: LC.val('inRent'),
      rentMonthly: LC.checked('chkRentOwner') ? LC.val('inRent') : 0,
      rentOwner: LC.checked('chkRentOwner'),
      children: Math.max(0, LC.val('inChild')),
      married: LC.checked('chkMarried'),
      paidManual: LC.segVal('segPaid', 'auto') === 'manual',
      paid: LC.val('inPaid'),
      addPen: Math.max(0, LC.val('inAddPen')),
      addCard: Math.max(0, LC.val('inAddCard')),
      cardType: LC.segVal('segCardType', 'debit'),
      gov: LC.checked('chkGov')
    };
  }

  /* ================= 표시 도우미 ================= */
  function sign(n) { return (n > 0 ? '+' : (n < 0 ? '−' : '')) + LC.won(Math.abs(n)); }
  function pct(v, d) { return LC.comma(v, d == null ? 1 : d) + '%'; }
  function cls(n) { return n > 0 ? 'neg' : (n < 0 ? 'pos' : ''); }

  /* ================= 상태 ================= */
  var LAST = null;

  /* ================= 렌더 ================= */
  function render() {
    var s = readInputs();
    var body = document.getElementById('dtBody');
    var grossOut = document.getElementById('grossOut');
    if (grossOut) {
      grossOut.textContent = s.G > 0 ? LC.won(s.G) + ' (월 과세소득 ' + LC.won(s.G / 12) + ')' : '—';
    }
    if (!(s.monthlyGross > 0)) {
      body.innerHTML = '<div class="res-hero"><div class="lbl">연봉(세전)을 입력해 주세요</div>' +
        '<div class="big neutral">—</div><div class="sub">연봉을 한 번 넣으면 2027년 월 실수령과 12월 절세액이 함께 나옵니다.</div></div>';
      LAST = null; LC.lastCopy = '';
      return;
    }

    /* ---------- ① 2026 vs 2027 월 실수령 ---------- */
    var m26 = monthlyNet(s.monthlyGross, s.meal, s.dep, 2026, 0.009);
    var m27 = monthlyNet(s.monthlyGross, s.meal, s.dep, 2027, 0.009);
    var m27gov = monthlyNet(s.monthlyGross, s.meal, s.dep, 2027, 0.010);
    var cur = s.gov ? m27gov : m27;
    var dNet = cur.net - m26.net;

    var html = '';

    html += '<div class="sec">① 2026 vs 2027 월 실수령액</div>';
    html += '<div class="res-hero">' +
      '<div class="lbl">' + (s.gov ? '2027년 월 실수령액 (고용보험 1.0% 정부안 포함)' : '2027년 월 실수령액 (세전 ' + LC.won(s.monthlyGross) + ')') + '</div>' +
      '<div class="big ' + (dNet < 0 ? 'neg' : (dNet > 0 ? 'pos' : 'neutral')) + '">' + LC.won(cur.net) + '</div>' +
      '<div class="sub">2026년 ' + LC.won(m26.net) + ' 대비 <b>' + sign(dNet) + '</b> · 연 환산 <b>' + sign(cur.annualNet - m26.annualNet) + '</b></div>' +
      '<div class="pill' + (dNet < 0 ? ' warn' : '') + '">' +
        (dNet < 0 ? '2027년 1월 급여명세서부터 이만큼 줄어요' : (dNet > 0 ? '2026년보다 늘어요' : '2026년과 같아요')) +
        ' · 공제율 ' + pct(cur.deduction / s.monthlyGross * 100, 1) + '</div>' +
      '</div>';

    var dPen = cur.pension - m26.pension;
    var dHealth = cur.health - m26.health;
    var dLtc = cur.ltc - m26.ltc;
    var dEmp = cur.emp - m26.emp;
    var dIns = cur.insurance - m26.insurance;
    var dIt = cur.incomeTax - m26.incomeTax;
    var dLt = cur.localTax - m26.localTax;
    var dGov = m27gov.net - m27.net;

    html += '<div class="stats">' +
      '<div class="stat ' + (dPen > 0 ? 'warn' : '') + '"><div class="k">국민연금 (4.75%→5.0%)</div><div class="v">' + sign(dPen) + '</div></div>' +
      '<div class="stat ' + (dLtc > 0 ? 'warn' : '') + '"><div class="k">장기요양 (13.14%→13.90%)</div><div class="v">' + sign(dLtc) + '</div></div>' +
      '<div class="stat"><div class="k">소득세+지방소득세</div><div class="v">' + sign(dIt + dLt) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">4대보험 합계 변동</div><div class="v">' + sign(dIns) + '</div></div>' +
      '</div>';

    html += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>항목</th><th>2026년</th><th>2027년' + (s.gov ? ' (정부안)' : '') + '</th><th>변동</th></tr></thead><tbody>';
    html += '<tr><td class="k">세전 월급</td><td>' + LC.won(m26.gross) + '</td><td>' + LC.won(cur.gross) + '</td><td>0원</td></tr>';
    html += '<tr><td class="k">비과세 식대</td><td>' + LC.won(m26.taxFree) + '</td><td>' + LC.won(cur.taxFree) + '</td><td>0원</td></tr>';
    html += '<tr><td class="k">국민연금 <small>4.75→5.0%</small></td><td>−' + LC.won(m26.pension) + '</td><td>−' + LC.won(cur.pension) + '</td><td class="' + cls(dPen) + '">' + sign(dPen) + '</td></tr>';
    html += '<tr><td class="k">건강보험 <small>3.595% 동결</small></td><td>−' + LC.won(m26.health) + '</td><td>−' + LC.won(cur.health) + '</td><td class="' + cls(dHealth) + '">' + sign(dHealth) + '</td></tr>';
    html += '<tr><td class="k">장기요양 <small>건보×13.14→13.90%</small></td><td>−' + LC.won(m26.ltc) + '</td><td>−' + LC.won(cur.ltc) + '</td><td class="' + cls(dLtc) + '">' + sign(dLtc) + '</td></tr>';
    html += '<tr><td class="k">고용보험 <small>' + (s.gov ? '1.0% 정부안' : '0.9% 현행') + '</small></td><td>−' + LC.won(m26.emp) + '</td><td>−' + LC.won(cur.emp) + '</td><td class="' + cls(dEmp) + '">' + sign(dEmp) + '</td></tr>';
    html += '<tr><td class="k">소득세 <small>간이세액 근사</small></td><td>−' + LC.won(m26.incomeTax) + '</td><td>−' + LC.won(cur.incomeTax) + '</td><td class="' + cls(dIt) + '">' + sign(dIt) + '</td></tr>';
    html += '<tr><td class="k">지방소득세 <small>소득세의 10%</small></td><td>−' + LC.won(m26.localTax) + '</td><td>−' + LC.won(cur.localTax) + '</td><td class="' + cls(dLt) + '">' + sign(dLt) + '</td></tr>';
    html += '<tr class="sum"><td>월 실수령액</td><td>' + LC.won(m26.net) + '</td><td>' + LC.won(cur.net) + '</td><td class="' + cls(dNet) + '">' + sign(dNet) + '</td></tr>';
    html += '<tr><td class="k">연 환산 실수령액</td><td>' + LC.man(m26.annualNet) + '</td><td>' + LC.man(cur.annualNet) + '</td><td class="' + cls(cur.annualNet - m26.annualNet) + '">' + sign(cur.annualNet - m26.annualNet) + '</td></tr>';
    html += '</tbody></table></div>';

    var notes27 = '<ul class="advice-list">';
    notes27 += '<li><span class="n">1</span><div><b>국민연금 10%(본인 5.0%)</b> — 국민연금법 부칙(법률 제20903호)에 따라 2026년 9.5%에서 0.5%p 올라, 2033년 13%까지 매년 0.5%p씩 오릅니다. 근로자 몫은 4.75%→5.0%입니다.</div></li>';
    notes27 += '<li><span class="n">2</span><div><b>장기요양 건보료의 13.90%, 건강보험 7.19% 동결</b> — 장기요양보험료율은 2026-10-30 장기요양위원회 의결(소득 대비 0.9448%→0.9994%). 시행령 개정 공포 전이라 1월 급여명세서에서 확인이 필요합니다.</div></li>';
    notes27 += '<li><span class="n">3</span><div><b>고용보험 1.0%는 아직 정부안</b> — 1.8%→2.0%(노·사 각 0.1%p) 시행령 개정안이 입법예고(고용노동부공고 제2026-450호) 단계로 공포 전입니다. 위 체크박스로 정부안 시나리오(' + sign(dGov) + ')를 함께 볼 수 있습니다.</div></li>';
    notes27 += '<li><span class="n">4</span><div><b>소득세 변동은 세율이 아니라 보험료 공제 때문</b> — 2027년 근로소득 간이세액표 개정은 아직 발표되지 않아 2026-02-27 개정표의 세율·공제 구조를 그대로 적용했습니다. 국민연금·건강보험료 소득공제가 늘어난 만큼 과세표준이 줄어 소득세·지방소득세가 소폭(' + sign(dIt + dLt) + ') 내려갑니다.</div></li>';
    notes27 += '</ul>';
    html += '<div class="sec">①-a 2027년 요율이 바뀐 이유</div>' + notes27;

    /* ---------- ② 12월 연말정산 행동 시뮬레이터 ---------- */
    if (s.G <= 0) {
      body.innerHTML = html;
      LAST = null;
      return;
    }

    var base = compute(makeOpts(s, null));
    var noRent = compute(makeOpts(s, { rentZero: true }));
    var penRoom = Math.max(0, CAP.penTotal - base.pen.base);
    var penRes = compute(makeOpts(s, { addPen: s.addPen }));
    var penGain = penRes.diff - base.diff;
    var penAddEffective = Math.min(s.addPen, penRoom);
    var penRateTotal = base.pen.rate * 1.1;   /* 지방소득세 포함 16.5% / 13.2% */

    /* 연금계좌 한계효용 표 (100만 단위) */
    var penRows = [];
    var prevGain = 0;
    for (var k = 1; k <= 9; k++) {
      var cum = k * 1000000;
      var g = compute(makeOpts(s, { addPen: cum })).diff - base.diff;
      penRows.push({ cum: cum, gain: g, marginal: g - prevGain });
      prevGain = g;
    }

    function cardGainFor(type, amount) {
      if (!(amount > 0)) return 0;
      return compute(makeOpts(s, { addCardAmount: amount, cardType: type })).diff - base.diff;
    }
    var cardGain = cardGainFor(s.cardType, s.addCard);
    var card = base.card;
    var cardTotal = s.credit + s.debit + s.market + s.transit + s.culture;
    var remainT = Math.max(0, s.G * 0.25 - cardTotal);
    var cardSteps = [500000, 1000000, 2000000, 3000000, 5000000];

    /* 월세 */
    var rentApplicable = s.rentMonthly > 0 && s.G <= 80000000;
    var rentGain = rentApplicable ? (base.diff - noRent.diff) : 0;
    var rentSteps = [500000, 700000, 830000, 1000000, 1200000, 1500000];

    /* 세 가지 행동 합계 */
    var combined = compute(makeOpts(s, { addPen: s.addPen, addCardAmount: s.addCard, cardType: s.cardType }));
    var combinedGain = combined.diff - base.diff;

    html += '<div class="sec">② 12월 연말정산 행동 시뮬레이터 (2026년 귀속 · 2027년 1~2월 정산)</div>';
    html += '<div class="res-hero">' +
      '<div class="lbl">지금 입력값 기준 2026년 귀속 예상 환급액</div>' +
      '<div class="big ' + (base.diff >= 0 ? 'pos' : 'neg') + '">' + (base.diff >= 0 ? '+' : '−') + LC.won(Math.abs(base.diff)) + '</div>' +
      '<div class="sub">결정세액 <b>' + LC.man(base.finalLocal) + '</b> · 기납부세액 <b>' + LC.man(base.paidLocal) + '</b> (지방소득세 포함, 기납부는 간이세액 추정)</div>' +
      '<div class="pill">12월 31일 전 연금계좌·카드 추가 행동 <b>+' + LC.won(Math.max(0, combinedGain)) + '</b> → ' + (combined.diff >= 0 ? '+' : '−') + LC.won(Math.abs(combined.diff)) + '</div>' +
      '</div>';

    if (base.finalTax === 0 && base.creditLost > 0) {
      html += '<div class="note warn"><h4>결정세액이 이미 0원입니다</h4>세액공제·소득공제를 더 받아도 산출세액 한도 때문에 이번 연도 환급액은 늘지 않습니다. 연금계좌 추가 납입은 내년으로 미루고, 이미 적용된 월세·카드 공제만 그대로 챙기세요.</div>';
    }

    /* ②-1 연금계좌 */
    html += '<div class="sec">②-1 연금계좌(연금저축·IRP) 추가 납입</div>';
    html += '<div class="stats">' +
      '<div class="stat accent"><div class="k">' + LC.won(s.addPen) + ' 추가 납입 시</div><div class="v">' + sign(penGain) + '</div></div>' +
      '<div class="stat"><div class="k">남은 세액공제 한도</div><div class="v">' + LC.man(penRoom) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">공제율 (지방세 포함)</div><div class="v">' + pct(penRateTotal * 100, 1) + '</div></div>' +
      '<div class="stat ' + (s.addPen > penRoom ? 'warn' : '') + '"><div class="k">한도 초과분(공제 제외)</div><div class="v">' + LC.man(Math.max(0, s.addPen - penRoom)) + '</div></div>' +
      '</div>';
    html += '<p class="tip">지금까지 납입: 연금저축 ' + LC.won(s.pensionSaving) + ' · IRP ' + LC.won(s.pensionIRP) +
      ' → 세액공제 대상 <b>' + LC.won(base.pen.base) + '</b> (한도: 연금저축 600만 + IRP 300만 = 900만 원). 추가 납입은 IRP로 넣는다고 가정합니다.</p>';

    html += '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>추가 납입</th><th>이번 몫 환급(한계)</th><th>누적 추가 환급</th><th>누적 회수율</th></tr></thead><tbody>';
    for (var i = 0; i < penRows.length; i++) {
      var pr = penRows[i];
      var isCur = (s.addPen >= pr.cum - 500000) && (s.addPen < pr.cum + 500000);
      html += '<tr' + (isCur ? ' class="sum"' : '') + '><td class="k">' + LC.man(pr.cum) + '</td><td class="' + (pr.marginal > 0 ? 'pos' : '') + '">' + sign(pr.marginal) + '</td><td>' + sign(pr.gain) + '</td><td>' + pct(pr.gain / pr.cum * 100, 1) + '</td></tr>';
    }
    html += '</tbody></table></div>';

    if (s.addPen > penRoom) {
      html += '<div class="note warn"><h4>한도 ' + LC.man(s.addPen - penRoom) + '은 세액공제 대상이 아닙니다</h4>' +
        '900만 원(연금저축 600만 + IRP 300만)을 넘거나 이미 납입한 금액이 한도를 채우면, 초과분은 세액공제 없이 과세이연만 됩니다. 지금은 <b>' + LC.man(penRoom) + '</b>까지만 넣으면 공제가 다 반영됩니다.</div>';
    }
    if (base.creditLost > 0) {
      html += '<div class="note bad"><h4>산출세액 한도로 세액공제 일부가 사라집니다</h4>모든 세액공제 합계가 산출세액을 ' + LC.man(base.creditLost) +
        ' 넘어, 연금계좌에 더 넣어도 이번 연도에는 돌아오지 않습니다. 남은 납입은 다음 해로 넘기는 편이 낫습니다(금융사 납입연도 전환).</div>';
    }
    if (penGain < Math.round(penAddEffective * penRateTotal) && base.creditLost === 0 && penAddEffective > 0) {
      html += '<div class="note warn"><h4>추가 납입 중 일부만 공제됩니다</h4>세액공제 여력이 부족해 추가 환급이 ' + LC.won(penGain) + '으로 계산됩니다.</div>';
    }

    /* ②-2 카드 */
    html += '<div class="sec">②-2 12월 카드·체크카드 추가 지출 (총급여 25% 문턱)</div>';
    html += '<div class="stats">' +
      '<div class="stat ' + (cardGain > 0 ? 'accent' : '') + '"><div class="k">' + LC.won(s.addCard) + ' 추가 (' + (s.cardType === 'debit' ? '체크·현금 30%' : '신용 15%') + ')</div><div class="v">' + sign(cardGain) + '</div></div>' +
      '<div class="stat ' + (remainT > 0 ? 'warn' : '') + '"><div class="k">25% 문턱까지 남은 금액</div><div class="v">' + (remainT > 0 ? LC.man(remainT) : '통과') + '</div></div>' +
      '<div class="stat"><div class="k">기본한도 남은 금액</div><div class="v">' + LC.man(card.baseRemain) + '</div></div>' +
      '<div class="stat"><div class="k">추가한도 남은 금액</div><div class="v">' + LC.man(card.addRemain) + '</div></div>' +
      '</div>';

    /* 문턱 bar */
    var thrPct = Math.min(100, cardTotal / Math.max(1, s.G * 0.25) * 100);
    html += '<div class="bar-row"><div class="bar-label"><span>총급여 25% 문턱 (' + LC.man(s.G * 0.25) + ')</span><b>' + LC.won(cardTotal) + ' / ' + pct(thrPct, 0) + '</b></div>' +
      '<div class="bar"><i style="width:' + Math.max(1, thrPct) + '%"></i></div></div>';
    var basePct = card.baseLimit > 0 ? Math.min(100, card.baseUsed / card.baseLimit * 100) : 0;
    html += '<div class="bar-row"><div class="bar-label"><span>기본한도 (' + LC.man(card.baseLimit) + ')</span><b>' + LC.won(card.baseUsed) + ' / ' + pct(basePct, 0) + '</b></div>' +
      '<div class="bar alt"><i style="width:' + Math.max(1, basePct) + '%"></i></div></div>';

    if (card.total === 0) {
      html += '<div class="note"><h4>카드 사용액을 입력해 주세요</h4>왼쪽의 신용카드·체크카드(연간) 칸에 지금까지 쓴 금액을 넣으면 문턱을 넘었는지, 기본한도가 얼마나 남았는지 알려 드립니다.</div>';
    } else if (card.remainToThreshold > 0) {
      var crossAdd = card.remainToThreshold + 1000000;
      var afterCross = cardGainFor('debit', crossAdd);
      var crossEx = afterCross > 0 ? ' 예: 문턱을 넘기고 체크카드로 100만 원을 더 쓰면(' + LC.man(crossAdd) + ') 환급 <b>' + sign(afterCross) + '</b>.' : '';
      html += '<div class="note warn"><h4>25% 문턱까지 ' + LC.man(card.remainToThreshold) + ' 남았습니다</h4>' +
        '문턱 아래에서는 어떤 카드로 써도 소득공제가 <b>0원</b>입니다. 문턱을 넘기려면 먼저 <b>' + LC.man(card.remainToThreshold) +
        '</b>을 더 써야 하고, 그 초과분부터 공제가 붙습니다.' + crossEx + '</div>';
    } else if (card.baseRemain > 0) {
      var gDeb = cardGainFor('debit', 100000);
      var gCre = cardGainFor('credit', 100000);
      html += '<div class="note good"><h4>문턱은 넘겼고 기본한도가 ' + LC.man(card.baseRemain) + ' 남았습니다</h4>' +
        '10만 원을 더 쓸 때 체크·현금영수증은 <b>' + sign(gDeb) + '</b>, 신용카드는 <b>' + sign(gCre) + '</b> 환급이 늘어 ' +
        '<b>체크카드가 ' + LC.won(Math.max(0, gDeb - gCre)) + ' 유리</b>합니다. 12월 31일 승인분까지 이번 연도로 잡힙니다.</div>';
    } else if (card.addRemain > 0) {
      html += '<div class="note"><h4>기본한도는 찼고 추가공제 여지가 ' + LC.man(card.addRemain) + ' 남았습니다</h4>' +
        '전통시장(40%)과 대중교통(40%), 총급여 7,000만 이하라면 문화체육(30%) 사용분이 추가공제 대상입니다(한도 ' + LC.man(card.addLimit) + '). 전통시장이 효율이 가장 높습니다.</div>';
    } else {
      html += '<div class="note"><h4>카드 소득공제 한도를 모두 채웠습니다</h4>더 써도 환급은 늘지 않습니다. 남은 돈은 연금계좌(세액공제 16.5%·13.2%)로 옮기는 편이 낫습니다.</div>';
    }

    html += '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>12월 추가 지출</th><th>신용카드 (15%)</th><th>체크·현금영수증 (30%)</th></tr></thead><tbody>';
    for (var j = 0; j < cardSteps.length; j++) {
      var amt = cardSteps[j];
      html += '<tr><td class="k">' + LC.man(amt) + '</td><td>' + sign(cardGainFor('credit', amt)) + '</td><td>' + sign(cardGainFor('debit', amt)) + '</td></tr>';
    }
    html += '</tbody></table></div>';
    html += '<p class="tip">표는 지금까지 쓴 금액에 <b>추가로</b> 그만큼 더 썼을 때 늘어나는 환급액입니다(지방소득세 포함). 2027년 사용분부터는 대중교통 40% 우대가 폐지되고 추가공제 한도가 200만/100만 원으로 줄어듭니다.</p>';

    /* ②-3 월세 */
    html += '<div class="sec">②-3 월세 세액공제</div>';
    if (s.rentEntered <= 0) {
      html += '<div class="note"><h4>월세를 입력하면 공제액이 나옵니다</h4>무주택 세대주이고 총급여 8,000만 원 이하라면, 월세의 15%(총급여 5,500만 이하 17%)를 세금에서 직접 뺍니다. 2026년 귀속 한도는 연 1,000만 원, 2027년 1월 지급분부터는 연 1,400만 원·청년은 17%입니다.</div>';
    } else if (s.G > 80000000) {
      html += '<div class="note warn"><h4>총급여 8,000만 원 초과 — 월세 세액공제 대상이 아닙니다</h4>월세 세액공제는 총급여 8,000만 원(종합소득금액 7,000만 원) 이하 무주택 세대주만 받습니다.</div>';
    } else if (!s.rentOwner) {
      html += '<div class="note warn"><h4>무주택 세대주 요건을 체크하지 않았습니다</h4>월세 세액공제는 무주택 세대주(세대원 포함 요건)가 전입신고·임대차계약서 명의 등 요건을 갖춰야 적용됩니다.</div>';
    } else {
      html += '<div class="stats">' +
        '<div class="stat accent"><div class="k">월세 공제로 돌려받는 금액</div><div class="v">' + sign(rentGain) + '</div></div>' +
        '<div class="stat"><div class="k">연 월세</div><div class="v">' + LC.man(s.rentMonthly * 12) + '</div></div>' +
        '<div class="stat"><div class="k">공제 대상 월세 (한도 1,000만)</div><div class="v">' + LC.man(base.rentUsed) + '</div></div>' +
        '<div class="stat accent-b"><div class="k">공제율</div><div class="v">' + pct((base.rentRate || (s.G <= 55000000 ? 0.17 : 0.15)) * 100, 0) + '</div></div>' +
        '</div>';
      if (base.useStandard) {
        html += '<div class="note warn"><h4>표준세액공제(13만 원)가 더 유리해 월세 공제가 반영되지 않았습니다</h4>의료비·보험료 등 다른 공제가 적다면 계산기가 유리한 쪽을 자동으로 고릅니다.</div>';
      } else {
        html += '<p class="tip">공제 대상 월세 ' + LC.won(base.rentUsed) + ' × ' + pct(base.rentRate * 100, 0) + ' = 세액공제 ' + LC.won(base.creditRent) + ' (국세) → 지방소득세 10%까지 ' + sign(rentGain) + '.</p>';
      }
    }

    html += '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>월세 (월)</th><th>2026년 (한도 1,000만)</th><th>2027년 (한도 1,400만)</th><th>차이</th></tr></thead><tbody>';
    for (var r = 0; r < rentSteps.length; r++) {
      var rm = rentSteps[r];
      var g26 = compute(makeOpts(s, { rentOverride: rm, rentCap: CAP.rentCap2026 })).diff - noRent.diff;
      var g27 = compute(makeOpts(s, { rentOverride: rm, rentCap: CAP.rentCap2027 })).diff - noRent.diff;
      html += '<tr><td class="k">' + LC.man(rm) + '</td><td>' + sign(g26) + '</td><td>' + sign(g27) + '</td><td class="' + cls(g27 - g26) + '">' + sign(g27 - g26) + '</td></tr>';
    }
    html += '</tbody></table></div>';
    html += '<p class="tip">2027년 1월 1일 이후 지급하는 월세부터 한도가 1,400만 원으로 오르고, 만 15~34세 청년은 총급여 8,000만 원 이하까지 17%가 적용됩니다(2029년 말까지).</p>';

    /* ②-4 합계 */
    html += '<div class="sec">②-4 12월 세 가지 행동을 모두 했을 때</div>';
    var combPill, combPillCls = '';
    if (combined.creditLost > 0 && base.creditLost === 0) {
      combPillCls = ' warn';
      combPill = '산출세액 한도로 합계는 ' + sign(combinedGain) + '에서 멈춤 · 연금계좌 ' + sign(penGain) + ' · 카드 ' + sign(cardGain);
    } else {
      combPill = '연금계좌 ' + sign(penGain) + ' · 카드 ' + sign(cardGain);
      if (rentGain > 0) combPill += ' · 월세 공제 ' + sign(rentGain) + '은 지금 환급액에 이미 포함';
    }
    html += '<div class="res-hero">' +
      '<div class="lbl">행동 후 예상 환급액</div>' +
      '<div class="big ' + (combined.diff >= 0 ? 'pos' : 'neg') + '">' + (combined.diff >= 0 ? '+' : '−') + LC.won(Math.abs(combined.diff)) + '</div>' +
      '<div class="sub">지금 ' + (base.diff >= 0 ? '+' : '−') + LC.won(Math.abs(base.diff)) + ' → 행동 후 <b>' + (combined.diff >= 0 ? '+' : '−') + LC.won(Math.abs(combined.diff)) + '</b> (' + sign(combinedGain) + ')</div>' +
      '<div class="pill' + combPillCls + '">' + combPill + '</div>' +
      '</div>';

    if (combined.creditLost > 0 && base.creditLost === 0) {
      html += '<div class="note warn"><h4>세 가지를 모두 하면 산출세액 한도에 걸립니다</h4>세액공제 합계가 산출세액을 ' + LC.man(combined.creditLost) + ' 넘어 추가 환급이 ' + sign(combinedGain) + '에서 멈춥니다. 연금계좌·월세 중 한도가 남은 항목부터 채우고, 남는 금액은 내년으로 미루는 편이 낫습니다.</div>';
    }

    /* 세부 내역 표 */
    html += '<div class="tbl-wrap"><table class="tbl compact"><tbody>';
    html += '<tr><td class="k">결정세액 (국세)</td><td>' + LC.won(base.finalTax) + '</td></tr>';
    html += '<tr><td class="k">지방소득세 (10%)</td><td>' + LC.won(base.finalTax * 0.1) + '</td></tr>';
    html += '<tr><td class="k">기납부세액 (추정)</td><td>' + LC.won(base.paid) + '</td></tr>';
    html += '<tr><td class="k">기납부 지방소득세</td><td>' + LC.won(base.paid * 0.1) + '</td></tr>';
    html += '<tr class="sum"><td>' + (base.diff >= 0 ? '지금 기준 예상 환급액' : '지금 기준 예상 추가 납부액') + '</td><td>' + (base.diff >= 0 ? '+' : '−') + LC.won(Math.abs(base.diff)) + '</td></tr>';
    html += '</tbody></table></div>';

    /* 절세 체크리스트 */
    var chk = '<ul class="advice-list">';
    var n = 0;
    function li(t) { n++; chk += '<li><span class="n">' + n + '</span><div>' + t + '</div></li>'; }

    if (penRoom > 0) {
      if (base.finalTax === 0) {
        li('결정세액이 이미 0원이라 연금계좌에 한도 ' + LC.man(penRoom) + '이 남아도 추가 납입으로 돌려받을 세금이 없습니다. 납입은 내년으로 미루는 편이 낫습니다.');
      } else {
        var add100 = Math.round(Math.min(1000000, penRoom) * penRateTotal);
        li('연금계좌 한도가 <b>' + LC.man(penRoom) + '</b> 남았습니다. 12월 31일까지 넣으면 100만 원당 <b>' + LC.won(add100) +
          '</b>(공제율 ' + pct(penRateTotal * 100, 1) + ', 지방세 포함)이 돌아옵니다. 12월 31일은 금융사별 입금 마감 시간이 있으니 며칠 여유를 두세요.');
      }
    } else {
      li('연금계좌 세액공제 한도(연금저축 600만 + IRP 300만)를 모두 채웠습니다. 한도를 넘긴 납입은 세액공제가 없습니다.');
    }
    if (base.finalTax === 0) {
      li('결정세액이 이미 0원이라 카드·월세 등 추가 공제를 받아도 환급액은 늘지 않습니다. 카드 사용액은 문턱·한도 확인용으로만 보세요.');
    } else if (card.remainToThreshold > 0) {
      li('카드 사용액이 총급여 25% 문턱(' + LC.man(card.threshold) + ')보다 <b>' + LC.man(card.remainToThreshold) +
        '</b> 모자랍니다. 문턱을 넘긴 뒤부터 체크카드·현금영수증 30%가 공제되니, 12월 남은 지출은 문턱을 넘긴 다음 체크카드로 묶으세요.');
    } else if (card.baseRemain > 0) {
      li('카드 기본한도가 <b>' + LC.man(card.baseRemain) + '</b> 남았습니다. 체크카드·현금영수증(30%)으로 쓰는 게 신용카드(15%)보다 환급이 두 배입니다. 12월 31일 승인분까지 인정됩니다.');
    } else if (card.addRemain > 0) {
      li('카드 기본한도는 찼고 추가공제 여지가 <b>' + LC.man(card.addRemain) + '</b> 남았습니다. 전통시장(40%)·대중교통(40%)이 대상이고, 총급여 7,000만 이하라면 문화체육(30%)도 들어갑니다.');
    } else {
      li('카드 소득공제 한도가 모두 찼습니다. 추가 지출로는 환급이 늘지 않습니다.');
    }
    if (s.rentEntered > 0 && s.G <= 80000000 && s.rentOwner) {
      li('월세 세액공제 <b>' + sign(rentGain) + '</b>을 반영했습니다. 전입신고 주소가 계약서와 같아야 하고, 월세를 현금영수증으로 받았다면 카드 사용액에 중복으로 넣지 마세요. 2027년부터 한도가 1,400만 원으로 오릅니다.');
    } else {
      li('무주택 세대주라면 <b>월세 세액공제</b>를 빠뜨리지 마세요. 2026년 귀속 한도 연 1,000만 원, 공제율 15~17%이고 2027년부터 한도가 1,400만 원으로 오릅니다.');
    }
    if (!s.married) {
      li('2026년 12월 31일까지 혼인신고를 하면 <b>혼인세액공제 50만 원</b>을 한 번 받습니다(지방소득세 포함 최대 55만 원). 배우자와 함께 비교하려면 <a href="../marriage-timing/">혼인신고 시기 계산기</a>를 보세요.');
    }
    li('기납부세액은 급여명세서가 아니라 <b>간이세액표로 추정</b>한 값입니다. 1~12월 급여명세서의 소득세를 더해 직접 입력하면(아래 펼침) 환급액이 실제에 가까워집니다.');
    chk += '</ul>';
    html += '<div class="sec">②-5 12월 행동 체크리스트</div>' + chk;

    html += '<div class="note"><h4>이 계산에 반영하지 않은 것</h4>의료비·보장성보험료·기부금·교육비·주택청약·자녀세액공제(자녀 수 칸에 넣은 경우만 반영) 등은 넣지 않았습니다. 전체 항목을 넣으려면 <a href="../year-end-tax/">연말정산 환급액 계산기</a>를 쓰세요.</div>';

    body.innerHTML = html;

    LAST = {
      s: s, m26: m26, m27: m27, m27gov: m27gov, cur: cur,
      base: base, penRoom: penRoom, penGain: penGain, penRateTotal: penRateTotal,
      cardGain: cardGain, remainT: remainT, rentGain: rentGain,
      combined: combined, combinedGain: combinedGain
    };

    /* 복사용 텍스트 */
    LC.lastCopy = '[2026 vs 2027 실수령 + 12월 연말정산 행동 시뮬레이터]\n' +
      '세전 월급 ' + LC.won(s.monthlyGross) + ' (연봉 ' + LC.man(s.monthlyGross * 12) + ', 식대 ' + LC.won(s.meal) + ', 부양가족 ' + s.dep + '명)\n' +
      '2026 월 실수령 ' + LC.won(m26.net) + ' → 2027 ' + LC.won(cur.net) + ' (' + sign(dNet) + ', 연 ' + sign(cur.annualNet - m26.annualNet) + ')\n' +
      '변동: 국민연금 ' + sign(dPen) + ' · 장기요양 ' + sign(dLtc) + ' · 소득세 ' + sign(dIt + dLt) + ' · 4대보험 ' + sign(dIns) + '\n' +
      '2026년 귀속 예상 환급액 ' + (base.diff >= 0 ? '+' : '−') + LC.won(Math.abs(base.diff)) + ' (기납부 추정)\n' +
      '12월 행동: 연금계좌 ' + LC.won(s.addPen) + ' 추가 → ' + sign(penGain) + ' / 카드 ' + LC.won(s.addCard) + ' 추가(' + (s.cardType === 'debit' ? '체크·현금' : '신용') + ') → ' + sign(cardGain) + ' / 월세 공제 ' + sign(rentGain) + '(지금 환급액에 이미 포함)\n' +
      '연금계좌·카드 추가 후 → 예상 환급액 ' + (combined.diff >= 0 ? '+' : '−') + LC.won(Math.abs(combined.diff)) + ' (' + sign(combinedGain) + ')\n' +
      '※ 2026년 귀속 연말정산 · 기납부세액은 간이세액 추정 · 참고용';
  }

  /* ================= 공유 링크 ================= */
  function shareUrl() {
    var s = readInputs();
    var q = new URLSearchParams();
    q.set('sal', String(Math.round(s.monthlyGross * 12)));
    if (s.mode === 'monthly') q.set('mo', '1');
    q.set('meal', String(Math.round(s.meal)));
    q.set('dep', String(s.dep));
    q.set('cr', String(Math.round(s.credit)));
    q.set('db', String(Math.round(s.debit)));
    if (s.market) q.set('mk', String(Math.round(s.market)));
    if (s.transit) q.set('tr', String(Math.round(s.transit)));
    if (s.culture) q.set('cu', String(Math.round(s.culture)));
    q.set('ps', String(Math.round(s.pensionSaving)));
    q.set('ir', String(Math.round(s.pensionIRP)));
    q.set('rt', String(Math.round(s.rentEntered)));
    if (!s.rentOwner) q.set('ro', '0');
    if (s.children) q.set('ch', String(s.children));
    if (s.married) q.set('mr', '1');
    if (s.paidManual) { q.set('pm', '1'); q.set('pd', String(Math.round(s.paid))); }
    q.set('ap', String(Math.round(s.addPen)));
    q.set('ac', String(Math.round(s.addCard)));
    q.set('at', s.cardType === 'credit' ? 'c' : 'd');
    if (s.gov) q.set('gv', '1');
    LC.writeHash(q.toString());
    return location.origin + location.pathname.replace(/index\.html$/, '') + '#' + q.toString();
  }

  function setMoney(id, v) {
    var el = document.getElementById(id);
    if (el) el.value = LC.comma(Math.round(Number(v) || 0));
  }

  function applyQuery() {
    var q = LC.hashParams();
    if (!q.has('sal') && !q.has('mo')) return false;
    var sal = Number(q.get('sal')) || 0;
    if (q.get('mo') === '1' && sal > 0) {
      var seg = document.getElementById('segMode');
      if (seg) seg.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'monthly'); });
      document.getElementById('wrapYearly').hidden = true;
      document.getElementById('wrapMonthly').hidden = false;
      setMoney('inMonthly', Math.round(sal / 12));
    } else {
      setMoney('inYearly', sal);
    }
    if (q.has('meal')) setMoney('inMeal', q.get('meal'));
    if (q.has('dep')) LC.set('inDep', String(Number(q.get('dep')) || 0));
    if (q.has('cr')) setMoney('inCredit', q.get('cr'));
    if (q.has('db')) setMoney('inDebit', q.get('db'));
    if (q.has('mk')) setMoney('inMarket', q.get('mk'));
    if (q.has('tr')) setMoney('inTransit', q.get('tr'));
    if (q.has('cu')) setMoney('inCulture', q.get('cu'));
    if (q.has('ps')) setMoney('inPS', q.get('ps'));
    if (q.has('ir')) setMoney('inIRP', q.get('ir'));
    if (q.has('rt')) setMoney('inRent', q.get('rt'));
    var ro = document.getElementById('chkRentOwner');
    if (ro && q.get('ro') === '0') ro.checked = false;
    if (q.has('ch')) LC.set('inChild', String(Number(q.get('ch')) || 0));
    var mr = document.getElementById('chkMarried');
    if (mr && q.get('mr') === '1') mr.checked = true;
    if (q.get('pm') === '1') {
      var segp = document.getElementById('segPaid');
      if (segp) segp.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'manual'); });
      var fp = document.getElementById('fieldPaid');
      if (fp) fp.hidden = false;
      setMoney('inPaid', q.get('pd'));
    }
    if (q.has('ap')) setMoney('inAddPen', q.get('ap'));
    if (q.has('ac')) setMoney('inAddCard', q.get('ac'));
    if (q.get('at') === 'c') {
      var segc = document.getElementById('segCardType');
      if (segc) segc.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'credit'); });
    }
    var gv = document.getElementById('chkGov');
    if (gv && q.get('gv') === '1') gv.checked = true;
    return true;
  }

  /* ================= 결과 카드 (1080×1350) ================= */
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
    var F = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif';
    g.fillStyle = '#0f1722'; g.strokeStyle = '#1e2b3c'; g.lineWidth = 1;
    roundRect(g, x, y, w, h, 22); g.fill(); g.stroke();
    g.fillStyle = accent; g.fillRect(x, y, w, 6);
    g.fillStyle = '#8497ac'; g.font = '700 21px ' + F;
    g.fillText(title, x + 26, y + 52);
    g.fillStyle = '#c9d7e7'; g.font = '800 25px ' + F;
    g.fillText(sub, x + 26, y + 86);
    var ry = y + 136;
    rows.forEach(function (r) {
      var strong = !!r[2];
      g.fillStyle = strong ? '#e9f1fa' : '#8497ac';
      g.font = (strong ? '800 ' : '400 ') + (strong ? 24 : 22) + 'px ' + F;
      g.fillText(r[0], x + 26, ry);
      g.fillStyle = strong ? accent : '#d3dfec';
      g.font = (strong ? '800 ' : '700 ') + (strong ? 27 : 22) + 'px ' + F;
      g.textAlign = 'right';
      g.fillText(r[1], x + w - 26, ry);
      g.textAlign = 'left';
      if (strong) {
        g.strokeStyle = '#243549'; g.beginPath();
        g.moveTo(x + 26, ry + 13); g.lineTo(x + w - 26, ry + 13); g.stroke();
        ry += 48;
      } else {
        ry += 40;
      }
    });
  }

  function saveCard() {
    if (!LAST) return;
    var L = LAST, s = L.s;
    var b = L.base, c = L.combined;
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

    g.fillStyle = '#2ee6a8'; g.font = '700 25px ' + F;
    g.fillText('생활계산기 · 2026 vs 2027 실수령 + 12월 연말정산', 72, 106);
    g.fillStyle = '#e9f1fa'; g.font = '800 58px ' + F;
    g.fillText('연봉 ' + LC.man(s.monthlyGross * 12) + ' → 2027 월 실수령', 72, 184);
    g.fillStyle = '#8497ac'; g.font = '400 24px ' + F;
    g.fillText('2026.12.16 기준 · 국민연금 10% · 장기요양 13.90% · 건강보험 7.19% 동결', 72, 228);

    var dNet = L.cur.net - L.m26.net;
    g.fillStyle = 'rgba(17,28,46,.92)';
    g.strokeStyle = 'rgba(91,147,247,.55)'; g.lineWidth = 2;
    roundRect(g, 72, 268, W - 144, 196, 26); g.fill(); g.stroke();
    g.fillStyle = '#b6c5d6'; g.font = '700 26px ' + F;
    g.fillText('2027년 월 실수령액 (세전 ' + LC.won(s.monthlyGross) + ')', 106, 322);
    g.fillStyle = '#2ee6a8'; g.font = '800 72px ' + F;
    g.fillText(LC.won(L.cur.net), 106, 404);
    g.fillStyle = '#8497ac'; g.font = '400 23px ' + F;
    g.fillText('2026년 ' + LC.won(L.m26.net) + ' 대비 ' + sign(dNet) + ' · 연 ' + sign(L.cur.annualNet - L.m26.annualNet), 106, 444);

    var cw = (W - 144 - 28) / 2;

    var leftRows = [
      ['국민연금 4.75→5%', sign(L.cur.pension - L.m26.pension)],
      ['건강보험 3.595%', sign(L.cur.health - L.m26.health)],
      ['장기요양 13.14→13.9%', sign(L.cur.ltc - L.m26.ltc)],
      [s.gov ? '고용보험 1.0%(정부안)' : '고용보험 0.9%', sign(L.cur.emp - L.m26.emp)],
      ['소득세+지방세', sign((L.cur.incomeTax - L.m26.incomeTax) + (L.cur.localTax - L.m26.localTax))],
      ['월 실수령액', sign(dNet), true]
    ];
    card(g, 72, 492, cw, 400, '2026 → 2027 월 변동', '항목별 분해', leftRows, '#5b93f7');

    var rightRows = [
      ['연금계좌 ' + LC.man(s.addPen), sign(L.penGain)],
      ['카드 ' + LC.man(s.addCard) + ' (' + (s.cardType === 'debit' ? '체크' : '신용') + ')', sign(L.cardGain)],
      ['월세 공제(이미 포함)', sign(L.rentGain)],
      ['추가 환급(연금·카드)', sign(L.combinedGain), true]
    ];
    card(g, 72 + cw + 28, 492, cw, 400, '12월 연말정산 행동', '2026년 귀속 환급', rightRows, '#2ee6a8');

    g.fillStyle = '#0f1722'; g.strokeStyle = '#1e2b3c'; g.lineWidth = 1;
    roundRect(g, 72, 916, W - 144, 156, 20); g.fill(); g.stroke();
    g.fillStyle = '#8497ac'; g.font = '700 23px ' + F;
    g.fillText('12월 31일 전 연금계좌·카드 추가 후 예상 환급액', 104, 962);
    g.fillStyle = c.diff >= 0 ? '#2ee6a8' : '#ffc861'; g.font = '800 56px ' + F;
    g.fillText((c.diff >= 0 ? '+' : '−') + LC.won(Math.abs(c.diff)), 104, 1028);
    g.textAlign = 'right';
    g.fillStyle = '#b6c5d6'; g.font = '700 24px ' + F;
    g.fillText('지금 ' + (b.diff >= 0 ? '+' : '−') + LC.won(Math.abs(b.diff)) + ' → ' + sign(L.combinedGain), W - 104, 1028);
    g.textAlign = 'left';

    g.fillStyle = '#66788f'; g.font = '400 22px ' + F;
    g.fillText('loodatools.com/life-calc/december-tax-plan', 72, 1134);
    g.fillStyle = '#4a5c72'; g.font = '400 19px ' + F;
    g.fillText('2026년 귀속 연말정산 · 기납부세액은 간이세액 추정(지방소득세 포함) · 의료비·보험료 등은 미반영', 72, 1180);
    g.fillText('2027년 요율: 국민연금 확정(법률) · 건강보험 동결(건정심 2026-09-08) · 장기요양 의결(2026-10-30, 시행령 전)', 72, 1212);
    g.fillText('고용보험 1.0%는 정부안(공포 전) · 참고용 추정치이며 세무·법률 자문이 아닙니다', 72, 1244);
    g.fillText('연금계좌는 55세까지 묶이고, 중도해지 시 기타소득세 16.5%가 붙습니다', 72, 1276);

    var d = new Date();
    var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    var a = document.createElement('a');
    a.download = '2027-실수령-12월-연말정산-' + stamp + '.png';
    a.href = cv.toDataURL('image/png');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    if (window.gtag) { try { window.gtag('event', 'card_download', { source: 'december_tax_plan' }); } catch (e) {} }
    LC.toast('결과 카드를 저장했어요 (1080×1350)');
  }

  /* ================= 초기화 ================= */
  function syncMode() {
    var mode = LC.segVal('segMode', 'yearly');
    var wy = document.getElementById('wrapYearly');
    var wm = document.getElementById('wrapMonthly');
    if (wy) wy.hidden = mode !== 'yearly';
    if (wm) wm.hidden = mode !== 'monthly';
    var paidManual = LC.segVal('segPaid', 'auto') === 'manual';
    var fp = document.getElementById('fieldPaid');
    if (fp) fp.hidden = !paidManual;
  }

  function bindQuick() {
    document.querySelectorAll('.quick button[data-target]').forEach(function (b) {
      b.addEventListener('click', function () {
        var el = document.getElementById(b.dataset.target);
        if (!el) return;
        el.value = LC.comma(Number(b.dataset.val));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        render();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    var hadQuery = applyQuery();
    syncMode();
    LC.bindSeg('segMode', function () { syncMode(); render(); });
    LC.bindSeg('segPaid', function () { syncMode(); render(); });
    LC.bindSeg('segCardType', function () { render(); });
    document.querySelectorAll('#dtForm input').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    bindQuick();
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    var bs = document.getElementById('btnSave');
    if (bs) bs.addEventListener('click', saveCard);
    var sh = document.getElementById('btnShare');
    if (sh) sh.addEventListener('click', function () {
      if (window.gtag) { try { window.gtag('event', 'share_link', { source: 'december_tax_plan' }); } catch (e) {} }
      LC.copy(shareUrl(), '결과 링크를');
    });
    var smp = document.getElementById('btnSample');
    if (smp) smp.addEventListener('click', function () {
      /* 예시: 연봉 6,000만 · 월세 70만 · 연금계좌 납입 600만 · 12월 추가 300만/카드 100만 */
      var segY = document.getElementById('segMode');
      if (segY) segY.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'yearly'); });
      var segP = document.getElementById('segPaid');
      if (segP) segP.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'auto'); });
      var segC = document.getElementById('segCardType');
      if (segC) segC.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'debit'); });
      setMoney('inYearly', 60000000);
      setMoney('inMeal', 200000);
      LC.set('inDep', '1');
      setMoney('inCredit', 18000000);
      setMoney('inDebit', 9000000);
      setMoney('inRent', 700000);
      setMoney('inPS', 3000000);
      setMoney('inIRP', 3000000);
      setMoney('inMarket', 0);
      setMoney('inTransit', 0);
      setMoney('inCulture', 0);
      LC.set('inChild', '0');
      var ro = document.getElementById('chkRentOwner'); if (ro) ro.checked = true;
      var mr = document.getElementById('chkMarried'); if (mr) mr.checked = false;
      var gv = document.getElementById('chkGov'); if (gv) gv.checked = false;
      setMoney('inAddPen', 3000000);
      setMoney('inAddCard', 1000000);
      syncMode();
      render();
      LC.toast('예시 조건을 채웠어요');
      if (window.gtag) { try { window.gtag('event', 'sample_fill', { source: 'december_tax_plan' }); } catch (e) {} }
    });
    render();
    if (hadQuery && window.gtag) { try { window.gtag('event', 'shared_link_open', { source: 'december_tax_plan' }); } catch (e) {} }
  });
})();
