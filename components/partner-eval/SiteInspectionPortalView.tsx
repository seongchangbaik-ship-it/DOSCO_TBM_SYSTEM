"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  SiteInspectionCheckRow72,
  SiteInspectionMonthlySheet72,
  createEvalRowId,
  getSiteInspectionLocations,
} from "@/lib/partnerEvalConfig";

interface SiteInspectionPortalViewProps {
  partner: string;
  defaultInspector?: string;
  onBackToHub: () => void;
}

const ESROJIS_ITEMS: { category: SiteInspectionCheckRow72["category"]; itemText: string }[] = [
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

const STANDARD_ITEMS: { category: SiteInspectionCheckRow72["category"]; itemText: string }[] = [
  { category: "안전위생", itemText: "근로자 건강상태 이상 유무" },
  { category: "안전위생", itemText: "혹한기(방한), 혹서기(물, 소금섭취 등) 대비 여부" },
  { category: "작업환경", itemText: "위험구간 안전펜스 설치 유무" },
  { category: "작업환경", itemText: "위험설비 안전커버 설치 유무" },
  { category: "작업환경", itemText: "현장 정리정돈 상태 (Panel청결유무, Cable 정리, 치공구 정리)" },
  { category: "작업환경", itemText: "비상정지장치 설치 유무" },
  { category: "작업환경", itemText: "크레인 훅 해지장치 설치 유무" },
  { category: "작업환경", itemText: "방재기기(소화기, 비산방지포 등) 비치여부" },
  { category: "작업환경", itemText: "물질안전보건자료 게시 및 소분용기 경고표지 부착" },
  { category: "작업안전", itemText: "보호구 착용 여부" },
  { category: "작업안전", itemText: "중량물 작업 2인 1조 여부" },
  { category: "작업안전", itemText: "끼임 위험 요소" },
  { category: "작업안전", itemText: "부딪힘 위험 요소" },
  { category: "작업안전", itemText: "넘어짐, 미끄러짐 위험요소" },
  { category: "작업안전", itemText: "크레인 작업 시 제품 정상 체결 및 슬링벨트 상태" },
  { category: "작업안전", itemText: "크레인 및 지게차 작업 시 주위 장애물 확인 여부" },
  { category: "작업안전", itemText: "전기재해방지 처치 여부" },
  { category: "작업안전", itemText: "용접, 그라인더 작업 시 안전 보호구 유무" },
  { category: "작업안전", itemText: "기타 재해발생 위험요소" },
];

function isEsrojisPartner(partner: string): boolean {
  return (partner || "").indexOf("에스로지스") !== -1;
}

const PARTNER_DEFAULT_INSPECTORS: Record<string, string> = {
  다인스틸: "유정호",
  나로스틸: "홍정원",
  세현스틸: "박필광",
  에스로지스: "박선영",
};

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

function storageKey(partner: string): string {
  return `dosco_site_inspection_sheets_${(partner || "default").trim()}`;
}

function buildSheet(
  partner: string,
  inspectorName: string,
  inspectionDate = todayYmd()
): SiteInspectionMonthlySheet72 {
  const locNames = isEsrojisPartner(partner)
    ? ["1공장 출하", "2공장 출하", "지게차"]
    : getSiteInspectionLocations(partner);
  const itemDefs = isEsrojisPartner(partner) ? ESROJIS_ITEMS : STANDARD_ITEMS;
  const resolvedInspector =
    (inspectorName || "").trim() || getDefaultInspectorForPartner(partner);
  return {
    id: createEvalRowId("insp_portal"),
    inspectionDate,
    partnerName: partner,
    inspectorName: resolvedInspector,
    locations: locNames.map((name, idx) => ({ id: `loc_${idx + 1}`, name })),
    checkRows: itemDefs.map((it) => ({
      id: createEvalRowId("chk"),
      category: it.category,
      itemText: it.itemText,
      results: {},
    })),
    specialNote: "",
    photos: [],
  };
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

export default function SiteInspectionPortalView({
  partner,
  defaultInspector = "",
  onBackToHub,
}: SiteInspectionPortalViewProps) {
  const [tab, setTab] = useState<"write" | "list">("write");
  const [sheets, setSheets] = useState<SiteInspectionMonthlySheet72[]>([]);
const resolvedInspector = useMemo(
    () => getDefaultInspectorForPartner(partner, defaultInspector),
    [partner, defaultInspector]
  );
  const [draft, setDraft] = useState<SiteInspectionMonthlySheet72>(() =>
    buildSheet(partner, resolvedInspector)
  );
  const [printTarget, setPrintTarget] = useState<SiteInspectionMonthlySheet72 | null>(null);
  const [savedBanner, setSavedBanner] = useState<string>("");

  const templateLabel = useMemo(
    () =>
      isEsrojisPartner(partner)
        ? "에스로지스 전용 양식 (13항목 · 1공장 출하/2공장 출하/지게차)"
        : "공통 양식 (다인스틸·세현스틸·나로스틸 · 19항목)",
    [partner]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(storageKey(partner));
      const parsed = raw ? (JSON.parse(raw) as SiteInspectionMonthlySheet72[]) : [];
      setSheets(Array.isArray(parsed) ? parsed : []);
    } catch {
      setSheets([]);
    }
setDraft(buildSheet(partner, resolvedInspector));
  }, [partner, resolvedInspector]);

  function persistSheets(next: SiteInspectionMonthlySheet72[]) {
    setSheets(next);
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(storageKey(partner), JSON.stringify(next));
    } catch {
      // 저장 용량 초과 시 무시
    }
  }

function toggleDefect(rowId: string, locId: string) {
    setDraft((prev) => ({
      ...prev,
      checkRows: prev.checkRows.map((r) => {
        if (r.id !== rowId) return r;
        const cur = r.results?.[locId] || "○";
        const nextVal: "○" | "X" = cur === "X" ? "○" : "X";
        return {
          ...r,
          results: { ...(r.results || {}), [locId]: nextVal },
        };
      }),
    }));
  }

  function setAllLocationsGood() {
    setDraft((prev) => ({
      ...prev,
      checkRows: prev.checkRows.map((r) => {
        const nextResults: Record<string, "○" | "X" | ""> = {};
        for (const loc of prev.locations) {
          nextResults[loc.id] = "○";
        }
        return { ...r, results: nextResults };
      }),
    }));
  }

  function setAllRowGood(rowId: string) {
    setDraft((prev) => ({
      ...prev,
      checkRows: prev.checkRows.map((r) => {
        if (r.id !== rowId) return r;
        const nextResults: Record<string, "○" | "X" | ""> = {};
        for (const loc of prev.locations) {
          nextResults[loc.id] = "○";
        }
        return { ...r, results: nextResults };
      }),
    }));
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (files.length === 0) return;

    const remain = Math.max(0, 4 - (draft.photos?.length || 0));
    if (remain === 0) {
      alert("사진 대지는 최대 4장까지 등록할 수 있습니다.");
      return;
    }

    const targets = files.slice(0, remain);
    const encoded: string[] = [];
    for (const f of targets) {
      if (!f.type.startsWith("image/")) continue;
      encoded.push(await compressPhoto(f));
    }
    setDraft((prev) => ({
      ...prev,
      photos: [...(prev.photos || []), ...encoded],
    }));
  }

function handleSaveDraft() {
    const normalizedDraft: SiteInspectionMonthlySheet72 = {
      ...draft,
      inspectorName:
        (draft.inspectorName || "").trim() || resolvedInspector,
      checkRows: draft.checkRows.map((row) => {
        const nextResults: Record<string, "○" | "X" | ""> = {
          ...(row.results || {}),
        };
        for (const loc of draft.locations) {
          if (nextResults[loc.id] !== "X") {
            nextResults[loc.id] = "○";
          }
        }
        return { ...row, results: nextResults };
      }),
    };
    const exists = sheets.some((s) => s.id === normalizedDraft.id);
    const next = exists
      ? sheets.map((s) => (s.id === normalizedDraft.id ? normalizedDraft : s))
      : [normalizedDraft, ...sheets];
    setDraft(normalizedDraft);
    persistSheets(next);
    setSavedBanner(
      `${normalizedDraft.inspectionDate} 현장 순회 점검일지가 저장되었습니다. (미체크 항목은 양호 ○로 자동 반영)`
    );
    setTab("list");
  }

  function handleEditSheet(sheet: SiteInspectionMonthlySheet72) {
    setDraft(sheet);
    setPrintTarget(null);
    setTab("write");
  }

  function handleDeleteSheet(id: string) {
    if (!window.confirm("이 점검일지를 삭제하시겠습니까?")) return;
    persistSheets(sheets.filter((s) => s.id !== id));
    if (printTarget?.id === id) setPrintTarget(null);
  }

  if (printTarget) {
    const parts = (printTarget.inspectionDate || "").split("-");
    const dateKor =
      parts.length === 3
        ? `${parts[0]}년 ${Number(parts[1])}월 ${Number(parts[2])}일`
        : printTarget.inspectionDate;

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="no-print card" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <b>🖨️ 현장 안전점검 일지 인쇄 미리보기 (1p 점검표 + 2p 사진 대지)</b>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn" onClick={() => window.print()}>
              인쇄 / PDF 저장
            </button>
            <button type="button" className="btn secondary" onClick={() => setPrintTarget(null)}>
              ← 현황으로 돌아가기
            </button>
          </div>
        </div>

        <section className="print-sheet card" style={{ padding: 20, background: "#ffffff" }}>
          <h2 style={{ textAlign: "center", margin: "0 0 12px 0" }}>현장 순회 점검표</h2>
          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 12, fontSize: 12 }}>
            <tbody>
              <tr>
                <th style={{ border: "1px solid #0f172a", padding: 6, background: "#f1f5f9", width: "16%" }}>점검일자</th>
                <td style={{ border: "1px solid #0f172a", padding: 6, width: "34%" }}>{dateKor}</td>
                <th style={{ border: "1px solid #0f172a", padding: 6, background: "#f1f5f9", width: "16%" }}>업체명</th>
                <td style={{ border: "1px solid #0f172a", padding: 6, width: "34%", fontWeight: 700 }}>{printTarget.partnerName}</td>
              </tr>
              <tr>
                <th style={{ border: "1px solid #0f172a", padding: 6, background: "#f1f5f9" }}>순찰자</th>
                <td colSpan={3} style={{ border: "1px solid #0f172a", padding: 6 }}>
                  {printTarget.inspectorName || ""} &nbsp;&nbsp; (인)
                </td>
              </tr>
            </tbody>
          </table>

          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr>
                <th style={{ border: "1px solid #0f172a", padding: 5, background: "#f1f5f9" }} rowSpan={2}>점검항목</th>
                <th style={{ border: "1px solid #0f172a", padding: 5, background: "#f1f5f9" }} rowSpan={2}>점검사항</th>
                <th style={{ border: "1px solid #0f172a", padding: 5, background: "#f1f5f9" }} colSpan={printTarget.locations.length * 2}>
                  점검장소
                </th>
              </tr>
              <tr>
                {printTarget.locations.map((loc) => (
                  <th key={loc.id} colSpan={2} style={{ border: "1px solid #0f172a", padding: 4, background: "#f8fafc" }}>
                    {loc.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {printTarget.checkRows.map((row) => (
                <tr key={row.id}>
                  <td style={{ border: "1px solid #0f172a", padding: 5, textAlign: "center", fontWeight: 700 }}>{row.category}</td>
                  <td style={{ border: "1px solid #0f172a", padding: 5 }}>{row.itemText}</td>
                  {printTarget.locations.map((loc) => {
                    const mark = row.results?.[loc.id] || "";
                    return (
                      <React.Fragment key={`${row.id}_${loc.id}`}>
                        <td style={{ border: "1px solid #0f172a", padding: 4, textAlign: "center", width: 34 }}>
                          {mark === "○" ? "○" : ""}
                        </td>
                        <td style={{ border: "1px solid #0f172a", padding: 4, textAlign: "center", width: 34, color: "#dc2626", fontWeight: 800 }}>
                          {mark === "X" ? "X" : ""}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <th style={{ border: "1px solid #0f172a", padding: 6, background: "#f1f5f9" }}>특이사항</th>
                <td colSpan={1 + printTarget.locations.length * 2} style={{ border: "1px solid #0f172a", padding: 8, whiteSpace: "pre-wrap" }}>
                  {printTarget.specialNote || ""}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="print-sheet page-break-before card" style={{ padding: 20, background: "#ffffff" }}>
          <h2 style={{ textAlign: "center", margin: "0 0 14px 0" }}>현장 점검 사진 대지</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {(printTarget.photos || []).slice(0, 4).map((src, idx) => (
              <div key={idx} style={{ border: "1px solid #0f172a", padding: 8, textAlign: "center" }}>
                <img src={src} alt={`점검 사진 ${idx + 1}`} style={{ width: "100%", height: 290, objectFit: "contain" }} />
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>🛡️ {partner} 현장 안전점검</h1>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>{templateLabel}</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className={`btn ${tab === "write" ? "" : "secondary"}`}
            onClick={() => setTab("write")}
          >
            일지 작성
          </button>
          <button
            type="button"
            className={`btn ${tab === "list" ? "" : "secondary"}`}
            onClick={() => setTab("list")}
          >
            점검 현황 ({sheets.length})
          </button>
          <button type="button" className="btn secondary" onClick={onBackToHub}>
            ← 메뉴 선택으로
          </button>
        </div>
      </div>

      {savedBanner && (
        <div style={{ background: "#f0fdf4", border: "1px solid #86efac", color: "#15803d", padding: "9px 12px", borderRadius: 8, fontSize: 12.5, fontWeight: 700, marginBottom: 12 }}>
          ✅ {savedBanner}
        </div>
      )}

      {tab === "write" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 10,
            }}
          >
            <div className="field" style={{ margin: 0 }}>
              <label>점검일자</label>
              <input
                type="date"
                className="input"
                value={draft.inspectionDate}
                onChange={(e) => setDraft({ ...draft, inspectionDate: e.target.value })}
              />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>업체명</label>
              <input className="input" value={draft.partnerName} readOnly />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>순찰자 (인)</label>
              <input
                className="input"
                value={draft.inspectorName}
                onChange={(e) => setDraft({ ...draft, inspectorName: e.target.value })}
                placeholder="예: 박선영 / 유정호"
              />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              padding: "8px 12px",
              borderRadius: 8,
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              fontSize: 12.5,
            }}
          >
            <span style={{ color: "#334155" }}>
              기본값 <b>○ 양호</b> · 지적할 곳만 클릭해 <b>X 불량</b>으로 전환
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  padding: "3px 9px",
                  borderRadius: 999,
                  fontWeight: 800,
                  fontSize: 12,
                  background: "#fee2e2",
                  color: "#dc2626",
                }}
              >
                불량{" "}
                {draft.checkRows.reduce(
                  (sum, r) =>
                    sum +
                    draft.locations.filter((loc) => r.results?.[loc.id] === "X").length,
                  0
                )}
                건
              </span>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "4px 10px", fontSize: 12 }}
                onClick={setAllLocationsGood}
              >
                전 항목 ○
              </button>
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr>
                  <th style={{ border: "1px solid #cbd5e1", padding: "7px 8px", background: "#f8fafc", width: 86 }}>
                    구분
                  </th>
                  <th style={{ border: "1px solid #cbd5e1", padding: "7px 10px", background: "#f8fafc", textAlign: "left" }}>
                    점검사항
                  </th>
                  {draft.locations.map((loc) => (
                    <th
                      key={loc.id}
                      style={{
                        border: "1px solid #cbd5e1",
                        padding: "7px 6px",
                        background: "#f8fafc",
                        minWidth: 74,
                      }}
                    >
                      {loc.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {draft.checkRows.map((row) => {
                  const rowHasDefect = draft.locations.some(
                    (loc) => row.results?.[loc.id] === "X"
                  );
                  return (
                    <tr
                      key={row.id}
                      style={{ background: rowHasDefect ? "#fffafb" : "#ffffff" }}
                    >
                      <td
                        style={{
                          border: "1px solid #e2e8f0",
                          padding: "6px 8px",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#475569",
                          fontSize: 12,
                        }}
                      >
                        {row.category}
                      </td>
                      <td
                        style={{
                          border: "1px solid #e2e8f0",
                          padding: "6px 10px",
                          color: "#0f172a",
                        }}
                      >
                        {row.itemText}
                      </td>
                      {draft.locations.map((loc) => {
                        const isDefect = row.results?.[loc.id] === "X";
                        return (
                          <td
                            key={`${row.id}_${loc.id}`}
                            style={{
                              border: "1px solid #e2e8f0",
                              padding: "4px 6px",
                              textAlign: "center",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => toggleDefect(row.id, loc.id)}
                              title={`${loc.name} ${row.itemText} (${isDefect ? "불량" : "양호"})`}
                              style={{
                                minWidth: 54,
                                padding: "4px 8px",
                                fontSize: 12,
                                fontWeight: 800,
                                borderRadius: 6,
                                cursor: "pointer",
                                border: isDefect
                                  ? "1.5px solid #dc2626"
                                  : "1px solid #cbd5e1",
                                background: isDefect ? "#fee2e2" : "#f8fafc",
                                color: isDefect ? "#dc2626" : "#0f766e",
                              }}
                            >
                              {isDefect ? "✕ 불량" : "○ 양호"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="field">
            <label>특이사항</label>
            <textarea
              className="input"
              rows={3}
              value={draft.specialNote}
              onChange={(e) => setDraft({ ...draft, specialNote: e.target.value })}
              placeholder="지적·개선 사항이나 특이사항을 입력하세요."
            />
          </div>

          <div className="field">
            <label>현장 점검 사진 대지 (최대 4장 · 현재 {(draft.photos || []).length}장)</label>
            <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} />
            {(draft.photos || []).length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8, marginTop: 8 }}>
                {draft.photos.map((src, idx) => (
                  <div key={idx} style={{ border: "1px solid #cbd5e1", borderRadius: 6, padding: 4, background: "#f8fafc" }}>
                    <img src={src} alt={`미리보기 ${idx + 1}`} style={{ width: "100%", height: 90, objectFit: "cover", borderRadius: 4 }} />
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ width: "100%", marginTop: 4, padding: "2px 6px", fontSize: 11, color: "#dc2626" }}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          photos: prev.photos.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      삭제
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
<button
              type="button"
              className="btn secondary"
              onClick={() => setDraft(buildSheet(partner, resolvedInspector))}
            >
              새 일지 초기화
            </button>
            <button type="button" className="btn" onClick={handleSaveDraft}>
              💾 일지 저장 후 현황 보기
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {sheets.length === 0 ? (
            <div className="empty">저장된 현장 안전점검 일지가 없습니다. [일지 작성]에서 먼저 저장해 주세요.</div>
          ) : (
            sheets.map((sh) => (
              <div
                key={sh.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  padding: "12px 14px",
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  background: "#f8fafc",
                }}
              >
                <div>
                  <b>{sh.inspectionDate}</b> · {sh.partnerName} · 순찰자: {sh.inspectorName || "-"} · 사진 {(sh.photos || []).length}장
                  {sh.specialNote && (
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{sh.specialNote}</div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="btn secondary" onClick={() => setPrintTarget(sh)}>
                    🖨️ 일지 출력
                  </button>
                  <button type="button" className="btn secondary" onClick={() => handleEditSheet(sh)}>
                    수정
                  </button>
                  <button type="button" className="btn secondary" style={{ color: "#dc2626" }} onClick={() => handleDeleteSheet(sh.id)}>
                    삭제
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}