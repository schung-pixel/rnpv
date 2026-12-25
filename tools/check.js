// 계산 회귀 점검. 사용: node tools/check.js (불일치가 있으면 종료 코드 1)
const LO = require("../lib/lo_calc.js"), LIT = require("../lib/lit_select.js"), MU = require("../lib/multi.js"), E = require("../engine/rnpv_engine.js"), D = require("../engine/rnpv_data.js"), X = require("../data/deals.js").deals;
let bad = 0;
const ok = (n, c, info) => { if (!c) bad++; console.log((c ? "통과 " : "실패 ") + n + (info ? "  " + info : "")); };
const mk = (o) => Object.assign(E.defaults(D), { modality: "단일클론항체(mAb)", bioSel: "아니오", biomarker: "없음", indication: "비소세포폐암(NSCLC)", line: "2차", stage: "임상 1상", progress: 0.5 }, o);
const run = (S, o) => LO.run(S, D, X, { target: 2, type: "during", alpha: 0.5, scope: "global", kind: "license", noScen: true, ...o });
const eq = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));

// 1. 같은 시점 연속성: 직전 단계 결과 확인 후 = 다음 단계 0%
for (const kind of ["license", "all"]) for (const [a, b, n] of [[1, 2, "1상 결과 후 = 2상 0%"], [2, 3, "2상 결과 후 = 3상 0%"], [3, 4, "3상 결과 후 = 허가 0%"]]) {
  const p = run(mk({}), { target: a, type: "after", kind }), q = run(mk({}), { target: b, type: "during", alpha: 0, kind });
  ok(`연속성(${kind}) ${n}`, ["DV0", "V", "theta", "thetaTarget"].every((k) => eq(p[k], q[k])) && eq(p.market.terms.tot, q.market.terms.tot) && eq(p.market.terms.up, q.market.terms.up) && eq(p.value ? p.value.terms.tot : 0, q.value ? q.value.terms.tot : 0),
    `총액 ${p.market.terms.tot} / ${q.market.terms.tot}, 기대가치 ${p.DV0.toFixed(2)} / ${q.DV0.toFixed(2)}, 0%를 1% 넘기면 총액 ${run(mk({}), { target: b, alpha: 0.01, kind }).market.terms.tot}`);
}
{ const S = mk({ stage: "임상 2상", progress: 0 }), r = run(S, { target: 2, alpha: 0 }); ok("현재 단계 0%에서 바로 체결도 직전 단계 표본", r.dealStage === "P1" && r.timing.T === 0); }

// 단계 전환: 0%에서 25%까지 직전 단계와 현 단계 표본을 섞음. 0% 직후와 25% 전후가 이어지고, 25% 이상은 현 단계 표본만
for (const [kind, preset, upMode] of [["license", "acad", "comps"], ["all", "filing", "btg"]]) for (const t of [1, 2, 3, 4]) {
  const S = mk({ stage: "전임상", progress: 0.5 }), at = (a) => run(S, { target: t, alpha: a, kind, thetaPreset: preset, upMode });
  const f = (r) => [r.market.terms.up, r.market.terms.tot, ...r.market.terms.ms, ...r.market.terms.tiers.map((x) => x[0]), r.V, r.theta, r.thetaTarget, r.k, r.DV0, r.floors.acad.k, r.floors.filing.k];
  const gap = (x, y) => Math.max(...f(x).map((v, i) => Math.abs(v - f(y)[i]) / Math.max(1e-3, Math.abs(v)))), g0 = gap(at(0), at(1e-7)), g1 = gap(at(0.25 - 1e-7), at(0.25));
  ok(`단계 전환 연속(${kind}) 목표 ${E.PHASES[t]}`, g0 < 1e-4 && g1 < 1e-4 && !at(0).mix && !!at(0.1).mix && !at(0.25).mix && !at(1).mix, `총액 0% ${at(0).market.terms.tot.toFixed(0)}, 1% ${at(0.01).market.terms.tot.toFixed(0)}, 10% ${at(0.1).market.terms.tot.toFixed(0)}, 25% ${at(0.25).market.terms.tot.toFixed(0)}`); }

// 2. 지역 가산과 시나리오 배수는 한 번씩만 곱함
{ const S = mk({ progress: 0.5 }), z = run(S, { target: 2, exUplift: 0.12, noScen: false }), b = run(S, { target: 2 });
  const f = (m, u) => b.peakSum * m * (1 + u);
  ok("가산 12% 중립", eq(z.scen[1].peakSum, f(1, 0.12)), z.scen[1].peakSum.toFixed(1)); ok("가산 12% 보수(×0.8)", eq(z.scen[0].peakSum, f(0.8, 0.12)), z.scen[0].peakSum.toFixed(1)); ok("가산 12% 낙관(×1.2)", eq(z.scen[2].peakSum, f(1.2, 0.12)), z.scen[2].peakSum.toFixed(1)); }

// 3. 문헌 자동 선택: 치료영역 22개 전수. 대응 범주가 없는 영역은 내장값 유지
{ const list = D.pos.map((r) => r[0]); let kept = [];
  for (const ta of list) { const S = mk({ ta }), o = LIT.toOverrides(S, D, E, false, null), keep = !LIT.TA_MAP[ta];
    if (keep) { kept.push(ta); if (o.posOv.concat(o.durOv).some((v) => v != null)) ok("내장값 유지 " + ta, false); }
    else for (let k = 1; k <= 4; k++) if (!o.picks.pos[k]) ok("문헌 선택 " + ta + " " + k, false); }
  ok(`치료영역 ${list.length}개 전수`, true, "내장값 유지: " + kept.join(", "));
  const S = mk({ ta: "희귀질환(비항암)", modality: "미적용", stage: "임상 1상" }), f = LIT.toOverrides(S, D, E, false, "BIO2021"), e = E.compute(S, D);
  ok("BIO 2021 지정 희귀질환 = 내장값", [1, 2, 3, 4].every((k) => f.posOv[k] == null || Math.abs(f.posOv[k] - e.phases[k].G) < 1e-9), "LOA " + (e.LOA * 100).toFixed(1) + "%"); }

// 4. 권리 지역
{ const r = run(mk({}), { terr: { US: true, EU: false, KR: false } }), a = run(mk({}), {}), t = run(mk({}), { scope: "regional", terr: { US: true, EU: true, KR: true } });
  ok("미국만 넘기면 유럽, 한국 매출 0", r.V < a.V && r.peakSum < a.peakSum, `V ${a.V.toFixed(0)} → ${r.V.toFixed(0)}`); ok("지역 한정인데 지역 미선택이면 판정 없음", t.theta === null && t.value === null && t.judge.code === "terr" && t.DV0 === null); }

// 5. 추가 적응증 중복 제외
{ const S = mk({ addInd: [{ indication: "비소세포폐암(NSCLC)", line: "2차", biomarker: "없음" }, { indication: "위암(Gastric cancer)", line: "2차", biomarker: "없음" }] });
  const r = run(S), one = run(mk({ addInd: [S.addInd[1]] })); ok("주 적응증과 같은 추가 적응증 제외", eq(r.add.V, one.add.V) && r.addDup.length === 1);
  ok("추가 적응증 포함 하한 배분율 = 목표", eq((r.valueAdd.k * (r.market.terms.up + r.market.lic.msPV + r.market.lic.smPV) + r.market.lic.royPV + r.add.addRoy) / r.add.V, r.thetaTarget)); }

// 도달 가능 총액: 판매 마일스톤 전부 도달, 일부 미달, 전부 미달
for (const [n, m, nMiss] of [["전부 도달", 1, 0], ["피크 5배도 전부 도달", 5, 0], ["일부 미달", 0.2, 2], ["전부 미달", 0.01, 3]]) {
  const r = run(mk({ peakMult: m })), sms = r.market.terms.sms, want = sms.filter(([th]) => !(r.maxRev >= th)).reduce((a, [, v]) => a + v, 0);
  ok("도달 가능 총액 " + n, sms.filter(([th]) => !(r.maxRev >= th)).length === nMiss && eq(r.reach.miss, want) && eq(r.reach.tot, r.market.terms.tot - want), `최대 연매출 ${r.maxRev.toFixed(1)}, 미달 ${r.reach.miss.toFixed(1)}, 도달 가능 ${r.reach.tot.toFixed(1)}`); }

// 지역 한정인데 권리 지역이 전부 예 또는 전부 아니오: 보조 배분율, 판정, 상세 수치도 비움
for (const t of [true, false]) { const r = run(mk({}), { scope: "regional", terr: { US: t, EU: t, KR: t } });
  ok("지역 미선택 보조 판정 없음(전부 " + (t ? "예" : "아니오") + ")", [r.verdict, r.verdictPost, r.verdictLe, r.judge].every((v) => v.code === "terr") && [r.thetaPost, r.thetaLe, r.postDetail.recv, r.postDetail.rnpv, r.leDetail.recv, r.leDetail.rnpv].every((v) => v === null)); }

// PoS 출처 지정: 해당 범주 행이 없으면 전체평균 경고. 자동 선택과 BIO 2021의 해당 행은 경고 없음
{ const own = ["희귀질환(비항암)", "만성 고유병률 질환", "기타"];
  ok("PoS 출처 전체평균 대체 경고", own.every((ta) => LIT.FORCED_ALL(ta, "PAUL2010") && LIT.FORCED_ALL(ta, "TAKEBE2018") && !LIT.FORCED_ALL(ta, "BIO2021")) && D.pos.map((r) => r[0]).filter((t) => /^전체평균/.test(t)).every((t) => !LIT.FORCED_ALL(t, "PAUL2010")),
    "BIO 2021에 행이 없는 영역: " + (D.pos.map((r) => r[0]).filter((t) => LIT.FORCED_ALL(t, "BIO2021")).join(", ") || "없음")); }

// 6. 입력 검사
for (const [n, f] of [["성공확률 150%", () => run(mk({ posOv: [null, null, 1.5, null, null] }))], ["할인율 -5%", () => run(mk({ discOv: -0.05 }))], ["선급금 > 총액", () => run(mk({}), { termsOv: { up: 500, tot: 100 } })]]) { let m = null; try { f(); } catch (e) { m = e.message; } ok("오류 알림: " + n, !!m, m); }

{ const reg = (k, v) => { const S = mk({}); for (const g of E.REGIONS) S.reg[g][k] = v; return S; };
  const L = [["진행률 150%", mk({ progress: 1.5 })], ["진행률 -50%", mk({ progress: -0.5 })], ["계열 점유율 200%", mk({ classShare: 2 })], ["피크 점유율 200%", mk({ shareOv: 2 })], ["차별화 계수 -1", mk({ diffOv: -1 })], ["비용 조정계수 -1", mk({ costFactor: -1 })],
    ["피크 배수 -1", mk({ peakMult: -1 })], ["지역 치료율 200%", reg("treat", 2)], ["지역 GTN 200%", reg("gtn", 2)], ["지역 계열 점유율 200%", reg("cls", 2)]];
  for (const [n, S] of L) for (const [w, f] of [["기술이전", () => run(S)], ["엔진", () => E.compute(S, D)]]) { let m = null; try { f(); } catch (e) { m = e.message; } ok(`범위 오류 알림(${w}): ${n}`, !!m && /허용 범위/.test(m), m); }
  let m = null; try { for (const v of [0, 1]) { run(mk({ progress: v })); run(mk({ classShare: v })); run(mk({ shareOv: v })); run(reg("treat", v)); run(reg("gtn", v)); } } catch (e) { m = e.message; } ok("경계값 0%, 100%는 계산", !m, m || ""); }

// 7. 자산 가치 0 이하
{ const S = mk({}); for (const g of E.REGIONS) S.reg[g].peak = 0; const r = run(S); ok("자산 가치 0 이하면 기대가치 없음", r.DV0 === null && !!r.dv0Warn); }

// 8. 백테스트 상수
{ const { recent } = require("./backtest.js"); for (const k of ["license", "all"]) { const c = LO.BACKTEST[k].recent, o = recent[k]; ok("최근 범위 상수 " + k, c.n === o.n && ["up", "tot"].every((m) => c[m].every((v, i) => Math.abs(v - o[m][i]) < 0.006)), `${o.n}건`); }
  const r = run(mk({})); ok("최근 범위는 표시만(추정값 그대로)", eq(r.errBand.recUpLo, r.market.terms.up * 0.84) && r.market.terms.up === r.comps.up[1]); }
{ const { out } = require("./backtest.js"); for (const k of ["license", "all"]) { const c = LO.BACKTEST[k], o = out[k]; ok("백테스트 상수 " + k, c.n === o.n && Math.abs(c.up - o.up.mult) < 0.006 && Math.abs(c.tot - o.tot.mult) < 0.006 && Math.abs(c.iqr[0] - o.up.iqr) < 0.006 && Math.abs(c.iqr[1] - o.tot.iqr) < 0.006, `${o.n}건 ${o.up.mult.toFixed(2)}, ${o.tot.mult.toFixed(2)}`); } }
// 9. 계산 논리(2026-12-24 가상 후보물질 검증에서 고친 항목)
{ const loa = (o) => E.compute(mk(o), D).LOA, sel = { bioSel: "예" };
  ok("저분자도 바이오마커 상향 반영", loa({ modality: "저분자(Small molecule)", ...sel }) > loa({ modality: "저분자(Small molecule)" }) * 1.2, (loa({ modality: "저분자(Small molecule)" }) * 100).toFixed(2) + "% → " + (loa({ modality: "저분자(Small molecule)", ...sel }) * 100).toFixed(2) + "%"); }
{ const sma = (dosing) => { const S = mk({ indication: "척수성근위축증(SMA)", ta: "희귀질환(비항암)", modality: "유전자치료", line: "해당 없음", stage: "임상 2상", classShare: 0.25, dosing }); for (const g of E.REGIONS) S.reg[g].dur = 1; S.reg.US.price = 2.1e6; return E.compute(S, D); };
  const a = sma("계속 투여"), b = sma("1회 투여"), sum = (r) => r.years.reduce((x, y) => x + y.rev, 0);
  ok("1회 투여는 기존 환자 한 번 + 연간 신규 환자", b.split && !a.split && sum(b) < sum(a) * 0.3 && b.rnpv < a.rnpv, `누적 매출 ${sum(a).toFixed(0)} → ${sum(b).toFixed(0)}`); }
{ const G = (o) => mk({ classShare: 0.3, addInd: [{ indication: "위암(Gastric cancer)", line: "2차", biomarker: "없음", ...o }] }), V = (o) => run(G(o)).add.items[0];
  const at = (l) => { const x = V({ lag: l }); return E.PHASES.indexOf(x.stage) + x.progress; };
  ok("추가 적응증 시차가 길수록 진행이 늦음", at(0) >= at(1) && at(1) > at(3) && V({ lag: 1 }).addV > V({ lag: 3 }).addV, [0, 1, 3].map((l) => V({ lag: l }).addV.toFixed(1)).join(" / "));
  ok("추가 적응증 계열 점유율 따로 적용", Math.abs(V({ lag: 0, classShare: 0.15 }).peak / V({ lag: 0 }).peak - 0.5) < 1e-6 && V({ lag: 0 }).clsSrc === "main" && V({ lag: 0, classShare: 0.15 }).clsSrc === "own"); }
{ const lo = run(mk({ classShare: 0.05 }), { target: 3, alpha: 0.5 }), hi = run(mk({ classShare: null }), { target: 2 });
  ok("배분율 100% 초과면 대표 기대가치는 가치 기준", lo.V > 0 ? (lo.theta > 1) === (lo.DV0rep.basis === "value") : lo.DV0rep.v === null, `배분율 ${lo.theta == null ? "없음" : (lo.theta * 100).toFixed(0) + "%"}`);
  let hit = 0; for (const c of [0.06, 0.08, 0.1, 0.15, 0.2, 0.3]) { const r = run(mk({ classShare: c }), { target: 2 }); if (r.V > 0 && r.theta > 1) { hit++; if (r.DV0rep.basis !== "value" || !eq(r.DV0rep.v, r.DV0rep.value) || !r.pnl.block) ok("가치 기준 전환 " + c, false); } }
  ok("배분율 100% 초과 구간에서 가치 기준과 공모가 차단", hit > 0, hit + "개 점유율");
  ok("배분율 100% 이하면 시장 조건 기준", hi.theta <= 1 && hi.DV0rep.basis === "market" && eq(hi.DV0rep.v, hi.DV0) && !hi.pnl.block);
  const neg = run(mk({ classShare: 0.005 }), { target: 2 }), br = (r, t) => LO.bridge(r.pnl, { target: t, years: 1, disc: 0.25, valYear: 2026, per: 20 }, 1350);
  ok("자산 가치 0 이하면 시가총액 없음", neg.V <= 0 && br(neg, 2030).value === null);
  ok("목표연도 순손익 0 이하면 시가총액 없음", br(hi, 2026).value === null && br(hi, 2026).block === LO.BRIDGE_LOSS);
  const b = br(hi, 2036); ok("공모가 이익 = 반복 + 일회성", b.value > 0 && eq(b.pvAvg, b.recAvg + b.onceAvg) && b.recAvg > 0); }
{ const f = (c) => run(mk({ stage: "임상 3상", progress: 0.2, launchCost: c }), { target: 4, alpha: 0.5 }), a = f(0), b = f(300);
  ok("체결 전 출시 준비비 차감", a.devBefore.launchPV === 0 && b.devBefore.launchPV > 0 && b.DV0 < a.DV0, `출시 준비비 PV ${b.devBefore.launchPV.toFixed(1)}`); }
// 10. 설명 보강(2026-12-24)
{ const deals = X.deals || X, T = (t, o) => LO.sameTarget(deals, t, { kind: "license", dealStage: 2, mod: "ADC", ...o }), c = T("CLDN18.2");
  ok("같은 표적 거래: CLDN18.2", c.deals.length > 0 && c.deals.every((d) => /CLDN\s*18\.2|claudin/i.test(d.target + d.asset)), c.deals.length + "건");
  ok("이름이 비슷한 다른 표적은 제외", T("PD-1").deals.every((d) => /PD-?1(?!\d)/i.test(d.target + " " + d.asset)) && T("IL-2").deals.every((d) => /IL-?2(?!\d)/i.test(d.target + " " + d.asset)));
  ok("PD-L1, MSI-H 바이오마커는 표적으로 보지 않음", !LO.tgtOfBio("PD-L1 ≥1%") && !LO.tgtOfBio("MSI-H/dMMR") && LO.tgtOfBio("CLDN18.2 양성") === "CLDN18.2");
  const a = run(mk({})), b = run(mk({}), { mech: "CLDN18.2" }); ok("표적을 넣어도 추정값은 그대로", a.market.terms.up === b.market.terms.up && a.theta === b.theta && b.sameTgt.deals.length > 0); }
{ const S = mk({ launchCost: 50 }), t = { scope: "regional", terr: { US: true, EU: false, KR: false } }, a = run(S, t), b = run(S, { ...t, devShare: 0.5, launchShare: 0.5 }), z = run(S, { ...t, devShare: 1, launchShare: 1 });
  ok("비용 부담 100%는 종전과 같음", eq(a.V, z.V) && !z.costShare);
  ok("도입사가 덜 낸 비용만큼 자산 가치 증가", eq(b.V - b.costShare.Vfull, b.costShare.retained) && eq(b.costShare.Vfull, a.V) && eq(b.costShare.thetaFull, a.theta) && b.theta < a.theta, `배분율 ${(a.theta * 100).toFixed(0)}% → ${(b.theta * 100).toFixed(0)}%`);
  ok("넘기는 지역 매출 비중", b.terrShare > 0 && b.terrShare < 1, (b.terrShare * 100).toFixed(0) + "%"); }
{ const d = (r) => E.compute(mk({ discOv: r }), D, { scen: true }).scen.map((x) => x.disc == null ? r : x.disc);
  ok("시나리오 할인율은 입력값 ±2%p", [0.13, 0.0785].every((r) => { const [h, , l] = d(r); return eq(h, r + 0.02) && eq(l, r - 0.02); }) && d(0.02)[2] > 0); }
{ const w = (o) => E.compute(mk({ modality: "CAR-T", ...o }), D).warnings.some((x) => x.includes("고형암 CAR-T"));
  ok("고형암 CAR-T 경고", w({}) && !w({ ta: "항암-혈액암", indication: "다발골수종(MM)" })); }
{ const n = E.compute(mk({ classShare: 0.01 }), D, { scen: true }), p = E.compute(mk({}), D, { scen: true });
  ok("음수 rNPV에만 이유와 중단 시 값", n.rnpv < 0 && !!n.neg && n.neg.stop < 0 && n.neg.be > 1 && (p.rnpv < 0) === !!p.neg, n.neg && n.neg.text);
  ok("기준일 표기", E.baseDate(2026) === "2026-01-01" && E.baseDate(2027.5) === "2027-07"); }
{ const o = D.cost.filter((c) => c[0] !== "Oncology" && c[0] !== "Hematology"); ok("3상 비용 = 환자당 비용 × 환자 수 × 시험 수(원문 값이 다른 항암, 혈액질환 제외)", o.every((c) => Math.abs(c[7] * c[8] * c[9] / 1e6 / c[5] - 1) < 0.03), o.map((c) => (c[7] * c[8] * c[9] / 1e6 / c[5]).toFixed(2)).join(" ")); }
process.exitCode = bad ? 1 : 0;
