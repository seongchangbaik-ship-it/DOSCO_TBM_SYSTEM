export type EduPlanCategory = "법정교육" | "전문화교육" | "기타교육";
export type EduPlanLayout = "monthly" | "summary";
export type EduPlanApprovalMode = "2" | "4";

export interface EduPlanV2Item {
  id: string;
  enabled: boolean;
  category: EduPlanCategory;
  name: string;
  shortName: string;
  necessity: string;
  provider: string;
  layout: EduPlanLayout;
  hoursNote: string;
  target: string;
  location: string;
  content: string;
  goalTarget: string;
  plannedMonths: number[];
  onDemand: boolean;
  plannedNote: string;
  completedMonths: number[];
  monthActualDates: Record<string, string>;
  monthContents: Record<string, string>;
  actualDate: string;
}

export interface EduPlanV2Data {
  planYear: number;
  department: string;
  authorName: string;
  writtenDate: string;
  approvalMode: EduPlanApprovalMode;
  includeCoverOnPrint: boolean;
  items: EduPlanV2Item[];
}

export interface EduSyncSourceRow {
  eduDate: string;
  eduType: string;
}

function getTodayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function createEduPlanV2ItemId(): string {
  return `ep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const ALL_MONTHS: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function createDefaultEduPlanV2Items(): EduPlanV2Item[] {
  return [
{
      id: "edu_regular",
      enabled: true,
      category: "법정교육",
      name: "근로자 정기안전보건교육",
      shortName: "근로자 정기교육",
      necessity: "산업안전보건법에 의한 법정교육",
      provider: "대한산업안전협회",
      layout: "monthly",
      hoursNote: "반기별 6시간 [월1시간] 이상",
      target: "전직원",
      location: "사무실",
      content: "근로자 정기안전보건교육",
      goalTarget: "전원(100%)",
      plannedMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      onDemand: false,
      plannedNote: "",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {
        "1": "근로자 정기안전보건교육(1월)",
        "2": "근로자 정기안전보건교육(2월)",
        "3": "근로자 정기안전보건교육(3월)",
        "4": "근로자 정기안전보건교육(4월)",
        "5": "근로자 정기안전보건교육(5월)",
        "6": "근로자 정기안전보건교육(6월)",
        "7": "근로자 정기안전보건교육(7월)",
        "8": "근로자 정기안전보건교육(8월)",
        "9": "근로자 정기안전보건교육(9월)",
        "10": "근로자 정기안전보건교육(10월)",
        "11": "근로자 정기안전보건교육(11월)",
        "12": "근로자 정기안전보건교육(12월)",
      },
      actualDate: "",
    },
    {
      id: "edu_newhire",
      enabled: true,
      category: "법정교육",
      name: "신규채용 시 안전보건교육",
      shortName: "신규채용 시 교육",
      necessity: "산업안전보건법에 의한 법정교육",
      provider: "자체",
      layout: "monthly",
      hoursNote: "8시간 이상",
      target: "신규채용자 (발생 시)",
      location: "회의실/현장",
      content: "신규채용자 안전보건교육",
      goalTarget: "전원(100%)",
      plannedMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      onDemand: true,
      plannedNote: "",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      actualDate: "",
    },
    {
      id: "edu_supervisor",
      enabled: true,
      category: "법정교육",
      name: "관리감독자 안전보건교육",
      shortName: "관리감독자 교육",
      necessity: "산업안전보건법에 의한 법정교육",
      provider: "한국산업안전협회",
      layout: "summary",
      hoursNote: "",
      target: "관리감독자",
      location: "교육기관",
      content: "관리감독자의 역할, 산업안전보건법",
      goalTarget: "전원(100%)",
      plannedMonths: [12],
      onDemand: false,
      plannedNote: "",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      actualDate: "",
    },
    {
      id: "edu_fire",
      enabled: true,
      category: "기타교육",
      name: "화재예방교육",
      shortName: "화재예방 훈련",
      necessity: "화재 비상 시 대처능력 향상",
      provider: "자체",
      layout: "summary",
      hoursNote: "",
      target: "전사원",
      location: "현장",
      content: "화재예방 및 비상 대피 훈련",
      goalTarget: "전원(100%)",
      plannedMonths: [9],
      onDemand: false,
      plannedNote: "",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      actualDate: "",
    },
    {
      id: "edu_manager",
      enabled: true,
      category: "법정교육",
      name: "관리책임자 직무교육",
      shortName: "관리책임자 직무교육",
      necessity: "산업안전보건법에 의한 법정교육",
      provider: "외부교육",
      layout: "summary",
      hoursNote: "",
      target: "안전보건관리책임자",
      location: "비대면교육",
      content: "안전보건관리책임자 직무교육",
      goalTarget: "전원(100%)",
      plannedMonths: [],
      onDemand: true,
      plannedNote: "대상 시",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      actualDate: "",
    },
    {
      id: "edu_special",
      enabled: true,
      category: "법정교육",
      name: "특별교육",
      shortName: "특별교육",
      necessity: "중량물취급 외 특별교육사항",
      provider: "자체",
      layout: "monthly",
      hoursNote: "16시간 이상",
      target: "특별교육 대상자 (발생 시)",
      location: "회의실/현장",
      content: "유해·위험작업 특별안전보건교육",
      goalTarget: "전원(100%)",
      plannedMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      onDemand: true,
      plannedNote: "",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      actualDate: "",
    },
    {
      id: "edu_risk",
      enabled: true,
      category: "전문화교육",
      name: "위험성평가 담당자교육",
      shortName: "위험성평가 교육",
      necessity: "위험성평가 실시",
      provider: "외부교육",
      layout: "summary",
      hoursNote: "",
      target: "담당 대상자",
      location: "외부",
      content: "위험성평가 담당자 교육",
      goalTarget: "전원(100%)",
      plannedMonths: [2],
      onDemand: false,
      plannedNote: "2월 중",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      actualDate: "",
    },
    {
      id: "edu_msds",
      enabled: true,
      category: "법정교육",
      name: "MSDS 교육",
      shortName: "물질안전보건자료 교육",
      necessity: "유해·위험 화학물질 취급 근로자 법정교육",
      provider: "자체",
      layout: "summary",
      hoursNote: "2시간 이상",
      target: "유해물질 취급 근로자",
      location: "회의실",
      content: "물질안전보건자료(MSDS) 교육",
      goalTarget: "전원(100%)",
      plannedMonths: [],
      onDemand: true,
      plannedNote: "해당월",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      actualDate: "",
    },
  ];
}

export function createDefaultEduPlanV2(
  evalYear: number,
  authorName = ""
): EduPlanV2Data {
  return {
    planYear: evalYear,
    department: "안전보건담당",
    authorName,
    writtenDate: getTodayYmd(),
    approvalMode: "2",
    includeCoverOnPrint: false,
    items: createDefaultEduPlanV2Items(),
  };
}

export function cloneEduPlanV2(data: EduPlanV2Data): EduPlanV2Data {
  return {
    ...data,
    items: (data.items || []).map((it) => ({
      ...it,
      plannedMonths: [...(it.plannedMonths || [])],
      completedMonths: [...(it.completedMonths || [])],
      monthActualDates: { ...(it.monthActualDates || {}) },
      monthContents: { ...(it.monthContents || {}) },
    })),
  };
}

export function formatPlannedMonthsLabel(item: EduPlanV2Item): string {
  if ((item.plannedNote || "").trim()) return item.plannedNote.trim();
  const ms = [...(item.plannedMonths || [])].sort((a, b) => a - b);
  if (ms.length === 12) return item.onDemand ? "연중(발생 시)" : "매월";
  if (ms.length > 0) return ms.map((m) => `${m}월`).join(", ");
  return item.onDemand ? "발생 시" : "-";
}

function parseMonthAndMmdd(
  ymd: string
): { month: number; mmdd: string; full: string } | null {
  const trimmed = (ymd || "").trim();
  const parts = trimmed.split("-");
  if (parts.length !== 3) return null;
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!m || m < 1 || m > 12 || !d || d < 1 || d > 31) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { month: m, mmdd: `${pad(m)}/${pad(d)}`, full: trimmed };
}

function matchItemIndexForRecord(
  items: EduPlanV2Item[],
  eduType: string,
  fromEmergency: boolean
): number {
  const raw = (eduType || "").trim();
  const lower = raw.toLowerCase();

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it.enabled) continue;
    const nm = (it.name || "").toLowerCase();

    if (fromEmergency) {
      if (
        nm.indexOf("화재") !== -1 ||
        nm.indexOf("비상") !== -1 ||
        nm.indexOf("대피") !== -1
      ) {
        return i;
      }
      continue;
    }

    if (lower.indexOf("관리감독") !== -1 && nm.indexOf("관리감독") !== -1) {
      return i;
    }
    if (lower.indexOf("관리책임") !== -1 && nm.indexOf("관리책임") !== -1) {
      return i;
    }
    if (
      (lower.indexOf("채용") !== -1 || lower.indexOf("신규") !== -1) &&
      (nm.indexOf("신규") !== -1 || nm.indexOf("채용") !== -1)
    ) {
      return i;
    }
    if (lower.indexOf("정기") !== -1 && nm.indexOf("정기") !== -1) {
      return i;
    }
    if (lower.indexOf("특별") !== -1 && nm.indexOf("특별") !== -1) {
      return i;
    }
    if (
      (lower.indexOf("msds") !== -1 || lower.indexOf("물질안전") !== -1) &&
      (nm.indexOf("msds") !== -1 || nm.indexOf("물질안전") !== -1)
    ) {
      return i;
    }
    if (lower.indexOf("위험성") !== -1 && nm.indexOf("위험성") !== -1) {
      return i;
    }
    if (
      (lower.indexOf("화재") !== -1 ||
        lower.indexOf("비상") !== -1 ||
        lower.indexOf("소화") !== -1 ||
        lower.indexOf("대피") !== -1) &&
      (nm.indexOf("화재") !== -1 || nm.indexOf("비상") !== -1)
    ) {
      return i;
    }
  }

  return -1;
}

export function syncActualDatesFromRecords(
  current: EduPlanV2Data,
  eduRows41: EduSyncSourceRow[],
  emergencyRows112: EduSyncSourceRow[]
): { next: EduPlanV2Data; syncedCount: number } {
  const next = cloneEduPlanV2(current);
  let syncedCount = 0;

  function applyRecord(row: EduSyncSourceRow, fromEmergency: boolean) {
    const parsed = parseMonthAndMmdd(row.eduDate);
    if (!parsed) return;
    const idx = matchItemIndexForRecord(
      next.items,
      row.eduType,
      fromEmergency
    );
    if (idx === -1) return;

    const item = next.items[idx];
    if (item.completedMonths.indexOf(parsed.month) === -1) {
      item.completedMonths.push(parsed.month);
      item.completedMonths.sort((a, b) => a - b);
    }

    const mKey = String(parsed.month);
    const prevMmdd = (item.monthActualDates[mKey] || "").trim();
    const mmddList = prevMmdd ? prevMmdd.split(",").map((s) => s.trim()) : [];
    if (mmddList.indexOf(parsed.mmdd) === -1) {
      mmddList.push(parsed.mmdd);
      mmddList.sort();
      item.monthActualDates[mKey] = mmddList.join(", ");
    }

    const prevActual = (item.actualDate || "").trim();
    const actualList = prevActual
      ? prevActual.split(",").map((s) => s.trim())
      : [];
    if (actualList.indexOf(parsed.full) === -1) {
      actualList.push(parsed.full);
      actualList.sort();
      item.actualDate = actualList.join(", ");
    }

    syncedCount += 1;
  }

  for (let i = 0; i < eduRows41.length; i++) {
    applyRecord(eduRows41[i], false);
  }
  for (let j = 0; j < emergencyRows112.length; j++) {
    applyRecord(emergencyRows112[j], true);
  }

  return { next, syncedCount };
}