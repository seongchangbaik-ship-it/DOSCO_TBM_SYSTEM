import type { EvalPlantKey } from "@/lib/partnerEvalConfig";

export type SafetyScoreSectionKey = "A" | "B" | "C" | "D";
export type SafetyScoreMap = Record<string, number>;

export interface SafetyScoreSectionDef {
  key: SafetyScoreSectionKey;
  codeLabel: string;
  titleLines: string[];
  totalPoints: number;
}

export interface SafetyScoreOption {
  value: number;
  label: string;
  isRubric?: boolean;
}

export interface SafetyScoreItemDef {
  no: number;
  page: 1 | 2;
  section: SafetyScoreSectionKey;
  maxPoints: number;
  questionLines: string[];
  criteriaText: string;
  options: SafetyScoreOption[];
  relatedDocCodes: { code: string; shortLabel: string }[];
}

export interface EvalSafetyScoreRow {
  id: string;
  campaign_id: string;
  partner: string;
  plant: EvalPlantKey;
  eval_date: string | null;

  eval1_token: string;
  eval1_name: string;
  eval1_scores: SafetyScoreMap;
  eval1_total: number | null;
  eval1_signature: string;
  eval1_submitted_at: string | null;

  eval2_token: string;
  eval2_name: string;
  eval2_scores: SafetyScoreMap;
  eval2_total: number | null;
  eval2_signature: string;
  eval2_submitted_at: string | null;

  eval3_token: string;
  eval3_name: string;
  eval3_scores: SafetyScoreMap;
  eval3_total: number | null;
  eval3_signature: string;
  eval3_submitted_at: string | null;

  created_at: string;
  updated_at: string;
}

export const SAFETY_SCORE_SECTIONS: SafetyScoreSectionDef[] = [
  {
    key: "A",
    codeLabel: "A.",
    titleLines: ["안전보건", "관리체제"],
    totalPoints: 15,
  },
  {
    key: "B",
    codeLabel: "B.",
    titleLines: ["실행수준"],
    totalPoints: 40,
  },
  {
    key: "C",
    codeLabel: "C.",
    titleLines: ["운영관리"],
    totalPoints: 25,
  },
  {
    key: "D",
    codeLabel: "D.",
    titleLines: ["재해발생", "수준"],
    totalPoints: 20,
  },
];

function makeFivePointOptions(rubricValues: number[]): SafetyScoreOption[] {
  const set = new Set(rubricValues);
  return [5, 4, 3, 2, 1, 0].map((v) => ({
    value: v,
    label: `${v}점`,
    isRubric: set.has(v),
  }));
}

export const SAFETY_SCORE_ITEMS: SafetyScoreItemDef[] = [
  // ===== 1페이지 (1 ~ 11번) =====
  {
    no: 1,
    page: 1,
    section: "A",
    maxPoints: 5,
    questionLines: [
      "안전보건관리계획은 수립되고 이행되고 있는가?",
      "-기본방침, 안전활동, 교육계획 등 수립 및 시행",
    ],
    criteriaText: "*수립시행(5), 일부누락(3), 계획만(2), 형식적(1), 미실시(0)",
    options: makeFivePointOptions([5, 3, 2, 1, 0]),
    relatedDocCodes: [
      { code: "1.1", shortLabel: "가-1 경영방침" },
      { code: "1.2", shortLabel: "가-2 교육계획" },
    ],
  },
  {
    no: 2,
    page: 1,
    section: "A",
    maxPoints: 5,
    questionLines: [
      "안전관계자는 지정되어 있는가?",
      "안전보건총괄책임자 : 상시근로자 100명 이상(사업주 지정)",
      "안전보건관리담당자 : 상시근로자 20명 이상 50명 미만(근로자 지정)",
      "관리감독자 : 상시근로자 20명 미만",
      "-지정/변경여부, 담당직무교육, 누락 여부",
    ],
    criteriaText: "*모두 지정(5), 일부 누락(3), 미지정(0), 미해당(5)",
    options: makeFivePointOptions([5, 3, 0]),
    relatedDocCodes: [
      { code: "2.1", shortLabel: "가-3 관리선임" },
      { code: "2.2", shortLabel: "가-4 조직도" },
    ],
  },
  {
    no: 3,
    page: 1,
    section: "A",
    maxPoints: 5,
    questionLines: [
      "안전 및 보건대행기관에 정기적으로 관리받는가?",
      "-관리상태(이행여부) 등",
    ],
    criteriaText: "*효율적 관리(5), 형식적 관리(3), 미선임(0)",
    options: makeFivePointOptions([5, 3, 0]),
    relatedDocCodes: [{ code: "3.1", shortLabel: "가-5 기술지원보고서" }],
  },
  {
    no: 4,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: [
      "정기 안전보건교육은 매월 2시간 또는 분기별 6시간이상 실시 하는가?",
      "-대상 : 전문직 사원(협력업체 직원) (전원)",
    ],
    criteriaText: "*분기별 6시간 이상(전원)(5), 일부 인원 누락(3), 미실시(0)",
    options: makeFivePointOptions([5, 3, 0]),
relatedDocCodes: [{ code: "1.2", shortLabel: "가-2 교육계획" }],
  },
  {
    no: 5,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: [
      "특별/채용/변경전/관리감독자/MSDS 등 안전보건교육은 법정 교육 시간 이상 실시하였는가?",
      "-특별안전교육 : 16시간",
      "-채용시 교육 : 8시간",
      "-작업 변경전 교육 : 2시간",
      "-관리감독자 교육 : 16시간",
      "-msds 교육",
    ],
    criteriaText:
      "*전체 교육 실시(5), 3~4개 교육 실시(3), 3개 미만 교육 실시(0)",
    options: makeFivePointOptions([5, 3, 0]),
    relatedDocCodes: [{ code: "4.1", shortLabel: "나-1 안전보건교육" }],
  },
  {
    no: 6,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: [
      "자체 무재해 활동은 실시 하는 가?",
      "(캠페인,결의대회, 안전환경점검, T.B.M 등)",
    ],
    criteriaText: "*실시.관리(5), 실적파악곤란(3), 미실시(0)",
    options: makeFivePointOptions([5, 3, 0]),
    relatedDocCodes: [{ code: "6.1", shortLabel: "나-2 캠페인·TBM" }],
  },
  {
    no: 7,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: ["원청 안전.환경 점검 및 시정지시사항 개선은 양호한가?"],
    criteriaText:
      "*개선율 100%(5), 80%이상(3), 60%이상(1), 40%이상(2),\n 40%미만(1), 미실시(0)",
    options: makeFivePointOptions([5, 3, 2, 1, 0]),
    relatedDocCodes: [{ code: "7.2", shortLabel: "나-3 현장 안전점검" }],
  },
  {
    no: 8,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: [
      "매월 자체 안전.환경 점검결과 개선사항을 도출 및 개선하고 있는가?",
    ],
    criteriaText:
      "*개선율 100%(5), 80%이상(4), 60%이상(3), 50%이상(2),\n 40%미만(1), 개선사항 無(0)",
    options: makeFivePointOptions([5, 4, 3, 2, 1, 0]),
relatedDocCodes: [{ code: "7.2", shortLabel: "나-3 현장 안전점검" }],
  },
  {
    no: 9,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: [
      "공정별 위험성평가는 전 사원이 참여하여 실시하였는가?",
    ],
    criteriaText:
      "*전공정 실시 및 전 사원 참여 (5), 일부 누락(일부 사원 참여) (3),\n 미실시 (1)",
    options: makeFivePointOptions([5, 3, 1]),
    relatedDocCodes: [{ code: "8.1_participation", shortLabel: "9번 참여 증빙" }],
  },
  {
    no: 10,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: ["위험성평가 결과 개선사항을 도출하였는가?"],
    criteriaText: "*5건 이상(5), 4건 (4), 3건(3), 2건(2), 1건(1), 0건(0)",
    options: makeFivePointOptions([5, 4, 3, 2, 1, 0]),
    relatedDocCodes: [{ code: "8.1_findings", shortLabel: "10번 도출 증빙" }],
  },
  {
    no: 11,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: ["위험성평가 결과 개선실행계획을 충실히 이행하는가?"],
    criteriaText:
      "*개선율 100%(5), 80%이상(4), 60%이상(3), 50%이상(2),\n 40%미만(1), 개선사항 無(0)",
    options: makeFivePointOptions([5, 4, 3, 2, 1, 0]),
    relatedDocCodes: [{ code: "8.1_execution", shortLabel: "11번 이행 증빙" }],
  },
  {
    no: 11,
    page: 1,
    section: "B",
    maxPoints: 5,
    questionLines: ["위험성평가 결과 개선실행계획을 충실히 이행하는가?"],
    criteriaText:
      "*개선율 100%(5), 80%이상(4), 60%이상(3), 50%이상(2),\n 40%미만(1), 개선사항 無(0)",
    options: makeFivePointOptions([5, 4, 3, 2, 1, 0]),
    relatedDocCodes: [
      { code: "8.1_execution", shortLabel: "11번 이행 증빙" },
      { code: "8.1", shortLabel: "나-4 전체 연동" },
    ],
  },

  // ===== 2페이지 (12 ~ 19번) =====
  {
    no: 12,
    page: 2,
    section: "C",
    maxPoints: 5,
    questionLines: ["화재사고 등 비상시 교육/훈련은 실시 하는가?"],
    criteriaText: "*교육/훈련(5), 교육만:(3), 미실시:(1)",
    options: makeFivePointOptions([5, 3, 1]),
    relatedDocCodes: [
      { code: "11.1", shortLabel: "다-1 비상연락망" },
      { code: "11.2", shortLabel: "다-2 비상시 교육" },
    ],
  },
  {
    no: 13,
    page: 2,
    section: "C",
    maxPoints: 5,
    questionLines: [
      "유해, 위험 기계기구 보유 현황 확인",
      "-유해, 위험 기계기구 리스트를 가지고 있는가?",
    ],
    criteriaText: "*실시(5), 일부 누락(3), 상당부분 누락(1)",
    options: makeFivePointOptions([5, 3, 1]),
relatedDocCodes: [{ code: "13.1_machinery", shortLabel: "13번 기계기구 증빙" }],
  },
  {
    no: 14,
    page: 2,
    section: "C",
    maxPoints: 5,
    questionLines: [
      "근로자 정기.특수.배치전 건강검진은 실시 하는가?",
      "-정기: 전 사원, 특수: 소음.분진.유기용제.용접 등",
    ],
    criteriaText: "*전원 실시(5), 일부 누락(3), 미실시(0)",
    options: makeFivePointOptions([5, 3, 0]),
    relatedDocCodes: [{ code: "13.1", shortLabel: "다-4 검진(신규·첨부)" }],
  },
  {
    no: 15,
    page: 2,
    section: "C",
    maxPoints: 5,
    questionLines: [
      "물질안전보건자료(MSDS)자료는 잘 보이는 곳에 비치하고 최신본을 관리하는가?",
    ],
    criteriaText: "*최신본 관리(5) 미해당 업체(5), 일부 누락(3), 미비치(0)",
    options: makeFivePointOptions([5, 3, 0]),
    relatedDocCodes: [{ code: "14.1", shortLabel: "다-5 현장 MSDS 게시" }],
  },
  {
    no: 16,
    page: 2,
    section: "C",
    maxPoints: 5,
    questionLines: [
      "개인보호구는 정기적으로 지급하고 서명을 득하는가?",
      "작업에 적절한 보호구를 충분히 비치하고 있는가?",
      "*안전모,귀마개.귀덮개, 보안경(면), 마스크 등",
    ],
    criteriaText:
      "*지급.서명(5),지급만 서명無(4),비치만(3),보호구 부적절(2), 미비치(1)",
    options: makeFivePointOptions([5, 4, 3, 2, 1]),
    relatedDocCodes: [{ code: "15.1", shortLabel: "다-6 보호구 지급대장" }],
  },
  {
    no: 17,
    page: 2,
    section: "D",
    maxPoints: 10,
    questionLines: [
      "안전사고(3일 이상 휴업)가 발생하였는가?",
      "산업재해조사표는 제출 하였는가?",
    ],
    criteriaText: "*산업재해조사표 제출(0), 미제출(-5)",
    options: [
      { value: 10, label: "10점 (무재해)", isRubric: true },
      { value: 0, label: "0점 (조사표 제출)", isRubric: true },
      { value: -5, label: "-5점 (미제출)", isRubric: true },
    ],
    relatedDocCodes: [{ code: "16.1", shortLabel: "라-1 산재조사표" }],
  },
  {
    no: 18,
    page: 2,
    section: "D",
    maxPoints: 5,
    questionLines: [
      "사고에 대한 위험성평가(수시) 및 재발방지대책을 수립하였는가?",
    ],
    criteriaText:
      "*위험성평가/재발방지대책 수립:(5), 일부 실시:(3), 미실시:(0)",
    options: makeFivePointOptions([5, 3, 0]),
    relatedDocCodes: [
      { code: "17.1", shortLabel: "라-2 수시위평" },
      { code: "17.2", shortLabel: "라-3 재발방지대책" },
    ],
  },
  {
    no: 19,
    page: 2,
    section: "D",
    maxPoints: 5,
    questionLines: ["최근 3년간 산업재해 발생 여부"],
    criteriaText: "*산업재해/2건이상 0점, 1건발생 3점, 미발생 5점",
    options: makeFivePointOptions([5, 3, 0]),
    relatedDocCodes: [{ code: "16.1", shortLabel: "라-1 산재조사표" }],
  },
];

export function isValidScoreNumber(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

export function calculateScoreMapTotal(
  scores: SafetyScoreMap | null | undefined
): { total: number; answeredCount: number } {
  if (!scores) return { total: 0, answeredCount: 0 };
  let total = 0;
  let answeredCount = 0;
  for (let i = 0; i < SAFETY_SCORE_ITEMS.length; i++) {
    const key = String(SAFETY_SCORE_ITEMS[i].no);
    const val = scores[key];
    if (isValidScoreNumber(val)) {
      total += val;
      answeredCount += 1;
    }
  }
  return { total, answeredCount };
}

export interface SafetyScoreSummary {
  done1: boolean;
  done2: boolean;
  done3: boolean;
  completedSteps: number;
  total1: number | null;
  total2: number | null;
  total3: number | null;
  averageScore: number | null;
  averageText: string;
  statusLabel: string;
  statusBg: string;
  statusColor: string;
}

export function summarizeSafetyScoreRow(
  row: EvalSafetyScoreRow | null | undefined
): SafetyScoreSummary {
  const done1 = Boolean(row?.eval1_submitted_at);
  const done2 = Boolean(row?.eval2_submitted_at);
  const done3 = Boolean(row?.eval3_submitted_at);

  const total1 =
    row && isValidScoreNumber(row.eval1_total)
      ? row.eval1_total
      : done1
      ? calculateScoreMapTotal(row?.eval1_scores).total
      : null;
  const total2 =
    row && isValidScoreNumber(row.eval2_total)
      ? row.eval2_total
      : done2
      ? calculateScoreMapTotal(row?.eval2_scores).total
      : null;
  const total3 =
    row && isValidScoreNumber(row.eval3_total)
      ? row.eval3_total
      : done3
      ? calculateScoreMapTotal(row?.eval3_scores).total
      : null;

  const activeTotals: number[] = [];
  if (done1 && isValidScoreNumber(total1)) activeTotals.push(total1);
  if (done2 && isValidScoreNumber(total2)) activeTotals.push(total2);
  if (done3 && isValidScoreNumber(total3)) activeTotals.push(total3);

  const completedSteps = [done1, done2, done3].filter(Boolean).length;
  const averageScore =
    activeTotals.length > 0
      ? Math.round(
          (activeTotals.reduce((acc, v) => acc + v, 0) / activeTotals.length) *
            10
        ) / 10
      : null;

  const averageText =
    averageScore === null
      ? "-"
      : Number.isInteger(averageScore)
      ? `${averageScore}점`
      : `${averageScore.toFixed(1)}점`;

  if (completedSteps === 3) {
    return {
      done1,
      done2,
      done3,
      completedSteps,
      total1,
      total2,
      total3,
      averageScore,
      averageText,
      statusLabel: "최종 평가완료 (3/3)",
      statusBg: "#dcfce7",
      statusColor: "#15803d",
    };
  }
  if (completedSteps === 2) {
    return {
      done1,
      done2,
      done3,
      completedSteps,
      total1,
      total2,
      total3,
      averageScore,
      averageText,
      statusLabel: "2차 완료 · 공장장 대기 (2/3)",
      statusBg: "#dbeafe",
      statusColor: "#1d4ed8",
    };
  }
  if (completedSteps === 1) {
    return {
      done1,
      done2,
      done3,
      completedSteps,
      total1,
      total2,
      total3,
      averageScore,
      averageText,
      statusLabel: "1차 완료 · 2차 대기 (1/3)",
      statusBg: "#ede9fe",
      statusColor: "#5b21b6",
    };
  }
  return {
    done1,
    done2,
    done3,
    completedSteps: 0,
    total1,
    total2,
    total3,
    averageScore: null,
    averageText: "-",
    statusLabel: "평가 대기 (0/3)",
    statusBg: "#f1f5f9",
    statusColor: "#64748b",
  };
}