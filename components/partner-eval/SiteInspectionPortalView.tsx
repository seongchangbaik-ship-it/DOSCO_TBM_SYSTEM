"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  SiteInspectionCheckRow72,
  SiteInspectionMonthlySheet72,
  createEvalRowId,
  getSiteInspectionLocations,
} from "@/lib/partnerEvalConfig";

interface SiteInspectionPortalViewProps {
  partner: string;
  defaultInspector?: string;
  remoteSheets?: SiteInspectionMonthlySheet72[];
  onSyncSheets?: (
    nextSheets: SiteInspectionMonthlySheet72[]
  ) => Promise<boolean> | void;
  onBackToHub: () => void;
}

// 에스로지스 전용 (원본 13항목 유지)
const ESROJIS_ITEMS: {
  category: SiteInspectionCheckRow72["category"];
  itemText: string;
}[] = [
  { category: "안전위생", itemText: "근로자 건강상태 유무" },
  {
    category: "안전위생",
    itemText: "혹한기(방한), 혹서기(물, 소금섭취 등) 대비 유무",
  },
  {
    category: "작업환경",
    itemText: "현장 정리정돈 상태 (Panel청결유무, Cable 정리, 치공구 정리)",
  },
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

// 다인스틸 · 나로스틸 · 세현스틸 공통 (대표자 현장 순회 핵심 11항목으로 통합)
const STANDARD_CEO_ITEMS: {
  category: SiteInspectionCheckRow72["category"];
  itemText: string;
}[] = [
  {
    category: "안전위생",
    itemText: "근로자 작업 전 건강상태 및 컨디션 이상 유무",
  },
  {
    category: "안전위생",
    itemText: "혹서기(온열질환)·혹한기(방한) 계절별 건강관리 대비 여부",
  },
  {
    category: "작업환경",
    itemText: "현장 정리정돈 및 이동통로 확보 (케이블·공구·넘어짐 위험 제거)",
  },
  {
    category: "작업환경",
    itemText: "위험설비 방호장치(안전펜스·안전커버) 및 비상정지장치 상태",
  },
  {
    category: "작업환경",
    itemText: "소화기·방재기기 비치 및 전기분전반·배선 피복 관리 상태",
  },
  {
    category: "작업환경",
    itemText: "물질안전보건자료(MSDS) 게시 및 소분용기 경고표지 부착",
  },
  {
    category: "작업안전",
    itemText: "작업별 필수 개인보호구(안전모·안전화·보안경·귀마개 등) 착용",
  },
  {
    category: "작업안전",
    itemText: "설비 점검·이상 조치 시 설비 정지 및 전원차단(LOTO)·끼임 방지",
  },
  {
    category: "작업안전",
    itemText: "크레인 훅 해지장치, 슬링벨트·샤클 상태 및 제품 체결 안전",
  },
  {
    category: "작업안전",
    itemText: "중량물·차량(크레인·지게차) 작업 시 2인 1조 및 반경 통제",
  },
  {
    category: "작업안전",
    itemText: "화기·회전공구(용접·그라인더) 방호커버 및 기타 위험요소",
  },
];

const PARTNER_DEFAULT_INSPECTORS: Record<string, string> = {
  다인스틸: "유정호",
  나로스틸: "홍정원",
  세현스틸: "박필광",
  에스로지스: "박선영",
};

const QUICK_NOTE_CHIPS: string[] = [
  "전 구역 순회점검 결과 특이사항 없음 (양호)",
  "현장 정리정돈 및 통로 확보 즉시 조치 완료",
  "작업자 개인보호구 착용 상태 현장 지도 완료",
];

function isEsrojisPartner(partner: string): boolean {
  return (partner || "").indexOf("에스로지스") !== -1;
}

function getDefaultInspectorForPartner(partner: string, fallback = ""): string {
  const p = (partner || "").trim();
  const keys = Object.keys(PARTNER_DEFAULT_INSPECTORS);
  for (let i = 0; i < keys.length; i++) {
    if (p.indexOf(keys[i]) !== -1) {
      return PARTNER_DEFAULT_INSPECTORS[keys[i]];
    }
  }
  return fallback;
}

function todayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getSiteInspectionStorageKey(partner: string): string {
  return `dosco_site_inspection_sheets_${(partner || "default").trim()}`;
}

export function loadSavedInspectionSheets(
  partner: string
): SiteInspectionMonthlySheet72[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      getSiteInspectionStorageKey(partner)
    );
    const parsed = raw
      ? (JSON.parse(raw) as SiteInspectionMonthlySheet72[])
      : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildSheet(
  partner: string,
  inspectorName: string,
  inspectionDate = todayYmd()
): SiteInspectionMonthlySheet72 {
  const locNames = isEsrojisPartner(partner)
    ? ["1공장 출하", "2공장 출하", "지게차"]
    : getSiteInspectionLocations(partner);
  const locations = locNames.map((name, idx) => ({
    id: `loc_${idx + 1}`,
    name,
  }));
  const itemDefs = isEsrojisPartner(partner)
    ? ESROJIS_ITEMS
    : STANDARD_CEO_ITEMS;
  const resolvedInspector =
    (inspectorName || "").trim() || getDefaultInspectorForPartner(partner);

  const defaultResults: Record<string, "○" | "X" | ""> = {};
  for (let i = 0; i < locations.length; i++) {
    defaultResults[locations[i].id] = "○";
  }

  return {
    id: createEvalRowId("insp_portal"),
    inspectionDate,
    partnerName: partner,
    inspectorName: resolvedInspector,
    locations,
    checkRows: itemDefs.map((it) => ({
      id: createEvalRowId("chk"),
      category: it.category,
      itemText: it.itemText,
      results: { ...defaultResults },
    })),
    specialNote: "",
    photos: [],
  };
}

function getCategoryRowSpan(
  rows: SiteInspectionCheckRow72[],
  index: number
): number {
  const currentCat = rows[index].category;
  if (index > 0 && rows[index - 1].category === currentCat) {
    return 0;
  }
  let span = 1;
  for (let i = index + 1; i < rows.length; i++) {
    if (rows[i].category === currentCat) span += 1;
    else break;
  }
  return span;
}

function isCategoryLastRow(
  rows: SiteInspectionCheckRow72[],
  index: number
): boolean {
  if (index === rows.length - 1) return true;
  return rows[index + 1].category !== rows[index].category;
}

function formatSpacedName(name: string): string {
  const clean = (name || "").trim();
  if (clean.length >= 2 && clean.length <= 4) {
    return clean.split("").join("  ");
  }
  return clean;
}

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("사진을 읽지 못했습니다."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("이미지 형식을 확인해 주세요."));
      img.onload = () => {
        const maxSide = 1280;
        const longest = Math.max(img.width, img.height);
        const scale = longest > maxSide ? maxSide / longest : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("이미지 변환에 실패했습니다."));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function mergeInspectionSheetLists(
  remoteList: SiteInspectionMonthlySheet72[],
  localList: SiteInspectionMonthlySheet72[]
): {
  merged: SiteInspectionMonthlySheet72[];
  hasLocalOnly: boolean;
} {
  const byId = new Map<string, SiteInspectionMonthlySheet72>();
  for (let i = 0; i < remoteList.length; i++) {
    const sh = remoteList[i];
    if (sh && sh.id) byId.set(sh.id, sh);
  }
  let hasLocalOnly = false;
  for (let i = 0; i < localList.length; i++) {
    const sh = localList[i];
    if (!sh || !sh.id) continue;
    if (!byId.has(sh.id)) {
      const sameDateExists = Array.from(byId.values()).some(
        (r) =>
          r.inspectionDate === sh.inspectionDate &&
          (r.inspectorName || "") === (sh.inspectorName || "") &&
          (r.specialNote || "") === (sh.specialNote || "")
      );
      if (!sameDateExists) {
        byId.set(sh.id, sh);
        hasLocalOnly = true;
      }
    }
  }
  const merged = Array.from(byId.values()).sort((a, b) =>
    (b.inspectionDate || "").localeCompare(a.inspectionDate || "")
  );
  return { merged, hasLocalOnly };
}

export default function SiteInspectionPortalView({
  partner,
  defaultInspector = "",
  remoteSheets = [],
  onSyncSheets,
  onBackToHub,
}: SiteInspectionPortalViewProps) {
  const resolvedInspector = useMemo(
    () => getDefaultInspectorForPartner(partner, defaultInspector),
    [partner, defaultInspector]
  );

  const [tab, setTab] = useState<"write" | "list">("write");
  const [sheets, setSheets] = useState<SiteInspectionMonthlySheet72[]>([]);
  const [draft, setDraft] = useState<SiteInspectionMonthlySheet72>(() =>
    buildSheet(partner, resolvedInspector)
  );
  const [printTarget, setPrintTarget] =
    useState<SiteInspectionMonthlySheet72 | null>(null);
  const [savedBanner, setSavedBanner] = useState<string>("");
  const [syncing, setSyncing] = useState<boolean>(false);

  const isEditingExisting = useMemo(
    () => sheets.some((s) => s.id === draft.id),
    [sheets, draft.id]
  );

  useEffect(() => {
    setDraft(buildSheet(partner, resolvedInspector));
  }, [partner, resolvedInspector]);

  useEffect(() => {
    const local = loadSavedInspectionSheets(partner);
    const safeRemote = Array.isArray(remoteSheets) ? remoteSheets : [];
    const { merged, hasLocalOnly } = mergeInspectionSheetLists(
      safeRemote,
      local
    );
    setSheets(merged);

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          getSiteInspectionStorageKey(partner),
          JSON.stringify(merged)
        );
      } catch {
        // localStorage 용량 초과 시 서버 데이터만 유지
      }
    }

    if (hasLocalOnly && onSyncSheets) {
      setSyncing(true);
      Promise.resolve(onSyncSheets(merged))
        .then((ok) => {
          if (ok !== false) {
            setSavedBanner(
              `이 PC에 저장되어 있던 점검일지(${merged.length}건)가 서버와 자동 동기화되었습니다.`
            );
          }
        })
        .finally(() => setSyncing(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partner, remoteSheets]);

  useEffect(() => {
    if (!printTarget || typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("site-insp-printing");
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove("site-insp-printing");
    };
  }, [printTarget]);

  async function persistSheets(next: SiteInspectionMonthlySheet72[]) {
    setSheets(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          getSiteInspectionStorageKey(partner),
          JSON.stringify(next)
        );
      } catch {
        // localStorage 용량 초과 무시 (서버 DB 저장 우선)
      }
    }
    if (onSyncSheets) {
      setSyncing(true);
      try {
        await onSyncSheets(next);
      } finally {
        setSyncing(false);
      }
    }
  }

  function setCellResult(rowId: string, locId: string, nextVal: "○" | "X") {
    setDraft((prev) => ({
      ...prev,
      checkRows: prev.checkRows.map((r) => {
        if (r.id !== rowId) return r;
        return {
          ...r,
          results: { ...(r.results || {}), [locId]: nextVal },
        };
      }),
    }));
  }

  function resetAllToGood() {
    setDraft((prev) => ({
      ...prev,
      checkRows: prev.checkRows.map((r) => {
        const nextResults: Record<string, "○" | "X" | ""> = {};
        for (let i = 0; i < prev.locations.length; i++) {
          nextResults[prev.locations[i].id] = "○";
        }
        return { ...r, results: nextResults };
      }),
    }));
  }

  const defectEntries = useMemo(() => {
    const list: { locName: string; itemText: string }[] = [];
    for (let i = 0; i < draft.checkRows.length; i++) {
      const row = draft.checkRows[i];
      for (let j = 0; j < draft.locations.length; j++) {
        const loc = draft.locations[j];
        if (row.results?.[loc.id] === "X") {
          list.push({ locName: loc.name, itemText: row.itemText });
        }
      }
    }
    return list;
  }, [draft.checkRows, draft.locations]);

  function handleAutoFillDefectNotes() {
    if (defectEntries.length === 0) return;
    const lines = defectEntries.map(
      (d) => `- [${d.locName}] ${d.itemText} 미흡 → 현장 즉시 시정 및 교육 조치`
    );
    const cur = (draft.specialNote || "").trim();
    const merged = cur ? `${cur}\n${lines.join("\n")}` : lines.join("\n");
    setDraft((prev) => ({ ...prev, specialNote: merged }));
  }

  function handleAppendQuickChip(text: string) {
    setDraft((prev) => {
      const cur = (prev.specialNote || "").trim();
      if (cur.indexOf(text) !== -1) return prev;
      return {
        ...prev,
        specialNote: cur ? `${cur}\n- ${text}` : `- ${text}`,
      };
    });
  }

  async function handlePhotoUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    replaceIdx?: number
  ) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (files.length === 0) return;

    if (typeof replaceIdx === "number") {
      const file = files[0];
      if (!file || !file.type.startsWith("image/")) return;
      const encoded = await compressPhoto(file);
      setDraft((prev) => {
        const nextPhotos = [...(prev.photos || [])];
        nextPhotos[replaceIdx] = encoded;
        return { ...prev, photos: nextPhotos };
      });
      return;
    }

    const remain = Math.max(0, 4 - (draft.photos?.length || 0));
    if (remain === 0) {
      alert("사진 대지는 최대 4장까지 등록할 수 있습니다.");
      return;
    }

    const targets = files.slice(0, remain);
    const encoded: string[] = [];
    for (let i = 0; i < targets.length; i++) {
      const f = targets[i];
      if (!f.type.startsWith("image/")) continue;
      encoded.push(await compressPhoto(f));
    }
    setDraft((prev) => ({
      ...prev,
      photos: [...(prev.photos || []), ...encoded],
    }));
  }

  function normalizeSheet(
    target: SiteInspectionMonthlySheet72
  ): SiteInspectionMonthlySheet72 {
    return {
      ...target,
      inspectorName:
        (target.inspectorName || "").trim() || resolvedInspector,
      checkRows: target.checkRows.map((row) => {
        const nextResults: Record<string, "○" | "X" | ""> = {
          ...(row.results || {}),
        };
        for (let i = 0; i < target.locations.length; i++) {
          const locId = target.locations[i].id;
          if (nextResults[locId] !== "X") {
            nextResults[locId] = "○";
          }
        }
        return { ...row, results: nextResults };
      }),
    };
  }

async function handleSaveDraft(openPreviewAfter = false) {
    const normalized = normalizeSheet(draft);
    const exists = sheets.some((s) => s.id === normalized.id);
    const next = exists
      ? sheets.map((s) => (s.id === normalized.id ? normalized : s))
      : [normalized, ...sheets].sort((a, b) =>
          (b.inspectionDate || "").localeCompare(a.inspectionDate || "")
        );

    await persistSheets(next);
    setSavedBanner(
      `${normalized.inspectionDate} 현장 순회 점검일지가 서버에 저장되었습니다.`
    );

    if (openPreviewAfter) {
      setDraft(normalized);
      setPrintTarget(normalized);
    } else {
      setDraft(buildSheet(partner, resolvedInspector));
      setTab("list");
    }
  }

  function handleEditSheet(sheet: SiteInspectionMonthlySheet72) {
    setDraft(normalizeSheet(sheet));
    setPrintTarget(null);
    setSavedBanner("");
    setTab("write");
  }

  async function handleDeleteSheet(id: string) {
    if (!window.confirm("이 점검일지를 삭제하시겠습니까?")) return;
    const next = sheets.filter((s) => s.id !== id);
    await persistSheets(next);
    if (printTarget?.id === id) setPrintTarget(null);
  }

  const denseCols = draft.locations.length >= 6;
  const subColWidth = denseCols ? 34 : 46;

  // ---- A4 인쇄 미리보기 모달 (Portal 렌더링으로 no-print 간섭 방지) ----
  const printPortalNode =
    printTarget && typeof document !== "undefined"
      ? (() => {
          const parts = (printTarget.inspectionDate || "").split("-");
          const yText = parts[0] || "____";
          const mText = parts[1] ? String(Number(parts[1])) : "__";
          const dText = parts[2] ? String(Number(parts[2])) : "__";
          const densePrint = printTarget.locations.length >= 6;
          const photos = (printTarget.photos || []).slice(0, 4);

          return createPortal(
            <div
              className="site-insp-print-portal"
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 1600,
                background: "rgba(15, 23, 42, 0.78)",
                overflowY: "auto",
                padding: "0 12px 36px 12px",
              }}
            >
              <style>{`
                @media print {
                  @page {
                    size: A4 portrait;
                    margin: 10mm;
                  }
                  body.site-insp-printing > *:not(.site-insp-print-portal) {
                    display: none !important;
                  }
                  body.site-insp-printing .site-insp-print-portal {
                    position: static !important;
                    inset: auto !important;
                    background: #ffffff !important;
                    padding: 0 !important;
                    overflow: visible !important;
                  }
                  .site-insp-print-portal .no-print {
                    display: none !important;
                  }
                  .site-insp-print-portal .print-sheet {
                    margin: 0 auto !important;
                    border: none !important;
                    border-radius: 0 !important;
                    box-shadow: none !important;
                    width: 100% !important;
                    max-width: 100% !important;
                    padding: 4mm 2mm !important;
                  }
                  .site-insp-print-portal .page-break-before {
                    page-break-before: always !important;
                    break-before: page !important;
                  }
                }
              `}</style>

              <div
                className="no-print"
                style={{
                  position: "sticky",
                  top: 0,
                  zIndex: 10,
                  background: "#0f172a",
                  color: "#f8fafc",
                  padding: "12px 18px",
                  margin: "0 -12px 20px -12px",
                  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.3)",
                }}
              >
                <div
                  style={{
                    maxWidth: 860,
                    margin: "0 auto",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                  }}
                >
                  <div>
                    <b style={{ fontSize: 15 }}>
                      🖨️ 현장 순회 점검표 A4 인쇄 미리보기
                    </b>
                    <span
                      style={{
                        fontSize: 12,
                        color: "#cbd5e1",
                        marginLeft: 10,
                      }}
                    >
                      1페이지 점검표
                      {photos.length > 0
                        ? ` + 2페이지 사진 대지 (${photos.length}장)`
                        : " (첨부 사진 없음)"}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => window.print()}
                      style={{
                        background: "#0284c7",
                        borderColor: "#0284c7",
                        fontWeight: 800,
                        padding: "7px 16px",
                      }}
                    >
                      🖨️ 인쇄 / PDF 저장
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => setPrintTarget(null)}
                      style={{
                        background: "#1e293b",
                        color: "#f8fafc",
                        borderColor: "#475569",
                        fontWeight: 700,
                        padding: "7px 14px",
                      }}
                    >
                      닫기
                    </button>
                  </div>
                </div>
              </div>

              {/* 1페이지: 현장 순회 점검표 */}
              <section
                className="print-sheet"
                style={{
                  background: "#ffffff",
                  color: "#0f172a",
                  width: "210mm",
                  maxWidth: "100%",
                  margin: "0 auto 20px auto",
                  padding: "13mm 12mm",
                  boxSizing: "border-box",
                  borderRadius: 6,
                  boxShadow: "0 6px 20px rgba(15, 23, 42, 0.25)",
                }}
              >
                <h1
                  style={{
                    textAlign: "center",
                    margin: "0 0 10px 0",
                    fontSize: 23,
                    fontWeight: 900,
                    letterSpacing: "3px",
                    color: "#0f172a",
                  }}
                >
                  현장 순회 점검표
                </h1>
                <div
                  style={{
                    height: 5,
                    background: "#94a3b8",
                    marginBottom: 14,
                  }}
                />

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    fontSize: 12.5,
                    color: "#0f172a",
                    marginBottom: 14,
                    paddingLeft: 2,
                  }}
                >
                  <div>
                    <span
                      style={{
                        display: "inline-block",
                        width: 68,
                        fontWeight: 700,
                      }}
                    >
                      점검일자
                    </span>
                    :{" "}
                    <span style={{ marginLeft: 8, fontWeight: 600 }}>
                      {yText}년 &nbsp;{mText}월 &nbsp;{dText}일
                    </span>
                  </div>
                  <div>
                    <span
                      style={{
                        display: "inline-block",
                        width: 68,
                        fontWeight: 700,
                        letterSpacing: "2px",
                      }}
                    >
                      업체명
                    </span>
                    :{" "}
                    <span style={{ marginLeft: 8, fontWeight: 800 }}>
                      {printTarget.partnerName}
                    </span>
                  </div>
                  <div>
                    <span
                      style={{
                        display: "inline-block",
                        width: 68,
                        fontWeight: 700,
                        letterSpacing: "2px",
                      }}
                    >
                      순찰자
                    </span>
                    :{" "}
                    <span style={{ marginLeft: 8, fontWeight: 700 }}>
                      {formatSpacedName(printTarget.inspectorName)}
                    </span>
                    <span style={{ marginLeft: 28, color: "#334155" }}>
                      (인)
                    </span>
                  </div>
                </div>

                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    border: "1.5px solid #0f172a",
                    fontSize: densePrint ? 9.5 : 11,
                    tableLayout: "fixed",
                  }}
                >
                  <colgroup>
                    <col style={{ width: densePrint ? "8%" : "10%" }} />
                    <col
                      style={{
                        width: densePrint ? "34%" : "46%",
                      }}
                    />
                    {printTarget.locations.map((loc) => (
                      <React.Fragment key={`col_${loc.id}`}>
                        <col />
                        <col />
                      </React.Fragment>
                    ))}
                  </colgroup>
                  <thead>
                    <tr>
                      <th
                        colSpan={2}
                        style={{
                          border: "1px solid #0f172a",
                          padding: "6px 4px",
                          background: "#f8fafc",
                          fontWeight: 800,
                        }}
                      >
                        점검장소
                      </th>
                      {printTarget.locations.map((loc) => (
                        <th
                          key={`ph1_${loc.id}`}
                          colSpan={2}
                          style={{
                            border: "1px solid #0f172a",
                            padding: "5px 2px",
                            background: "#f8fafc",
                            fontWeight: 800,
                            wordBreak: "keep-all",
                          }}
                        >
                          {loc.name}
                        </th>
                      ))}
                    </tr>
                    <tr>
                      <th
                        rowSpan={2}
                        style={{
                          border: "1px solid #0f172a",
                          padding: "5px 3px",
                          background: "#f8fafc",
                          fontWeight: 800,
                        }}
                      >
                        점검항목
                      </th>
                      <th
                        rowSpan={2}
                        style={{
                          border: "1px solid #0f172a",
                          padding: "5px 6px",
                          background: "#f8fafc",
                          fontWeight: 800,
                        }}
                      >
                        점검사항
                      </th>
                      {printTarget.locations.map((loc) => (
                        <th
                          key={`ph2_${loc.id}`}
                          colSpan={2}
                          style={{
                            border: "1px solid #0f172a",
                            padding: "3px 1px",
                            background: "#ffffff",
                            fontSize: densePrint ? 8.2 : 9.8,
                            fontWeight: 700,
                          }}
                        >
                          점검결과
                        </th>
                      ))}
                    </tr>
                    <tr>
                      {printTarget.locations.map((loc) => (
                        <React.Fragment key={`ph3_${loc.id}`}>
                          <th
                            style={{
                              border: "1px solid #0f172a",
                              padding: "3px 1px",
                              background: "#ffffff",
                              fontSize: densePrint ? 8.2 : 9.8,
                              fontWeight: 700,
                              whiteSpace: "nowrap",
                            }}
                          >
                            양호
                          </th>
                          <th
                            style={{
                              border: "1px solid #0f172a",
                              padding: "3px 1px",
                              background: "#ffffff",
                              fontSize: densePrint ? 8.2 : 9.8,
                              fontWeight: 700,
                              whiteSpace: "nowrap",
                            }}
                          >
                            불량
                          </th>
                        </React.Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {printTarget.checkRows.map((row, idx) => {
                      const span = getCategoryRowSpan(
                        printTarget.checkRows,
                        idx
                      );
                      const isLastInCat = isCategoryLastRow(
                        printTarget.checkRows,
                        idx
                      );
                      const rowBottomBorder = isLastInCat
                        ? "1px solid #0f172a"
                        : "1px dotted #94a3b8";

                      return (
                        <tr key={row.id}>
                          {span > 0 && (
                            <td
                              rowSpan={span}
                              style={{
                                border: "1px solid #0f172a",
                                padding: "6px 3px",
                                textAlign: "center",
                                fontWeight: 800,
                                background: "#ffffff",
                              }}
                            >
                              {row.category}
                            </td>
                          )}
                          <td
                            style={{
                              borderLeft: "1px solid #0f172a",
                              borderRight: "1px solid #0f172a",
                              borderBottom: rowBottomBorder,
                              padding: "7px 8px",
                              lineHeight: 1.35,
                              wordBreak: "keep-all",
                            }}
                          >
                            · {row.itemText}
                          </td>
                          {printTarget.locations.map((loc) => {
                            const isBad = row.results?.[loc.id] === "X";
                            return (
                              <React.Fragment key={`pc_${row.id}_${loc.id}`}>
                                <td
                                  style={{
                                    borderLeft: "1px solid #0f172a",
                                    borderRight: "1px solid #94a3b8",
                                    borderBottom: rowBottomBorder,
                                    textAlign: "center",
                                    padding: "5px 1px",
                                    fontWeight: 700,
                                  }}
                                >
                                  {!isBad ? "○" : ""}
                                </td>
                                <td
                                  style={{
                                    borderRight: "1px solid #0f172a",
                                    borderBottom: rowBottomBorder,
                                    textAlign: "center",
                                    padding: "5px 1px",
                                    fontWeight: 800,
                                    color: "#dc2626",
                                  }}
                                >
                                  {isBad ? "○" : ""}
                                </td>
                              </React.Fragment>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* 하단 특이사항 박스 */}
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    border: "1.5px solid #0f172a",
                    marginTop: 12,
                    fontSize: 11,
                  }}
                >
                  <thead>
                    <tr>
                      <th
                        style={{
                          borderBottom: "1px solid #0f172a",
                          padding: "5px 8px",
                          background: "#f8fafc",
                          fontWeight: 800,
                          textAlign: "center",
                        }}
                      >
                        * 특이사항
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td
                        style={{
                          padding: "10px 12px",
                          height: 92,
                          verticalAlign: "top",
                          whiteSpace: "pre-wrap",
                          lineHeight: 1.55,
                        }}
                      >
                        {printTarget.specialNote || ""}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </section>

              {/* 2페이지: 현장 점검 사진 대지 (사진이 있을 때 출력) */}
              {photos.length > 0 && (
                <section
                  className="print-sheet page-break-before"
                  style={{
                    background: "#ffffff",
                    color: "#0f172a",
                    width: "210mm",
                    maxWidth: "100%",
                    margin: "0 auto",
                    padding: "13mm 12mm",
                    boxSizing: "border-box",
                    borderRadius: 6,
                    boxShadow: "0 6px 20px rgba(15, 23, 42, 0.25)",
                  }}
                >
                  <h1
                    style={{
                      textAlign: "center",
                      margin: "0 0 10px 0",
                      fontSize: 23,
                      fontWeight: 900,
                      letterSpacing: "3px",
                      color: "#0f172a",
                    }}
                  >
                    현장 점검 사진 대지
                  </h1>
                  <div
                    style={{
                      height: 5,
                      background: "#94a3b8",
                      marginBottom: 18,
                    }}
                  />

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 14,
                    }}
                  >
                    {[0, 1, 2, 3].map((slotIdx) => {
                      const src = photos[slotIdx];
                      return (
<div
                          key={`p_slot_${slotIdx}`}
                          style={{
                            border: "1px solid #0f172a",
                            height: "108mm",
                            padding: 6,
                            boxSizing: "border-box",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "#ffffff",
                            overflow: "hidden",
                          }}
                        >
                          {src ? (
                            <img
                              src={src}
                              alt={`현장 점검 사진 ${slotIdx + 1}`}
                              style={{
                                maxWidth: "100%",
                                maxHeight: "100%",
                                width: "auto",
                                height: "auto",
                                objectFit: "contain",
                                display: "block",
                              }}
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>,
            document.body
          );
        })()
      : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <style>{`
        .insp-pick-cell {
          cursor: pointer;
          user-select: none;
          transition: background-color 0.12s ease;
        }
        .insp-pick-good:hover {
          background-color: #ecfdf5 !important;
        }
        .insp-pick-bad:hover {
          background-color: #fef2f2 !important;
        }
      `}</style>

      {printPortalNode}

      {/* 상단 탭 & 네비게이션 바 */}
      <div
        className="card"
        style={{
          padding: "14px 18px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "#f0fdfa",
              border: "1px solid #99f6e4",
              fontSize: 18,
            }}
          >
            🛡️
          </span>
          <div>
            <h1 style={{ margin: 0, fontSize: 18.5, color: "#0f172a" }}>
              {partner} 현장 순회 안전점검
            </h1>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              일지를 저장해 두면 출력은 물론 반기평가 서류(나-3)에도 바로 활용할 수
              있습니다.
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn ${tab === "write" ? "" : "secondary"}`}
            onClick={() => setTab("write")}
            style={
              tab === "write"
                ? {
                    background: "#0f766e",
                    borderColor: "#0f766e",
                    fontWeight: 800,
                  }
                : { fontWeight: 700 }
            }
          >
            ✏️ 일지 작성
          </button>
          <button
            type="button"
            className={`btn ${tab === "list" ? "" : "secondary"}`}
            onClick={() => setTab("list")}
            style={
              tab === "list"
                ? {
                    background: "#0f766e",
                    borderColor: "#0f766e",
                    fontWeight: 800,
                  }
                : { fontWeight: 700 }
            }
          >
            📋 점검 현황 · 출력 ({sheets.length})
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={onBackToHub}
            style={{ fontWeight: 700 }}
          >
            ← 메뉴 선택
          </button>
        </div>
      </div>

      {savedBanner && (
        <div
          style={{
            background: "#f0fdf4",
            border: "1px solid #86efac",
            color: "#15803d",
            padding: "10px 14px",
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 700,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>✅ {savedBanner}</span>
          <button
            type="button"
            onClick={() => setSavedBanner("")}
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

      {tab === "write" ? (
        <div
          className="card"
          style={{
            padding: "24px 22px",
            background: "#ffffff",
            border: "1px solid #cbd5e1",
          }}
        >
          {/* 문서형 상단 타이틀 */}
          <div
            style={{
              textAlign: "center",
              paddingBottom: 14,
              marginBottom: 16,
              borderBottom: "3px double #334155",
            }}
          >
            <h2
              style={{
                margin: 0,
                fontSize: 22,
                fontWeight: 900,
                letterSpacing: "2px",
                color: "#0f172a",
              }}
            >
              현장 순회 점검표
            </h2>
            {isEditingExisting && (
              <div
                style={{
                  display: "inline-block",
                  marginTop: 6,
                  padding: "2px 10px",
                  borderRadius: 999,
                  background: "#fef3c7",
                  color: "#b45309",
                  fontSize: 11.5,
                  fontWeight: 800,
                }}
              >
                기존 저장 일지 수정 중
              </div>
            )}
          </div>

          {/* 1줄 압축 메타 테이블 (점검일자 · 업체명 · 순찰자) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 10,
              padding: "12px 14px",
              borderRadius: 10,
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              marginBottom: 14,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 800,
                  color: "#334155",
                  whiteSpace: "nowrap",
                  minWidth: 56,
                }}
              >
                점검일자
              </span>
              <input
                type="date"
                className="input"
                value={draft.inspectionDate}
                onChange={(e) =>
                  setDraft({ ...draft, inspectionDate: e.target.value })
                }
                style={{
                  padding: "6px 10px",
                  fontSize: 13,
                  fontWeight: 700,
                  background: "#ffffff",
                }}
              />
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 800,
                  color: "#334155",
                  whiteSpace: "nowrap",
                  minWidth: 48,
                }}
              >
                업체명
              </span>
              <div
                style={{
                  flex: 1,
                  padding: "7px 12px",
                  borderRadius: 8,
                  background: "#e2e8f0",
                  color: "#0f172a",
                  fontSize: 13.5,
                  fontWeight: 800,
                }}
              >
                {draft.partnerName}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 800,
                  color: "#334155",
                  whiteSpace: "nowrap",
                  minWidth: 48,
                }}
              >
                순찰자
              </span>
              <div
                style={{
                  position: "relative",
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <input
                  className="input"
                  value={draft.inspectorName}
                  onChange={(e) =>
                    setDraft({ ...draft, inspectorName: e.target.value })
                  }
                  placeholder="대표자 성명"
                  style={{
                    padding: "6px 38px 6px 10px",
                    fontSize: 13.5,
                    fontWeight: 800,
                    background: "#ffffff",
                  }}
                />
                <span
                  style={{
                    position: "absolute",
                    right: 10,
                    fontSize: 12,
                    color: "#64748b",
                    fontWeight: 700,
                    pointerEvents: "none",
                  }}
                >
                  (인)
                </span>
              </div>
            </div>
          </div>

          {/* 안내 바 */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 10,
              fontSize: 12.5,
            }}
          >
            <span style={{ color: "#475569" }}>
              💡 전 구역 <b style={{ color: "#0f766e" }}>양호(○)</b>가 기본
              선택되어 있습니다. 미흡한 구역만{" "}
              <b style={{ color: "#dc2626" }}>불량</b> 칸을 눌러 체크해 주세요.
            </span>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {defectEntries.length > 0 ? (
                <>
                  <span
                    style={{
                      padding: "3px 10px",
                      borderRadius: 999,
                      background: "#fee2e2",
                      color: "#dc2626",
                      fontSize: 12,
                      fontWeight: 800,
                    }}
                  >
                    불량 체크 {defectEntries.length}건
                  </span>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={resetAllToGood}
                    style={{ padding: "4px 10px", fontSize: 11.5 }}
                  >
                    전체 양호로 초기화
                  </button>
                </>
              ) : (
                <span
                  style={{
                    padding: "3px 10px",
                    borderRadius: 999,
                    background: "#dcfce7",
                    color: "#15803d",
                    fontSize: 12,
                    fontWeight: 800,
                  }}
                >
                  전 구역 양호
                </span>
              )}
            </div>
          </div>

          {/* 본문 점검표 (원본 엑셀과 동일한 rowSpan 병합 + 양호/불량 2칸 분리) */}
          <div style={{ overflowX: "auto", marginBottom: 18 }}>
            <table
              style={{
                width: "100%",
                minWidth: denseCols ? 780 : 620,
                borderCollapse: "collapse",
                border: "1.5px solid #334155",
                fontSize: 12.5,
              }}
            >
              <thead>
                <tr>
                  <th
                    colSpan={2}
                    style={{
                      border: "1px solid #94a3b8",
                      background: "#f1f5f9",
                      padding: "7px 8px",
                      fontWeight: 800,
                      color: "#0f172a",
                    }}
                  >
                    점검장소
                  </th>
                  {draft.locations.map((loc) => (
                    <th
                      key={`wh1_${loc.id}`}
                      colSpan={2}
                      style={{
                        border: "1px solid #94a3b8",
                        background: "#f1f5f9",
                        padding: "7px 4px",
                        fontWeight: 900,
                        color: "#0f172a",
                        fontSize: denseCols ? 12 : 13,
                      }}
                    >
                      {loc.name}
                    </th>
                  ))}
                </tr>
                <tr>
                  <th
                    style={{
                      border: "1px solid #94a3b8",
                      background: "#f8fafc",
                      padding: "6px 6px",
                      width: 78,
                      fontWeight: 800,
                      color: "#334155",
                    }}
                  >
                    구분
                  </th>
                  <th
                    style={{
                      border: "1px solid #94a3b8",
                      background: "#f8fafc",
                      padding: "6px 10px",
                      fontWeight: 800,
                      color: "#334155",
                      textAlign: "left",
                    }}
                  >
                    점검사항 ({draft.checkRows.length}항목)
                  </th>
                  {draft.locations.map((loc) => (
                    <React.Fragment key={`wh2_${loc.id}`}>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          borderLeft: "1px solid #94a3b8",
                          background: "#f8fafc",
                          padding: "5px 2px",
                          width: subColWidth,
                          fontSize: 11,
                          fontWeight: 800,
                          color: "#0f766e",
                          whiteSpace: "nowrap",
                        }}
                      >
                        양호
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          borderRight: "1px solid #94a3b8",
                          background: "#f8fafc",
                          padding: "5px 2px",
                          width: subColWidth,
                          fontSize: 11,
                          fontWeight: 800,
                          color: "#dc2626",
                          whiteSpace: "nowrap",
                        }}
                      >
                        불량
                      </th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {draft.checkRows.map((row, idx) => {
                  const span = getCategoryRowSpan(draft.checkRows, idx);
                  const isLastInCat = isCategoryLastRow(draft.checkRows, idx);
                  const bottomBorder = isLastInCat
                    ? "1.5px solid #64748b"
                    : "1px solid #e2e8f0";
                  const rowHasBad = draft.locations.some(
                    (l) => row.results?.[l.id] === "X"
                  );

                  return (
                    <tr
                      key={row.id}
                      style={{
                        background: rowHasBad ? "#fffafa" : "#ffffff",
                      }}
                    >
                      {span > 0 && (
                        <td
                          rowSpan={span}
                          style={{
                            border: "1px solid #94a3b8",
                            borderBottom: "1.5px solid #64748b",
                            background: "#f8fafc",
                            textAlign: "center",
                            fontWeight: 800,
                            color: "#1e293b",
                            padding: "8px 6px",
                            fontSize: 12.5,
                          }}
                        >
                          {row.category}
                        </td>
                      )}

                      <td
                        style={{
                          borderRight: "1px solid #94a3b8",
                          borderBottom: bottomBorder,
                          padding: "8px 10px",
                          color: "#0f172a",
                          fontWeight: rowHasBad ? 700 : 500,
                          lineHeight: 1.4,
                        }}
                      >
                        · {row.itemText}
                      </td>

                      {draft.locations.map((loc) => {
                        const isBad = row.results?.[loc.id] === "X";
                        return (
                          <React.Fragment key={`wc_${row.id}_${loc.id}`}>
                            <td
                              className="insp-pick-cell insp-pick-good"
                              onClick={() => setCellResult(row.id, loc.id, "○")}
                              title={`${loc.name} - 양호 선택`}
                              style={{
                                borderLeft: "1px solid #94a3b8",
                                borderRight: "1px dashed #e2e8f0",
                                borderBottom: bottomBorder,
                                textAlign: "center",
                                padding: "7px 2px",
                                background: !isBad ? "#ffffff" : "#f8fafc",
                                color: "#0f766e",
                                fontSize: 15,
                                fontWeight: 900,
                              }}
                            >
                              {!isBad ? "○" : ""}
                            </td>
                            <td
                              className="insp-pick-cell insp-pick-bad"
                              onClick={() => setCellResult(row.id, loc.id, "X")}
                              title={`${loc.name} - 불량 선택`}
                              style={{
                                borderRight: "1px solid #94a3b8",
                                borderBottom: bottomBorder,
                                textAlign: "center",
                                padding: "7px 2px",
                                background: isBad ? "#fee2e2" : "#ffffff",
                                color: "#dc2626",
                                fontSize: 15,
                                fontWeight: 900,
                              }}
                            >
                              {isBad ? "○" : ""}
                            </td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 특이사항 + 원클릭 자동 입력 칩 */}
          <div style={{ marginBottom: 18 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
                marginBottom: 6,
              }}
            >
              <label
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: "#0f172a",
                  margin: 0,
                }}
              >
                * 특이사항 / 현장 조치 내용
              </label>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {defectEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoFillDefectNotes}
                    style={{
                      padding: "4px 10px",
                      borderRadius: 999,
                      border: "1px solid #fca5a5",
                      background: "#fef2f2",
                      color: "#dc2626",
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    + 불량 체크 항목({defectEntries.length}건) 자동 기입
                  </button>
                )}
                {QUICK_NOTE_CHIPS.map((chip, cIdx) => (
                  <button
                    key={`chip_${cIdx}`}
                    type="button"
                    onClick={() => handleAppendQuickChip(chip)}
                    style={{
                      padding: "4px 10px",
                      borderRadius: 999,
                      border: "1px solid #cbd5e1",
                      background: "#f8fafc",
                      color: "#334155",
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              className="input"
              rows={3}
              value={draft.specialNote}
              onChange={(e) =>
                setDraft({ ...draft, specialNote: e.target.value })
              }
              placeholder="예: P5 핸드그라인더 커버 미설치 현장 즉시 개선 및 작업자 안전교육 실시"
              style={{
                width: "100%",
                fontSize: 13,
                lineHeight: 1.55,
                padding: "10px 12px",
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* 2×2 현장 점검 사진 대지 업로더 */}
          <div style={{ marginBottom: 20 }}>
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
              <div>
                <span
                  style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}
                >
                  📷 현장 점검 사진 대지 ({(draft.photos || []).length} / 4장)
                </span>
                <span
                  className="muted"
                  style={{ fontSize: 12, marginLeft: 8 }}
                >
                  사진을 등록하면 인쇄 시 2페이지 사진 대지로 깔끔하게 출력됩니다.
                </span>
              </div>

              {(draft.photos || []).length < 4 && (
                <label
                  className="btn secondary"
                  style={{
                    padding: "5px 12px",
                    fontSize: 12,
                    fontWeight: 800,
                    color: "#0f766e",
                    borderColor: "#99f6e4",
                    background: "#f0fdfa",
                    cursor: "pointer",
                    margin: 0,
                  }}
                >
                  + 사진 한꺼번에 선택
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: "none" }}
                    onChange={(e) => handlePhotoUpload(e)}
                  />
                </label>
              )}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: 10,
              }}
            >
              {[0, 1, 2, 3].map((slotIdx) => {
                const src = (draft.photos || [])[slotIdx];
                return (
                  <div
                    key={`slot_ui_${slotIdx}`}
                    style={{
                      border: src
                        ? "1px solid #cbd5e1"
                        : "1.5px dashed #cbd5e1",
                      borderRadius: 10,
                      background: src ? "#ffffff" : "#f8fafc",
                      height: 150,
                      overflow: "hidden",
                      position: "relative",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {src ? (
                      <>
<img
                          src={src}
                          alt={`점검 사진 ${slotIdx + 1}`}
                          style={{
                            maxWidth: "100%",
                            maxHeight: "100%",
                            width: "auto",
                            height: "auto",
                            objectFit: "contain",
                          }}
                        />
                        <div
                          style={{
                            position: "absolute",
                            top: 6,
                            right: 6,
                            display: "flex",
                            gap: 4,
                          }}
                        >
                          <label
                            style={{
                              padding: "3px 8px",
                              borderRadius: 6,
                              background: "rgba(15, 23, 42, 0.75)",
                              color: "#ffffff",
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            변경
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: "none" }}
                              onChange={(e) => handlePhotoUpload(e, slotIdx)}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                photos: prev.photos.filter(
                                  (_, i) => i !== slotIdx
                                ),
                              }))
                            }
                            style={{
                              padding: "3px 8px",
                              borderRadius: 6,
                              background: "rgba(220, 38, 38, 0.88)",
                              border: "none",
                              color: "#ffffff",
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            삭제
                          </button>
                        </div>
                      </>
                    ) : (
                      <label
                        style={{
                          width: "100%",
                          height: "100%",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: "pointer",
                          color: "#64748b",
                          fontSize: 12,
                          gap: 4,
                        }}
                      >
                        <span style={{ fontSize: 20 }}>📷</span>
                        <span style={{ fontWeight: 700 }}>
                          사진 {slotIdx + 1} 추가
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          style={{ display: "none" }}
                          onChange={(e) => handlePhotoUpload(e)}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 하단 액션 버튼 */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
              paddingTop: 14,
              borderTop: "1px solid #e2e8f0",
            }}
          >
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                setDraft(buildSheet(partner, resolvedInspector));
                setSavedBanner("");
              }}
              style={{ fontWeight: 700 }}
            >
              새 양식으로 초기화
            </button>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setPrintTarget(normalizeSheet(draft))}
                style={{
                  color: "#0369a1",
                  borderColor: "#bae6fd",
                  background: "#f0f9ff",
                  fontWeight: 800,
                }}
              >
                👁️ A4 미리보기 · 인쇄
              </button>
<button
                type="button"
                className="btn"
                disabled={syncing}
                onClick={() => handleSaveDraft(false)}
                style={{
                  background: "#0f766e",
                  borderColor: "#0f766e",
                  fontWeight: 800,
                  padding: "10px 20px",
                }}
              >
                {syncing ? "⏳ 서버 저장 중..." : "💾 점검일지 저장하기"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 20 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 14,
            }}
          >
            <div>
              <b style={{ fontSize: 15.5, color: "#0f172a" }}>
                저장된 현장 순회 점검일지 ({sheets.length}건)
              </b>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                일지를 클릭해 A4(1p 점검표 + 2p 사진 대지)로 바로 인쇄하거나 수정할 수
                있습니다.
              </div>
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDraft(buildSheet(partner, resolvedInspector));
                setTab("write");
              }}
              style={{
                background: "#0f766e",
                borderColor: "#0f766e",
                fontWeight: 800,
              }}
            >
              + 새 점검일지 작성
            </button>
          </div>

          {sheets.length === 0 ? (
            <div
              style={{
                padding: "36px 16px",
                textAlign: "center",
                borderRadius: 10,
                border: "1.5px dashed #cbd5e1",
                background: "#f8fafc",
                color: "#64748b",
                fontSize: 13.5,
              }}
            >
              아직 저장된 현장 안전점검 일지가 없습니다.
              <br />
              우측 상단 <b>[+ 새 점검일지 작성]</b>을 눌러 첫 일지를 작성해
              보세요.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {sheets.map((sh) => {
                const badCount = (sh.checkRows || []).reduce(
                  (sum, r) =>
                    sum +
                    (sh.locations || []).filter(
                      (l) => r.results?.[l.id] === "X"
                    ).length,
                  0
                );
                const photoCount = (sh.photos || []).length;

                return (
                  <div
                    key={sh.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 10,
                      padding: "14px 16px",
                      border: "1px solid #cbd5e1",
                      borderRadius: 10,
                      background: "#ffffff",
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <b style={{ fontSize: 15, color: "#0f172a" }}>
                          {sh.inspectionDate}
                        </b>
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 800,
                            padding: "2px 8px",
                            borderRadius: 999,
                            background: badCount > 0 ? "#fee2e2" : "#dcfce7",
                            color: badCount > 0 ? "#dc2626" : "#15803d",
                          }}
                        >
                          {badCount > 0 ? `불량·시정 ${badCount}건` : "전 구역 양호"}
                        </span>
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: 999,
                            background: "#f1f5f9",
                            color: "#475569",
                          }}
                        >
                          사진 {photoCount}장
                        </span>
                        <span className="muted" style={{ fontSize: 12.5 }}>
                          순찰자: <b>{sh.inspectorName || "-"}</b>
                        </span>
                      </div>
                      {sh.specialNote && (
                        <div
                          style={{
                            fontSize: 12.5,
                            color: "#475569",
                            marginTop: 5,
                            whiteSpace: "pre-wrap",
                          }}
                        >
                          {sh.specialNote}
                        </div>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => setPrintTarget(sh)}
                        style={{
                          color: "#0369a1",
                          borderColor: "#bae6fd",
                          background: "#f0f9ff",
                          fontWeight: 800,
                        }}
                      >
                        🖨️ 일지 출력
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => handleEditSheet(sh)}
                        style={{ fontWeight: 700 }}
                      >
                        수정
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => handleDeleteSheet(sh.id)}
                        style={{ color: "#dc2626", fontWeight: 700 }}
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}