"use client";

import React, { useState } from "react";
import {
  AccidentHistoryDoc181,
  AccidentYearRow181,
  EmergencyAgencyRow,
  EmergencyCompanyRow,
  EmergencyDoc111,
  EvalCheckStatus,
  EvalDocPayloads,
  MachineDoc121,
  MachineRow121,
  PpeDoc151,
  PpeRow151,
  PreventionDoc172,
  createDefaultAccidentHistoryDoc,
  createDefaultEmergencyDoc,
  createDefaultMachineDoc,
  createDefaultPpeDoc,
  createDefaultPreventionDoc,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

export const EVAL_FORM_PART_B_CODES: string[] = [
  "11.1",
  "12.1",
  "15.1",
  "17.2",
  "18.1",
];

interface EvalFormsPartBProps {
  code: string;
  evalYear: number;
  disabled: boolean;
  docPayloads: EvalDocPayloads;
  onChangePayload: <K extends keyof EvalDocPayloads>(
    key: K,
    nextValue: EvalDocPayloads[K]
  ) => void;
  onChangeStatus: (code: string, nextStatus: EvalCheckStatus) => void;
  // Step 6-B에서 15.1 worker_roster 불러오기 버튼을 꽂을 수 있는 자리
  rosterActionSlot?: React.ReactNode;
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
  completeLabel = "작성 완료(보유) 처리",
  extraActions,
}: {
  title: string;
  desc: string;
  disabled: boolean;
  onMarkComplete: () => void;
  completeLabel?: string;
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
          ✓ {completeLabel}
        </button>
      </div>
    </div>
  );
}

// ---- 11.1 비상연락망 ----

function EmergencyForm111({
  doc,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: EmergencyDoc111;
  disabled: boolean;
  onUpdate: (next: EmergencyDoc111) => void;
  onMarkComplete: () => void;
}) {
  function updateCompany(id: string, patch: Partial<EmergencyCompanyRow>) {
    onUpdate({
      ...doc,
      companyContacts: doc.companyContacts.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      ),
    });
  }

  function addCompany() {
    onUpdate({
      ...doc,
      companyContacts: [
        ...doc.companyContacts,
        { id: createEvalRowId("em"), role: "", name: "", phone: "", note: "" },
      ],
    });
  }

  function removeCompany(id: string) {
    onUpdate({
      ...doc,
      companyContacts: doc.companyContacts.filter((r) => r.id !== id),
    });
  }

  function updateAgency(id: string, patch: Partial<EmergencyAgencyRow>) {
    onUpdate({
      ...doc,
      agencyContacts: doc.agencyContacts.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      ),
    });
  }

  function addAgency() {
    onUpdate({
      ...doc,
      agencyContacts: [
        ...doc.agencyContacts,
        { id: createEvalRowId("ag"), orgName: "", phone: "", note: "" },
      ],
    });
  }

  function removeAgency(id: string) {
    onUpdate({
      ...doc,
      agencyContacts: doc.agencyContacts.filter((r) => r.id !== id),
    });
  }

  return (
    <div>
      <FormHeaderBar
        title="11.1 비상연락망"
        desc="사내 비상연락망과 관할 유관기관·원청 연락처를 입력해 주세요."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
      />

      {/* 사내 연락망 */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 6,
          }}
        >
          <b style={{ fontSize: 13, color: "#0f172a" }}>1) 사내 비상연락망</b>
          {!disabled && (
            <button
              type="button"
              className="btn secondary"
              onClick={addCompany}
              style={{ padding: "4px 10px", fontSize: 12 }}
            >
              + 사내 연락처 추가
            </button>
          )}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{ width: "100%", borderCollapse: "collapse", minWidth: 580 }}
          >
            <thead>
              <tr>
                <th style={{ ...TH_STYLE, width: 130 }}>역할 / 직책</th>
                <th style={{ ...TH_STYLE, width: 110 }}>성명</th>
                <th style={{ ...TH_STYLE, width: 155 }}>연락처</th>
                <th style={TH_STYLE}>비고</th>
                {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
              </tr>
            </thead>
            <tbody>
              {doc.companyContacts.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.role}
                      onChange={(e) =>
                        updateCompany(row.id, { role: e.target.value })
                      }
                      placeholder="예: 관리감독자"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.name}
                      onChange={(e) =>
                        updateCompany(row.id, { name: e.target.value })
                      }
                      placeholder="성명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.phone}
                      onChange={(e) =>
                        updateCompany(row.id, { phone: e.target.value })
                      }
                      placeholder="010-0000-0000"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.note}
                      onChange={(e) =>
                        updateCompany(row.id, { note: e.target.value })
                      }
                      placeholder="임무/교대조 등"
                    />
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeCompany(row.id)}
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
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 유관기관 연락망 */}
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 6,
          }}
        >
          <b style={{ fontSize: 13, color: "#0f172a" }}>
            2) 유관기관 및 원청 비상연락망
          </b>
          {!disabled && (
            <button
              type="button"
              className="btn secondary"
              onClick={addAgency}
              style={{ padding: "4px 10px", fontSize: 12 }}
            >
              + 유관기관 추가
            </button>
          )}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{ width: "100%", borderCollapse: "collapse", minWidth: 580 }}
          >
            <thead>
              <tr>
                <th style={{ ...TH_STYLE, width: 220 }}>기관명</th>
                <th style={{ ...TH_STYLE, width: 165 }}>전화번호</th>
                <th style={TH_STYLE}>비고</th>
                {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
              </tr>
            </thead>
            <tbody>
              {doc.agencyContacts.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.orgName}
                      onChange={(e) =>
                        updateAgency(row.id, { orgName: e.target.value })
                      }
                      placeholder="기관명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.phone}
                      onChange={(e) =>
                        updateAgency(row.id, { phone: e.target.value })
                      }
                      placeholder="전화번호"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.note}
                      onChange={(e) =>
                        updateAgency(row.id, { note: e.target.value })
                      }
                    />
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeAgency(row.id)}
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
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---- 12.1 유해위험기계기구 보유 현황 ----

function MachineForm121({
  doc,
  disabled,
  onUpdate,
  onChangeStatus,
}: {
  doc: MachineDoc121;
  disabled: boolean;
  onUpdate: (next: MachineDoc121) => void;
  onChangeStatus: (nextStatus: EvalCheckStatus) => void;
}) {
  function toggleNoApplicable(nextNoApp: boolean) {
    onUpdate({ ...doc, noApplicable: nextNoApp });
    onChangeStatus(nextNoApp ? "해당없음" : "미작성");
  }

  function addMachineRow(namePreset: string) {
    const newRow: MachineRow121 = {
      id: createEvalRowId("mac"),
      name: namePreset,
      spec: "",
      quantity: "1",
      location: "",
      safetyCertNo: "",
      inspectionDate: "",
      note: "",
    };
    onUpdate({ ...doc, noApplicable: false, rows: [...doc.rows, newRow] });
  }

  function updateRow(id: string, patch: Partial<MachineRow121>) {
    onUpdate({
      ...doc,
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function removeRow(id: string) {
    onUpdate({ ...doc, rows: doc.rows.filter((r) => r.id !== id) });
  }

  return (
    <div>
      <FormHeaderBar
        title="12.1 유해위험기계기구 보유 현황"
        desc="보유 중인 크레인·지게차·압력용기 등을 입력하거나, 해당 설비가 없으면 '보유 없음'에 체크해 주세요."
        disabled={disabled}
        onMarkComplete={() =>
          onChangeStatus(doc.noApplicable ? "해당없음" : "보유")
        }
        completeLabel={
          doc.noApplicable ? "해당없음 확정" : "작성 완료(보유) 처리"
        }
      />

      <label
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 7,
          padding: "8px 12px",
          borderRadius: 8,
          border: doc.noApplicable
            ? "1.5px solid #475569"
            : "1px solid #cbd5e1",
          background: doc.noApplicable ? "#e2e8f0" : "#ffffff",
          fontSize: 13,
          fontWeight: 700,
          cursor: disabled ? "default" : "pointer",
          marginBottom: 10,
        }}
      >
        <input
          type="checkbox"
          disabled={disabled}
          checked={doc.noApplicable}
          onChange={(e) => toggleNoApplicable(e.target.checked)}
        />
        보유 중인 유해·위험기계기구 없음 (해당없음)
      </label>

      {doc.noApplicable ? (
        <div
          style={{
            padding: 14,
            borderRadius: 8,
            background: "#f1f5f9",
            color: "#334155",
            fontSize: 12.5,
          }}
        >
          ※ 인쇄물에는 <b>&quot;해당없음 (보유 설비 없음)&quot;</b>으로 표시됩니다.
          기존 입력 행이 있다면 보존되어 있어 체크 해제 시 다시 편집할 수 있습니다.
        </div>
      ) : (
        <>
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
                "천장크레인/호이스트",
                "지게차",
                "압력용기/컴프레셔",
                "용접기",
                "연삭기/절단기",
                "",
              ].map((preset, idx) => (
                <button
                  key={`mac_preset_${idx}`}
                  type="button"
                  className="btn secondary"
                  onClick={() => addMachineRow(preset)}
                  style={{ padding: "4px 9px", fontSize: 12, fontWeight: 700 }}
                >
                  + {preset || "빈 행"}
                </button>
              ))}
            </div>
          )}

          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: 800,
              }}
            >
              <thead>
                <tr>
                  <th style={{ ...TH_STYLE, width: 135 }}>기계·기구명</th>
                  <th style={{ ...TH_STYLE, width: 105 }}>규격 / 용량</th>
                  <th style={{ ...TH_STYLE, width: 60 }}>수량</th>
                  <th style={{ ...TH_STYLE, width: 105 }}>설치/사용장소</th>
                  <th style={{ ...TH_STYLE, width: 125 }}>안전인증·검사번호</th>
                  <th style={{ ...TH_STYLE, width: 130 }}>최근 검사일</th>
                  <th style={TH_STYLE}>비고</th>
                  {!disabled && (
                    <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>
                  )}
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
                      등록된 유해·위험기계기구가 없습니다. 위 버튼으로 설비를 추가하거나 &apos;보유 없음&apos;을 체크해 주세요.
                    </td>
                  </tr>
                ) : (
                  doc.rows.map((row) => (
                    <tr key={row.id}>
                      <td style={TD_STYLE}>
                        <input
                          style={CELL_INPUT_STYLE}
                          disabled={disabled}
                          value={row.name}
                          onChange={(e) =>
                            updateRow(row.id, { name: e.target.value })
                          }
                          placeholder="설비명"
                        />
                      </td>
                      <td style={TD_STYLE}>
                        <input
                          style={CELL_INPUT_STYLE}
                          disabled={disabled}
                          value={row.spec}
                          onChange={(e) =>
                            updateRow(row.id, { spec: e.target.value })
                          }
                          placeholder="예: 3.5톤"
                        />
                      </td>
                      <td style={TD_STYLE}>
                        <input
                          style={{ ...CELL_INPUT_STYLE, textAlign: "center" }}
                          disabled={disabled}
                          value={row.quantity}
                          onChange={(e) =>
                            updateRow(row.id, { quantity: e.target.value })
                          }
                          placeholder="1"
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
                          placeholder="예: 1공장 P5"
                        />
                      </td>
                      <td style={TD_STYLE}>
                        <input
                          style={CELL_INPUT_STYLE}
                          disabled={disabled}
                          value={row.safetyCertNo}
                          onChange={(e) =>
                            updateRow(row.id, { safetyCertNo: e.target.value })
                          }
                        />
                      </td>
                      <td style={TD_STYLE}>
                        <input
                          type="date"
                          style={CELL_INPUT_STYLE}
                          disabled={disabled}
                          value={row.inspectionDate}
                          onChange={(e) =>
                            updateRow(row.id, {
                              inspectionDate: e.target.value,
                            })
                          }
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
        </>
      )}
    </div>
  );
}

// ---- 15.1 개인보호구 지급대장 ----

function PpeForm151({
  doc,
  disabled,
  rosterActionSlot,
  onUpdate,
  onMarkComplete,
}: {
  doc: PpeDoc151;
  disabled: boolean;
  rosterActionSlot?: React.ReactNode;
  onUpdate: (next: PpeDoc151) => void;
  onMarkComplete: () => void;
}) {
  const [bulkDate, setBulkDate] = useState<string>(getTodayYmd());

  function addRow() {
    const newRow: PpeRow151 = {
      id: createEvalRowId("ppe"),
      workerName: "",
      role: "",
      itemName: "",
      spec: "",
      quantity: "1",
      issuedDate: bulkDate || "",
      note: "",
    };
    onUpdate({ rows: [...doc.rows, newRow] });
  }

  function cloneRow(row: PpeRow151) {
    const copied: PpeRow151 = {
      ...row,
      id: createEvalRowId("ppe"),
    };
    onUpdate({ rows: [...doc.rows, copied] });
  }

  function updateRow(id: string, patch: Partial<PpeRow151>) {
    onUpdate({
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function removeRow(id: string) {
    onUpdate({ rows: doc.rows.filter((r) => r.id !== id) });
  }

  function applyBulkDateToEmpty() {
    if (!bulkDate || doc.rows.length === 0) return;
    onUpdate({
      rows: doc.rows.map((r) =>
        r.issuedDate ? r : { ...r, issuedDate: bulkDate }
      ),
    });
  }

  return (
    <div>
      <FormHeaderBar
        title="15.1 개인보호구 지급대장"
        desc="인쇄 시 우측에 수기 수령 서명란(빈칸)이 자동으로 출력됩니다. 기준 명단(worker_roster) 자동 불러오기는 6단계에서 연결됩니다."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
      />

      {!disabled && (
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
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn secondary"
              onClick={addRow}
              style={{ padding: "5px 10px", fontSize: 12, fontWeight: 700 }}
            >
              + 지급 행 추가
            </button>
            {rosterActionSlot}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexWrap: "wrap",
              fontSize: 12,
            }}
          >
            <span className="muted">기본 지급일:</span>
            <input
              type="date"
              className="input"
              value={bulkDate}
              onChange={(e) => setBulkDate(e.target.value)}
              style={{ width: 138, padding: "4px 6px", fontSize: 12 }}
            />
            <button
              type="button"
              className="btn secondary"
              onClick={applyBulkDateToEmpty}
              disabled={doc.rows.length === 0}
              style={{ padding: "4px 9px", fontSize: 11.5 }}
            >
              빈 지급일 일괄 채우기
            </button>
          </div>
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            minWidth: 830,
          }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 92 }}>성명</th>
              <th style={{ ...TH_STYLE, width: 90 }}>직책 / 소속</th>
              <th style={{ ...TH_STYLE, width: 120 }}>지급 품목</th>
              <th style={{ ...TH_STYLE, width: 95 }}>규격 / 사이즈</th>
              <th style={{ ...TH_STYLE, width: 58 }}>수량</th>
              <th style={{ ...TH_STYLE, width: 128 }}>지급일</th>
              <th style={TH_STYLE}>비고</th>
              <th style={{ ...TH_STYLE, width: 72 }}>수령 서명</th>
              {!disabled && <th style={{ ...TH_STYLE, width: 88 }}>관리</th>}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={disabled ? 8 : 9}
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    padding: 16,
                    color: "#64748b",
                    fontSize: 12.5,
                  }}
                >
                  입력된 보호구 지급 내역이 없습니다. [+ 지급 행 추가]를 눌러 주세요.
                </td>
              </tr>
            ) : (
              doc.rows.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.workerName}
                      onChange={(e) =>
                        updateRow(row.id, { workerName: e.target.value })
                      }
                      placeholder="성명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.role}
                      onChange={(e) =>
                        updateRow(row.id, { role: e.target.value })
                      }
                      placeholder="작업자 등"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.itemName}
                      onChange={(e) =>
                        updateRow(row.id, { itemName: e.target.value })
                      }
                      placeholder="안전모/안전화"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.spec}
                      onChange={(e) =>
                        updateRow(row.id, { spec: e.target.value })
                      }
                      placeholder="예: 270mm"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={{ ...CELL_INPUT_STYLE, textAlign: "center" }}
                      disabled={disabled}
                      value={row.quantity}
                      onChange={(e) =>
                        updateRow(row.id, { quantity: e.target.value })
                      }
                      placeholder="1"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      type="date"
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.issuedDate}
                      onChange={(e) =>
                        updateRow(row.id, { issuedDate: e.target.value })
                      }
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
                  <td
                    style={{
                      ...TD_STYLE,
                      textAlign: "center",
                      fontSize: 11,
                      color: "#94a3b8",
                      background: "#f8fafc",
                    }}
                  >
                    (빈칸 출력)
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <div
                        style={{
                          display: "flex",
                          gap: 3,
                          justifyContent: "center",
                        }}
                      >
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() => cloneRow(row)}
                          style={{ padding: "3px 5px", fontSize: 10.5 }}
                          title="이 행을 맨 아래에 복제"
                        >
                          복제
                        </button>
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() => removeRow(row.id)}
                          style={{
                            padding: "3px 5px",
                            fontSize: 10.5,
                            color: "#dc2626",
                          }}
                        >
                          삭제
                        </button>
                      </div>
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

// ---- 17.2 재발방지대책 수립 여부 ----

function PreventionForm172({
  doc,
  disabled,
  onUpdate,
  onChangeStatus,
}: {
  doc: PreventionDoc172;
  disabled: boolean;
  onUpdate: (next: PreventionDoc172) => void;
  onChangeStatus: (nextStatus: EvalCheckStatus) => void;
}) {
  function setHasAccident(hasAcc: boolean) {
    onUpdate({ ...doc, hasAccident: hasAcc });
    onChangeStatus(hasAcc ? "미작성" : "해당없음");
  }

  return (
    <div>
      <FormHeaderBar
        title="17.2 재발방지대책 수립 여부"
        desc="기본은 해당없음입니다. 평가 기간 중 산업재해가 발생한 경우에만 대책서를 작성해 주세요."
        disabled={disabled}
        onMarkComplete={() =>
          onChangeStatus(doc.hasAccident ? "보유" : "해당없음")
        }
        completeLabel={
          doc.hasAccident ? "작성 완료(보유) 처리" : "해당없음 확정"
        }
      />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setHasAccident(false)}
          style={{
            padding: "7px 14px",
            borderRadius: 8,
            border: !doc.hasAccident
              ? "1.5px solid #475569"
              : "1px solid #cbd5e1",
            background: !doc.hasAccident ? "#e2e8f0" : "#ffffff",
            color: !doc.hasAccident ? "#0f172a" : "#475569",
            fontWeight: !doc.hasAccident ? 800 : 600,
            fontSize: 12.5,
            cursor: disabled ? "not-allowed" : "pointer",
          }}
        >
          재해 없음 (해당없음)
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setHasAccident(true)}
          style={{
            padding: "7px 14px",
            borderRadius: 8,
            border: doc.hasAccident
              ? "1.5px solid #dc2626"
              : "1px solid #cbd5e1",
            background: doc.hasAccident ? "#fee2e2" : "#ffffff",
            color: doc.hasAccident ? "#dc2626" : "#475569",
            fontWeight: doc.hasAccident ? 800 : 600,
            fontSize: 12.5,
            cursor: disabled ? "not-allowed" : "pointer",
          }}
        >
          재해 발생 (재발방지대책서 작성)
        </button>
      </div>

      {!doc.hasAccident ? (
        <div
          style={{
            padding: 14,
            borderRadius: 8,
            background: "#f1f5f9",
            color: "#334155",
            fontSize: 12.5,
          }}
        >
          ※ 현재 기간 중 산업재해가 없어 <b>해당없음</b>으로 처리됩니다.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="formgrid">
            <div className="field">
              <label style={{ fontSize: 12.5 }}>재해 발생일</label>
              <input
                type="date"
                className="input"
                disabled={disabled}
                value={doc.accidentDate}
                onChange={(e) =>
                  onUpdate({ ...doc, accidentDate: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label style={{ fontSize: 12.5 }}>발생 장소 / 라인</label>
              <input
                className="input"
                disabled={disabled}
                value={doc.location}
                onChange={(e) => onUpdate({ ...doc, location: e.target.value })}
                placeholder="예: 제1공장 P5 라인"
              />
            </div>
            <div className="field">
              <label style={{ fontSize: 12.5 }}>이행 책임자</label>
              <input
                className="input"
                disabled={disabled}
                value={doc.ownerName}
                onChange={(e) =>
                  onUpdate({ ...doc, ownerName: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label style={{ fontSize: 12.5 }}>조치 완료(예정)일</label>
              <input
                type="date"
                className="input"
                disabled={disabled}
                value={doc.dueDate}
                onChange={(e) => onUpdate({ ...doc, dueDate: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label style={{ fontSize: 12.5 }}>재해 개요 (육하원칙 요약)</label>
            <textarea
              disabled={disabled}
              value={doc.summary}
              onChange={(e) => onUpdate({ ...doc, summary: e.target.value })}
              style={{
                width: "100%",
                minHeight: 70,
                padding: "8px 10px",
                fontSize: 12.5,
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                boxSizing: "border-box",
              }}
            />
          </div>

          <div className="field">
            <label style={{ fontSize: 12.5 }}>원인 분석 (직접·근본 원인)</label>
            <textarea
              disabled={disabled}
              value={doc.rootCause}
              onChange={(e) => onUpdate({ ...doc, rootCause: e.target.value })}
              style={{
                width: "100%",
                minHeight: 70,
                padding: "8px 10px",
                fontSize: 12.5,
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                boxSizing: "border-box",
              }}
            />
          </div>

          <div className="formgrid">
            <div className="field">
              <label style={{ fontSize: 12.5 }}>단기(즉시) 조치 내용</label>
              <textarea
                disabled={disabled}
                value={doc.shortTermAction}
                onChange={(e) =>
                  onUpdate({ ...doc, shortTermAction: e.target.value })
                }
                style={{
                  width: "100%",
                  minHeight: 76,
                  padding: "8px 10px",
                  fontSize: 12.5,
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  boxSizing: "border-box",
                }}
              />
            </div>
            <div className="field">
              <label style={{ fontSize: 12.5 }}>장기(재발방지) 대책</label>
              <textarea
                disabled={disabled}
                value={doc.longTermAction}
                onChange={(e) =>
                  onUpdate({ ...doc, longTermAction: e.target.value })
                }
                style={{
                  width: "100%",
                  minHeight: 76,
                  padding: "8px 10px",
                  fontSize: 12.5,
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  boxSizing: "border-box",
                }}
              />
            </div>
          </div>

          <div className="field">
            <label style={{ fontSize: 12.5 }}>이행 결과 검증 / 비고</label>
            <input
              className="input"
              disabled={disabled}
              value={doc.verificationNote}
              onChange={(e) =>
                onUpdate({ ...doc, verificationNote: e.target.value })
              }
              placeholder="예: 개선 사진 첨부 및 전 작업자 재교육 완료"
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ---- 18.1 최근 3년간 산업재해 발생 여부 ----

function AccidentHistoryForm181({
  doc,
  evalYear,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: AccidentHistoryDoc181;
  evalYear: number;
  disabled: boolean;
  onUpdate: (next: AccidentHistoryDoc181) => void;
  onMarkComplete: () => void;
}) {
  const safeRows: AccidentYearRow181[] =
    doc.rows && doc.rows.length > 0
      ? doc.rows
      : createDefaultAccidentHistoryDoc(evalYear).rows;

  const totalCount = safeRows.reduce(
    (sum, r) => sum + (Number(r.count) || 0),
    0
  );

  function updateYearRow(
    idx: number,
    patch: Partial<AccidentYearRow181>
  ) {
    const nextRows = safeRows.map((r, i) => {
      if (i !== idx) return r;
      const merged = { ...r, ...patch };
      if (patch.count !== undefined) {
        if (patch.count === 0 && !merged.detail.trim()) {
          merged.detail = "해당없음";
        } else if (patch.count > 0 && merged.detail.trim() === "해당없음") {
          merged.detail = "";
        }
      }
      return merged;
    });
    onUpdate({ ...doc, rows: nextRows });
  }

  return (
    <div>
      <FormHeaderBar
        title="18.1 최근 3년간 산업재해 발생 여부"
        desc="최근 3개년 발생 건수(기본 0건)를 확인·입력한 뒤 [확인 완료(보유) 처리]를 눌러 주세요."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
        completeLabel="확인 완료(보유) 처리"
      />

      <div style={{ overflowX: "auto", marginBottom: 10 }}>
        <table
          style={{ width: "100%", borderCollapse: "collapse", minWidth: 500 }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 110 }}>연도</th>
              <th style={{ ...TH_STYLE, width: 120 }}>발생 건수 (건)</th>
              <th style={TH_STYLE}>재해 유형 / 상세 및 비고</th>
            </tr>
          </thead>
          <tbody>
            {safeRows.map((row, idx) => (
              <tr key={`acc_${row.year}_${idx}`}>
                <td
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    fontWeight: 800,
                    background: "#f8fafc",
                  }}
                >
                  {row.year}년
                </td>
                <td style={TD_STYLE}>
                  <input
                    type="number"
                    min={0}
                    disabled={disabled}
                    style={{
                      ...CELL_INPUT_STYLE,
                      textAlign: "center",
                      fontWeight: 800,
                      color: row.count > 0 ? "#dc2626" : "#15803d",
                    }}
                    value={row.count}
                    onChange={(e) => {
                      const nextCount = Math.max(
                        0,
                        Math.floor(Number(e.target.value) || 0)
                      );
                      updateYearRow(idx, { count: nextCount });
                    }}
                  />
                </td>
                <td style={TD_STYLE}>
                  <input
                    style={CELL_INPUT_STYLE}
                    disabled={disabled}
                    value={row.detail}
                    onChange={(e) =>
                      updateYearRow(idx, { detail: e.target.value })
                    }
                    placeholder={
                      row.count > 0
                        ? "예: 협착(휴업 7일) 등"
                        : "해당없음"
                    }
                  />
                </td>
              </tr>
            ))}
            <tr>
              <td
                style={{
                  ...TH_STYLE,
                  background: totalCount > 0 ? "#fef2f2" : "#f0fdf4",
                }}
              >
                3개년 합계
              </td>
              <td
                style={{
                  ...TH_STYLE,
                  background: totalCount > 0 ? "#fef2f2" : "#f0fdf4",
                  color: totalCount > 0 ? "#dc2626" : "#15803d",
                  fontSize: 13.5,
                }}
              >
                {totalCount}건
              </td>
              <td
                style={{
                  ...TD_STYLE,
                  padding: "6px 10px",
                  fontSize: 12,
                  fontWeight: 700,
                  color: totalCount > 0 ? "#dc2626" : "#15803d",
                  background: totalCount > 0 ? "#fef2f2" : "#f0fdf4",
                }}
              >
                {totalCount > 0
                  ? "※ 산업재해 발생 이력 있음 (16.1·17.1·17.2 함께 확인)"
                  : "최근 3년간 무재해"}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="field">
        <label style={{ fontSize: 12.5 }}>추가 비고 (선택)</label>
        <input
          className="input"
          disabled={disabled}
          value={doc.note}
          onChange={(e) => onUpdate({ ...doc, note: e.target.value })}
          placeholder="예: 산재요양승인 내역 확인 완료"
        />
      </div>
    </div>
  );
}

// ---- Part B 라우터 컴포넌트 ----

export default function EvalFormsPartB({
  code,
  evalYear,
  disabled,
  docPayloads,
  onChangePayload,
  onChangeStatus,
  rosterActionSlot,
}: EvalFormsPartBProps) {
  if (code === "11.1") {
    const doc = docPayloads["11.1"] || createDefaultEmergencyDoc();
    return (
      <EmergencyForm111
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("11.1", next)}
        onMarkComplete={() => onChangeStatus("11.1", "보유")}
      />
    );
  }

  if (code === "12.1") {
    const doc = docPayloads["12.1"] || createDefaultMachineDoc();
    return (
      <MachineForm121
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("12.1", next)}
        onChangeStatus={(nextStatus) => onChangeStatus("12.1", nextStatus)}
      />
    );
  }

  if (code === "15.1") {
    const doc = docPayloads["15.1"] || createDefaultPpeDoc();
    return (
      <PpeForm151
        doc={doc}
        disabled={disabled}
        rosterActionSlot={rosterActionSlot}
        onUpdate={(next) => onChangePayload("15.1", next)}
        onMarkComplete={() => onChangeStatus("15.1", "보유")}
      />
    );
  }

  if (code === "17.2") {
    const doc = docPayloads["17.2"] || createDefaultPreventionDoc();
    return (
      <PreventionForm172
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("17.2", next)}
        onChangeStatus={(nextStatus) => onChangeStatus("17.2", nextStatus)}
      />
    );
  }

  if (code === "18.1") {
    const doc =
      docPayloads["18.1"] || createDefaultAccidentHistoryDoc(evalYear);
    return (
      <AccidentHistoryForm181
        doc={doc}
        evalYear={evalYear}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("18.1", next)}
        onMarkComplete={() => onChangeStatus("18.1", "보유")}
      />
    );
  }

  return null;
}