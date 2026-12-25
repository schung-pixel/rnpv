// ---------------------------------------------------------------- 간편 모드
// 시작 화면 → 핵심 질문 → 계산 순서대로 풀어 쓴 결과. 계산은 전문가 모드와 같은 S, R을 쓰고 여기서는 읽거나 입력값만 바꿈
// 화면(EZ.scr): home 시작, quick 질문, story 결과, pro 전문가 모드
const EZ = { scr: "home", W: null, st: 0, ans: {}, grp: null, cust: false };
const EZ_LV = "rnpv_level";
const ezEp = (W) => (W.indication ? D.epi.find((r) => r[0] === W.indication) : null);
const ezNon = (W) => wzNon(ezEp(W)) || (isCustomInd(W.indication) && !String(W.ta).startsWith("항암"));
const ezShort = (n) => String(n || "").replace(/^직접 입력: /, "").replace(/\s*\([^)]*\)$/, "");
const ezMod = (m) => ({ "저분자(Small molecule)": "저분자", "단일클론항체(mAb)": "항체", "미적용": "신약" }[m] || m);
const ezSt = (s) => s.replace("(NDA/BLA)", "");
const ezN = (v, d = 1) => trim((+v).toFixed(d));
const ezM = (v) => (v < 0 ? "−" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: Math.abs(v) < 1000 ? 1 : 0, maximumFractionDigits: Math.abs(v) < 1000 ? 1 : 0 }) + "M";
function ezWon(v) { // $M → 억 원, 조 원
  const e = Math.round(v * S.fx / 100), a = Math.abs(e), j = Math.floor(a / 10000), r = a % 10000;
  return (e < 0 ? "−" : "") + (j ? j.toLocaleString("ko-KR") + "조" + (r ? " " + r.toLocaleString("ko-KR") + "억" : "") : r.toLocaleString("ko-KR") + "억") + " 원";
}
const EZ_RG = { US: "미국", EU: "유럽 5개국", KR: "한국" };

// ---- 질문. 시작 질문과 '바꾸기' 창이 같은 정의를 씀. draw(box, W, upd): upd는 값을 바꾼 뒤 부름. why(W): 아직 넘어갈 수 없는 이유
function ezPickInd(W, v) {
  if (v !== W.indication) {
    wzEligClear(W); wzClassClear(W); W.bioName = null; W.biomarker = "없음"; W.bioSel = "아니오"; W.classShare = null; W.custom = null; W.setting = "표 정의 세팅";
    for (const g of E.REGIONS) Object.assign(W.reg[g], { bio: null, inc: null, cls: null, treat: null, setting: null, price: null });
    W.entryOrder = 2; W.nComp = 3; W.p3 = null; W.costOv = W.costOv.slice(); W.costOv[3] = null;
    for (const k of ["who", "cls", "price", "biom", "comp"]) delete EZ.ans[k];
  }
  W.indication = v; W.ta = taRec(v) || W.ta; W.poolBasis = "자동(적응증 기본)"; W.priceSeg = "자동(적응증 기본)";
  W.line = ezNon(W) ? "해당 없음" : W.line === "해당 없음" ? "1차" : W.line;
}
const ezCard = (o, on, pick) => { const b = document.createElement("button"); b.type = "button"; b.className = "ez-opt"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", on ? "true" : "false");
  b.innerHTML = `<b>${esc(o.label ?? o.v)}${o.rec ? ` <em class="wz-rec">추천</em>` : ""}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ""}`; b.onclick = () => { for (const x of b.parentElement.children) x.setAttribute("aria-checked", x === b ? "true" : "false"); pick(o.v); }; return b; }; // 넘어가는 동안 고른 것이 보이도록 먼저 표시
function ezCards(box, opts, cur, pick, cls) { const g = document.createElement("div"); g.className = "ez-opts" + (cls ? " " + cls : ""); g.setAttribute("role", "radiogroup"); for (const o of opts) g.append(ezCard(o, o.v === cur, pick)); box.append(g); return g; }
const ezP = (box, t, c = "ez-help") => { const p = document.createElement("p"); p.className = c; p.textContent = t; box.append(p); return p; };
// 질환 대분류. 데이터의 '비항암'은 성격이 다른 병이 섞여 있어 화면에서만 셋으로 나눔(계산에는 쓰지 않음)
const EZ_GRP = [
  { v: "고형암", label: "고형암", ex: "폐암, 유방암, 대장암" }, { v: "혈액암", label: "혈액암", ex: "백혈병, 림프종, 골수종" }, { v: "신경퇴행", label: "뇌와 신경 질환", ex: "알츠하이머병, 파킨슨병, 다발경화증" },
  { v: "대사", label: "대사 질환" }, { v: "면역", label: "자가면역 질환", ex: "류마티스관절염, 아토피피부염, 크론병" }, { v: "기타", label: "호흡기, 눈, 관절 질환" }];
function ezGrpOf(v) { if (isCustomInd(v)) return "cust"; const e = v && D.epi.find((x) => x[0] === v), g = e && e[1]; if (!e || !WZ_GROUPS.includes(g)) return null; if (g !== "비항암") return g; const ta = taRec(v); return /^(내분비|소화기)/.test(ta) ? "대사" : ta === "자가면역" ? "면역" : "기타"; }
const ezGrpInd = (g) => D.epi.map((x) => x[0]).filter((v) => ezGrpOf(v) === g);
const ezIndCards = (box, L, cur, pick) => ezCards(box, L.map((v) => { const m = /^(.*?)\s*\(([^)]*)\)$/.exec(v); return { v, label: m ? m[1] : v, sub: m ? m[2] : "" }; }), cur, pick, "tight");
// 목록에 없는 질환. W.custom에 답을 모으고 필수 항목이 차면 질환 행을 만들어 고른 것으로 침
const ezBlankCust = () => ({ name: "", ta: null, basis: null, pool: { US: null, EU: null, KR: null }, seg: null, elig: null, treat: null, src: "" });
const ezOnc = (c) => String((c && c.ta) || "").startsWith("항암");
const EZ_TA = { "항암-고형암": "고형암", "항암-혈액암": "혈액암", "항암-면역항암(IO)": "암(면역항암제)", "항암-전체": "그 밖의 암", "소화기(비IBD)": "소화기", "희귀질환(비항암)": "희귀질환(암 제외)", "만성 고유병률 질환": "환자가 많은 만성질환", "기타": "해당 없음" };
function ezCustSync(W) {
  const c = W.custom; if (!wzCustomOk(c)) return;
  const v = WZ_CP + c.name; customSync({ custom: c });
  if (!isCustomInd(W.indication)) { ezPickInd(W, v); W.custom = c; return; }
  if (W.ta !== c.ta) { W.ta = c.ta; W.line = ezOnc(c) ? "1차" : "해당 없음"; delete EZ.ans.who; }
  W.indication = v;
}
function ezNumS(cur, opt, pick) { // 적는 동안 바로 반영. 화면을 다시 그리지 않아 커서가 유지됨
  const el = wzNum(cur, opt, pick), i = el.querySelector("input"), read = () => { const v = parseNum(i.value); return v === "" || !isFinite(v) ? null : Math.min(opt.max ?? Infinity, Math.max(opt.min ?? -Infinity, opt.pct ? v / 100 : v)); };
  i.addEventListener("input", () => pick(read())); i.addEventListener("change", () => { const x = read(); if (x != null) i.value = opt.pct ? trim((x * 100).toFixed(2)) : Math.round(x).toLocaleString("en-US"); }); return el;
}
function ezPct(box, vals, cur, aria, set, upd) { // 비율 카드와 직접 입력
  const g = ezCards(box, vals.map((v) => ({ v, label: Math.round(v * 100) + "%" })), cur, (v) => { set(v); upd(true); }, "mini");
  const n = ezNumS(cur, { pct: true, unit: "% 직접 입력", min: 0, max: 1, ph: "예: 40", aria }, (v) => { set(v); [...g.children].forEach((b, i) => b.setAttribute("aria-checked", v != null && Math.abs(vals[i] - v) < 1e-9 ? "true" : "false")); upd(false, true); }); n.style.marginTop = "8px"; box.append(n);
}
const ezDrawGrp = (box, W, pick) => ezCards(box, EZ_GRP.map((g) => { const L = ezGrpInd(g.v); return { v: g.v, label: g.label, sub: g.ex ? `${g.ex} 등 ${L.length}개` : L.map(ezShort).join(", ") }; }).concat([{ v: "cust", label: "목록에 없는 질환", sub: "환자 수를 직접 넣어 계산합니다" }]), EZ.grp || ezGrpOf(W.indication), pick);
const ezNoCust = (W) => { if (W.custom) { if (S.custom === undefined) delete W.custom; else W.custom = null; } }; // 바꾼 것이 없으면 S와 같게 둠
function ezSetGrp(W, g) { // 분류를 바꿈. 질문 화면에서는 다른 분류의 질환 선택을 지움
  EZ.grp = g; if (g === "cust") { if (!W.custom) W.custom = ezBlankCust(); } else if (!isCustomInd(W.indication)) ezNoCust(W);
  if (EZ.scr === "quick" && ezGrpOf(W.indication) !== g) { W.indication = null; if (g !== "cust") ezNoCust(W); }
}
const EZ_Q = {
  grp: { t: "어떤 병을 치료하는 약인가요?", h: "먼저 큰 분류를 고르면 다음 화면에서 세부 질환을 고릅니다.", nm: "질환 분류", why: () => (EZ.grp ? "" : "분류를 골라 주세요."), draw(box, W, upd) { ezDrawGrp(box, W, (g) => { ezSetGrp(W, g); upd(true); }); } },
  ind: { t: () => (!EZ.grp ? "어떤 병을 치료하는 약인가요?" : EZ.grp === "cust" ? "어떤 질환인가요?" : `${EZ_GRP.find((x) => x.v === EZ.grp).label} 중 어떤 질환인가요?`), nm: "대상 질환",
    h: () => (EZ.grp === "cust" ? "질환 이름을 적고 가장 가까운 분야를 고르세요. 임상 성공확률은 그 분야의 값을 씁니다." : "환자 수와 성공확률의 기준이 됩니다."),
    why: (W) => { if (EZ.grp !== "cust") return W.indication ? "" : "질환을 골라 주세요."; const c = W.custom; return !c.name ? "질환 이름을 적어 주세요." : !c.ta ? "가장 가까운 분야를 골라 주세요." : !ezOnc(c) && !c.seg ? "희귀질환인지 골라 주세요." : ""; },
    draw(box, W, upd) {
      if (!EZ.grp) { ezDrawGrp(box, W, (g) => { ezSetGrp(W, g); upd(); }); return; } // '바꾸기' 창은 한 창에서 분류, 질환 순서로
      if (EZ.scr !== "quick") { const b = document.createElement("button"); b.type = "button"; b.className = "btn small"; b.textContent = "다른 분류 고르기"; b.style.marginBottom = "12px"; b.onclick = () => { if (!isCustomInd(W.indication)) ezNoCust(W); EZ.grp = null; upd(); }; box.append(b); }
      if (EZ.grp === "cust") {
        const c = W.custom; ezP(box, "질환 이름", "ez-lb"); box.append(wzText(c.name, "예: 쇼그렌증후군", "질환 이름", (v) => { c.name = v.trim(); ezCustSync(W); upd(false, true); }));
        ezP(box, "가장 가까운 분야", "ez-lb"); ezCards(box, WZ_TAG.flatMap((g) => g[1]).map((v) => ({ v, label: EZ_TA[v] || v, sub: v === "기타" ? "맞는 분야가 없을 때 씁니다" : "" })), c.ta, (v) => { c.ta = v; c.seg = ezOnc(c) ? "항암" : v.startsWith("희귀") ? "희귀" : c.seg === "항암" ? null : c.seg; ezCustSync(W); upd(true); }, "tight");
        if (c.ta && !ezOnc(c) && !c.ta.startsWith("희귀")) { ezP(box, "환자가 적은 희귀질환인가요?", "ez-lb"); ezCards(box, [{ v: "일반", label: "아니요", sub: "환자가 많고 가격 경쟁이 있는 약" }, { v: "희귀", label: "예", sub: "환자가 적고 값이 비싼 약" }], c.seg, (v) => { c.seg = v; ezCustSync(W); upd(true); }); }
        return;
      }
      ezCards(box, ezGrpInd(EZ.grp).map((v) => { const m = /^(.*?)\s*\(([^)]*)\)$/.exec(v); return { v, label: m ? m[1] : v, sub: m ? m[2] : "" }; }), W.indication, (v) => { ezPickInd(W, v); upd(true); }, "tight");
      if (EZ.scr === "quick") { ezP(box, "찾는 질환이 없으면 환자 수를 직접 넣어 계산할 수 있습니다.", "ez-help sp"); const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = "목록에 없는 질환 직접 입력"; b.onclick = () => { ezSetGrp(W, "cust"); setScr("quick"); }; box.append(b); }
    } },
  pool: { t: "환자는 몇 명인가요?", h: "진단받은 환자 수입니다. 이 약을 쓸 수 있는 비율은 뒤에서 따로 여쭙습니다. 비워 둔 지역의 매출은 0으로 계산합니다.", nm: "환자 수", why: (W) => (!W.custom.basis ? "환자를 세는 기준을 골라 주세요." : W.custom.pool.US > 0 ? "" : "미국 환자 수를 넣어 주세요."),
    draw(box, W, upd) {
      const c = W.custom; ezP(box, "환자를 세는 기준", "ez-lb"); ezCards(box, [{ v: "유병", label: "지금 병을 앓는 환자", sub: "꾸준히 약을 쓰는 만성질환에 맞습니다" }, { v: "발생", label: "1년에 새로 진단받는 환자", sub: "암이나 급성질환에 맞습니다" }], c.basis, (v) => { c.basis = v; ezCustSync(W); upd(); });
      for (const g of E.REGIONS) { ezP(box, EZ_RG[g] + (g === "US" ? "" : " (선택)"), "ez-lb"); box.append(ezNumS(c.pool[g], { int: true, unit: "명", min: 0, ph: g === "US" ? "필수" : "비우면 0", aria: EZ_RG[g] + " 환자 수" }, (v) => { c.pool[g] = v; ezCustSync(W); upd(false, true); })); }
      ezP(box, "환자 수의 출처 (선택)", "ez-lb"); box.append(wzText(c.src, "엑셀에 근거로 남습니다", "환자 수 출처", (v) => { c.src = v; ezCustSync(W); }));
    } },
  mod: { t: "어떤 종류의 약인가요?", h: "약의 종류에 따라 임상 성공확률과 독점 기간이 달라집니다.", nm: "약의 종류", why: (W, a) => (a.mod ? "" : "약의 종류를 골라 주세요. 모르면 '잘 모름'을 고르세요."),
    draw(box, W, upd) {
      ezCards(box, D.lists["모달리티"].filter((v) => v !== "미적용").concat("미적용").map((v) => ({ v, label: v === "미적용" ? "잘 모름" : v, sub: v === "미적용" ? "종류별 보정 없이 계산합니다" : WZ_MOD[v] || "" })), EZ.ans.mod ? W.modality : null, (v) => {
        const was = E.oneOff(W); W.modality = v; const once = v === "유전자치료" || v === "CAR-T"; W.dosing = once ? E.DOSING[2] : E.DOSING[0]; EZ.ans.mod = 1;
        if (once !== was) for (const g of E.REGIONS) { W.reg[g].dur = once ? 1 : E.defaults(D).reg[g].dur; W.reg[g].price = null; }
        upd(true); });
    } },
  stage: { t: "지금 개발이 어디까지 왔나요?", h: "진행 중인 단계를 고르세요. 앞 단계를 마치고 준비 중이면 다음 단계를 고릅니다.", nm: "개발 단계", why: (W) => (W.stage ? "" : "개발 단계를 골라 주세요."),
    draw(box, W, upd) { ezCards(box, E.PHASES.map((v) => ({ v, label: ezSt(v), sub: WZ_STAGE[v] })), W.stage, (v) => { if (v !== W.stage) W.progress = 0; W.stage = v; upd(true); }, "one"); } },
  who: { t: (W) => (isCustomInd(W.indication) ? "그중 이 약을 쓸 환자는 얼마나 되나요?" : ezNon(W) ? "환자 중 누구에게 쓰는 약인가요?" : "환자가 몇 번째로 받는 치료인가요?"), h: (W) => (isCustomInd(W.indication) ? "앞에서 넣은 환자 수에 아래 비율을 차례로 곱합니다." : ezNon(W) ? "이 약을 쓸 수 있는 환자의 범위입니다. 모르면 '추천'을 고르세요." : "임상시험의 환자 조건에 맞추세요. 뒤 차수일수록 대상 환자가 줄어듭니다."), nm: (W) => (ezNon(W) ? "대상 환자군" : "치료 순서"),
    why: (W, a) => { if (isCustomInd(W.indication)) return ezOnc(W.custom) && !a.who ? "치료 순서를 골라 주세요." : !has(W.custom.elig) ? "이 약을 쓸 수 있는 비율을 정해 주세요." : !has(W.custom.treat) ? "약물 치료를 받는 비율을 정해 주세요." : ""; if (!a.who) return "하나를 골라 주세요."; const m = wzTreatAsk(W).filter((x) => (x.kind === "wide" || x.g === "US") && !has(W.reg[x.g].treat)); return m.length ? m.map((x) => EZ_RG[x.g]).join(", ") + " 치료율을 넣어 주세요." : ""; },
    draw(box, W, upd) {
      const ep = ezEp(W); if (!ep) return;
      if (isCustomInd(W.indication)) {
        const c = W.custom;
        if (ezOnc(c)) { ezP(box, "환자가 몇 번째로 받는 치료인가요?", "ez-lb"); ezCards(box, ["1차", "2차", "3차 이상"].map((v) => ({ v, label: v + " 치료", sub: wzLineSub(ep, v) })), EZ.ans.who ? W.line : null, (v) => { W.line = v; EZ.ans.who = 1; upd(true); }, "one"); }
        ezP(box, "이 약을 쓸 수 있는 환자의 비율", "ez-lb"); ezP(box, "중증도나 병기처럼 임상시험의 환자 조건에 맞는 비율입니다. 모든 환자가 대상이면 100%를 고르세요."); ezPct(box, [0.1, 0.2, 0.3, 0.5, 1], c.elig, "대상 비율", (v) => { c.elig = v; if (!ezOnc(c)) EZ.ans.who = 1; ezCustSync(W); }, upd);
        ezP(box, "그중 실제로 약물 치료를 받는 비율", "ez-lb"); ezPct(box, [0.5, 0.7, 0.8, 1], c.treat, "치료율", (v) => { c.treat = v; ezCustSync(W); }, upd);
        return;
      }
      if (!ezNon(W)) { ezCards(box, ["1차", "2차", "3차 이상"].map((v) => ({ v, label: v + " 치료", sub: wzLineSub(ep, v) })), EZ.ans.who ? W.line : null, (v) => { W.line = v; EZ.ans.who = 1; upd(true); }, "one"); return; }
      const L = (WZ_ELIG[W.indication] || { list: [] }), list = L.list.length ? L.list : [Object.assign(WZ_ALL("환자 구분 없이 모두"), { rec: true })], pk = EZ.ans.who ? list.findIndex((o) => wzEligVals(o).every((x, i) => has(W.reg[E.REGIONS[i]].setting) && Math.abs(x - W.reg[E.REGIONS[i]].setting) < 1e-9)) : -1;
      ezCards(box, list.map((o, i) => ({ v: i, label: `${o.t} ${wzPctR(wzEligVals(o))}`, sub: o.sub, rec: o.rec })), pk < 0 ? null : pk, (i) => { const a = wzEligVals(list[i]); wzSetElig(W, () => E.REGIONS.forEach((g, k) => { W.reg[g].setting = a[k]; })); EZ.ans.who = 1; upd(!wzTreatAsk(W).length); }, "one");
      if (pk >= 0 && list[pk].src) ezP(box, "근거: " + list[pk].src, "ez-src");
      const ask = EZ.ans.who ? wzTreatAsk(W) : [];
      if (ask.length) { ezP(box, "진단받은 환자 중 실제로 약물 치료를 받는 비율은 자료가 없어 여쭙습니다. " + (WZ_TREF[W.indication] || ""), "ez-help sp"); const g = document.createElement("div"); g.className = "wz-grid";
        for (const x of ask) { const l = document.createElement("label"); l.textContent = EZ_RG[x.g]; g.append(l, wzNum(W.reg[x.g].treat, { pct: true, unit: "%", min: 0, max: 1, ph: x.kind === "wide" || x.g === "US" ? "필수" : "비우면 0", aria: EZ_RG[x.g] + " 치료율" }, (v) => { W.reg[x.g].treat = v; upd(); })); } box.append(g); }
    } },
  patent: { t: "물질특허는 언제 끝나나요?", h: "특허가 끝나면 복제약이 나와 매출이 줄기 때문에 필요한 값입니다. 특허 연장과 자료보호 기간은 나라별 규칙으로 계산해 더합니다.", nm: "특허 만료", why: (W, a) => (a.patent || has(W.patentExpiry) ? "" : "연도를 넣거나 '아직 모름'을 골라 주세요."),
    draw(box, W, upd) {
      const df = E.defaults(D).patentExpiry, r = document.createElement("div"); r.className = "ez-line";
      r.append(wzNum(W.patentExpiry, { unit: "년", min: 2000, max: 2100, ph: "예: 2041", aria: "물질특허 만료연도" }, (v) => { W.patentExpiry = v == null ? null : Math.round(v); if (v == null) delete EZ.ans.patent; else EZ.ans.patent = 1; upd(); })); box.append(r);
      ezCards(box, [{ v: 1, label: "아직 모름", sub: `임시로 ${df}년을 넣고 계산합니다. 나중에 바꿀 수 있습니다` }], EZ.ans.patent === 2 ? 1 : 0, () => { W.patentExpiry = null; EZ.ans.patent = 2; upd(true); }, "one");
    } },
  price: { t: (W) => (E.oneOff(W) && W.dosing === E.DOSING[2] ? "비슷한 약의 미국 1회 치료비는 얼마인가요?" : "비슷한 약의 미국 1년 약값은 얼마인가요?"), nm: "약값",
    h: (W) => (ezNeedPrice(W) ? "이 질환은 약값의 폭이 커서 평균으로 대신할 값이 없습니다. 같은 병에 쓰는 약의 미국 정가를 넣어 주세요. " : "비워 두면 미국 항암 신약의 출시가 중앙값을 씁니다. 같은 병에 쓰는 약의 미국 정가를 넣으면 더 정확합니다. ") + "유럽과 한국 가격은 미국 가격에 지역별 비율을 곱해 정합니다.",
    why: (W) => (ezNeedPrice(W) && !(W.reg.US.price > 0) ? "약값을 넣어 주세요." : ""),
    draw(box, W, upd) {
      const l1 = document.createElement("label"); l1.className = "ez-lb"; l1.textContent = "미국 정가";
      box.append(l1, wzNum(W.reg.US.price, { int: true, unit: W.dosing === E.DOSING[2] ? "달러 / 1회" : "달러 / 1년", min: 0, ph: ezNeedPrice(W) ? "필수" : "비우면 " + fmt.int(D.seg.find((x) => x[0] === "항암")[10]), aria: "미국 약값" }, (v) => { W.reg.US.price = v; if (v == null) delete EZ.ans.price; else EZ.ans.price = 1; upd(); }));
      const l2 = document.createElement("label"); l2.className = "ez-lb"; l2.textContent = "비교한 약 이름(선택)"; box.append(l2, wzText(W.comparator, "엑셀에 근거로 남습니다", "비교 약물", (v) => { W.comparator = v; }));
    } },
  cls: { t: "대상 환자 중 얼마나 이 계열의 약을 쓸까요?", h: "같은 원리로 작용하는 약을 한 계열로 봅니다. 예: 면역관문억제제, HER2 표적 ADC. 이 비율이 클수록 매출이 커집니다.", nm: "같은 계열을 쓰는 비율", why: (W, a) => (has(W.classShare) ? "" : wzPrev(W) ? "계열을 고르거나 비율을 넣어 주세요." : a.cls !== 2 && (EZ.scr === "quick" || W.indication !== S.indication) ? "비율을 고르세요. 모르면 '모름'을 고르세요." : ""),
    draw(box, W, upd) {
      const prev = wzPrev(W), L = (prev && WZ_CLASS[W.indication]) || { list: [] }, cp = L.list.length ? wzClassPick(W.indication, E.REGIONS.map((g) => W.reg[g].cls)) : null;
      const all = (v) => { W.classShare = v; for (const g of E.REGIONS) W.reg[g].cls = null; if (v != null) EZ.ans.cls = 1; else if (prev) delete EZ.ans.cls; else EZ.ans.cls = 2; };
      if (L.list.length) { ezCards(box, L.list.map((o, i) => ({ v: i, label: `${o.t} ${wzClsR(o.r)}`, sub: o.sub, rec: o.rec })), cp ? L.list.indexOf(cp) : null, (i) => { wzSetClass(W, L.list[i].r); EZ.ans.cls = 1; const c = wzCompRec(W.indication, L.list[i]); if (c && EZ.ans.comp !== 1) { W.nComp = c.n; W.entryOrder = c.ord; EZ.ans.comp = 2; } upd(true); }, "one");
        if (cp) ezP(box, "근거: " + cp.src + (cp.r.some((x) => !has(x)) ? ". 자료를 찾지 못한 지역은 매출을 0으로 계산합니다." : ""), "ez-src"); }
      else ezCards(box, [0.1, 0.2, 0.3, 0.5].map((v) => ({ v, label: v * 100 + "%" })).concat(prev ? [] : [{ v: null, label: "모름", sub: "100%로 계산(실제보다 클 수 있음)" }]), has(W.classShare) ? W.classShare : EZ.ans.cls === 2 || EZ.scr !== "quick" ? null : undefined, (v) => { all(v); upd(true); }, "tight");
      const l = document.createElement("label"); l.className = "ez-lb"; l.textContent = "직접 입력"; box.append(l, wzNum(cp ? null : W.classShare, { pct: true, unit: "%", min: 0, max: 1, ph: "예: 30", aria: "계열 점유율" }, (v) => { all(v); upd(); }));
    } },
  comp: { t: "같은 계열에 경쟁 약이 몇 개나 있을까요?", h: "우리 약을 포함한 개수와 나오는 순서로 계열 안에서 차지할 몫을 정합니다. 늦게 나올수록 몫이 작아집니다.", nm: "계열 안 경쟁", why: () => "",
    draw(box, W, upd) {
      const set = () => { EZ.ans.comp = 1; upd(); };
      ezP(box, "우리 약을 포함한 제품 수", "ez-lb"); ezCards(box, [1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ v, label: v + "개" + (v === 8 ? " 이상" : "") })), W.nComp, (v) => { W.nComp = v; if (W.entryOrder > v) W.entryOrder = v; set(); }, "mini");
      ezP(box, "우리 약이 나오는 순서", "ez-lb"); ezCards(box, [1, 2, 3, 4, 5, 6].map((v) => ({ v, label: v + "번째" })), W.entryOrder, (v) => { W.entryOrder = v; if (W.nComp < v) W.nComp = v; set(); }, "mini");
      ezP(box, "경쟁 약과 비교한 우위", "ez-lb"); ezCards(box, [{ v: "열위", label: "떨어짐" }, { v: "동등", label: "비슷함" }, { v: "우위", label: "나음" }], W.diff, (v) => { W.diff = v; set(); }, "mini");
    } },
  dur: { t: (W) => wzDurQ(W).title, h: (W) => wzDurQ(W).help, nm: "투여 기간", why: (W) => (wzDurQ(W).over ? "1년 이하로 넣어 주세요." : ""),
    draw(box, W, upd) { const q = wzDurQ(W); box.append(wzDurCtl(W, (v) => { q.set(v); EZ.ans.dur = 1; upd(); })); } },
  biom: { t: "특정 바이오마커가 있는 환자만 대상인가요?", h: "예: HER2 양성, EGFR 변이. 대상 환자는 줄고, 환자를 골라 시험하는 만큼 임상 성공확률은 올라갑니다.", nm: "바이오마커", why: () => "",
    draw(box, W, upd) { ezCards(box, biomAllowed(W.indication).map((v) => ({ v, label: v === "없음" ? "아니요, 전체 환자" : v })), W.biomarker, (v) => { W.biomarker = v; W.bioName = null; W.bioSel = v === "없음" ? "아니오" : "예"; for (const g of E.REGIONS) W.reg[g].bio = null; EZ.ans.biom = 1; upd(); }, "tight"); } },
  prog: { t: "지금 단계는 얼마나 진행됐나요?", h: "남은 기간과 비용에만 반영합니다. 성공확률은 바뀌지 않습니다.", nm: "단계 진행률", why: () => "",
    draw(box, W, upd) { ezCards(box, [[0, "막 시작"], [0.25, "초반"], [0.5, "절반"], [0.8, "거의 끝"]].map(([v, l]) => ({ v, label: l, sub: v * 100 + "%" })), W.progress, (v) => { W.progress = v; EZ.ans.prog = 1; upd(); }, "tight"); } },
  disc: { t: "미래의 돈을 해마다 얼마나 깎아 볼까요?", h: "10년 뒤의 100원은 지금의 100원보다 가치가 낮습니다. 그 차이를 반영하는 비율이 할인율이며, 높을수록 현재 가치가 작아집니다.", nm: "할인율", why: () => "",
    draw(box, W, upd) { ezCards(box, D.disc.map((x) => ({ v: x[0], label: ezN(x[1] * 100, 2) + "%", sub: x[0].replace(/\s*[\d.]+%$/, "") })), has(W.discOv) ? null : W.discBasis, (v) => { W.discBasis = v; W.discOv = null; EZ.ans.disc = 1; upd(); }); } },
};
const ezT = (x, W) => (typeof x === "function" ? x(W) : x);
const ezNeedPrice = (W) => wzNeedPrice(W) || W.dosing === E.DOSING[2];
const ezSeq = (W) => { const cu = EZ.grp === "cust" || isCustomInd(W.indication), price = cu && !isCustomInd(W.indication) ? W.custom && W.custom.ta && !ezOnc(W.custom) : W.indication && ezNeedPrice(W); return ["grp", "ind"].concat(cu ? ["pool"] : [], ["mod", "stage", "who", "patent"], price ? ["price"] : [], ["cls"]); };

// ---- 화면 전환. 앞으로 가면 오른쪽에서, 이전으로 가면 왼쪽에서 들어오고 진행 막대와 단추는 제자리에 둠
const ezPos = () => ({ home: 0, quick: 1 + EZ.st, story: 100, pro: 200 }[EZ.scr]);
function ezLeave() { // 지금 화면을 그대로 들고 있다가 새 화면이 그려진 뒤 움직임
  const box = $("#easy"), old = box.hidden ? null : box.querySelector(".ez-pg") || box.firstElementChild, scr = EZ.shown, pos = EZ.pos, u = box.querySelector(".ez-prog u"), w0 = u && u.style.width, a = old && old.getBoundingClientRect();
  return () => {
    const now = ezPos(), first = pos == null; EZ.shown = EZ.scr; EZ.pos = now; if (first || now === pos || reduceMotion()) return;
    if (EZ.scr === "pro") { fadeIn($(".wrap")); return; }
    const step = scr === "quick" && EZ.scr === "quick", el = step ? box.querySelector(".ez-pg") : box.firstElementChild, side = (step || EZ.scr === "home" || scr === "home") && EZ.scr !== "story" ? (now > pos ? 1 : -1) * 28 : 0; if (!el) return;
    const g0 = $("#ezGhost"); if (g0) g0.remove();
    if (old && scr !== "pro") {
      const g = document.createElement("div"), i = document.createElement("div"); g.id = "ezGhost"; g.inert = true; g.setAttribute("aria-hidden", "true"); i.className = step ? "ez ez-quick" : "ez";
      i.style.cssText = `position:absolute;left:${a.left}px;top:${a.top}px;width:${a.width}px;max-width:none;margin:0;padding:0`; i.append(old); g.append(i); document.body.append(g);
      const m = g.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${-side * 0.6}px)` }], { duration: 110, easing: "ease-out", fill: "forwards" }); m.onfinish = m.oncancel = () => g.remove();
    }
    el.style.pointerEvents = "none"; setTimeout(() => { el.style.pointerEvents = ""; }, 240); // 연달아 눌러 다음 질문까지 답하는 일을 막음
    el.animate([{ opacity: 0, transform: side ? `translateX(${side}px)` : "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 230, delay: 80, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" });
    const u2 = box.querySelector(".ez-prog u"); if (step && w0 && u2) u2.animate([{ width: w0 }, { width: u2.style.width }], { duration: 320, easing: "cubic-bezier(.2,.7,.2,1)" });
  };
}
function setScr(x, keep) {
  const move = ezLeave();
  EZ.scr = x; document.body.dataset.scr = x; const pro = x === "pro";
  $("#easy").hidden = pro; document.querySelectorAll("[data-pro]").forEach((e) => { e.hidden = !pro; });
  document.querySelectorAll("#lvSeg button").forEach((b) => b.setAttribute("aria-pressed", (b.dataset.lv === "pro") === pro ? "true" : "false"));
  try { localStorage.setItem(EZ_LV, pro ? "pro" : "easy"); } catch (e) {}
  if (pro) { if (!isMobile()) fitTopbar(); syncTabs(false); renderTab(); } else { $("#topbar").classList.remove("two"); ezRender(); }
  if (!keep) { scrollTo(0, 0); const h = !pro && $("#easy h2"); if (h) h.focus({ preventScroll: true }); }
  move();
}
function ezRender() { if (!S) return; ({ home: ezHome, quick: ezQuick, story: ezStory }[EZ.scr] || (() => {}))(); }
// 다른 입력 방식이나 불러오기를 마친 뒤: 기술이전은 전문가 모드에만 있으므로 그쪽으로
function ezAfter() { EZ.ans = S.ez && S.ez.ans ? clone(S.ez.ans) : {}; if (EZ.scr !== "pro") setScr(isLo() ? "pro" : "story"); }
const ezSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ezIsEx = () => ezSame(mergeDefaults(S), mergeDefaults(defaultsAll()));
function ezDirty() { if (ezIsEx()) return false; const x = store.list.find((y) => y.name === S.name), r = !x || !ezSame(mergeDefaults(x.scenario), mergeDefaults(S)); customSync(S); return r; }
function ezGuard(go) { // 저장하지 않은 작업을 덮어쓰기 전에 물음
  if (!ezDirty()) { go(); return; }
  openPopup("작업 중인 약이 있습니다", `<p style="margin:0 0 14px">저장하지 않은 약: <b>${esc(S.name || "이름 없음")}</b><br>새로 시작하면 지금 값은 사라집니다.</p><div class="wz-start"><button class="btn primary" type="button" id="ezG1">저장하고 새로 시작</button><button class="btn" type="button" id="ezG2">저장하지 않고 시작</button></div>`,
    (b) => { b.querySelector("#ezG1").onclick = async () => { closePopup(); await saveScenario(); go(); }; b.querySelector("#ezG2").onclick = () => { closePopup(); go(); }; }, "pop-sm");
}
function ezStart() { ezGuard(() => { WZ = null; EZ.W = wzBlank(); EZ.W.mode = "asset"; EZ.W.dosing = E.DOSING[0]; const d = E.defaults(D); for (const g of E.REGIONS) EZ.W.reg[g].dur = d.reg[g].dur; EZ.st = 0; EZ.ans = {}; EZ.grp = null; setScr("quick"); }); }
function ezExample() { ezGuard(() => { S = defaultsAll(); EZ.ans = {}; syncForm(); runNow(); setScr("story"); }); }

// ---- 시작 화면
function ezHome() {
  customSync(S); // 질문을 그만두면 적던 질환을 목록에서 뺌
  const cur = !ezIsEx(), L = store.list.filter((x) => !(cur && x.name === S.name)).slice(0, 4);
  $("#easy").innerHTML = `<section class="ez-home">
    <h2 tabindex="-1">어떤 약을 개발 중인가요?</h2>
    <p class="ez-lead">질문 7개에 답하면 예상 매출과 현재 가치, 그 값이 나온 과정을 차례로 보여드립니다. 모르는 값은 공개 자료의 값으로 채웁니다.</p>
    <div class="ez-ways">
      <button type="button" class="ez-way first" id="ezGo"><b>질문에 답하기</b><span>질병, 약의 종류, 개발 단계처럼 아는 것부터 고릅니다. 가장 쉬운 방법입니다.</span></button>
      <button type="button" class="ez-way" id="ezNl"><b>문장으로 적기</b><span>"유방암 2차 치료 ADC, 임상 2상"처럼 적으면 입력값으로 바꿉니다.</span></button>
      <button type="button" class="ez-way" id="ezEx"><b>예시 먼저 보기</b><span>유방암 항체약물접합체 사례로 결과 화면을 살펴봅니다.</span></button>
    </div>
    ${cur || L.length ? `<h3 class="ez-g">이어서 보기</h3><div class="ez-list">${cur ? `<button type="button" id="ezCur"><b>${esc(S.name || "이름 없는 약")}</b><span>${esc(ezShort(S.indication))}, ${esc(ezSt(S.stage))}, ${isLo() ? "기술이전 화면" : "현재 가치 " + ezM(R.multi ? R.multi.total : R.rnpv)}</span><i>마지막 작업</i></button>` : ""}${L.map((x) => `<button type="button" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><span>${scenMeta(x.summary || {})}</span><i>${esc((x.savedAt || "").slice(0, 10))}</i></button>`).join("")}</div>${store.list.length > 4 ? `<button type="button" class="btn small" id="ezMore">저장한 약 모두 보기</button>` : ""}` : ""}
    <div class="ez-how"><h3>이렇게 계산합니다</h3><ol><li><b>환자 수</b>에 약을 쓸 비율과 약값을 곱해 매출을 구합니다.</li><li>매출에서 비용과 세금을 뺀 <b>이익</b>을 구합니다.</li><li>임상과 허가를 통과할 <b>성공확률</b>을 곱합니다.</li><li>남은 개발비를 빼고 지금 시점의 <b>현재 가치</b>로 바꿉니다.</li></ol></div>
  </section>`;
  $("#ezGo").onclick = ezStart; $("#ezNl").onclick = () => ezGuard(() => openNl()); $("#ezEx").onclick = ezExample;
  const c = $("#ezCur"); if (c) c.onclick = () => ezAfter(); const m = $("#ezMore"); if (m) m.onclick = openScenarios;
  $("#easy").querySelectorAll("[data-id]").forEach((b) => b.onclick = () => ezGuard(() => { const x = store.list.find((y) => y.id === b.dataset.id); if (x) loadScenario(x.scenario); }));
}

// ---- 핵심 질문
function ezQuick() {
  const W = EZ.W; if (!W) { setScr("home"); return; }
  const seq = ezSeq(W); EZ.st = Math.min(EZ.st, seq.length - 1); const k = seq[EZ.st], q = EZ_Q[k], last = EZ.st === seq.length - 1;
  $("#easy").innerHTML = `<section class="ez-quick"><div class="ez-prog"><button type="button" class="btn small" id="ezBack">${EZ.st ? "이전 질문" : "처음 화면"}</button><span><b>${EZ.st + 1}</b> / ${seq.length}</span><i aria-hidden="true"><u style="width:${((EZ.st + 1) / seq.length) * 100}%"></u></i></div>
    <div class="ez-pg"><h2 tabindex="-1">${esc(ezT(q.t, W))}</h2><p class="ez-lead">${esc(ezT(q.h, W))}</p><div id="ezBox"></div></div>
    <div class="ez-next"><span id="ezWhy" role="status"></span><button type="button" class="btn primary" id="ezNext">${last ? "결과 보기" : "다음"}</button></div></section>`;
  const go = () => { if (q.why(W, EZ.ans)) return; const s2 = ezSeq(W); if (EZ.st >= s2.length - 1) { ezDone(); return; } EZ.st++; setScr("quick"); };
  const nav = () => { const w = q.why(W, EZ.ans); $("#ezNext").disabled = !!w; $("#ezWhy").textContent = w; };
  const upd = (next, soft) => { if (soft) { nav(); return; } if (next && !q.why(W, EZ.ans)) { const n = ezSeq(W); if (EZ.st < n.length - 1) { go(); return; } } const f = document.activeElement && document.activeElement.getAttribute("aria-label"); draw(); if (f) { const e = [...$("#ezBox").querySelectorAll("input")].find((x) => x.getAttribute("aria-label") === f); if (e) e.focus({ preventScroll: true }); } $("#ezNext").textContent = EZ.st >= ezSeq(W).length - 1 ? "결과 보기" : "다음"; };
  const draw = () => { const b = $("#ezBox"); b.innerHTML = ""; q.draw(b, W, upd); nav(); };
  draw(); $("#ezNext").onclick = go;
  $("#ezBack").onclick = () => { if (EZ.st) { EZ.st--; setScr("quick"); } else setScr("home"); };
}
function ezDone() {
  const W = EZ.W; if (!has(W.patentExpiry)) W.patentExpiry = E.defaults(D).patentExpiry;
  W.name = autoName(W); W.lo.targetStage = nextStage(W.stage); W.ez = { ans: clone(EZ.ans) };
  const er = scenErr(W); if (er) { toast(er); return; }
  S = mergeDefaults(W); customSync(S); syncForm(); runNow(); persistDraft(); EZ.W = null; setScr("story");
  try { localStorage.setItem(WZ_SEEN, "1"); } catch (e) {}
}

// ---- 가정 하나 바꾸기: 적용 전에 바뀔 값을 먼저 보여줌
function ezEdit(k) {
  WZ = null; const q = EZ_Q[k], W = clone(S), keep = clone(EZ.ans), base = R.multi ? R.multi.total : R.rnpv; EZ.grp = k === "ind" && isCustomInd(S.indication) ? "cust" : null; let done = false;
  for (const x of ["mod", "who"]) EZ.ans[x] = EZ.ans[x] || 1; // 이미 값이 있는 항목. 질환을 바꾸면 ezPickInd가 지워 다시 물음
  openPopup(ezT(q.nm, W) + " 바꾸기", `<div class="ez-edit"><h3 id="ezEt"></h3><p class="ez-help" id="ezEh"></p><div id="ezEb"></div></div><div class="ez-ef"><p id="ezEp" role="status"></p><button type="button" class="btn primary" id="ezEo">적용</button></div>`, (b) => {
    const chain = () => (k === "ind" || k === "mod" ? ezSeq(W).filter((x) => x !== k && x !== "grp" && ((x === "pool" && k === "ind") || EZ_Q[x].why(W, EZ.ans))) : []);
    const add = (x) => { const bx = $("#ezEb"), h = document.createElement("h3"); h.className = "sp"; h.textContent = ezT(EZ_Q[x].t, W); bx.append(h); EZ_Q[x].draw(bx, W, draw); };
    const draw = (_, soft) => { // soft: 글자를 적는 중이라 이미 그린 칸은 두고 새 질문만 덧붙임
      const n = chain(), old = EZ.more; if (soft) { const p = n.filter((x) => !old.includes(x)); EZ.more = old.concat(p); p.forEach(add); }
      else { const q2 = ezSeq(W); $("#ezEt").textContent = ezT(q.t, W); $("#ezEh").textContent = ezT(q.h, W); const bx = $("#ezEb"); bx.innerHTML = ""; q.draw(bx, W, draw); (EZ.more = q2.filter((x) => old.includes(x) || n.includes(x))).forEach(add); }
      const why = q.why(W, EZ.ans) || EZ.more.map((x) => EZ_Q[x].why(W, EZ.ans)).find(Boolean) || "", same = ezSame(W, S), r = why || same ? null : wzCalc(W);
      $("#ezEo").disabled = !!why || same; $("#ezEp").innerHTML = why ? esc(why) : same ? `지금 현재 가치 <b>${ezM(base)}</b>` : r ? `현재 가치 <b>${ezM(base)}</b>에서 <b>${ezM(r.multi ? r.multi.total : r.rnpv)}</b>${"으로 바뀝니다"}` : "계산할 수 없는 조합입니다.";
    };
    EZ.more = []; draw();
    $("#ezEo").onclick = () => { const er = scenErr(W); if (er) { toast(er); return; } done = true; if (EZ.ans[k] !== 2) EZ.ans[k] = 1; W.ez = { ans: clone(EZ.ans) }; S = mergeDefaults(W); customSync(S); closePopup(); syncForm(); runNow(); toast(ezT(q.nm, S) + " 가정을 바꿨습니다."); };
  }, "pop-ez");
  const L0 = $("#popLayer"), mo = new MutationObserver(() => { if (L0.hidden) { mo.disconnect(); if (!done) { EZ.ans = keep; customSync(S); } } }); mo.observe(L0, { attributes: true, attributeFilter: ["hidden"] }); // 취소하면 답한 표시도 되돌림
}

// ---- 결과: 계산 순서대로
function ezAssume() { // [키, 지금 값, 설명, 상태]. 상태: def 기본값, rec 추천값, in 직접 고름
  const B = wzBlank(), d = E.defaults(D), a = EZ.ans, st = (k, isDef) => (a[k] === 2 ? (k === "comp" ? "rec" : "def") : a[k] ? "in" : isDef ? "def" : "in"), x = R.reg.US, out = [];
  const none = !has(S.classShare) && !has(S.shareOv);
  if (!has(S.shareOv)) out.push(["cls", fmt.pct(x.cls, 0), none ? "값이 없어 대상 환자가 모두 이 계열의 약을 쓴다고 계산했습니다. 실제보다 클 수 있습니다." : "", st("cls", none)]);
  out.push(["price", "$" + fmt.int(x.price), !has(S.reg.US.price) ? "미국 항암 신약의 출시가 중앙값입니다. 비슷한 약의 정가로 바꾸면 정확해집니다." : "", has(S.reg.US.price) ? "in" : "def"]);
  if (S.dosing !== E.DOSING[2]) out.push(["dur", ezN(x.dur, 2) + "년", "", st("dur", x.dur === d.reg.US.dur)]);
  if (!has(S.shareOv)) out.push(["comp", `${S.nComp}개 중 ${S.entryOrder}번째`, a.comp ? "" : S.nComp === B.nComp && S.entryOrder === B.entryOrder ? "조사한 값이 아니라 임시로 둔 값입니다." : "", st("comp", S.nComp === B.nComp && S.entryOrder === B.entryOrder && S.diff === B.diff)]);
  if (!has(S.reg.US.bio)) out.push(["biom", S.biomarker === "없음" ? "없음" : S.biomarker, "", st("biom", S.biomarker === "없음")]);
  out.push(["patent", S.patentExpiry + "년", a.patent === 2 ? "아직 모른다고 답해 임시로 넣은 값입니다." : "", a.patent === 2 ? "def" : "in"]);
  out.push(["prog", fmt.pct(S.progress, 0), "", st("prog", S.progress === 0)]);
  out.push(["disc", fmt.pct(R.disc), "", st("disc", !has(S.discOv) && S.discBasis === d.discBasis)]);
  return out;
}
const EZ_TAG = { def: ["기본값", "ov"], rec: ["추천값", "info"], in: ["입력함", "ok"] };
const EZ_SN = (n) => ({ "피크매출": "최고 매출", "매출원가+판관비율": "원가와 판매관리비", "출시 1년 지연": "출시가 1년 늦어질 때" }[n] || n.replace(/^PoS: (.*?)(\(.*\))?$/, "$1 성공확률"));
const ezSrc = (...ids) => ids.map((i) => D.sources.find((s) => String(s[0]) === String(i))).filter(Boolean).map((s) => `<li>${s[2] && /^https?:/.test(s[2]) ? `<a href="${esc(s[2])}" target="_blank" rel="noopener">${esc(s[1])}</a>` : esc(s[1])}</li>`).join("");
function ezTile(lb, v, k, sub, op) { // 숫자 하나. k가 있으면 눌러서 바꿈
  const tag = k ? "button" : "div";
  return `<div class="ez-g1">${op ? `<span class="op">${op}</span>` : ""}<${tag} class="ez-t"${k ? ` type="button" data-ed="${k}" title="눌러서 바꾸기"` : ""}><small>${esc(lb)}</small><b>${v}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</${tag}></div>`;
}
function ezStory() {
  const r = R, U = r.reg.US, MU = r.multi, tot = MU ? MU.total : r.rnpv, neg = tot < 0, m = r.model, cur = E.PHASES.indexOf(S.stage), non = ezNon(S), prev = r.basis !== "연간 발생";
  const A = ezAssume(), nd = A.filter((x) => x[3] === "def").length, treatN = (x) => x.target * x.treat, sumK = m.reduce((a, p) => a + p.K, 0), sumTax = r.years.reduce((a, y) => a + y.taxv * y.df, 0), cr = S.cogs + S.sga + S.royIn;
  const box = $("#easy"), top = scrollY, open = [...box.querySelectorAll("details[open]")].map((x) => x.dataset.k);
  const fr = Math.min(0.9, r.com.entryShare * r.com.diffF), us3 = (f) => E.REGIONS.map((g) => `<td>${f(r.reg[g], g)}</td>`).join(""), row = (n, f) => `<tr><td>${n}</td>${us3(f)}</tr>`;
  const tbl = (rows) => `<div class="tbl-wrap"><table class="grid"><thead><tr><th></th><th>미국</th><th>유럽 5개국</th><th>한국</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const step = (n, t, say, body, src, extra) => `<section class="ez-step" id="ezS${n}"><h3><i>${n}</i>${t}</h3><p class="say">${say}</p>${body}${extra || ""}${src ? `<details class="mini" data-k="s${n}"><summary>근거</summary><ul class="ez-ul">${src}</ul></details>` : ""}</section>`;
  // 1 환자
  const s1 = [ezTile(prev ? "미국 환자" : "미국 신규 환자", fmt.int(U.pool) + "명", "ind", prev ? "지금 병을 앓는 환자" : "1년에 새로 진단")];
  if (Math.abs(U.setting + U.recur - 1) > 1e-9 || non) s1.push(ezTile(non ? "대상 환자군" : "대상 병기", fmt.pct(U.setting + U.recur), non ? "who" : null, has(S.reg.US.setting) ? "고른 환자군의 비율" : r.epiRow[9] + (U.recur > 0 ? ", 재발 포함" : ""), "×"));
  if (Math.abs(U.bio - 1) > 1e-9) s1.push(ezTile("바이오마커", fmt.pct(U.bio), has(S.reg.US.bio) ? null : "biom", S.bioName || S.biomarker, "×"));
  if (!non) s1.push(ezTile("치료 순서", fmt.pct(U.line), "who", S.line + " 치료까지 오는 비율", "×"));
  s1.push(ezTile("치료율", fmt.pct(U.treat), null, "실제로 약물 치료를 받는 비율", "×"));
  // 2 매출
  const s2 = [ezTile("치료받는 환자", fmt.int(treatN(U)) + "명", null, "1단계 결과")];
  if (has(S.shareOv)) s2.push(ezTile("시장 점유율", fmt.pct(U.share), null, "직접 입력", "×"));
  else { s2.push(ezTile("같은 계열을 쓰는 비율", fmt.pct(U.cls), "cls", has(S.classShare) ? "" : "값이 없어 100%", "×")); s2.push(ezTile("그중 우리 약의 몫", fmt.pct(fr), "comp", `${S.nComp}개 중 ${S.entryOrder}번째`, "×")); }
  if (S.dosing !== E.DOSING[2]) s2.push(ezTile("투여 기간", ezN(U.dur, 2) + "년", "dur", "환자 한 명당", "×"));
  s2.push(ezTile("실제 받는 약값", "$" + fmt.int(U.price * (1 - U.gtn)), "price", `정가 $${fmt.int(U.price)}에서 할인 ${fmt.pct(U.gtn, 0)}`, "×"));
  if (r.split) s2.push(ezTile("새 환자 비율", fmt.pct(U.flow), null, "한 번 치료하는 약이라 새로 생기는 환자만", "×"));
  const pkOv = has(S.reg.US.peak), miss = E.REGIONS.filter((g) => !(r.reg[g].peak > 0)).map((g) => EZ_RG[g]);
  // 6 가치
  const wf = [["성공했을 때의 이익", r.N7, 0, r.N7], ["실패할 가능성", -(1 - r.LOA) * r.N7, r.LOA * r.N7, r.N7], ["남은 개발비", -sumK, r.LOA * r.N7 - sumK, r.LOA * r.N7], ["출시 준비 비용", -r.N8r, r.rnpv, r.LOA * r.N7 - sumK]];
  const lo = Math.min(0, ...wf.flatMap((x) => [x[2], x[3]])), hi = Math.max(1e-6, ...wf.flatMap((x) => [x[2], x[3]])), X = (v) => ((v - lo) / (hi - lo)) * 100;
  const wfH = `<div class="ez-wf">${wf.map(([n, v, a, b], i) => `<div><span>${n}</span><span class="bar"><i class="${i === 0 ? (v < 0 ? "neg" : "pos") : "sub"}" style="left:${X(Math.min(a, b))}%;width:${Math.max(0.4, X(Math.max(a, b)) - X(Math.min(a, b)))}%"></i></span><b>${ezM(v)}</b></div>`).join("")}</div>`;
  const T = r.sensSorted.filter((x) => x.range > 0.05).slice(0, 5), smin = Math.min(r.rnpv, ...T.flatMap((x) => [x.vLo, x.vHi])), smax = Math.max(r.rnpv, ...T.flatMap((x) => [x.vLo, x.vHi])), SX = (v) => ((v - smin) / (smax - smin || 1)) * 100;
  const c3 = !has(S.classShare) && !has(S.shareOv) ? (() => { const W = clone(S); W.classShare = 0.3; const z = wzCalc(W); return z ? z.multi ? z.multi.total : z.rnpv : null; })() : null;
  const nw = allWarnings().filter((x) => x.startsWith("⚠")).length;
  const ansH = `<div class="ez-ans"><h4>${MU ? `적응증 ${MU.n}개를 합한 현재 가치는` : "이 약의 현재 가치는"} <b class="${neg ? "neg" : ""}">${ezM(tot)}</b>입니다</h4>
    <p>${ezWon(tot)}. ${neg ? "지금 가정에서는 앞으로 쓸 돈이 성공확률을 반영한 이익보다 큽니다." + (r.neg && r.neg.be ? ` 최고 매출이 ${ezN(r.neg.be)}배가 되면 0이 됩니다.` : "") : "앞으로 벌 이익에 성공확률과 시간을 반영하고 남은 비용을 뺀 값(rNPV)입니다."}${nd ? ` 기본값 ${nd}개가 들어간 대략적인 추정입니다.` : ""}</p>
    ${c3 != null ? `<div class="ez-cau"><span>같은 계열의 약을 쓰는 비율을 몰라 100%로 계산해 실제보다 클 수 있습니다. 30%라면 <b>${ezM(c3)}</b>입니다.</span><button type="button" class="btn small" data-ed="cls">비율 정하기</button></div>` : ""}</div>`;
  box.innerHTML = `<section class="ez-story">
  <div class="ez-top"><div class="ez-nm"><input id="ezName" aria-label="약 이름" placeholder="약 이름 적기" value="${esc(S.name)}" autocomplete="off"><p>${esc(ezShort(S.indication))}, ${esc(ezSt(S.stage))}, ${esc(S.modality === "미적용" ? "약의 종류 미정" : S.modality)}</p></div>
    <div class="acts"><button type="button" class="btn" id="ezNew">새로 계산</button><button type="button" class="btn" id="ezSave">저장</button><button type="button" class="btn" id="ezXl">엑셀</button></div></div>
  <div class="ez-how"><h2 tabindex="-1">환자 수부터 차례로 계산합니다</h2><p>결과인 현재 가치는 마지막 6단계에 나옵니다. 가정은 눌러서 바꿀 수 있습니다.</p></div>
  <div class="ez-cols"><div class="ez-main">
    ${MU ? `<p class="ez-note">아래 설명은 주 적응증(${esc(ezShort(S.indication))})의 계산입니다. 적응증별 값은 전문가 모드에 있습니다.</p>` : ""}
    ${step(1, "약을 쓸 환자는 몇 명인가", `미국에서 이 약의 치료 대상이 되어 실제로 치료받는 환자는 <b>${r.reg.US.target > 0 ? fmt.int(treatN(U)) : 0}명</b>입니다.`, `<div class="ez-eq">${s1.join("")}${ezTile("치료받는 환자", fmt.int(treatN(U)) + "명", null, "", "=")}</div>`,
      `<li>환자 수와 비율: ${esc(r.epiRow[20] || "출처는 전문가 모드의 근거 탭")}</li>${r.biomNote && S.biomarker !== "없음" ? `<li>바이오마커: ${esc(r.biomNote)}</li>` : ""}`,
      `<details class="mini" data-k="r1"><summary>유럽과 한국 환자 수 보기</summary>${tbl(row(prev ? "환자 수" : "신규 환자 수", (x) => fmt.int(x.pool)) + row("대상 비율", (x) => fmt.pct(x.setting + x.recur)) + row("바이오마커", (x) => fmt.pct(x.bio)) + row("치료 순서", (x) => fmt.pct(x.line)) + row("보험 등재율", (x) => fmt.pct(x.avail)) + row("치료율", (x) => fmt.pct(x.treat)) + row("<b>치료받는 환자</b>", (x) => `<b>${fmt.int(treatN(x))}</b>`))}</details>`)}
    ${step(2, "가장 많이 팔릴 때 매출은 얼마인가", `환자에게 약을 쓸 비율과 약값을 곱하면 미국 매출은 1년에 <b>${ezM(U.peak)}</b>, 유럽과 한국을 더하면 <b>${ezM(r.peakTotal)}</b>(${ezWon(r.peakTotal)})입니다.${miss.length ? ` ${miss.join(", ")} 매출은 자료가 없어 0으로 두었습니다.` : ""}`, pkOv ? `<p class="ez-note">미국 최고 매출을 직접 입력해 곱셈 대신 그 값을 씁니다.</p>` : `<div class="ez-eq">${s2.join("")}${ezTile("미국 최고 매출", ezM(U.peak), null, "1년", "=")}</div>`,
      `<li>경쟁 순서에 따른 몫</li>${ezSrc(5)}<li>약값: ${has(S.reg.US.price) ? "직접 입력" + (S.comparator ? "(" + esc(S.comparator) + ")" : "") : "미국 항암 신약 출시가 중앙값"}</li>${ezSrc(26, 22, 21)}`,
      `<details class="mini" data-k="r2"><summary>유럽과 한국 매출 보기</summary>${tbl(row("치료받는 환자", (x) => fmt.int(treatN(x))) + row("우리 약을 쓰는 비율", (x) => fmt.pct(x.share)) + row("투여 기간(년)", (x) => ezN(x.dur, 2)) + row("실제 받는 약값($)", (x) => fmt.int(x.price * (1 - x.gtn))) + row("<b>최고 매출($M)</b>", (x) => `<b>${fmt.usd(x.peak)}</b>`))}</details>`)}
    ${step(3, "언제부터 언제까지 팔리나", `미국에서 <b>${Math.floor(S.baseYear + r.B15)}년</b>에 출시해 약 ${ezN(r.com.ttp)}년에 걸쳐 최고 매출에 이르고, <b>${Math.floor(U.loe)}년</b>에 독점이 끝나면 복제약이 나와 매출이 줄어듭니다.`,
      `<div class="legend"><span><i style="background:var(--s1)"></i>미국</span><span><i style="background:var(--s2)"></i>유럽</span><span><i style="background:var(--s3)"></i>한국</span><span class="muted">연 매출, $M</span></div><div class="chart" id="ezRev"></div><div class="ez-acts"><button type="button" class="btn small" data-ed="patent">특허 만료 ${S.patentExpiry}년 바꾸기</button><button type="button" class="btn small" data-ed="prog">단계 진행률 ${fmt.pct(S.progress, 0)} 바꾸기</button></div>`,
      `<li>최고 매출에 이르는 기간</li>${ezSrc(4)}<li>독점 기간</li>${ezSrc(27, 28, 29)}`)}
    ${step(4, "성공하면 얼마가 남나", `출시 이후 매출에서 비용과 세금을 빼고 지금 가치로 바꾸면 <b>${ezM(r.N7)}</b>입니다. 미래의 돈은 해마다 ${fmt.pct(r.disc)}씩 낮춰 계산합니다.`,
      `<div class="ez-eq">${ezTile("매출 합계의 지금 가치", ezM(r.N11), "disc", `할인율 ${fmt.pct(r.disc)}`)}${ezTile("원가와 판매관리비", ezM(r.N11 * cr), null, `매출의 ${fmt.pct(cr, 0)}`, "−")}${ezTile("세금", ezM(-sumTax), null, `세율 ${fmt.pct(S.tax)}`, "−")}${ezTile("성공했을 때의 이익", ezM(r.N7), null, "", "=")}</div>`,
      `<li>할인율: ${esc(r.discSource)}</li><li>세율</li>${ezSrc(13)}<li>원가와 판매관리비는 업계 일반값을 쓴 모델 가정입니다.</li>`)}
    ${step(5, "성공할 확률은 얼마인가", `남은 단계를 모두 통과할 확률은 <b>${fmt.pct(r.LOA)}</b>입니다. 같은 약 100개 가운데 ${r.LOA >= 0.01 ? "약 " + Math.round(r.LOA * 100) + "개가" : "1개 미만이"} 허가까지 갑니다.`,
      `<div class="ez-eq">${r.phases.map((p, i) => (i < cur ? "" : ezTile(ezSt(E.PHASES[i]), fmt.pct(p.G), i === cur ? "stage" : null, "남은 기간 " + ezN(m[i].E) + "년", i > cur ? "×" : ""))).join("")}${ezTile("허가까지 성공확률", fmt.pct(r.LOA), null, "", "=")}</div>`,
      r.phases.map((p, i) => (i < cur ? "" : `<li>${ezSt(E.PHASES[i])}: ${esc(SL && SL.posLit && SL.posLit[i] ? SL.posLit[i] : has(S.posOv[i]) ? "직접 입력" : S.ta + " 단계별 성공률에 약의 종류 보정")}</li>`)).join("") + ezSrc(1))}
    ${step(6, "그래서 지금 얼마의 가치가 있나", `성공했을 때의 이익에 성공확률을 곱한 뒤, 앞으로 쓸 개발비와 출시 준비 비용을 뺍니다. 비용도 그 단계까지 갈 확률만큼만 셉니다.`, wfH + `<p class="ez-sum">계산식: ${ezM(r.N7)} × ${fmt.pct(r.LOA)} − ${ezM(sumK)} − ${ezM(r.N8r)}</p>`, `<li>단계별 개발비와 기간</li>${ezSrc(3)}<li>출시 준비 비용 $${ezN(S.launchCost)}M은 모델 가정입니다.</li>`, ansH)}
    ${T.length ? `<section class="ez-step"><h3>무엇이 결과를 크게 바꾸나</h3><p class="say">가정을 하나씩 바꿨을 때 현재 가치가 움직이는 범위입니다. 위에 있을수록 근거를 먼저 확인해야 합니다.</p><div class="ez-sn">${T.map((x) => { const a = Math.min(x.vLo, x.vHi), b = Math.max(x.vLo, x.vHi); return `<div><span>${esc(EZ_SN(x.name))}<small>${x.name === "출시 1년 지연" ? "" : esc(x.lo + " / " + x.hi)}</small></span><span class="bar"><i style="left:${SX(a)}%;width:${Math.max(0.5, SX(b) - SX(a))}%"></i><u style="left:${SX(r.rnpv)}%"></u></span><b>${ezM(a)} ~ ${ezM(b)}</b></div>`; }).join("")}</div></section>` : ""}
    <section class="ez-step"><h3>다음으로 할 수 있는 일</h3><div class="ez-acts"><button type="button" class="btn" id="ezLo">기술이전 조건 추정하기</button><button type="button" class="btn" id="ezPro">전문가 모드에서 모든 가정 보기</button>${nw ? `<button type="button" class="btn" id="ezWarn">점검 메시지 ${nw}건 보기</button>` : ""}</div><p class="ez-note">공개 자료와 입력한 가정에 따른 추정이며, 공식 가치평가 의견이 아닙니다.</p></section>
  </div>
  <aside class="ez-side" aria-label="사용한 가정"><h3>계산에 쓴 가정</h3><p>${nd ? `기본값 ${nd}개를 실제 값으로 바꾸면 더 믿을 만한 결과가 됩니다.` : "모든 항목을 직접 확인했습니다."}</p>
    ${A.slice().sort((a, b) => (a[3] === "def" ? 0 : 1) - (b[3] === "def" ? 0 : 1)).map(([k, v, note, st]) => `<button type="button" data-ed="${k}"><span class="n">${esc(ezT(EZ_Q[k].nm, S))}</span><b>${esc(v)}</b><span class="badge ${EZ_TAG[st][1]}">${EZ_TAG[st][0]}</span>${note ? `<small>${esc(note)}</small>` : ""}</button>`).join("")}
  </aside></div></section>`;
  box.querySelectorAll("details[data-k]").forEach((x) => { if (open.includes(x.dataset.k)) x.open = true; });
  ezRev();
  box.querySelectorAll("[data-ed]").forEach((b) => b.onclick = () => ezEdit(b.dataset.ed));
  $("#ezName").oninput = (e) => { S.name = e.target.value; $("#projName").value = S.name; persistDraft(); };
  $("#ezNew").onclick = ezStart; $("#ezSave").onclick = saveScenario; $("#ezPro").onclick = () => setScr("pro"); $("#ezLo").onclick = () => { setMode("lo"); setScr("pro"); if (isMobile()) selectTab("sum"); };
  const w = $("#ezWarn"); if (w) w.onclick = openWarnings;
  $("#ezXl").onclick = () => { if (!nd) { exportXlsx(); return; }
    openPopup("엑셀로 내보내기", `<p style="margin:0 0 14px">아직 기본값이 ${nd}개 있습니다: ${A.filter((x) => x[3] === "def").map((x) => esc(ezT(EZ_Q[x[0]].nm, S))).join(", ")}. 제출용 자료라면 먼저 확인하는 것이 좋습니다.</p><div class="wz-start"><button class="btn primary" type="button" data-x>이대로 내보내기</button><button class="btn" type="button" data-c>가정 먼저 확인</button></div>`, (b) => { b.querySelector("[data-x]").onclick = () => { closePopup(); exportXlsx(); }; b.querySelector("[data-c]").onclick = closePopup; }, "pop-sm"); };
  scrollTo(0, top);
}
function ezRev() { const c = $("#ezRev"); drawRevenue(c); c.querySelectorAll("text").forEach((x) => { if (x.childElementCount === 0 && x.textContent.includes("피크")) x.textContent = x.textContent.replace("피크", "최고"); }); }
function ezInit(hot) {
  document.querySelectorAll("#lvSeg button").forEach((b) => b.onclick = () => { if (b.dataset.lv === "pro") { if (EZ.scr !== "pro") setScr("pro"); return; } if (EZ.scr !== "pro") return; if (isLo()) { S.mode = "asset"; syncForm(); runNow(); } EZ.ans = S.ez && S.ez.ans ? clone(S.ez.ans) : {}; setScr("story"); });
  const h = $("#btnHome"); h.onclick = () => setScr("home");
  EZ.ans = S.ez && S.ez.ans ? clone(S.ez.ans) : {};
  let lv = null; try { lv = localStorage.getItem(EZ_LV); } catch (e) {}
  setScr(hot && hot.scr && hot.scr !== "quick" ? hot.scr : lv === "pro" ? "pro" : "home", true);
  let w0 = innerWidth, t; addEventListener("resize", () => { if (innerWidth === w0) return; w0 = innerWidth; clearTimeout(t); t = setTimeout(() => { const c = $("#ezRev"); if (c && EZ.scr === "story") ezRev(); }, 150); });
}
