/* 연말정산 환급 시뮬레이터 — 2026·2027년 귀속 계산 엔진 */
(function () {
  'use strict';
  var LC = window.LC;

  /* ================= 세법 상수 ================= */
  var TAX_BRACKETS = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];

  function bracket(base) {
    if (base <= 0) return { rate: 0.06, prog: 0, tax: 0, top: 0 };
    for (var i = 0; i < TAX_BRACKETS.length; i++) {
      if (base <= TAX_BRACKETS[i][0]) {
        return {
          rate: TAX_BRACKETS[i][1],
          prog: TAX_BRACKETS[i][2],
          tax: Math.max(0, base * TAX_BRACKETS[i][1] - TAX_BRACKETS[i][2]),
          top: TAX_BRACKETS[i][1]
        };
      }
    }
    return { rate: 0.45, prog: 65940000, tax: base * 0.45 - 65940000, top: 0.45 };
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

  /* 연도별 제도 상수 */
  function rules(year) {
    var r = {
      year: year,
      /* 4대보험 (근로자 부담) */
      pensionRate: year === 2027 ? 0.05 : 0.0475,
      healthRate: 0.03595,
      ltcRate: 0.1314,          /* 건강보험료 × 13.14% */
      pensionMin: 410000,
      pensionMax: 6590000,
      /* 신용카드 소득공제 */
      transitRate: year === 2027 ? null : 0.40,
      cultureIncomeLimit: year === 2027 ? null : 70000000,
      addLimitLow: year === 2027 ? 2000000 : 3000000,
      addLimitHigh: year === 2027 ? 1000000 : 2000000,
      /* 월세 세액공제 */
      rentCap: year === 2027 ? 14000000 : 10000000,
      /* 세액공제율 */
      pensionRate2: null
    };
    return r;
  }

  /* 국민연금·건강보험료(근로자 부담, 연간) 추정 */
  function insurance(G, R) {
    var m = G / 12;
    var penBase = Math.min(Math.max(m, R.pensionMin), R.pensionMax);
    var pension = penBase * R.pensionRate * 12;
    var healthM = Math.min(m * R.healthRate, 4591740);
    var health = healthM * 12;
    var ltc = health * R.ltcRate;
    return { pension: pension, health: health, ltc: ltc, healthTotal: health + ltc };
  }

  /* 신용카드 등 소득공제 */
  function cardDeduction(G, s, R, childCount) {
    var total = s.credit + s.debit + s.market + s.transit + s.culture;
    var threshold = G * 0.25;
    var rem = threshold;
    var credit = s.credit, debit = s.debit, market = s.market, transit = s.transit, culture = s.culture;

    var cultureApplies = (R.cultureIncomeLimit === null) || (G <= R.cultureIncomeLimit);
    if (!cultureApplies) { /* 2026년: 총급여 7천만 초과는 문화체육 30% 별도 계산 불가 → 신용카드분에 합산 */
      credit += culture; culture = 0;
    }
    if (R.transitRate === null) { /* 2027년: 대중교통 40% 폐지 → 결제수단 공제율로 흡수 */
      debit += transit; transit = 0;
    }

    function use(x) { var u = Math.min(rem, x); rem -= u; return u; }
    credit -= use(credit);
    debit -= use(debit);
    culture -= use(culture);
    market -= use(market);
    transit -= use(transit);

    var baseTotal = credit * 0.15 + debit * 0.30 + culture * 0.30 + market * 0.40 + transit * (R.transitRate || 0);
    var baseLimit = (G <= 70000000 ? 3000000 : 2500000);
    if (childCount >= 2) baseLimit += (G <= 70000000 ? 1000000 : 500000);
    else if (childCount === 1) baseLimit += (G <= 70000000 ? 500000 : 250000);

    var addLimit = (G <= 70000000 ? R.addLimitLow : R.addLimitHigh);
    var over = Math.max(0, baseTotal - baseLimit);
    var addEligible = market * 0.40 + (R.transitRate === null ? culture * 0.30 : transit * 0.40);
    var add = Math.min(over, addEligible, addLimit);

    return {
      total: total, threshold: threshold, used: Math.min(total, threshold),
      remainToThreshold: Math.max(0, threshold - total),
      baseTotal: baseTotal, baseLimit: baseLimit, add: add, addLimit: addLimit,
      addEligible: addEligible, addRemain: Math.max(0, addLimit - add),
      deduction: Math.min(baseTotal, baseLimit) + add,
      baseRemain: Math.max(0, baseLimit - Math.min(baseTotal, baseLimit)),
      detail: { credit: credit, debit: debit, culture: culture, market: market, transit: transit }
    };
  }

  /* ============ 전체 계산 ============ */
  function compute(o) {
    var R = rules(o.year);
    var G = o.salary;
    var dep = o.dependents;      /* 본인 제외 부양가족 */
    var child = o.children;
    var ins = insurance(G, R);
    var card = cardDeduction(G, o.card, R, child);

    var labor = laborDeduction(G);
    var wageIncome = Math.max(0, G - labor);

    var personal = (1 + dep) * 1500000;
    var pensionDed = Math.min(ins.pension, wageIncome);
    var healthDed = Math.min(ins.healthTotal, Math.max(0, wageIncome - personal - pensionDed));
    var incomeDed = personal + pensionDed + healthDed + card.deduction;
    incomeDed = Math.min(incomeDed, wageIncome);

    var taxBase = Math.floor(Math.max(0, wageIncome - incomeDed) / 1000) * 1000;
    var b = bracket(taxBase);
    var calcTax = Math.round(b.tax);

    /* 세액공제 */
    var creditWage = wageTaxCredit(calcTax, G);
    var creditChild = child >= 3 ? 300000 + (child - 2) * 300000 : (child === 2 ? 300000 : (child === 1 ? 150000 : 0));

    var pensionLimitSaving = 6000000;
    var pensionLimitTotal = 9000000;
    var savingUse = Math.min(o.pensionSaving, pensionLimitSaving);
    var totalUse = Math.min(o.pensionSaving + o.pensionIRP, pensionLimitTotal);
    var pensionRate = G <= 55000000 ? 0.165 : 0.132;
    var creditPension = Math.round(totalUse * pensionRate);
    var creditRent = 0;
    var rentUsed = 0;
    if (o.rentMonthly > 0 && G <= 80000000) {
      rentUsed = Math.min(o.rentMonthly * 12, R.rentCap);
      creditRent = Math.round(rentUsed * (G <= 55000000 ? 0.17 : 0.15));
    }
    var creditStandard = 130000;

    var creditSum = creditWage + creditChild + creditPension + creditRent + creditStandard;
    var creditApplied = Math.min(creditSum, calcTax);
    var finalTax = Math.max(0, calcTax - creditApplied);

    /* 기납부세액: 간이세액표 근사 (인적공제·연금·건강보험료만 반영) */
    var whBase = Math.floor(Math.max(0, G - labor - ins.pension - ins.healthTotal - personal) / 1000) * 1000;
    var whCalc = Math.round(bracket(whBase).tax);
    var whCredit = wageTaxCredit(whCalc, G);
    var paid = Math.max(0, whCalc - whCredit);

    var diff = (paid - finalTax) * 1.1; /* 지방소득세 10% 포함 */

    return {
      R: R, G: G, ins: ins, card: card, labor: labor, wageIncome: wageIncome,
      personal: personal, pensionDed: pensionDed, healthDed: healthDed,
      incomeDed: incomeDed, taxBase: taxBase, bracketRate: b.rate, calcTax: calcTax,
      creditWage: creditWage, creditChild: creditChild, creditPension: creditPension,
      creditRent: creditRent, creditStandard: creditStandard, creditSum: creditSum,
      creditApplied: creditApplied, finalTax: finalTax, paid: paid,
      diff: diff, refund: diff >= 0, rentUsed: rentUsed, rentCap: R.rentCap,
      pensionUseTotal: totalUse, pensionUseSaving: savingUse,
      marginalRate: b.top, child: child, dep: dep,
      paidLocal: paid * 1.1, finalLocal: finalTax * 1.1
    };
  }

  /* ============ 화면 ============ */
  function readInputs() {
    return {
      year: Number(LC.segVal('segYear', '2026')),
      salary: LC.val('inSalary'),
      dependents: LC.val('inDep'),
      children: LC.val('inChild'),
      card: {
        credit: LC.val('inCredit'),
        debit: LC.val('inDebit'),
        market: LC.val('inMarket'),
        transit: LC.val('inTransit'),
        culture: LC.val('inCulture')
      },
      rentMonthly: LC.val('inRent'),
      pensionSaving: LC.val('inPensionSaving'),
      pensionIRP: LC.val('inIRP')
    };
  }

  var last = null;

  function render() {
    var i = readInputs();
    if (i.salary <= 0) {
      document.getElementById('resultBody').innerHTML =
        '<div class="res-hero"><div class="lbl">총급여를 입력해 주세요</div><div class="big neutral">—</div>' +
        '<div class="sub">연간 총급여(세전)를 넣으면 예상 환급액이 바로 계산됩니다.</div></div>';
      last = null;
      LC.lastCopy = '';
      return;
    }
    var r = compute(i);
    last = r;
    var pos = r.diff >= 0;
    var sign = pos ? '+' : '−';
    var absDiff = Math.abs(r.diff);
    var html = '';

    html += '<div class="res-hero">' +
      '<div class="lbl">' + r.R.year + '년 귀속 예상 ' + (pos ? '환급액' : '추가 납부액') + '</div>' +
      '<div class="big ' + (pos ? 'pos' : 'neg') + '">' + sign + LC.won(absDiff) + '</div>' +
      '<div class="sub">원천징수(<b>' + LC.man(r.paidLocal) + '</b>) 대비 결정세액 <b>' + LC.man(r.finalLocal) + '</b> · 지방소득세 포함</div>' +
      '<div class="pill' + (pos ? '' : ' warn') + '">' + (pos ? '연말정산에서 돌려받는 금액' : '2월 급여에서 더 빠지는 금액') + '</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat"><div class="k">결정세액 (국세+지방)</div><div class="v">' + LC.man(r.finalLocal) + '</div></div>' +
      '<div class="stat accent"><div class="k">카드 등 소득공제</div><div class="v">' + LC.man(r.card.deduction) + '</div></div>' +
      '<div class="stat"><div class="k">과세표준</div><div class="v">' + LC.man(r.taxBase) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">적용 한계세율</div><div class="v">' + LC.pct(r.marginalRate * 100, 0) + '</div></div>' +
      '</div>';

    /* 소득공제 내역 */
    html += '<div class="sec">소득공제 계산</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('총급여', LC.won(r.G));
    html += row('근로소득공제', '−' + LC.won(r.labor));
    html += row('근로소득금액', LC.won(r.wageIncome), 'sum');
    html += row('기본공제 (본인+' + r.dep + '명)', '−' + LC.won(r.personal));
    html += row('국민연금 보험료', '−' + LC.won(r.pensionDed));
    html += row('건강·장기요양 보험료', '−' + LC.won(r.healthDed));
    html += row('신용카드 등', '−' + LC.won(r.card.deduction));
    html += row('과세표준', LC.won(r.taxBase), 'sum');
    html += '</tbody></table></div>';

    /* 카드공제 상세 */
    html += '<div class="sec">신용카드 등 소득공제</div>';
    html += '<div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('카드·현금영수증 사용액 합계', LC.won(r.card.total));
    html += row('공제 문턱 (총급여 25%)', LC.won(r.card.threshold));
    html += row('문턱 초과분', LC.won(Math.max(0, r.card.total - r.card.threshold)));
    html += row('산식 공제액', LC.won(r.card.baseTotal));
    html += row('기본한도', LC.won(r.card.baseLimit));
    html += row('추가공제 (전통시장·대중교통 등)', '+' + LC.won(r.card.add));
    html += row('최종 카드 소득공제', LC.won(r.card.deduction), 'sum');
    html += '</tbody></table></div>';

    /* 세액공제 */
    html += '<div class="sec">세액공제 · 결정세액</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('산출세액', LC.won(r.calcTax));
    html += row('근로소득세액공제', '−' + LC.won(r.creditWage));
    if (r.creditChild > 0) html += row('자녀세액공제 (' + r.child + '명)', '−' + LC.won(r.creditChild));
    if (r.creditPension > 0) html += row('연금계좌 세액공제', '−' + LC.won(r.creditPension));
    if (r.creditRent > 0) html += row('월세 세액공제', '−' + LC.won(r.creditRent));
    html += row('표준세액공제', '−' + LC.won(r.creditStandard));
    html += row('결정세액 (국세)', LC.won(r.finalTax), 'sum');
    html += row('기납부세액 (원천징수 추정)', LC.won(r.paid));
    html += row(pos ? '환급 예상액 (지방세 포함)' : '추가 납부 예상액 (지방세 포함)',
      (pos ? '+' : '−') + LC.won(absDiff), 'sum');
    html += '</tbody></table></div>';

    /* 카드 전략 안내 */
    var adv = '';
    var mGain = marginal(i, r);
    if (r.card.remainToThreshold > 0) {
      adv += '<li><span class="n">1</span><div>올해 카드 사용액이 공제 문턱(총급여 25% = <b>' + LC.man(r.card.threshold) +
        '</b>)보다 <b>' + LC.man(r.card.remainToThreshold) + '</b> 모자랍니다. 이 구간은 어떤 카드로 긁어도 공제가 0원이라 ' +
        '혜택(포인트·할인)이 큰 카드를 쓰는 게 낫습니다.</div></li>';
    } else {
      adv += '<li><span class="n">1</span><div>공제 문턱은 이미 넘겼습니다. 지금부터는 <b>결제수단</b>이 공제액을 바꿉니다.</div></li>';
    }
    if (r.card.baseRemain > 0) {
      adv += '<li><span class="n">2</span><div>기본한도가 <b>' + LC.man(r.card.baseRemain) + '</b> 남아 있습니다. 10만 원을 더 쓸 때 ' +
        '체크카드·현금영수증은 <b>' + LC.won(mGain.debit) + '</b>, 신용카드는 <b>' + LC.won(mGain.credit) + '</b> 환급이 늘어 ' +
        '<b>체크카드가 ' + LC.won(Math.max(0, mGain.debit - mGain.credit)) + ' 유리</b>합니다.</div></li>';
    } else if (r.card.addRemain > 0 && r.card.addEligible > r.card.add) {
      var addUsable = Math.min(r.card.addRemain, Math.max(0, r.card.addEligible - r.card.add));
      adv += '<li><span class="n">2</span><div>기본한도는 다 찾습니다. 전통시장·대중교통 사용분으로 더 받을 수 있는 추가공제 여지가 <b>' + LC.man(addUsable) +
        '</b> 남아 있습니다. 전통시장(40%)이 가장 유리합니다.</div></li>';
    } else {
      adv += '<li><span class="n">2</span><div>카드 소득공제 한도가 모두 찼습니다. 더 써도 공제는 늘지 않으니 연금저축·IRP(세액공제 13.2~16.5%)로 옮기는 편이 낫습니다.</div></li>';
    }
    if (r.creditPension === 0 && r.G <= 55000000) {
      adv += '<li><span class="n">3</span><div>연금저축에 <b>100만 원</b>을 넣으면 세액공제 <b>' + LC.won(165000) +
        '</b>이 바로 돌아옵니다(총급여 5,500만 원 이하 16.5%). 연 900만 원까지 가능합니다.</div></li>';
    }
    if (r.creditRent === 0 && r.G <= 80000000) {
      adv += '<li><span class="n">4</span><div>무주택 세대주라면 월세 세액공제(15~17%, 연 ' + LC.man(r.R.rentCap) +
        ' 한도)를 빠뜨리지 마세요. 카드 소득공제보다 환급 효과가 큽니다.</div></li>';
    }
    html += '<div class="sec">지금부터 뭐가 유리할까</div><ul class="advice-list">' + adv + '</ul>';

    /* 복사용 텍스트 */
    var copyText =
      '[생활계산기] ' + r.R.year + '년 귀속 연말정산 시뮬레이션\n' +
      '총급여: ' + LC.won(r.G) + ' / 부양가족 ' + r.dep + '명 / 자녀 ' + r.child + '명\n' +
      '카드·현금영수증: ' + LC.won(r.card.total) + ' (문턱 ' + LC.won(r.card.threshold) + ')\n' +
      '카드 소득공제: ' + LC.won(r.card.deduction) + ' / 과세표준: ' + LC.won(r.taxBase) + '\n' +
      '결정세액: ' + LC.won(r.finalLocal) + ' (국세 ' + LC.won(r.finalTax) + ')\n' +
      '기납부(원천징수 추정): ' + LC.won(r.paidLocal) + '\n' +
      (pos ? '예상 환급액: ' : '예상 추가납부: ') + LC.won(absDiff) + ' (지방소득세 포함)\n' +
      '※ 간이 계산입니다. 정확한 금액은 홈택스 연말정산 미리보기로 확인하세요.';

    document.getElementById('resultBody').innerHTML = html;
    LC.lastCopy = copyText;
  }

  function marginal(i, r) {
    var step = 100000;
    var base = r.diff;
    var i1 = JSON.parse(JSON.stringify(i)); i1.card.debit += step;
    var i2 = JSON.parse(JSON.stringify(i)); i2.card.credit += step;
    return {
      debit: Math.max(0, compute(i1).diff - base),
      credit: Math.max(0, compute(i2).diff - base)
    };
  }

  function row(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    LC.bindSeg('segYear', render);
    document.querySelectorAll('#taxForm input').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    render();
  });
})();
