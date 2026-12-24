"use client";

import React, { useState } from "react";
import EduLogImportModal from "@/components/partner-eval/EduLogImportModal";
import {
  EVAL_LINK_PATHS,
  EduResultDoc41,
  EduResultRow41,
  EmergencyEduDoc112,
  EmergencyEduRow112,
  EvalCheckStatus,
  EvalDocPayloads,
  SiteInspectionDoc72,
  SiteInspectionRow72,
  createDefaultEduResultDoc,
  createDefaultEmergencyEduDoc,
  createDefaultSiteInspectionDoc,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

export const EVAL_FORM_EXTRA_CODES: string[] = ["4.1", "7.2", "11.2"];

interface EvalFormsExtraProps {
  code: string;
  partner?: string;
  periodStart?: string;
  periodEnd?: string;
  disabled: boolean;
  docPayloads: EvalDocPayloads;
  onChangePayload: <K extends keyof EvalDocPayloads>(
    key: K,
    nextValue: EvalDocPayloads[K]
  ) => void;
  onChangeStatus: (code: string, nextStatus: EvalCheckStatus) => void;
}

const TH_STYLE: React.CSSProperties = {
  border: "1px solid #cbd5e1",
  background: "#f1f5f9",
  padding: "6px 6px",
  fontSize: 12,
  fontWeight: 800,
  color: "#0f172a",
  textAlign: "center",
  whiteSpace: "nowrap",
};

const TD_STYLE: React.CSSProperties = {
  border: "1px solid #cbd5e1",
  padding: "4px",
  verticalAlign: "middle",
  background: "#ffffff",
};

const CELL_INPUT_STYLE: React.CSSProperties = {
  width: "100%",
  padding: "5px 6px",
  fontSize: 12,
  border: "1px solid #e2e8f0",
  borderRadius: 6,
  boxSizing: "border-box",
};

function getTodayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function FormHeaderBar({
  title,
  desc,
  disabled,
  onMarkComplete,
  extraActions,
}: {
  title: string;
  desc: string;
  disabled: boolean;
  onMarkComplete: () => void;
  extraActions?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        flexWrap: "wrap",
        gap: 8,
        paddingBottom: 10,
        marginBottom: 12,
        borderBottom: "1px solid #cbd5e1",
      }}
    >
      <div>
        <div style={{ fontWeight: 800, fontSize: 14.5, color: "#0f172a" }}>
          {title}
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
          {desc}
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {extraActions}
        <button
          type="button"
          className="btn"
          disabled={disabled}
          onClick={onMarkComplete}
          style={{
            padding: "5px 11px",
            fontSize: 12,
            fontWeight: 800,
            background: "#15803d",
            borderColor: "#15803d",
          }}
        >
          ✓ 작성 완료(보유) 처리
        </button>
      </div>
    </div>
  );
}

// ---- 나-1 (4.1) 안전보건교육 (정기/특별/채용/관리감독자/MSDS) ----

function EduResultForm41({
  doc,
  partner = "",
  periodStart = "",
  periodEnd = "",
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: EduResultDoc41;
  partner?: string;
  periodStart?: string;
  periodEnd?: string;
  disabled: boolean;
  onUpdate: (next: EduResultDoc41) => void;
  onMarkComplete: () => void;
}) {
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [importNotice, setImportNotice] = useState<string>("");

  function addRow(eduTypePreset: string) {
    const newRow: EduResultRow41 = {
      id: createEvalRowId("edures"),
      eduDate: getTodayYmd(),
      eduType: eduTypePreset,
      hours: "",
      attendees: "",
      content: "",
      instructor: "",
      note: "",
    };
    onUpdate({ rows: [...doc.rows, newRow] });
  }

  function updateRow(id: string, patch: Partial<EduResultRow41>) {
    onUpdate({
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function removeRow(id: string) {
    onUpdate({ rows: doc.rows.filter((r) => r.id !== id) });
  }

  function handleImportRows(importedRows: EduResultRow41[]) {
    if (importedRows.length === 0) return;
    onUpdate({ rows: [...doc.rows, ...importedRows] });
    setImportNotice(
      `교육 실시 일지 ${importedRows.length}건을 불러왔습니다. 내용 확인 후 하단 [💾 이 항목 저장하기]를 눌러 저장해 주세요.`
    );
  }

  return (
    <div>
      <FormHeaderBar
        title="나-1. 안전보건교육 (정기/특별/채용/관리감독자/MSDS)"
        desc="교육 실시 내역을 직접 입력하거나 법정교육 실시현황에서 선택해 불러올 수 있습니다."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
        extraActions={
          <>
            {!disabled && (
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowImportModal(true)}
                style={{
                  padding: "5px 10px",
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#0f766e",
                  borderColor: "#99f6e4",
                  background: "#f0fdfa",
                }}
              >
                📥 교육 실시 데이터 가져오기
              </button>
            )}
            <a
              href={EVAL_LINK_PATHS.education}
              target="_blank"
              rel="noopener noreferrer"
              className="btn secondary"
              style={{
                padding: "5px 10px",
                fontSize: 12,
                fontWeight: 700,
                textDecoration: "none",
                color: "#0369a1",
                borderColor: "#bae6fd",
                background: "#f0f9ff",
              }}
            >
              안전보건 법정교육 페이지 열기 ↗
            </a>
          </>
        }
      />

      {importNotice && (
        <div
          style={{
            background: "#f0fdfa",
            border: "1px solid #99f6e4",
            color: "#0f766e",
            borderRadius: 8,
            padding: "8px 12px",
            fontSize: 12.5,
            fontWeight: 700,
            marginBottom: 10,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span>✅ {importNotice}</span>
          <button
            type="button"
            onClick={() => setImportNotice("")}
            style={{
              background: "transparent",
              border: "none",
              color: "#0f766e",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>
      )}

      {showImportModal && (
        <EduLogImportModal
          partner={partner}
          periodStart={periodStart}
          periodEnd={periodEnd}
          existingRows={doc.rows}
          onImport={handleImportRows}
          onClose={() => setShowImportModal(false)}
        />
      )}

      {!disabled && (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            marginBottom: 8,
          }}
        >
          {[
            "정기교육",
            "특별교육",
            "채용 시 교육",
            "관리감독자 교육",
            "MSDS 교육",
            "",
          ].map((preset, idx) => (
            <button
              key={`edures_preset_${idx}`}
              type="button"
              className="btn secondary"
              onClick={() => addRow(preset)}
              style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700 }}
            >
              + {preset || "빈 행"}
            </button>
          ))}
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table
          style={{ width: "100%", borderCollapse: "collapse", minWidth: 800 }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 126 }}>교육 일자</th>
              <th style={{ ...TH_STYLE, width: 128 }}>교육 구분</th>
              <th style={{ ...TH_STYLE, width: 76 }}>시간</th>
              <th style={{ ...TH_STYLE, width: 92 }}>대상/인원</th>
              <th style={TH_STYLE}>주요 교육 내용</th>
              <th style={{ ...TH_STYLE, width: 90 }}>강사</th>
              <th style={{ ...TH_STYLE, width: 90 }}>비고</th>
              {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={disabled ? 7 : 8}
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    padding: 16,
                    color: "#64748b",
                    fontSize: 12.5,
                  }}
                >
                  입력된 교육 실시 내역이 없습니다. 위 버튼으로 교육 유형을
                  선택해 추가해 주세요.
                </td>
              </tr>
            ) : (
              doc.rows.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      type="date"
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.eduDate}
                      onChange={(e) =>
                        updateRow(row.id, { eduDate: e.target.value })
                      }
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.eduType}
                      onChange={(e) =>
                        updateRow(row.id, { eduType: e.target.value })
                      }
                      placeholder="정기/특별/MSDS"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={{ ...CELL_INPUT_STYLE, textAlign: "center" }}
                      disabled={disabled}
                      value={row.hours}
                      onChange={(e) =>
                        updateRow(row.id, { hours: e.target.value })
                      }
                      placeholder="2시간"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.attendees}
                      onChange={(e) =>
                        updateRow(row.id, { attendees: e.target.value })
                      }
                      placeholder="전원 / 8명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.content}
                      onChange={(e) =>
                        updateRow(row.id, { content: e.target.value })
                      }
                      placeholder="주요 교육 내용"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.instructor}
                      onChange={(e) =>
                        updateRow(row.id, { instructor: e.target.value })
                      }
                      placeholder="관리감독자"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.note}
                      onChange={(e) =>
                        updateRow(row.id, { note: e.target.value })
                      }
                    />
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeRow(row.id)}
                        style={{
                          padding: "3px 6px",
                          fontSize: 11,
                          color: "#dc2626",
                        }}
                      >
                        삭제
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- 나-3 (7.2) 현장 안전점검 ----

function SiteInspectionForm72({
  doc,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: SiteInspectionDoc72;
  disabled: boolean;
  onUpdate: (next: SiteInspectionDoc72) => void;
  onMarkComplete: () => void;
}) {
  function addRow(kindPreset: string) {
    const newRow: SiteInspectionRow72 = {
      id: createEvalRowId("insp"),
      inspectionDate: getTodayYmd(),
      kind: kindPreset,
      location: "",
      inspector: "",
      findingText: "",
      actionText: "",
      note: "",
    };
    onUpdate({ rows: [...doc.rows, newRow] });
  }

  function updateRow(id: string, patch: Partial<SiteInspectionRow72>) {
    onUpdate({
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function removeRow(id: string) {
    onUpdate({ rows: doc.rows.filter((r) => r.id !== id) });
  }

  return (
    <div>
<FormHeaderBar
        title="나-3. 현장 안전점검 실시 기록"
        desc="업체 자체 현장 순회점검 및 개선 조치 내역을 직접 작성하고 저장·출력하여 제출해 주세요. (관리자 순회점검과 별도)"
        disabled={disabled}
        onMarkComplete={onMarkComplete}
      />

      {!disabled && (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            alignItems: "center",
            marginBottom: 8,
          }}
        >
          {["자체점검", "정기순회", "합동점검"].map((kindName) => (
            <button
              key={kindName}
              type="button"
              className="btn secondary"
              onClick={() => addRow(kindName)}
              style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700 }}
            >
              + {kindName} 추가
            </button>
          ))}
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table
          style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 126 }}>점검 일자</th>
              <th style={{ ...TH_STYLE, width: 88 }}>구분</th>
              <th style={{ ...TH_STYLE, width: 112 }}>장소 / 라인</th>
              <th style={{ ...TH_STYLE, width: 92 }}>점검자</th>
              <th style={TH_STYLE}>점검·지적 사항</th>
              <th style={{ ...TH_STYLE, width: 180 }}>조치 결과</th>
              <th style={{ ...TH_STYLE, width: 82 }}>비고</th>
              {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={disabled ? 7 : 8}
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    padding: 16,
                    color: "#64748b",
                    fontSize: 12.5,
                  }}
                >
입력된 현장 안전점검 기록이 없습니다. 위 버튼으로 점검 항목을
                  추가해 직접 작성해 주세요.
                </td>
              </tr>
            ) : (
              doc.rows.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      type="date"
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.inspectionDate}
                      onChange={(e) =>
                        updateRow(row.id, { inspectionDate: e.target.value })
                      }
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.kind}
                      onChange={(e) =>
                        updateRow(row.id, { kind: e.target.value })
                      }
                      placeholder="자체/순회"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.location}
                      onChange={(e) =>
                        updateRow(row.id, { location: e.target.value })
                      }
                      placeholder="예: P5 라인"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.inspector}
                      onChange={(e) =>
                        updateRow(row.id, { inspector: e.target.value })
                      }
                      placeholder="성명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.findingText}
                      onChange={(e) =>
                        updateRow(row.id, { findingText: e.target.value })
                      }
                      placeholder="점검·지적 내용 (없으면 '이상없음')"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.actionText}
                      onChange={(e) =>
                        updateRow(row.id, { actionText: e.target.value })
                      }
                      placeholder="개선 조치 내용"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.note}
                      onChange={(e) =>
                        updateRow(row.id, { note: e.target.value })
                      }
                    />
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeRow(row.id)}
                        style={{
                          padding: "3px 6px",
                          fontSize: 11,
                          color: "#dc2626",
                        }}
                      >
                        삭제
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

{/* 원청 순회점검 요약표 연동 제거됨 */}
    </div>
  );
}

// ---- 다-2 (11.2) 비상 시 교육 ----

function EmergencyEduForm112({
  doc,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: EmergencyEduDoc112;
  disabled: boolean;
  onUpdate: (next: EmergencyEduDoc112) => void;
  onMarkComplete: () => void;
}) {
  function addRow(typePreset: string) {
    const newRow: EmergencyEduRow112 = {
      id: createEvalRowId("emedu"),
      eduDate: getTodayYmd(),
      eduType: typePreset,
      location: "",
      attendees: "",
      content: "",
      resultNote: "",
      note: "",
    };
    onUpdate({ rows: [...doc.rows, newRow] });
  }

  function updateRow(id: string, patch: Partial<EmergencyEduRow112>) {
    onUpdate({
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function removeRow(id: string) {
    onUpdate({ rows: doc.rows.filter((r) => r.id !== id) });
  }

  return (
    <div>
      <FormHeaderBar
        title="다-2. 비상 시 교육·훈련 실시 결과"
        desc="화재·대피, 소화기 사용, 응급처치, 비상연락 대응 교육·훈련 결과를 입력해 주세요."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
      />

      {!disabled && (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            marginBottom: 8,
          }}
        >
          {[
            "화재·대피 훈련",
            "소화기 사용 교육",
            "응급처치/CPR 교육",
            "비상연락·정전 대응",
            "",
          ].map((preset, idx) => (
            <button
              key={`emedu_preset_${idx}`}
              type="button"
              className="btn secondary"
              onClick={() => addRow(preset)}
              style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700 }}
            >
              + {preset || "빈 행"}
            </button>
          ))}
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table
          style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 126 }}>실시 일자</th>
              <th style={{ ...TH_STYLE, width: 132 }}>교육/훈련 구분</th>
              <th style={{ ...TH_STYLE, width: 105 }}>장소</th>
              <th style={{ ...TH_STYLE, width: 88 }}>참석 인원</th>
              <th style={TH_STYLE}>주요 교육·훈련 내용</th>
              <th style={{ ...TH_STYLE, width: 150 }}>결과 / 개선사항</th>
              <th style={{ ...TH_STYLE, width: 80 }}>비고</th>
              {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={disabled ? 7 : 8}
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    padding: 16,
                    color: "#64748b",
                    fontSize: 12.5,
                  }}
                >
                  입력된 비상 시 교육·훈련 기록이 없습니다. 위 버튼으로 항목을
                  추가해 주세요.
                </td>
              </tr>
            ) : (
              doc.rows.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      type="date"
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.eduDate}
                      onChange={(e) =>
                        updateRow(row.id, { eduDate: e.target.value })
                      }
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.eduType}
                      onChange={(e) =>
                        updateRow(row.id, { eduType: e.target.value })
                      }
                      placeholder="화재·대피 등"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.location}
                      onChange={(e) =>
                        updateRow(row.id, { location: e.target.value })
                      }
                      placeholder="장소"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.attendees}
                      onChange={(e) =>
                        updateRow(row.id, { attendees: e.target.value })
                      }
                      placeholder="전원 / 8명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.content}
                      onChange={(e) =>
                        updateRow(row.id, { content: e.target.value })
                      }
                      placeholder="대피경로, 소화기 분사 등"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.resultNote}
                      onChange={(e) =>
                        updateRow(row.id, { resultNote: e.target.value })
                      }
                      placeholder="양호 / 숙지 완료"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.note}
                      onChange={(e) =>
                        updateRow(row.id, { note: e.target.value })
                      }
                    />
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeRow(row.id)}
                        style={{
                          padding: "3px 6px",
                          fontSize: 11,
                          color: "#dc2626",
                        }}
                      >
                        삭제
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function EvalFormsExtra({
  code,
  partner,
  periodStart,
  periodEnd,
  disabled,
  docPayloads,
  onChangePayload,
  onChangeStatus,
}: EvalFormsExtraProps) {
  if (code === "4.1") {
    const doc = docPayloads["4.1"] || createDefaultEduResultDoc();
    return (
      <EduResultForm41
        doc={doc}
        partner={partner || docPayloads["1.1"]?.companyName || ""}
        periodStart={periodStart}
        periodEnd={periodEnd}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("4.1", next)}
        onMarkComplete={() => onChangeStatus("4.1", "보유")}
      />
    );
  }

if (code === "7.2") {
    const doc = docPayloads["7.2"] || createDefaultSiteInspectionDoc();
    return (
      <SiteInspectionForm72
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("7.2", next)}
        onMarkComplete={() => onChangeStatus("7.2", "보유")}
      />
    );
  }

  if (code === "11.2") {
    const doc = docPayloads["11.2"] || createDefaultEmergencyEduDoc();
    return (
      <EmergencyEduForm112
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("11.2", next)}
        onMarkComplete={() => onChangeStatus("11.2", "보유")}
      />
    );
  }

  return null;
}