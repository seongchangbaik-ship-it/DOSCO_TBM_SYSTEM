"use client";

import React, { useState } from "react";
import {
  ALL_MONTHS,
  EduPlanApprovalMode,
  EduPlanCategory,
  EduPlanLayout,
  EduPlanMonthSession,
  EduPlanV2Data,
  EduPlanV2Item,
  EduSyncSourceRow,
  cloneEduPlanV2,
  createDefaultEduPlanV2,
buildEduAttendeesText,
  calcEduCompletionRate,
  createEduPlanV2ItemId,
  getMonthSessions,
  isEduRateIncomplete,
  summarizeMonthDates,
  syncActualDatesFromRecords,
} from "@/lib/eduPlanV2";
import type { EduPlanDoc12 } from "@/lib/partnerEvalConfig";

interface EduPlanForm12Props {
  doc: EduPlanDoc12;
  evalYear: number;
  partner?: string;
  ceoName?: string;
  disabled: boolean;
  eduRows41?: EduSyncSourceRow[];
  emergencyRows112?: EduSyncSourceRow[];
  onUpdate: (next: EduPlanDoc12) => void;
  onMarkComplete: () => void;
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
  padding: "4px 5px",
  verticalAlign: "middle",
  background: "#ffffff",
};

const INPUT_STYLE: React.CSSProperties = {
  width: "100%",
  padding: "5px 6px",
  fontSize: 12,
  border: "1px solid #e2e8f0",
  borderRadius: 6,
  boxSizing: "border-box",
};

function getCategoryColors(cat: EduPlanCategory): {
  bg: string;
  color: string;
} {
  if (cat === "법정교육") return { bg: "#dbeafe", color: "#1d4ed8" };
  if (cat === "전문화교육") return { bg: "#ede9fe", color: "#6d28d9" };
  return { bg: "#f1f5f9", color: "#334155" };
}

export default function EduPlanForm12({
  doc,
  evalYear,
  partner = "",
  ceoName = "",
  disabled,
  eduRows41 = [],
  emergencyRows112 = [],
  onUpdate,
  onMarkComplete,
}: EduPlanForm12Props) {
  const v2: EduPlanV2Data =
    doc.planV2 && Array.isArray(doc.planV2.items)
      ? doc.planV2
      : createDefaultEduPlanV2(doc.planYear || evalYear, ceoName, partner);

  const [syncNotice, setSyncNotice] = useState<string>("");

  const hasSyncRecords = eduRows41.length > 0 || emergencyRows112.length > 0;
  const enabledItems = v2.items.filter((it) => it.enabled);

  function commitV2(nextV2: EduPlanV2Data) {
    onUpdate({
      ...doc,
      planYear: nextV2.planYear,
      planV2: nextV2,
    });
  }

  function updateItem(id: string, patch: Partial<EduPlanV2Item>) {
    const next = cloneEduPlanV2(v2);
    next.items = next.items.map((it) =>
      it.id === id ? { ...it, ...patch } : it
    );
    commitV2(next);
  }

  function toggleMonth(
    id: string,
    field: "plannedMonths" | "completedMonths",
    month: number
  ) {
    const next = cloneEduPlanV2(v2);
    next.items = next.items.map((it) => {
      if (it.id !== id) return it;
      const list = [...(it[field] || [])];
      const idx = list.indexOf(month);
      if (idx === -1) list.push(month);
      else list.splice(idx, 1);
      list.sort((a, b) => a - b);

      if (field === "completedMonths") {
        const mKey = String(month);
        if (idx === -1) {
          const prevSessions = it.monthSessions?.[mKey];
          const nextSessions =
            Array.isArray(prevSessions) && prevSessions.length > 0
              ? prevSessions
              : getMonthSessions(it, month);
          return {
            ...it,
            completedMonths: list,
            monthSessions: {
              ...(it.monthSessions || {}),
              [mKey]: nextSessions,
            },
          };
        }
        if (list.length === 0) {
          return { ...it, completedMonths: list, actualDate: "" };
        }
      }

      return { ...it, [field]: list };
    });
    commitV2(next);
  }

  function updateMonthSessions(
    id: string,
    month: number,
    updater: (sessions: EduPlanMonthSession[], item: EduPlanV2Item) => EduPlanMonthSession[]
  ) {
    const next = cloneEduPlanV2(v2);
    next.items = next.items.map((it) => {
      if (it.id !== id) return it;
      const mKey = String(month);
      const currentSessions = getMonthSessions(it, month);
      const nextSessions = updater(currentSessions, it);
      const nextCompleted = [...(it.completedMonths || [])];
      if (nextSessions.length > 0 && nextCompleted.indexOf(month) === -1) {
        nextCompleted.push(month);
        nextCompleted.sort((a, b) => a - b);
      }
      return {
        ...it,
        completedMonths: nextCompleted,
        monthSessions: {
          ...(it.monthSessions || {}),
          [mKey]: nextSessions,
        },
        monthActualDates: {
          ...(it.monthActualDates || {}),
          [mKey]: summarizeMonthDates(nextSessions),
        },
        monthContents: {
          ...(it.monthContents || {}),
          [mKey]: nextSessions[0]?.content || "",
        },
      };
    });
    commitV2(next);
  }

function handleSessionCountChange(
    itemId: string,
    month: number,
    sessionIdx: number,
    field: "totalCount" | "doneCount",
    rawValue: string
  ) {
    const digits = rawValue.replace(/[^\d]/g, "");
    updateMonthSessions(itemId, month, (prev) =>
      prev.map((row, idx2) => {
        if (idx2 !== sessionIdx) return row;
        const nextTotal =
          field === "totalCount" ? digits : (row.totalCount || "");
        const nextDone =
          field === "doneCount" ? digits : (row.doneCount || "");
        return {
          ...row,
          totalCount: nextTotal,
          doneCount: nextDone,
          attendees: buildEduAttendeesText(nextTotal, nextDone),
          rate: calcEduCompletionRate(nextTotal, nextDone),
        };
      })
    );
  }

  function addCustomItem() {
    const next = cloneEduPlanV2(v2);
    next.items.push({
      id: createEduPlanV2ItemId(),
      enabled: true,
      category: "기타교육",
      name: "",
      shortName: "",
      necessity: "",
      provider: "자체",
      layout: "summary",
      hoursNote: "",
      target: "전직원",
      location: "회의실",
      content: "",
      goalTarget: "전원(100%)",
      plannedMonths: [],
      onDemand: false,
      plannedNote: "",
      completedMonths: [],
      monthActualDates: {},
      monthContents: {},
      monthSessions: {},
      actualDate: "",
    });
    commitV2(next);
  }

  function removeItem(id: string) {
    if (!window.confirm("이 교육 항목을 계획표에서 삭제하시겠습니까?")) return;
    const next = cloneEduPlanV2(v2);
    next.items = next.items.filter((it) => it.id !== id);
    commitV2(next);
  }

  function handleResetDefault() {
    if (disabled) return;
    if (
      !window.confirm(
        "기본 6종 교육(정기·신규·관리감독자·화재예방·특별·MSDS, 모두 자체/기본값 적용) 및 작성팀·작성자·작성일자(1월 2일)를 기본값으로 초기화하시겠습니까?"
      )
    ) {
      return;
    }
    const fresh = createDefaultEduPlanV2(
      v2.planYear || evalYear,
      ceoName,
      partner || v2.department
    );
    fresh.approvalMode = v2.approvalMode;
    fresh.includeCoverOnPrint = v2.includeCoverOnPrint;
    commitV2(fresh);
    setSyncNotice(
      "기본 6종 교육 및 업체별 작성정보(1월 2일 기준)로 초기화했습니다. 하단 [이 항목 저장하기]를 눌러 주세요."
    );
  }

  function handleSyncActualDates() {
    if (disabled) return;
    const { next, syncedCount } = syncActualDatesFromRecords(
      v2,
      eduRows41,
      emergencyRows112
    );
    if (syncedCount === 0) {
      setSyncNotice("나-1 · 다-2에 일치하는 교육 실시일 기록이 없습니다.");
      return;
    }
    commitV2(next);
    setSyncNotice(
      `나-1 · 다-2 실시 기록 ${syncedCount}건의 날짜를 반영했습니다. 하단 [이 항목 저장하기]를 눌러 저장해 주세요.`
    );
  }

  return (
    <div>
      {/* 상단 제목 및 보조 버튼 */}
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
            가-2. 연간 안전보건교육계획 (교육 필요성 파악 + 연간 일정)
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            ① 해당 교육만 체크하고 ② 계획 월·실시완료 월을 눌러 주세요. 출력 시
            파악현황·연간 한눈표·세부 계획표(2~3장)로 자동 정리됩니다.
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {!disabled && hasSyncRecords && (
            <button
              type="button"
              className="btn secondary"
              onClick={handleSyncActualDates}
              style={{
                padding: "5px 10px",
                fontSize: 12,
                fontWeight: 700,
                color: "#0f766e",
                borderColor: "#99f6e4",
                background: "#f0fdfa",
              }}
            >
              🔄 나-1·다-2 실시일 가져오기
            </button>
          )}
          {!disabled && (
            <button
              type="button"
              className="btn secondary"
              onClick={handleResetDefault}
              style={{ padding: "5px 10px", fontSize: 12, fontWeight: 700 }}
            >
              📄 기본 6종 초기화
            </button>
          )}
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

      {syncNotice && (
        <div
          style={{
            background: "#f0fdfa",
            border: "1px solid #99f6e4",
            color: "#0f766e",
            borderRadius: 8,
            padding: "8px 12px",
            fontSize: 12.5,
            fontWeight: 700,
            marginBottom: 12,
          }}
        >
          {syncNotice}
        </div>
      )}

      {/* 기본 정보 */}
      <div
        style={{
          background: "#f8fafc",
          border: "1px solid #cbd5e1",
          borderRadius: 10,
          padding: 12,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 10,
          }}
        >
          <div className="field">
            <label style={{ fontSize: 12 }}>계획 연도</label>
            <input
              type="number"
              className="input"
              disabled={disabled}
              value={v2.planYear}
              onChange={(e) =>
                commitV2({
                  ...v2,
                  planYear: Number(e.target.value) || evalYear,
                })
              }
            />
          </div>
          <div className="field">
            <label style={{ fontSize: 12 }}>작성팀 / 부서</label>
            <input
              className="input"
              disabled={disabled}
              value={v2.department}
              onChange={(e) =>
                commitV2({ ...v2, department: e.target.value })
              }
              placeholder={partner || "업체명 입력"}
            />
          </div>
          <div className="field">
            <label style={{ fontSize: 12 }}>작성자</label>
            <input
              className="input"
              disabled={disabled}
              value={v2.authorName}
              onChange={(e) =>
                commitV2({ ...v2, authorName: e.target.value })
              }
              placeholder="성명 입력"
            />
          </div>
          <div className="field">
            <label style={{ fontSize: 12 }}>작성일자</label>
            <input
              type="date"
              className="input"
              disabled={disabled}
              value={v2.writtenDate}
              onChange={(e) =>
                commitV2({ ...v2, writtenDate: e.target.value })
              }
            />
          </div>
          <div className="field">
            <label style={{ fontSize: 12 }}>결재란 구성</label>
            <select
              className="input"
              disabled={disabled}
              value={v2.approvalMode}
              onChange={(e) =>
                commitV2({
                  ...v2,
                  approvalMode: e.target.value as EduPlanApprovalMode,
                })
              }
            >
              <option value="2">2칸 (작성 / 확인·대표)</option>
              <option value="4">4칸 (작성 / 검토 / 확인 / 결재)</option>
            </select>
          </div>
        </div>

        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            marginTop: 10,
            fontSize: 12.5,
            fontWeight: 700,
            color: "#334155",
            cursor: disabled ? "default" : "pointer",
          }}
        >
          <input
            type="checkbox"
            disabled={disabled}
            checked={Boolean(v2.includeCoverOnPrint)}
            onChange={(e) =>
              commitV2({ ...v2, includeCoverOnPrint: e.target.checked })
            }
          />
          가-2 단독 [미리보기 / 인쇄] 시 교육계획 전용 표지 페이지 포함
        </label>
      </div>

      {/* 1단계: 교육 필요성 파악현황 */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 6,
            flexWrap: "wrap",
            gap: 6,
          }}
        >
          <b style={{ fontSize: 13.5, color: "#0f172a" }}>
            1단계. 교육 필요성 파악현황 ({enabledItems.length} / {v2.items.length}개 선택)
          </b>
          {!disabled && (
            <button
              type="button"
              className="btn secondary"
              onClick={addCustomItem}
              style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700 }}
            >
              + 교육 항목 추가
            </button>
          )}
        </div>

        <datalist id="eval-edu-provider-list">
          <option value="자체" />
          <option value="외부교육" />
          <option value="대한산업안전협회" />
          <option value="한국산업안전협회" />
          <option value="안전보건공단" />
        </datalist>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{ width: "100%", borderCollapse: "collapse", minWidth: 780 }}
          >
            <thead>
              <tr>
                <th style={{ ...TH_STYLE, width: 46 }}>대상</th>
                <th style={{ ...TH_STYLE, width: 108 }}>구분</th>
                <th style={{ ...TH_STYLE, width: 190 }}>교육 과정명</th>
                <th style={TH_STYLE}>교육 필요성 파악</th>
                <th style={{ ...TH_STYLE, width: 140 }}>교육기관</th>
                <th style={{ ...TH_STYLE, width: 96 }}>출력 형식</th>
                {!disabled && <th style={{ ...TH_STYLE, width: 50 }}>삭제</th>}
              </tr>
            </thead>
            <tbody>
              {v2.items.map((it) => (
                <tr key={it.id} style={{ opacity: it.enabled ? 1 : 0.55 }}>
                  <td style={{ ...TD_STYLE, textAlign: "center" }}>
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={it.enabled}
                      onChange={(e) =>
                        updateItem(it.id, { enabled: e.target.checked })
                      }
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <select
                      style={INPUT_STYLE}
                      disabled={disabled}
                      value={it.category}
                      onChange={(e) =>
                        updateItem(it.id, {
                          category: e.target.value as EduPlanCategory,
                        })
                      }
                    >
                      <option value="법정교육">법정교육</option>
                      <option value="전문화교육">전문화교육</option>
                      <option value="기타교육">기타교육</option>
                    </select>
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={{ ...INPUT_STYLE, fontWeight: 700 }}
                      disabled={disabled}
                      value={it.name}
                      onChange={(e) =>
                        updateItem(it.id, {
                          name: e.target.value,
                          shortName: e.target.value,
                        })
                      }
                      placeholder="교육 과정명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={INPUT_STYLE}
                      disabled={disabled}
                      value={it.necessity}
                      onChange={(e) =>
                        updateItem(it.id, { necessity: e.target.value })
                      }
                      placeholder="실시 사유·법적 근거 등"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      list="eval-edu-provider-list"
                      style={INPUT_STYLE}
                      disabled={disabled}
                      value={it.provider}
                      onChange={(e) =>
                        updateItem(it.id, { provider: e.target.value })
                      }
                      placeholder="자체 / 외부기관"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <select
                      style={INPUT_STYLE}
                      disabled={disabled}
                      value={it.layout}
                      onChange={(e) =>
                        updateItem(it.id, {
                          layout: e.target.value as EduPlanLayout,
                        })
                      }
                    >
                      <option value="monthly">월별 2단표</option>
                      <option value="summary">단건 표</option>
                    </select>
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeItem(it.id)}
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

      {/* 2단계: 연간 세부 교육계획 & 연중 최신화 */}
      <div>
        <div style={{ marginBottom: 8 }}>
          <b style={{ fontSize: 13.5, color: "#0f172a" }}>
            2단계. 연간 세부 교육계획 및 실시 현황 ({enabledItems.length}건)
          </b>
          <span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>
            연초에는 [계획(예정) 월]을 누르고, 실제 교육 후에는 [실시 완료]
            월을 눌러 실시일(예: 15일)과 내용을 입력하세요. 같은 월에 여러 번
            실시한 경우 [+] 버튼을 눌러 칸을 추가하세요.
          </span>
        </div>

        {enabledItems.length === 0 ? (
          <div
            style={{
              padding: 18,
              borderRadius: 8,
              border: "1px dashed #cbd5e1",
              background: "#ffffff",
              textAlign: "center",
              fontSize: 12.5,
              color: "#64748b",
            }}
          >
            1단계에서 선택된 교육 항목이 없습니다.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {enabledItems.map((it, idx) => {
              const catColor = getCategoryColors(it.category);
              const completedList = [...(it.completedMonths || [])].sort(
                (a, b) => a - b
              );

              return (
                <div
                  key={`det_${it.id}`}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #cbd5e1",
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                      flexWrap: "wrap",
                      marginBottom: 9,
                    }}
                  >
                    <span
                      style={{
                        display: "inline-block",
                        padding: "2px 7px",
                        borderRadius: 6,
                        background: "#0f172a",
                        color: "#ffffff",
                        fontSize: 11.5,
                        fontWeight: 800,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <b style={{ fontSize: 14, color: "#0f172a" }}>
                      {it.name || "(과정명 미입력)"}
                    </b>
                    <span
                      style={{
                        padding: "2px 7px",
                        borderRadius: 999,
                        background: catColor.bg,
                        color: catColor.color,
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {it.category}
                    </span>
                    <span
                      style={{
                        padding: "2px 7px",
                        borderRadius: 999,
                        background:
                          it.layout === "monthly" ? "#fff7ed" : "#f0fdf4",
                        color:
                          it.layout === "monthly" ? "#c2410c" : "#15803d",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {it.layout === "monthly" ? "월별 2단표" : "단건 표"}
                    </span>
                  </div>

                  {/* 기본 세부 입력 */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(150px, 1fr))",
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <div className="field">
                      <label style={{ fontSize: 11.5 }}>교육대상</label>
                      <input
                        style={INPUT_STYLE}
                        disabled={disabled}
                        value={it.target}
                        onChange={(e) =>
                          updateItem(it.id, { target: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label style={{ fontSize: 11.5 }}>교육장소 / 방법</label>
                      <input
                        style={INPUT_STYLE}
                        disabled={disabled}
                        value={it.location}
                        onChange={(e) =>
                          updateItem(it.id, { location: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label style={{ fontSize: 11.5 }}>시간 기준 (선택)</label>
                      <input
                        style={INPUT_STYLE}
                        disabled={disabled}
                        value={it.hoursNote}
                        onChange={(e) =>
                          updateItem(it.id, { hoursNote: e.target.value })
                        }
                        placeholder="예: 8시간 이상"
                      />
                    </div>
                    <div className="field">
                      <label style={{ fontSize: 11.5 }}>목표치</label>
                      <input
                        style={INPUT_STYLE}
                        disabled={disabled}
                        value={it.goalTarget}
                        onChange={(e) =>
                          updateItem(it.id, { goalTarget: e.target.value })
                        }
                        placeholder="전원(100%)"
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "2fr 1fr",
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <div className="field">
                      <label style={{ fontSize: 11.5 }}>기본 교육내용</label>
                      <input
                        style={INPUT_STYLE}
                        disabled={disabled}
                        value={it.content}
                        onChange={(e) =>
                          updateItem(it.id, { content: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label style={{ fontSize: 11.5 }}>
                        예정 시기 표기 (선택)
                      </label>
                      <input
                        style={INPUT_STYLE}
                        disabled={disabled}
                        value={it.plannedNote}
                        onChange={(e) =>
                          updateItem(it.id, { plannedNote: e.target.value })
                        }
                        placeholder="예: 매월, 2월 중"
                      />
                    </div>
                  </div>

                  {/* 계획(예정) 월 버튼 */}
                  <div style={{ marginBottom: 8 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                        marginBottom: 5,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          color: "#1d4ed8",
                        }}
                      >
                        ○ 계획(예정) 월
                      </span>
                      {!disabled && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(it.id, {
                                plannedMonths: [...ALL_MONTHS],
                              })
                            }
                            style={{
                              padding: "1px 7px",
                              borderRadius: 6,
                              border: "1px solid #cbd5e1",
                              background: "#f8fafc",
                              fontSize: 11,
                              cursor: "pointer",
                            }}
                          >
                            매월
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(it.id, { plannedMonths: [3, 9] })
                            }
                            style={{
                              padding: "1px 7px",
                              borderRadius: 6,
                              border: "1px solid #cbd5e1",
                              background: "#f8fafc",
                              fontSize: 11,
                              cursor: "pointer",
                            }}
                          >
                            상·하반기(3·9월)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(it.id, { plannedMonths: [] })
                            }
                            style={{
                              padding: "1px 7px",
                              borderRadius: 6,
                              border: "1px solid #cbd5e1",
                              background: "#f8fafc",
                              fontSize: 11,
                              cursor: "pointer",
                            }}
                          >
                            해제
                          </button>
                        </>
                      )}
                      <label
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          fontSize: 11.5,
                          marginLeft: 6,
                          color: "#334155",
                        }}
                      >
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={it.onDemand}
                          onChange={(e) =>
                            updateItem(it.id, { onDemand: e.target.checked })
                          }
                        />
                        발생 시(수시)
                      </label>
                    </div>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {ALL_MONTHS.map((m) => {
                        const active = it.plannedMonths.indexOf(m) !== -1;
                        return (
                          <button
                            key={`p_${it.id}_${m}`}
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              toggleMonth(it.id, "plannedMonths", m)
                            }
                            style={{
                              minWidth: 38,
                              padding: "4px 5px",
                              borderRadius: 6,
                              border: active
                                ? "1.5px solid #2563eb"
                                : "1px solid #cbd5e1",
                              background: active ? "#dbeafe" : "#ffffff",
                              color: active ? "#1d4ed8" : "#64748b",
                              fontSize: 11.5,
                              fontWeight: active ? 800 : 600,
                              cursor: disabled ? "default" : "pointer",
                            }}
                          >
                            {m}월
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 실시 완료(최신화) — 전 항목 통일 */}
                  <div>
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 800,
                        color: "#15803d",
                        marginBottom: 5,
                      }}
                    >
                      ● 실시 완료 (교육 후 눌러서 최신화)
                    </div>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {ALL_MONTHS.map((m) => {
                        const done = it.completedMonths.indexOf(m) !== -1;
                        return (
                          <button
                            key={`c_${it.id}_${m}`}
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              toggleMonth(it.id, "completedMonths", m)
                            }
                            style={{
                              minWidth: 38,
                              padding: "4px 5px",
                              borderRadius: 6,
                              border: done
                                ? "1.5px solid #16a34a"
                                : "1px solid #cbd5e1",
                              background: done ? "#dcfce7" : "#f8fafc",
                              color: done ? "#15803d" : "#64748b",
                              fontSize: 11.5,
                              fontWeight: done ? 800 : 600,
                              cursor: disabled ? "default" : "pointer",
                            }}
                          >
                            {done ? `●${m}` : `${m}월`}
                          </button>
                        );
                      })}
                    </div>

                    {completedList.length === 0 ? (
                      <div style={{ marginTop: 6 }}>
                        <div className="muted" style={{ fontSize: 11.5 }}>
                          위 실시 완료 월을 클릭하면 해당 월의 실시일(예: 15일)
                          · 세부 내용 입력칸이 자동으로 나타납니다.
                        </div>
                        {(it.actualDate || "").trim() && (
                          <div
                            style={{
                              marginTop: 6,
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              flexWrap: "wrap",
                              padding: "6px 8px",
                              borderRadius: 6,
                              border: "1px solid #e2e8f0",
                              background: "#f8fafc",
                              fontSize: 11.5,
                            }}
                          >
                            <span style={{ fontWeight: 700, color: "#475569" }}>
                              기존 실시일 메모:
                            </span>
                            <span style={{ color: "#0f172a" }}>
                              {it.actualDate}
                            </span>
                            {!disabled && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateItem(it.id, { actualDate: "" })
                                }
                                style={{
                                  padding: "1px 6px",
                                  borderRadius: 5,
                                  border: "1px solid #fecaca",
                                  background: "#ffffff",
                                  color: "#dc2626",
                                  fontSize: 11,
                                  cursor: "pointer",
                                }}
                              >
                                지우기
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
<div
                        style={{
                          marginTop: 8,
                          padding: "8px 10px",
                          borderRadius: 8,
                          border: "1px solid #bbf7d0",
                          background: "#f0fdf4",
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                        }}
                      >
<div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 11,
                            fontWeight: 800,
                            color: "#166534",
                            padding: "0 2px",
                            flexWrap: "wrap",
                          }}
                        >
                          <span style={{ width: 44, flex: "0 0 44px", textAlign: "center" }}>
                            월
                          </span>
                          <span style={{ width: 96, flex: "0 0 96px" }}>
                            실시일
                          </span>
                          <span style={{ flex: "1.7 1 160px" }}>
                            세부 교육내용
                          </span>
                          <span style={{ width: 72, flex: "0 0 72px", textAlign: "center" }}>
                            전체인원
                          </span>
                          <span style={{ width: 72, flex: "0 0 72px", textAlign: "center" }}>
                            실시인원
                          </span>
                          <span style={{ width: 68, flex: "0 0 68px", textAlign: "center" }}>
                            완료율
                          </span>
                          <span style={{ flex: "1.3 1 150px" }}>
                            비고 (100% 미만 시 사유)
                          </span>
                          {!disabled && (
                            <span style={{ width: 56, flex: "0 0 56px" }} />
                          )}
                        </div>

                        {completedList.map((m) => {
                          const sessions = getMonthSessions(it, m);
                          return sessions.map((session, sIdx) => {
                            const needReason = isEduRateIncomplete(
                              session.rate
                            );
                            const totalNum = Number(session.totalCount || "");
                            const doneNum = Number(session.doneCount || "");
                            const isOverCount =
                              Boolean(session.totalCount) &&
                              Boolean(session.doneCount) &&
                              totalNum > 0 &&
                              doneNum > totalNum;

                            return (
                              <div
                                key={`ms_${it.id}_${m}_${sIdx}`}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                  flexWrap: "wrap",
                                }}
                              >
                                <span
                                  style={{
                                    display: "inline-block",
                                    width: 44,
                                    flex: "0 0 44px",
                                    boxSizing: "border-box",
                                    textAlign: "center",
                                    padding: "3px 4px",
                                    borderRadius: 6,
                                    background:
                                      sIdx === 0 ? "#dcfce7" : "#ecfdf5",
                                    color: "#15803d",
                                    fontSize: 11.5,
                                    fontWeight: 800,
                                  }}
                                >
                                  {sIdx === 0 ? `${m}월` : `↳${m}월`}
                                </span>
                                <input
                                  style={{
                                    ...INPUT_STYLE,
                                    width: 96,
                                    flex: "0 0 96px",
                                    background: "#ffffff",
                                  }}
                                  disabled={disabled}
                                  value={session.day}
                                  onChange={(e) =>
                                    updateMonthSessions(it.id, m, (prev) =>
                                      prev.map((row, idx2) =>
                                        idx2 === sIdx
                                          ? { ...row, day: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder="예: 15일, 1주차"
                                />
                                <input
                                  style={{
                                    ...INPUT_STYLE,
                                    flex: "1.7 1 160px",
                                    background: "#ffffff",
                                  }}
                                  disabled={disabled}
                                  value={session.content}
                                  onChange={(e) =>
                                    updateMonthSessions(it.id, m, (prev) =>
                                      prev.map((row, idx2) =>
                                        idx2 === sIdx
                                          ? { ...row, content: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder={
                                    it.content || "세부 교육내용 입력"
                                  }
                                />
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  style={{
                                    ...INPUT_STYLE,
                                    width: 72,
                                    flex: "0 0 72px",
                                    background: "#ffffff",
                                    textAlign: "center",
                                    fontWeight: 700,
                                  }}
                                  disabled={disabled}
                                  value={session.totalCount || ""}
                                  onChange={(e) =>
                                    handleSessionCountChange(
                                      it.id,
                                      m,
                                      sIdx,
                                      "totalCount",
                                      e.target.value
                                    )
                                  }
                                  placeholder="전체(명)"
                                />
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  style={{
                                    ...INPUT_STYLE,
                                    width: 72,
                                    flex: "0 0 72px",
                                    background: isOverCount
                                      ? "#fef2f2"
                                      : "#ffffff",
                                    borderColor: isOverCount
                                      ? "#ef4444"
                                      : "#e2e8f0",
                                    textAlign: "center",
                                    fontWeight: 700,
                                  }}
                                  disabled={disabled}
                                  value={session.doneCount || ""}
                                  onChange={(e) =>
                                    handleSessionCountChange(
                                      it.id,
                                      m,
                                      sIdx,
                                      "doneCount",
                                      e.target.value
                                    )
                                  }
                                  placeholder="실시(명)"
                                />
                                <input
                                  readOnly
                                  tabIndex={-1}
                                  style={{
                                    ...INPUT_STYLE,
                                    width: 68,
                                    flex: "0 0 68px",
                                    background: isOverCount
                                      ? "#fef2f2"
                                      : needReason
                                      ? "#fffbeb"
                                      : (session.rate || "")
                                      ? "#dcfce7"
                                      : "#f8fafc",
                                    borderColor: isOverCount
                                      ? "#ef4444"
                                      : needReason
                                      ? "#f59e0b"
                                      : (session.rate || "")
                                      ? "#86efac"
                                      : "#e2e8f0",
                                    color: isOverCount
                                      ? "#dc2626"
                                      : needReason
                                      ? "#b45309"
                                      : (session.rate || "")
                                      ? "#15803d"
                                      : "#94a3b8",
                                    fontWeight: 800,
                                    textAlign: "center",
                                    cursor: "default",
                                  }}
                                  value={session.rate || "-"}
                                  title="전체인원·실시인원 입력 시 자동 계산됩니다"
                                />
                                <input
                                  style={{
                                    ...INPUT_STYLE,
                                    flex: "1.3 1 150px",
                                    background:
                                      needReason && !(session.note || "").trim()
                                        ? "#fffbeb"
                                        : "#ffffff",
                                    borderColor:
                                      needReason && !(session.note || "").trim()
                                        ? "#f59e0b"
                                        : "#e2e8f0",
                                  }}
                                  disabled={disabled}
                                  value={session.note || ""}
                                  onChange={(e) =>
                                    updateMonthSessions(it.id, m, (prev) =>
                                      prev.map((row, idx2) =>
                                        idx2 === sIdx
                                          ? { ...row, note: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder={
                                    needReason
                                      ? "미이수 사유 입력 (예: 산재·휴가 등)"
                                      : "비고 (미이수 사유 등)"
                                  }
                                />
                                {!disabled && (
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 4,
                                      width: 56,
                                      flex: "0 0 56px",
                                    }}
                                  >
                                    <button
                                      type="button"
                                      title={`${m}월 실시 일정 추가`}
                                      onClick={() =>
                                        updateMonthSessions(
                                          it.id,
                                          m,
                                          (prev, targetItem) => [
                                            ...prev,
                                            {
                                              day: "",
                                              content:
                                                session.content ||
                                                targetItem.content ||
                                                "",
                                              totalCount:
                                                session.totalCount || "",
                                              doneCount: "",
                                              attendees: "",
                                              rate: "",
                                              note: "",
                                            },
                                          ]
                                        )
                                      }
                                      style={{
                                        width: 26,
                                        height: 26,
                                        padding: 0,
                                        borderRadius: 6,
                                        border: "1px solid #86efac",
                                        background: "#ffffff",
                                        color: "#15803d",
                                        fontSize: 15,
                                        fontWeight: 900,
                                        lineHeight: 1,
                                        cursor: "pointer",
                                        flexShrink: 0,
                                      }}
                                    >
                                      +
                                    </button>
                                    {sessions.length > 1 && (
                                      <button
                                        type="button"
                                        title="이 줄 삭제"
                                        onClick={() =>
                                          updateMonthSessions(
                                            it.id,
                                            m,
                                            (prev) =>
                                              prev.filter(
                                                (_, idx2) => idx2 !== sIdx
                                              )
                                          )
                                        }
                                        style={{
                                          width: 26,
                                          height: 26,
                                          padding: 0,
                                          borderRadius: 6,
                                          border: "1px solid #fecaca",
                                          background: "#ffffff",
                                          color: "#dc2626",
                                          fontSize: 13,
                                          fontWeight: 800,
                                          lineHeight: 1,
                                          cursor: "pointer",
                                          flexShrink: 0,
                                        }}
                                      >
                                        ×
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          });
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}