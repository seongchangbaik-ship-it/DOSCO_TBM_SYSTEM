"use client";

import React from "react";
import {
  ALL_MONTHS,
  EduPlanApprovalMode,
  EduPlanMonthSession,
  EduPlanV2Item,
  formatEduAttendeesLabel,
  formatEduDayLabel,
  formatEduDayShort,
  formatEduRateLabel,
  formatPlannedMonthsLabel,
  getDefaultEduAuthor,
  getMonthSessions,
  isEduRateIncomplete,
} from "@/lib/eduPlanV2";
import type { EduPlanDoc12 } from "@/lib/partnerEvalConfig";

interface EduPlanPrintSheetsProps {
  doc: EduPlanDoc12;
  companyName: string;
  ceoName: string;
  evalYear: number;
  hasPriorPage: boolean;
  isSinglePreview: boolean;
  sheetBaseStyle: React.CSSProperties;
}

const TBL: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 9.8,
  lineHeight: 1.32,
};

const TH: React.CSSProperties = {
  border: "1px solid #0f172a",
  background: "#f1f5f9",
  padding: "4px 4px",
  fontWeight: 800,
  textAlign: "center",
  color: "#0f172a",
  wordBreak: "keep-all",
};

const TD: React.CSSProperties = {
  border: "1px solid #0f172a",
  padding: "4px 5px",
  verticalAlign: "middle",
  color: "#0f172a",
  wordBreak: "keep-all",
};

function chunkList<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function ApprovalGrid({ mode }: { mode: EduPlanApprovalMode }) {
  const labels =
    mode === "4"
      ? ["작성", "검토", "확인", "결재"]
      : ["작성", "확인(대표)"];
  const colWidth = mode === "4" ? 50 : 66;
  const totalWidth = 22 + colWidth * labels.length;

  return (
    <div
      style={{
        width: totalWidth,
        flexShrink: 0,
        display: "grid",
        gridTemplateColumns: `22px repeat(${labels.length}, ${colWidth}px)`,
        border: "1px solid #0f172a",
        background: "#ffffff",
        fontSize: 9.5,
        textAlign: "center",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          gridRow: "1 / span 2",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#f1f5f9",
          fontWeight: 800,
          borderRight: "1px solid #0f172a",
          lineHeight: 1.5,
        }}
      >
        <span>결</span>
        <span>재</span>
      </div>
      {labels.map((lb, idx) => (
        <div
          key={`ap_h_${lb}`}
          style={{
            background: "#f1f5f9",
            fontWeight: 800,
            padding: "3px 2px",
            borderBottom: "1px solid #0f172a",
            borderRight:
              idx < labels.length - 1 ? "1px solid #0f172a" : "none",
          }}
        >
          {lb}
        </div>
      ))}
      {labels.map((lb, idx) => (
        <div
          key={`ap_b_${lb}`}
          style={{
            height: 36,
            borderRight:
              idx < labels.length - 1 ? "1px solid #0f172a" : "none",
          }}
        />
      ))}
    </div>
  );
}

function SheetTopBar({
  title,
  companyName,
  department,
  authorName,
  writtenDate,
  approvalMode,
  showApproval,
}: {
  title: string;
  companyName: string;
  department: string;
  authorName: string;
  writtenDate: string;
  approvalMode: EduPlanApprovalMode;
  showApproval: boolean;
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          borderBottom: "2px solid #0f172a",
          paddingBottom: 7,
          marginBottom: 6,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2
            style={{
              margin: 0,
              fontSize: 18,
              fontWeight: 900,
              color: "#0f172a",
              letterSpacing: "0.3px",
            }}
          >
            {title}
          </h2>
          <div
            style={{
              fontSize: 10.5,
              color: "#334155",
              marginTop: 4,
              fontWeight: 600,
            }}
          >
            업체명: <b>{companyName}</b>
            {department ? ` · 작성부서: ${department}` : ""}
            {authorName ? ` · 작성자: ${authorName}` : ""}
            {writtenDate ? ` · 작성일: ${writtenDate}` : ""}
          </div>
        </div>
        {showApproval && <ApprovalGrid mode={approvalMode} />}
      </div>
    </div>
  );
}

function formatYearMonthDot(ymd: string, fallbackYear: number): string {
  const parts = (ymd || "").split("-");
  if (parts.length >= 2 && Number(parts[0]) && Number(parts[1])) {
    return `${parts[0]}. ${Number(parts[1])}.`;
  }
  return `${fallbackYear}. 1.`;
}

function renderSummaryActualLines(item: EduPlanV2Item): React.ReactNode {
  const done = [...(item.completedMonths || [])].sort((a, b) => a - b);
  if (done.length > 0) {
    const labels: string[] = [];
    for (let i = 0; i < done.length; i++) {
      const m = done[i];
      const sessions = getMonthSessions(item, m);
      for (let j = 0; j < sessions.length; j++) {
        labels.push(formatEduDayLabel(m, sessions[j].day));
      }
    }
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {labels.map((lb, idx) => (
          <div key={`sa_${idx}`}>{lb}</div>
        ))}
      </div>
    );
  }
  return (item.actualDate || "").trim();
}

function formatSessionMetricText(s: EduPlanMonthSession): string {
  const att = formatEduAttendeesLabel(s.attendees);
  const rt = formatEduRateLabel(s.rate);
  if (att && rt) return `${att}(${rt})`;
  if (att) return att;
  if (rt) return rt;
  return "-";
}

function renderSummaryContent(item: EduPlanV2Item): React.ReactNode {
  const done = [...(item.completedMonths || [])].sort((a, b) => a - b);
  const defaultTxt = (item.content || "").trim();
  const customLines: string[] = [];
  let hasDifferentContent = false;

  for (let i = 0; i < done.length; i++) {
    const m = done[i];
    const sessions = getMonthSessions(item, m);
    for (let j = 0; j < sessions.length; j++) {
      const txt = (sessions[j].content || "").trim();
      if (!txt) continue;
      if (txt !== defaultTxt) {
        hasDifferentContent = true;
      }
      const dateLabel = sessions[j].day.trim()
        ? formatEduDayLabel(m, sessions[j].day)
        : `${m}월`;
      customLines.push(`${dateLabel}: ${txt}`);
    }
  }

  if (hasDifferentContent && customLines.length > 0) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {customLines.map((line, idx) => (
          <div key={`sc_${idx}`}>{line}</div>
        ))}
      </div>
    );
  }

  return defaultTxt || "-";
}

function renderSummaryMetrics(item: EduPlanV2Item): React.ReactNode {
  const done = [...(item.completedMonths || [])].sort((a, b) => a - b);
  if (done.length === 0) return "";

  const entries: { text: string; incomplete: boolean }[] = [];
  for (let i = 0; i < done.length; i++) {
    const m = done[i];
    const sessions = getMonthSessions(item, m);
    for (let j = 0; j < sessions.length; j++) {
      const s = sessions[j];
      entries.push({
        text: formatSessionMetricText(s),
        incomplete: isEduRateIncomplete(s.rate),
      });
    }
  }

  if (entries.every((e) => e.text === "-")) return "-";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {entries.map((entry, idx) => (
        <div
          key={`sm_${idx}`}
          style={{
            color: entry.incomplete ? "#b45309" : "#15803d",
            fontWeight: 800,
          }}
        >
          {entry.text}
        </div>
      ))}
    </div>
  );
}

function renderSummaryNotes(item: EduPlanV2Item): React.ReactNode {
  const done = [...(item.completedMonths || [])].sort((a, b) => a - b);
  if (done.length === 0) return "";

  const allSessions: { label: string; note: string; incomplete: boolean }[] =
    [];
  for (let i = 0; i < done.length; i++) {
    const m = done[i];
    const sessions = getMonthSessions(item, m);
    for (let j = 0; j < sessions.length; j++) {
      const s = sessions[j];
      const note = (s.note || "").trim();
      const label = s.day.trim() ? formatEduDayLabel(m, s.day) : `${m}월`;
      allSessions.push({
        label,
        note,
        incomplete: isEduRateIncomplete(s.rate),
      });
    }
  }

  const withNotes = allSessions.filter((x) => Boolean(x.note));
  if (withNotes.length === 0) return "";

  const showPrefix = allSessions.length > 1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {withNotes.map((entry, idx) => (
        <div
          key={`sn_${idx}`}
          style={{
            color: entry.incomplete ? "#b45309" : "#334155",
            fontWeight: entry.incomplete ? 700 : 500,
          }}
        >
          {showPrefix ? `${entry.label}: ${entry.note}` : entry.note}
        </div>
      ))}
    </div>
  );
}

export default function EduPlanPrintSheets({
  doc,
  companyName,
  evalYear,
  hasPriorPage,
  isSinglePreview,
  sheetBaseStyle,
}: EduPlanPrintSheetsProps) {
  const v2 = doc.planV2;

  // 기존 v1 저장본만 있고 아직 v2로 저장되지 않은 경우의 호환 출력
  if (!v2 || !Array.isArray(v2.items)) {
    const legacyRows = doc.rows || [];
    const blankCount = legacyRows.length === 0 ? 5 : 0;
    return (
      <section
        className={`print-sheet${hasPriorPage ? " page-break-before" : ""}`}
        style={sheetBaseStyle}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            borderBottom: "2px solid #0f172a",
            paddingBottom: 7,
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>
            {doc.planYear || evalYear}년 안전보건 교육 계획표
          </h2>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#334155" }}>
            {companyName}
          </div>
        </div>
        <table style={{ ...TBL, fontSize: 10.5 }}>
          <thead>
            <tr>
              <th style={{ ...TH, width: "16%" }}>교육 구분</th>
              <th style={{ ...TH, width: "11%" }}>대상</th>
              <th style={{ ...TH, width: "26%" }}>주요 교육 내용</th>
              <th style={{ ...TH, width: "11%" }}>방법</th>
              <th style={{ ...TH, width: "12%" }}>시기 / 일정</th>
              <th style={{ ...TH, width: "8%" }}>시간</th>
              <th style={{ ...TH, width: "8%" }}>강사</th>
              <th style={{ ...TH, width: "8%" }}>비고</th>
            </tr>
          </thead>
          <tbody>
            {legacyRows.map((row) => (
              <tr key={`lg_edu_${row.id}`}>
                <td style={{ ...TD, fontWeight: 700, textAlign: "center" }}>
                  {row.eduType}
                </td>
                <td style={{ ...TD, textAlign: "center" }}>{row.target}</td>
                <td style={TD}>{row.content}</td>
                <td style={{ ...TD, textAlign: "center" }}>{row.method}</td>
                <td style={{ ...TD, textAlign: "center" }}>{row.schedule}</td>
                <td style={{ ...TD, textAlign: "center" }}>{row.hours}</td>
                <td style={{ ...TD, textAlign: "center" }}>{row.instructor}</td>
                <td style={{ ...TD, textAlign: "center" }}>{row.note}</td>
              </tr>
            ))}
            {Array.from({ length: blankCount }).map((_, idx) => (
              <tr key={`lg_edu_b_${idx}`}>
                {Array.from({ length: 8 }).map((__, cIdx) => (
                  <td key={cIdx} style={{ ...TD, height: 30 }} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  const enabledItems = v2.items.filter((it) => it.enabled);
  const monthlyItems = enabledItems.filter((it) => it.layout === "monthly");
  const summaryItems = enabledItems.filter((it) => it.layout !== "monthly");
  const monthlyChunks = chunkList(monthlyItems, 3);
  const summaryChunks = chunkList(summaryItems, 8);
  const year = v2.planYear || evalYear;
  const deptDisplay = v2.department || companyName;
  const authorDisplay = v2.authorName || getDefaultEduAuthor(companyName);
  const writtenDateDisplay = v2.writtenDate || `${year}-01-02`;
  const showCover = Boolean(isSinglePreview && v2.includeCoverOnPrint);

  let priorRendered = hasPriorPage;
  function sheetClass(extra = ""): string {
    const cls = ["print-sheet"];
    if (extra) cls.push(extra);
    if (priorRendered) cls.push("page-break-before");
    priorRendered = true;
    return cls.join(" ");
  }

  return (
    <>
      {/* (선택) 단독 미리보기·출력용 표지 */}
      {showCover && (
        <section
          className={sheetClass("eval-cover-sheet")}
          style={{
            ...sheetBaseStyle,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              borderBottom: "2px solid #0f172a",
              paddingBottom: 10,
            }}
          >
            <ApprovalGrid mode={v2.approvalMode} />
          </div>

          <div style={{ textAlign: "center", padding: "30px 10px" }}>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: "#334155",
                marginBottom: 12,
              }}
            >
              교육 필요성 파악현황 /
            </div>
            <h1
              style={{
                margin: 0,
                fontSize: 32,
                fontWeight: 900,
                color: "#0f172a",
                letterSpacing: "1px",
              }}
            >
              {year}년도 연간 안전보건교육계획
            </h1>
            <div
              style={{
                fontSize: 19,
                fontWeight: 700,
                color: "#475569",
                marginTop: 22,
              }}
            >
              {formatYearMonthDot(writtenDateDisplay, year)}
            </div>
          </div>

          <div
            style={{
              textAlign: "center",
              borderTop: "2px solid #0f172a",
              paddingTop: 18,
            }}
          >
            <div style={{ fontSize: 22, fontWeight: 900, color: "#0f172a" }}>
              {companyName}
            </div>
            {(deptDisplay || authorDisplay) && (
              <div style={{ fontSize: 12.5, color: "#475569", marginTop: 6 }}>
                {deptDisplay}
                {authorDisplay ? ` · 작성자 ${authorDisplay}` : ""}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 1장: 교육 필요성 파악현황 + 1~12월 연간 일정 한눈표 */}
      <section className={sheetClass()} style={sheetBaseStyle}>
        <SheetTopBar
          title={`${year}년도 교육 필요성 파악현황 및 연간 일정`}
          companyName={companyName}
          department={deptDisplay}
          authorName={authorDisplay}
          writtenDate={writtenDateDisplay}
          approvalMode={v2.approvalMode}
          showApproval={true}
        />

        <div
          style={{
            fontSize: 11.5,
            fontWeight: 800,
            marginBottom: 5,
            color: "#0f172a",
          }}
        >
          ■ 1. 교육 필요성 파악현황
        </div>
        <table style={{ ...TBL, marginBottom: 14 }}>
          <thead>
            <tr>
              <th style={{ ...TH, width: "5%" }}>NO</th>
              <th style={{ ...TH, width: "8%" }}>
                법정
                <br />
                교육
              </th>
              <th style={{ ...TH, width: "8%" }}>
                전문화
                <br />
                교육
              </th>
              <th style={{ ...TH, width: "8%" }}>
                기타
                <br />
                교육
              </th>
              <th style={{ ...TH, width: "24%" }}>교육내용</th>
              <th style={{ ...TH, width: "31%" }}>교육필요성 파악</th>
              <th style={{ ...TH, width: "16%" }}>교육기관</th>
            </tr>
          </thead>
          <tbody>
            {enabledItems.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  style={{ ...TD, textAlign: "center", padding: 18 }}
                >
                  선택된 교육 항목이 없습니다.
                </td>
              </tr>
            ) : (
              enabledItems.map((it, idx) => (
                <tr key={`pr_need_${it.id}`}>
                  <td style={{ ...TD, textAlign: "center", fontWeight: 700 }}>
                    {idx + 1}
                  </td>
                  <td
                    style={{
                      ...TD,
                      textAlign: "center",
                      fontWeight: 900,
                      color: "#1d4ed8",
                      fontSize: 12,
                    }}
                  >
                    {it.category === "법정교육" ? "○" : ""}
                  </td>
                  <td
                    style={{
                      ...TD,
                      textAlign: "center",
                      fontWeight: 900,
                      color: "#6d28d9",
                      fontSize: 12,
                    }}
                  >
                    {it.category === "전문화교육" ? "○" : ""}
                  </td>
                  <td
                    style={{
                      ...TD,
                      textAlign: "center",
                      fontWeight: 900,
                      color: "#334155",
                      fontSize: 12,
                    }}
                  >
                    {it.category === "기타교육" ? "○" : ""}
                  </td>
                  <td style={{ ...TD, fontWeight: 700 }}>{it.name}</td>
                  <td style={TD}>{it.necessity}</td>
                  <td style={{ ...TD, textAlign: "center" }}>{it.provider}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 5,
            flexWrap: "wrap",
            gap: 6,
          }}
        >
          <span style={{ fontSize: 11.5, fontWeight: 800, color: "#0f172a" }}>
            ■ 2. 연간 월별 교육 일정 요약표 ({year}년)
          </span>
          <span style={{ fontSize: 9.5, color: "#334155" }}>
            <b style={{ color: "#1d4ed8" }}>○</b> 계획(예정) &nbsp;·&nbsp;{" "}
            <b style={{ color: "#15803d" }}>●</b> 실시완료 &nbsp;·&nbsp; 수시:
            발생 시 실시
          </span>
        </div>

        <table style={TBL}>
          <thead>
            <tr>
              <th
                style={{
                  ...TH,
                  width: "24%",
                  textAlign: "left",
                  paddingLeft: 6,
                }}
              >
                교육 과정명
              </th>
              {ALL_MONTHS.map((m) => (
                <th key={`mh_${m}`} style={{ ...TH, width: "5.2%" }}>
                  {m}
                </th>
              ))}
              <th style={{ ...TH, width: "13.6%" }}>시기/비고</th>
            </tr>
          </thead>
          <tbody>
            {enabledItems.length === 0 ? (
              <tr>
                <td
                  colSpan={14}
                  style={{ ...TD, textAlign: "center", padding: 14 }}
                >
                  선택된 교육 항목이 없습니다.
                </td>
              </tr>
            ) : (
              enabledItems.map((it) => {
                const noteText =
                  it.onDemand && it.plannedMonths.length === 0
                    ? it.plannedNote || "발생 시"
                    : it.plannedNote || (it.onDemand ? "발생 시" : "");
                return (
                  <tr key={`pr_mat_${it.id}`}>
                    <td
                      style={{
                        ...TD,
                        fontWeight: 700,
                        fontSize: 9.3,
                        paddingLeft: 6,
                      }}
                    >
                      {it.shortName || it.name}
                    </td>
                    {ALL_MONTHS.map((m) => {
                      const isDone =
                        (it.completedMonths || []).indexOf(m) !== -1;
                      const isPlanned =
                        (it.plannedMonths || []).indexOf(m) !== -1;
                      return (
                        <td
                          key={`mc_${it.id}_${m}`}
                          style={{
                            ...TD,
                            textAlign: "center",
                            padding: "4px 1px",
                            background: isDone
                              ? "#dcfce7"
                              : isPlanned
                              ? "#eff6ff"
                              : "#ffffff",
                            color: isDone
                              ? "#15803d"
                              : isPlanned
                              ? "#1d4ed8"
                              : "#cbd5e1",
                            fontWeight: 900,
                            fontSize: 10.5,
                          }}
                        >
                          {isDone ? "●" : isPlanned ? "○" : ""}
                        </td>
                      );
                    })}
                    <td
                      style={{
                        ...TD,
                        textAlign: "center",
                        fontSize: 8.8,
                        color: "#334155",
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

</section>

      {/* 2장(+): 월별 2단 압축형 (정기·신규·특별 등, 페이지당 최대 3종) */}
      {monthlyChunks.map((chunk, cIdx) => (
        <section
          key={`pr_edu_mchunk_${cIdx}`}
          className={sheetClass()}
          style={sheetBaseStyle}
        >
          <SheetTopBar
            title={`${year}년도 안전보건교육 세부 계획 (월별)`}
            companyName={companyName}
            department={deptDisplay}
            authorName={authorDisplay}
            writtenDate={writtenDateDisplay}
            approvalMode={v2.approvalMode}
            showApproval={false}
          />

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {chunk.map((item) => {
              const titleText = item.hoursNote
                ? `< ${item.shortName || item.name} : ${item.hoursNote} >`
                : `< ${item.shortName || item.name} >`;
              return (
                <div key={`pr_msec_${item.id}`} className="avoid-break">
                  <div
                    style={{
                      background: "#1e3a5f",
                      color: "#ffffff",
                      fontWeight: 800,
                      fontSize: 11,
                      padding: "4px 9px",
                      border: "1px solid #0f172a",
                      borderBottom: "none",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>{titleText}</span>
                    <span style={{ fontSize: 9.5, fontWeight: 600 }}>
                      {item.provider}
                    </span>
                  </div>
                  <div
                    style={{
                      background: "#f8fafc",
                      border: "1px solid #0f172a",
                      borderBottom: "none",
                      padding: "3px 9px",
                      fontSize: 9.3,
                      color: "#1e293b",
                    }}
                  >
                    <b>대상:</b> {item.target || "-"} &nbsp;|&nbsp;{" "}
                    <b>장소:</b> {item.location || "-"} &nbsp;|&nbsp;{" "}
                    <b>목표치:</b> {item.goalTarget || "전원(100%)"}
                  </div>

<table style={{ ...TBL, fontSize: 9.1 }}>
                    <thead>
                      <tr>
                        <th style={{ ...TH, width: "5.5%" }}>월</th>
                        <th style={{ ...TH, width: "24.5%" }}>
                          교육내용 / 비고
                        </th>
                        <th style={{ ...TH, width: "9%" }}>실시일</th>
                        <th style={{ ...TH, width: "11%" }}>인원/이수율</th>
                        <th style={{ ...TH, width: "5.5%" }}>월</th>
                        <th style={{ ...TH, width: "24.5%" }}>
                          교육내용 / 비고
                        </th>
                        <th style={{ ...TH, width: "9%" }}>실시일</th>
                        <th style={{ ...TH, width: "11%" }}>인원/이수율</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[1, 2, 3, 4, 5, 6].map((leftM) => {
                        const rightM = leftM + 6;
                        const renderHalf = (m: number) => {
                          const mKey = String(m);
                          const isPlanned =
                            (item.plannedMonths || []).indexOf(m) !== -1;
                          const isDone =
                            (item.completedMonths || []).indexOf(m) !== -1;
                          const sessions = isDone
                            ? getMonthSessions(item, m)
                            : [];
                          const fallbackContent = (
                            item.monthContents?.[mKey] || ""
                          ).trim();

                          const sessionTexts = sessions
                            .map((s) => (s.content || "").trim())
                            .filter(Boolean);
                          const uniqueTexts = Array.from(new Set(sessionTexts));
                          const noteLines = sessions
                            .map((s) => ({
                              day: formatEduDayShort(s.day),
                              note: (s.note || "").trim(),
                              incomplete: isEduRateIncomplete(s.rate),
                            }))
                            .filter((x) => Boolean(x.note));

                          const bodyNode: React.ReactNode = isDone ? (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 1.5,
                              }}
                            >
                              {uniqueTexts.length > 1 ? (
                                sessionTexts.map((txt, tIdx) => (
                                  <div key={`mt_${item.id}_${m}_${tIdx}`}>
                                    {txt}
                                  </div>
                                ))
                              ) : (
                                <div>
                                  {uniqueTexts[0] ||
                                    fallbackContent ||
                                    item.content ||
                                    ""}
                                </div>
                              )}
                              {noteLines.map((nl, nIdx) => (
                                <div
                                  key={`mn_${item.id}_${m}_${nIdx}`}
                                  style={{
                                    fontSize: 8.2,
                                    color: nl.incomplete
                                      ? "#b45309"
                                      : "#475569",
                                    fontWeight: nl.incomplete ? 700 : 500,
                                  }}
                                >
                                  ※{" "}
                                  {sessions.length > 1 && nl.day
                                    ? `(${nl.day}) `
                                    : ""}
                                  {nl.note}
                                </div>
                              ))}
                            </div>
                          ) : isPlanned ? (
                            fallbackContent ||
                            item.content ||
                            (item.onDemand ? "발생 시 실시" : "")
                          ) : item.onDemand ? (
                            fallbackContent || "발생 시"
                          ) : (
                            ""
                          );

                          const statusNode: React.ReactNode = isDone ? (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 1.5,
                              }}
                            >
                              {sessions.map((s, dIdx) => {
                                const shortD = formatEduDayShort(s.day);
                                return (
                                  <div key={`md_${item.id}_${m}_${dIdx}`}>
                                    {shortD ? `●${shortD}` : "●완료"}
                                  </div>
                                );
                              })}
                            </div>
                          ) : isPlanned ? (
                            "예정"
                          ) : (
                            ""
                          );

                          const hasAnyMetric = sessions.some(
                            (s) =>
                              Boolean((s.attendees || "").trim()) ||
                              Boolean((s.rate || "").trim())
                          );
                          const hasIncompleteSession = sessions.some((s) =>
                            isEduRateIncomplete(s.rate)
                          );

                          const metricNode: React.ReactNode = isDone ? (
                            hasAnyMetric ? (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 1.5,
                                }}
                              >
                                {sessions.map((s, mIdx) => {
                                  const inc = isEduRateIncomplete(s.rate);
                                  return (
                                    <div
                                      key={`mm_${item.id}_${m}_${mIdx}`}
                                      style={{
                                        color: inc ? "#b45309" : "#15803d",
                                        fontWeight: 800,
                                      }}
                                    >
                                      {formatSessionMetricText(s)}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              "-"
                            )
                          ) : (
                            ""
                          );

                          return (
                            <React.Fragment key={`hf_${item.id}_${m}`}>
                              <td
                                style={{
                                  ...TD,
                                  textAlign: "center",
                                  fontWeight: 700,
                                  background: "#f8fafc",
                                  padding: "3.5px 2px",
                                }}
                              >
                                {m}월
                              </td>
                              <td
                                style={{
                                  ...TD,
                                  padding: "3.5px 4px",
                                  color:
                                    !isDone && !isPlanned
                                      ? "#94a3b8"
                                      : "#0f172a",
                                }}
                              >
                                {bodyNode}
                              </td>
                              <td
                                style={{
                                  ...TD,
                                  textAlign: "center",
                                  padding: "3.5px 2px",
                                  fontSize: 8.5,
                                  fontWeight: isDone ? 800 : 400,
                                  color: isDone ? "#15803d" : "#64748b",
                                  background: isDone ? "#f0fdf4" : "#ffffff",
                                }}
                              >
                                {statusNode}
                              </td>
                              <td
                                style={{
                                  ...TD,
                                  textAlign: "center",
                                  padding: "3.5px 2px",
                                  fontSize: 8.4,
                                  background: isDone
                                    ? hasIncompleteSession
                                      ? "#fffbeb"
                                      : "#f0fdf4"
                                    : "#ffffff",
                                  color: "#475569",
                                }}
                              >
                                {metricNode}
                              </td>
                            </React.Fragment>
                          );
                        };
                        return (
                          <tr key={`mr_${item.id}_${leftM}`}>
                            {renderHalf(leftM)}
                            {renderHalf(rightM)}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {/* 3장(+): 단건·수시 교육 세부 계획표 (관리감독자·화재예방·MSDS 등) */}
      {summaryChunks.map((chunk, sIdx) => (
        <section
          key={`pr_edu_schunk_${sIdx}`}
          className={sheetClass()}
          style={sheetBaseStyle}
        >
          <SheetTopBar
            title={`${year}년도 안전보건교육 세부 계획 (과정별)`}
            companyName={companyName}
            department={deptDisplay}
            authorName={authorDisplay}
            writtenDate={writtenDateDisplay}
            approvalMode={v2.approvalMode}
            showApproval={false}
          />

<table style={{ ...TBL, fontSize: 9.5 }}>
            <thead>
              <tr>
                <th style={{ ...TH, width: "12%" }}>교육대상</th>
                <th style={{ ...TH, width: "10%" }}>장소/방법</th>
                <th style={{ ...TH, width: "24%" }}>교육내용</th>
                <th style={{ ...TH, width: "9%" }}>목표치</th>
                <th style={{ ...TH, width: "9%" }}>예정일</th>
                <th style={{ ...TH, width: "11%" }}>실시일</th>
                <th style={{ ...TH, width: "11%" }}>인원/이수율</th>
                <th style={{ ...TH, width: "14%" }}>비고(미이수 사유)</th>
              </tr>
            </thead>
            <tbody>
              {chunk.map((item) => {
                const titleText = item.hoursNote
                  ? `< ${item.shortName || item.name} : ${item.hoursNote} >`
                  : `< ${item.shortName || item.name} >`;
                const plannedDisplay = formatPlannedMonthsLabel(item);
                const hasActual =
                  (item.completedMonths || []).length > 0 ||
                  Boolean((item.actualDate || "").trim());
                return (
                  <React.Fragment key={`pr_srow_${item.id}`}>
                    <tr>
                      <td
                        colSpan={8}
                        style={{
                          ...TD,
                          background: "#eff6ff",
                          color: "#1e3a5f",
                          fontWeight: 900,
                          fontSize: 10.4,
                          textAlign: "center",
                          padding: "5px 8px",
                        }}
                      >
                        {titleText}
                        <span
                          style={{
                            fontWeight: 600,
                            fontSize: 9.1,
                            color: "#475569",
                            marginLeft: 8,
                          }}
                        >
                          [{item.category} · {item.provider}]
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td
                        style={{
                          ...TD,
                          textAlign: "center",
                          padding: "8px 5px",
                          fontWeight: 700,
                        }}
                      >
                        {item.target || "-"}
                      </td>
                      <td
                        style={{
                          ...TD,
                          textAlign: "center",
                          padding: "8px 5px",
                        }}
                      >
                        {item.location || "-"}
                      </td>
                      <td style={{ ...TD, padding: "8px 6px" }}>
                        {renderSummaryContent(item)}
                      </td>
                      <td
                        style={{
                          ...TD,
                          textAlign: "center",
                          padding: "8px 4px",
                          fontSize: 9.1,
                        }}
                      >
                        {item.goalTarget || "전원(100%)"}
                      </td>
                      <td
                        style={{
                          ...TD,
                          textAlign: "center",
                          padding: "8px 4px",
                          fontWeight: 700,
                          color: "#1d4ed8",
                        }}
                      >
                        {plannedDisplay}
                      </td>
                      <td
                        style={{
                          ...TD,
                          textAlign: "center",
                          padding: "8px 4px",
                          fontWeight: hasActual ? 800 : 400,
                          color: hasActual ? "#15803d" : "#64748b",
                        }}
                      >
                        {renderSummaryActualLines(item)}
                      </td>
                      <td
                        style={{
                          ...TD,
                          textAlign: "center",
                          padding: "8px 4px",
                          fontSize: 9.1,
                        }}
                      >
                        {renderSummaryMetrics(item)}
                      </td>
                      <td
                        style={{
                          ...TD,
                          padding: "8px 5px",
                          fontSize: 8.9,
                        }}
                      >
                        {renderSummaryNotes(item)}
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>

</section>
      ))}
    </>
  );
}