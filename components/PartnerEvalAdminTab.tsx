"use client";

import React, { useEffect, useState } from "react";
import { supabase, configured } from "@/lib/supabase";
import {
  EVAL_ITEMS,
  EVAL_PARTNERS,
  EVAL_PLANTS,
  EVAL_PLANT_LABELS,
  EVAL_SECTIONS,
  EvalCampaignRow,
  EvalCheckStatus,
  EvalCompanyDocRow,
  EvalCompanyPinRow,
EvalHalf,
  EvalPlantKey,
  EvalSharedFileEntry,
  EvalSubmissionMode,
EvalCheckEntry,
  EvalRiskCampaignLite,
  buildLinkedRiskFilesForSlot,
  calculateEvalProgress,
  createInitialCheckStatuses,
  createInitialDocPayloads,
  getMergedRiskFileEntries,
  getMergedRiskFiles,
  makeSharedFileKey,
} from "@/lib/partnerEvalConfig";
import {
  EVAL_SHARED_FILE_CODES,
  EVAL_SHARED_FILE_LABELS,
  formatFileSizeShort,
} from "@/components/partner-eval/EvalLinkedModules";
import AdminDocViewerModal from "@/components/partner-eval/AdminDocViewerModal";
import {
  EvalSafetyScoreRow,
  summarizeSafetyScoreRow,
} from "@/lib/partnerEvalScoring";

const EVAL_FILES_BUCKET = "eval-files";

// lib/siteUrl.ts 내용을 확인한 뒤 import로 교체 가능합니다.
const FIXED_SITE_URL = "https://dosco-tbm-system.pages.dev";

interface EvalTargetSlot {
  partner: string;
  plant: EvalPlantKey;
  noteTag?: string;
}

function makeSlotKey(partner: string, plant: EvalPlantKey): string {
  return `${partner}__${plant}`;
}

function generateAccessToken(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}${Math.random()
    .toString(16)
    .slice(2)}`.slice(0, 32);
}

function generateRandomPin4(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function defaultPeriodForHalf(
  year: number,
  half: EvalHalf
): { start: string; end: string } {
  if (half === "상반기") {
    return { start: `${year}-01-01`, end: `${year}-06-30` };
  }
  return { start: `${year}-07-01`, end: `${year}-12-31` };
}

function getDefaultCampaignInputs(): {
  year: number;
  half: EvalHalf;
  title: string;
  start: string;
  end: string;
} {
  const now = new Date();
  const year = now.getFullYear();
  const half: EvalHalf = now.getMonth() < 6 ? "상반기" : "하반기";
  const period = defaultPeriodForHalf(year, half);
  return {
    year,
    half,
    title: `${year}년 ${half} 협력업체 안전보건 반기평가`,
    start: period.start,
    end: period.end,
  };
}

function getTargetsForMode(mode: EvalSubmissionMode): EvalTargetSlot[] {
  if (mode === "company") {
    return EVAL_PARTNERS.map((partner) => ({
      partner,
      plant: "전체",
    }));
  }
  const slots: EvalTargetSlot[] = [];
  for (const plant of EVAL_PLANTS) {
    for (const partner of EVAL_PARTNERS) {
      const isNoLine = plant === "광양 공장" && partner === "나로스틸";
      slots.push({
        partner,
        plant,
        noteTag: isNoLine ? "배치없음" : undefined,
      });
    }
  }
  return slots;
}

function formatDateTimeShort(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      navigator.clipboard.writeText
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback으로 이동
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

function statusBadgeColors(status: EvalCheckStatus): {
  bg: string;
  color: string;
} {
  if (status === "보유") {
    return { bg: "#dcfce7", color: "#15803d" };
  }
  if (status === "해당없음") {
    return { bg: "#e2e8f0", color: "#334155" };
  }
  if (status === "미보유") {
    return { bg: "#fee2e2", color: "#dc2626" };
  }
  return { bg: "#fef3c7", color: "#b45309" };
}

export default function PartnerEvalAdminTab() {
const [campaigns, setCampaigns] = useState<EvalCampaignRow[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
const [pins, setPins] = useState<EvalCompanyPinRow[]>([]);
  const [docs, setDocs] = useState<EvalCompanyDocRow[]>([]);
  const [safetyScores, setSafetyScores] = useState<EvalSafetyScoreRow[]>([]);
  const [riskCampaigns, setRiskCampaigns] = useState<EvalRiskCampaignLite[]>(
    []
  );
  const [adminNoteDrafts, setAdminNoteDrafts] = useState<Record<string, string>>(
    {}
  );

  const [loading, setLoading] = useState<boolean>(false);
  const [docsLoading, setDocsLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [savingReviewKey, setSavingReviewKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // 회차 생성 / 수정 폼
  const [showCampaignForm, setShowCampaignForm] = useState<boolean>(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(
    null
  );
  const initialDefaults = getDefaultCampaignInputs();
  const [formYear, setFormYear] = useState<number>(initialDefaults.year);
  const [formHalf, setFormHalf] = useState<EvalHalf>(initialDefaults.half);
  const [formTitle, setFormTitle] = useState<string>(initialDefaults.title);
  const [formStart, setFormStart] = useState<string>(initialDefaults.start);
  const [formEnd, setFormEnd] = useState<string>(initialDefaults.end);
  const [formMode, setFormMode] = useState<EvalSubmissionMode>("company");
  const [formNote, setFormNote] = useState<string>("");

  // 업체 PIN / 링크 / 대표자 편집 모달
  const [editingPin, setEditingPin] = useState<EvalCompanyPinRow | null>(null);
  const [pinDraftCeo, setPinDraftCeo] = useState<string>("");
  const [pinDraftCode, setPinDraftCode] = useState<string>("");
  const [pinDraftRequired, setPinDraftRequired] = useState<boolean>(true);
  const [pinDraftActive, setPinDraftActive] = useState<boolean>(true);
  const [savingPin, setSavingPin] = useState<boolean>(false);

// 25개 서류 체크 현황 미리보기 모달
  const [previewSlot, setPreviewSlot] = useState<EvalTargetSlot | null>(null);

  // PIN 없이 업체 서류(전체 묶음·개별) 바로 열람·인쇄 모달
  const [viewerSlot, setViewerSlot] = useState<EvalTargetSlot | null>(null);

  // 위험성평가 파일 업로드 모달 (8.1 / 9.1 / 10.1 / 17.1)
  const [fileModalSlot, setFileModalSlot] = useState<EvalTargetSlot | null>(null);
  const [uploadingFileCode, setUploadingFileCode] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);

  const selectedCampaign =
    campaigns.find((c) => c.id === selectedCampaignId) || null;

  function showSuccess(text: string) {
    setNotice({ type: "success", text });
  }

  function showError(text: string) {
    setNotice({ type: "error", text });
  }

  async function loadPins(): Promise<EvalCompanyPinRow[]> {
    const { data, error } = await supabase
      .from("eval_company_pins")
      .select("*")
      .order("plant", { ascending: true })
      .order("partner", { ascending: true });

    if (error) {
      showError(`업체 링크/PIN 조회 오류: ${error.message}`);
      return [];
    }
    const rows = (data || []) as EvalCompanyPinRow[];
    setPins(rows);
    return rows;
  }

  async function ensureMissingPinsForMode(
    mode: EvalSubmissionMode,
    currentPins: EvalCompanyPinRow[],
    silent = false
  ): Promise<number> {
    const targets = getTargetsForMode(mode);
    const existingKeys: Record<string, boolean> = {};
    for (const p of currentPins) {
      existingKeys[makeSlotKey(p.partner, p.plant)] = true;
    }

    const toInsert = targets
      .filter((t) => !existingKeys[makeSlotKey(t.partner, t.plant)])
      .map((t) => ({
        partner: t.partner,
        plant: t.plant,
        access_token: generateAccessToken(),
        pin_code: generateRandomPin4(),
        pin_required: true,
        ceo_name: "",
        is_active: !(t.plant === "광양 공장" && t.partner === "나로스틸"),
      }));

    if (toInsert.length === 0) {
      if (!silent) {
        showSuccess("모든 대상 업체의 전용 링크·PIN이 이미 생성되어 있습니다.");
      }
      return 0;
    }

    const { error } = await supabase
      .from("eval_company_pins")
      .upsert(toInsert, { onConflict: "partner,plant", ignoreDuplicates: true });

    if (error) {
      showError(`업체 링크/PIN 자동 생성 실패: ${error.message}`);
      return 0;
    }

    await loadPins();
    if (!silent) {
      showSuccess(`누락된 업체 전용 링크·PIN ${toInsert.length}건을 생성했습니다.`);
    }
    return toInsert.length;
  }

async function loadSafetyScoresForCampaign(
    campaignId: string,
    mode?: EvalSubmissionMode
  ) {
    if (!campaignId) {
      setSafetyScores([]);
      return;
    }
    const { data, error } = await supabase
      .from("eval_safety_scores")
      .select("*")
      .eq("campaign_id", campaignId);

    if (error) {
      // 1단계 SQL 실행 전이어도 기존 서류 관리 기능은 정상 작동하도록 유지
      setSafetyScores([]);
      return;
    }

    const existingRows = (data || []) as EvalSafetyScoreRow[];
    const resolvedMode =
      mode ||
      campaigns.find((c) => c.id === campaignId)?.submission_mode ||
      "company";
    const slots = getTargetsForMode(resolvedMode);
    const existingKeys: Record<string, boolean> = {};
    for (const r of existingRows) {
      existingKeys[makeSlotKey(r.partner, r.plant)] = true;
    }

    const missingInserts = slots
      .filter((s) => !existingKeys[makeSlotKey(s.partner, s.plant)])
      .map((s) => ({
        campaign_id: campaignId,
        partner: s.partner,
        plant: s.plant,
        eval1_token: generateAccessToken(),
        eval2_token: generateAccessToken(),
        eval3_token: generateAccessToken(),
      }));

    if (missingInserts.length > 0) {
      const { error: insErr } = await supabase
        .from("eval_safety_scores")
        .upsert(missingInserts, {
          onConflict: "campaign_id,partner,plant",
          ignoreDuplicates: true,
        });
      if (!insErr) {
        const { data: reloaded } = await supabase
          .from("eval_safety_scores")
          .select("*")
          .eq("campaign_id", campaignId);
        setSafetyScores((reloaded || []) as EvalSafetyScoreRow[]);
        return;
      }
    }

    setSafetyScores(existingRows);
  }

  async function loadDocsForCampaign(
    campaignId: string,
    mode?: EvalSubmissionMode
  ) {
    if (!campaignId) {
      setDocs([]);
      setSafetyScores([]);
      setAdminNoteDrafts({});
      return;
    }
    setDocsLoading(true);
    const [docsRes] = await Promise.all([
      supabase
        .from("eval_company_docs")
        .select("*")
        .eq("campaign_id", campaignId),
      loadSafetyScoresForCampaign(campaignId, mode),
    ]);

    setDocsLoading(false);
    if (docsRes.error) {
      showError(`업체 제출 현황 조회 오류: ${docsRes.error.message}`);
      return;
    }
    const rows = (docsRes.data || []) as EvalCompanyDocRow[];
    setDocs(rows);

    const drafts: Record<string, string> = {};
    for (const r of rows) {
      drafts[makeSlotKey(r.partner, r.plant)] = r.admin_note || "";
    }
    setAdminNoteDrafts(drafts);
  }

  async function loadCampaignsAndPins(preferredCampaignId?: string) {
    if (!configured) return;
    setLoading(true);
const [campRes, pinRows, riskRes] = await Promise.all([
      supabase
        .from("eval_campaigns")
        .select("*")
        .order("eval_year", { ascending: false })
        .order("created_at", { ascending: false }),
      loadPins(),
      supabase
        .from("risk_assessment_campaigns")
        .select(
          "id, title, eval_type, plant1_eval_url, plant1_eval_name, plant1_result_url, plant1_result_name, plant2_eval_url, plant2_eval_name, plant2_result_url, plant2_result_name, is_active, created_at"
        )
        .order("created_at", { ascending: false }),
    ]);
    setLoading(false);

    if (!riskRes.error && riskRes.data) {
      setRiskCampaigns(riskRes.data as EvalRiskCampaignLite[]);
    } else {
      setRiskCampaigns([]);
    }

    if (campRes.error) {
      showError(
        `평가 회차 조회 오류: ${campRes.error.message} (1단계 SQL 실행 여부를 확인해 주세요)`
      );
      return;
    }

    const campRows = (campRes.data || []) as EvalCampaignRow[];
    setCampaigns(campRows);

    const targetId =
      preferredCampaignId && campRows.some((c) => c.id === preferredCampaignId)
        ? preferredCampaignId
        : selectedCampaignId &&
          campRows.some((c) => c.id === selectedCampaignId)
        ? selectedCampaignId
        : campRows[0]?.id || "";

    setSelectedCampaignId(targetId);

const chosenCamp = campRows.find((c) => c.id === targetId) || null;
    if (chosenCamp) {
      await ensureMissingPinsForMode(chosenCamp.submission_mode, pinRows, true);
      await loadDocsForCampaign(chosenCamp.id, chosenCamp.submission_mode);
    } else {
      setDocs([]);
      setSafetyScores([]);
      setAdminNoteDrafts({});
    }
  }

  useEffect(() => {
    loadCampaignsAndPins();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedCampaignId) return;
    const onFocus = () => {
      loadSafetyScoresForCampaign(selectedCampaignId);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCampaignId]);

  async function handleSelectCampaign(nextId: string) {
    setSelectedCampaignId(nextId);
    const chosen = campaigns.find((c) => c.id === nextId) || null;
    if (chosen) {
      await ensureMissingPinsForMode(chosen.submission_mode, pins, true);
      await loadDocsForCampaign(chosen.id, chosen.submission_mode);
    } else {
      setDocs([]);
      setSafetyScores([]);
      setAdminNoteDrafts({});
    }
  }

  async function handleOpenScorePage(
    slot: EvalTargetSlot,
    scoreRow: EvalSafetyScoreRow | null,
    isSubmittedDoc: boolean,
    printOnly = false
  ) {
    if (!selectedCampaign) return;
    if (!isSubmittedDoc && !printOnly) {
      const ok = window.confirm(
        `[${slot.partner}] 업체는 아직 최종 제출 전(작성중/미시작) 상태입니다.\n현재 저장된 서류 기준으로 안전수준평가를 진행하시겠습니까?`
      );
      if (!ok) return;
    }

    let targetRow = scoreRow;
    if (!targetRow) {
      const { data, error } = await supabase
        .from("eval_safety_scores")
        .upsert(
          {
            campaign_id: selectedCampaign.id,
            partner: slot.partner,
            plant: slot.plant,
            eval1_token: generateAccessToken(),
            eval2_token: generateAccessToken(),
            eval3_token: generateAccessToken(),
          },
          { onConflict: "campaign_id,partner,plant" }
        )
        .select("*")
        .single();

      if (error || !data) {
        showError(
          `평가 링크 생성 실패: ${
            error?.message || "1단계 안전수준평가 SQL을 먼저 실행해 주세요."
          }`
        );
        return;
      }
      targetRow = data as EvalSafetyScoreRow;
      setSafetyScores((prev) => [...prev, targetRow!]);
    }

    const url = `/partner-eval/score?token=${targetRow.eval1_token}${
      printOnly ? "&print=1" : ""
    }`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function handleCopyEvaluatorLink(
    slot: EvalTargetSlot,
    scoreRow: EvalSafetyScoreRow | null,
    step: 2 | 3
  ) {
    if (!selectedCampaign) return;
    if (!scoreRow) {
      showError("1단계 SQL 실행 후 [새로고침]을 눌러 평가 링크를 생성해 주세요.");
      return;
    }
    const token = step === 2 ? scoreRow.eval2_token : scoreRow.eval3_token;
    const roleLabel = step === 2 ? "2차 평가자" : "3차 최종 평가자(공장장)";
    const url = `${FIXED_SITE_URL}/partner-eval/score?token=${token}`;
    const msg = [
      `[${selectedCampaign.title} — 안전수준평가 요청]`,
      `대상 협력사: ${slot.partner}`,
      `평가 단계: ${roleLabel}`,
      `평가 링크: ${url}`,
      "",
      "※ 위 링크에서 [제출된 평가서류 전체 보기]로 서류를 확인하신 뒤 평점 입력 및 서명 제출을 부탁드립니다.",
    ].join("\n");

    const ok = await copyToClipboard(msg);
    if (ok) {
      showSuccess(`[${slot.partner}] ${roleLabel} 평가 링크·안내문구가 복사되었습니다.`);
    } else {
      window.prompt("아래 평가 안내문구를 복사해 전달해 주세요.", msg);
    }
  }

  function openCreateCampaignForm() {
    const def = getDefaultCampaignInputs();
    setEditingCampaignId(null);
    setFormYear(def.year);
    setFormHalf(def.half);
    setFormTitle(def.title);
    setFormStart(def.start);
    setFormEnd(def.end);
    setFormMode("company");
    setFormNote("");
    setShowCampaignForm(true);
  }

  function openEditCampaignForm(camp: EvalCampaignRow) {
    setEditingCampaignId(camp.id);
    setFormYear(camp.eval_year);
    setFormHalf(camp.eval_half);
    setFormTitle(camp.title);
    setFormStart(camp.period_start);
    setFormEnd(camp.period_end);
    setFormMode(camp.submission_mode);
    setFormNote(camp.note || "");
    setShowCampaignForm(true);
  }

  function handleYearOrHalfChange(nextYear: number, nextHalf: EvalHalf) {
    setFormYear(nextYear);
    setFormHalf(nextHalf);
    if (!editingCampaignId) {
      const period = defaultPeriodForHalf(nextYear, nextHalf);
      setFormStart(period.start);
      setFormEnd(period.end);
      setFormTitle(`${nextYear}년 ${nextHalf} 협력업체 안전보건 반기평가`);
    }
  }

  async function handleSubmitCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!formTitle.trim()) {
      alert("평가 회차 제목을 입력해 주세요.");
      return;
    }
    if (!formStart || !formEnd || formStart > formEnd) {
      alert("평가기간 시작일과 종료일을 올바르게 선택해 주세요.");
      return;
    }

    setSaving(true);
    try {
      if (editingCampaignId) {
        const { error } = await supabase
          .from("eval_campaigns")
          .update({
            title: formTitle.trim(),
            eval_year: formYear,
            eval_half: formHalf,
            period_start: formStart,
            period_end: formEnd,
            note: formNote.trim(),
          })
          .eq("id", editingCampaignId);

        if (error) throw new Error(error.message);
        setShowCampaignForm(false);
        showSuccess("평가 회차 정보가 수정되었습니다.");
        await loadCampaignsAndPins(editingCampaignId);
      } else {
        const { data: created, error } = await supabase
          .from("eval_campaigns")
          .insert({
            title: formTitle.trim(),
            eval_year: formYear,
            eval_half: formHalf,
            period_start: formStart,
            period_end: formEnd,
            submission_mode: formMode,
            is_closed: false,
            shared_files: {},
            note: formNote.trim(),
          })
          .select("*")
          .single();

        if (error || !created) {
          throw new Error(error?.message || "회차 생성 실패");
        }

        const createdRow = created as EvalCampaignRow;
        await ensureMissingPinsForMode(createdRow.submission_mode, pins, true);
        setShowCampaignForm(false);
        showSuccess(
          `[${createdRow.title}] 회차가 생성되었습니다. 아래에서 업체별 전용 링크와 PIN을 확인해 주세요.`
        );
        await loadCampaignsAndPins(createdRow.id);
      }
    } catch (err) {
      showError(
        err instanceof Error
          ? `회차 저장 실패: ${err.message}`
          : "회차 저장 중 오류가 발생했습니다."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleCampaignClosed() {
    if (!selectedCampaign || saving) return;
    const nextClosed = !selectedCampaign.is_closed;
    const msg = nextClosed
      ? `[${selectedCampaign.title}] 회차를 마감 잠금하시겠습니까?\n마감 시 협력업체는 읽기·인쇄만 가능하며 수정할 수 없습니다.`
      : `[${selectedCampaign.title}] 회차의 마감을 해제하고 다시 작성 가능하게 여시겠습니까?`;
    if (!window.confirm(msg)) return;

    setSaving(true);
    const { error } = await supabase
      .from("eval_campaigns")
      .update({ is_closed: nextClosed })
      .eq("id", selectedCampaign.id);
    setSaving(false);

    if (error) {
      showError(`마감 상태 변경 실패: ${error.message}`);
      return;
    }

    setCampaigns((prev) =>
      prev.map((c) =>
        c.id === selectedCampaign.id ? { ...c, is_closed: nextClosed } : c
      )
    );
    showSuccess(
      nextClosed
        ? "회차가 마감 잠금되었습니다."
        : "회차 마감이 해제되어 작성이 가능합니다."
    );
  }

  async function handleDeleteCampaign() {
    if (!selectedCampaign || saving) return;
    if (
      !window.confirm(
        `[${selectedCampaign.title}] 회차를 삭제하시겠습니까?\n해당 회차에 저장된 모든 협력업체 제출 서류도 함께 삭제됩니다.`
      )
    ) {
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from("eval_campaigns")
      .delete()
      .eq("id", selectedCampaign.id);
    setSaving(false);

    if (error) {
      showError(`회차 삭제 실패: ${error.message}`);
      return;
    }

    showSuccess(`[${selectedCampaign.title}] 회차가 삭제되었습니다.`);
    await loadCampaignsAndPins();
  }

  function openPinEditor(pin: EvalCompanyPinRow) {
    setEditingPin(pin);
    setPinDraftCeo(pin.ceo_name || "");
    setPinDraftCode(pin.pin_code || "");
    setPinDraftRequired(pin.pin_required);
    setPinDraftActive(pin.is_active);
  }

  async function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPin || savingPin) return;
    const cleanPin = pinDraftCode.trim();
    if (pinDraftRequired && !/^\d{4}$/.test(cleanPin)) {
      alert("PIN 사용 시에는 4자리 숫자를 입력해 주세요. (예: 1234)");
      return;
    }

    setSavingPin(true);
    const { data, error } = await supabase
      .from("eval_company_pins")
      .update({
        ceo_name: pinDraftCeo.trim(),
        pin_code: cleanPin,
        pin_required: pinDraftRequired,
        is_active: pinDraftActive,
      })
      .eq("id", editingPin.id)
      .select("*")
      .single();
    setSavingPin(false);

    if (error || !data) {
      showError(`업체 설정 저장 실패: ${error?.message || "알 수 없는 오류"}`);
      return;
    }

    const updated = data as EvalCompanyPinRow;
    setPins((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setEditingPin(null);
    showSuccess(
      `[${updated.partner}${
        updated.plant === "전체" ? "" : ` · ${updated.plant}`
      }] 대표자·PIN 설정이 저장되었습니다.`
    );
  }

  async function handleRegenerateToken(pin: EvalCompanyPinRow) {
    if (
      !window.confirm(
        `[${pin.partner}${
          pin.plant === "전체" ? "" : ` · ${pin.plant}`
        }] 전용 링크 주소를 새로 발급하시겠습니까?\n기존에 전달한 링크는 더 이상 접속되지 않습니다.`
      )
    ) {
      return;
    }

    const newToken = generateAccessToken();
    setSavingPin(true);
    const { data, error } = await supabase
      .from("eval_company_pins")
      .update({ access_token: newToken })
      .eq("id", pin.id)
      .select("*")
      .single();
    setSavingPin(false);

    if (error || !data) {
      showError(`링크 재발급 실패: ${error?.message || "알 수 없는 오류"}`);
      return;
    }

    const updated = data as EvalCompanyPinRow;
    setPins((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setEditingPin(updated);
    showSuccess("전용 링크 주소가 새로 발급되었습니다.");
  }

  async function handleCopyLink(pin: EvalCompanyPinRow) {
    const url = `${FIXED_SITE_URL}/partner-eval?token=${pin.access_token}`;
    const ok = await copyToClipboard(url);
    if (ok) {
      showSuccess(
        `[${pin.partner}${
          pin.plant === "전체" ? "" : ` · ${pin.plant}`
        }] 전용 링크가 복사되었습니다.`
      );
    } else {
      window.prompt("아래 링크를 직접 복사해 주세요.", url);
    }
  }

  async function handleCopyGuideMessage(pin: EvalCompanyPinRow) {
    if (!selectedCampaign) return;
    const url = `${FIXED_SITE_URL}/partner-eval?token=${pin.access_token}`;
    const plantLabel =
      pin.plant === "전체" ? "" : ` (${EVAL_PLANT_LABELS[pin.plant]})`;
    const lines = [
      `[${selectedCampaign.title}]`,
      `대상 업체: ${pin.partner}${plantLabel}`,
      `작성 기간: ${selectedCampaign.period_start} ~ ${selectedCampaign.period_end}`,
      `전용 링크: ${url}`,
      pin.pin_required ? `접속 PIN(4자리): ${pin.pin_code}` : "접속 방식: 링크 바로 접속",
      "",
      "※ 위 링크에서 체크리스트 점검 및 서류 작성 후 [전체 서류 A4 일괄 인쇄 / PDF]를 이용해 주세요.",
    ];
    const message = lines.join("\n");
    const ok = await copyToClipboard(message);
    if (ok) {
      showSuccess(
        `[${pin.partner}${
          pin.plant === "전체" ? "" : ` · ${pin.plant}`
        }] 안내 문구(링크·PIN 포함)가 복사되었습니다.`
      );
    } else {
      window.prompt("아래 안내 문구를 직접 복사해 주세요.", message);
    }
  }

  async function saveAdminReview(
    slot: EvalTargetSlot,
    nextChecked: boolean,
    nextNote: string
  ) {
    if (!selectedCampaign) return;
    const key = makeSlotKey(slot.partner, slot.plant);
    setSavingReviewKey(key);

    try {
      // 협력업체가 방금 저장한 내용을 덮어쓰지 않도록 현재 DB 존재 여부만 확인
      const { data: existing, error: fetchErr } = await supabase
        .from("eval_company_docs")
        .select("id")
        .eq("campaign_id", selectedCampaign.id)
        .eq("partner", slot.partner)
        .eq("plant", slot.plant)
        .maybeSingle();

      if (fetchErr) throw new Error(fetchErr.message);

      if (existing?.id) {
        const { data: updated, error: updErr } = await supabase
          .from("eval_company_docs")
          .update({
            is_admin_checked: nextChecked,
            admin_note: nextNote.trim(),
          })
          .eq("id", existing.id)
          .select("*")
          .single();

        if (updErr || !updated) {
          throw new Error(updErr?.message || "관리자 확인 저장 실패");
        }
        const typedRow = updated as EvalCompanyDocRow;
        setDocs((prev) =>
          prev.map((d) => (d.id === typedRow.id ? typedRow : d))
        );
      } else {
        const pin = pins.find(
          (p) => p.partner === slot.partner && p.plant === slot.plant
        );
        const initialChecks = createInitialCheckStatuses();
        const initialProgress = calculateEvalProgress(initialChecks).pct;
        const { data: inserted, error: insErr } = await supabase
          .from("eval_company_docs")
          .insert({
            campaign_id: selectedCampaign.id,
            partner: slot.partner,
            plant: slot.plant,
            check_statuses: initialChecks,
            doc_payloads: createInitialDocPayloads(
              slot.partner,
              selectedCampaign.eval_year,
              pin?.ceo_name || ""
            ),
            progress_pct: initialProgress,
            is_admin_checked: nextChecked,
            admin_note: nextNote.trim(),
          })
          .select("*")
          .single();

        if (insErr || !inserted) {
          throw new Error(insErr?.message || "관리자 확인 생성 실패");
        }
        const typedRow = inserted as EvalCompanyDocRow;
        setDocs((prev) => [...prev, typedRow]);
      }

      setAdminNoteDrafts((prev) => ({ ...prev, [key]: nextNote.trim() }));
      showSuccess(
        `[${slot.partner}${
          slot.plant === "전체" ? "" : ` · ${slot.plant}`
        }] 관리자 확인·비고가 저장되었습니다.`
      );
    } catch (err) {
      showError(
        err instanceof Error
          ? `관리자 확인 저장 실패: ${err.message}`
          : "저장 중 오류가 발생했습니다."
      );
    } finally {
      setSavingReviewKey(null);
    }
  }

function getLinkedRiskFilesForSlot(
    slot: EvalTargetSlot,
    camp: EvalCampaignRow | null = selectedCampaign
  ): EvalSharedFileEntry[] {
    if (!camp) return [];
    return buildLinkedRiskFilesForSlot(
      riskCampaigns,
      camp,
      slot.partner,
      slot.plant
    );
  }

  function getSharedFilesCount(slot: EvalTargetSlot): number {
    const manualCount = getMergedRiskFiles(
      selectedCampaign?.shared_files,
      makeSharedFileKey(slot.partner, slot.plant)
    ).length;
    const linkedCount = getLinkedRiskFilesForSlot(slot).length;
    return manualCount + linkedCount;
  }

  function getEffectiveCheckStatuses(
    slot: EvalTargetSlot,
    rawChecks: Record<string, EvalCheckEntry> | undefined | null
  ): Record<string, EvalCheckEntry> {
    const base = createInitialCheckStatuses();
    if (rawChecks) {
      for (const item of EVAL_ITEMS) {
        if (rawChecks[item.code] && rawChecks[item.code].status) {
          base[item.code] = rawChecks[item.code];
        }
      }
    }
    const riskCount = getSharedFilesCount(slot);
    if (riskCount > 0) {
      const prevMemo = base["8.1"]?.memo || "";
      base["8.1"] = {
        status: "보유",
        memo:
          !prevMemo ||
          prevMemo.indexOf("관리자 위평 자료") === 0 ||
          prevMemo.indexOf("위험성평가 자료 자동 연동") === 0
            ? `위험성평가 자료 자동 연동 (${riskCount}건)`
            : prevMemo,
        updated_at: base["8.1"]?.updated_at,
      };
    }
    return base;
  }

  async function syncRiskCheckStatusInDocs(
    campaignId: string,
    campaignYear: number,
    slot: EvalTargetSlot,
    fileCount: number
  ) {
    const { data: existing, error: fetchErr } = await supabase
      .from("eval_company_docs")
      .select("*")
      .eq("campaign_id", campaignId)
      .eq("partner", slot.partner)
      .eq("plant", slot.plant)
      .maybeSingle();

    if (fetchErr) {
      showError(`자동 보유 상태 동기화 실패: ${fetchErr.message}`);
      return;
    }

    const nowIso = new Date().toISOString();

    if (existing) {
      const typedExisting = existing as EvalCompanyDocRow;
      const nextChecks: Record<string, EvalCheckEntry> = {
        ...createInitialCheckStatuses(),
        ...(typedExisting.check_statuses || {}),
      };
      const prevMemo = nextChecks["8.1"]?.memo || "";
      const isAutoMemo =
        !prevMemo ||
        prevMemo.indexOf("관리자 위평 자료") === 0 ||
        prevMemo.indexOf("위험성평가 자료 자동 연동") === 0;

      if (fileCount > 0) {
        nextChecks["8.1"] = {
          status: "보유",
          memo: isAutoMemo
            ? `위험성평가 자료 자동 연동 (${fileCount}건)`
            : prevMemo,
          updated_at: nowIso,
        };
      } else if (isAutoMemo) {
        nextChecks["8.1"] = {
          status: "미작성",
          memo: "",
          updated_at: nowIso,
        };
      }

      const nextPct = calculateEvalProgress(nextChecks).pct;
      const { data: updated, error: updErr } = await supabase
        .from("eval_company_docs")
        .update({ check_statuses: nextChecks, progress_pct: nextPct })
        .eq("id", typedExisting.id)
        .select("*")
        .single();

      if (!updErr && updated) {
        const savedDoc = updated as EvalCompanyDocRow;
        setDocs((prev) =>
          prev.map((d) => (d.id === savedDoc.id ? savedDoc : d))
        );
      }
      return;
    }

    if (fileCount > 0) {
      const pin = pins.find(
        (p) => p.partner === slot.partner && p.plant === slot.plant
      );
      const initialChecks = createInitialCheckStatuses();
      initialChecks["8.1"] = {
        status: "보유",
        memo: `관리자 위평 자료 자동 연동 (${fileCount}건)`,
        updated_at: nowIso,
      };
      const nextPct = calculateEvalProgress(initialChecks).pct;
      const { data: inserted, error: insErr } = await supabase
        .from("eval_company_docs")
        .insert({
          campaign_id: campaignId,
          partner: slot.partner,
          plant: slot.plant,
          check_statuses: initialChecks,
          doc_payloads: createInitialDocPayloads(
            slot.partner,
            campaignYear,
            pin?.ceo_name || ""
          ),
          progress_pct: nextPct,
        })
        .select("*")
        .single();

      if (!insErr && inserted) {
        const savedDoc = inserted as EvalCompanyDocRow;
        setDocs((prev) => [...prev, savedDoc]);
      }
    }
  }

  async function handleUploadSharedFile(
    slot: EvalTargetSlot,
    code: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selectedCampaign) return;

    if (file.size > 20 * 1024 * 1024) {
      alert("파일 크기는 20MB 이하만 업로드할 수 있습니다.");
      return;
    }

    setUploadingFileCode(code);
    let uploadedPath = "";
    try {
      const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
      const safeExt = extMatch ? extMatch[1].toLowerCase() : "bin";
      const safeCode = code.replace(".", "_");
      uploadedPath = `${selectedCampaign.id}/${safeCode}/${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}.${safeExt}`;

      const { error: uploadErr } = await supabase.storage
        .from(EVAL_FILES_BUCKET)
        .upload(uploadedPath, file, {
          upsert: false,
          contentType: file.type || "application/octet-stream",
        });

      if (uploadErr) {
        throw new Error(`Storage 업로드 실패: ${uploadErr.message}`);
      }

      const { data: publicUrlData } = supabase.storage
        .from(EVAL_FILES_BUCKET)
        .getPublicUrl(uploadedPath);

      const newEntry: EvalSharedFileEntry = {
        id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        url: publicUrlData.publicUrl,
        path: uploadedPath,
        uploaded_at: new Date().toISOString(),
        size: file.size,
      };

      const { data: freshCamp, error: freshErr } = await supabase
        .from("eval_campaigns")
        .select("shared_files")
        .eq("id", selectedCampaign.id)
        .single();

      if (freshErr) throw new Error(freshErr.message);

      const prevAll =
        ((freshCamp?.shared_files || {}) as Record<
          string,
          Record<string, EvalSharedFileEntry[]>
        >);
      const slotKey = makeSharedFileKey(slot.partner, slot.plant);
      const prevCompany = prevAll[slotKey] || {};
      const prevList = prevCompany[code] || [];

      const nextAll: Record<string, Record<string, EvalSharedFileEntry[]>> = {
        ...prevAll,
        [slotKey]: {
          ...prevCompany,
          [code]: [...prevList, newEntry],
        },
      };

      const { error: updErr } = await supabase
        .from("eval_campaigns")
        .update({ shared_files: nextAll })
        .eq("id", selectedCampaign.id);

      if (updErr) throw new Error(updErr.message);

      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === selectedCampaign.id ? { ...c, shared_files: nextAll } : c
        )
      );

const mergedCount =
        getMergedRiskFiles(nextAll, slotKey).length +
        getLinkedRiskFilesForSlot(slot, selectedCampaign).length;
      await syncRiskCheckStatusInDocs(
        selectedCampaign.id,
        selectedCampaign.eval_year,
        slot,
        mergedCount
      );

      showSuccess(
        `[${slot.partner}] '${file.name}' 업로드 완료 — 위험성평가 항목이 자동으로 [보유] 처리되었습니다.`
      );
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from(EVAL_FILES_BUCKET).remove([uploadedPath]);
      }
      showError(
        err instanceof Error
          ? `파일 업로드 실패: ${err.message}`
          : "파일 업로드 중 오류가 발생했습니다."
      );
    } finally {
      setUploadingFileCode(null);
    }
  }

  async function handleDeleteSharedFile(
    slot: EvalTargetSlot,
    sourceCode: string,
    targetFile: EvalSharedFileEntry
  ) {
    if (!selectedCampaign) return;
    if (!window.confirm(`'${targetFile.name}' 파일을 삭제하시겠습니까?`)) {
      return;
    }

    setDeletingFileId(targetFile.id);
    try {
      const { data: freshCamp, error: freshErr } = await supabase
        .from("eval_campaigns")
        .select("shared_files")
        .eq("id", selectedCampaign.id)
        .single();

      if (freshErr) throw new Error(freshErr.message);

      const prevAll =
        ((freshCamp?.shared_files || {}) as Record<
          string,
          Record<string, EvalSharedFileEntry[]>
        >);
      const slotKey = makeSharedFileKey(slot.partner, slot.plant);
      const prevCompany = prevAll[slotKey] || {};
      const nextList = (prevCompany[sourceCode] || []).filter(
        (f) => f.id !== targetFile.id
      );

      const nextAll: Record<string, Record<string, EvalSharedFileEntry[]>> = {
        ...prevAll,
        [slotKey]: {
          ...prevCompany,
          [sourceCode]: nextList,
        },
      };

      const { error: updErr } = await supabase
        .from("eval_campaigns")
        .update({ shared_files: nextAll })
        .eq("id", selectedCampaign.id);

      if (updErr) throw new Error(updErr.message);

      if (targetFile.path) {
        await supabase.storage.from(EVAL_FILES_BUCKET).remove([targetFile.path]);
      }

      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === selectedCampaign.id ? { ...c, shared_files: nextAll } : c
        )
      );

const mergedCount =
        getMergedRiskFiles(nextAll, slotKey).length +
        getLinkedRiskFilesForSlot(slot, selectedCampaign).length;
      await syncRiskCheckStatusInDocs(
        selectedCampaign.id,
        selectedCampaign.eval_year,
        slot,
        mergedCount
      );

      showSuccess(
        mergedCount === 0
          ? `[${slot.partner}] 파일이 모두 삭제되어 위험성평가 자동 보유 상태가 해제되었습니다.`
          : `[${slot.partner}] 파일이 삭제되었습니다.`
      );
    } catch (err) {
      showError(
        err instanceof Error
          ? `파일 삭제 실패: ${err.message}`
          : "파일 삭제 중 오류가 발생했습니다."
      );
    } finally {
      setDeletingFileId(null);
    }
  }

  // 현재 회차 대상 목록 및 통계 계산
  const targetSlots: EvalTargetSlot[] = selectedCampaign
    ? getTargetsForMode(selectedCampaign.submission_mode)
    : [];

  const pinByKey: Record<string, EvalCompanyPinRow> = {};
  for (const p of pins) {
    pinByKey[makeSlotKey(p.partner, p.plant)] = p;
  }

const docByKey: Record<string, EvalCompanyDocRow> = {};
  for (const d of docs) {
    docByKey[makeSlotKey(d.partner, d.plant)] = d;
  }

  const scoreByKey: Record<string, EvalSafetyScoreRow> = {};
  for (const s of safetyScores) {
    scoreByKey[makeSlotKey(s.partner, s.plant)] = s;
  }

  const fullyScoredCount = activeSlots.filter((slot) => {
    const sc = scoreByKey[makeSlotKey(slot.partner, slot.plant)];
    return summarizeSafetyScoreRow(sc).completedSteps === 3;
  }).length;

  const activeScoreAverages = activeSlots
    .map((slot) =>
      summarizeSafetyScoreRow(scoreByKey[makeSlotKey(slot.partner, slot.plant)])
        .averageScore
    )
    .filter((v): v is number => v !== null);

  const overallEvalAverageText =
    activeScoreAverages.length > 0
      ? `${(
          Math.round(
            (activeScoreAverages.reduce((a, b) => a + b, 0) /
              activeScoreAverages.length) *
              10
          ) / 10
        ).toFixed(1)}점`
      : "-";

  const activeSlots = targetSlots.filter((slot) => {
    const pin = pinByKey[makeSlotKey(slot.partner, slot.plant)];
    return pin ? pin.is_active : true;
  });

  const submittedCount = activeSlots.filter((slot) => {
    const doc = docByKey[makeSlotKey(slot.partner, slot.plant)];
    return Boolean(doc && doc.submitted_at);
  }).length;

  const adminCheckedCount = activeSlots.filter((slot) => {
    const doc = docByKey[makeSlotKey(slot.partner, slot.plant)];
    return Boolean(doc && doc.is_admin_checked);
  }).length;

const avgProgress =
    activeSlots.length > 0
      ? Math.round(
          activeSlots.reduce((sum, slot) => {
            const doc = docByKey[makeSlotKey(slot.partner, slot.plant)];
            const summary = calculateEvalProgress(
              getEffectiveCheckStatuses(slot, doc?.check_statuses)
            );
            return sum + summary.pct;
          }, 0) / activeSlots.length
        )
      : 0;

  const previewDoc = previewSlot
    ? docByKey[makeSlotKey(previewSlot.partner, previewSlot.plant)] || null
    : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {notice && (
        <div
          style={{
            background: notice.type === "success" ? "#f0fdf4" : "#fef2f2",
            border:
              notice.type === "success"
                ? "1px solid #86efac"
                : "1px solid #fca5a5",
            color: notice.type === "success" ? "#15803d" : "#dc2626",
            borderRadius: 10,
            padding: "10px 14px",
            fontSize: 13.5,
            fontWeight: 700,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span>
            {notice.type === "success" ? "✅ " : "⚠️ "}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            style={{
              background: "transparent",
              border: "none",
              color: notice.type === "success" ? "#15803d" : "#dc2626",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* 회차 선택 및 관리 */}
      <div className="card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 17 }}>
              📁 협력업체 반기 안전보건 평가 관리
            </h2>
<p className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
              반기 평가 회차를 생성하고 업체별 전용 링크·PIN, 위험성평가 파일 업로드(업로드 시 자동 보유 전환), 제출 진행률, 마감 잠금 및 관리자 확인을 관리합니다.
            </p>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn"
              style={{
                background: "#6d28d9",
                borderColor: "#6d28d9",
                fontWeight: 800,
                fontSize: 13,
              }}
              onClick={openCreateCampaignForm}
            >
              + 새 평가 회차 만들기
            </button>
            <button
              type="button"
              className="btn secondary"
              style={{ fontSize: 12.5 }}
              disabled={loading || docsLoading}
              onClick={() => loadCampaignsAndPins()}
            >
              새로고침
            </button>
          </div>
        </div>

        {/* 회차 생성 / 수정 폼 */}
        {showCampaignForm && (
          <form
            onSubmit={handleSubmitCampaign}
            style={{
              background: "#f5f3ff",
              border: "1.5px solid #c4b5fd",
              borderRadius: 10,
              padding: 14,
              marginBottom: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <b style={{ fontSize: 14.5, color: "#5b21b6" }}>
                {editingCampaignId ? "✏️ 평가 회차 수정" : "➕ 신규 반기 평가 회차 생성"}
              </b>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "4px 10px", fontSize: 12 }}
                onClick={() => setShowCampaignForm(false)}
              >
                닫기
              </button>
            </div>

            <div className="formgrid">
              <div className="field">
                <label>평가 연도</label>
                <input
                  type="number"
                  className="input"
                  min={2024}
                  max={2035}
                  value={formYear}
                  onChange={(e) =>
                    handleYearOrHalfChange(
                      Number(e.target.value) || new Date().getFullYear(),
                      formHalf
                    )
                  }
                />
              </div>

              <div className="field">
                <label>평가 반기</label>
                <select
                  className="input"
                  value={formHalf}
                  onChange={(e) =>
                    handleYearOrHalfChange(formYear, e.target.value as EvalHalf)
                  }
                >
                  <option value="상반기">상반기</option>
                  <option value="하반기">하반기</option>
                </select>
              </div>

              <div className="field">
                <label>기간 시작일</label>
                <input
                  type="date"
                  className="input"
                  value={formStart}
                  onChange={(e) => setFormStart(e.target.value)}
                />
              </div>

              <div className="field">
                <label>기간 종료일</label>
                <input
                  type="date"
                  className="input"
                  value={formEnd}
                  onChange={(e) => setFormEnd(e.target.value)}
                />
              </div>
            </div>

            <div className="formgrid" style={{ marginTop: 8 }}>
              <div className="field">
                <label>회차 제목</label>
                <input
                  className="input"
                  placeholder="예: 2026년 하반기 협력업체 안전보건 반기평가"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                />
              </div>

              <div className="field">
                <label>
                  제출 단위 {editingCampaignId ? "(생성 후 변경 불가)" : ""}
                </label>
                <select
                  className="input"
                  disabled={Boolean(editingCampaignId)}
                  value={formMode}
                  onChange={(e) =>
                    setFormMode(e.target.value as EvalSubmissionMode)
                  }
                >
                  <option value="company">업체당 1세트 통합 (4개사)</option>
                  <option value="plant">1공장·2공장 분리 (공장별 제출)</option>
                </select>
              </div>
            </div>

            <div className="field" style={{ marginTop: 8 }}>
              <label>안내 메모 / 비고 (선택)</label>
              <input
                className="input"
                placeholder="예: 인쇄 후 대표자 서명 날인하여 안전환경팀 제출"
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
              />
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 12,
              }}
            >
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowCampaignForm(false)}
              >
                취소
              </button>
              <button
                type="submit"
                className="btn"
                disabled={saving}
                style={{
                  background: "#6d28d9",
                  borderColor: "#6d28d9",
                  fontWeight: 800,
                }}
              >
                {saving
                  ? "저장 중..."
                  : editingCampaignId
                  ? "수정 내용 저장"
                  : "회차 생성"}
              </button>
            </div>
          </form>
        )}

        {/* 회차 선택 바 */}
        {loading ? (
          <div className="empty">평가 회차를 불러오는 중...</div>
        ) : campaigns.length === 0 ? (
          <div className="empty">
            등록된 반기 평가 회차가 없습니다. 우측 상단{" "}
            <b>[+ 새 평가 회차 만들기]</b> 버튼을 눌러 첫 회차를 만들어 주세요.
          </div>
        ) : (
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #cbd5e1",
              borderRadius: 10,
              padding: 12,
              display: "flex",
              flexDirection: "column",
              gap: 10,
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
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  flex: 1,
                }}
              >
                <b style={{ fontSize: 13 }}>선택 회차:</b>
                <select
                  className="input"
                  style={{ minWidth: 260, maxWidth: 420, fontWeight: 700 }}
                  value={selectedCampaignId}
                  onChange={(e) => handleSelectCampaign(e.target.value)}
                >
                  {campaigns.map((camp) => (
                    <option key={camp.id} value={camp.id}>
                      [{camp.is_closed ? "마감" : "진행중"}] {camp.title}
                    </option>
                  ))}
                </select>
                {selectedCampaign && (
                  <span
                    className="pill"
                    style={{
                      background: selectedCampaign.is_closed
                        ? "#fee2e2"
                        : "#dcfce7",
                      color: selectedCampaign.is_closed ? "#dc2626" : "#15803d",
                      fontWeight: 800,
                    }}
                  >
                    {selectedCampaign.is_closed ? "🔒 마감 잠금됨" : "🟢 작성 가능"}
                  </span>
                )}
              </div>

              {selectedCampaign && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ fontSize: 12 }}
                    onClick={() => openEditCampaignForm(selectedCampaign)}
                  >
                    ✏️ 회차 수정
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={saving}
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      background: selectedCampaign.is_closed
                        ? "#15803d"
                        : "#d97706",
                      borderColor: selectedCampaign.is_closed
                        ? "#15803d"
                        : "#d97706",
                    }}
                    onClick={handleToggleCampaignClosed}
                  >
                    {selectedCampaign.is_closed ? "🔓 마감 해제" : "🔒 마감 잠금"}
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={saving}
                    style={{ fontSize: 12, color: "#dc2626" }}
                    onClick={handleDeleteCampaign}
                  >
                    삭제
                  </button>
                </div>
              )}
            </div>

            {selectedCampaign && (
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  flexWrap: "wrap",
                  fontSize: 12.5,
                  color: "#334155",
                }}
              >
                <span>
                  <b>평가기간:</b> {selectedCampaign.period_start} ~{" "}
                  {selectedCampaign.period_end}
                </span>
                <span>
                  <b>제출 단위:</b>{" "}
                  {selectedCampaign.submission_mode === "company"
                    ? "업체당 1세트 통합"
                    : "1공장·2공장 분리"}
                </span>
                {selectedCampaign.note && (
                  <span>
                    <b>안내 메모:</b> {selectedCampaign.note}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* KPI 요약 + 업체별 진행 현황 */}
      {selectedCampaign && (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: 10,
            }}
          >
            <div className="card" style={{ textAlign: "center", padding: 14 }}>
              <div className="muted" style={{ fontSize: 12.5 }}>
                활성 대상 업체
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, color: "#0f172a" }}>
                {activeSlots.length}곳
              </div>
            </div>
            <div className="card" style={{ textAlign: "center", padding: 14 }}>
              <div className="muted" style={{ fontSize: 12.5 }}>
                최종 제출 완료
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, color: "#1d4ed8" }}>
                {submittedCount} / {activeSlots.length}
              </div>
            </div>
            <div className="card" style={{ textAlign: "center", padding: 14 }}>
              <div className="muted" style={{ fontSize: 12.5 }}>
                평균 진행률
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, color: "#6d28d9" }}>
                {avgProgress}%
              </div>
            </div>
<div className="card" style={{ textAlign: "center", padding: 14 }}>
              <div className="muted" style={{ fontSize: 12.5 }}>
                관리자 확인 완료
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, color: "#15803d" }}>
                {adminCheckedCount} / {activeSlots.length}
              </div>
            </div>
            <div className="card" style={{ textAlign: "center", padding: 14 }}>
              <div className="muted" style={{ fontSize: 12.5 }}>
                안전수준평가 완료 (전체 평균)
              </div>
              <div style={{ fontSize: 20, fontWeight: 900, color: "#0369a1" }}>
                {fullyScoredCount} / {activeSlots.length}곳{" "}
                <span style={{ fontSize: 14, color: "#0f172a" }}>
                  ({overallEvalAverageText})
                </span>
              </div>
            </div>
          </div>

          <div className="card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 15.5 }}>
                  🏢 업체별 전용 링크 · PIN · 제출 진행률 및 관리자 확인
                </h3>
<div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  대표자 접속 주소: <code>{FIXED_SITE_URL}/partner-eval</code>{" "}
                  (메인 메뉴 → 협력업체 대표자 전용 → 업체 클릭 후 4자리 PIN 입력)
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                style={{ fontSize: 12, fontWeight: 700 }}
                onClick={() =>
                  ensureMissingPinsForMode(
                    selectedCampaign.submission_mode,
                    pins,
                    false
                  )
                }
              >
                🔄 누락 업체 링크·PIN 생성
              </button>
            </div>

            {docsLoading ? (
              <div className="empty">진행 현황을 불러오는 중...</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
<table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 12.5,
                    minWidth: 1130,
                  }}
                >
                  <thead>
                    <tr style={{ background: "#f1f5f9" }}>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "8px 8px",
                          textAlign: "left",
                          width: 145,
                        }}
                      >
                        협력사 / 구분
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "8px 8px",
                          textAlign: "left",
                          width: 150,
                        }}
                      >
                        대표자 · PIN
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "8px 8px",
                          textAlign: "left",
                          width: 195,
                        }}
                      >
                        전용 링크 전달
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "8px 8px",
                          textAlign: "left",
                          width: 195,
                        }}
                      >
                        서류 진행률 ({EVAL_ITEMS.length}종)
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "8px 8px",
                          textAlign: "center",
                          width: 105,
                        }}
                      >
                        제출 상태
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "8px 8px",
                          textAlign: "center",
                          width: 220,
                        }}
                      >
                        안전수준평가 (3인 · 평균)
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "8px 8px",
                          textAlign: "left",
                        }}
                      >
                        관리자 확인 · 비고
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {targetSlots.map((slot) => {
                      const key = makeSlotKey(slot.partner, slot.plant);
                      const pin = pinByKey[key] || null;
                      const doc = docByKey[key] || null;
const progress = calculateEvalProgress(
                        getEffectiveCheckStatuses(slot, doc?.check_statuses)
                      );
                      const isInactive = pin ? !pin.is_active : false;
                      const noteDraft =
                        adminNoteDrafts[key] !== undefined
                          ? adminNoteDrafts[key]
                          : doc?.admin_note || "";
                      const isSavingRow = savingReviewKey === key;

                      return (
                        <tr
                          key={key}
                          style={{
                            background: isInactive ? "#f8fafc" : "#ffffff",
                            opacity: isInactive ? 0.68 : 1,
                          }}
                        >
                          {/* 협력사 / 구분 */}
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "8px 8px",
                              verticalAlign: "top",
                            }}
                          >
                            <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                              {slot.partner}
                            </div>
                            <div
                              style={{
                                fontSize: 11.5,
                                color: "#475569",
                                marginTop: 2,
                              }}
                            >
                              {slot.plant === "전체"
                                ? "통합 1세트"
                                : EVAL_PLANT_LABELS[slot.plant].replace(
                                    "동아스틸(주) ",
                                    ""
                                  )}
                            </div>
                            <div
                              style={{
                                display: "flex",
                                gap: 4,
                                flexWrap: "wrap",
                                marginTop: 4,
                              }}
                            >
                              {slot.noteTag && (
                                <span
                                  className="pill"
                                  style={{
                                    background: "#f1f5f9",
                                    color: "#64748b",
                                    fontSize: 10.5,
                                  }}
                                >
                                  {slot.noteTag}
                                </span>
                              )}
                              {isInactive && (
                                <span
                                  className="pill"
                                  style={{
                                    background: "#fee2e2",
                                    color: "#dc2626",
                                    fontSize: 10.5,
                                  }}
                                >
                                  비활성
                                </span>
                              )}
                            </div>
                          </td>

                          {/* 대표자 · PIN */}
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "8px 8px",
                              verticalAlign: "top",
                            }}
                          >
                            {pin ? (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 4,
                                }}
                              >
                                <div>
                                  <span className="muted">대표: </span>
                                  <b>{pin.ceo_name || "미입력"}</b>
                                </div>
                                <div>
                                  {pin.pin_required ? (
                                    <span
                                      className="pill"
                                      style={{
                                        background: "#ede9fe",
                                        color: "#5b21b6",
                                        fontWeight: 800,
                                        fontSize: 11.5,
                                      }}
                                    >
                                      PIN: {pin.pin_code || "미설정"}
                                    </span>
                                  ) : (
                                    <span
                                      className="pill"
                                      style={{
                                        background: "#e2e8f0",
                                        color: "#334155",
                                        fontSize: 11,
                                      }}
                                    >
                                      PIN 미사용 (링크만)
                                    </span>
                                  )}
                                </div>
                                <div>
                                  <button
                                    type="button"
                                    className="btn secondary"
                                    style={{
                                      padding: "3px 8px",
                                      fontSize: 11.5,
                                    }}
                                    onClick={() => openPinEditor(pin)}
                                  >
                                    ⚙️ 설정·재발급
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <span className="muted">미생성</span>
                            )}
                          </td>

                          {/* 전용 링크 전달 */}
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "8px 8px",
                              verticalAlign: "top",
                            }}
                          >
                            {pin ? (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 5,
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    gap: 4,
                                    flexWrap: "wrap",
                                  }}
                                >
                                  <button
                                    type="button"
                                    className="btn secondary"
                                    style={{
                                      padding: "4px 8px",
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      color: "#1d4ed8",
                                      borderColor: "#bfdbfe",
                                      background: "#eff6ff",
                                    }}
                                    onClick={() => handleCopyLink(pin)}
                                  >
                                    🔗 링크 복사
                                  </button>
                                  <button
                                    type="button"
                                    className="btn secondary"
                                    style={{
                                      padding: "4px 8px",
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      color: "#5b21b6",
                                      borderColor: "#ddd6fe",
                                      background: "#f5f3ff",
                                    }}
                                    onClick={() => handleCopyGuideMessage(pin)}
                                  >
                                    💬 안내 복사
                                  </button>
                                </div>
                                <div>
                                  <a
                                    href={`/partner-eval?token=${pin.access_token}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                      fontSize: 11.5,
                                      color: "#0f766e",
                                      fontWeight: 700,
                                      textDecoration: "underline",
                                    }}
                                  >
                                    대표용 화면 새 창 열기 ↗
                                  </a>
                                </div>
                              </div>
                            ) : (
                              <span className="muted">링크 생성 필요</span>
                            )}
                          </td>

                          {/* 서류 진행률 */}
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "8px 8px",
                              verticalAlign: "top",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                fontSize: 12,
                                fontWeight: 800,
                                marginBottom: 4,
                              }}
                            >
                              <span>
                                {progress.completedCount} / {progress.totalCount}
                                건
                              </span>
                              <span
                                style={{
                                  color:
                                    progress.pct >= 100
                                      ? "#15803d"
                                      : progress.pct >= 50
                                      ? "#1d4ed8"
                                      : "#64748b",
                                }}
                              >
                                {progress.pct}%
                              </span>
                            </div>
                            <div
                              style={{
                                width: "100%",
                                height: 8,
                                background: "#e2e8f0",
                                borderRadius: 999,
                                overflow: "hidden",
                                marginBottom: 6,
                              }}
                            >
                              <div
                                style={{
                                  width: `${progress.pct}%`,
                                  height: "100%",
                                  background:
                                    progress.pct >= 100
                                      ? "#16a34a"
                                      : progress.pct >= 50
                                      ? "#2563eb"
                                      : "#6d28d9",
                                }}
                              />
                            </div>
                            <div
                              style={{
                                display: "flex",
                                gap: 3,
                                flexWrap: "wrap",
                                marginBottom: 5,
                              }}
                            >
                              {EVAL_SECTIONS.map((sec) => {
                                const info = progress.bySection[sec.key];
                                return (
                                  <span
                                    key={sec.key}
                                    style={{
                                      fontSize: 10.5,
                                      padding: "1px 5px",
                                      borderRadius: 4,
                                      background: "#f1f5f9",
                                      color: "#334155",
                                      fontWeight: 700,
                                    }}
                                  >
                                    {sec.key} {info.completed}/{info.total}
                                  </span>
                                );
                              })}
                            </div>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                flexWrap: "wrap",
                              }}
                            >
                              {progress.missingCount > 0 && (
                                <span
                                  style={{
                                    fontSize: 10.5,
                                    color: "#dc2626",
                                    fontWeight: 800,
                                  }}
                                >
                                  미보유 {progress.missingCount}건
                                </span>
                              )}
<button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "2px 7px", fontSize: 11 }}
                                onClick={() => setPreviewSlot(slot)}
                              >
                                {EVAL_ITEMS.length}항목 보기
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{
                                  padding: "2px 7px",
                                  fontSize: 11,
                                  color: "#0369a1",
                                  borderColor: "#bae6fd",
                                  background: "#f0f9ff",
                                  fontWeight: 700,
                                }}
                                onClick={() => setViewerSlot(slot)}
                              >
                                👁️ 서류 바로 보기
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{
                                  padding: "2px 7px",
                                  fontSize: 11,
                                  color: "#b45309",
                                  borderColor: "#fcd34d",
                                  background: "#fffbeb",
                                  fontWeight: 700,
                                }}
                                onClick={() => setFileModalSlot(slot)}
                              >
                                📎 위평 파일 ({getSharedFilesCount(slot)})
                              </button>
                            </div>
                          </td>

{/* 제출 상태 */}
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "8px 6px",
                              textAlign: "center",
                              verticalAlign: "top",
                            }}
                          >
                            {doc?.submitted_at ? (
                              <>
                                <span
                                  className="pill"
                                  style={{
                                    background: "#dcfce7",
                                    color: "#15803d",
                                    fontWeight: 800,
                                    fontSize: 11.5,
                                  }}
                                >
                                  제출완료
                                </span>
                                <div
                                  className="muted"
                                  style={{ fontSize: 10.5, marginTop: 4 }}
                                >
                                  {formatDateTimeShort(doc.submitted_at)}
                                </div>
                              </>
                            ) : doc ? (
                              <>
                                <span
                                  className="pill"
                                  style={{
                                    background: "#fef3c7",
                                    color: "#b45309",
                                    fontWeight: 700,
                                    fontSize: 11.5,
                                  }}
                                >
                                  작성중
                                </span>
                                <div
                                  className="muted"
                                  style={{ fontSize: 10.5, marginTop: 4 }}
                                >
                                  수정: {formatDateTimeShort(doc.updated_at)}
                                </div>
                              </>
                            ) : (
                              <span
                                className="pill"
                                style={{
                                  background: "#f1f5f9",
                                  color: "#64748b",
                                  fontSize: 11.5,
                                }}
                              >
                                미시작
                              </span>
                            )}
                          </td>

                          {/* 안전수준평가 (3인 순차 평가 · 평균 점수 · 링크 전달 · 평가표 출력) */}
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "8px 8px",
                              verticalAlign: "top",
                            }}
                          >
                            {(() => {
                              const scRow = scoreByKey[key] || null;
                              const scSum = summarizeSafetyScoreRow(scRow);
                              const isSubmittedDoc = Boolean(doc?.submitted_at);
                              return (
                                <div
                                  style={{
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 5,
                                    alignItems: "stretch",
                                  }}
                                >
                                  <div
                                    style={{
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                      gap: 4,
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    <span
                                      className="pill"
                                      style={{
                                        background: scSum.statusBg,
                                        color: scSum.statusColor,
                                        fontWeight: 800,
                                        fontSize: 10.8,
                                      }}
                                    >
                                      {scSum.statusLabel}
                                    </span>
                                    {scSum.averageScore !== null && (
                                      <span
                                        style={{
                                          fontSize: 12,
                                          fontWeight: 900,
                                          color: "#0f172a",
                                          background: "#fef9c3",
                                          border: "1px solid #fde047",
                                          borderRadius: 6,
                                          padding: "1px 6px",
                                        }}
                                      >
                                        평균 {scSum.averageText}
                                      </span>
                                    )}
                                  </div>

                                  <div
                                    style={{
                                      fontSize: 11,
                                      color: "#334155",
                                      background: "#f8fafc",
                                      border: "1px solid #e2e8f0",
                                      borderRadius: 6,
                                      padding: "3px 6px",
                                      textAlign: "center",
                                      fontWeight: 700,
                                    }}
                                  >
                                    1차:{" "}
                                    <b>
                                      {scSum.total1 !== null
                                        ? `${scSum.total1}`
                                        : "-"}
                                    </b>{" "}
                                    · 2차:{" "}
                                    <b>
                                      {scSum.total2 !== null
                                        ? `${scSum.total2}`
                                        : "-"}
                                    </b>{" "}
                                    · 3차:{" "}
                                    <b>
                                      {scSum.total3 !== null
                                        ? `${scSum.total3}`
                                        : "-"}
                                    </b>
                                  </div>

                                  <div
                                    style={{
                                      display: "flex",
                                      gap: 4,
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    <button
                                      type="button"
                                      className="btn"
                                      onClick={() =>
                                        handleOpenScorePage(
                                          slot,
                                          scRow,
                                          isSubmittedDoc,
                                          false
                                        )
                                      }
                                      style={{
                                        flex: 1,
                                        padding: "4px 8px",
                                        fontSize: 11.5,
                                        fontWeight: 800,
                                        background: isSubmittedDoc
                                          ? "#1d4ed8"
                                          : "#64748b",
                                        borderColor: isSubmittedDoc
                                          ? "#1d4ed8"
                                          : "#64748b",
                                      }}
                                    >
                                      {scSum.done1
                                        ? "📝 1차 확인·수정"
                                        : "📝 평가하기"}
                                    </button>
                                    {scSum.completedSteps > 0 && (
                                      <button
                                        type="button"
                                        className="btn secondary"
                                        onClick={() =>
                                          handleOpenScorePage(
                                            slot,
                                            scRow,
                                            true,
                                            true
                                          )
                                        }
                                        style={{
                                          padding: "4px 7px",
                                          fontSize: 11,
                                          fontWeight: 800,
                                          color: "#0f172a",
                                        }}
                                        title="협력업체 안전수준평가표 A4 출력"
                                      >
                                        🖨️ 평가표
                                      </button>
                                    )}
                                  </div>

                                  <div
                                    style={{
                                      display: "flex",
                                      gap: 4,
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    <button
                                      type="button"
                                      className="btn secondary"
                                      onClick={() =>
                                        handleCopyEvaluatorLink(slot, scRow, 2)
                                      }
                                      style={{
                                        flex: 1,
                                        padding: "3px 6px",
                                        fontSize: 10.8,
                                        fontWeight: 700,
                                        color: scSum.done2
                                          ? "#15803d"
                                          : "#1d4ed8",
                                        background: scSum.done2
                                          ? "#f0fdf4"
                                          : "#eff6ff",
                                        borderColor: scSum.done2
                                          ? "#86efac"
                                          : "#bfdbfe",
                                      }}
                                    >
                                      {scSum.done2 ? "✓ 2차 링크" : "🔗 2차 링크"}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn secondary"
                                      onClick={() =>
                                        handleCopyEvaluatorLink(slot, scRow, 3)
                                      }
                                      style={{
                                        flex: 1,
                                        padding: "3px 6px",
                                        fontSize: 10.8,
                                        fontWeight: 700,
                                        color: scSum.done3
                                          ? "#15803d"
                                          : "#b45309",
                                        background: scSum.done3
                                          ? "#f0fdf4"
                                          : "#fffbeb",
                                        borderColor: scSum.done3
                                          ? "#86efac"
                                          : "#fcd34d",
                                      }}
                                    >
                                      {scSum.done3
                                        ? "✓ 3차(공장장)"
                                        : "🔗 3차(공장장)"}
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}
                          </td>

                          {/* 관리자 확인 · 비고 */}
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "8px 8px",
                              verticalAlign: "top",
                            }}
                          >
                            <label
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                                fontWeight: 700,
                                fontSize: 12,
                                color: doc?.is_admin_checked
                                  ? "#15803d"
                                  : "#334155",
                                cursor: "pointer",
                                marginBottom: 6,
                              }}
                            >
                              <input
                                type="checkbox"
                                disabled={isSavingRow}
                                checked={Boolean(doc?.is_admin_checked)}
                                onChange={(e) =>
                                  saveAdminReview(
                                    slot,
                                    e.target.checked,
                                    noteDraft
                                  )
                                }
                              />
                              관리자 서류 확인 완료
                            </label>
                            <div style={{ display: "flex", gap: 4 }}>
                              <input
                                className="input"
                                style={{
                                  flex: 1,
                                  padding: "4px 7px",
                                  fontSize: 12,
                                }}
                                placeholder="확인 비고·보완 요청 메모"
                                value={noteDraft}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setAdminNoteDrafts((prev) => ({
                                    ...prev,
                                    [key]: val,
                                  }));
                                }}
                              />
                              <button
                                type="button"
                                className="btn secondary"
                                disabled={isSavingRow}
                                style={{
                                  padding: "4px 8px",
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  whiteSpace: "nowrap",
                                }}
                                onClick={() =>
                                  saveAdminReview(
                                    slot,
                                    Boolean(doc?.is_admin_checked),
                                    noteDraft
                                  )
                                }
                              >
                                {isSavingRow ? "저장..." : "저장"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* 업체 대표자 · PIN · 링크 재발급 모달 */}
      {editingPin && (
        <div
          onClick={() => setEditingPin(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1300,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <form
            onSubmit={handleSavePin}
            onClick={(e) => e.stopPropagation()}
            className="card"
            style={{ maxWidth: 460, width: "100%", padding: 20 }}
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
              <h3 style={{ margin: 0, fontSize: 16 }}>
                ⚙️ {editingPin.partner}
                {editingPin.plant === "전체"
                  ? ""
                  : ` (${EVAL_PLANT_LABELS[editingPin.plant].replace(
                      "동아스틸(주) ",
                      ""
                    )})`}{" "}
                접속 설정
              </h3>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "4px 9px", fontSize: 12 }}
                onClick={() => setEditingPin(null)}
              >
                닫기
              </button>
            </div>

            <div className="field">
              <label>대표자 성명 (서류 기본값 연동)</label>
              <input
                className="input"
                placeholder="예: 홍길동"
                value={pinDraftCeo}
                onChange={(e) => setPinDraftCeo(e.target.value)}
              />
            </div>

            <div className="field" style={{ marginTop: 8 }}>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={pinDraftRequired}
                  onChange={(e) => setPinDraftRequired(e.target.checked)}
                />
                전용 링크 접속 시 4자리 PIN 번호 확인 사용
              </label>
            </div>

            {pinDraftRequired && (
              <div className="field" style={{ marginTop: 6 }}>
                <label>4자리 PIN 번호</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="input"
                    maxLength={4}
                    inputMode="numeric"
                    placeholder="숫자 4자리"
                    value={pinDraftCode}
                    onChange={(e) =>
                      setPinDraftCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                  />
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ whiteSpace: "nowrap", fontSize: 12 }}
                    onClick={() => setPinDraftCode(generateRandomPin4())}
                  >
                    랜덤 생성
                  </button>
                </div>
              </div>
            )}

            <div className="field" style={{ marginTop: 8 }}>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={pinDraftActive}
                  onChange={(e) => setPinDraftActive(e.target.checked)}
                />
                이 업체/공장 슬롯 활성화 (해제 시 링크 접속 차단 및 집계 제외)
              </label>
            </div>

            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: 8,
                padding: 10,
                marginTop: 10,
                fontSize: 12,
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                현재 전용 토큰
              </div>
              <div
                style={{
                  wordBreak: "break-all",
                  color: "#475569",
                  marginBottom: 8,
                }}
              >
                {editingPin.access_token}
              </div>
              <button
                type="button"
                className="btn secondary"
                disabled={savingPin}
                style={{ fontSize: 11.5, color: "#b45309" }}
                onClick={() => handleRegenerateToken(editingPin)}
              >
                🔄 전용 링크 주소 새로 발급 (기존 링크 무효화)
              </button>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 14,
              }}
            >
              <button
                type="button"
                className="btn secondary"
                onClick={() => setEditingPin(null)}
              >
                취소
              </button>
              <button
                type="submit"
                className="btn"
                disabled={savingPin}
                style={{
                  background: "#6d28d9",
                  borderColor: "#6d28d9",
                  fontWeight: 800,
                }}
              >
                {savingPin ? "저장 중..." : "설정 저장"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 25개 서류 체크 현황 미리보기 모달 */}
      {previewSlot && (
        <div
          onClick={() => setPreviewSlot(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1300,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card"
            style={{
              maxWidth: 720,
              width: "100%",
              maxHeight: "88vh",
              overflowY: "auto",
              padding: 20,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: 10,
                marginBottom: 12,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>
📋 {previewSlot.partner}
                  {previewSlot.plant === "전체"
                    ? ""
                    : ` (${EVAL_PLANT_LABELS[previewSlot.plant].replace(
                        "동아스틸(주) ",
                        ""
                      )})`}{" "}
                  — 제출 서류 현황 ({EVAL_ITEMS.length}종)
                </h3>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  {previewDoc
                    ? `최근 수정: ${formatDateTimeShort(previewDoc.updated_at)}`
                    : "아직 작성 시작 전 (기본 상태 표시)"}
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "4px 9px", fontSize: 12 }}
                onClick={() => setPreviewSlot(null)}
              >
                닫기
              </button>
            </div>

            {EVAL_SECTIONS.map((sec) => {
              const secItems = EVAL_ITEMS.filter(
                (item) => item.section === sec.key
              );
              return (
                <div key={sec.key} style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: 13.5,
                      color: "#0f172a",
                      marginBottom: 6,
                    }}
                  >
                    {sec.key}. {sec.label} ({sec.points}점)
                  </div>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 12,
                    }}
                  >
                    <thead>
                      <tr style={{ background: "#f8fafc" }}>
                        <th
                          style={{
                            border: "1px solid #cbd5e1",
                            padding: "5px 6px",
                            width: 50,
                          }}
                        >
                          번호
                        </th>
                        <th
                          style={{
                            border: "1px solid #cbd5e1",
                            padding: "5px 8px",
                            textAlign: "left",
                          }}
                        >
                          세부 서류명
                        </th>
                        <th
                          style={{
                            border: "1px solid #cbd5e1",
                            padding: "5px 6px",
                            width: 82,
                          }}
                        >
                          상태
                        </th>
                        <th
                          style={{
                            border: "1px solid #cbd5e1",
                            padding: "5px 8px",
                            textAlign: "left",
                            width: 180,
                          }}
                        >
                          업체 비고
                        </th>
                      </tr>
                    </thead>
                    <tbody>
{secItems.map((item) => {
                        const effectiveChecks = getEffectiveCheckStatuses(
                          previewSlot,
                          previewDoc?.check_statuses
                        );
                        const entry = effectiveChecks[item.code];
                        const status: EvalCheckStatus =
                          entry?.status || item.defaultStatus;
                        const badge = statusBadgeColors(status);
                        return (
                          <tr key={item.code}>
                            <td
                              style={{
                                border: "1px solid #cbd5e1",
                                padding: "5px 6px",
                                textAlign: "center",
                                fontWeight: 700,
                              }}
                            >
                              {item.displayNo || item.code}
                            </td>
                            <td
                              style={{
                                border: "1px solid #cbd5e1",
                                padding: "5px 8px",
                              }}
                            >
                              {item.title}
                            </td>
                            <td
                              style={{
                                border: "1px solid #cbd5e1",
                                padding: "5px 6px",
                                textAlign: "center",
                              }}
                            >
                              <span
                                style={{
                                  background: badge.bg,
                                  color: badge.color,
                                  padding: "2px 7px",
                                  borderRadius: 999,
                                  fontWeight: 800,
                                  fontSize: 11,
                                }}
                              >
                                {status}
                              </span>
                            </td>
                            <td
                              style={{
                                border: "1px solid #cbd5e1",
                                padding: "5px 8px",
                                color: "#475569",
                              }}
                            >
                              {entry?.memo || ""}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })}
</div>
        </div>
      )}

{/* 위험성평가 결과·실시 자료 통합 업로드 모달 (업로드 시 자동 보유 처리) */}
      {fileModalSlot && selectedCampaign && (() => {
        const modalSlotKey = makeSharedFileKey(
          fileModalSlot.partner,
          fileModalSlot.plant
        );
const mergedEntries = getMergedRiskFileEntries(
          selectedCampaign.shared_files,
          modalSlotKey
        );
        const linkedEntries = getLinkedRiskFilesForSlot(
          fileModalSlot,
          selectedCampaign
        );
        const uploadCode = EVAL_SHARED_FILE_CODES[0];
        const isUploading = uploadingFileCode === uploadCode;

        return (
          <div
            onClick={() => setFileModalSlot(null)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(15, 23, 42, 0.55)",
              zIndex: 1300,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 16,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="card"
              style={{
                maxWidth: 640,
                width: "100%",
                maxHeight: "88vh",
                overflowY: "auto",
                padding: 20,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "1px solid #e2e8f0",
                  paddingBottom: 10,
                  marginBottom: 12,
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    📎 {fileModalSlot.partner}
                    {fileModalSlot.plant === "전체"
                      ? ""
                      : ` (${EVAL_PLANT_LABELS[fileModalSlot.plant].replace(
                          "동아스틸(주) ",
                          ""
                        )})`}{" "}
                    — 위험성평가 자료 관리
                  </h3>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                    위평 결과·실시 자료를 올리면 해당 업체의{" "}
                    <b>[나-4. 위험성평가]</b> 항목이 자동으로 <b>보유</b>로 전환됩니다.
                    (최대 20MB)
                  </div>
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  style={{ padding: "4px 9px", fontSize: 12 }}
                  onClick={() => setFileModalSlot(null)}
                >
                  닫기
                </button>
              </div>

{/* 위험성평가 공유·서명 관리 탭 자동 연동 자료 */}
              <div
                style={{
                  border: "1px solid #86efac",
                  borderRadius: 10,
                  padding: 14,
                  background: "#f0fdf4",
                  marginBottom: 12,
                }}
              >
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: 13.5,
                    color: "#15803d",
                    marginBottom: 4,
                  }}
                >
                  🔗 [위험성평가 공유·서명 관리] 탭 자동 연동 자료 (
                  {linkedEntries.length}건)
                </div>
                <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
                  평가 기간({selectedCampaign.period_start} ~{" "}
                  {selectedCampaign.period_end}) 또는 제목({selectedCampaign.eval_year}년{" "}
                  {selectedCampaign.eval_half})과 일치하는 공장 PDF가 자동 연결됩니다.
                  (파일 추가·교체는 위험성평가 공유·서명 관리 탭에서 진행)
                </div>

                {linkedEntries.length === 0 ? (
                  <div className="muted" style={{ fontSize: 12 }}>
                    자동 매칭된 위험성평가 공유·서명 PDF가 없습니다.
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {linkedEntries.map((f) => (
                      <div
                        key={f.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          background: "#ffffff",
                          border: "1px solid #bbf7d0",
                          borderRadius: 7,
                          padding: "7px 10px",
                          fontSize: 12,
                        }}
                      >
                        <a
                          href={f.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontWeight: 700,
                            color: "#15803d",
                            wordBreak: "break-all",
                          }}
                        >
                          📄 {f.name}
                        </a>
                        <span
                          className="muted"
                          style={{ fontSize: 11, whiteSpace: "nowrap" }}
                        >
                          {f.uploaded_at ? f.uploaded_at.slice(0, 10) : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div
                style={{
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  padding: 14,
                  background: "#f8fafc",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                    marginBottom: mergedEntries.length > 0 ? 10 : 0,
                  }}
                >
                  <b style={{ fontSize: 13.5, color: "#0f172a" }}>
                    업체별 추가 업로드 — {EVAL_SHARED_FILE_LABELS[uploadCode]} (
                    {mergedEntries.length}건)
                  </b>
                  <label
                    className="btn"
                    style={{
                      padding: "6px 12px",
                      fontSize: 12.5,
                      fontWeight: 700,
                      background: "#b45309",
                      borderColor: "#b45309",
                      cursor: isUploading ? "wait" : "pointer",
                      margin: 0,
                    }}
                  >
                    {isUploading ? "업로드 중..." : "+ 파일 업로드"}
                    <input
                      type="file"
                      disabled={isUploading}
                      style={{ display: "none" }}
                      onChange={(e) =>
                        handleUploadSharedFile(fileModalSlot, uploadCode, e)
                      }
                    />
                  </label>
                </div>

                {mergedEntries.length === 0 ? (
                  <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
                    아직 등록된 위평 자료가 없습니다.
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {mergedEntries.map(({ file: f, sourceCode }) => (
                      <div
                        key={`${sourceCode}_${f.id}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: 7,
                          padding: "7px 10px",
                          fontSize: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <a
                            href={f.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              fontWeight: 700,
                              color: "#1d4ed8",
                              wordBreak: "break-all",
                            }}
                          >
                            {f.name}
                          </a>
                          <span
                            className="muted"
                            style={{ marginLeft: 6, fontSize: 11 }}
                          >
                            {f.size ? formatFileSizeShort(f.size) : ""}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn secondary"
                          disabled={deletingFileId === f.id}
                          onClick={() =>
                            handleDeleteSharedFile(fileModalSlot, sourceCode, f)
                          }
                          style={{
                            padding: "3px 8px",
                            fontSize: 11,
                            color: "#dc2626",
                          }}
                        >
                          {deletingFileId === f.id ? "삭제..." : "삭제"}
                        </button>
                      </div>
                    ))}
                  </div>
)}
              </div>
            </div>
          </div>
        );
      })()}

      {viewerSlot && selectedCampaign && (() => {
        const viewerKey = makeSlotKey(viewerSlot.partner, viewerSlot.plant);
        return (
          <AdminDocViewerModal
            campaign={selectedCampaign}
            partner={viewerSlot.partner}
            plant={viewerSlot.plant}
            ceoName={pinByKey[viewerKey]?.ceo_name || ""}
            docRow={docByKey[viewerKey] || null}
            linkedRiskFiles={getLinkedRiskFilesForSlot(
              viewerSlot,
              selectedCampaign
            )}
            onClose={() => setViewerSlot(null)}
          />
        );
      })()}
    </div>
  );
}