// 유사 거래 예측 백테스트. 사용: node tools/backtest.js
// 대상: 선급금(0 초과)과 총액이 모두 공개되고 공동개발, 이익 분담이 아닌 단일 단계 거래(전임상 이후).
// 한 건씩 빼고 예측(LOO)과, 2025년 이후 거래를 계약일 이전 거래만으로 예측(순방향)한 결과를 앱과 같은 선정 규칙(findComps)으로 잰다.
const LO = require("../lib/lo_calc.js"), X = require("../data/deals.js").deals;
const q = LO.quant, L = Math.log;
const T = X.filter((d) => !d.excl && d.up > 0 && d.tot != null && d.stage !== "D");
const ask = (d, kind) => ({ dealStage: d.stage, mod: d.mod, area: d.area, kind, scope: d.scope === "regional" ? "regional" : d.scope === "unknown" ? "all" : "global" });
function test(targets, kind, past) {
  const R = targets.map((d) => ({ d, r: LO.findComps(X.filter((x) => x !== d && (!past || x.date < d.date)), ask(d, kind)) })).filter((z) => z.r.up[1] > 0);
  const f = (k) => { const e = R.map(({ d, r }) => L(r[k][1] / d[k])); return { mult: Math.exp(q(e.map(Math.abs), 0.5)), bias: Math.exp(q(e, 0.5)), iqr: R.filter(({ d, r }) => d[k] >= r[k][0] && d[k] <= r[k][2]).length / R.length }; };
  return { n: R.length, up: f("up"), tot: f("tot"), R };
}
const lic = T.filter((d) => d.kind === "라이선스");
// 최근 거래(2025년 이후)를 계약일 이전 거래만으로 예측했을 때 실제 ÷ 예측의 25, 50, 75% 값
const ratio = (t, k) => { const e = t.R.map(({ d, r }) => L(d[k] / r[k][1])); return [0.25, 0.5, 0.75].map((p) => Math.exp(q(e, p))); };
const recOf = (a, kind) => { const t = test(a.filter((d) => d.date >= "2025"), kind, true); return { n: t.n, up: ratio(t, "up"), tot: ratio(t, "tot") }; };
const recent = { license: recOf(lic, "license"), all: recOf(T, "all") };
const out = { license: test(lic, "license"), all: test(T, "all") };
const show = (n, r) => console.log(`${n}: ${r.n}건, 선급금 오차 ${r.up.mult.toFixed(3)}배(치우침 ${r.up.bias.toFixed(2)}), 총액 ${r.tot.mult.toFixed(3)}배(${r.tot.bias.toFixed(2)}), 사분위 안 ${(r.up.iqr * 100).toFixed(1)}%, ${(r.tot.iqr * 100).toFixed(1)}%`);
if (require.main === module) {
  show("LOO 전체 유형 대상, 전체 표본", out.all);
  show("LOO 라이선스 대상, 전체 표본", test(lic, "all"));
  show("LOO 라이선스 대상, 라이선스 표본", out.license);
  for (const k in out) { const e = out[k].R.filter(({ d }) => d.lrReg === "한국").map(({ d, r }) => L(r.up[1] / d.up)); console.log(`한국 라이선서(${k}): ${e.length}건, 예측 선급금은 실제의 ${Math.exp(q(e, 0.5)).toFixed(2)}배`); }
  const rec = lic.filter((d) => d.date >= "2025");
  show("순방향 2025년 이후 라이선스, 전체 표본", test(rec, "all", true));
  show("순방향 2025년 이후 라이선스, 라이선스 표본", test(rec, "license", true));
  for (const k in recent) { const r = recent[k], f = (a) => a.map((v) => v.toFixed(2)).join(", "); console.log(`최근 범위(${k}): 2025년 이후 ${r.n}건, 실제 ÷ 예측 25, 50, 75%: 선급금 ${f(r.up)}, 총액 ${f(r.tot)}`); }
  for (const [n, half] of [["비중", 1], ["비중 절반", 0.5]]) {
    const e = out.all.R.map(({ d, r }) => L((r.tot[1] * LO.BTG_UP[d.stage][0] * half) / d.up));
    console.log(`선급금 = 총액 × Venture Valuation ${n}: 실제의 ${Math.exp(q(e, 0.5)).toFixed(2)}배, 오차배수 ${Math.exp(q(e.map(Math.abs), 0.5)).toFixed(2)}`);
  }
}
module.exports = { out, recent };
