/* 부동산 취득세·중개보수(복비)·등기비용 계산기 (2026년 12월 기준) */
(function () {
  'use strict';
  var LC = window.LC;

  /* ---------------- 세율 테이블 ---------------- */
  /* 주택 유상취득 기본세율: 6억 이하 1%, 6억 초과~9억 이하 누진, 9억 초과 3% */
  function baseRate(p) {
    if (p <= 0) return 0;
    if (p <= 600000000) return 0.01;
    if (p <= 900000000) {
      /* 세율 = (취득가액 × 2/3억 − 3)% → 소수점 다섯째자리에서 반올림해 넷째자리까지 */
      var dec = ((p / 100000000) * 2 / 3 - 3) / 100;
      return Math.round(dec * 10000) / 10000;
    }
    return 0.03;
  }
  /* 지방교육세: 기본세율 구간은 취득세율의 1/10, 중과(8%·12%)는 0.4% 고정 */
  function eduRate(rate) { return rate >= 0.08 ? 0.004 : rate * 0.1; }
  /* 농어촌특별세: 전용 85㎡ 초과만. 기본 0.2%, 8% 중과 0.6%, 12% 중과 1.0% */
  function nongRate(rate, area) {
    if (!(area > 85)) return 0;
    if (rate >= 0.12) return 0.01;
    if (rate >= 0.08) return 0.006;
    return 0.002;
  }

  /* 국민주택채권 매입률(주택, 시가표준액 기준) — 주택도시기금법 시행령 별표 */
  var BOND = [
    { min: 0, max: 20000000, metro: 0, other: 0 },
    { min: 20000000, max: 50000000, metro: 0.013, other: 0.013 },
    { min: 50000000, max: 100000000, metro: 0.019, other: 0.014 },
    { min: 100000000, max: 160000000, metro: 0.021, other: 0.016 },
    { min: 160000000, max: 260000000, metro: 0.023, other: 0.018 },
    { min: 260000000, max: 600000000, metro: 0.026, other: 0.021 },
    { min: 600000000, max: Infinity, metro: 0.031, other: 0.026 }
  ];
  function bondRatio(std, metro) {
    for (var i = 0; i < BOND.length; i++) {
      if (std >= BOND[i].min && std < BOND[i].max) return metro ? BOND[i].metro : BOND[i].other;
    }
    return 0;
  }
  /* 1만 원 단위: 5천 원 이상 올림, 미만 버림. 최저 1만 원 */
  function bondRound(v) {
    if (v <= 0) return 0;
    var unit = 10000;
    var rounded = Math.floor(v / unit) * unit;
    if (v - rounded >= 5000) rounded += unit;
    return Math.max(unit, rounded);
  }

  /* 법무사 보수 기본보수(대한법무사협회 보수표, 부가세 별도) */
  function lawyerFee(p) {
    var f;
    if (p <= 50000000) f = 210000;
    else if (p <= 100000000) f = 210000 + (p - 50000000) * 0.001;
    else if (p <= 300000000) f = 260000 + (p - 100000000) * 0.0009;
    else if (p <= 500000000) f = 440000 + (p - 300000000) * 0.0008;
    else if (p <= 1000000000) f = 600000 + (p - 500000000) * 0.0007;
    else if (p <= 2000000000) f = 950000 + (p - 1000000000) * 0.0005;
    else f = 1450000 + (p - 2000000000) * 0.0004;
    return Math.round(f / 1000) * 1000;
  }

  /* 인지세: 주택 소유권 이전 증서는 1억 원 이하 비과세, 1억 초과~10억 이하 15만, 10억 초과 35만 */
  function stampTax(p, electronic) {
    if (electronic) return 0;
    if (p <= 100000000) return 0;
    if (p <= 1000000000) return 150000;
    return 350000;
  }

  /* 주택 매매 상한 중개보수(한쪽 기준) */
  var SALE_FEE = [
    { min: 0, max: 50000000, rate: 0.006, cap: 250000 },
    { min: 50000000, max: 200000000, rate: 0.005, cap: 800000 },
    { min: 200000000, max: 900000000, rate: 0.004, cap: 0 },
    { min: 900000000, max: 1200000000, rate: 0.005, cap: 0 },
    { min: 1200000000, max: 1500000000, rate: 0.006, cap: 0 },
    { min: 1500000000, max: Infinity, rate: 0.007, cap: 0 }
  ];
  var RENT_FEE = [
    { min: 0, max: 50000000, rate: 0.005, cap: 200000 },
    { min: 50000000, max: 100000000, rate: 0.004, cap: 300000 },
    { min: 100000000, max: 600000000, rate: 0.003, cap: 0 },
    { min: 600000000, max: 1200000000, rate: 0.004, cap: 0 },
    { min: 1200000000, max: 1500000000, rate: 0.005, cap: 0 },
    { min: 1500000000, max: Infinity, rate: 0.006, cap: 0 }
  ];
  function feeBracket(table, amount) {
    for (var i = 0; i < table.length; i++) {
      if (amount >= table[i].min && amount < table[i].max) return table[i];
    }
    return table[table.length - 1];
  }
  function saleFeeOne(amount) {
    var b = feeBracket(SALE_FEE, amount);
    var raw = amount * b.rate;
    return { rate: b.rate, cap: b.cap, raw: raw, fee: b.cap ? Math.min(raw, b.cap) : raw, capped: !!(b.cap && raw > b.cap) };
  }

  /* ---------------- 탭 A: 취득세 + 등기 ---------------- */
  function computeAcquire() {
    var price = Math.max(0, LC.val('aPrice'));
    var count = LC.str('aCount') || '1';
    var adj = LC.segVal('segRegion', 'nonadj') === 'adj';
    var temp2 = LC.checked('aTemp2');
    var area = LC.val('aArea');
    var first = LC.checked('aFirst');
    var firstKind = LC.str('aFirstKind') || 'gen';
    var stdRaw = LC.val('aStd');
    var metro = LC.segVal('segMetro', 'metro') === 'metro';
    var disc = LC.val('aDisc') / 100;
    var electronic = LC.str('aContract') === 'electronic';
    var regist = LC.str('aRegist') || 'paper';
    var lawyer = LC.checked('aLawyer');
    var withBroker = LC.checked('aBroker');

    var stdUsed = stdRaw > 0 ? stdRaw : Math.round(price * 0.7);

    /* 적용 세율 */
    var rate, rateBasis, multi = false;
    var firstValid = first && price > 0 && price <= 1200000000;
    if (firstValid) {
      rate = baseRate(price);
      rateBasis = '생애최초 감면 대상(1주택 기본세율)';
    } else if (count === '1' || (count === '2' && temp2)) {
      /* 일시적 2주택 특례는 취득 후 2주택일 때만(지방세법 제13조의2제1항제2호) — 3주택 이상·법인에는 적용하지 않는다 */
      rate = baseRate(price);
      rateBasis = (count === '2' && temp2) ? '일시적 2주택(1주택 기본세율)' : '1주택 기본세율';
    } else if (count === '2') {
      if (adj) { rate = 0.08; rateBasis = '조정대상지역 2주택 중과'; multi = true; }
      else { rate = baseRate(price); rateBasis = '비조정지역 2주택 기본세율'; }
    } else if (count === '3') {
      if (adj) { rate = 0.12; rateBasis = '조정대상지역 3주택 중과'; multi = true; }
      else { rate = 0.08; rateBasis = '비조정지역 3주택 중과'; multi = true; }
    } else {
      rate = 0.12; rateBasis = '4주택 이상·법인 중과'; multi = true;
    }

    var acqTaxRaw = Math.floor(price * rate);
    var acqTax = acqTaxRaw;
    var edu = Math.floor(price * eduRate(rate));
    var nong = Math.floor(price * nongRate(rate, area));

    /* 생애최초 감면 */
    var reliefLimit = 0, relief = 0, smallIneligible = false;
    if (firstValid) {
      reliefLimit = firstKind === 'gen' ? 2000000 : 3000000;
      /* 소형 비아파트 300만 원은 전용 60㎡ 이하 + 취득가액 3억(수도권 6억) 이하만 — 벗어나면 200만 원 한도 */
      if (firstKind === 'small' && (area > 60 || price > 600000000)) { reliefLimit = 2000000; smallIneligible = true; }
      relief = Math.min(acqTaxRaw, reliefLimit);
      acqTax = acqTaxRaw - relief;
    }

    /* 등기 부대비용 */
    var bondAmount = bondRound(stdUsed * bondRatio(stdUsed, metro));
    var bondCost = Math.round(bondAmount * disc);
    var stamp = stampTax(price, electronic);
    var regFee = regist === 'paper' ? 18000 : regist === 'std' ? 15000 : 10000;
    var lawyerBase = lawyer ? lawyerFee(price) : 0;
    var lawyerVat = Math.round(lawyerBase * 0.1);

    /* 중개보수(매수인 부담, 상한 + VAT) */
    var brokerOne = 0, brokerVat = 0, brokerInfo = null;
    if (withBroker && price > 0) {
      brokerInfo = saleFeeOne(price);
      brokerOne = Math.floor(brokerInfo.fee);
      brokerVat = Math.floor(brokerOne * 0.1);
    }

    var taxTotal = acqTax + edu + nong;
    var deedTotal = bondCost + stamp + regFee + lawyerBase + lawyerVat;
    var brokerTotal = brokerOne + brokerVat;
    var total = taxTotal + deedTotal + brokerTotal;

    return {
      price: price, stdUsed: stdUsed, count: count, adj: adj, temp2: temp2, area: area,
      first: first, firstValid: firstValid, firstKind: firstKind, reliefLimit: reliefLimit, relief: relief,
      smallIneligible: smallIneligible, temp2Ignored: temp2 && !firstValid && (count === '3' || count === '4'),
      rate: rate, rateBasis: rateBasis, multi: multi,
      acqTax: acqTax, acqTaxRaw: acqTaxRaw, edu: edu, nong: nong,
      eduR: eduRate(rate), nongR: nongRate(rate, area),
      bondRatio: bondRatio(stdUsed, metro), bondAmount: bondAmount, disc: disc, bondCost: bondCost,
      stamp: stamp, electronic: electronic, regFee: regFee, regist: regist,
      lawyer: lawyer, lawyerBase: lawyerBase, lawyerVat: lawyerVat,
      withBroker: withBroker, brokerInfo: brokerInfo, brokerOne: brokerOne, brokerVat: brokerVat,
      taxTotal: taxTotal, deedTotal: deedTotal, brokerTotal: brokerTotal, total: total,
      effective: price > 0 ? total / price : 0,
      taxEffective: price > 0 ? taxTotal / price : 0
    };
  }

  function shortMoney(v) {
    if (v >= 100000000) {
      var e = v / 100000000;
      return (Math.round(e * 10) / 10) + '억';
    }
    if (v === 50000000) return '5천만';
    return (v / 10000) + '만';
  }

  function row(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }

  function renderAcquire() {
    var r = computeAcquire();
    var el = document.getElementById('resultA');
    if (!el) return;
    if (r.price <= 0) {
      el.innerHTML = '<div class="res-hero"><div class="lbl">매매가(취득가액)를 입력해 주세요</div><div class="big neutral">—</div></div>';
      return;
    }
    var html = '';

    html += '<div class="res-hero">' +
      '<div class="lbl">집 살 때 드는 부대비용 합계</div>' +
      '<div class="big neutral">' + LC.won(r.total) + '</div>' +
      '<div class="sub">매매가 <b>' + LC.man(r.price) + '</b> + 부대비용 <b>' + LC.won(r.total) + '</b> = 총 <b>' + LC.man(r.price + r.total) + '</b></div>' +
      '<div class="pill' + (r.multi ? ' warn' : '') + '">취득세율 ' + LC.pct(r.rate * 100, 2) + ' · 실효 부담률 ' + LC.pct(r.effective * 100, 2) + '</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat accent"><div class="k">취득세' + (r.relief > 0 ? ' (감면 ' + LC.man(r.relief) + ' 반영)' : '') + '</div><div class="v">' + LC.won(r.acqTax) + '</div></div>' +
      '<div class="stat"><div class="k">지방교육세+농특세</div><div class="v">' + LC.won(r.edu + r.nong) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">등기·채권 비용</div><div class="v">' + LC.won(r.deedTotal) + '</div></div>' +
      '<div class="stat warn"><div class="k">중개보수 (상한+VAT)</div><div class="v">' + (r.withBroker ? LC.won(r.brokerTotal) : '—') + '</div></div>' +
      '</div>';

    /* 세금 표 */
    html += '<div class="sec">1. 취득 단계 세금</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('취득가액(매매가)', LC.won(r.price));
    html += row('적용 세율 (기준: ' + r.rateBasis + ')', LC.pct(r.rate * 100, 2));
    html += row('취득세 산출세액', LC.won(r.acqTaxRaw));
    if (r.relief > 0) html += row('생애최초 감면 (한도 ' + LC.man(r.reliefLimit) + ')', '−' + LC.won(r.relief));
    if (r.relief > 0) html += row('취득세 (감면 후)', LC.won(r.acqTax), 'sum');
    html += row('지방교육세 (' + LC.pct(r.eduR * 100, 3) + ')', LC.won(r.edu));
    html += row('농어촌특별세 (' + LC.pct(r.nongR * 100, 1) + (r.area > 85 ? ' · 전용 85㎡ 초과' : ' · 85㎡ 이하 면제') + ')', LC.won(r.nong));
    html += row('세금 소계', LC.won(r.taxTotal), 'sum');
    html += '</tbody></table></div>';

    /* 등기 표 */
    html += '<div class="sec">2. 등기 부대비용</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('시가표준액(공시가격) 기준', LC.won(r.stdUsed) + (LC.val('aStd') > 0 ? '' : ' (매매가 70%)'));
    html += row('국민주택채권 매입률 (' + (LC.segVal('segMetro', 'metro') === 'metro' ? '특별시·광역시' : '그 밖의 지역') + ')', LC.pct(r.bondRatio * 100, 1));
    html += row('채권 매입액 (1만 원 단위)', LC.won(r.bondAmount));
    html += row('즉시매도 할인비용 (' + LC.pct(r.disc * 100, 2) + ')', LC.won(r.bondCost));
    html += row('인지세 (' + (r.electronic ? '전자계약 면제' : '계약서 1통') + ')', LC.won(r.stamp));
    html += row('등기신청 수수료 (' + (r.regist === 'paper' ? '서면' : r.regist === 'std' ? '전자표준양식' : '전자신청') + ')', LC.won(r.regFee));
    html += row('법무사 보수' + (r.lawyer ? ' (기본보수)' : ' (셀프등기)'), r.lawyer ? LC.won(r.lawyerBase) : '0원');
    if (r.lawyer) html += row('법무사 보수 부가세 10%', LC.won(r.lawyerVat));
    html += row('등기 소계', LC.won(r.deedTotal), 'sum');
    html += '</tbody></table></div>';

    /* 중개 */
    if (r.withBroker && r.brokerInfo) {
      html += '<div class="sec">3. 중개보수 (매수인 부담분)</div><div class="tbl-wrap"><table class="tbl"><tbody>';
      html += row('상한요율 × 거래금액', LC.pct(r.brokerInfo.rate * 100, 1) + ' × ' + LC.man(r.price) + (r.brokerInfo.capped ? ' → 한도액 적용' : ''));
      html += row('상한 중개보수', LC.won(r.brokerOne));
      html += row('부가세 10%', LC.won(r.brokerVat));
      html += row('중개보수 합계', LC.won(r.brokerTotal), 'sum');
      html += '</tbody></table></div>';
    }

    /* 총합 */
    html += '<div class="sec">4. 총 부대비용</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('취득세 + 지방교육세 + 농특세', LC.won(r.taxTotal));
    html += row('채권 할인비용 + 인지세 + 등기수수료 + 법무사', LC.won(r.deedTotal));
    if (r.withBroker) html += row('중개보수 (상한 + VAT)', LC.won(r.brokerTotal));
    html += row('부대비용 합계', LC.won(r.total), 'sum');
    html += row('매매가 포함 총 투입액', LC.man(r.price + r.total), 'sum');
    html += '</tbody></table></div>';

    /* 판단 포인트 */
    var list = [];
    if (r.first && !r.firstValid) {
      list.push(['!', '생애최초 감면은 <b>취득당시가액 12억 원 이하</b> 주택만 대상입니다. 입력한 ' + LC.man(r.price) + '은(는) 대상이 아니어서 감면 없이 계산했습니다.']);
    }
    if (r.smallIneligible) {
      list.push(['!', '소형 비아파트 300만 원 한도는 <b>전용 60㎡ 이하 · 취득가액 3억 원(수도권 6억 원) 이하</b> 주택만 대상입니다. 입력한 조건이 이를 벗어나 <b>200만 원 한도</b>로 계산했습니다.']);
    }
    if (r.temp2Ignored) {
      list.push(['!', '일시적 2주택 특례는 <b>취득 후 2주택</b>인 경우에만 적용됩니다. 3주택 이상·법인으로 선택되어 있어 중과세율 그대로 계산했습니다.']);
    }
    if (r.relief > 0) {
      list.push([0, '<b>생애최초 감면 ' + LC.man(r.relief) + '</b>을 반영했습니다. 취득일부터 <b>3년 안에 매각·증여하거나 임대 등 다른 용도로 쓰면 감면액 전액이 추징</b>됩니다. 2026년 1월 1일 이후 취득분은 3개월 내 전입 의무가 폐지됐지만, "본인이 거주할 목적" 요건은 그대로입니다.']);
    }
    if (r.rate > 0.03) {
      list.push([0, '중과세율 ' + LC.pct(r.rate * 100, 2) + '이 적용돼 취득세만 <b>' + LC.won(r.acqTaxRaw) + '</b>입니다. 조정대상지역 2주택은 8%, 3주택 이상·법인은 12%입니다. 취득일 이후 <b>3년(양쪽 모두 조정대상지역이면 2년) 안에 종전 주택을 처분</b>하면 일시적 2주택으로 1~3%를 적용받을 수 있습니다.']);
    }
    if (r.area > 85) {
      list.push([0, '전용 ' + LC.comma(r.area, 2) + '㎡는 국민주택 규모(85㎡)를 넘어 <b>농어촌특별세 ' + LC.won(r.nong) + '</b>가 붙었습니다. 취득세율이 같아도 84㎡와 85㎡ 초과는 총액이 다릅니다.']);
    } else {
      list.push([0, '전용 85㎡ 이하라 <b>농어촌특별세가 면제</b>됩니다(수도권 외 읍·면은 100㎡ 기준).']);
    }
    list.push([0, '채권 할인율은 <b>매일 바뀝니다</b>. 지금 입력값 ' + LC.pct(r.disc * 100, 2) + '는 2026-12-16 기준 고시 수준이고, 등기일 실제 단가에 따라 ' + LC.won(r.bondCost) + '에서 수십만 원 차이가 날 수 있습니다.']);
    list.push([0, '취득세는 <b>취득일부터 60일 이내</b>(등기 시에는 등기 전)에 신고·납부해야 합니다. 무신고 가산세 20%, 납부지연 가산세 1일 0.022%가 붙습니다.']);
    var no = 0, notes = '';
    for (var li = 0; li < list.length; li++) {
      var mark = list[li][0] === '!' ? '!' : String(++no);
      notes += '<li><span class="n">' + mark + '</span><div>' + list[li][1] + '</div></li>';
    }
    html += '<div class="sec">판단 포인트</div><ul class="advice-list">' + notes + '</ul>';

    el.innerHTML = html;

    LC.copyA = '[생활계산기] 취득세·등기비용\n' +
      '매매가 ' + LC.man(r.price) + ' · ' + r.rateBasis + ' ' + LC.pct(r.rate * 100, 2) + '\n' +
      '취득세 ' + LC.won(r.acqTax) + (r.relief > 0 ? ' (감면 ' + LC.won(r.relief) + ')' : '') +
      ' · 지방교육세 ' + LC.won(r.edu) + ' · 농특세 ' + LC.won(r.nong) + '\n' +
      '채권 할인 ' + LC.won(r.bondCost) + ' · 인지세 ' + LC.won(r.stamp) + ' · 등기수수료 ' + LC.won(r.regFee) +
      ' · 법무사 ' + LC.won(r.lawyerBase + r.lawyerVat) + '\n' +
      (r.withBroker ? '중개보수 ' + LC.won(r.brokerTotal) + '\n' : '') +
      '부대비용 합계 ' + LC.won(r.total) + ' (매매가 대비 ' + LC.pct(r.effective * 100, 2) + ')\n※ 참고용 추정치';
  }

  /* ---------------- 탭 B: 중개보수 ---------------- */
  function computeBroker() {
    var type = LC.segVal('segBType', 'sale');
    var amount = Math.max(0, LC.val('bAmount'));
    var dep = Math.max(0, LC.val('bDep'));
    var rent = Math.max(0, LC.val('bRent'));

    var tradeAmount = amount, converted = false, depUsed = 0, rentUsed = 0;
    if (type === 'wolse') {
      depUsed = dep; rentUsed = rent;
      tradeAmount = dep + rent * 100;
      if (tradeAmount < 50000000) { tradeAmount = dep + rent * 70; converted = true; }
    }

    var out = {
      type: type, amount: amount, dep: dep, rent: rent, tradeAmount: tradeAmount,
      converted: converted, depUsed: depUsed, rentUsed: rentUsed
    };
    if (tradeAmount <= 0) return out;

    if (type === 'nonhouse') {
      out.rate = 0.009; out.cap = 0; out.raw = tradeAmount * 0.009;
      out.fee = out.raw; out.capped = false; out.negotiated = true; out.table = null;
    } else if (type === 'off_sale' || type === 'off_rent') {
      out.rate = type === 'off_sale' ? 0.005 : 0.004; out.cap = 0;
      out.raw = tradeAmount * out.rate; out.fee = out.raw; out.capped = false;
      out.negotiated = false; out.table = null;
    } else {
      var table = type === 'sale' ? SALE_FEE : RENT_FEE;
      var b = feeBracket(table, tradeAmount);
      out.rate = b.rate; out.cap = b.cap; out.raw = tradeAmount * b.rate;
      out.fee = b.cap ? Math.min(out.raw, b.cap) : out.raw;
      out.capped = !!(b.cap && out.raw > b.cap);
      out.negotiated = false; out.table = table;
      out.bracket = b;
    }
    out.vat = Math.floor(out.fee * 0.1);
    out.both = out.fee * 2;
    out.bothVat = (out.fee + out.vat) * 2;
    return out;
  }

  function renderBroker() {
    var r = computeBroker();
    var el = document.getElementById('resultB');
    if (!el) return;

    /* 월세 입력칸 표시 */
    var depWrap = document.getElementById('bDepWrap');
    var rentWrap = document.getElementById('bRentWrap');
    var amtWrap = document.getElementById('bAmountWrap');
    if (depWrap) depWrap.hidden = r.type !== 'wolse';
    if (rentWrap) rentWrap.hidden = r.type !== 'wolse';
    if (amtWrap) amtWrap.hidden = r.type === 'wolse';

    if (!(r.tradeAmount > 0)) {
      el.innerHTML = '<div class="res-hero"><div class="lbl">거래금액을 입력해 주세요</div><div class="big neutral">—</div></div>';
      return;
    }

    var label = r.type === 'sale' ? '매수인' : r.type === 'wolse' || r.type === 'jeonse' ? '임차인' : '의뢰인';
    var html = '';
    html += '<div class="res-hero">' +
      '<div class="lbl">' + label + ' 한쪽이 낼 수 있는 상한 중개보수</div>' +
      '<div class="big neutral">' + LC.won(r.fee) + '</div>' +
      '<div class="sub">거래금액 <b>' + LC.man(r.tradeAmount) + '</b> · 상한요율 <b>' + LC.pct(r.rate * 100, 1) + '</b>' + (r.capped ? ' (한도액 적용)' : '') + '</div>' +
      '<div class="pill">양쪽 합계 ' + LC.won(r.both) + '</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat accent"><div class="k">' + label + ' 부담 (VAT 별도)</div><div class="v">' + LC.won(r.fee) + '</div></div>' +
      '<div class="stat"><div class="k">부가세 10%</div><div class="v">' + LC.won(r.vat) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">양쪽 합계 (VAT 포함)</div><div class="v">' + LC.won(r.bothVat) + '</div></div>' +
      '<div class="stat warn"><div class="k">' + (r.cap ? '한도액' : '한도액') + '</div><div class="v">' + (r.cap ? LC.won(r.cap) : '없음') + '</div></div>' +
      '</div>';

    if (r.type === 'wolse') {
      html += '<div class="sec">거래금액 산정</div><div class="tbl-wrap"><table class="tbl"><tbody>';
      html += row('보증금', LC.won(r.depUsed));
      html += row('월세 × 100', LC.won(r.rentUsed * 100));
      html += row('거래금액', LC.won(r.tradeAmount), 'sum');
      if (r.converted) html += row('5천만 원 미만 → 월세 × 70 재산정', LC.won(r.tradeAmount), 'sum');
      html += '</tbody></table></div>';
      html += '<p class="tip">월세 계약은 보증금 + (월세 × 100)을 거래금액으로 봅니다. 그 합이 5천만 원 미만이면 월세 × 70으로 다시 계산합니다(공인중개사법 시행규칙 제20조 제5항).</p>';
    }

    if (r.negotiated) {
      html += '<div class="note warn"><h4>주택 외 중개대상물 — 법정 상한요율 0.9%</h4><p>상가·토지·임야와 요건을 갖추지 못한 오피스텔은 <b>거래금액의 0.9% 이내에서 협의</b>해 정합니다(공인중개사법 시행규칙 제20조 제4항 제2호). 0.9%는 상한일 뿐 자동 적용되는 요율이 아니고, 중개사무소가 게시한 요율표 안에서 정해집니다. 지금 금액 기준 0.9%는 ' + LC.won(r.fee) + '입니다.</p></div>';
    } else if (r.type === 'off_sale' || r.type === 'off_rent') {
      html += '<div class="note"><h4>주거용 오피스텔 — 별표 2 요율</h4><p>전용면적 85㎡ 이하면서 전용 부엌·수세식 화장실·목욕시설을 갖춘 주거용 오피스텔은 매매·교환 <b>0.5%</b>, 임대차 <b>0.4%</b>가 상한입니다. 요건을 못 갖추면 주택 외 중개대상물로 보아 0.9% 이내 협의가 됩니다.</p></div>';
    }

    /* 요율표 */
    if (r.table) {
      html += '<div class="sec">' + (r.type === 'sale' ? '주택 매매·교환' : '주택 임대차') + ' 상한요율표</div>';
      html += '<div class="tbl-wrap"><table class="tbl fee"><thead><tr><th>거래금액</th><th>상한요율 (한도액)</th><th>' + label + ' 상한</th></tr></thead><tbody>';
      for (var i = 0; i < r.table.length; i++) {
        var b = r.table[i];
        var rng = b.max === Infinity ? shortMoney(b.min) + ' 이상' : shortMoney(b.min) + '~' + shortMoney(b.max);
        if (b.min === 0) rng = shortMoney(b.max) + ' 미만';
        var isOn = r.bracket === b;
        var cls = isOn ? 'sum' : '';
        var feeCell = isOn ? LC.won(r.fee) : '—';
        var rateCell = LC.pct(b.rate * 100, 1) + (b.cap ? ' <small style="color:#8497ac;font-weight:600">한도 ' + shortMoney(b.cap) + '</small>' : '');
        html += '<tr class="' + cls + '"><td class="k">' + rng + '</td><td>' + rateCell + '</td><td>' + feeCell + '</td></tr>';
      }
      html += '</tbody></table></div>';
      html += '<p class="tip">표의 요율은 <b>한쪽(매도인·매수인, 임대인·임차인)이 각각 낼 수 있는 상한</b>입니다. 실제 금액은 이 범위 안에서 협의해 정하고, 세금계산서 발급 대상이면 부가세 10%가 별도입니다.</p>';
    }

    var notes = '';
    notes += '<li><span class="n">1</span><div>요율표는 <b>정가가 아니라 상한</b>입니다. 공인중개사법 시행규칙 제20조는 "상한요율 이내에서 의뢰인과 개업공인중개사가 서로 협의하여 결정한다"고 정합니다. 상한을 넘겨 받으면 지자체에 신고할 수 있습니다.</div></li>';
    notes += '<li><span class="n">2</span><div>중개보수는 <b>매도인·매수인(임대인·임차인)이 각각</b> 부담합니다. 이 계산기의 ' + label + ' 부담 ' + LC.won(r.fee) + '는 한쪽 몫이고, 거래 전체로는 ' + LC.won(r.both) + '입니다.</div></li>';
    notes += '<li><span class="n">3</span><div>부가세는 <b>별도</b>입니다. 개인 중개사가 일반과세자면 10%가 붙어 ' + label + ' 부담이 ' + LC.won(r.fee + r.vat) + '이 됩니다. 간이과세자·면세 사업자면 붙지 않으니 계약 전에 확인하세요.</div></li>';
    if (r.type === 'sale') {
      notes += '<li><span class="n">4</span><div>9억 원을 넘으면 요율이 다시 올라갑니다(9~12억 0.5%, 12~15억 0.6%, 15억 이상 0.7%). 10억 원 매매의 한쪽 상한은 500만 원입니다.</div></li>';
    }
    html += '<div class="sec">판단 포인트</div><ul class="advice-list">' + notes + '</ul>';

    el.innerHTML = html;

    LC.copyB = '[생활계산기] 중개보수(복비)\n' +
      '거래금액 ' + LC.man(r.tradeAmount) + ' · 상한요율 ' + LC.pct(r.rate * 100, 1) + '\n' +
      label + ' 상한 ' + LC.won(r.fee) + (r.capped ? ' (한도액 적용)' : '') + ' · 부가세 ' + LC.won(r.vat) + '\n' +
      '양쪽 합계 ' + LC.won(r.both) + ' · VAT 포함 ' + LC.won(r.bothVat) + '\n※ 상한요율 기준 참고값';
  }

  function renderAll() {
    renderAcquire();
    renderBroker();
  }

  /* ================= 결과 링크 공유 ================= */
  function shareUrl() {
    var q = new URLSearchParams();
    var tabBtn = document.querySelector('[data-tabs] button.on');
    q.set('tab', tabBtn ? tabBtn.dataset.tab : 'acq');
    q.set('segRegion', LC.segVal('segRegion', 'nonadj'));
    q.set('segMetro', LC.segVal('segMetro', 'metro'));
    q.set('segBType', LC.segVal('segBType', 'sale'));
    document.querySelectorAll('#formA input, #formA select, #formB input, #formB select').forEach(function (el) {
      if (!el.id) return;
      if (el.type === 'checkbox') q.set(el.id, el.checked ? '1' : '0');
      else q.set(el.id, String(el.value).replace(/,/g, ''));
    });
    LC.writeHash(q.toString());
    return location.origin + location.pathname.replace(/index\.html$/, '') + '#' + q.toString();
  }

  function applyQuery() {
    var q = LC.hashParams();
    if (!q.has('tab') && !q.has('aPrice') && !q.has('bAmount')) return false;
    ['segRegion', 'segMetro', 'segBType'].forEach(function (id) {
      if (!q.has(id)) return;
      var wrap = document.getElementById(id);
      if (!wrap) return;
      wrap.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === q.get(id)); });
    });
    q.forEach(function (v, k) {
      if (k === 'tab' || k === 'segRegion' || k === 'segMetro' || k === 'segBType') return;
      var el = document.getElementById(k);
      if (!el) return;
      if (el.type === 'checkbox') { el.checked = (v === '1'); return; }
      if (el.tagName === 'SELECT') { el.value = v; return; }
      var raw = String(v).replace(/,/g, '');
      if (el.hasAttribute('data-money')) {
        var n = Number(raw);
        if (raw.indexOf('.') >= 0) el.value = raw;
        else el.value = isFinite(n) && n !== 0 ? LC.comma(n) : (raw === '0' ? '0' : '');
      } else el.value = raw;
    });
    var tabName = q.get('tab');
    if (tabName === 'broker' || tabName === 'acq') {
      var tb = document.querySelector('[data-tabs] button[data-tab="' + tabName + '"]');
      if (tb) tb.click();
    }
    return true;
  }

  function setMoneyField(id, v) {
    var el = document.getElementById(id);
    if (!el) return;
    if (v === '' || v == null) { el.value = ''; return; }
    if (String(v).indexOf('.') >= 0) el.value = String(v);
    else el.value = LC.comma(v);
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    LC.bindTabs(function (name) { if (name === 'broker') renderBroker(); else renderAcquire(); });
    var hadQuery = applyQuery();
    LC.bindSeg('segRegion', renderAcquire);
    LC.bindSeg('segMetro', renderAcquire);
    LC.bindSeg('segBType', renderBroker);

    var formA = document.getElementById('formA');
    if (formA) {
      formA.querySelectorAll('input, select').forEach(function (el) {
        el.addEventListener('input', renderAcquire);
        el.addEventListener('change', renderAcquire);
      });
    }
    var formB = document.getElementById('formB');
    if (formB) {
      formB.querySelectorAll('input, select').forEach(function (el) {
        el.addEventListener('input', renderBroker);
        el.addEventListener('change', renderBroker);
      });
    }

    /* 매매가 바뀌면 비어 있는 시가표준액은 자동 추정 */
    var priceEl = document.getElementById('aPrice');
    if (priceEl) priceEl.addEventListener('input', renderAcquire);

    LC.bindCopy('btnCopyA', function () { return LC.copyA || ''; });
    LC.bindCopy('btnCopyB', function () { return LC.copyB || ''; });

    var shA = document.getElementById('btnShareA');
    if (shA) shA.addEventListener('click', function () {
      if (window.gtag) { try { window.gtag('event', 'share_link', { source: 'property_fee', tab: 'acq' }); } catch (e) {} }
      LC.copy(shareUrl(), '결과 링크를');
    });
    var shB = document.getElementById('btnShareB');
    if (shB) shB.addEventListener('click', function () {
      if (window.gtag) { try { window.gtag('event', 'share_link', { source: 'property_fee', tab: 'broker' }); } catch (e) {} }
      LC.copy(shareUrl(), '결과 링크를');
    });

    var smpA = document.getElementById('btnSampleA');
    if (smpA) smpA.addEventListener('click', function () {
      /* 예시: 6억 아파트 · 생애최초 · 84.9㎥ · 수도권 */
      LC.set('aPrice', LC.comma(600000000));
      var cnt = document.getElementById('aCount'); if (cnt) cnt.value = '1';
      var rg = document.getElementById('segRegion'); if (rg) rg.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'nonadj'); });
      var t2 = document.getElementById('aTemp2'); if (t2) t2.checked = false;
      setMoneyField('aArea', '84.9');
      var af = document.getElementById('aFirst'); if (af) af.checked = true;
      var afk = document.getElementById('aFirstKind'); if (afk) afk.value = 'gen';
      setMoneyField('aStd', '');
      var sm = document.getElementById('segMetro'); if (sm) sm.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'metro'); });
      setMoneyField('aDisc', '13.17');
      var ac = document.getElementById('aContract'); if (ac) ac.value = 'paper';
      var ar = document.getElementById('aRegist'); if (ar) ar.value = 'paper';
      var al = document.getElementById('aLawyer'); if (al) al.checked = true;
      var ab = document.getElementById('aBroker'); if (ab) ab.checked = true;
      renderAcquire();
      LC.toast('예시 조건을 채웠어요');
      if (window.gtag) { try { window.gtag('event', 'sample_fill', { source: 'property_fee', tab: 'acq' }); } catch (e) {} }
    });
    var smpB = document.getElementById('btnSampleB');
    if (smpB) smpB.addEventListener('click', function () {
      /* 예시: 6억 매매 상한 복비 */
      var bt = document.getElementById('segBType'); if (bt) bt.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('on', b.dataset.val === 'sale'); });
      setMoneyField('bAmount', 600000000);
      setMoneyField('bDep', 10000000);
      setMoneyField('bRent', 700000);
      renderBroker();
      LC.toast('예시 조건을 채웠어요');
      if (window.gtag) { try { window.gtag('event', 'sample_fill', { source: 'property_fee', tab: 'broker' }); } catch (e) {} }
    });

    renderAll();
    if (hadQuery && window.gtag) { try { window.gtag('event', 'shared_link_open', { source: 'property_fee' }); } catch (e) {} }
  });
})();
