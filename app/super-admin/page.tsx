"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";
import RiskAssessmentAdminTab from "@/components/RiskAssessmentAdminTab";
import WorkEnvAdminTab from "@/components/WorkEnvAdminTab";
import PartnerEvalAdminTab from "@/components/PartnerEvalAdminTab";
import {
  INITIAL_MACHINERY_SEED,
  MachineryLedgerPrintSheets,
  type EvalMachineryItem,
} from "@/lib/partnerEvalMachinery";

type PlantKey = "광양 공장" | "광양 제2공장";
type PartnerKey = "다인스틸" | "나로스틸" | "세현스틸" | "에스로지스";
type InspectionResultKey = "불량" | "미흡" | "양호";
type StatusKey = "미개선" | "개선중" | "개선완료";
type TabKey =
  | "register"
  | "daily"
  | "monthly"
  | "risk"
  | "work_env"
  | "partner_eval"
  | "machinery";

const RESULT_SYMBOL_MAP: Record<InspectionResultKey, "X" | "△" | "○"> = {
  불량: "X",
  미흡: "△",
  양호: "○",
};

type PatrolItemRow = {
  id: string;
  inspection_date: string;
  plant: PlantKey;
  line_name: string;
  partner: string;
  category: string;
  check_item: string;
  finding_text: string;
  action_text: string;
  inspection_result?: InspectionResultKey;
  status: StatusKey;
  before_photo_url: string;
  after_photo_url: string;
  created_at: string;
};

function resolveItemResult(row: PatrolItemRow): InspectionResultKey {
  if (
    row.inspection_result === "불량" ||
    row.inspection_result === "미흡" ||
    row.inspection_result === "양호"
  ) {
    return row.inspection_result;
  }
  return "미흡";
}

const PLANTS: { key: PlantKey; fullTitle: string }[] = [
  { key: "광양 공장", fullTitle: "동아스틸(주) 광양 공장" },
  { key: "광양 제2공장", fullTitle: "동아스틸(주) 광양 제2공장" },
];

const PARTNERS: PartnerKey[] = [
  "다인스틸",
  "나로스틸",
  "세현스틸",
  "에스로지스",
];

const PLANT_PARTNER_LINES: Record<PlantKey, Record<PartnerKey, string[]>> = {
  "광양 공장": {
    다인스틸: ["P5"],
    세현스틸: ["SL2", "SCP1", "1공무", "1품질"],
    나로스틸: [],
    에스로지스: ["1출하", "지게차"],
  },
  "광양 제2공장": {
    다인스틸: ["P9", "P10"],
    나로스틸: ["P1", "P7", "P8"],
    세현스틸: ["SL5", "SCP2", "2공무", "2품질"],
    에스로지스: ["2출하", "지게차"],
  },
};

const INSPECTOR_PRESETS = ["백승창", "박일동"] as const;

const PLANT_SHEET_LABELS: Record<PlantKey, string> = {
  "광양 공장": "동아스틸 제1공장",
  "광양 제2공장": "동아스틸 제2공장",
};

const CHECKLIST_GROUPS: { category: string; items: string[] }[] = [
  {
    category: "안전위생",
    items: [
      "근로자 건강상태",
      "혹한기(방한), 혹서기(물, 소금섭취 등) 대비 여부",
    ],
  },
  {
    category: "작업환경",
    items: [
      "위험구간 안전펜스 설치 유무",
      "위험설비 안전커버 설치 유무",
      "현장 정리정돈 상태 / 불필요품 현장 방치",
      "비상정지장치 설치 유무",
      "크레인 훅 해지장치 설치 유무",
      "방재기기(소화기,비상방재기구 등) 비치여부",
      "물질안전보건자료 게시 및 소분용기 경고표지 부착",
    ],
  },
  {
    category: "작업안전",
    items: [
      "보호구 착용 여부",
      "중량물 작업 2인 1조 여부",
      "추락 위험 요소",
      "끼임 위험 요소",
      "부딪힘 위험 요소",
      "넘어짐, 미끄러움 위험요소",
      "크레인 작업 시 제품 정상 체결 및 슬링벨트 상태",
      "크레인 및 지게차 작업 시 주위 장애물 확인 여부",
      "전기재해방지 처치 여부",
      "용접, 그라인더 작업 시 안전 보호구 유무",
      "기타 재해발생 위험요소",
      "도급 금지 작업 여부",
    ],
  },
];

// 기존 DB 키(check_item)는 유지하면서 인쇄용 점검표에만 현장 세부 설명을 표시합니다.
const CHECKLIST_PRINT_LABELS: Record<string, string> = {
  "근로자 건강상태": "근로자 건강상태 이상 유무",
  "혹한기(방한), 혹서기(물, 소금섭취 등) 대비 여부":
    "혹한기(방한), 혹서기(물, 소금섭취 등) 대비 여부",
  "위험구간 안전펜스 설치 유무": "현장 위험구간 안전펜스 설치 여부",
  "위험설비 안전커버 설치 유무": "현장 위험설비 안전커버 설치 여부",
  "현장 정리정돈 상태 / 불필요품 현장 방치":
    "현장 정리정돈 상태 (Panel청결, Cable·치공구 정리, 불필요품 방치)",
  "비상정지장치 설치 유무": "비상정지장치 설치·작동 여부",
  "크레인 훅 해지장치 설치 유무": "크레인 훅 해지장치 설치 여부",
  "방재기기(소화기,비상방재기구 등) 비치여부":
    "방재기기(소화기, 비산방지포 등) 비치 여부",
  "물질안전보건자료 게시 및 소분용기 경고표지 부착":
    "MSDS 게시 및 소분용기 경고표지 부착 여부",
  "보호구 착용 여부":
    "작업에 맞는 보호구 착용 여부 (안전모, 귀마개, 보안경 등)",
  "중량물 작업 2인 1조 여부": "중량물 작업 시 2인 1조 작업 여부",
  "추락 위험 요소": "추락 위험 요소",
  "끼임 위험 요소":
    "끼임 위험 요소 (설비 Trouble 발생 시 전원차단·표찰게시 여부)",
  "부딪힘 위험 요소": "부딪힘 위험 요소",
  "넘어짐, 미끄러움 위험요소": "넘어짐·미끄러움 위험 요소",
  "크레인 작업 시 제품 정상 체결 및 슬링벨트 상태":
    "크레인 작업 시 제품 정상 체결 및 슬링벨트 상태",
  "크레인 및 지게차 작업 시 주위 장애물 확인 여부":
    "크레인 및 지게차 작업 시 주위 장애물 확인 여부",
  "전기재해방지 처치 여부":
    "전기재해방지 처치 여부 (차단기, 피복 상태 등)",
  "용접, 그라인더 작업 시 안전 보호구 유무":
    "용접·그라인더 작업 시 안전 보호구 착용 여부",
  "기타 재해발생 위험요소": "기타 재해 발생 위험 요소 (감전, 맞음 등)",
  "도급 금지 작업 여부":
    "도급 금지 작업 미실시 여부 (도금, 중금속, 허가대상물질 등)",
};

function formatKoreanDateWithDay(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = WEEKDAY_KO[getLocalDayOfWeek(ymd)] || "";
  return `${y}년 ${m}월 ${d}일 (${dow})`;
}

const PATROL_BUCKET = "patrol-photos";

function getTodayYmd() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getCurrentYm() {
  return getTodayYmd().slice(0, 7);
}

type ExcludedDateRow = {
  id: string;
  exclude_date: string;
  plant: "전체" | PlantKey;
  reason: string;
  note: string;
  created_at: string;
};

type ItemMemoEntry = {
  symbol?: "" | "○" | "△" | "X";
  note?: string;
};

type DailyNoteRow = {
  id: string;
  inspection_date: string;
  plant: PlantKey;
  inspector_override: string;
  extra_notes: string;
  worker_opinion: string;
  item_memos: Record<string, ItemMemoEntry> | null;
  updated_at: string;
};

function hasDailyNoteContent(n: DailyNoteRow | null | undefined): boolean {
  if (!n) return false;
  const hasMemo =
    Boolean(n.item_memos) &&
    Object.values(n.item_memos || {}).some(
(m) => Boolean(m?.symbol) || Boolean(m?.note?.trim())    );
  return Boolean(
    (n.inspector_override && n.inspector_override.trim()) ||
      (n.extra_notes && n.extra_notes.trim()) ||
      (n.worker_opinion && n.worker_opinion.trim()) ||
      hasMemo
  );
}

type DailySheetEntry = {
  date: string;
  weekdayLabel: string;
  plantObj: { key: PlantKey; fullTitle: string };
  mode: "auto" | "actual";
  inspectionKind: "regular" | "extra";
  kindLabel: string;
  items: PatrolItemRow[];
  dailyNote: DailyNoteRow | null;
  holidayOrExcludeLabel: string;
};

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];

const FIXED_SOLAR_HOLIDAYS: Record<string, string> = {
  "01-01": "신정",
  "03-01": "삼일절",
  "05-05": "어린이날",
  "06-06": "현충일",
  "08-15": "광복절",
  "10-03": "개천절",
  "10-09": "한글날",
  "12-25": "성탄절",
};

const SUBSTITUTE_ELIGIBLE_SOLAR = new Set([
  "03-01",
  "05-05",
  "08-15",
  "10-03",
  "10-09",
  "12-25",
]);

// 음력 공휴일·선거일 (필요 시 공식 달력과 대조 후 수정, 임시공휴일·회사휴무는 화면에서 등록)
const SPECIAL_HOLIDAY_MAP: Record<string, string> = {
  "2026-02-16": "설날 연휴",
  "2026-02-17": "설날",
  "2026-02-18": "설날 연휴",
  "2026-05-24": "부처님오신날",
  "2026-05-25": "부처님오신날 대체공휴일",
  "2026-06-03": "지방선거일",
  "2026-09-24": "추석 연휴",
  "2026-09-25": "추석",
  "2026-09-26": "추석 연휴",
};

function parseLocalYmd(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatLocalYmd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function shiftDaysYmd(ymd: string, diffDays: number): string {
  const d = parseLocalYmd(ymd);
  d.setDate(d.getDate() + diffDays);
  return formatLocalYmd(d);
}

function getLocalDayOfWeek(ymd: string): number {
  return parseLocalYmd(ymd).getDay();
}

function getBuiltinHolidayName(ymd: string): string | null {
  if (SPECIAL_HOLIDAY_MAP[ymd]) {
    return SPECIAL_HOLIDAY_MAP[ymd];
  }
  const mmdd = ymd.slice(5);
  if (FIXED_SOLAR_HOLIDAYS[mmdd]) {
    return FIXED_SOLAR_HOLIDAYS[mmdd];
  }
  // 토·일요일과 겹친 양력 법정공휴일의 월요일 대체공휴일 계산
  if (getLocalDayOfWeek(ymd) === 1) {
    const prev1Mmdd = shiftDaysYmd(ymd, -1).slice(5);
    if (SUBSTITUTE_ELIGIBLE_SOLAR.has(prev1Mmdd)) {
      return `${FIXED_SOLAR_HOLIDAYS[prev1Mmdd]} 대체공휴일`;
    }
    const prev2Mmdd = shiftDaysYmd(ymd, -2).slice(5);
    if (SUBSTITUTE_ELIGIBLE_SOLAR.has(prev2Mmdd)) {
      return `${FIXED_SOLAR_HOLIDAYS[prev2Mmdd]} 대체공휴일`;
    }
  }
  return null;
}

function enumerateDatesYmd(
  startYmd: string,
  endYmd: string,
  maxDays = 366
): { dates: string[]; truncated: boolean } {
  if (!startYmd || !endYmd || startYmd > endYmd) {
    return { dates: [], truncated: false };
  }
  const dates: string[] = [];
  const cursor = parseLocalYmd(startYmd);
  const end = parseLocalYmd(endYmd);
  let truncated = false;
  while (cursor <= end) {
    if (dates.length >= maxDays) {
      truncated = true;
      break;
    }
    dates.push(formatLocalYmd(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return { dates, truncated };
}

function getMonthRangeYmd(ym: string): { start: string; end: string } {
  const [y, m] = ym.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

function getWeekRangeYmd(baseYmd: string): { start: string; end: string } {
  const dow = getLocalDayOfWeek(baseYmd);
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const start = shiftDaysYmd(baseYmd, diffToMon);
  const end = shiftDaysYmd(start, 6);
  return { start, end };
}

async function resizeImageToBlob(
  file: File,
  maxWidth = 900,
  quality = 0.78
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("이미지 파일을 읽을 수 없습니다."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("이미지 로드 실패"));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("캔버스 초기화 실패"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error("이미지 압축 실패"));
          },
          "image/jpeg",
          quality
        );
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

async function uploadPatrolPhoto(file: File, prefix: string): Promise<string> {
  const compressed = await resizeImageToBlob(file, 900, 0.78);
  const path = `${prefix}/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}.jpg`;

  const { error } = await supabase.storage
    .from(PATROL_BUCKET)
    .upload(path, compressed, {
      upsert: true,
      contentType: "image/jpeg",
    });

  if (error) {
    throw new Error("사진 업로드 실패: " + error.message);
  }

  const { data } = supabase.storage.from(PATROL_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

async function removePatrolPhotoByUrl(url: string) {
  if (!url || !url.includes(`/${PATROL_BUCKET}/`)) return;
  const idx = url.indexOf(`/${PATROL_BUCKET}/`);
  const relPath = url.slice(idx + PATROL_BUCKET.length + 2).split("?")[0];
  if (relPath) {
    await supabase.storage.from(PATROL_BUCKET).remove([relPath]);
  }
}

function buildPatrolPhotoFilename(
  row: PatrolItemRow,
  kind: "before" | "after"
): string {
  const kindLabel = kind === "before" ? "개선전" : "개선후";
  const sanitize = (s: string) =>
    (s || "").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, "").trim();
  const parts = [
    sanitize(row.inspection_date),
    sanitize(row.plant),
    sanitize(row.partner),
    sanitize(row.line_name),
    kindLabel,
  ].filter(Boolean);
  return `${parts.join("_")}.jpg`;
}

async function downloadPatrolPhoto(url: string, filename: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
    alert(
      "자동 다운로드가 제한되어 새 창으로 원본 사진을 열었습니다.\nPC: 마우스 우클릭 → '다른 이름으로 이미지 저장'\n휴대폰: 사진을 길게 눌러 저장해 주세요."
    );
  }
}

function MachineryAdminSection() {
  const [rows, setRows] = useState<EvalMachineryItem[]>([]);
  const [plantFilter, setPlantFilter] = useState<"전체" | "1공장" | "2공장">("전체");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  const [newRow, setNewRow] = useState<EvalMachineryItem>({
    plant: "1공장",
    item_name: "천장주행크레인",
    model_no: "",
    capacity: "",
    cert_no: "",
    valid_until: "",
    location: "",
    note: "",
    sort_order: 999,
  });

  async function loadRows() {
    setLoading(true);
    const { data, error } = await supabase
      .from("eval_machinery_items")
      .select("*")
      .order("plant", { ascending: true })
      .order("sort_order", { ascending: true })
      .order("item_name", { ascending: true });
    setLoading(false);
    if (error) {
      setStatusMsg("조회 오류: " + error.message);
      return;
    }
    setRows((data || []) as EvalMachineryItem[]);
  }

  useEffect(() => {
    loadRows();
  }, []);

  async function handleSeedInitial() {
    if (
      !window.confirm(
        `초기 PDF 기준 기계기구 ${INITIAL_MACHINERY_SEED.length}건을 DB에 적재하시겠습니까?`
      )
    ) {
      return;
    }
    setLoading(true);
    const payload = INITIAL_MACHINERY_SEED.map((r) => ({
      plant: r.plant,
      item_name: r.item_name,
      model_no: r.model_no,
      capacity: r.capacity,
      cert_no: r.cert_no,
      valid_until: r.valid_until,
      location: r.location,
      note: r.note,
      sort_order: r.sort_order,
    }));
    const { error } = await supabase.from("eval_machinery_items").insert(payload);
    setLoading(false);
    if (error) {
      setStatusMsg("적재 실패: " + error.message);
      return;
    }
    setStatusMsg(`초기 데이터 ${payload.length}건이 적재되었습니다.`);
    await loadRows();
  }

  function handleFieldChange(
    idx: number,
    field: keyof EvalMachineryItem,
    value: string
  ) {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r))
    );
  }

  async function handleSaveRow(row: EvalMachineryItem) {
    if (!row.id) return;
    setSavingId(row.id);
    const { error } = await supabase
      .from("eval_machinery_items")
      .update({
        item_name: row.item_name.trim(),
        model_no: row.model_no.trim(),
        capacity: row.capacity.trim(),
        cert_no: row.cert_no.trim(),
        valid_until: row.valid_until.trim(),
        location: row.location.trim(),
        note: row.note.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);
    setSavingId(null);
    if (error) {
      alert("저장 실패: " + error.message);
      return;
    }
    setStatusMsg(
      `[${row.plant} · ${row.cert_no || row.model_no}] 검사일(${row.valid_until || "-"}) 저장 완료`
    );
  }

  async function handleAddRow(e: React.FormEvent) {
    e.preventDefault();
    if (!newRow.item_name.trim()) {
      alert("대상품명을 입력해 주세요.");
      return;
    }
    const maxSort = rows
      .filter((r) => r.plant === newRow.plant)
      .reduce((m, r) => Math.max(m, r.sort_order || 0), 0);
    const { error } = await supabase.from("eval_machinery_items").insert({
      plant: newRow.plant,
      item_name: newRow.item_name.trim(),
      model_no: newRow.model_no.trim(),
      capacity: newRow.capacity.trim(),
      cert_no: newRow.cert_no.trim(),
      valid_until: newRow.valid_until.trim(),
      location: newRow.location.trim(),
      note: newRow.note.trim(),
      sort_order: maxSort + 1,
    });
    if (error) {
      alert("추가 실패: " + error.message);
      return;
    }
    setNewRow({
      plant: newRow.plant,
      item_name: "천장주행크레인",
      model_no: "",
      capacity: "",
      cert_no: "",
      valid_until: "",
      location: "",
      note: "",
      sort_order: maxSort + 2,
    });
    setStatusMsg("새 기계기구가 추가되었습니다.");
    await loadRows();
  }

  async function handleDeleteRow(row: EvalMachineryItem) {
    if (!row.id) return;
    if (!window.confirm(`[${row.plant} · ${row.item_name} ${row.model_no}] 삭제할까요?`)) {
      return;
    }
    const { error } = await supabase
      .from("eval_machinery_items")
      .delete()
      .eq("id", row.id);
    if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    setStatusMsg("삭제되었습니다.");
  }

  const filtered = rows.filter((r) => {
    if (plantFilter !== "전체" && r.plant !== plantFilter) return false;
    const q = keyword.trim().toLowerCase();
    if (!q) return true;
    return (
      r.item_name.toLowerCase().includes(q) ||
      r.model_no.toLowerCase().includes(q) ||
      r.cert_no.toLowerCase().includes(q) ||
      r.location.toLowerCase().includes(q) ||
      r.valid_until.toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 10,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 17 }}>
              🏗️ 유해·위험 기계기구 보유 현황 관리 (1·2공장)
            </h2>
            <div className="muted" style={{ fontSize: 12.5 }}>
              검사일(유효기간)을 수정하고 저장하면 협력업체 화면 및 안전수준평가 13번 미리보기에 자동 반영됩니다.
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {rows.length === 0 && (
              <button
                type="button"
                className="btn"
                style={{ background: "#15803d", borderColor: "#15803d" }}
                onClick={handleSeedInitial}
              >
                📥 초기 PDF 데이터 일괄 적재 ({INITIAL_MACHINERY_SEED.length}건)
              </button>
            )}
            <button
              type="button"
              className="btn secondary"
              onClick={() => setShowPreview((v) => !v)}
            >
              {showPreview ? "목록 보기" : "🖨️ 인쇄 미리보기"}
            </button>
            <button type="button" className="btn secondary" onClick={loadRows}>
              새로고침
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            style={{
              background: "#f0fdf4",
              border: "1px solid #86efac",
              color: "#15803d",
              borderRadius: 8,
              padding: "8px 12px",
              fontSize: 12.5,
              fontWeight: 700,
              marginBottom: 10,
            }}
          >
            {statusMsg}
          </div>
        )}

        <form
          onSubmit={handleAddRow}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
            gap: 6,
            background: "#f8fafc",
            border: "1px solid #cbd5e1",
            borderRadius: 8,
            padding: 10,
            marginBottom: 12,
          }}
        >
          <select
            className="input"
            value={newRow.plant}
            onChange={(e) =>
              setNewRow((p) => ({ ...p, plant: e.target.value as "1공장" | "2공장" }))
            }
          >
            <option value="1공장">1공장</option>
            <option value="2공장">2공장</option>
          </select>
          <input
            className="input"
            placeholder="대상품 (예: 천장주행크레인)"
            value={newRow.item_name}
            onChange={(e) => setNewRow((p) => ({ ...p, item_name: e.target.value }))}
          />
          <input
            className="input"
            placeholder="형식번호"
            value={newRow.model_no}
            onChange={(e) => setNewRow((p) => ({ ...p, model_no: e.target.value }))}
          />
          <input
            className="input"
            placeholder="용량"
            value={newRow.capacity}
            onChange={(e) => setNewRow((p) => ({ ...p, capacity: e.target.value }))}
          />
          <input
            className="input"
            placeholder="최근합격번호"
            value={newRow.cert_no}
            onChange={(e) => setNewRow((p) => ({ ...p, cert_no: e.target.value }))}
          />
          <input
            className="input"
            placeholder="유효기간 (YYYY/MM/DD)"
            value={newRow.valid_until}
            onChange={(e) => setNewRow((p) => ({ ...p, valid_until: e.target.value }))}
          />
          <input
            className="input"
            placeholder="위치"
            value={newRow.location}
            onChange={(e) => setNewRow((p) => ({ ...p, location: e.target.value }))}
          />
          <button type="submit" className="btn" style={{ fontWeight: 800 }}>
            + 설비 추가
          </button>
        </form>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {(["전체", "1공장", "2공장"] as const).map((pk) => (
            <button
              key={pk}
              type="button"
              className={plantFilter === pk ? "btn" : "btn secondary"}
              style={{ padding: "5px 12px", fontSize: 12.5 }}
              onClick={() => setPlantFilter(pk)}
            >
              {pk}
            </button>
          ))}
          <input
            className="input"
            style={{ maxWidth: 260, padding: "5px 10px", fontSize: 12.5 }}
            placeholder="품명·형식·합격번호·위치·검사일 검색"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <span className="muted" style={{ alignSelf: "center", fontSize: 12.5 }}>
            총 {filtered.length}건
          </span>
        </div>

        {showPreview ? (
          <MachineryLedgerPrintSheets
            items={rows}
            partner={plantFilter === "2공장" ? "나로스틸 (2공장)" : "전체 (1·2공장)"}
            plant={
              plantFilter === "1공장"
                ? "광양 공장"
                : plantFilter === "2공장"
                ? "광양 제2공장"
                : "전체"
            }
            sheetBaseStyle={{
              background: "#ffffff",
              color: "#0f172a",
              width: "210mm",
              maxWidth: "100%",
              margin: "0 auto 16px auto",
              border: "1px solid #cbd5e1",
              borderRadius: 6,
            }}
          />
        ) : loading ? (
          <div className="empty">불러오는 중...</div>
        ) : (
          <div style={{ overflowX: "auto", maxHeight: 540, overflowY: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 880 }}>
              <thead>
                <tr style={{ background: "#f1f5f9", position: "sticky", top: 0 }}>
                  <th style={{ border: "1px solid #cbd5e1", padding: 6, width: 64 }}>공장</th>
                  <th style={{ border: "1px solid #cbd5e1", padding: 6, width: 135 }}>대상품</th>
                  <th style={{ border: "1px solid #cbd5e1", padding: 6, width: 135 }}>형식번호</th>
                  <th style={{ border: "1px solid #cbd5e1", padding: 6, width: 65 }}>용량</th>
                  <th style={{ border: "1px solid #cbd5e1", padding: 6, width: 135 }}>최근합격번호</th>
                  <th style={{ border: "1px solid #cbd5e1", padding: 6, width: 115 }}>유효기간(검사일)</th>
                  <th style={{ border: "1px solid #cbd5e1", padding: 6 }}>위치</th>
                  <th style={{ border: "1px solid #cbd5e1", padding: 6, width: 110 }}>관리</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const realIdx = rows.findIndex((x) => x === row);
                  return (
                    <tr key={row.id || `${row.plant}_${row.cert_no}_${realIdx}`}>
                      <td style={{ border: "1px solid #cbd5e1", padding: 4, textAlign: "center", fontWeight: 700 }}>
                        {row.plant}
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                        <input
                          className="input"
                          style={{ padding: "3px 6px", fontSize: 12 }}
                          value={row.item_name}
                          onChange={(e) => handleFieldChange(realIdx, "item_name", e.target.value)}
                        />
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                        <input
                          className="input"
                          style={{ padding: "3px 6px", fontSize: 12 }}
                          value={row.model_no}
                          onChange={(e) => handleFieldChange(realIdx, "model_no", e.target.value)}
                        />
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                        <input
                          className="input"
                          style={{ padding: "3px 6px", fontSize: 12 }}
                          value={row.capacity}
                          onChange={(e) => handleFieldChange(realIdx, "capacity", e.target.value)}
                        />
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                        <input
                          className="input"
                          style={{ padding: "3px 6px", fontSize: 12 }}
                          value={row.cert_no}
                          onChange={(e) => handleFieldChange(realIdx, "cert_no", e.target.value)}
                        />
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                        <input
                          className="input"
                          style={{ padding: "3px 6px", fontSize: 12, fontWeight: 700, borderColor: "#0f766e" }}
                          value={row.valid_until}
                          onChange={(e) => handleFieldChange(realIdx, "valid_until", e.target.value)}
                        />
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                        <input
                          className="input"
                          style={{ padding: "3px 6px", fontSize: 12 }}
                          value={row.location}
                          onChange={(e) => handleFieldChange(realIdx, "location", e.target.value)}
                        />
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: 4, textAlign: "center" }}>
                        <div style={{ display: "flex", gap: 4, justifyContent: "center" }}>
                          <button
                            type="button"
                            className="btn"
                            disabled={savingId === row.id}
                            style={{ padding: "3px 8px", fontSize: 11 }}
                            onClick={() => handleSaveRow(row)}
                          >
                            {savingId === row.id ? "..." : "저장"}
                          </button>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{ padding: "3px 6px", fontSize: 11, color: "#dc2626" }}
                            onClick={() => handleDeleteRow(row)}
                          >
                            삭제
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SuperAdminWorkspacePage() {
  // 본인(통합 관리자) 전용 인증 상태
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isOwnerAdmin, setIsOwnerAdmin] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

// 탭 및 데이터 상태
  const [activeTab, setActiveTab] = useState<TabKey>("register");
  const [items, setItems] = useState<PatrolItemRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");

// 1) 현장 즉시 지적 등록 폼 상태
  const [formDate, setFormDate] = useState(getTodayYmd());
  const [formPlant, setFormPlant] = useState<PlantKey>("광양 공장");
  const [formPartner, setFormPartner] = useState<string>("다인스틸");
  const [formCustomPartner, setFormCustomPartner] = useState("");
  const [formLineSelect, setFormLineSelect] = useState("");
  const [formCustomLine, setFormCustomLine] = useState("");
  const [formCategory, setFormCategory] = useState<string>("작업안전");
  const [formCheckItem, setFormCheckItem] = useState<string>("보호구 착용 여부");
const [formFinding, setFormFinding] = useState("");
const [formAction, setFormAction] = useState("");
  const [formResult, setFormResult] = useState<InspectionResultKey>("미흡");
  const [formStatus, setFormStatus] = useState<StatusKey>("개선중");
  const [formWorkerOpinion, setFormWorkerOpinion] = useState("");
  const [beforeFile, setBeforeFile] = useState<File | null>(null);
  const [afterFile, setAfterFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [editingItem, setEditingItem] = useState<PatrolItemRow | null>(null);
  const [removeExistingBefore, setRemoveExistingBefore] = useState(false);
  const [removeExistingAfter, setRemoveExistingAfter] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // 목록 필터 상태
  const [filterMonth, setFilterMonth] = useState(getCurrentYm());
  const [filterPlant, setFilterPlant] = useState<string>("전체");
  const [filterPartner, setFilterPartner] = useState<string>("전체");
const [filterStatus, setFilterStatus] = useState<string>("전체");
  const [uploadingAfterId, setUploadingAfterId] = useState<string | null>(null);
  const [downloadingPhotoKey, setDownloadingPhotoKey] = useState<string | null>(
    null
  );

// 2) 일일 순회점검 일지(기간 출력·월수금 자동 기본·공휴일 제외) 상태
  const [dailyStartDate, setDailyStartDate] = useState(
    () => `${getCurrentYm()}-01`
  );
  const [dailyEndDate, setDailyEndDate] = useState(getTodayYmd());
  const [dailyPrintTarget, setDailyPrintTarget] = useState<
    "all" | "광양 공장" | "광양 제2공장"
  >("all");
  const [dailyEntryFilter, setDailyEntryFilter] = useState<
    "all" | "regular" | "extra"
  >("all");
  const [dailySortOrder, setDailySortOrder] = useState<"asc" | "desc">("asc");
  const [includeSummaryCover, setIncludeSummaryCover] = useState(true);
const [includeApprovalBox, setIncludeApprovalBox] = useState(false);
  const [includePhotosOnPrint, setIncludePhotosOnPrint] = useState(false);
  const [skipFutureAutoDates, setSkipFutureAutoDates] = useState(true);
  const [inspectorSelect, setInspectorSelect] = useState<string>("백승창");
  const [customInspectorName, setCustomInspectorName] = useState<string>("");

const [dailyRangeItems, setDailyRangeItems] = useState<PatrolItemRow[]>([]);
  const [dailyRangeLoading, setDailyRangeLoading] = useState(false);

  const [dailyRangeNotes, setDailyRangeNotes] = useState<DailyNoteRow[]>([]);
  const [dailyNoteLoadError, setDailyNoteLoadError] = useState("");
  const [showDailyNoteModal, setShowDailyNoteModal] = useState(false);
  const [editingNoteDate, setEditingNoteDate] = useState(getTodayYmd());
  const [editingNotePlant, setEditingNotePlant] = useState<PlantKey>("광양 공장");
  const [noteModalLocked, setNoteModalLocked] = useState(true);
  const [noteDraftInspector, setNoteDraftInspector] = useState("");
  const [noteDraftExtra, setNoteDraftExtra] = useState("");
  const [noteDraftOpinion, setNoteDraftOpinion] = useState("");
  const [noteDraftItemMemos, setNoteDraftItemMemos] = useState<
    Record<string, ItemMemoEntry>
  >({});
const [savingDailyNote, setSavingDailyNote] = useState(false);
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);
  const [editingOpinionKey, setEditingOpinionKey] = useState<string | null>(
    null
  );
  const [inlineOpinionDraft, setInlineOpinionDraft] = useState("");
  const [savingInlineOpinion, setSavingInlineOpinion] = useState(false);

  const [excludedDates, setExcludedDates] = useState<ExcludedDateRow[]>([]);
  const [excludedLoadError, setExcludedLoadError] = useState("");
  const [showHolidayManager, setShowHolidayManager] = useState(false);
  const [newExcludeDate, setNewExcludeDate] = useState(getTodayYmd());
  const [newExcludePlant, setNewExcludePlant] = useState<"전체" | PlantKey>(
    "전체"
  );
  const [newExcludeReason, setNewExcludeReason] = useState("임시공휴일");
  const [newExcludeNote, setNewExcludeNote] = useState("");
  const [editingExcludeId, setEditingExcludeId] = useState<string | null>(null);
  const [savingExclude, setSavingExclude] = useState(false);

  // 3) 월별 안전보건협의체 집계표 상태
  const [reportMonth, setReportMonth] = useState(getCurrentYm());

  useEffect(() => {
    async function verifyOwner() {
      if (!configured) {
        setCheckingAuth(false);
        return;
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setIsOwnerAdmin(false);
        setCheckingAuth(false);
        return;
      }

      // 위험물 담당자(hazmat_admins)는 제외하고 통합 관리자(tbm_admins)만 허용
      const { data: tbmAdmin } = await supabase
        .from("tbm_admins")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (tbmAdmin) {
        setIsOwnerAdmin(true);
      } else {
        setIsOwnerAdmin(false);
      }
      setCheckingAuth(false);
    }

    verifyOwner();
  }, []);

  async function loadAllPatrolItems() {
    if (!configured) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("patrol_inspection_items")
      .select("*")
      .order("inspection_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000);

    setLoading(false);
    if (error) {
      setNotice("데이터 조회 오류: " + error.message);
      return;
    }
    setItems((data || []) as PatrolItemRow[]);
  }

async function loadDailyRangeItems(
    startYmd = dailyStartDate,
    endYmd = dailyEndDate
  ) {
    if (!configured || !startYmd || !endYmd || startYmd > endYmd) {
      setDailyRangeItems([]);
      return;
    }
    setDailyRangeLoading(true);
    const { data, error } = await supabase
      .from("patrol_inspection_items")
      .select("*")
      .gte("inspection_date", startYmd)
      .lte("inspection_date", endYmd)
      .order("inspection_date", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(5000);

    setDailyRangeLoading(false);
    if (error) {
      setNotice("기간별 점검일지 조회 오류: " + error.message);
      return;
    }
    setDailyRangeItems((data || []) as PatrolItemRow[]);
  }

  async function loadExcludedDates() {
    if (!configured) return;
    setExcludedLoadError("");
    const { data, error } = await supabase
      .from("patrol_excluded_dates")
      .select("*")
      .order("exclude_date", { ascending: true });

    if (error) {
      setExcludedLoadError(error.message);
      setExcludedDates([]);
      return;
    }
    setExcludedDates((data || []) as ExcludedDateRow[]);
  }


  function openNewPatrolFromDaily(targetDate: string, targetPlant: PlantKey) {
    cancelEditPatrolItem();
    setFormDate(targetDate);
    setFormPlant(targetPlant);
    const nextLines =
      formPartner === "직접입력"
        ? []
        : PLANT_PARTNER_LINES[targetPlant]?.[formPartner as PartnerKey] || [];
    setFormLineSelect(nextLines.length === 0 ? "직접입력" : "");
    setFormCustomLine("");
    setActiveTab("register");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function openExcludeFormForDate(
    targetDate: string,
    targetPlant: "전체" | PlantKey
  ) {
    setEditingExcludeId(null);
    setNewExcludeDate(targetDate);
    setNewExcludePlant(targetPlant);
    setNewExcludeReason("임시공휴일");
    setNewExcludeNote("");
    setShowHolidayManager(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function startEditExcludeDate(row: ExcludedDateRow) {
    setEditingExcludeId(row.id);
    setNewExcludeDate(row.exclude_date);
    setNewExcludePlant(row.plant);
    setNewExcludeReason(row.reason || "임시공휴일");
    setNewExcludeNote(row.note || "");
    setShowHolidayManager(true);
  }

  function resetExcludeForm() {
    setEditingExcludeId(null);
    setNewExcludeDate(getTodayYmd());
    setNewExcludePlant("전체");
    setNewExcludeReason("임시공휴일");
    setNewExcludeNote("");
  }

  async function handleSaveExcludeDate(e: React.FormEvent) {
    e.preventDefault();
    if (savingExclude) return;
    if (!newExcludeDate) {
      alert("휴무·임시공휴일 날짜를 선택해 주세요.");
      return;
    }
    const cleanReason = newExcludeReason.trim() || "휴무·임시공휴일";
    setSavingExclude(true);
    try {
      if (editingExcludeId) {
        const { error } = await supabase
          .from("patrol_excluded_dates")
          .update({
            exclude_date: newExcludeDate,
            plant: newExcludePlant,
            reason: cleanReason,
            note: newExcludeNote.trim(),
          })
          .eq("id", editingExcludeId);
        if (error) throw new Error(error.message);
        setNotice(
          `[${newExcludeDate} · ${newExcludePlant}] 휴무·제외 설정이 수정되었습니다.`
        );
      } else {
        const { error } = await supabase
          .from("patrol_excluded_dates")
          .upsert(
            {
              exclude_date: newExcludeDate,
              plant: newExcludePlant,
              reason: cleanReason,
              note: newExcludeNote.trim(),
            },
            { onConflict: "exclude_date,plant" }
          );
        if (error) throw new Error(error.message);
        setNotice(
          `[${newExcludeDate} · ${newExcludePlant}] '${cleanReason}' 제외 등록 완료 (월·수·금 자동 생성에서 빠집니다).`
        );
      }
      resetExcludeForm();
      await loadExcludedDates();
    } catch (err) {
      alert(
        err instanceof Error
          ? "휴무·제외 저장 실패: " + err.message
          : "저장 중 오류가 발생했습니다."
      );
    } finally {
      setSavingExclude(false);
    }
  }

  async function handleDeleteExcludeDate(row: ExcludedDateRow) {
    if (
      !window.confirm(
        `[${row.exclude_date} · ${row.plant} · ${row.reason}] 휴무·제외 설정을 해제하시겠습니까?\n월·수·금(공휴일 제외)이면 기본 '특이사항 없음' 일지가 다시 표시됩니다.`
      )
    ) {
      return;
    }
    const { error } = await supabase
      .from("patrol_excluded_dates")
      .delete()
      .eq("id", row.id);
    if (error) {
      alert("해제 실패: " + error.message);
      return;
    }
    if (editingExcludeId === row.id) resetExcludeForm();
    setExcludedDates((prev) => prev.filter((r) => r.id !== row.id));
    setNotice(`[${row.exclude_date} · ${row.plant}] 제외 설정이 해제되었습니다.`);
  }


  useEffect(() => {
    if (isOwnerAdmin) {
      loadAllPatrolItems();
      loadExcludedDates();
    }
  }, [isOwnerAdmin]);

async function loadDailyRangeNotes(
    startYmd = dailyStartDate,
    endYmd = dailyEndDate
  ) {
    if (!configured || !startYmd || !endYmd || startYmd > endYmd) {
      setDailyRangeNotes([]);
      return;
    }
    setDailyNoteLoadError("");
    const { data, error } = await supabase
      .from("patrol_daily_notes")
      .select("*")
      .gte("inspection_date", startYmd)
      .lte("inspection_date", endYmd);

    if (error) {
      setDailyNoteLoadError(error.message);
      setDailyRangeNotes([]);
      return;
    }
    setDailyRangeNotes((data || []) as DailyNoteRow[]);
  }

  async function loadDraftForDatePlant(
    targetDate: string,
    targetPlant: PlantKey
  ) {
    const cached = dailyRangeNotes.find(
      (n) => n.inspection_date === targetDate && n.plant === targetPlant
    );
    if (cached) {
      setNoteDraftInspector(cached.inspector_override || "");
      setNoteDraftExtra(cached.extra_notes || "");
      setNoteDraftOpinion(cached.worker_opinion || "");
      setNoteDraftItemMemos(cached.item_memos ? { ...cached.item_memos } : {});
      return;
    }
    const { data } = await supabase
      .from("patrol_daily_notes")
      .select("*")
      .eq("inspection_date", targetDate)
      .eq("plant", targetPlant)
      .maybeSingle();
    const row = data as DailyNoteRow | null;
    setNoteDraftInspector(row?.inspector_override || "");
    setNoteDraftExtra(row?.extra_notes || "");
    setNoteDraftOpinion(row?.worker_opinion || "");
    setNoteDraftItemMemos(row?.item_memos ? { ...row.item_memos } : {});
  }

  function openDailyNoteEditor(
    targetDate: string,
    targetPlant: PlantKey,
    lockDateAndPlant: boolean
  ) {
    setEditingNoteDate(targetDate);
    setEditingNotePlant(targetPlant);
    setNoteModalLocked(lockDateAndPlant);
    const cached = dailyRangeNotes.find(
      (n) => n.inspection_date === targetDate && n.plant === targetPlant
    );
    setNoteDraftInspector(cached?.inspector_override || "");
    setNoteDraftExtra(cached?.extra_notes || "");
    setNoteDraftOpinion(cached?.worker_opinion || "");
    setNoteDraftItemMemos(cached?.item_memos ? { ...cached.item_memos } : {});
    setShowDailyNoteModal(true);
    if (!lockDateAndPlant) {
      loadDraftForDatePlant(targetDate, targetPlant);
    }
  }

  function appendTimeSlotLine(label: "오전" | "오후" | "수시") {
    const prefix = `[${label} 순회] `;
    setNoteDraftExtra((prev) => {
      const trimmed = prev.replace(/\s+$/, "");
      return trimmed ? `${trimmed}\n${prefix}` : prefix;
    });
  }

  async function handleSaveDailyNote(e: React.FormEvent) {
    e.preventDefault();
    if (savingDailyNote || !editingNoteDate) return;

    const cleanedMemos: Record<string, ItemMemoEntry> = {};
    for (const [k, v] of Object.entries(noteDraftItemMemos)) {
      const sym = v?.symbol || "";
      const txt = (v?.note || "").trim();
      if (sym || txt) {
        cleanedMemos[k] = {
          ...(sym ? { symbol: sym } : {}),
          ...(txt ? { note: txt } : {}),
        };
      }
    }

    const cleanInspector = noteDraftInspector.trim();
    const cleanExtra = noteDraftExtra.trim();
    const cleanOpinion = noteDraftOpinion.trim();
    const hasAnything =
      Boolean(cleanInspector) ||
      Boolean(cleanExtra) ||
      Boolean(cleanOpinion) ||
      Object.keys(cleanedMemos).length > 0;

    setSavingDailyNote(true);
    try {
      if (!hasAnything) {
        const { error } = await supabase
          .from("patrol_daily_notes")
          .delete()
          .eq("inspection_date", editingNoteDate)
          .eq("plant", editingNotePlant);
        if (error) throw new Error(error.message);
        setNotice(
          `[${editingNoteDate} · ${PLANT_SHEET_LABELS[editingNotePlant]}] 추가 내용이 비워져 기본 상태로 복구되었습니다.`
        );
      } else {
        const { error } = await supabase
          .from("patrol_daily_notes")
          .upsert(
            {
              inspection_date: editingNoteDate,
              plant: editingNotePlant,
              inspector_override: cleanInspector,
              extra_notes: cleanExtra,
              worker_opinion: cleanOpinion,
              item_memos: cleanedMemos,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "inspection_date,plant" }
          );
        if (error) throw new Error(error.message);
        setNotice(
          `[${editingNoteDate} · ${PLANT_SHEET_LABELS[editingNotePlant]}] 일지 수정·덧붙이기 내용이 1장으로 통합 저장되었습니다.`
        );
      }

      setShowDailyNoteModal(false);
      if (editingNoteDate < dailyStartDate) setDailyStartDate(editingNoteDate);
      if (editingNoteDate > dailyEndDate) setDailyEndDate(editingNoteDate);
      await loadDailyRangeNotes(
        editingNoteDate < dailyStartDate ? editingNoteDate : dailyStartDate,
        editingNoteDate > dailyEndDate ? editingNoteDate : dailyEndDate
      );
    } catch (err) {
      alert(
        err instanceof Error
          ? "일지 저장 실패: " + err.message
          : "일지 저장 중 오류가 발생했습니다."
      );
    } finally {
      setSavingDailyNote(false);
    }
  }

  async function handleDeleteDailyNote() {
    if (!editingNoteDate) return;
    if (
      !window.confirm(
        `[${editingNoteDate} · ${PLANT_SHEET_LABELS[editingNotePlant]}] 추가 메모·의견청취·수동 보정 내용을 모두 삭제하시겠습니까?\n(현장 즉시 등록 지적사항은 그대로 유지됩니다.)`
      )
    ) {
      return;
    }
    setSavingDailyNote(true);
    try {
      const { error } = await supabase
        .from("patrol_daily_notes")
        .delete()
        .eq("inspection_date", editingNoteDate)
        .eq("plant", editingNotePlant);
      if (error) throw new Error(error.message);
      setShowDailyNoteModal(false);
      setNotice(
        `[${editingNoteDate} · ${PLANT_SHEET_LABELS[editingNotePlant]}] 추가 일지 내용이 삭제되었습니다.`
      );
      await loadDailyRangeNotes(dailyStartDate, dailyEndDate);
    } catch (err) {
      alert(err instanceof Error ? err.message : "삭제 중 오류가 발생했습니다.");
    } finally {
      setSavingDailyNote(false);
    }
  }

async function handleQuickSetItemSymbol(
    targetDate: string,
    targetPlant: PlantKey,
    checkItem: string,
    nextSymbol: "" | "○" | "△" | "X"
  ) {
    const cellKey = `${targetDate}__${targetPlant}__${checkItem}`;
    setSavingCellKey(cellKey);
    try {
      let existing =
        dailyRangeNotes.find(
          (n) => n.inspection_date === targetDate && n.plant === targetPlant
        ) || null;

      if (!existing) {
        const { data } = await supabase
          .from("patrol_daily_notes")
          .select("*")
          .eq("inspection_date", targetDate)
          .eq("plant", targetPlant)
          .maybeSingle();
        existing = (data as DailyNoteRow | null) || null;
      }

      const nextMemos: Record<string, ItemMemoEntry> = existing?.item_memos
        ? { ...existing.item_memos }
        : {};
      const prevNote = (nextMemos[checkItem]?.note || "").trim();

      if (!nextSymbol && !prevNote) {
        delete nextMemos[checkItem];
      } else {
        nextMemos[checkItem] = {
          ...(nextSymbol ? { symbol: nextSymbol } : {}),
          ...(prevNote ? { note: prevNote } : {}),
        };
      }

      const inspectorOverride = (existing?.inspector_override || "").trim();
      const extraNotes = (existing?.extra_notes || "").trim();
      const workerOpinion = (existing?.worker_opinion || "").trim();
      const hasAnything =
        Boolean(inspectorOverride) ||
        Boolean(extraNotes) ||
        Boolean(workerOpinion) ||
        Object.keys(nextMemos).length > 0;

      if (!hasAnything) {
        const { error } = await supabase
          .from("patrol_daily_notes")
          .delete()
          .eq("inspection_date", targetDate)
          .eq("plant", targetPlant);
        if (error) throw new Error(error.message);

        setDailyRangeNotes((prev) =>
          prev.filter(
            (n) =>
              !(n.inspection_date === targetDate && n.plant === targetPlant)
          )
        );
      } else {
        const { data: savedRow, error } = await supabase
          .from("patrol_daily_notes")
          .upsert(
            {
              inspection_date: targetDate,
              plant: targetPlant,
              inspector_override: inspectorOverride,
              extra_notes: extraNotes,
              worker_opinion: workerOpinion,
              item_memos: nextMemos,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "inspection_date,plant" }
          )
          .select()
          .single();
        if (error) throw new Error(error.message);

        const typedSaved = savedRow as DailyNoteRow;
        setDailyRangeNotes((prev) => {
          const exists = prev.some(
            (n) => n.inspection_date === targetDate && n.plant === targetPlant
          );
          return exists
            ? prev.map((n) =>
                n.inspection_date === targetDate && n.plant === targetPlant
                  ? typedSaved
                  : n
              )
            : [...prev, typedSaved];
        });
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? "점검결과 변경 실패: " + err.message
          : "점검결과 변경 중 오류가 발생했습니다."
      );
    } finally {
      setSavingCellKey(null);
    }
  }

async function appendWorkerOpinionToDailyNote(
    targetDate: string,
    targetPlant: PlantKey,
    newOpinion: string
  ): Promise<string | null> {
    const cleanNew = newOpinion.trim();
    if (!cleanNew) return null;

    try {
      const { data, error: fetchErr } = await supabase
        .from("patrol_daily_notes")
        .select("*")
        .eq("inspection_date", targetDate)
        .eq("plant", targetPlant)
        .maybeSingle();

      if (fetchErr) return fetchErr.message;

      const existing = (data as DailyNoteRow | null) || null;
      const prevOpinion = (existing?.worker_opinion || "").trim();
      const alreadyExists =
        prevOpinion === cleanNew ||
        (!cleanNew.includes("\n") &&
          prevOpinion.split(/\r?\n/).some((line) => line.trim() === cleanNew));

      if (alreadyExists) return null;

      const mergedOpinion = prevOpinion
        ? `${prevOpinion}\n${cleanNew}`
        : cleanNew;

      const { data: savedRow, error } = await supabase
        .from("patrol_daily_notes")
        .upsert(
          {
            inspection_date: targetDate,
            plant: targetPlant,
            inspector_override: existing?.inspector_override || "",
            extra_notes: existing?.extra_notes || "",
            worker_opinion: mergedOpinion,
            item_memos: existing?.item_memos || {},
            updated_at: new Date().toISOString(),
          },
          { onConflict: "inspection_date,plant" }
        )
        .select()
        .single();

      if (error) return error.message;

      if (savedRow) {
        const typedSaved = savedRow as DailyNoteRow;
        setDailyRangeNotes((prev) => {
          const exists = prev.some(
            (n) => n.inspection_date === targetDate && n.plant === targetPlant
          );
          return exists
            ? prev.map((n) =>
                n.inspection_date === targetDate && n.plant === targetPlant
                  ? typedSaved
                  : n
              )
            : [...prev, typedSaved];
        });
      }
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "의견 저장 중 오류";
    }
  }

  async function handleSaveInlineOpinion(
    targetDate: string,
    targetPlant: PlantKey
  ) {
    if (savingInlineOpinion) return;
    setSavingInlineOpinion(true);
    try {
      let existing =
        dailyRangeNotes.find(
          (n) => n.inspection_date === targetDate && n.plant === targetPlant
        ) || null;

      if (!existing) {
        const { data } = await supabase
          .from("patrol_daily_notes")
          .select("*")
          .eq("inspection_date", targetDate)
          .eq("plant", targetPlant)
          .maybeSingle();
        existing = (data as DailyNoteRow | null) || null;
      }

      const cleanOpinion = inlineOpinionDraft.trim();
      const inspectorOverride = (existing?.inspector_override || "").trim();
      const extraNotes = (existing?.extra_notes || "").trim();
      const itemMemos = existing?.item_memos || {};
      const hasMemo = Object.values(itemMemos).some(
        (m) => Boolean(m?.symbol) || Boolean(m?.note?.trim())
      );
      const hasAnything =
        Boolean(inspectorOverride) ||
        Boolean(extraNotes) ||
        Boolean(cleanOpinion) ||
        hasMemo;

      if (!hasAnything) {
        const { error } = await supabase
          .from("patrol_daily_notes")
          .delete()
          .eq("inspection_date", targetDate)
          .eq("plant", targetPlant);
        if (error) throw new Error(error.message);

        setDailyRangeNotes((prev) =>
          prev.filter(
            (n) =>
              !(n.inspection_date === targetDate && n.plant === targetPlant)
          )
        );
        setNotice(
          `[${targetDate} · ${PLANT_SHEET_LABELS[targetPlant]}] 근로자 의견청취란이 비워졌습니다.`
        );
      } else {
        const { data: savedRow, error } = await supabase
          .from("patrol_daily_notes")
          .upsert(
            {
              inspection_date: targetDate,
              plant: targetPlant,
              inspector_override: inspectorOverride,
              extra_notes: extraNotes,
              worker_opinion: cleanOpinion,
              item_memos: itemMemos,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "inspection_date,plant" }
          )
          .select()
          .single();
        if (error) throw new Error(error.message);

        const typedSaved = savedRow as DailyNoteRow;
        setDailyRangeNotes((prev) => {
          const exists = prev.some(
            (n) => n.inspection_date === targetDate && n.plant === targetPlant
          );
          return exists
            ? prev.map((n) =>
                n.inspection_date === targetDate && n.plant === targetPlant
                  ? typedSaved
                  : n
              )
            : [...prev, typedSaved];
        });
        setNotice(
          `[${targetDate} · ${PLANT_SHEET_LABELS[targetPlant]}] 근로자 의견청취란이 저장되었습니다.`
        );
      }
      setEditingOpinionKey(null);
      setInlineOpinionDraft("");
    } catch (err) {
      alert(
        err instanceof Error
          ? "의견청취란 저장 실패: " + err.message
          : "의견청취란 저장 중 오류가 발생했습니다."
      );
    } finally {
      setSavingInlineOpinion(false);
    }
  }

  useEffect(() => {
    if (isOwnerAdmin && activeTab === "daily") {
      loadDailyRangeItems(dailyStartDate, dailyEndDate);
      loadDailyRangeNotes(dailyStartDate, dailyEndDate);
    }
  }, [isOwnerAdmin, activeTab, dailyStartDate, dailyEndDate]);

  async function handleLogin() {
    setLoginErr("");
    const trimmed = loginId.trim();
    if (!trimmed || !loginPw) {
      setLoginErr("관리자 아이디와 비밀번호를 입력해 주세요.");
      return;
    }

    const email = trimmed.includes("@") ? trimmed : `${trimmed}@dosco.co.kr`;
    setLoggingIn(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: loginPw,
    });

    if (error || !data.user) {
      setLoggingIn(false);
      setLoginErr("로그인 실패: 아이디 또는 비밀번호를 확인해 주세요.");
      return;
    }

    // 위험물 담당자(hazmat_admins) 차단, 오직 tbm_admins(본인 계정)만 허용
    const { data: tbmAdmin } = await supabase
      .from("tbm_admins")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();

    setLoggingIn(false);
    if (!tbmAdmin) {
      await supabase.auth.signOut();
      setLoginErr("접근 권한이 없습니다. 통합 관리자 전용 계정으로만 로그인할 수 있습니다.");
      return;
    }

    setIsOwnerAdmin(true);
    setLoginId("");
    setLoginPw("");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setIsOwnerAdmin(false);
  }

  // 점검항목 선택 시 분류(안전위생/작업환경/작업안전) 자동 매칭
  function handleSelectCheckItem(itemTitle: string) {
    setFormCheckItem(itemTitle);
    const foundGroup = CHECKLIST_GROUPS.find((g) => g.items.includes(itemTitle));
    if (foundGroup) {
      setFormCategory(foundGroup.category);
    }
  }

function startEditPatrolItem(row: PatrolItemRow) {
    setActiveTab("register");
    setEditingItem(row);
    setFormDate(row.inspection_date || getTodayYmd());
    setFormPlant(row.plant || "광양 공장");

    const isKnownPartner = PARTNERS.includes(row.partner as PartnerKey);
    if (isKnownPartner) {
      setFormPartner(row.partner);
      setFormCustomPartner("");
    } else {
      setFormPartner("직접입력");
      setFormCustomPartner(row.partner || "");
    }

    const plantLines = isKnownPartner
      ? PLANT_PARTNER_LINES[row.plant]?.[row.partner as PartnerKey] || []
      : [];
    if (!row.line_name) {
      setFormLineSelect(plantLines.length === 0 ? "직접입력" : "");
      setFormCustomLine("");
    } else if (plantLines.includes(row.line_name)) {
      setFormLineSelect(row.line_name);
      setFormCustomLine("");
    } else {
      setFormLineSelect("직접입력");
      setFormCustomLine(row.line_name);
    }

    setFormCheckItem(row.check_item || "보호구 착용 여부");
    const foundGroup = CHECKLIST_GROUPS.find((g) =>
      g.items.includes(row.check_item)
    );
    setFormCategory(foundGroup ? foundGroup.category : row.category || "작업안전");

setFormFinding(row.finding_text || "");
    setFormAction(row.action_text || "");
    setFormResult(resolveItemResult(row));
    setFormStatus(row.status || "개선중");
    setFormWorkerOpinion("");
    setBeforeFile(null);
    setAfterFile(null);
    setRemoveExistingBefore(false);
    setRemoveExistingAfter(false);
    setFileInputKey((k) => k + 1);

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function cancelEditPatrolItem() {
    const currentLines =
      formPartner === "직접입력"
        ? []
        : PLANT_PARTNER_LINES[formPlant]?.[formPartner as PartnerKey] || [];
    setEditingItem(null);
    setFormCustomPartner("");
    setFormLineSelect(currentLines.length === 0 ? "직접입력" : "");
    setFormCustomLine("");
setFormFinding("");
    setFormAction("");
    setFormResult("미흡");
    setFormStatus("개선중");
    setFormWorkerOpinion("");
    setBeforeFile(null);
    setAfterFile(null);
    setRemoveExistingBefore(false);
    setRemoveExistingAfter(false);
    setFileInputKey((k) => k + 1);
  }

  async function handleAddPatrolItem(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!formDate) {
      alert("점검일자를 선택해 주세요.");
      return;
    }
    const resolvedPartner =
      formPartner === "직접입력" ? formCustomPartner.trim() : formPartner;

    if (!resolvedPartner) {
      alert("협력사(대상 업체)명을 직접 입력해 주세요.");
      return;
    }
    if (!formFinding.trim()) {
      alert("지적내용을 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const currentLines =
        formPartner === "직접입력"
          ? []
          : PLANT_PARTNER_LINES[formPlant]?.[formPartner as PartnerKey] || [];
      const resolvedLineName =
        formLineSelect === "직접입력"
          ? formCustomLine.trim()
          : formLineSelect.trim();

      if (editingItem) {
        let beforeUrl = editingItem.before_photo_url || "";
        let afterUrl = editingItem.after_photo_url || "";

        if (beforeFile) {
          if (beforeUrl) await removePatrolPhotoByUrl(beforeUrl);
          beforeUrl = await uploadPatrolPhoto(beforeFile, "before");
        } else if (removeExistingBefore && beforeUrl) {
          await removePatrolPhotoByUrl(beforeUrl);
          beforeUrl = "";
        }

        if (afterFile) {
          if (afterUrl) await removePatrolPhotoByUrl(afterUrl);
          afterUrl = await uploadPatrolPhoto(afterFile, "after");
        } else if (removeExistingAfter && afterUrl) {
          await removePatrolPhotoByUrl(afterUrl);
          afterUrl = "";
        }

        const { error } = await supabase
          .from("patrol_inspection_items")
          .update({
            inspection_date: formDate,
            plant: formPlant,
            line_name: resolvedLineName,
            partner: resolvedPartner,
            category: formCategory,
            check_item: formCheckItem,
finding_text: formFinding.trim(),
            action_text: formAction.trim(),
            inspection_result: formResult,
            status: afterFile ? "개선완료" : formStatus,
            before_photo_url: beforeUrl,
            after_photo_url: afterUrl,
          })
          .eq("id", editingItem.id);

if (error) {
          throw new Error(error.message);
        }

        const pendingOpinion = formWorkerOpinion.trim();
        const opinionErr = pendingOpinion
          ? await appendWorkerOpinionToDailyNote(
              formDate,
              formPlant,
              pendingOpinion
            )
          : null;

        cancelEditPatrolItem();
        setReportMonth(formDate.slice(0, 7));
        setNotice(
          opinionErr
            ? `[${formDate} · ${formPlant} · ${resolvedPartner}] 지적사항은 수정되었으나 의견청취란 저장 실패: ${opinionErr}`
            : pendingOpinion
            ? `[${formDate} · ${formPlant} · ${resolvedPartner}] 지적사항 수정 및 근로자 의견청취란이 반영되었습니다.`
            : `[${formDate} · ${formPlant} · ${resolvedPartner}] 지적사항 수정 내용이 저장되었습니다.`
        );
        await loadAllPatrolItems();
        await loadDailyRangeItems(dailyStartDate, dailyEndDate);
        if (pendingOpinion && !opinionErr) {
          await loadDailyRangeNotes(dailyStartDate, dailyEndDate);
        }
        return;
      }

      let beforeUrl = "";
      let afterUrl = "";

      if (beforeFile) {
        beforeUrl = await uploadPatrolPhoto(beforeFile, "before");
      }
      if (afterFile) {
        afterUrl = await uploadPatrolPhoto(afterFile, "after");
      }

      const { error } = await supabase.from("patrol_inspection_items").insert({
        inspection_date: formDate,
        plant: formPlant,
        line_name: resolvedLineName,
        partner: resolvedPartner,
        category: formCategory,
        check_item: formCheckItem,
finding_text: formFinding.trim(),
        action_text: formAction.trim(),
        inspection_result: formResult,
        status: afterUrl ? "개선완료" : formStatus,
        before_photo_url: beforeUrl,
        after_photo_url: afterUrl,
      });

      if (error) {
        throw new Error(error.message);
      }

const pendingOpinion = formWorkerOpinion.trim();
      const opinionErr = pendingOpinion
        ? await appendWorkerOpinionToDailyNote(
            formDate,
            formPlant,
            pendingOpinion
          )
        : null;

      setFormCustomPartner("");
      setFormLineSelect(currentLines.length === 0 ? "직접입력" : "");
      setFormCustomLine("");
      setFormFinding("");
      setFormAction("");
      setFormResult("미흡");
      setFormStatus("개선중");
      setFormWorkerOpinion("");
      setBeforeFile(null);
      setAfterFile(null);
      setFileInputKey((k) => k + 1);
      setReportMonth(formDate.slice(0, 7));
      setNotice(
        opinionErr
          ? `[${formDate} · ${formPlant} · ${resolvedPartner}] 지적사항은 등록되었으나 의견청취란 저장 실패: ${opinionErr}`
          : pendingOpinion
          ? `[${formDate} · ${formPlant} · ${resolvedPartner}] 지적사항 및 근로자 의견청취란이 등록되어 해당 날짜 공장 일지에 반영되었습니다.`
          : `[${formDate} · ${formPlant} · ${resolvedPartner}] 지적사항이 등록되어 해당 날짜 공장 일지에 자동 반영되었습니다.`
      );
      await loadAllPatrolItems();
      await loadDailyRangeItems(dailyStartDate, dailyEndDate);
      if (pendingOpinion && !opinionErr) {
        await loadDailyRangeNotes(dailyStartDate, dailyEndDate);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "저장 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

async function handleResultChange(
    row: PatrolItemRow,
    nextResult: InspectionResultKey
  ) {
    const { error } = await supabase
      .from("patrol_inspection_items")
      .update({ inspection_result: nextResult })
      .eq("id", row.id);

    if (error) {
      alert("점검결과 변경 실패: " + error.message);
      return;
    }

    setItems((prev) =>
      prev.map((it) =>
        it.id === row.id ? { ...it, inspection_result: nextResult } : it
      )
    );
    setDailyRangeItems((prev) =>
      prev.map((it) =>
        it.id === row.id ? { ...it, inspection_result: nextResult } : it
      )
    );
  }

  async function handleStatusChange(row: PatrolItemRow, nextStatus: StatusKey) {
    const { error } = await supabase
      .from("patrol_inspection_items")
      .update({ status: nextStatus })
      .eq("id", row.id);

    if (error) {
      alert("상태 변경 실패: " + error.message);
      return;
    }

setItems((prev) =>
      prev.map((it) => (it.id === row.id ? { ...it, status: nextStatus } : it))
    );
    setDailyRangeItems((prev) =>
      prev.map((it) => (it.id === row.id ? { ...it, status: nextStatus } : it))
    );
  }

  async function handleUploadAfterPhoto(
    row: PatrolItemRow,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingAfterId(row.id);
    try {
      if (row.after_photo_url) {
        await removePatrolPhotoByUrl(row.after_photo_url);
      }
      const nextUrl = await uploadPatrolPhoto(file, "after");
      const { error } = await supabase
        .from("patrol_inspection_items")
        .update({
          after_photo_url: nextUrl,
          status: "개선완료",
        })
        .eq("id", row.id);

if (error) throw new Error(error.message);

      setNotice(
        `[${row.partner} · ${row.check_item}] 개선 후 사진 등록 및 '개선완료' 처리되었습니다. (기존 점검결과는 그대로 유지됩니다)`
      );
      await loadAllPatrolItems();
      await loadDailyRangeItems(dailyStartDate, dailyEndDate);
    } catch (err) {
      alert(err instanceof Error ? err.message : "사진 업로드 실패");
    } finally {
      setUploadingAfterId(null);
    }
  }

  async function handleDeleteItem(row: PatrolItemRow) {
    if (
      !window.confirm(
        `[${row.inspection_date} · ${row.plant} · ${row.partner}] 항목을 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    await removePatrolPhotoByUrl(row.before_photo_url);
    await removePatrolPhotoByUrl(row.after_photo_url);
    const { error } = await supabase
      .from("patrol_inspection_items")
      .delete()
      .eq("id", row.id);

if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
if (editingItem?.id === row.id) {
      cancelEditPatrolItem();
    }
    setItems((prev) => prev.filter((it) => it.id !== row.id));
    setDailyRangeItems((prev) => prev.filter((it) => it.id !== row.id));
  }

async function handleDownloadPhoto(
    row: PatrolItemRow,
    kind: "before" | "after"
  ) {
    const url =
      kind === "before" ? row.before_photo_url : row.after_photo_url;
    if (!url) return;
    const key = `${row.id}_${kind}`;
    setDownloadingPhotoKey(key);
    try {
      await downloadPatrolPhoto(url, buildPatrolPhotoFilename(row, kind));
    } finally {
      setDownloadingPhotoKey(null);
    }
  }

  // 월별 협의체 집계표 엑셀(CSV) 다운로드
  function handleDownloadMonthlyCsv() {
    const monthItems = items.filter((it) =>
      (it.inspection_date || "").startsWith(reportMonth)
    );
    const [yyyy, mm] = reportMonth.split("-");
    const lines: string[] = [];

    lines.push(`${yyyy}년 안전순찰결과 (${Number(mm)}월)`);
    lines.push("");

for (const p of PLANTS) {
      lines.push(p.fullTitle);
      const plantItems = monthItems.filter((it) => it.plant === p.key);
      const csvPartners = Array.from(
        new Set([
          ...PARTNERS,
          ...plantItems.map((it) => it.partner).filter(Boolean),
        ])
      );
      lines.push(`분류,점검항목,${csvPartners.join(",")},합계`);
      const colTotals = csvPartners.map(() => 0);

      for (const grp of CHECKLIST_GROUPS) {
        for (const cItem of grp.items) {
          const counts = csvPartners.map(
            (pt) =>
              plantItems.filter(
                (it) => it.check_item === cItem && it.partner === pt
              ).length
          );
          counts.forEach((c, idx) => (colTotals[idx] += c));
          const rowSum = counts.reduce((a, b) => a + b, 0);
          lines.push(
            `"${grp.category}","${cItem}",${counts.join(",")},${rowSum}`
          );
        }
      }
      const grand = colTotals.reduce((a, b) => a + b, 0);
      lines.push(`"합계","",${colTotals.join(",")},${grand}`);
      lines.push("");
    }

    lines.push("세부 지적 및 개선 조치 내역");
    lines.push(
      "점검일자,공장,라인/위치,협력사,분류,점검항목,지적내용,조치내용,진행상태"
    );
    for (const it of monthItems) {
      const esc = (s: string) => `"${(s || "").replace(/"/g, '""')}"`;
      lines.push(
        [
          esc(it.inspection_date),
          esc(it.plant),
          esc(it.line_name),
          esc(it.partner),
          esc(it.category),
          esc(it.check_item),
          esc(it.finding_text),
          esc(it.action_text),
          esc(it.status),
        ].join(",")
      );
    }

    const csvContent = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${yyyy}년_${Number(mm)}월_안전순찰결과_협의체집계.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  if (!configured) {
    return (
      <main className="shell">
        <div className="card">Supabase 연결 설정을 확인해 주세요.</div>
      </main>
    );
  }

  if (checkingAuth) {
    return (
      <main className="shell">
        <div className="card">관리자 권한 확인 중...</div>
      </main>
    );
  }

  // 통합 관리자 본인 외 접근 차단 화면
  if (!isOwnerAdmin) {
    return (
      <main className="shell" style={{ maxWidth: 440, paddingTop: 60 }}>
        <div className="card">
          <div className="brand">DOSCO SAFETY ADMIN</div>
          <h1>🔒 관리자용 전용 로그인</h1>
          <p className="muted" style={{ fontSize: 13.5, marginBottom: 16 }}>
            통합 관리자 본인 계정으로 로그인한 경우에만 이용할 수 있습니다.
          </p>

          <div className="field">
            <label>관리자 아이디</label>
            <input
              className="input"
              placeholder="관리자 아이디 입력"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              autoFocus
            />
          </div>

          <div className="field">
            <label>비밀번호</label>
            <input
              className="input"
              type="password"
              placeholder="비밀번호 입력"
              value={loginPw}
              onChange={(e) => setLoginPw(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleLogin();
              }}
            />
          </div>

          <button
            type="button"
            className="btn"
            style={{ width: "100%", marginTop: 6 }}
            disabled={loggingIn}
            onClick={handleLogin}
          >
            {loggingIn ? "확인 중..." : "로그인"}
          </button>

          <Link
            href="/"
            className="btn secondary"
            style={{
              display: "block",
              width: "100%",
              marginTop: 10,
              textAlign: "center",
              textDecoration: "none",
            }}
          >
            홈으로 돌아가기
          </Link>

          {loginErr && (
            <p style={{ color: "#dc2626", fontSize: 13, marginTop: 10 }}>
              {loginErr}
            </p>
          )}
        </div>
      </main>
    );
  }

  // 필터링된 지적 내역 목록
  const filteredItems = items.filter((it) => {
    if (filterMonth && !(it.inspection_date || "").startsWith(filterMonth))
      return false;
    if (filterPlant !== "전체" && it.plant !== filterPlant) return false;
    if (filterPartner !== "전체" && it.partner !== filterPartner) return false;
    if (filterStatus !== "전체" && it.status !== filterStatus) return false;
    return true;
  });

  // 월별 협의체 통계 계산
  const monthlyItems = items.filter((it) =>
    (it.inspection_date || "").startsWith(reportMonth)
  );
  const totalCount = monthlyItems.length;
  const unimprovedCount = monthlyItems.filter((it) => it.status === "미개선").length;
  const inProgressCount = monthlyItems.filter((it) => it.status === "개선중").length;
  const completedCount = monthlyItems.filter((it) => it.status === "개선완료").length;
  const improvementRate =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const [repYear, repMonthNum] = reportMonth.split("-");

  return (
<div className="print-reset" style={{ background: "#f1f5f9", minHeight: "100vh", paddingBottom: 48 }}>
<style>{`
        .print-only {
          display: none !important;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .print-only {
            display: inline !important;
          }
.print-reset {
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            max-width: none !important;
            min-height: auto !important;
          }
          .print-sheet {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
          }
.page-break-before {
            page-break-before: always !important;
            break-before: page !important;
          }
          .avoid-break {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          thead {
            display: table-header-group;
          }
          tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }
        }
      `}</style>

      {/* 상단 바 */}
      <header
        className="no-print"
        style={{
          background: "#0f172a",
          color: "#f8fafc",
          padding: "12px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <b style={{ fontSize: 16 }}>🔒 관리자 전용 · 안전순회점검 및 협의체 관리</b>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Link
            href="/"
            className="btn secondary"
            style={{
              background: "#1e293b",
              color: "#e2e8f0",
              borderColor: "#334155",
              textDecoration: "none",
              fontSize: 12.5,
            }}
          >
            전체 홈
          </Link>
          <button
            type="button"
            className="btn secondary"
            style={{
              background: "#1e293b",
              color: "#fca5a5",
              borderColor: "#334155",
              fontSize: 12.5,
            }}
            onClick={handleLogout}
          >
            로그아웃
          </button>
        </div>
      </header>

<main className="shell print-reset" style={{ maxWidth: 1240, paddingTop: 18 }}>
        {notice && (
          <div
            className="no-print"
            style={{
              background: "#f0fdf4",
              border: "1px solid #86efac",
              color: "#15803d",
              borderRadius: 10,
              padding: "10px 14px",
              marginBottom: 14,
              fontSize: 13.5,
              fontWeight: 700,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>✅ {notice}</span>
            <button
              type="button"
              onClick={() => setNotice("")}
              style={{
                background: "transparent",
                border: "none",
                color: "#15803d",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        )}

{/* 상단 5개 탭 메뉴 */}
        <div
          className="no-print"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
            gap: 8,
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("register")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "register"
                  ? "2px solid #1d4ed8"
                  : "1px solid #cbd5e1",
              background: activeTab === "register" ? "#1d4ed8" : "#ffffff",
              color: activeTab === "register" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            ➕ 현장 즉시 등록 & 개선관리
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("daily")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "daily"
                  ? "2px solid #0f766e"
                  : "1px solid #cbd5e1",
              background: activeTab === "daily" ? "#0f766e" : "#ffffff",
              color: activeTab === "daily" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
📋 일일 점검일지 (기간 출력·자동)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("monthly")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "monthly"
                  ? "2px solid #1e40af"
                  : "1px solid #cbd5e1",
              background: activeTab === "monthly" ? "#1e40af" : "#ffffff",
              color: activeTab === "monthly" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            📊 월별 협의체 집계표 (엑셀/인쇄)
          </button>

<button
            type="button"
            onClick={() => setActiveTab("risk")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "risk"
                  ? "2px solid #b45309"
                  : "1px solid #cbd5e1",
              background: activeTab === "risk" ? "#b45309" : "#ffffff",
              color: activeTab === "risk" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            📋 위험성평가 공유·서명 관리
          </button>

<button
            type="button"
            onClick={() => setActiveTab("work_env")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "work_env"
                  ? "2px solid #0f766e"
                  : "1px solid #cbd5e1",
              background: activeTab === "work_env" ? "#0f766e" : "#ffffff",
              color: activeTab === "work_env" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            🧪 작업환경측정 공유·서명
          </button>

<button
            type="button"
            onClick={() => setActiveTab("partner_eval")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "partner_eval"
                  ? "2px solid #6d28d9"
                  : "1px solid #cbd5e1",
              background: activeTab === "partner_eval" ? "#6d28d9" : "#ffffff",
              color: activeTab === "partner_eval" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            📁 협력업체 반기평가
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("machinery")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "machinery"
                  ? "2px solid #0f766e"
                  : "1px solid #cbd5e1",
              background: activeTab === "machinery" ? "#0f766e" : "#ffffff",
              color: activeTab === "machinery" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            🏗️ 유해·위험기계기구
          </button>
        </div>

{/* ==================== 탭 1: 현장 즉시 지적 등록 & 개선상태 관리 ==================== */}
        {activeTab === "register" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <form
              className="card"
              onSubmit={handleAddPatrolItem}
              style={
                editingItem
                  ? {
                      border: "2px solid #f59e0b",
                      background: "#fffbeb",
                    }
                  : undefined
              }
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: 4,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 17 }}>
                  {editingItem
                    ? `✏️ 순회점검 지적사항 수정 (${editingItem.inspection_date} · ${editingItem.partner})`
                    : "➕ 현장 순회점검 지적사항 즉시 등록"}
                </h2>
                {editingItem && (
                  <button
                    type="button"
                    className="btn secondary"
                    style={{
                      padding: "5px 11px",
                      fontSize: 12.5,
                      fontWeight: 700,
                      background: "#ffffff",
                      borderColor: "#f59e0b",
                      color: "#b45309",
                    }}
                    onClick={cancelEditPatrolItem}
                  >
                    ✕ 수정 취소
                  </button>
                )}
              </div>
              <p className="muted" style={{ fontSize: 12.5, marginBottom: 14 }}>
                {editingItem
                  ? "점검일자, 공장, 협력사, 세부라인, 점검항목, 지적·조치내용, 진행상태 및 사진을 수정한 뒤 [수정 내용 저장하기]를 눌러 주세요."
                  : (
                    <>
                      라인별로 순회하며 건별로 등록해도, 같은 날짜·같은 공장 내역은 자동으로 <b>공장별 1장의 점검일지</b>로 합산됩니다.
                    </>
                  )}
              </p>

<div className="formgrid">
                <div className="field">
                  <label>점검 일자</label>
                  <input
                    type="date"
                    className="input"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                  />
                </div>

<div className="field">
                  <label>공장 선택</label>
                  <select
                    className="input"
                    value={formPlant}
                    onChange={(e) => {
                      const nextPlant = e.target.value as PlantKey;
                      setFormPlant(nextPlant);
                      const nextLines =
                        formPartner === "직접입력"
                          ? []
                          : PLANT_PARTNER_LINES[nextPlant]?.[
                              formPartner as PartnerKey
                            ] || [];
                      setFormLineSelect(
                        nextLines.length === 0 ? "직접입력" : ""
                      );
                      setFormCustomLine("");
                    }}
                  >
                    <option value="광양 공장">동아스틸(주) 광양 공장</option>
                    <option value="광양 제2공장">동아스틸(주) 광양 제2공장</option>
                  </select>
                </div>

                <div className="field">
                  <label>협력사 (대상 업체)</label>
                  <select
                    className="input"
                    value={formPartner}
                    onChange={(e) => {
                      const nextPartner = e.target.value;
                      setFormPartner(nextPartner);
                      if (nextPartner !== "직접입력") {
                        setFormCustomPartner("");
                      }
                      const nextLines =
                        nextPartner === "직접입력"
                          ? []
                          : PLANT_PARTNER_LINES[formPlant]?.[
                              nextPartner as PartnerKey
                            ] || [];
                      setFormLineSelect(
                        nextLines.length === 0 ? "직접입력" : ""
                      );
                      setFormCustomLine("");
                    }}
                  >
                    {PARTNERS.map((pt) => {
                      const hasLines =
                        (PLANT_PARTNER_LINES[formPlant]?.[pt] || []).length > 0;
                      return (
                        <option key={pt} value={pt}>
                          {hasLines ? pt : `${pt} (배치없음 · 직접입력)`}
                        </option>
                      );
                    })}
                    <option value="직접입력">직접입력</option>
                  </select>

                  {formPartner === "직접입력" && (
                    <input
                      className="input"
                      style={{ marginTop: 6 }}
                      placeholder="협력사(업체명)를 직접 입력하세요"
                      value={formCustomPartner}
                      onChange={(e) => setFormCustomPartner(e.target.value)}
                    />
                  )}
                </div>

                <div className="field">
                  <label>세부 라인 / 위치</label>
                  <select
                    className="input"
                    value={formLineSelect}
                    onChange={(e) => {
                      setFormLineSelect(e.target.value);
                      if (e.target.value !== "직접입력") {
                        setFormCustomLine("");
                      }
                    }}
                  >
                    <option value="">세부라인 / 위치 선택 (선택사항)</option>
                    {(formPartner === "직접입력"
                      ? []
                      : PLANT_PARTNER_LINES[formPlant]?.[
                          formPartner as PartnerKey
                        ] || []
                    ).map((line) => (
                      <option key={line} value={line}>
                        {line}
                      </option>
                    ))}
                    <option value="직접입력">직접입력</option>
                  </select>

                  {formLineSelect === "직접입력" && (
                    <input
                      className="input"
                      style={{ marginTop: 6 }}
                      placeholder="세부라인 또는 위치를 직접 입력하세요"
                      value={formCustomLine}
                      onChange={(e) => setFormCustomLine(e.target.value)}
                    />
                  )}
                </div>
              </div>

              <div className="field" style={{ marginTop: 8 }}>
<label>점검항목 (21개 표준 항목)</label>
                <select
                  className="input"
                  value={formCheckItem}
                  onChange={(e) => handleSelectCheckItem(e.target.value)}
                >
                  {CHECKLIST_GROUPS.map((grp) => (
                    <optgroup key={grp.category} label={`[${grp.category}]`}>
                      {grp.items.map((itemTitle) => (
                        <option key={itemTitle} value={itemTitle}>
                          [{grp.category}] {itemTitle}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="formgrid" style={{ marginTop: 8 }}>
                <div className="field">
                  <label>지적내용 (필수)</label>
                  <input
                    className="input"
                    placeholder="예: 조관기 구동부 안전커버 미부착 상태로 가동 중"
                    value={formFinding}
                    onChange={(e) => setFormFinding(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>조치요구 / 개선내용</label>
                  <input
                    className="input"
                    placeholder="예: 안전커버 즉시 제작 및 볼트 체결 조치"
                    value={formAction}
                    onChange={(e) => setFormAction(e.target.value)}
                  />
                </div>
              </div>

<div className="formgrid" style={{ marginTop: 8 }}>
                <div className="field">
                  <label>
                    개선 전(Before) 사진 {editingItem ? "(새 파일 선택 시 교체)" : "(자동 900px 압축)"}
                  </label>
                  {editingItem?.before_photo_url && !beforeFile && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 6,
                        padding: "6px 8px",
                        borderRadius: 8,
                        background: "#ffffff",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      {!removeExistingBefore ? (
                        <>
                          <img
                            src={editingItem.before_photo_url}
                            alt="기존 개선 전 사진"
                            style={{
                              width: 56,
                              height: 44,
                              objectFit: "cover",
                              borderRadius: 5,
                              border: "1px solid #e2e8f0",
                            }}
                          />
                          <span style={{ fontSize: 12, color: "#334155", flex: 1 }}>
                            기존 개선 전 사진 등록됨
                          </span>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{
                              padding: "4px 8px",
                              fontSize: 11.5,
                              color: "#dc2626",
                            }}
                            onClick={() => setRemoveExistingBefore(true)}
                          >
                            사진 삭제
                          </button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>
                            기존 개선 전 사진 삭제 예정
                          </span>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{ padding: "4px 8px", fontSize: 11.5 }}
                            onClick={() => setRemoveExistingBefore(false)}
                          >
                            취소
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <input
                    key={`before-${fileInputKey}`}
                    type="file"
                    accept="image/*"
                    className="input"
                    onChange={(e) => {
                      setBeforeFile(e.target.files?.[0] || null);
                      setRemoveExistingBefore(false);
                    }}
                  />
                </div>

                <div className="field">
                  <label>
                    개선 후(After) 사진 {editingItem ? "(새 파일 선택 시 교체)" : "(조치 완료 시 첨부)"}
                  </label>
                  {editingItem?.after_photo_url && !afterFile && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 6,
                        padding: "6px 8px",
                        borderRadius: 8,
                        background: "#ffffff",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      {!removeExistingAfter ? (
                        <>
                          <img
                            src={editingItem.after_photo_url}
                            alt="기존 개선 후 사진"
                            style={{
                              width: 56,
                              height: 44,
                              objectFit: "cover",
                              borderRadius: 5,
                              border: "1px solid #e2e8f0",
                            }}
                          />
                          <span style={{ fontSize: 12, color: "#334155", flex: 1 }}>
                            기존 개선 후 사진 등록됨
                          </span>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{
                              padding: "4px 8px",
                              fontSize: 11.5,
                              color: "#dc2626",
                            }}
                            onClick={() => setRemoveExistingAfter(true)}
                          >
                            사진 삭제
                          </button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>
                            기존 개선 후 사진 삭제 예정
                          </span>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{ padding: "4px 8px", fontSize: 11.5 }}
                            onClick={() => setRemoveExistingAfter(false)}
                          >
                            취소
                          </button>
                        </>
                      )}
                    </div>
                  )}
<input
                    key={`after-${fileInputKey}`}
                    type="file"
                    accept="image/*"
                    className="input"
                    onChange={(e) => {
                      setAfterFile(e.target.files?.[0] || null);
                      setRemoveExistingAfter(false);
                    }}
                  />
                </div>
              </div>

              <div className="field" style={{ marginTop: 8 }}>
                <label>
                  근로자 의견청취란 (선택사항 · 미입력해도 등록 가능)
                </label>
                <textarea
                  style={{
                    width: "100%",
                    minHeight: 68,
                    padding: "8px 10px",
                    fontSize: 13,
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    lineHeight: 1.5,
                    resize: "vertical",
                  }}
                  placeholder="예: 작업자 건의 - SCP1 통로 조도 개선 요청 (입력 시 해당 날짜·공장 점검표에 저장, 기존 의견이 있으면 아래 줄에 이어서 추가)"
                  value={formWorkerOpinion}
                  onChange={(e) => setFormWorkerOpinion(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginTop: 12,
                }}
              >
<div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    flex: 1,
                    minWidth: 280,
                  }}
                >
                  {/* 점검결과 (별도) */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <b style={{ fontSize: 13, minWidth: 62 }}>점검결과:</b>
                    {(
                      [
                        {
                          value: "불량",
                          label: "불량 (X)",
                          border: "#dc2626",
                          bg: "#fef2f2",
                          color: "#dc2626",
                        },
                        {
                          value: "미흡",
                          label: "미흡 (△)",
                          border: "#d97706",
                          bg: "#fffbeb",
                          color: "#b45309",
                        },
                        {
                          value: "양호",
                          label: "양호 (○)",
                          border: "#15803d",
                          bg: "#f0fdf4",
                          color: "#15803d",
                        },
                      ] as {
                        value: InspectionResultKey;
                        label: string;
                        border: string;
                        bg: string;
                        color: string;
                      }[]
                    ).map((opt) => {
                      const active = formResult === opt.value;
                      return (
                        <label
                          key={opt.value}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "5px 11px",
                            borderRadius: 8,
                            border: active
                              ? `1.5px solid ${opt.border}`
                              : "1px solid #cbd5e1",
                            background: active ? opt.bg : "#f8fafc",
                            color: active ? opt.color : "#334155",
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="radio"
                            name="formResult"
                            checked={active}
                            onChange={() => setFormResult(opt.value)}
                          />
                          {opt.label}
                        </label>
                      );
                    })}
                  </div>

                  {/* 진행상태 (별도) */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <b style={{ fontSize: 13, minWidth: 62 }}>진행상태:</b>
                    {(["미개선", "개선중", "개선완료"] as StatusKey[]).map(
                      (st) => {
                        const active = formStatus === st;
                        return (
                          <label
                            key={st}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "5px 11px",
                              borderRadius: 8,
                              border: active
                                ? "1.5px solid #1d4ed8"
                                : "1px solid #cbd5e1",
                              background: active ? "#eff6ff" : "#f8fafc",
                              color: active ? "#1d4ed8" : "#334155",
                              fontSize: 13,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="radio"
                              name="formStatus"
                              checked={active}
                              onChange={() => setFormStatus(st)}
                            />
                            {st}
                          </label>
                        );
                      }
                    )}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {editingItem && (
                    <button
                      type="button"
                      className="btn secondary"
                      style={{
                        padding: "10px 14px",
                        fontSize: 13.5,
                        fontWeight: 700,
                        background: "#ffffff",
                      }}
                      onClick={cancelEditPatrolItem}
                    >
                      수정 취소
                    </button>
                  )}
                  <button
                    type="submit"
                    className="btn"
                    disabled={submitting}
                    style={{
                      padding: "10px 20px",
                      fontSize: 14,
                      fontWeight: 800,
                      background: editingItem ? "#d97706" : undefined,
                      borderColor: editingItem ? "#d97706" : undefined,
                    }}
                  >
                    {submitting
                      ? "사진 압축 및 저장 중..."
                      : editingItem
                      ? "💾 수정 내용 저장하기"
                      : "+ 지적사항 등록하기"}
                  </button>
                </div>
              </div>
            </form>

            {/* 누적 지적사항 및 개선 전·후 사진 관리 목록 */}
            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 17 }}>
                  🔍 누적 지적사항 및 개선 조치 현황 ({filteredItems.length}건)
                </h2>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <input
                    type="month"
                    className="input"
                    style={{ width: 145, padding: "5px 8px", fontSize: 12.5 }}
                    value={filterMonth}
                    onChange={(e) => setFilterMonth(e.target.value)}
                  />
                  <select
                    className="input"
                    style={{ width: 125, padding: "5px 8px", fontSize: 12.5 }}
                    value={filterPlant}
                    onChange={(e) => setFilterPlant(e.target.value)}
                  >
                    <option value="전체">전체 공장</option>
                    <option value="광양 공장">광양 공장</option>
                    <option value="광양 제2공장">광양 제2공장</option>
                  </select>
<select
                    className="input"
                    style={{ width: 115, padding: "5px 8px", fontSize: 12.5 }}
                    value={filterPartner}
                    onChange={(e) => setFilterPartner(e.target.value)}
                  >
                    <option value="전체">전체 업체</option>
                    {Array.from(
                      new Set([
                        ...PARTNERS,
                        ...items.map((it) => it.partner).filter(Boolean),
                      ])
                    ).map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input"
                    style={{ width: 110, padding: "5px 8px", fontSize: 12.5 }}
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                  >
                    <option value="전체">전체 상태</option>
                    <option value="미개선">미개선</option>
                    <option value="개선중">개선중</option>
                    <option value="개선완료">개선완료</option>
                  </select>
                </div>
              </div>

              {loading ? (
                <div className="empty">데이터를 불러오는 중...</div>
              ) : filteredItems.length === 0 ? (
                <div className="empty">해당 조건에 등록된 지적사항이 없습니다.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {filteredItems.map((row) => {
const rowResult = resolveItemResult(row);
                    const resultBadgeStyle =
                      rowResult === "불량"
                        ? { background: "#fee2e2", color: "#dc2626" }
                        : rowResult === "미흡"
                        ? { background: "#fef3c7", color: "#b45309" }
                        : { background: "#dcfce7", color: "#15803d" };
                    const badgeStyle =
                      row.status === "개선완료"
                        ? { background: "#dcfce7", color: "#15803d" }
                        : row.status === "개선중"
                        ? { background: "#fef3c7", color: "#b45309" }
                        : { background: "#fee2e2", color: "#dc2626" };

                    return (
                      <div
                        key={row.id}
                        style={{
                          border: "1px solid #cbd5e1",
                          borderRadius: 12,
                          padding: 14,
                          background: "#ffffff",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 8,
                            marginBottom: 8,
                          }}
                        >
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
<span
                              style={{
                                ...resultBadgeStyle,
                                padding: "3px 9px",
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 800,
                              }}
                            >
                              {RESULT_SYMBOL_MAP[rowResult]} {rowResult}
                            </span>
                            <span
                              style={{
                                ...badgeStyle,
                                padding: "3px 9px",
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 800,
                              }}
                            >
                              {row.status}
                            </span>
                            <b style={{ fontSize: 13.5 }}>{row.inspection_date}</b>
                            <span className="pill">{row.plant}</span>
                            <span
                              className="pill"
                              style={{ background: "#eff6ff", color: "#1d4ed8" }}
                            >
                              {row.partner}
                              {row.line_name ? ` (${row.line_name})` : ""}
                            </span>
                          </div>

<div
                            style={{
                              display: "flex",
                              gap: 6,
                              alignItems: "center",
                              flexWrap: "wrap",
                            }}
                          >
                            <select
                              className="input"
                              aria-label="점검결과"
                              style={{
                                padding: "4px 6px",
                                fontSize: 12,
                                fontWeight: 700,
                                width: 86,
                              }}
                              value={rowResult}
                              onChange={(e) =>
                                handleResultChange(
                                  row,
                                  e.target.value as InspectionResultKey
                                )
                              }
                            >
                              <option value="불량">X 불량</option>
                              <option value="미흡">△ 미흡</option>
                              <option value="양호">○ 양호</option>
                            </select>

                            <select
                              className="input"
                              aria-label="진행상태"
                              style={{
                                padding: "4px 6px",
                                fontSize: 12,
                                fontWeight: 700,
                                width: 92,
                              }}
                              value={row.status}
                              onChange={(e) =>
                                handleStatusChange(row, e.target.value as StatusKey)
                              }
                            >
                              <option value="미개선">미개선</option>
                              <option value="개선중">개선중</option>
                              <option value="개선완료">개선완료</option>
                            </select>
                            <label
                              className="btn secondary"
                              style={{
                                padding: "5px 9px",
                                fontSize: 12,
                                cursor: "pointer",
                                margin: 0,
                              }}
                            >
                              {uploadingAfterId === row.id
                                ? "업로드중..."
                                : row.after_photo_url
                                ? "📷 개선후 교체"
                                : "📷 개선후 첨부"}
                              <input
                                type="file"
                                accept="image/*"
                                style={{ display: "none" }}
                                disabled={uploadingAfterId === row.id}
                                onChange={(e) => handleUploadAfterPhoto(row, e)}
                              />
                            </label>

<button
                              type="button"
                              className="btn secondary"
                              style={{
                                padding: "5px 9px",
                                fontSize: 12,
                                background: "#fffbeb",
                                color: "#b45309",
                                borderColor: "#fcd34d",
                                fontWeight: 700,
                              }}
                              onClick={() => startEditPatrolItem(row)}
                            >
                              ✏️ 수정
                            </button>

                            <button
                              type="button"
                              className="btn secondary"
                              style={{
                                padding: "5px 8px",
                                fontSize: 12,
                                color: "#dc2626",
                              }}
                              onClick={() => handleDeleteItem(row)}
                            >
                              삭제
                            </button>
                          </div>
                        </div>

                        <div style={{ fontSize: 13, marginBottom: 6 }}>
                          <span style={{ color: "#475569", fontWeight: 700 }}>
                            [{row.category}] {row.check_item}
                          </span>
                          <div style={{ fontWeight: 700, fontSize: 14, marginTop: 2 }}>
                            · 지적: {row.finding_text}
                          </div>
                          {row.action_text && (
                            <div style={{ color: "#15803d", marginTop: 2 }}>
                              · 조치: {row.action_text}
                            </div>
                          )}
                        </div>

{(row.before_photo_url || row.after_photo_url) && (
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr",
                              gap: 10,
                              marginTop: 8,
                            }}
                          >
                            <div
                              style={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 8,
                                padding: 6,
                                background: "#f8fafc",
                                textAlign: "center",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  color: "#dc2626",
                                  marginBottom: 4,
                                }}
                              >
                                개선 전 (Before)
                              </div>
                              {row.before_photo_url ? (
                                <>
                                  <a
                                    href={row.before_photo_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="클릭하여 원본 크기로 보기"
                                    style={{ display: "block" }}
                                  >
                                    <img
                                      src={row.before_photo_url}
                                      alt="개선 전"
                                      style={{
                                        width: "100%",
                                        maxHeight: 190,
                                        objectFit: "contain",
                                        borderRadius: 6,
                                        display: "block",
                                      }}
                                    />
                                  </a>
                                  <div
                                    style={{
                                      display: "flex",
                                      justifyContent: "center",
                                      gap: 6,
                                      flexWrap: "wrap",
                                      marginTop: 6,
                                    }}
                                  >
                                    <button
                                      type="button"
                                      className="btn secondary"
                                      disabled={
                                        downloadingPhotoKey ===
                                        `${row.id}_before`
                                      }
                                      style={{
                                        padding: "4px 10px",
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        color: "#1d4ed8",
                                        borderColor: "#bfdbfe",
                                        background: "#eff6ff",
                                      }}
                                      onClick={() =>
                                        handleDownloadPhoto(row, "before")
                                      }
                                    >
                                      {downloadingPhotoKey ===
                                      `${row.id}_before`
                                        ? "저장 중..."
                                        : "📥 사진 다운로드"}
                                    </button>
                                    <a
                                      href={row.before_photo_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn secondary"
                                      style={{
                                        padding: "4px 9px",
                                        fontSize: 11.5,
                                        textDecoration: "none",
                                        background: "#ffffff",
                                      }}
                                    >
                                      🔍 원본 보기
                                    </a>
                                  </div>
                                </>
                              ) : (
                                <div className="muted" style={{ padding: "36px 0", fontSize: 12 }}>
                                  사진 없음
                                </div>
                              )}
                            </div>

                            <div
                              style={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 8,
                                padding: 6,
                                background: "#f8fafc",
                                textAlign: "center",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  color: "#15803d",
                                  marginBottom: 4,
                                }}
                              >
                                개선 후 (After)
                              </div>
                              {row.after_photo_url ? (
                                <>
                                  <a
                                    href={row.after_photo_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="클릭하여 원본 크기로 보기"
                                    style={{ display: "block" }}
                                  >
                                    <img
                                      src={row.after_photo_url}
                                      alt="개선 후"
                                      style={{
                                        width: "100%",
                                        maxHeight: 190,
                                        objectFit: "contain",
                                        borderRadius: 6,
                                        display: "block",
                                      }}
                                    />
                                  </a>
                                  <div
                                    style={{
                                      display: "flex",
                                      justifyContent: "center",
                                      gap: 6,
                                      flexWrap: "wrap",
                                      marginTop: 6,
                                    }}
                                  >
                                    <button
                                      type="button"
                                      className="btn secondary"
                                      disabled={
                                        downloadingPhotoKey ===
                                        `${row.id}_after`
                                      }
                                      style={{
                                        padding: "4px 10px",
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        color: "#1d4ed8",
                                        borderColor: "#bfdbfe",
                                        background: "#eff6ff",
                                      }}
                                      onClick={() =>
                                        handleDownloadPhoto(row, "after")
                                      }
                                    >
                                      {downloadingPhotoKey ===
                                      `${row.id}_after`
                                        ? "저장 중..."
                                        : "📥 사진 다운로드"}
                                    </button>
                                    <a
                                      href={row.after_photo_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn secondary"
                                      style={{
                                        padding: "4px 9px",
                                        fontSize: 11.5,
                                        textDecoration: "none",
                                        background: "#ffffff",
                                      }}
                                    >
                                      🔍 원본 보기
                                    </a>
                                  </div>
                                </>
                              ) : (
                                <div className="muted" style={{ padding: "36px 0", fontSize: 12 }}>
                                  조치 완료 후 첨부
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

{/* ==================== 탭 2: 현장 순회 점검표 (기간 출력·월수금 자동 기본·공휴일 제외) ==================== */}
        {activeTab === "daily" && (() => {
          const todayYmd = getTodayYmd();
          const resolvedInspectorName =
            inspectorSelect === "직접입력"
              ? customInspectorName.trim()
              : inspectorSelect;

          const { dates: rawDates, truncated: rangeTruncated } =
            enumerateDatesYmd(dailyStartDate, dailyEndDate, 366);
          const orderedDates =
            dailySortOrder === "asc" ? rawDates : [...rawDates].reverse();

          const targetPlants = PLANTS.filter(
            (p) => dailyPrintTarget === "all" || dailyPrintTarget === p.key
          );

const itemsByDatePlant = new Map<string, PatrolItemRow[]>();
          for (const it of dailyRangeItems) {
            const k = `${it.inspection_date}__${it.plant}`;
            const arr = itemsByDatePlant.get(k) || [];
            arr.push(it);
            itemsByDatePlant.set(k, arr);
          }

          const notesByDatePlant = new Map<string, DailyNoteRow>();
          for (const n of dailyRangeNotes) {
            notesByDatePlant.set(`${n.inspection_date}__${n.plant}`, n);
          }

          const excludedByDate = new Map<string, ExcludedDateRow[]>();
          for (const ex of excludedDates) {
            const arr = excludedByDate.get(ex.exclude_date) || [];
            arr.push(ex);
            excludedByDate.set(ex.exclude_date, arr);
          }

          function findExclusion(ymd: string, plantKey: PlantKey): string {
            const list = excludedByDate.get(ymd) || [];
            const exact = list.find((r) => r.plant === plantKey);
            if (exact) return exact.reason || "휴무·제외";
            const allRow = list.find((r) => r.plant === "전체");
            if (allRow) return allRow.reason || "휴무·제외";
            const builtin = getBuiltinHolidayName(ymd);
            if (builtin) return builtin;
            return "";
          }

          const allBuiltEntries: DailySheetEntry[] = [];
          const skippedMwfNotices: {
            date: string;
            weekdayLabel: string;
            plant: PlantKey;
            reason: string;
          }[] = [];

          for (const ymd of orderedDates) {
            const dow = getLocalDayOfWeek(ymd);
            const weekdayLabel = WEEKDAY_KO[dow];
            const isMwf = dow === 1 || dow === 3 || dow === 5;

            for (const plantObj of targetPlants) {
              const mapKey = `${ymd}__${plantObj.key}`;
              const dayItems = itemsByDatePlant.get(mapKey) || [];
              const dayNote = notesByDatePlant.get(mapKey) || null;
              const exclReason = findExclusion(ymd, plantObj.key);

              if (dayItems.length > 0 || hasDailyNoteContent(dayNote)) {
                allBuiltEntries.push({
                  date: ymd,
                  weekdayLabel,
                  plantObj,
                  mode: "actual",
                  inspectionKind: isMwf ? "regular" : "extra",
                  kindLabel: isMwf ? "정기 순회점검" : "수시·추가 점검",
                  items: dayItems,
                  dailyNote: dayNote,
                  holidayOrExcludeLabel: exclReason,
                });
              } else if (isMwf) {
                if (exclReason) {
                  skippedMwfNotices.push({
                    date: ymd,
                    weekdayLabel,
                    plant: plantObj.key,
                    reason: exclReason,
                  });
                } else if (skipFutureAutoDates && ymd > todayYmd) {
                  // 미래 날짜는 기본 자동 생성하지 않음
                } else {
                  allBuiltEntries.push({
                    date: ymd,
                    weekdayLabel,
                    plantObj,
                    mode: "auto",
                    inspectionKind: "regular",
                    kindLabel: "정기 순회점검",
                    items: [],
                    dailyNote: null,
                    holidayOrExcludeLabel: "",
                  });
                }
              }
            }
          }

          const visibleEntries = allBuiltEntries.filter((entry) => {
            if (dailyEntryFilter === "regular") {
              return entry.inspectionKind === "regular";
            }
            if (dailyEntryFilter === "extra") {
              return entry.inspectionKind === "extra";
            }
            return true;
          });

          const autoCount = visibleEntries.filter((e) => e.mode === "auto").length;
          const actualRegularCount = visibleEntries.filter(
            (e) => e.mode === "actual" && e.inspectionKind === "regular"
          ).length;
          const extraCount = visibleEntries.filter(
            (e) => e.inspectionKind === "extra"
          ).length;
          const totalFindingCount = visibleEntries.reduce(
            (acc, e) => acc + e.items.length,
            0
          );

          return (
            <div>
              {/* 기간·필터·인쇄 설정 바 */}
              <div className="card no-print" style={{ marginBottom: 14 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                    marginBottom: 10,
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: 17 }}>
                      📋 현장 순회 점검표 — 기간 일괄 조회·출력
                    </h2>
                    <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                      <b>월·수·금</b>(공휴일·휴무 제외)은 미등록 시 전 항목 <b>○ (양호) / 특이사항 없음</b>으로 자동 채워지며, 현장 등록 시 해당 일지로 자동 대체됩니다. <b>화·목·주말</b>은 직접 등록한 건만 출력됩니다.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
<button
                      type="button"
                      className="btn"
                      style={{
                        fontSize: 12.5,
                        background: "#0f766e",
                        borderColor: "#0f766e",
                        fontWeight: 800,
                      }}
                      onClick={() =>
                        openDailyNoteEditor(
                          getTodayYmd(),
                          dailyPrintTarget === "all"
                            ? "광양 공장"
                            : dailyPrintTarget,
                          false
                        )
                      }
                    >
                      📝 날짜 지정 일지 작성·덧붙이기
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      style={{
                        fontSize: 12.5,
                        background: showHolidayManager ? "#fef3c7" : "#ffffff",
                        borderColor: showHolidayManager ? "#f59e0b" : "#cbd5e1",
                        color: "#92400e",
                        fontWeight: 800,
                      }}
                      onClick={() => setShowHolidayManager((v) => !v)}
                    >
                      🚫 휴무·임시공휴일 관리 ({excludedDates.length}건)
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{
                        background: "#0284c7",
                        borderColor: "#0284c7",
                        fontWeight: 800,
                      }}
                      disabled={visibleEntries.length === 0}
                      onClick={() => window.print()}
                    >
                      🖨️ 선택 기간 A4 일괄 인쇄 ({visibleEntries.length}장)
                    </button>
                  </div>
                </div>

                {/* 날짜 범위 및 빠른 선택 */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                    marginBottom: 10,
                  }}
                >
                  <b style={{ fontSize: 13 }}>출력 기간:</b>
                  <input
                    type="date"
                    className="input"
                    style={{ width: 150, padding: "6px 8px", fontSize: 13 }}
                    value={dailyStartDate}
                    onChange={(e) => setDailyStartDate(e.target.value)}
                  />
                  <span>~</span>
                  <input
                    type="date"
                    className="input"
                    style={{ width: 150, padding: "6px 8px", fontSize: 13 }}
                    value={dailyEndDate}
                    onChange={(e) => setDailyEndDate(e.target.value)}
                  />

                  {[
                    {
                      label: "오늘",
                      onClick: () => {
                        const t = getTodayYmd();
                        setDailyStartDate(t);
                        setDailyEndDate(t);
                      },
                    },
                    {
                      label: "이번 주",
                      onClick: () => {
                        const w = getWeekRangeYmd(getTodayYmd());
                        setDailyStartDate(w.start);
                        setDailyEndDate(w.end);
                      },
                    },
                    {
                      label: "이번 달",
                      onClick: () => {
                        const m = getMonthRangeYmd(getCurrentYm());
                        setDailyStartDate(m.start);
                        setDailyEndDate(m.end);
                      },
                    },
                    {
                      label: "지난달",
                      onClick: () => {
                        const now = new Date();
                        const prev = new Date(
                          now.getFullYear(),
                          now.getMonth() - 1,
                          1
                        );
                        const ym = `${prev.getFullYear()}-${String(
                          prev.getMonth() + 1
                        ).padStart(2, "0")}`;
                        const m = getMonthRangeYmd(ym);
                        setDailyStartDate(m.start);
                        setDailyEndDate(m.end);
                      },
                    },
                    {
                      label: "최근 3개월",
                      onClick: () => {
                        const t = getTodayYmd();
                        setDailyStartDate(shiftDaysYmd(t, -89));
                        setDailyEndDate(t);
                      },
                    },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="btn secondary"
                      style={{ padding: "5px 9px", fontSize: 12 }}
                      onClick={preset.onClick}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* 필터·순찰자·출력 옵션 */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                    paddingTop: 8,
                    borderTop: "1px solid #e2e8f0",
                    fontSize: 12.5,
                  }}
                >
                  <select
                    className="input"
                    style={{ width: 175, padding: "5px 8px", fontSize: 12.5 }}
                    value={dailyPrintTarget}
                    onChange={(e) =>
                      setDailyPrintTarget(
                        e.target.value as "all" | "광양 공장" | "광양 제2공장"
                      )
                    }
                  >
                    <option value="all">공장: 전체 (1·2공장)</option>
                    <option value="광양 공장">동아스틸 제1공장만</option>
                    <option value="광양 제2공장">동아스틸 제2공장만</option>
                  </select>

                  <select
                    className="input"
                    style={{ width: 165, padding: "5px 8px", fontSize: 12.5 }}
                    value={dailyEntryFilter}
                    onChange={(e) =>
                      setDailyEntryFilter(
                        e.target.value as "all" | "regular" | "extra"
                      )
                    }
                  >
                    <option value="all">구분: 전체 일지</option>
                    <option value="regular">정기(월·수·금)만</option>
                    <option value="extra">수시·추가(화·목·주말)만</option>
                  </select>

<select
                    className="input"
                    style={{ width: 195, padding: "5px 8px", fontSize: 12.5 }}
                    value={dailySortOrder}
                    onChange={(e) =>
                      setDailySortOrder(e.target.value as "asc" | "desc")
                    }
                  >
                    <option value="asc">오래된 날짜순 (철하기용)</option>
                    <option value="desc">최신 날짜순</option>
                  </select>

                  <div style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <b style={{ fontSize: 12.5 }}>순찰자:</b>
                    <select
                      className="input"
                      style={{ width: 112, padding: "5px 8px", fontSize: 12.5, fontWeight: 700 }}
                      value={inspectorSelect}
                      onChange={(e) => {
                        setInspectorSelect(e.target.value);
                        if (e.target.value !== "직접입력") {
                          setCustomInspectorName("");
                        }
                      }}
                    >
                      {INSPECTOR_PRESETS.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                      <option value="직접입력">직접입력</option>
                    </select>
                    {inspectorSelect === "직접입력" && (
                      <input
                        className="input"
                        style={{ width: 115, padding: "5px 8px", fontSize: 12.5 }}
                        placeholder="순찰자 성명"
                        value={customInspectorName}
                        onChange={(e) => setCustomInspectorName(e.target.value)}
                      />
                    )}
                  </div>

                  <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={includeSummaryCover}
                      onChange={(e) => setIncludeSummaryCover(e.target.checked)}
                    />
                    요약 표지 포함
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={includeApprovalBox}
                      onChange={(e) => setIncludeApprovalBox(e.target.checked)}
                    />
                    결재란 표시
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={includePhotosOnPrint}
                      onChange={(e) => setIncludePhotosOnPrint(e.target.checked)}
                    />
                    지적 사진 별지 첨부
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={skipFutureAutoDates}
                      onChange={(e) => setSkipFutureAutoDates(e.target.checked)}
                    />
                    오늘까지만 자동 생성
                  </label>
                </div>

                {/* 요약 배지 */}
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    marginTop: 10,
                    fontSize: 12,
                  }}
                >
                  <span className="pill" style={{ background: "#e2e8f0", color: "#0f172a", fontWeight: 800 }}>
                    출력 대상: {visibleEntries.length}장
                  </span>
                  <span className="pill" style={{ background: "#f0fdf4", color: "#15803d", fontWeight: 700 }}>
                    자동 기본(양호): {autoCount}장
                  </span>
                  <span className="pill" style={{ background: "#eff6ff", color: "#1d4ed8", fontWeight: 700 }}>
                    월·수·금 직접 등록(대체): {actualRegularCount}장
                  </span>
                  <span className="pill" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 700 }}>
                    화·목·주말 추가점검: {extraCount}장
                  </span>
                  <span className="pill" style={{ background: "#fee2e2", color: "#dc2626", fontWeight: 700 }}>
                    기간 총 지적건수: {totalFindingCount}건
                  </span>
                  {skippedMwfNotices.length > 0 && (
                    <span className="pill" style={{ background: "#f1f5f9", color: "#475569", fontWeight: 700 }}>
                      공휴일·휴무 자동 제외: {skippedMwfNotices.length}건
                    </span>
                  )}
                </div>

                {dailyStartDate && dailyEndDate && dailyStartDate > dailyEndDate && (
                  <div style={{ marginTop: 8, color: "#dc2626", fontSize: 12.5, fontWeight: 700 }}>
                    ※ 시작일이 종료일보다 늦습니다. 기간을 다시 선택해 주세요.
                  </div>
                )}
                {rangeTruncated && (
                  <div style={{ marginTop: 8, color: "#b45309", fontSize: 12.5, fontWeight: 700 }}>
                    ※ 한 번에 최대 366일(1년)까지 조회·인쇄할 수 있습니다.
                  </div>
                )}
{excludedLoadError && (
                  <div style={{ marginTop: 8, color: "#b91c1c", fontSize: 12.5 }}>
                    ※ 휴무·임시공휴일 테이블(<code>patrol_excluded_dates</code>) 조회 실패: {excludedLoadError}
                  </div>
                )}
                {dailyNoteLoadError && (
                  <div style={{ marginTop: 8, color: "#b91c1c", fontSize: 12.5 }}>
                    ※ 일지 추가내용 테이블(<code>patrol_daily_notes</code>) 조회 실패: {dailyNoteLoadError} (1단계 SQL 실행 후 새로고침해 주세요)
                  </div>
                )}
                {skippedMwfNotices.length > 0 && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: "7px 10px",
                      borderRadius: 8,
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      fontSize: 12,
                      color: "#475569",
                    }}
                  >
                    <b>자동 생성 제외된 월·수·금:</b>{" "}
                    {skippedMwfNotices
                      .slice(0, 12)
                      .map(
                        (s) =>
                          `${s.date}(${s.weekdayLabel}) ${s.plant.replace("광양 ", "")}·${s.reason}`
                      )
                      .join(" / ")}
                    {skippedMwfNotices.length > 12
                      ? ` 외 ${skippedMwfNotices.length - 12}건`
                      : ""}
                  </div>
                )}
              </div>

              {/* 임시공휴일·휴무일 등록/수정/해제 패널 */}
              {showHolidayManager && (
                <div
                  className="card no-print"
                  style={{
                    marginBottom: 14,
                    border: "1.5px solid #f59e0b",
                    background: "#fffbeb",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <div>
                      <b style={{ fontSize: 15, color: "#92400e" }}>
                        🚫 임시공휴일 · 회사휴무 · 연차/출장 등록 및 수정·해제
                      </b>
                      <div style={{ fontSize: 12, color: "#78350f", marginTop: 2 }}>
                        여기에 등록한 날짜는 월·수·금이어도 자동 생성되지 않습니다. 잘못 넣은 날짜는 아래 목록에서 수정·해제할 수 있습니다.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ padding: "4px 10px", fontSize: 12 }}
                      onClick={() => setShowHolidayManager(false)}
                    >
                      닫기
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveExcludeDate}
                    style={{
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                      alignItems: "flex-end",
                      marginBottom: 12,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 3 }}>
                        날짜 *
                      </div>
                      <input
                        type="date"
                        className="input"
                        style={{ width: 150, padding: "6px 8px", fontSize: 13 }}
                        value={newExcludeDate}
                        onChange={(e) => setNewExcludeDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 3 }}>
                        적용 공장
                      </div>
                      <select
                        className="input"
                        style={{ width: 145, padding: "6px 8px", fontSize: 13 }}
                        value={newExcludePlant}
                        onChange={(e) =>
                          setNewExcludePlant(
                            e.target.value as "전체" | PlantKey
                          )
                        }
                      >
                        <option value="전체">전체 (1·2공장)</option>
                        <option value="광양 공장">제1공장만</option>
                        <option value="광양 제2공장">제2공장만</option>
                      </select>
                    </div>
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 3 }}>
                        사유 *
                      </div>
                      <input
                        className="input"
                        style={{ width: 155, padding: "6px 8px", fontSize: 13 }}
                        placeholder="임시공휴일 / 연차 / 휴무"
                        value={newExcludeReason}
                        onChange={(e) => setNewExcludeReason(e.target.value)}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 3 }}>
                        메모 (선택)
                      </div>
                      <input
                        className="input"
                        style={{ padding: "6px 8px", fontSize: 13 }}
                        placeholder="예: 정부 지정 임시공휴일"
                        value={newExcludeNote}
                        onChange={(e) => setNewExcludeNote(e.target.value)}
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn"
                      disabled={savingExclude}
                      style={{
                        background: editingExcludeId ? "#d97706" : "#b45309",
                        borderColor: editingExcludeId ? "#d97706" : "#b45309",
                        fontWeight: 800,
                      }}
                    >
                      {savingExclude
                        ? "저장 중..."
                        : editingExcludeId
                        ? "수정 저장"
                        : "+ 제외일 등록"}
                    </button>
                    {editingExcludeId && (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={resetExcludeForm}
                      >
                        취소
                      </button>
                    )}
                  </form>

                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                    {["임시공휴일", "회사 창립·휴무일", "개인 연차·휴가", "출장·교육", "설비 정전·비가동"].map(
                      (quickReason) => (
                        <button
                          key={quickReason}
                          type="button"
                          onClick={() => setNewExcludeReason(quickReason)}
                          style={{
                            padding: "3px 9px",
                            borderRadius: 999,
                            border: "1px solid #fcd34d",
                            background:
                              newExcludeReason === quickReason
                                ? "#f59e0b"
                                : "#ffffff",
                            color:
                              newExcludeReason === quickReason
                                ? "#ffffff"
                                : "#92400e",
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {quickReason}
                        </button>
                      )
                    )}
                  </div>

                  <div
                    style={{
                      background: "#ffffff",
                      border: "1px solid #fde68a",
                      borderRadius: 8,
                      maxHeight: 220,
                      overflowY: "auto",
                    }}
                  >
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                      <thead>
                        <tr style={{ background: "#fef3c7" }}>
                          <th style={{ padding: "6px 8px", textAlign: "left" }}>날짜</th>
                          <th style={{ padding: "6px 8px", textAlign: "left" }}>적용 공장</th>
                          <th style={{ padding: "6px 8px", textAlign: "left" }}>사유</th>
                          <th style={{ padding: "6px 8px", textAlign: "left" }}>메모</th>
                          <th style={{ padding: "6px 8px", width: 120 }}>관리</th>
                        </tr>
                      </thead>
                      <tbody>
                        {excludedDates.length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ padding: 14, textAlign: "center", color: "#64748b" }}>
                              직접 등록된 임시공휴일·휴무일이 없습니다. (양력 법정공휴일·음력 기본 공휴일은 자동 적용 중)
                            </td>
                          </tr>
                        ) : (
                          excludedDates.map((ex) => {
                            const inRange =
                              (!dailyStartDate || ex.exclude_date >= dailyStartDate) &&
                              (!dailyEndDate || ex.exclude_date <= dailyEndDate);
                            return (
                              <tr
                                key={ex.id}
                                style={{
                                  borderTop: "1px solid #fef3c7",
                                  background: inRange ? "#fffdf5" : "#f8fafc",
                                  opacity: inRange ? 1 : 0.72,
                                }}
                              >
                                <td style={{ padding: "6px 8px", fontWeight: 700 }}>
                                  {ex.exclude_date} ({WEEKDAY_KO[getLocalDayOfWeek(ex.exclude_date)]})
                                </td>
                                <td style={{ padding: "6px 8px" }}>
                                  {ex.plant === "전체"
                                    ? "전체"
                                    : PLANT_SHEET_LABELS[ex.plant]}
                                </td>
                                <td style={{ padding: "6px 8px" }}>{ex.reason}</td>
                                <td style={{ padding: "6px 8px", color: "#64748b" }}>
                                  {ex.note || "-"}
                                </td>
                                <td style={{ padding: "6px 8px" }}>
                                  <div style={{ display: "flex", gap: 4 }}>
                                    <button
                                      type="button"
                                      className="btn secondary"
                                      style={{ padding: "3px 7px", fontSize: 11 }}
                                      onClick={() => startEditExcludeDate(ex)}
                                    >
                                      수정
                                    </button>
                                    <button
                                      type="button"
                                      className="btn secondary"
                                      style={{ padding: "3px 7px", fontSize: 11, color: "#dc2626" }}
                                      onClick={() => handleDeleteExcludeDate(ex)}
                                    >
                                      해제
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {dailyRangeLoading ? (
                <div className="card" style={{ textAlign: "center", padding: 28 }}>
                  선택 기간의 현장 순회 점검표를 불러오는 중...
                </div>
              ) : visibleEntries.length === 0 ? (
                <div className="card" style={{ textAlign: "center", padding: 28 }}>
                  <b style={{ fontSize: 15 }}>선택한 기간·조건에 해당하는 점검일지가 없습니다.</b>
                  <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>
                    화·목·주말은 직접 등록된 건만 표시되며, 월·수·금이라도 공휴일·휴무일·미래 날짜는 자동 제외됩니다.
                  </div>
                </div>
              ) : (
                <>
                  {/* 기간 요약 표지 (서류철 맨 앞장) */}
                  {includeSummaryCover && (
                    <div
                      className="card print-sheet"
                      style={{
                        background: "#ffffff",
                        padding: "22px 24px",
                        marginBottom: 20,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 12,
                          borderBottom: "2px solid #0f172a",
                          paddingBottom: 10,
                          marginBottom: 12,
                        }}
                      >
                        <div>
                          <h2 style={{ margin: 0, fontSize: 20 }}>
                            현장 순회 점검표 목록 (기간 요약)
                          </h2>
                          <div style={{ fontSize: 12.5, color: "#334155", marginTop: 4 }}>
                            조회 기간: <b>{dailyStartDate} ~ {dailyEndDate}</b> · 총 일지: <b>{visibleEntries.length}장</b> · 총 지적건수: <b>{totalFindingCount}건</b>
                          </div>
                        </div>
                        {includeApprovalBox && (
                          <table style={{ borderCollapse: "collapse", fontSize: 11, textAlign: "center", flexShrink: 0 }}>
                            <tbody>
                              <tr>
                                <td rowSpan={2} style={{ border: "1px solid #334155", width: 22, background: "#f1f5f9", fontWeight: 700, padding: "2px" }}>
                                  결<br />재
                                </td>
                                <td style={{ border: "1px solid #334155", width: 58, background: "#f8fafc", padding: "3px 4px", fontWeight: 700 }}>
                                  순찰자
                                </td>
                                <td style={{ border: "1px solid #334155", width: 58, background: "#f8fafc", padding: "3px 4px", fontWeight: 700 }}>
                                  검토
                                </td>
                                <td style={{ border: "1px solid #334155", width: 58, background: "#f8fafc", padding: "3px 4px", fontWeight: 700 }}>
                                  승인
                                </td>
                              </tr>
                              <tr>
                                <td style={{ border: "1px solid #334155", height: 38, verticalAlign: "bottom", paddingBottom: 3, fontSize: 10.5, color: "#334155" }}>
                                  {resolvedInspectorName}
                                </td>
                                <td style={{ border: "1px solid #334155", height: 38 }} />
                                <td style={{ border: "1px solid #334155", height: 38 }} />
                              </tr>
                            </tbody>
                          </table>
                        )}
                      </div>

                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
                        <thead>
                          <tr style={{ background: "#f1f5f9" }}>
                            <th style={{ border: "1px solid #334155", padding: "5px", width: 38 }}>No</th>
                            <th style={{ border: "1px solid #334155", padding: "5px", width: 120 }}>점검일자</th>
                            <th style={{ border: "1px solid #334155", padding: "5px", width: 130 }}>점검장소</th>
                            <th style={{ border: "1px solid #334155", padding: "5px", width: 108 }}>점검 구분</th>
                            <th style={{ border: "1px solid #334155", padding: "5px", width: 68 }}>지적건수</th>
                            <th style={{ border: "1px solid #334155", padding: "5px" }}>결과 요약</th>
                            <th style={{ border: "1px solid #334155", padding: "5px", width: 64 }}>확인</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleEntries.map((entry, idx) => {
                            const un = entry.items.filter((x) => x.status === "미개선").length;
                            const ing = entry.items.filter((x) => x.status === "개선중").length;
                            const done = entry.items.filter((x) => x.status === "개선완료").length;
const manualVals = Object.values(
                              entry.dailyNote?.item_memos || {}
                            );
                            const manualX = manualVals.filter(
                              (m) => m?.symbol === "X"
                            ).length;
                            const manualTri = manualVals.filter(
                              (m) => m?.symbol === "△"
                            ).length;
                            const hasNoteText = Boolean(
                              entry.dailyNote?.extra_notes?.trim() ||
                                entry.dailyNote?.worker_opinion?.trim()
                            );
const summaryText =
                              entry.items.length > 0
                                ? `미개선 ${un} / 개선중 ${ing} / 개선완료 ${done}${
                                    hasNoteText ? " + 메모" : ""
                                  }`
                                : manualX > 0 || manualTri > 0
                                ? `수동 불량(X) ${manualX} / 미흡(△) ${manualTri}${
                                    hasNoteText ? " + 메모" : ""
                                  }`
                                : hasNoteText
                                ? "전 항목 ○ (추가메모·의견 반영)"
                                : "전 항목 ○ (특이사항 없음)";
                            return (
                              <tr key={`${entry.date}_${entry.plantObj.key}`}>
                                <td style={{ border: "1px solid #334155", padding: "4px 6px", textAlign: "center" }}>
                                  {idx + 1}
                                </td>
                                <td style={{ border: "1px solid #334155", padding: "4px 6px", textAlign: "center", fontWeight: 700 }}>
                                  {entry.date} ({entry.weekdayLabel})
                                </td>
                                <td style={{ border: "1px solid #334155", padding: "4px 6px", textAlign: "center" }}>
                                  {PLANT_SHEET_LABELS[entry.plantObj.key]}
                                </td>
                                <td style={{ border: "1px solid #334155", padding: "4px 6px", textAlign: "center" }}>
                                  <span>{entry.kindLabel}</span>
                                  {entry.mode === "auto" && (
                                    <span
                                      className="no-print"
                                      style={{
                                        marginLeft: 4,
                                        fontSize: 10,
                                        color: "#15803d",
                                        fontWeight: 700,
                                      }}
                                    >
                                      (자동)
                                    </span>
                                  )}
                                </td>
                                <td
                                  style={{
                                    border: "1px solid #334155",
                                    padding: "4px 6px",
                                    textAlign: "center",
                                    fontWeight: entry.items.length > 0 ? 800 : 400,
                                    color: entry.items.length > 0 ? "#dc2626" : "#475569",
                                  }}
                                >
                                  {entry.items.length}건
                                </td>
                                <td style={{ border: "1px solid #334155", padding: "4px 8px" }}>
                                  {summaryText}
                                  {entry.holidayOrExcludeLabel && (
                                    <span
                                      className="no-print"
                                      style={{ marginLeft: 6, fontSize: 10.5, color: "#b45309", fontWeight: 700 }}
                                    >
                                      [{entry.holidayOrExcludeLabel} 추가등록]
                                    </span>
                                  )}
                                </td>
                                <td style={{ border: "1px solid #334155", padding: "4px 6px", textAlign: "center" }} />
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* 일자·공장별 개별 A4 현장 순회 점검표 */}
                  {visibleEntries.map((entry, idx) => {
const dayPlantItems = entry.items;
                    const dayNote = entry.dailyNote;
                    const hasNoteContent = hasDailyNoteContent(dayNote);
                    const sheetInspectorName =
                      dayNote?.inspector_override?.trim() ||
                      resolvedInspectorName;
                    const needsPageBreak = includeSummaryCover || idx > 0;
                    const photoItems = dayPlantItems.filter(
                      (it) => it.before_photo_url || it.after_photo_url
                    );

                    return (
                      <div key={`wrap_${entry.date}_${entry.plantObj.key}`}>
                        <div
                          className={`card print-sheet ${
                            needsPageBreak ? "page-break-before" : ""
                          }`}
                          style={{
                            background: "#ffffff",
                            padding: "20px 22px",
                            marginBottom: 18,
                          }}
                        >
                          {/* 화면 전용 관리 버튼 바 */}
                          <div
                            className="no-print"
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 6,
                              padding: "6px 10px",
                              borderRadius: 8,
                              marginBottom: 12,
                              background:
                                entry.mode === "auto"
                                  ? "#f0fdf4"
                                  : entry.inspectionKind === "extra"
                                  ? "#fffbeb"
                                  : "#eff6ff",
                              border:
                                entry.mode === "auto"
                                  ? "1px solid #bbf7d0"
                                  : entry.inspectionKind === "extra"
                                  ? "1px solid #fcd34d"
                                  : "1px solid #bfdbfe",
                              fontSize: 12,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <b
                                style={{
                                  color:
                                    entry.mode === "auto"
                                      ? "#15803d"
                                      : entry.inspectionKind === "extra"
                                      ? "#b45309"
                                      : "#1d4ed8",
                                }}
                              >
{entry.mode === "auto"
                                  ? "자동 기본 (전 항목 ○ · 특이사항 없음)"
                                  : dayPlantItems.length > 0 && hasNoteContent
                                  ? "직접 등록 (지적사항 + 추가메모 통합 1장)"
                                  : dayPlantItems.length === 0 && hasNoteContent
                                  ? "직접 작성/수정됨 (추가메모·의견 반영)"
                                  : entry.inspectionKind === "extra"
                                  ? "직접 등록 (화·목·주말 추가점검)"
                                  : "직접 등록 (월·수·금 자동 양호 대체)"}
                              </b>
                              {entry.holidayOrExcludeLabel && (
                                <span style={{ color: "#92400e", fontWeight: 700 }}>
                                  · 휴일/제외일({entry.holidayOrExcludeLabel}) 등록 건
                                </span>
                              )}
                            </div>
<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              <button
                                type="button"
                                className="btn"
                                style={{
                                  padding: "3px 9px",
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  background: "#0f766e",
                                  borderColor: "#0f766e",
                                }}
                                onClick={() =>
                                  openDailyNoteEditor(
                                    entry.date,
                                    entry.plantObj.key,
                                    true
                                  )
                                }
                              >
                                📝 일지 수정·내용 덧붙이기
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "3px 9px", fontSize: 11.5, fontWeight: 700 }}
                                onClick={() =>
                                  openNewPatrolFromDaily(
                                    entry.date,
                                    entry.plantObj.key
                                  )
                                }
                              >
                                {entry.mode === "auto"
                                  ? "✏️ 지적사항 등록(대체)"
                                  : "+ 지적사항 추가 (1번 탭)"}
                              </button>
                              {entry.mode === "auto" && (
                                <button
                                  type="button"
                                  className="btn secondary"
                                  style={{
                                    padding: "3px 9px",
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    color: "#b45309",
                                    borderColor: "#fcd34d",
                                  }}
                                  onClick={() =>
                                    openExcludeFormForDate(
                                      entry.date,
                                      entry.plantObj.key
                                    )
                                  }
                                >
                                  🚫 이 날 휴무/제외
                                </button>
                              )}
                            </div>
                          </div>

                          {/* 문서 제목 */}
                          <h2
                            style={{
                              margin: "0 0 8px 0",
                              fontSize: 22,
                              fontWeight: 900,
                              textAlign: "center",
                              letterSpacing: "4px",
                              color: "#0f172a",
                            }}
                          >
                            현장 순회 점검표
                          </h2>
                          <div
                            style={{
                              height: 6,
                              background: "#cbd5e1",
                              marginBottom: 4,
                            }}
                          />

                          {/* 상단 기본 정보 (원본 엑셀 레이아웃) */}
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 12,
                              marginBottom: 4,
                            }}
                          >
                            <table
                              style={{
                                flex: 1,
                                borderCollapse: "collapse",
                                fontSize: 12,
                              }}
                            >
                              <tbody>
                                <tr>
                                  <th
                                    style={{
                                      width: 88,
                                      textAlign: "left",
                                      padding: "5px 6px",
                                      borderBottom: "1px solid #cbd5e1",
                                      fontWeight: 700,
                                      color: "#0f172a",
                                    }}
                                  >
                                    점검일자 :
                                  </th>
                                  <td
                                    style={{
                                      padding: "5px 6px",
                                      borderBottom: "1px solid #cbd5e1",
                                      fontWeight: 700,
                                      color: "#0f172a",
                                    }}
                                  >
                                    {formatKoreanDateWithDay(entry.date)}
                                  </td>
                                </tr>
                                <tr>
                                  <th
                                    style={{
                                      textAlign: "left",
                                      padding: "5px 6px",
                                      borderBottom: "1px solid #cbd5e1",
                                      fontWeight: 700,
                                      color: "#0f172a",
                                    }}
                                  >
                                    점검장소 :
                                  </th>
                                  <td
                                    style={{
                                      padding: "5px 6px",
                                      borderBottom: "1px solid #cbd5e1",
                                      fontWeight: 700,
                                      color: "#0f172a",
                                    }}
                                  >
                                    {PLANT_SHEET_LABELS[entry.plantObj.key]}
                                    {entry.inspectionKind === "extra" && (
                                      <span
                                        style={{
                                          marginLeft: 8,
                                          fontSize: 11,
                                          color: "#b45309",
                                          fontWeight: 700,
                                        }}
                                      >
                                        [수시·추가 점검]
                                      </span>
                                    )}
                                  </td>
                                </tr>
                                <tr>
                                  <th
                                    style={{
                                      textAlign: "left",
                                      padding: "5px 6px",
                                      fontWeight: 700,
                                      color: "#0f172a",
                                    }}
                                  >
                                    순 찰 자 :
                                  </th>
                                  <td
                                    style={{
                                      padding: "5px 6px",
                                      fontWeight: 700,
                                      color: "#0f172a",
                                    }}
                                  >
<span
                                      style={{
                                        display: "inline-block",
                                        minWidth: 110,
                                        textAlign: "center",
                                      }}
                                    >
                                      {sheetInspectorName}
                                    </span>
                                    <span style={{ marginLeft: 18 }}>(인)</span>
                                  </td>
                                </tr>
                              </tbody>
                            </table>

                            {includeApprovalBox && (
                              <table
                                style={{
                                  borderCollapse: "collapse",
                                  fontSize: 10.5,
                                  textAlign: "center",
                                  flexShrink: 0,
                                }}
                              >
                                <tbody>
                                  <tr>
                                    <td
                                      rowSpan={2}
                                      style={{
                                        border: "1px solid #0f172a",
                                        width: 20,
                                        background: "#f1f5f9",
                                        fontWeight: 700,
                                        padding: "2px",
                                      }}
                                    >
                                      결<br />재
                                    </td>
                                    <td
                                      style={{
                                        border: "1px solid #0f172a",
                                        width: 54,
                                        background: "#f8fafc",
                                        padding: "2px 4px",
                                        fontWeight: 700,
                                      }}
                                    >
                                      순찰자
                                    </td>
                                    <td
                                      style={{
                                        border: "1px solid #0f172a",
                                        width: 54,
                                        background: "#f8fafc",
                                        padding: "2px 4px",
                                        fontWeight: 700,
                                      }}
                                    >
                                      검토
                                    </td>
                                    <td
                                      style={{
                                        border: "1px solid #0f172a",
                                        width: 54,
                                        background: "#f8fafc",
                                        padding: "2px 4px",
                                        fontWeight: 700,
                                      }}
                                    >
                                      승인
                                    </td>
                                  </tr>
                                  <tr>
<td
                                      style={{
                                        border: "1px solid #0f172a",
                                        height: 36,
                                        verticalAlign: "bottom",
                                        paddingBottom: 2,
                                        fontSize: 10,
                                      }}
                                    >
                                      {sheetInspectorName}
                                    </td>
                                    <td style={{ border: "1px solid #0f172a", height: 36 }} />
                                    <td style={{ border: "1px solid #0f172a", height: 36 }} />
                                  </tr>
                                </tbody>
                              </table>
                            )}
                          </div>

                          {/* 표기 기준 안내 */}
                          <div
                            style={{
                              textAlign: "right",
                              fontSize: 10.5,
                              color: "#334155",
                              marginBottom: 4,
                            }}
                          >
※ 점검결과: <b>○</b> 양호 / <b>△</b> 미흡 / <b>X</b> 불량
                            <span
                              className="no-print"
                              style={{
                                marginLeft: 8,
                                color: "#0f766e",
                                fontWeight: 700,
                              }}
                            >
                              (표 안의 기호를 클릭해 바로 변경·저장)
                            </span>
                          </div>

                          {/* 점검표 본문 (점검항목 | 점검사항 | 점검결과 | 비고) */}
                          <table
                            style={{
                              width: "100%",
                              borderCollapse: "collapse",
                              tableLayout: "fixed",
                              fontSize: 10.5,
                              lineHeight: 1.3,
                              border: "1.5px solid #0f172a",
                            }}
                          >
                            <thead>
                              <tr style={{ background: "#f8fafc" }}>
                                <th
                                  style={{
                                    border: "1px solid #0f172a",
                                    borderBottom: "3px double #0f172a",
                                    padding: "6px 4px",
                                    width: "11%",
                                    textAlign: "center",
                                    fontWeight: 800,
                                  }}
                                >
                                  점검항목
                                </th>
                                <th
                                  style={{
                                    border: "1px solid #0f172a",
                                    borderBottom: "3px double #0f172a",
                                    padding: "6px 8px",
                                    width: "57%",
                                    textAlign: "center",
                                    fontWeight: 800,
                                  }}
                                >
                                  점검사항
                                </th>
                                <th
                                  style={{
                                    border: "1px solid #0f172a",
                                    borderBottom: "3px double #0f172a",
                                    padding: "6px 4px",
                                    width: "10%",
                                    textAlign: "center",
                                    fontWeight: 800,
                                  }}
                                >
                                  점검결과
                                </th>
                                <th
                                  style={{
                                    border: "1px solid #0f172a",
                                    borderBottom: "3px double #0f172a",
                                    padding: "6px 6px",
                                    width: "22%",
                                    textAlign: "center",
                                    fontWeight: 800,
                                  }}
                                >
                                  비고
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {CHECKLIST_GROUPS.map((grp) =>
                                grp.items.map((cItem, itemIdx) => {
const matched = dayPlantItems.filter(
                                    (it) => it.check_item === cItem
                                  );
                                  const manualMemo =
                                    dayNote?.item_memos?.[cItem];
const hasBadResult = matched.some(
                                    (it) => resolveItemResult(it) === "불량"
                                  );
                                  const hasWarnResult = matched.some(
                                    (it) => resolveItemResult(it) === "미흡"
                                  );
                                  // 진행상태(개선완료 등)와 무관하게 점검결과(불량 X > 미흡 △ > 양호 ○) 기준 표시
                                  const autoSymbol: "○" | "△" | "X" =
                                    hasBadResult
                                      ? "X"
                                      : hasWarnResult
                                      ? "△"
                                      : "○";                                  const resultSymbol =
                                    manualMemo?.symbol === "○" ||
                                    manualMemo?.symbol === "△" ||
                                    manualMemo?.symbol === "X"
                                      ? manualMemo.symbol
                                      : autoSymbol;
                                  const resultColor =
                                    resultSymbol === "X"
                                      ? "#dc2626"
                                      : resultSymbol === "△"
                                      ? "#b45309"
                                      : "#0f172a";
                                  const noteParts = Array.from(
                                    new Set(
                                      matched.map((it) => {
                                        const who = it.line_name
                                          ? `${it.partner}(${it.line_name})`
                                          : it.partner;
                                        return it.status === "개선완료"
                                          ? `${who} 조치완료`
                                          : who;
                                      })
                                    )
                                  );
                                  if (manualMemo?.note?.trim()) {
                                    noteParts.push(manualMemo.note.trim());
                                  }
const noteText = noteParts.join(", ");
                                  const cellKey = `${entry.date}__${entry.plantObj.key}__${cItem}`;
                                  const isCellSaving = savingCellKey === cellKey;

                                  return (
                                    <tr key={cItem}>
                                      {itemIdx === 0 && (
                                        <td
                                          rowSpan={grp.items.length}
                                          style={{
                                            border: "1px solid #0f172a",
                                            padding: "4px 4px",
                                            textAlign: "center",
                                            fontWeight: 800,
                                            background: "#ffffff",
                                          }}
                                        >
                                          {grp.category}
                                        </td>
                                      )}
                                      <td
                                        style={{
                                          border: "1px solid #0f172a",
                                          padding: "4.5px 7px",
                                          color: "#0f172a",
                                          wordBreak: "keep-all",
                                        }}
                                      >
                                        · {CHECKLIST_PRINT_LABELS[cItem] || cItem}
                                      </td>
<td
                                        style={{
                                          border: "1px solid #0f172a",
                                          padding: "2px 3px",
                                          textAlign: "center",
                                          fontWeight: 800,
                                          fontSize: 13,
                                          color: resultColor,
                                        }}
                                      >
                                        <span className="print-only">
                                          {resultSymbol}
                                        </span>
                                        <select
                                          className="no-print"
                                          aria-label={`${CHECKLIST_PRINT_LABELS[cItem] || cItem} 점검결과`}
                                          disabled={isCellSaving}
                                          value={resultSymbol}
                                          title={
                                            manualMemo?.symbol
                                              ? "고정 지정됨 (클릭해 변경)"
                                              : "클릭해 ○ / △ / X 바로 변경"
                                          }
                                          onChange={(e) => {
                                            const val = e.target.value as
                                              | "○"
                                              | "△"
                                              | "X";
handleQuickSetItemSymbol(
                                              entry.date,
                                              entry.plantObj.key,
                                              cItem,
                                              val === autoSymbol ? "" : val
                                            );
                                          }}
                                          style={{
                                            width: "100%",
                                            padding: "2px 1px",
                                            textAlign: "center",
                                            textAlignLast: "center",
                                            fontWeight: 800,
                                            fontSize: 12.5,
                                            color: resultColor,
                                            background: manualMemo?.symbol
                                              ? resultSymbol === "X"
                                                ? "#fef2f2"
                                                : resultSymbol === "△"
                                                ? "#fffbeb"
                                                : "#f0fdf4"
                                              : "transparent",
                                            border: manualMemo?.symbol
                                              ? `1px solid ${
                                                  resultSymbol === "X"
                                                    ? "#fca5a5"
                                                    : resultSymbol === "△"
                                                    ? "#fcd34d"
                                                    : "#86efac"
                                                }`
                                              : "1px dashed #cbd5e1",
                                            borderRadius: 5,
                                            cursor: isCellSaving
                                              ? "wait"
                                              : "pointer",
                                          }}
                                        >
                                          <option value="○">○</option>
                                          <option value="△">△</option>
                                          <option value="X">X</option>
                                        </select>
                                      </td>
                                      <td
                                        style={{
                                          border: "1px solid #0f172a",
                                          padding: "3px 6px",
                                          fontSize: 10,
                                          color: "#1e293b",
                                          wordBreak: "break-word",
                                        }}
                                      >
                                        {noteText}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>

                          {/* 하단 특이사항 / 근로자 의견청취란 (원본 엑셀 분할 구성) */}
                          <table
                            className="avoid-break"
                            style={{
                              width: "100%",
                              borderCollapse: "collapse",
                              tableLayout: "fixed",
                              marginTop: 8,
                              border: "1.5px solid #0f172a",
                              fontSize: 10.5,
                            }}
                          >
                            <thead>
                              <tr style={{ background: "#f8fafc" }}>
                                <th
                                  style={{
                                    border: "1px solid #0f172a",
                                    padding: "5px 6px",
                                    width: "58%",
                                    textAlign: "center",
                                    fontWeight: 800,
                                  }}
                                >
                                  특이사항
                                </th>
                                <th
                                  style={{
                                    border: "1px solid #0f172a",
                                    padding: "5px 6px",
                                    width: "42%",
                                    textAlign: "center",
                                    fontWeight: 800,
                                  }}
                                >
                                  근로자 의견청취란
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td
                                  style={{
                                    border: "1px solid #0f172a",
                                    padding: "8px 9px",
                                    verticalAlign: "top",
                                  }}
                                >
<div style={{ minHeight: 155, lineHeight: 1.55 }}>
                                    {dayPlantItems.length === 0 &&
                                    !dayNote?.extra_notes?.trim() ? (
                                      <div style={{ color: "#334155", fontWeight: 600 }}>
                                        특이사항 없음 (전 항목 양호)
                                      </div>
                                    ) : (
                                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                        {dayPlantItems.map((it, itemIdx) => (
                                          <div key={it.id}>
                                            <div>
                                              <b>
                                                {itemIdx + 1}. [{it.partner}
                                                {it.line_name ? `/${it.line_name}` : ""}]
                                              </b>{" "}
                                              {it.finding_text}{" "}
                                              <span
                                                style={{
                                                  fontWeight: 800,
                                                  color:
                                                    it.status === "미개선"
                                                      ? "#dc2626"
                                                      : it.status === "개선중"
                                                      ? "#b45309"
                                                      : "#15803d",
                                                }}
                                              >
(
                                                {RESULT_SYMBOL_MAP[resolveItemResult(it)]}·
                                                {resolveItemResult(it)} / {it.status}
                                                )
                                              </span>
                                            </div>
                                            {it.action_text && (
                                              <div style={{ color: "#15803d", paddingLeft: 10 }}>
                                                → {it.action_text}
                                              </div>
                                            )}
                                            <div
                                              className="no-print"
                                              style={{ display: "flex", gap: 5, marginTop: 3, paddingLeft: 10 }}
                                            >
                                              <button
                                                type="button"
                                                className="btn secondary"
                                                style={{
                                                  padding: "2px 7px",
                                                  fontSize: 10.5,
                                                  background: "#fffbeb",
                                                  color: "#b45309",
                                                  borderColor: "#fcd34d",
                                                  fontWeight: 700,
                                                }}
                                                onClick={() => startEditPatrolItem(it)}
                                              >
                                                ✏️ 수정
                                              </button>
                                              <button
                                                type="button"
                                                className="btn secondary"
                                                style={{
                                                  padding: "2px 7px",
                                                  fontSize: 10.5,
                                                  color: "#dc2626",
                                                  fontWeight: 700,
                                                }}
                                                onClick={() => handleDeleteItem(it)}
                                              >
                                                🗑️ 삭제
                                              </button>
                                            </div>
                                          </div>
                                        ))}
</div>
                                    )}
                                    {dayNote?.extra_notes?.trim() && (
                                      <div
                                        style={{
                                          marginTop:
                                            dayPlantItems.length > 0 ? 8 : 0,
                                          paddingTop:
                                            dayPlantItems.length > 0 ? 6 : 0,
                                          borderTop:
                                            dayPlantItems.length > 0
                                              ? "1px dashed #94a3b8"
                                              : "none",
                                          whiteSpace: "pre-wrap",
                                          color: "#0f172a",
                                        }}
                                      >
                                        {dayPlantItems.length > 0 && (
                                          <div
                                            style={{
                                              fontSize: 10,
                                              fontWeight: 800,
                                              color: "#0f766e",
                                              marginBottom: 2,
                                            }}
                                          >
                                            [추가 순회·특이사항 메모]
                                          </div>
                                        )}
                                        {dayNote.extra_notes}
                                      </div>
                                    )}
                                  </div>
                                </td>
<td
                                  style={{
                                    border: "1px solid #0f172a",
                                    padding: "8px 9px",
                                    verticalAlign: "top",
                                  }}
                                >
                                  {(() => {
                                    const opinionCellKey = `${entry.date}__${entry.plantObj.key}`;
                                    const isEditingOpinion =
                                      editingOpinionKey === opinionCellKey;
                                    const hasOpinion = Boolean(
                                      dayNote?.worker_opinion?.trim()
                                    );

                                    if (isEditingOpinion) {
                                      return (
                                        <div style={{ minHeight: 155 }}>
                                          <span
                                            className="print-only"
                                            style={{
                                              lineHeight: 1.55,
                                              whiteSpace: "pre-wrap",
                                              color: "#0f172a",
                                            }}
                                          >
                                            {dayNote?.worker_opinion || ""}
                                          </span>
                                          <div className="no-print">
                                            <textarea
                                              autoFocus
                                              disabled={savingInlineOpinion}
                                              style={{
                                                width: "100%",
                                                minHeight: 118,
                                                padding: "7px 8px",
                                                fontSize: 12,
                                                borderRadius: 6,
                                                border: "1.5px solid #0f766e",
                                                lineHeight: 1.5,
                                                resize: "vertical",
                                                boxSizing: "border-box",
                                              }}
                                              placeholder="근로자 청취 의견·건의사항을 입력하세요 (비우고 저장하면 빈칸 유지)"
                                              value={inlineOpinionDraft}
                                              onChange={(e) =>
                                                setInlineOpinionDraft(
                                                  e.target.value
                                                )
                                              }
                                            />
                                            <div
                                              style={{
                                                display: "flex",
                                                justifyContent: "flex-end",
                                                gap: 5,
                                                marginTop: 5,
                                              }}
                                            >
                                              <button
                                                type="button"
                                                className="btn secondary"
                                                disabled={savingInlineOpinion}
                                                style={{
                                                  padding: "3px 9px",
                                                  fontSize: 11,
                                                }}
                                                onClick={() => {
                                                  setEditingOpinionKey(null);
                                                  setInlineOpinionDraft("");
                                                }}
                                              >
                                                취소
                                              </button>
                                              <button
                                                type="button"
                                                className="btn"
                                                disabled={savingInlineOpinion}
                                                style={{
                                                  padding: "3px 10px",
                                                  fontSize: 11,
                                                  fontWeight: 700,
                                                  background: "#0f766e",
                                                  borderColor: "#0f766e",
                                                }}
                                                onClick={() =>
                                                  handleSaveInlineOpinion(
                                                    entry.date,
                                                    entry.plantObj.key
                                                  )
                                                }
                                              >
                                                {savingInlineOpinion
                                                  ? "저장 중..."
                                                  : "💾 저장"}
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    }

                                    return (
                                      <div>
                                        <div
                                          style={{
                                            minHeight: 155,
                                            lineHeight: 1.55,
                                            whiteSpace: "pre-wrap",
                                            color: "#0f172a",
                                          }}
                                        >
                                          {dayNote?.worker_opinion || ""}
                                        </div>
                                        <div
                                          className="no-print"
                                          style={{
                                            display: "flex",
                                            justifyContent: "flex-end",
                                            marginTop: 6,
                                          }}
                                        >
                                          <button
                                            type="button"
                                            className="btn secondary"
                                            style={{
                                              padding: "3px 9px",
                                              fontSize: 11,
                                              fontWeight: 700,
                                              color: "#0f766e",
                                              borderColor: "#99f6e4",
                                              background: "#f0fdfa",
                                            }}
                                            onClick={() => {
                                              setEditingOpinionKey(
                                                opinionCellKey
                                              );
                                              setInlineOpinionDraft(
                                                dayNote?.worker_opinion || ""
                                              );
                                            }}
                                          >
                                            {hasOpinion
                                              ? "✏️ 의견 수정"
                                              : "✏️ 의견 입력"}
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* 개선 전·후 사진 별지 (옵션 체크 및 사진 있는 경우만 2페이지로 분리 출력) */}
                        {includePhotosOnPrint && photoItems.length > 0 && (
                          <div
                            className="card print-sheet page-break-before"
                            style={{
                              background: "#ffffff",
                              padding: "20px 22px",
                              marginBottom: 18,
                            }}
                          >
                            <h3
                              style={{
                                margin: "0 0 10px 0",
                                fontSize: 15,
                                borderBottom: "2px solid #0f172a",
                                paddingBottom: 6,
                              }}
                            >
                              [별지] 지적 및 개선조치 사진 — {PLANT_SHEET_LABELS[entry.plantObj.key]} ({entry.date})
                            </h3>
                            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                              {photoItems.map((it, pIdx) => (
                                <div
                                  key={`ph_${it.id}`}
                                  className="avoid-break"
                                  style={{
                                    border: "1px solid #0f172a",
                                    padding: 8,
                                    fontSize: 11,
                                  }}
                                >
                                  <div style={{ fontWeight: 700, marginBottom: 6 }}>
                                    {pIdx + 1}. {it.partner}
                                    {it.line_name ? ` (${it.line_name})` : ""} — {it.check_item}: {it.finding_text}
                                  </div>
                                  <div
                                    style={{
                                      display: "grid",
                                      gridTemplateColumns: "1fr 1fr",
                                      gap: 10,
                                      textAlign: "center",
                                    }}
                                  >
                                    <div>
                                      <div style={{ fontSize: 10.5, color: "#dc2626", fontWeight: 700, marginBottom: 3 }}>
                                        개선 전 (Before)
                                      </div>
                                      {it.before_photo_url ? (
                                        <img
                                          src={it.before_photo_url}
                                          alt="개선 전"
                                          style={{
                                            width: "100%",
                                            maxHeight: 200,
                                            objectFit: "contain",
                                            border: "1px solid #e2e8f0",
                                          }}
                                        />
                                      ) : (
                                        <div style={{ padding: "36px 0", color: "#94a3b8" }}>
                                          사진 없음
                                        </div>
                                      )}
                                    </div>
                                    <div>
                                      <div style={{ fontSize: 10.5, color: "#15803d", fontWeight: 700, marginBottom: 3 }}>
                                        개선 후 (After)
                                      </div>
                                      {it.after_photo_url ? (
                                        <img
                                          src={it.after_photo_url}
                                          alt="개선 후"
                                          style={{
                                            width: "100%",
                                            maxHeight: 200,
                                            objectFit: "contain",
                                            border: "1px solid #e2e8f0",
                                          }}
                                        />
                                      ) : (
                                        <div style={{ padding: "36px 0", color: "#94a3b8" }}>
                                          미첨부
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          );
        })()}        {/* ==================== 탭 3: 월별 안전보건협의체 집계표 & 엑셀 ==================== */}
        {activeTab === "monthly" && (
          <div>
            <div
              className="card no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 16,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <b style={{ fontSize: 14 }}>협의체 보고 월 선택:</b>
                <input
                  type="month"
                  className="input"
                  style={{ width: 165 }}
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn"
                  style={{ background: "#15803d", borderColor: "#15803d" }}
                  onClick={handleDownloadMonthlyCsv}
                >
                  📥 엑셀(CSV) 파일 다운로드
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ background: "#0284c7", borderColor: "#0284c7" }}
                  onClick={() => window.print()}
                >
                  🖨️ A4 보고서 인쇄 / PDF 저장
                </button>
              </div>
            </div>

            {/* 협의체 보고용 요약 카드 */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                gap: 10,
                marginBottom: 16,
              }}
            >
              <div className="card" style={{ textAlign: "center", padding: 14 }}>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  총 지적건수
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: "#0f172a" }}>
                  {totalCount}건
                </div>
              </div>
              <div className="card" style={{ textAlign: "center", padding: 14 }}>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  미개선
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: "#dc2626" }}>
                  {unimprovedCount}건
                </div>
              </div>
              <div className="card" style={{ textAlign: "center", padding: 14 }}>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  개선중
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: "#d97706" }}>
                  {inProgressCount}건
                </div>
              </div>
              <div className="card" style={{ textAlign: "center", padding: 14 }}>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  개선완료 (개선율 {improvementRate}%)
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: "#15803d" }}>
                  {completedCount}건
                </div>
              </div>
            </div>

            {/* 엑셀 양식과 동일한 2026년 안전순찰결과 집계표 */}
            <div className="card print-sheet" style={{ background: "#ffffff", padding: 24 }}>
              <h1 style={{ margin: "0 0 16px 0", fontSize: 21, textAlign: "center" }}>
                {repYear}년 안전순찰결과 ({Number(repMonthNum)}월)
              </h1>

              {PLANTS.map((plantObj, pIdx) => {
const plantMonthItems = monthlyItems.filter(
                  (it) => it.plant === plantObj.key
                );
                const monthPartners = Array.from(
                  new Set([
                    ...PARTNERS,
                    ...plantMonthItems.map((it) => it.partner).filter(Boolean),
                  ])
                );
                const colTotals = monthPartners.map(() => 0);

                return (
                  <div
                    key={plantObj.key}
                    style={{ marginBottom: pIdx === 0 ? 22 : 0 }}
                  >
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 800,
                        marginBottom: 6,
                        color: "#0f172a",
                      }}
                    >
                      {plantObj.fullTitle}
                    </div>

                    <table
                      style={{
                        width: "100%",
                        borderCollapse: "collapse",
                        fontSize: 11.5,
                      }}
                    >
                      <thead>
                        <tr style={{ background: "#f1f5f9" }}>
                          <th
                            colSpan={2}
                            rowSpan={2}
                            style={{
                              border: "1px solid #334155",
                              padding: "5px 8px",
                              textAlign: "center",
                            }}
                          >
                            점검항목
                          </th>
                          <th
                            colSpan={monthPartners.length + 1}
                            style={{
                              border: "1px solid #334155",
                              padding: "4px 6px",
                              textAlign: "center",
                            }}
                          >
                            지적건수
                          </th>
                        </tr>
                        <tr style={{ background: "#f8fafc" }}>
                          {monthPartners.map((pt) => (
                            <th
                              key={pt}
                              style={{
                                border: "1px solid #334155",
                                padding: "4px 6px",
                                width: "11%",
                                textAlign: "center",
                              }}
                            >
                              {pt}
                            </th>
                          ))}
                          <th
                            style={{
                              border: "1px solid #334155",
                              padding: "4px 6px",
                              width: "9%",
                              textAlign: "center",
                            }}
                          >
                            합계
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {CHECKLIST_GROUPS.map((grp) =>
                          grp.items.map((cItem, itemIdx) => {
                            const counts = monthPartners.map(
                              (pt) =>
                                plantMonthItems.filter(
                                  (it) =>
                                    it.check_item === cItem && it.partner === pt
                                ).length
                            );
                            counts.forEach((c, idx) => (colTotals[idx] += c));
                            const rowSum = counts.reduce((a, b) => a + b, 0);

                            return (
                              <tr key={cItem}>
                                {itemIdx === 0 && (
                                  <td
                                    rowSpan={grp.items.length}
                                    style={{
                                      border: "1px solid #334155",
                                      padding: "4px 6px",
                                      textAlign: "center",
                                      fontWeight: 700,
                                      width: "11%",
                                      background: "#f8fafc",
                                    }}
                                  >
                                    {grp.category}
                                  </td>
                                )}
                                <td
                                  style={{
                                    border: "1px solid #334155",
                                    padding: "4px 8px",
                                  }}
                                >
                                  {cItem}
                                </td>
                                {counts.map((cnt, cIdx) => (
                                  <td
                                    key={cIdx}
                                    style={{
                                      border: "1px solid #334155",
                                      padding: "4px 6px",
                                      textAlign: "center",
                                      fontWeight: cnt > 0 ? 800 : 400,
                                      color: cnt > 0 ? "#dc2626" : "#64748b",
                                    }}
                                  >
                                    {cnt > 0 ? cnt : ""}
                                  </td>
                                ))}
                                <td
                                  style={{
                                    border: "1px solid #334155",
                                    padding: "4px 6px",
                                    textAlign: "center",
                                    fontWeight: 700,
                                  }}
                                >
                                  {rowSum}
                                </td>
                              </tr>
                            );
                          })
                        )}
                        <tr style={{ background: "#f1f5f9", fontWeight: 800 }}>
                          <td
                            colSpan={2}
                            style={{
                              border: "1px solid #334155",
                              padding: "5px 8px",
                              textAlign: "center",
                            }}
                          >
                            합계
                          </td>
                          {colTotals.map((tot, idx) => (
                            <td
                              key={idx}
                              style={{
                                border: "1px solid #334155",
                                padding: "5px 6px",
                                textAlign: "center",
                              }}
                            >
                              {tot}
                            </td>
                          ))}
                          <td
                            style={{
                              border: "1px solid #334155",
                              padding: "5px 6px",
                              textAlign: "center",
                            }}
                          >
                            {colTotals.reduce((a, b) => a + b, 0)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
);
              })}
            </div>
          </div>
        )}

{/* ==================== 탭 4: 위험성평가 공유·서명 관리 ==================== */}
        {activeTab === "risk" && <RiskAssessmentAdminTab />}

{/* ==================== 탭 5: 작업환경측정 결과 공유·서명 관리 ==================== */}
        {activeTab === "work_env" && <WorkEnvAdminTab />}

{/* ==================== 탭 6: 협력업체 반기 평가 서류 관리 ==================== */}
        {activeTab === "partner_eval" && <PartnerEvalAdminTab />}

        {/* ==================== 탭 7: 유해·위험기계기구 관리 ==================== */}
        {activeTab === "machinery" && <MachineryAdminSection />}

        {/* ==================== 일일 점검표 수정·내용 덧붙이기 모달 ==================== */}
        {showDailyNoteModal && (() => {
          const modalExistingNote = dailyRangeNotes.find(
            (n) =>
              n.inspection_date === editingNoteDate &&
              n.plant === editingNotePlant
          );
          const modalDayItems = dailyRangeItems.filter(
            (it) =>
              it.inspection_date === editingNoteDate &&
              it.plant === editingNotePlant
          );
          const noteInCurrentRange =
            editingNoteDate >= dailyStartDate &&
            editingNoteDate <= dailyEndDate;

          return (
            <div
              className="no-print"
              onClick={() => setShowDailyNoteModal(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.6)",
                zIndex: 1300,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
                overflowY: "auto",
              }}
            >
              <form
                onSubmit={handleSaveDailyNote}
                onClick={(e) => e.stopPropagation()}
                className="card"
                style={{
                  maxWidth: 700,
                  width: "100%",
                  maxHeight: "92vh",
                  overflowY: "auto",
                  padding: 20,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 8,
                    borderBottom: "1px solid #e2e8f0",
                    paddingBottom: 10,
                    marginBottom: 14,
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: 17 }}>
                      📝 현장 순회 점검표 수정 · 내용 덧붙이기
                    </h3>
                    <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                      오전·오후 나눠 돌아도 일지를 두 번 만들지 않고, 이 날짜·공장 <b>1장 안에 통합</b>됩니다.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ padding: "5px 10px", fontSize: 12 }}
                    onClick={() => setShowDailyNoteModal(false)}
                  >
                    닫기
                  </button>
                </div>

                {/* 날짜·공장 */}
                {noteModalLocked ? (
                  <div
                    style={{
                      background: "#f0fdfa",
                      border: "1px solid #99f6e4",
                      borderRadius: 10,
                      padding: "9px 12px",
                      marginBottom: 12,
                      fontSize: 13.5,
                      fontWeight: 800,
                      color: "#0f766e",
                    }}
                  >
                    {formatKoreanDateWithDay(editingNoteDate)} ·{" "}
                    {PLANT_SHEET_LABELS[editingNotePlant]}
                  </div>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 10,
                      marginBottom: 12,
                    }}
                  >
                    <div className="field" style={{ margin: 0 }}>
                      <label style={{ fontSize: 12.5 }}>점검일자 *</label>
                      <input
                        type="date"
                        className="input"
                        value={editingNoteDate}
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          setEditingNoteDate(nextDate);
                          if (nextDate) {
                            loadDraftForDatePlant(nextDate, editingNotePlant);
                          }
                        }}
                      />
                    </div>
                    <div className="field" style={{ margin: 0 }}>
                      <label style={{ fontSize: 12.5 }}>점검장소 *</label>
                      <select
                        className="input"
                        value={editingNotePlant}
                        onChange={(e) => {
                          const nextPlant = e.target.value as PlantKey;
                          setEditingNotePlant(nextPlant);
                          loadDraftForDatePlant(editingNoteDate, nextPlant);
                        }}
                      >
                        <option value="광양 공장">동아스틸 제1공장</option>
                        <option value="광양 제2공장">동아스틸 제2공장</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* 순찰자 개별 지정 */}
                <div className="field" style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 12.5 }}>
                    순찰자 (이 날짜·공장만 다르게 표기할 때 입력, 비우면 상단 기본값 적용)
                  </label>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 160, padding: "7px 10px", fontSize: 13 }}
                      placeholder={`비워두면 '${inspectorSelect === "직접입력" ? customInspectorName.trim() || "미지정" : inspectorSelect}' 표시`}
                      value={noteDraftInspector}
                      onChange={(e) => setNoteDraftInspector(e.target.value)}
                    />
                    {["백승창", "박일동", "백승창, 박일동"].map((nm) => (
                      <button
                        key={nm}
                        type="button"
                        className="btn secondary"
                        style={{ padding: "5px 9px", fontSize: 11.5 }}
                        onClick={() => setNoteDraftInspector(nm)}
                      >
                        {nm}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 이 날짜·공장의 기존 지적사항(1번 탭 연동) */}
                {noteInCurrentRange && (
                  <div
                    style={{
                      background: "#f8fafc",
                      border: "1px solid #cbd5e1",
                      borderRadius: 10,
                      padding: 10,
                      marginBottom: 12,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 6,
                        marginBottom: modalDayItems.length > 0 ? 6 : 0,
                      }}
                    >
                      <b style={{ fontSize: 12.5, color: "#0f172a" }}>
                        연동된 현장 지적사항 ({modalDayItems.length}건)
                      </b>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{ padding: "3px 8px", fontSize: 11.5, fontWeight: 700 }}
                        onClick={() => {
                          setShowDailyNoteModal(false);
                          openNewPatrolFromDaily(
                            editingNoteDate,
                            editingNotePlant
                          );
                        }}
                      >
                        + 지적사항 추가 (사진 포함·1번 탭)
                      </button>
                    </div>
                    {modalDayItems.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                        {modalDayItems.map((it, idx) => (
                          <div
                            key={it.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                              background: "#ffffff",
                              border: "1px solid #e2e8f0",
                              borderRadius: 7,
                              padding: "6px 8px",
                              fontSize: 12,
                            }}
                          >
                            <div style={{ flex: 1 }}>
                              <b>
                                {idx + 1}. [{it.partner}
                                {it.line_name ? `/${it.line_name}` : ""}]
                              </b>{" "}
                              {it.finding_text} ({it.status})
                            </div>
                            <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "2px 6px", fontSize: 11, color: "#b45309" }}
                                onClick={() => {
                                  setShowDailyNoteModal(false);
                                  startEditPatrolItem(it);
                                }}
                              >
                                수정
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "2px 6px", fontSize: 11, color: "#dc2626" }}
                                onClick={() => handleDeleteItem(it)}
                              >
                                삭제
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 특이사항 · 순회 내용 덧붙이기 */}
                <div className="field" style={{ marginBottom: 12 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 6,
                      marginBottom: 4,
                    }}
                  >
                    <label style={{ fontSize: 12.5, margin: 0 }}>
                      특이사항 · 추가 순회 내용 (줄바꿈 그대로 인쇄)
                    </label>
                    <div style={{ display: "flex", gap: 4 }}>
                      {(["오전", "오후", "수시"] as const).map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => appendTimeSlotLine(slot)}
                          style={{
                            padding: "2px 8px",
                            borderRadius: 999,
                            border: "1px solid #99f6e4",
                            background: "#f0fdfa",
                            color: "#0f766e",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          + [{slot}] 추가
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    style={{
                      width: "100%",
                      minHeight: 105,
                      padding: "9px 11px",
                      fontSize: 13,
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      lineHeight: 1.5,
                    }}
                    placeholder={`예:\n[오전 순회] P5 라인 보호구 착용 및 정리정돈 양호\n[오후 순회] SL2 바닥 기름 제거 상태 재확인 완료`}
                    value={noteDraftExtra}
                    onChange={(e) => setNoteDraftExtra(e.target.value)}
                  />
                </div>

                {/* 근로자 의견청취란 */}
                <div className="field" style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 12.5 }}>
                    근로자 의견청취란 (비워두면 수기 작성용 빈칸으로 인쇄)
                  </label>
                  <textarea
                    style={{
                      width: "100%",
                      minHeight: 80,
                      padding: "9px 11px",
                      fontSize: 13,
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      lineHeight: 1.5,
                    }}
                    placeholder="예: 작업자 건의 - SCP1 통로 조도 개선 요청 (공무팀 전달)"
                    value={noteDraftOpinion}
                    onChange={(e) => setNoteDraftOpinion(e.target.value)}
                  />
                </div>

                {/* 점검항목별 수동 보정 (접이식) */}
                <details
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    padding: "8px 10px",
                    marginBottom: 14,
                    background: "#f8fafc",
                  }}
                >
                  <summary
                    style={{
                      cursor: "pointer",
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: "#334155",
                    }}
                  >
                    점검항목별 결과(○·△·X) · 비고 칸 수동 보정 (필요할 때만 펼치기)
                  </summary>
                  <div style={{ fontSize: 11.5, color: "#64748b", margin: "6px 0" }}>
‘자동’으로 두면 현장 지적사항의 점검결과(불량·미흡·양호)에 따라 ○ / △ / X가 찍힙니다. 특정 줄만 비고 메모를 붙이거나 기호를 바꿀 때만 수정하세요.
                  </div>
                  <div
                    style={{
                      maxHeight: 240,
                      overflowY: "auto",
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      borderRadius: 8,
                    }}
                  >
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                      <thead>
                        <tr style={{ background: "#f1f5f9" }}>
                          <th style={{ padding: "5px 6px", textAlign: "left" }}>점검사항</th>
                          <th style={{ padding: "5px 4px", width: 72 }}>결과</th>
                          <th style={{ padding: "5px 6px", width: 155 }}>추가 비고</th>
                        </tr>
                      </thead>
                      <tbody>
                        {CHECKLIST_GROUPS.map((grp) =>
                          grp.items.map((cItem) => {
                            const cur = noteDraftItemMemos[cItem] || {};
                            return (
                              <tr key={cItem} style={{ borderTop: "1px solid #f1f5f9" }}>
                                <td style={{ padding: "4px 6px" }}>
                                  {CHECKLIST_PRINT_LABELS[cItem] || cItem}
                                </td>
                                <td style={{ padding: "4px" }}>
                                  <select
                                    className="input"
                                    style={{ padding: "3px 4px", fontSize: 12 }}
                                    value={cur.symbol || ""}
                                    onChange={(e) => {
                                      const val = e.target.value as
                                        | ""
                                        | "○"
                                        | "△"
                                        | "X";
                                      setNoteDraftItemMemos((prev) => ({
                                        ...prev,
                                        [cItem]: {
                                          ...(prev[cItem] || {}),
                                          symbol: val,
                                        },
                                      }));
                                    }}
                                  >
                                    <option value="">자동</option>
                                    <option value="○">○ 양호</option>
                                    <option value="△">△ 미흡</option>
                                    <option value="X">X 불량</option>
                                  </select>
                                </td>
                                <td style={{ padding: "4px 6px" }}>
                                  <input
                                    className="input"
                                    style={{ padding: "3px 6px", fontSize: 12 }}
                                    placeholder="예: 오후 확인 완료"
                                    value={cur.note || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setNoteDraftItemMemos((prev) => ({
                                        ...prev,
                                        [cItem]: {
                                          ...(prev[cItem] || {}),
                                          note: val,
                                        },
                                      }));
                                    }}
                                  />
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </details>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <div>
                    {modalExistingNote && (
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={savingDailyNote}
                        style={{ color: "#dc2626", fontSize: 12.5 }}
                        onClick={handleDeleteDailyNote}
                      >
                        추가 내용 전체 삭제
                      </button>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => setShowDailyNoteModal(false)}
                    >
                      취소
                    </button>
                    <button
                      type="submit"
                      className="btn"
                      disabled={savingDailyNote}
                      style={{
                        background: "#0f766e",
                        borderColor: "#0f766e",
                        fontWeight: 800,
                      }}
                    >
                      {savingDailyNote
                        ? "저장 중..."
                        : "💾 일지 저장 (1장으로 통합)"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          );
        })()}
      </main>
    </div>
  );
}