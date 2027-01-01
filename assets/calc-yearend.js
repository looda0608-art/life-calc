/* 연말정산 환급액·공제 계산기 — 2026·2027년 귀속 계산 엔진
   근거: 소득세법 §47·§50·§51①·§52①·§55·§59·§59의2·§59의3·§59의4·§59의4⑨·§61②,
        조세특례제한법 §87·§92·§95의2·§126의2 (2026년 시행 조문) */
(function () {
  'use strict';
  var LC = window.LC;

  /* ================= 기본세율 (소득세법 §55) ================= */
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

  function taxOf(base) {
    if (base <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) return Math.max(0, base * BRACKETS[i][1] - BRACKETS[i][2]);
    }
    return Math.max(0, base * 0.45 - 65940000);
  }

  function marginalOf(base) {
    for (var i = 0; i < BRACKETS.length; i++) if (base <= BRACKETS[i][0]) return BRACKETS[i][1];
    return 0.45;
  }

  /* ================= 제도 상수 (2026 / 2027) ================= */
  var RULES = {
    2026: {
      year: 2026,
      transitSeparate: true,        // 대중교통 40% 별도 구분 (2026년 사용분까지)
      cultureLimit: 70000000,       // 문화체육 30% 구분은 총급여 7천만 이하만
      addWithTransit: true,         // 추가공제 대상: 전통시장 + 대중교통 (+문화체육, 7천만 이하)
      addLimitLow: 3000000,         // 총급여 7천만 이하
      addLimitHigh: 2000000,
      rentCap: 10000000,            // 월세 세액공제 대상 월세 한도
      youthRent17: false,           // 청년 17% 특례 없음
      marriageCredit: true,         // 혼인세액공제 50만 (2024~2026 혼인신고분)
      depIncomeAmount: 1000000,     // 부양가족 소득요건 (종합소득금액)
      depIncomeWage: 5000000        // 근로소득만 있을 때 총급여
    },
    2027: {
      year: 2027,
      transitSeparate: false,       // 2027.1.1 사용분부터 대중교통 40% 폐지
      cultureLimit: null,
      addWithTransit: false,        // 추가공제 대상: 전통시장 + 문화체육
      addLimitLow: 2000000,
      addLimitHigh: 1000000,
      rentCap: 14000000,
      youthRent17: true,
      marriageCredit: false,        // 혼인세액공제 적용기한 종료
      depIncomeAmount: 3000000,
      depIncomeWage: 7500000
    }
  };

  /* ================= 4대보험 근로자 부담 (귀속연도 요율) =================
     2026년 귀속: 국민연금 9.5%(근로자 4.75%), 장기요양 건보료의 13.14%, 고용보험(실업급여) 1.8%(근로자 0.9%)
     2027년 귀속: 국민연금 10%(근로자 5.0%), 장기요양 건보료의 13.90% — 노인장기요양보험법 시행령 제4조(대통령령 제37003호, 2026-12-29 공포·2027-01-01 시행)
                  고용보험(실업급여) 2.0%(근로자 1.0%) — 고용산재보험료징수법 시행령 제12조 제1항 제2호(대통령령 제37053호, 2026-12-31 공포·2027-01-01 시행)
     (건강보험 7.19%는 두 해 모두 동결) */
  var INS_RATE = {
    2026: { pension: 0.0475, health: 0.03595, ltc: 0.1314, emp: 0.009 },
    2027: { pension: 0.0500, health: 0.03595, ltc: 0.1390, emp: 0.010 }
  };
  function insurance(G, R) {
    var rate = INS_RATE[(R && R.year) || 2026] || INS_RATE[2026];
    var monthly = G / 12;
    var penBase = Math.min(Math.max(monthly, 410000), 6590000);   /* 기준소득월액 상·하한 */
    var pension = penBase * rate.pension * 12;
    var health = monthly * rate.health * 12;
    var ltc = health * rate.ltc;
    var emp = monthly * rate.emp * 12;
    return { pension: pension, health: health, ltc: ltc, emp: emp,
             healthTotal: health + ltc + emp };
  }

  /* ================= 근로소득공제 (소득세법 §47) ================= */
  function laborDeduction(G) {
    var d;
    if (G <= 5000000) d = G * 0.7;
    else if (G <= 15000000) d = 3500000 + (G - 5000000) * 0.4;
    else if (G <= 45000000) d = 7500000 + (G - 15000000) * 0.15;
    else if (G <= 100000000) d = 12000000 + (G - 45000000) * 0.05;
    else d = 14750000 + (G - 100000000) * 0.02;
    return Math.min(d, 20000000);
  }

  /* ================= 근로소득세액공제 (소득세법 §59) ================= */
  function wageTaxCredit(calcTax, G) {
    var c = calcTax <= 1300000 ? calcTax * 0.55 : 1300000 * 0.55 + (calcTax - 1300000) * 0.30;
    var cap;
    if (G <= 33000000) cap = 740000;
    else if (G <= 70000000) cap = Math.max(660000, 740000 - (G - 33000000) * 0.008);
    /* §59② 3호·4호: 초과액의 1/2을 뺀다(0.5%가 아님) — 7,032만 원에서 이미 50만 원, 1억 2,060만 원에서 20만 원 */
    else if (G <= 120000000) cap = Math.max(500000, 660000 - (G - 70000000) / 2);
    else cap = Math.max(200000, 500000 - (G - 120000000) / 2);
    return Math.max(0, Math.min(c, cap));
  }

  /* ================= 자녀세액공제 (소득세법 §59의2①) ================= */
  function childCredit(n) {
    if (n <= 0) return 0;
    /* 2025년 귀속부터 1명 25만 · 2명 55만 · 3명 이상 55만 + 2명 초과 1명당 40만 (대상 연령: 2026년 귀속 9세 이상) */
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + (n - 2) * 400000;
  }

  /* ================= 신용카드 등 소득공제 (조특법 §126의2) =================
     문턱(총급여 25%)은 공제율이 낮은 사용분부터 차감한다(§126의2②6호).
     사용액은 서로 겹치지 않는 칸(신용 / 체크·현금영수증 / 전통시장 / 대중교통 / 문화체육)으로 받는다. */
  function cardDeduction(G, s, R, children) {
    var credit = s.credit, debit = s.debit, market = s.market, transit = s.transit, culture = s.culture;
    var low = G <= 70000000;
    var notices = [];

    if (!R.transitSeparate && transit > 0) {
      credit += transit; transit = 0;
      notices.push('2027년 사용분부터 대중교통 40% 우대가 폐지되어 결제수단 공제율로 계산했습니다.');
    }
    if (R.cultureLimit !== null && G > R.cultureLimit && culture > 0) {
      credit += culture; culture = 0;
      notices.push('총급여 7,000만 원 초과는 도서·공연·영화·체육 30% 구분이 적용되지 않아 신용카드 15%로 계산했습니다.');
    }

    /* ② 신용카드등소득공제금액 = (제1~5호 합계) − 제6호(문턱) */
    var S = credit * 0.15 + debit * 0.30 + market * 0.40 + transit * 0.40 + culture * 0.30;
    var T = G * 0.25;
    var catLow = debit + culture;              /* 직불카드등 + 문화체육 */
    var D;
    if (T <= credit) D = T * 0.15;
    else if (T <= credit + catLow) D = credit * 0.15 + (T - credit) * 0.30;
    else D = credit * 0.15 + catLow * 0.30 + (T - credit - catLow) * 0.40;
    var base = Math.max(0, S - D);

    /* ⑩ 기본한도 (2025.12.23 개정 — 자녀등 있으면 정액 상향) */
    var baseLimit = low ? 3000000 : 2500000;
    if (children === 1) baseLimit = low ? 3500000 : 2750000;
    else if (children >= 2) baseLimit = low ? 4000000 : 3000000;

    /* ⑪ 추가공제: 기본한도 초과분과 ①전통시장·대중교통(2027년은 전통시장·문화체육) ②한도 중 작은 금액 */
    var addTarget = R.addWithTransit
      ? market * 0.40 + transit * 0.40 + (low && R.cultureLimit !== null ? culture * 0.30 : 0)
      : market * 0.40 + culture * 0.30;
    var addLimit = low ? R.addLimitLow : R.addLimitHigh;
    var over = Math.max(0, base - baseLimit);
    var add = Math.min(over, addTarget, addLimit);

    var total = s.credit + s.debit + s.market + s.transit + s.culture;
    return {
      total: total, credit: s.credit, debit: s.debit, market: s.market, transit: s.transit, culture: s.culture,
      rateSum: S, threshold: T, thresholdUsed: Math.min(T, total),
      remainToThreshold: Math.max(0, T - total),
      deduction: Math.min(base, baseLimit) + add,
      base: base, baseLimit: baseLimit, baseUsed: Math.min(base, baseLimit),
      baseRemain: Math.max(0, baseLimit - Math.min(base, baseLimit)),
      add: add, addLimit: addLimit, addTarget: addTarget,
      addRemain: Math.max(0, Math.min(addLimit, addTarget) - add),
      notices: notices
    };
  }

  /* ================= 의료비 세액공제 (소득세법 §59의4②·시행령 §118의5) ================= */
  function medicalCredit(G, m) {
    var T = G * 0.03;                                   /* 총급여 3% 문턱 */
    var glasses = Math.min(m.glasses || 0, 500000 * (m.glassesCount || 0));
    var postpartum = Math.min(m.postpartum || 0, 2000000 * (m.birthCount || 0));
    var general = (m.general || 0) + glasses + postpartum;
    var self = m.self || 0, premature = m.premature || 0, nanim = m.nanim || 0;

    /* 문턱은 공제율이 낮은 항목부터 차감: 일반 → 본인등 → 미숙아 → 난임 */
    var remain = T;
    var use = Math.min(general, remain); var gBase = general - use; remain -= use;
    var gCapped = Math.min(gBase, 7000000);             /* 일반 부양가족은 연 700만 한도 */
    use = Math.min(self, remain); var sBase = self - use; remain -= use;
    use = Math.min(premature, remain); var pBase = premature - use; remain -= use;
    use = Math.min(nanim, remain); var nBase = nanim - use; remain -= use;

    var credit = gCapped * 0.15 + sBase * 0.15 + pBase * 0.20 + nBase * 0.30;
    return {
      threshold: T, general: general, glasses: glasses, postpartum: postpartum,
      generalBase: gCapped, generalCapped: gBase > 7000000, selfBase: sBase,
      prematureBase: pBase, nanimBase: nBase, credit: credit,
      shortOfThreshold: Math.max(0, remain), totalSpent: general + self + premature + nanim
    };
  }

  /* ================= 연금계좌 세액공제 (소득세법 §59의3) =================
     국세 공제율 15%(총급여 5,500만 원 이하) / 12%(초과) — 지방소득세 10%는 결정세액에서 따로 계산(합계 16.5%/13.2%) */
  function pensionCredit(G, saving, irp) {
    var savingUse = Math.min(saving, 6000000);          /* 연금저축 단독 600만 */
    var irpRoom = Math.max(0, 9000000 - savingUse);     /* 합산 900만 */
    var irpUse = Math.min(irp, irpRoom);
    var base = savingUse + irpUse;
    var rate = G <= 55000000 ? 0.15 : 0.12;
    return { savingUse: savingUse, irpUse: irpUse, base: base, rate: rate,
             credit: base * rate, unused: Math.max(0, saving + irp - base) };
  }

  /* ================= 한 가지 가정으로 전체 계산 ================= */
  function computeOne(o, R, useStandard) {
    var G = o.salary;
    var ins = insurance(G, R);
    var labor = laborDeduction(G);
    var wageIncome = Math.max(0, G - labor);

    var dep = Math.max(0, o.dependents);
    var senior = Math.min(o.senior, dep);
    var disabled = Math.min(o.disabled, dep);   /* 70세 이상이면서 장애인인 부양가족은 두 추가공제를 모두 받는다 */
    var personal = 1500000 * (1 + dep) + 1000000 * senior + 2000000 * disabled;

    var card = cardDeduction(G, o.card, R, o.children);
    var chungyak = (o.chungyak > 0 && G <= 70000000) ? Math.min(o.chungyak, 3000000) * 0.40 : 0;

    var pensionDed = ins.pension;                                  /* 연금보험료공제 §47 */
    var healthDed = useStandard ? 0 : ins.healthTotal;             /* 특별소득공제 §52① */
    var incomeDed = personal + pensionDed + healthDed + card.deduction + chungyak;
    incomeDed = Math.min(incomeDed, wageIncome);

    var taxBase = Math.floor(Math.max(0, wageIncome - incomeDed) / 1000) * 1000;
    var calcTax = Math.round(taxOf(taxBase));

    /* --- 세액공제 --- */
    var creditWage = Math.round(wageTaxCredit(calcTax, G));
    var creditChild = childCredit(o.children);
    var pen = pensionCredit(G, o.pensionSaving, o.pensionIRP);
    var creditPension = Math.round(pen.credit);

    var rentUsed = 0, rentRate = 0, creditRent = 0;
    if (!useStandard && o.rentMonthly > 0 && G <= 80000000) {
      rentUsed = Math.min(o.rentMonthly * 12, R.rentCap);
      rentRate = (G <= 55000000 || (R.youthRent17 && o.youth)) ? 0.17 : 0.15;
      creditRent = Math.round(rentUsed * rentRate);
    }
    var med = useStandard
      ? { credit: 0, threshold: G * 0.03, general: 0, glasses: 0, postpartum: 0, generalBase: 0,
          selfBase: 0, prematureBase: 0, nanimBase: 0, shortOfThreshold: 0, totalSpent: 0 }
      : medicalCredit(G, o.med);
    var creditMed = Math.round(med.credit);

    var creditIns = useStandard ? 0 : Math.round(Math.min(o.insurancePaid, 1000000) * 0.12);
    var donBase = Math.min(o.donation, wageIncome * 0.30);   /* 일반기부금 한도는 근로소득금액의 30% (총급여가 아님) */
    var creditDon = 0;
    if (!useStandard && donBase > 0) {
      creditDon = Math.round(donBase <= 10000000
        ? donBase * 0.15
        : 10000000 * 0.15 + (donBase - 10000000) * 0.30);
    }
    var creditMarriage = (R.marriageCredit && o.married) ? 500000 : 0;
    var creditStandard = useStandard ? 130000 : 0;

    var creditSum = creditWage + creditChild + creditPension + creditRent + creditMed +
                    creditIns + creditDon + creditMarriage + creditStandard;
    var creditApplied = Math.min(creditSum, calcTax);      /* 세액공제는 산출세액까지만 */
    var finalTax = Math.max(0, calcTax - creditApplied);

    return {
      R: R, G: G, ins: ins, labor: labor, wageIncome: wageIncome,
      personal: personal, dep: dep, senior: senior, disabled: disabled,
      pensionDed: pensionDed, healthDed: healthDed, chungyak: chungyak,
      incomeDed: incomeDed, taxBase: taxBase, calcTax: calcTax,
      marginal: marginalOf(taxBase),
      card: card, med: med, pen: pen, rentUsed: rentUsed, rentRate: rentRate,
      creditWage: creditWage, creditChild: creditChild, creditPension: creditPension,
      creditRent: creditRent, creditMed: creditMed, creditIns: creditIns,
      creditDon: creditDon, creditMarriage: creditMarriage, creditStandard: creditStandard,
      creditSum: creditSum, creditApplied: creditApplied, creditLost: Math.max(0, creditSum - calcTax),
      finalTax: finalTax, useStandard: useStandard
    };
  }

  /* 기납부세액(원천징수) 추정 — 간이세액표가 반영하는 항목만 단순화 */
  function estimateWithholding(o, R) {
    var G = o.salary;
    var ins = insurance(G, R);
    var base = Math.floor(Math.max(0,
      G - laborDeduction(G) - 1500000 * (1 + Math.max(0, o.dependents)) -
      ins.pension - ins.healthTotal) / 1000) * 1000;
    var t = taxOf(base);
    var credit = wageTaxCredit(t, G) + 130000;
    return Math.max(0, Math.round(t - Math.min(t, credit)));
  }

  /* ================= 전체 계산 (표준세액공제 유불리 자동 선택) ================= */
  function compute(o) {
    var R = RULES[o.year] || RULES[2026];
    if (!o.paidManual) o.paid = estimateWithholding(o, R);
    var a = computeOne(o, R, false);          /* 특별소득·특별세액·월세 공제 적용 */
    var b = computeOne(o, R, true);           /* 모두 포기하고 표준세액공제 13만 */
    var std = b.finalTax < a.finalTax;
    var r = std ? b : a;
    r.standard = std;
    r.altFinalTax = std ? a.finalTax : b.finalTax;
    r.paid = o.paid;
    r.paidLocal = o.paid * 1.1;
    r.finalLocal = r.finalTax * 1.1;
    r.diff = r.paidLocal - r.finalLocal;
    r.refund = r.diff >= 0;
    r.paidManual = !!o.paidManual;
    return r;
  }

  /* ================= 입력 읽기 ================= */
  function readInputs() {
    var dep = Math.max(0, LC.val('inDep'));
    return {
      year: Number(LC.segVal('segYear', '2026')),
      salary: LC.val('inSalary'),
      dependents: dep,
      children: Math.min(LC.val('inChild'), dep + 1),
      senior: LC.val('inSenior'),
      disabled: LC.val('inDisabled'),
      married: LC.checked('chkMarried'),
      youth: LC.checked('chkYouth'),
      chungyak: LC.val('inChungyak'),
      card: {
        credit: LC.val('inCredit'),
        debit: LC.val('inDebit'),
        market: LC.val('inMarket'),
        transit: LC.val('inTransit'),
        culture: LC.val('inCulture')
      },
      pensionSaving: LC.val('inPensionSaving'),
      pensionIRP: LC.val('inIRP'),
      rentMonthly: LC.val('inRent'),
      med: {
        general: LC.val('inMedGeneral'),
        self: LC.val('inMedSelf'),
        nanim: LC.val('inMedNanim'),
        premature: LC.val('inMedPremature'),
        glasses: LC.val('inMedGlasses'),
        glassesCount: LC.val('inGlassesCount'),
        postpartum: LC.val('inPostpartum'),
        birthCount: LC.val('inBirthCount')
      },
      insurancePaid: LC.val('inInsurance'),
      donation: LC.val('inDonation'),
      paidManual: LC.segVal('segPaid', 'auto') === 'manual',
      paid: LC.val('inPaid')
    };
  }

  /* ================= 화면 ================= */
  var last = null;

  function row(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }
  function neg(n) { return n > 0 ? '−' + LC.won(n) : LC.won(0); }

  function render() {
    var o = readInputs();
    var body = document.getElementById('resultBody');
    if (o.salary <= 0) {
      body.innerHTML = '<div class="res-hero"><div class="lbl">총급여를 입력해 주세요</div>' +
        '<div class="big neutral">—</div><div class="sub">연간 총급여(세전)를 넣으면 예상 환급액이 바로 계산됩니다.</div></div>';
      last = null; LC.lastCopy = '';
      return;
    }

    var r = compute(o);
    last = r;
    var pos = r.diff >= 0;
    var absDiff = Math.abs(r.diff);
    var html = '';

    /* 결과 히어로 */
    html += '<div class="res-hero">' +
      '<div class="lbl">' + r.R.year + '년 귀속 예상 ' + (pos ? '환급액' : '추가 납부액') + '</div>' +
      '<div class="big ' + (pos ? 'pos' : 'neg') + '">' + (pos ? '+' : '−') + LC.won(absDiff) + '</div>' +
      '<div class="sub">결정세액 <b>' + LC.man(r.finalLocal) + '</b> · 기납부세액 <b>' + LC.man(r.paidLocal) + '</b> (지방소득세 포함)</div>' +
      '<div class="pill' + (pos ? '' : ' warn') + '">' +
        (pos ? (r.R.year + 1) + '년 2월 급여와 함께 돌려받는 금액' : (r.R.year + 1) + '년 2월 급여에서 더 빠지는 금액') + '</div>' +
      '</div>';

    /* 핵심 지표 */
    html += '<div class="stats">' +
      '<div class="stat accent"><div class="k">결정세액 (국세+지방)</div><div class="v">' + LC.man(r.finalLocal) + '</div></div>' +
      '<div class="stat"><div class="k">기납부세액' + (r.paidManual ? '' : ' (추정)') + '</div><div class="v">' + LC.man(r.paidLocal) + '</div></div>' +
      '<div class="stat"><div class="k">산출세액</div><div class="v">' + LC.man(r.calcTax) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">과세표준 · 한계세율</div><div class="v">' + LC.man(r.taxBase) +
        ' <small>' + LC.pct(r.marginal * 100, 0) + '</small></div></div>' +
      '</div>';

    /* 1단계: 소득공제 */
    html += '<div class="sec">① 근로소득금액과 소득공제</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('총급여 (비과세 제외)', LC.won(r.G));
    html += row('근로소득공제', neg(r.labor));
    html += row('근로소득금액', LC.won(r.wageIncome), 'sum');
    html += row('기본공제 (본인+부양가족 ' + r.dep + '명)', neg(r.personal));
    if (r.senior > 0) html += row('　└ 경로우대 추가공제 (70세 이상 ' + r.senior + '명)', '포함');
    if (r.disabled > 0) html += row('　└ 장애인 추가공제 (' + r.disabled + '명)', '포함');
    html += row('국민연금 보험료 (' + (r.R.year === 2027 ? '5.0%' : '4.75%') + ' 근로자 부담)', neg(r.pensionDed));
    if (!r.useStandard) html += row('건강·장기요양·고용보험료', neg(r.healthDed));
    html += row('신용카드 등 사용액', neg(r.card.deduction));
    if (r.chungyak > 0) html += row('주택청약종합저축 (300만의 40%)', neg(r.chungyak));
    html += row('소득공제 합계', LC.won(r.incomeDed), 'sum');
    html += row('과세표준', LC.won(r.taxBase), 'sum');
    html += row('산출세액 (기본세율 × 과세표준 − 누진공제)', LC.won(r.calcTax), 'sum');
    html += '</tbody></table></div>';

    /* 2단계: 카드 공제 상세 */
    html += '<div class="sec">② 신용카드 등 소득공제</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('사용액 합계', LC.won(r.card.total));
    html += row('공제 문턱 (총급여 25%)', LC.won(r.card.threshold));
    html += row('공제율 반영액 (15·30·40%)', LC.won(r.card.rateSum));
    html += row('문턱 차감액 (§126의2②6호)', neg(Math.max(0, r.card.rateSum - r.card.base)));
    html += row('기본한도', LC.won(r.card.baseLimit));
    html += row('기본한도 적용액', LC.won(r.card.baseUsed));
    if (r.card.addLimit > 0) html += row('추가공제 (전통시장·' + (r.R.addWithTransit ? '대중교통' : '문화체육') + ')', '+' + LC.won(r.card.add));
    html += row('최종 카드 소득공제', LC.won(r.card.deduction), 'sum');
    html += '</tbody></table></div>';
    if (r.card.notices.length) {
      html += '<div class="note warn">' + r.card.notices.join(' ') + '</div>';
    }

    /* 3단계: 세액공제 */
    html += '<div class="sec">③ 세액공제와 결정세액</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('산출세액', LC.won(r.calcTax));
    html += row('근로소득세액공제', neg(r.creditWage));
    if (r.creditChild > 0) html += row('자녀세액공제 (' + o.children + '명)', neg(r.creditChild));
    if (r.creditPension > 0) html += row('연금계좌 세액공제 (' + LC.man(r.pen.base) + ' × ' + LC.pct(r.pen.rate * 100, 1) + ')', neg(r.creditPension));
    if (r.creditRent > 0) html += row('월세 세액공제 (' + LC.man(r.rentUsed) + ' × ' + LC.pct(r.rentRate * 100, 0) + ')', neg(r.creditRent));
    if (r.creditMed > 0) html += row('의료비 세액공제', neg(r.creditMed));
    if (r.creditIns > 0) html += row('보장성보험료 세액공제', neg(r.creditIns));
    if (r.creditDon > 0) html += row('기부금 세액공제', neg(r.creditDon));
    if (r.creditMarriage > 0) html += row('혼인세액공제', neg(r.creditMarriage));
    if (r.creditStandard > 0) html += row('표준세액공제', neg(r.creditStandard));
    html += row('세액공제 합계', neg(r.creditSum));
    if (r.creditLost > 0) html += row('산출세액 초과로 사라진 공제', LC.won(r.creditLost));
    html += row('결정세액 (국세)', LC.won(r.finalTax), 'sum');
    html += row('지방소득세 (국세의 10%)', LC.won(r.finalTax * 0.1));
    html += row('기납부세액 (국세, 원천징수)', LC.won(r.paid));
    html += row('기납부 지방소득세', LC.won(r.paid * 0.1));
    html += row(pos ? '예상 환급액' : '예상 추가 납부액', (pos ? '+' : '−') + LC.won(absDiff), 'sum');
    html += '</tbody></table></div>';

    if (r.creditLost > 0) {
      html += '<div class="note bad"><h4>세액공제를 다 받지 못했습니다</h4>' +
        LC.man(r.creditLost) + '만큼은 산출세액을 넘어 사라졌습니다. 세액공제는 낼 세금이 있어야 효과가 있으므로, ' +
        '더 넣어도 이번 연도에는 돌아오지 않습니다. 남은 납입은 다음 해로 넘기는 편이 낫습니다(금융사 납입연도 전환).</div>';
    }

    /* 표준세액공제 비교 */
    if (r.standard) {
      html += '<div class="note warn"><h4>표준세액공제 13만 원이 더 유리합니다</h4>' +
        '입력한 특별소득공제(건강·고용보험료)·특별세액공제(의료비·보험료·기부금)·월세 세액공제를 모두 포기하고 ' +
        '표준세액공제 13만 원을 받는 쪽이 결정세액이 ' + LC.man(Math.abs(r.altFinalTax - r.finalTax) * 1.1) +
        ' 더 낮습니다. 두 방식은 함께 받을 수 없어 계산기가 유리한 쪽을 골랐습니다(소득세법 §59의4⑨).</div>';
    } else {
      html += '<div class="note good"><h4>항목별 공제가 표준세액공제보다 유리합니다</h4>' +
        '건강보험료·의료비·월세 같은 항목별 공제를 적용한 결정세액이 표준세액공제(13만 원)를 택한 경우보다 ' +
        LC.man(Math.abs(r.finalTax - r.altFinalTax) * 1.1) + ' 낮습니다. 별도 신청이 필요 없는 근로소득공제·국민연금·카드공제는 그대로 유지됩니다.</div>';
    }

    /* 의료비 문턱 안내 */
    if (r.med.totalSpent > 0) {
      if (r.med.shortOfThreshold > 0) {
        html += '<div class="note"><h4>의료비 3% 문턱에 못 미칩니다</h4>총급여의 3%(' + LC.man(r.med.threshold) +
          ')보다 ' + LC.man(r.med.shortOfThreshold) + ' 적게 썼습니다. 병원비가 문턱을 넘는 순간부터 15~30%가 세금에서 빠지니, ' +
          '연말까지 예정된 진료·약국비·안경 구입은 12/31 이전에 결제하세요.</div>';
      } else {
        html += '<div class="note good"><h4>의료비 문턱을 넘었습니다</h4>문턱 ' + LC.man(r.med.threshold) +
          ' 초과분에서 세액공제 ' + LC.man(r.med.credit) + '이 나옵니다(일반 부양가족은 연 700만 한도).</div>';
      }
    }

    /* 절세 체크리스트 */
    html += '<div class="sec">④ 더 돌려받는 체크리스트</div><ul class="advice-list">' + advice(o, r) + '</ul>';

    /* 복사 텍스트 */
    var copyText =
      '[생활계산기] ' + r.R.year + '년 귀속 연말정산 시뮬레이션\n' +
      '총급여 ' + LC.won(r.G) + ' / 부양가족 ' + r.dep + '명(자녀 ' + o.children + '명)\n' +
      '근로소득공제 ' + LC.won(r.labor) + ' → 근로소득금액 ' + LC.won(r.wageIncome) + '\n' +
      '소득공제 합계 ' + LC.won(r.incomeDed) + ' → 과세표준 ' + LC.won(r.taxBase) + '\n' +
      '산출세액 ' + LC.won(r.calcTax) + ' − 세액공제 ' + LC.won(r.creditApplied) + ' = 결정세액 ' + LC.won(r.finalTax) + '\n' +
      '카드 소득공제 ' + LC.won(r.card.deduction) + ' / 연금계좌 ' + LC.won(r.creditPension) +
      ' / 월세 ' + LC.won(r.creditRent) + ' / 의료비 ' + LC.won(r.creditMed) + '\n' +
      '기납부세액 ' + LC.won(r.paid) + (r.paidManual ? '' : ' (추정)') + '\n' +
      (pos ? '예상 환급액 ' : '예상 추가납부액 ') + LC.won(absDiff) + ' (지방소득세 포함)\n' +
      '※ 추정치입니다. 확정 금액은 홈택스 연말정산 미리보기·회사 정산으로 확인하세요.';

    body.innerHTML = html;
    LC.lastCopy = copyText;
  }

  function advice(o, r) {
    var out = [];
    var n = 0;
    function li(txt) { n++; out.push('<li><span class="n">' + n + '</span><div>' + txt + '</div></li>'); }

    /* 1. 카드 문턱 */
    if (r.card.total === 0) {
      li('카드·현금영수증 사용액을 넣으면 <b>총급여 25% 문턱</b>을 넘었는지, 한도가 얼마나 남았는지 알려 드립니다.');
    } else if (r.card.remainToThreshold > 0) {
      li('카드 사용액이 문턱(총급여 25% = <b>' + LC.man(r.card.threshold) + '</b>)보다 <b>' + LC.man(r.card.remainToThreshold) +
         '</b> 모자랍니다. 이 구간은 어떤 카드로 긁어도 공제가 0원이니, 혜택(포인트·할인)이 큰 카드로 채우세요. ' +
         '12월 31일 승인분까지 이번 연도로 잡힙니다.');
    } else if (r.card.baseRemain > 0) {
      var gain = marginalGain(o, r);
      li('공제 문턱은 넘겼고 기본한도가 <b>' + LC.man(r.card.baseRemain) + '</b> 남았습니다. 10만 원을 더 쓸 때 ' +
         '체크카드·현금영수증은 <b>' + LC.won(gain.debit) + '</b>, 신용카드는 <b>' + LC.won(gain.credit) + '</b> 환급이 늘어 ' +
         '<b>체크카드가 ' + LC.won(Math.max(0, gain.debit - gain.credit)) + ' 유리</b>합니다.');
    } else if (r.card.addRemain > 0) {
      li('기본한도는 찼고, 전통시장·' + (r.R.addWithTransit ? '대중교통' : '문화체육') + ' 추가공제 여지가 <b>' +
         LC.man(r.card.addRemain) + '</b> 남았습니다. 전통시장(40%)이 가장 효율이 높습니다.');
    } else {
      li('카드 소득공제 한도가 모두 찼습니다. 더 써도 공제는 늘지 않으니 남은 돈은 연금계좌(세액공제 13.2~16.5%)로 옮기는 편이 낫습니다.');
    }

    /* 2. 연금계좌 */
    var penRoom = 9000000 - r.pen.base;
    if (penRoom > 0 && r.creditLost === 0) {
      var add100 = Math.round(Math.min(1000000, penRoom) * r.pen.rate * 1.1);
      li('연금계좌(연금저축·IRP) 한도가 <b>' + LC.man(penRoom) + '</b> 남았습니다. 100만 원을 12월 31일 전에 넣으면 세금이 <b>' +
         LC.won(add100) + '</b> 줄어듭니다(공제율 ' + LC.pct(r.pen.rate * 110, 1) + ', 지방세 포함). 55세까지 묶이는 돈인 점만 확인하세요.');
    } else if (penRoom <= 0) {
      li('연금계좌 세액공제 한도(연금저축 600만 + IRP 300만)를 모두 채웠습니다.');
    }

    /* 3. 월세 */
    if (r.creditRent === 0) {
      if (r.G <= 80000000) {
        li('무주택 세대주라면 <b>월세 세액공제</b>를 빠뜨리지 마세요. 월세 연 ' + LC.man(9600000) + '이면 15~17%가 세금에서 직접 빠집니다(' + r.R.year + '년 귀속 한도 연 ' + LC.man(r.R.rentCap) + ').');
      }
    } else {
      li('월세 세액공제 <b>' + LC.won(r.creditRent) + '</b>을 받았습니다. 전입신고 주소가 계약서와 같아야 하고, 월세를 현금영수증으로 받았다면 카드 사용액에 중복으로 넣지 마세요.');
    }

    /* 4. 의료비 */
    if (r.med.totalSpent === 0) {
      li('병원비가 총급여 3%(' + LC.man(r.G * 0.03) + ')를 넘으면 의료비 세액공제가 시작됩니다. 본인·6세 이하·65세 이상·장애인 의료비는 <b>한도 없이</b> 15%, 난임시술비는 30%입니다.');
    }

    /* 5. 혼인 */
    if (r.R.marriageCredit && !o.married) {
      li('2026년 12월 31일까지 혼인신고를 하면 <b>혼인세액공제 50만 원</b>을 한 번 받습니다(조특법 §92). 부부가 각자 신고하면 각각 받을 수 있어 최대 100만 원입니다.');
    } else if (r.creditMarriage > 0) {
      li('혼인세액공제 50만 원을 반영했습니다. 혼인관계증명서를 회사에 제출해야 실제로 적용됩니다.');
    }

    /* 6. 기납부 */
    if (!r.paidManual) {
      li('기납부세액은 급여명세서 기준이 아니라 <b>간이세액표로 추정</b>한 값입니다. 1~12월 급여명세서의 소득세를 더해 직접 입력하면 환급액이 실제에 가까워집니다.');
    }

    return out.join('');
  }

  /* 10만 원을 더 쓸 때 환급 증가분 */
  function marginalGain(o, r) {
    var step = 100000;
    var i1 = JSON.parse(JSON.stringify(o)); i1.card.debit += step;
    var i2 = JSON.parse(JSON.stringify(o)); i2.card.credit += step;
    var b = r.diff;
    return {
      debit: Math.max(0, compute(i1).diff - b),
      credit: Math.max(0, compute(i2).diff - b)
    };
  }

  /* ================= 초기화 ================= */
  function initTabs() {
    var btns = document.querySelectorAll('#inpTab button[data-itab]');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.classList.toggle('on', x === b); });
        document.querySelectorAll('[data-ipane]').forEach(function (p) {
          p.hidden = p.dataset.ipane !== b.dataset.itab;
        });
      });
    });
  }

  /* 연도·기납부 방식에 따라 화면 일부를 바꾼다 */
  function syncMode() {
    var year = LC.segVal('segYear', '2026');
    var is2027 = year === '2027';
    var transitField = document.getElementById('fieldTransit');
    if (transitField) transitField.hidden = is2027;
    var youthWrap = document.getElementById('wrapYouth');
    if (youthWrap) youthWrap.hidden = !is2027;
    var marriedWrap = document.getElementById('wrapMarried');
    if (marriedWrap) marriedWrap.hidden = is2027;
    var paidManual = LC.segVal('segPaid', 'auto') === 'manual';
    var paidField = document.getElementById('fieldPaid');
    if (paidField) paidField.hidden = !paidManual;
    var badge = document.getElementById('modeNote');
    if (badge) {
      badge.textContent = is2027
        ? '2027년 개정 적용: 대중교통 40% 폐지 · 추가한도 200만/100만 · 월세 한도 1,400만 · 고용보험 1.0%'
        : '2026년 사용분 기준: 대중교통 40% 유지 · 추가한도 300만/200만 · 월세 한도 1,000만';
    }
  }

  /* ================= 결과 링크 공유 ================= */
  function shareUrl() {
    var q = new URLSearchParams();
    q.set('y', LC.segVal('segYear', '2026'));
    q.set('pm', LC.segVal('segPaid', 'auto'));
    document.querySelectorAll('#taxForm input, #taxForm select').forEach(function (el) {
      if (!el.id) return;
      if (el.type === 'checkbox') q.set(el.id, el.checked ? '1' : '0');
      else q.set(el.id, String(el.value).replace(/,/g, ''));
    });
    /* 주소창에는 쓰지 않는다: 입력값이 든 #해시가 주소에 남으면 이후 분석 태그·제보 폼이 읽는 URL에 그대로 실린다 */
    return location.origin + location.pathname.replace(/index\.html$/, '') + '#' + q.toString();
  }

  function applyQuery() {
    var q = LC.hashParams();
    if (!q.has('y') && !q.has('inSalary')) return false;
    if (q.has('y')) {
      var sy = document.getElementById('segYear');
      if (sy) sy.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === q.get('y')); });
    }
    if (q.has('pm')) {
      var sp = document.getElementById('segPaid');
      if (sp) sp.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === q.get('pm')); });
    }
    q.forEach(function (v, k) {
      if (k === 'y' || k === 'pm') return;
      var el = document.getElementById(k);
      if (!el) return;
      if (el.type === 'checkbox') { el.checked = (v === '1'); return; }
      if (el.tagName === 'SELECT') { el.value = v; return; }
      if (el.hasAttribute('data-money')) {
        var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
        el.value = isFinite(n) && n !== 0 ? LC.comma(n) : (String(v) === '0' ? '0' : '');
      } else {
        el.value = v;
      }
    });
    return true;
  }

  function setMoneyField(id, v) { var el = document.getElementById(id); if (el) el.value = LC.comma(v); }
  function setCheck(id, v) { var el = document.getElementById(id); if (el) el.checked = !!v; }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    initTabs();
    var hadQuery = applyQuery();
    LC.bindSeg('segYear', function () { syncMode(); render(); });
    LC.bindSeg('segPaid', function () { syncMode(); render(); });
    document.querySelectorAll('#taxForm input, #taxForm select').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    var sh = document.getElementById('btnShare');
    if (sh) sh.addEventListener('click', function () {
      if (window.gtag) { try { window.gtag('event', 'share_link', { source: 'year_end_tax' }); } catch (e) {} }
      LC.copy(shareUrl(), '결과 링크를');
    });
    var smp = document.getElementById('btnSample');
    if (smp) smp.addEventListener('click', function () {
      /* 예시: 총급여 5,500만 · 카드 1,500/800만 · 연금계좌 600만 · 월세 60만 · 의료비 150만 · 보장성보험 50만 */
      var sy = document.getElementById('segYear');
      if (sy) sy.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === '2026'); });
      var sp = document.getElementById('segPaid');
      if (sp) sp.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'auto'); });
      setMoneyField('inSalary', 55000000);
      LC.set('inDep', '1');
      LC.set('inChild', '0');
      LC.set('inSenior', '0');
      LC.set('inDisabled', '0');
      setCheck('chkMarried', false);
      setCheck('chkYouth', false);
      setMoneyField('inCredit', 15000000);
      setMoneyField('inDebit', 8000000);
      setMoneyField('inMarket', 500000);
      setMoneyField('inTransit', 600000);
      setMoneyField('inCulture', 0);
      setMoneyField('inPensionSaving', 3000000);
      setMoneyField('inIRP', 3000000);
      setMoneyField('inRent', 600000);
      setMoneyField('inChungyak', 0);
      setMoneyField('inMedGeneral', 1500000);
      setMoneyField('inMedSelf', 0);
      setMoneyField('inMedNanim', 0);
      setMoneyField('inMedPremature', 0);
      setMoneyField('inMedGlasses', 0);
      LC.set('inGlassesCount', '0');
      setMoneyField('inPostpartum', 0);
      LC.set('inBirthCount', '0');
      setMoneyField('inInsurance', 500000);
      setMoneyField('inDonation', 0);
      setMoneyField('inPaid', 0);
      syncMode();
      render();
      LC.toast('예시 조건을 채웠어요');
      if (window.gtag) { try { window.gtag('event', 'sample_fill', { source: 'year_end_tax' }); } catch (e) {} }
    });
    syncMode();
    render();
    if (hadQuery && window.gtag) { try { window.gtag('event', 'shared_link_open', { source: 'year_end_tax' }); } catch (e) {} }
  });
})();
