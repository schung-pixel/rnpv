#!/usr/bin/env python3
"""딜북(bio-deals data/deals.json)을 앱용 data/deals.js로 변환한다.

사용: python3 tools/build_deals.py <deals.json> --rev "<커밋> <날짜>" [--prev data/deals.js] [--out data/deals.js]

선정: 라이선스 계열(deal_class 없음 또는 '라이선스') > 단일 자산(platform == 'N') > 체결 단계 하나로 특정.
로열티 문구의 숫자 해석(royLo, royHi, royKind)과 권리 범위(scope)는 --prev 파일에 같은 거래와 같은 문구가 있으면
그 값을 그대로 쓰고(사람이 확인한 예외 포함), 없으면 아래 규칙으로 정한다. 규칙과 다른 건은 끝에 건수로 알린다.
"""
import argparse, collections, json, re, sys

STAGE = {"Discovery": "D", "Preclinical": "PC", "Phase 1": "P1", "Phase 2": "P2", "Phase 3": "P3", "허가신청·승인": "AP", "허가신청,승인": "AP"}
LE_TYPE = {"NewCo·VC 설립사": "신설 법인 및 VC 설립사"}  # 나머지는 구분 기호만 바꿈
AREA = [("Oncology", "항암"), ("Metabolic", "대사질환"), ("Cardiometabolic", "대사질환"), ("Immunology", "자가면역"), ("Ophthalmology", "안과"),
        ("Neurology", "신경질환"), ("CNS", "신경질환"), ("Rare disease", "희귀질환"), ("Respiratory", "호흡기"), ("Infectious disease", "감염질환"),
        ("Hematology", "혈액질환"), ("Cardiovascular", "심혈관")]
EXCL = {"공동개발", "이익 분담"}


def area(raw):
    head = re.split(r"[/;]", raw or "")[0].strip()
    return dict(AREA).get(head, "기타")


def kind(deal_type):
    """거래 유형. 기본 표본은 '라이선스'만 쓴다."""
    t = (deal_type or "").lower()
    if re.search(r"buy-back|asset (acquisition|sale|purchase)|program sale", t): return "자산 인수"
    if "newco" in t: return "NewCo"
    if "option" in t: return "옵션"
    if t == "co-development": return "공동개발"
    if "discovery collaboration" in t: return "공동연구"
    return "라이선스"


def scope(terr):
    t = (terr or "").strip()
    if not t or t == "미상": return "unknown"
    if re.search(r"\bex-|excl\.|outside|제외", t, re.I): return "global_ex"
    if re.search(r"worldwide|global|전 세계", t, re.I): return "global"
    return "regional"


KO = [(r"(낮은|저|초반)\s*한 ?자릿수|한 ?자릿수 (초반|초)", " low single "), (r"(중간|중반)\s*한 ?자릿수|한 ?자릿수 (중반|중)", " mid single "), (r"(높은|고|후반)\s*한 ?자릿수|한 ?자릿수 후반", " high single "),
      (r"한 ?자릿수", " single "), (r"(낮은|저)\s*두 ?자릿수|두 ?자릿수 초반|십 ?대 초반|(낮은|저)\s*십 ?대", " low double "), (r"십 ?대 중반|중간 십 ?대", " mid teen "), (r"십 ?대 후반|고 십 ?대", " high teen "),
      (r"두 ?자릿수", " double ")]
BAND = {"low single": (1, 3), "mid single": (4, 6), "high single": (7, 9), "single": (1, 9), "low double": (10, 13), "low teen": (10, 13), "mid teen": (14, 16), "high teen": (17, 19),
        "low twent": (20, 23), "mid twent": (24, 26), "high twent": (27, 29), "double": (10, 19)}


def royalty(*txts):
    """[하단, 상단, 종류]. 숫자나 자릿수 표현이 있을 때만 구간으로 본다. 새 거래용 1차 판독이므로 결과는 원문과 대조할 것."""
    t = " ; ".join(x for x in txts if x).lower()
    if not t: return None, None, "none"
    if re.search(r"profit (share|split)|(손익|이익).{0,12}(분배|분담|공유|배분)", t): return None, None, "profit"
    t = re.sub(r"이십 ?대 초반", " low twent ", re.sub(r"이십 ?대 중반", " mid twent ", re.sub(r"[-–]", " ", t)))
    for p, e in KO: t = re.sub(p, e, t)
    t = re.sub(r"\s+", " ", t)
    pct = [float(x) for x in re.findall(r"(\d+(?:\.\d+)?)\s*%(?!\s*(?:초반|중반|후반|대))", t)]
    hit, rest = [], t
    for k in sorted(BAND, key=len, reverse=True):
        if k in rest: hit.append(BAND[k]); rest = rest.replace(k, " ")
    if pct: hit.append((min(pct), max(pct)))
    if not hit: return None, None, "none"
    lo, hi = min(h[0] for h in hit), max(h[1] for h in hit)
    if re.search(r"up to|최대", t) and len(hit) == 1: return None, hi, "upper_only"
    return lo, hi, "range"


def load_prev(path):
    s = open(path, encoding="utf-8").read()
    return json.JSONDecoder().raw_decode(s[s.index("const X=") + 8:])[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("--rev", required=True)
    ap.add_argument("--prev"); ap.add_argument("--out")
    a = ap.parse_args()
    raw = json.load(open(a.src, encoding="utf-8"))
    prev = load_prev(a.prev) if a.prev else None
    old = {d["id"]: d for d in prev["deals"]} if prev else {}
    lic = [r for r in raw["deals"] if r.get("deal_class") in (None, "라이선스")]
    single = [r for r in lic if r.get("platform") == "N"]
    out, kept, diff = [], 0, collections.Counter()
    for r in single:
        if r.get("stage") not in STAGE: continue
        txt = r.get("t_royalty") or r.get("royalty")
        lo, hi, rk = royalty(r.get("t_royalty"), r.get("royalty"))
        sc = scope(r.get("territory"))
        ex = "공동개발" if r.get("deal_type") == "Co-development" else "이익 분담" if rk == "profit" else None
        p = old.get(r["id"])
        if p and p["royTxt"] == txt and p["terr"] == r.get("territory"):
            kept += 1
            diff["로열티"] += (lo, hi, rk) != (p["royLo"], p["royHi"], p["royKind"]); diff["권리 범위"] += sc != p["scope"]; diff["제외"] += ex != p["excl"]
            lo, hi, rk, sc, ex = p["royLo"], p["royHi"], p["royKind"], p["scope"], p["excl"]
        lt = r.get("le_type")
        out.append({"id": r["id"], "date": r["date"], "lr": r.get("licensor"), "lrKo": r.get("lr_ko"), "lrReg": r.get("lr_region"), "le": r.get("licensee"),
                    "leKo": r.get("le_ko"), "leCountry": r.get("le_country"), "leType": LE_TYPE.get(lt, re.sub("[·,]", " 및 ", lt) if lt else lt), "asset": r.get("asset"),
                    "mod": r.get("modality"), "modSub": r.get("mod_sub"), "target": r.get("target"), "ind": r.get("indication"), "areaRaw": r.get("area"),
                    "area": area(r.get("area")), "stage": STAGE[r["stage"]], "type": r.get("deal_type"), "kind": kind(r.get("deal_type")), "terr": r.get("territory"), "scope": sc,
                    "up": r.get("upfront"), "tot": r.get("total"), "royTxt": txt, "royLo": lo, "royHi": hi, "royKind": rk, "excl": ex, "src": r.get("src1")})
    if old:  # 종전 파일의 배열 순서를 지킴(새 거래는 앞에)
        pos = {d["id"]: i for i, d in enumerate(prev["deals"])}
        out.sort(key=lambda d: pos.get(d["id"], -1))
    C = collections.Counter
    rk = C(d["royKind"] for d in out)
    stat = {"license": len(lic), "single_asset": len(single), "single_stage": len(out), "excluded_codev_profit": sum(1 for d in out if d["excl"]),
            "roy_range": rk["range"], "roy_upper_only": rk["upper_only"], "roy_profit": rk["profit"], "roy_none": rk["none"], "kinds": dict(C(d["kind"] for d in out))}
    X = {"meta": {"source": "schung-pixel/bio-deals data/deals.json", "rev": a.rev, "generated": raw.get("generated"), "last": max(d["date"] for d in out), "stat": stat}, "deals": out}
    print(json.dumps(stat, ensure_ascii=False), "마지막 계약일", X["meta"]["last"])
    if old:
        same = [k for d in out for k in old.get(d["id"], {}) if d.get(k) != old[d["id"]][k]]
        print(f"종전 {len(old)}건 중 {sum(1 for d in out if d['id'] in old)}건 재현, 새 거래 {sum(1 for d in out if d['id'] not in old)}건, 값이 달라진 칸 {len(same)}개 {dict(C(same))}")
        print(f"확정값을 이어 쓴 {kept}건 중 규칙만 적용하면 달라지는 건수: {dict(diff)}")
    if a.out:
        js = json.dumps(X, ensure_ascii=False, separators=(",", ":"))
        open(a.out, "w", encoding="utf-8").write("/* tools/build_deals.py 로 생성. 직접 고치지 말 것. */\n(function(root){const X=" + js +
            ";if(typeof module!=='undefined'&&module.exports)module.exports=X;else root.LO_DEALS=X;})(typeof window!=='undefined'?window:globalThis);\n")


if __name__ == "__main__":
    sys.exit(main())
