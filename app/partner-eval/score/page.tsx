"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase, configured } from "@/lib/supabase";
import {
  EVAL_PLANT_LABELS,
  EvalCampaignRow,
  EvalCompanyDocRow,
  EvalRiskCampaignLite,
  buildLinkedRiskFilesForSlot,
} from "@/lib/partnerEvalConfig";
import {
  EvalSafetyScoreRow,
  SAFETY_SCORE_ITEMS,
  SAFETY_SCORE_SECTIONS,
  SafetyScoreItemDef,
  SafetyScoreMap,
  calculateScoreMapTotal,
  isValidScoreNumber,
  summarizeSafetyScoreRow,
} from "@/lib/partnerEvalScoring";
import AdminDocViewerModal from "@/components/partner-eval/AdminDocViewerModal";

type EvaluatorStep = 1 | 2 | 3;
type SafetyCommentMap = Record<string, string>;

type EvalSafetyScoreRowWithComments = EvalSafetyScoreRow & {
  eval1_comments?: SafetyCommentMap | null;
  eval2_comments?: SafetyCommentMap | null;
  eval3_comments?: SafetyCommentMap | null;
};

interface ScoreLoadResponse {
  ok: boolean;
  message?: string;
  viewer_step?: EvaluatorStep;
  score?: EvalSafetyScoreRowWithComments;
  campaign?: EvalCampaignRow;
  ceo_name?: string;
  doc?: EvalCompanyDocRow | null;
  risk_campaigns?: EvalRiskCampaignLite[];
}

interface ScoreSaveResponse {
  ok: boolean;
  message?: string;
  viewer_step?: EvaluatorStep;
  score?: EvalSafetyScoreRowWithComments;
}

const STEP_ROLE_LABELS: Record<EvaluatorStep, string> = {
  1: "1차 평가자 (안전담당)",
  2: "2차 평가자 (중간검토)",
  3: "3차 최종 평가자 (공장장)",
};

const DEFAULT_EVALUATOR_NAMES: Record<EvaluatorStep, string> = {
  1: "백승창",
  2: "박일동",
  3: "김동주",
};

function getTodayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatEvalDateDots(
  ymd: string | null | undefined,
  fallbackYear: number
): string {
  if (!ymd) return `${fallbackYear}.   .   .`;
  const parts = ymd.split("-");
  if (parts.length !== 3) return ymd;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return `${fallbackYear}.   .   .`;
  return `${y}. ${m}. ${d}.`;
}

function formatDateTimeKo(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function normalizeScoreMap(raw: unknown): SafetyScoreMap {
  if (!raw || typeof raw !== "object") return {};
  const out: SafetyScoreMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isFinite(v)) {
      out[k] = v;
    } else if (typeof v === "string" && v.trim() !== "") {
      const parsed = Number(v);
      if (Number.isFinite(parsed)) {
        out[k] = parsed;
      }
    }
  }
  return out;
}

function normalizeCommentMap(raw: unknown): SafetyCommentMap {
  if (!raw || typeof raw !== "object") return {};
  const out: SafetyCommentMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string" && v.trim() !== "") {
      out[k] = v;
    }
  }
  return out;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function OfficialSheetPages({
  scoreRow,
  partner,
  evalDate,
  evalYear,
  activeStep,
  draftScores,
  draftComments,
  isDraftActive,
  showNamesInApproval,
}: {
  scoreRow: EvalSafetyScoreRowWithComments;
  partner: string;
  evalDate: string;
  evalYear: number;
  activeStep: EvaluatorStep;
  draftScores: SafetyScoreMap;
  draftComments: SafetyCommentMap;
  isDraftActive: boolean;
  showNamesInApproval: boolean;
}) {
  const saved1 = normalizeScoreMap(scoreRow.eval1_scores);
  const saved2 = normalizeScoreMap(scoreRow.eval2_scores);
  const saved3 = normalizeScoreMap(scoreRow.eval3_scores);

  const s1Map =
    isDraftActive && activeStep === 1 ? { ...saved1, ...draftScores } : saved1;
  const s2Map =
    isDraftActive && activeStep === 2 ? { ...saved2, ...draftScores } : saved2;
  const s3Map =
    isDraftActive && activeStep === 3 ? { ...saved3, ...draftScores } : saved3;

  const cm1Map =
    isDraftActive && activeStep === 1
      ? draftComments
      : normalizeCommentMap(scoreRow.eval1_comments);
  const cm2Map =
    isDraftActive && activeStep === 2
      ? draftComments
      : normalizeCommentMap(scoreRow.eval2_comments);
  const cm3Map =
    isDraftActive && activeStep === 3
      ? draftComments
      : normalizeCommentMap(scoreRow.eval3_comments);

  const c1 = calculateScoreMapTotal(s1Map);
  const c2 = calculateScoreMapTotal(s2Map);
  const c3 = calculateScoreMapTotal(s3Map);

  const tot1 =
    c1.answeredCount > 0
      ? c1.total
      : isValidScoreNumber(scoreRow.eval1_total)
      ? scoreRow.eval1_total
      : null;
  const tot2 =
    c2.answeredCount > 0
      ? c2.total
      : isValidScoreNumber(scoreRow.eval2_total)
      ? scoreRow.eval2_total
      : null;
  const tot3 =
    c3.answeredCount > 0
      ? c3.total
      : isValidScoreNumber(scoreRow.eval3_total)
      ? scoreRow.eval3_total
      : null;

  const page1Items = SAFETY_SCORE_ITEMS.filter((it) => it.page === 1);
  const page2Items = SAFETY_SCORE_ITEMS.filter((it) => it.page === 2);

  const commentSummaryRows = SAFETY_SCORE_ITEMS.map((it) => {
    const k = String(it.no);
    const notes: string[] = [];
    if (cm1Map[k]?.trim()) notes.push(`1차: ${cm1Map[k].trim()}`);
    if (cm2Map[k]?.trim()) notes.push(`2차: ${cm2Map[k].trim()}`);
    if (cm3Map[k]?.trim()) notes.push(`3차: ${cm3Map[k].trim()}`);
    return {
      no: it.no,
      title: it.questionLines[0] || `${it.no}번 문항`,
      text: notes.join(" / "),
    };
  }).filter((r) => r.text.length > 0);

  const CELL_BORDER = "1px solid #0f172a";

  const renderColGroup = () => (
    <colgroup>
      <col style={{ width: "11%" }} />
      <col style={{ width: "4.5%" }} />
      <col style={{ width: "48%" }} />
      <col style={{ width: "8%" }} />
      <col style={{ width: "9.5%" }} />
      <col style={{ width: "9.5%" }} />
      <col style={{ width: "9.5%" }} />
    </colgroup>
  );

  const renderTableHead = () => (
    <thead>
      <tr style={{ background: "#ffffff" }}>
        <th
          colSpan={2}
          style={{
            border: CELL_BORDER,
            padding: "6px 4px",
            textAlign: "center",
            fontWeight: 700,
            fontSize: 11,
          }}
        >
          구 &nbsp; 분
        </th>
        <th
          style={{
            border: CELL_BORDER,
            padding: "6px 6px",
            textAlign: "center",
            fontWeight: 700,
            fontSize: 11,
          }}
        >
          평 &nbsp; 가 &nbsp; 항 &nbsp; 목
        </th>
        <th
          style={{
            border: CELL_BORDER,
            padding: "4px 2px",
            textAlign: "center",
            fontWeight: 700,
            fontSize: 10.5,
            lineHeight: 1.25,
          }}
        >
          점수
          <br />
          (100)
        </th>
        <th
          style={{
            border: CELL_BORDER,
            padding: "6px 2px",
            textAlign: "center",
            fontWeight: 700,
            fontSize: 10.5,
          }}
        >
          1차 평점
        </th>
        <th
          style={{
            border: CELL_BORDER,
            padding: "6px 2px",
            textAlign: "center",
            fontWeight: 700,
            fontSize: 10.5,
          }}
        >
          2차 평점
        </th>
        <th
          style={{
            border: CELL_BORDER,
            padding: "6px 2px",
            textAlign: "center",
            fontWeight: 700,
            fontSize: 10.5,
          }}
        >
          3차 평점
        </th>
      </tr>
    </thead>
  );

  const renderRows = (items: SafetyScoreItemDef[], isPage2: boolean) => {
    const rowPad = isPage2 ? "7px 7px" : "5px 7px";
    return items.map((item, idx) => {
      const prevSection = idx > 0 ? items[idx - 1].section : null;
      const isFirstOfSection = item.section !== prevSection;
      const sectionRowCount = items.filter(
        (x) => x.section === item.section
      ).length;
      const secDef = SAFETY_SCORE_SECTIONS.find((s) => s.key === item.section);

      const k = String(item.no);
      const v1 = s1Map[k];
      const v2 = s2Map[k];
      const v3 = s3Map[k];

      return (
        <tr key={`sheet_r_${item.no}`}>
          {isFirstOfSection && secDef && (
            <td
              rowSpan={sectionRowCount}
              style={{
                border: CELL_BORDER,
                padding: "6px 3px",
                textAlign: "center",
                verticalAlign: "middle",
                fontWeight: 800,
                fontSize: 10.5,
                lineHeight: 1.45,
                wordBreak: "keep-all",
              }}
            >
              <div>{secDef.codeLabel}</div>
              <div style={{ marginTop: 6 }}>
                {secDef.titleLines.map((ln, lIdx) => (
                  <div key={lIdx}>{ln}</div>
                ))}
              </div>
              <div style={{ marginTop: 6 }}>({secDef.totalPoints})</div>
            </td>
          )}
          <td
            style={{
              border: CELL_BORDER,
              padding: "4px 2px",
              textAlign: "center",
              verticalAlign: "middle",
              fontSize: 10.2,
              fontWeight: 600,
            }}
          >
            {item.no}
          </td>
          <td
            style={{
              border: CELL_BORDER,
              padding: rowPad,
              verticalAlign: "middle",
              fontSize: 10,
              lineHeight: 1.36,
              color: "#0f172a",
              wordBreak: "keep-all",
            }}
          >
            <div>
              {item.questionLines.map((qLine, qIdx) => (
                <div key={qIdx}>{qLine}</div>
              ))}
            </div>
            <div
              style={{
                marginTop: isPage2 ? 7 : 5,
                fontWeight: 800,
                whiteSpace: "pre-line",
              }}
            >
              {item.criteriaText}
            </div>
          </td>
          <td
            style={{
              border: CELL_BORDER,
              padding: "4px 2px",
              textAlign: "center",
              verticalAlign: "middle",
              fontWeight: 800,
              fontSize: 11,
            }}
          >
            {item.maxPoints}
          </td>
          <td
            style={{
              border: CELL_BORDER,
              padding: "4px 2px",
              textAlign: "center",
              verticalAlign: "middle",
              fontWeight: 800,
              fontSize: 11.5,
            }}
          >
            {isValidScoreNumber(v1) ? v1 : ""}
          </td>
          <td
            style={{
              border: CELL_BORDER,
              padding: "4px 2px",
              textAlign: "center",
              verticalAlign: "middle",
              fontWeight: 800,
              fontSize: 11.5,
            }}
          >
            {isValidScoreNumber(v2) ? v2 : ""}
          </td>
          <td
            style={{
              border: CELL_BORDER,
              padding: "4px 2px",
              textAlign: "center",
              verticalAlign: "middle",
              fontWeight: 800,
              fontSize: 11.5,
            }}
          >
            {isValidScoreNumber(v3) ? v3 : ""}
          </td>
        </tr>
      );
    });
  };

  const renderSignatureCell = (sig: string, name: string) => (
    <td
      style={{
        border: CELL_BORDER,
        height: 54,
        padding: "2px 2px",
        textAlign: "center",
        verticalAlign: "middle",
        position: "relative",
      }}
    >
      {sig ? (
        <img
          src={sig}
          alt={name || "평가자 서명"}
          style={{
            maxWidth: "100%",
            maxHeight: showNamesInApproval && name ? 36 : 48,
            objectFit: "contain",
            display: "block",
            margin: "0 auto",
            mixBlendMode: "multiply",
          }}
        />
      ) : null}
      {showNamesInApproval && name && (
        <div
          style={{
            fontSize: 8.5,
            fontWeight: 700,
            color: "#334155",
            lineHeight: 1.1,
            marginTop: 1,
          }}
        >
          {name}
        </div>
      )}
    </td>
  );

  return (
    <div>
      {/* ========== 1페이지 (상단 타이틀·3인 결재란 + 1~11번) ========== */}
      <section className="score-a4-sheet">
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: "fixed",
            border: "1.5px solid #0f172a",
            marginBottom: 8,
            color: "#0f172a",
          }}
        >
          {renderColGroup()}
          <tbody>
            <tr>
              <th
                style={{
                  border: CELL_BORDER,
                  padding: "6px 3px",
                  fontSize: 11,
                  fontWeight: 700,
                  textAlign: "center",
                }}
              >
                평가일자
              </th>
              <th
                colSpan={3}
                style={{
                  border: CELL_BORDER,
                  padding: "7px 8px",
                  fontSize: 20,
                  fontWeight: 900,
                  textAlign: "center",
                  letterSpacing: "1px",
                }}
              >
                협력업체 안전수준평가표
              </th>
              <th
                style={{
                  border: CELL_BORDER,
                  padding: "5px 2px",
                  fontSize: 10.5,
                  fontWeight: 700,
                  textAlign: "center",
                }}
              >
                1차 평가자
              </th>
              <th
                style={{
                  border: CELL_BORDER,
                  padding: "5px 2px",
                  fontSize: 10.5,
                  fontWeight: 700,
                  textAlign: "center",
                }}
              >
                2차 평가자
              </th>
              <th
                style={{
                  border: CELL_BORDER,
                  padding: "5px 2px",
                  fontSize: 10.5,
                  fontWeight: 700,
                  textAlign: "center",
                }}
              >
                3차 평가자
              </th>
            </tr>
            <tr>
              <td
                style={{
                  border: CELL_BORDER,
                  padding: "4px 2px",
                  fontSize: 10.2,
                  fontWeight: 600,
                  textAlign: "center",
                  whiteSpace: "nowrap",
                }}
              >
                {formatEvalDateDots(evalDate, evalYear)}
              </td>
              <td
                colSpan={3}
                style={{
                  border: CELL_BORDER,
                  padding: "6px 10px",
                  fontSize: 13.5,
                  fontWeight: 800,
                  textAlign: "center",
                }}
              >
                <span
                  style={{
                    display: "inline-block",
                    borderBottom: "1.5px solid #0f172a",
                    padding: "0 12px 2px 6px",
                    maxWidth: "100%",
                    whiteSpace: "nowrap",
                  }}
                >
                  업체명 : &nbsp; {partner}
                </span>
              </td>
              {renderSignatureCell(
                scoreRow.eval1_signature,
                (scoreRow.eval1_name || "").trim() || DEFAULT_EVALUATOR_NAMES[1]
              )}
              {renderSignatureCell(
                scoreRow.eval2_signature,
                (scoreRow.eval2_name || "").trim() || DEFAULT_EVALUATOR_NAMES[2]
              )}
              {renderSignatureCell(
                scoreRow.eval3_signature,
                (scoreRow.eval3_name || "").trim() || DEFAULT_EVALUATOR_NAMES[3]
              )}
            </tr>
          </tbody>
        </table>

        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: "fixed",
            border: "1.5px solid #0f172a",
            color: "#0f172a",
          }}
        >
          {renderColGroup()}
          {renderTableHead()}
          <tbody>{renderRows(page1Items, false)}</tbody>
        </table>
      </section>

      {/* ========== 2페이지 (12~19번 + 합계 + 감점 사유 비고 요약) ========== */}
      <section className="score-a4-sheet score-page-break">
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: "fixed",
            border: "1.5px solid #0f172a",
            color: "#0f172a",
          }}
        >
          {renderColGroup()}
          {renderTableHead()}
          <tbody>
            {renderRows(page2Items, true)}
            <tr style={{ background: "#f8fafc" }}>
              <th
                colSpan={3}
                style={{
                  border: CELL_BORDER,
                  padding: "9px 8px",
                  textAlign: "center",
                  fontSize: 12.5,
                  fontWeight: 900,
                  letterSpacing: "3px",
                }}
              >
                합 &nbsp; 계
              </th>
              <th
                style={{
                  border: CELL_BORDER,
                  padding: "9px 2px",
                  textAlign: "center",
                  fontSize: 12,
                  fontWeight: 900,
                }}
              >
                100
              </th>
              <th
                style={{
                  border: CELL_BORDER,
                  padding: "9px 2px",
                  textAlign: "center",
                  fontSize: 12.5,
                  fontWeight: 900,
                }}
              >
                {tot1 !== null ? tot1 : ""}
              </th>
              <th
                style={{
                  border: CELL_BORDER,
                  padding: "9px 2px",
                  textAlign: "center",
                  fontSize: 12.5,
                  fontWeight: 900,
                }}
              >
                {tot2 !== null ? tot2 : ""}
              </th>
              <th
                style={{
                  border: CELL_BORDER,
                  padding: "9px 2px",
                  textAlign: "center",
                  fontSize: 12.5,
                  fontWeight: 900,
                }}
              >
                {tot3 !== null ? tot3 : ""}
              </th>
            </tr>
          </tbody>
        </table>

        {commentSummaryRows.length > 0 && (
          <div
            style={{
              marginTop: 8,
              border: "1px solid #0f172a",
              padding: "6px 8px",
              fontSize: 9.8,
              lineHeight: 1.4,
              color: "#0f172a",
            }}
          >
            <div style={{ fontWeight: 900, marginBottom: 3 }}>
              ■ 감점 사유 및 평가자 비고 요약
            </div>
            {commentSummaryRows.map((row) => (
              <div key={`cm_sum_${row.no}`} style={{ marginBottom: 2 }}>
                <b>[{row.no}번]</b> {row.text}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SafetyScorePageContent() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();
  const autoPrintParam = searchParams.get("print") === "1";

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");
  const [viewerStep, setViewerStep] = useState<EvaluatorStep>(1);
  const [scoreRow, setScoreRow] =
    useState<EvalSafetyScoreRowWithComments | null>(null);
  const [campaign, setCampaign] = useState<EvalCampaignRow | null>(null);
  const [ceoName, setCeoName] = useState<string>("");
  const [docRow, setDocRow] = useState<EvalCompanyDocRow | null>(null);
  const [riskCampaigns, setRiskCampaigns] = useState<EvalRiskCampaignLite[]>(
    []
  );

  // 현재 차수 입력 상태 (점수 + 감점 비고 코멘트)
  const [draftScores, setDraftScores] = useState<SafetyScoreMap>({});
  const [draftComments, setDraftComments] = useState<SafetyCommentMap>({});
  const [evaluatorName, setEvaluatorName] = useState<string>("");
  const [evalDate, setEvalDate] = useState<string>(getTodayYmd());
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isExited, setIsExited] = useState<boolean>(false);
  const [printPreviewMode, setPrintPreviewMode] =
    useState<boolean>(autoPrintParam);
  const [showNamesInApproval, setShowNamesInApproval] =
    useState<boolean>(false);

  // 제출 서류 모달 상태
  const [docViewerOpen, setDocViewerOpen] = useState<boolean>(false);
  const [docViewerOnlyCode, setDocViewerOnlyCode] = useState<string>("");

  // 서명 모달 상태
  const [signModalOpen, setSignModalOpen] = useState<boolean>(false);
  const [keepExistingSig, setKeepExistingSig] = useState<boolean>(false);
  const [hasDrawnSig, setHasDrawnSig] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  function syncDraftFromRow(
    row: EvalSafetyScoreRowWithComments,
    step: EvaluatorStep
  ) {
    const stepScores =
      step === 1
        ? row.eval1_scores
        : step === 2
        ? row.eval2_scores
        : row.eval3_scores;
    const stepComments =
      step === 1
        ? row.eval1_comments
        : step === 2
        ? row.eval2_comments
        : row.eval3_comments;
    const stepName =
      step === 1
        ? row.eval1_name
        : step === 2
        ? row.eval2_name
        : row.eval3_name;

    setDraftScores(normalizeScoreMap(stepScores));
    setDraftComments(normalizeCommentMap(stepComments));
    setEvaluatorName((stepName || "").trim() || DEFAULT_EVALUATOR_NAMES[step]);
    setEvalDate(row.eval_date || getTodayYmd());
  }

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      if (!configured) {
        setLoadError("Supabase 연결 설정을 확인해 주세요.");
        setLoading(false);
        return;
      }
      if (!token) {
        setLoadError("유효하지 않은 평가 링크입니다. (토큰 누락)");
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError("");
      const { data, error } = await supabase.rpc("eval_score_load_by_token", {
        p_token: token,
      });

      if (cancelled) return;
      setLoading(false);

      if (error) {
        setLoadError(
          `평가 데이터를 불러오지 못했습니다: ${error.message} (1단계 SQL 실행 여부를 확인해 주세요)`
        );
        return;
      }

      const res = data as ScoreLoadResponse;
      if (!res?.ok || !res.score || !res.campaign || !res.viewer_step) {
        setLoadError(res?.message || "평가 링크 정보를 찾을 수 없습니다.");
        return;
      }

      setViewerStep(res.viewer_step);
      setScoreRow(res.score);
      setCampaign(res.campaign);
      setCeoName(res.ceo_name || "");
      setDocRow(res.doc || null);
      setRiskCampaigns(res.risk_campaigns || []);
      syncDraftFromRow(res.score, res.viewer_step);
      setIsEditing(false);
    }

    loadData();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // 서명 캔버스 초기화
  useEffect(() => {
    if (!signModalOpen || keepExistingSig) return;
    const timer = window.setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = "#0f172a";
      setHasDrawnSig(false);
    }, 40);
    return () => window.clearTimeout(timer);
  }, [signModalOpen, keepExistingSig]);

  function getCanvasPos(
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCanvasPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCanvasPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasDrawnSig) setHasDrawnSig(true);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function clearSignatureCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    setHasDrawnSig(false);
  }

  if (loading) {
    return (
      <main className="shell" style={{ maxWidth: 520, paddingTop: 64 }}>
        <div className="card" style={{ textAlign: "center", padding: 32 }}>
          <b>협력업체 안전수준평가표를 불러오는 중...</b>
        </div>
      </main>
    );
  }

  if (loadError || !scoreRow || !campaign) {
    return (
      <main className="shell" style={{ maxWidth: 520, paddingTop: 64 }}>
        <div className="card" style={{ padding: 26 }}>
          <div className="brand">DOSCO PARTNER EVAL</div>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>
            평가 화면을 열 수 없습니다
          </h1>
          <p style={{ color: "#dc2626", fontSize: 14, lineHeight: 1.6 }}>
            {loadError || "평가 정보를 확인할 수 없습니다."}
          </p>
        </div>
      </main>
    );
  }

  const currentSubmittedAt =
    viewerStep === 1
      ? scoreRow.eval1_submitted_at
      : viewerStep === 2
      ? scoreRow.eval2_submitted_at
      : scoreRow.eval3_submitted_at;

  const existingSignature =
    viewerStep === 1
      ? scoreRow.eval1_signature
      : viewerStep === 2
      ? scoreRow.eval2_signature
      : scoreRow.eval3_signature;

  const isStepCompleted = Boolean(currentSubmittedAt);
  const isFormEditable = !printPreviewMode && (!isStepCompleted || isEditing);

  const { total: draftTotal, answeredCount } =
    calculateScoreMapTotal(draftScores);
  const summary = summarizeSafetyScoreRow(scoreRow);

  const prev1Scores = normalizeScoreMap(scoreRow.eval1_scores);
  const prev2Scores = normalizeScoreMap(scoreRow.eval2_scores);
  const prev1Comments = normalizeCommentMap(scoreRow.eval1_comments);
  const prev2Comments = normalizeCommentMap(scoreRow.eval2_comments);

  const linkedRiskFiles = buildLinkedRiskFilesForSlot(
    riskCampaigns,
    campaign,
    scoreRow.partner,
    scoreRow.plant
  );

  function buildCleanedCommentsForSave(): SafetyCommentMap {
    const cleaned: SafetyCommentMap = {};
    for (const item of SAFETY_SCORE_ITEMS) {
      const k = String(item.no);
      const val = draftScores[k];
      const text = (draftComments[k] || "").trim();
      if (!text) continue;
      if (!isValidScoreNumber(val) || val < item.maxPoints || val <= 0) {
        cleaned[k] = text;
      }
    }
    return cleaned;
  }

  async function callSaveRpc(params: {
    scores: SafetyScoreMap;
    comments: SafetyCommentMap;
    total: number | null;
    signature: string;
    submit: boolean;
  }) {
    const resolvedName =
      evaluatorName.trim() || DEFAULT_EVALUATOR_NAMES[viewerStep];

    const firstTry = await supabase.rpc("eval_score_save_by_token", {
      p_token: token,
      p_name: resolvedName,
      p_scores: params.scores,
      p_total: params.total,
      p_signature: params.signature,
      p_eval_date: evalDate || null,
      p_submit: params.submit,
      p_comments: params.comments,
    });

    if (
      firstTry.error &&
      (firstTry.error.message.includes("p_comments") ||
        firstTry.error.message.includes("function public.eval_score_save_by_token"))
    ) {
      return supabase.rpc("eval_score_save_by_token", {
        p_token: token,
        p_name: resolvedName,
        p_scores: params.scores,
        p_total: params.total,
        p_signature: params.signature,
        p_eval_date: evalDate || null,
        p_submit: params.submit,
      });
    }

    return firstTry;
  }

  function handleSelectScore(itemNo: number, val: number) {
    if (!isFormEditable) return;
    setDraftScores((prev) => ({
      ...prev,
      [String(itemNo)]: val,
    }));
  }

  function handleChangeComment(itemNo: number, text: string) {
    if (!isFormEditable) return;
    setDraftComments((prev) => ({
      ...prev,
      [String(itemNo)]: text,
    }));
  }

  function openDocViewer(onlyCode = "") {
    setDocViewerOnlyCode(onlyCode);
    setDocViewerOpen(true);
  }

  async function handleSaveDraft() {
    if (saving || !scoreRow) return;
    const cleanedComments = buildCleanedCommentsForSave();
    setSaving(true);
    const { data, error } = await callSaveRpc({
      scores: draftScores,
      comments: cleanedComments,
      total: answeredCount > 0 ? draftTotal : null,
      signature: "",
      submit: false,
    });
    setSaving(false);

    if (error) {
      setToast({ type: "error", text: `임시저장 실패: ${error.message}` });
      return;
    }
    const res = data as ScoreSaveResponse;
    if (!res?.ok || !res.score) {
      setToast({
        type: "error",
        text: res?.message || "임시저장에 실패했습니다.",
      });
      return;
    }

    const updatedRow: EvalSafetyScoreRowWithComments = {
      ...res.score,
      ...(viewerStep === 1
        ? { eval1_comments: res.score.eval1_comments ?? cleanedComments }
        : viewerStep === 2
        ? { eval2_comments: res.score.eval2_comments ?? cleanedComments }
        : { eval3_comments: res.score.eval3_comments ?? cleanedComments }),
    };
    setScoreRow(updatedRow);
    setToast({
      type: "success",
      text: `임시저장 완료 (${answeredCount} / ${SAFETY_SCORE_ITEMS.length}문항 · 현재 ${draftTotal}점)`,
    });
  }

  function handleOpenSignModal() {
    const missing = SAFETY_SCORE_ITEMS.filter(
      (it) => !isValidScoreNumber(draftScores[String(it.no)])
    );
    if (missing.length > 0) {
      const firstNo = missing[0].no;
      alert(
        `아직 점수가 선택되지 않은 항목이 ${missing.length}건 있습니다.\n(${missing
          .map((m) => `${m.no}번`)
          .join(", ")})`
      );
      const el = document.getElementById(`eval-q-row-${firstNo}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setKeepExistingSig(Boolean(existingSignature));
    setSignModalOpen(true);
  }

  async function handleFinalSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !scoreRow) return;

    let sigDataUrl = "";
    if (keepExistingSig && existingSignature) {
      sigDataUrl = existingSignature;
    } else {
      if (!hasDrawnSig || !canvasRef.current) {
        alert("서명란에 서명을 입력해 주세요.");
        return;
      }
      sigDataUrl = canvasRef.current.toDataURL("image/png");
    }

    const cleanedComments = buildCleanedCommentsForSave();
    setSaving(true);
    const { data, error } = await callSaveRpc({
      scores: draftScores,
      comments: cleanedComments,
      total: draftTotal,
      signature: sigDataUrl,
      submit: true,
    });
    setSaving(false);

    if (error) {
      alert(`제출 오류: ${error.message}`);
      return;
    }
    const res = data as ScoreSaveResponse;
    if (!res?.ok || !res.score) {
      alert(res?.message || "평가 제출에 실패했습니다.");
      return;
    }

    const updatedRow: EvalSafetyScoreRowWithComments = {
      ...res.score,
      ...(viewerStep === 1
        ? { eval1_comments: res.score.eval1_comments ?? cleanedComments }
        : viewerStep === 2
        ? { eval2_comments: res.score.eval2_comments ?? cleanedComments }
        : { eval3_comments: res.score.eval3_comments ?? cleanedComments }),
    };
    setScoreRow(updatedRow);
    setSignModalOpen(false);
    setIsEditing(false);
    setPrintPreviewMode(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    setToast({
      type: "success",
      text: `${STEP_ROLE_LABELS[viewerStep]} 평가 제출이 완료되었습니다.`,
    });
  }

  async function handleCopyNextStepLink(
    targetStep: 2 | 3,
    withMessage: boolean
  ) {
    if (!scoreRow || !campaign) return;
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://dosco-tbm-system.pages.dev";
    const nextToken =
      targetStep === 2 ? scoreRow.eval2_token : scoreRow.eval3_token;
    const url = `${origin}/partner-eval/score?token=${nextToken}`;
    const roleTitle = targetStep === 2 ? "2차 평가" : "3차 최종 평가(공장장)";
    const textToCopy = withMessage
      ? [
          `[${campaign.title} — 안전수준평가 요청]`,
          `대상 협력사: ${scoreRow.partner}`,
          `평가 단계: ${roleTitle}`,
          `평가 링크: ${url}`,
          "",
          "※ 위 링크에서 [제출된 평가서류 전체 보기]로 서류와 이전 평가자의 감점 비고를 확인하신 뒤 평점 입력 및 서명 제출을 부탁드립니다.",
        ].join("\n")
      : url;

    const ok = await copyText(textToCopy);
    if (ok) {
      setToast({
        type: "success",
        text: withMessage
          ? `${roleTitle} 안내 문구가 복사되었습니다.`
          : `${roleTitle} 전용 링크가 복사되었습니다.`,
      });
    } else {
      window.prompt("아래 내용을 복사해 전달해 주세요.", textToCopy);
    }
  }

  function handleExitEvaluation() {
    setIsExited(true);
    try {
      window.close();
    } catch {
      // ignore
    }
  }

  if (isExited) {
    return (
      <main className="shell" style={{ maxWidth: 520, paddingTop: 72 }}>
        <div
          className="card"
          style={{ textAlign: "center", padding: "36px 24px" }}
        >
          <div style={{ fontSize: 40, marginBottom: 10 }}>✅</div>
          <h1 style={{ fontSize: 21, margin: "0 0 8px 0", color: "#0f172a" }}>
            안전수준평가가 정상 종료되었습니다
          </h1>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.6 }}>
            <b>{scoreRow.partner}</b> ({STEP_ROLE_LABELS[viewerStep]}) 평가 및
            서명이 저장되었습니다.
            <br />
            이제 현재 브라우저 창(탭)을 닫으셔도 됩니다.
          </p>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: 8,
              marginTop: 20,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="btn secondary"
              onClick={() => setIsExited(false)}
            >
              평가표 다시 확인 / 수정하기
            </button>
          </div>
        </div>
      </main>
    );
  }

  const showSheetOnScreen = printPreviewMode || !isFormEditable;

  return (
    <div
      className="score-page-root"
      style={{
        background: "#f1f5f9",
        minHeight: "100vh",
        paddingBottom: isFormEditable ? 92 : 48,
      }}
    >
      <style>{`
        .score-a4-sheet {
          background: #ffffff;
          color: #0f172a;
          width: 210mm;
          max-width: 100%;
          margin: 0 auto 20px auto;
          padding: 9mm 9mm;
          box-sizing: border-box;
          border-radius: 6px;
          border: 1px solid #cbd5e1;
          box-shadow: 0 4px 16px rgba(15, 23, 42, 0.12);
        }
        .score-print-hidden-stage {
          display: none;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body:not(.eval-admin-printing) {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body:not(.eval-admin-printing) .no-print {
            display: none !important;
          }
          body:not(.eval-admin-printing) .score-page-root {
            background: #ffffff !important;
            padding: 0 !important;
            min-height: auto !important;
          }
          body:not(.eval-admin-printing) .score-print-hidden-stage {
            display: block !important;
          }
          body:not(.eval-admin-printing) .score-a4-sheet {
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
          }
          body:not(.eval-admin-printing) .score-page-break {
            page-break-before: always !important;
            break-before: page !important;
          }
          body:not(.eval-admin-printing) .score-a4-sheet table {
            font-size: 9.2px !important;
            line-height: 1.24 !important;
          }
          body:not(.eval-admin-printing) .score-a4-sheet th,
          body:not(.eval-admin-printing) .score-a4-sheet td {
            padding-top: 3px !important;
            padding-bottom: 3px !important;
          }
        }
      `}</style>

      {/* 상단 고정 제어 바 */}
      <header
        className="no-print"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 1100,
          background: "#0f172a",
          color: "#f8fafc",
          padding: "11px 16px",
          borderBottom: "1px solid #334155",
          boxShadow: "0 4px 12px rgba(15, 23, 42, 0.25)",
        }}
      >
        <div
          style={{
            maxWidth: 1120,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: "2px 9px",
                  borderRadius: 999,
                  background:
                    viewerStep === 3
                      ? "#fef3c7"
                      : viewerStep === 2
                      ? "#dbeafe"
                      : "#ede9fe",
                  color:
                    viewerStep === 3
                      ? "#b45309"
                      : viewerStep === 2
                      ? "#1d4ed8"
                      : "#5b21b6",
                }}
              >
                {STEP_ROLE_LABELS[viewerStep]}
              </span>
              <b style={{ fontSize: 16.5 }}>
                {scoreRow.partner} — 협력업체 안전수준평가
              </b>
              {scoreRow.plant !== "전체" && (
                <span style={{ fontSize: 12, color: "#cbd5e1" }}>
                  ({EVAL_PLANT_LABELS[scoreRow.plant]})
                </span>
              )}
            </div>
            <div style={{ fontSize: 11.5, color: "#94a3b8", marginTop: 2 }}>
              {campaign.title} · 업체 서류 상태:{" "}
              <b
                style={{ color: docRow?.submitted_at ? "#4ade80" : "#fbbf24" }}
              >
                {docRow?.submitted_at
                  ? "제출완료"
                  : docRow
                  ? "임시저장본"
                  : "미제출"}
              </b>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn"
              onClick={() => openDocViewer("")}
              style={{
                background: "#0284c7",
                borderColor: "#0284c7",
                fontWeight: 800,
                fontSize: 13,
                padding: "8px 14px",
              }}
            >
              📄 제출된 평가서류 전체 보기
            </button>

            <button
              type="button"
              className="btn secondary"
              onClick={() => setPrintPreviewMode((v) => !v)}
              style={{
                background: printPreviewMode ? "#f8fafc" : "#1e293b",
                color: printPreviewMode ? "#0f172a" : "#f8fafc",
                borderColor: "#475569",
                fontWeight: 700,
                fontSize: 12.5,
                padding: "8px 12px",
              }}
            >
              {printPreviewMode ? "← 채점 화면으로" : "👁️ 평가표 양식 보기"}
            </button>

            <button
              type="button"
              className="btn secondary"
              onClick={() => window.print()}
              style={{
                background: "#1e293b",
                color: "#f8fafc",
                borderColor: "#475569",
                fontWeight: 800,
                fontSize: 12.5,
                padding: "8px 13px",
              }}
            >
              🖨️ A4 인쇄 / PDF
            </button>
          </div>
        </div>
      </header>

      <main
        className="shell no-print"
        style={{ maxWidth: 1120, paddingTop: 18 }}
      >
        {/* 평가 완료 상태 배너 */}
        {isStepCompleted && !isEditing && (
          <div
            className="card"
            style={{
              border: "2px solid #16a34a",
              background: "#f0fdf4",
              padding: "18px 20px",
              marginBottom: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 17,
                    fontWeight: 900,
                    color: "#15803d",
                  }}
                >
                  ✅ [{scoreRow.partner}] {STEP_ROLE_LABELS[viewerStep]} 평가가
                  완료되었습니다.
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "#1e293b",
                    marginTop: 4,
                    fontWeight: 600,
                  }}
                >
                  제출 점수: <b>{draftTotal}점 / 100점</b>
                  {evaluatorName ? ` · 평가자: ${evaluatorName}` : ""}
                  {" · "}제출일시: {formatDateTimeKo(currentSubmittedAt)}
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    setPrintPreviewMode(false);
                    setIsEditing(true);
                  }}
                  style={{
                    background: "#ffffff",
                    color: "#1d4ed8",
                    borderColor: "#93c5fd",
                    fontWeight: 800,
                    padding: "9px 16px",
                    fontSize: 13.5,
                  }}
                >
                  ✏️ 수정하기
                </button>

                <button
                  type="button"
                  className="btn"
                  onClick={handleExitEvaluation}
                  style={{
                    background: "#15803d",
                    borderColor: "#15803d",
                    fontWeight: 800,
                    padding: "9px 20px",
                    fontSize: 13.5,
                  }}
                >
                  🚪 종료하기
                </button>
              </div>
            </div>

            {(viewerStep === 1 || viewerStep === 2) && (
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: "1px dashed #86efac",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: "#166534",
                  }}
                >
                  👉 다음 단계 평가자에게 아래 전용 링크를 전달해 평가를
                  이어가세요:
                </span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {viewerStep === 1 && (
                    <>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => handleCopyNextStepLink(2, false)}
                        style={{
                          background: "#ffffff",
                          borderColor: "#86efac",
                          color: "#15803d",
                          fontWeight: 800,
                          fontSize: 12.5,
                          padding: "6px 12px",
                        }}
                      >
                        🔗 2차 평가자 링크 복사
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => handleCopyNextStepLink(2, true)}
                        style={{
                          background: "#ffffff",
                          borderColor: "#86efac",
                          color: "#15803d",
                          fontWeight: 700,
                          fontSize: 12.5,
                          padding: "6px 12px",
                        }}
                      >
                        💬 2차 안내문구 복사
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => handleCopyNextStepLink(3, false)}
                    style={{
                      background: "#ffffff",
                      borderColor: "#fcd34d",
                      color: "#b45309",
                      fontWeight: 800,
                      fontSize: 12.5,
                      padding: "6px 12px",
                    }}
                  >
                    🔗 3차(공장장) 평가 링크 복사
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => handleCopyNextStepLink(3, true)}
                    style={{
                      background: "#ffffff",
                      borderColor: "#fcd34d",
                      color: "#b45309",
                      fontWeight: 700,
                      fontSize: 12.5,
                      padding: "6px 12px",
                    }}
                  >
                    💬 3차 안내문구 복사
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 상단 평가자 기본 정보 & 3인 진행 현황 요약 */}
        <div
          className="card"
          style={{ padding: "14px 16px", marginBottom: 16 }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
<label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12.5,
                  fontWeight: 800,
                }}
              >
                평가일자{viewerStep !== 1 ? " (1차 기준 고정)" : ""}:
                <input
                  type="date"
                  className="input"
                  disabled={!isFormEditable || viewerStep !== 1}
                  readOnly={viewerStep !== 1}
                  title={
                    viewerStep !== 1
                      ? "평가일자는 1차 평가자의 평가일자로 고정됩니다."
                      : undefined
                  }
                  value={evalDate}
                  onChange={(e) => {
                    if (viewerStep === 1) {
                      setEvalDate(e.target.value);
                    }
                  }}
                  style={{
                    width: 148,
                    padding: "5px 8px",
                    fontSize: 12.5,
                    background: viewerStep !== 1 ? "#f1f5f9" : undefined,
                    color: viewerStep !== 1 ? "#475569" : undefined,
                    cursor: viewerStep !== 1 ? "not-allowed" : undefined,
                  }}
                />
              </label>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12.5,
                  fontWeight: 800,
                }}
              >
                {viewerStep}차 평가자 성명:
                <input
                  className="input"
                  disabled={!isFormEditable}
                  placeholder="성명 입력"
                  value={evaluatorName}
                  onChange={(e) => setEvaluatorName(e.target.value)}
                  style={{ width: 130, padding: "5px 8px", fontSize: 12.5 }}
                />
              </label>

              {showSheetOnScreen && (
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 12,
                    color: "#475569",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showNamesInApproval}
                    onChange={(e) => setShowNamesInApproval(e.target.checked)}
                  />
                  결재란 서명 아래 성명 표시
                </label>
              )}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
                fontSize: 12,
              }}
            >
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 8,
                  background:
                    viewerStep === 1
                      ? "#dbeafe"
                      : summary.done1
                      ? "#dcfce7"
                      : "#f1f5f9",
                  color:
                    viewerStep === 1
                      ? "#1d4ed8"
                      : summary.done1
                      ? "#15803d"
                      : "#64748b",
                  fontWeight: 800,
                }}
              >
                1차(
                {(scoreRow.eval1_name || "").trim() ||
                  DEFAULT_EVALUATOR_NAMES[1]}
                ):{" "}
                {viewerStep === 1 && isFormEditable
                  ? `${draftTotal}점(작성중)`
                  : summary.total1 !== null
                  ? `${summary.total1}점`
                  : "대기"}
              </span>
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 8,
                  background:
                    viewerStep === 2
                      ? "#dbeafe"
                      : summary.done2
                      ? "#dcfce7"
                      : "#f1f5f9",
                  color:
                    viewerStep === 2
                      ? "#1d4ed8"
                      : summary.done2
                      ? "#15803d"
                      : "#64748b",
                  fontWeight: 800,
                }}
              >
                2차(
                {(scoreRow.eval2_name || "").trim() ||
                  DEFAULT_EVALUATOR_NAMES[2]}
                ):{" "}
                {viewerStep === 2 && isFormEditable
                  ? `${draftTotal}점(작성중)`
                  : summary.total2 !== null
                  ? `${summary.total2}점`
                  : "대기"}
              </span>
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 8,
                  background:
                    viewerStep === 3
                      ? "#dbeafe"
                      : summary.done3
                      ? "#dcfce7"
                      : "#f1f5f9",
                  color:
                    viewerStep === 3
                      ? "#1d4ed8"
                      : summary.done3
                      ? "#15803d"
                      : "#64748b",
                  fontWeight: 800,
                }}
              >
                3차(
                {(scoreRow.eval3_name || "").trim() ||
                  DEFAULT_EVALUATOR_NAMES[3]}
                ):{" "}
                {viewerStep === 3 && isFormEditable
                  ? `${draftTotal}점(작성중)`
                  : summary.total3 !== null
                  ? `${summary.total3}점`
                  : "대기"}
              </span>
            </div>
          </div>
        </div>

        {/* 채점 입력 화면 */}
        {isFormEditable && (
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div
              style={{
                padding: "12px 16px",
                background: "#f8fafc",
                borderBottom: "1px solid #cbd5e1",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div>
                <b style={{ fontSize: 14.5, color: "#0f172a" }}>
                  📝 세부 평가 항목 채점 (총 19문항 · 100점 만점)
                </b>
                <span
                  className="muted"
                  style={{ fontSize: 12, marginLeft: 8 }}
                >
                  만점 미만 점수를 선택하면 하단에 감점 사유(비고)를 한 줄로
                  남겨 다음 평가자에게 전달할 수 있습니다.
                </span>
              </div>
              {isEditing && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    syncDraftFromRow(scoreRow, viewerStep);
                    setIsEditing(false);
                  }}
                  style={{ padding: "4px 10px", fontSize: 12 }}
                >
                  수정 취소
                </button>
              )}
            </div>

            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  minWidth: 800,
                  fontSize: 13,
                }}
              >
                <thead>
                  <tr style={{ background: "#f1f5f9" }}>
                    <th
                      style={{
                        borderBottom: "1.5px solid #cbd5e1",
                        borderRight: "1px solid #e2e8f0",
                        padding: "9px 8px",
                        width: 92,
                        textAlign: "center",
                      }}
                    >
                      구분
                    </th>
                    <th
                      style={{
                        borderBottom: "1.5px solid #cbd5e1",
                        borderRight: "1px solid #e2e8f0",
                        padding: "9px 6px",
                        width: 44,
                        textAlign: "center",
                      }}
                    >
                      번호
                    </th>
                    <th
                      style={{
                        borderBottom: "1.5px solid #cbd5e1",
                        borderRight: "1px solid #e2e8f0",
                        padding: "9px 12px",
                        textAlign: "left",
                      }}
                    >
                      평가 항목 및 배점 기준
                    </th>
                    <th
                      style={{
                        borderBottom: "1.5px solid #cbd5e1",
                        borderRight: "1px solid #e2e8f0",
                        padding: "9px 6px",
                        width: 58,
                        textAlign: "center",
                      }}
                    >
                      만점
                    </th>
                    {viewerStep >= 2 && (
                      <th
                        style={{
                          borderBottom: "1.5px solid #cbd5e1",
                          borderRight: "1px solid #e2e8f0",
                          padding: "9px 6px",
                          width: 72,
                          textAlign: "center",
                          background: "#f8fafc",
                          color: "#475569",
                        }}
                      >
                        1차 평점
                      </th>
                    )}
                    {viewerStep === 3 && (
                      <th
                        style={{
                          borderBottom: "1.5px solid #cbd5e1",
                          borderRight: "1px solid #e2e8f0",
                          padding: "9px 6px",
                          width: 72,
                          textAlign: "center",
                          background: "#f8fafc",
                          color: "#475569",
                        }}
                      >
                        2차 평점
                      </th>
                    )}
                    <th
                      style={{
                        borderBottom: "1.5px solid #cbd5e1",
                        padding: "9px 10px",
                        width: 290,
                        textAlign: "center",
                        background: "#eff6ff",
                        color: "#1d4ed8",
                      }}
                    >
                      {viewerStep}차 평점 선택 및 감점 비고
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {SAFETY_SCORE_ITEMS.map((item, idx) => {
                    const prevSec =
                      idx > 0 ? SAFETY_SCORE_ITEMS[idx - 1].section : null;
                    const isFirstSec = item.section !== prevSec;
                    const secCount = SAFETY_SCORE_ITEMS.filter(
                      (x) => x.section === item.section
                    ).length;
                    const secDef = SAFETY_SCORE_SECTIONS.find(
                      (s) => s.key === item.section
                    );

                    const k = String(item.no);
                    const selectedVal = draftScores[k];
                    const hasSelected = isValidScoreNumber(selectedVal);
                    const isBelowMax =
                      hasSelected &&
                      (selectedVal < item.maxPoints || selectedVal <= 0);

                    const prev1Val = prev1Scores[k];
                    const prev2Val = prev2Scores[k];
                    const prev1Note =
                      viewerStep >= 2 ? (prev1Comments[k] || "").trim() : "";
                    const prev2Note =
                      viewerStep === 3 ? (prev2Comments[k] || "").trim() : "";
                    const myComment = draftComments[k] || "";

                    return (
                      <tr
                        key={`edit_q_${item.no}`}
                        id={`eval-q-row-${item.no}`}
                        style={{
                          background: hasSelected ? "#ffffff" : "#fffdf7",
                        }}
                      >
                        {isFirstSec && secDef && (
                          <td
                            rowSpan={secCount}
                            style={{
                              borderBottom: "1px solid #cbd5e1",
                              borderRight: "1px solid #e2e8f0",
                              padding: "10px 6px",
                              textAlign: "center",
                              fontWeight: 800,
                              background: "#f8fafc",
                              fontSize: 12.5,
                              lineHeight: 1.45,
                            }}
                          >
                            <div style={{ color: "#1d4ed8" }}>
                              {secDef.codeLabel}
                            </div>
                            {secDef.titleLines.map((ln, i2) => (
                              <div key={i2}>{ln}</div>
                            ))}
                            <div
                              style={{
                                fontSize: 11.5,
                                color: "#64748b",
                                marginTop: 3,
                              }}
                            >
                              ({secDef.totalPoints}점)
                            </div>
                          </td>
                        )}

                        <td
                          style={{
                            borderBottom: "1px solid #e2e8f0",
                            borderRight: "1px solid #e2e8f0",
                            textAlign: "center",
                            fontWeight: 800,
                            color: "#334155",
                          }}
                        >
                          {item.no}
                        </td>

                        <td
                          style={{
                            borderBottom: "1px solid #e2e8f0",
                            borderRight: "1px solid #e2e8f0",
                            padding: "10px 12px",
                            lineHeight: 1.5,
                          }}
                        >
                          <div style={{ color: "#0f172a", fontWeight: 600 }}>
                            {item.questionLines.map((ln, qIdx) => (
                              <div
                                key={qIdx}
                                style={
                                  qIdx === 0
                                    ? { fontWeight: 800, fontSize: 13.5 }
                                    : { fontSize: 12.5, color: "#334155" }
                                }
                              >
                                {ln}
                              </div>
                            ))}
                          </div>
                          <div
                            style={{
                              marginTop: 5,
                              fontSize: 12,
                              fontWeight: 800,
                              color: "#1e3a8a",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {item.criteriaText}
                          </div>
                          {item.relatedDocCodes.length > 0 && (
                            <div
                              style={{
                                display: "flex",
                                gap: 5,
                                flexWrap: "wrap",
                                marginTop: 7,
                              }}
                            >
                              {item.relatedDocCodes.map((rc) => (
                                <button
                                  key={`${item.no}_${rc.code}`}
                                  type="button"
                                  onClick={() => openDocViewer(rc.code)}
                                  style={{
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    border: "1px solid #bae6fd",
                                    background: "#f0f9ff",
                                    color: "#0369a1",
                                    fontSize: 11,
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                >
                                  📄 {rc.shortLabel} 보기
                                </button>
                              ))}
                            </div>
                          )}

                          {/* 이전 평가자가 남긴 감점 사유 표시 */}
                          {(prev1Note || prev2Note) && (
                            <div
                              style={{
                                marginTop: 8,
                                display: "flex",
                                flexDirection: "column",
                                gap: 4,
                              }}
                            >
                              {prev1Note && (
                                <div
                                  style={{
                                    fontSize: 11.5,
                                    color: "#9a3412",
                                    background: "#fff7ed",
                                    border: "1px solid #fed7aa",
                                    borderRadius: 6,
                                    padding: "4px 8px",
                                  }}
                                >
                                  <b>
                                    💬 1차(
                                    {(scoreRow.eval1_name || "").trim() ||
                                      DEFAULT_EVALUATOR_NAMES[1]}
                                    ) 비고:
                                  </b>{" "}
                                  {prev1Note}
                                </div>
                              )}
                              {prev2Note && (
                                <div
                                  style={{
                                    fontSize: 11.5,
                                    color: "#1e3a8a",
                                    background: "#eff6ff",
                                    border: "1px solid #bfdbfe",
                                    borderRadius: 6,
                                    padding: "4px 8px",
                                  }}
                                >
                                  <b>
                                    💬 2차(
                                    {(scoreRow.eval2_name || "").trim() ||
                                      DEFAULT_EVALUATOR_NAMES[2]}
                                    ) 비고:
                                  </b>{" "}
                                  {prev2Note}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        <td
                          style={{
                            borderBottom: "1px solid #e2e8f0",
                            borderRight: "1px solid #e2e8f0",
                            textAlign: "center",
                            fontWeight: 900,
                            fontSize: 14,
                            color: "#475569",
                          }}
                        >
                          {item.maxPoints}
                        </td>

                        {viewerStep >= 2 && (
                          <td
                            style={{
                              borderBottom: "1px solid #e2e8f0",
                              borderRight: "1px solid #e2e8f0",
                              textAlign: "center",
                              fontWeight: 800,
                              fontSize: 14,
                              background: "#f8fafc",
                              color: "#334155",
                            }}
                          >
                            {isValidScoreNumber(prev1Val) ? prev1Val : "-"}
                          </td>
                        )}

                        {viewerStep === 3 && (
                          <td
                            style={{
                              borderBottom: "1px solid #e2e8f0",
                              borderRight: "1px solid #e2e8f0",
                              textAlign: "center",
                              fontWeight: 800,
                              fontSize: 14,
                              background: "#f8fafc",
                              color: "#334155",
                            }}
                          >
                            {isValidScoreNumber(prev2Val) ? prev2Val : "-"}
                          </td>
                        )}

                        <td
                          style={{
                            borderBottom: "1px solid #e2e8f0",
                            padding: "8px 10px",
                            background: hasSelected ? "#f8fafc" : "#fffbeb",
                            verticalAlign: "middle",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              gap: 5,
                              flexWrap: "wrap",
                            }}
                          >
                            {item.options.map((opt) => {
                              const active =
                                hasSelected && selectedVal === opt.value;
                              return (
                                <button
                                  key={`opt_${item.no}_${opt.value}`}
                                  type="button"
                                  onClick={() =>
                                    handleSelectScore(item.no, opt.value)
                                  }
                                  style={{
                                    minWidth: item.no === 17 ? 74 : 36,
                                    padding:
                                      item.no === 17 ? "6px 8px" : "6px 5px",
                                    borderRadius: 7,
                                    border: active
                                      ? "2px solid #1d4ed8"
                                      : opt.isRubric
                                      ? "1px solid #94a3b8"
                                      : "1px dashed #cbd5e1",
                                    background: active ? "#1d4ed8" : "#ffffff",
                                    color: active
                                      ? "#ffffff"
                                      : opt.isRubric
                                      ? "#0f172a"
                                      : "#64748b",
                                    fontSize: item.no === 17 ? 11.5 : 13,
                                    fontWeight:
                                      active || opt.isRubric ? 800 : 600,
                                    cursor: "pointer",
                                  }}
                                >
                                  {item.no === 17 ? opt.label : opt.value}
                                </button>
                              );
                            })}
                          </div>

                          {/* 현재 선택된 평점 실시간 확인 줄 */}
                          <div
                            style={{
                              marginTop: 5,
                              textAlign: "center",
                              fontSize: 11.5,
                              fontWeight: 800,
                              color: !hasSelected
                                ? "#b45309"
                                : isBelowMax
                                ? "#c2410c"
                                : "#15803d",
                            }}
                          >
                            {hasSelected
                              ? `선택 평점: ${selectedVal}점 / 만점 ${item.maxPoints}점`
                              : "점수를 선택해 주세요"}
                          </div>

                          {/* 만점 미만 선택 시에만 하단에 비고(감점 사유) 입력칸 표시 */}
                          {isBelowMax && (
                            <div style={{ marginTop: 6 }}>
                              <input
                                type="text"
                                className="input"
                                value={myComment}
                                onChange={(e) =>
                                  handleChangeComment(item.no, e.target.value)
                                }
                                placeholder="감점 사유 / 비고 한 줄 입력 (선택)"
                                style={{
                                  width: "100%",
                                  padding: "5px 8px",
                                  fontSize: 12,
                                  background: "#fff7ed",
                                  borderColor: myComment.trim()
                                    ? "#fb923c"
                                    : "#fdba74",
                                  color: "#0f172a",
                                }}
                              />
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* 하단 합계 행 */}
                  <tr style={{ background: "#f1f5f9", fontWeight: 900 }}>
                    <td
                      colSpan={3}
                      style={{
                        padding: "12px 12px",
                        textAlign: "center",
                        fontSize: 15,
                        borderTop: "2px solid #334155",
                      }}
                    >
                      합 &nbsp; 계
                    </td>
                    <td
                      style={{
                        padding: "12px 6px",
                        textAlign: "center",
                        fontSize: 15,
                        borderTop: "2px solid #334155",
                      }}
                    >
                      100
                    </td>
                    {viewerStep >= 2 && (
                      <td
                        style={{
                          padding: "12px 6px",
                          textAlign: "center",
                          fontSize: 15,
                          borderTop: "2px solid #334155",
                          color: "#334155",
                        }}
                      >
                        {summary.total1 !== null ? `${summary.total1}` : "-"}
                      </td>
                    )}
                    {viewerStep === 3 && (
                      <td
                        style={{
                          padding: "12px 6px",
                          textAlign: "center",
                          fontSize: 15,
                          borderTop: "2px solid #334155",
                          color: "#334155",
                        }}
                      >
                        {summary.total2 !== null ? `${summary.total2}` : "-"}
                      </td>
                    )}
                    <td
                      style={{
                        padding: "12px 10px",
                        textAlign: "center",
                        fontSize: 17,
                        color: "#1d4ed8",
                        background: "#dbeafe",
                        borderTop: "2px solid #334155",
                      }}
                    >
                      {draftTotal}점
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* A4 공식 양식 뷰 (미리보기 모드·완료 후·인쇄 시 모두 현재 draftScores 즉시 반영) */}
      <div
        className={showSheetOnScreen ? undefined : "score-print-hidden-stage"}
        style={showSheetOnScreen ? { padding: "4px 12px 32px" } : undefined}
      >
        <OfficialSheetPages
          scoreRow={scoreRow}
          partner={scoreRow.partner}
          evalDate={evalDate}
          evalYear={campaign.eval_year}
          activeStep={viewerStep}
          draftScores={draftScores}
          draftComments={buildCleanedCommentsForSave()}
          isDraftActive={!isStepCompleted || isEditing || printPreviewMode}
          showNamesInApproval={showNamesInApproval}
        />
      </div>

      {/* 하단 고정 채점 완료 바 */}
      {isFormEditable && (
        <div
          className="no-print"
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 1050,
            background: "rgba(255, 255, 255, 0.97)",
            borderTop: "1px solid #cbd5e1",
            padding: "10px 16px",
            boxShadow: "0 -4px 12px rgba(15, 23, 42, 0.08)",
          }}
        >
          <div
            style={{
              maxWidth: 1120,
              margin: "0 auto",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 13.5, fontWeight: 800, color: "#0f172a" }}>
              채점 문항:{" "}
              <span
                style={{
                  color:
                    answeredCount === SAFETY_SCORE_ITEMS.length
                      ? "#15803d"
                      : "#b45309",
                }}
              >
                {answeredCount} / {SAFETY_SCORE_ITEMS.length}건
              </span>
              &nbsp;&nbsp;|&nbsp;&nbsp;{viewerStep}차 합계:{" "}
              <span style={{ color: "#1d4ed8", fontSize: 16 }}>
                {draftTotal}점
              </span>{" "}
              <span className="muted" style={{ fontSize: 12 }}>
                / 100점
              </span>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn secondary"
                disabled={saving}
                onClick={handleSaveDraft}
                style={{ fontWeight: 800, padding: "9px 16px" }}
              >
                {saving ? "저장 중..." : "💾 임시저장"}
              </button>
              <button
                type="button"
                className="btn"
                disabled={saving}
                onClick={handleOpenSignModal}
                style={{
                  background: "#1d4ed8",
                  borderColor: "#1d4ed8",
                  fontWeight: 800,
                  padding: "9px 20px",
                  fontSize: 14,
                }}
              >
                ✍️ 서명 후 {isEditing ? "수정 제출" : "평가 완료"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 전자서명 및 최종 제출 모달 */}
      {signModalOpen && (
        <div
          className="no-print"
          onClick={() => !saving && setSignModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1450,
            background: "rgba(15, 23, 42, 0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <form
            onSubmit={handleFinalSubmit}
            onClick={(e) => e.stopPropagation()}
            className="card"
            style={{ maxWidth: 460, width: "100%", padding: 22 }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: 10,
                marginBottom: 14,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 17 }}>
                  ✍️ {STEP_ROLE_LABELS[viewerStep]} 서명 및 제출
                </h3>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  대상: <b>{scoreRow.partner}</b> · 평점 합계:{" "}
                  <b style={{ color: "#1d4ed8" }}>{draftTotal}점</b>
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                disabled={saving}
                onClick={() => setSignModalOpen(false)}
                style={{ padding: "4px 10px", fontSize: 12 }}
              >
                닫기
              </button>
            </div>

            <div className="field" style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 12.5 }}>평가자 성명</label>
              <input
                className="input"
                placeholder="평가자 성명 입력"
                value={evaluatorName}
                onChange={(e) => setEvaluatorName(e.target.value)}
              />
            </div>

            {existingSignature && (
              <div style={{ marginBottom: 10 }}>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={keepExistingSig}
                    onChange={(e) => setKeepExistingSig(e.target.checked)}
                  />
                  기존에 등록한 서명 그대로 사용
                </label>
              </div>
            )}

            {keepExistingSig && existingSignature ? (
              <div
                style={{
                  border: "1.5px solid #cbd5e1",
                  borderRadius: 10,
                  background: "#f8fafc",
                  padding: 12,
                  textAlign: "center",
                  marginBottom: 14,
                }}
              >
                <img
                  src={existingSignature}
                  alt="기존 서명"
                  style={{
                    maxHeight: 90,
                    maxWidth: "100%",
                    objectFit: "contain",
                    margin: "0 auto",
                    display: "block",
                  }}
                />
              </div>
            ) : (
              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 5,
                  }}
                >
                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                    결재란에 들어갈 서명을 그려 주세요 *
                  </span>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={clearSignatureCanvas}
                    style={{ padding: "3px 9px", fontSize: 11.5 }}
                  >
                    지우기
                  </button>
                </div>
                <div
                  style={{
                    border: "2px solid #334155",
                    borderRadius: 10,
                    background: "#ffffff",
                    overflow: "hidden",
                  }}
                >
                  <canvas
                    ref={canvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    style={{
                      width: "100%",
                      height: 150,
                      display: "block",
                      touchAction: "none",
                      cursor: "crosshair",
                    }}
                  />
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn secondary"
                disabled={saving}
                onClick={() => setSignModalOpen(false)}
                style={{ flex: 1, padding: "10px 12px" }}
              >
                취소
              </button>
              <button
                type="submit"
                className="btn"
                disabled={saving}
                style={{
                  flex: 2,
                  padding: "10px 14px",
                  fontWeight: 800,
                  background: "#15803d",
                  borderColor: "#15803d",
                }}
              >
                {saving ? "제출 중..." : "✅ 서명 반영 및 제출하기"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 업체 제출 서류 확인 모달 */}
      {docViewerOpen && (
        <AdminDocViewerModal
          campaign={campaign}
          partner={scoreRow.partner}
          plant={scoreRow.plant}
          ceoName={ceoName}
          docRow={docRow}
          linkedRiskFiles={linkedRiskFiles}
          initialOnlyCode={docViewerOnlyCode}
          onClose={() => setDocViewerOpen(false)}
        />
      )}

      {/* 알림 토스트 */}
      {toast && (
        <div
          className="no-print"
          onClick={() => setToast(null)}
          style={{
            position: "fixed",
            bottom: isFormEditable ? 80 : 28,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 1600,
            padding: "10px 18px",
            borderRadius: 999,
            background: toast.type === "success" ? "#15803d" : "#dc2626",
            color: "#ffffff",
            fontSize: 13,
            fontWeight: 800,
            boxShadow: "0 8px 20px rgba(15, 23, 42, 0.25)",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {toast.type === "success" ? "✅ " : "⚠️ "}
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function PartnerEvalSafetyScorePage() {
  return (
    <Suspense
      fallback={
        <main className="shell" style={{ maxWidth: 520, paddingTop: 64 }}>
          <div className="card" style={{ textAlign: "center", padding: 32 }}>
            <b>안전수준평가 화면을 준비하는 중...</b>
          </div>
        </main>
      }
    >
      <SafetyScorePageContent />
    </Suspense>
  );
}