export type EduPlanCategory = "법정교육" | "전문화교육" | "기타교육";
export type EduPlanLayout = "monthly" | "summary";
export type EduPlanApprovalMode = "2" | "4";

export interface EduPlanMonthSession {
  day: string;
  content: string;
  totalCount?: string;
  doneCount?: string;
  attendees?: string;
  rate?: string;
  note?: string;
}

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
  monthSessions?: Record<string, EduPlanMonthSession[]>;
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
  attendees?: string;
}

export const DEFAULT_EDU_AUTHORS_BY_PARTNER: Record<string, string> = {
  다인스틸: "유정호",
  나로스틸: "홍정원",
  세현스틸: "박필광",
  에스로지스: "박선영",
};

export function getDefaultEduAuthor(partner?: string): string {
  const key = (partner || "").trim();
  return DEFAULT_EDU_AUTHORS_BY_PARTNER[key] || "";
}

export function createEduPlanV2ItemId(): string {
  return `ep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const ALL_MONTHS: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function formatEduDayShort(rawDay: string): string {
  const s = (rawDay || "").trim();
  if (!s) return "";
  if (/^\d{1,2}$/.test(s)) return `${Number(s)}일`;
  if (/^\d{1,2}\s*일$/.test(s)) return `${Number(s.replace(/\D/g, ""))}일`;
  const ymd = s.match(/^\d{4}[-./]\d{1,2}[-./](\d{1,2})$/);
  if (ymd) return `${Number(ymd[1])}일`;
  const md = s.match(/^\d{1,2}[-/]\s*(\d{1,2})$/);
  if (md) return `${Number(md[1])}일`;
  const km = s.match(/^\d{1,2}\s*월\s*(\d{1,2})\s*일?$/);
  if (km) return `${Number(km[1])}일`;
  return s;
}

export function formatEduDayLabel(month: number, rawDay: string): string {
  const short = formatEduDayShort(rawDay);
  if (!short) return `${month}월 완료`;
  if (short.indexOf("월") !== -1) return short;
  return `${month}월 ${short}`;
}

export function formatEduAttendeesLabel(raw?: string): string {
  const s = (raw || "").trim();
  if (!s) return "";
  if (/^\d+$/.test(s)) return `${s}명`;
  if (/^\d+\s*\/\s*\d+$/.test(s)) return `${s.replace(/\s+/g, "")}명`;
  return s;
}

export function formatEduRateLabel(raw?: string): string {
  const s = (raw || "").trim();
  if (!s) return "";
  if (/^\d+(\.\d+)?$/.test(s)) return `${s}%`;
  return s;
}

export function calcEduCompletionRate(
  totalRaw?: string,
  doneRaw?: string
): string {
  const tStr = (totalRaw || "").replace(/[^\d]/g, "");
  const dStr = (doneRaw || "").replace(/[^\d]/g, "");
  if (!tStr || !dStr) return "";
  const total = Number(tStr);
  const done = Number(dStr);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(done)) {
    return "";
  }
  const pct = Math.round((done / total) * 100);
  const adjusted = done < total && pct === 100 ? 99 : pct;
  return `${adjusted}%`;
}

export function buildEduAttendeesText(
  totalRaw?: string,
  doneRaw?: string,
  fallback?: string
): string {
  const tStr = (totalRaw || "").replace(/[^\d]/g, "");
  const dStr = (doneRaw || "").replace(/[^\d]/g, "");
  if (dStr && tStr) return `${dStr}/${tStr}명`;
  if (dStr) return `${dStr}명`;
  if (tStr) return "";
  return formatEduAttendeesLabel(fallback);
}

export function parseEduAttendeesCounts(
  rawAttendees?: string,
  rawRate?: string
): { totalCount: string; doneCount: string } {
  const att = (rawAttendees || "").trim();
  const frac = att.match(/^(\d+)\s*\/\s*(\d+)\s*명?$/);
  if (frac) {
    return { doneCount: frac[1], totalCount: frac[2] };
  }
  const single = att.match(/^(\d+)\s*명?$/);
  if (single) {
    const cleanRate = (rawRate || "").replace(/%/g, "").trim();
    return {
      doneCount: single[1],
      totalCount: cleanRate === "100" ? single[1] : "",
    };
  }
  return { totalCount: "", doneCount: "" };
}

export function isEduRateIncomplete(raw?: string): boolean {
  const s = (raw || "").trim().replace(/%/g, "").trim();
  if (!s) return false;
  const num = Number(s);
  return Number.isFinite(num) && num < 100;
}

export function getMonthSessions(
  item: EduPlanV2Item,
  month: number
): EduPlanMonthSession[] {
  const mKey = String(month);
  const existing = item.monthSessions?.[mKey];
  if (Array.isArray(existing) && existing.length > 0) {
    return existing.map((s) => {
      const hasSplitFields =
        s.totalCount !== undefined || s.doneCount !== undefined;
      const parsed = hasSplitFields
        ? {
            totalCount: (s.totalCount || "").replace(/[^\d]/g, ""),
            doneCount: (s.doneCount || "").replace(/[^\d]/g, ""),
          }
        : parseEduAttendeesCounts(s.attendees, s.rate);
      const autoRate = calcEduCompletionRate(
        parsed.totalCount,
        parsed.doneCount
      );
      const resolvedRate = hasSplitFields
        ? autoRate
        : autoRate || formatEduRateLabel(s.rate);
      const resolvedAttendees = hasSplitFields
        ? buildEduAttendeesText(parsed.totalCount, parsed.doneCount)
        : buildEduAttendeesText(
            parsed.totalCount,
            parsed.doneCount,
            s.attendees
          );

      return {
        day: s.day || "",
        content: s.content || "",
        totalCount: parsed.totalCount,
        doneCount: parsed.doneCount,
        attendees: resolvedAttendees,
        rate: resolvedRate,
        note: s.note || "",
      };
    });
  }
  const legacyDateRaw = (item.monthActualDates?.[mKey] || "").trim();
  const legacyContent = item.monthContents?.[mKey] || "";
  if (legacyDateRaw) {
    const parts = legacyDateRaw
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts.map((p, idx) => ({
        day: formatEduDayShort(p),
        content: idx === 0 ? legacyContent : "",
        totalCount: "",
        doneCount: "",
        attendees: "",
        rate: "",
        note: "",
      }));
    }
  }
  return [
    {
      day: "",
      content: legacyContent,
      totalCount: "",
      doneCount: "",
      attendees: "",
      rate: "",
      note: "",
    },
  ];
}

export function summarizeMonthDates(sessions: EduPlanMonthSession[]): string {
  return sessions
    .map((s) => formatEduDayShort(s.day))
    .filter(Boolean)
    .join(", ");
}

export function createDefaultEduPlanV2Items(): EduPlanV2Item[] {
  return [
    {
      id: "edu_regular",
      enabled: true,
      category: "법정교육",
      name: "근로자 정기안전보건교육",
      shortName: "근로자 정기교육",
      necessity: "산업안전보건법에 의한 법정교육",
      provider: "자체",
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
      monthSessions: {},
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
      monthSessions: {},
      actualDate: "",
    },
    {
      id: "edu_supervisor",
      enabled: true,
      category: "법정교육",
      name: "관리감독자 안전보건교육",
      shortName: "관리감독자 교육",
      necessity: "산업안전보건법에 의한 법정교육",
      provider: "자체",
      layout: "summary",
      hoursNote: "",
      target: "관리감독자",
      location: "교육기관",
      content: "관리감독자의 역할, 산업안전보건법",
      goalTarget: "전원(100%)",
      plannedMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      onDemand: false,
      plannedNote: "",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      monthSessions: {},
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
      monthSessions: {},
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
      monthSessions: {},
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
      plannedMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      onDemand: false,
      plannedNote: "",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      monthSessions: {},
      actualDate: "",
    },
  ];
}

export function createDefaultEduPlanV2(
  evalYear: number,
  authorName = "",
  partner = ""
): EduPlanV2Data {
  const cleanPartner = (partner || "").trim();
  const resolvedAuthor =
    getDefaultEduAuthor(cleanPartner) || (authorName || "").trim();
  return {
    planYear: evalYear,
    department: cleanPartner || "안전보건담당",
    authorName: resolvedAuthor,
    writtenDate: `${evalYear}-01-02`,
    approvalMode: "2",
    includeCoverOnPrint: false,
    items: createDefaultEduPlanV2Items(),
  };
}

export function cloneEduPlanV2(data: EduPlanV2Data): EduPlanV2Data {
  return {
    ...data,
    items: (data.items || []).map((it) => {
      const clonedSessions: Record<string, EduPlanMonthSession[]> = {};
      if (it.monthSessions) {
        const keys = Object.keys(it.monthSessions);
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
clonedSessions[k] = (it.monthSessions[k] || []).map((s) => ({
            day: s.day || "",
            content: s.content || "",
            totalCount: s.totalCount,
            doneCount: s.doneCount,
            attendees: s.attendees || "",
            rate: s.rate || "",
            note: s.note || "",
          }));
        }
      }
      return {
        ...it,
        plannedMonths: [...(it.plannedMonths || [])],
        completedMonths: [...(it.completedMonths || [])],
        monthActualDates: { ...(it.monthActualDates || {}) },
        monthContents: { ...(it.monthContents || {}) },
        monthSessions: clonedSessions,
      };
    }),
  };
}

export function formatPlannedMonthsLabel(item: EduPlanV2Item): string {
  if ((item.plannedNote || "").trim()) return item.plannedNote.trim();
  const ms = [...(item.plannedMonths || [])].sort((a, b) => a - b);
  if (ms.length === 12) return item.onDemand ? "연중(발생 시)" : "매월";
  if (ms.length > 0) return ms.map((m) => `${m}월`).join(", ");
  return item.onDemand ? "발생 시" : "-";
}

function parseMonthAndDay(
  ymd: string
): { month: number; dayText: string; full: string } | null {
  const trimmed = (ymd || "").trim();
  const parts = trimmed.split("-");
  if (parts.length !== 3) return null;
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!m || m < 1 || m > 12 || !d || d < 1 || d > 31) return null;
  return { month: m, dayText: `${d}일`, full: trimmed };
}

function matchItemIndexForRecord(
  items: EduPlanV2Item[],
  eduType: string,
  fromEmergency: boolean
): number {
  const lower = (eduType || "").trim().toLowerCase();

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
    const parsed = parseMonthAndDay(row.eduDate);
    if (!parsed) return;
    const idx = matchItemIndexForRecord(
      next.items,
      row.eduType,
      fromEmergency
    );
    if (idx === -1) return;

    const item = next.items[idx];
    const mKey = String(parsed.month);
    const alreadyDone = item.completedMonths.indexOf(parsed.month) !== -1;
    const sessions = alreadyDone
      ? getMonthSessions(item, parsed.month)
      : [];

    const exists = sessions.some(
      (s) => formatEduDayShort(s.day) === parsed.dayText
    );
if (!exists) {
      const syncedAttendees = formatEduAttendeesLabel(row.attendees);
      const emptyIdx = sessions.findIndex((s) => !s.day.trim());
      if (emptyIdx !== -1) {
        sessions[emptyIdx] = {
          ...sessions[emptyIdx],
          day: parsed.dayText,
          content:
            sessions[emptyIdx].content ||
            item.monthContents?.[mKey] ||
            item.content ||
            "",
          attendees: sessions[emptyIdx].attendees || syncedAttendees,
        };
      } else {
        sessions.push({
          day: parsed.dayText,
          content:
            sessions.length === 0
              ? item.monthContents?.[mKey] || item.content || ""
              : item.content || "",
          attendees: syncedAttendees,
          rate: "",
          note: "",
        });
      }
    }

    if (!alreadyDone) {
      item.completedMonths.push(parsed.month);
      item.completedMonths.sort((a, b) => a - b);
    }

    item.monthSessions = {
      ...(item.monthSessions || {}),
      [mKey]: sessions,
    };
    item.monthActualDates = {
      ...(item.monthActualDates || {}),
      [mKey]: summarizeMonthDates(sessions),
    };
    if (sessions[0]?.content) {
      item.monthContents = {
        ...(item.monthContents || {}),
        [mKey]: sessions[0].content,
      };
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