import type { EduPlanV2Data } from "@/lib/eduPlanV2";
import { createDefaultEduPlanV2 } from "@/lib/eduPlanV2";

export type EvalPlantKey = "전체" | "광양 공장" | "광양 제2공장";
export type EvalPartnerKey = "다인스틸" | "나로스틸" | "세현스틸" | "에스로지스";
export type EvalHalf = "상반기" | "하반기";
export type EvalSubmissionMode = "company" | "plant";
export type EvalSectionKey = "가" | "나" | "다" | "라";

export type EvalDocKind =
  | "write"
  | "check"
  | "link_check"
  | "photo_log_check"
  | "patrol_check"
  | "file_check";

export type EvalCheckStatus = "미작성" | "보유" | "미보유" | "해당없음";
export type EvalLinkTarget = "education" | "msds";

export const EVAL_PARTNERS: EvalPartnerKey[] = [
  "다인스틸",
  "나로스틸",
  "세현스틸",
  "에스로지스",
];

export const EVAL_PLANTS: ("광양 공장" | "광양 제2공장")[] = [
  "광양 공장",
  "광양 제2공장",
];

export const EVAL_PLANT_LABELS: Record<EvalPlantKey, string> = {
  전체: "전 공장 (업체 통합 1세트)",
  "광양 공장": "동아스틸(주) 광양 공장",
  "광양 제2공장": "동아스틸(주) 광양 제2공장",
};

// 실제 프로젝트 라우트 경로가 다르면 이 두 줄만 수정하면 전체 연동 버튼에 반영됩니다.
export const EVAL_LINK_PATHS: Record<EvalLinkTarget, string> = {
  education: "/safety-edu",
  msds: "",
};

export interface EvalSectionDef {
  key: EvalSectionKey;
  label: string;
  points: number;
}

export const EVAL_SECTIONS: EvalSectionDef[] = [
  { key: "가", label: "안전보건 관리체계", points: 15 },
  { key: "나", label: "실행 수준", points: 40 },
  { key: "다", label: "운영관리", points: 25 },
  { key: "라", label: "재해발생", points: 20 },
];

export interface EvalItemDef {
  code: string;
  displayNo: string;
  groupCode: string;
  section: EvalSectionKey;
  title: string;
  kind: EvalDocKind;
  defaultStatus: EvalCheckStatus;
  hint: string;
  separateAttachAllowed?: boolean;
  supportsNotApplicable?: boolean;
  linkTarget?: EvalLinkTarget;
}

export const EVAL_RISK_SOURCE_CODES: string[] = ["8.1", "9.1", "10.1"];

export const EVAL_ITEMS: EvalItemDef[] = [
  // 가. 안전보건관리체계 (15점)
  {
    code: "1.1",
    displayNo: "가-1",
    groupCode: "가",
    section: "가",
    title: "안전보건경영방침",
    kind: "write",
    defaultStatus: "미작성",
    hint: "방침·목표·일자·대표 서명 직접 작성·출력 (예시 문구 불러오기 지원)",
  },
{
    code: "1.2",
    displayNo: "가-2",
    groupCode: "가",
    section: "가",
    title: "안전보건 교육 계획",
    kind: "write",
    defaultStatus: "미작성",
hint: "교육 필요성 파악 및 연간 안전보건교육계획 작성·출력 (기본 6종 체크형)",
  },
  {
    code: "2.1",
    displayNo: "가-3",
    groupCode: "가",
    section: "가",
    title: "안전보건관리 선임",
    kind: "write",
    defaultStatus: "미작성",
hint: "직책·성명·소속·선임일·직무내용 표 직접 작성·출력",
  },
  {
    code: "2.2",
    displayNo: "가-4",
    groupCode: "가",
    section: "가",
    title: "안전보건관리 조직도",
    kind: "write",
    defaultStatus: "미작성",
    hint: "계층별 성명·직책 입력 시 박스형 조직도 자동 생성·출력",
  },
  {
    code: "3.1",
    displayNo: "가-5",
    groupCode: "가",
    section: "가",
    title: "안전관리 위탁업체 기술지원보고서",
    kind: "check",
    defaultStatus: "미작성",
    hint: "보유 여부 체크 및 비고 입력 (종이철 별도 보관)",
    supportsNotApplicable: true,
  },

  // 나. 실행수준 (40점)
  {
    code: "4.1",
    displayNo: "나-1",
    groupCode: "나",
    section: "나",
    title: "안전보건교육 (정기/특별/채용/관리감독자/MSDS)",
    kind: "write",
    defaultStatus: "미작성",
    hint: "법정 교육 실시 현황 직접 작성·출력 (기존 교육 페이지 참고 이동 가능)",
    separateAttachAllowed: true,
  },
  {
    code: "6.1",
    displayNo: "나-2",
    groupCode: "나",
    section: "나",
title: "안전캠페인, 결의대회, TBM 등 실시",
    kind: "photo_log_check",
    defaultStatus: "미작성",
hint: "TBM 현황 불러오기(1건=1장) · 파일 첨부(사진·PDF) · 활동일지 작성",
    supportsNotApplicable: true,
  },
{
    code: "7.2",
    displayNo: "나-3",
    groupCode: "나",
    section: "나",
    title: "현장 안전점검",
    kind: "write",
    defaultStatus: "미작성",
    hint: "협력업체 자체 현장 안전점검 기록 직접 작성·출력",
    separateAttachAllowed: true,
  },
{
    code: "8.1",
    displayNo: "나-4",
    groupCode: "나",
    section: "나",
    title: "위험성평가",
    kind: "file_check",
    defaultStatus: "미작성",
    hint: "위험성평가 공유·서명 관리 탭 또는 개별 위평 파일 등록 시 자동 연동되어 보유로 전환됩니다.",
    separateAttachAllowed: true,
  },

  // 다. 운영관리 (25점)
  {
    code: "11.1",
    displayNo: "다-1",
    groupCode: "다",
    section: "다",
    title: "비상연락망",
    kind: "write",
    defaultStatus: "미작성",
    hint: "사내 비상연락망 및 유관기관 번호 직접 작성·출력",
    separateAttachAllowed: true,
  },
  {
    code: "11.2",
    displayNo: "다-2",
    groupCode: "다",
    section: "다",
    title: "비상 시 교육",
    kind: "write",
    defaultStatus: "미작성",
    hint: "비상 대피·소화·응급처치 등 교육/훈련 실시 결과 직접 작성·출력",
    separateAttachAllowed: true,
  },
{
    code: "12.2",
    displayNo: "다-3",
    groupCode: "다",
    section: "다",
    title: "물질안전보건자료",
    kind: "check",
    defaultStatus: "미작성",
    hint: "사용 물질별 물질안전보건자료(MSDS) 보유 여부 확인 후 체크",
    supportsNotApplicable: true,
  },
  {
    code: "13.1",
    displayNo: "다-4",
    groupCode: "다",
    section: "다",
    title: "정기 및 특수검진 실시 여부",
    kind: "check",
    defaultStatus: "미작성",
    hint: "검진 결과서·실시 확인서 보유 여부 체크",
    separateAttachAllowed: true,
  },
{
    code: "14.1",
    displayNo: "다-5",
    groupCode: "다",
    section: "다",
    title: "현장 MSDS 게시 여부",
    kind: "check",
    defaultStatus: "미작성",
    hint: "현장 MSDS 비치·게시 여부 확인 후 보유 체크",
    supportsNotApplicable: true,
  },
  {
    code: "15.1",
    displayNo: "다-6",
    groupCode: "다",
    section: "다",
    title: "개인 보호구 지급대장",
    kind: "write",
    defaultStatus: "미작성",
    hint: "품목·지급일·수량 직접 작성·출력 (기준 명단 불러오기·빈 서명란 인쇄)",
  },

  // 라. 재해발생 (20점)
  {
    code: "16.1",
    displayNo: "라-1",
    groupCode: "라",
    section: "라",
    title: "산업재해조사표 제출여부",
    kind: "check",
    defaultStatus: "미작성",
    hint: "무재해 시 해당없음 체크, 발생 시 제출본 보유 체크",
    supportsNotApplicable: true,
  },
  {
    code: "17.1",
    displayNo: "라-2",
    groupCode: "라",
    section: "라",
    title: "수시위험성평가 실시 여부",
    kind: "check",
    defaultStatus: "해당없음",
    hint: "기본 해당없음 · 재해 등 사유 발생 시 실시 여부 보유 체크",
    supportsNotApplicable: true,
  },
  {
    code: "17.2",
    displayNo: "라-3",
    groupCode: "라",
    section: "라",
    title: "재발방지대책 수립여부",
    kind: "check",
    defaultStatus: "해당없음",
    hint: "기본 해당없음 · 재해 발생 시 대책 수립 여부 보유 체크",
    supportsNotApplicable: true,
  },
];

// 서류별 체크리스트 상태 타입
export interface EvalCheckEntry {
  status: EvalCheckStatus;
  memo: string;
  updated_at?: string;
}

// 관리자 업로드 공유 파일 타입 (2단계 사용)
export interface EvalSharedFileEntry {
  id: string;
  name: string;
  url: string;
  path: string;
  uploaded_at: string;
  size?: number;
}

// ---- 직접 작성 서류 9종 + 6.1 사진 일지 데이터 타입 ----

export interface PolicyDoc11 {
  companyName: string;
  ceoName: string;
  effectiveDate: string;
  mottoLine1?: string;
  mottoLine2?: string;
  logoDataUrl?: string;
  policyStatement: string;
  goals: string[];
  signatureDataUrl: string;
}

export interface EduPlanRow12 {
  id: string;
  eduType: string;
  target: string;
  content: string;
  method: string;
  schedule: string;
  hours: string;
  instructor: string;
  note: string;
}

export interface EduPlanDoc12 {
  planYear: number;
  rows: EduPlanRow12[];
  planV2?: EduPlanV2Data;
}

export interface AppointmentRow21 {
  id: string;
  role: string;
  name: string;
  department: string;
  appointedDate: string;
  duty?: string;
  eduCompletedDate?: string;
  note: string;
}

export interface AppointmentDoc21 {
  rows: AppointmentRow21[];
}

export interface OrgPersonNode {
  role: string;
  name: string;
  affiliation: string;
}

export interface OrgSupervisorGroup {
  id: string;
  role: string;
  name: string;
  affiliation: string;
  membersText: string;
}

export interface OrgChartDoc22 {
  title: string;
  updatedDate: string;
  ceo: OrgPersonNode;
  safetyAdvisor: OrgPersonNode & { enabled: boolean };
  supervisors: OrgSupervisorGroup[];
}

export interface ActivityPhotoItem {
  url: string;
  path: string;
  caption: string;
}

export interface ActivityLogEntry61 {
  id: string;
  activityDate: string;
  category: string;
  participantCount: string;
  location: string;
  title: string;
  content: string;
  photos: ActivityPhotoItem[];
}

export interface TbmRefItem61 {
  id: string;
  kind: "regular" | "spot";
  weekId?: string;
  companyId?: string;
  teamId?: string;
  weekLabel?: string;
  spotId?: string;
  date: string;
  companyName: string;
  teamName: string;
  title: string;
  leaderName: string;
  workerCount: number;
}

export interface ActivityLogDoc61 {
  entries: ActivityLogEntry61[];
  tbmRefs?: TbmRefItem61[];
}

export interface EmergencyCompanyRow {
  id: string;
  role: string;
  name: string;
  phone: string;
  note: string;
}

export interface EmergencyAgencyRow {
  id: string;
  orgName: string;
  phone: string;
  note: string;
}

export interface EmergencyDoc111 {
  companyContacts: EmergencyCompanyRow[];
  agencyContacts: EmergencyAgencyRow[];
}

export interface MachineRow121 {
  id: string;
  name: string;
  spec: string;
  quantity: string;
  location: string;
  safetyCertNo: string;
  inspectionDate: string;
  note: string;
}

export interface MachineDoc121 {
  noApplicable: boolean;
  rows: MachineRow121[];
}

export interface PpeRow151 {
  id: string;
  workerName: string;
  role: string;
  itemName: string;
  spec: string;
  quantity: string;
  issuedDate: string;
  note: string;
}

export interface PpeDoc151 {
  rows: PpeRow151[];
}

export interface PreventionDoc172 {
  hasAccident: boolean;
  accidentDate: string;
  location: string;
  summary: string;
  rootCause: string;
  shortTermAction: string;
  longTermAction: string;
  ownerName: string;
  dueDate: string;
  verificationNote: string;
}

export interface AccidentYearRow181 {
  year: number;
  count: number;
  detail: string;
}

export interface AccidentHistoryDoc181 {
  rows: AccidentYearRow181[];
  note: string;
}

export interface EduResultRow41 {
  id: string;
  eduDate: string;
  eduType: string;
  hours: string;
  attendees: string;
  content: string;
  instructor: string;
  note: string;
  sourceLogId?: string;
}

export interface EduResultAttachment41 {
  id: string;
  name: string;
  fileType: "image" | "pdf";
  pages: string[];
  uploadedAt: string;
}

export interface EduResultDoc41 {
  rows: EduResultRow41[];
  attachments?: EduResultAttachment41[];
}

export interface SiteInspectionRow72 {
  id: string;
  inspectionDate: string;
  kind: string;
  location: string;
  inspector: string;
  findingText: string;
  actionText: string;
  note: string;
}

export interface SiteInspectionCheckRow72 {
  id: string;
  category: "안전위생" | "작업환경" | "작업안전";
  itemText: string;
  results: Record<string, "○" | "X" | "">; // key: locationId
}

export interface SiteInspectionLocation72 {
  id: string;
  name: string;
}

export interface SiteInspectionMonthlySheet72 {
  id: string;
  inspectionDate: string; // YYYY-MM-DD
  partnerName: string;
  inspectorName: string;
  locations: SiteInspectionLocation72[];
  checkRows: SiteInspectionCheckRow72[];
  specialNote: string;
  photos: string[]; // 최대 4장 (JPEG dataUrl 또는 URL)
}

export interface SiteInspectionDoc72 {
  rows: SiteInspectionRow72[];
  monthlySheets?: SiteInspectionMonthlySheet72[];
}

export interface EmergencyEduRow112 {
  id: string;
  eduDate: string;
  eduType: string;
  location: string;
  attendees: string;
  content: string;
  resultNote: string;
  note: string;
}

export interface EmergencyEduDoc112 {
  rows: EmergencyEduRow112[];
}

export interface EvalItemAttachment {
  id: string;
  name: string;
  fileType: "image" | "pdf";
  pages: string[];
  caption: string;
  uploadedAt: string;
}

export type EvalDocSubmitMode = "form" | "attachment";

export interface EvalDocPayloads {
  "1.1"?: PolicyDoc11;
  "1.2"?: EduPlanDoc12;
  "2.1"?: AppointmentDoc21;
  "2.2"?: OrgChartDoc22;
  "4.1"?: EduResultDoc41;
  "6.1"?: ActivityLogDoc61;
  "7.2"?: SiteInspectionDoc72;
  "11.1"?: EmergencyDoc111;
  "11.2"?: EmergencyEduDoc112;
  "12.1"?: MachineDoc121;
  "15.1"?: PpeDoc151;
  "17.2"?: PreventionDoc172;
  "18.1"?: AccidentHistoryDoc181;
  itemAttachments?: Record<string, EvalItemAttachment[]>;
  docSubmitModes?: Record<string, EvalDocSubmitMode>;
}

function hasMeaningfulPpeContent(rawPpe: PpeDoc151 | undefined): boolean {
  if (!rawPpe || typeof rawPpe !== "object") return false;

  if (Array.isArray(rawPpe.rows)) {
    const hasFilledRow = rawPpe.rows.some(
      (r) =>
        Boolean((r.issuedDate || "").trim()) ||
        Boolean((r.quantity || "").trim())
    );
    if (hasFilledRow) return true;
  }

  const rec = rawPpe as unknown as Record<string, unknown>;
  const ignoreTopKeys = new Set([
    "rows",
    "month",
    "evalYear",
    "year",
    "partner",
    "companyName",
    "managerName",
    "issuerName",
    "defaultManager",
    "items",
    "itemNames",
    "ppeItems",
  ]);

  function scanEntry(node: unknown, depth: number): boolean {
    if (depth > 5 || !node || typeof node !== "object") return false;
    if (Array.isArray(node)) {
      return node.some((child) => scanEntry(child, depth + 1));
    }
    const obj = node as Record<string, unknown>;
    const valueKeys = [
      "issuedDate",
      "date",
      "ymd",
      "headcount",
      "workerCount",
      "personCount",
      "receiverName",
      "receiver",
      "signatureDataUrl",
      "signature",
      "note",
      "remark",
      "etc",
    ];
    for (let i = 0; i < valueKeys.length; i++) {
      const val = obj[valueKeys[i]];
      if (typeof val === "string" && val.trim() !== "") return true;
      if (typeof val === "number" && val > 0) return true;
    }

    const qtyContainers = ["quantities", "qtyMap", "itemQuantities", "counts"];
    for (let i = 0; i < qtyContainers.length; i++) {
      const qMap = obj[qtyContainers[i]];
      if (qMap && typeof qMap === "object" && !Array.isArray(qMap)) {
        const qVals = Object.values(qMap as Record<string, unknown>);
        const hasQty = qVals.some(
          (v) =>
            (typeof v === "string" && v.trim() !== "" && v.trim() !== "0") ||
            (typeof v === "number" && v > 0)
        );
        if (hasQty) return true;
      }
    }

    const childArrays = [
      "sheets",
      "months",
      "monthlySheets",
      "monthlyLedgers",
      "ledgers",
      "groups",
      "entries",
      "records",
      "lines",
    ];
    for (let i = 0; i < childArrays.length; i++) {
      const arr = obj[childArrays[i]];
      if (Array.isArray(arr) && scanEntry(arr, depth + 1)) {
        return true;
      }
    }
    return false;
  }

  const topKeys = Object.keys(rec);
  for (let i = 0; i < topKeys.length; i++) {
    const k = topKeys[i];
    if (ignoreTopKeys.has(k)) continue;
    if (scanEntry(rec[k], 0)) return true;
  }

  return false;
}

export function isWriteDocFormEmpty(
  code: string,
  payloads: EvalDocPayloads
): boolean {
  if (code === "2.1") {
    const rows = payloads["2.1"]?.rows || [];
    return rows.length === 0 || rows.every((r) => !(r.name || "").trim());
  }
  if (code === "4.1") {
    const d = payloads["4.1"];
    return (
      (d?.rows || []).length === 0 && (d?.attachments || []).length === 0
    );
  }
  if (code === "7.2") {
    const d = payloads["7.2"];
    return (
      (d?.monthlySheets || []).length === 0 && (d?.rows || []).length === 0
    );
  }
  if (code === "11.2") {
    const rows = payloads["11.2"]?.rows || [];
    return (
      rows.length === 0 ||
      rows.every(
        (r) => !(r.eduDate || "").trim() && !(r.content || "").trim()
      )
    );
  }
  if (code === "15.1") {
    return !hasMeaningfulPpeContent(payloads["15.1"]);
  }
  return false;
}

export function shouldSkipWriteFormOnPrint(
  code: string,
  payloads: EvalDocPayloads
): boolean {
  const explicitMode = payloads.docSubmitModes?.[code];
  if (explicitMode === "attachment") {
    return true;
  }
  const hasAttachedPhotos =
    (payloads.itemAttachments?.[code]?.length || 0) > 0;
  if (hasAttachedPhotos && isWriteDocFormEmpty(code, payloads)) {
    return true;
  }
  return false;
}

// ---- Supabase DB Row 타입 ----

export interface EvalCampaignRow {
  id: string;
  title: string;
  eval_year: number;
  eval_half: EvalHalf;
  period_start: string;
  period_end: string;
  submission_mode: EvalSubmissionMode;
  is_closed: boolean;
  shared_files: Record<string, Record<string, EvalSharedFileEntry[]>>;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface EvalCompanyPinRow {
  id: string;
  partner: string;
  plant: EvalPlantKey;
  access_token: string;
  pin_code: string;
  pin_required: boolean;
  ceo_name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface EvalCompanyDocRow {
  id: string;
  campaign_id: string;
  partner: string;
  plant: EvalPlantKey;
  check_statuses: Record<string, EvalCheckEntry>;
  doc_payloads: EvalDocPayloads;
  progress_pct: number;
  submitted_at: string | null;
  is_admin_checked: boolean;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

// ---- 기본 예시 문구 ----

export const DEFAULT_POLICY_MOTTO_LINE1 =
  "재해없는 일터 · 행복하고 건강한 일터";
export const DEFAULT_POLICY_MOTTO_LINE2 =
  "중대재해 ZERO · 안전보건사고 ZERO 기업";

function withSubjectParticle(name: string): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "당사는";
  const lastCode = trimmed.charCodeAt(trimmed.length - 1);
  if (lastCode >= 0xac00 && lastCode <= 0xd7a3) {
    const hasBatchim = (lastCode - 0xac00) % 28 !== 0;
    return `${trimmed}${hasBatchim ? "은" : "는"}`;
  }
  return `${trimmed}은`;
}

export function buildDefaultPolicyStatement(companyName = ""): string {
  return `${withSubjectParticle(
    companyName
  )} 쾌적하고 안전한 근무환경 조성과 친환경 경영 문화 정착을 위한 지속적인 안전보건 예방활동을 추진하기 위하여 다음과 같이 안전보건 방침을 설정하여 운영한다.`;
}

export const DEFAULT_POLICY_STATEMENT_TEMPLATE =
  buildDefaultPolicyStatement("");

export const DEFAULT_POLICY_GOALS_TEMPLATE: string[] = [
  "안전, 보건을 경영의 최우선 과제로 실천",
  "안전보건, 준수의무사항 및 경영시스템 준수",
  "리스크를 사전에 평가하고 이를 감소시키기 위한 적절한 대책 강구",
  "매년 안전보건 목표 및 추진 계획 수립",
  "전 구성원에서 안전보건 및 경영시스템의 체계적인 교육 실시",
  "안전 보건 및 환경 방침을 모든 인원에게 공표",
];

// ---- 생성·계산 헬퍼 함수 ----

export function createEvalRowId(prefix = "row"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getTodayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function makeSharedFileKey(partner: string, plant: EvalPlantKey): string {
  return `${partner}__${plant}`;
}

export interface EvalRiskFileWithSource {
  file: EvalSharedFileEntry;
  sourceCode: string;
}

export function getMergedRiskFileEntries(
  sharedFiles:
    | Record<string, Record<string, EvalSharedFileEntry[]>>
    | undefined
    | null,
  slotKey: string
): EvalRiskFileWithSource[] {
  if (!sharedFiles || !slotKey) return [];
  const companyMap = sharedFiles[slotKey] || {};
  const result: EvalRiskFileWithSource[] = [];
  for (let i = 0; i < EVAL_RISK_SOURCE_CODES.length; i++) {
    const code = EVAL_RISK_SOURCE_CODES[i];
    const list = companyMap[code] || [];
    for (let j = 0; j < list.length; j++) {
      result.push({ file: list[j], sourceCode: code });
    }
  }
  return result;
}

export function getMergedRiskFiles(
  sharedFiles:
    | Record<string, Record<string, EvalSharedFileEntry[]>>
    | undefined
    | null,
  slotKey: string
): EvalSharedFileEntry[] {
  return getMergedRiskFileEntries(sharedFiles, slotKey).map((x) => x.file);
}

export interface EvalRiskCampaignLite {
  id: string;
  title: string;
  eval_type: string;
  plant1_eval_url: string;
  plant1_eval_name: string;
  plant1_result_url: string;
  plant1_result_name: string;
  plant2_eval_url: string;
  plant2_eval_name: string;
  plant2_result_url: string;
  plant2_result_name: string;
  is_active: boolean;
  created_at: string;
}

function toKstDateYmd(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(
    kst.getUTCDate()
  )}`;
}

export function buildLinkedRiskFilesForSlot(
  riskCampaigns: EvalRiskCampaignLite[],
  evalCampaign: Pick<
    EvalCampaignRow,
    "eval_year" | "eval_half" | "period_start" | "period_end"
  >,
  partner: string,
  plant: EvalPlantKey
): EvalSharedFileEntry[] {
  const result: EvalSharedFileEntry[] = [];
  const yearText = String(evalCampaign.eval_year);
  const otherHalf = evalCampaign.eval_half === "상반기" ? "하반기" : "상반기";
  const includeP1 =
    plant === "광양 공장" || (plant === "전체" && partner.trim() !== "나로스틸");
  const includeP2 = plant === "광양 제2공장" || plant === "전체";

  for (let i = 0; i < riskCampaigns.length; i++) {
    const rc = riskCampaigns[i];
    if (rc.is_active === false) continue;

    const title = rc.title || "";
    const createdYmd = toKstDateYmd(rc.created_at);
    const matchesTitle =
      title.indexOf(yearText) !== -1 &&
      title.indexOf(evalCampaign.eval_half) !== -1;
    const mentionsOtherHalf =
      title.indexOf(otherHalf) !== -1 &&
      title.indexOf(evalCampaign.eval_half) === -1;
    const matchesPeriod = Boolean(
      createdYmd &&
        createdYmd >= evalCampaign.period_start &&
        createdYmd <= evalCampaign.period_end
    );

    if (!matchesTitle && !(matchesPeriod && !mentionsOtherHalf)) continue;

    const typeLabel = (rc.eval_type || "").trim() || "정기";

    if (includeP1 && (rc.plant1_eval_url || "").trim()) {
      result.push({
        id: `risk_${rc.id}_p1_eval`,
        name: `[${typeLabel} · 1공장 위험성평가] ${
          (rc.plant1_eval_name || "").trim() || `${title}.pdf`
        }`,
        url: rc.plant1_eval_url,
        path: "",
        uploaded_at: rc.created_at,
      });
    }
    if (includeP1 && (rc.plant1_result_url || "").trim()) {
      result.push({
        id: `risk_${rc.id}_p1_result`,
        name: `[${typeLabel} · 1공장 개선결과] ${
          (rc.plant1_result_name || "").trim() || `${title}_개선결과.pdf`
        }`,
        url: rc.plant1_result_url,
        path: "",
        uploaded_at: rc.created_at,
      });
    }
    if (includeP2 && (rc.plant2_eval_url || "").trim()) {
      result.push({
        id: `risk_${rc.id}_p2_eval`,
        name: `[${typeLabel} · 2공장 위험성평가] ${
          (rc.plant2_eval_name || "").trim() || `${title}.pdf`
        }`,
        url: rc.plant2_eval_url,
        path: "",
        uploaded_at: rc.created_at,
      });
    }
    if (includeP2 && (rc.plant2_result_url || "").trim()) {
      result.push({
        id: `risk_${rc.id}_p2_result`,
        name: `[${typeLabel} · 2공장 개선결과] ${
          (rc.plant2_result_name || "").trim() || `${title}_개선결과.pdf`
        }`,
        url: rc.plant2_result_url,
        path: "",
        uploaded_at: rc.created_at,
      });
    }
  }

  return result;
}

export function createDefaultPolicyDoc(
  partner = "",
  ceoName = "",
  effectiveDate = getTodayYmd()
): PolicyDoc11 {
  return {
    companyName: partner,
    ceoName,
    effectiveDate,
    mottoLine1: DEFAULT_POLICY_MOTTO_LINE1,
    mottoLine2: DEFAULT_POLICY_MOTTO_LINE2,
    logoDataUrl: "",
    policyStatement: buildDefaultPolicyStatement(partner),
    goals: [...DEFAULT_POLICY_GOALS_TEMPLATE],
    signatureDataUrl: "",
  };
}

export function createDefaultEduPlanDoc(
  planYear = new Date().getFullYear(),
  partner = "",
  ceoName = ""
): EduPlanDoc12 {
  return {
    planYear,
    planV2: createDefaultEduPlanV2(planYear, ceoName, partner),
    rows: [
      {
        id: createEvalRowId("edu"),
        eduType: "정기교육 (근로자)",
        target: "전 근로자",
        content: "산업안전보건법, 작업안전수칙, 물질안전보건자료, 건강관리",
        method: "집체·현장 교육",
        schedule: "매분기 / 월별 분할",
        hours: "분기 6시간",
        instructor: "관리감독자",
        note: "",
      },
      {
        id: createEvalRowId("edu"),
        eduType: "관리감독자 정기교육",
        target: "관리감독자",
        content: "작업공정 유해·위험요인 관리, 위험성평가, 비상조치",
        method: "집체·위탁 교육",
        schedule: "연 1회 (반기 확인)",
        hours: "연 16시간",
        instructor: "외부 전문기관",
        note: "",
      },
      {
        id: createEvalRowId("edu"),
        eduType: "채용 시 / 특별 / MSDS",
        target: "신규·대상자",
        content: "신규 채용·작업변경·특별작업·취급 화학물질 안전보건",
        method: "수시 현장 교육",
        schedule: "사유 발생 시",
        hours: "법정 기준",
        instructor: "관리감독자",
        note: "",
      },
    ],
  };
}

export function getDefaultDutyForRole(role: string): string {
  const r = (role || "").trim();
  if (!r) return "";
  if (
    r.indexOf("안전보건관리책임자") !== -1 ||
    r.indexOf("관리책임자") !== -1 ||
    r.indexOf("대표") !== -1
  ) {
    return "현장 전반 안전관리책임";
  }
  if (r.indexOf("관리감독자") !== -1) {
    return "현장 담당 라인 안전보건 관리";
  }
  if (r.indexOf("안전보건관리담당자") !== -1 || r.indexOf("담당자") !== -1) {
    return "안전보건 점검·교육 및 위험요인 관리 지원";
  }
  if (r.indexOf("작업반장") !== -1 || r.indexOf("명예") !== -1) {
    return "작업 전 안전점검 및 현장 안전수칙 전파";
  }
  return "";
}

export function createDefaultAppointmentDoc(
  evalYear = new Date().getFullYear()
): AppointmentDoc21 {
  const defaultDate = `${evalYear}-01-01`;
  return {
    rows: [
      {
        id: createEvalRowId("apt"),
        role: "안전보건관리책임자 (대표)",
        name: "",
        department: "경영",
        appointedDate: defaultDate,
        duty: getDefaultDutyForRole("안전보건관리책임자 (대표)"),
        note: "",
      },
      {
        id: createEvalRowId("apt"),
        role: "관리감독자",
        name: "",
        department: "현장",
        appointedDate: defaultDate,
        duty: getDefaultDutyForRole("관리감독자"),
        note: "",
      },
    ],
  };
}

export function createDefaultOrgChartDoc(
  partner = "",
  ceoName = ""
): OrgChartDoc22 {
  return {
    title: `${partner ? `${partner} ` : ""}안전보건관리 조직도`,
    updatedDate: getTodayYmd(),
    ceo: {
      role: "대표이사 (안전보건관리책임자)",
      name: ceoName,
      affiliation: partner,
    },
    safetyAdvisor: {
      role: "안전관리 위탁기관 / 담당자",
      name: "",
      affiliation: "",
      enabled: true,
    },
    supervisors: [
      {
        id: createEvalRowId("org"),
        role: "관리감독자",
        name: "",
        affiliation: "현장 작업반",
        membersText: "소속 작업자 전원",
      },
    ],
  };
}

export function createDefaultActivityLogDoc(): ActivityLogDoc61 {
  return { entries: [], tbmRefs: [] };
}

export function createDefaultEmergencyDoc(): EmergencyDoc111 {
  return {
    companyContacts: [
      { id: createEvalRowId("em"), role: "대표이사", name: "", phone: "", note: "총괄" },
      { id: createEvalRowId("em"), role: "관리감독자", name: "", phone: "", note: "현장 초동조치" },
      { id: createEvalRowId("em"), role: "안전담당자", name: "", phone: "", note: "비상연락·보고" },
    ],
    agencyContacts: [
      { id: "ag_fire", orgName: "소방서 / 응급구조", phone: "119", note: "화재·구급" },
      { id: "ag_police", orgName: "경찰서", phone: "112", note: "긴급 신고" },
      { id: "ag_moel", orgName: "고용노동부 고객상담센터", phone: "1350", note: "관할 지청 번호 추가 입력" },
      { id: "ag_hosp", orgName: "인근 지정병원 / 안전보건공단", phone: "", note: "직접 입력" },
      { id: "ag_dosco", orgName: "원청(동아스틸) 안전환경 담당", phone: "", note: "직접 입력" },
    ],
  };
}

export function createDefaultMachineDoc(): MachineDoc121 {
  return {
    noApplicable: false,
    rows: [],
  };
}

export function createDefaultPpeDoc(): PpeDoc151 {
  return {
    rows: [],
  };
}

export function createDefaultPreventionDoc(): PreventionDoc172 {
  return {
    hasAccident: false,
    accidentDate: "",
    location: "",
    summary: "",
    rootCause: "",
    shortTermAction: "",
    longTermAction: "",
    ownerName: "",
    dueDate: "",
    verificationNote: "",
  };
}

export function createDefaultAccidentHistoryDoc(
  evalYear = new Date().getFullYear()
): AccidentHistoryDoc181 {
  return {
    rows: [
      { year: evalYear - 2, count: 0, detail: "해당없음" },
      { year: evalYear - 1, count: 0, detail: "해당없음" },
      { year: evalYear, count: 0, detail: "해당없음" },
    ],
    note: "",
  };
}

export function createInitialCheckStatuses(): Record<string, EvalCheckEntry> {
  const result: Record<string, EvalCheckEntry> = {};
  for (const item of EVAL_ITEMS) {
    result[item.code] = {
      status: item.defaultStatus,
      memo: "",
    };
  }
  return result;
}

export function createDefaultEduResultDoc(): EduResultDoc41 {
  return { rows: [], attachments: [] };
}

export const SITE_INSPECTION_LOCATIONS_BY_PARTNER: Record<string, string[]> = {
  다인스틸: ["P5", "P9", "P10"],
  나로스틸: ["C1", "P1", "P7", "P8"],
  세현스틸: ["SL2", "SL5", "SCP1", "SCP2", "1공무", "2공무", "1품질", "2품질"],
  에스로지스: ["1공장 출하", "2공장 출하", "지게차"],
};

export function getSiteInspectionLocations(partner?: string): string[] {
  const p = (partner || "").trim();
  const keys = Object.keys(SITE_INSPECTION_LOCATIONS_BY_PARTNER);
  for (let i = 0; i < keys.length; i++) {
    if (p.indexOf(keys[i]) !== -1) {
      return SITE_INSPECTION_LOCATIONS_BY_PARTNER[keys[i]];
    }
  }
  return ["현장 1구역", "현장 2구역"];
}

export function createDefaultSiteInspectionCheckRows(): SiteInspectionCheckRow72[] {
  const defs: { category: SiteInspectionCheckRow72["category"]; itemText: string }[] = [
    { category: "안전위생", itemText: "근로자 건강상태 유무" },
    { category: "안전위생", itemText: "혹한기(방한), 혹서기(물, 소금섭취 등) 대비 유무" },
    { category: "작업환경", itemText: "현장 정리정돈 상태 (Panel청결유무, Cable 정리, 치공구 정리)" },
    { category: "작업환경", itemText: "통로 확보 상태" },
    { category: "작업환경", itemText: "조명 확보 상태" },
    { category: "작업환경", itemText: "소화기 비치 상태" },
    { category: "작업안전", itemText: "안전모, 안전화, 장갑 등 보호구 착용" },
    { category: "작업안전", itemText: "작업 전 이상 유무 점검 실시" },
    { category: "작업안전", itemText: "경보장치 정상 작동" },
    { category: "작업안전", itemText: "작업반경 내 출입통제 실시" },
    { category: "작업안전", itemText: "정격하중 초과 작업 여부" },
    { category: "작업안전", itemText: "제품 적재 높이 적정 여부" },
    { category: "작업안전", itemText: "기타 재해 발생 위험 요소" },
  ];
  return defs.map((d) => ({
    id: createEvalRowId("chk"),
    category: d.category,
    itemText: d.itemText,
    results: {},
  }));
}

export function createDefaultSiteInspectionSheet(
  partner: string,
  inspectorName = "",
  inspectionDate = getTodayYmd()
): SiteInspectionMonthlySheet72 {
  const locNames = getSiteInspectionLocations(partner);
  return {
    id: createEvalRowId("insp_sheet"),
    inspectionDate,
    partnerName: partner,
    inspectorName,
    locations: locNames.map((name, idx) => ({ id: `loc_${idx + 1}`, name })),
    checkRows: createDefaultSiteInspectionCheckRows(),
    specialNote: "",
    photos: [],
  };
}

export function createDefaultSiteInspectionDoc(): SiteInspectionDoc72 {
  return { rows: [], monthlySheets: [] };
}

export function createDefaultEmergencyEduDoc(): EmergencyEduDoc112 {
  return { rows: [] };
}

export function createInitialDocPayloads(
  partner: string,
  evalYear: number,
  ceoName = ""
): EvalDocPayloads {
  return {
    "1.1": createDefaultPolicyDoc(partner, ceoName),
"1.2": createDefaultEduPlanDoc(evalYear, partner, ceoName),
"2.1": createDefaultAppointmentDoc(evalYear),
    "2.2": createDefaultOrgChartDoc(partner, ceoName),
    "4.1": createDefaultEduResultDoc(),
    "6.1": createDefaultActivityLogDoc(),
    "7.2": createDefaultSiteInspectionDoc(),
    "11.1": createDefaultEmergencyDoc(),
    "11.2": createDefaultEmergencyEduDoc(),
    "12.1": createDefaultMachineDoc(),
    "15.1": createDefaultPpeDoc(),
    "17.2": createDefaultPreventionDoc(),
    "18.1": createDefaultAccidentHistoryDoc(evalYear),
  };
}

export function isEvalItemCompleted(
  code: string,
  checkStatuses: Record<string, EvalCheckEntry>
): boolean {
  const st = checkStatuses[code]?.status;
  return st === "보유" || st === "해당없음";
}

export interface EvalProgressSummary {
  completedCount: number;
  totalCount: number;
  pct: number;
  missingCount: number;
  bySection: Record<EvalSectionKey, { completed: number; total: number }>;
}

export function calculateEvalProgress(
  checkStatuses: Record<string, EvalCheckEntry>
): EvalProgressSummary {
  const bySection: Record<EvalSectionKey, { completed: number; total: number }> = {
    가: { completed: 0, total: 0 },
    나: { completed: 0, total: 0 },
    다: { completed: 0, total: 0 },
    라: { completed: 0, total: 0 },
  };

  let completedCount = 0;
  let missingCount = 0;

  for (const item of EVAL_ITEMS) {
    bySection[item.section].total += 1;
    const status = checkStatuses[item.code]?.status ?? item.defaultStatus;
    if (status === "보유" || status === "해당없음") {
      completedCount += 1;
      bySection[item.section].completed += 1;
    } else if (status === "미보유") {
      missingCount += 1;
    }
  }

  const totalCount = EVAL_ITEMS.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return { completedCount, totalCount, pct, missingCount, bySection };
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// 직전 반기 데이터 불러오기: 재사용 마스터 서류는 복사하고, 당기 실적 서류·보유체크는 초기화합니다.
export function carryOverPrevHalfData(
  prevPayloads: EvalDocPayloads,
  prevChecks: Record<string, EvalCheckEntry>,
  nextYear: number,
  partner = "",
  ceoName = ""
): {
  docPayloads: EvalDocPayloads;
  checkStatuses: Record<string, EvalCheckEntry>;
} {
  const basePayloads = createInitialDocPayloads(partner, nextYear, ceoName);
  const nextChecks = createInitialCheckStatuses();

  const nextPayloads: EvalDocPayloads = {
    ...basePayloads,
    "1.1": prevPayloads["1.1"] ? deepClone(prevPayloads["1.1"]) : basePayloads["1.1"],
"1.2": (() => {
      const prevEdu = prevPayloads["1.2"];
      if (!prevEdu) return basePayloads["1.2"];
      const cloned = deepClone(prevEdu);
      if (cloned.planV2 && Array.isArray(cloned.planV2.items)) {
        const isNewYear = cloned.planV2.planYear !== nextYear;
        return {
          ...cloned,
          planYear: nextYear,
          planV2: {
            ...cloned.planV2,
            planYear: nextYear,
writtenDate: isNewYear
              ? `${nextYear}-01-02`
              : cloned.planV2.writtenDate,
            items: isNewYear
              ? cloned.planV2.items.map((it) => ({
                  ...it,
                  completedMonths: [],
                  monthActualDates: {},
                  monthSessions: {},
                  actualDate: "",
                }))
              : cloned.planV2.items,
          },
        };
      }
      return { ...cloned, planYear: nextYear };
    })(),
"2.1": prevPayloads["2.1"]
      ? {
          rows: (deepClone(prevPayloads["2.1"]).rows || []).map((r) => ({
            ...r,
            appointedDate:
              r.appointedDate &&
              r.appointedDate.slice(0, 4) === String(nextYear)
                ? r.appointedDate
                : `${nextYear}-01-01`,
            duty:
              r.duty !== undefined ? r.duty : getDefaultDutyForRole(r.role),
          })),
        }
      : basePayloads["2.1"],
    "2.2": prevPayloads["2.2"] ? deepClone(prevPayloads["2.2"]) : basePayloads["2.2"],
    "4.1": createDefaultEduResultDoc(),
    "6.1": createDefaultActivityLogDoc(),
    "7.2": createDefaultSiteInspectionDoc(),
    "11.1": prevPayloads["11.1"] ? deepClone(prevPayloads["11.1"]) : basePayloads["11.1"],
    "11.2": createDefaultEmergencyEduDoc(),
    "15.1": prevPayloads["15.1"]
      ? {
          rows: prevPayloads["15.1"].rows.map((r) => ({
            ...r,
            id: createEvalRowId("ppe"),
            issuedDate: "",
            quantity: "",
          })),
        }
      : basePayloads["15.1"],
  };

  // 직전 반기 비고 메모는 재사용 서류 항목만 승계
  const reusableCheckCodes = ["1.1", "1.2", "2.1", "2.2", "11.1"];
  for (const code of reusableCheckCodes) {
    if (prevChecks[code]?.memo) {
      nextChecks[code] = {
        status: nextChecks[code].status,
        memo: prevChecks[code].memo,
      };
    }
  }

  return { docPayloads: nextPayloads, checkStatuses: nextChecks };
}