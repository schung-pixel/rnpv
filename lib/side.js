"use strict";
// 전문가 모드 데스크톱 배치: 왼쪽에 가정과 현재 값, 누르면 그 묶음의 입력칸으로 바뀜. 휴대전화 화면은 그대로
let SD = null; // 지금 고치는 묶음(null이면 목록)
const sdSecs = () => [...document.querySelectorAll("#paneIn details.sec")].filter((d) => !d.dataset.m || d.dataset.m === S.mode);
const sdName = (d) => d.querySelector("summary > span").textContent.replace(/\s*→.*$/, "");
const sdKey = (d) => (d.id === "secCore" ? "core" : d.querySelector("summary > span").textContent.slice(0, 1) + (d.dataset.m || ""));
const sdShort = (s) => String(s == null ? "" : s).replace(/^직접 입력: /, "").replace(/\s*\([^)]*\)$/, "");
// 묶음별로 보여 줄 값: [입력칸 id, 이름, 값, 표시(직접 = 벤치마크 대신 넣은 값, 확인 = 비어 있어 결과가 커질 수 있음)]
function sdRows(k) {
  const c = R.com, U = R.reg.US, cur = E.PHASES.indexOf(S.stage), left = R.phases.slice(cur), lo = S.lo, ov = (x) => (has(x) ? "직접" : "");
  const any = (a) => (a.slice(cur).some(has) ? "직접" : ""), sum = (f) => left.reduce((a, p) => a + p[f], 0);
  switch (k) {
    case "core": return [["s_indication", "적응증", sdShort(S.indication)], ["s_modality", "모달리티", S.modality], ["s_stage", "개발 단계", `${sdShort(S.stage)}, ${fmt.pct(S.progress, 0)}`], ["s_biomarker", "바이오마커", S.biomarker], ["s_line", "치료 차수", S.line]]
      .concat(isLo() ? [["s_lo_targetStage", "목표 단계", sdShort(lo.targetStage)]] : []);
    case "0lo": return [["f_lo_thetaOv", "목표 배분율", LR ? pc0(LR.thetaTarget) : "–", ov(lo.thetaOv)], ["s_lo_level", "조건 수준", lo.level], ["f_lo_devShare", "도입사 개발비", fmt.pct(lo.devShare, 0)], ["f_lo_academic", "원개발자 배분", fmt.pct(lo.academic, 0)]];
    case "1": return [["f_discOv", "할인율", fmt.pct(R.disc), ov(S.discOv)], ["f_baseYear", "기준연도", S.baseYear + "년"], ["f_tax", "법인세율", fmt.pct(S.tax)]];
    case "2": return [["s_entryOrder", "진입 순서", `${S.nComp}개 중 ${S.entryOrder}번째`], ["s_diff", "차별화", S.diff]];
    case "3": return [["f_posOv_" + cur, "승인확률", fmt.pct(R.LOA), any(S.posOv)], ["f_durOv_" + cur, "남은 기간", fmt.yr(R.apprYear - S.baseYear) + "년", any(S.durOv)], ["f_costOv_" + cur, "남은 개발비", "$" + fmt.usd(sum("M")) + "M", any(S.costOv)]];
    case "4": return [["f_classShare", "계열 점유율", has(S.classShare) ? fmt.pct(S.classShare, 0) : "미입력", has(S.classShare) ? "" : "확인"], ["f_shareOv", "피크 점유율", fmt.pct(c.share), ov(S.shareOv)], ["f_cogs", "원가와 판관비", fmt.pct(S.cogs + S.sga, 0)], ["f_patentExpiry", "특허 만료", S.patentExpiry + "년"]];
    case "5": return [["f_reg_US_target", "미국 대상 환자", fmt.int(U.target) + "명", ov(S.reg.US.target)], ["f_reg_US_price", "미국 연간 약가", "$" + fmt.int(U.price), ov(S.reg.US.price)], ["f_reg_US_gtn", "정가 차감률", fmt.pct(U.gtn, 0), ov(S.reg.US.gtn)], ["f_reg_US_dur", "치료기간", fmt.yr(U.dur) + "년"]];
    case "6lo": return [["s_licOn", "받은 제안", S.licOn === "예" ? "있음" : "없음"]];
    case "6asset": return [["f_sens_peak", "매출, 할인율", `±${fmt.pct(S.sens.peak, 0)}, ±${fmt.pct(S.sens.disc, 0)}p`]];
  }
  return [];
}
function sideInit() {
  const nav = document.createElement("nav"); nav.id = "asm"; nav.className = "asm"; nav.setAttribute("aria-label", "가정");
  $("#main").prepend(nav);
  const h = document.createElement("div"); h.id = "asmHead"; h.className = "asm-h";
  h.innerHTML = `<button type="button" class="btn small" id="asmBack">가정 목록</button><h2 id="asmT"></h2><button type="button" class="btn small" id="asmPrev">이전</button><button type="button" class="btn small" id="asmNext">다음</button>`;
  $("#paneIn").prepend(h);
  $("#asmBack").onclick = () => sideOpen(null);
  $("#asmPrev").onclick = () => sideStep(-1); $("#asmNext").onclick = () => sideStep(1);
  nav.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.act) return b.dataset.act === "nl" ? openNl() : openWizard();
    sideOpen(b.dataset.s, b.dataset.f || "");
  };
  const more = document.createElement("button"); more.type = "button"; more.id = "btnHero"; more.className = "btn"; $("#btnXlsx").after(more);
  let on = false; try { on = localStorage.getItem("rnpv_hero") === "1"; } catch (e) {}
  const paint = () => { document.body.classList.toggle("hero-x", on); more.textContent = on ? "간단히" : "자세히"; more.setAttribute("aria-expanded", on ? "true" : "false"); };
  more.setAttribute("aria-controls", "kpis"); more.title = "핵심 수치의 기준과 보조 설명"; paint();
  more.onclick = () => { on = !on; try { localStorage.setItem("rnpv_hero", on ? "1" : "0"); } catch (e) {} paint(); };
}
function sideStep(n) { const L = sdSecs(), i = L.findIndex((d) => sdKey(d) === SD), d = L[i + n]; if (d) sideOpen(sdKey(d), "", n < 0 ? "asmPrev" : "asmNext"); }
// 묶음 열기. f = 바로 갈 입력칸 id, keep = 초점을 둘 단추 id
function sideOpen(k, f, keep) {
  const was = SD; SD = k; sideSync();
  if (isMobile()) return;
  if (k == null) { const b = $(`#asm [data-s="${was}"]`); if (b) { b.scrollIntoView({ block: "nearest" }); b.focus({ preventScroll: true }); } return; }
  $("#paneIn").scrollTop = 0;
  let el = f ? document.getElementById(f) : null; if (el && el.tagName === "SELECT") el = document.getElementById(f + "_b") || el;
  if (!el) { const b = $("#" + (keep || "asmBack")); (b.disabled ? $("#asmBack") : b).focus({ preventScroll: true }); return; }
  const p = $("#paneIn"); if (p.scrollHeight > p.clientHeight) p.scrollTop = Math.max(0, el.getBoundingClientRect().top - p.getBoundingClientRect().top - p.clientHeight / 2);
  el.focus({ preventScroll: true }); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
}
function sideSync() {
  if (!$("#asm") || !R) return;
  const L = sdSecs(), i = L.findIndex((d) => sdKey(d) === SD); if (i < 0) SD = null;
  $("#main").classList.toggle("ed", SD != null);
  document.querySelectorAll("#paneIn details.sec").forEach((d) => d.classList.toggle("cur", SD != null && d === L[i]));
  if (SD != null) {
    if (!isMobile()) L[i].open = true;
    $("#asmT").textContent = sdName(L[i]); $("#asmPrev").disabled = i === 0; $("#asmNext").disabled = i === L.length - 1;
  }
  const y = $("#asm").scrollTop, a = document.activeElement, fk = a && a.closest("#asm") ? a.dataset.s + "|" + (a.dataset.f || "") : null;
  $("#asm").innerHTML = L.map((d) => { const k = sdKey(d);
    return `<section><button type="button" class="t" data-s="${k}">${esc(sdName(d))}</button>${sdRows(k).map(([f, n, v, tag]) => `<button type="button" class="r" data-s="${k}" data-f="${f}" title="${esc(n + " " + v)}"><span>${esc(n)}</span><b${tag === "확인" ? ' class="need"' : ""}>${tag === "직접" ? "<i>직접</i>" : ""}${esc(v)}</b></button>`).join("")}</section>`; }).join("") +
    `<div class="ft"><button type="button" class="btn small" data-act="nl">문장으로 입력</button><button type="button" class="btn small" data-act="wz">순서대로 입력</button></div>`;
  $("#asm").scrollTop = y;
  if (fk) { const b = [...$("#asm").querySelectorAll("button")].find((x) => x.dataset.s + "|" + (x.dataset.f || "") === fk); if (b) b.focus({ preventScroll: true }); }
}
