"use client";

import React, { useEffect, useState } from "react";
import { supabase, configured } from "@/lib/supabase";
import {
  EVAL_PARTNERS,
  EduResultRow41,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

interface SafetyEduAttendeeLite {
  id?: string;
  name?: string;
  signDataUrl?: string;
}

interface SafetyEduLogLite {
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
  attendees: SafetyEduAttendeeLite[] | null;
}

interface EduLogImportModalProps {
  partner: string;
  periodStart?: string;
  periodEnd?: string;
  existingRows: EduResultRow41[];
  onImport: (rows: EduResultRow41[]) => void;
  onClose: () => void;
}

const EDU_FILTER_OPTIONS = [
  { value: "", label: "전체 교육구분" },
  { value: "정기", label: "정기교육 (월별 포함)" },
  { value: "신규", label: "채용 시 / 신규 교육" },
  { value: "특별", label: "특별교육" },
  { value: "관리감독자", label: "관리감독자 교육" },
  { value: "MSDS", label: "MSDS 교육" },
];

function mapSafetyEduTypeLabel(eduType: string): string {
  if (eduType === "월별" || eduType === "정기") return "정기교육";
  if (eduType === "신규") return "채용 시 교육";
  if (eduType === "특별") return "특별교육";
  if (eduType === "관리감독자") return "관리감독자 교육";
  if (eduType === "MSDS") return "MSDS 교육";
  return eduType || "";
}

function extractHoursLabel(eduDuration: string): string {
  const raw = (eduDuration || "").trim();
  if (!raw) return "";
  const match = raw.match(/\(([^)]+)\)\s*$/);
  return match ? match[1].trim() : raw;
}

function buildFallbackKey(
  eduDate: string,
  eduType: string,
  content: string
): string {
  return `${(eduDate || "").trim()}__${(eduType || "").trim()}__${(
    content || ""
  ).trim()}`;
}

function convertLogToResultRow(lg: SafetyEduLogLite): EduResultRow41 {
  const mappedType = mapSafetyEduTypeLabel(lg.edu_type);
  const attList = Array.isArray(lg.attendees) ? lg.attendees : [];
  const signedCnt = attList.filter((a) => Boolean(a && a.signDataUrl)).length;

  const instName = (lg.instructor_name || "").trim();
  const instRole = (lg.instructor_role || "").trim();
  const instructor =
    instName && instRole
      ? `${instName}(${instRole})`
      : instName || instRole;

  const noteParts: string[] = [];
  if ((lg.edu_place || "").trim()) noteParts.push(lg.edu_place.trim());
  if (attList.length > 0) {
    noteParts.push(
      signedCnt === attList.length
        ? "서명완료"
        : `서명 ${signedCnt}/${attList.length}`
    );
  }

  return {
    id: createEvalRowId("edures"),
    eduDate: (lg.edu_date || "").trim(),
    eduType: mappedType,
    hours: extractHoursLabel(lg.edu_duration),
    attendees: attList.length > 0 ? `${attList.length}명` : "",
    content: (lg.doc_subject || "").trim() || mappedType,
    instructor,
    note: noteParts.join(" · "),
    sourceLogId: lg.id,
  };
}

export default function EduLogImportModal({
  partner,
  periodStart = "",
  periodEnd = "",
  existingRows,
  onImport,
  onClose,
}: EduLogImportModalProps) {
  const lockedPartner = (partner || "").trim();
  const [selectedPartner, setSelectedPartner] = useState<string>(lockedPartner);
  const activePartner = lockedPartner || selectedPartner;

  const hasPeriod = Boolean(periodStart && periodEnd);
  const [onlyPeriod, setOnlyPeriod] = useState<boolean>(hasPeriod);
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [searchText, setSearchText] = useState<string>("");

  const [logs, setLogs] = useState<SafetyEduLogLite[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;

    async function fetchLogs() {
      if (!configured) {
        setErrorMsg("Supabase 연결 설정을 확인해 주세요.");
        return;
      }
      if (!activePartner) {
        setLogs([]);
        return;
      }

      setLoading(true);
      setErrorMsg("");
      const { data, error } = await supabase
        .from("safety_edu_logs")
        .select(
          "id, partner_name, edu_date, edu_duration, edu_place, instructor_name, instructor_role, edu_type, sub_code, doc_subject, attendees"
        )
        .ilike("partner_name", `%${activePartner}%`)
        .order("edu_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(120);

      if (cancelled) return;
      setLoading(false);

      if (error) {
        setErrorMsg(`교육 실시 내역 조회 실패: ${error.message}`);
        return;
      }

      setLogs((data || []) as SafetyEduLogLite[]);
      setSelectedIds({});
    }

    fetchLogs();
    return () => {
      cancelled = true;
    };
  }, [activePartner]);

  const existingSourceMap: Record<string, boolean> = {};
  const existingFallbackMap: Record<string, boolean> = {};
  for (let i = 0; i < existingRows.length; i++) {
    const r = existingRows[i];
    if (r.sourceLogId) existingSourceMap[r.sourceLogId] = true;
    existingFallbackMap[buildFallbackKey(r.eduDate, r.eduType, r.content)] =
      true;
  }

  function isAlreadyImported(lg: SafetyEduLogLite): boolean {
    if (existingSourceMap[lg.id]) return true;
    const mappedType = mapSafetyEduTypeLabel(lg.edu_type);
    const content = (lg.doc_subject || "").trim() || mappedType;
    return Boolean(
      existingFallbackMap[buildFallbackKey(lg.edu_date, mappedType, content)]
    );
  }

  const matchesTypeAndSearch = (lg: SafetyEduLogLite): boolean => {
    if (typeFilter === "정기") {
      if (lg.edu_type !== "정기" && lg.edu_type !== "월별") return false;
    } else if (typeFilter && lg.edu_type !== typeFilter) {
      return false;
    }

    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    const mappedType = mapSafetyEduTypeLabel(lg.edu_type).toLowerCase();
    return (
      (lg.doc_subject || "").toLowerCase().indexOf(q) !== -1 ||
      (lg.instructor_name || "").toLowerCase().indexOf(q) !== -1 ||
      (lg.edu_place || "").toLowerCase().indexOf(q) !== -1 ||
      (lg.edu_date || "").toLowerCase().indexOf(q) !== -1 ||
      mappedType.indexOf(q) !== -1
    );
  };

  const filteredLogs = logs.filter((lg) => {
    if (hasPeriod && onlyPeriod) {
      if ((lg.edu_date || "") < periodStart || (lg.edu_date || "") > periodEnd) {
        return false;
      }
    }
    return matchesTypeAndSearch(lg);
  });

  const outsidePeriodCount =
    hasPeriod && onlyPeriod
      ? logs.filter(
          (lg) =>
            matchesTypeAndSearch(lg) &&
            ((lg.edu_date || "") < periodStart ||
              (lg.edu_date || "") > periodEnd)
        ).length
      : 0;

  const selectableFiltered = filteredLogs.filter((lg) => !isAlreadyImported(lg));
  const selectedLogs = logs.filter(
    (lg) => Boolean(selectedIds[lg.id]) && !isAlreadyImported(lg)
  );
  const allSelectableChecked =
    selectableFiltered.length > 0 &&
    selectableFiltered.every((lg) => Boolean(selectedIds[lg.id]));

  function toggleRow(id: string) {
    setSelectedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }

  function toggleAllSelectable() {
    if (allSelectableChecked) {
      const next = { ...selectedIds };
      for (let i = 0; i < selectableFiltered.length; i++) {
        delete next[selectableFiltered[i].id];
      }
      setSelectedIds(next);
    } else {
      const next = { ...selectedIds };
      for (let i = 0; i < selectableFiltered.length; i++) {
        next[selectableFiltered[i].id] = true;
      }
      setSelectedIds(next);
    }
  }

  function handleConfirmImport() {
    if (selectedLogs.length === 0) return;
    const sorted = [...selectedLogs].sort((a, b) =>
      (a.edu_date || "").localeCompare(b.edu_date || "")
    );
    const converted = sorted.map(convertLogToResultRow);
    onImport(converted);
    onClose();
  }

  return (
    <div
      className="no-print"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1450,
        background: "rgba(15, 23, 42, 0.62)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 14,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 920,
          maxHeight: "88vh",
          background: "#ffffff",
          borderRadius: 14,
          boxShadow: "0 20px 44px rgba(15, 23, 42, 0.28)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* 헤더 */}
        <div
          style={{
            padding: "14px 18px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            background: "#f8fafc",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <b style={{ fontSize: 16, color: "#0f172a" }}>
                📥 안전보건 법정교육 실시 데이터 가져오기
              </b>
              {lockedPartner && (
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 800,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: "#dbeafe",
                    color: "#1d4ed8",
                  }}
                >
                  🏢 {lockedPartner} 전용
                </span>
              )}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              저장된 교육일지 목록에서 필요한 내역을 체크해 [선택 내역 불러오기]를
              누르면 나-1 표에 자동으로 추가됩니다.
            </div>
          </div>
          <button
            type="button"
            className="btn secondary"
            onClick={onClose}
            style={{ padding: "5px 11px", fontSize: 12.5, fontWeight: 700 }}
          >
            닫기 (ESC)
          </button>
        </div>

        {/* 필터 바 */}
        <div
          style={{
            padding: "10px 18px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
            background: "#ffffff",
          }}
        >
          {!lockedPartner && (
            <select
              className="input"
              value={selectedPartner}
              onChange={(e) => setSelectedPartner(e.target.value)}
              style={{
                width: 140,
                padding: "5px 8px",
                fontSize: 12.5,
                fontWeight: 700,
              }}
            >
              <option value="">업체 선택</option>
              {EVAL_PARTNERS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}

          {hasPeriod && (
            <div style={{ display: "inline-flex", gap: 4 }}>
              <button
                type="button"
                onClick={() => setOnlyPeriod(true)}
                style={{
                  padding: "5px 10px",
                  borderRadius: 7,
                  border: onlyPeriod
                    ? "1.5px solid #0284c7"
                    : "1px solid #cbd5e1",
                  background: onlyPeriod ? "#e0f2fe" : "#f8fafc",
                  color: onlyPeriod ? "#0369a1" : "#475569",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                평가 기간 ({periodStart} ~ {periodEnd})
              </button>
              <button
                type="button"
                onClick={() => setOnlyPeriod(false)}
                style={{
                  padding: "5px 10px",
                  borderRadius: 7,
                  border: !onlyPeriod
                    ? "1.5px solid #0284c7"
                    : "1px solid #cbd5e1",
                  background: !onlyPeriod ? "#e0f2fe" : "#f8fafc",
                  color: !onlyPeriod ? "#0369a1" : "#475569",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                전체 기간
              </button>
            </div>
          )}

          <select
            className="input"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            style={{ width: 155, padding: "5px 8px", fontSize: 12.5 }}
          >
            {EDU_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            className="input"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="주제·강사·장소·일자 검색"
            style={{
              flex: "1 1 180px",
              minWidth: 160,
              padding: "5px 9px",
              fontSize: 12.5,
            }}
          />
        </div>

        {/* 목록 영역 */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "12px 18px",
            background: "#ffffff",
          }}
        >
          {errorMsg && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                background: "#fef2f2",
                border: "1px solid #fca5a5",
                color: "#dc2626",
                fontSize: 13,
                fontWeight: 700,
                marginBottom: 10,
              }}
            >
              ⚠️ {errorMsg}
            </div>
          )}

          {!activePartner ? (
            <div
              style={{
                padding: "36px 16px",
                textAlign: "center",
                color: "#64748b",
                fontSize: 13.5,
                border: "1px dashed #cbd5e1",
                borderRadius: 10,
              }}
            >
              조회할 협력업체를 먼저 선택해 주세요.
            </div>
          ) : loading ? (
            <div
              style={{
                padding: "36px 16px",
                textAlign: "center",
                color: "#475569",
                fontSize: 13.5,
              }}
            >
              교육 실시 내역을 불러오는 중...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div
              style={{
                padding: "36px 16px",
                textAlign: "center",
                color: "#64748b",
                fontSize: 13,
                border: "1px dashed #cbd5e1",
                borderRadius: 10,
              }}
            >
              조건에 맞는 교육 실시 일지가 없습니다.
              {outsidePeriodCount > 0 && (
                <div style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setOnlyPeriod(false)}
                    style={{
                      padding: "5px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#0369a1",
                      borderColor: "#bae6fd",
                      background: "#f0f9ff",
                    }}
                  >
                    기간 외 저장 내역 {outsidePeriodCount}건 보기 (전체 기간)
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 8,
                  fontSize: 12.5,
                }}
              >
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontWeight: 800,
                    color: "#0f172a",
                    cursor: selectableFiltered.length > 0 ? "pointer" : "default",
                  }}
                >
                  <input
                    type="checkbox"
                    disabled={selectableFiltered.length === 0}
                    checked={allSelectableChecked}
                    onChange={toggleAllSelectable}
                  />
                  미등록 내역 전체 선택 ({selectableFiltered.length}건)
                </label>

                <span className="muted">
                  조회 {filteredLogs.length}건
                  {outsidePeriodCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setOnlyPeriod(false)}
                      style={{
                        marginLeft: 8,
                        background: "none",
                        border: "none",
                        color: "#0369a1",
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: "pointer",
                        textDecoration: "underline",
                        padding: 0,
                      }}
                    >
                      기간 외 {outsidePeriodCount}건 더 보기
                    </button>
                  )}
                </span>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 12.2,
                    minWidth: 720,
                  }}
                >
                  <thead>
                    <tr style={{ background: "#f1f5f9" }}>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 44,
                        }}
                      >
                        선택
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 96,
                        }}
                      >
                        교육 일자
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 112,
                        }}
                      >
                        교육 구분
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 8px",
                          textAlign: "left",
                        }}
                      >
                        교육 주제 / 장소
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 78,
                        }}
                      >
                        시간
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 94,
                        }}
                      >
                        강사
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 92,
                        }}
                      >
                        참석 / 서명
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((lg) => {
                      const imported = isAlreadyImported(lg);
                      const checked = Boolean(selectedIds[lg.id]) && !imported;
                      const attList = Array.isArray(lg.attendees)
                        ? lg.attendees
                        : [];
                      const signedCnt = attList.filter((a) =>
                        Boolean(a && a.signDataUrl)
                      ).length;
                      const mappedType = mapSafetyEduTypeLabel(lg.edu_type);
                      const hoursLabel = extractHoursLabel(lg.edu_duration);

                      return (
                        <tr
                          key={lg.id}
                          onClick={() => {
                            if (!imported) toggleRow(lg.id);
                          }}
                          style={{
                            background: imported
                              ? "#f8fafc"
                              : checked
                              ? "#eff6ff"
                              : "#ffffff",
                            opacity: imported ? 0.6 : 1,
                            cursor: imported ? "default" : "pointer",
                          }}
                        >
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {imported ? (
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  color: "#15803d",
                                  background: "#dcfce7",
                                  padding: "2px 5px",
                                  borderRadius: 5,
                                  whiteSpace: "nowrap",
                                }}
                              >
                                추가됨
                              </span>
                            ) : (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleRow(lg.id)}
                              />
                            )}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                              whiteSpace: "nowrap",
                              fontWeight: 700,
                            }}
                          >
                            {lg.edu_date}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                            }}
                          >
                            <span
                              style={{
                                display: "inline-block",
                                fontSize: 11,
                                fontWeight: 800,
                                padding: "2px 7px",
                                borderRadius: 999,
                                background: "#dbeafe",
                                color: "#1d4ed8",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {mappedType}
                            </span>
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 8px",
                            }}
                          >
                            <div style={{ fontWeight: 700, color: "#0f172a" }}>
                              {lg.doc_subject || mappedType}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: "#64748b",
                                marginTop: 2,
                              }}
                            >
                              {lg.edu_place ? `장소: ${lg.edu_place}` : ""}
                              {lg.edu_place && lg.partner_name !== activePartner
                                ? " · "
                                : ""}
                              {lg.partner_name !== activePartner
                                ? lg.partner_name
                                : ""}
                            </div>
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {hoursLabel || "-"}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                            }}
                          >
                            {lg.instructor_name || "-"}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {attList.length}명
                            {attList.length > 0 && (
                              <span
                                style={{
                                  display: "block",
                                  fontSize: 10.5,
                                  color:
                                    signedCnt === attList.length
                                      ? "#15803d"
                                      : "#64748b",
                                }}
                              >
                                서명 {signedCnt}/{attList.length}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* 하단 실행 바 */}
        <div
          style={{
            padding: "12px 18px",
            borderTop: "1px solid #e2e8f0",
            background: "#f8fafc",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 13, color: "#334155" }}>
            선택됨: <b style={{ color: "#1d4ed8" }}>{selectedLogs.length}건</b>
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn secondary"
              onClick={onClose}
              style={{ fontWeight: 700 }}
            >
              취소
            </button>
            <button
              type="button"
              className="btn"
              disabled={selectedLogs.length === 0}
              onClick={handleConfirmImport}
              style={{
                background: "#0f766e",
                borderColor: "#0f766e",
                fontWeight: 800,
              }}
            >
              선택한 {selectedLogs.length}건 불러오기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}