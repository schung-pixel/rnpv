// ---------------------------------------------------------------- 단계형 입력 (질문에 순서대로 답하기)
const wzLo = (W) => W.mode === "lo"; // 기술이전 조건 화면은 그 질문에 '예'일 때만 더함
const WZ_BASE = ["대상 질환", "약의 종류", "개발 단계", "치료 대상", "경쟁", "가격과 투여", "독점과 허가", "재무 가정"];
const wzSteps = () => WZ_BASE.concat(wzLo(WZ.W) ? ["기술이전 조건", "결과"] : ["결과"]);
const WZ_SEEN = "rnpv_wiz_seen";
const WZ_MOD = { "미적용": "모르거나 분류가 애매하면 이것을 고르세요. PoS 보정 없음", "저분자(Small molecule)": "화학 합성으로 만든 작은 분자 약. 먹는 약이 많음", "펩타이드": "아미노산 수십 개 이하의 짧은 사슬", "단백질": "효소, 호르몬 등 재조합 단백질(항체 제외)", "단일클론항체(mAb)": "특정 표적에 붙는 항체 의약품", "ADC": "항체에 독성 약물을 붙인 항체약물접합체", "백신": "예방 또는 치료 백신", "siRNA/RNAi": "유전자 발현을 끄는 짧은 RNA", "안티센스": "RNA에 결합하는 단일가닥 핵산", "유전자치료": "유전자를 전달해 치료(AAV 등)", "CAR-T": "환자 T세포를 개조한 세포치료" };
const WZ_STAGE = { "전임상": "사람 대상 시험 전(동물, 세포 실험)", "임상 1상": "소수 환자 또는 건강인 대상 안전성 시험", "임상 2상": "환자 대상 효과와 용량 확인", "임상 3상": "대규모 확증 시험", "허가심사(NDA/BLA)": "시험을 마치고 허가 신청 후 심사 중" };
const WZ_LINE = { "해당 없음": "치료 차수로 환자를 나누지 않는 질환(신경퇴행, 비항암)", "1차": "진단 후 처음 받는 치료", "2차": "1차 치료 후 진행되거나 듣지 않을 때", "3차 이상": "2차 이후 치료" };
// 질환군(상위) → 세부 질환(하위). 목록에 없는 질환은 사용자가 넣은 값으로 역학 행을 만들어 내장 데이터에 덧붙임(엔진 수정 없음)
const WZ_CG = "직접 입력", WZ_CP = "직접 입력: ", WZ_GRP_CUST = "목록에 없는 질환";
const WZ_GROUPS = ["고형암", "혈액암", "신경퇴행", "비항암"];
const WZ_GLABEL = { "비항암": "대사, 면역, 호흡기 등 비항암" };
const WZ_IO = "항암-면역항암(IO)";
const WZ_MODG = [["잘 모름", ["미적용"]], ["저분자 화합물", ["저분자(Small molecule)"]], ["단백질과 항체", ["펩타이드", "단백질", "단일클론항체(mAb)", "ADC"]], ["핵산", ["siRNA/RNAi", "안티센스"]], ["세포와 유전자", ["유전자치료", "CAR-T"]], ["백신", ["백신"]]];
const WZ_TAG = [["항암", ["항암-고형암", "항암-혈액암", "항암-면역항암(IO)", "항암-전체"]], ["비항암 주요 영역", ["신경질환", "정신질환", "대사질환", "내분비", "심혈관", "자가면역", "알레르기", "호흡기", "소화기(비IBD)", "감염질환", "안과", "혈액질환", "비뇨기"]], ["특수 범주", ["희귀질환(비항암)", "만성 고유병률 질환", "기타"]]];
// 유병 기준 질환의 대상 환자 비율 추천값(4번 화면). v = 유병 환자 중 비율, rec = 추천(내장 역학표의 세팅 정의와 같은 환자군).
// 바이오마커 양성률, 치료 차수, 진단율과 치료율은 엔진이 따로 곱하므로 이 비율에 넣지 않음. "계산"은 초록에 실린 수로 나눈 값
const WZ_ALL = (sub) => ({ v: 1, t: "전체 환자", sub, src: "" });
const WZ_ELIG = {
  "알츠하이머병(AD)": { list: [
    { r: [0.504, 0.504, 0.677], v: 0.504, t: "경증 치매", sub: "초기 병기를 겨냥한 약(항아밀로이드 항체 등)", src: "미국 Framingham 코호트 유병 환자 중 경증 50.4%(PMID 33361590). 유럽은 자료가 없어 유럽계 고령 인구인 이 코호트 값을 씀. 한국은 중앙치매센터 2023년 추정 환자 중 경도 67.7%", rec: true },
    { r: [0.807, 0.807, 0.972], v: 0.807, t: "경증과 중등증 치매", sub: "인지기능 증상 치료제", src: "같은 자료 경증과 중등증의 합. 미국 50.4%와 30.3%(PMID 33361590), 한국 67.7%와 29.5%" },
    { v: 0.446, t: "초조 증상 동반", sub: "치매 초조 증상 치료제", src: "미국 전자의무기록 치매 환자 중 44.6%(PMID 30430642)" }, WZ_ALL("병기 구분 없이 모두")],
    note: "내장 환자 수는 치매 단계만 센 값이라 경도인지장애 환자는 빠져 있습니다. 아밀로이드 양성 여부는 아래 바이오마커 질문에서 고르세요." },
  "파킨슨병(PD)": { list: [
    { r: [0.357, 0.339, 0.335], v: 0.357, t: "운동 동요 동반", sub: "레보도파 약효 소진을 줄이는 약", src: "메타분석 환자 3,346명 중 1,194명, 35.7%(PMID 40451127), 스페인 690명 중 234명 33.9%(Santos-García 2020), 한국 1,212명 중 406명 33.5%(Kim 2019)", rec: true },
    { v: 0.474, t: "초기 병기", sub: "질병조절제 등 호엔야 1~2단계 대상", src: "환자 1,251명 중 호엔야 1~2단계 47.4%(PMID 40985228). 2.5~3단계 40.4%, 4~5단계 12.2%" },
    { v: 0.245, t: "파킨슨병 치매 동반", sub: "인지기능 저하 치료제", src: "체계적 문헌고찰 24.5%(PMID 16041803)" }, WZ_ALL("병기 구분 없이 모두")],
    note: "질병조절제처럼 초기 환자만 대상인 약이면 추천 대신 초기 병기를 고르세요." },
  "근위축성측삭경화증(ALS)": { list: [
    Object.assign(WZ_ALL("병기 제한 없이 쓰는 약"), { rec: true }),
    { v: 0.402, t: "임상시험 선정기준 충족", sub: "허가 범위가 임상 선정기준만큼 좁을 때", src: "신규 환자 2,904명에 임상 38건의 선정기준을 적용한 평균 제외율 59.8%를 뺀 값(PMID 30626653). 시험별 제외율은 14~95%로 폭이 큼" }],
    note: "SOD1 변이 환자만 대상이면 전체 환자를 고르고 아래 바이오마커 질문에서 SOD1을 고르세요." },
  "헌팅턴병(Huntington disease)": { list: [
    Object.assign(WZ_ALL("증상이 나타난 환자 모두"), { rec: true }),
    { v: 0.683, t: "초기 병기", sub: "초기 환자만 대상인 약", src: "Enroll-HD 초기 7,441명, 중기 2,330명, 후기 1,120명에서 계산(DOI 10.1212/wnl.0000000000202019)" },
    { v: 0.43, t: "무도증 약물치료 대상", sub: "무도증 증상 치료제", src: "유럽 REGISTRY 1,569명 중 무도증이 투약 사유인 환자 43.0%(DOI 10.1136/jnnp.2010.222687.2)" }] },
  "다발경화증(MS)": { list: [
    { v: 0.79, t: "재발완화형", sub: "대부분의 질병조절제", src: "독일 2017년 유병률 10만 명당 재발완화형 183, 이차진행형 34, 일차진행형 14에서 계산(PMID 35158442)", rec: true },
    { v: 0.15, t: "이차진행형", sub: "이차진행형 치료제", src: "같은 자료에서 계산(PMID 35158442). 등록자료에서 실제보다 적게 잡히는 경향" },
    { v: 0.06, t: "일차진행형", sub: "일차진행형 치료제", src: "같은 자료에서 계산(PMID 35158442)" }, WZ_ALL("아형 구분 없이 모두")],
    note: "내장 역학표의 85%는 진단 시점 기준입니다. 이 계산은 유병 환자를 세므로 유병 환자 기준 비율을 추천합니다." },
  "척수성근위축증(SMA)": { list: [
    Object.assign(WZ_ALL("유형 구분 없이 모두"), { rec: true }),
    { v: 0.197, t: "1형", sub: "영아기 발병 환자", src: "9개국 환자 2,188명 중 19.7%(PMID 42983461)" },
    { v: 0.774, t: "2형과 3형", sub: "늦게 발병한 환자", src: "같은 자료 2형 41.8%와 3형 35.6%의 합(PMID 42983461)" }] },
  "전측두엽치매(FTD)": { list: [
    Object.assign(WZ_ALL("아형 구분 없이 모두"), { rec: true }),
    { v: 0.54, t: "행동변이형", sub: "행동변이형만 대상인 약", src: "유럽 신규 환자 중 행동변이형 107명, 원발진행실어증 76명, 루게릭병 동반 15명에서 계산(PMID 36716024). 유병 환자 비율은 다를 수 있음" },
    { v: 0.384, t: "원발진행실어증", sub: "언어장애형만 대상인 약", src: "같은 자료에서 계산(PMID 36716024)" }],
    note: "유전자 변이 환자만 대상이면 전체 환자를 고르고 아래 바이오마커 질문에서 고르세요." },
  "진행핵상마비(PSP)": { list: [
    Object.assign(WZ_ALL("아형 구분 없이 모두"), { rec: true }),
    { v: 0.42, t: "리처드슨형", sub: "리처드슨형만 대상인 약", src: "6개국 환자 892명 중 처음 판정 42%(PMID 40339436). 전체 의무기록을 반영하면 75%" }] },
  "다계통위축증(MSA)": { list: [
    Object.assign(WZ_ALL("아형 구분 없이 모두"), { rec: true }),
    { r: [0.6, 0.68, 0.563], v: 0.6, t: "파킨슨형", sub: "파킨슨형만 대상인 약", src: "미국 60%(PMID 24337696), 유럽 10개국 등록 437명 중 68%(DOI 10.1002/mds.23192), 한국 650명 중 56.3%(PMID 36302764)" },
    { r: [0.4, 0.32, 0.437], v: 0.4, t: "소뇌형", sub: "소뇌형만 대상인 약", src: "미국은 파킨슨형 60%를 뺀 값(PMID 24337696), 유럽 32%(DOI 10.1002/mds.23192), 한국 43.7%(PMID 36302764)" }],
    note: "일본은 파킨슨형이 16.2%(PMID 16828805)로 나라마다 차이가 큽니다." },
  // 비항암: r = 표 값(지역별), 없으면 v를 세 지역에 같이 적용
  "제2형당뇨병(T2DM)": { list: [
    Object.assign(WZ_ALL("당뇨병 환자 모두"), { rec: true }),
    { r: [0.495, 0.374, 0.409], v: 0.495, t: "혈당 조절 미달", sub: "기존 약으로 조절되지 않는 환자에 더하는 약", src: "미국 진단 환자 중 당화혈색소 7% 미만이 50.5%라 나머지 49.5%(PMID 34107181). 유럽 9개국 5,817명 중 7% 이상 37.4%(DOI 10.1111/cen.12119). 한국 국민건강영양조사에서 7% 이상이거나 인슐린을 쓰는 환자 40.9%(DOI 10.1186/s12902-026-02573-8, 인슐린으로 조절되는 환자가 섞여 조금 높음)" }] },
  "비만(Obesity)": { list: [
    Object.assign(WZ_ALL("체질량지수 30 이상 모두"), { rec: true }),
    { r: [0.233, 0.113, 0.149], v: 0.233, t: "고도비만", sub: "미국과 유럽은 체질량지수 40 이상, 한국은 3단계 비만인 35 이상", src: "미국 성인 비만 40.3% 중 40 이상 9.4%(NCHS Data Brief 508), 유럽 5개국 조사 비만 18.6% 중 2.1%(DOI 10.2147/DMSO.S83696), 한국 35 이상 약 1.09%(남 1.21%, 여 0.97%, 2023 비만 팩트시트)를 30 이상 7.3%로 나눔. 한국은 40 이상 자료가 없어 기준이 더 넓음" }],
    note: "환자 수는 세 지역 모두 체질량지수 30 이상으로 맞췄습니다. 27 이상이면서 동반 질환이 있는 환자까지 허가받을 약이면 실제 대상은 더 많습니다." },
  "대사이상지방간염(MASH)": { list: [
    { r: [0.33, 0.325, 0.224], v: 0.33, t: "섬유화 F2~F3", sub: "간경변 전 단계 환자. 최근 허가 약의 대상", src: "Estes 2018 모델 미국 33%, 유럽 5개국 32.5%(PMID 29886156). 한국은 같은 모델의 한국판에서 22.4%(PMID 32133676에서 계산)", rec: true }, WZ_ALL("섬유화 단계 구분 없이 모두")],
    note: "미국과 유럽은 진단받은 환자가 10명 중 1명 정도이고, 그 비율은 치료율에서 따로 곱합니다. 여기에 넣지 마세요." },
  "류마티스관절염(RA)": { list: [Object.assign(WZ_ALL("중증도 구분 없이 모두"), { rec: true })],
    note: "생물학제제처럼 기존 약이 듣지 않는 환자만 대상이면 그 비율을 직접 넣으세요. 세 지역에 쓸 만한 문헌값은 찾지 못했습니다." },
  "아토피피부염(Atopic dermatitis)": { list: [
    { r: [0.4, 0.32, 0.398], v: 0.4, t: "중등도 이상", sub: "주사제, 먹는 면역조절제", src: "미국 성인 환자 중 40%(PMID 30389491), 유럽 5개국 조사 4,208명 중 32.0%(DOI 10.1007/s13555-022-00700-6), 한국 39.8%(PMID 38575634)", rec: true },
    { r: [0.6, 0.68, 0.602], v: 0.6, t: "경증", sub: "바르는 약", src: "지역별 중등도 이상 비율을 뺀 값(PMID 30389491, DOI 10.1007/s13555-022-00700-6, PMID 38575634)" }, WZ_ALL("중증도 구분 없이 모두")],
    note: "환자 수는 성인 기준이라 소아가 빠져 있습니다." },
  "건선(Psoriasis)": { list: [
    { r: [0.203, 0.203, 0.226], v: 0.203, t: "중등도 이상", sub: "주사제, 먹는 면역조절제", src: "북미와 유럽 의사 조사에서 중증 20.3%(PMID 25885420), 한국은 광선, 전신, 생물학제제 치료 환자 22.6%(Lee 2017 Ann Dermatol)", rec: true }, WZ_ALL("바르는 약 등 중증도 제한이 없는 약")] },
  "궤양성대장염(UC)": { list: [
    { r: [0.419, 0.432, 0.35], v: 0.419, t: "중등도 이상", sub: "생물학제제, 먹는 표적치료제", src: "미국 청구자료 58,870명 중 41.9%(DOI 10.14309/01.ajg.0000953508.54718.d1), 이탈리아 청구자료에서 면역조절제나 전신 스테로이드를 쓴 43.2%(DOI 10.1007/s12325-024-02840-x), 제주대병원 288명 중 중등도 28.8%와 중증 6.2%(PMID 37350519)", rec: true }, WZ_ALL("중증도 구분 없이 모두")] },
  "크론병(CD)": { list: [
    { r: [0.427, 0.477, 0.37], v: 0.427, t: "중등도 이상", sub: "생물학제제, 먹는 표적치료제", src: "미국 청구자료 40,063명의 6개월 주기 중 42.7%(DOI 10.1111/j.1365-2036.2010.04356.x), 이탈리아 청구자료에서 면역조절제나 전신 스테로이드를 쓴 47.7%(DOI 10.1007/s12325-024-02840-x), 제주대병원 165명 중 중등도 30.9%와 중증 6.1%(PMID 37350519)", rec: true }, WZ_ALL("중증도 구분 없이 모두")] },
  "전신홍반루푸스(SLE)": { list: [
    { r: [0.736, 0.668, 0.707], v: 0.736, t: "중등도 이상", sub: "표준 치료에 더하는 생물학제제", src: "미국 청구자료 2,990명 중 73.6%(DOI 10.3111/13696998.2013.778270), 이탈리아 의뢰기관 66.8%(PMID 40581512, 독일 청구자료는 87.2%). 한국은 자료가 없어 보험과 등록 제도가 비슷한 대만 값 70.7%를 씀(DOI 10.1136/annrheumdis-2022-eular.1850). 일본도 70.8%", rec: true }, WZ_ALL("중증도 구분 없이 모두")] },
  "특발성폐섬유증(IPF)": { list: [Object.assign(WZ_ALL("중증도 구분 없이 모두"), { rec: true })] },
  "습성황반변성(wAMD)": { list: [Object.assign(WZ_ALL("습성 환자 모두"), { rec: true })] },
  "무릎골관절염(Knee OA)": { list: [
    { r: [0.5, 0.555, 0.593], v: 0.5, t: "KL 3~4등급", sub: "중등도 이상 구조 변화가 있는 환자", src: "미국 증상 환자의 절반 이상(PMID 27014966, 50%로 낮춰 잡음), 프랑스 증상 환자 코호트 55.5%(DOI 10.1136/annrheumdis-2017-eular.6322), 한국 59.3%(PMID 32196540에서 계산)", rec: true }, WZ_ALL("증상이 있는 환자 모두")] },
  // 혈액암: 신규 환자 중 비율. '표준 세팅'(전체 신규)이 추천이고 아래는 좁은 환자군만 대상일 때
  "급성골수성백혈병(AML)": { list: [{ v: 0.335, t: "집중 항암 불가", sub: "고령 등으로 저강도 치료를 받는 환자", src: "미국 치료 환자 중 저강도 치료 33.5%, 초록 수치에서 계산(PMID 35853812)" }] },
  "만성골수성백혈병(CML)": { list: [{ v: 0.943, t: "만성기", sub: "만성기 환자만 대상인 약", src: "유럽 신규 환자 2,904명 중 94.3%(PMID 25783795)" }] },
  "미만성거대B세포림프종(DLBCL)": { list: [{ v: 0.481, t: "3~4기", sub: "진행 병기만 대상인 약", src: "미국 조지아주 백인 48.1%, 흑인 55.5%(PMID 31494062), 대만 51.9%(PMID 33980914)" }] },
  "여포림프종(FL)": { list: [{ v: 0.687, t: "3~4기", sub: "진행 병기만 대상인 약", src: "대만 등록자료 68.7%, 67명이라 표본이 작음(PMID 33980914)" }] },
  "다발골수종(MM)": { list: [{ v: 0.76, t: "이식 받지 않는 환자", sub: "자가이식 비대상 1차 치료", src: "북미에서 이식을 받는 비율 24%를 뺀 값, 유럽은 22%(PMID 32846200). 이식 가능 여부가 아니라 실제 시행 기준" }] },
  "골수형성이상증후군(MDS)": { list: [
    { v: 0.32, t: "고위험", sub: "IPSS-R 높음과 매우 높음", src: "환자 1,088명 중 346명, 32%(PMID 23605934)" },
    { v: 0.46, t: "저위험", sub: "IPSS-R 낮음과 매우 낮음", src: "같은 자료 낮음 32%와 매우 낮음 14%의 합(PMID 23605934)" }] },
  "호지킨림프종(HL)": { list: [{ v: 0.41, t: "3~4기", sub: "진행 병기만 대상인 약", src: "미국 SEER 41%(PMID 26999817)" }] },
};
// 치료율을 비워 둔 지역의 참고 문헌(값으로 넣지 않은 이유 포함)
const WZ_TREF = {
  "전립선암(Prostate cancer)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 78%, 핀란드 72%.",
  "신장암(RCC)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 65%, 네덜란드 55%.",
  "난소암(Ovarian cancer)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 74%, 네덜란드 86%.",
  "자궁내막암(Endometrial cancer)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 83.7%, 네덜란드 68%.",
  "자궁경부암(Cervical cancer)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 56.3%, 네덜란드 59%, 일본 단일기관 58.3%(36명).",
  "두경부암(HNSCC)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 57%, 네덜란드 30%. 한국은 병기 구분 없는 전체 치료율만 67.8%로 보고됐습니다.",
  "급성림프모구백혈병(ALL)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 92%, 덴마크 72.6%(완치 목적 치료만).",
  "만성골수성백혈병(CML)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 90%, 네덜란드 88%.",
  "호지킨림프종(HL)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 참고: 미국 88%. 네덜란드는 70세 이상에서 약 20%가 치료를 받지 않았습니다.",
  "진행핵상마비(PSP)": "이 지역은 전체 환자 중 약물 치료를 받는 비율을 찾지 못했습니다. 여기서는 진단율이 가장 크게 작용합니다. 참고: 미국 43%, 영국 59%.",
  "전측두엽치매(FTD)": "세 지역 모두 진단율과 치료율 자료를 찾지 못했습니다. 진단받고 약을 쓰는 환자 비율을 직접 넣어 주세요.",
  "비만(Obesity)": "참고: 2024 지역사회건강조사에서 3단계 비만인 사람의 의사 처방약 복용은 7.8%였습니다. 체질량지수 30 이상 전체의 비율은 찾지 못했고, 비급여라 영국 값을 옮기지 않았습니다.",
  "대사이상지방간염(MASH)": "참고: 2021년 한국 청구자료(K75.8)로 계산하면 환자의 약 44%지만, 다른 염증성 간질환이 섞인 코드라 실제보다 높습니다(DOI 10.3390/jcm12247634).",
  "습성황반변성(wAMD)": "유럽 5개국에서 진단 환자 중 항체주사를 맞는 비율은 찾지 못했습니다. 참고: 미국 72.7%, 한국 69%. 급여 조건이 달라 그대로 옮기지 않았습니다.",
  "궤양성대장염(UC)": "표의 100%는 중등도 이상 환자를 치료 이력으로 센 경우에만 맞습니다. 참고: 미국 환자의 74.7%가 기존 전신 치료제, 이탈리아 환자의 67.4%가 메살라민이나 국소 스테로이드를 씁니다(DOI 10.14309/01.ajg.0000953508.54718.d1, 10.1007/s12325-024-02840-x).",
  "크론병(CD)": "표의 100%는 중등도 이상 환자를 치료 이력으로 센 경우에만 맞습니다. 참고: 이탈리아 환자의 61.1%가 메살라민이나 국소 스테로이드를 씁니다(DOI 10.1007/s12325-024-02840-x).",
};
// 유병 기준 질환의 계열 점유율(5번 화면). r = [미국, 유럽, 한국], null = 자료 없음(0으로 계산하고 직접 입력을 받음).
// 분모는 4번 화면의 대상 비율과 치료율(또는 진단율)을 곱하고 남은 환자. rec = 최근 허가된 표적 계열 중 자료가 가장 갖춰진 것(기전을 모를 때의 가정). "계산"은 초록 수치로 나누거나 곱한 값
const WZ_CLASS = {
  "알츠하이머병(AD)": { list: [
    { r: [0.63, 0.65, null], t: "증상 개선제", sub: "콜린에스터분해효소 억제제, 메만틴", src: "신규 진단 환자 중 증상 개선제 사용 미국 63%, 영국 65%(PMID 37946118). 유럽은 5개국 중 영국 값" }],
    note: "항아밀로이드 항체(레카네맙, 도나네맙)는 진단 환자 중 사용 비율 자료를 찾지 못했습니다. 질병조절제라면 증상 개선제 값을 쓰지 말고 직접 넣어 주세요." },
  "파킨슨병(PD)": { list: [
    { r: [0.168, null, null], t: "도파민 작용제", sub: "프라미펙솔, 로피니롤 등", src: "미국 약물치료 입원 환자 중 27%(2012년, PMID 26081062)에 진단 환자 중 치료 비율 62.4%(PMID 31756215)를 곱한 계산값", rec: true },
    { r: [0.53, null, null], t: "레보도파", sub: "레보도파 제제, 새 제형", src: "미국 85%(PMID 26081062) × 62.4%(PMID 31756215) 계산값. 별도 청구자료의 52.6%와 비슷함(PMID 31424419)" }],
    note: "유럽 자료는 폴란드 전문병원 환자(레보도파 94%, 도파민 작용제 59%)뿐이라 전체 환자 값으로 쓰지 않았습니다. 한국은 첫 처방에서 도파민 작용제가 약 10%라는 자료만 있습니다(PMID 41936714)." },
  "근위축성측삭경화증(ALS)": { list: [
    { r: [0.087, null, null], t: "에다라본", sub: "산화 스트레스 억제제", src: "미국 국가 등록자료 4,764명에서 계산: 전문클리닉 이용 77.0% 중 10.5%, 비이용 23.0% 중 2.6%(PMID 42615866)", rec: true },
    { r: [0.67, 0.829, null], t: "릴루졸", sub: "글루탐산 억제제", src: "미국은 같은 등록자료에서 계산(72.7%와 48.1%, PMID 42615866), 유럽은 다국가 등록 5,842명 중 82.9%(PMID 40326914)" }],
    note: "유럽과 한국의 에다라본 사용 비율은 찾지 못했습니다. SOD1 변이 치료제(토퍼센)의 사용 비율은 찾지 못했습니다." },
  "헌팅턴병(Huntington disease)": { list: [
    { r: [0.092, null, null], t: "VMAT2 억제제", sub: "테트라베나진. 무도증 치료제", src: "미국 청구자료 1,644명 중 151명, 9.2%(PMID 32685569). 2008~2015년이라 듀테트라베나진과 발베나진 허가 전 값", rec: true }] },
  "다발경화증(MS)": { list: [
    { r: [0.23, 0.455, null], t: "고효능 주사제", sub: "항CD20 항체, 나탈리주맙 등", src: "미국 메디케어 2021년 인터페론과 글라티라머 38%, 먹는 약 39%를 뺀 나머지(PMID 39591702에서 계산), 프랑스 2019~2020년 새로 시작하거나 바꾼 18,912명 중 오크렐리주맙 29.5%와 다른 고효능 약 16.0%의 합(Mercier 2025, J Mult Scler Neuroimmunol). 프랑스 값은 신규와 전환 환자만 세어 전체 환자보다 높게 나옴", rec: true },
    { r: [0.39, null, null], t: "먹는 약", sub: "푸마르산염, S1P 조절제 등", src: "미국 메디케어 2021년 질병조절제 사용자 중 39%(PMID 39591702)" },
    { r: [0.38, null, null], t: "인터페론, 글라티라머", sub: "기존 주사제", src: "미국 메디케어 2021년 질병조절제 사용자 중 38%(PMID 39591702)" }],
    note: "이탈리아 캄파니아에서는 신규와 전환 환자 3,371명 중 오크렐리주맙이 20.2%였습니다(PMID 38668126)." },
  "척수성근위축증(SMA)": { list: [
    { r: [1, 0.75, 1], t: "SMN2 조절제", sub: "누시너센, 리스디플람을 합한 계열", src: "미국과 한국은 치료율을 이 계열을 쓰는 환자로 셌으므로 100%. 유럽은 독일, 오스트리아, 스위스 등록 2,140명의 첫 치료와 전환에서 계산(PMID 41431300)", rec: true },
    { r: [0.29, 0.45, null], t: "먹는 SMN2 조절제", sub: "리스디플람", src: "미국 2세 이상 시작 환자 누시너센 2,743명, 리스디플람 1,121명에서 계산(PMID 42563034), 유럽은 등록자료에서 계산(PMID 41431300)" },
    { r: [0.71, 0.3, null], t: "척수강 안티센스", sub: "누시너센", src: "미국은 같은 자료에서 계산(PMID 42563034), 유럽은 등록자료에서 계산(PMID 41431300)" },
    { r: [null, 0.25, null], t: "유전자치료", sub: "오나셈노진", src: "유럽 등록자료에서 계산(PMID 41431300). 미국은 2세 이상 자료에 빠져 있음" }],
    note: "근육을 키우는 약처럼 기존 치료에 더하는 약은 이 목록에 맞는 계열이 없으니 직접 넣어 주세요." },
  "전측두엽치매(FTD)": { list: [], note: "허가된 표적 치료제가 없어 추천할 처방 비중 자료가 없습니다. 첫 약이면 진단 환자 중 실제로 쓸 비율을 가정으로 넣고 근거를 남겨 주세요." },
  "진행핵상마비(PSP)": { list: [], note: "허가된 표적 치료제가 없어 추천할 처방 비중 자료가 없습니다. 첫 약이면 진단 환자 중 실제로 쓸 비율을 가정으로 넣고 근거를 남겨 주세요." },
  "다계통위축증(MSA)": { list: [], note: "허가된 표적 치료제가 없어 추천할 처방 비중 자료가 없습니다. 첫 약이면 진단 환자 중 실제로 쓸 비율을 가정으로 넣고 근거를 남겨 주세요." },
  "제2형당뇨병(T2DM)": { list: [
    { r: [0.139, 0.172, 0.139], t: "SGLT2 억제제", sub: "엠파글리플로진 등", src: "미국 전자의무기록 2024년 12.1%(PMID 42491541)를 약물 사용 비율 87%(2015년 의료비 조사)로 나눈 계산값, 프랑스 2023년 17.2%(PMID 43042779), 한국 2021년 13.9%(PMID 39578414)", rec: true },
    { r: [0.183, 0.181, null], t: "GLP-1 계열", sub: "세마글루타이드, 티르제파타이드 등", src: "미국 2024년 15.9%(PMID 42491541)를 87%로 나눈 계산값, 프랑스 2023년 18.1%(PMID 43042779)" },
    { r: [0.143, 0.3, 0.62], t: "DPP-4 억제제", sub: "시타글립틴 등", src: "미국 2015년 12.4%를 87%로 나눈 계산값(의료비 조사), 프랑스 2023년 약 30%(PMID 43042779), 한국 2018년 62.0%(PMID 35656565)" }],
    note: "프랑스 값은 치료받지 않는 환자까지 센 분모라 실제보다 조금 낮습니다. 사용률이 빠르게 늘고 있어 출시 시점 값은 더 높을 수 있습니다." },
  "비만(Obesity)": { list: [
    { r: [1, 1, 1], t: "GLP-1 등 인크레틴 계열", sub: "세마글루타이드, 티르제파타이드", src: "4번 화면의 치료율이 이 계열을 쓰는 환자 비율이라 100%. 여기서 더 줄이면 이중 차감", rec: true }],
    note: "다른 기전의 비만약은 인크레틴 환자 중 일부만 가져온다고 보고 비율을 직접 넣어 주세요." },
  "대사이상지방간염(MASH)": { list: [], note: "레스메티롬은 2024년에 나와, 진단 환자 중 몇 %가 쓰는지 보고한 자료를 찾지 못했습니다. 진단 환자 중 비율을 직접 넣어 주세요." },
  "류마티스관절염(RA)": { list: [
    { r: [0.04, null, 0.025], t: "JAK 억제제", sub: "토파시티닙, 유파다시티닙 등", src: "미국 2021년 항류마티스약 사용자 중 4%(PMID 38368583), 한국 혈청양성 환자 중 표적치료제로 넘어간 11.3%와 그중 JAK 21.9%의 곱(PMID 42222657에서 계산)", rec: true },
    { r: [null, null, 0.065], t: "TNF 억제제", sub: "아달리무맙, 에타너셉트 등", src: "한국 11.3%와 그중 TNF 억제제 57.5%의 곱(PMID 42222657에서 계산)" }],
    note: "분모는 메토트렉세이트 등 모든 항류마티스약 사용자입니다. 독일은 표적치료제를 새로 시작한 환자 중 비율만 있어 쓰지 않았습니다. 4번 화면에서 기존 약에 듣지 않는 환자로 좁혔다면 이 값은 너무 낮습니다." },
  "아토피피부염(Atopic dermatitis)": { list: [
    { r: [0.134, null, null], t: "IL-4, IL-13 항체", sub: "두필루맙", src: "미국에서 전신 치료나 광선치료를 시작한 1,980명 중 두필루맙 13.4%(PMID 32607738). 출시 첫해인 2017~2018년 자료라 지금은 더 높음", rec: true }],
    note: "2022~2023년 미국에서 표적 치료를 처음 시작한 환자는 두필루맙 91.2%, 유파다시티닙 4.3%였습니다(Quick 2024, 초록). 전체 치료 환자 중 비율이 아니어서 참고만 하세요. 독일 자료는 출시 연도(2017년) 값뿐이라 뺐습니다." },
  "건선(Psoriasis)": { list: [
    { r: [0.282, 0.102, null], t: "IL-17, IL-23 억제제", sub: "두 계열을 합한 값", src: "미국 전신 치료 시작 환자 중 생물학제제 44.8%(PMID 36794863에서 계산) × 2021년 첫 생물학제제 중 IL-23 42%와 IL-17 21%(PMID 40238112). 독일 2019년 이전 전신 치료 시작 2,809명 중 IL 억제제 10.2%(PMID 39807542, IL-12/23 포함)", rec: true },
    { r: [0.188, null, null], t: "IL-23 억제제", sub: "구셀쿠맙, 리산키주맙 등", src: "미국 44.8% × 42% 계산값(PMID 36794863, 40238112)" },
    { r: [0.094, null, null], t: "IL-17 억제제", sub: "세쿠키누맙, 익세키주맙 등", src: "미국 44.8% × 21% 계산값(PMID 36794863, 40238112)" },
    { r: [null, 0.068, null], t: "TNF 억제제", sub: "아달리무맙 등", src: "독일 전신 치료 시작 2,809명 중 6.8%(PMID 39807542)" }],
    note: "분모가 전신 치료를 시작한 환자라, 바르는 약만 쓰는 중등도 환자가 많으면 실제 비율은 더 낮습니다." },
  "궤양성대장염(UC)": { list: [
    { r: [0.13, null, null], t: "항인테그린 항체", sub: "베돌리주맙", src: "미국 전체 환자 중 생물학제제 16.2%(2015년, PMID 29164650)를 중등도 이상 비율 41.9%로 나누고, 2025년 표적치료제 중 33.6%(PMID 41134654)를 곱한 계산값", rec: true },
    { r: [0.133, null, null], t: "TNF 억제제", sub: "인플릭시맙, 아달리무맙 등", src: "같은 방법, 표적치료제 중 34.5%(PMID 29164650, 41134654)" },
    { r: [0.047, null, null], t: "JAK 억제제", sub: "유파다시티닙", src: "같은 방법, 표적치료제 중 12.1%(PMID 29164650, 41134654)" },
    { r: [0.058, null, null], t: "IL-12/23, IL-23 억제제", sub: "우스테키누맙, 미리키주맙 등", src: "같은 방법, 표적치료제 중 9.5%와 5.5%의 합(PMID 29164650, 41134654)" }],
    note: "표적치료제 사용 비율이 2015년 값이라 지금보다 낮을 수 있습니다. 한국은 약물치료 환자의 10.0%가 표적치료제를 쓰지만(PMID 42528647) 계열별 비중이 없습니다. 유럽은 처음 쓰는 표적치료제의 비중만 있습니다(PMID 38794292)." },
  "크론병(CD)": { list: [
    { r: [0.15, null, null], t: "IL-23 억제제", sub: "리산키주맙, 구셀쿠맙 등", src: "미국 2025년 표적치료제 사용자 중 15.0%(PMID 41134654). 생물학제제를 쓰는 환자(전체의 43.8%, PMID 29164650)가 중등도 이상 42.7%와 비슷해 그대로 씀", rec: true },
    { r: [0.502, null, null], t: "TNF 억제제", sub: "인플릭시맙, 아달리무맙 등", src: "같은 자료 50.2%(PMID 41134654)" },
    { r: [0.135, null, null], t: "IL-12/23 억제제", sub: "우스테키누맙", src: "같은 자료 13.5%(PMID 41134654)" },
    { r: [0.059, null, null], t: "JAK 억제제", sub: "유파다시티닙", src: "같은 자료 5.9%(PMID 41134654)" }],
    note: "한국은 약물치료 환자의 36.2%가 표적치료제를 쓰지만(PMID 42528647) 계열별 비중이 없습니다. 유럽은 처음 쓰는 표적치료제의 비중만 있습니다(PMID 38794292)." },
  "전신홍반루푸스(SLE)": { list: [
    { r: [0.11, null, null], t: "BLyS 억제제", sub: "벨리무맙", src: "미국에서 면역억제제를 새로 시작한 801명 중 88명, 11.0%(PMID 37249240)", rec: true }],
    note: "분모가 면역억제제를 새로 시작한 환자라, 항말라리아제만 쓰는 환자까지 넣으면 더 낮아집니다. 아니프롤루맙은 자료를 찾지 못했습니다." },
  "특발성폐섬유증(IPF)": { list: [
    { r: [0.444, 0.388, null], t: "티로신 키나제 억제제", sub: "닌테다닙", src: "미국 등록자료 항섬유화제 사용자 703명 중 44.4%(PMID 32041621), 프랑스 신규 사용자 피르페니돈 804명, 닌테다닙 509명에서 계산(PMID 36434913)", rec: true },
    { r: [0.556, 0.612, 0.788], t: "피르페니돈", sub: "항섬유화제", src: "미국 55.6%(PMID 32041621), 프랑스 61.2%(PMID 36434913에서 계산), 한국 등록자료의 첫 치료 피르페니돈 62.4%를 항섬유화제 사용 79.2%로 나눈 값(PMID 34902237)" },
    { r: [1, 1, 1], t: "항섬유화제 전체", sub: "두 약을 모두 대체하는 약", src: "4번 화면의 치료율이 항섬유화제를 쓰는 환자 비율이라 100%" }],
    note: "기존 항섬유화제에 더해 쓰는 약이면 항섬유화제 전체에서 실제 병용할 비율로 낮춰 직접 넣으세요." },
  "습성황반변성(wAMD)": { list: [
    { r: [1, 1, 1], t: "항VEGF 주사", sub: "애플리버셉트, 라니비주맙, 파리시맙 등", src: "4번 화면의 치료율이 항VEGF 주사를 맞는 환자 비율이라 100%. 여기서 더 줄이면 이중 차감", rec: true }],
    note: "바이오시밀러와 장기 지속형 약의 경쟁은 아래 경쟁 제품 수와 순서로 반영하세요." },
  "무릎골관절염(Knee OA)": { list: [
    { r: [0.114, null, 0.305], t: "관절강 주사", sub: "히알루론산 등. 질병조절 주사제에 가까운 계열", src: "미국 환자 1,658만 명 중 히알루론산 주사 11.4%(PMID 41550580), 한국 청구자료 30.5%(스테로이드 주사 포함, PMID 31692273)", rec: true },
    { r: [null, null, 0.258], t: "증상 완화 지속제", sub: "아세트아미노펜, 골관절염 증상 지연제", src: "한국 청구자료 25.8%(PMID 31692273)" },
    { r: [null, null, 0.59], t: "비스테로이드 소염제", sub: "먹는 소염진통제", src: "한국 청구자료 59.0%(PMID 31692273)" }],
    note: "분모가 진통제 사용자가 아니라 진료받은 환자 전체라 실제보다 낮게 잡힙니다." },
};
const WZ_NON = ["신경퇴행", "비항암"]; // 유병 환자로 세고 치료 차수를 나누지 않는 질환군
function wzNon(ep) { return !!ep && WZ_NON.includes(ep[1]); }
const wzEligVals = (o) => o.r || [o.v, o.v, o.v];
const wzSetNow = (W) => E.REGIONS.map((g) => W.reg[g].setting);
const wzPctR = (a) => { const p = a.map((x) => (has(x) ? trim((x * 100).toFixed(1)) + "%" : "자료 없음")); return p.every((x) => x === p[0]) ? p[0] : `미국 ${p[0]}, 유럽 ${p[1]}, 한국 ${p[2]}`; };
// 지금 비율(지역별 배열 또는 한 값)이 추천 목록의 값이면 그 항목(화면 출처 문구, 엑셀 비고에 사용)
function wzEligPick(ind, v) { const L = WZ_ELIG[ind], a = Array.isArray(v) ? v : [v, v, v]; return (L && a.every(has) && L.list.find((o) => wzEligVals(o).every((x, i) => Math.abs(x - a[i]) < 1e-9))) || null; }
// 질환을 바꿀 때 앞 질환의 카드로 넣은 비율이 남지 않게 비움(직접 넣은 값은 그대로)
// 치료율을 직접 넣어야 하는 지역. none: 자료 없음(비우면 매출 0), wide: 치료 이력으로 센 환자군보다 넓게 골라 표의 100%가 맞지 않음(필수)
function wzTreatAsk(W) {
  const ep = W.indication && D.epi.find((r) => r[0] === W.indication); if (!ep || ep[1] === WZ_CG) return [];
  return E.REGIONS.map((g, k) => ({ g, kind: !has(ep[16 + k]) ? "none" : ep[26] && ep[26][k] && has(W.reg[g].setting) && W.reg[g].setting > ep[10 + k] + 1e-9 ? "wide" : "" })).filter((x) => x.kind);
}
// 대상 비율을 바꾼 뒤 더 묻지 않는 지역의 치료율은 표 값으로 되돌림
function wzSetElig(W, f) { const a = wzTreatAsk(W); f(); const b = wzTreatAsk(W).map((x) => x.g); for (const x of a) if (!b.includes(x.g)) W.reg[x.g].treat = null; }
function wzEligClear(W) { for (const x of wzTreatAsk(W)) W.reg[x.g].treat = null; if (W.indication && wzEligPick(W.indication, wzSetNow(W))) for (const g of E.REGIONS) W.reg[g].setting = null; }
window.wzEligPick = wzEligPick;
// 계열 점유율: W.classShare = 미국 값(다른 지역의 기본값), W.reg[g].cls = 지역 값. 자료 없는 지역은 0(화면에는 빈칸)
const wzClsNow = (W) => E.REGIONS.map((g) => (has(W.reg[g].cls) ? W.reg[g].cls : W.classShare));
function wzClassPick(ind, a) { const L = WZ_CLASS[ind]; return (L && a.every(has) && L.list.find((o) => o.r.every((x, i) => !has(x) || Math.abs(x - a[i]) < 1e-9))) || null; }
function wzSetClass(W, r) { W.classShare = has(r[0]) ? r[0] : 0; E.REGIONS.forEach((g, k) => { W.reg[g].cls = has(r[k]) ? r[k] : 0; }); }
function wzClassClear(W) { if (W.indication && wzClassPick(W.indication, E.REGIONS.map((g) => W.reg[g].cls))) W.classShare = null; for (const g of E.REGIONS) W.reg[g].cls = null; }
window.wzClassPick = wzClassPick;
// 추가 적응증에 계열 점유율을 넣지 않았을 때 쓰는 질환별 추천 카드(lib/multi.js가 부름)
window.RNPV_CLSREC = (ind) => { const L = WZ_CLASS[ind]; return (L && L.list.find((o) => o.rec)) || null; };
// 경쟁 제품 수 조사(5번 화면). ok = 해당 지역 허가 성분, fd = 허가 신청, p3 / p2 = 다국가 후기 임상, u = 세는 단위, x = 덧붙일 말
// 성분 단위로 셈(바이오시밀러와 복제약은 원래 성분에 포함). 중국에서만 진행하는 임상과 1/2상은 뺌
const WZ_COMP_DATE = "2026-12-23";
const WZ_COMP = {
  "알츠하이머병(AD)": { "증상 개선제": { ok: "도네페질, 리바스티그민, 갈란타민, 메만틴" } },
  "파킨슨병(PD)": {
    "도파민 작용제": { ok: "프라미펙솔, 로피니롤, 로티고틴, 아포모르핀, 타바파돈, 브로모크립틴", p2: "Lu AF28996 NCT07514858" },
    "레보도파": { ok: "속효정, 서방정, 구강붕해정, Stalevo, Rytary, Crexont, Dhivy, Duopa, Vyalev, Inbrija", u: "제형", x: "성분은 레보도파 하나여서 제형과 브랜드로 셌습니다. 복제약은 따로 세지 않았습니다." } },
  "근위축성측삭경화증(ALS)": { "에다라본": { ok: "에다라본" }, "릴루졸": { ok: "릴루졸" } },
  "헌팅턴병(Huntington disease)": { "VMAT2 억제제": { ok: "테트라베나진, 듀테트라베나진, 발베나진", p2: "SOM3355(2상 완료, 3상 준비) NCT05475483" } },
  "다발경화증(MS)": {
    "고효능 주사제": { ok: "오크렐리주맙, 오파투무맙, 유블리툭시맙, 나탈리주맙, 알렘투주맙", p3: "frexalimab NCT06141473", p2: "obexelimab NCT06564311" },
    "먹는 약": { ok: "푸마르산염, 핀골리모드, 시포니모드, 오자니모드, 포네시모드, 테리플루노마이드, 클라드리빈", fd: "fenebrutinib NCT04586010", p3: "remibrutinib NCT05147220, vidofludimus NCT05134441, orelabrutinib NCT07067463", x: "톨레브루티닙은 2025년 12월 FDA가 승인을 거절해 뺐습니다." },
    "인터페론, 글라티라머": { ok: "인터페론 베타-1a, 페그인터페론 베타-1a, 인터페론 베타-1b, 글라티라머" } },
  "척수성근위축증(SMA)": {
    "SMN2 조절제": { ok: "누시너센, 리스디플람", p3: "salanersen NCT07221669" },
    "먹는 SMN2 조절제": { ok: "리스디플람" },
    "척수강 안티센스": { ok: "누시너센", p3: "salanersen NCT07221669" },
    "유전자치료": { ok: "오나셈노진", x: "정맥 주사와 척수강 주사는 한 성분으로 셌습니다." } },
  "제2형당뇨병(T2DM)": {
    "SGLT2 억제제": { ok: "카나글리플로진, 다파글리플로진, 엠파글리플로진, 에르투글리플로진, 벡사글리플로진", x: "한국은 이나보글리플로진 등 허가 성분이 달라 따로 확인하세요." },
    "GLP-1 계열": { ok: "엑세나타이드, 리라글루타이드, 둘라글루타이드, 세마글루타이드, 티르제파타이드, 오르포글리프론", p3: "retatrutide NCT06260722, survodutide NCT07754461, maridebart cafraglutide NCT07866066, elecoglipron NCT07662213, CagriSema NCT07817251" },
    "DPP-4 억제제": { ok: "시타글립틴, 삭사글립틴, 리나글립틴, 알로글립틴", x: "한국은 제미글립틴, 에보글립틴 등 국내 성분이 많아 이보다 많습니다." } },
  "비만(Obesity)": { "GLP-1 등 인크레틴 계열": { ok: "리라글루타이드, 세마글루타이드, 티르제파타이드, 오르포글리프론, CagriSema(카그릴린타이드 복합)", p3: "retatrutide NCT07232719, survodutide NCT07855900, maridebart cafraglutide NCT06858839, elecoglipron NCT07667803, aleniglipron NCT07654361, berobenatide NCT07845500, VK2735 NCT07104383", x: "아밀린 단독 약(eloralintide, petrelintide)은 다른 기전이라 뺐습니다." } },
  "류마티스관절염(RA)": {
    "JAK 억제제": { ok: "토파시티닙, 바리시티닙, 유파다시티닙" },
    "TNF 억제제": { ok: "아달리무맙, 에타너셉트, 인플릭시맙, 골리무맙", reg: "한국", x: "세르톨리주맙의 국내 허가 여부는 확인하지 못해 뺐습니다. 허가되어 있으면 1개를 더하세요." } },
  "아토피피부염(Atopic dermatitis)": { "IL-4, IL-13 항체": { ok: "두필루맙, 레브리키주맙, 트랄로키누맙", p3: "tilrekimig NCT07783425, zumilokibart NCT07985445" } },
  "건선(Psoriasis)": {
    "IL-17, IL-23 억제제": { ok: "세쿠키누맙, 익세키주맙, 브로달루맙, 비메키주맙, 구셀쿠맙, 틸드라키주맙, 리산키주맙, 이코트로킨라", p2: "ORKA-001 NCT07290569, ORKA-002 NCT07474792", x: "IL-12/23 억제제 우스테키누맙은 뺐습니다." },
    "IL-23 억제제": { ok: "구셀쿠맙, 틸드라키주맙, 리산키주맙, 이코트로킨라", p2: "ORKA-001 NCT07290569", x: "IL-12/23 억제제 우스테키누맙은 뺐습니다." },
    "IL-17 억제제": { ok: "세쿠키누맙, 익세키주맙, 브로달루맙, 비메키주맙", p2: "ORKA-002 NCT07474792" },
    "TNF 억제제": { ok: "아달리무맙, 에타너셉트, 인플릭시맙, 세르톨리주맙", reg: "유럽" } },
  "궤양성대장염(UC)": {
    "항인테그린 항체": { ok: "베돌리주맙", p2: "LY4268989(MORF-057) NCT07415044" },
    "TNF 억제제": { ok: "인플릭시맙, 아달리무맙, 골리무맙" },
    "JAK 억제제": { ok: "토파시티닙, 유파다시티닙", p2: "zasocitinib NCT06254950" },
    "IL-12/23, IL-23 억제제": { ok: "우스테키누맙, 미리키주맙, 구셀쿠맙, 리산키주맙", p3: "icotrokinra NCT07196748" } },
  "크론병(CD)": {
    "IL-23 억제제": { ok: "리산키주맙, 구셀쿠맙, 미리키주맙", p2: "icotrokinra(2b/3상) NCT07196722" },
    "TNF 억제제": { ok: "인플릭시맙, 아달리무맙, 세르톨리주맙" },
    "IL-12/23 억제제": { ok: "우스테키누맙" },
    "JAK 억제제": { ok: "유파다시티닙", p2: "zasocitinib NCT06233461" } },
  "전신홍반루푸스(SLE)": { "BLyS 억제제": { ok: "벨리무맙", p3: "ianalumab NCT05639114", x: "텔리타시셉트는 다국가 3상이 중단되어 뺐습니다." } },
  "특발성폐섬유증(IPF)": {
    "티로신 키나제 억제제": { ok: "닌테다닙", x: "흡입형 닌테다닙은 같은 성분이라 따로 세지 않았습니다." },
    "피르페니돈": { ok: "피르페니돈", p3: "deupirfenidone NCT07284602" },
    "항섬유화제 전체": { ok: "닌테다닙, 피르페니돈, 네란도밀라스트", fd: "흡입 treprostinil NCT04905693", p3: "admilparant NCT06003426, deupirfenidone NCT07284602", p2: "buloxibutid NCT06588686, bersiporocin NCT05389215, ABBV-142 NCT07230288, MTX-463 NCT06967805, PIPE-791 NCT07284459, CAL101 NCT06736990, BI 3810477 NCT07926321, BI 765423 NCT07036523, zampilimab NCT07516951, ifetroban NCT05571059, LTI-03 NCT06968845, AGMB-447 NCT07862634, AZD8965 NCT07652658, ORJ-001 NCT07869147" } },
  "습성황반변성(wAMD)": { "항VEGF 주사": { ok: "애플리버셉트, 라니비주맙, 브롤루시주맙, 파리시맙, 베바시주맙(Lytenava)", p3: "axitinib 이식제 NCT06495918, vorolanib 이식제 NCT06668064, tarcocimab NCT06556368, tabirafusp NCT06556368, ABBV-RGX-314 NCT07007065, ixo-vec NCT06856577, 4D-150 NCT06864988, OLN324 NCT07816289", p2: "MK-8748(2/3상) NCT07440225" } },
  "무릎골관절염(Knee OA)": {
    "관절강 주사": { ok: "Durolane, Euflexxa, Gel-One, Gelsyn-3, GenVisc 850, Hyalgan, Hymovis, Hymovis One, Monovisc, Orthovisc, Supartz FX, SynoJoynt, Synvisc, Synvisc-One, Triluron, TriVisc, Visco-3", u: "브랜드", x: "히알루론산 의료기기 브랜드이며, 미국 보험사 Aetna의 급여 기준 0179(2026년 9월 검토)에 실린 무릎 투여 제품입니다." },
    "증상 완화 지속제": { ok: "아세트아미노펜, 글루코사민, 디아세레인, 아보카도-소야 추출물, 레일라, 조인스, 신바로, 콘드로이틴", reg: "한국", u: "성분과 생약제제", x: "대표 이름만 적었습니다. 식약처 허가 목록 전체와 대조하지 못했으니 제출 전에 확인하세요." },
    "비스테로이드 소염제": { ok: "셀레콕시브, 폴마콕시브, 에토리콕시브, 멜록시캄, 나프록센, 이부프로펜, 아세클로페낙, 디클로페낙", reg: "한국", x: "대표 이름만 적었습니다. 식약처 허가 목록 전체와 대조하지 못했으니 제출 전에 확인하세요." } },
};
// 추천 개수 = 허가 + 허가 신청, 3상, 2상 품목 × 그 질환 치료영역의 남은 성공 확률 + 자사 1개(최대 8). 순서는 2상 품목을 뺀 개수의 다음(최대 6)
function wzCompRec(ind, o) {
  const c = o && WZ_COMP[ind] && WZ_COMP[ind][o.t], p = c && D.pos.find((x) => x[0] === taRec(ind)); if (!p) return null;
  const L = (s) => (s ? s.split(", ") : []), ok = L(c.ok), fd = L(c.fd), p3 = L(c.p3), p2 = L(c.p2), q3 = p[4] * p[5], q2 = p[3] * q3;
  const first = ok.length + fd.length * p[5] + p3.length * q3, sum = first + p2.length * q2, raw = Math.round(sum) + 1, n = Math.min(8, raw);
  const f1 = (x) => trim(x.toFixed(1)), pc = (x) => trim((x * 100).toFixed(1)) + "%", cut = (a, id) => a.map((s) => (id ? s : s.replace(/ NCT\d+/, ""))).join(", ");
  const why = (id) => `${WZ_COMP_DATE} 조사. ${c.reg || "미국"} 허가 ${ok.length}개${c.u ? "(" + c.u + " 기준)" : ""}: ${ok.join(", ")}.`
    + (fd.length ? ` 허가 신청 ${fd.length}개(성공 확률 ${pc(p[5])}): ${cut(fd, id)}.` : "") + (p3.length ? ` 3상 ${p3.length}개(${pc(q3)}): ${cut(p3, id)}.` : "") + (p2.length ? ` 2상 ${p2.length}개(${pc(q2)}): ${cut(p2, id)}.` : "")
    + (fd.length + p3.length + p2.length ? ` 허가와 기대 개수의 합 ${f1(sum)}개를 반올림하고` : "") + ` 자사 1개를 더해 ${raw > 8 ? `${raw}개이지만 모델 최댓값인 8개로 둡니다. 실제 몫은 더 작을 수 있습니다.` : `${raw}개입니다.`}` + (c.x ? " " + c.x : "");
  return { n, raw, sum, ord: Math.min(6, n, Math.round(first) + 1), why };
}
window.wzCompNow = (ind, a) => wzCompRec(ind, wzClassPick(ind, a));
const wzClsR = (a) => { const n = ["미국", "유럽", "한국"], m = n.filter((x, i) => !has(a[i])); return m.length ? n.map((x, i) => (has(a[i]) ? `${x} ${trim((a[i] * 100).toFixed(1))}%` : "")).filter(Boolean).join(", ") + ` (${m.join("과 ")}은 자료 없음)` : wzPctR(a); };
// 치료 차수 카드의 보조 문구: 1차 치료 환자 중 그 차수까지 오는 비율(내장 역학표, 없으면 모델 기본값)
function wzLineSub(ep, v) {
  if (v !== "2차" && v !== "3차 이상") return WZ_LINE[v];
  const a = has(ep[14]) ? ep[14] : D.gen[0], b = has(ep[15]) ? ep[15] : D.gen[1], third = v !== "2차";
  const asm = !has(ep[14]) || (third && !has(ep[15]));
  return `${WZ_LINE[v]}. 1차 치료 환자의 약 ${Math.round((third ? a * b : a) * 100)}%${asm ? "(일부 가정값)" : ""}`;
}
function isCustomInd(ind) { return String(ind || "").startsWith(WZ_CP); }
function customRow(c) {
  const p = c.pool || {}, v = [p.US ?? null, p.EU ?? null, p.KR ?? null], z = [null, null, null], prev = c.basis === "유병";
  const e = has(c.elig) ? c.elig : 1, t = has(c.treat) ? c.treat : 1;
  const seg = String(c.ta).startsWith("항암") ? "항암" : (c.seg || "일반");
  return [WZ_CP + c.name, WZ_CG, prev ? "유병" : "발생", ...(prev ? z : v), ...(prev ? v : z), "사용자 입력 대상 비율", e, e, e, seg, null, null, t, t, t, c.ta,
    "사용자 직접 입력(목록에 없는 질환)" + (c.src ? ". 근거: " + c.src : ". 근거 미기재"), null, null, null, null, ""];
}
// S.custom을 D.epi와 적응증 목록에 반영(같은 배열을 제자리 수정). 저장 시나리오를 불러올 때와 위저드 계산 때 호출
function customSync(X) {
  for (let i = D.epi.length - 1; i >= 0; i--) if (D.epi[i][1] === WZ_CG) D.epi.splice(i, 1);
  const li = D.lists["적응증"]; for (let i = li.length - 1; i >= 0; i--) if (isCustomInd(li[i])) li.splice(i, 1);
  const c = X && X.custom; if (!c || !c.name || !c.ta) return;
  const row = customRow(c); D.epi.push(row); li.push(row[0]);
  if (isCustomInd(X.indication)) X.indication = row[0];
}
// 엔진 계산 직전에 그 시나리오의 직접 입력 질환 행을 보장(행 추가만, 삭제는 시나리오를 불러올 때 customSync가 함)
(function () { const R0 = window.RNPV; if (!R0 || R0.__cust) return; const c0 = R0.compute; R0.compute = function (X, D2, o) { if (X && X.custom && X.custom.name && X.custom.ta) customSync(X); return c0.call(this, X, D2, o); }; R0.__cust = true; })();
function fillIndOptions() {
  const sel = document.getElementById("s_indication"); if (!sel || !S) return;
  const li = D.lists["적응증"]; if (sel.options.length === li.length && [...sel.options].every((o, i) => o.value === li[i])) return;
  sel.innerHTML = ""; for (const n of li) { const op = document.createElement("option"); op.value = n; op.textContent = n; sel.append(op); }
  sel.value = S.indication; if (typeof ddSync === "function") ddSync(sel);
}
function wzCustomOk(c) { return !!(c && c.name && c.ta && (c.basis === "발생" || c.basis === "유병") && c.pool && c.pool.US > 0 && (String(c.ta).startsWith("항암") || c.seg)); }
let WZ = null; // { step, W, fresh, grp, modG }

function wzBlank() {
  const W = E.defaults(D);
  Object.assign(W, { name: "", indication: null, ta: D.lists["치료영역"][0], modality: "미적용", bioSel: "아니오", biomarker: "없음", stage: null, progress: 0,
    line: "1차", entryOrder: 2, nComp: 3, diff: "동등", classShare: null, patentExpiry: null, orphan: "아니오", comparator: "", regRisk: "", p3: null, custom: null, addInd: [], dosing: null, bioName: null });
  for (const g of E.REGIONS) W.reg[g].dur = null;
  W.lo = clone(LO_DEF); W.lo.targetStage = null;
  // 보고 있던 화면과 문헌 출처 설정은 그대로 이어 씀
  W.mode = S && S.mode || "asset"; W.licOn = "아니오"; W.posSrc = S && S.posSrc || POS_AUTO; W.durSrc = S && S.durSrc || POS_AUTO;
  return W;
}
function wzReady(W) { return !!(W.indication && W.stage); }
function wzCalc(W) {
  if (!wzReady(W)) return null;
  const X = clone(W); if (!has(X.patentExpiry)) X.patentExpiry = E.defaults(D).patentExpiry; if (!X.poolBasis) X.poolBasis = "자동(적응증 기본)"; if (!X.dosing) X.dosing = "계속 투여";
  try { const w = withLit(X), r = E.compute(w.S, D); r.litN = w.lit; if (wzLo(W)) { try { const o = loOpts(X); r.lo = LO.run(w.S, D, LO_DEALS.deals, o); } catch (e) { r.lo = null; r.loErr = e.message; } } return r; } catch (e) { return null; }
}
function wzPrev(W) { const ep = W.indication && D.epi.find((r) => r[0] === W.indication); return !!(ep && ep[2] === "유병"); }
function wzBasis(W) { const ep = W.indication && D.epi.find((r) => r[0] === W.indication); if (!ep) return null; return (W.poolBasis || "").startsWith("자동") ? (ep[2] === "유병" ? "5년 유병/유병" : "연간 발생") : W.poolBasis; }
function wzPrevNonOnc(W) { const ep = W.indication && D.epi.find((r) => r[0] === W.indication); return !!(ep && wzBasis(W) === "5년 유병/유병" && wzNon(ep)); }
function wzSplit(W) { return wzBasis(W) === "5년 유병/유병" && E.oneOff(W); } // 기존 환자와 연간 신규 환자를 나눠 계산하는 경우
// 투여 기간 질문. 발생 기준은 총 투여 기간(1년 초과 가능), 유병 기준은 1년 중 약을 쓰는 비율(1 이하)
function wzDurQ(W) {
  const proc = W.dosing === E.DOSING[1], prev = !proc && wzBasis(W) === "5년 유병/유병", ep = W.indication && D.epi.find((r) => r[0] === W.indication), cur = W.reg.US.dur;
  const M = (m) => ({ v: m / 12, label: m + "개월", sub: trim((m / 12).toFixed(2)) }), Y1 = { v: 1, label: prev ? "1년 내내" : "1년", sub: "1.0" };
  const opts = proc ? [M(1), M(3), M(6), M(9), Y1] : prev ? [Y1, M(9), M(6), M(3)] : [M(3), M(6), M(9), Y1, { v: 1.5, label: "1년 6개월", sub: "1.5" }, { v: 2, label: "2년", sub: "2.0" }];
  const set = (v) => { for (const g of E.REGIONS) W.reg[g].dur = v; };
  return { title: proc ? "한 번의 치료 과정은 얼마 동안인가요?" : prev ? "환자 한 명이 1년에 얼마 동안 약을 쓰나요?" : "환자 한 명이 모두 합해 얼마 동안 약을 쓰나요?",
    help: proc ? "정해진 기간만 치료하고 끝내는 약의 치료 기간입니다. 약값은 1년치로 환산해 넣으므로 기간만큼만 매출로 계산합니다."
      : prev ? "유병 환자 기준이라 1년 이하입니다. 치료를 시작한 환자가 1년 동안 실제로 약을 쓰는 비율(지속률)을 고르세요." + (ep && ep[27] ? " 이 질환의 치료율은 " + ep[27].map((x, i) => (x ? ["미국", "EU", "한국"][i] + " '" + x + "'" : "")).filter(Boolean).join(", ") + " 비율이라 1.0을 고르면 매출이 과대해집니다. 미국 비당뇨 비만 환자의 GLP-1 치료 1년 지속률은 32.3%로 조사됐습니다(PMID 38717042)." : "")
        : "연간 신규 환자 기준이라, 치료를 시작해 끝날 때까지의 총 투여 기간입니다. 1년보다 길면 1보다 큰 값을 넣으세요. 임상 결과의 치료 기간 중앙값을 근거로 하세요.",
    opts, set, max: prev ? 1 : proc ? 1 : 10, cur, known: has(cur) && opts.some((o) => Math.abs(o.v - cur) < 0.006), over: prev && cur > 1 };
}
function wzDurCtl(W, pick) {
  const q = wzDurQ(W), box = document.createElement("div"), near = q.opts.find((o) => has(q.cur) && Math.abs(o.v - q.cur) < 0.006);
  box.append(wzChips(q.opts, near ? near.v : null, pick, "wrap"));
  const n = wzNum(near ? null : q.cur, { unit: "년 직접 입력", min: 0.01, max: q.max, ph: "예: 0.33", aria: "투여 기간" }, (v) => { if (v != null) pick(v); }); n.style.marginTop = "8px"; box.append(n);
  return box;
}
function wzText(cur, ph, aria, pick, area) { const el = document.createElement(area ? "textarea" : "input"); if (!area) el.type = "text"; el.className = "wz-text"; el.placeholder = ph; el.value = cur || ""; el.setAttribute("aria-label", aria); if (area) el.rows = 3; el.addEventListener("input", () => pick(el.value)); return el; }
// ASPE 치료영역별 3상: 환자당 비용(2018 USD), 시험당 평균 환자 수, 허가까지 평균 시험 수(표 4~6). 치료영역 평균 비용 = 셋의 곱(항암과 혈액질환은 원문 비용이 곱보다 조금 작음)
function wzP3Ref(ta) { const t = D.pos.find((x) => x[0] === ta), c = t && D.cost.find((x) => x[0] === t[15]); return c ? { k: c[0], ko: c[1], pp: c[7], n: c[8], t: c[9], base: c[5] } : null; }
function wzP3Set(W) { // 3상 비용 = 환자당 비용 × 환자 수 × 시험 수 × 비용 조정계수 기본값 1.3(물가)
  const q = wzP3Ref(W.ta); W.costOv = W.costOv.slice();
  if (W.p3 && q) { W.p3.k = q.k; W.p3.pp = q.pp; }
  W.costOv[3] = W.p3 && q && W.p3.n > 0 ? Math.round(q.pp / 1e6 * 1.3 * W.p3.n * (W.p3.trials || 1) * 10) / 10 : null;
}
function wzNeedPrice(W) { const ep = W.indication && D.epi.find((r) => r[0] === W.indication); if (!ep) return false; const seg = W.priceSeg.startsWith("자동") ? ep[13] : W.priceSeg; return seg !== "항암"; }
function wzBlock(step, W) {
  if (step === 0 && WZ && WZ.grp === WZ_GRP_CUST && !wzCustomOk(W.custom)) return "아직 비어 있는 항목: " + [["질환 이름", W.custom && W.custom.name], ["PoS 범주", W.custom && W.custom.ta], ["환자 수 기준", W.custom && W.custom.basis], ["미국 환자 수", W.custom && W.custom.pool && W.custom.pool.US > 0], ["약가 수준", !W.custom || !W.custom.ta || String(W.custom.ta).startsWith("항암") || W.custom.seg]].filter((x) => !x[1]).map((x) => x[0]).join(", ");
  if (step === 0 && !W.indication) return "질환군과 세부 질환을 골라 주세요.";
  if (step === 2 && !W.stage) return "현재 개발 단계를 골라 주세요.";
  if (step === 2 && W.p3 && !(W.p3.n > 0)) return "3상 계획 환자 수를 넣거나 설계를 '모름'으로 두세요.";
  if (step === 3 && isCustomInd(W.indication) && !has(W.custom.elig)) return "환자 중 이 약을 쓸 수 있는 비율을 넣어 주세요.";
  if (step === 3 && isCustomInd(W.indication) && !has(W.custom.treat)) return "약물 치료를 받는 환자 비율을 골라 주세요.";
  if (step === 3 && WZ && WZ.fresh && !WZ.poolAsked && !isCustomInd(W.indication)) return "환자 수 기준(연간 신규 또는 유병)을 골라 주세요.";
  if (step === 3 && wzPrevNonOnc(W) && !has(W.reg.US.setting)) return "유병 환자 중 치료 대상이 되는 비율(적격성)을 넣어 주세요.";
  if (step === 3 && wzTreatAsk(W).some((x) => x.kind === "wide" && !has(W.reg[x.g].treat))) return "전체 환자 기준 치료율을 넣어 주세요.";
  if (step === 3 && (W.addInd || []).some((a) => !a.indication)) return "추가 적응증의 질환을 고르거나 그 줄을 지워 주세요.";
  if (step === 3 && W.bioName != null && !has(W.reg.US.bio)) return "바이오마커 양성률을 넣어 주세요.";
  { const m = step === 3 && (W.addInd || []).find((a) => { const e = D.epi.find((x) => x[0] === a.indication); return e && e[2] === "유병" && !has(a.classShare) && !(Array.isArray(a.cls) && a.cls.some(has)); }); if (m) return "추가 적응증 " + m.indication + "의 계열 점유율을 넣어 주세요."; }
  if (step === 4 && wzPrev(W) && !has(W.classShare)) return "유병 환자 기준 질환은 계열 점유율을 넣어야 매출이 과대 계산되지 않습니다.";
  if (step === 5 && wzNeedPrice(W) && !has(W.reg.US.price)) return "비항암 질환은 미국 약가를 넣어야 매출이 계산됩니다.";
  if (step === 5 && !W.dosing) return "약을 어떻게 투여하는지 골라 주세요.";
  if (step === 5 && W.dosing === E.DOSING[2] && !has(W.reg.US.price)) return "1회 투여 약은 미국 1회 치료비를 넣어 주세요.";
  if (step === 5 && W.dosing !== E.DOSING[2] && !has(W.reg.US.dur)) return "환자 한 명의 투여 기간을 골라 주세요.";
  if (step === 5 && W.dosing === E.DOSING[0] && wzBasis(W) === "5년 유병/유병" && W.reg.US.dur > 1) return "유병 환자 기준의 투여 기간은 1년 이하로 넣어 주세요.";
  if (step === 6 && !has(W.patentExpiry)) return "물질특허 만료연도를 넣어 주세요.";
  if (wzLo(W) && step === 8 && WZ && WZ.acadAns == null) return "원개발자, 공동개발사 배분이 있는지 골라 주세요.";
  if (wzLo(W) && step === 8 && WZ && WZ.acadAns === "있음" && !(W.lo.academic > 0)) return "원개발자 등 배분 비율을 넣어 주세요.";
  return "";
}
function openWizard(mode) {
  if (mode !== "fresh" && mode !== "edit") {
    openPopup("순서대로 입력", `<p style="margin:0 0 14px">질문에 차례로 답하면 자산 가치(rNPV)와 매출추정이 계산됩니다. 재무 가정까지 답한 뒤 기술이전 조건도 이어서 입력할지 고릅니다. 모르는 항목은 '모르겠음'을 고르면 벤치마크 값을 씁니다.</p>
      <div class="wz-start"><button class="btn primary" type="button" id="wzFresh">새로 시작</button><button class="btn" type="button" id="wzEdit">지금 값으로 시작</button></div>
      <p class="note" style="margin-top:12px">새로 시작하면 지금 화면의 값은 마지막에 덮어씁니다. 저장이 필요하면 먼저 저장하세요.</p>`,
      (b) => { b.querySelector("#wzFresh").onclick = () => openWizard("fresh"); b.querySelector("#wzEdit").onclick = () => openWizard("edit"); }, "pop-sm");
    return;
  }
  WZ = { step: 0, W: mode === "fresh" ? wzBlank() : clone(S), fresh: mode === "fresh" };
  { const e0 = WZ.W.indication && D.epi.find((r) => r[0] === WZ.W.indication); WZ.grp = isCustomInd(WZ.W.indication) ? WZ_GRP_CUST : e0 ? e0[1] : null;
    const mg = WZ_MODG.find((g) => g[1].includes(WZ.W.modality)); WZ.modG = mg ? mg[0] : null; }
  try { localStorage.setItem(WZ_SEEN, "1"); } catch (e) {}
  openPopup("순서대로 입력", `<div class="wz"><div class="wz-top" id="wzTop"></div><div class="wz-body" id="wzBody"></div><div class="wz-foot"><div class="wz-live" id="wzLive"></div><div class="wz-nav"><span class="wz-why" id="wzWhy"></span><button class="btn" type="button" id="wzPrev">이전</button><button class="btn primary" type="button" id="wzNext">다음</button></div></div></div>`,
    (b) => { b.querySelector("#wzPrev").onclick = () => wzGo(WZ.step - 1); b.querySelector("#wzNext").onclick = () => (WZ.step === wzSteps().length - 1 ? wzFinish() : wzGo(WZ.step + 1)); wzRender(); }, "pop-wiz");
}
function wzApply() {
  if (!WZ || !wzReady(WZ.W)) return false;
  const keepPatent = has(WZ.W.patentExpiry) ? WZ.W.patentExpiry : S.patentExpiry;
  S = mergeDefaults(Object.assign(clone(WZ.W), { patentExpiry: keepPatent, dosing: WZ.W.dosing || "계속 투여" }));
  customSync(S); syncForm(); runNow(); persistDraft();
  return true;
}
function wzGo(i) {
  if (!WZ) return;
  if (i > WZ.step) { for (let s = WZ.step; s < i; s++) { const m = wzBlock(s, WZ.W); if (m) { WZ.step = s; wzRender(); return; } } }
  WZ.step = Math.max(0, Math.min(wzSteps().length - 1, i));
  wzApply(); wzRender();
  const b = $("#wzBody"); if (b) b.scrollTop = 0;
}
function wzFinish() { wzApply(); closePopup(); ezAfter(); toast("입력을 마쳤습니다."); }
function wzChips(opts, cur, pick, cls) {
  const g = document.createElement("div"); g.className = "wz-chips" + (cls ? " " + cls : ""); g.setAttribute("role", "radiogroup");
  for (const o of opts) {
    const b = document.createElement("button"); b.type = "button"; b.className = "wz-opt"; b.setAttribute("role", "radio");
    const on = o.v === cur; b.setAttribute("aria-checked", on ? "true" : "false");
    b.innerHTML = `<span class="t">${esc(o.label ?? o.v)}${o.rec ? ` <em class="wz-rec">추천</em>` : ""}</span>${o.sub ? `<span class="s">${esc(o.sub)}</span>` : ""}`;
    b.onclick = () => { pick(o.v); wzRender(); };
    g.append(b);
  }
  return g;
}
function wzSelect(options, cur, pick, placeholder) {
  const wrap = document.createElement("div"); wrap.className = "f wz-sel";
  const sel = document.createElement("select"); sel.id = "wz_s_" + Math.random().toString(36).slice(2, 8);
  if (placeholder) { const op = document.createElement("option"); op.value = ""; op.textContent = placeholder; sel.append(op); }
  for (const o of options) { const op = document.createElement("option"); op.value = String(o); op.textContent = String(o); sel.append(op); }
  sel.value = cur == null ? "" : String(cur);
  sel.addEventListener("change", () => { pick(sel.value); wzRender(); });
  wrap.append(sel); makeDropdown(sel);
  return wrap;
}
function wzNum(cur, opt, pick) {
  const wrap = document.createElement("div"); wrap.className = "wz-num";
  const inp = document.createElement("input"); inp.type = "text"; inp.inputMode = "decimal"; inp.autocomplete = "off";
  inp.placeholder = opt.ph || ""; if (opt.aria) inp.setAttribute("aria-label", opt.aria);
  const show = (v) => (v == null || v === "" ? "" : opt.pct ? trim((v * 100).toFixed(2)) : opt.int ? Math.round(v).toLocaleString("en-US") : String(v));
  inp.value = show(cur);
  inp.addEventListener("change", () => {
    const v = parseNum(inp.value);
    if (v === "") { pick(null); wzRender(); return; }
    if (!isFinite(v)) { inp.setAttribute("aria-invalid", "true"); return; }
    let x = opt.pct ? v / 100 : v;
    if (opt.min != null && x < opt.min) x = opt.min; if (opt.max != null && x > opt.max) x = opt.max;
    pick(x); wzRender();
  });
  wrap.append(inp); if (opt.unit) { const u = document.createElement("span"); u.className = "u"; u.textContent = opt.unit; wrap.append(u); }
  return wrap;
}
function wzQ(body, title, help, ctrl, foot) {
  const q = document.createElement("div"); q.className = "wz-q";
  q.innerHTML = `<h3>${esc(title)}</h3>${help ? `<p class="wz-help">${esc(help)}</p>` : ""}`;
  if (ctrl) q.append(ctrl);
  if (foot) { const f = document.createElement("p"); f.className = "wz-def"; f.textContent = foot; q.append(f); }
  body.append(q); return q;
}
// 다적응증(설계안 권장안): 같은 물질로 함께 개발하는 다른 적응증. 적응증마다 엔진을 따로 돌려 합산(lib/multi.js)
function wzAddInd(body, W) {
  if (!Array.isArray(W.addInd)) W.addInd = [];
  const L = W.addInd, MAXA = (window.RNPV_MULTI && RNPV_MULTI.MAX_ADD) || 3;
  wzQ(body, "같은 약으로 다른 적응증도 개발하나요?", "예를 들어 바스켓 시험이나 확장 코호트로 여러 암종을 함께 보는 경우입니다. 적응증마다 따로 계산해 rNPV를 더합니다. 성공 확률은 적응증마다 같은 단계 기준값을 독립으로 쓰고, 지금 단계를 같은 시험에서 함께 보면 그 단계 비용은 한 번만 셉니다.",
    wzChips([{ v: "아니오" }, { v: "예", sub: "최대 " + MAXA + "개 추가" }], L.length ? "예" : "아니오", (v) => { if (v === "예" && !L.length) L.push({ indication: null, line: "2차", biomarker: "없음", stage: null, lag: 0 }); if (v === "아니오") L.length = 0; }));
  if (!L.length) return;
  const used = [W.indication].concat(L.map((a) => a.indication));
  L.forEach((a, i) => {
    const box = document.createElement("div"); box.className = "wz-grid wz-add";
    const opts = D.epi.filter((x) => x[1] !== WZ_CG && (x[0] === a.indication || !used.includes(x[0]))).map((x) => x[0]);
    const lb = (t) => { const l = document.createElement("label"); l.textContent = t; return l; };
    box.append(lb("질환"), wzSelect(opts, a.indication, (v) => { a.indication = v || null; a.classShare = null; { const rc = window.RNPV_CLSREC(v); a.cls = rc ? rc.r.slice() : null; } if (!biomAllowed(a.indication).includes(a.biomarker)) a.biomarker = "없음";
      const e2 = D.epi.find((x) => x[0] === a.indication); if (wzNon(e2)) a.line = "해당 없음"; else if (a.line === "해당 없음") a.line = "2차"; }, "질환을 고르세요"));
    box.append(lb("치료 차수"), wzChips(D.lists["치료 차수"].map((v) => ({ v })), a.line, (v) => { a.line = v; }));
    const bl = a.indication ? biomAllowed(a.indication) : ["없음"];
    if (bl.length > 1) box.append(lb("바이오마커"), wzChips(bl.map((v) => ({ v, label: v === "없음" ? "없음(전체 환자)" : v })), a.biomarker, (v) => { a.biomarker = v; }, "wrap"));
    box.append(lb("개발 단계"), wzChips([{ v: null, label: "주 적응증과 같음" }].concat(E.PHASES.map((v) => ({ v }))), a.stage || null, (v) => { a.stage = v; }, "wrap"));
    box.append(lb("시작 시차"), wzNum(a.lag || 0, { unit: "년 뒤 시작(0이면 지금)", min: 0, max: 15, aria: "추가 적응증 " + (i + 1) + " 시작 시차" }, (v) => { a.lag = v || 0; }));
    if (a.indication) { // 계열 점유율은 적응증마다 다름: 같은 기전이라도 질환별 처방 비중이 다르므로 따로 물음
      const e3 = D.epi.find((x) => x[0] === a.indication), pv = e3 && e3[2] === "유병", cl = (WZ_CLASS[a.indication] || { list: [] }).list, cur = Array.isArray(a.cls) ? cl.find((o) => o.r.every((x, j) => (has(x) ? x : null) === (has(a.cls[j]) ? a.cls[j] : null))) : null, cb = document.createElement("div");
      if (cl.length) cb.append(wzChips(cl.map((o, j) => ({ v: j, label: `${o.t} ${wzClsR(o.r)}`, sub: o.sub, rec: o.rec })), cur ? cl.indexOf(cur) : null, (j) => { a.cls = cl[j].r.slice(); a.classShare = null; }, "col"));
      else cb.append(wzChips([0.1, 0.2, 0.3, 0.5].map((v) => ({ v, label: Math.round(v * 100) + "%" })), has(a.classShare) ? a.classShare : null, (v) => { a.classShare = v; a.cls = null; }));
      const cn = wzNum(cur ? null : a.classShare, { pct: true, unit: "% 직접 입력(세 지역 공통)", min: 0, max: 1, ph: pv ? "필수" : "모르면 비움", aria: "추가 적응증 " + (i + 1) + " 계열 점유율" }, (v) => { if (v != null || !cur) { a.classShare = v; a.cls = null; } }); cn.style.marginTop = "8px"; cb.append(cn);
      const none = !has(a.classShare) && !a.cls; if (none || (cur && cur.src)) { const p = document.createElement("p"); p.className = "wz-def"; p.textContent = none ? (pv ? "필수 항목입니다. 이 질환에서 같은 기전 약이 쓰이는 비율입니다." : "비워 두면 주 적응증 값을 쓰고, 그 값도 없으면 100%로 계산합니다.") : "근거: " + cur.src; cb.append(p); }
      box.append(lb("계열 점유율"), cb);
    }
    const del = document.createElement("button"); del.type = "button"; del.className = "btn"; del.textContent = "이 적응증 빼기"; del.onclick = () => { L.splice(i, 1); wzRender(); };
    box.append(lb(""), del);
    const same = !a.stage || a.stage === W.stage;
    wzQ(body, "추가 적응증 " + (i + 1), "", box, same && !(a.lag > 0) ? "주 적응증과 같은 단계에서 동시에 시작: 지금 단계의 남은 비용은 주 적응증에만 셉니다." : "따로 진행하는 시험으로 보고 모든 단계 비용을 셉니다.");
  });
  if (L.length < MAXA) { const add = document.createElement("button"); add.type = "button"; add.className = "btn"; add.textContent = "적응증 하나 더 추가";
    add.onclick = () => { L.push({ indication: null, line: "2차", biomarker: "없음", stage: null, lag: 0 }); wzRender(); }; wzQ(body, "", "", add); }
}
function wzMultiHtml(r) {
  const m = r && r.multi; if (!m) return "";
  const row = (nm, x) => `<tr><td>${esc(nm)}</td><td>${fmt.usd(x.rnpv)}</td><td>${x.LOA == null ? "–" : fmt.pct(x.LOA)}</td><td>${x.apprYear == null ? "–" : fmt.yr(x.apprYear)}</td><td>${fmt.usd(x.peak)}</td></tr>`;
  return `<div class="tbl-wrap"><table class="grid"><thead><tr><th>적응증</th><th>rNPV ($M)</th><th>누적 승인확률</th><th>미국 승인</th><th>피크매출 ($M)</th></tr></thead><tbody>`
    + row("주: " + (r.__ind || ""), { rnpv: r.rnpv, LOA: r.LOA, apprYear: r.apprYear, peak: r.peakTotal })
    + m.items.map((x) => x.err ? `<tr><td>${esc(x.a.indication)}</td><td colspan="4">계산 오류: ${esc(x.err)}</td></tr>` : row(x.a.indication + (x.lag ? ` (${x.lag}년 뒤)` : ""), x)).join("")
    + `<tr><td><b>합계</b></td><td><b>${fmt.usd(m.total)}</b></td><td></td><td></td><td>${fmt.usd(m.peak)}</td></tr></tbody></table></div><p class="wz-def">${esc(m.note)}</p>`;
}
function wzRender() {
  if (!WZ) return;
  const top = $("#wzTop"), body = $("#wzBody"); if (!top || !body) return;
  const W = WZ.W, st = WZ.step, n = wzSteps().length;
  top.innerHTML = `<div class="wz-pos"><b>${st + 1} / ${n}</b> ${esc(wzSteps()[st])}</div><div class="wz-bar" aria-hidden="true"><i style="width:${((st + 1) / n) * 100}%"></i></div>
    <div class="wz-steps">${wzSteps().map((s, i) => `<button type="button" data-i="${i}" class="${i === st ? "cur" : i < st ? "done" : ""}" ${i > st ? "disabled" : ""}>${i + 1}. ${esc(s)}</button>`).join("")}</div>`;
  top.querySelectorAll("[data-i]").forEach((b) => b.onclick = () => wzGo(+b.dataset.i));
  { const bar = top.querySelector(".wz-steps"), cur = bar && bar.querySelector(".cur"); if (cur) bar.scrollLeft += cur.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - cur.offsetWidth) / 2; } // 지금 단계가 가운데 보이게
  body.innerHTML = "";
  if (W.custom && W.custom.name && W.custom.ta) customSync(W);
  if (W.p3 && W.p3.n > 0 && W.ta) { const q = wzP3Ref(W.ta); if (q && (W.p3.k || "Oncology") !== q.k) wzP3Set(W); } // 질환을 바꿔 치료영역이 달라지면 환자당 비용도 바꿈
  const ep = W.indication ? D.epi.find((r) => r[0] === W.indication) : null;
  const r = wzCalc(W);
  if (st === 0) {
    const nm = document.createElement("input"); nm.type = "text"; nm.className = "wz-text"; nm.placeholder = "예: ABC-101 유방암"; nm.value = W.name || ""; nm.setAttribute("aria-label", "자산 이름");
    nm.addEventListener("input", () => { W.name = nm.value; });
    wzQ(body, "자산 이름", "보고서와 엑셀 파일 이름에 쓰입니다. 비워도 됩니다.", nm);
    const cnt = (g) => D.epi.filter((x) => x[1] === g).length;
    const ex = (g) => D.epi.filter((x) => x[1] === g).slice(0, 3).map((x) => String(x[0]).replace(/\(.*\)$/, "")).join(", ");
    wzQ(body, "어떤 계열의 병인가요?", "먼저 큰 질환군을 고르고, 다음에서 세부 질환을 고릅니다.", wzChips(WZ_GROUPS.map((g) => ({ v: g, label: WZ_GLABEL[g] || g, sub: `${ex(g)} 등 ${cnt(g)}개` })).concat([{ v: WZ_GRP_CUST, sub: "위 목록에 없는 병. 환자 수를 직접 입력" }]), WZ.grp, (v) => {
      if (v === WZ.grp) return;
      wzEligClear(W); wzClassClear(W); WZ.grp = v; W.indication = null; WZ.poolAsked = false;
      if (v === WZ_GRP_CUST) W.custom = W.custom || { name: "", ta: null, basis: null, pool: { US: null, EU: null, KR: null }, seg: null, elig: null, treat: null, src: "" };
      else W.custom = null;
    }, "col"));
    const pickInd = (v) => {
      if (v !== W.indication) { wzEligClear(W); wzClassClear(W); W.bioName = null; for (const g of E.REGIONS) { W.reg[g].bio = null; W.reg[g].inc = null; } }
      W.indication = v || null; if (!W.indication) return;
      const e2 = D.epi.find((x) => x[0] === W.indication); W.ta = taRec(W.indication) || W.ta;
      if (!biomAllowed(W.indication).includes(W.biomarker)) W.biomarker = "없음";
      if (WZ.fresh || !WZ.lineSet) W.line = e2 && (wzNon(e2) || (e2[1] === WZ_CG && !String(e2[19]).startsWith("항암"))) ? "해당 없음" : (W.line === "해당 없음" ? "1차" : W.line);
      W.poolBasis = "자동(적응증 기본)"; W.priceSeg = "자동(적응증 기본)"; WZ.poolAsked = false;
      if (e2 && e2[1] === WZ_CG) W.setting = "표 정의 세팅";
    };
    if (WZ.grp && WZ.grp !== WZ_GRP_CUST) {
      const opts = D.epi.filter((x) => x[1] === WZ.grp).map((x) => x[0]);
      wzQ(body, "세부 질환은 무엇인가요?", "환자 수, 성공 확률, 약가 기준이 이 선택으로 정해집니다.", wzSelect(opts, opts.includes(W.indication) ? W.indication : null, pickInd, "질환을 고르세요"),
        ep ? `자동 지정: 성공 확률 범주 ${W.ta}, 환자 수 기준 ${ep[2] === "유병" ? "유병 환자" : "연간 신규 환자"}, 약가 기준 ${ep[13]}` : "");
      if (ep && String(taRec(W.indication)).startsWith("항암")) {
        const rec = taRec(W.indication);
        wzQ(body, "면역항암제인가요?", "면역관문억제제처럼 면역을 이용해 암을 공격하는 약이면 면역항암제 성공 확률(BIO 2011–2020)을 씁니다.",
          wzChips([{ v: "아니오", sub: rec }, { v: "예", sub: WZ_IO }], W.ta === WZ_IO ? "예" : "아니오", (v) => { W.ta = v === "예" ? WZ_IO : rec; }));
      }
    } else if (WZ.grp === WZ_GRP_CUST) {
      const c = W.custom, sync = () => { if (wzCustomOk(c)) { W.custom = c; customSync(W); pickInd(WZ_CP + c.name); } else W.indication = null; wzNav(); };
      wzQ(body, "질환 이름", "엑셀과 보고서에 '직접 입력: 질환 이름'으로 표시됩니다.", wzText(c.name, "예: 제2형 당뇨병", "질환 이름", (v) => { c.name = v.trim(); sync(); }));
      const taBox = document.createElement("div");
      for (const [g, arr] of WZ_TAG) { const h = document.createElement("p"); h.className = "wz-def"; h.textContent = g; taBox.append(h, wzChips(arr.map((v) => ({ v })), c.ta, (v) => { c.ta = v; if (v.startsWith("항암")) c.seg = "항암"; else if (c.seg === "항암") c.seg = null; if (v === "희귀질환(비항암)" && !c.seg) c.seg = "희귀"; sync(); }, "wrap")); }
      wzQ(body, "단계별 성공 확률은 어느 치료영역 값을 쓸까요?", "BIO/Informa 2011–2020 치료영역별 임상 단계 성공 확률입니다. 맞는 영역이 없으면 '기타'를 고르세요.", taBox);
      wzQ(body, "환자 수를 어떤 기준으로 셀까요?", "급성 질환이나 새로 진단받은 환자에게 쓰는 약은 연간 신규, 꾸준히 먹는 만성 질환 약은 유병 환자가 맞습니다.",
        wzChips([{ v: "발생", label: "연간 신규 환자", sub: "그해 새로 진단받은 환자" }, { v: "유병", label: "유병 환자", sub: "지금 병을 앓는 전체 환자" }], c.basis, (v) => { c.basis = v; sync(); }, "col"));
      const g = document.createElement("div"); g.className = "wz-grid";
      for (const [rg, lb] of [["US", "미국"], ["EU", "EU4+UK"], ["KR", "한국"]]) { const l = document.createElement("label"); l.textContent = lb + (rg === "US" ? " (필수)" : " (모르면 비움)"); g.append(l, wzNum(c.pool[rg], { int: true, unit: "명", min: 0, ph: rg === "US" ? "필수" : "비우면 0", aria: lb + " 환자 수" }, (v) => { c.pool[rg] = v; sync(); })); }
      wzQ(body, "지역별 환자 수는 몇 명인가요?", "진단받은 환자 수입니다. 대상 비율과 치료율은 4번 화면에서 따로 묻습니다. 비운 지역은 매출 0으로 계산합니다.", g);
      wzQ(body, "환자 수의 근거", "선택 항목입니다. 엑셀 출처 칸에 남습니다.", wzText(c.src, "예: CDC National Diabetes Statistics Report 2024", "환자 수 근거", (v) => { c.src = v; sync(); }));
      if (c.ta && !String(c.ta).startsWith("항암")) wzQ(body, "약가 수준은 어느 쪽인가요?", "할인율, 지역 가격비, 보험 등재율 벤치마크가 갈립니다. 미국 약가는 6번 화면에서 직접 넣습니다.",
        wzChips([{ v: "희귀", label: "희귀질환 약", sub: "환자 수가 적고 고가" }, { v: "일반", label: "일반 질환 약", sub: "환자 수가 많고 가격 경쟁" }], c.seg, (v) => { c.seg = v; sync(); }));
      if (wzCustomOk(c)) wzQ(body, "PoS 연동", "", null, `성공 확률 범주 ${c.ta}, 약가 기준 ${String(c.ta).startsWith("항암") ? "항암" : c.seg}으로 계산합니다.`);
    }
  } else if (st === 1) {
    const mg = WZ_MODG.find((g) => g[0] === WZ.modG);
    wzQ(body, "어떤 방식의 약인가요?", "모달리티에 따라 단계별 성공 확률과 독점 기간 규칙(저분자, 바이오의약품)이 달라집니다.", wzChips(WZ_MODG.map((g) => ({ v: g[0], sub: g[1].length > 1 ? g[1].join(", ") : (g[0] === "잘 모름" ? "PoS 보정 없음" : WZ_MOD[g[1][0]] || "") })), WZ.modG, (v) => {
      WZ.modG = v; const g = WZ_MODG.find((x) => x[0] === v); if (!g[1].includes(W.modality)) W.modality = g[1][0];
    }, "col"));
    if (mg && mg[1].length > 1) wzQ(body, "그중 어느 것인가요?", "", wzChips(mg[1].map((v) => ({ v, sub: WZ_MOD[v] })), W.modality, (v) => { W.modality = v; }, "col"));
  } else if (st === 2) {
    wzQ(body, "지금 어느 단계에 있나요?", "진행 중인 단계를 고르세요. 1상을 마치고 2상 시작 전이면 '임상 2상'에 진행 0%입니다.", wzChips(E.PHASES.map((v) => ({ v, sub: WZ_STAGE[v] })), W.stage, (v) => { W.stage = v; }, "col"));
    wzQ(body, "그 단계는 얼마나 진행됐나요?", "남은 기간과 비용에만 반영되고 성공 확률은 바뀌지 않습니다.", wzChips([{ v: 0, label: "막 시작", sub: "0%" }, { v: 0.25, label: "초반", sub: "25%" }, { v: 0.5, label: "절반", sub: "50%" }, { v: 0.8, label: "거의 끝", sub: "80%" }], W.progress, (v) => { W.progress = v; }));
    wzQ(body, "임상에서 바이오마커로 환자를 골라 시험하나요?", "선별 임상은 2상과 3상 성공 확률이 높게 나타납니다(BIO 2011–2020). 대상 환자 수를 줄이는 바이오마커는 4번 화면에서 묻습니다.", wzChips([{ v: "예" }, { v: "아니오" }], W.bioSel, (v) => { W.bioSel = v; }));
    const p3q = wzP3Ref(W.ta);
    if (W.stage && E.PHASES.indexOf(W.stage) <= 3 && p3q) {
      const onc = String(W.ta).startsWith("항암"), usd = (v) => "$" + v.toLocaleString("en-US"), cur = W.p3 ? W.p3.design : "모름", box = document.createElement("div");
      box.append(wzChips([{ v: "단일군", sub: "대조군 없음" }, { v: "위약대조", sub: "위약 또는 표준치료+위약" }, { v: "활성대조", sub: "표준치료 대비" }, { v: "모름", sub: "치료영역 평균 비용" }], cur, (v) => {
        if (v === "모름") W.p3 = null; else W.p3 = Object.assign({ n: null, trials: onc ? 1 : 2 }, W.p3 || {}, { design: v }); // 비항암은 확증 시험 2건이 통상적
        wzP3Set(W);
      }, "col"));
      if (W.p3) {
        const g = document.createElement("div"); g.className = "wz-grid"; g.style.marginTop = "8px";
        const set = () => wzP3Set(W);
        const l1 = document.createElement("label"); l1.textContent = "계획 환자 수(시험 1건당)"; g.append(l1, wzNum(W.p3.n, { int: true, unit: "명", min: 1, ph: "필수, 예: " + (onc ? 550 : p3q.n), aria: "3상 환자 수" }, (v) => { W.p3.n = v; set(); }));
        const l2 = document.createElement("label"); l2.textContent = "3상 시험 수"; g.append(l2, wzNum(W.p3.trials, { int: true, unit: "건", min: 1, max: 5, aria: "3상 시험 수" }, (v) => { W.p3.trials = v || 1; set(); }));
        box.append(g);
      }
      wzQ(body, "3상은 어떤 설계로 할 계획인가요?", `기본 3상 비용 $${Math.round(p3q.base * 1.3)}M은 ${p3q.ko} 평균(시험 1건 약 ${p3q.n.toLocaleString("en-US")}명, 허가까지 평균 ${p3q.t}건)입니다. ` + (onc ? "무작위 확증 시험에는 낮을 수 있습니다. " : "비항암 질환은 확증 시험 2건이 통상적이라 기본을 2건으로 두었습니다. ") + "환자 수와 시험 수를 알면 다시 계산합니다.", box,
        W.p3 && W.p3.n > 0 ? `3상 비용 = 환자당 ${usd(p3q.pp)}(ASPE ${p3q.ko} 3상, 2018년 달러) × ${W.p3.n}명 × ${W.p3.trials || 1}건 × 물가 보정 1.3 = $${W.costOv[3]}M` + (p3q.k === "Hematology" ? ". 원문이 표본이 작아 대표성이 낮다고 밝힌 값입니다." : "") : W.p3 ? "환자 수를 넣으면 비용을 계산합니다." : "모름이면 치료영역 평균 비용(모델 파라미터, 시험 설계 미반영)을 씁니다.");
    }
  } else if (st === 3) {
    const cust = isCustomInd(W.indication), c = W.custom;
    // 엔진의 환자 깔때기 순서: 환자 풀 × 대상 세팅(적격성) × 바이오마커 × 치료 차수 × 치료율
    if (cust) {
      wzQ(body, "환자 수 기준", "", null, `1번 화면에서 넣은 ${c.basis === "유병" ? "유병 환자" : "연간 신규 환자"} 수(미국 ${fmt.int(c.pool.US)}명)를 씁니다.`);
      const g = document.createElement("div");
      g.append(wzChips([0.1, 0.2, 0.3, 0.5, 1].map((v) => ({ v, label: Math.round(v * 100) + "%" })), c.elig, (v) => { c.elig = v; }));
      const n2 = wzNum(c.elig, { pct: true, unit: "% 직접 입력", min: 0, max: 1, ph: "필수", aria: "대상 비율" }, (v) => { c.elig = v; wzRender(); }); n2.style.marginTop = "8px"; g.append(n2);
      const q = wzQ(body, "그 환자 중 이 약을 쓸 수 있는 환자 비율은?", "병기, 중증도, 진단 확인, 금기를 반영한 비율입니다. 예: 제2형 당뇨병 중 인슐린 치료가 필요한 환자만 대상이면 그 비율.", g,
        has(c.elig) ? "" : "필수 항목입니다. 전체 환자가 대상이면 100%를 고르세요.");
      q.classList.toggle("warn", !has(c.elig));
    } else {
      const bs = wzBasis(W), noInc = ep && ep[1] === "비항암";
      if (noInc) { WZ.poolAsked = true; wzQ(body, "환자 수 기준", "", null, `지금 병을 앓는 전체 환자(유병 환자) 수로 계산합니다. 미국 ${fmt.int(ep[6])}명, 유럽 5개국 ${fmt.int(ep[7])}명, 한국 ${fmt.int(ep[8])}명`); }
      else wzQ(body, "환자 수를 어떤 기준으로 셀까요?", "연간 신규 환자는 그해 진단받은 환자, 유병 환자는 지금 병을 앓는 전체 환자입니다. 만성 질환은 유병, 급성이나 수술 후 보조요법은 신규가 맞습니다.",
        wzChips([{ v: "연간 발생", label: "연간 신규 환자", sub: ep && ep[2] !== "유병" ? "이 적응증 기본값" : "" }, { v: "5년 유병/유병", label: "유병 환자", sub: ep && ep[2] === "유병" ? "이 적응증 기본값" : "암은 5년 유병" }], WZ.poolAsked || !WZ.fresh ? bs : null, (v) => { W.poolBasis = v; WZ.poolAsked = true; }, "col"),
        bs === "5년 유병/유병" && ep && !wzNon(ep) ? "암을 유병 기준으로 세면 세팅과 치료기간 정의가 맞지 않아 과대평가될 수 있습니다." : "");
      if (wzPrevNonOnc(W)) {
        const g = document.createElement("div");
        const el = WZ_ELIG[W.indication] || { list: [] }, cur = W.reg.US.setting, pk = wzEligPick(W.indication, wzSetNow(W));
        g.append(wzChips(el.list.map((o, i) => ({ v: i, label: `${o.t} ${wzPctR(wzEligVals(o))}`, sub: o.sub, rec: o.rec })), pk ? el.list.indexOf(pk) : null, (i) => { const a = wzEligVals(el.list[i]); wzSetElig(W, () => E.REGIONS.forEach((rg, k) => { W.reg[rg].setting = a[k]; })); }, "col"));
        const n2 = wzNum(W.reg.US.setting, { pct: true, unit: "% 직접 입력", min: 0, max: 1, ph: "필수", aria: "적격성 비율" }, (v) => { wzSetElig(W, () => { for (const rg of E.REGIONS) W.reg[rg].setting = v; }); }); n2.style.marginTop = "8px"; g.append(n2);
        const q = wzQ(body, "유병 환자 중 이 약을 쓸 수 있는 환자 비율은?", "이 약이 겨냥하는 환자군을 고르세요. 잘 모르면 '추천'을 고르면 됩니다. 병기, 아형, 동반 증상만 반영하고, 바이오마커 양성률과 진단율, 치료율은 따로 곱하므로 넣지 마세요.", g,
          !has(cur) ? "필수 항목입니다. 비우면 유병 환자 전체를 대상으로 계산해 크게 과대평가됩니다." : !pk ? "직접 입력한 비율입니다. 근거 자료를 따로 남겨 두세요." : pk.src ? "근거: " + pk.src : "유병 환자 전체를 대상으로 계산합니다.");
        if (el.note) { const p = document.createElement("p"); p.className = "wz-help"; p.style.margin = "8px 0 0"; p.textContent = el.note; q.append(p); }
        q.classList.toggle("warn", !has(W.reg.US.setting));
      } else {
        // 표준 세팅 = 내장 역학표 값(지역별 비율 표시). 혈액암은 좁은 환자군 카드를 더함
        const el = (WZ_ELIG[W.indication] || { list: [] }).list, pk = wzEligPick(W.indication, wzSetNow(W)), heme = !!(ep && ep[1] === "혈액암");
        const opts = [{ v: "표 정의 세팅", label: `표준 세팅${ep ? " " + wzPctR([ep[10], ep[11], ep[12]]) : ""}`, sub: ep && ep[9] ? ep[9] + (heme ? " 환자 모두" : " 환자") + (has(ep[24]) ? ". 수술 후 재발 환자는 따로 더함" : "") : "적응증 자료의 정의", rec: true }]
          .concat(el.map((o, i) => ({ v: "e" + i, label: `${o.t} ${wzPctR(wzEligVals(o))}`, sub: o.sub })))
          .concat(heme && W.setting !== "전체 환자" ? [] : [{ v: "전체 환자", label: "전체 환자 100%", sub: "병기 구분 없이 모두" }]);
        wzQ(body, "어떤 환자 집단을 대상으로 하나요?", "잘 모르면 '추천'을 고르세요. 바이오마커 양성률, 치료 차수, 치료율은 따로 곱합니다.", wzChips(opts, pk && el.length ? "e" + el.indexOf(pk) : W.setting, (v) => {
          if (el.length) wzEligClear(W);
          if (v[0] !== "e") { W.setting = v; return; }
          W.setting = "표 정의 세팅"; const a = wzEligVals(el[+v.slice(1)]); E.REGIONS.forEach((rg, k) => { W.reg[rg].setting = a[k]; });
        }, "col"), pk && el.length ? "근거: " + pk.src : "");
      }
    }
    const bl = biomAllowed(W.indication);
    { const own = W.bioName != null, bx = document.createElement("div"), CU = "__own", setBio = (v) => { for (const g of E.REGIONS) W.reg[g].bio = v; };
      bx.append(wzChips(bl.map((v) => ({ v, label: v === "없음" ? "없음(전체 환자)" : v })).concat([{ v: CU, label: "목록에 없는 바이오마커", sub: "양성률 직접 입력" }]), own ? CU : W.biomarker, (v) => {
        if (v === CU) { W.biomarker = "없음"; W.bioName = W.bioName || ""; W.bioSel = "예"; } else { W.bioName = null; W.biomarker = v; if (v !== "없음") W.bioSel = "예"; }
        setBio(null); }, "wrap"));
      if (own) { const g = document.createElement("div"); g.className = "wz-grid"; g.style.marginTop = "8px"; const l1 = document.createElement("label"), l2 = document.createElement("label"); l1.textContent = "이름"; l2.textContent = "양성률(필수)";
        g.append(l1, wzText(W.bioName, "예: MET 증폭", "바이오마커 이름", (v) => { W.bioName = v; }), l2, wzNum(W.reg.US.bio, { pct: true, unit: "%, 세 지역 공통", min: 0, max: 1, ph: "필수", aria: "바이오마커 양성률" }, setBio)); bx.append(g); }
      const q = wzQ(body, "특정 바이오마커가 있는 환자만 대상인가요?", "예: HER2 양성, EGFR 변이. 대상 환자 수에 양성률이 곱해집니다." + (cust ? " 위의 대상 비율에 이미 반영했다면 '없음'을 두세요." : ""), bx,
        own ? (has(W.reg.US.bio) ? "직접 입력한 양성률입니다. 근거 문헌을 따로 남겨 두세요. 지역마다 다르면 입력 화면의 지역 표에서 고치세요." : "필수 항목입니다. 비우면 전체 환자를 대상으로 계산됩니다.") : "");
      q.classList.toggle("warn", own && !has(W.reg.US.bio)); }
    const neuro = wzNon(ep), noLine = neuro || (cust && !String(c.ta).startsWith("항암"));
    wzQ(body, "몇 번째 치료로 쓰나요?", noLine ? "차수에 따라 환자를 나누지 않는 질환이면 '해당 없음'을 고르세요. 다른 차수를 고르면 대상 환자가 한 번 더 줄어듭니다."
      : "임상시험 선정기준의 이전 치료 횟수에 맞추세요. 이전 치료가 없는 환자면 1차, 1회면 2차, 2회 이상이면 3차 이상입니다. 뒤 차수일수록 그 단계까지 오는 환자가 줄어듭니다.",
      wzChips(D.lists["치료 차수"].map((v) => ({ v, sub: ep && !noLine ? wzLineSub(ep, v) : WZ_LINE[v], rec: neuro && v === "해당 없음" })), W.line, (v) => { W.line = v; WZ.lineSet = true; }, "col"),
      cust && W.line !== "해당 없음" && W.line !== "1차" ? "목록에 없는 질환은 차수 전환율 자료가 없어 모델 기본 전환율을 씁니다." : "");
    if (cust) {
      wzQ(body, "대상 환자 중 실제로 약물 치료를 받는 비율은?", "진단받고도 치료를 받지 않는 환자를 빼는 비율입니다. 목록 질환은 문헌값(항암 70%대, 신경퇴행 80% 안팎, 비항암 10~100%)을 씁니다.",
        wzChips([0.5, 0.7, 0.8, 1].map((v) => ({ v, label: Math.round(v * 100) + "%" })), c.treat, (v) => { c.treat = v; }), has(c.treat) ? "" : "필수 항목입니다.");
    }
    const ask = cust ? [] : wzTreatAsk(W);
    if (ask.length) {
      const ko = { US: "미국", EU: "유럽 5개국", KR: "한국" }, box = document.createElement("div"); box.className = "wz-grid wz-add";
      for (const x of ask) { const l = document.createElement("label"); l.textContent = ko[x.g]; box.append(l, wzNum(W.reg[x.g].treat, { pct: true, unit: "%", min: 0, max: 1, ph: x.kind === "wide" ? "필수" : "비우면 0", aria: ko[x.g] + " 치료율" }, (v) => { W.reg[x.g].treat = v; })); }
      const miss = ask.filter((x) => !has(W.reg[x.g].treat)), none = miss.filter((x) => x.kind === "none").map((x) => ko[x.g]), wide = miss.some((x) => x.kind === "wide");
      const q = wzQ(body, "대상 환자 중 실제로 약물 치료를 받는 비율은?", WZ_TREF[W.indication] || "이 지역은 치료율 자료를 찾지 못했습니다.", box,
        [none.length ? `비워 두면 ${none.join(", ")} 매출은 0으로 계산합니다.` : "", wide ? "필수 항목입니다. 비우면 환자 모두가 치료받는 것으로 계산됩니다." : ""].filter(Boolean).join(" ") || "직접 입력한 비율입니다. 근거 자료를 따로 남겨 두세요.");
      q.classList.toggle("warn", miss.length > 0);
    }
    wzAddInd(body, W);
  } else if (st === 4) {
    // 넓은 것부터: 계열 비중 → 계열 안 경쟁 수 → 진입 순서 → 차별화
    const prev = wzPrev(W), cs = document.createElement("div"), cl = (prev && WZ_CLASS[W.indication]) || { list: [] }, now = wzClsNow(W);
    const cp = cl.list.length ? wzClassPick(W.indication, E.REGIONS.map((g) => W.reg[g].cls)) : null, setAll = (v) => { W.classShare = v; for (const g of E.REGIONS) W.reg[g].cls = null; };
    if (cl.list.length) cs.append(wzChips(cl.list.map((o, i) => ({ v: i, label: `${o.t} ${wzClsR(o.r)}`, sub: o.sub, rec: o.rec })), cp ? cl.list.indexOf(cp) : null, (i) => wzSetClass(W, cl.list[i].r), "col"));
    else cs.append(wzChips([0.1, 0.2, 0.3, 0.5].map((v) => ({ v, label: Math.round(v * 100) + "%" })).concat(prev ? [] : [{ v: null, label: "모름(100%)" }]), W.classShare, setAll));
    if (cp && cp.r.some((x) => !has(x))) { // 자료가 없는 지역만 따로 입력
      const ko = { US: "미국", EU: "유럽 5개국", KR: "한국" }, box = document.createElement("div"); box.className = "wz-grid wz-add"; box.style.marginTop = "12px";
      E.REGIONS.forEach((g, k) => { if (has(cp.r[k])) return; const l = document.createElement("label"); l.textContent = ko[g] + "(자료 없음)";
        box.append(l, wzNum(W.reg[g].cls || null, { pct: true, unit: "%", min: 0, max: 1, ph: "비우면 0", aria: ko[g] + " 계열 점유율" }, (v) => { W.reg[g].cls = v || 0; if (g === "US") W.classShare = v || 0; })); });
      cs.append(box);
    }
    { const cn = wzNum(cp ? null : W.classShare, { pct: true, unit: "% 직접 입력" + (cl.list.length ? "(세 지역 공통)" : ""), min: 0, max: 1, ph: cp ? "" : prev ? "필수" : "모르면 비움", aria: "계열 점유율" }, (v) => { if (v != null || !cp) setAll(v); }); cn.style.marginTop = "8px"; cs.append(cn); }
    const zero = cp ? E.REGIONS.filter((g, k) => !now[k]).map((g) => ({ US: "미국", EU: "유럽", KR: "한국" }[g])) : [];
    const q = wzQ(body, "대상 환자 중 이 계열(같은 표적, 기전) 약을 쓰는 비율은?", cl.list.length ? "이 약과 같은 표적이나 기전의 약을 고르세요. 4번 화면의 대상 비율과 치료율을 곱하고 남은 환자 중 비율입니다. 처음 나오는 기전이라 목록에 없으면 " + (cl.list.some((o) => o.rec) ? "가장 가까운 계열을 고르거나, 모르면 '추천' 카드를 고르고 나중에 바꾸세요." : "직접 넣어 주세요.")
      : prev ? "유병 환자 전체가 풀이라 이 비율이 없으면 매출이 수십억 달러로 과대 계산됩니다. 같은 기전 계열 약이 실제로 쓰일 환자 비중을 넣으세요." : "예: 2차 치료 환자의 40%가 이 기전 계열 약을 씀. 다른 기전 약과의 경쟁은 이 비율에 반영됩니다.", cs,
      cp ? "근거: " + cp.src + (zero.length ? `. 자료를 찾지 못한 지역(${zero.join(", ")})은 비워 두면 매출을 0으로 계산합니다.` : "")
        : has(W.classShare) ? (prev ? "직접 입력한 비율입니다. 근거 자료를 따로 남겨 두세요." : "") : cl.list.length ? "필수 항목입니다. 위에서 계열을 고르거나 비율을 직접 넣으세요." : prev ? "필수 항목입니다. 같은 기전 약의 처방 비중 자료(시장조사, 청구 자료 등)를 근거로 넣으세요." : "비워 두면 100%로 계산해 매출이 크게 나올 수 있습니다.");
    q.classList.toggle("warn", !has(W.classShare));
    { const er = ((WZ_ELIG[W.indication] || { list: [] }).list.find((o) => o.rec)), ep4 = prev && wzEligPick(W.indication, wzSetNow(W)), add = (t) => { const p = document.createElement("p"); p.className = "wz-help"; p.style.margin = "8px 0 0"; p.textContent = t; q.append(p); };
      if (cl.list.length && er && ep4 !== er) add(`이 값들은 4번 화면에서 '${er.t}'를 골랐을 때 기준입니다. 지금은 다른 환자군이라 비율이 맞지 않을 수 있습니다.`);
      if (cl.note) add(cl.note); }
    const k = document.createElement("button"); k.type = "button"; k.className = "btn small"; const cr = cp && wzCompRec(W.indication, cp);
    k.textContent = cr ? `추천값으로 두기: ${cr.n}개 중 ${cr.ord}번째, 동등` : "모르겠음: 3개 중 2번째, 동등으로 두기";
    k.onclick = () => { W.entryOrder = cr ? cr.ord : 2; W.nComp = cr ? cr.n : 3; W.diff = "동등"; wzRender(); };
    wzQ(body, "계열 안에서의 경쟁", "아래 세 질문으로 같은 계열 약들 사이의 몫을 정합니다. 모르면 이 버튼을 누르고 넘어가세요.", k, cr ? "" : "3개 중 2번째는 조사값이 아니라 임시로 두는 값입니다." + (cl.list.length ? " 위에서 계열 카드를 고르면 조사한 경쟁 제품 수를 추천합니다." : ""));
    wzQ(body, "피크 시점에 그 계열 안에서 몇 개가 경쟁하나요?", "자사 제품을 포함한, 같은 표적이나 기전의 제품 수입니다.", wzChips([1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ v, label: v + (v === 8 ? "개 이상" : "개"), rec: !!cr && cr.n === v })), W.nComp, (v) => { W.nComp = v; if (W.entryOrder > v) W.entryOrder = v; }),
      cr ? `근거: ${cr.why()} 자사 약이 이 명단에 있으면 그만큼 줄이세요.` : "");
    wzQ(body, "그 계열에서 몇 번째로 나오나요?", "늦게 나올수록 점유율이 낮아집니다(후발주자 점유율 ≈ 1/√순서, 출처 5).", wzChips([1, 2, 3, 4, 5, 6].map((v) => ({ v, label: v + "번째", rec: !!cr && cr.ord === v })), W.entryOrder, (v) => { W.entryOrder = v; if (W.nComp < v) W.nComp = v; }),
      cr ? "허가된 약과 먼저 나올 약(허가 신청과 3상의 기대 개수) 다음 순서를 추천합니다(최대 6번째). 자사 약이 이미 3상이면 더 앞 순서를 고르세요." : "");
    wzQ(body, "같은 계열 약과 비교하면 어떤가요?", "점유율에 곱하는 계수입니다: 열위 0.7, 동등 1.0, 우위 1.3(모델 가정치).", wzChips([{ v: "열위", sub: "효과나 편의성이 떨어짐" }, { v: "동등", sub: "비슷함" }, { v: "우위", sub: "분명히 나음" }], W.diff, (v) => { W.diff = v; }));
  } else if (st === 5) {
    const need = wzNeedPrice(W), med = D.seg.find((x) => x[0] === "항암")[10];
    wzQ(body, "가격의 기준이 되는 비슷한 약은 무엇인가요?", "같은 질환, 같은 차수에 쓰이는 약을 고르면 그 약의 정가를 아래에 넣기 쉽습니다. 엑셀 입력 시트와 공시 핵심 가정 표에 근거로 남습니다.", wzText(W.comparator, "예: 엔허투(trastuzumab deruxtecan) 미국 정가", "비교 약물", (v) => { W.comparator = v; }));
    const gt = W.modality === "유전자치료" || W.modality === "CAR-T", once1 = W.dosing === E.DOSING[2];
    { const q = wzQ(body, "약을 어떻게 투여하나요?", "한 번 치료로 끝나는 약을 계속 투여로 계산하면 같은 환자의 약값을 해마다 다시 세게 됩니다.",
      wzChips([{ v: E.DOSING[0], sub: "병이 이어지는 동안 계속 씀", rec: !gt }, { v: E.DOSING[1], sub: "정해진 기간만 치료하고 끝냄" }, { v: E.DOSING[2], sub: "평생 한 번. 유전자치료, CAR-T 등", rec: gt }], W.dosing, (v) => { if (v !== W.dosing) for (const g of E.REGIONS) W.reg[g].dur = null; W.dosing = v; if (v === E.DOSING[2]) for (const g of E.REGIONS) W.reg[g].dur = 1; }, "col"),
      !W.dosing ? "필수 항목입니다." : wzSplit(W) ? "이미 진단된 환자는 한 번만 매출로 세고, 그 뒤에는 해마다 새로 생기는 환자만 셉니다." : "");
      q.classList.toggle("warn", !W.dosing); }
    if (wzSplit(W) && ep) {
      const ko = { US: "미국", EU: "유럽 5개국", KR: "한국" }, box = document.createElement("div"); box.className = "wz-grid wz-add";
      E.REGIONS.forEach((g, k) => { const b0 = ep[3 + k], l = document.createElement("label"); l.textContent = ko[g] + (has(b0) ? "" : "(자료 없음)"); box.append(l, wzNum(W.reg[g].inc, { int: true, unit: "명/년", min: 0, ph: has(b0) ? "내장값 " + fmt.int(b0) : "비우면 0", aria: ko[g] + " 연간 신규 환자 수" }, (v) => { W.reg[g].inc = v; })); });
      const miss = E.REGIONS.filter((g, k) => !has(ep[3 + k]) && !has(W.reg[g].inc)).map((g) => ko[g]);
      const q = wzQ(body, "해마다 새로 생기는 환자는 몇 명인가요?", "4번 화면의 환자 수(유병)와 같은 정의로 한 해 신규 환자를 넣으세요. 대상 비율과 치료율은 그대로 곱합니다.", box, miss.length ? `비워 두면 ${miss.join(", ")}은 이미 진단된 환자의 매출만 계산합니다.` : "");
      q.classList.toggle("warn", miss.length > 0);
    }
    wzQ(body, once1 ? "그 약의 미국 1회 치료비는 얼마인가요?" : "그 약의 미국 1년 약값은 얼마인가요?", once1 ? "환자 한 명을 치료하는 데 드는 약값 전체입니다. 비교 약물의 미국 정가를 넣으세요. EU와 한국은 지역 가격비로 자동 계산합니다." : need ? "비항암 질환은 약가 벤치마크가 없어 반드시 넣어야 합니다. 비교 약물의 미국 정가(연간)를 넣으세요." : "비교 약물의 미국 연간 정가를 넣으세요. EU와 한국 약가는 지역 가격비로 자동 계산합니다.",
      wzNum(W.reg.US.price, { int: true, unit: once1 ? "USD/1회" : "USD/년", min: 0, ph: need || once1 ? "필수" : "모르면 비움", aria: once1 ? "미국 1회 치료비" : "미국 연간 약가" }, (v) => { W.reg.US.price = v; }),
      need || once1 ? "" : `비워 두면 미국 항암 신약 출시가 중앙값 $${Math.round(med).toLocaleString("en-US")}을 씁니다(ICER 2025 보고서, 2024년 출시 16개 품목의 한 해 정가. 2022년 $357,623, 2023년 $346,980). 해마다 차이가 크므로 비교 약물 정가를 넣는 것을 권합니다.`);
    if (W.dosing && !once1) { const dq = wzDurQ(W), q = wzQ(body, dq.title, dq.help, wzDurCtl(W, dq.set), !has(dq.cur) ? "필수 항목입니다." : dq.over ? "1년 이하로 넣어 주세요. 유병 환자 기준에서 1년을 넘기면 같은 환자를 두 번 셉니다." : `지금 값 ${trim(Number(dq.cur).toFixed(2))}년.`); q.classList.toggle("warn", !has(dq.cur) || dq.over); }
  } else if (st === 6) {
    wzQ(body, "물질특허는 언제 만료되나요?", "독점 종료(LOE) 연도는 특허 연장과 자료보호 기간을 법정 규칙(미국, EU, 한국)으로 계산해 자동으로 정합니다.",
      wzNum(W.patentExpiry, { int: false, unit: "년", min: 2000, max: 2100, ph: "예: 2041", aria: "물질특허 만료연도" }, (v) => { W.patentExpiry = v == null ? null : Math.round(v); }),
      r && has(W.patentExpiry) ? `계산된 독점 종료: 미국 ${fmt.yr(r.reg.US.loe)}, EU ${fmt.yr(r.reg.EU.loe)}, 한국 ${fmt.yr(r.reg.KR.loe)}` : "");
    wzQ(body, "희귀의약품 지정을 받았거나 받을 예정인가요?", "지정되면 희귀의약품 독점 기간(미국 7년, EU 10년 등)이 독점 종료 계산에 들어갑니다.", wzChips([{ v: "예" }, { v: "아니오" }], W.orphan, (v) => { W.orphan = v; }));
    wzQ(body, "허가 위험을 한두 문장으로 적어 주세요(선택)", "증권신고서 공모가 핵심 가정의 '허가 위험' 칸에 들어갑니다. 예: 단일군 2상 결과로 가속승인 신청 예정, 확증 3상 실패 시 허가 철회 가능.", wzText(W.regRisk, "예: 가속승인 후 확증시험 요구", "허가 위험", (v) => { W.regRisk = v; }, true));
  } else if (st === 7) {
    const dflt = E.defaults(D), k = document.createElement("button"); k.type = "button"; k.className = "btn small"; k.textContent = "모두 기본값으로 두고 다음으로";
    k.onclick = () => { for (const f of ["discBasis", "tax", "cogs", "sga", "launchCost", "nolOn"]) W[f] = dflt[f]; wzGo(WZ.step + 1); }; body.append(k);
    const dr = D.disc.find((x) => x[0] === W.discBasis) || D.disc[0], [use, warn] = dgSplit(dr[3]);
    wzQ(body, "할인율 기준", "PoS로 임상 위험을 이미 반영하므로 VC식 고할인율은 쓰지 않습니다.", wzSelect(D.lists["할인율 기준"], W.discBasis, (v) => { W.discBasis = v; }), use + (warn ? " 주의: " + warn : ""));
    const g = document.createElement("div"); g.className = "wz-grid";
    const row = (label, cur, opt, pick) => { const l = document.createElement("label"); l.textContent = label; g.append(l, wzNum(cur, opt, pick)); };
    row("법인세율(지방세 포함)", W.tax, { pct: true, unit: "%", min: 0, max: 0.6 }, (v) => { W.tax = v ?? dflt.tax; });
    row("매출원가율", W.cogs, { pct: true, unit: "%", min: 0, max: 1 }, (v) => { W.cogs = v ?? dflt.cogs; });
    row("판관비율", W.sga, { pct: true, unit: "%", min: 0, max: 1 }, (v) => { W.sga = v ?? dflt.sga; });
    row("출시 전 상업화 비용", W.launchCost, { unit: "$M", min: 0 }, (v) => { W.launchCost = v ?? dflt.launchCost; });
    wzQ(body, "나머지 재무 가정", "업계 일반값입니다. 모르면 그대로 두고 다음을 누르세요.", g);
    wzQ(body, "개발비를 이후 이익과 상계(이월결손금)할까요?", "성공 경로에서 개발비와 출시비를 결손금으로 쌓아 세금을 줄입니다.", wzChips([{ v: "예" }, { v: "아니오" }], W.nolOn, (v) => { W.nolOn = v; }));
    wzQ(body, "기술이전 조건도 이어서 입력할까요?", "'예'를 고르면 체결 단계, 도입사 유형, 원개발자 배분을 묻고 유사 거래 기반 계약 조건과 배분율까지 계산합니다. 나중에 위쪽의 자산 가치, 기술이전 전환으로도 볼 수 있습니다.", wzChips([{ v: "asset", label: "아니오", sub: "자산 가치까지" }, { v: "lo", label: "예", sub: "기술이전 조건까지" }], W.mode, (v) => { W.mode = v; }));
  } else if (wzLo(W) && st === 8) {
    // 거래 맥락(언제, 누구와) → 배분(원개발자) → 판단 값(유사 거래 수준)
    const s0 = E.PHASES.indexOf(W.stage), lo = W.lo;
    const opts = E.PHASES.map((v, i) => ({ v, i })).filter((x) => x.i >= s0);
    if (!lo.targetStage || E.PHASES.indexOf(lo.targetStage) < s0) lo.targetStage = E.PHASES[Math.min(4, s0 + 1)];
    wzQ(body, "어느 단계에서 기술이전할 계획인가요?", "지금 단계 또는 그 뒤 단계만 고를 수 있습니다. 늦게 넘길수록 조건은 커지지만 도달 확률과 시간가치가 줄어듭니다.", wzChips(opts.map((x) => ({ v: x.v, sub: x.i === s0 ? "지금 단계" : WZ_STAGE[x.v] })), lo.targetStage, (v) => { lo.targetStage = v; if (v === E.PHASES[4]) lo.type = "단계 진행 중"; }, "col"));
    const last = lo.targetStage === E.PHASES[4];
    wzQ(body, "그 단계의 언제 계약하나요?", "결과 확인 후는 그 단계 성공 확률까지 반영합니다. 허가심사는 진행 중만 고를 수 있습니다.", wzChips([{ v: "단계 진행 중", sub: "단계 도중 계약" }].concat(last ? [] : [{ v: "단계 결과 확인 후", sub: "단계 종료 후 계약" }]), lo.type, (v) => { lo.type = v; }));
    if (lo.type === "단계 진행 중") wzQ(body, "단계 안에서 어느 지점인가요?", "", wzChips([{ v: 0, label: "진입 직후", sub: "0%" }, { v: 0.25, label: "초반", sub: "25%" }, { v: 0.5, label: "중간", sub: "50%" }, { v: 0.8, label: "종료 직전", sub: "80%" }], lo.alpha, (v) => { lo.alpha = v; }), lo.targetStage === W.stage && lo.alpha < W.progress ? "현재 진행률보다 앞이라 현재 진행률로 계산합니다." : "");
    if (typeof LO !== "undefined") { const au = LO.tgtOfBio(W.biomarker);
      wzQ(body, "약의 표적은 무엇인가요?(선택)", "같은 표적 거래를 찾아 참고값으로 함께 보여 줍니다. 추정값의 표본은 바뀌지 않습니다. 이중항체는 'PD-1 x VEGF'처럼 넣으세요.", wzText(lo.mech, au ? "비우면 바이오마커에서 추정: " + au : "예: CLDN18.2, PD-1 x VEGF", "표적", (v) => { lo.mech = v; })); }
    if (typeof LO_LISTS !== "undefined") wzQ(body, "예상 도입사는 어떤 유형인가요?", "백테스트에서 유사 거래 예측 오차를 가장 많이 줄인 조건입니다. 모르면 '적용 안 함'을 두세요. 표본이 부족하면 필터를 푼 결과를 함께 보여 줍니다.", wzChips(LO_LISTS.leType.map((v) => ({ v })), lo.leType || "적용 안 함", (v) => { lo.leType = v; }));
    // 증권신고서 21건 중 6건이 원개발자, 공동개발사 배분을 반영(카나프 10~50%, 아이엠 9.22%, 아델 오스코텍 47% 등). 빠뜨리면 매출이 과대해 필수 질문으로 둠
    if (WZ.acadAns === undefined) WZ.acadAns = WZ.fresh ? null : (lo.academic > 0 ? "있음" : "없음");
    const ac = document.createElement("div");
    ac.append(wzChips([{ v: "없음", sub: "0%로 계산" }, { v: "있음", sub: "비율 입력" }], WZ.acadAns, (v) => { WZ.acadAns = v; if (v === "없음") lo.academic = 0; }));
    if (WZ.acadAns === "있음") { const n = wzNum(lo.academic || null, { pct: true, unit: "%", min: 0, max: 1, ph: "필수", aria: "원개발자 등 배분 비율" }, (v) => { lo.academic = v || 0; wzRender(); }); n.style.marginTop = "8px"; ac.append(n); }
    wzQ(body, "원개발자(대학, 연구소)나 공동개발사에게 나눠 줄 몫이 있나요?", "필수 질문입니다. 기술료 수입 중 원개발자, 공동개발사, 재실시권 배분 몫으로, 증권신고서 21건 중 6건이 반영했습니다(예: 원개발사 47%, 대학 10%). 세후 수취액과 손익에 반영됩니다.", ac,
      WZ.acadAns == null ? "필수 항목입니다. 계약서나 공동개발 약정을 확인해 고르세요." : "");
    wzQ(body, "유사 거래의 어느 수준으로 볼까요?", "딜북에서 같은 단계, 모달리티 거래의 선급금과 총액 분포 중 고릅니다. 결과 화면의 보수, 낙관 시나리오가 1사분위와 3사분위를 따로 보여 주므로 보통은 중앙값을 둡니다. 증권신고서는 대부분 유사 거래 평균을 인용하지만 평균은 고액 거래에 끌려 올라갑니다.", wzChips([{ v: "중앙값", sub: "기본" }, { v: "1사분위", sub: "보수적" }, { v: "3사분위", sub: "낙관적" }, { v: "평균", sub: "신고서 관행" }], lo.level, (v) => { lo.level = v; }));
  } else {
    if (r && wzLo(W)) {
      const L = r.lo;
      if (!L) { body.innerHTML = `<p>${esc(r.loErr || "계산할 수 없습니다.")}</p>`; }
      else {
        const t = L.market.terms, v = L.value, pc = (x) => (x == null || !isFinite(x) ? "–" : fmt.pct(x, 0));
        const AD = L.add, JD = L.judge && L.judge.text ? L.judge.text : L.verdict.text;
        body.innerHTML = `<div class="wz-res"><div class="k">라이선서 배분율 (세전, 시장 사례 조건${AD ? ", 추가 적응증 포함" : ""})</div><div class="v">${pc(AD ? AD.theta : L.theta)}</div><div class="s">${AD ? `주 적응증만 ${pc(L.theta)}. ` : ""}${esc(JD)}. 체결 ${esc(L.timing.label)}, 도달 확률 ${fmt.pct(L.timing.P)}, 오늘 기준 기대가치 ${L.DV0 == null ? "–" : "$" + fmt.usd(L.DV0) + "M"}</div></div>
          <div class="tbl-wrap"><table class="grid"><thead><tr><th></th><th>시장 사례(요구 앵커)</th><th>가치 기준(방어 하한)</th></tr></thead><tbody>
          <tr><td>선급금 ($M)</td><td>${fmt.usd(t.up)}</td><td>${v ? fmt.usd(v.terms.up) : "–"}</td></tr>
          <tr><td>총액 ($M)</td><td>${fmt.usd(t.tot)}</td><td>${v ? fmt.usd(v.terms.tot) : "–"}</td></tr>
          <tr><td>로열티</td><td colspan="2">${t.tiers.map((x) => fmt.pct(x[0])).join(" / ")}</td></tr>
          <tr><td>배분율</td><td>${pc(L.theta)}</td><td>${pc(L.thetaTarget)}</td></tr></tbody></table></div>
          ${v ? "" : `<p class="wz-def">${L.vNonPos ? "체결 시점 자산 rNPV가 0 이하라 가치 기준 조건을 만들 수 없습니다." : "로열티만으로 목표 배분율을 넘어 가치 기준 조건을 만들 수 없습니다. 선급금과 마일스톤을 0으로 줄여도 배분율이 목표보다 높다는 뜻입니다."}</p>`}
          <p class="wz-def">자산 가치는 평가 기준일 세후 $${fmt.usd(r.rnpv)}M, 체결 시점 세전 $${fmt.usd(L.V)}M입니다. 유사 거래 ${L.comps.sample.length}건 기준이며, 가치 기준은 목표 배분율 ${pc(L.thetaTarget)}에 맞춘 조건입니다.</p>
          ${has(W.patentExpiry) ? "" : `<p class="wz-def">특허 만료연도를 넣지 않아 예시값 ${E.defaults(D).patentExpiry}년으로 계산했습니다.</p>`}
          <div class="wz-start"><button class="btn primary" type="button" id="wzX">제출용 엑셀 내보내기</button><button class="btn" type="button" id="wzD">세부 가정 보기</button></div>`;
        body.querySelector("#wzX").onclick = () => { wzApply(); exportXlsx(); };
        body.querySelector("#wzD").onclick = () => { wzApply(); closePopup(); setScr("pro"); setView("in"); };
      }
    } else if (!r) { body.innerHTML = `<p>${esc(wzBlock(0, W) || wzBlock(2, W) || "계산할 수 없습니다.")}</p>`; }
    else {
      const warns = r.warnings.filter((w) => w.startsWith("⚠"));
      r.__ind = W.indication;
      body.innerHTML = (r.multi ? `<div class="wz-res"><div class="k">rNPV 합산 (적응증 ${r.multi.n}개)</div><div class="v">$${fmt.usd(r.multi.total)}M</div><div class="s">${fmt.krw(r.multi.krw)}억 원, 할인율 ${fmt.pct(r.disc)}. 아래 표는 주 적응증만의 값</div></div>${wzMultiHtml(r)}<h3 class="wz-sub">주 적응증</h3>` : "")
        + `<div class="wz-res${r.multi ? " sub" : ""}"><div class="k">rNPV (세후, 위험조정)${r.multi ? ", 주 적응증" : ""}</div><div class="v">$${fmt.usd(r.rnpv)}M</div><div class="s">${fmt.krw(r.rnpvKRW)}억 원, 할인율 ${fmt.pct(r.disc)}, 누적 승인확률 ${fmt.pct(r.LOA)}, 미국 승인 ${fmt.yr(r.apprYear)}</div></div>
        <div class="tbl-wrap"><table class="grid"><thead><tr><th></th><th>미국</th><th>EU4+UK</th><th>한국</th></tr></thead><tbody>
        <tr><td>대상 환자 수</td>${E.REGIONS.map((g) => `<td>${fmt.int(r.reg[g].target)}</td>`).join("")}</tr>
        <tr><td>피크매출 ($M)</td>${E.REGIONS.map((g) => `<td>${fmt.usd(r.reg[g].peak)}</td>`).join("")}</tr>
        <tr><td>독점 종료</td>${E.REGIONS.map((g) => `<td>${fmt.yr(r.reg[g].loe)}</td>`).join("")}</tr></tbody></table></div>
        ${warns.length ? `<div class="wz-warn"><b>확인할 점</b>${warns.map((w) => `<div>${esc(w)}</div>`).join("")}</div>` : ""}
        ${has(W.patentExpiry) ? "" : `<p class="wz-def">특허 만료연도를 넣지 않아 예시값 ${E.defaults(D).patentExpiry}년으로 계산했습니다.</p>`}
        <div class="wz-start"><button class="btn primary" type="button" id="wzX">제출용 엑셀 내보내기</button><button class="btn" type="button" id="wzD">세부 가정 보기</button><button class="btn" type="button" id="wzL">기술이전 조건 이어서 입력</button></div>`;
      body.querySelector("#wzL").onclick = () => { W.mode = "lo"; WZ.step = 8; wzApply(); wzRender(); const b = $("#wzBody"); if (b) b.scrollTop = 0; };
      body.querySelector("#wzX").onclick = () => { wzApply(); exportXlsx(); };
      body.querySelector("#wzD").onclick = () => { wzApply(); closePopup(); setScr("pro"); setView("in"); };
    }
  }
  wzNav(r);
}
function wzNav(r) {
  if (!WZ) return; const W = WZ.W, st = WZ.step, n = wzSteps().length; if (r === undefined) r = wzCalc(W);
  const live = $("#wzLive"); if (!live) return;
  live.innerHTML = r ? (r.multi ? `<span>rNPV 합산 <b>$${fmt.usd(r.multi.total)}M</b></span>` : "") + `<span>${r.multi ? "주 적응증" : "rNPV"} <b>$${fmt.usd(r.rnpv)}M</b></span><span>피크매출 <b>$${fmt.usd(r.peakTotal)}M</b></span>` + (r.lo && st >= 8 ? `<span>배분율 <b>${r.lo.theta == null ? "–" : fmt.pct(r.lo.theta, 0)}</b></span>` : "") : `<span class="muted">적응증과 개발 단계를 고르면 계산됩니다</span>`;
  const why = wzBlock(st, W), nx = $("#wzNext");
  nx.textContent = st === n - 1 ? "마침" : "다음"; nx.disabled = !!why; $("#wzPrev").disabled = st === 0;
  $("#wzWhy").textContent = why;
}
