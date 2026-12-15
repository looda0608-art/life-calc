/* 공모주 균등·비례 배정 & 손익분기 매도가 계산기 */
(function () {
  'use strict';
  var LC = window.LC;

  function compute() {
    var price = LC.val('iPrice');
    var deposit = LC.val('iDeposit');
    var margin = (LC.val('iMargin') || 50) / 100;
    var comp = LC.val('iComp') || 1;
    var minShares = LC.val('iMinShares') || 10;
    var equalShares = LC.val('iEqualShares');
    var fee = LC.val('iFee');
    var sellFee = (LC.val('iSellFee') || 0) / 100;
    var tax = (LC.val('iTax') || 0) / 100;

    var minDeposit = minShares * price * margin;
    var applyShares = margin > 0 ? Math.floor(deposit / (price * margin)) : 0;
    var propShares = Math.floor(applyShares / comp);
    var totalShares = propShares + equalShares;
    var cost = totalShares * price;
    var refund = Math.max(0, deposit - cost);
    var extra = Math.max(0, cost - deposit);

    var sellCostRate = tax + sellFee;
    var breakeven = totalShares > 0
      ? (cost + fee) / (totalShares * (1 - sellCostRate))
      : 0;
    var beRate = price > 0 ? (breakeven / price - 1) * 100 : 0;

    var scenarios = [30, 60, 100, 300].map(function (up) {
      var sellPrice = price * (1 + up / 100);
      var proceeds = totalShares * sellPrice * (1 - sellCostRate);
      var profit = proceeds - cost - fee;
      return {
        up: up, sellPrice: sellPrice, proceeds: proceeds, profit: profit,
        roa: cost > 0 ? profit / cost * 100 : 0,
        rod: deposit > 0 ? profit / deposit * 100 : 0
      };
    });

    return {
      price: price, deposit: deposit, margin: margin * 100, comp: comp,
      minShares: minShares, equalShares: equalShares, minDeposit: minDeposit,
      applyShares: applyShares, propShares: propShares, totalShares: totalShares,
      cost: cost, refund: refund, extra: extra, fee: fee,
      sellCostRate: sellCostRate * 100, breakeven: breakeven, beRate: beRate,
      scenarios: scenarios, depositRatio: cost > 0 ? deposit / cost * 100 : 0
    };
  }

  function render() {
    var r = compute();
    var el = document.getElementById('resultBody');
    if (!(r.price > 0) || !(r.deposit > 0)) {
      el.innerHTML = '<div class="res-hero"><div class="lbl">공모가와 청약 증거금을 입력해 주세요</div><div class="big neutral">—</div></div>';
      LC.lastCopy = '';
      return;
    }
    var html = '';

    html += '<div class="res-hero">' +
      '<div class="lbl">예상 배정 주수</div>' +
      '<div class="big neutral">' + LC.comma(r.totalShares) + '주</div>' +
      '<div class="sub">비례 <b>' + LC.comma(r.propShares) + '주</b> + 균등 <b>' + LC.comma(r.equalShares) + '주</b> · 배정금액 <b>' + LC.won(r.cost) + '</b></div>' +
      '<div class="pill">손익분기 매도가 ' + LC.won(r.breakeven) + ' (' + (r.beRate >= 0 ? '+' : '') + LC.pct(r.beRate, 2) + ')</div>' +
      '</div>';

    html += '<div class="stats">' +
      '<div class="stat"><div class="k">청약 주수</div><div class="v">' + LC.comma(r.applyShares) + '주</div></div>' +
      '<div class="stat accent-b"><div class="k">최소 증거금 (10주)</div><div class="v">' + LC.man(r.minDeposit) + '</div></div>' +
      '<div class="stat accent"><div class="k">손익분기 상승률</div><div class="v">' + (r.beRate >= 0 ? '+' : '') + LC.pct(r.beRate, 2) + '</div></div>' +
      '<div class="stat warn"><div class="k">잔여 증거금 환불</div><div class="v">' + LC.man(r.refund) + '</div></div>' +
      '</div>';

    html += '<div class="sec">배정 계산</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('공모가', LC.won(r.price));
    html += row('청약 증거금', LC.won(r.deposit) + ' (증거금률 ' + LC.pct(r.margin, 0) + ')');
    html += row('청약 가능 주수', LC.comma(r.applyShares) + '주');
    html += row('비례 경쟁률', LC.comma(r.comp, 2) + ' : 1');
    html += row('비례 배정', LC.comma(r.propShares) + '주');
    html += row('균등 배정 (가정)', LC.comma(r.equalShares) + '주');
    html += row('총 배정', LC.comma(r.totalShares) + '주', 'sum');
    html += row('배정금액 (공모가×주수)', LC.won(r.cost));
    html += row('청약 수수료', LC.won(r.fee));
    html += row(r.extra > 0 ? '추가 납입 필요' : '증거금 환불', LC.won(r.extra > 0 ? r.extra : r.refund), 'sum');
    html += '</tbody></table></div>';

    html += '<div class="sec">상장 후 시나리오</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>시초가</th><th>매도가</th><th>순수익</th><th>배정금 대비</th></tr></thead><tbody>';
    html += '<tr><td class="k">공모가 (0%)</td><td class="v">' + LC.won(r.price) + '</td><td class="v neg">' + LC.won(-r.fee) + '</td><td class="v">—</td></tr>';
    r.scenarios.forEach(function (s) {
      html += '<tr><td class="k">+' + s.up + '%</td><td class="v">' + LC.won(s.sellPrice) + '</td><td class="v ' + (s.profit >= 0 ? 'pos' : 'neg') + '">' +
        (s.profit >= 0 ? '+' : '−') + LC.won(Math.abs(s.profit)) + '</td><td class="v">' +
        (s.roa >= 0 ? '+' : '−') + LC.pct(Math.abs(s.roa), 1) + '</td></tr>';
    });
    html += '</tbody></table></div>';
    html += '<p class="tip">순수익 = 배정주수 × 매도가 × (1 − 거래비용) − 배정금액 − 청약수수료. 거래비용은 거래세 ' + LC.pct(LC.val('iTax'), 3) + '와 매도 수수료 ' + LC.pct(LC.val('iSellFee'), 3) + '를 합한 ' + LC.pct(r.sellCostRate, 3) + '입니다.</p>';

    html += '<div class="sec">손익분기 계산</div><div class="tbl-wrap"><table class="tbl"><tbody>';
    html += row('배정금액 + 청약수수료', LC.won(r.cost + r.fee));
    html += row('매도 거래비용률', LC.pct(r.sellCostRate, 3));
    html += row('손익분기 매도가 = (배정금액+수수료) ÷ (주수×(1−비용률))', LC.won(r.breakeven), 'sum');
    html += row('공모가 대비', (r.beRate >= 0 ? '+' : '') + LC.pct(r.beRate, 2));
    html += row('손익분기 총매도대금', LC.won(r.breakeven * r.totalShares));
    html += '</tbody></table></div>';

    var notes = '';
    notes += '<li><span class="n">1</span><div>공모가 대비 <b>' + LC.pct(r.beRate, 2) + '</b>만 오르면 본전입니다. 수수료 2,000원과 거래비용이 작아서, 배정 주수가 많을수록 손익분기 상승률은 낮아집니다.</div></li>';
    notes += '<li><span class="n">2</span><div>비례배정은 경쟁률이 높아질수록 급격히 줄어듭니다. 경쟁률이 <b>2배</b>가 되면 비례 배정은 절반이 되고, 손익분기 상승률은 ' +
      (r.propShares > 0 ? '조금 올라갑니다' : '크게 올라갑니다') + '.</div></li>';
    notes += '<li><span class="n">3</span><div>균등배정은 청약자 수에 따라 0~5주(최소 10주 청약 시)로 달라집니다. 인기 종목은 1주도 못 받을 수 있어, <b>증거금을 최소로 넣는 전략</b>이 자금 효율상 낫습니다.</div></li>';
    notes += '<li><span class="n">4</span><div>상장일 매도 시 거래세는 2026년부터 코스피·코스닥 모두 <b>0.20%</b>(코스피는 거래세 0.05%+농특세 0.15%)입니다. 배정 주식은 상장일부터 매도할 수 있지만, 기관 보호예수·의무보유 확약이 걸린 물량은 다릅니다.</div></li>';
    html += '<div class="sec">확인할 점</div><ul class="advice-list">' + notes + '</ul>';

    el.innerHTML = html;

    LC.lastCopy = '[생활계산기] 공모주 배정·손익분기\n' +
      '공모가 ' + LC.won(r.price) + ' · 증거금 ' + LC.won(r.deposit) + ' (' + LC.pct(r.margin, 0) + ') · 경쟁률 ' + LC.pct(r.comp, 2) + ':1\n' +
      '청약 ' + LC.comma(r.applyShares) + '주 → 배정 비례 ' + r.propShares + '주 + 균등 ' + r.equalShares + '주 = ' + r.totalShares + '주\n' +
      '배정금액 ' + LC.won(r.cost) + ' · 환불 ' + LC.won(r.refund) + '\n' +
      '손익분기 매도가 ' + LC.won(r.breakeven) + ' (' + LC.pct(r.beRate, 2) + ')\n' +
      r.scenarios.map(function (s) { return '+' + s.up + '% → ' + LC.won(s.profit); }).join(' / ') +
      '\n※ 추정치, 실제 배정은 청약 결과에 따릅니다.';
  }

  function row(k, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="k">' + k + '</td><td class="v">' + v + '</td></tr>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    LC.bindMoney(document);
    document.querySelectorAll('#ipoForm input, #ipoForm select').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    LC.bindCopy('btnCopy', function () { return LC.lastCopy || ''; });
    render();
  });
})();
