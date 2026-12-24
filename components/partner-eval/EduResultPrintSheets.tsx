"use client";

import React, { useEffect, useState } from "react";
import { supabase, configured } from "@/lib/supabase";
import type { EduResultDoc41, EduResultRow41 } from "@/lib/partnerEvalConfig";

interface EduResultPrintSheetsProps {
  doc: EduResultDoc41;
  companyName: string;
  hasPriorPage: boolean;
  isSinglePreview: boolean;
  sheetBaseStyle: React.CSSProperties;
}

interface AttendeeItem {
  id?: string;
  name?: string;
  signDataUrl?: string;
}

interface EduContentSection {
  heading?: string;
  subHeading?: string;
  bullets?: string[];
}

interface FullSafetyEduLog {
  id: string;
  partner_name: string;
  edu_date: string;
  edu_duration: string;
  edu_place: string;
  instructor_name: string;
  instructor_role: string;
  edu_type: string;
  sub_code: string;
  doc_subject: string;
  legal_basis: string;
  edu_methods: string[] | null;
  material_names: string;
  edu_sections: EduContentSection[] | null;
  hide_approval: boolean;
  photo1_url: string;
  photo2_url: string;
  attendees: AttendeeItem[] | null;
}

const EDU_METHODS_OPTIONS = ["강의식", "시청각", "현장실습", "TBM 토의"];

const EDU_TYPE_TITLES: Record<string, string> = {
  신규: "신규 안전보건교육",
  정기: "정기 안전보건교육",
  월별: "정기 안전보건교육",
  특별: "특별 안전보건교육",
  관리감독자: "관리감독자 안전보건교육",
  MSDS: "MSDS (물질안전보건자료) 교육",
};

const TBL: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 10.2,
  lineHeight: 1.35,
};

const TH: React.CSSProperties = {
  border: "1px solid #475569",
  background: "#f1f5f9",
  padding: "4px 7px",
  textAlign: "left",
  fontWeight: 800,
  color: "#0f172a",
  wordBreak: "keep-all",
};

const TD: React.CSSProperties = {
  border: "1px solid #475569",
  padding: "4px 7px",
  verticalAlign: "middle",
  color: "#0f172a",
  wordBreak: "keep-all",
};

function getEduTitle(eduType: string): string {
  return EDU_TYPE_TITLES[eduType] || eduType || "안전보건교육";
}

function getSignSheetTitle(eduTitle: string): string {
  if (eduTitle.indexOf("특별") !== -1) return "특별안전교육 서명란";
  if (eduTitle.indexOf("신규") !== -1) return "신규안전교육 서명란";
  if (eduTitle.indexOf("정기") !== -1) return "정기안전교육 서명란";
  if (eduTitle.indexOf("관리감독자") !== -1) return "관리감독자 안전교육 서명란";
  if (eduTitle.indexOf("MSDS") !== -1) return "MSDS 교육 서명란";
  return `${eduTitle} 서명란`;
}

function formatInstructor(name: string, role: string): string {
  const n = (name || "").trim();
  const r = (role || "").trim();
  if (n && r) return `${n} (${r})`;
  return n || r || "";
}

function extractSpecialWorkDesc(log: FullSafetyEduLog): string {
  const sections = Array.isArray(log.edu_sections) ? log.edu_sections : [];
  const firstSub = (sections[0]?.subHeading || "").trim();
  if (firstSub) {
    return firstSub.replace(/^■\s*대상\s*작업\s*:\s*/, "").trim();
  }
  return log.doc_subject || "";
}

export default function EduResultPrintSheets({
  doc,
  companyName,
  hasPriorPage,
  isSinglePreview,
  sheetBaseStyle,
}: EduResultPrintSheetsProps) {
  const allRows: EduResultRow41[] = Array.isArray(doc.rows) ? doc.rows : [];
  const importedRows = allRows
    .filter((r) => Boolean((r.sourceLogId || "").trim()))
    .sort((a, b) => (a.eduDate || "").localeCompare(b.eduDate || ""));
  const legacyRows = allRows.filter((r) => !((r.sourceLogId || "").trim()));
  const attachments = Array.isArray(doc.attachments) ? doc.attachments : [];

  const sourceIdsKey = Array.from(
    new Set(importedRows.map((r) => (r.sourceLogId || "").trim()))
  ).join(",");

  const [logsById, setLogsById] = useState<Record<string, FullSafetyEduLog>>({});
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function fetchFullLogs() {
      if (!sourceIdsKey) {
        setLogsById({});
        setLoadingLogs(false);
        setLoadError("");
        return;
      }
      if (!configured) {
        setLoadError("Supabase 연결 설정을 확인해 주세요.");
        return;
      }

      const ids = sourceIdsKey.split(",").filter(Boolean);
      setLoadingLogs(true);
      setLoadError("");

      const fetchedMap: Record<string, FullSafetyEduLog> = {};
      const chunkSize = 4;

      for (let i = 0; i < ids.length; i += chunkSize) {
        const batch = ids.slice(i, i + chunkSize);
        const { data, error } = await supabase
          .from("safety_edu_logs")
          .select(
            "id, partner_name, edu_date, edu_duration, edu_place, instructor_name, instructor_role, edu_type, sub_code, doc_subject, legal_basis, edu_methods, material_names, edu_sections, hide_approval, photo1_url, photo2_url, attendees"
          )
          .in("id", batch);

        if (cancelled) return;
        if (error) {
          setLoadError(`교육일지 원본 조회 오류: ${error.message}`);
          break;
        }
        const rows = (data || []) as FullSafetyEduLog[];
        for (let j = 0; j < rows.length; j++) {
          fetchedMap[rows[j].id] = rows[j];
        }
      }

      if (!cancelled) {
        setLogsById(fetchedMap);
        setLoadingLogs(false);
      }
    }

    fetchFullLogs();
    return () => {
      cancelled = true;
    };
  }, [sourceIdsKey]);

  let priorRendered = hasPriorPage;
  function sheetClass(extra = ""): string {
    const cls = ["print-sheet"];
    if (extra) cls.push(extra);
    if (priorRendered) cls.push("page-break-before");
    priorRendered = true;
    return cls.join(" ");
  }

  const LOG_SHEET_STYLE: React.CSSProperties = {
    ...sheetBaseStyle,
    padding: "10mm 11mm",
    fontSize: 10.2,
    lineHeight: 1.38,
  };

  const ATTACH_SHEET_STYLE: React.CSSProperties = {
    ...sheetBaseStyle,
    padding: "6mm 7mm",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "flex-start",
    boxSizing: "border-box",
  };

  // 아무것도 등록되지 않은 경우
  if (
    importedRows.length === 0 &&
    attachments.length === 0 &&
    legacyRows.length === 0
  ) {
    if (isSinglePreview) {
      return (
        <section
          className={sheetClass()}
          style={{
            ...sheetBaseStyle,
            textAlign: "center",
            padding: "48px 20px",
            color: "#475569",
            fontSize: 13.5,
            fontWeight: 700,
          }}
        >
          등록된 안전보건교육 일지가 없습니다.
          <br />
          <span style={{ fontSize: 12, fontWeight: 400, color: "#64748b" }}>
            작성 화면에서 [📥 교육 실시 데이터 가져오기] 또는 [📎 교육일지 파일 첨부]로
            일지를 등록한 뒤 다시 미리보기를 확인해 주세요.
          </span>
        </section>
      );
    }

    return (
      <section className={sheetClass()} style={sheetBaseStyle}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            borderBottom: "2px solid #0f172a",
            paddingBottom: 7,
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>
            안전보건교육 실시 결과 (정기/특별/채용/관리감독자/MSDS)
          </h2>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#334155" }}>
            {companyName}
          </div>
        </div>
        <div
          style={{
            border: "1.5px dashed #94a3b8",
            borderRadius: 6,
            padding: "40px 16px",
            textAlign: "center",
            color: "#475569",
            fontSize: 12.5,
          }}
        >
          등록된 교육일지가 없습니다. (별도 보관·첨부 자료 확인)
        </div>
      </section>
    );
  }

  return (
    <>
      {/* 1) 불러온 법정교육 일지 원본 로딩 / 오류 안내 */}
      {importedRows.length > 0 && loadingLogs && (
        <section
          className={sheetClass()}
          style={{
            ...sheetBaseStyle,
            textAlign: "center",
            padding: "40px 20px",
            color: "#334155",
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          불러온 안전보건교육 일지 원본 {importedRows.length}건을 불러오는 중입니다...
        </section>
      )}

      {importedRows.length > 0 && !loadingLogs && loadError && (
        <section
          className={sheetClass()}
          style={{
            ...sheetBaseStyle,
            textAlign: "center",
            padding: "36px 20px",
            color: "#dc2626",
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          ⚠️ {loadError}
        </section>
      )}

      {/* 2) 법정교육 실시현황에서 가져온 원본 교육일지 (1건당 A4 2페이지: 본문 + 서명란·사진) */}
      {!loadingLogs &&
        !loadError &&
        importedRows.map((refRow) => {
          const logId = (refRow.sourceLogId || "").trim();
          const log = logsById[logId];

          if (!log) {
            return (
              <section
                key={`missing_log_${refRow.id}`}
                className={sheetClass()}
                style={LOG_SHEET_STYLE}
              >
                <div
                  style={{
                    borderBottom: "2px solid #0f172a",
                    paddingBottom: 6,
                    marginBottom: 12,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-end",
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
                    안전보건교육 실시 일지 (원본 미조회)
                  </h2>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#475569" }}>
                    {companyName}
                  </span>
                </div>
                <div
                  style={{
                    border: "1px solid #fca5a5",
                    background: "#fef2f2",
                    color: "#991b1b",
                    borderRadius: 6,
                    padding: "16px 14px",
                    fontSize: 12,
                  }}
                >
                  원본 교육일지({refRow.eduDate} · {refRow.eduType} ·{" "}
                  {refRow.content})가 법정교육 실시현황에서 삭제되었거나 불러올 수
                  없습니다.
                </div>
              </section>
            );
          }

          const eduTitle = getEduTitle(log.edu_type);
          const signSheetTitle = getSignSheetTitle(eduTitle);
          const attendees = Array.isArray(log.attendees) ? log.attendees : [];
          const signedCount = attendees.filter((a) =>
            Boolean(a && a.signDataUrl)
          ).length;
          const signTotalSlots = Math.max(
            10,
            Math.ceil(attendees.length / 2) * 2
          );
          const signHalfSlots = signTotalSlots / 2;
          const methods =
            Array.isArray(log.edu_methods) && log.edu_methods.length > 0
              ? log.edu_methods
              : ["강의식"];
          const sections = Array.isArray(log.edu_sections)
            ? log.edu_sections
            : [];
          const photos = [log.photo1_url, log.photo2_url].filter(Boolean);
          const instructorDisplay = formatInstructor(
            log.instructor_name,
            log.instructor_role
          );
          const isSpecial = log.edu_type === "특별" && Boolean(log.sub_code);

          return (
            <React.Fragment key={`full_log_${log.id}_${refRow.id}`}>
              {/* 1페이지: 교육일지 본문 */}
              <section className={sheetClass()} style={LOG_SHEET_STYLE}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: 9,
                    borderBottom: "2px solid #0f172a",
                    paddingBottom: 7,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h2
                      style={{
                        margin: "0 0 3px 0",
                        fontSize: 19,
                        fontWeight: 900,
                        letterSpacing: "0.04em",
                        color: "#0f172a",
                      }}
                    >
                      안전보건교육 실시 일지
                    </h2>
                    <div style={{ fontSize: 10, color: "#334155" }}>
                      {log.legal_basis || ""}
                    </div>
                  </div>

                  {!log.hide_approval && (
                    <table
                      style={{
                        width: "auto",
                        flexShrink: 0,
                        borderCollapse: "collapse",
                        fontSize: 10,
                        textAlign: "center",
                      }}
                    >
                      <tbody>
                        <tr>
                          <th
                            rowSpan={2}
                            style={{
                              border: "1px solid #334155",
                              background: "#f1f5f9",
                              padding: "3px 4px",
                              width: 22,
                              lineHeight: 1.35,
                            }}
                          >
                            결
                            <br />재
                          </th>
                          <th
                            style={{
                              border: "1px solid #334155",
                              background: "#f1f5f9",
                              padding: "3px 5px",
                              width: 50,
                            }}
                          >
                            담당
                          </th>
                          <th
                            style={{
                              border: "1px solid #334155",
                              background: "#f1f5f9",
                              padding: "3px 5px",
                              width: 50,
                            }}
                          >
                            검토
                          </th>
                          <th
                            style={{
                              border: "1px solid #334155",
                              background: "#f1f5f9",
                              padding: "3px 5px",
                              width: 50,
                            }}
                          >
                            확인
                          </th>
                        </tr>
                        <tr>
                          <td
                            style={{
                              border: "1px solid #334155",
                              height: 38,
                              width: 50,
                            }}
                          />
                          <td
                            style={{
                              border: "1px solid #334155",
                              height: 38,
                              width: 50,
                            }}
                          />
                          <td
                            style={{
                              border: "1px solid #334155",
                              height: 38,
                              width: 50,
                            }}
                          />
                        </tr>
                      </tbody>
                    </table>
                  )}
                </div>

                {/* 기본정보 표 */}
                <table style={{ ...TBL, marginBottom: 8 }}>
                  <tbody>
                    <tr>
                      <th style={{ ...TH, width: "16%" }}>업체명</th>
                      <td style={{ ...TD, width: "34%" }}>
                        <b>{log.partner_name || companyName}</b>
                      </td>
                      <th style={{ ...TH, width: "16%" }}>교육 일자</th>
                      <td style={{ ...TD, width: "34%" }}>
                        {log.edu_date}{" "}
                        {log.edu_duration ? `(${log.edu_duration})` : ""}
                      </td>
                    </tr>
                    <tr>
                      <th style={TH}>교육 구분</th>
                      <td style={TD}>
                        <b>{eduTitle}</b>
                      </td>
                      <th style={TH}>교육 장소</th>
                      <td style={TD}>{(log.edu_place || "").trim() || " "}</td>
                    </tr>
                    <tr>
                      <th style={TH}>교육 강사</th>
                      <td style={TD}>{instructorDisplay || " "}</td>
                      <th style={TH}>인원 현황</th>
                      <td style={TD}>
                        대상 <b>{attendees.length}</b>명 / 참석{" "}
                        <b>{attendees.length}</b>명 (서명 <b>{signedCount}</b>명)
                      </td>
                    </tr>
                    <tr>
                      <th style={TH}>교육 방법</th>
                      <td style={TD}>
                        {EDU_METHODS_OPTIONS.map((m) => (
                          <span
                            key={m}
                            style={{ marginRight: 7, whiteSpace: "nowrap" }}
                          >
                            {methods.indexOf(m) !== -1 ? "☑" : "☐"} {m}
                          </span>
                        ))}
                      </td>
                      <th style={TH}>사용 교재</th>
                      <td style={TD}>
                        {(log.material_names || "").trim() ||
                          "현장 안전보건 교육자료"}
                      </td>
                    </tr>
                    {isSpecial && (
                      <tr>
                        <th style={TH}>특별교육 항목</th>
                        <td colSpan={3} style={TD}>
                          <b>
                            [{log.sub_code}] {extractSpecialWorkDesc(log)}
                          </b>
                        </td>
                      </tr>
                    )}
                    <tr>
                      <th style={TH}>교육 주제</th>
                      <td colSpan={3} style={TD}>
                        <b style={{ fontSize: 10.6 }}>{log.doc_subject}</b>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* 주요 교육 내용 및 안전보건 수칙 */}
                <table style={{ ...TBL, marginBottom: 6 }}>
                  <thead>
                    <tr>
                      <th style={{ ...TH, textAlign: "center", fontSize: 10.8 }}>
                        주요 교육 내용 및 안전보건 수칙
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td
                        style={{
                          ...TD,
                          padding: "7px 9px",
                          fontSize: 9.7,
                          lineHeight: 1.44,
                        }}
                      >
                        {sections.map((sec, sIdx) => (
                          <div
                            key={`sec_${log.id}_${sIdx}`}
                            style={{
                              marginBottom: sIdx < sections.length - 1 ? 6 : 0,
                            }}
                          >
                            <b>{sec.heading}</b>
                            {sec.subHeading && (
                              <div style={{ fontWeight: 700, marginTop: 1 }}>
                                {sec.subHeading}
                              </div>
                            )}
                            {Array.isArray(sec.bullets) &&
                              sec.bullets.length > 0 && (
                                <ul
                                  style={{
                                    margin: "2px 0 0 16px",
                                    padding: 0,
                                  }}
                                >
                                  {sec.bullets.map((line, bIdx) => (
                                    <li
                                      key={`bl_${sIdx}_${bIdx}`}
                                      style={{ marginBottom: 1 }}
                                    >
                                      {line}
                                    </li>
                                  ))}
                                </ul>
                              )}
                          </div>
                        ))}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div
                  style={{
                    textAlign: "right",
                    fontSize: 9.5,
                    color: "#64748b",
                    marginTop: 4,
                  }}
                >
                  {photos.length > 0
                    ? "※ 교육 실시 사진 및 참석자 서명란은 다음 페이지에 있습니다."
                    : "※ 참석자 서명란은 다음 페이지에 있습니다."}
                </div>
              </section>

              {/* 2페이지: 종류별 서명란 + 현장 사진 + 2단 서명 격자 */}
              <section className={sheetClass()} style={LOG_SHEET_STYLE}>
                <div
                  style={{
                    borderBottom: "2px solid #0f172a",
                    paddingBottom: 6,
                    marginBottom: 9,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-end",
                    gap: 10,
                  }}
                >
                  <div>
                    <h2
                      style={{
                        margin: "0 0 2px 0",
                        fontSize: 17,
                        fontWeight: 900,
                        letterSpacing: "0.03em",
                        color: "#0f172a",
                      }}
                    >
                      {signSheetTitle}
                    </h2>
                    <div style={{ fontSize: 10, color: "#334155" }}>
                      {log.legal_basis || ""}
                    </div>
                  </div>
                  <div style={{ fontSize: 10.5, color: "#334155", whiteSpace: "nowrap" }}>
                    대상 <b>{attendees.length}</b>명 / 서명{" "}
                    <b>{signedCount}</b>명
                  </div>
                </div>

                <table style={{ ...TBL, marginBottom: 9 }}>
                  <tbody>
                    <tr>
                      <th style={{ ...TH, width: "15%" }}>업체명</th>
                      <td style={{ ...TD, width: "35%" }}>
                        <b>{log.partner_name || companyName}</b>
                      </td>
                      <th style={{ ...TH, width: "15%" }}>교육 일자</th>
                      <td style={{ ...TD, width: "35%" }}>
                        {log.edu_date}{" "}
                        {log.edu_duration ? `(${log.edu_duration})` : ""}
                      </td>
                    </tr>
                    <tr>
                      <th style={TH}>교육 구분</th>
                      <td style={TD}>
                        <b>{eduTitle}</b>
                      </td>
                      <th style={TH}>교육 장소</th>
                      <td style={TD}>{(log.edu_place || "").trim() || " "}</td>
                    </tr>
                    <tr>
                      <th style={TH}>교육 주제</th>
                      <td colSpan={3} style={TD}>
                        <b>{log.doc_subject}</b>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {photos.length > 0 && (
                  <table
                    className="avoid-break"
                    style={{ ...TBL, marginBottom: 9 }}
                  >
                    <thead>
                      <tr>
                        <th
                          colSpan={photos.length}
                          style={{ ...TH, textAlign: "center" }}
                        >
                          현장 안전보건교육 실시 사진 ({photos.length}매 첨부)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        {photos.map((pUrl, pIdx) => (
                          <td
                            key={`ph_${log.id}_${pIdx}`}
                            style={{
                              ...TD,
                              width: photos.length === 1 ? "100%" : "50%",
                              height: 196,
                              padding: 6,
                              textAlign: "center",
                              background: "#ffffff",
                            }}
                          >
                            <img
                              src={pUrl}
                              alt={`교육 실시 사진 ${pIdx + 1}`}
                              style={{
                                width: "100%",
                                height: 184,
                                objectFit: "contain",
                                background: "#f8fafc",
                                borderRadius: 3,
                                display: "block",
                                margin: "0 auto",
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                )}

                <div
                  style={{
                    textAlign: "center",
                    fontSize: 10.5,
                    color: "#334155",
                    margin: "8px 0",
                    fontWeight: 700,
                  }}
                >
                  산업안전보건법 제29조에 의거 위와 같이 안전보건교육을 성실히
                  실시하였음을 확인합니다.
                </div>

                <table style={{ ...TBL, textAlign: "center" }}>
                  <thead>
                    <tr style={{ background: "#f1f5f9" }}>
                      <th style={{ ...TH, textAlign: "center", width: 34 }}>
                        번호
                      </th>
                      <th style={{ ...TH, textAlign: "center", width: "21%" }}>
                        성명
                      </th>
                      <th
                        style={{
                          ...TH,
                          textAlign: "center",
                          width: "22%",
                          borderRight: "2px solid #334155",
                        }}
                      >
                        본인 서명
                      </th>
                      <th style={{ ...TH, textAlign: "center", width: 34 }}>
                        번호
                      </th>
                      <th style={{ ...TH, textAlign: "center", width: "21%" }}>
                        성명
                      </th>
                      <th style={{ ...TH, textAlign: "center" }}>본인 서명</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: signHalfSlots }).map((_, rowIdx) => {
                      const leftIdx = rowIdx;
                      const rightIdx = rowIdx + signHalfSlots;
                      const leftAtt = attendees[leftIdx];
                      const rightAtt = attendees[rightIdx];

                      return (
                        <tr key={`sg_${log.id}_${rowIdx}`}>
                          <td style={{ ...TD, height: 30, padding: "3px 4px" }}>
                            {leftIdx + 1}
                          </td>
                          <td style={{ ...TD, padding: "3px 5px" }}>
                            <b>{leftAtt?.name || ""}</b>
                          </td>
                          <td
                            style={{
                              ...TD,
                              borderRight: "2px solid #334155",
                              padding: "2px 4px",
                            }}
                          >
                            {leftAtt?.signDataUrl ? (
                              <img
                                src={leftAtt.signDataUrl}
                                alt={`${leftAtt.name || ""} 서명`}
                                style={{
                                  maxHeight: 24,
                                  maxWidth: 80,
                                  objectFit: "contain",
                                }}
                              />
                            ) : (
                              ""
                            )}
                          </td>
                          <td style={{ ...TD, padding: "3px 4px" }}>
                            {rightIdx + 1}
                          </td>
                          <td style={{ ...TD, padding: "3px 5px" }}>
                            <b>{rightAtt?.name || ""}</b>
                          </td>
                          <td style={{ ...TD, padding: "2px 4px" }}>
                            {rightAtt?.signDataUrl ? (
                              <img
                                src={rightAtt.signDataUrl}
                                alt={`${rightAtt.name || ""} 서명`}
                                style={{
                                  maxHeight: 24,
                                  maxWidth: 80,
                                  objectFit: "contain",
                                }}
                              />
                            ) : (
                              ""
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            </React.Fragment>
          );
        })}

      {/* 3) 직접 첨부한 교육일지 파일 (사진·PDF 페이지당 A4 1장 꽉 차게 출력) */}
      {attachments.map((att) => {
        const pages = Array.isArray(att.pages) ? att.pages : [];
        return pages.map((pageUrl, pIdx) => (
          <section
            key={`att_${att.id}_${pIdx}`}
            className={sheetClass()}
            style={ATTACH_SHEET_STYLE}
          >
            <div
              style={{
                width: "100%",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 9.5,
                color: "#64748b",
                marginBottom: 4,
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: 2,
              }}
            >
              <span style={{ fontWeight: 700 }}>
                안전보건교육 일지 첨부 · {att.name}
                {pages.length > 1 ? ` (${pIdx + 1} / ${pages.length})` : ""}
              </span>
              <span>{companyName}</span>
            </div>
            <img
              src={pageUrl}
              alt={`${att.name} ${pIdx + 1}페이지`}
              style={{
                width: "100%",
                maxHeight: "248mm",
                objectFit: "contain",
                display: "block",
                margin: "0 auto",
              }}
            />
          </section>
        ));
      })}

      {/* 4) 기존 수기 한 줄 입력본 하위 호환 (sourceLogId 없는 행이 있을 때만 표시) */}
      {legacyRows.length > 0 && (
        <section className={sheetClass()} style={sheetBaseStyle}>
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
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
              안전보건교육 실시 현황 (기존 수기 입력분)
            </h2>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#334155" }}>
              {companyName}
            </div>
          </div>

          <table style={TBL}>
            <thead>
              <tr>
                <th style={{ ...TH, textAlign: "center", width: "5%" }}>No</th>
                <th style={{ ...TH, textAlign: "center", width: "13%" }}>
                  교육 일자
                </th>
                <th style={{ ...TH, textAlign: "center", width: "16%" }}>
                  교육 구분
                </th>
                <th style={{ ...TH, textAlign: "center", width: "8%" }}>
                  시간
                </th>
                <th style={{ ...TH, textAlign: "center", width: "11%" }}>
                  대상/인원
                </th>
                <th style={{ ...TH, textAlign: "center", width: "27%" }}>
                  주요 교육 내용
                </th>
                <th style={{ ...TH, textAlign: "center", width: "10%" }}>
                  강사
                </th>
                <th style={{ ...TH, textAlign: "center", width: "10%" }}>
                  비고
                </th>
              </tr>
            </thead>
            <tbody>
              {legacyRows.map((row, idx) => (
                <tr key={`lg_edures_${row.id}`}>
                  <td style={{ ...TD, textAlign: "center" }}>{idx + 1}</td>
                  <td style={{ ...TD, textAlign: "center" }}>{row.eduDate}</td>
                  <td
                    style={{
                      ...TD,
                      textAlign: "center",
                      fontWeight: 700,
                    }}
                  >
                    {row.eduType}
                  </td>
                  <td style={{ ...TD, textAlign: "center" }}>{row.hours}</td>
                  <td style={{ ...TD, textAlign: "center" }}>
                    {row.attendees}
                  </td>
                  <td style={TD}>{row.content}</td>
                  <td style={{ ...TD, textAlign: "center" }}>
                    {row.instructor}
                  </td>
                  <td style={TD}>{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}