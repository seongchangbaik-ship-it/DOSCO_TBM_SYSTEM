"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/lib/supabase";
import EvalPrintBundle from "@/components/partner-eval/EvalPrintBundle";
import {
  MachineryLedgerPrintSheets,
  type EvalMachineryItem,
} from "@/lib/partnerEvalMachinery";
import {
  EVAL_ITEMS,
  EvalCampaignRow,
  EvalCheckEntry,
  EvalCompanyDocRow,
  EvalDocPayloads,
  EvalPlantKey,
  EvalSharedFileEntry,
  createInitialCheckStatuses,
  createInitialDocPayloads,
  getMergedRiskFiles,
  makeSharedFileKey,
} from "@/lib/partnerEvalConfig";

interface AdminDocViewerModalProps {
  campaign: EvalCampaignRow;
  partner: string;
  plant: EvalPlantKey;
  ceoName: string;
  docRow: EvalCompanyDocRow | null;
  linkedRiskFiles?: EvalSharedFileEntry[];
  initialOnlyCode?: string;
  onClose: () => void;
}

const RISK_SUB_VIEWER_OPTIONS = [
  { code: "8.1_participation", label: "나-4 · 9번 전 사원 참여 증빙" },
  { code: "8.1_findings", label: "나-4 · 10번 개선사항 도출 증빙" },
  { code: "8.1_execution", label: "나-4 · 11번 개선실행계획 이행 증빙" },
];

const VIEWER_SINGLE_OPTIONS = EVAL_ITEMS.flatMap((it) => {
  const base = [{ code: it.code, label: `${it.displayNo} ${it.title}` }];
  if (it.code === "8.1") return [...base, ...RISK_SUB_VIEWER_OPTIONS];
  if (it.code === "13.1") {
    return [
      ...base,
      { code: "13.1_machinery", label: "다-4 · 13번 기계기구 현황" },
    ];
  }
  return base;
});

export default function AdminDocViewerModal({
  campaign,
  partner,
  plant,
  ceoName,
  docRow,
  linkedRiskFiles = [],
  initialOnlyCode = "",
  onClose,
}: AdminDocViewerModalProps) {
const [mounted, setMounted] = useState(false);
  const [onlyCode, setOnlyCode] = useState<string>(initialOnlyCode);
  const [machineryItems, setMachineryItems] = useState<EvalMachineryItem[]>([]);
  const [includeCover, setIncludeCover] = useState(true);
  const [includeChecklist, setIncludeChecklist] = useState(true);
  const [includeDocs, setIncludeDocs] = useState(true);
  const [includeActivityLog, setIncludeActivityLog] = useState(true);
  const [ppeExtraBlankRows, setPpeExtraBlankRows] = useState(5);

  useEffect(() => {
    setOnlyCode(initialOnlyCode || "");
  }, [initialOnlyCode, partner, plant]);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc("eval_machinery_list_public").then(({ data, error }) => {
      if (cancelled || error || !Array.isArray(data)) return;
      setMachineryItems(data as EvalMachineryItem[]);
    });
    return () => {
      cancelled = true;
    };
  }, [partner, plant]);

  useEffect(() => {
    setMounted(true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("eval-admin-printing");

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove("eval-admin-printing");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  if (!mounted || typeof document === "undefined") return null;

  const slotKey = makeSharedFileKey(partner, plant);
  const manualRiskFiles = getMergedRiskFiles(campaign.shared_files, slotKey);
  const mergedRiskFiles = [...linkedRiskFiles, ...manualRiskFiles];
  const companySharedMap =
    ((campaign.shared_files && campaign.shared_files[slotKey]) || {}) as Record<
      string,
      EvalSharedFileEntry[]
    >;
  const sharedFilesByCode: Record<string, EvalSharedFileEntry[]> = {
    ...companySharedMap,
    "8.1": mergedRiskFiles,
  };

  const mergedChecks: Record<string, EvalCheckEntry> = {
    ...createInitialCheckStatuses(),
    ...(docRow?.check_statuses || {}),
  };
  if (mergedRiskFiles.length > 0) {
    const prevMemo = mergedChecks["8.1"]?.memo || "";
    if (
      !prevMemo ||
      prevMemo.indexOf("관리자 위평 자료") === 0 ||
      prevMemo.indexOf("위험성평가 자료 자동 연동") === 0
    ) {
      mergedChecks["8.1"] = {
        status: "보유",
        memo: `위험성평가 자료 자동 연동 (${mergedRiskFiles.length}건)`,
        updated_at: mergedChecks["8.1"]?.updated_at,
      };
    }
  }

  const basePayloads = createInitialDocPayloads(
    partner,
    campaign.eval_year,
    ceoName
  );
  const mergedPayloads: EvalDocPayloads = {
    ...basePayloads,
    ...(docRow?.doc_payloads || {}),
  };

const submittedLabel = docRow?.submitted_at
    ? `제출완료 (${docRow.submitted_at.slice(0, 16).replace("T", " ")})`
    : docRow
    ? "임시저장본 (수정 반영 전 · 재제출 권장)"
    : "미작성 (기본 양식)";

  const modalNode = (
    <div
      className="eval-admin-print-portal"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1500,
        background: "rgba(15, 23, 42, 0.78)",
        overflowY: "auto",
        padding: "0 12px 28px 12px",
      }}
    >
      <style>{`
        @media print {
          body.eval-admin-printing > *:not(.eval-admin-print-portal) {
            display: none !important;
          }
          body.eval-admin-printing .eval-admin-print-portal {
            position: static !important;
            inset: auto !important;
            background: #ffffff !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          .eval-admin-print-portal .no-print {
            display: none !important;
          }
          .eval-admin-print-portal .print-sheet {
            margin: 0 auto !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          .eval-admin-print-portal .page-break-before {
            page-break-before: always !important;
            break-before: page !important;
          }
          .eval-admin-print-portal .avoid-break {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* 상단 제어 바 */}
      <div
        className="no-print"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          background: "#0f172a",
          color: "#f8fafc",
          padding: "12px 16px",
          margin: "0 -12px 16px -12px",
          boxShadow: "0 4px 12px rgba(15, 23, 42, 0.3)",
        }}
      >
        <div
          style={{
            maxWidth: 960,
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <b style={{ fontSize: 15 }}>
                👁️ {partner} ({plant === "전체" ? "통합 1세트" : plant}) 서류 확인
              </b>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: docRow?.submitted_at ? "#16a34a" : "#475569",
                  color: "#ffffff",
                }}
              >
                {submittedLabel}
              </span>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn"
                onClick={() => window.print()}
                style={{
                  background: "#0284c7",
                  borderColor: "#0284c7",
                  fontSize: 12.5,
                  fontWeight: 800,
                  padding: "6px 14px",
                }}
              >
                🖨️ 인쇄 / PDF 저장
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={onClose}
                style={{
                  background: "#1e293b",
                  color: "#f8fafc",
                  borderColor: "#475569",
                  fontSize: 12.5,
                  fontWeight: 700,
                  padding: "6px 14px",
                }}
              >
                닫기 (ESC)
              </button>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
              fontSize: 12,
              color: "#e2e8f0",
            }}
          >
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              보기:
              <select
                value={onlyCode}
                onChange={(e) => setOnlyCode(e.target.value)}
                style={{
                  background: "#1e293b",
                  color: "#f8fafc",
                  border: "1px solid #475569",
                  borderRadius: 6,
                  padding: "3px 8px",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                <option value="">전체 묶음 보기</option>
{VIEWER_SINGLE_OPTIONS.map((opt) => {
                  const pCount =
                    mergedPayloads.itemAttachments?.[opt.code]?.length || 0;
                  const sheetCount =
                    opt.code === "7.2"
                      ? mergedPayloads["7.2"]?.monthlySheets?.length || 0
                      : 0;
                  const extraLabel =
                    sheetCount > 0
                      ? ` (일지 ${sheetCount}${pCount > 0 ? `, 사진 ${pCount}` : ""})`
                      : pCount > 0
                      ? ` (사진 ${pCount})`
                      : "";
                  return (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                      {extraLabel}
                    </option>
                  );
                })}
              </select>
            </label>

            {!onlyCode && (
              <>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={includeCover}
                    onChange={(e) => setIncludeCover(e.target.checked)}
                  />
                  표지
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={includeChecklist}
                    onChange={(e) => setIncludeChecklist(e.target.checked)}
                  />
                  체크리스트
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={includeDocs}
                    onChange={(e) => setIncludeDocs(e.target.checked)}
                  />
                  작성 서류
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={includeActivityLog}
                    onChange={(e) => setIncludeActivityLog(e.target.checked)}
                  />
                  나-2 활동 일지
                </label>
              </>
            )}

            {(!onlyCode || onlyCode === "15.1") && (
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                다-6 빈 줄:
                <select
                  value={ppeExtraBlankRows}
                  onChange={(e) => setPpeExtraBlankRows(Number(e.target.value) || 0)}
                  style={{
                    background: "#1e293b",
                    color: "#f8fafc",
                    border: "1px solid #475569",
                    borderRadius: 6,
                    padding: "2px 6px",
                    fontSize: 12,
                  }}
                >
                  <option value={0}>0줄</option>
                  <option value={3}>3줄</option>
                  <option value={5}>5줄</option>
                  <option value={10}>10줄</option>
                </select>
              </label>
            )}
          </div>
        </div>
      </div>

{/* 본문 A4 출력물 */}
      {onlyCode === "13.1_machinery" ? (
        <MachineryLedgerPrintSheets
          items={machineryItems}
          partner={partner}
          plant={plant}
          sheetBaseStyle={{
            background: "#ffffff",
            color: "#0f172a",
            width: "210mm",
            maxWidth: "100%",
            margin: "0 auto 18px auto",
            boxSizing: "border-box",
            borderRadius: 6,
            border: "1px solid #cbd5e1",
            boxShadow: "0 4px 16px rgba(15, 23, 42, 0.14)",
          }}
          pageBreakClass="page-break-before"
        />
      ) : (
        <>
          <EvalPrintBundle
            campaign={campaign}
            partner={partner}
            plant={plant}
            ceoName={ceoName}
            submittedAt={docRow?.submitted_at || null}
            checkStatuses={mergedChecks}
            docPayloads={mergedPayloads}
            includeCover={onlyCode ? false : includeCover}
            includeChecklist={onlyCode ? false : includeChecklist}
            includeDocs={onlyCode ? onlyCode !== "6.1" : includeDocs}
            ppeExtraBlankRows={ppeExtraBlankRows}
            includeActivityLog={onlyCode ? onlyCode === "6.1" : includeActivityLog}
            includePatrolSummary={false}
            patrolSummary={null}
            sharedFilesByCode={sharedFilesByCode}
            onlyCode={onlyCode || undefined}
            machineryItems={machineryItems}
          />
          {!onlyCode && includeDocs && machineryItems.length > 0 && (
            <MachineryLedgerPrintSheets
              items={machineryItems}
              partner={partner}
              plant={plant}
              sheetBaseStyle={{
                background: "#ffffff",
                color: "#0f172a",
                width: "210mm",
                maxWidth: "100%",
                margin: "0 auto 18px auto",
                boxSizing: "border-box",
                borderRadius: 6,
                border: "1px solid #cbd5e1",
                boxShadow: "0 4px 16px rgba(15, 23, 42, 0.14)",
              }}
              pageBreakClass="page-break-before"
            />
          )}
        </>
      )}
    </div>
  );

  return createPortal(modalNode, document.body);
}