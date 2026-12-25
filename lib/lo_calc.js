/* 기술이전 추정 계산 모듈(설계서 모듈 A~D). 브라우저와 Node 겸용.
   의존: RNPV(엔진), RNPV_DATA(엔진 내장 데이터), LO_DEALS(딜북 변환 파일).
   금액 단위는 USD 백만. 설계서: 「기술이전 추정 도구 계산 로직 설계서」(2026-12-10). */
(function (root) {
  "use strict";
  const isNode = typeof module !== "undefined" && module.exports;
  const E = isNode ? require("../engine/rnpv_engine.js") : root.RNPV;
  const MU = isNode ? require("./multi.js") : root.RNPV_MULTI; // 다적응증(병행) 입력 정리와 적응증 시나리오
  const PH = E.PHASES; // 전임상, 임상 1상, 임상 2상, 임상 3상, 허가심사(NDA/BLA)
  const DEAL_STAGE = ["PC", "P1", "P2", "P3", "AP"];
  const DEAL_STAGE_LABEL = { D: "Discovery", PC: "전임상", P1: "1상", P2: "2상", P3: "3상", AP: "허가 신청 및 승인" };

  // ---------------- 문헌 상수(벤치마크 DB 값, 통계 번호 병기)
  // Neuendorf 2023 Fig 1b: 체결 단계별 총 딜 대비 구성요소 비중. 항목 순서: [1상 진입, 2상 진입, 3상 진입, Approval, Registration, Sales]
  const NEU = {
    I: { up: 0.14, items: [0.016, 0.038, 0.059, 0.072, 0.209, 0.466], ids: "NEUENDORF2023-0005, 0008, 0009, 0011, 0014, 0017, 0020" },
    II: { up: 0.19, items: [0, 0.036, 0.057, 0.07, 0.201, 0.447], ids: "NEUENDORF2023-0006, 0010, 0012, 0015, 0018, 0021" },
    III: { up: 0.259, items: [0, 0, 0.059, 0.065, 0.189, 0.429], ids: "NEUENDORF2023-0007, 0013, 0016, 0019, 0022" },
  };
  const NEU_OF = { D: "I", PC: "I", P1: "I", P2: "II", P3: "III", AP: "III" };
  // Trigeorgis 2023 Table 1 체결 단계별 중위 로열티
  const TRI_ROY = { D: [0.05, "TRIGEORGIS2023-0004", "Preclinical 대용"], PC: [0.05, "TRIGEORGIS2023-0004", "Preclinical"],
    P1: [0.08, "TRIGEORGIS2023-0008", "Phase I"], P2: [0.10, "TRIGEORGIS2023-0012", "Phase II"],
    P3: [0.145, "TRIGEORGIS2023-0016", "Phase III"], AP: [0.13, "TRIGEORGIS2023-0020", "Approval"] };
  // Paul 2010 사이클타임(모델 가정치): 후보물질 도출(Lead optimization) 2년
  const PAUL_LEADOPT = { years: 2, id: "PAUL2010-0027" };

  // ---------------- 설정값(근거 문헌이 없거나 약한 가정, 화면에서 수정 가능)
  const SETTINGS = {
    thetaEarly: 0.33, thetaLate: 0.40, // 목표 배분율: 전임상과 1상 체결 / 2상 이후 체결 (Frei 2016, FREI2016-0003, 0004)
    bands: [0.20, 0.50, 1.00], // 판정 구간 경계
    rangeFast: 0.8, rangeSlow: 1.25, // 시점 범위 계수
    smAt: [0.40, 0.70, 0.90], smSplit: [0.20, 0.30, 0.50], // 판매 마일스톤 기준선(연매출 최대치 대비)과 배분
    smMode: "abs", smAbsDef: [500, 1000, 2000], // 판매 마일스톤 기준선 기본: 절대 기준 연매출($mm, 공시 거래 관행을 옮긴 추정치). "ratio"면 연매출 최대치 비례
    concShare: 0.7, // 유사 거래 표본에서 한 라이선서 국가 비중이 이 값 이상이면 편중 경고
    gapUplift: 0.12, // 격차 분해표의 기타 지역 가산 시험값(추정치)
    tierCuts: [1 / 3, 2 / 3], // 로열티 구간 경계(연매출 최대치 대비)
    minComps: 8, minRoy: 5,
    blendAt: 0.25, // 단계 진행 중 체결에서 현 단계 표본으로 완전히 넘어가는 진행률(모델 가정치, 딜북에 진행률이 없어 검증 불가)
    licenseeDisc: 0.0785, // 대형 제약 WACC(rNPV 계산기 할인율 목록)
    // 증권신고서 관행 배분율 프리셋(2026-12-14 신고서 21건 대조: 전임상 35~40%, PoC 이후 50:50)
    thetaFiling: [0.40, 0.50],
  };
  // Venture Valuation(Biotechgate) 2021 Slide 7 체결 단계별 총 잠재 딜 가치 중 선급금 비중(2010~2020, 2,766건, 통계 번호 BTG2021). 증권신고서 6건이 인용
  const BTG_UP = { PC: [0.11, "BTG2021-0002"], P1: [0.18, "BTG2021-0003"], P2: [0.19, "BTG2021-0004"], P3: [0.21, "BTG2021-0005"], AP: [0.37, "BTG2021-0006"] };
  // 공모가 연결(신고서 21건 대조, 본표 15건): 연 할인율 15/20/25/30%, 중앙값 25%, 평균 22.3%. PER 19.15~29.58배, 중앙값 23.59배
  // 유사 거래 예측 오차(tools/backtest.js 한 건씩 빼고 예측, 딜북 d569d92). 화면과 엑셀은 이 상수만 읽는다. up, tot = 오차배수 중앙값, iqr = 실제값이 표본 사분위 안에 든 비율[선급금, 총액], kr = [한국 라이선서 건수, 예측 선급금 ÷ 실제의 중앙값]
  // recent = 2025년 이후 거래를 계약일 이전 거래만으로 예측했을 때 실제 ÷ 예측의 [25, 50, 75%] 값. 표시만 하고 점추정은 보정하지 않음
  const BACKTEST = {
    license: { name: "라이선스 거래", n: 275, up: 2.04, tot: 1.55, iqr: [0.46, 0.44], kr: [21, 3.5], recent: { n: 98, up: [0.84, 1.65, 3.46], tot: [0.92, 1.34, 2.30] } },
    all: { name: "전체 유형 거래", n: 330, up: 2.26, tot: 1.64, iqr: [0.44, 0.42], kr: [25, 2], recent: { n: 124, up: [0.67, 1.66, 3.28], tot: [0.91, 1.34, 2.38] } },
    btgBias: 2.6, // 총액 × Venture Valuation 비중으로 선급금을 예측했을 때 실제 대비 배수(중앙값)
  };
  const BRIDGE_REF = { disc: 0.25, discMean: 0.223, perMed: 23.59, perLo: 19.15, perHi: 29.58, n: 15 };

  // ---------------- 분류 매핑
  const MOD_GROUP = { "Small Molecule": "저분자계", "Protein Degrader": "저분자계", Peptide: "펩타이드와 단백질", "Protein Therapeutic": "펩타이드와 단백질",
    Antibody: "항체계", "Multispecific Antibody": "항체계", ADC: "항체계", "RNA Therapeutics": "핵산과 유전자", "Gene Therapy": "핵산과 유전자",
    "Gene Editing": "핵산과 유전자", "Cell Therapy": "세포" };
  const modGroup = (m) => MOD_GROUP[m] || "기타";
  const DEAL_MODS = ["Small Molecule", "Protein Degrader", "Peptide", "Protein Therapeutic", "Antibody", "Multispecific Antibody", "ADC", "Vaccine",
    "RNA Therapeutics", "Gene Therapy", "Gene Editing", "Cell Therapy", "Radiopharmaceutical", "Microbiome/Other", "Discovery/AI Platform", "Delivery/Formulation Platform"];
  const RNPV_TO_DEAL_MOD = { "저분자(Small molecule)": "Small Molecule", 펩타이드: "Peptide", 단백질: "Protein Therapeutic", "단일클론항체(mAb)": "Antibody",
    ADC: "ADC", 백신: "Vaccine", "siRNA/RNAi": "RNA Therapeutics", 안티센스: "RNA Therapeutics", 유전자치료: "Gene Therapy", "CAR-T": "Cell Therapy" };
  function taToArea(ta) {
    if (/^항암/.test(ta)) return "항암";
    const m = { 자가면역: "자가면역", 신경질환: "신경질환", 정신질환: "신경질환", 대사질환: "대사질환", 내분비: "대사질환", 심혈관: "심혈관",
      감염질환: "감염질환", 안과: "안과", 호흡기: "호흡기", 혈액질환: "혈액질환", "희귀질환(비항암)": "희귀질환" };
    return m[ta] || "기타";
  }

  // ---------------- 공통 도구
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function quant(a, p) {
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * p, l = Math.floor(i), h = Math.ceil(i);
    return s[l] + (s[h] - s[l]) * (i - l);
  }
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const q3 = (a) => [quant(a, 0.25), quant(a, 0.5), quant(a, 0.75), mean(a)]; // 네 번째 칸은 평균(신고서 관행 병기용)
  const LV = { q1: 0, med: 1, q3: 2, mean: 3 };
  const halfYear = (y) => Math.floor(y) + (y - Math.floor(y) < 0.5 ? " 상반기" : " 하반기");
  const calYear = (y) => Math.floor(y + 1e-9);

  // ================= 모듈 A: 시점
  function timing(S, D, o) {
    const e0 = E.compute(S, D);
    const d = e0.phases.map((p) => p.J), p = e0.phases.map((x) => x.G);
    const s0 = PH.indexOf(S.stage), g = S.progress, ss = o.target, a = o.alpha;
    const after = o.type === "after";
    if (ss < s0) throw new Error("목표 단계가 현재 단계보다 앞섭니다.");
    if (after && ss === 4) throw new Error("허가심사 단계는 결과 확인 후 체결을 선택할 수 없습니다.");
    if (!after && ss === s0 && a < g) throw new Error("체결 위치는 현재 진행률 이상이어야 합니다.");
    const parts = [];
    let T;
    if (ss === s0) {
      T = after ? (1 - g) * d[s0] : Math.max(0, a - g) * d[s0];
      parts.push([PH[s0], T]);
    } else {
      T = (1 - g) * d[s0]; parts.push([PH[s0] + " 잔여", (1 - g) * d[s0]]);
      for (let k = s0 + 1; k < ss; k++) { T += d[k]; parts.push([PH[k], d[k]]); }
      const last = after ? d[ss] : a * d[ss]; T += last; parts.push([PH[ss] + (after ? " 전체" : " 중 " + Math.round(a * 100) + "% 지점"), last]);
    }
    const extra = o.discoveryYears || 0; // 후보물질 도출 단계 가산(모델 가정치)
    if (extra) { T += extra; parts.unshift(["후보물질 도출 잔여(가정)", extra]); }
    let P = 1;
    const upto = after ? ss : ss - 1;
    for (let k = s0; k <= upto; k++) P *= p[k];
    const fast = o.rangeFast || SETTINGS.rangeFast, slow = o.rangeSlow || SETTINGS.rangeSlow;
    return { T, Tfast: T * fast, Tslow: T * slow, P, parts, year: S.baseYear + T, label: halfYear(S.baseYear + T),
      labelFast: halfYear(S.baseYear + T * fast), labelSlow: halfYear(S.baseYear + T * slow), e0, d, p, s0, g, ss, alpha: a, after, extra,
      engStage: after ? ss + 1 : ss, engProgress: after ? 0 : a };
  }

  // 기술이전 시점 기준 시나리오
  function dealScenario(S, tm) {
    const X = clone(S);
    X.stage = PH[tm.engStage]; X.progress = tm.engProgress; X.baseYear = S.baseYear + tm.T;
    return X;
  }

  // ================= 유사 거래 선정
  function findComps(DEALS, q) {
    const st = q.dealStage;
    const scopeOk = (d) => q.scope === "all" ? true : q.scope === "regional" ? d.scope === "regional" : (d.scope === "global" || d.scope === "global_ex");
    const kindOk = (d) => q.kind !== "license" || d.kind === "라이선스"; // 기본 표본은 라이선스만(옵션, NewCo, 자산 인수, 공동연구 제외)
    const filt = (d, useOpt) => !d.excl && kindOk(d) && d.stage === st && scopeOk(d) &&
      (!useOpt || ((!q.lrReg || d.lrReg === q.lrReg) && (!q.leType || d.leType === q.leType) && (!q.yearFrom || +d.date.slice(0, 4) >= q.yearFrom)));
    const onc = (a) => a === "항암";
    const levels = [
      { no: 1, name: "모달리티, 단계, 치료영역 일치", f: (d) => d.mod === q.mod && d.area === q.area },
      { no: 2, name: "모달리티군(" + modGroup(q.mod) + "), 단계, 치료영역 일치", f: (d) => modGroup(d.mod) === modGroup(q.mod) && d.area === q.area },
      { no: 3, name: "모달리티, 단계 일치", f: (d) => d.mod === q.mod },
      { no: 4, name: "치료영역, 단계 일치", f: (d) => d.area === q.area },
      { no: 5, name: "치료영역 대분류(" + (onc(q.area) ? "항암" : "비항암") + "), 단계 일치", f: (d) => onc(d.area) === onc(q.area) },
      { no: 6, name: "단계 일치", f: () => true },
    ];
    const optOn = !!(q.lrReg || q.leType || q.yearFrom);
    const run = (useOpt) => {
      const base = DEALS.filter((d) => filt(d, useOpt));
      const lv = levels.map((L) => { const all = base.filter(L.f); return { ...L, all, sample: all.filter((d) => d.up != null && d.tot != null) }; });
      const pick = lv.find((L) => L.sample.length >= SETTINGS.minComps) || null;
      return { lv, pick };
    };
    let r = run(true), short = false, relaxed = null;
    if (!r.pick) { short = true; if (optOn) relaxed = run(false); }
    const NL = levels.length;
    const chosen = r.pick || (relaxed && relaxed.pick) || r.lv[NL - 1];
    const sample = chosen.sample;
    const up = q3(sample.map((d) => d.up)), tot = q3(sample.map((d) => d.tot));
    const reg = {}; sample.forEach((d) => { reg[d.lrReg] = (reg[d.lrReg] || 0) + 1; });
    // 라이선서 국가 편중: 최다 국가 비중과 그 국가를 뺀 표본의 중앙값
    const topE = Object.entries(reg).sort((a, b) => b[1] - a[1])[0];
    let conc = null;
    if (topE && sample.length) {
      const rest = sample.filter((d) => d.lrReg !== topE[0]);
      conc = { reg: topE[0], n: topE[1], share: topE[1] / sample.length, restN: rest.length,
        restUp: rest.length ? quant(rest.map((d) => d.up), 0.5) : null, restTot: rest.length ? quant(rest.map((d) => d.tot), 0.5) : null };
    }
    // 참고 분포: 채택 표본 가운데 자료 기준일부터 최근 3년, 중국 라이선서를 뺀 거래의 중앙값
    const last = DEALS.reduce((a, d) => (d.date > a ? d.date : a), ""), from3 = (+last.slice(0, 4) - 3) + last.slice(4);
    const sub = (f) => { const a = sample.filter(f); return { n: a.length, up: quant(a.map((d) => d.up), 0.5), tot: quant(a.map((d) => d.tot), 0.5) }; };
    const alt = { from3, recent: sub((d) => d.date >= from3), exCN: sub((d) => d.lrReg !== "중국") };
    // 로열티: 채택 단계 표본에서 하단과 상단이 모두 수치화된 거래 5건 이상, 부족하면 로열티만 완화
    const lvSrc = (r.pick ? r : relaxed && relaxed.pick ? relaxed : r).lv;
    let roy = null;
    for (let i = chosen.no - 1; i < NL; i++) {
      const rr = lvSrc[i].sample.filter((d) => d.royKind === "range");
      if (rr.length >= SETTINGS.minRoy) {
        roy = { level: i + 1, levelName: lvSrc[i].name, n: rr.length, deals: rr, fromLit: false,
          rates: [quant(rr.map((d) => d.royLo), 0.5), quant(rr.map((d) => (d.royLo + d.royHi) / 2), 0.5), quant(rr.map((d) => d.royHi), 0.5)].map((v) => v / 100),
          widened: i + 1 > chosen.no };
        break;
      }
    }
    if (!roy) { const t = TRI_ROY[st]; roy = { level: null, n: 0, deals: [], fromLit: true, rates: [t[0], t[0], t[0]], id: t[1], note: "Trigeorgis 2023 Table 1 " + t[2] + " 중위 로열티" }; }
    const fl = r.pick ? null : r.lv[NL - 1];
    // 한국 라이선서 참고값(설계서 C3): 같은 체결 단계 한국 라이선서 거래, 5건 미만이면 전 단계
    const krAll = DEALS.filter((d) => !d.excl && kindOk(d) && d.lrReg === "한국" && d.up != null && d.tot != null);
    const krSt = krAll.filter((d) => d.stage === st), krUse = krSt.length >= 5 ? krSt : krAll;
    const kr = krUse.length ? { n: krUse.length, sameStage: krSt.length >= 5, up: quant(krUse.map((d) => d.up), 0.5), tot: quant(krUse.map((d) => d.tot), 0.5) } : null;
    return { kr, alt, kind: q.kind || "all", level: chosen.no, levelName: chosen.name, sample, conc, nLevels: NL, nAll: chosen.all.length, nFiltered: fl ? fl.sample.length : null, filteredSample: fl && relaxed && relaxed.pick ? fl.sample : null, up, tot, regions: reg, short, optOn,
      relaxedUsed: !r.pick && !!(relaxed && relaxed.pick), levels: lvSrc.map((L) => ({ no: L.no, name: L.name, n: L.sample.length, nAll: L.all.length })), roy };
  }

  // ================= 같은 표적 거래(참고. 표본과 점추정은 바꾸지 않음)
  const normT = (s) => String(s || "").replace(/([A-Z0-9])x(?=[A-Z])/g, "$1 x ").toUpperCase().replace(/CLAUDIN[\s-]*/g, "CLDN").replace(/AMYLOID[\s-]*BETA|아밀로이드/g, "ABETA").replace(/ERBB2/g, "HER2").replace(/PDCD1/g, "PD-1");
  // 영문과 숫자 덩어리 사이의 빈칸, 붙임표 차이는 무시하고, 앞뒤에 다른 영문이나 숫자가 붙으면 다른 표적으로 봄(IL-2와 IL-23). 수용체를 뜻하는 R은 허용(GLP-1과 GLP-1R)
  const tgtRe = (t) => { const p = normT(t).match(/[A-Z]+|\d+|[^\sA-Z0-9.\-]+/g); return p ? new RegExp("(?<![A-Z0-9.])" + p.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s.\\-]*") + "R?(?![A-Z0-9])") : null; };
  // 쉼표는 '또는', x와 + 는 '모두 포함'
  const tgtSplit = (t) => normT(t).split(/[,;]/).map((g) => g.split(/\s+X\s+|[×+\/]/).map(tgtRe).filter(Boolean)).filter((g) => g.length);
  // 바이오마커 이름에서 표적 추정: 면역관문 발현, 유전체 불안정성처럼 약의 표적이 아닌 것은 제외
  const tgtOfBio = (b) => { const m = /CLDN18\.2|HER2(?!−)|EGFR|KRAS G12C|ALK|FGFR2|BRAF|SOD1|아밀로이드/.exec(String(b || "")); return m ? m[0] : null; };
  function sameTarget(DEALS, term, q) {
    const G = tgtSplit(term); if (!G.length) return null;
    const all = DEALS.filter((d) => !d.excl && (q.kind !== "license" || d.kind === "라이선스") && G.some((g) => g.every((re) => re.test(normT(d.target + " " + (d.asset || "")))))).sort((a, b) => b.date.localeCompare(a.date));
    const st = (f) => { const a = all.filter((d) => d.up != null && d.tot != null && f(d)); return { n: a.length, up: quant(a.map((d) => d.up), 0.5), tot: quant(a.map((d) => d.tot), 0.5), stage: a.filter((d) => d.stage === q.dealStage).length }; };
    return { term, auto: !!q.auto, deals: all, any: st(() => true), mod: st((d) => d.mod === q.mod), modName: q.mod };
  }

  // ================= 계약 조건 구성
  // 마일스톤 배분: 엔진의 마일스톤 칸 [1상 진입, 2상 진입, 3상 진입, 허가 신청, 미국 허가 승인, 유럽 출시] + 판매 마일스톤
  // 단계 전환: 진행률 0%에서는 직전 단계, blendAt 이상에서는 현 단계 표본. 그 사이는 금액은 로그, 비율은 선형으로 같은 가중치 w를 써서 섞는다(금액이 0이면 선형)
  const mixLin = (w, a, b) => w * a + (1 - w) * b;
  const mixLog = (w, a, b) => (Math.min(a, b) > 0 ? Math.exp(w * Math.log(a) + (1 - w) * Math.log(b)) : mixLin(w, a, b));
  function stageMix(w, cur, prev, st, pst) {
    const A = NEU[NEU_OF[st]], B = NEU[NEU_OF[pst]];
    return { w, prev, prevStage: pst, prevLabel: DEAL_STAGE_LABEL[pst], up: cur.up.map((v, i) => mixLog(w, v, prev.up[i])), tot: cur.tot.map((v, i) => mixLog(w, v, prev.tot[i])),
      rates: cur.roy.rates.map((v, i) => mixLin(w, v, prev.roy.rates[i])), btg: mixLin(w, BTG_UP[st][0], BTG_UP[pst][0]), comp: { items: A.items.map((v, i) => mixLin(w, v, B.items[i])), ids: A.ids === B.ids ? A.ids : A.ids + ", " + B.ids } };
  }
  function allocate(up, tot, dealStage, engStage1, maxRev, rates, set, comp0) {
    const comp = comp0 || NEU[NEU_OF[dealStage]];
    const stageNo = [2, 3, 4, 5, 6]; // 엔진 msDef 의 단계 번호(1상 진입=2 ... 승인=6)
    const inc = comp.items.map((v, i) => (i < 5 ? stageNo[i] > engStage1 : true));
    const sumInc = comp.items.reduce((a, v, i) => a + (inc[i] ? v : 0), 0);
    const msTot = Math.max(0, tot - up);
    const amt = comp.items.map((v, i) => (inc[i] ? (msTot * v) / sumInc : 0));
    const smTot = amt[5];
    const at = set.smAt, sp = set.smSplit;
    const abs = (a, i) => (a && a[i] != null && a[i] !== "" ? +a[i] : null);
    const def = set.smMode === "ratio" ? null : set.smAbsDef;
    const sms = at.map((f, i) => [abs(set.smAbs, i) ?? (def ? def[i] : f * maxRev), smTot * sp[i]]);
    const cuts = set.tierCuts.map((f, i) => abs(set.cutAbs, i) ?? f * maxRev);
    return { up, tot, ms: [amt[0], amt[1], amt[2], amt[3], amt[4], 0], sms, tiers: [[rates[0], cuts[0]], [rates[1], cuts[1]], [rates[2], null]],
      comp: NEU_OF[dealStage], compIds: comp.ids, inc, passedShare: comp.items.reduce((a, v, i) => a + (inc[i] ? 0 : v), 0) };
  }
  const scaleTerms = (t, k) => ({ ...t, up: t.up * k, tot: t.tot * k, ms: t.ms.map((v) => v * k), sms: t.sms.map(([th, a]) => [th, a * k]) });
  function withLic(X, t, extra) {
    const Y = clone(X);
    Y.lic = { upfront: t.up, academic: extra.academic || 0, royEndOv: extra.royEnd == null ? null : extra.royEnd, ms: t.ms.slice(), sms: t.sms.map((x) => x.slice()), tiers: t.tiers.map((x) => x.slice()) };
    return Y;
  }
  function runDeal(X, t, extra, mod) {
    const Y = withLic(X, t, extra);
    if (mod) mod(Y);
    return E.compute(Y, extra.D);
  }
  const scalePeaks = (X, m) => { X.peakMult = (X.peakMult || 1) * m; }; // 엔진이 지역별 피크매출에 한 번만 곱함
  const dropRegions = (X, terr) => { if (terr) for (const rg of E.REGIONS) if (!terr[rg]) X.reg[rg].peak = 0; }; // 넘기지 않는 지역은 매출 0

  // ================= 판정(매도자, 라이선서 관점 문구. 엑셀 수식도 이 문구를 씀)
  const VTEXT = { low: "자산 가치 대비 조건이 낮음. 조건 상향 여지 또는 매출 가정 과대 여부 점검", ok: "통상 범위",
    high: "요구 조건이 자산 가치 대비 공격적임. 피크매출이나 성공확률 근거 필요", over: "현재 매출 가정으로 정당화되지 않는 요구 조건. 매출 가정 또는 유사 거래 선정 재검토" };
  const VTERR = () => ({ code: "terr", text: "넘기는 권리 지역을 골라야 판정" }); // 지역 한정인데 권리 지역 미선택
  function verdict(theta, bands) {
    const b = (bands || SETTINGS.bands).slice().sort((x, y) => x - y); // 경계를 어떤 순서로 넣어도 작은 값부터 적용(설계서 C11)
    if (theta == null || !isFinite(theta)) return { code: "na", text: "자산 rNPV가 0 이하라 배분율을 계산할 수 없음" };
    if (theta < b[0]) return { code: "low", text: VTEXT.low };
    if (theta < b[1]) return { code: "ok", text: VTEXT.ok };
    if (theta < b[2]) return { code: "high", text: VTEXT.high };
    return { code: "over", text: VTEXT.over };
  }

  // ================= 판정 방식(설계서 보정 1, 6)
  /* 대표 지표를 고른다. 자산 rNPV가 선급금보다 작으면 도입사 NPV, 전임상과 1상 체결이면 참고 지표(판정 없음), 그 밖에는 구간 판정.
     th: 판정에 쓰는 배분율(추가 적응증이 있으면 포함 값), V: 그 분모, num: 그 분자, up: 시장 조건 선급금, ss: 체결 단계 번호 */
  function judge(th, V, num, up, ss, bands) {
    const v = verdict(th, bands);
    if (!(V > 0)) return { mode: "na", code: "na", text: "자산 rNPV가 0 이하라 계산 불가", band: v, licNPV: V - num };
    if (V < up) return { mode: "licensee", code: "lic", text: "선급금만으로 자산 가치를 넘음. 배분율은 참고값", band: v, licNPV: V - num };
    if (ss <= 1) return { mode: "reference", code: "ref", text: "초기 단계 체결이라 판정 없이 참고 지표로 봄", band: v, licNPV: V - num };
    return { mode: "verdict", code: v.code, text: v.text, band: v, licNPV: V - num, p2: ss === 2 && v.code === "over" };
  }

  // ================= 추가 적응증(설계서 보정 2)
  /* 주 적응증 승인 연도(+지연)에 시작 단계부터 개발하는 추가 적응증의 세전 rNPV와 로열티 PV를 엔진으로 계산해 체결 시점으로 할인하고,
     주 적응증 승인확률을 곱한다(주 적응증이 실패하면 함께 중단된다고 봄). 판매 마일스톤과 개발 마일스톤은 더하지 않는다. */
  const indKey = (a) => [a.indication, a.line || "해당 없음", a.biomarker || "없음"].join("|");
  const AI_RESET = ["pool", "inc", "setting", "recur", "bio", "line", "avail", "target", "treat", "priceRatio", "price", "gtn", "lag", "peak", "loe"];
  function addIndications(X0, eBase, D, market, o) {
    const mode = o.addMode || "none";
    if (mode === "none") return null;
    const r = eBase.disc, V = eBase.rnpv;
    if (mode === "mult") {
      const m = +o.addMult || 0;
      if (!(m > 0)) return null;
      return { mode, items: [{ name: "가치 배수 직접 입력", mult: m, rnpv: null, addV: V * m, addRoy: null }], addV: V * m, mult: m, note: o.addNote || "" };
    }
    const items = [];
    const seen = new Set([indKey(X0)]), dup = [];
    (o.addInd || []).forEach((ai) => {
      if (!ai || !ai.indication || ai.indication === "없음") return;
      const key = indKey({ indication: ai.indication, line: ai.line || "해당 없음", biomarker: ai.biomarker });
      if (seen.has(key)) { dup.push(ai.indication); return; } // 주 적응증이나 앞 항목과 같은 적응증, 차수, 바이오마커
      seen.add(key);
      const ep = D.epi.find((x) => x[0] === ai.indication);
      if (!ep) return;
      const Z = clone(X0);
      Z.indication = ai.indication; Z.ta = ep[19]; Z.line = ai.line || "해당 없음";
      const bmOk = D.biom.some((b) => b[0] === ai.biomarker && (b[0] === "없음" || b[1] === ai.indication));
      Z.biomarker = bmOk ? ai.biomarker : "없음";
      Z.bioName = null; Z.poolBasis = "자동(적응증 기본)"; Z.setting = "표 정의 세팅"; Z.priceSeg = "자동(적응증 기본)";
      for (const rg of E.REGIONS) for (const k of AI_RESET) Z.reg[rg][k] = null;
      const clsSrc = MU.applyCls(Z, X0, ai, D, E);
      Z.stage = ai.stage || "임상 2상"; Z.progress = 0;
      Z.posOv = [null, null, null, null, null]; Z.durOv = [null, null, null, null, null]; Z.costOv = [null, null, null, null, null];
      const lag = +ai.lag || 0, t0 = Math.max(0, eBase.tAppr + lag);
      Z.baseYear = X0.baseYear + t0; Z.tax = 0;
      Z.lic = { upfront: 0, academic: 0, royEndOv: market.royEndOv == null ? null : market.royEndOv, ms: [0, 0, 0, 0, 0, 0],
        sms: [[1e12, 0], [1e12, 0], [1e12, 0]], tiers: market.tiers.map((x) => x.slice()) };
      dropRegions(Z, o.terr); // 지역 가산은 X0.peakMult로 이미 들어 있음
      const e = E.compute(Z, D);
      const df = Math.pow(1 + r, -t0), g = eBase.LOA;
      items.push({ name: ai.indication, clsSrc, line: Z.line, biomarker: Z.biomarker, stage: Z.stage, lag, ta: Z.ta, startYear: Z.baseYear, peak: e.peakTotal, LOA: e.LOA,
        rnpv: e.rnpv, royPVz: e.lic.royPV, df, gate: g, addV: e.rnpv * df * g, addRoy: e.lic.royPV * df * g, treatMiss: E.REGIONS.filter((g) => e.reg[g].treatMiss), zeroPeak: !(e.peakTotal > 0) });
    });
    if (!items.length) return dup.length ? { mode, items, dup, addV: 0, addRoy: 0 } : null;
    return { mode, items, dup, addV: items.reduce((a, x) => a + x.addV, 0), addRoy: items.reduce((a, x) => a + x.addRoy, 0) };
  }

  // ================= 다적응증 병행(설계안 D6, 2026-12-13 승인): S.addInd 적응증을 체결 시점 자산 가치(분모)와 로열티 PV(분자)에 더함
  /* 주 적응증과 같은 단계(단계 미지정 포함)에서 동시에 시작한 적응증만 같은 시험으로 보고 체결 시점 단계와 진행률을 따름.
     시차가 있거나 단계가 다르면 따로 진행하는 시험: 오늘 상태에서 체결까지 지난 시간만큼 적응증 자체의 단계 기간으로 진행시켜 체결 시점의 단계, 진행률, 남은 시차를 구함.
     체결 전에 끝나는 단계의 성공확률(gate)과 체결 전 개발비(pre)는 적응증별로 독립 반영(주 적응증 승인확률은 곱하지 않음). 같은 시험의 현재 단계 비용은 한 번만. 판매, 개발 마일스톤은 더하지 않음. */
  function advance(et, s0, p0, elapsed) {
    let k = s0, left = elapsed, pr = p0;
    while (k < 4) { const rem = et.phases[k].J * (1 - pr); if (left < rem - 1e-9) break; left -= rem; k++; pr = 0; } // 딱 끝나는 시점은 다음 단계 0%
    const J = et.phases[k].J;
    pr = Math.min(1, pr + Math.max(0, left) / J); // 허가심사까지 끝날 시간이면 심사 완료 시점에서 멈춤
    let gate = 1; for (let j = s0; j < k; j++) gate *= et.phases[j].G;
    return { stage: PH[k], progress: pr, gate };
  }
  function parallelIndications(list, S, X0, eBase, D, market, tm, terr) {
    if (!MU || !list || !list.length) return null;
    const r = eBase.disc, items = [];
    list.forEach((a) => {
      const same = !a.stage || a.stage === S.stage, joint = same && !(a.lag > 0), lag0 = joint ? 0 : a.lag || 0;
      const el = tm.T - tm.extra - lag0; // 이 적응증 시험이 시작된 뒤 체결까지 지난 시간(음수면 아직 시작 전)
      let et; try { const t = MU.scen(S, D, joint ? Object.assign({}, a, { stage: null, progress: null, lag: 0 }) : Object.assign({}, a, { lag: lag0, separate: true }), E); dropRegions(t.Z, terr); et = E.compute(t.Z, D, { noDelay: true, noSens: true }); et.Z = t.Z; } catch (er) { items.push({ name: a.indication, err: er.message }); return; }
      let gate = 1, a2;
      if (joint) { for (let j = tm.s0; j < tm.engStage; j++) gate *= et.phases[j].G; a2 = Object.assign({}, a, { stage: null, progress: null, lag: 0 }); }
      else { const st = advance(et, PH.indexOf(et.Z.stage), et.Z.progress, Math.max(0, el)); gate = st.gate; a2 = Object.assign({}, a, { stage: st.stage, progress: st.progress, lag: Math.max(0, -el), separate: true }); }
      const pre = el > 0 ? preDeal(et, el).riskPV * Math.pow(1 + r, -lag0) : 0;
      const { Z, lag, shared, clsSrc } = MU.scen(X0, D, a2, E);
      dropRegions(Z, terr);
      Z.tax = 0;
      Z.lic = { upfront: 0, academic: 0, royEndOv: market.royEndOv == null ? null : market.royEndOv, ms: [0, 0, 0, 0, 0, 0],
        sms: [[1e12, 0], [1e12, 0], [1e12, 0]], tiers: market.tiers.map((x) => x.slice()) };
      let e; try { e = E.compute(Z, D); } catch (er) { items.push({ name: a.indication, err: er.message }); return; }
      const df = Math.pow(1 + r, -lag);
      items.push({ name: a.indication, line: Z.line, biomarker: Z.biomarker, stage: Z.stage, progress: Z.progress, lag: a.lag || 0, lagAtDeal: lag, shared, clsSrc, pre, ta: Z.ta, startYear: Z.baseYear,
        peak: e.peakTotal, LOA: e.LOA, rnpv: e.rnpv, royPVz: e.lic.royPV, df, gate, addV: e.rnpv * df * gate, addRoy: e.lic.royPV * df * gate, treatMiss: E.REGIONS.filter((g) => e.reg[g].treatMiss), zeroPeak: !(e.peakTotal > 0) });
    });
    const ok = items.filter((x) => !x.err);
    if (!ok.length) return null;
    return { mode: "parallel", items: ok, errs: items.filter((x) => x.err), pre: ok.reduce((a, x) => a + x.pre, 0), addV: ok.reduce((a, x) => a + x.addV, 0), addRoy: ok.reduce((a, x) => a + x.addRoy, 0) };
  }

  // ================= 격차 분해(설계서 보정 1)
  /* 가정 하나만 바꿨을 때의 배분율과, 목표 배분율에 닿으려면 필요한 단일 가정 값(이분법). 앱 계산값. */
  function gapTable(X0, eBase, D, market, extra0, tm, thetaT, set, ld, add, thetaBase) {
    const th = (Y) => { const e = runDeal(Y, market, extra0); return e.rnpv > 0 ? e.lic.pre / e.rnpv : null; };
    const rows = [{ key: "base", name: "현행", theta: thetaBase }];
    { const Y = clone(X0); Y.discOv = ld; rows.push({ key: "disc", name: "할인율 " + (eBase.disc * 100).toFixed(2) + "% → " + (ld * 100).toFixed(2) + "%(도입사 WACC)", theta: th(Y) }); }
    { const Y = clone(X0); scalePeaks(Y, 1 + set.gapUplift); rows.push({ key: "uplift", name: "기타 지역 매출 +" + Math.round(set.gapUplift * 100) + "%(시험값)", theta: th(Y) }); }
    if (add) rows.push({ key: "add", name: "추가 적응증 포함", theta: add.theta });
    // 목표에 필요한 값
    const need = [];
    const bis = (f, lo, hi, n = 50) => { for (let i = 0; i < n; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2; };
    // 1) 잔여 단계 PoS 배수
    const k0 = tm.engStage, G = eBase.phases.map((p) => p.G);
    const posAt = (m) => { const Y = clone(X0); for (let k = k0; k < 5; k++) Y.posOv[k] = Math.min(0.99, G[k] * m); return th(Y); };
    const mMax = Math.max(...G.slice(k0).map((g) => 0.99 / g));
    const fPos = (m) => { const t = posAt(m); return t == null ? -1 : t - thetaT; };
    if (thetaBase != null && thetaBase > thetaT) {
      if (fPos(mMax) > 0) need.push({ key: "pos", name: "잔여 단계 PoS 배수", value: null, text: "모든 단계 99%로도 목표에 못 미침" });
      else { const m = bis(fPos, 1, mMax); const Y = clone(X0); for (let k = k0; k < 5; k++) Y.posOv[k] = Math.min(0.99, G[k] * m); const eY = E.compute(Y, D);
        need.push({ key: "pos", name: "잔여 단계 PoS 배수", value: m, text: "승인확률 " + (eBase.LOA * 100).toFixed(1) + "% → " + (eY.LOA * 100).toFixed(1) + "%" }); }
      // 2) 할인율
      const dAt = (rr) => { const Y = clone(X0); Y.discOv = rr; const t = th(Y); return t == null ? -1 : t - thetaT; };
      if (dAt(0.005) > 0) need.push({ key: "disc", name: "할인율", value: null, text: "0.5%로 낮춰도 목표에 못 미침" });
      else { const rr = bis((x) => -dAt(x), 0.005, eBase.disc); need.push({ key: "disc", name: "할인율", value: rr, text: (eBase.disc * 100).toFixed(2) + "% → " + (rr * 100).toFixed(2) + "%" }); }
    }
    return { rows, need };
  }

  // ================= 입력 검사: 범위를 벗어난 값은 결과를 내지 않고 이유를 알림
  function checkInputs(S, o) {
    const bad = (m) => { throw new Error("입력값을 확인하세요. " + m); };
    const rng = (v, lo, hi, nm, u) => { if (v == null || v === "") return; if (typeof v !== "number" || !isFinite(v) || v < lo || v > hi) bad(nm + " 허용 범위: " + u + "."); };
    E.checkScenario(S); // 시나리오 값(진행률, 성공확률, 점유율, 비율, 계수)은 엔진과 같은 검사
    rng(o.licenseeDisc, 0, 1, "도입사 할인율", "0~100%"); rng(o.alpha, 0, 1, "단계 내 체결 위치", "0~100%");
    rng(o.academic, 0, 1, "원개발자 등 배분 비율", "0~100%"); rng(o.loProb, 0, 1, "기술이전 성사확률", "0~100%"); rng(o.exUplift, 0, 10, "지역 매출 가산", "0% 이상");
    rng(o.theta, 0, 1, "목표 배분율", "0~100%"); rng(o.devShare, 0, 1, "도입사 개발비 부담 비율", "0~100%"); rng(o.launchShare, 0, 1, "도입사 출시비 부담 비율", "0~100%");
    const t = o.termsOv;
    if (t) { rng(t.up, 0, 1e7, "선급금", "0 이상"); rng(t.tot, 0, 1e7, "총액", "0 이상"); if (t.up != null && t.tot != null && t.up > t.tot) bad("선급금이 총액보다 큽니다."); }
  }

  // ================= 전체 실행
  /* S: rNPV 시나리오, D: RNPV_DATA, DEALS: LO_DEALS.deals, o: 옵션
     o = { target, type:'during'|'after', alpha, scope, lrReg, leType, yearFrom, level:'q1'|'med'|'q3', dealMod, theta, bands,
           academic, royEnd, exUplift, licenseeDisc, termsOv:{up,tot,ms,sms,tiers}, discoveryYears, set:{...} } */
  function run(S0, D, DEALS, o) {
    const set = { ...SETTINGS, ...(o.set || {}) };
    if (o.thetaPreset === "filing") { set.thetaEarly = set.thetaFiling[0]; set.thetaLate = set.thetaFiling[1]; }
    const S = clone(S0);
    checkInputs(S, o);
    const parDup = MU && MU.dups ? MU.dups(S.addInd, D, S) : [];
    const parList = MU ? MU.clean(S.addInd, D, S) : []; delete S.addInd; // 다적응증(병행)은 아래에서 따로 계산
    dropRegions(S, o.terr); // 권리 지역에서 뺀 지역
    if (o.exUplift) S.peakMult = (S.peakMult || 1) * (1 + o.exUplift); // 엔진 밖 지역 매출 가산(선택). 시나리오 배수와 한 번씩만 곱해짐
    // 지역 한정 거래인데 넘기는 지역을 고르지 않으면 분모를 정할 수 없어 판정, 배분율, 가치 하한을 내지 않음
    const nTerr = o.terr ? E.REGIONS.filter((rg) => o.terr[rg]).length : E.REGIONS.length;
    const terrOpen = nTerr === 0 || (o.scope === "regional" && nTerr === E.REGIONS.length);
    const tm = timing(S, D, o);
    const X = dealScenario(S, tm);
    // 도입사 부담 비율: 체결 후 개발비와 출시비 중 도입사가 내는 몫만 자산 가치(분모)에서 뺌. 100%면 종전과 같음
    const dS = o.devShare == null ? 1 : o.devShare, lS = o.launchShare == null ? 1 : o.launchShare, Xf = dS < 1 || lS < 1 ? clone(X) : null;
    if (Xf) { X.costFactor *= dS; X.costOv = X.costOv.map((v) => (v == null || v === "" ? v : v * dS)); X.launchCost *= lS; }
    const X0 = clone(X); X0.tax = 0;
    const eBase = E.compute(X0, D); // 기술이전 시점 세전 자산 rNPV
    const V = eBase.rnpv;
    const maxRev = Math.max(...eBase.years.map((y) => y.rev));
    // 단계 진행 중 0% 지점은 직전 단계 결과 확인 후와 같은 시점이므로 같은 체결 단계(표본, 구성비, 목표 배분율)를 씀
    const ssD = !tm.after && tm.alpha === 0 && tm.ss > 0 ? tm.ss - 1 : tm.ss;
    const dealStage = DEAL_STAGE[ssD];
    const dealMod = o.dealMod || RNPV_TO_DEAL_MOD[S.modality] || "Small Molecule";
    const compsAt = (st) => findComps(DEALS, { dealStage: st, mod: dealMod, area: o.dealArea || taToArea(S.ta), scope: o.scope || "global",
      lrReg: o.lrReg, leType: o.leType, yearFrom: o.yearFrom, kind: o.kind });
    const comps = compsAt(dealStage);
    const w = !tm.after && tm.ss > 0 && tm.alpha > 0 ? Math.min(1, tm.alpha / SETTINGS.blendAt) : 1;
    let mix = null;
    if (w < 1) { const pst = DEAL_STAGE[tm.ss - 1], prev = compsAt(pst); if (comps.sample.length && prev.sample.length) mix = stageMix(w, comps, prev, dealStage, pst); }
    const src = mix || { up: comps.up, tot: comps.tot, rates: comps.roy.rates, btg: BTG_UP[dealStage][0], comp: null }; // 계약 조건에 쓰는 분위, 요율, 구성비
    const byStage = (a, b) => (mix ? mixLin(w, ssD <= 1 ? a : b, tm.ss - 1 <= 1 ? a : b) : ssD <= 1 ? a : b); // 체결 단계별 배분율(1상 이하 a, 2상 이후 b)
    const li = LV[o.level || "med"];
    const engStage1 = tm.engStage + 1;
    // 선급금 기준: 유사 거래 분위(기본) 또는 총액 × Venture Valuation 2021 체결 단계 비중(신고서 관행, 절반 적용 선택)
    const btg = BTG_UP[dealStage], upMode = o.upMode || "comps";
    const upUse = upMode === "comps" ? src.up[li] : src.tot[li] * src.btg * (upMode === "btgHalf" ? 0.5 : 1);
    let market = allocate(upUse, src.tot[li], dealStage, engStage1, maxRev, src.rates, set, src.comp);
    market.upMode = upMode; market.btgShare = src.btg; market.btgId = btg[1] + (mix ? ", " + BTG_UP[mix.prevStage][1] : "");
    if (o.termsOv) market = { ...market, ...o.termsOv };
    const extra0 = { D, academic: 0, royEnd: o.royEnd };
    const eM = runDeal(X0, market, extra0);
    const L = eM.lic;
    const num = L.pre, okV = V > 0 && !terrOpen, theta = okV ? num / V : null;
    // 판매 마일스톤 제외 배분율(설계서 C8, 신고서는 판매 마일스톤을 대체로 제외)
    const thetaNoSm = okV ? (num - L.smPV) / V : null;
    const thetaT = o.theta != null ? o.theta : byStage(set.thetaEarly, set.thetaLate); // 목표 배분율
    // 오늘 기준 기대가치 두 기준: 시장 조건 수취액, 자산 가치 × 목표 배분율. 배분율이 100%를 넘으면 시장 조건은 자산 가치로 뒷받침되지 않으므로 가치 기준을 대표값으로 씀
    const today = (num1, V1, cost) => { const f = tm.P * Math.pow(1 + eBase.disc, -tm.T); return { mkt: !okV ? null : f * num1 - cost, val: !okV || !(V1 > 0) ? null : f * thetaT * V1 - cost }; };
    const rep = (th, d) => (th != null && th > 1 && d.val != null ? { v: d.val, basis: "value" } : { v: d.mkt, basis: "market" });
    if (o.lite) { const dv = devBeforeDeal(tm);
      const liteDV = (n1, V1, cost) => { const a = today(n1, V1, cost), b = today(n1 - L.smPV, V1, cost); return { DV0: a.mkt, DV0noSm: b.mkt, rep: rep(V1 > 0 ? n1 / V1 : null, a), repNoSm: rep(V1 > 0 ? (n1 - L.smPV) / V1 : null, b) }; };
      const pa = parallelIndications(parList, S, X0, eBase, D, Object.assign({ royEndOv: o.royEnd == null ? null : o.royEnd }, market), tm, o.terr);
      if (pa) { const V2 = V + pa.addV, n2 = num + pa.addRoy;
        return { V: V2, theta: V2 > 0 && !terrOpen ? n2 / V2 : null, thetaNoSm: V2 > 0 && !terrOpen ? (n2 - L.smPV) / V2 : null, terms: market, pv: n2, smPV: L.smPV, disc: eBase.disc, peakSum: eBase.peakTotal + pa.items.reduce((a, x) => a + x.peak, 0),
          ...liteDV(n2, V2, dv.riskPV + pa.pre) }; }
      return { V, theta, thetaNoSm, terms: market, pv: num, smPV: L.smPV, disc: eBase.disc, peakSum: eBase.peakTotal,
      ...liteDV(num, V, dv.riskPV) }; }
    // 도입사가 내지 않는 체결 후 비용(위험조정 PV)과 전액 부담으로 볼 때의 배분율
    let costShare = null;
    if (Xf) { Xf.tax = 0; const f = E.compute(Xf, D), c = (e) => e.model.reduce((a, p) => a + p.K, 0) + e.N8r; costShare = { dev: dS, launch: lS, retained: c(f) - c(eBase), Vfull: f.rnpv, thetaFull: f.rnpv > 0 && !terrOpen ? num / f.rnpv : null }; }
    // 넘기는 지역의 피크매출 비중(비용 분담률을 정할 때 참고)
    let terrShare = null;
    if (o.terr && nTerr > 0 && nTerr < E.REGIONS.length) { const Z = clone(S0); delete Z.addInd; const e = E.compute(Z, D, { noDelay: true, noSens: true }), s = (f) => E.REGIONS.filter(f).reduce((a, g) => a + e.reg[g].peak, 0), t = s(() => true); terrShare = t > 0 ? s((g) => o.terr[g]) / t : null; }
    const tAuto = o.mech ? null : tgtOfBio(S.biomarker), sameTgt = sameTarget(DEALS, o.mech || tAuto, { kind: o.kind, dealStage, mod: dealMod, auto: !o.mech });
    const neg = V < 0 ? E.compute(X0, D, { scen: true }).neg : null; // 음수인 이유, 중단 시 값, 손익분기 피크매출
    // 유사 거래 오차범위(설계서 C1). 표본 유형 선택에 맞는 백테스트 값을 씀
    const bt = o.kind === "license" ? BACKTEST.license : BACKTEST.all;
    const errBand = { upLo: market.up / bt.up, upHi: market.up * bt.up, totLo: market.tot / bt.tot, totHi: market.tot * bt.tot, upMult: bt.up, totMult: bt.tot, bt,
      recUpLo: market.up * bt.recent.up[0], recUpHi: market.up * bt.recent.up[2], recTotLo: market.tot * bt.recent.tot[0], recTotHi: market.tot * bt.recent.tot[2] };
    // 보조 지표
    const X1 = clone(X);
    const eTax = runDeal(X1, market, { D, academic: o.academic || 0, royEnd: o.royEnd });
    const thetaPost = eTax.rnpv > 0 ? eTax.lic.value / eTax.rnpv : null;
    const ld = o.licenseeDisc != null ? o.licenseeDisc : set.licenseeDisc;
    const eLe = runDeal(X0, market, extra0, (Y) => { Y.discOv = ld; });
    const thetaLe = eLe.rnpv > 0 ? eLe.lic.pre / eLe.rnpv : null;
    // 가치 기준 조건(목표 배분율 thetaT)
    const pvFixed = market.up + L.msPV + L.smPV; // 배율 k 를 곱하는 부분
    const k = pvFixed > 0 && !terrOpen ? (thetaT * V - L.royPV) / pvFixed : null;
    const value = k != null && k > 0 ? scaleTerms(market, k) : null;
    const eV = value ? runDeal(X0, value, extra0) : null;
    // 가치 하한 두 기준: 학계(Frei 2016 33/40%)와 증권신고서 관행(40/50%). 로열티를 뺀 고정 지급에만 배율을 곱함
    const floorAt = (th, Va, roy) => { const kk = pvFixed > 0 && !terrOpen ? (th * Va - roy) / pvFixed : null; return { theta: th, k: kk, up: kk > 0 ? market.up * kk : null, tot: kk > 0 ? market.tot * kk : null }; };
    const floors = { acad: floorAt(byStage(SETTINGS.thetaEarly, SETTINGS.thetaLate), V, L.royPV), filing: floorAt(byStage(set.thetaFiling[0], set.thetaFiling[1]), V, L.royPV) };
    // 내재 피크매출(시장 조건 고정, 지역별 피크 동일 배율)
    const peakSum = eBase.peakTotal;
    const implied = (tt) => {
      const f = (m) => { const Y = clone(X0); scalePeaks(Y, m); const r = runDeal(Y, market, extra0); return r.lic.pre - tt * r.rnpv; };
      let lo = 0.01, hi = 1, fh = f(hi);
      while (fh > 0 && hi < 1e4) { hi *= 2; fh = f(hi); }
      if (fh > 0) return null;
      if (f(lo) < 0) return { mult: lo, peak: lo * peakSum, below: true };
      for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
      const m = (lo + hi) / 2; return { mult: m, peak: m * peakSum };
    };
    const imp = terrOpen ? null : implied(thetaT);
    const impAlt = terrOpen ? null : implied(thetaT === set.thetaEarly ? set.thetaLate : set.thetaEarly);
    // 추가 적응증
    const mkR = Object.assign({ royEndOv: o.royEnd == null ? null : o.royEnd }, market);
    const ad = parList.length ? parallelIndications(parList, S, X0, eBase, D, mkR, tm, o.terr) : addIndications(X0, eBase, D, mkR, o);
    let add = null;
    if (ad && !(ad.items && !ad.items.length)) {
      const addRoy = ad.mode === "mult" ? L.royPV * ad.mult : ad.addRoy;
      const Vall = V + ad.addV, numAll = num + addRoy;
      add = { ...ad, addRoy, V: Vall, num: numAll, theta: Vall > 0 && !terrOpen ? numAll / Vall : null, big: ad.mode !== "parallel" && ad.addV > V };
    }
    const thJ = add ? add.theta : theta, VJ = add ? add.V : V, numJ = add ? add.num : num;
    const judgeR = terrOpen ? { mode: "na", ...VTERR(), band: VTERR(), licNPV: null } : judge(thJ, VJ, numJ, market.up, ssD, o.bands || set.bands);
    // 추가 적응증을 포함한 가치 하한(병기): 분모와 로열티 몫에 추가 적응증을 더함
    const valueAdd = add && add.addV ? floorAt(thetaT, add.V, L.royPV + add.addRoy) : null;
    const gap = okV ? gapTable(X0, eBase, D, market, extra0, tm, thetaT, set, ld, add, theta) : null;
    if (gap && imp) gap.need.unshift({ key: "peak", name: "피크매출 배수", value: imp.mult, text: "합산 피크 " + Math.round(peakSum).toLocaleString("en-US") + " → " + Math.round(imp.peak).toLocaleString("en-US") });
    // 오늘 기준 기대가치
    const r = eBase.disc;
    const dev = devBeforeDeal(tm);
    const par = add && add.mode === "parallel"; // 병행 다적응증은 로열티를 함께 받고 체결 전 개발비도 함께 씀
    if (par) dev.addPV = add.pre;
    const cost0 = dev.riskPV + (par ? add.pre : 0), dvT = today(num + (par ? add.addRoy : 0), par ? add.V : V, cost0), dvR = rep(thJ, dvT);
    const DV0 = dvT.mkt, ac0 = o.academic || 0;
    // 대표값(세전, 원개발자 배분 전)과 배분 후 값. 배분은 수취액에만 적용
    const DV0rep = { v: dvR.v, basis: dvR.basis, value: dvT.val, cost: cost0, net: dvR.v == null ? null : (dvR.v + cost0) * (1 - ac0) - cost0, academic: ac0 };
    // 설계서 C9: 시장 조건 수취액으로 계산하므로 자산 가치가 0 이하이거나 선급금보다 작으면 실현 근거가 약함
    const dv0Warn = terrOpen ? "권리 지역을 고르면 계산함" : !(V > 0) ? "자산 rNPV가 0 이하라 산출 근거 없음" : V < market.up ? "자산 rNPV가 선급금보다 작아 이 기대가치는 시장 조건이 그대로 성사된다는 가정에서만 성립" : null;
    // 현재 매출 가정에서 도달하지 못하는 판매 마일스톤(첫 도달 연도 없음)
    const missSm = L.sm.filter((s) => s.amt > 0 && s.firstYear === "미달성").reduce((a, s) => a + s.amt, 0);
    const reach = { miss: missSm, tot: market.tot - missSm };
    const eToday = (() => { const Z = clone(S); Z.tax = 0; return E.compute(Z, D); })();
    const res = {
      settings: set, timing: tm, ssD, terrOpen, dealStage, dealStageLabel: DEAL_STAGE_LABEL[dealStage], dealMod, comps, mix, src, level: o.level || "med",
      V, maxRev, peakSum, disc: r, approvalProb: eBase.LOA,
      market: { terms: market, lic: L, pv: num, ratioToTotal: market.tot > 0 ? num / market.tot : null },
      theta, verdict: terrOpen ? VTERR() : verdict(theta, o.bands || set.bands), thetaPost: terrOpen ? null : thetaPost, verdictPost: terrOpen ? VTERR() : verdict(thetaPost, o.bands || set.bands),
      postDetail: terrOpen ? { recv: null, rnpv: null } : { recv: eTax.lic.value, rnpv: eTax.rnpv }, thetaLe: terrOpen ? null : thetaLe, verdictLe: terrOpen ? VTERR() : verdict(thetaLe, o.bands || set.bands), leDetail: terrOpen ? { recv: null, rnpv: null, disc: ld } : { recv: eLe.lic.pre, rnpv: eLe.rnpv, disc: ld },
      thetaTarget: thetaT, k, floors, valueAdd, thetaNoSm, reach, addDup: parDup.concat(ad && ad.dup ? ad.dup : []), errBand, value: value ? { terms: value, lic: eV.lic, pv: eV.lic.pre } : null,
      costShare, terrShare, sameTgt, neg, royTooHigh: V > 0 && k != null && k <= 0, vNonPos: !(V > 0),
      implied: imp, impliedAlt: impAlt, add, judge: judgeR, gap, DV0, DV0rep, dv0Warn, devBefore: dev, rnpvTodayPre: eToday.rnpv, rnpvToday: tm.e0.rnpv,
    };
    // 설계서 D4: 보수(피크 -20%, 할인율 +2%p, 1사분위, 판매 마일스톤 제외), 중립(현재 입력), 낙관(피크 +20%, 할인율 -2%p, 3사분위)
    if (!o.noScen) {
      const sc = (name, pm, dr, lv, noSm) => { const S3 = clone(S0); S3.peakMult = (S0.peakMult || 1) * pm; if (dr != null) S3.discOv = dr;
        const z = run(S3, D, DEALS, { ...o, level: lv, lite: true, noScen: true });
        return { name, peakMult: pm, disc: z.disc, level: lv, noSm, V: z.V, up: z.terms.up, tot: z.terms.tot, totNoSm: z.terms.tot - z.terms.sms.reduce((a, x) => a + x[1], 0),
          pv: noSm ? z.pv - z.smPV : z.pv, theta: noSm ? z.thetaNoSm : z.theta, DV0: noSm ? z.DV0noSm : z.DV0, rep: noSm ? z.repNoSm : z.rep, peakSum: z.peakSum }; };
      res.scen = [sc("보수", 0.8, E.scenDisc(r, 1), "q1", true), sc("중립", 1, null, o.level || "med", false), sc("낙관", 1.2, E.scenDisc(r, -1), "q3", false)];
    }
    res.schedule = schedule(res, S, X0, market, extra0, tm, eM, eToday);
    res.pnl = pnl(res, S, tm, o);
    res.pnl.block = bridgeBlock(terrOpen, VJ, thJ);
    return res;
  }

  // 공모가 연결을 막는 경우: 순이익이 시장 조건에서 나오는데 그 조건을 자산 가치가 뒷받침하지 못함
  function bridgeBlock(terrOpen, V, th) {
    if (terrOpen) return "넘기는 권리 지역을 고르면 산출함";
    if (!(V > 0)) return "자산 rNPV가 0 이하라 시장 사례 조건을 뒷받침할 가치가 없어 시가총액을 산출하지 않음";
    if (th > 1) return "배분율이 100%를 넘어(라이선서 수취액이 자산 가치보다 큼) 시가총액을 산출하지 않음. 계약 조건을 가치 기준으로 낮추거나 매출 가정의 근거를 보완해야 함";
    return null;
  }

  // 엔진 결과 e에서 기준일부터 ext년(엔진 시간축)까지 쓴 개발비와 출시 준비비. 지출 시점 단계의 도달 확률로 가중
  function preDeal(e, ext) {
    const m = e.model;
    let riskPV = 0, nomPV = 0, launchPV = 0; const byYear = {};
    const put = (y, c, H, launch) => {
      riskPV += c * H * y.df; nomPV += c * y.df; if (launch) launchPV += c * H * y.df;
      const cy = calYear(y.year), b = (byYear[cy] = byYear[cy] || { nom: 0, exp: 0 }); // 연도 배분: 엔진 1년 구간의 시작 달력연도
      b.nom += c; b.exp += c * H;
    };
    const L0 = e.B15 - 3, rate = e.launchRate; // 출시 준비비: 미국 출시 전 3년 균등
    e.years.forEach((y) => m.forEach((p) => {
      if (p.E === 0) return;
      const end = Math.min(p.G, ext), ov = Math.max(0, Math.min(y.t + 1, end) - Math.max(y.t, p.F));
      if (ov > 0) put(y, (p.I * ov) / p.E, p.H, false);
      const lv = Math.max(0, Math.min(y.t + 1, end, e.B15) - Math.max(y.t, p.F, L0));
      if (lv > 0 && rate > 0) put(y, rate * lv, p.H, true);
    }));
    return { riskPV, nomPV, launchPV, byYear };
  }

  // 기술이전 전까지 라이선서가 쓰는 개발비와 출시 준비비(현재 시점 엔진, 위험조정 PV 와 연도별 명목)
  const devBeforeDeal = (tm) => preDeal(tm.e0, tm.T - tm.extra);

  // ================= 모듈 D: 수취 일정
  function schedule(res, S, X0, t, extra0, tm, eM, eToday) {
    const L = eM.lic, base = X0.baseYear, LOA = eM.LOA, P = tm.P;
    const rows = [];
    const add = (year, item, nom, prob) => { if (!nom) return; rows.push({ year: calYear(year), item, nom, exp: nom * prob }); };
    add(base, "선급금", t.up, P);
    L.ms.forEach((x) => { if (x.inc && x.amt) add(base + x.t, x.name + " 마일스톤", x.amt, P * x.p); });
    eM.years.forEach((y, i) => {
      const ly = L.years[i];
      if (ly.smPay) add(y.year, "판매 마일스톤", ly.smPay, P * LOA);
      if (ly.roy) add(y.year, "로열티", ly.roy, P * LOA);
    });
    const byYear = {};
    rows.forEach((r) => { const b = (byYear[r.year] = byYear[r.year] || { year: r.year, items: [], nom: 0, exp: 0 }); if (!b.items.includes(r.item)) b.items.push(r.item); b.nom += r.nom; b.exp += r.exp; });
    const years = Object.values(byYear).sort((a, b) => a.year - b.year);
    const totNom = rows.reduce((a, r) => a + r.nom, 0), totExp = rows.reduce((a, r) => a + r.exp, 0);
    // 중단 시나리오별 누적 수취액(성공 경로 명목)
    const stops = [];
    let cum = t.up;
    const msOrd = L.ms.filter((x) => x.inc && x.amt);
    const stopNames = ["임상 1상", "임상 2상", "임상 3상", "허가심사(NDA/BLA)"];
    stops.push({ at: "체결 후 다음 마일스톤 전 중단", cum });
    msOrd.forEach((x) => { cum += x.amt; const nm = x.name.indexOf("진입") > 0 ? x.name.replace(" 진입", "") + " 진입 후 중단" : x.name.indexOf("신청") >= 0 ? "허가 신청 후 승인 실패" : null; if (nm) stops.push({ at: nm, cum }); });
    stops.push({ at: "승인 후 전 기간 판매", cum: totNom });
    // 제품 매출 곡선(성공 경로, 지역별)
    const sales = eM.years.map((y) => ({ year: calYear(y.year), us: y.sUS, eu: y.sEU, kr: y.sKR, rev: y.rev })).filter((y) => y.rev > 0.01);
    return { rows, years, totNom, totExp, stops, sales, peakYear: sales.reduce((a, y) => (y.rev > a.rev ? y : a), { rev: 0 }) };
  }

  // ================= 모듈 D: 라이선서 자산 단위 손익
  /* 신고서 관행 반영(2026-12-14): 판매 마일스톤은 기본 제외(o.pnlSm=true면 포함), L/O 체결 지연(o.loDelay 년, 수취만 뒤로 이동),
     L/O 성사확률(o.loProb, 기대값 표의 기술료수익에만 곱함). 체결 전 자체 개발비는 지연과 무관하게 현재 일정 유지(보수적). */
  function pnl(res, S, tm, o) {
    const sch = res.schedule, dev = res.devBefore.byYear;
    const ac = o.academic || 0, tax = S.tax, nolOn = o.nol !== false;
    const smOn = !!o.pnlSm, dly = Math.max(0, Math.round(o.loDelay || 0)), pLO = o.loProb == null ? 1 : o.loProb;
    const rows = sch.rows.filter((r) => smOn || r.item !== "판매 마일스톤");
    const rev = {}; // 지연 반영 달력 연도별 [명목, 기대값(성사확률 제외)]
    rows.forEach((r) => { const y = r.year + dly; rev[y] = rev[y] || { nom: 0, exp: 0, up: [0, 0], roy: [0, 0] }; if (r.item === "로열티") { rev[y].roy[0] += r.nom; rev[y].roy[1] += r.exp; } rev[y].nom += r.nom; rev[y].exp += r.exp; if (r.item === "선급금") { rev[y].up[0] += r.nom; rev[y].up[1] += r.exp; } });
    const up = res.market.terms.up, upYear = calYear(S.baseYear + tm.T) + dly;
    const spread = o.upfrontSpread || 0; // 선급금 기간 안분(년), 0이면 일시 인식
    const recog = {};
    for (let i = 0; i < spread; i++) recog[upYear + i] = (recog[upYear + i] || 0) + up / spread;
    const list = [...new Set([...Object.keys(dev).map(Number), ...Object.keys(rev).map(Number), ...Object.keys(recog).map(Number)])].sort((a, b) => a - b);
    const mk = (kind) => {
      let nol = 0;
      const ki = kind === "nom" ? 0 : 1, pf = kind === "nom" ? 1 : pLO;
      return list.map((yr) => {
        const s = rev[yr];
        let rv = s ? s[kind] : 0;
        if (spread > 0) rv = rv - (s ? s.up[ki] : 0) + (recog[yr] || 0) * (kind === "nom" ? 1 : tm.P);
        rv *= pf;
        const acad = -rv * ac;
        const dv = -(dev[yr] ? dev[yr][kind] : 0);
        const op = rv + acad + dv;
        let tx;
        if (nolOn) { if (op < 0) { nol += -op; tx = 0; } else { const use = Math.min(nol, op); nol -= use; tx = -(op - use) * tax; } } else tx = -Math.max(0, op) * tax;
        const net = op + tx, roy = s ? s.roy[ki] * pf : 0;
        // 반복 이익 = 순손익(흑자일 때) × 로열티 비중. 나머지는 선급금과 마일스톤에서 나온 일회성 이익
        return { year: yr, rev: rv, acad, dev: dv, op, tax: tx, net, roy, netRec: net > 0 && rv > 0 ? net * Math.min(1, roy / rv) : 0 };
      });
    };
    const fx = S.fx;
    return { nom: mk("nom"), exp: mk("exp"), fx, krw: (v) => (v * fx) / 100, smOn, delay: dly, loProb: pLO };
  }

  /* 공모가 연결(신고서 관행): 목표연도(또는 연속 n개년) 확률 가중 순이익을 연 할인율로 평가 시점까지 할인해 평균하고 PER을 곱함.
     b = { target, years, disc, valYear, per, ipoDisc }. P.block이 있으면 시가총액을 내지 않고 이유만 돌려줌. 금액은 USD 백만, 억원 환산은 fx(원/달러) 사용. */
  const BRIDGE_LOSS = "목표연도 순손익이 0 이하라 PER을 곱할 이익이 없어 시가총액을 산출하지 않음";
  function bridge(P, b, fx) {
    const rows = P.exp, n = Math.max(1, Math.round(b.years || 1)), r = b.disc == null ? BRIDGE_REF.disc : b.disc;
    const items = [];
    for (let i = 0; i < n; i++) {
      const yr = b.target + i, x = rows.find((z) => z.year === yr), net = x ? x.net : 0, per = yr - b.valYear;
      items.push({ year: yr, net, rec: (x ? x.netRec : 0) * Math.pow(1 + r, -per), period: per, df: Math.pow(1 + r, -per), pv: net * Math.pow(1 + r, -per) });
    }
    const pvAvg = items.reduce((a, x) => a + x.pv, 0) / n;
    const recAvg = items.reduce((a, x) => a + x.rec, 0) / n, onceAvg = pvAvg - recAvg; // 반복 이익(로열티)과 일회성 이익(선급금, 마일스톤)
    const block = P.block || (pvAvg <= 0 ? BRIDGE_LOSS : null);
    const value = b.per && !block ? pvAvg * b.per : null, ipo = value != null ? value * (1 - (b.ipoDisc || 0)) : null;
    const eok = (v) => (v == null ? null : (v * fx) / 100);
    return { items, n, disc: r, pvAvg, recAvg, onceAvg, block, value, ipo, valueRecKRW: value == null ? null : eok(recAvg * b.per), valueOnceKRW: value == null ? null : eok(onceAvg * b.per), valueAdjKRW: value == null ? null : eok(recAvg * b.per + onceAvg), pvAvgKRW: eok(pvAvg), valueKRW: eok(value), ipoKRW: eok(ipo), ref: BRIDGE_REF };
  }

  // ================= 기술이전 시점별 비교
  function compareStages(S, D, DEALS, o) {
    const s0 = PH.indexOf(S.stage), out = [];
    for (let ss = s0; ss <= 4; ss++) {
      const oo = { ...o, target: ss, type: "during", alpha: ss === s0 ? Math.max(o.alpha || 0.5, S.progress) : (o.alpha == null ? 0.5 : o.alpha), theta: null, termsOv: null };
      try {
        const r = run(S, D, DEALS, oo);
        out.push({ stage: PH[ss], label: r.timing.label, T: r.timing.T, P: r.timing.P, up: r.market.terms.up, tot: r.market.terms.tot, n: r.comps.sample.length,
          sameTheta: r.DV0 == null ? null : r.timing.P * SETTINGS.thetaLate * (r.add && r.add.mode === "parallel" ? r.add.V : r.V) * Math.pow(1 + r.disc, -r.timing.T) - r.DV0rep.cost, // 배분율을 40%로 고정한 오늘 기대가치
          level: r.comps.level, theta: r.theta, verdict: r.verdict, judge: r.judge, DV0: r.DV0, rep: r.DV0rep, valueUp: r.value ? r.value.terms.up : null });
      } catch (e) { out.push({ stage: PH[ss], error: e.message }); }
    }
    return out;
  }

  /* 가치 연결: 체결 시점 세전 자산 가치(배분율의 분모)에서 평가 기준일 세후 자산 rNPV까지의 단계별 금액.
     앞의 네 줄은 산식 그대로이고, 비용 분담, 도출 기간, 지역은 해당할 때만 줄이 생긴다. 남는 금액은 연 단위 계산 차이.
     res: run 결과, S0: run에 넣은 입력, asset: 자산 가치 화면의 주 적응증 rNPV */
  function link(res, S0, D, DEALS, o, asset) {
    const tm = res.timing, rows = [], C = {};
    const chain = (z) => { const t = z.timing, f = t.P * Math.pow(1 + z.disc, -t.T); return { f, at: f * z.V, dev: z.devBefore.riskPV, ret: z.costShare ? z.costShare.retained * f : 0 }; };
    const a = chain(res);
    C.V = res.V; C.P = tm.P; C.T = tm.T; C.disc = res.disc; C.atP = tm.P * res.V; C.at = a.at; C.dev = -a.dev; C.ret = -a.ret; C.dsc = 0;
    if (tm.extra) { const Z = clone(S0); delete Z.addInd; const b = chain(run(Z, D, DEALS, { ...o, discoveryYears: 0, noScen: true })); C.dsc = (b.at - b.dev - b.ret) - (a.at - a.dev - a.ret); }
    C.sub = C.at + C.dev + C.ret + C.dsc; C.pre = res.rnpvTodayPre; C.diff = C.pre - C.sub; C.tax = res.rnpvToday - C.pre; C.post = res.rnpvToday; C.terr = asset - C.post; C.asset = asset;
    const eps = 0.005, on = (v) => Math.abs(v) >= eps;
    const add = (key, name, v, x) => rows.push(Object.assign({ key, name, v }, x));
    add("V", "체결 시점 세전 자산 가치", C.V, { sum: true, note: tm.label + " 기준, 배분율의 분모" });
    add("P", "체결 시점까지 도달 확률", C.P, { op: "×", fmt: "pct" });
    add("atP", "도달 확률을 곱한 값", C.atP, {});
    add("time", "기준일로 할인하면서 줄어드는 금액", C.at - C.atP, { note: `연 ${+(C.disc * 100).toFixed(2)}%로 ${C.T.toFixed(2)}년` });
    add("dev", "체결 전 자체 개발비와 출시 준비비", C.dev, { note: "단계 도달 확률을 반영한 현재가치" });
    if (on(C.ret)) add("ret", "체결 후 비용 중 도입사가 내지 않는 몫", C.ret, { note: "배분율의 분모에서는 뺐던 비용" });
    if (on(C.dsc)) add("dsc", "후보물질 도출 기간", C.dsc, { note: "기술이전 계산에만 넣은 기간이라 되돌림" });
    add("diff", "연 단위 계산 차이", C.diff, { note: "매출과 비용을 1년 단위로 나누는 기준점 차이" });
    add("pre", "평가 기준일 세전 자산 가치", C.pre, { sum: true });
    add("tax", "법인세", C.tax, {});
    if (on(C.terr)) { add("post", "평가 기준일 세후 자산 가치(기술이전 계산 범위)", C.post, {}); add("terr", "권리 지역 제외와 지역 가산 되돌림", C.terr, { note: "자산 가치 화면은 세 지역 전체로 계산" }); }
    add("asset", "평가 기준일 세후 자산 가치(rNPV)", C.asset, { sum: true, note: "자산 가치 화면의 값" });
    return { rows, C };
  }

  const api = { run, link, sameTarget, tgtOfBio, bridge, BRIDGE_LOSS, BACKTEST, VTEXT, checkInputs, BRIDGE_REF, BTG_UP, timing, findComps, allocate, compareStages, verdict, judge, SETTINGS, NEU, TRI_ROY, PAUL_LEADOPT, DEAL_MODS, RNPV_TO_DEAL_MOD, taToArea, modGroup, DEAL_STAGE, DEAL_STAGE_LABEL, quant };
  if (isNode) module.exports = api; else root.LO = api;
})(typeof window !== "undefined" ? window : globalThis);
