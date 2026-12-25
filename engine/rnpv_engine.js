/* rnpv 저장소 index.html의 엔진 스크립트를 그대로 복사. 수정할 때는 두 곳을 같이 고칠 것. */
/* rNPV engine — mirrors rNPV_calculator.xlsx formula by formula.
   Usage: RNPV.compute(scenario, DATA) -> result object. Works in browser and Node. */
(function (root) {
  "use strict";
  const N_YEARS = 35;
  const PHASES = ["전임상", "임상 1상", "임상 2상", "임상 3상", "허가심사(NDA/BLA)"];
  const REGIONS = ["US", "EU", "KR"];

  const isNum = (x) => typeof x === "number" && isFinite(x);
  const n = (x) => (isNum(x) ? x : 0);
  const has = (x) => x !== null && x !== undefined && x !== "";
  const ov = (o, b) => (has(o) ? o : b);

  function defaults(DATA) {
    const reg = () => ({ pool: null, inc: null, setting: null, recur: null, bio: null, line: null, avail: null, target: null, cls: null,
      treat: null, dur: 0.7, priceRatio: null, price: null, gtn: null, lag: null, peak: null, loe: null });
    return {
      name: "예시: ADC (가상 사례)",
      baseYear: 2026, fx: 1350, discBasis: (DATA.disc.find((x) => x[1] === 0.13) || DATA.disc[0])[0], discOv: null, tax: 0.242,
      ta: "항암-고형암", modality: "ADC", bioSel: "예", stage: "임상 1상", progress: 0.3,
      entryOrder: 3, nComp: 5, diff: "동등", loeType: "자동(모달리티 기준)", orphan: "아니오",
      posOv: [null, null, null, null, null], durOv: [null, null, null, null, null], costOv: [null, null, null, null, null],
      costFactor: 1.3, classShare: null, nolOn: "예", nolStart: 0,
      ttpOv: null, diffOv: null, shareOv: null, loe1Ov: null, loe2Ov: null, loe3Ov: null,
      cogs: 0.12, sga: 0.25, royIn: 0, launchCost: 125, patentExpiry: 2041, decayOv: null,
      indication: "유방암(Breast cancer)", poolBasis: "자동(적응증 기본)", setting: "표 정의 세팅", biomarker: "유방: HER2-low",
      line: "2차", priceSeg: "자동(적응증 기본)", dosing: "계속 투여", bioName: null, // bioName: 목록에 없는 바이오마커 이름(양성률은 reg[rg].bio)
      reg: { US: reg(), EU: reg(), KR: reg() },
      sens: { peak: 0.2, disc: 0.02, margin: 0.05, pos: 0.10 },
      lic: { upfront: 5, academic: 0, royEndOv: null,
        ms: [2, 5, 10, 10, 25, 10],
        sms: [[150, 10], [300, 20], [500, 40]],
        tiers: [[0.06, 100], [0.08, 250], [0.10, null]] },
    };
  }

  // 투여 형태: 유병 환자 기준에서 '한 번의 치료 과정'과 '1회 투여'는 같은 환자를 해마다 다시 세지 않도록 기존 환자(한 번만)와 연간 신규 환자로 나눠 계산
  const DOSING = ["계속 투여", "한 번의 치료 과정", "1회 투여"];
  const oneOff = (S) => S.dosing === DOSING[1] || S.dosing === DOSING[2];

  function idxOf(list, key) { const i = list.indexOf(key); if (i < 0) throw new Error("값 없음: " + key); return i; }

  // PoS 보정 배수. lit_select.js posCoef와 엑셀 가정 시트 PoS 행도 같은 규칙
  const posMult = (C, Df) => (C < 1 ? C * Math.max(1, Df) : Math.max(C, Df));

  // ---------- 입력 범위 검사: 화면 입력칸을 거치지 않는 경로(저장 시나리오, 외부 실행)도 같은 범위를 적용. 범위 안의 값은 그대로 계산
  const LIMITS = [["progress", 0, 1, "현재 단계 진행률"], ["classShare", 0, 1, "계열 점유율"], ["shareOv", 0, 1, "적용 피크 점유율"], ["diffOv", 0, null, "차별화 계수"], ["costFactor", 0, null, "비용 조정계수"],
    ["peakMult", 0, null, "피크매출 배수"], ["discOv", 0, 1, "할인율"], ["tax", 0, 1, "법인세율"], ["cogs", 0, 1, "매출원가율"], ["sga", 0, 1, "판관비율"], ["royIn", 0, 1, "기술도입 로열티 부담률"],
    ["loe1Ov", 0, 1, "LOE 후 잔존율 1년차"], ["loe2Ov", 0, 1, "LOE 후 잔존율 2년차"], ["loe3Ov", 0, 1, "LOE 후 잔존율 3년차"], ["decayOv", 0, 1, "4년차부터 연 감소율"], ["launchCost", 0, null, "출시 전 상업화 비용"], ["nolStart", 0, null, "기존 이월결손금"]];
  const LIMITS_REG = [["setting", 0, 1, "대상 비율"], ["recur", 0, 1, "재발 가산"], ["bio", 0, 1, "바이오마커 양성률"], ["line", 0, 1, "차수 도달률"], ["avail", 0, 1, "허가 가용성"], ["treat", 0, 1, "치료율"], ["cls", 0, 1, "계열 점유율"], ["gtn", 0, 1, "GTN 할인율"],
    ["pool", 0, null, "환자 풀"], ["inc", 0, null, "연간 신규 환자 수"], ["target", 0, null, "대상 환자 수"], ["dur", 0, null, "치료기간"], ["priceRatio", 0, null, "미국 대비 정가비"], ["price", 0, null, "약가"], ["peak", 0, null, "피크매출"]];
  const REG_KO = { US: "미국", EU: "EU", KR: "한국" };
  function checkScenario(S) {
    const chk = (v, lo, hi, nm) => { if (!has(v)) return; const x = Number(v);
      if (!isFinite(x) || x < lo || (hi !== null && x > hi)) throw new Error("입력값을 확인하세요. " + nm + " 허용 범위: " + (hi === 1 ? "0~100%" : hi === null ? "0 이상" : lo + "~" + hi + "년") + "."); };
    LIMITS.forEach(([k, lo, hi, nm]) => chk(S[k], lo, hi, nm));
    PHASES.forEach((p, k) => { chk((S.posOv || [])[k], 0, 1, p + " 성공확률"); chk((S.durOv || [])[k], 0, 50, p + " 기간"); chk((S.costOv || [])[k], 0, null, p + " 비용"); });
    for (const rg of REGIONS) LIMITS_REG.forEach(([k, lo, hi, nm]) => chk(((S.reg || {})[rg] || {})[k], lo, hi, REG_KO[rg] + " " + nm));
    const L = S.lic || {}; chk(L.academic, 0, 1, "원개발자 등 배분 비율"); (L.tiers || []).forEach((t) => chk(t[0], 0, 1, "로열티 요율"));
  }

  // 보수, 낙관 시나리오의 할인율: 기준 할인율에서 2%p를 더하고 뺌(기본 13%면 15%와 11%). 낙관은 0.5% 아래로 내리지 않음
  const SCEN_DD = 0.02;
  const scenDisc = (r, sign) => { const v = Math.round((r + sign * SCEN_DD) * 1e6) / 1e6; return sign < 0 ? Math.max(Math.min(r, 0.005), v) : v; };

  // 평가 기준일: 기준연도 1월 1일. 소수 연도(기술이전 체결 시점)는 월까지
  const baseMonth = (y) => Math.floor((y - Math.floor(y)) * 12 + 0.001) + 1;
  const baseDate = (y) => Math.floor(y) + "-" + String(baseMonth(y)).padStart(2, "0") + (Number.isInteger(y) ? "-01" : "");

  /* rNPV가 음수일 때 이유와 참고값. stop: 현재 단계까지만 하고 중단할 때의 값(그 단계의 남은 개발비와 출시 준비비), be: rNPV가 0이 되는 피크매출 배수
     rNPV 자체는 바꾸지 않음(중단 선택권을 반영하지 않는 통상 산식) */
  function negInfo(z, stageName) {
    const f = (v) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(1), cost = z.model.reduce((a, p) => a + p.J, 0) + z.N8;
    const why = !(z.peakTotal > 0) ? "매출이 0이라 비용만 남음" : z.unrisked < 0 ? `성공해도 손실. 판매 이익의 현재가치(${f(z.N7)})가 남은 개발비와 출시 비용(${f(cost)})보다 작음`
      : `성공하면 이익(Unrisked NPV ${f(z.unrisked)})이지만 실패 확률을 반영하면 손실`;
    const alt = z.stopNow > z.rnpv + 0.05 ? `${stageName}까지만 하고 중단하면 ${f(z.stopNow)}(참고값)` : `${stageName}의 남은 비용(${f(-z.stopNow)})이 그 뒤의 가치보다 큼`;
    return { why, alt, stop: z.stopNow, failLoss: z.unrisked < 0, text: why + ". " + alt };
  }

  function compute(S, D, opt) {
    opt = opt || {};
    checkScenario(S);
    const W = [];
    const out = { warnings: W };
    // ---------- lookups
    const taNames = D.pos.map((r) => r[0]);
    const iTA = idxOf(taNames, S.ta);
    const TA = D.pos[iTA];
    const iMod = idxOf(D.mod.map((r) => r[0]), S.modality);
    const MOD = D.mod[iMod];
    const iBio = idxOf(D.bio.map((r) => r[0]), S.bioSel);
    const BIO = D.bio[iBio];
    const stage = idxOf(PHASES, S.stage) + 1; // Q23
    const costNames = D.cost.map((r) => r[0]);
    const iCost = idxOf(costNames, TA[15]);
    const COST = D.cost[iCost];
    const loeTypeRes = S.loeType.slice(0, 2) === "자동" ? MOD[14] : S.loeType; // Q25
    const iLoe = idxOf(D.loeTab.map((r) => r[0]), loeTypeRes);
    const LOE = D.loeTab[iLoe];

    // ---------- discount
    const discRow = D.disc.find((r) => r[0] === S.discBasis) || D.disc[0];
    const r = has(S.discOv) ? S.discOv : discRow[1];
    out.discGuide = has(S.discOv) ? "" : (discRow[3] || ""); out.disc = r; out.discSource = has(S.discOv) ? "직접 입력값 사용" : discRow[2];

    // ---------- phases (Inputs rows 32-36)
    const ph = [];
    for (let k = 0; k < 5; k++) {
      const B = k === 0 ? D.pre[0] : TA[2 + (k - 1)];
      const C = (k === 0 || k === 4) ? 1 : MOD[9 + (k - 1)]; // 허가심사는 보정 미적용
      const Df = (k === 0 || k === 4) ? 1 : BIO[5 + (k - 1)];
      // 모달리티 계수가 1 미만이면 하향 계수 × 바이오마커 상향분(1 미만이면 1), 1 이상이면 둘 중 큰 값 하나만 적용(상향 이중 반영 방지)
      const E = Math.min(0.99, B * posMult(C, Df));
      const G = ov(S.posOv[k], E);
      const H = k === 0 ? D.pre[1] : TA[11 + (k - 1)];
      const J0 = ov(S.durOv[k], H), J = Math.max(0.1, J0); // 기간 0이면 단계 비용이 사라지므로 최소 0.1년
      const K = COST[2 + k] * S.costFactor;
      const M = ov(S.costOv[k], K);
      let nWarn = "";
      if (k === 0) nWarn = "치료영역 구분 없음";
      else if (k + 1 < stage) nWarn = "(통과 단계)";
      else {
        const nTA = TA[7 + (k - 1)], nMod = MOD[5 + (k - 1)];
        if (typeof nTA === "string") nWarn = "ℹ n 미공개";
        else if ((isNum(nTA) && nTA < 30) || (k !== 4 && isNum(nMod) && nMod < 30)) nWarn = "⚠ 표본 n<30";
      }
      ph.push({ name: PHASES[k], B, C, D: Df, E, G, H, J, J0, K, M, nWarn, nTA: k === 0 ? null : TA[7 + (k - 1)], nMod: k === 0 ? null : MOD[5 + (k - 1)] });
    }
    out.phases = ph;

    // ---------- commercial (rows 42-54)
    const c = {};
    c.ttpB = TA[16]; c.ttp = ov(S.ttpOv, c.ttpB);
    const entryShare = S.entryOrder > S.nComp ? 0 : n(D.entry[S.entryOrder - 1][S.nComp - 1]);
    c.entryShare = entryShare;
    c.diffB = D.diff.find((x) => x[0] === S.diff)[1]; c.diffF = ov(S.diffOv, c.diffB);
    c.classShare = has(S.classShare) ? S.classShare : 1; // 해당 차수 환자 중 경쟁 계열 비중 (미입력 = 100%)
    c.shareB = Math.min(0.9, entryShare * c.diffF) * c.classShare; c.share = ov(S.shareOv, c.shareB);
    c.loe1B = LOE[1]; c.loe2B = LOE[2]; c.loe3B = LOE[3]; c.decayB = LOE[4];
    c.loe1 = ov(S.loe1Ov, LOE[1]); c.loe2 = ov(S.loe2Ov, LOE[2]); c.loe3 = ov(S.loe3Ov, LOE[3]); c.decay = ov(S.decayOv, LOE[4]);
    c.loeType = loeTypeRes;
    out.com = c;

    // ---------- section 5 helpers
    const iEpi = idxOf(D.epi.map((x) => x[0]), S.indication);
    const EP = D.epi[iEpi];
    const basis = S.poolBasis.slice(0, 2) === "자동" ? (EP[2] === "유병" ? "5년 유병/유병" : "연간 발생") : S.poolBasis; // Q31
    const iBm = idxOf(D.biom.map((x) => x[0]), S.biomarker);
    const BM = D.biom[iBm];
    const segRes = S.priceSeg.slice(0, 2) === "자동" ? EP[13] : S.priceSeg; // Q33
    const SEG = D.seg[idxOf(D.seg.map((x) => x[0]), segRes)];
    const l12 = isNum(EP[14]) ? EP[14] : D.gen[0];
    const l23 = isNum(EP[15]) ? EP[15] : D.gen[1];
    const lineReach = (S.line === "해당 없음" || S.line === "1차") ? 1 : (S.line === "2차" ? l12 : l12 * l23);
    const once = oneOff(S), split = once && basis === "5년 유병/유병"; // split: 기존 환자와 연간 신규 환자를 나눠 계산
    out.once = once; out.split = split; out.dosing = S.dosing || DOSING[0];
    out.epiRow = EP; out.basis = basis; out.segment = segRes; out.biomRow = BM;
    out.biomNote = (S.biomarker === "없음" && D.biom.filter((x) => x[0] === "없음" || x[1] === S.indication).length <= 1) ? "이 적응증에 등록된 바이오마커 없음 (비활성)" : (S.biomarker === "없음" || BM[1] === S.indication) ? (typeof BM[5] === "string" ? BM[5] : "") : "⚠ 적응증이 바뀌어 목록에 없는 값입니다 — 바이오마커를 다시 선택하세요";
    out.lineNote = (S.line === "해당 없음" || S.line === "1차") ? "차수 필터 없음"
      : (isNum(EP[14]) && (S.line === "2차" || isNum(EP[15]))) ? "적응증 실측 전환율" : "⚠ 적응증 자료 없음 → 기본 전환율(가정) 사용";

    // ---------- phase model (Model rows 5-9) — needed for approval timing in LOE row
    const m = [];
    for (let k = 0; k < 5; k++) {
      const p = ph[k], o = k + 1;
      const inc = o >= stage ? 1 : 0;
      const E = o < stage ? 0 : (o === stage ? p.J * (1 - S.progress) : p.J);
      const F = k === 0 ? 0 : m[k - 1].G;
      const G = F + E;
      let Hh;
      if (k === 0) Hh = o < stage ? 0 : 1;
      else Hh = o < stage ? 0 : (o === stage ? 1 : m[k - 1].H * m[k - 1].D);
      const I = o < stage ? 0 : (o === stage ? p.M * (1 - S.progress) : p.M);
      m.push({ inc, D: p.G, E, F, G, H: Hh, I });
    }
    const LOA = m[4].H * m[4].D;
    const tAppr = m[4].G;

    // ---------- regional table (rows 64-79)
    const regionCols = { US: 0, EU: 1, KR: 2 };
    const R = {};
    for (const rg of REGIONS) {
      const k = regionCols[rg], o = S.reg[rg] || {};
      const x = {};
      x.poolB = basis === "연간 발생" ? n(EP[3 + k]) : n(EP[6 + k]);
      x.pool = ov(o.pool, x.poolB);
      x.settingB = S.setting === "전체 환자" ? 1 : n(EP[10 + k]);
      x.setting = ov(o.setting, x.settingB);
      x.recurB = S.setting === "전체 환자" ? 0 : n(EP[21 + k]) * n(EP[24]);
      x.recur = ov(o.recur, x.recurB);
      // 자료 없음 표시용 (값 계산에는 영향 없음)
      x.poolMiss = !isNum(basis === "연간 발생" ? EP[3 + k] : EP[6 + k]);
      x.settingMiss = S.setting !== "전체 환자" && !isNum(EP[10 + k]);
      x.recurMiss = S.setting !== "전체 환자" && !(isNum(EP[21 + k]) && isNum(EP[24]));
      x.bioB = BM[2 + k]; x.bio = ov(o.bio, x.bioB);
      x.lineB = lineReach; x.line = ov(o.line, x.lineB);
      x.availB = k === 0 ? 1 : (k === 1 ? SEG[7] : SEG[8]); x.avail = ov(o.avail, x.availB);
      x.targetB = x.pool * (x.setting + x.recur) * x.bio * x.line * x.avail; x.target = ov(o.target, x.targetB);
      x.treatMiss = !isNum(EP[16 + k]);
      x.treatB = n(EP[16 + k]); x.treat = ov(o.treat, x.treatB);
      x.clsB = c.classShare; x.cls = ov(o.cls, x.clsB); // 지역별 계열 점유율
      x.share = has(S.shareOv) ? c.share : Math.min(0.9, entryShare * c.diffF) * x.cls;
      x.dur = S.dosing === DOSING[2] ? 1 : n(o.dur); // 1회 투여는 1회 치료비 전액
      x.incB = split ? n(EP[3 + k]) : 0; x.inc = split ? ov(o.inc, x.incB) : 0; x.incMiss = split && !isNum(EP[3 + k]) && !has(o.inc);
      x.flow = split ? (x.pool > 0 ? x.inc / x.pool : 0) : 1; // 연간 신규 환자 ÷ 유병 환자
      x.priceRatioB = k === 0 ? 1 : (k === 1 ? SEG[4] : SEG[6]); x.priceRatio = ov(o.priceRatio, x.priceRatioB);
      R[rg] = x;
    }
    R.US.priceB = SEG[10]; R.US.priceNeed = segRes !== "항암"; R.US.priceMiss = R.US.priceNeed && !has(S.reg.US.price); // 비항암은 직접 입력 전까지 0
    R.US.price = ov(S.reg.US.price, R.US.priceMiss ? 0 : R.US.priceB);
    for (const rg of ["EU", "KR"]) { R[rg].priceB = R.US.price * R[rg].priceRatio; R[rg].priceMiss = R.US.priceMiss; R[rg].price = ov(S.reg[rg].price, R[rg].priceB); }
    for (const rg of REGIONS) {
      const k = regionCols[rg], o = S.reg[rg], x = R[rg];
      x.gtnB = SEG[1 + k]; x.gtn = ov(o.gtn, x.gtnB);
      x.lagB = D.lag[k]; x.lag = ov(o.lag, x.lagB);
      const full = x.target * x.treat * x.share * x.dur * x.price * (1 - x.gtn) / 1e6;
      x.peakB = full * x.flow; x.peak = ov(o.peak, x.peakB) * (S.peakMult || 1); // split이면 연간 신규 환자 매출
      x.stock = split && !has(o.peak) ? full * (S.peakMult || 1) : 0; // 기존 환자 매출 총액(한 번만 발생)
    }
    // LOE row 79
    const rules = D.loeRules; // [US, EU current, EU new, KR]
    const ruleVal = (row, j) => row[1 + j];
    const pe = S.patentExpiry;
    const loeCalc = (apx, cap, pc, sm, bio, orp) => {
      const excl = loeTypeRes === D.loeSM ? sm : bio;
      return Math.max(pe + Math.min(cap, Math.max(0, apx + pc - pe)), apx + (S.orphan === "예" ? Math.max(orp, excl) : excl));
    };
    const apUS = S.baseYear + tAppr, apEU = apUS + D.apLag[0], apKR = apUS + D.apLag[1];
    const U = rules[0], EC = rules[1], EN = rules[2], KRr = rules[3];
    R.US.loeB = loeCalc(apUS, U[1], U[2], U[3], U[4], U[5]);
    const isNew = Math.floor(apEU) >= D.euNewYr;
    R.EU.loeB = loeCalc(apEU, EC[1], EC[2], isNew ? EN[3] : EC[3], isNew ? EN[4] : EC[4], isNew ? EN[5] : EC[5]);
    R.KR.loeB = loeCalc(apKR, KRr[1], KRr[2], KRr[3], KRr[4], KRr[5]);
    R.US.apprYear = apUS; R.EU.apprYear = apEU; R.KR.apprYear = apKR; R.EU.euNewRegime = isNew;
    for (const rg of REGIONS) R[rg].loe = ov(S.reg[rg].loe, R[rg].loeB);
    out.reg = R;
    out.peakTotal = R.US.peak + R.EU.peak + R.KR.peak;

    // ---------- Model keys
    const B15 = tAppr + R.US.lag, B16 = tAppr + R.EU.lag, B17 = tAppr + R.KR.lag;
    const B18 = R.US.loe - S.baseYear, B21 = R.EU.loe - S.baseYear, B22 = R.KR.loe - S.baseYear;
    const kS = 6.089 / c.ttp, mS = 0.63915 * c.ttp;
    const g = (u) => u < 0 ? 1 : (u < 1 ? c.loe1 : (u < 2 ? c.loe2 : c.loe3 * Math.pow(1 - c.decay, Math.floor(u - 2))));
    // LOE 잔존 계수: 그해 [t, t+1] 구간 평균(LOE가 든 해는 LOE 전후를 일할 가중)
    const lf = (t, lt) => { const u = t - lt, i = Math.floor(u), fr = u - i; return (1 - fr) * g(i) + fr * g(i + 1); };
    const cur = (u) => 1 / (1 + Math.exp(-kS * (u - mS))); // 출시 곡선
    // 기존 환자 매출은 그해 새로 치료를 시작하는 몫(출시 곡선의 증가분)만큼 발생해, 모두 더해도 총액을 넘지 않음
    const sales = (t, x, L, f) => {
      if (t + 1 <= L) return 0;
      const a = Math.max(t, L);
      return (x.peak * (t + 1 - a) / (1 + Math.exp(-kS * ((a + t + 1) / 2 - L - mS))) + (x.stock ? x.stock * (cur(t + 1 - L) - cur(a - L)) : 0)) * f;
    };
    const marg = 1 - S.cogs - S.sga - S.royIn;
    const lw = m.map((p) => p.H).concat([LOA]); // 출시비 가중치: 단계 도달 확률, 허가 후는 LOA
    const nolOn = S.nolOn === "예";
    const Y = [];
    for (let t = 0; t < N_YEARS; t++) {
      const y = { t, year: S.baseYear + t, mid: t + 0.5 };
      y.df = Math.pow(1 + r, -y.mid);
      y.dev = m.map((p) => (p.E === 0 ? 0 : p.I * Math.max(0, Math.min(t + 1, p.G) - Math.max(t, p.F)) / p.E));
      y.devTot = y.dev.reduce((a, b) => a + b, 0);
      y.launch = S.launchCost * Math.max(0, Math.min(t + 1, B15) - Math.max(t, B15 - 3)) / 3; // 출시 전 3년 균등
      // 출시비를 지출 시점이 속한 단계 구간별로 나눔(0~4: 각 단계 기간, 5: 허가 후)
      y.launchK = [0, 1, 2, 3, 4, 5].map((k) => { const F0 = k < 5 ? m[k].F : tAppr, G0 = k < 5 ? m[k].G : Infinity;
        return S.launchCost * Math.max(0, Math.min(t + 1, B15, G0) - Math.max(t, B15 - 3, F0)) / 3; });
      y.lfUS = lf(t, B18); y.lfEU = lf(t, B21); y.lfKR = lf(t, B22);
      y.sUS = sales(t, R.US, B15, y.lfUS); y.sEU = sales(t, R.EU, B16, y.lfEU); y.sKR = sales(t, R.KR, B17, y.lfKR);
      y.rev = y.sUS + y.sEU + y.sKR;
      y.cogs = -y.rev * S.cogs; y.sga = -y.rev * S.sga; y.roy = -y.rev * S.royIn;
      y.ebit = y.rev + y.cogs + y.sga + y.roy;
      // 이월결손금(성공 경로): 개발비와 출시비를 손금으로 누적해 이후 이익과 상계
      y.nolOpen = t === 0 ? (nolOn ? n(S.nolStart) : 0) : Math.max(0, Y[t - 1].nolOpen - Y[t - 1].taxable);
      y.taxable = y.ebit - (nolOn ? y.devTot + y.launch : 0);
      y.taxv = -Math.max(0, y.taxable - y.nolOpen) * S.tax;
      y.tax0 = -Math.max(0, y.ebit) * S.tax;
      y.ccf = y.ebit + y.taxv;
      y.ccfRisk = y.ccf * LOA;
      y.devRisk = y.dev.map((v, k) => -v * m[k].H);
      y.launchRisk = -y.launchK.reduce((a, v, k) => a + v * lw[k], 0); // 지출 시점의 생존 확률로 가중
      y.fcf = y.ccfRisk + y.devRisk.reduce((a, b) => a + b, 0) + y.launchRisk;
      y.pv = y.fcf * y.df;
      y.unr = y.ccf - y.devTot - y.launch; y.unrPV = y.unr * y.df;
      Y.push(y);
    }
    // split이면 신규 환자 매출과 기존 환자 매출이 겹치므로 합산 피크매출은 실제 최대 연매출
    out.stockTotal = R.US.stock + R.EU.stock + R.KR.stock;
    if (split) out.peakTotal = Math.max(...Y.map((y) => y.rev));
    let cum = 0; for (const y of Y) { cum += y.pv; y.cum = cum; }
    const sum = (f) => Y.reduce((a, y) => a + f(y), 0);
    m.forEach((p, k) => { p.J = sum((y) => y.dev[k] * y.df); p.K = p.H * p.J; });
    const N5 = sum((y) => y.pv), N6 = sum((y) => y.unrPV), N7 = sum((y) => y.ccf * y.df), N8 = sum((y) => y.launch * y.df);
    const launchPV = [0, 1, 2, 3, 4, 5].map((k) => sum((y) => y.launchK[k] * y.df)); // 단계 구간별 출시비 PV(비위험)
    const N8r = launchPV.reduce((a, v, k) => a + v * lw[k], 0); // 위험조정 출시비 PV
    const sumK = m.reduce((a, p) => a + p.K, 0);
    const N9 = LOA * N7 - sumK - N8r;
    // 출시 1년 지연: 지역별 출시 지연 +1년으로 모델 전체를 다시 계산(출시비 시점, 이월결손금 포함)
    let DL = null;
    if (!opt.noDelay) {
      const S2 = JSON.parse(JSON.stringify(S));
      for (const rg of REGIONS) S2.reg[rg].lag = R[rg].lag + 1;
      DL = compute(S2, D, { noDelay: true, noSens: true });
      Y.forEach((y, t) => { const z = DL.years[t]; y.revDelay = z.rev; y.launchDelay = z.launch; y.nolOpenDelay = z.nolOpen; y.taxableDelay = z.taxable; y.taxDelay = z.taxv; y.ccfDelay = z.ccf; y.launchRiskDelay = z.launchRisk; y.pvDelay = z.pv;
        y.dUS = z.sUS; y.dEU = z.sEU; y.dKR = z.sKR; });
    }
    const N11 = sum((y) => y.rev * y.df), N12 = DL ? sum((y) => y.ccfDelay * y.df) : null;
    const N13 = sum((y) => (y.mid >= B18 ? y.ccfRisk * y.df : 0));
    const N14 = LOA * N7 <= 0 ? null : N13 / (LOA * N7);
    const N15 = sum((y) => (y.taxv - y.tax0) * y.df); // 이월결손금 절세 PV (비위험)
    // 치료영역 PoS만 쓴 경우 (모달리티와 바이오마커 보정 제외, 사용자 PoS 입력은 유지)
    const pTA = ph.map((p, k) => ov(S.posOv[k], p.B));
    const hTA = []; for (let k = 0; k < 5; k++) { const o2 = k + 1; hTA.push(o2 < stage ? 0 : (o2 === stage ? 1 : hTA[k - 1] * pTA[k - 1])); }
    const N16 = hTA[4] * pTA[4];
    const N17 = N16 * N7 - m.reduce((a, p, k) => a + hTA[k] * p.J, 0) - launchPV.reduce((a, v, k) => a + v * (k < 5 ? hTA[k] : N16), 0);
    Object.assign(out, { model: m, years: Y, LOA, tAppr, apprYear: S.baseYear + tAppr, B15, B16, B17, B18, B21, B22, kS, mS,
      rnpv: N5, unrisked: N6, N7, N8, N8r, launchPV, N9, N11, N12, N13, loeShare: N14, nolPV: N15, loaTA: N16, rnpvTA: N17, hTA, check: N5 - N9, stopNow: -(m[stage - 1].K + launchPV[stage - 1] * lw[stage - 1]), sellYears: B18 - B15, launchRate: S.launchCost / 3 });

    // ---------- Sensitivity (analytic, as in sheet)
    if (opt.noSens) return out;
    const B3 = N5, B4 = sumK + N8r;
    const sens = [];
    const ss = S.sens;
    sens.push({ name: "피크매출", lo: "-" + Math.round(ss.peak * 100) + "%", hi: "+" + Math.round(ss.peak * 100) + "%",
      vLo: LOA * (N7 - N15) * (1 - ss.peak) + LOA * N15 - B4, vHi: LOA * (N7 - N15) * (1 + ss.peak) + LOA * N15 - B4 });
    const discAt = (rr) => sum((y) => y.fcf * Math.pow(1 + rr, -y.mid));
    sens.push({ name: "할인율", lo: ((r - ss.disc) * 100).toFixed(1) + "%", hi: ((r + ss.disc) * 100).toFixed(1) + "%",
      vLo: discAt(r - ss.disc), vHi: discAt(r + ss.disc) });
    const mUp = marg + ss.margin, mDn = marg - ss.margin;
    sens.push({ name: "매출원가+판관비율", lo: Math.round((S.cogs + S.sga - ss.margin) * 100) + "%", hi: Math.round((S.cogs + S.sga + ss.margin) * 100) + "%",
      vLo: LOA * N11 * mUp * (1 - (mUp > 0 ? S.tax : 0)) + LOA * N15 - B4, vHi: LOA * N11 * mDn * (1 - (mDn > 0 ? S.tax : 0)) + LOA * N15 - B4 });
    for (let j = 1; j <= 5; j++) {
      const p = m[j - 1], pos = p.D;
      const upto = m.slice(0, j).reduce((a, q) => a + q.K, 0);
      const later = m.slice(j).reduce((a, q) => a + q.K, 0);
      // 출시비: 이 단계까지의 구간은 그대로, 이후 단계 구간과 허가 후 구간은 PoS 변화 비율만큼 가중치가 바뀜
      const lUpto = launchPV.slice(0, j).reduce((a, v, k) => a + v * lw[k], 0);
      const lLater = launchPV.slice(j).reduce((a, v, k) => a + v * lw[j + k], 0);
      const f = (fx) => {
        if (p.inc === 0) return B3;
        if (!(pos > 0)) return B3;
        return fx * LOA * N7 - upto - fx * later - lUpto - fx * lLater;
      };
      const lo = Math.max(0.01, pos - ss.pos), hi = Math.min(0.99, pos + ss.pos);
      sens.push({ name: "PoS: " + PHASES[j - 1], lo: p.inc === 0 ? "해당없음" : Math.round(lo * 100) + "%", hi: p.inc === 0 ? "해당없음" : Math.round(hi * 100) + "%",
        vLo: f(lo / pos), vHi: f(hi / pos) });
    }
    sens.push({ name: "출시 1년 지연", lo: "1년 지연", hi: "기준", vLo: DL ? DL.rnpv : B3, vHi: B3 });
    sens.forEach((x, i) => { x.dLo = x.vLo - B3; x.dHi = x.vHi - B3; x.range = Math.max(x.vLo, x.vHi) - Math.min(x.vLo, x.vHi); x.key = x.range + (13 + i) / 1e6; });
    out.sens = sens; out.sensSorted = sens.slice().sort((a, b) => b.key - a.key); out.sensCostPV = B4;
    // 할인율 11%(ASPE 기회비용) 기준 병기값: 위험조정 현금흐름은 할인율과 무관하므로 재할인만 하면 됨
    out.discAlt = 0.11; out.rnpvAlt = discAt(0.11);

    // ---------- License
    const L = S.lic;
    const royEnd = has(L.royEndOv) ? L.royEndOv : null; // 비우면 지역별 LOE에서 각각 종료
    const rEnd = (rg) => (royEnd === null ? R[rg].loe : royEnd);
    const msDef = [["임상 1상 진입", 2, m[1].F, m[1].H], ["임상 2상 진입", 3, m[2].F, m[2].H], ["임상 3상 진입", 4, m[3].F, m[3].H],
      ["허가 신청(NDA/BLA 제출)", 5, m[4].F, m[4].H], ["미국 허가 승인", 6, tAppr, LOA], ["유럽 출시", 6, B16, LOA * R.EU.avail]];
    const ms = msDef.map((d, i) => { const inc = d[1] > stage ? 1 : 0; return { name: d[0], amt: L.ms[i], stageNo: d[1], t: d[2], p: d[3], inc, pv: L.ms[i] * d[3] * inc * Math.pow(1 + r, -d[2]) }; });
    const tier = (Sv) => {
      const [[r1, c1], [r2, c2], [r3]] = L.tiers;
      return r1 * Math.min(Sv, c1) + r2 * Math.max(0, Math.min(Sv, c2) - c1) + r3 * Math.max(0, Sv - c2);
    };
    const sm = L.sms.map(([th, amt]) => ({ th, amt, firstYear: null, pv: 0 }));
    let royPV = 0, smPV = 0, royBasePV = 0;
    const licYears = [];
    Y.forEach((y, i) => {
      const prev = i === 0 ? 0 : Y[i - 1].rev;
      const fr = (rg) => Math.min(1, Math.max(0, rEnd(rg) - y.year)); // 종료 연도는 일할
      const royBase = y.sUS * fr("US") + y.sEU * fr("EU") + y.sKR * fr("KR");
      const roy = tier(royBase);
      let smPay = 0;
      sm.forEach((s) => { if (!s.paid && y.rev > 0 && y.rev >= s.th) { s.paid = true; s.payYear = y.year; smPay += s.amt; s.pv += s.amt * y.df * LOA; } }); // 최초 1회만 지급
      royPV += roy * LOA * y.df; smPV += smPay * LOA * y.df; royBasePV += royBase * LOA * y.df;
      licYears.push({ year: y.year, rev: y.rev, royBase, roy, smPay });
    });
    sm.forEach((s) => { s.firstYear = s.paid && s.amt > 0 ? s.payYear : "미달성"; delete s.paid; delete s.payYear; });
    const msPV = ms.reduce((a, x) => a + x.pv, 0);
    const pre = L.upfront + msPV + smPV + royPV;
    const acad = -pre * L.academic;
    const taxL = -(pre + acad) * S.tax;
    const dealV = pre + acad + taxL;
    const bio = L.upfront + ms.reduce((a, x) => a + x.amt * x.inc, 0) + sm.reduce((a, x) => a + x.amt, 0);
    const deal = D.deal[stage - 1];
    out.lic = { royEnd, royEndRegion: { US: rEnd("US"), EU: rEnd("EU"), KR: rEnd("KR") }, ms, msPV, sm, smPV, royPV, pre, acad, tax: taxL, value: dealV, valueKRW: dealV * S.fx / 100,
      bioBucks: bio, upfrontShare: bio ? L.upfront / bio : 0, effRoy: out.peakTotal ? tier(out.peakTotal) / out.peakTotal : 0,
      flatRoy: royBasePV > 0 ? royPV / royBasePV : 0, royBasePV, // 같은 PV를 주는 대표 단일 로열티율
      ratio: N5 <= 0 ? null : dealV / N5, bench: { royLo: deal[1], royHi: deal[2], upLo: deal[3], upHi: deal[4], upMed: deal[5], stageName: deal[0] }, years: licYears };

    // ---------- warnings (Inputs!Q28, same order)
    const oneOf = (a) => a;
    if (N5 < 0) { out.neg = negInfo(out, PHASES[stage - 1]); W.push(`⚠ ${Array.isArray(S.addInd) && S.addInd.length ? "주 적응증 " : ""}rNPV 음수(−${Math.abs(N5).toFixed(1)}): ${out.neg.text}.`); }
    if (S.entryOrder > S.nComp) W.push("⚠ 진입순서가 총 제품수보다 큼(점유율 0).");
    // CAR-T 계수의 표본은 2011~2020년이고, 그 기간에 FDA 허가를 받은 CAR-T 3개는 모두 혈액암
    const solid = (nm) => { const e = D.epi.find((x) => x[0] === nm); return !!e && (e[1] === "고형암" || e[19] === "항암-고형암"); };
    if (S.modality === "CAR-T" && (S.ta === "항암-고형암" || solid(S.indication) || (S.addInd || []).some((a) => a && solid(a.indication))))
      W.push("⚠ 고형암 CAR-T: 성공확률 계수가 2011~2020년 CAR-T 전체 표본(2상 " + MOD[6] + "건, 3상 " + MOD[7] + "건)에서 나왔고, 그 기간에 허가된 CAR-T는 모두 혈액암이라 과대할 수 있음(정도는 확인된 자료 없음). 단계별 PoS를 직접 입력해 비교 권장.");
    if (ph.slice(1).some((p) => p.nWarn.startsWith("⚠"))) W.push("⚠ 표본 n<30 단계 있음(N열).");
    if (TA[17] < 10) W.push("⚠ 피크도달기간 표본 n<10.");
    if (out.biomNote.startsWith("⚠")) W.push("⚠ 바이오마커가 적응증과 불일치.");
    const o = S.reg;
    if ((R.US.pool === 0 && !has(o.US.target) && !has(o.US.peak)) || (R.EU.pool === 0 && !has(o.EU.target) && !has(o.EU.peak)) || (R.KR.pool === 0 && !has(o.KR.target) && !has(o.KR.peak)))
      W.push("⚠ 환자 풀 자료 없는 지역 있음(직접 입력).");
    // 치료율 자료가 없는 지역: 직접 입력 전까지 매출 0(100%로 계산하지 않음)
    const rgKo = { US: "미국", EU: "EU", KR: "한국" }, noTreat = REGIONS.filter((rg) => R[rg].treatMiss && !has(o[rg].treat) && !has(o[rg].peak) && R[rg].target > 0);
    if (noTreat.length) W.push("⚠ 치료율 자료가 없어 매출을 0으로 계산한 지역: " + noTreat.map((rg) => rgKo[rg]).join(", ") + " (치료율 직접 입력 필요).");
    // EP[26]: 치료 이력으로 정의한 환자군이라 치료율 100%인 지역. 대상 비율을 넓히면 100%가 맞지 않음
    const wideTreat = REGIONS.filter((rg) => EP[26] && EP[26][regionCols[rg]] && !has(o[rg].treat) && !has(o[rg].peak) && !has(o[rg].target) && R[rg].setting > n(EP[10 + regionCols[rg]]) + 1e-9);
    if (wideTreat.length) W.push("⚠ 대상 환자를 표보다 넓혔는데 치료율은 중등도 이상 기준 100% 그대로인 지역: " + wideTreat.map((rg) => rgKo[rg]).join(", ") + " (전체 환자 기준 치료율 입력 필요).");
    if (EP[1] !== "고형암" && Math.max(R.US.recur, R.EU.recur, R.KR.recur) > 0) W.push("ℹ 재발 가산은 고형암 전이성 세팅용 — 확인 필요.");
    if (out.lineNote.startsWith("⚠")) W.push("ℹ 차수 전환율 일부는 기본 가정값.");
    const ovCount = countOverrides(S);
    if (ovCount > 0) W.push("ℹ 사용자 입력 " + ovCount + "개가 벤치마크 대체 중.");
    // 계열 점유율이 0인 지역(자료를 찾지 못해 비워 둔 지역)
    const noCls = has(S.shareOv) ? [] : REGIONS.filter((rg) => R[rg].cls === 0 && !has(o[rg].peak) && R[rg].target > 0);
    if (noCls.length) W.push("⚠ 계열 점유율이 0이라 매출을 0으로 계산한 지역: " + noCls.map((rg) => rgKo[rg]).join(", ") + " (자료가 없어 비워 둔 지역이면 직접 입력 필요).");
    const lbl = { US: "⚠ 미국 피크매출 0 — 미국 약가, 치료기간 입력 확인.", EU: "⚠ EU 피크매출 0 — 약가, 치료기간 확인.", KR: "⚠ 한국 피크매출 0 — 약가, 치료기간 확인." };
    for (const rg of REGIONS) if (R[rg].peak === 0 && !has(o[rg].peak) && R[rg].pool > 0 && S.entryOrder <= S.nComp && !noTreat.includes(rg) && !noCls.includes(rg)) W.push(lbl[rg]);
    if (B18 < B15 || B21 < B16 || B22 < B17) W.push("⚠ LOE 연도가 출시보다 빠른 지역 있음.");
    if (Math.max(B18, B21, B22) + 3 > 35) W.push("⚠ LOE 이후 기간이 모델 종료(35년)를 넘어 잘림.");
    if (!has(o.US.price)) W.push(segRes !== "항암" ? "⚠ 비항암(일반, 희귀) 세그먼트는 미국 약가를 직접 입력해야 합니다 — 입력 전 매출 0." : "ℹ 미국 약가는 항암 출시가 중앙값 사용 중 — 비교약 기준 입력 권장.");
    else if (o.US.price / R.US.priceB > 3 || o.US.price / R.US.priceB < 1 / 3) W.push("ℹ 입력 미국 약가가 세그먼트 중앙값과 3배 이상 차이.");
    if (basis === "5년 유병/유병" && EP[1] !== "신경퇴행" && EP[1] !== "비항암" && (EP[1] !== "직접 입력" || String(EP[19]).startsWith("항암"))) W.push("⚠ 암 적응증을 유병 기준으로 선택 — 세팅, 재발가산, 치료기간이 발생 기준 정의라 과대평가 위험.");
    if (!split && basis === "5년 유병/유병" && Math.max(R.US.dur, R.EU.dur, R.KR.dur) > 1) W.push("⚠ 유병 기준에서 치료기간이 1년을 넘음 — 이중계상(과대). 유병 기준은 연간 지속률(≤1)을 입력.");
    if (S.ta !== EP[19]) W.push("ℹ PoS 치료영역이 적응증 권장값(" + EP[19] + ")과 다름.");
    // 1회 투여, 한 번의 치료 과정: 연간 신규 환자 자료가 없는 지역은 기존 환자만 계산
    const noInc = split ? REGIONS.filter((rg) => R[rg].incMiss && R[rg].stock > 0) : [];
    if (noInc.length) W.push("⚠ 연간 신규 환자 자료가 없어 기존 환자 매출만 계산한 지역: " + noInc.map((rg) => rgKo[rg]).join(", ") + " (연간 신규 환자 수 직접 입력 필요).");
    if (split && REGIONS.some((rg) => R[rg].stock > 0)) W.push("ℹ " + S.dosing + ": 기존 환자는 한 번만, 이후에는 연간 신규 환자만 매출로 계산.");
    if (!once && (S.modality === "유전자치료" || S.modality === "CAR-T") && basis === "5년 유병/유병") W.push("⚠ " + S.modality + "인데 투여 형태가 계속 투여 — 같은 환자를 해마다 다시 세므로 1회 투여인지 확인.");
    // EP[27]: 치료율이 현재 사용 비율이 아니라 일정 기간의 사용 경험 비율인 지역의 설명
    if (EP[27] && !once && basis === "5년 유병/유병") { const ever = REGIONS.filter((rg) => EP[27][regionCols[rg]] && !has(o[rg].treat) && !has(o[rg].peak) && R[rg].target > 0 && R[rg].dur >= 1);
      if (ever.length) W.push("⚠ 치료율이 지금 쓰는 환자가 아니라 사용 경험 비율인 지역: " + ever.map((rg) => rgKo[rg] + "(" + EP[27][regionCols[rg]] + ")").join(", ") + " — 연간 치료기간에 지속률(1 미만)을 넣지 않으면 과대."); }
    if (S.bioSel === "예" && S.biomarker === "없음" && !REGIONS.some((rg) => has(o[rg].bio))) W.push("ℹ PoS는 바이오마커 선별 적용인데 대상 환자 바이오마커는 없음.");
    if (!has(S.classShare) && !has(S.shareOv)) W.push("⚠ 계열 점유율(해당 차수 중 경쟁 계열 비중) 미입력 — 100%로 계산 중(과대 가능).");
    if (out.peakTotal > 5000) W.push("⚠ 합산 피크매출이 $5B를 넘음 — 환자 수, 약가, 점유율 가정 재확인.");
    { const extUS = Math.min(U[1], Math.max(0, apUS + U[2] - pe));
      if (!has(o.US.loe) && extUS > 0 && Math.abs(R.US.loeB - (pe + extUS)) < 1e-6) W.push("ℹ 미국 LOE가 특허연장(PTE) 최대치 가정으로 결정됨 — 실제 연장 가능 기간 확인."); }
    if (N14 !== null && N14 > 0.4) W.push("ℹ 상업화 가치의 " + Math.round(N14 * 100) + "%가 LOE 이후 기간에서 발생.");
    if (Math.abs(N5 - N9) > 0.001) W.push("⚠ 모델 검증 불일치.");
    if (ph.some((p, k) => k + 1 >= stage && p.J0 < 0.1)) W.push("⚠ 단계 기간 0.1년 미만 입력은 0.1년으로 계산(단계 비용 소멸 방지).");
    // 설계서 D4: 보수, 중립, 낙관 시나리오(피크와 할인율을 함께 바꿔 전체 재계산)
    if (opt.scen) {
      const sc = (name, pm, dr) => { if (pm === 1 && dr == null) return { name, peakMult: 1, disc: r, rnpv: N5, peakTotal: out.peakTotal, unrisked: N6, lic: out.lic.value };
        const S3 = JSON.parse(JSON.stringify(S)); S3.peakMult = (S.peakMult || 1) * pm; S3.discOv = dr; const z = compute(S3, D, { noDelay: true });
        return { name, peakMult: pm, disc: dr, rnpv: z.rnpv, peakTotal: z.peakTotal, unrisked: z.unrisked, lic: z.lic ? z.lic.value : null }; };
      out.scen = [sc("보수", 0.8, scenDisc(r, 1)), sc("중립", 1, null), sc("낙관", 1.2, scenDisc(r, -1))];
      if (out.neg && out.peakTotal > 0) { // rNPV가 0이 되는 피크매출 배수(이분법, 64배까지)
        const at = (k) => { const Z = JSON.parse(JSON.stringify(S)); Z.peakMult = (S.peakMult || 1) * k; return compute(Z, D, { noDelay: true, noSens: true }).rnpv; };
        let lo = 1, hi = 2; while (at(hi) < 0 && hi < 64) { lo = hi; hi *= 2; }
        if (at(hi) >= 0) { for (let i = 0; i < 30; i++) { const c2 = (lo + hi) / 2; if (at(c2) < 0) lo = c2; else hi = c2; } out.neg.be = hi; } else out.neg.be = null;
      }
    }
    out.rnpvKRW = N5 * S.fx / 100;
    return out;
  }

  function countOverrides(S) {
    let c = 0;
    const add = (x) => { if (has(x)) c++; };
    add(S.discOv);
    S.posOv.forEach(add); S.durOv.forEach(add); S.costOv.forEach(add);
    [S.ttpOv, S.diffOv, S.shareOv, S.loe1Ov, S.loe2Ov, S.loe3Ov, S.decayOv].forEach(add);
    for (const rg of REGIONS) {
      const o = S.reg[rg];
      ["pool", "inc", "setting", "recur", "bio", "line", "avail", "target", "treat", "cls", "priceRatio", "price", "gtn", "lag", "peak", "loe"].forEach((k) => add(o[k]));
    }
    return c;
  }

  const api = { compute, baseDate, baseMonth, scenDisc, SCEN_DD, checkScenario, defaults, DOSING, oneOff, posMult, PHASES, REGIONS, N_YEARS, countOverrides };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RNPV = api;
})(typeof window !== "undefined" ? window : globalThis);
