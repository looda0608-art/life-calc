/* 전월세 전환·주담대 중도상환 손익 계산기 */
(function () {
  'use strict';
  var LC = window.LC;

  var LEGAL_RATE = 5.25;      /* 2026-11-26 기준금리 3.25% + 2%p */
  var BASE_RATE = 3.25;
  var FEE_WINDOW = 36;        /* 중도상환수수료 부과 가능 기간(개월) — 금융소비자보호법 제20조 */

  /* ---------------- 탭 A: 전세 vs 월세 ---------------- */
  function computeRent() {
    var jd = LC.val('aJeonseDep');
    var wd = LC.val('aWolseDep');
    var rent = LC.val('aWolseRent');
    var jMaint = LC.val('aJeonseMaint');
    var wMaint = LC.val('aWolseMaint');
    var loanRate = LC.val('aLoanRate') / 100;
    var loanRatio = LC.val('aLoanRatio') / 100;
    var opp = LC.val('aOppRate') / 100;

    var loan = jd * loanRatio;
    var jEquity = Math.max(0, jd - loan);
    var jInterest = loan * loanRate / 12;
    var jOppCost = jEquity * opp / 12;
    var jTotal = jInterest + jOppCost + jMaint;

    var wOppCost = wd * opp / 12;
    var wTotal = rent + wMaint + wOppCost;

    var gap = wd - jd;             /* 음수면 월세 쪽 보증금이 적음 */
    var depositDiff = jd - wd;     /* 전세 → 월세 전환 대상 금액 */
    var convRate = depositDiff > 0 ? (rent * 12 / depositDiff * 100) : 0;
    var legalRent = depositDiff > 0 ? depositDiff * LEGAL_RATE / 100 / 12 : 0;
    var convertedDeposit = wd + (rent * 12) / (LEGAL_RATE / 100);
    var breakevenRentForLoan = depositDiff > 0 ? depositDiff * loanRate / 12 : 0;
    var breakevenRentForOwn = depositDiff > 0 ? depositDiff * opp / 12 : 0;

    return {
      jd: jd, wd: wd, rent: rent, loan: loan, loanRate: loanRate * 100, loanRatio: loanRatio * 100,
      jEquity: jEquity, jInterest: jInterest, jOppCost: jOppCost, jTotal: jTotal, jMaint: jMaint,
      wOppCost: wOppCost, wTotal: wTotal, wMaint: wMaint,
      diff: wTotal - jTotal, yearly: (wTotal - jTotal) * 12, twoYear: (wTotal - jTotal) * 24,
      convRate: convRate, legalRate: LEGAL_RATE, baseRate: BASE_RATE,
      /* 전환율은 보증금을 낮추는 경우(전세 > 월세 보증금)에만 정의된다 */
      convertible: depositDiff > 0,
      legalRent: legalRent, overLegal: depositDiff > 0 && rent > legalRent,
      convertedDeposit: convertedDeposit,
      breakevenRentForLoan: breakevenRentForLoan, breakevenRentForOwn: breakevenRentForOwn,
      depositDiff: depositDiff
    };
  }

  function renderRent() {
    var r = computeRent();
    var el = document.getElementById('resultA');
    if (r.jd <= 0 && r.rent <= 0) {
      el.innerHTML = '<div class="res-hero"><div class="lbl">전세 보증금을 입력해 주세요</div><div class="big neutral">—</div></div>';
      return;
    }
    var cheaperIsJeonse = r.diff > 0;
    var absDiff = Math.abs(r.diff);
    var convTxt = r.convertible ? LC.pct(r.convRate, 2) : '산정 불가';
    var html = '';

    html += '<div class="res-hero">' +
      '<div class="lbl">월 주거비가 더 낮은 쪽</div>' +
      '<div class="big ' + (cheaperIsJeonse ? 'neutral' : 'pos') + '">' + (cheaperIsJeonse ? '전세' : '월세') + ' 유리</div>' +
      '<div class="sub">월 <b>' + LC.won(absDiff) + '</b> 차이 · 2년 누적 <b>' + LC.man(Math.abs(r.twoYear)) + '</b></div>' +
      '<div class="pill' + (r.overLegal ? ' bad' : '') + '">전환율 ' + convTxt + ' (법정 상한 ' + LC.pct(r.legalRate, 2) + ')</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat"><div class="k">전세 월 주거비</div><div class="v">' + LC.won(r.jTotal) + '</div></div>' +
      '<div class="stat"><div class="k">월세 월 주거비</div><div class="v">' + LC.won(r.wTotal) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">전세대출 이자</div><div class="v">' + LC.won(r.jInterest) + '<small>/월</small></div></div>' +
      '<div class="stat warn"><div class="k">보증금 기회비용</div><div class="v">' + LC.won(Math.max(r.jOppCost, r.wOppCost)) + '<small>/월</small></div></div>' +
      '</div>';

    /* 비교 바 */
    var maxV = Math.max(r.jTotal, r.wTotal, 1);
    html += '<div class="sec">월 주거비 비교</div>';
    html += '<div class="bar-row"><div class="bar-label"><span>전세 (이자+기회비용+관리비)</span><b>' + LC.won(r.jTotal) + '</b></div><div class="bar"><i style="width:' + (r.jTotal / maxV * 100) + '%"></i></div></div>';
    html += '<div class="bar-row"><div class="bar-label"><span>월세 (월세+관리비+기회비용)</span><b>' + LC.won(r.wTotal) + '</b></div><div class="bar alt"><i style="width:' + (r.wTotal / maxV * 100) + '%"></i></div></div>';

    html += '<div class="sec">구성 내역</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>항목</th><th>전세</th><th>월세</th></tr></thead><tbody>';
    html += '<tr><td class="k">보증금</td><td class="v">' + LC.man(r.jd) + '</td><td class="v">' + LC.man(r.wd) + '</td></tr>';
    html += '<tr><td class="k">대출금 (비율)</td><td class="v">' + LC.man(r.loan) + ' (' + LC.pct(r.loanRatio, 0) + ')</td><td class="v">—</td></tr>';
    html += '<tr><td class="k">대출 이자 / 월</td><td class="v">' + LC.won(r.jInterest) + '</td><td class="v">—</td></tr>';
    html += '<tr><td class="k">월 임대료</td><td class="v">—</td><td class="v">' + LC.won(r.rent) + '</td></tr>';
    html += '<tr><td class="k">관리비</td><td class="v">' + LC.won(r.jMaint) + '</td><td class="v">' + LC.won(r.wMaint) + '</td></tr>';
    html += '<tr><td class="k">자기자본 기회비용</td><td class="v">' + LC.won(r.jOppCost) + '</td><td class="v">' + LC.won(r.wOppCost) + '</td></tr>';
    html += '<tr class="sum"><td>월 합계</td><td>' + LC.won(r.jTotal) + '</td><td>' + LC.won(r.wTotal) + '</td></tr>';
    html += '</tbody></table></div>';

    html += '<div class="sec">전월세 전환율</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('전환 대상 보증금 (전세−월세보증금)', LC.man(r.depositDiff));
    html += row('내 전환율 = 월세×12 ÷ 차액', r.convertible ? convTxt + (r.overLegal ? ' ⚠ 상한 초과' : ' ✓ 상한 이내') : '산정 불가 (월세 보증금 ≥ 전세 보증금)');
    html += row('법정 상한 (기준금리 3.25% + 2%)', LC.pct(r.legalRate, 2));
    html += row('상한 기준 월세 (최대)', r.convertible ? LC.won(r.legalRent) : '—');
    html += row('상한 환산 보증금', LC.man(r.convertedDeposit));
    html += '</tbody></table></div>';

    var notes = '';
    if (!r.convertible) {
      notes += '<li><span class="n">1</span><div>월세 보증금이 전세 보증금보다 크거나 같아 <b>전환율을 계산할 수 없습니다</b>. 전환율은 보증금을 낮추고 그만큼 월세를 내는 경우에만 의미가 있습니다. 위의 월 주거비 비교는 그대로 유효합니다.</div></li>';
    } else if (r.overLegal) {
      notes += '<li><span class="n">!</span><div>전환율이 <b>법정 상한 5.25%를 넘습니다</b>. 이 상한은 <b>살고 있는 집의 보증금을 월세로 돌릴 때(계약기간 중·갱신 시)</b> 적용됩니다(주택임대차보호법 제7조의2). 그 경우 상한 초과분은 효력이 없고 이미 낸 초과분은 반환을 청구할 수 있습니다(같은 법 제10조·제10조의2). <b>새로 계약하는 매물끼리 비교할 때는 적용되지 않으므로</b> 시세보다 비싼 월세라는 참고 신호로만 보세요. 상한 기준 월세는 <b>' + LC.won(r.legalRent) + '</b>입니다.</div></li>';
    } else {
      notes += '<li><span class="n">1</span><div>전환율 <b>' + LC.pct(r.convRate, 2) + '</b>는 2026년 11월 26일 기준 법정 상한(5.25%) 이내입니다. 상한은 기준금리가 바뀌면 함께 움직이고, 살고 있는 집의 보증금을 월세로 돌릴 때 적용되는 기준입니다(새 계약은 참고용).</div></li>';
    }
    if (r.convertible) notes += '<li><span class="n">2</span><div>보증금을 <b>' + LC.man(r.depositDiff) + '</b> 낮추는 대신 월세를 받는 구조라면, 전세대출로 그 돈을 마련할 때 이자(' + LC.won(r.breakevenRentForLoan) + '/월)보다 <b>월세가 싸야</b> 이득입니다. 자기자본이면 기회비용 ' + LC.won(r.breakevenRentForOwn) + '/월이 기준입니다.</div></li>';
    notes += '<li><span class="n">' + (r.convertible ? 3 : 2) + '</span><div>전세대출 원리금 상환액은 무주택 세대주라면 <b>상환액의 40%를 연 400만 원 한도</b>로 소득공제받을 수 있습니다(주택임차차입금 원리금 상환액 공제, 국민주택규모 이하). 연말정산에서 확인하세요.</div></li>';
    html += '<div class="sec">판단 포인트</div><ul class="advice-list">' + notes + '</ul>';

    el.innerHTML = html;
    LC.copyA = '[생활계산기] 전세 vs 월세\n' +
      '전세 ' + LC.man(r.jd) + ' (대출 ' + LC.man(r.loan) + ' @' + LC.pct(r.loanRate, 1) + ') → 월 주거비 ' + LC.won(r.jTotal) + '\n' +
      '월세 ' + LC.man(r.wd) + ' / ' + LC.won(r.rent) + ' → 월 주거비 ' + LC.won(r.wTotal) + '\n' +
      '차이 ' + LC.won(absDiff) + ' (' + (cheaperIsJeonse ? '전세' : '월세') + ' 유리) · 2년 ' + LC.won(Math.abs(r.twoYear)) + '\n' +
      '전환율 ' + convTxt + ' (법정 상한 ' + LC.pct(r.legalRate, 2) + ')\n※ 기회비용·대출이자 포함 추정치';
  }

  /* ---------------- 탭 B: 중도상환 손익 ---------------- */
  /* 이자 절감은 '월 이자 절감 × 남은 개월'이 아니라, 상환방식별 실제 상환표
     (원리금균등·원금균등·체증식) 두 개 — 지금 갚는 경우와 갚지 않는 경우 — 의
     총이자 차이로 계산합니다. 원금이 매달 줄어 이자 절감도 함께 줄기 때문에
     단순 곱셈은 실제보다 크게 나옵니다. */

  var METHOD_LABEL = {
    equal: '원리금균등',
    principal: '원금균등',
    graduated: '체증식'
  };

  function annuity(p, rate, n) {
    if (n <= 0) return p;
    var m = rate / 12;
    if (m === 0) return p / n;
    return p * m / (1 - Math.pow(1 + m, -n));
  }

  /* 한 개의 상환표를 만들어 총이자·월별 이자·월말 잔액을 돌려줍니다. */
  function buildSchedule(bal, rate, n, method, growth) {
    n = Math.max(1, Math.round(n));
    var m = rate / 12;
    var i, pr, t, b = bal, total = 0;
    var series = [], balances = [];
    var pay1 = 0;

    if (bal <= 0) {
      for (t = 0; t < n; t++) { series.push(0); balances.push(0); }
      return { pay1: 0, payLast: 0, interest: 0, series: series, balances: balances };
    }

    if (method === 'principal') {
      pr = bal / n;
      pay1 = pr + bal * m;
      for (t = 0; t < n; t++) {
        i = b * m;
        var p = Math.min(pr, b);
        b -= p;
        if (b < 0.0000001) b = 0;
        total += i; series.push(i); balances.push(b);
      }
      return { pay1: pay1, payLast: pr + pr * m, interest: total, series: series, balances: balances };
    }

    if (method === 'graduated') {
      var run = function (p1) {
        var bb = bal, tot = 0, ser = [], bal2 = [];
        for (var k = 0; k < n; k++) {
          var pay = p1 * Math.pow(1 + growth, Math.floor(k / 12));
          var ii = bb * m;
          var pp = pay - ii;
          if (pp > bb) pp = bb;
          bb -= pp;
          if (bb < 0.0000001) bb = 0;
          tot += ii; ser.push(ii); bal2.push(bb);
          if (bb === 0) {
            for (k = k + 1; k < n; k++) { ser.push(0); bal2.push(0); }
            break;
          }
        }
        return { end: bb, total: tot, series: ser, balances: bal2 };
      };
      var lo = 0, hi = bal, mid, r0;
      for (var it = 0; it < 80; it++) {
        mid = (lo + hi) / 2;
        r0 = run(mid);
        if (r0.end > 0) lo = mid; else hi = mid;
      }
      r0 = run(hi);
      return {
        pay1: hi,
        payLast: hi * Math.pow(1 + growth, Math.floor((n - 1) / 12)),
        interest: r0.total, series: r0.series, balances: r0.balances
      };
    }

    /* 원리금균등 */
    pay1 = annuity(bal, rate, n);
    for (t = 0; t < n; t++) {
      i = b * m;
      pr = pay1 - i;
      if (pr > b) pr = b;
      b -= pr;
      if (b < 0.0000001) b = 0;
      total += i; series.push(i); balances.push(b);
    }
    return { pay1: pay1, payLast: pay1, interest: total, series: series, balances: balances };
  }

  function computePrepay() {
    var bal = LC.val('bBalance');
    var rate = LC.val('bRate') / 100;
    var remain = Math.max(1, Math.round(LC.val('bRemain')));
    var amount = Math.min(LC.val('bAmount'), bal);
    var feeRate = LC.val('bFeeRate') / 100;
    var totalTerm = LC.val('bTotal');
    var elapsed = LC.val('bElapsed');
    var opp = LC.val('bOppRate') / 100;
    var method = LC.str('bMethod') || 'equal';
    if (!METHOD_LABEL[method]) method = 'equal';
    var growth = LC.val('bGrowth') / 100;
    if (!(growth >= 0) || growth > 0.2) growth = 0.03;

    /* 중도상환수수료는 대출 실행 후 3년 이내에 갚을 때만 부과할 수 있다(금융소비자보호법 제20조 제1항 제4호 나목).
       공시 산식(상환금액 × 요율 × 잔여기간 ÷ 대출기간)의 대출기간도 3년을 넘으면 3년으로 본다. */
    var feeTerm = totalTerm > 0 ? Math.min(totalTerm, FEE_WINDOW) : FEE_WINDOW;
    var feeRatio = Math.max(0, Math.min(1, (feeTerm - elapsed) / feeTerm));
    var fee = amount * feeRate * feeRatio;

    var before = buildSchedule(bal, rate, remain, method, growth);
    var after = buildSchedule(bal - amount, rate, remain, method, growth);

    /* 실제 상환표 기준 이자 절감 = 갚지 않을 때 총이자 − 갚을 때 총이자 */
    var totalSave = Math.max(0, before.interest - after.interest);
    /* 기회비용: 갚은 돈이 묶이는 시간만큼, 매달 줄어드는 원금 차이에 수익률을 곱해 합산.
       (이자 절감과 같은 잔액 차이 시계열을 쓰므로 두 값이 같은 기준입니다) */
    var totalOpp = rate > 0 ? totalSave * (opp / rate) : 0;
    var netGain = totalSave - totalOpp - fee;

    /* 첫 달 기준 월 이자 절감·월 기회비용 */
    var monthlySave = amount * rate / 12;
    var monthlyOpp = amount * opp / 12;
    var monthlyNet = monthlySave - monthlyOpp;

    /* 손익분기: 수수료를 누적 순이득으로 회수하는 개월 수 (잔액 차이가 줄어드니 매달 순이득도 줄어듦) */
    var cum = 0, breakeven = null, t, gapStart;
    for (t = 0; t < remain; t++) {
      /* 그달 이자는 월초 잔액에 붙는다 → 월초 잔액 차이(첫 달은 상환액 전액)로 누적해야 총 순이득과 맞는다 */
      gapStart = t === 0 ? amount : (before.balances[t - 1] - after.balances[t - 1]);
      cum += gapStart * (rate - opp) / 12;
      if (breakeven === null && cum >= fee) breakeven = t + 1;
    }
    if (breakeven === null && fee <= 0) breakeven = amount > 0 ? 1 : null;

    return {
      bal: bal, rate: rate * 100, remain: remain, amount: amount, feeRate: feeRate * 100,
      feeRatio: feeRatio * 100, feeTerm: feeTerm, feeExempt: elapsed >= feeTerm,
      fee: fee, monthlySave: monthlySave, monthlyOpp: monthlyOpp,
      monthlyNet: monthlyNet, totalSave: totalSave, totalOpp: totalOpp, netGain: netGain,
      simpleSave: monthlySave * remain,
      breakeven: breakeven, method: method, methodLabel: METHOD_LABEL[method],
      growth: growth * 100,
      payBefore: before.pay1, payAfter: after.pay1,
      interestBefore: before.interest, interestAfter: after.interest,
      afterBal: bal - amount,
      profit: netGain > 0
    };
  }

  function renderPrepay() {
    var r = computePrepay();
    var el = document.getElementById('resultB');
    if (r.bal <= 0) {
      el.innerHTML = '<div class="res-hero"><div class="lbl">대출 잔액을 입력해 주세요</div><div class="big neutral">—</div></div>';
      return;
    }
    var html = '';
    var be = r.breakeven ? LC.comma(r.breakeven) + '개월' : '회수 불가';
    var beTxt = r.fee > 0 ? '손익분기 ' + be : '수수료 0원';
    var growthTxt = r.method === 'graduated' ? ' · 체증 ' + LC.pct(r.growth, 1) + '/년' : '';

    html += '<div class="res-hero">' +
      '<div class="lbl">' + LC.man(r.amount) + ' 중도상환 시 순이익</div>' +
      '<div class="big ' + (r.profit ? 'pos' : 'neg') + '">' + (r.profit ? '+' : '−') + LC.won(Math.abs(r.netGain)) + '</div>' +
      '<div class="sub">이자 절감 <b>' + LC.man(r.totalSave) + '</b> − 기회비용 <b>' + LC.man(r.totalOpp) + '</b> − 수수료 <b>' + LC.won(r.fee) + '</b></div>' +
      '<div class="pill' + (r.profit ? '' : ' bad') + '">' + beTxt + ' (남은 기간 ' + LC.comma(r.remain) + '개월 · ' + r.methodLabel + growthTxt + ')</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat"><div class="k">중도상환수수료</div><div class="v">' + LC.won(r.fee) + '</div></div>' +
      '<div class="stat accent"><div class="k">월 이자 절감 (첫 달)</div><div class="v">' + LC.won(r.monthlySave) + '</div></div>' +
      '<div class="stat warn"><div class="k">월 기회비용 (첫 달)</div><div class="v">' + LC.won(r.monthlyOpp) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">월 납입액 (상환 전 → 후)</div><div class="v">' + LC.man(r.payBefore) + ' → ' + LC.man(r.payAfter) + '</div></div>' +
      '</div>';

    html += '<div class="sec">계산 내역</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('대출 잔액', LC.won(r.bal));
    html += row('금리 (연)', LC.pct(r.rate, 2));
    html += row('남은 기간', LC.comma(r.remain) + '개월');
    html += row('상환 방식', r.methodLabel + (r.method === 'graduated' ? ' (연 ' + LC.pct(r.growth, 1) + ' 체증)' : '') + ' · 만기 유지');
    html += row('중도상환 금액', LC.won(r.amount));
    html += row('수수료율 (부과기간 ' + LC.comma(r.feeTerm) + '개월 중 잔여 ' + LC.pct(r.feeRatio, 1) + ')', LC.pct(r.feeRate, 2) + ' → ' + LC.won(r.fee));
    html += row('이자 절감 합계 (' + LC.comma(r.remain) + '개월 실제 상환표)', LC.won(r.totalSave));
    html += row('기회비용 (갚은 돈이 묶인 기간 반영)', '−' + LC.won(r.totalOpp));
    html += row('수수료', '−' + LC.won(r.fee));
    html += row('순이익', (r.profit ? '+' : '−') + LC.won(Math.abs(r.netGain)), 'sum');
    html += '</tbody></table></div>';

    html += '<div class="sec">상환 전 / 후 비교</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>항목</th><th>상환 전</th><th>상환 후</th></tr></thead><tbody>';
    html += '<tr><td class="k">남은 원금</td><td class="v">' + LC.man(r.bal) + '</td><td class="v">' + LC.man(r.afterBal) + '</td></tr>';
    html += '<tr><td class="k">월 납입액 (첫 달)</td><td class="v">' + LC.won(r.payBefore) + '</td><td class="v">' + LC.won(r.payAfter) + '</td></tr>';
    html += '<tr><td class="k">총 이자 (' + LC.comma(r.remain) + '개월)</td><td class="v">' + LC.man(r.interestBefore) + '</td><td class="v">' + LC.man(r.interestAfter) + '</td></tr>';
    html += '<tr class="sum"><td>총 이자 차이 = 이자 절감</td><td colspan="2">' + LC.won(r.totalSave) + '</td></tr>';
    html += '</tbody></table></div>';

    var notes = '';
    if (r.fee > 0) {
      notes += '<li><span class="n">1</span><div>수수료 <b>' + LC.won(r.fee) + '</b>은 ' + (r.breakeven ? '약 <b>' + be + '</b>이면 회수됩니다. 남은 기간 ' + LC.comma(r.remain) + '개월 안에 회수되면 상환이 유리합니다.' : '남은 기간 안에 회수되지 않습니다(누적 순이득이 수수료에 못 미침).') + '</div></li>';
    } else {
      notes += '<li><span class="n">1</span><div>중도상환수수료가 <b>0원</b>입니다.' + (r.feeExempt ? ' 대출 실행 후 3년(수수료 부과기간)이 지나면 수수료를 받을 수 없습니다(금융소비자보호법 제20조 제1항 제4호 나목).' : '') + ' 회수할 수수료가 없으므로 대출금리와 굴릴 수익률만 비교하면 됩니다.</div></li>';
    }
    var closeEnough = Math.abs(r.simpleSave - r.totalSave) <= Math.max(1000, r.totalSave * 0.005);
    notes += '<li><span class="n">2</span><div>' + (closeEnough
      ? '이 조건에서는 <b>월 이자 절감 × 남은 개월</b>(' + LC.man(r.simpleSave) + ')과 실제 상환표의 총이자 차이(' + LC.man(r.totalSave) + ')가 거의 같습니다. 이 계산기는 ' + r.methodLabel + ' 기준 실제 상환표 두 개의 총이자 차이를 씁니다.'
      : '이자 절감은 <b>월 이자 절감 × 남은 개월</b>로 계산하면 안 됩니다. 그렇게 하면 ' + LC.man(r.simpleSave) + '이지만, 원금이 매달 줄어 실제 이자 절감은 <b>' + LC.man(r.totalSave) + '</b>입니다(' + r.methodLabel + ' 기준). 이 계산기는 실제 상환표 두 개의 총이자 차이를 씁니다.') + '</div></li>';
    notes += '<li><span class="n">3</span><div>대출금리 ' + LC.pct(r.rate, 2) + ' > 예금·투자 수익률 ' + LC.pct(r.monthlyOpp ? (r.monthlyOpp * 12 / r.amount * 100) : 0, 2) + '이면 갚는 쪽이 유리합니다. 반대라면 갚지 말고 그 돈을 굴리는 편이 낫습니다.</div></li>';
    notes += '<li><span class="n">4</span><div>중도상환수수료는 <b>대출 실행 후 3년 이내</b>에 갚을 때만 붙고, 그 3년 중 남은 기간에 비례합니다. 요율은 대출 시점과 은행마다 다르니(2025년 1월 13일 이후 신규 대출은 인하) 실제 수수료는 은행 앱의 ' + '"중도상환 예상수수료" 조회로 확인하세요.</div></li>';
    if (r.remain <= 12) notes += '<li><span class="n">5</span><div>남은 기간이 1년 이하라면 절감되는 이자가 수수료를 겨우 넘는 수준일 수 있습니다. 만기까지 그대로 두는 편이 단순할 수 있습니다.</div></li>';
    html += '<div class="sec">판단 포인트</div><ul class="advice-list">' + notes + '</ul>';

    el.innerHTML = html;
    LC.copyB = '[생활계산기] 중도상환 손익\n' +
      '잔액 ' + LC.man(r.bal) + ' · 금리 ' + LC.pct(r.rate, 2) + ' · 남은 ' + LC.comma(r.remain) + '개월 · ' + r.methodLabel + '\n' +
      '상환액 ' + LC.man(r.amount) + ' · 수수료 ' + LC.won(r.fee) + '\n' +
      '이자 절감 ' + LC.won(r.totalSave) + ' − 기회비용 ' + LC.won(r.totalOpp) + '\n' +
      '순이익 ' + (r.profit ? '+' : '−') + LC.won(Math.abs(r.netGain)) + ' (' + beTxt + ')\n※ 실제 상환표 기준 추정치';
  }
  function row(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    LC.bindTabs(function (name) { if (name === 'rent') renderRent(); else renderPrepay(); });
    document.querySelectorAll('#formA input, #formB input').forEach(function (el) {
      el.addEventListener('input', function () {
        if (el.closest('#formA')) renderRent(); else renderPrepay();
      });
    });
    /* 상환 방식(원리금균등·원금균등·체증식) — 바꾸면 결과를 다시 계산 */
    var methodSel = document.getElementById('bMethod');
    var growthField = document.getElementById('bGrowthField');
    function syncMethod() {
      if (growthField && methodSel) growthField.hidden = methodSel.value !== 'graduated';
      renderPrepay();
    }
    if (methodSel) { methodSel.addEventListener('change', syncMethod); syncMethod(); }
    LC.bindCopy('btnCopyA', function () { return LC.copyA || ''; });
    LC.bindCopy('btnCopyB', function () { return LC.copyB || ''; });
    renderRent();
    renderPrepay();
  });
})();
