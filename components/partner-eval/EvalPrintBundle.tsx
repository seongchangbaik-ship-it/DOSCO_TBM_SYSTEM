"use client";

import React from "react";
import {
  EVAL_ITEMS,
  EVAL_PLANT_LABELS,
  EVAL_SECTIONS,
  EvalCampaignRow,
  EvalCheckEntry,
  EvalCheckStatus,
EVAL_RISK_SOURCE_CODES,
EvalDocKind,
  EvalDocPayloads,
  EvalItemAttachment,
  EvalPlantKey,
  EvalSharedFileEntry,
  calculateEvalProgress,
  createDefaultActivityLogDoc,
  createDefaultAppointmentDoc,
  createDefaultEduPlanDoc,
  createDefaultEduResultDoc,
  createDefaultEmergencyDoc,
  createDefaultEmergencyEduDoc,
DEFAULT_POLICY_MOTTO_LINE1,
  DEFAULT_POLICY_MOTTO_LINE2,
  buildDefaultPolicyStatement,
  createDefaultOrgChartDoc,
  createDefaultPolicyDoc,
createDefaultPpeDoc,
  createDefaultSiteInspectionDoc,
  getDefaultDutyForRole,
  shouldSkipWriteFormOnPrint,
} from "@/lib/partnerEvalConfig";
import { PatrolSummaryResponse } from "@/components/partner-eval/EvalLinkedModules";
import EduPlanPrintSheets from "@/components/partner-eval/EduPlanPrintSheets";
import { resolveEmergencyOrgTree } from "@/components/partner-eval/EmergencyOrgForm111";
import EduResultPrintSheets from "@/components/partner-eval/EduResultPrintSheets";
import TbmPrintSheets from "@/components/partner-eval/TbmPrintSheets";
import PpeLedgerPrintSheets from "@/components/partner-eval/PpeLedgerPrintSheets";
import {
  MachineryLedgerPrintSheets,
  type EvalMachineryItem,
} from "@/lib/partnerEvalMachinery";

interface EvalPrintBundleProps {
  campaign: EvalCampaignRow;
  partner: string;
  plant: EvalPlantKey;
  ceoName: string;
  submittedAt: string | null;
  checkStatuses: Record<string, EvalCheckEntry>;
  docPayloads: EvalDocPayloads;
  includeCover: boolean;
  includeChecklist: boolean;
  includeDocs: boolean;
  ppeExtraBlankRows: number;
  includeActivityLog?: boolean;
  includePatrolSummary?: boolean;
patrolSummary?: PatrolSummaryResponse | null;
sharedFilesByCode?: Record<string, EvalSharedFileEntry[]>;
  onlyCode?: string;
  machineryItems?: EvalMachineryItem[];
}

const SHEET_BASE_STYLE: React.CSSProperties = {
  background: "#ffffff",
  color: "#0f172a",
  width: "210mm",
  maxWidth: "100%",
  margin: "0 auto 18px auto",
  padding: "14mm 13mm",
  boxSizing: "border-box",
  borderRadius: 6,
  border: "1px solid #cbd5e1",
  boxShadow: "0 4px 16px rgba(15, 23, 42, 0.14)",
  fontSize: 11.5,
  lineHeight: 1.45,
};

const DOC_HEADER_STYLE: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-end",
  borderBottom: "2px solid #0f172a",
  paddingBottom: 7,
  marginBottom: 12,
  gap: 8,
};

const TABLE_STYLE: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 10.8,
  lineHeight: 1.38,
};

const TH_STYLE: React.CSSProperties = {
  border: "1px solid #0f172a",
  background: "#f1f5f9",
  padding: "5px 6px",
  fontWeight: 800,
  textAlign: "center",
  color: "#0f172a",
};

const TD_STYLE: React.CSSProperties = {
  border: "1px solid #0f172a",
  padding: "5px 6px",
  verticalAlign: "middle",
  color: "#0f172a",
  wordBreak: "keep-all",
};

function formatKoreanDate(ymd: string | null | undefined): string {
  if (!ymd) return "____년 __월 __일";
  const parts = ymd.split("-");
  if (parts.length !== 3) return ymd;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return ymd;
  return `${y}년 ${m}월 ${d}일`;
}

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return "제출 전 (임시저장본)";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function getKindShortLabel(kind: EvalDocKind): string {
  if (kind === "write") return "작성·출력";
  if (kind === "link_check") return "연동+체크";
  if (kind === "photo_log_check") return "사진일지/체크";
  if (kind === "patrol_check") return "순회자동+체크";
  if (kind === "file_check") return "위평자료+체크";
  return "보유 체크";
}

function getStatusPrintStyle(status: EvalCheckStatus): React.CSSProperties {
  if (status === "보유") {
    return { background: "#dcfce7", color: "#15803d", fontWeight: 800 };
  }
  if (status === "미보유") {
    return { background: "#fee2e2", color: "#dc2626", fontWeight: 800 };
  }
  if (status === "해당없음") {
    return { background: "#f1f5f9", color: "#334155", fontWeight: 700 };
  }
  return { background: "#fef3c7", color: "#b45309", fontWeight: 700 };
}

function renderHighlightedKeywords(
  text: string,
  rules: { token: string; color: string }[]
): React.ReactNode {
  if (!text) return null;
  const escaped = rules.map((r) =>
    r.token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  );
  const regex = new RegExp(`(${escaped.join("|")})`, "g");
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    for (let i = 0; i < rules.length; i++) {
      if (part === rules[i].token) {
        return (
          <span
            key={`hl_${idx}`}
            style={{ color: rules[i].color, fontWeight: 900 }}
          >
            {part}
          </span>
        );
      }
    }
    return <React.Fragment key={`tx_${idx}`}>{part}</React.Fragment>;
  });
}

function DocHeader({
  title,
  companyLabel,
}: {
  codeLabel?: string;
  title: string;
  companyLabel: string;
  campaignTitle?: string;
}) {
  return (
    <div style={DOC_HEADER_STYLE}>
      <h2
        style={{
          margin: 0,
          fontSize: 18,
          fontWeight: 900,
          color: "#0f172a",
          letterSpacing: "0.5px",
        }}
      >
        {title}
      </h2>
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: "#334155",
          textAlign: "right",
          whiteSpace: "nowrap",
        }}
      >
        {companyLabel}
      </div>
    </div>
  );
}

export default function EvalPrintBundle({
  campaign,
  partner,
  plant,
  ceoName,
  submittedAt,
  checkStatuses,
  docPayloads,
  includeCover,
  includeChecklist,
  includeDocs,
  ppeExtraBlankRows,
  includeActivityLog = true,
  includePatrolSummary = true,
patrolSummary = null,
sharedFilesByCode = {},
  onlyCode,
  machineryItems = [],
}: EvalPrintBundleProps) {
  const progress = calculateEvalProgress(checkStatuses);
  const plantLabel =
    plant === "전체" ? "전 공장 (업체 통합 1세트)" : EVAL_PLANT_LABELS[plant];
  const companyDisplay = partner || "(업체명 미지정)";

  let heldCount = 0;
  let missingCount = 0;
  let naCount = 0;
  let pendingCount = 0;
  for (const item of EVAL_ITEMS) {
    const st = checkStatuses[item.code]?.status ?? item.defaultStatus;
    if (st === "보유") heldCount += 1;
    else if (st === "미보유") missingCount += 1;
    else if (st === "해당없음") naCount += 1;
    else pendingCount += 1;
  }

  // 앞 페이지 출력 여부에 따라 page-break-before 자동 계산
  let hasPriorPage = false;
  function nextSheetClass(extraClass = ""): string {
    const cls = ["print-sheet"];
    if (extraClass) cls.push(extraClass);
    if (hasPriorPage) cls.push("page-break-before");
    hasPriorPage = true;
    return cls.join(" ");
  }

  const policyDoc =
    docPayloads["1.1"] || createDefaultPolicyDoc(partner, ceoName);
  const eduPlanDoc =
    docPayloads["1.2"] || createDefaultEduPlanDoc(campaign.eval_year);
const appointmentDoc =
    docPayloads["2.1"] || createDefaultAppointmentDoc(campaign.eval_year);
  const orgChartDoc =
    docPayloads["2.2"] || createDefaultOrgChartDoc(partner, ceoName);
  const eduResultDoc = docPayloads["4.1"] || createDefaultEduResultDoc();
  const siteInspectionDoc =
    docPayloads["7.2"] || createDefaultSiteInspectionDoc();
  const emergencyDoc = docPayloads["11.1"] || createDefaultEmergencyDoc();
  const emergencyEduDoc = docPayloads["11.2"] || createDefaultEmergencyEduDoc();
  const ppeDoc = docPayloads["15.1"] || createDefaultPpeDoc();
const activityLogDoc = docPayloads["6.1"] || createDefaultActivityLogDoc();
  const tbmRefs =
    includeActivityLog && (!onlyCode || onlyCode === "6.1")
      ? [...(activityLogDoc.tbmRefs || [])].sort((a, b) =>
          (a.date || "").localeCompare(b.date || "")
        )
      : [];
  const activityEntries =
    includeActivityLog && (!onlyCode || onlyCode === "6.1")
      ? activityLogDoc.entries || []
      : [];
const shouldPrintPatrol = Boolean(
    includePatrolSummary && !onlyCode && patrolSummary?.ok
  );
  const showDoc = (code: string) =>
    includeDocs &&
    (!onlyCode || onlyCode === code) &&
    !shouldSkipWriteFormOnPrint(code, docPayloads);
  const patrolItems = patrolSummary?.items || [];
  const patrolTotal = patrolSummary?.total_count ?? patrolItems.length;
  const patrolCompleted = patrolSummary?.completed_count ?? 0;
  const patrolRate =
    patrolTotal > 0 ? Math.round((patrolCompleted / patrolTotal) * 100) : 100;

  const riskFileNames: string[] = [];
  for (let i = 0; i < EVAL_RISK_SOURCE_CODES.length; i++) {
    const fc = EVAL_RISK_SOURCE_CODES[i];
    const fl = sharedFilesByCode[fc] || [];
    for (let j = 0; j < fl.length; j++) {
      riskFileNames.push(fl[j].name);
    }
  }
  const attachedFileNotes: string[] =
    riskFileNames.length > 0
      ? [`나-4 위험성평가 (${riskFileNames.join(", ")})`]
      : [];

const effectivePpeBlankRows = Math.max(0, Math.min(20, ppeExtraBlankRows));
  const aptBlankCount = appointmentDoc.rows.length === 0 ? 5 : 0;
  const siteInspSheets = Array.isArray(siteInspectionDoc.monthlySheets)
    ? siteInspectionDoc.monthlySheets
    : [];
  const siteInspBlankCount =
    siteInspSheets.length === 0 && siteInspectionDoc.rows.length === 0 ? 6 : 0;
  const emEduBlankCount = emergencyEduDoc.rows.length === 0 ? 6 : 0;

  const today = new Date();
  const todayYmd = `${today.getFullYear()}-${String(
    today.getMonth() + 1
  ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

const RISK_SUB_CODES: Record<string, string> = {
    "8.1_participation": "나-4 · 9번 전 사원 참여 증빙",
    "8.1_findings": "나-4 · 10번 개선사항 도출 증빙",
    "8.1_execution": "나-4 · 11번 개선실행계획 이행 증빙",
  };
  const RISK_SUB_CODE_KEYS = Object.keys(RISK_SUB_CODES);

  const CHECK_ONLY_CODES = [
    "3.1",
    "8.1",
    ...RISK_SUB_CODE_KEYS,
    "12.2",
    "13.1",
    "14.1",
    "16.1",
    "17.1",
    "17.2",
  ];
  const itemAttachmentsMap = docPayloads.itemAttachments || {};

  function getItemPhotos(code: string): EvalItemAttachment[] {
    const list = itemAttachmentsMap[code];
    return Array.isArray(list) ? list : [];
  }

function showItemPhotos(code: string): boolean {
    if (onlyCode) {
      if (onlyCode === code) return true;
      if (code === "8.1" && RISK_SUB_CODE_KEYS.indexOf(onlyCode) !== -1) {
        return false;
      }
      return false;
    }
    if (code === "6.1") return includeActivityLog;
    return includeDocs;
  }

  function renderItemPhotoSheets(code: string): React.ReactNode {
    if (!showItemPhotos(code)) return null;
    const list = getItemPhotos(code);
    if (list.length === 0) return null;

const itemDef = EVAL_ITEMS.find((it) => it.code === code);
    const labelText = RISK_SUB_CODES[code]
      ? RISK_SUB_CODES[code]
      : itemDef
      ? `${itemDef.displayNo} ${itemDef.title}`
      : code;

    type SheetGroup =
      | { kind: "images"; items: EvalItemAttachment[] }
      | { kind: "pdf"; item: EvalItemAttachment; pageUrl: string; pageNo: number; total: number };

    const groups: SheetGroup[] = [];
    let pendingImages: EvalItemAttachment[] = [];

const imgsPerPage = code === "6.1" ? 1 : 2;
    const flushImages = () => {
      for (let i = 0; i < pendingImages.length; i += imgsPerPage) {
        groups.push({
          kind: "images",
          items: pendingImages.slice(i, i + imgsPerPage),
        });
      }
      pendingImages = [];
    };

    for (let i = 0; i < list.length; i++) {
      const att = list[i];
      if (!att.pages || att.pages.length === 0) continue;
      if (att.fileType === "pdf") {
        flushImages();
        for (let p = 0; p < att.pages.length; p++) {
          groups.push({
            kind: "pdf",
            item: att,
            pageUrl: att.pages[p],
            pageNo: p + 1,
            total: att.pages.length,
          });
        }
      } else {
        pendingImages.push(att);
      }
    }
    flushImages();

    if (groups.length === 0) return null;

    return groups.map((group, gIdx) => {
      if (group.kind === "pdf") {
        return (
          <section
            key={`ip_pdf_${code}_${group.item.id}_${group.pageNo}`}
            className={nextSheetClass()}
            style={{
              ...SHEET_BASE_STYLE,
              padding: "7mm 8mm",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            <div
              style={{
                width: "100%",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 9.8,
                color: "#334155",
                borderBottom: "1.5px solid #0f172a",
                paddingBottom: 4,
                marginBottom: 6,
                gap: 8,
              }}
            >
              <b style={{ wordBreak: "keep-all" }}>
                [{labelText}] {group.item.caption || group.item.name}
                {group.total > 1 ? ` (${group.pageNo} / ${group.total})` : ""}
              </b>
              <span style={{ whiteSpace: "nowrap", fontWeight: 700 }}>
                {companyDisplay}
              </span>
            </div>
            <img
              src={group.pageUrl}
              alt={`${labelText} 첨부 ${group.pageNo}`}
              style={{
                width: "100%",
                maxHeight: "242mm",
                objectFit: "contain",
                display: "block",
                margin: "0 auto",
              }}
            />
          </section>
        );
      }

const isSingle = group.items.length === 1;
      const isMainEvidenceSheet =
        CHECK_ONLY_CODES.indexOf(code) !== -1 ||
        shouldSkipWriteFormOnPrint(code, docPayloads) ||
        (code === "6.1" &&
          tbmRefs.length === 0 &&
          activityEntries.length === 0);
      return (
        <section
          key={`ip_img_${code}_${gIdx}`}
          className={nextSheetClass()}
          style={{
            ...SHEET_BASE_STYLE,
            padding: "10mm 11mm",
          }}
        >
          <DocHeader
            title={
              isMainEvidenceSheet ? labelText : `${labelText} — 첨부 사진`
            }
            companyLabel={companyDisplay}
          />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            {group.items.map((att) => (
              <div
                key={`ip_one_${att.id}`}
                className="avoid-break"
                style={{
                  border: "1px solid #0f172a",
                  borderRadius: 4,
                  padding: 8,
                  textAlign: "center",
                  background: "#ffffff",
                }}
              >
                <img
                  src={att.pages[0]}
                  alt={att.caption || att.name}
                  style={{
                    width: "100%",
                    maxHeight: isSingle
                      ? att.caption
                        ? "210mm"
                        : "225mm"
                      : att.caption
                      ? "104mm"
                      : "110mm",
                    objectFit: "contain",
                    display: "block",
                    margin: "0 auto",
                  }}
                />
                {att.caption && (
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 10.8,
                      fontWeight: 700,
                      color: "#1e293b",
                    }}
                  >
                    {att.caption}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    });
  }

const hasAnyItemPhotos =
    EVAL_ITEMS.some(
      (it) => showItemPhotos(it.code) && getItemPhotos(it.code).length > 0
    ) ||
    RISK_SUB_CODE_KEYS.some(
      (k) => showItemPhotos(k) && getItemPhotos(k).length > 0
    );

if (onlyCode === "13.1_machinery") {
  return (
    <MachineryLedgerPrintSheets
      items={machineryItems}
      partner={partner}
      plant={plant}
      sheetBaseStyle={SHEET_BASE_STYLE}
      pageBreakClass="page-break-before"
    />
  );
}

if (
    onlyCode === "6.1" &&
    tbmRefs.length === 0 &&
    activityEntries.length === 0 &&
    getItemPhotos("6.1").length === 0
  ) {
    return (
      <div
        style={{
          ...SHEET_BASE_STYLE,
          textAlign: "center",
          padding: "48px 20px",
          color: "#475569",
          fontSize: 13.5,
          fontWeight: 700,
        }}
      >
        등록된 TBM 일지 · 첨부 파일 · 활동 일지가 없습니다.
        <br />
        <span style={{ fontSize: 12, fontWeight: 400, color: "#64748b" }}>
          작성 화면에서 [TBM 현황 불러오기], [파일 첨부], [활동일지 작성하기]로 등록한 뒤 다시 미리보기를 확인해 주세요.
        </span>
      </div>
    );
  }

if (
    onlyCode &&
    (CHECK_ONLY_CODES.indexOf(onlyCode) !== -1 ||
      docPayloads.docSubmitModes?.[onlyCode] === "attachment") &&
    getItemPhotos(onlyCode).length === 0
  ) {
    return (
      <div
        style={{
          ...SHEET_BASE_STYLE,
          textAlign: "center",
          padding: "48px 20px",
          color: "#475569",
          fontSize: 13.5,
          fontWeight: 700,
        }}
      >
        이 항목에 첨부된 사진·증빙 자료가 없습니다.
        <br />
        <span style={{ fontSize: 12, fontWeight: 400, color: "#64748b" }}>
          작성 화면 하단의 [사진 · 증빙 자료 첨부]에서 사진을 올린 뒤 다시 미리보기를 확인해 주세요.
        </span>
      </div>
    );
  }

if (
    !includeCover &&
    !includeChecklist &&
    !includeDocs &&
    tbmRefs.length === 0 &&
    activityEntries.length === 0 &&
    !shouldPrintPatrol &&
    !hasAnyItemPhotos
  ) {
    return (
      <div
        style={{
          ...SHEET_BASE_STYLE,
          textAlign: "center",
          padding: "40px 20px",
        }}
      >
        출력할 항목이 선택되지 않았습니다. 상단 옵션에서 최소 1개 이상 체크해 주세요.
      </div>
    );
  }

  return (
    <div>
{/* ========== 1. 표지 ========== */}
      {includeCover && !onlyCode && (
        <section
          className={nextSheetClass("eval-cover-sheet")}
          style={{
            ...SHEET_BASE_STYLE,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
<div>

            <div style={{ textAlign: "center", marginTop: 42, marginBottom: 34 }}>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 800,
                  color: "#475569",
                  letterSpacing: "1px",
                  marginBottom: 10,
                }}
              >
                협력업체 안전보건 반기평가 제출 서류
              </div>
              <h1
                style={{
                  margin: 0,
                  fontSize: 27,
                  fontWeight: 900,
                  color: "#0f172a",
                  lineHeight: 1.32,
                  wordBreak: "keep-all",
                }}
              >
                {campaign.title}
              </h1>
              <div
                style={{
                  display: "inline-block",
                  marginTop: 18,
                  padding: "8px 26px",
                  border: "2px solid #0f172a",
                  borderRadius: 6,
                  fontSize: 22,
                  fontWeight: 900,
                  background: "#f8fafc",
                }}
              >
                {companyDisplay}
              </div>
            </div>

            <table style={{ ...TABLE_STYLE, fontSize: 12.2, marginBottom: 22 }}>
              <tbody>
                <tr>
                  <th style={{ ...TH_STYLE, width: "28%", padding: "9px 10px" }}>
                    협력사명
                  </th>
                  <td style={{ ...TD_STYLE, padding: "9px 12px", fontWeight: 800 }}>
                    {companyDisplay}
                  </td>
                </tr>
                <tr>
                  <th style={{ ...TH_STYLE, padding: "9px 10px" }}>제출 구분</th>
                  <td style={{ ...TD_STYLE, padding: "9px 12px" }}>{plantLabel}</td>
                </tr>
                <tr>
                  <th style={{ ...TH_STYLE, padding: "9px 10px" }}>대표자</th>
                  <td style={{ ...TD_STYLE, padding: "9px 12px" }}>
                    {ceoName || policyDoc.ceoName || "(기재)"}
                  </td>
                </tr>
                <tr>
                  <th style={{ ...TH_STYLE, padding: "9px 10px" }}>평가 기간</th>
                  <td style={{ ...TD_STYLE, padding: "9px 12px" }}>
                    {campaign.period_start} ~ {campaign.period_end}
                  </td>
                </tr>
                <tr>
<th style={{ ...TH_STYLE, padding: "9px 10px" }}>
                    서류 점검 현황 ({EVAL_ITEMS.length}종)
                  </th>
                  <td style={{ ...TD_STYLE, padding: "9px 12px" }}>
                    <b>
                      완료 {progress.completedCount} / {progress.totalCount}건 (
                      {progress.pct}%)
                    </b>
                    <span style={{ marginLeft: 10, fontSize: 11, color: "#334155" }}>
                      [보유 {heldCount} · 해당없음 {naCount} · 미보유{" "}
                      {missingCount} · 미작성 {pendingCount}]
                    </span>
                  </td>
                </tr>
                <tr>
                  <th style={{ ...TH_STYLE, padding: "9px 10px" }}>
                    최종 제출 일시
                  </th>
                  <td style={{ ...TD_STYLE, padding: "9px 12px" }}>
                    {formatDateTimeShort(submittedAt)}
                  </td>
                </tr>
              </tbody>
            </table>

            <div
              style={{
                fontWeight: 800,
                fontSize: 12.5,
                marginBottom: 6,
                color: "#0f172a",
              }}
            >
              ■ 평가 영역별 서류 준비 현황
            </div>
            <table style={{ ...TABLE_STYLE, fontSize: 11.5 }}>
              <thead>
                <tr>
                  <th style={{ ...TH_STYLE, width: "44%" }}>평가 영역</th>
                  <th style={{ ...TH_STYLE, width: "16%" }}>배점</th>
                  <th style={{ ...TH_STYLE, width: "20%" }}>완료 / 전체</th>
                  <th style={{ ...TH_STYLE, width: "20%" }}>이행률</th>
                </tr>
              </thead>
              <tbody>
                {EVAL_SECTIONS.map((sec) => {
                  const st = progress.bySection[sec.key];
                  const secPct =
                    st.total > 0
                      ? Math.round((st.completed / st.total) * 100)
                      : 0;
                  return (
                    <tr key={`cover_sec_${sec.key}`}>
                      <td style={{ ...TD_STYLE, padding: "7px 10px", fontWeight: 700 }}>
                        {sec.key}. {sec.label}
                      </td>
                      <td style={{ ...TD_STYLE, textAlign: "center" }}>
                        {sec.points}점
                      </td>
                      <td style={{ ...TD_STYLE, textAlign: "center" }}>
                        {st.completed} / {st.total}건
                      </td>
                      <td
                        style={{
                          ...TD_STYLE,
                          textAlign: "center",
                          fontWeight: 800,
                        }}
                      >
                        {secPct}%
                      </td>
                    </tr>
                  );
                })}
                <tr style={{ background: "#f8fafc", fontWeight: 800 }}>
                  <td style={{ ...TD_STYLE, textAlign: "center" }}>합계</td>
                  <td style={{ ...TD_STYLE, textAlign: "center" }}>100점</td>
                  <td style={{ ...TD_STYLE, textAlign: "center" }}>
                    {progress.completedCount} / {progress.totalCount}건
                  </td>
                  <td style={{ ...TD_STYLE, textAlign: "center" }}>
                    {progress.pct}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div
            style={{
              textAlign: "center",
              paddingTop: 22,
              borderTop: "1px solid #94a3b8",
            }}
          >
            <div style={{ fontSize: 12.5, marginBottom: 14, color: "#334155" }}>
              위와 같이 {campaign.title} 서류를 제출합니다.
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 14 }}>
              {formatKoreanDate(todayYmd)}
            </div>
            <div style={{ fontSize: 15, fontWeight: 900, color: "#0f172a" }}>
              {companyDisplay} &nbsp;&nbsp; 대표이사{" "}
              <span style={{ display: "inline-block", minWidth: 80 }}>
                {ceoName || policyDoc.ceoName || "____________"}
              </span>{" "}
              (서명 / 인)
            </div>
</div>
        </section>
      )}

{/* ========== 2. [별첨 1.] 총괄 체크리스트 (A4 1장 압축) ========== */}
      {includeChecklist && !onlyCode && (
        <section className={nextSheetClass()} style={SHEET_BASE_STYLE}>
<DocHeader
            codeLabel={`[제출 서류 목록 · ${EVAL_ITEMS.length}종]`}
            title="협력업체 반기평가 제출 서류 총괄 체크리스트"
            companyLabel={companyDisplay}
            campaignTitle={campaign.title}
          />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 10.2,
              color: "#334155",
              marginBottom: 6,
            }}
          >
            <span>
              평가기간: <b>{campaign.period_start} ~ {campaign.period_end}</b>
            </span>
            <span>
              보유 <b>{heldCount}</b> · 해당없음 <b>{naCount}</b> · 미보유{" "}
              <b>{missingCount}</b> · 미작성 <b>{pendingCount}</b> (진행률{" "}
              <b>{progress.pct}%</b>)
            </span>
          </div>

          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 9.6,
              lineHeight: 1.25,
            }}
          >
            <thead>
              <tr>
                <th style={{ ...TH_STYLE, padding: "4px 4px", width: "13%" }}>
                  영역
                </th>
                <th style={{ ...TH_STYLE, padding: "4px 3px", width: "6%" }}>
                  번호
                </th>
                <th
                  style={{
                    ...TH_STYLE,
                    padding: "4px 6px",
                    textAlign: "left",
                    width: "40%",
                  }}
                >
                  세부 제출 서류명
                </th>
                <th style={{ ...TH_STYLE, padding: "4px 3px", width: "12%" }}>
                  구분
                </th>
                <th style={{ ...TH_STYLE, padding: "4px 3px", width: "9%" }}>
                  상태
                </th>
                <th
                  style={{
                    ...TH_STYLE,
                    padding: "4px 5px",
                    textAlign: "left",
                    width: "20%",
                  }}
                >
                  비고
                </th>
              </tr>
            </thead>
            <tbody>
              {EVAL_SECTIONS.map((sec) => {
                const secItems = EVAL_ITEMS.filter(
                  (it) => it.section === sec.key
                );
                return secItems.map((item, idx) => {
                  const entry = checkStatuses[item.code];
                  const status: EvalCheckStatus =
                    entry?.status ?? item.defaultStatus;
                  return (
                    <tr key={`chk_${item.code}`}>
                      {idx === 0 && (
                        <td
                          rowSpan={secItems.length}
                          style={{
                            ...TD_STYLE,
                            padding: "4px 4px",
                            textAlign: "center",
                            fontWeight: 800,
                            background: "#f8fafc",
                            fontSize: 9.4,
                          }}
                        >
                          {sec.key}. {sec.label}
                          <br />({sec.points}점)
                        </td>
                      )}
<td
                        style={{
                          ...TD_STYLE,
                          padding: "3.5px 3px",
                          textAlign: "center",
                          fontWeight: 700,
                        }}
                      >
                        {item.displayNo || item.code}
                      </td>
                      <td style={{ ...TD_STYLE, padding: "3.5px 6px" }}>
                        {item.title}
                        {item.separateAttachAllowed && (
                          <span style={{ color: "#64748b", fontSize: 8.6 }}>
                            {" "}
                            (별도 첨부 가능)
                          </span>
                        )}
                      </td>
                      <td
                        style={{
                          ...TD_STYLE,
                          padding: "3.5px 3px",
                          textAlign: "center",
                          fontSize: 9,
                          color: "#334155",
                        }}
                      >
                        {getKindShortLabel(item.kind)}
                      </td>
                      <td
                        style={{
                          ...TD_STYLE,
                          padding: "3.5px 3px",
                          textAlign: "center",
                          ...getStatusPrintStyle(status),
                        }}
                      >
                        {status}
                      </td>
                      <td
                        style={{
                          ...TD_STYLE,
                          padding: "3.5px 5px",
                          fontSize: 9,
                          color: "#334155",
                          wordBreak: "break-word",
                        }}
                      >
                        {entry?.memo || ""}
                      </td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>

<div style={{ height: 6 }} />
        </section>
      )}

      {/* ========== 3. 직접 작성 서류 묶음 ========== */}
      {includeDocs && (
        <>
{/* 1.1 안전보건경영방침 */}
          {showDoc("1.1") && (() => {
            const policyCompany = policyDoc.companyName || companyDisplay;
            const motto1 =
              policyDoc.mottoLine1 !== undefined
                ? policyDoc.mottoLine1
                : DEFAULT_POLICY_MOTTO_LINE1;
            const motto2 =
              policyDoc.mottoLine2 !== undefined
                ? policyDoc.mottoLine2
                : DEFAULT_POLICY_MOTTO_LINE2;
            const statementText =
              policyDoc.policyStatement && policyDoc.policyStatement.trim()
                ? policyDoc.policyStatement
                : buildDefaultPolicyStatement(policyCompany);
const activeGoals = (policyDoc.goals || []).filter((g) => g.trim());
            const goalGap = activeGoals.length > 6 ? 9 : 12;

            return (
              <section
                className={nextSheetClass()}
                style={{ ...SHEET_BASE_STYLE, padding: "10mm" }}
              >
                <div
                  style={{
                    position: "relative",
                    border: "2.5px solid #1b365d",
                    padding: 4,
                    minHeight: "252mm",
                    boxSizing: "border-box",
                    background: "#ffffff",
                    display: "flex",
                  }}
                >
                  {/* 모서리 장식 라인 */}
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 34 34"
                    style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}
                    aria-hidden="true"
                  >
                    <line x1="0" y1="22" x2="22" y2="0" stroke="#1b365d" strokeWidth="1.4" />
                  </svg>
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 34 34"
                    style={{ position: "absolute", top: 0, right: 0, pointerEvents: "none" }}
                    aria-hidden="true"
                  >
                    <line x1="12" y1="0" x2="34" y2="22" stroke="#1b365d" strokeWidth="1.4" />
                  </svg>
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 34 34"
                    style={{ position: "absolute", bottom: 0, left: 0, pointerEvents: "none" }}
                    aria-hidden="true"
                  >
                    <line x1="0" y1="12" x2="22" y2="34" stroke="#1b365d" strokeWidth="1.4" />
                  </svg>
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 34 34"
                    style={{ position: "absolute", bottom: 0, right: 0, pointerEvents: "none" }}
                    aria-hidden="true"
                  >
                    <line x1="12" y1="34" x2="34" y2="12" stroke="#1b365d" strokeWidth="1.4" />
                  </svg>

                  <div
style={{
                      flex: 1,
                      border: "1px solid #475569",
                      padding: "12mm 11mm 10mm 11mm",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      boxSizing: "border-box",
                    }}
                  >
                    <div>
{/* 안전보건 목표 타이틀 + 네이비·골드 바 */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 14,
                          marginTop: 4,
                          marginBottom: 22,
                        }}
                      >
                        <div style={{ flex: 1, maxWidth: 120 }}>
                          <div style={{ height: 7, background: "#1b365d", borderRadius: 1 }} />
                          <div style={{ height: 2.5, background: "#d99b26", marginTop: 3 }} />
                        </div>
                        <h2
                          style={{
                            margin: 0,
                            fontSize: 34,
                            fontWeight: 900,
                            color: "#0f172a",
                            letterSpacing: "2.5px",
                            whiteSpace: "nowrap",
                          }}
                        >
                          안전보건 목표
                        </h2>
                        <div style={{ flex: 1, maxWidth: 120 }}>
                          <div style={{ height: 7, background: "#1b365d", borderRadius: 1 }} />
                          <div style={{ height: 2.5, background: "#d99b26", marginTop: 3 }} />
                        </div>
                      </div>

                      {/* 핵심 목표 강조 박스 */}
                      {(motto1.trim() || motto2.trim()) && (
                        <div
                          style={{
                            border: "1.5px solid #64748b",
                            borderRadius: 10,
                            background: "#f8fafc",
                            boxShadow:
                              "inset 0 0 0 3px #ffffff, inset 0 0 0 4.5px #cbd5e1",
                            padding: "16px 18px",
                            textAlign: "center",
                            marginBottom: 24,
                          }}
                        >
                          {motto1.trim() && (
                            <div
                              style={{
                                fontSize: 19,
                                fontWeight: 900,
                                color: "#0f172a",
                                lineHeight: 1.45,
                                wordBreak: "keep-all",
                              }}
                            >
                              {renderHighlightedKeywords(motto1, [
                                { token: "재해없는", color: "#dc2626" },
                                { token: "행복하고 건강한", color: "#1d4ed8" },
                              ])}
                            </div>
                          )}
                          {motto2.trim() && (
                            <div
                              style={{
                                fontSize: 19,
                                fontWeight: 900,
                                color: "#0f172a",
                                lineHeight: 1.45,
                                marginTop: motto1.trim() ? 4 : 0,
                                wordBreak: "keep-all",
                              }}
                            >
                              {renderHighlightedKeywords(motto2, [
                                { token: "ZERO", color: "#16a34a" },
                              ])}
                            </div>
                          )}
                        </div>
                      )}

{/* 안전보건 경영방침 소제목 */}
                      <div style={{ textAlign: "center", marginBottom: 18 }}>
                        <div
                          style={{
                            fontSize: 30,
                            fontWeight: 900,
                            color: "#0f172a",
                            letterSpacing: "2px",
                            marginBottom: 8,
                          }}
                        >
                          안전보건 경영방침
                        </div>
                        <div
                          style={{
                            height: 4,
                            background: "#1b365d",
                            width: "82%",
                            margin: "0 auto",
                          }}
                        />
                        <div
                          style={{
                            height: 2,
                            background: "#d99b26",
                            width: "52%",
                            margin: "2.5px auto 0 auto",
                          }}
                        />
                      </div>

                      {/* 방침 본문 크림 박스 */}
                      <div
                        style={{
                          background: "#faf5ea",
                          border: "1px solid #d9cbb2",
                          borderRadius: 8,
                          padding: "14px 18px",
                          fontSize: 13.5,
                          fontWeight: 700,
                          lineHeight: 1.75,
                          color: "#0f172a",
                          whiteSpace: "pre-wrap",
                          wordBreak: "keep-all",
                          marginBottom: 24,
                        }}
                      >
                        {renderHighlightedKeywords(statementText, [
                          { token: "안전보건 예방활동", color: "#dc2626" },
                        ])}
                      </div>

                      {/* 번호 배지형 세부 추진 방침 (01 ~ 06) */}
                      {activeGoals.length > 0 && (
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: goalGap,
                          }}
                        >
                          {activeGoals.map((goal, idx) => {
                            const numLabel =
                              idx + 1 < 10
                                ? `0${idx + 1}`
                                : String(idx + 1);
                            return (
                              <div
                                key={`pg_${idx}`}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 12,
                                  borderBottom: "1.5px solid #e5a957",
                                  paddingBottom: 6,
                                }}
                              >
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    width: 30,
                                    height: 30,
                                    borderRadius: 4,
                                    background: "#e5922e",
                                    color: "#ffffff",
                                    fontSize: 13.5,
                                    fontWeight: 900,
                                    flexShrink: 0,
                                  }}
                                >
                                  {numLabel}
                                </span>
                                <span
                                  style={{
                                    fontSize: 14,
                                    fontWeight: 800,
                                    color: "#0f172a",
                                    lineHeight: 1.4,
                                    wordBreak: "keep-all",
                                  }}
                                >
                                  {goal}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

{/* 하단 로고 · 일자 · 대표 서명 */}
                    <div
                      style={{
                        textAlign: "center",
                        paddingTop: 18,
                      }}
                    >
                      {policyDoc.logoDataUrl && (
                        <div style={{ marginBottom: 10 }}>
                          <img
                            src={policyDoc.logoDataUrl}
                            alt={`${policyCompany} 로고`}
                            style={{
                              maxHeight: 52,
                              maxWidth: 220,
                              objectFit: "contain",
                              display: "inline-block",
                              mixBlendMode: "multiply",
                            }}
                          />
                        </div>
                      )}
                      <div
                        style={{
                          fontSize: 14.5,
                          fontWeight: 700,
                          color: "#1e293b",
                          marginBottom: 12,
                        }}
                      >
                        {formatKoreanDate(policyDoc.effectiveDate)}
                      </div>
<div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "flex-end",
                          paddingRight: 18,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 18,
                            fontWeight: 900,
                            color: "#0f172a",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {policyCompany} &nbsp;&nbsp; 대표{" "}
                          {policyDoc.ceoName || ceoName || "________"}
                        </span>
                        <span
                          style={{
                            position: "relative",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            minWidth: 74,
                            marginLeft: 14,
                            padding: "0 2px",
                            fontSize: 16,
                            fontWeight: 700,
                            color: policyDoc.signatureDataUrl
                              ? "#94a3b8"
                              : "#334155",
                            whiteSpace: "nowrap",
                            overflow: "visible",
                          }}
                        >
                          <span>(</span>
                          <span>인</span>
                          <span>)</span>
                          {policyDoc.signatureDataUrl && (
                            <img
                              src={policyDoc.signatureDataUrl}
                              alt="대표자 서명"
                              style={{
                                position: "absolute",
                                left: "50%",
                                top: "50%",
                                transform: "translate(-50%, -50%)",
                                width: 112,
                                height: 48,
                                maxWidth: "none",
                                objectFit: "contain",
                                pointerEvents: "none",
                                mixBlendMode: "multiply",
                              }}
                            />
                          )}
                        </span>
                      </div>
                    </div>
</div>
                </div>
              </section>
            );
          })()}
          {renderItemPhotoSheets("1.1")}

{/* 1.2 연간 안전보건교육계획 (C안) */}
          {showDoc("1.2") && (() => {
            const priorPageExists = hasPriorPage;
            hasPriorPage = true;
            return (
              <EduPlanPrintSheets
                doc={eduPlanDoc}
                companyName={companyDisplay}
                ceoName={ceoName || policyDoc.ceoName || ""}
                evalYear={campaign.eval_year}
                hasPriorPage={priorPageExists}
                isSinglePreview={onlyCode === "1.2"}
                sheetBaseStyle={SHEET_BASE_STYLE}
              />
            );
          })()}
          {renderItemPhotoSheets("1.2")}

          {/* 2.1 안전보건관리 선임 현황 */}
          {showDoc("2.1") && (
          <section className={nextSheetClass()} style={SHEET_BASE_STYLE}>
            <DocHeader
              codeLabel="[별첨 2.1]"
              title="안전보건관리 선임 현황 (관리감독자 등)"
              companyLabel={companyDisplay}
              campaignTitle={campaign.title}
            />

<table style={TABLE_STYLE}>
              <thead>
                <tr>
                  <th style={{ ...TH_STYLE, width: "5%" }}>No</th>
                  <th style={{ ...TH_STYLE, width: "20%" }}>직책 / 선임 구분</th>
                  <th style={{ ...TH_STYLE, width: "10%" }}>성명</th>
                  <th style={{ ...TH_STYLE, width: "13%" }}>소속 / 라인</th>
                  <th style={{ ...TH_STYLE, width: "13%" }}>선임일</th>
                  <th style={{ ...TH_STYLE, width: "27%" }}>직무내용</th>
                  <th style={{ ...TH_STYLE, width: "12%" }}>비고</th>
                </tr>
              </thead>
              <tbody>
                {appointmentDoc.rows.map((row, idx) => (
                  <tr key={`pr_apt_${row.id}`}>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      {idx + 1}
                    </td>
                    <td style={{ ...TD_STYLE, fontWeight: 700, textAlign: "center" }}>
                      {row.role}
                    </td>
                    <td style={{ ...TD_STYLE, textAlign: "center", fontWeight: 700 }}>
                      {row.name}
                    </td>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      {row.department}
                    </td>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      {row.appointedDate}
                    </td>
                    <td style={TD_STYLE}>
                      {row.duty ?? getDefaultDutyForRole(row.role)}
                    </td>
                    <td style={TD_STYLE}>{row.note}</td>
                  </tr>
                ))}
                {Array.from({ length: aptBlankCount }).map((_, idx) => (
                  <tr key={`pr_apt_blank_${idx}`}>
                    <td style={{ ...TD_STYLE, textAlign: "center", height: 30 }}>
                      {idx + 1}
                    </td>
                    {Array.from({ length: 6 }).map((__, cIdx) => (
                      <td key={cIdx} style={{ ...TD_STYLE, height: 30 }} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

<div style={{ marginTop: 12, fontSize: 10.5, color: "#475569" }}>
              ※ 선임장 사본이 있는 경우 본 현황표 뒤에 첨부해 주세요.
            </div>
          </section>
          )}
          {renderItemPhotoSheets("2.1")}

{/* 2.2 안전보건관리 조직도 (관리감독자 1줄 자동 축소 배치) */}
          {showDoc("2.2") && (() => {
            const supCount = orgChartDoc.supervisors.length;
            const colPad =
              supCount <= 3
                ? 7
                : supCount === 4
                ? 5.5
                : supCount === 5
                ? 4
                : supCount === 6
                ? 3
                : supCount <= 8
                ? 2
                : 1.5;
            const cardPad =
              supCount <= 4
                ? "10px 10px"
                : supCount <= 6
                ? "8px 5px"
                : "6px 3px";
            const roleFs =
              supCount <= 4
                ? 10.8
                : supCount <= 6
                ? 9.6
                : supCount <= 8
                ? 8.5
                : 7.5;
            const nameFs =
              supCount <= 4
                ? 14
                : supCount <= 6
                ? 12.2
                : supCount <= 8
                ? 10.5
                : 9.2;
            const affFs =
              supCount <= 4
                ? 10.8
                : supCount <= 6
                ? 9.6
                : supCount <= 8
                ? 8.4
                : 7.4;
            const memPad =
              supCount <= 4
                ? "7px 8px"
                : supCount <= 6
                ? "6px 4px"
                : "5px 2px";
            const memFs =
              supCount <= 4
                ? 10.8
                : supCount <= 6
                ? 9.6
                : supCount <= 8
                ? 8.4
                : 7.4;
            const maxColW =
              supCount <= 3 ? 205 : supCount === 4 ? 180 : 160;

            return (
              <section className={nextSheetClass()} style={SHEET_BASE_STYLE}>
                <DocHeader
                  codeLabel="[별첨 2.2]"
                  title={orgChartDoc.title || "안전보건관리 조직도"}
                  companyLabel={companyDisplay}
                  campaignTitle={campaign.title}
                />

                <div
                  style={{
                    textAlign: "right",
                    fontSize: 11,
                    color: "#475569",
                    marginBottom: 18,
                  }}
                >
                  기준 / 개정 일자: <b>{orgChartDoc.updatedDate || "-"}</b>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    padding: "22px 8px",
                    border: "1px solid #cbd5e1",
                    borderRadius: 6,
                    background: "#ffffff",
                  }}
                >
                  {/* 대표이사(정중앙) + 우측 참모 */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr auto 1fr",
                      alignItems: "center",
                      width: "100%",
                    }}
                  >
                    <div />
                    <div
                      className="avoid-break"
                      style={{
                        border: "2.5px solid #0f172a",
                        background: "#eff6ff",
                        borderRadius: 8,
                        padding: "11px 22px",
                        minWidth: 195,
                        textAlign: "center",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          color: "#1e3a8a",
                          wordBreak: "keep-all",
                        }}
                      >
                        {orgChartDoc.ceo.role || "대표이사"}
                      </div>
                      <div
                        style={{
                          fontSize: 17,
                          fontWeight: 900,
                          color: "#0f172a",
                          marginTop: 4,
                        }}
                      >
                        {orgChartDoc.ceo.name || "(미입력)"}
                      </div>
                      {orgChartDoc.ceo.affiliation && (
                        <div
                          style={{
                            fontSize: 11,
                            color: "#334155",
                            marginTop: 2,
                          }}
                        >
                          {orgChartDoc.ceo.affiliation}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        minWidth: 0,
                      }}
                    >
                      {orgChartDoc.safetyAdvisor.enabled && (
                        <>
                          <div
                            style={{
                              width: 22,
                              borderTop: "2px dashed #475569",
                              flexShrink: 0,
                            }}
                          />
                          <div
                            className="avoid-break"
                            style={{
                              border: "1.5px dashed #475569",
                              background: "#f8fafc",
                              borderRadius: 8,
                              padding: "9px 12px",
                              minWidth: 145,
                              maxWidth: 185,
                              textAlign: "center",
                              boxSizing: "border-box",
                            }}
                          >
                            <div
                              style={{
                                fontSize: 10,
                                fontWeight: 800,
                                color: "#334155",
                                wordBreak: "keep-all",
                              }}
                            >
                              {orgChartDoc.safetyAdvisor.role ||
                                "안전관리 위탁기관"}
                            </div>
                            <div
                              style={{
                                fontSize: 13,
                                fontWeight: 800,
                                color: "#0f172a",
                                marginTop: 3,
                              }}
                            >
                              {orgChartDoc.safetyAdvisor.name || "(미입력)"}
                            </div>
                            {orgChartDoc.safetyAdvisor.affiliation && (
                              <div
                                style={{
                                  fontSize: 10.5,
                                  color: "#475569",
                                  marginTop: 2,
                                  wordBreak: "keep-all",
                                }}
                              >
                                {orgChartDoc.safetyAdvisor.affiliation}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 관리감독자 1줄(nowrap) 자동 축소 트리 */}
                  {supCount > 0 && (
                    <>
                      <div
                        style={{
                          width: 0,
                          height: 22,
                          borderLeft: "2px solid #0f172a",
                        }}
                      />
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "center",
                          alignItems: "flex-start",
                          flexWrap: "nowrap",
                          width: "100%",
                        }}
                      >
                        {orgChartDoc.supervisors.map((sup, idx) => (
                          <div
                            key={`pr_org_${sup.id}`}
                            className="avoid-break"
                            style={{
                              position: "relative",
                              flex: "1 1 0",
                              minWidth: 0,
                              maxWidth: maxColW,
                              paddingTop: 16,
                              paddingLeft: colPad,
                              paddingRight: colPad,
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              boxSizing: "border-box",
                            }}
                          >
                            {supCount > 1 && (
                              <div
                                style={{
                                  position: "absolute",
                                  top: 0,
                                  left: idx === 0 ? "50%" : 0,
                                  right: idx === supCount - 1 ? "50%" : 0,
                                  borderTop: "2px solid #0f172a",
                                }}
                              />
                            )}
                            <div
                              style={{
                                position: "absolute",
                                top: 0,
                                left: "50%",
                                transform: "translateX(-50%)",
                                width: 0,
                                height: 16,
                                borderLeft: "2px solid #0f172a",
                              }}
                            />

                            <div
                              style={{
                                border: "2px solid #334155",
                                background: "#f5f3ff",
                                borderRadius: 7,
                                padding: cardPad,
                                width: "100%",
                                textAlign: "center",
                                boxSizing: "border-box",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: roleFs,
                                  fontWeight: 800,
                                  color: "#5b21b6",
                                  lineHeight: 1.25,
                                  wordBreak: "keep-all",
                                }}
                              >
                                {sup.role || "관리감독자"}
                              </div>
                              <div
                                style={{
                                  fontSize: nameFs,
                                  fontWeight: 900,
                                  color: "#0f172a",
                                  marginTop: 3,
                                  lineHeight: 1.25,
                                  wordBreak: "keep-all",
                                }}
                              >
                                {sup.name || "(미입력)"}
                              </div>
                              {sup.affiliation && (
                                <div
                                  style={{
                                    fontSize: affFs,
                                    color: "#334155",
                                    marginTop: 2,
                                    lineHeight: 1.25,
                                    wordBreak: "keep-all",
                                  }}
                                >
                                  {sup.affiliation}
                                </div>
                              )}
                            </div>

                            <div
                              style={{
                                width: 0,
                                height: 14,
                                borderLeft: "1.5px solid #475569",
                              }}
                            />

                            <div
                              style={{
                                border: "1px solid #475569",
                                background: "#ffffff",
                                borderRadius: 6,
                                padding: memPad,
                                width: "100%",
                                fontSize: memFs,
                                color: "#0f172a",
                                textAlign: "center",
                                boxSizing: "border-box",
                                whiteSpace: "pre-wrap",
                                wordBreak: "keep-all",
                                lineHeight: 1.35,
                              }}
                            >
                              {sup.membersText || "소속 작업자"}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </section>
            );
          })()}
          {renderItemPhotoSheets("2.2")}

{/* 11.1 비상연락망 (조직도형 1줄 관리감독자 + 작업자 이름·연락처 트리) */}
          {showDoc("11.1") && (() => {
            const emTree = resolveEmergencyOrgTree(
              emergencyDoc,
              orgChartDoc,
              partner,
              ceoName
            );
            const supCount = emTree.supervisors.length;
            const maxWorkers = emTree.supervisors.reduce((mx, s) => {
              const cnt = (s.workers || []).filter(
                (w) => (w.name || "").trim() || (w.phone || "").trim()
              ).length;
              return cnt > mx ? cnt : mx;
            }, 0);
            const denseVertical = maxWorkers >= 7;

            const colPad =
              supCount <= 3
                ? 6
                : supCount === 4
                ? 5
                : supCount === 5
                ? 3.5
                : supCount === 6
                ? 2.5
                : supCount <= 8
                ? 2
                : 1.5;
            const supPad =
              supCount <= 4
                ? "6px 6px"
                : supCount <= 6
                ? "5px 3.5px"
                : "4px 2px";
            const roleFs =
              supCount <= 4
                ? 9.8
                : supCount <= 6
                ? 8.8
                : supCount <= 8
                ? 7.8
                : 7.2;
            const nameFs =
              supCount <= 4
                ? 12.4
                : supCount <= 6
                ? 11
                : supCount <= 8
                ? 9.6
                : 8.6;
            const supPhoneFs =
              supCount <= 4
                ? 10
                : supCount <= 6
                ? 9
                : supCount <= 8
                ? 7.9
                : 7.1;
            const wkNameFs =
              supCount <= 4
                ? 10.4
                : supCount <= 6
                ? 9.4
                : supCount <= 8
                ? 8.4
                : 7.5;
            const wkPhoneFs =
              supCount <= 4
                ? 9.8
                : supCount <= 6
                ? 8.8
                : supCount <= 8
                ? 7.8
                : 7.0;
            const maxColW =
              supCount <= 3 ? 200 : supCount === 4 ? 175 : 155;

            return (
              <section
                className={nextSheetClass()}
                style={{ ...SHEET_BASE_STYLE, padding: "11mm 11mm" }}
              >
                <DocHeader
                  codeLabel="[별첨 11.1]"
                  title="비상연락망"
                  companyLabel={companyDisplay}
                  campaignTitle={campaign.title}
                />

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: 10.5,
                    color: "#334155",
                    marginBottom: 6,
                  }}
                >
                  <b style={{ color: "#0f172a", fontSize: 11.5 }}>
                    1) 사내 비상연락 체계도 (라인 · 조별)
                  </b>
                  <span>
                    기준일: <b>{emTree.updatedDate || "-"}</b>
                    {emTree.ceo.phone ? (
                      <>
                        {" "}
                        &nbsp;|&nbsp; 대표번호: <b>{emTree.ceo.phone}</b>
                      </>
                    ) : null}
                  </span>
                </div>

                {/* 사내 비상연락망 조직도 박스 */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    padding: denseVertical ? "10px 6px" : "14px 6px",
                    border: "1px solid #cbd5e1",
                    borderRadius: 6,
                    background: "#ffffff",
                    marginBottom: denseVertical ? 10 : 14,
                  }}
                >
                  {/* 대표이사(정중앙) + 우측 참모 */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr auto 1fr",
                      alignItems: "center",
                      width: "100%",
                    }}
                  >
                    <div />
                    <div
                      className="avoid-break"
                      style={{
                        border: "2.5px solid #0f172a",
                        background: "#eff6ff",
                        borderRadius: 7,
                        padding: denseVertical ? "6px 18px" : "8px 20px",
                        minWidth: 190,
                        textAlign: "center",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10.2,
                          fontWeight: 800,
                          color: "#1e3a8a",
                          wordBreak: "keep-all",
                        }}
                      >
                        {emTree.ceo.role || "대표이사"}
                      </div>
                      <div
                        style={{
                          fontSize: 15,
                          fontWeight: 900,
                          color: "#0f172a",
                          marginTop: 2,
                        }}
                      >
                        {emTree.ceo.name || "(미입력)"}
                      </div>
                      {emTree.ceo.phone && (
                        <div
                          style={{
                            fontSize: 11.2,
                            fontWeight: 800,
                            color: "#0f172a",
                            marginTop: 3,
                            paddingTop: 3,
                            borderTop: "1px solid #bfdbfe",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {emTree.ceo.phone}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        minWidth: 0,
                      }}
                    >
                      {emTree.advisor.enabled && (
                        <>
                          <div
                            style={{
                              width: 18,
                              borderTop: "2px dashed #475569",
                              flexShrink: 0,
                            }}
                          />
                          <div
                            className="avoid-break"
                            style={{
                              border: "1.5px dashed #475569",
                              background: "#f8fafc",
                              borderRadius: 7,
                              padding: "6px 10px",
                              minWidth: 138,
                              maxWidth: 180,
                              textAlign: "center",
                              boxSizing: "border-box",
                            }}
                          >
                            <div
                              style={{
                                fontSize: 9.5,
                                fontWeight: 800,
                                color: "#334155",
                                wordBreak: "keep-all",
                              }}
                            >
                              {emTree.advisor.role || "안전관리 위탁기관"}
                            </div>
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 800,
                                color: "#0f172a",
                                marginTop: 2,
                              }}
                            >
                              {emTree.advisor.name || "(미입력)"}
                            </div>
                            {(emTree.advisor.phone ||
                              emTree.advisor.affiliation) && (
                              <div
                                style={{
                                  fontSize: 9.5,
                                  fontWeight: 700,
                                  color: "#475569",
                                  marginTop: 2,
                                  wordBreak: "keep-all",
                                }}
                              >
                                {emTree.advisor.phone ||
                                  emTree.advisor.affiliation}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 관리감독자 1줄(nowrap) + 하단 작업자 이름·전화번호 카드 */}
                  {supCount > 0 && (
                    <>
                      <div
                        style={{
                          width: 0,
                          height: denseVertical ? 12 : 16,
                          borderLeft: "2px solid #0f172a",
                        }}
                      />
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "center",
                          alignItems: "flex-start",
                          flexWrap: "nowrap",
                          width: "100%",
                        }}
                      >
                        {emTree.supervisors.map((sup, idx) => {
                          const activeWorkers = (sup.workers || []).filter(
                            (w) =>
                              (w.name || "").trim() || (w.phone || "").trim()
                          );
                          return (
                            <div
                              key={`pr_em_sup_${sup.id}`}
                              className="avoid-break"
                              style={{
                                position: "relative",
                                flex: "1 1 0",
                                minWidth: 0,
                                maxWidth: maxColW,
                                paddingTop: denseVertical ? 10 : 13,
                                paddingLeft: colPad,
                                paddingRight: colPad,
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                boxSizing: "border-box",
                              }}
                            >
                              {supCount > 1 && (
                                <div
                                  style={{
                                    position: "absolute",
                                    top: 0,
                                    left: idx === 0 ? "50%" : 0,
                                    right: idx === supCount - 1 ? "50%" : 0,
                                    borderTop: "2px solid #0f172a",
                                  }}
                                />
                              )}
                              <div
                                style={{
                                  position: "absolute",
                                  top: 0,
                                  left: "50%",
                                  transform: "translateX(-50%)",
                                  width: 0,
                                  height: denseVertical ? 10 : 13,
                                  borderLeft: "2px solid #0f172a",
                                }}
                              />

                              {/* 관리감독자 박스 */}
                              <div
                                style={{
                                  border: "2px solid #334155",
                                  background: "#f5f3ff",
                                  borderRadius: 6,
                                  padding: supPad,
                                  width: "100%",
                                  textAlign: "center",
                                  boxSizing: "border-box",
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: roleFs,
                                    fontWeight: 800,
                                    color: "#5b21b6",
                                    lineHeight: 1.2,
                                    wordBreak: "keep-all",
                                  }}
                                >
                                  {sup.affiliation
                                    ? `${sup.affiliation} · ${
                                        sup.role || "관리감독자"
                                      }`
                                    : sup.role || "관리감독자"}
                                </div>
                                <div
                                  style={{
                                    fontSize: nameFs,
                                    fontWeight: 900,
                                    color: "#0f172a",
                                    marginTop: 2,
                                    lineHeight: 1.2,
                                    wordBreak: "keep-all",
                                  }}
                                >
                                  {sup.name || "(미입력)"}
                                </div>
                                {sup.phone && (
                                  <div
                                    style={{
                                      fontSize: supPhoneFs,
                                      fontWeight: 800,
                                      color: "#1e293b",
                                      marginTop: 3,
                                      paddingTop: 2,
                                      borderTop: "1px solid #ddd6fe",
                                      whiteSpace: "nowrap",
                                      lineHeight: 1.2,
                                    }}
                                  >
                                    {sup.phone}
                                  </div>
                                )}
                              </div>

                              {/* 소속 작업자 이름 · 전화번호 세로 연결 */}
                              {activeWorkers.length === 0 ? (
                                <>
                                  <div
                                    style={{
                                      width: 0,
                                      height: 8,
                                      borderLeft: "1.5px solid #64748b",
                                    }}
                                  />
                                  <div
                                    style={{
                                      border: "1px solid #94a3b8",
                                      background: "#ffffff",
                                      borderRadius: 5,
                                      padding: "4px 4px",
                                      width: "100%",
                                      fontSize: wkPhoneFs,
                                      color: "#64748b",
                                      textAlign: "center",
                                      boxSizing: "border-box",
                                    }}
                                  >
                                    소속 작업자
                                  </div>
                                </>
                              ) : (
                                activeWorkers.map((wk, wIdx) => (
                                  <React.Fragment
                                    key={`pr_em_wk_${sup.id}_${wk.id}_${wIdx}`}
                                  >
                                    <div
                                      style={{
                                        width: 0,
                                        height: denseVertical ? 4 : 6,
                                        borderLeft: "1.5px solid #475569",
                                      }}
                                    />
                                    <div
                                      style={{
                                        border: "1px solid #475569",
                                        background: "#ffffff",
                                        borderRadius: 4,
                                        padding: denseVertical
                                          ? "2.5px 3px"
                                          : "4px 4px",
                                        width: "100%",
                                        textAlign: "center",
                                        boxSizing: "border-box",
                                      }}
                                    >
                                      <div
                                        style={{
                                          fontSize: wkNameFs,
                                          fontWeight: 800,
                                          color: "#0f172a",
                                          lineHeight: 1.2,
                                          wordBreak: "keep-all",
                                        }}
                                      >
                                        {wk.name || "-"}
                                      </div>
                                      {wk.phone && (
                                        <div
                                          style={{
                                            fontSize: wkPhoneFs,
                                            fontWeight: 700,
                                            color: "#1e293b",
                                            marginTop: 1.5,
                                            paddingTop: 1.5,
                                            borderTop: "1px solid #e2e8f0",
                                            whiteSpace: "nowrap",
                                            lineHeight: 1.15,
                                          }}
                                        >
                                          {wk.phone}
                                        </div>
                                      )}
                                    </div>
                                  </React.Fragment>
                                ))
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                {/* 유관기관 및 원청 비상연락망 */}
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: 11.5,
                    marginBottom: 4,
                    color: "#0f172a",
                  }}
                >
                  2) 유관기관 및 원청 비상연락망
                </div>
                <table
                  style={{
                    ...TABLE_STYLE,
                    fontSize: 10,
                    marginBottom: denseVertical ? 8 : 11,
                  }}
                >
                  <thead>
                    <tr>
                      <th
                        style={{
                          ...TH_STYLE,
                          width: "34%",
                          padding: "3.5px 6px",
                        }}
                      >
                        기관 / 업체명
                      </th>
                      <th
                        style={{
                          ...TH_STYLE,
                          width: "26%",
                          padding: "3.5px 6px",
                        }}
                      >
                        전화번호
                      </th>
                      <th
                        style={{
                          ...TH_STYLE,
                          width: "40%",
                          padding: "3.5px 6px",
                        }}
                      >
                        비고
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {emergencyDoc.agencyContacts.map((row) => (
                      <tr key={`pr_ag_${row.id}`}>
                        <td
                          style={{
                            ...TD_STYLE,
                            fontWeight: 700,
                            padding: "3.5px 6px",
                          }}
                        >
                          {row.orgName}
                        </td>
                        <td
                          style={{
                            ...TD_STYLE,
                            textAlign: "center",
                            fontWeight: 800,
                            padding: "3.5px 6px",
                          }}
                        >
                          {row.phone}
                        </td>
                        <td style={{ ...TD_STYLE, padding: "3.5px 6px" }}>
                          {row.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div
                  className="avoid-break"
                  style={{
                    border: "1.5px solid #0f172a",
                    background: "#f8fafc",
                    borderRadius: 6,
                    padding: "7px 12px",
                    fontSize: 10.2,
                    lineHeight: 1.5,
                  }}
                >
                  <b>■ 비상 상황 발생 시 행동 요령</b>
                  <div>
                    1. 인명 피해·화재 발견 즉시 <b>119 신고</b> 및 주변 작업자
                    대피 안내 &nbsp;/&nbsp; 2. 설비 비상정지·전원 차단 후{" "}
                    <b>관리감독자·대표자·원청 안전환경팀</b> 즉시 보고
                    <br />
                    3. 응급 구호 조치 및 사고 현장 보존 (2차 재해 예방 통제선
                    설치)
                  </div>
                </div>
              </section>
            );
          })()}
          {renderItemPhotoSheets("11.1")}

{/* 나-1 안전보건교육 실시 결과 (원본 교육일지 + 첨부 사진/PDF) */}
          {showDoc("4.1") && (() => {
            const hasEduContent =
              (eduResultDoc.rows || []).length > 0 ||
              (eduResultDoc.attachments || []).length > 0;
            if (
              onlyCode === "4.1" &&
              !hasEduContent &&
              getItemPhotos("4.1").length > 0
            ) {
              return null;
            }
            const priorPageExists = hasPriorPage;
            hasPriorPage = true;
            return (
              <EduResultPrintSheets
                doc={eduResultDoc}
                companyName={companyDisplay}
                hasPriorPage={priorPageExists}
                isSinglePreview={onlyCode === "4.1"}
                sheetBaseStyle={SHEET_BASE_STYLE}
              />
            );
          })()}
          {renderItemPhotoSheets("4.1")}

{/* 나-3 현장 안전점검 실시 기록 (1p 점검표 + 2p 사진 대지 / 기존 행 요약) */}
          {showDoc("7.2") && (
            <>
              {siteInspSheets.map((sh) => {
                const locs = Array.isArray(sh.locations) ? sh.locations : [];
                const checkRows = Array.isArray(sh.checkRows) ? sh.checkRows : [];
                const photos = Array.isArray(sh.photos) ? sh.photos : [];
                const dateParts = (sh.inspectionDate || "").split("-");
                const dateLabel =
                  dateParts.length === 3
                    ? `${dateParts[0]}년 ${Number(dateParts[1])}월 ${Number(dateParts[2])}일`
                    : sh.inspectionDate || "____년 __월 __일";

                return (
                  <React.Fragment key={`pr_insp_sheet_${sh.id}`}>
                    <section className={nextSheetClass()} style={SHEET_BASE_STYLE}>
                      <DocHeader
                        title="현장 순회 점검표"
                        companyLabel={sh.partnerName || companyDisplay}
                      />
                      <table style={{ ...TABLE_STYLE, marginBottom: 10 }}>
                        <tbody>
                          <tr>
                            <th style={{ ...TH_STYLE, width: "18%" }}>점검일자</th>
                            <td style={{ ...TD_STYLE, width: "32%" }}>{dateLabel}</td>
                            <th style={{ ...TH_STYLE, width: "18%" }}>업체명</th>
                            <td style={{ ...TD_STYLE, width: "32%", fontWeight: 700 }}>
                              {sh.partnerName || companyDisplay}
                            </td>
                          </tr>
                          <tr>
                            <th style={TH_STYLE}>순찰자</th>
                            <td colSpan={3} style={TD_STYLE}>
                              {sh.inspectorName || ""} &nbsp;&nbsp; (인)
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <table style={{ ...TABLE_STYLE, fontSize: 9.8 }}>
                        <thead>
                          <tr>
                            <th style={{ ...TH_STYLE, width: "12%" }} rowSpan={2}>
                              점검항목
                            </th>
                            <th style={{ ...TH_STYLE, width: "38%" }} rowSpan={2}>
                              점검사항
                            </th>
                            <th
                              style={TH_STYLE}
                              colSpan={Math.max(1, locs.length)}
                            >
                              점검장소
                            </th>
                          </tr>
                          <tr>
                            {locs.length > 0 ? (
                              locs.map((loc) => (
                                <th key={loc.id} style={TH_STYLE}>
                                  {loc.name}
                                  <div style={{ fontSize: 8.5, fontWeight: 600 }}>
                                    양호/불량
                                  </div>
                                </th>
                              ))
                            ) : (
                              <th style={TH_STYLE}>점검결과</th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {checkRows.map((cr) => (
                            <tr key={cr.id}>
                              <td
                                style={{
                                  ...TD_STYLE,
                                  textAlign: "center",
                                  fontWeight: 700,
                                }}
                              >
                                {cr.category}
                              </td>
                              <td style={TD_STYLE}>{cr.itemText}</td>
                              {locs.length > 0 ? (
                                locs.map((loc) => {
                                  const mark = cr.results?.[loc.id] || "";
                                  return (
                                    <td
                                      key={`${cr.id}_${loc.id}`}
                                      style={{
                                        ...TD_STYLE,
                                        textAlign: "center",
                                        fontWeight: 800,
                                      }}
                                    >
                                      {mark === "○"
                                        ? "○ (양호)"
                                        : mark === "X"
                                        ? "X (불량)"
                                        : ""}
                                    </td>
                                  );
                                })
                              ) : (
                                <td style={TD_STYLE} />
                              )}
                            </tr>
                          ))}
                          <tr>
                            <th style={TH_STYLE}>특이사항</th>
                            <td
                              colSpan={Math.max(1, locs.length) + 1}
                              style={{ ...TD_STYLE, minHeight: 46 }}
                            >
                              {sh.specialNote || ""}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </section>

                    {photos.length > 0 && (
                      <section className={nextSheetClass()} style={SHEET_BASE_STYLE}>
                        <DocHeader
                          title="현장 점검 사진 대지"
                          companyLabel={sh.partnerName || companyDisplay}
                        />
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: 12,
                          }}
                        >
                          {photos.slice(0, 4).map((src, pIdx) => (
                            <div
                              key={`${sh.id}_ph_${pIdx}`}
                              className="avoid-break"
                              style={{
                                border: "1px solid #0f172a",
                                padding: 8,
                                textAlign: "center",
                                background: "#ffffff",
                              }}
                            >
                              <img
                                src={src}
                                alt={`현장 점검 사진 ${pIdx + 1}`}
                                style={{
                                  width: "100%",
                                  height: 290,
                                  objectFit: "contain",
                                  display: "block",
                                  margin: "0 auto",
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </React.Fragment>
                );
              })}

              {(siteInspectionDoc.rows.length > 0 || siteInspBlankCount > 0) && (
                <section className={nextSheetClass()} style={SHEET_BASE_STYLE}>
                  <DocHeader
                    title="현장 안전점검 실시 기록"
                    companyLabel={companyDisplay}
                  />
                  <table style={TABLE_STYLE}>
                    <thead>
                      <tr>
                        <th style={{ ...TH_STYLE, width: "5%" }}>No</th>
                        <th style={{ ...TH_STYLE, width: "12%" }}>점검 일자</th>
                        <th style={{ ...TH_STYLE, width: "10%" }}>구분</th>
                        <th style={{ ...TH_STYLE, width: "13%" }}>장소/라인</th>
                        <th style={{ ...TH_STYLE, width: "10%" }}>점검자</th>
                        <th style={{ ...TH_STYLE, width: "24%" }}>점검·지적 사항</th>
                        <th style={{ ...TH_STYLE, width: "18%" }}>조치 결과</th>
                        <th style={{ ...TH_STYLE, width: "8%" }}>비고</th>
                      </tr>
                    </thead>
                    <tbody>
                      {siteInspectionDoc.rows.map((row, idx) => (
                        <tr key={`pr_insp_${row.id}`}>
                          <td style={{ ...TD_STYLE, textAlign: "center" }}>{idx + 1}</td>
                          <td style={{ ...TD_STYLE, textAlign: "center" }}>{row.inspectionDate}</td>
                          <td style={{ ...TD_STYLE, textAlign: "center", fontWeight: 700 }}>{row.kind}</td>
                          <td style={{ ...TD_STYLE, textAlign: "center" }}>{row.location}</td>
                          <td style={{ ...TD_STYLE, textAlign: "center" }}>{row.inspector}</td>
                          <td style={TD_STYLE}>{row.findingText}</td>
                          <td style={TD_STYLE}>{row.actionText}</td>
                          <td style={TD_STYLE}>{row.note}</td>
                        </tr>
                      ))}
                      {Array.from({ length: siteInspBlankCount }).map((_, idx) => (
                        <tr key={`pr_insp_blank_${idx}`}>
                          <td style={{ ...TD_STYLE, textAlign: "center", height: 30 }}>
                            {idx + 1}
                          </td>
                          {Array.from({ length: 7 }).map((__, cIdx) => (
                            <td key={cIdx} style={{ ...TD_STYLE, height: 30 }} />
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
            </>
          )}
          {renderItemPhotoSheets("7.2")}

          {/* 다-2 비상 시 교육·훈련 실시 결과 */}
          {showDoc("11.2") && (
          <section className={nextSheetClass()} style={SHEET_BASE_STYLE}>
            <DocHeader
              title="비상 시 교육·훈련 실시 결과"
              companyLabel={companyDisplay}
            />

            <table style={TABLE_STYLE}>
              <thead>
                <tr>
                  <th style={{ ...TH_STYLE, width: "5%" }}>No</th>
                  <th style={{ ...TH_STYLE, width: "13%" }}>실시 일자</th>
                  <th style={{ ...TH_STYLE, width: "16%" }}>교육/훈련 구분</th>
                  <th style={{ ...TH_STYLE, width: "12%" }}>장소</th>
                  <th style={{ ...TH_STYLE, width: "10%" }}>참석 인원</th>
                  <th style={{ ...TH_STYLE, width: "22%" }}>주요 교육·훈련 내용</th>
                  <th style={{ ...TH_STYLE, width: "14%" }}>결과/개선사항</th>
                  <th style={{ ...TH_STYLE, width: "8%" }}>비고</th>
                </tr>
              </thead>
              <tbody>
                {emergencyEduDoc.rows.map((row, idx) => (
                  <tr key={`pr_emedu_${row.id}`}>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>{idx + 1}</td>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>{row.eduDate}</td>
                    <td style={{ ...TD_STYLE, textAlign: "center", fontWeight: 700 }}>
                      {row.eduType}
                    </td>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>{row.location}</td>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>{row.attendees}</td>
                    <td style={TD_STYLE}>{row.content}</td>
                    <td style={TD_STYLE}>{row.resultNote}</td>
                    <td style={TD_STYLE}>{row.note}</td>
                  </tr>
                ))}
                {Array.from({ length: emEduBlankCount }).map((_, idx) => (
                  <tr key={`pr_emedu_blank_${idx}`}>
                    <td style={{ ...TD_STYLE, textAlign: "center", height: 30 }}>
                      {idx + 1}
                    </td>
                    {Array.from({ length: 7 }).map((__, cIdx) => (
                      <td key={cIdx} style={{ ...TD_STYLE, height: 30 }} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            <div
              className="avoid-break"
              style={{
                textAlign: "center",
                marginTop: 32,
                paddingTop: 18,
                borderTop: "1px solid #94a3b8",
              }}
            >
              <div style={{ fontSize: 12.5, marginBottom: 10 }}>
                위와 같이 비상 시 교육·훈련을 실시하였음을 확인합니다.
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 10 }}>
                {formatKoreanDate(todayYmd)}
              </div>
<div style={{ fontSize: 14, fontWeight: 900 }}>
                {companyDisplay} &nbsp;&nbsp; 대표{" "}
                <span style={{ display: "inline-block", minWidth: 72 }}>
                  {ceoName || policyDoc.ceoName || "____________"}
                </span>{" "}
                (서명 / 인)
              </div>
            </div>
          </section>
          )}
          {renderItemPhotoSheets("11.2")}

{/* 15.1 개인보호구 지급대장 (월별 · 라인 대표 일괄 수령 양식) */}
          {showDoc("15.1") && (() => {
            const priorPageExists = hasPriorPage;
            hasPriorPage = true;
            return (
              <PpeLedgerPrintSheets
                doc={ppeDoc}
                partner={partner}
                companyName={companyDisplay}
                ceoName={ceoName}
                policyCeoName={policyDoc.ceoName}
                evalYear={campaign.eval_year}
                extraBlankRows={effectivePpeBlankRows}
                hasPriorPage={priorPageExists}
                sheetBaseStyle={SHEET_BASE_STYLE}
              />
            );
          })()}
          {renderItemPhotoSheets("15.1")}
        </>
      )}

{/* ========== 4. [별첨 6.1] 안전캠페인, 결의대회, TBM 등 실시 ========== */}
      {tbmRefs.length > 0 && (() => {
        const priorPageExists = hasPriorPage;
        hasPriorPage = true;
        return (
          <TbmPrintSheets
            tbmRefs={tbmRefs}
            companyName={companyDisplay}
            hasPriorPage={priorPageExists}
            sheetBaseStyle={SHEET_BASE_STYLE}
          />
        );
      })()}

      {renderItemPhotoSheets("6.1")}

      {activityEntries.map((entry, idx) => {
        const photos = entry.photos || [];
        return (
          <section
            key={`pr_act_${entry.id}`}
            className={nextSheetClass()}
            style={SHEET_BASE_STYLE}
          >
            <DocHeader
              codeLabel={`[별첨 6.1${activityEntries.length > 1 ? ` - ${idx + 1}` : ""}]`}
              title="자체 무재해 활동 결과서"
              companyLabel={companyDisplay}
              campaignTitle={campaign.title}
            />

            <table style={{ ...TABLE_STYLE, marginBottom: 14 }}>
              <tbody>
                <tr>
                  <th style={{ ...TH_STYLE, width: "18%" }}>활동 일자</th>
                  <td style={{ ...TD_STYLE, width: "32%", textAlign: "center", fontWeight: 700 }}>
                    {entry.activityDate || "-"}
                  </td>
                  <th style={{ ...TH_STYLE, width: "18%" }}>활동 구분</th>
                  <td style={{ ...TD_STYLE, width: "32%", textAlign: "center", fontWeight: 700 }}>
                    {entry.category || "-"}
                  </td>
                </tr>
                <tr>
                  <th style={TH_STYLE}>참석 인원</th>
                  <td style={{ ...TD_STYLE, textAlign: "center" }}>
                    {entry.participantCount || "-"}
                  </td>
                  <th style={TH_STYLE}>장소 / 라인</th>
                  <td style={{ ...TD_STYLE, textAlign: "center" }}>
                    {entry.location || "-"}
                  </td>
                </tr>
                <tr>
                  <th style={TH_STYLE}>활동 제목</th>
                  <td colSpan={3} style={{ ...TD_STYLE, fontWeight: 800, padding: "7px 10px" }}>
                    {entry.title || "-"}
                  </td>
                </tr>
                <tr>
                  <th style={{ ...TH_STYLE, height: 96 }}>주요 활동 내용</th>
                  <td
                    colSpan={3}
                    style={{
                      ...TD_STYLE,
                      verticalAlign: "top",
                      whiteSpace: "pre-wrap",
                      padding: 10,
                    }}
                  >
                    {entry.content || ""}
                  </td>
                </tr>
              </tbody>
            </table>

            {photos.length > 0 && (
              <div>
                <div style={{ fontWeight: 800, fontSize: 12, marginBottom: 8 }}>
                  ■ 활동 사진
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: photos.length === 1 ? "1fr" : "1fr 1fr",
                    gap: 10,
                  }}
                >
                  {photos.map((ph, pIdx) => (
                    <div
                      key={`pr_act_ph_${entry.id}_${pIdx}`}
                      className="avoid-break"
                      style={{
                        border: "1px solid #0f172a",
                        padding: 8,
                        textAlign: "center",
                      }}
                    >
                      <img
                        src={ph.url}
                        alt={`활동 사진 ${pIdx + 1}`}
                        style={{
                          width: "100%",
                          maxHeight: photos.length === 1 ? 360 : 250,
                          objectFit: "contain",
                          display: "block",
                          margin: "0 auto",
                        }}
                      />
                      {ph.caption && (
                        <div style={{ fontSize: 10.5, marginTop: 6, color: "#334155" }}>
                          {ph.caption}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })}

{/* ========== 단순 체크 · 파일 연동 항목 첨부 증빙 사진 ========== */}
      {CHECK_ONLY_CODES.map((c) => (
        <React.Fragment key={`chk_photos_${c}`}>
          {renderItemPhotoSheets(c)}
        </React.Fragment>
      ))}

      {/* ========== 5. [별첨 7.2] 안전 순회점검 및 개선 결과 요약표 ========== */}
      {shouldPrintPatrol && (
        <section className={nextSheetClass()} style={SHEET_BASE_STYLE}>
          <DocHeader
            codeLabel="[별첨 7.2]"
            title="안전 순회점검 및 개선 결과 요약표"
            companyLabel={companyDisplay}
            campaignTitle={campaign.title}
          />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 10.5,
              color: "#334155",
              marginBottom: 8,
            }}
          >
            <span>
              집계 기간:{" "}
              <b>
                {patrolSummary?.period_start || campaign.period_start} ~{" "}
                {patrolSummary?.period_end || campaign.period_end}
              </b>
            </span>
            <span>
              총 <b>{patrolTotal}건</b> [불량 {patrolSummary?.bad_count ?? 0} ·
              미흡 {patrolSummary?.warn_count ?? 0} · 양호{" "}
              {patrolSummary?.good_count ?? 0}] / 개선완료{" "}
              <b>{patrolCompleted}건</b> ({patrolRate}%)
            </span>
          </div>

          {patrolItems.length === 0 ? (
            <div
              style={{
                border: "1.5px solid #0f172a",
                background: "#f8fafc",
                padding: "46px 20px",
                textAlign: "center",
                fontSize: 14,
                fontWeight: 800,
                borderRadius: 6,
              }}
            >
              해당 반기 기간 내 지적·개선 내역 없음 (전 항목 양호)
            </div>
          ) : (
            <table style={{ ...TABLE_STYLE, fontSize: 9.8 }}>
              <thead>
                <tr>
                  <th style={{ ...TH_STYLE, width: "5%" }}>No</th>
                  <th style={{ ...TH_STYLE, width: "12%" }}>일자</th>
                  <th style={{ ...TH_STYLE, width: "14%" }}>공장/라인</th>
                  <th style={{ ...TH_STYLE, width: "19%" }}>점검항목</th>
                  <th style={{ ...TH_STYLE, width: "34%", textAlign: "left" }}>
                    지적 · 조치 내용
                  </th>
                  <th style={{ ...TH_STYLE, width: "7%" }}>결과</th>
                  <th style={{ ...TH_STYLE, width: "9%" }}>상태</th>
                </tr>
              </thead>
              <tbody>
                {patrolItems.map((it, idx) => (
                  <tr key={`pr_pt_${it.id}`}>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      {idx + 1}
                    </td>
                    <td style={{ ...TD_STYLE, textAlign: "center", fontWeight: 700 }}>
                      {it.inspection_date}
                    </td>
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      {it.plant.replace("광양 ", "")}
                      {it.line_name ? `(${it.line_name})` : ""}
                    </td>
                    <td style={TD_STYLE}>
                      <div style={{ fontSize: 8.6, color: "#475569" }}>
                        [{it.category}]
                      </div>
                      {it.check_item}
                    </td>
                    <td style={TD_STYLE}>
                      <div>지적: {it.finding_text}</div>
                      {it.action_text && (
                        <div style={{ color: "#15803d", marginTop: 2 }}>
                          조치: {it.action_text}
                        </div>
                      )}
                    </td>
                    <td
                      style={{
                        ...TD_STYLE,
                        textAlign: "center",
                        fontWeight: 800,
                        color:
                          it.inspection_result === "불량"
                            ? "#dc2626"
                            : it.inspection_result === "미흡"
                            ? "#b45309"
                            : "#15803d",
                      }}
                    >
                      {it.inspection_result}
                    </td>
                    <td
                      style={{
                        ...TD_STYLE,
                        textAlign: "center",
                        fontWeight: 800,
                        color:
                          it.status === "개선완료"
                            ? "#15803d"
                            : it.status === "개선중"
                            ? "#b45309"
                            : "#dc2626",
                      }}
                    >
                      {it.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}