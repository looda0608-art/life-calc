/* 전월세 전환·주담대 중도상환 손익 계산기 */
(function () {
  'use strict';
  var LC = window.LC;

  var LEGAL_RATE = 5.25;      /* 2026-11-26 기준금리 3.25% + 2%p */
  var BASE_RATE = 3.25;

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
      legalRent: legalRent, overLegal: rent > legalRent,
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
    var html = '';

    html += '<div class="res-hero">' +
      '<div class="lbl">월 주거비가 더 낮은 쪽</div>' +
      '<div class="big ' + (cheaperIsJeonse ? 'neutral' : 'pos') + '">' + (cheaperIsJeonse ? '전세' : '월세') + ' 유리</div>' +
      '<div class="sub">월 <b>' + LC.won(absDiff) + '</b> 차이 · 2년 누적 <b>' + LC.man(Math.abs(r.twoYear)) + '</b></div>' +
      '<div class="pill' + (r.overLegal ? ' bad' : '') + '">전환율 ' + LC.pct(r.convRate, 2) + ' (법정 상한 ' + LC.pct(r.legalRate, 2) + ')</div>' +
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
    html += row('내 전환율 = 월세×12 ÷ 차액', LC.pct(r.convRate, 2) + (r.overLegal ? ' ⚠ 상한 초과' : ' ✓ 상한 이내'));
    html += row('법정 상한 (기준금리 3.25% + 2%)', LC.pct(r.legalRate, 2));
    html += row('상한 기준 월세 (최대)', LC.won(r.legalRent));
    html += row('상한 환산 보증금', LC.man(r.convertedDeposit));
    html += '</tbody></table></div>';

    var notes = '';
    if (r.overLegal) {
      notes += '<li><span class="n">!</span><div>전환율이 <b>법정 상한 5.25%를 넘습니다</b>. 주택임대차보호법 제7조의2에 따라 상한 초과분은 임차인에게 불리한 약정으로 효력이 없고, 이미 낸 초과분은 반환을 청구할 수 있습니다. 상한 기준 월세는 <b>' + LC.won(r.legalRent) + '</b>입니다.</div></li>';
    } else {
      notes += '<li><span class="n">1</span><div>전환율 <b>' + LC.pct(r.convRate, 2) + '</b>는 2026년 11월 26일 기준 법정 상한(5.25%) 이내입니다. 상한은 기준금리가 바뀌면 함께 움직입니다.</div></li>';
    }
    notes += '<li><span class="n">2</span><div>보증금을 <b>' + LC.man(r.depositDiff) + '</b> 낮추는 대신 월세를 받는 구조라면, 전세대출로 그 돈을 마련할 때 이자(' + LC.won(r.breakevenRentForLoan) + '/월)보다 <b>월세가 싸야</b> 이득입니다. 자기자본이면 기회비용 ' + LC.won(r.breakevenRentForOwn) + '/월이 기준입니다.</div></li>';
    notes += '<li><span class="n">3</span><div>전세대출 이자는 소득·주택 요건에 따라 이자상환액 공제(무주택 세대주, 총급여 5,000만 원 이하 등)가 가능하니 연말정산에서 확인하세요.</div></li>';
    html += '<div class="sec">판단 포인트</div><ul class="advice-list">' + notes + '</ul>';

    el.innerHTML = html;
    LC.copyA = '[생활계산기] 전세 vs 월세\n' +
      '전세 ' + LC.man(r.jd) + ' (대출 ' + LC.man(r.loan) + ' @' + LC.pct(r.loanRate, 1) + ') → 월 주거비 ' + LC.won(r.jTotal) + '\n' +
      '월세 ' + LC.man(r.wd) + ' / ' + LC.won(r.rent) + ' → 월 주거비 ' + LC.won(r.wTotal) + '\n' +
      '차이 ' + LC.won(absDiff) + ' (' + (cheaperIsJeonse ? '전세' : '월세') + ' 유리) · 2년 ' + LC.won(Math.abs(r.twoYear)) + '\n' +
      '전환율 ' + LC.pct(r.convRate, 2) + ' (법정 상한 ' + LC.pct(r.legalRate, 2) + ')\n※ 기회비용·대출이자 포함 추정치';
  }

  /* ---------------- 탭 B: 중도상환 손익 ---------------- */
  function computePrepay() {
    var bal = LC.val('bBalance');
    var rate = LC.val('bRate') / 100;
    var remain = LC.val('bRemain');
    var amount = Math.min(LC.val('bAmount'), bal);
    var feeRate = LC.val('bFeeRate') / 100;
    var totalTerm = LC.val('bTotal');
    var elapsed = LC.val('bElapsed');
    var opp = LC.val('bOppRate') / 100;

    var feeRatio = totalTerm > 0 ? Math.max(0, (totalTerm - elapsed) / totalTerm) : 1;
    var fee = amount * feeRate * feeRatio;

    var monthlySave = amount * rate / 12;
    var monthlyOpp = amount * opp / 12;
    var monthlyNet = monthlySave - monthlyOpp;
    var totalSave = monthlySave * remain;
    var totalOpp = monthlyOpp * remain;
    var netGain = totalSave - totalOpp - fee;
    var breakeven = monthlyNet > 0 ? fee / monthlyNet : Infinity;

    /* 원리금균등 월 납입액 */
    function annuity(p, r, n) {
      if (n <= 0) return p;
      var m = r / 12;
      if (m === 0) return p / n;
      return p * m / (1 - Math.pow(1 + m, -n));
    }
    var payBefore = annuity(bal, rate, remain);
    var payAfter = annuity(bal - amount, rate, remain);

    return {
      bal: bal, rate: rate * 100, remain: remain, amount: amount, feeRate: feeRate * 100,
      feeRatio: feeRatio * 100, fee: fee, monthlySave: monthlySave, monthlyOpp: monthlyOpp,
      monthlyNet: monthlyNet, totalSave: totalSave, totalOpp: totalOpp, netGain: netGain,
      breakeven: breakeven, payBefore: payBefore, payAfter: payAfter,
      interestBefore: payBefore * remain - bal,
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
    var be = r.monthlyNet > 0 ? (isFinite(r.breakeven) ? LC.comma(Math.ceil(r.breakeven)) + '개월' : '—') : '회수 불가';

    html += '<div class="res-hero">' +
      '<div class="lbl">' + LC.man(r.amount) + ' 중도상환 시 순이익</div>' +
      '<div class="big ' + (r.profit ? 'pos' : 'neg') + '">' + (r.profit ? '+' : '−') + LC.won(Math.abs(r.netGain)) + '</div>' +
      '<div class="sub">이자 절감 <b>' + LC.man(r.totalSave) + '</b> − 기회비용 <b>' + LC.man(r.totalOpp) + '</b> − 수수료 <b>' + LC.won(r.fee) + '</b></div>' +
      '<div class="pill' + (r.profit ? '' : ' bad') + '">손익분기 ' + be + ' (남은 기간 ' + LC.comma(r.remain) + '개월)</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat"><div class="k">중도상환수수료</div><div class="v">' + LC.won(r.fee) + '</div></div>' +
      '<div class="stat accent"><div class="k">월 이자 절감</div><div class="v">' + LC.won(r.monthlySave) + '</div></div>' +
      '<div class="stat warn"><div class="k">월 기회비용</div><div class="v">' + LC.won(r.monthlyOpp) + '</div></div>' +
      '<div class="stat accent-b"><div class="k">월 납입액 변화</div><div class="v">' + LC.man(r.payAfter) + '<small>/월</small></div></div>' +
      '</div>';

    html += '<div class="sec">계산 내역</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('대출 잔액', LC.won(r.bal));
    html += row('금리 (연)', LC.pct(r.rate, 2));
    html += row('남은 기간', LC.comma(r.remain) + '개월');
    html += row('중도상환 금액', LC.won(r.amount));
    html += row('수수료율 (적용 ' + LC.pct(r.feeRatio, 1) + ' 잔여)', LC.pct(r.feeRate, 2) + ' → ' + LC.won(r.fee));
    html += row('이자 절감 합계 (' + LC.comma(r.remain) + '개월)', LC.won(r.totalSave));
    html += row('기회비용 (예금·투자 수익)', '−' + LC.won(r.totalOpp));
    html += row('수수료', '−' + LC.won(r.fee));
    html += row('순이익', (r.profit ? '+' : '−') + LC.won(Math.abs(r.netGain)), 'sum');
    html += '</tbody></table></div>';

    html += '<div class="sec">상환 전 / 후 비교</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>항목</th><th>상환 전</th><th>상환 후</th></tr></thead><tbody>';
    html += '<tr><td class="k">남은 원금</td><td class="v">' + LC.man(r.bal) + '</td><td class="v">' + LC.man(r.afterBal) + '</td></tr>';
    html += '<tr><td class="k">월 원리금 (만기 유지)</td><td class="v">' + LC.won(r.payBefore) + '</td><td class="v">' + LC.won(r.payAfter) + '</td></tr>';
    html += '<tr><td class="k">총 이자</td><td class="v">' + LC.man(r.interestBefore) + '</td><td class="v">' + LC.man(r.payAfter * r.remain - r.afterBal) + '</td></tr>';
    html += '</tbody></table></div>';

    var notes = '';
    notes += '<li><span class="n">1</span><div>수수료 <b>' + LC.won(r.fee) + '은</b> ' + (be === '회수 불가' ? '월 기회비용이 이자 절감보다 커서 회수되지 않습니다' : '약 <b>' + be + '</b>이면 회수됩니다') + '. 남은 기간 ' + LC.comma(r.remain) + '개월 안에 회수되면 상환이 유리합니다.</div></li>';
    notes += '<li><span class="n">2</span><div>대출금리 ' + LC.pct(r.rate, 2) + ' > 예금·투자 수익률 ' + LC.pct(r.monthlyOpp ? (r.monthlyOpp * 12 / r.amount * 100) : 0, 2) + '이면 갚는 쪽이 유리합니다. 반대라면 갚지 말고 그 돈을 굴리는 편이 낫습니다.</div></li>';
    notes += '<li><span class="n">3</span><div>중도상환수수료는 상품별로 <b>최대 1.2~1.4%</b>, 3년 경과 시 면제 또는 잔여기간 비례 감면이 일반적입니다. 실제 수수료는 은행 앱의 ' + '"중도상환 예상수수료" 조회로 확인하세요.</div></li>';
    if (r.remain <= 12) notes += '<li><span class="n">4</span><div>남은 기간이 1년 이하라면 절감되는 이자가 수수료를 겨우 넘는 수준일 수 있습니다. 만기까지 그대로 두는 편이 단순할 수 있습니다.</div></li>';
    html += '<div class="sec">판단 포인트</div><ul class="advice-list">' + notes + '</ul>';

    el.innerHTML = html;
    LC.copyB = '[생활계산기] 중도상환 손익\n' +
      '잔액 ' + LC.man(r.bal) + ' · 금리 ' + LC.pct(r.rate, 2) + ' · 남은 ' + LC.comma(r.remain) + '개월\n' +
      '상환액 ' + LC.man(r.amount) + ' · 수수료 ' + LC.won(r.fee) + '\n' +
      '이자 절감 ' + LC.won(r.totalSave) + ' − 기회비용 ' + LC.won(r.totalOpp) + '\n' +
      '순이익 ' + (r.profit ? '+' : '−') + LC.won(Math.abs(r.netGain)) + ' (손익분기 ' + be + ')\n※ 참고용 추정치';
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
    LC.bindCopy('btnCopyA', function () { return LC.copyA || ''; });
    LC.bindCopy('btnCopyB', function () { return LC.copyB || ''; });
    renderRent();
    renderPrepay();
  });
})();
