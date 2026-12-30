"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase, configured } from "@/lib/supabase";
import {
  EVAL_ITEMS,
  EVAL_LINK_PATHS,
  EVAL_PLANT_LABELS,
  EVAL_SECTIONS,
  EvalCampaignRow,
  EvalCheckEntry,
  EvalCheckStatus,
EvalCompanyDocRow,
  EvalDocKind,
  EvalDocPayloads,
  EvalDocSubmitMode,
  EvalItemDef,
EvalPlantKey,
  EvalSectionKey,
  EvalSharedFileEntry,
  PpeRow151,
  SiteInspectionMonthlySheet72,
  calculateEvalProgress,
  carryOverPrevHalfData,
  createDefaultSiteInspectionDoc,
  createEvalRowId,
  createInitialCheckStatuses,
  createInitialDocPayloads,
  getMergedRiskFiles,
  isWriteDocFormEmpty,
  makeSharedFileKey,
} from "@/lib/partnerEvalConfig";
import EvalFormsPartA, {
  EVAL_FORM_PART_A_CODES,
} from "@/components/partner-eval/EvalFormsPartA";
import EvalFormsPartB, {
  EVAL_FORM_PART_B_CODES,
} from "@/components/partner-eval/EvalFormsPartB";
import EvalFormsExtra, {
  EVAL_FORM_EXTRA_CODES,
} from "@/components/partner-eval/EvalFormsExtra";
import EvalPrintBundle from "@/components/partner-eval/EvalPrintBundle";
import EmergencyOrgForm111 from "@/components/partner-eval/EmergencyOrgForm111";
import PpeLedgerForm151 from "@/components/partner-eval/PpeLedgerForm151";
import SiteInspectionPortalView from "@/components/partner-eval/SiteInspectionPortalView";
import {
  ActivityLogForm61,
  EVAL_SHARED_FILE_CODES,
  EvalRosterResponse,
  EvalRosterWorker,
  SharedFilesPanel,
} from "@/components/partner-eval/EvalLinkedModules";
import ItemPhotoAttachmentBox from "@/components/partner-eval/ItemPhotoAttachmentBox";

interface EvalCampaignSummary {
  id: string;
  title: string;
  eval_year: number;
  eval_half: "상반기" | "하반기";
  period_start: string;
  period_end: string;
  submission_mode: "company" | "plant";
  is_closed: boolean;
}

interface EvalMetaResponse {
  ok: boolean;
  code?: string;
  message?: string;
  partner?: string;
  plant?: EvalPlantKey;
  pin_required?: boolean;
  campaigns?: EvalCampaignSummary[];
}

interface EvalPinPublic {
  partner: string;
  plant: EvalPlantKey;
  ceo_name: string;
  pin_required: boolean;
}

interface EvalPrevDocSummary {
  campaign_id: string;
  title: string;
  eval_year: number;
  eval_half: "상반기" | "하반기";
  check_statuses: Record<string, EvalCheckEntry>;
  doc_payloads: EvalDocPayloads;
}

interface EvalLoadBundleResponse {
  ok: boolean;
  code?: string;
  message?: string;
  pin?: EvalPinPublic;
  campaigns?: EvalCampaignSummary[];
  campaign?: EvalCampaignRow | null;
  doc?: EvalCompanyDocRow | null;
  prev_doc?: EvalPrevDocSummary | null;
  linked_risk_files?: EvalSharedFileEntry[];
}

interface EvalSaveDocResponse {
  ok: boolean;
  code?: string;
  message?: string;
  doc?: EvalCompanyDocRow;
}

interface EvalCompanyCardItem {
  partner: string;
  plant: EvalPlantKey;
  pin_required: boolean;
  is_active: boolean;
  placeholder?: boolean;
}

interface EvalListCompaniesResponse {
  ok: boolean;
  mode?: "company" | "plant";
  latest_campaign_title?: string | null;
  latest_campaign_closed?: boolean;
  items?: EvalCompanyCardItem[];
}

interface EvalVerifyPinResponse {
  ok: boolean;
  code?: string;
  message?: string;
  access_token?: string;
  partner?: string;
  plant?: EvalPlantKey;
  pin_required?: boolean;
}

const DEFAULT_PARTNER_CARDS: EvalCompanyCardItem[] = [
  { partner: "다인스틸", plant: "전체", pin_required: true, is_active: true, placeholder: true },
  { partner: "나로스틸", plant: "전체", pin_required: true, is_active: true, placeholder: true },
  { partner: "세현스틸", plant: "전체", pin_required: true, is_active: true, placeholder: true },
  { partner: "에스로지스", plant: "전체", pin_required: true, is_active: true, placeholder: true },
];

type SectionFilterKey = "all" | EvalSectionKey | "pending";

function getSessionPinStorageKey(token: string): string {
  return `dosco_eval_pin_${token.slice(0, 16)}`;
}

function readStoredPin(token: string): string {
  if (!token || typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(getSessionPinStorageKey(token)) || "";
  } catch {
    return "";
  }
}

function writeStoredPin(token: string, pin: string) {
  if (!token || typeof window === "undefined") return;
  try {
    if (pin) {
      window.sessionStorage.setItem(getSessionPinStorageKey(token), pin);
    } else {
      window.sessionStorage.removeItem(getSessionPinStorageKey(token));
    }
  } catch {
    // 저장 불가 브라우저는 메모리 상태만 유지
  }
}

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function mergeCheckStatuses(
  raw: Record<string, EvalCheckEntry> | null | undefined
): Record<string, EvalCheckEntry> {
  const base = createInitialCheckStatuses();
  if (!raw) return base;
  for (const item of EVAL_ITEMS) {
    const incoming = raw[item.code];
    if (incoming && incoming.status) {
      base[item.code] = {
        status: incoming.status,
        memo: incoming.memo || "",
        updated_at: incoming.updated_at,
      };
    }
  }
  return base;
}

function mergeDocPayloads(
  raw: EvalDocPayloads | null | undefined,
  partner: string,
  evalYear: number,
  ceoName: string
): EvalDocPayloads {
  const base = createInitialDocPayloads(partner, evalYear, ceoName);
  if (!raw) return base;
  return {
    ...base,
    ...raw,
  };
}

function getKindBadge(kind: EvalDocKind): {
  label: string;
  bg: string;
  color: string;
} {
  if (kind === "write") {
    return { label: "직접 작성·출력", bg: "#ede9fe", color: "#5b21b6" };
  }
  if (kind === "link_check") {
    return { label: "기존 페이지 연동+체크", bg: "#e0f2fe", color: "#0369a1" };
  }
  if (kind === "photo_log_check") {
    return { label: "사진 일지/체크", bg: "#ffedd5", color: "#c2410c" };
  }
  if (kind === "patrol_check") {
    return { label: "순회점검 자동연동+체크", bg: "#ccfbf1", color: "#0f766e" };
  }
if (kind === "file_check") {
    return { label: "위평 자료 자동 연동", bg: "#fef3c7", color: "#b45309" };
  }
  return { label: "보유 체크", bg: "#f1f5f9", color: "#334155" };
}

function getStatusColors(status: EvalCheckStatus): {
  bg: string;
  border: string;
  color: string;
} {
  if (status === "보유") {
    return { bg: "#dcfce7", border: "#16a34a", color: "#15803d" };
  }
  if (status === "미보유") {
    return { bg: "#fee2e2", border: "#dc2626", color: "#dc2626" };
  }
  if (status === "해당없음") {
    return { bg: "#e2e8f0", border: "#475569", color: "#1e293b" };
  }
  return { bg: "#fef3c7", border: "#d97706", color: "#b45309" };
}

function getPlantDisplay(plant: EvalPlantKey): string {
  if (plant === "전체") return "통합 1세트 (전 공장)";
  return EVAL_PLANT_LABELS[plant].replace("동아스틸(주) ", "");
}

function PartnerEvalContent() {
  const searchParams = useSearchParams();
  const urlToken = (searchParams.get("token") || "").trim();
  const [portalToken, setPortalToken] = useState<string>("");
  const token = urlToken || portalToken;
  const queryCampaignId = (searchParams.get("campaign") || "").trim();

  // 포털(업체 카드 선택) 상태
  const [companyCards, setCompanyCards] = useState<EvalCompanyCardItem[]>([]);
  const [portalCampaignTitle, setPortalCampaignTitle] = useState<string>("");
  const [portalCampaignClosed, setPortalCampaignClosed] = useState<boolean>(false);
const [selectedCard, setSelectedCard] = useState<EvalCompanyCardItem | null>(null);
  const [portalMode, setPortalMode] = useState<"eval" | "inspection">("eval");
  const [hubSelected, setHubSelected] = useState<boolean>(false);

  // 초기 접속·인증 상태
  const [loadingMeta, setLoadingMeta] = useState<boolean>(true);
  const [metaError, setMetaError] = useState<string>("");
  const [metaInfo, setMetaInfo] = useState<{
    partner: string;
    plant: EvalPlantKey;
    pinRequired: boolean;
  } | null>(null);

  const [pinInput, setPinInput] = useState<string>("");
  const [activePin, setActivePin] = useState<string>("");
  const [pinError, setPinError] = useState<string>("");
  const [unlocking, setUnlocking] = useState<boolean>(false);
  const [unlocked, setUnlocked] = useState<boolean>(false);

  // 회차·문서 상태
  const [pinProfile, setPinProfile] = useState<EvalPinPublic | null>(null);
  const [campaigns, setCampaigns] = useState<EvalCampaignSummary[]>([]);
  const [campaign, setCampaign] = useState<EvalCampaignRow | null>(null);
const [docMeta, setDocMeta] = useState<EvalCompanyDocRow | null>(null);
  const [prevDoc, setPrevDoc] = useState<EvalPrevDocSummary | null>(null);
  const [linkedRiskFiles, setLinkedRiskFiles] = useState<EvalSharedFileEntry[]>(
    []
  );

  const [checkStatuses, setCheckStatuses] = useState<
    Record<string, EvalCheckEntry>
  >(() => createInitialCheckStatuses());
  const [docPayloads, setDocPayloads] = useState<EvalDocPayloads>(() =>
    createInitialDocPayloads("", new Date().getFullYear(), "")
  );

// UI 상태
  const [sectionFilter, setSectionFilter] = useState<SectionFilterKey>("all");
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isEditingSubmitted, setIsEditingSubmitted] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [loadingCampaign, setLoadingCampaign] = useState<boolean>(false);
const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // A4 일괄 인쇄 미리보기 및 옵션
const [showPrintPreview, setShowPrintPreview] = useState<boolean>(false);
  const [previewOnlyItem, setPreviewOnlyItem] = useState<{
    code: string;
    label: string;
  } | null>(null);
  const savedScrollYRef = useRef<number>(0);
  const [printIncludeCover, setPrintIncludeCover] = useState<boolean>(true);
  const [printIncludeChecklist, setPrintIncludeChecklist] =
    useState<boolean>(true);
  const [printIncludeDocs, setPrintIncludeDocs] = useState<boolean>(true);
  const [printPpeExtraBlankRows, setPrintPpeExtraBlankRows] =
    useState<number>(3);
const [printIncludeActivityLog, setPrintIncludeActivityLog] =
    useState<boolean>(true);

// 항목별 단독 저장(Patch) 추적 및 피드백 상태
  const dirtyCheckCodesRef = useRef<Set<string>>(new Set());
  const dirtyModeCodesRef = useRef<Set<string>>(new Set());
  const dirtyPayloadKeysRef = useRef<Set<string>>(new Set());
  const dirtyAttachmentCodesRef = useRef<Set<string>>(new Set());
  const forceFullSaveRef = useRef<boolean>(false);
  const savedCheckStatusesRef = useRef<Record<string, EvalCheckEntry>>(
    createInitialCheckStatuses()
  );
  const savedSubmitModesRef = useRef<Record<string, EvalDocSubmitMode>>({});
  const [dirtyItems, setDirtyItems] = useState<Record<string, boolean>>({});
  const [savingItemCode, setSavingItemCode] = useState<string | null>(null);
  const [itemSavedTimes, setItemSavedTimes] = useState<Record<string, string>>(
    {}
  );
  const [saveToast, setSaveToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!saveToast) return;
    const timer = window.setTimeout(() => {
      setSaveToast(null);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [saveToast]);

  // 15.1 worker_roster 명단 불러오기 모달 상태
  const [showRosterModal, setShowRosterModal] = useState<boolean>(false);
  const [rosterLoading, setRosterLoading] = useState<boolean>(false);
  const [rosterError, setRosterError] = useState<string>("");
  const [rosterWorkers, setRosterWorkers] = useState<EvalRosterWorker[]>([]);
  const [selectedRosterKeys, setSelectedRosterKeys] = useState<
    Record<string, boolean>
  >({});
  const [rosterPpeItemName, setRosterPpeItemName] = useState<string>("안전모");
  const [rosterPpeSpec, setRosterPpeSpec] = useState<string>("");
  const [rosterPpeQty, setRosterPpeQty] = useState<string>("1");
  const [rosterPpeDate, setRosterPpeDate] = useState<string>(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });

  const isClosed = Boolean(campaign?.is_closed);

  function showSuccess(text: string) {
    setNotice({ type: "success", text });
  }

  function showError(text: string) {
    setNotice({ type: "error", text });
  }

  function applyLoadedBundle(res: EvalLoadBundleResponse, pinUsed: string) {
    const profile = res.pin || null;
    setPinProfile(profile);
    setCampaigns(res.campaigns || []);
    setCampaign(res.campaign || null);
    setDocMeta(res.doc || null);
    setPrevDoc(res.prev_doc || null);
setActivePin(pinUsed);
    setUnlocked(true);
    setHubSelected(false);
    setPinError("");
    setIsDirty(false);
    setExpandedCode(null);
    dirtyPayloadKeysRef.current.clear();
    dirtyAttachmentCodesRef.current.clear();
    forceFullSaveRef.current = false;

const incomingLinkedRiskFiles = res.linked_risk_files || [];
    setLinkedRiskFiles(incomingLinkedRiskFiles);

    if (profile && res.campaign) {
      const slotKey = makeSharedFileKey(profile.partner, profile.plant);
      const manualRiskFiles = getMergedRiskFiles(
        res.campaign.shared_files,
        slotKey
      );
      const totalRiskCount =
        incomingLinkedRiskFiles.length + manualRiskFiles.length;
      const mergedChecks = mergeCheckStatuses(res.doc?.check_statuses);
      if (totalRiskCount > 0) {
        const prevMemo = mergedChecks["8.1"]?.memo || "";
        mergedChecks["8.1"] = {
          status: "보유",
          memo:
            !prevMemo ||
            prevMemo.indexOf("관리자 위평 자료") === 0 ||
            prevMemo.indexOf("위험성평가 자료 자동 연동") === 0
              ? `위험성평가 자료 자동 연동 (${totalRiskCount}건)`
              : prevMemo,
          updated_at: mergedChecks["8.1"]?.updated_at,
        };
      }
savedCheckStatusesRef.current = mergedChecks;
      savedSubmitModesRef.current =
        res.doc?.doc_payloads?.docSubmitModes || {};
      dirtyCheckCodesRef.current.clear();
      dirtyModeCodesRef.current.clear();
      dirtyPayloadKeysRef.current.clear();
      dirtyAttachmentCodesRef.current.clear();
      forceFullSaveRef.current = false;
      setDirtyItems({});
      setItemSavedTimes({});
      setCheckStatuses(mergedChecks);
      setDocPayloads(
        mergeDocPayloads(
          res.doc?.doc_payloads,
          profile.partner,
          res.campaign.eval_year,
          profile.ceo_name || ""
        )
      );
    }
  }

// (원청 순회점검 내역 불러오기 제거됨)

// (원청 순회점검 자동 요약 조회 제거됨)

  async function handleOpenRosterModal() {
    if (!token || isClosed) return;
    setShowRosterModal(true);
    setRosterLoading(true);
    setRosterError("");
    setRosterWorkers([]);
    setSelectedRosterKeys({});

    const { data, error } = await supabase.rpc("eval_partner_get_roster", {
      p_token: token,
      p_pin: activePin,
    });
    setRosterLoading(false);

    if (error) {
      setRosterError(
        `기준 명단 조회 오류: ${error.message} (6단계 SQL 실행 여부를 확인해 주세요)`
      );
      return;
    }

    const res = data as EvalRosterResponse;
    if (!res?.ok) {
      const colInfo =
        res?.columns && res.columns.length > 0
          ? ` (확인된 컬럼: ${res.columns.join(", ")})`
          : "";
      setRosterError(
        `${res?.message || "기준 명단을 불러오지 못했습니다."}${colInfo}`
      );
      return;
    }

    const seen: Record<string, boolean> = {};
    const list: EvalRosterWorker[] = [];
    const defaultChecks: Record<string, boolean> = {};
    const rawWorkers = res.workers || [];

    for (let i = 0; i < rawWorkers.length; i++) {
      const w = rawWorkers[i];
      const key = `${w.name}__${w.role}__${w.plant}`;
      if (seen[key]) continue;
      seen[key] = true;
      list.push({ ...w, key });
      defaultChecks[key] = true;
    }

    list.sort((a, b) => a.name.localeCompare(b.name, "ko"));
    setRosterWorkers(list);
    setSelectedRosterKeys(defaultChecks);
  }

  function handleApplyRosterToPpe() {
    if (isClosed) return;
    const prevPpe = docPayloads["15.1"] || { rows: [] };
    const nextAdded: PpeRow151[] = [];
    for (let i = 0; i < rosterWorkers.length; i++) {
      const w = rosterWorkers[i];
      if (!selectedRosterKeys[w.key]) continue;
      nextAdded.push({
        id: createEvalRowId("ppe"),
        workerName: w.name,
        role: w.role,
        itemName: rosterPpeItemName.trim(),
        spec: rosterPpeSpec.trim(),
        quantity: rosterPpeQty.trim() || "1",
        issuedDate: rosterPpeDate,
        note: "",
      });
    }

    if (nextAdded.length === 0) {
      alert("추가할 작업자를 1명 이상 선택해 주세요.");
      return;
    }

    updateDocPayload("15.1", { rows: [...prevPpe.rows, ...nextAdded] });
    setShowRosterModal(false);
    showSuccess(
      `기준 명단 ${nextAdded.length}명을 15.1 개인보호구 지급대장에 추가했습니다. 확인 후 [임시저장]을 눌러 주세요.`
    );
  }

  async function requestBundle(
    tok: string,
    pinValue: string,
    targetCampaignId: string | null,
    silentInvalidPin = false
  ): Promise<boolean> {
    const { data, error } = await supabase.rpc("eval_partner_load_bundle", {
      p_token: tok,
      p_pin: pinValue,
      p_campaign_id: targetCampaignId || null,
    });

    if (error) {
      const msg = `데이터 조회 실패: ${error.message}`;
      if (!silentInvalidPin) setPinError(msg);
      showError(msg);
      return false;
    }

    const res = data as EvalLoadBundleResponse;
    if (!res?.ok) {
      if (res?.code === "INVALID_PIN") {
        writeStoredPin(tok, "");
        if (!silentInvalidPin) {
          setPinError(res.message || "PIN 번호 4자리가 일치하지 않습니다.");
        }
        return false;
      }
      const msg = res?.message || "평가 서류를 불러오지 못했습니다.";
      setPinError(msg);
      showError(msg);
      return false;
    }

    if (res.pin?.pin_required && pinValue) {
      writeStoredPin(tok, pinValue);
    }
    applyLoadedBundle(res, pinValue);
    return true;
  }

  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!configured) {
        setMetaError("Supabase 연결 설정을 확인해 주세요.");
        setLoadingMeta(false);
        return;
      }

setLoadingMeta(true);
      setMetaError("");
      setUnlocked(false);
      setNotice(null);
      setSelectedCard(null);
      setPortalToken("");

      if (!urlToken) {
        const { data, error } = await supabase.rpc("eval_partner_list_companies");
        if (cancelled) return;

        if (error) {
          setMetaError(
            `업체 목록 조회 오류: ${error.message} (업체 선택·PIN 검증 SQL 실행 여부를 확인해 주세요)`
          );
          setLoadingMeta(false);
          return;
        }

        const listRes = data as EvalListCompaniesResponse;
        const rows =
          listRes?.ok && listRes.items && listRes.items.length > 0
            ? listRes.items
            : DEFAULT_PARTNER_CARDS;
        setCompanyCards(rows);
        setPortalCampaignTitle(listRes?.latest_campaign_title || "");
        setPortalCampaignClosed(Boolean(listRes?.latest_campaign_closed));
        setMetaInfo(null);
        setLoadingMeta(false);
        return;
      }

      const { data, error } = await supabase.rpc("eval_partner_get_meta", {
        p_token: urlToken,
      });

      if (cancelled) return;

      if (error) {
        setMetaError(
          `접속 확인 오류: ${error.message} (3단계 SQL 실행 여부를 확인해 주세요)`
        );
        setLoadingMeta(false);
        return;
      }

      const res = data as EvalMetaResponse;
      if (!res?.ok || !res.partner || !res.plant) {
        setMetaError(res?.message || "유효하지 않은 전용 링크입니다.");
        setLoadingMeta(false);
        return;
      }

      const pinRequired = Boolean(res.pin_required);
      setMetaInfo({
        partner: res.partner,
        plant: res.plant,
        pinRequired,
      });
      setCampaigns(res.campaigns || []);

      if (!pinRequired) {
        await requestBundle(urlToken, "", queryCampaignId || null, true);
      } else {
        const cachedPin = readStoredPin(urlToken);
        if (cachedPin) {
          await requestBundle(urlToken, cachedPin, queryCampaignId || null, true);
        }
      }

      if (!cancelled) {
        setLoadingMeta(false);
      }
    }

    init();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlToken, queryCampaignId]);

  useEffect(() => {
    if (!isDirty || isClosed || typeof window === "undefined") return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, isClosed]);

function openCompanyLoginModal(card: EvalCompanyCardItem) {
    if (!card.is_active) {
      alert("현재 비활성화된 업체입니다. 관리자에게 문의해 주세요.");
      return;
    }
    if (card.placeholder) {
      alert(
        "아직 평가 회차 및 업체 PIN이 생성되지 않았습니다. 관리자에게 회차 생성을 요청해 주세요."
      );
      return;
    }
setSelectedCard(card);
    setPortalMode("eval");
    setPinInput("");
    setPinError("");
  }

  function closeCompanyLoginModal() {
    if (unlocking) return;
    setSelectedCard(null);
    setPinInput("");
    setPinError("");
  }

  async function handlePortalPinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (unlocking || !selectedCard) return;

    const cleanPin = pinInput.trim();
    if (selectedCard.pin_required && !/^\d{4}$/.test(cleanPin)) {
      setPinError("숫자 4자리 PIN 번호를 입력해 주세요.");
      return;
    }

    setUnlocking(true);
    setPinError("");

    const { data, error } = await supabase.rpc("eval_partner_verify_pin", {
      p_partner: selectedCard.partner,
      p_plant: selectedCard.plant,
      p_pin: selectedCard.pin_required ? cleanPin : "",
    });

    if (error) {
      setUnlocking(false);
      setPinError(`PIN 확인 오류: ${error.message}`);
      return;
    }

    const res = data as EvalVerifyPinResponse;
    if (!res?.ok || !res.access_token) {
      setUnlocking(false);
      setPinError(res?.message || "전용 PIN 번호 4자리가 일치하지 않습니다.");
      return;
    }

    const issuedToken = res.access_token;
    const pinToUse = selectedCard.pin_required ? cleanPin : "";
    setPortalToken(issuedToken);
    setMetaInfo({
      partner: res.partner || selectedCard.partner,
      plant: res.plant || selectedCard.plant,
      pinRequired: Boolean(res.pin_required),
    });

    const ok = await requestBundle(
      issuedToken,
      pinToUse,
      queryCampaignId || null,
      false
    );
    setUnlocking(false);

    if (ok) {
      setSelectedCard(null);
      setPinInput("");
      setPinError("");
    }
  }

  async function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (unlocking || !token) return;
    const cleanPin = pinInput.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setPinError("숫자 4자리 PIN 번호를 입력해 주세요.");
      return;
    }

    setUnlocking(true);
    setPinError("");
    await requestBundle(token, cleanPin, queryCampaignId || null, false);
    setUnlocking(false);
  }

  function handleLockOut() {
    if (
      isDirty &&
      !isClosed &&
      !window.confirm(
        "저장되지 않은 변경사항이 있습니다. 이전 화면(잠금)으로 돌아가시겠습니까?"
      )
    ) {
      return;
    }
    if (token) {
      writeStoredPin(token, "");
    }
setUnlocked(false);
    setHubSelected(false);
    setActivePin("");
    setPinInput("");
    setPinError("");
    setIsDirty(false);
    setNotice(null);
    if (!urlToken) {
      setPortalToken("");
      setMetaInfo(null);
      setSelectedCard(null);
    }
  }

  async function handleChangeCampaign(nextCampaignId: string) {
    if (!nextCampaignId || nextCampaignId === campaign?.id) return;
    if (
      isDirty &&
      !isClosed &&
      !window.confirm(
        "저장되지 않은 변경사항이 사라집니다. 다른 평가 회차로 이동하시겠습니까?"
      )
    ) {
      return;
    }
    setLoadingCampaign(true);
    setNotice(null);
    await requestBundle(token, activePin, nextCampaignId, false);
    setLoadingCampaign(false);
  }

function markItemDirty(code: string) {
    setDirtyItems((prev) => (prev[code] ? prev : { ...prev, [code]: true }));
    setIsDirty(true);
  }

  function updateDocSubmitMode(code: string, nextMode: EvalDocSubmitMode) {
    if (isClosed) return;
    dirtyModeCodesRef.current.add(code);
    dirtyPayloadKeysRef.current.add("docSubmitModes");
    setDocPayloads((prev) => ({
      ...prev,
      docSubmitModes: {
        ...(prev.docSubmitModes || {}),
        [code]: nextMode,
      },
    }));
    if (
      nextMode === "attachment" &&
      (docPayloads.itemAttachments?.[code]?.length || 0) > 0
    ) {
      const defItem = EVAL_ITEMS.find((it) => it.code === code);
      const curSt =
        checkStatuses[code]?.status || defItem?.defaultStatus || "미작성";
      if (curSt === "미작성") {
        updateCheckStatus(code, "보유");
      }
    }
    markItemDirty(code);
  }

  function updateCheckStatus(code: string, nextStatus: EvalCheckStatus) {
    if (isClosed) return;
    dirtyCheckCodesRef.current.add(code);
    setCheckStatuses((prev) => ({
      ...prev,
      [code]: {
        status: nextStatus,
        memo: prev[code]?.memo || "",
        updated_at: new Date().toISOString(),
      },
    }));
    markItemDirty(code);
  }

  function updateCheckMemo(code: string, nextMemo: string) {
    if (isClosed) return;
    dirtyCheckCodesRef.current.add(code);
    setCheckStatuses((prev) => {
      const defItem = EVAL_ITEMS.find((it) => it.code === code);
      const currentStatus =
        prev[code]?.status || defItem?.defaultStatus || "미작성";
      return {
        ...prev,
        [code]: {
          status: currentStatus,
          memo: nextMemo,
          updated_at: new Date().toISOString(),
        },
      };
    });
    markItemDirty(code);
  }

function updateDocPayload<K extends keyof EvalDocPayloads>(
    key: K,
    nextValue: EvalDocPayloads[K]
  ) {
    if (isClosed) return;

    const changedCodes: string[] = [];
    if (key === "itemAttachments") {
      const prevMap = docPayloads.itemAttachments || {};
      const nextMap =
        (nextValue as EvalDocPayloads["itemAttachments"]) || {};
      const allCodes = new Set([
        ...Object.keys(prevMap),
        ...Object.keys(nextMap),
      ]);
      allCodes.forEach((code) => {
        if (prevMap[code] !== nextMap[code]) {
          dirtyAttachmentCodesRef.current.add(code);
          changedCodes.push(code);
        }
      });
    } else {
      const codeKey = String(key);
      dirtyPayloadKeysRef.current.add(codeKey);
      changedCodes.push(codeKey);
    }

    setDocPayloads((prev) => ({
      ...prev,
      [key]: nextValue,
    }));

if (changedCodes.length > 0) {
      setDirtyItems((prev) => {
        const next = { ...prev };
        changedCodes.forEach((c) => {
          next[c] = true;
        });
        return next;
      });
    }
    setIsDirty(true);
  }

  function handleCarryOverPrevHalf() {
    if (!prevDoc || !campaign || !pinProfile || isClosed) return;
const confirmed = window.confirm(
      `[${prevDoc.title}]에 작성했던 재사용 서류(안전보건경영방침, 교육 계획, 관리 선임, 조직도, 비상연락망, 보호구 지급대장 명단 틀)를 불러오시겠습니까?\n\n※ 현재 화면의 작성 중 내용은 교체되며, 확인 후 [임시저장]을 눌러야 DB에 반영됩니다.`
    );
    if (!confirmed) return;

    const carried = carryOverPrevHalfData(
      prevDoc.doc_payloads || {},
      prevDoc.check_statuses || {},
      campaign.eval_year,
      pinProfile.partner,
      pinProfile.ceo_name || ""
    );

const nextSlotKey = makeSharedFileKey(pinProfile.partner, pinProfile.plant);
    const totalRiskCount =
      linkedRiskFiles.length +
      getMergedRiskFiles(campaign.shared_files, nextSlotKey).length;
    const nextChecks = { ...carried.checkStatuses };
    if (totalRiskCount > 0) {
      nextChecks["8.1"] = {
        status: "보유",
        memo: `위험성평가 자료 자동 연동 (${totalRiskCount}건)`,
        updated_at: new Date().toISOString(),
      };
    }

forceFullSaveRef.current = true;
    dirtyPayloadKeysRef.current.clear();
    dirtyAttachmentCodesRef.current.clear();
    setDocPayloads(carried.docPayloads);
    setCheckStatuses(nextChecks);
    setIsDirty(true);
    showSuccess(
      `[${prevDoc.title}] 내용을 불러왔습니다. 변경 사항을 확인한 뒤 [임시저장]을 눌러 주세요.`
    );
  }

async function handleSave(submitFinal: boolean) {
    if (!campaign || !token || isClosed || saving || savingItemCode) return;

    const progress = calculateEvalProgress(checkStatuses);
    if (submitFinal) {
      const incompleteCount = progress.totalCount - progress.completedCount;
      const msg =
        incompleteCount > 0
          ? `아직 완료(보유/해당없음)되지 않은 항목이 ${incompleteCount}건 있습니다.\n그래도 현재 상태로 최종 제출하시겠습니까?\n(마감 전까지는 수정 후 다시 제출할 수 있습니다.)`
          : `전체 ${EVAL_ITEMS.length}개 항목 확인이 완료되었습니다.\n[${campaign.title}] 서류를 최종 제출하시겠습니까?`;
      if (!window.confirm(msg)) return;
    }

    const usePatchMode = Boolean(docMeta) && !forceFullSaveRef.current;
    const rawPayloads = docPayloads as unknown as Record<string, unknown>;
    let payloadToSend: Partial<EvalDocPayloads> = docPayloads;

    if (usePatchMode) {
      const patchObj: Record<string, unknown> = {};
      dirtyPayloadKeysRef.current.forEach((k) => {
        patchObj[k] = rawPayloads[k];
      });
      if (dirtyAttachmentCodesRef.current.size > 0) {
        const attPatch: Record<string, unknown> = {};
        const currentAttMap = docPayloads.itemAttachments || {};
        dirtyAttachmentCodesRef.current.forEach((code) => {
          attPatch[code] = currentAttMap[code] || [];
        });
        patchObj.itemAttachments = attPatch;
      }
      payloadToSend = patchObj as Partial<EvalDocPayloads>;
    }

    setSaving(true);
    setNotice(null);

    const { data, error } = await supabase.rpc("eval_partner_save_doc", {
      p_token: token,
      p_pin: activePin,
      p_campaign_id: campaign.id,
      p_check_statuses: checkStatuses,
      p_doc_payloads: payloadToSend,
      p_progress_pct: progress.pct,
      p_submit: submitFinal,
      p_patch_mode: usePatchMode,
    });

    setSaving(false);

    if (error) {
      showError(`저장 오류: ${error.message}`);
      return;
    }

    const res = data as EvalSaveDocResponse;
    if (!res?.ok || !res.doc) {
      if (res?.code === "CLOSED") {
        setCampaign((prev) => (prev ? { ...prev, is_closed: true } : prev));
      } else if (res?.code === "INVALID_PIN") {
        writeStoredPin(token, "");
        setUnlocked(false);
        setPinError(res.message || "PIN 인증을 다시 진행해 주세요.");
      }
      showError(res?.message || "저장에 실패했습니다.");
      return;
    }

savedCheckStatusesRef.current = checkStatuses;
    savedSubmitModesRef.current = docPayloads.docSubmitModes || {};
    dirtyCheckCodesRef.current.clear();
    dirtyModeCodesRef.current.clear();
    dirtyPayloadKeysRef.current.clear();
    dirtyAttachmentCodesRef.current.clear();
    forceFullSaveRef.current = false;
    setDirtyItems({});
    setDocMeta(res.doc);
    setIsDirty(false);
    if (submitFinal) {
      setIsEditingSubmitted(false);
    }
    showSuccess(
      submitFinal
        ? `최종 제출이 완료되었습니다. (진행률 ${progress.pct}%)`
        : `임시저장이 완료되었습니다. (진행률 ${progress.pct}%)`
    );
  }

function handleOpenPrintPreview() {
    savedScrollYRef.current =
      typeof window !== "undefined" ? window.scrollY : 0;
    setPreviewOnlyItem(null);
    if (
      !printIncludeCover &&
      !printIncludeChecklist &&
      !printIncludeDocs &&
      !printIncludeActivityLog
    ) {
      setPrintIncludeCover(true);
      setPrintIncludeChecklist(true);
      setPrintIncludeDocs(true);
      setPrintIncludeActivityLog(true);
    }
    setShowPrintPreview(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleOpenSinglePreview(code: string, label: string) {
    savedScrollYRef.current =
      typeof window !== "undefined" ? window.scrollY : 0;
    setPreviewOnlyItem({ code, label });
    setShowPrintPreview(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0 });
    }
  }

  function handleClosePrintPreview() {
    const restoreY = savedScrollYRef.current;
    setShowPrintPreview(false);
    setPreviewOnlyItem(null);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: restoreY });
      });
    }
  }

async function handleSaveItem(code: string, label: string) {
    if (!campaign || !token || isClosed || saving || savingItemCode) return;

    setSavingItemCode(code);
    try {
      const checksForDb: Record<string, EvalCheckEntry> = {
        ...savedCheckStatusesRef.current,
        ...(checkStatuses[code] ? { [code]: checkStatuses[code] } : {}),
      };
      const savedProgress = calculateEvalProgress(checksForDb);

const rawPayloads = docPayloads as unknown as Record<string, unknown>;
      const itemPatch: Record<string, unknown> = {};
      if (Object.prototype.hasOwnProperty.call(rawPayloads, code)) {
        itemPatch[code] = rawPayloads[code];
      }
      if (dirtyAttachmentCodesRef.current.has(code) || !docMeta) {
        const currentAtt = docPayloads.itemAttachments?.[code];
        if (currentAtt !== undefined) {
          itemPatch.itemAttachments = { [code]: currentAtt };
        }
      }
      if (
        dirtyModeCodesRef.current.has(code) ||
        docPayloads.docSubmitModes?.[code] !== undefined
      ) {
        const modesForDb: Record<string, EvalDocSubmitMode> = {
          ...savedSubmitModesRef.current,
        };
        const curMode = docPayloads.docSubmitModes?.[code];
        if (curMode) {
          modesForDb[code] = curMode;
        } else {
          delete modesForDb[code];
        }
        itemPatch.docSubmitModes = modesForDb;
      }

      const { data, error } = await supabase.rpc("eval_partner_save_doc", {
        p_token: token,
        p_pin: activePin,
        p_campaign_id: campaign.id,
        p_check_statuses: checksForDb,
        p_doc_payloads: itemPatch,
        p_progress_pct: savedProgress.pct,
        p_submit: false,
        p_patch_mode: true,
      });

      if (error) {
        setSaveToast({
          type: "error",
          text: `저장 오류: ${error.message}`,
        });
        return;
      }

      const res = data as EvalSaveDocResponse;
      if (!res?.ok || !res.doc) {
        if (res?.code === "CLOSED") {
          setCampaign((prev) => (prev ? { ...prev, is_closed: true } : prev));
        } else if (res?.code === "INVALID_PIN") {
          writeStoredPin(token, "");
          setUnlocked(false);
          setPinError(res.message || "PIN 인증을 다시 진행해 주세요.");
        }
        setSaveToast({
          type: "error",
          text: res?.message || "항목 저장에 실패했습니다.",
        });
        return;
      }

savedCheckStatusesRef.current = checksForDb;
      if (itemPatch.docSubmitModes) {
        savedSubmitModesRef.current =
          itemPatch.docSubmitModes as Record<string, EvalDocSubmitMode>;
      }
      dirtyCheckCodesRef.current.delete(code);
      dirtyModeCodesRef.current.delete(code);
      if (dirtyModeCodesRef.current.size === 0) {
        dirtyPayloadKeysRef.current.delete("docSubmitModes");
      }
      dirtyPayloadKeysRef.current.delete(code);
      dirtyAttachmentCodesRef.current.delete(code);
      setDirtyItems((prev) => {
        const next = { ...prev };
        delete next[code];
        return next;
      });
      setDocMeta(res.doc);

      const stillDirty =
        forceFullSaveRef.current ||
        dirtyCheckCodesRef.current.size > 0 ||
        dirtyModeCodesRef.current.size > 0 ||
        dirtyPayloadKeysRef.current.size > 0 ||
        dirtyAttachmentCodesRef.current.size > 0;
      setIsDirty(stillDirty);

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      setItemSavedTimes((prev) => ({ ...prev, [code]: hhmm }));
      setSaveToast({
        type: "success",
        text: `[${label}] 항목만 저장되었습니다.`,
      });
    } finally {
      setSavingItemCode(null);
    }
  }

async function handleSyncSiteInspectionSheets(
    nextSheets: SiteInspectionMonthlySheet72[]
  ): Promise<boolean> {
    const prev72 = docPayloads["7.2"] || createDefaultSiteInspectionDoc();
    const next72 = {
      ...prev72,
      monthlySheets: nextSheets,
    };

    setDocPayloads((prev) => ({
      ...prev,
      "7.2": next72,
    }));

    if (!campaign || !token) return false;

    const prevEntry = checkStatuses["7.2"];
    const nextChecks: Record<string, EvalCheckEntry> = {
      ...savedCheckStatusesRef.current,
      ...checkStatuses,
    };
    if (
      nextSheets.length > 0 &&
      (!prevEntry || prevEntry.status === "미작성")
    ) {
      nextChecks["7.2"] = {
        status: "보유",
        memo: prevEntry?.memo || "",
        updated_at: new Date().toISOString(),
      };
      setCheckStatuses(nextChecks);
    }

    const nextProgress = calculateEvalProgress(nextChecks);

    if (docMeta) {
      const { data, error } = await supabase.rpc("eval_partner_save_doc", {
        p_token: token,
        p_pin: activePin,
        p_campaign_id: campaign.id,
        p_check_statuses: nextChecks,
        p_doc_payloads: { "7.2": next72 },
        p_progress_pct: nextProgress.pct,
        p_submit: false,
        p_patch_mode: true,
      });

      if (error) {
        setSaveToast({
          type: "error",
          text: `순회점검 서버 동기화 실패: ${error.message}`,
        });
        return false;
      }
      const res = data as EvalSaveDocResponse;
      if (!res?.ok || !res.doc) {
        setSaveToast({
          type: "error",
          text: res?.message || "순회점검 서버 저장에 실패했습니다.",
        });
        return false;
      }
      savedCheckStatusesRef.current = nextChecks;
      setDocMeta(res.doc);
      return true;
    }

    const fullPayloads: EvalDocPayloads = {
      ...docPayloads,
      "7.2": next72,
    };
    const { data, error } = await supabase.rpc("eval_partner_save_doc", {
      p_token: token,
      p_pin: activePin,
      p_campaign_id: campaign.id,
      p_check_statuses: nextChecks,
      p_doc_payloads: fullPayloads,
      p_progress_pct: nextProgress.pct,
      p_submit: false,
      p_patch_mode: false,
    });

    if (error) {
      setSaveToast({
        type: "error",
        text: `순회점검 서버 저장 실패: ${error.message}`,
      });
      return false;
    }
    const res = data as EvalSaveDocResponse;
    if (!res?.ok || !res.doc) {
      setSaveToast({
        type: "error",
        text: res?.message || "순회점검 서버 저장에 실패했습니다.",
      });
      return false;
    }
    savedCheckStatusesRef.current = nextChecks;
    setDocMeta(res.doc);
    return true;
  }

  function handleExecutePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  // ---- 화면 분기: 초기 로딩 / 오류 / PIN 입력 ----

  if (loadingMeta) {
    return (
      <main className="shell" style={{ maxWidth: 520, paddingTop: 60 }}>
        <div className="card" style={{ textAlign: "center", padding: 30 }}>
          <b>전용 링크 정보를 확인하는 중...</b>
        </div>
      </main>
    );
  }

if (metaError || (urlToken && !metaInfo)) {
    return (
      <main className="shell" style={{ maxWidth: 500, paddingTop: 60 }}>
        <div className="card" style={{ padding: 24 }}>
          <div className="brand">DOSCO PARTNER EVAL</div>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>접속할 수 없습니다</h1>
          <p style={{ color: "#dc2626", fontSize: 14, lineHeight: 1.6 }}>
            {metaError || "유효한 전용 링크 정보를 확인할 수 없습니다."}
          </p>
          <Link
            href="/"
            className="btn secondary"
            style={{
              display: "block",
              marginTop: 14,
              textAlign: "center",
              textDecoration: "none",
            }}
          >
            메인 화면으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  if (!unlocked) {
    if (!urlToken) {
      return (
        <div style={{ background: "#f1f5f9", minHeight: "100vh", paddingBottom: 48 }}>
          <style>{`
            .partner-pick-card {
              background: #ffffff;
              border: 1.5px solid #e2e8f0;
              border-radius: 14px;
              padding: 22px;
              display: flex;
              flex-direction: column;
              cursor: pointer;
              transition: border-color 0.15s ease, background 0.15s ease, transform 0.12s ease;
              box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
            }
            .partner-pick-card:hover {
              border-color: #6d28d9;
              background: #faf8ff;
              transform: translateY(-2px);
            }
          `}</style>

          <header className="topbar">
            <div className="brand">
              DOSCO SAFETY SYSTEM
              <small>협력업체 대표자 전용</small>
            </div>
            <nav className="nav">
              <Link
                href="/"
                style={{
                  fontSize: 12.5,
                  padding: "6px 12px",
                  borderRadius: 8,
                  background: "rgba(255, 255, 255, 0.12)",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  color: "#f8fafc",
                  textDecoration: "none",
                  fontWeight: 600,
                }}
              >
                ← 메인 화면
              </Link>
            </nav>
          </header>

          <main className="shell" style={{ maxWidth: 1080, paddingTop: 28 }}>
            <div className="pagehead">
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <h1 style={{ margin: 0 }}>협력업체 대표자 전용</h1>
                  {portalCampaignTitle && (
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        padding: "3px 10px",
                        borderRadius: 999,
                        background: portalCampaignClosed ? "#fee2e2" : "#ede9fe",
                        color: portalCampaignClosed ? "#dc2626" : "#5b21b6",
                      }}
                    >
                      {portalCampaignClosed ? "마감됨 · " : ""}
                      {portalCampaignTitle}
                    </span>
                  )}
                </div>
                <div className="muted" style={{ marginTop: 6 }}>
                  소속 협력사를 선택한 뒤, 관리자에게 받은 전용 PIN 번호를 입력해 주세요.
                </div>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(225px, 1fr))",
                gap: 16,
                marginTop: 18,
              }}
            >
              {companyCards.map((card) => {
                const subLabel =
                  card.plant === "전체"
                    ? "협력업체 안전보건 반기평가 서류 점검 및 작성"
                    : `${getPlantDisplay(card.plant)} · 반기평가 서류 점검 및 작성`;
                const disabledCard = !card.is_active || Boolean(card.placeholder);

                return (
                  <div
                    key={`${card.partner}__${card.plant}`}
                    className="partner-pick-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => openCompanyLoginModal(card)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openCompanyLoginModal(card);
                      }
                    }}
                    style={{
                      opacity: disabledCard ? 0.65 : 1,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 12,
                      }}
                    >
                      <svg
                        width="26"
                        height="26"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#0f172a"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="4" y="2" width="16" height="20" rx="2" />
                        <path d="M9 22v-4h6v4" />
                        <path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
                      </svg>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: "3px 8px",
                          borderRadius: 999,
                          background: disabledCard ? "#f1f5f9" : "#f5f3ff",
                          color: disabledCard ? "#64748b" : "#5b21b6",
                        }}
                      >
                        {!card.is_active
                          ? "비활성"
                          : card.placeholder
                          ? "준비중"
                          : card.pin_required
                          ? "🔒 PIN 인증"
                          : "바로 입장"}
                      </span>
                    </div>

                    <h2 style={{ margin: "0 0 6px 0", fontSize: 19, color: "#0f172a" }}>
                      {card.partner}
                    </h2>
                    <p
                      className="muted"
                      style={{
                        margin: "0 0 20px 0",
                        fontSize: 13.5,
                        lineHeight: 1.5,
                      }}
                    >
                      {subLabel}
                    </p>

                    <button
                      type="button"
                      className="btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCompanyLoginModal(card);
                      }}
                      style={{
                        width: "100%",
                        padding: "11px 14px",
                        fontSize: 14,
                        fontWeight: 800,
                        marginTop: "auto",
                        background: disabledCard ? "#94a3b8" : "#1e3a5f",
                        borderColor: disabledCard ? "#94a3b8" : "#1e3a5f",
                      }}
                    >
                      {card.partner} 입장
                    </button>
                  </div>
                );
              })}
            </div>
          </main>

          {/* 업체 클릭 시 PIN 로그인 모달 */}
          {selectedCard && (
            <div
              onClick={closeCompanyLoginModal}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.6)",
                zIndex: 1300,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
              }}
            >
              <form
                onSubmit={handlePortalPinSubmit}
                onClick={(e) => e.stopPropagation()}
                className="card"
                style={{ maxWidth: 420, width: "100%", padding: 24, borderRadius: 14 }}
              >
                <div className="brand">DOSCO PARTNER EVAL</div>
                <h2 style={{ margin: "4px 0 8px 0", fontSize: 20 }}>
                  🔒 {selectedCard.partner} 대표자 전용
                </h2>
                <div
                  style={{
                    background: "#f5f3ff",
                    border: "1px solid #ddd6fe",
                    borderRadius: 10,
                    padding: "9px 12px",
                    marginBottom: 14,
                    fontSize: 13,
                  }}
                >
                  <div>
                    <span className="muted">선택 업체: </span>
                    <b>{selectedCard.partner}</b>
                  </div>
                  {selectedCard.plant !== "전체" && (
                    <div style={{ marginTop: 2 }}>
                      <span className="muted">구분: </span>
                      <b>{getPlantDisplay(selectedCard.plant)}</b>
                    </div>
                  )}
                </div>

{selectedCard.pin_required ? (
                  <>
                    <p
                      style={{
                        fontSize: 13.5,
                        color: "#334155",
                        marginBottom: 12,
                        fontWeight: 600,
                      }}
                    >
                      관리자에게 받은 전용 PIN 번호를 입력하세요.
                    </p>
                    <div className="field">
                      <label>전용 PIN 번호 (숫자 4자리)</label>
                      <input
                        className="input"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="0000"
                        autoFocus
                        value={pinInput}
                        onChange={(e) =>
                          setPinInput(
                            e.target.value.replace(/\D/g, "").slice(0, 4)
                          )
                        }
                        style={{
                          fontSize: 20,
                          letterSpacing: "8px",
                          textAlign: "center",
                          fontWeight: 800,
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <p className="muted" style={{ fontSize: 13.5, marginBottom: 14 }}>
                    이 업체는 PIN 미사용으로 설정되어 있습니다. 아래 버튼을 누르면 서류 화면이 열립니다.
                  </p>
                )}

                {pinError && (
                  <p
                    style={{
                      color: "#dc2626",
                      fontSize: 13,
                      fontWeight: 700,
                      marginTop: 8,
                    }}
                  >
                    ⚠️ {pinError}
                  </p>
                )}

                <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={unlocking}
                    onClick={closeCompanyLoginModal}
                    style={{ flex: 1, padding: "11px 12px" }}
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    className="btn"
                    disabled={unlocking}
                    style={{
                      flex: 2,
                      padding: "11px 14px",
                      fontWeight: 800,
                      background: "#6d28d9",
                      borderColor: "#6d28d9",
                    }}
                  >
                    {unlocking
                      ? "확인 중..."
                      : selectedCard.pin_required
                      ? "확인하고 입장하기"
                      : "서류 화면 입장"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      );
    }

    return (
      <main className="shell" style={{ maxWidth: 440, paddingTop: 60 }}>
        <form className="card" onSubmit={handlePinSubmit} style={{ padding: 24 }}>
          <div className="brand">DOSCO PARTNER EVAL</div>
          <h1 style={{ fontSize: 20, marginBottom: 6 }}>
            🔒 협력업체 반기평가 접속
          </h1>
          <div
            style={{
              background: "#f5f3ff",
              border: "1px solid #ddd6fe",
              borderRadius: 10,
              padding: "10px 12px",
              marginBottom: 14,
              fontSize: 13.5,
            }}
          >
            <div>
              <span className="muted">대상 업체: </span>
              <b>{metaInfo?.partner || ""}</b>
            </div>
            <div style={{ marginTop: 3 }}>
              <span className="muted">제출 구분: </span>
              <b>{getPlantDisplay(metaInfo?.plant || "전체")}</b>
            </div>
          </div>

          <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
            관리자에게 받은 전용 PIN 번호를 입력하세요.
          </p>

          <div className="field">
            <label>4자리 PIN 번호</label>
            <input
              className="input"
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="숫자 4자리 입력"
              autoFocus
              value={pinInput}
              onChange={(e) =>
                setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              style={{
                fontSize: 18,
                letterSpacing: "6px",
                textAlign: "center",
                fontWeight: 800,
              }}
            />
          </div>

          <button
            type="submit"
            className="btn"
            disabled={unlocking}
            style={{
              width: "100%",
              marginTop: 8,
              background: "#6d28d9",
              borderColor: "#6d28d9",
              fontWeight: 800,
              padding: "11px 16px",
            }}
          >
            {unlocking ? "확인 중..." : "인증하고 서류 작성하기"}
          </button>

          {pinError && (
            <p
              style={{
                color: "#dc2626",
                fontSize: 13,
                fontWeight: 700,
                marginTop: 10,
              }}
            >
              ⚠️ {pinError}
            </p>
          )}
        </form>
      </main>
    );
  }

  // ---- 인증 완료 후 메인 화면 ----

  const progress = calculateEvalProgress(checkStatuses);
  const filteredItems: EvalItemDef[] = EVAL_ITEMS.filter((item) => {
    if (sectionFilter === "all") return true;
    if (sectionFilter === "pending") {
      const st = checkStatuses[item.code]?.status || item.defaultStatus;
      return st === "미작성" || st === "미보유";
    }
    return item.section === sectionFilter;
  });

  const sectionsToShow = EVAL_SECTIONS.filter((sec) =>
    filteredItems.some((item) => item.section === sec.key)
  );

return (
    <div
      className={`print-reset${showPrintPreview ? " is-print-preview" : ""}`}
      style={{
        background: "#f1f5f9",
        minHeight: "100vh",
        paddingBottom: showPrintPreview ? 0 : 92,
      }}
    >
      <style>{`
        .eval-print-only {
          display: none;
        }
        .is-print-preview .editor-screen {
          display: none !important;
        }
        .eval-cover-sheet {
          min-height: 252mm;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .eval-print-only {
            display: block !important;
          }
          .eval-print-preview-stage {
            background: #ffffff !important;
            padding: 0 !important;
            min-height: auto !important;
          }
          .print-reset {
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            max-width: none !important;
            min-height: auto !important;
          }
          .print-sheet {
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: none !important;
            min-height: auto !important;
          }
          .eval-cover-sheet {
            min-height: 245mm !important;
          }
          .page-break-before {
            page-break-before: always !important;
            break-before: page !important;
          }
          .avoid-break {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          thead {
            display: table-header-group;
          }
          tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }
        }
      `}</style>

      {/* A4 인쇄 미리보기 전용 상단 제어 바 */}
      {showPrintPreview && campaign && (
        <div
          className="no-print"
          style={{
            position: "sticky",
            top: 0,
            zIndex: 1200,
            background: "#0f172a",
            color: "#f8fafc",
            padding: "12px 18px",
            borderBottom: "1px solid #334155",
          }}
        >
          <div
            style={{
              maxWidth: 1060,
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
<div>
                <b style={{ fontSize: 15.5 }}>
                  {previewOnlyItem
                    ? `👁️ [${previewOnlyItem.label}] 미리보기`
                    : "🖨️ A4 일괄 인쇄 / PDF 미리보기"}
                </b>
                <span
                  style={{ fontSize: 12, color: "#cbd5e1", marginLeft: 10 }}
                >
                  {previewOnlyItem
                    ? "현재 입력한 내용 기준의 A4 출력 미리보기입니다. (배경 그래픽 켬 권장)"
                    : "인쇄 창에서 'PDF로 저장', 용지 A4 세로, 배경 그래픽 켬 권장"}
                </span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={handleClosePrintPreview}
                  style={{
                    background: "#1e293b",
                    color: "#f8fafc",
                    borderColor: "#475569",
                    fontSize: 12.5,
                    fontWeight: 700,
                    padding: "7px 14px",
                  }}
                >
                  ← 작성 화면으로 돌아가기
                </button>
                <button
                  type="button"
                  className="btn"
disabled={
                    previewOnlyItem
                      ? previewOnlyItem.code === "6.1" &&
                        (docPayloads["6.1"]?.entries || []).length === 0 &&
                        (docPayloads["6.1"]?.tbmRefs || []).length === 0 &&
                        (docPayloads.itemAttachments?.["6.1"] || []).length ===
                          0
                      : !printIncludeCover &&
                        !printIncludeChecklist &&
                        !printIncludeDocs &&
                        !printIncludeActivityLog
                  }
                  onClick={handleExecutePrint}
                  style={{
                    background: "#0284c7",
                    borderColor: "#0284c7",
                    fontSize: 13,
                    fontWeight: 800,
                    padding: "7px 16px",
                  }}
                >
                  {previewOnlyItem
                    ? "🖨️ 이 항목만 인쇄 / PDF 저장"
                    : "🖨️ 지금 인쇄 / PDF로 저장"}
                </button>
              </div>
            </div>

            {!previewOnlyItem ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  flexWrap: "wrap",
                  fontSize: 12.5,
                  color: "#e2e8f0",
                }}
              >
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={printIncludeCover}
                    onChange={(e) => setPrintIncludeCover(e.target.checked)}
                  />
                  표지
                </label>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={printIncludeChecklist}
                    onChange={(e) => setPrintIncludeChecklist(e.target.checked)}
                  />
                  제출 서류 목록 (1장)
                </label>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={printIncludeDocs}
                    onChange={(e) => setPrintIncludeDocs(e.target.checked)}
                  />
                  작성 서류 묶음 (9종)
                </label>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    cursor: "pointer",
                  }}
                >
<input
                    type="checkbox"
                    checked={printIncludeActivityLog}
                    onChange={(e) => setPrintIncludeActivityLog(e.target.checked)}
                  />
                  나-2 캠페인·결의대회·TBM
                </label>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  다-6 추가 빈 줄:
                  <select
                    disabled={!printIncludeDocs}
                    value={printPpeExtraBlankRows}
                    onChange={(e) =>
                      setPrintPpeExtraBlankRows(Number(e.target.value) || 0)
                    }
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
              </div>
            ) : previewOnlyItem.code === "15.1" ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 12.5,
                  color: "#e2e8f0",
                }}
              >
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  다-6 추가 빈 줄:
                  <select
                    value={printPpeExtraBlankRows}
                    onChange={(e) =>
                      setPrintPpeExtraBlankRows(Number(e.target.value) || 0)
                    }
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
              </div>
            ) : null}
          </div>
        </div>
      )}

{/* 입장 후 메뉴 선택 허브 (큰 카드 2개) */}
      {!hubSelected && !showPrintPreview && (
        <div style={{ background: "#f1f5f9", minHeight: "100vh", paddingBottom: 48 }}>
          <header className="topbar">
            <div className="brand">
              DOSCO SAFETY SYSTEM
              <small>{pinProfile?.partner || metaInfo?.partner || ""} 대표자 전용</small>
            </div>
            <nav className="nav">
              <button
                type="button"
                onClick={handleLockOut}
                style={{
                  fontSize: 12.5,
                  padding: "6px 12px",
                  borderRadius: 8,
                  background: "rgba(255, 255, 255, 0.12)",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  color: "#f8fafc",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                ← 업체 다시 선택
              </button>
            </nav>
          </header>

          <main className="shell" style={{ maxWidth: 880, paddingTop: 34 }}>
            <div className="pagehead">
              <div>
                <h1 style={{ margin: 0 }}>
                  {pinProfile?.partner || metaInfo?.partner || ""} 업무 선택
                </h1>
                <div className="muted" style={{ marginTop: 6 }}>
                  원하시는 메뉴를 선택해 주세요.
                </div>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
                gap: 20,
                marginTop: 22,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setPortalMode("eval");
                  setHubSelected(true);
                }}
                style={{
                  background: "#ffffff",
                  border: "2px solid #cbd5e1",
                  borderRadius: 16,
                  padding: "28px 24px",
                  textAlign: "left",
                  cursor: "pointer",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.06)",
                }}
              >
                <div style={{ fontSize: 28, marginBottom: 10 }}>📋</div>
                <div style={{ fontSize: 21, fontWeight: 900, color: "#0f172a" }}>
                  평가 서류 준비
                </div>
                <div className="muted" style={{ fontSize: 13.5, marginTop: 8, lineHeight: 1.55 }}>
                  반기평가 체크리스트 점검, 서류 작성, 직전 반기 불러오기 및 A4 일괄 인쇄
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPortalMode("inspection");
                  setHubSelected(true);
                }}
                style={{
                  background: "#ffffff",
                  border: "2px solid #99f6e4",
                  borderRadius: 16,
                  padding: "28px 24px",
                  textAlign: "left",
                  cursor: "pointer",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.06)",
                }}
              >
                <div style={{ fontSize: 28, marginBottom: 10 }}>🛡️</div>
                <div style={{ fontSize: 21, fontWeight: 900, color: "#0f766e" }}>
                  현장 안전점검
                </div>
                <div className="muted" style={{ fontSize: 13.5, marginTop: 8, lineHeight: 1.55 }}>
                  순회점검 일지 작성 및 점검 현황 조회·출력 (반기평가 7.2 연동 예정)
                </div>
              </button>
            </div>
          </main>
        </div>
      )}

      {/* 상단 고정 헤더 */}
<header
        className="no-print editor-screen"
        style={{
          background: "#0f172a",
          color: "#f8fafc",
          padding: "12px 18px",
          display: !hubSelected && !showPrintPreview ? "none" : undefined,
        }}
      >
        <div
          style={{
            maxWidth: 1060,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: "#94a3b8", fontWeight: 700 }}>
              DOSCO 협력업체 안전보건 반기평가
            </div>
<div style={{ fontSize: 16, fontWeight: 900, marginTop: 1 }}>
              {pinProfile?.partner || metaInfo?.partner || ""}
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: "#cbd5e1",
                  marginLeft: 8,
                }}
              >
                {getPlantDisplay(pinProfile?.plant || metaInfo?.plant || "전체")}
                {pinProfile?.ceo_name ? ` · 대표 ${pinProfile.ceo_name}` : ""}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {campaigns.length > 0 && (
              <select
                className="input"
                disabled={loadingCampaign}
                value={campaign?.id || ""}
                onChange={(e) => handleChangeCampaign(e.target.value)}
                style={{
                  background: "#1e293b",
                  color: "#f8fafc",
                  borderColor: "#334155",
                  fontSize: 12.5,
                  fontWeight: 700,
                  padding: "6px 10px",
                  minWidth: 210,
                }}
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.is_closed ? "마감" : "진행중"}] {c.title}
                  </option>
                ))}
              </select>
            )}

{(metaInfo?.pinRequired || !urlToken) && (
              <button
                type="button"
                className="btn secondary"
                onClick={handleLockOut}
                style={{
                  background: "#1e293b",
                  color: "#e2e8f0",
                  borderColor: "#334155",
                  fontSize: 12,
                  padding: "6px 10px",
                }}
              >
                {!urlToken ? "← 업체 선택" : "🔒 잠금"}
              </button>
            )}
          </div>
        </div>
      </header>

<main
        className="shell no-print editor-screen"
        style={{
          maxWidth: 1060,
          paddingTop: 16,
          display: !hubSelected ? "none" : undefined,
        }}
      >
{portalMode === "inspection" ? (
          <SiteInspectionPortalView
            partner={pinProfile?.partner || metaInfo?.partner || ""}
            defaultInspector={pinProfile?.ceo_name || ""}
            remoteSheets={docPayloads["7.2"]?.monthlySheets || []}
            onSyncSheets={isClosed ? undefined : handleSyncSiteInspectionSheets}
            onBackToHub={() => setHubSelected(false)}
          />
        ) : !campaign ? (
          <div className="card" style={{ textAlign: "center", padding: 36 }}>
            <b style={{ fontSize: 16 }}>현재 오픈된 평가 회차가 없습니다.</b>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 8 }}>
              관리자가 회차를 생성하면 이곳에 체크리스트와 작성 서류가 표시됩니다.
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* 알림 배너 */}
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

            {/* 마감 잠금 배너 */}
            {isClosed && (
              <div
                style={{
                  background: "#fef2f2",
                  border: "1.5px solid #fca5a5",
                  color: "#b91c1c",
                  borderRadius: 10,
                  padding: "11px 14px",
                  fontSize: 13.5,
                  fontWeight: 700,
                }}
              >
                🔒 이 평가 회차는 마감 잠금되어 내용을 수정·저장할 수 없습니다.
                (열람 및 인쇄만 가능)
              </div>
            )}

            {/* 관리자 확인 및 비고 피드백 배너 */}
            {(docMeta?.is_admin_checked || docMeta?.admin_note?.trim()) && (
              <div
                style={{
                  background: docMeta.is_admin_checked ? "#f0fdf4" : "#fffbeb",
                  border: docMeta.is_admin_checked
                    ? "1px solid #86efac"
                    : "1px solid #fcd34d",
                  color: docMeta.is_admin_checked ? "#15803d" : "#92400e",
                  borderRadius: 10,
                  padding: "10px 14px",
                  fontSize: 13,
                }}
              >
                <div style={{ fontWeight: 800 }}>
                  {docMeta.is_admin_checked
                    ? "✅ 관리자 서류 확인 완료"
                    : "💬 관리자 안내 / 보완 메모"}
                </div>
                {docMeta.admin_note?.trim() && (
                  <div style={{ marginTop: 4, color: "#1e293b" }}>
                    {docMeta.admin_note}
                  </div>
                )}
              </div>
            )}

            {/* 회차 정보 & 진행률 카드 */}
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
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <h1 style={{ margin: 0, fontSize: 19 }}>{campaign.title}</h1>
                    <span
                      className="pill"
                      style={{
                        background: docMeta?.submitted_at
                          ? "#dcfce7"
                          : "#fef3c7",
                        color: docMeta?.submitted_at ? "#15803d" : "#b45309",
                        fontWeight: 800,
                      }}
                    >
                      {docMeta?.submitted_at
                        ? `제출완료 (${formatDateTimeShort(docMeta.submitted_at)})`
                        : docMeta
                        ? "임시저장됨 (작성중)"
                        : "작성 시작 전"}
                    </span>
                  </div>
                  <div
                    className="muted"
                    style={{ fontSize: 12.5, marginTop: 4 }}
                  >
                    작성 기간: <b>{campaign.period_start}</b> ~{" "}
                    <b>{campaign.period_end}</b>
                    {docMeta?.updated_at && (
                      <> · 마지막 저장: {formatDateTimeShort(docMeta.updated_at)}</>
                    )}
                  </div>
                  {campaign.note && (
                    <div
                      style={{
                        fontSize: 12.5,
                        color: "#334155",
                        marginTop: 4,
                      }}
                    >
                      ※ {campaign.note}
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={!prevDoc || isClosed || saving}
                    onClick={handleCarryOverPrevHalf}
                    style={{ fontSize: 12.5, fontWeight: 700 }}
                    title={
                      prevDoc
                        ? `${prevDoc.title} 데이터 불러오기`
                        : "불러올 직전 반기 제출 이력이 없습니다."
                    }
                  >
                    📋 직전 반기 불러오기
                    {prevDoc ? ` (${prevDoc.eval_year} ${prevDoc.eval_half})` : ""}
                  </button>
<button
                    type="button"
                    className="btn secondary"
                    onClick={handleOpenPrintPreview}
                    style={{
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: "#0369a1",
                      borderColor: "#bae6fd",
                      background: "#f0f9ff",
                    }}
                  >
                    🖨️ 전체 서류 A4 일괄 인쇄 / PDF
                  </button>
                </div>
              </div>

              {/* 전체 진행률 바 */}
              <div
                style={{
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 6,
                    marginBottom: 6,
                  }}
                >
                  <b style={{ fontSize: 13.5, color: "#0f172a" }}>
                    서류 점검 진행률: {progress.completedCount} /{" "}
                    {progress.totalCount}건 ({progress.pct}%)
                  </b>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    {progress.missingCount > 0 && (
                      <span
                        className="pill"
                        style={{
                          background: "#fee2e2",
                          color: "#dc2626",
                          fontWeight: 800,
                          fontSize: 11.5,
                        }}
                      >
                        미보유 {progress.missingCount}건
                      </span>
                    )}
                    {isDirty && !isClosed && (
                      <span
                        className="pill"
                        style={{
                          background: "#fffbeb",
                          color: "#b45309",
                          fontWeight: 800,
                          fontSize: 11.5,
                        }}
                      >
                        ● 저장되지 않은 변경사항
                      </span>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    width: "100%",
                    height: 12,
                    background: "#e2e8f0",
                    borderRadius: 999,
                    overflow: "hidden",
                    marginBottom: 10,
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
                      transition: "width 0.25s ease",
                    }}
                  />
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {EVAL_SECTIONS.map((sec) => {
                    const secStat = progress.bySection[sec.key];
                    const done = secStat.completed === secStat.total;
                    return (
                      <span
                        key={sec.key}
                        style={{
                          fontSize: 12,
                          padding: "4px 9px",
                          borderRadius: 8,
                          background: done ? "#dcfce7" : "#ffffff",
                          border: done
                            ? "1px solid #86efac"
                            : "1px solid #cbd5e1",
                          color: done ? "#15803d" : "#334155",
                          fontWeight: 700,
                        }}
                      >
                        {sec.key}. {sec.label} ({sec.points}점):{" "}
                        {secStat.completed}/{secStat.total}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 섹션 필터 탭 */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(
                [
                  { key: "all", label: `전체 (${EVAL_ITEMS.length})` },
                  ...EVAL_SECTIONS.map((sec) => ({
                    key: sec.key,
                    label: `${sec.key}. ${sec.label} (${sec.points}점)`,
                  })),
                  {
                    key: "pending",
                    label: `미작성·미보유 (${
                      progress.totalCount - progress.completedCount
                    })`,
                  },
                ] as { key: SectionFilterKey; label: string }[]
              ).map((tab) => {
                const active = sectionFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSectionFilter(tab.key)}
                    style={{
                      padding: "7px 12px",
                      borderRadius: 999,
                      border: active
                        ? "1.5px solid #6d28d9"
                        : "1px solid #cbd5e1",
                      background: active ? "#6d28d9" : "#ffffff",
                      color: active ? "#ffffff" : "#334155",
                      fontSize: 12.5,
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* [별첨 1.] 18개 구분 / 25개 세부 서류 체크리스트 */}
            {filteredItems.length === 0 ? (
              <div className="card" style={{ textAlign: "center", padding: 28 }}>
                <b style={{ color: "#15803d" }}>
                  해당 필터에 미작성·미보유 항목이 없습니다!
                </b>
              </div>
            ) : (
              sectionsToShow.map((sec) => {
                const secItems = filteredItems.filter(
                  (item) => item.section === sec.key
                );
                return (
                  <div key={sec.key} className="card" style={{ padding: 16 }}>
                    <h2
                      style={{
                        margin: "0 0 12px 0",
                        fontSize: 16,
                        paddingBottom: 8,
                        borderBottom: "2px solid #e2e8f0",
                        color: "#0f172a",
                      }}
                    >
                      {sec.key}. {sec.label}{" "}
                      <span style={{ color: "#6d28d9", fontSize: 14 }}>
                        ({sec.points}점)
                      </span>
                    </h2>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
{secItems.map((item) => {
                        const currentSlotKey = makeSharedFileKey(
                          pinProfile?.partner || metaInfo?.partner || "",
                          pinProfile?.plant || metaInfo?.plant || "전체"
                        );
const riskFiles =
                          item.code === "8.1"
                            ? [
                                ...linkedRiskFiles,
                                ...getMergedRiskFiles(
                                  campaign.shared_files,
                                  currentSlotKey
                                ),
                              ]
                            : [];
                        const isRiskAutoHeld =
                          item.code === "8.1" && riskFiles.length > 0;
                        const entry = checkStatuses[item.code] || {
                          status: isRiskAutoHeld ? "보유" : item.defaultStatus,
                          memo: "",
                        };
                        const effectiveStatus: EvalCheckStatus = isRiskAutoHeld
                          ? "보유"
                          : entry.status;
                        const kindBadge = getKindBadge(item.kind);
                        const statusColor = getStatusColors(effectiveStatus);
                        const isExpanded = expandedCode === item.code;
                        const statusOptions: EvalCheckStatus[] =
                          item.supportsNotApplicable
                            ? ["보유", "미보유", "해당없음", "미작성"]
                            : ["보유", "미보유", "미작성"];
const itemPhotoCount = (
                          docPayloads.itemAttachments?.[item.code] || []
                        ).length;
                        const itemSubmitMode: EvalDocSubmitMode =
                          docPayloads.docSubmitModes?.[item.code] || "form";
                        const isAutoPhotoOnlyPrint =
                          item.kind === "write" &&
                          itemSubmitMode === "form" &&
                          itemPhotoCount > 0 &&
                          isWriteDocFormEmpty(item.code, docPayloads);

                        return (
                          <div
                            key={item.code}
                            style={{
                              border: `1.5px solid ${
                                entry.status === "보유"
                                  ? "#bbf7d0"
                                  : entry.status === "미보유"
                                  ? "#fecaca"
                                  : "#e2e8f0"
                              }`,
                              borderRadius: 10,
                              padding: 12,
                              background:
                                entry.status === "해당없음"
                                  ? "#f8fafc"
                                  : "#ffffff",
                            }}
                          >
                            {/* 상단: 번호 · 서류명 · 유형 배지 · 현재 상태 */}
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "flex-start",
                                flexWrap: "wrap",
                                gap: 8,
                              }}
                            >
                              <div style={{ flex: 1, minWidth: 220 }}>
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 6,
                                    flexWrap: "wrap",
                                  }}
                                >
                                  <span
                                    style={{
                                      background: "#0f172a",
                                      color: "#ffffff",
                                      fontSize: 12,
                                      fontWeight: 800,
                                      padding: "2px 8px",
                                      borderRadius: 6,
                                    }}
                                  >
{item.displayNo || item.code}
                                  </span>
                                  <b style={{ fontSize: 14.5, color: "#0f172a" }}>
                                    {item.title}
                                  </b>
                                  <span
                                    style={{
                                      background: kindBadge.bg,
                                      color: kindBadge.color,
                                      fontSize: 11,
                                      fontWeight: 700,
                                      padding: "2px 7px",
                                      borderRadius: 999,
                                    }}
                                  >
                                    {kindBadge.label}
                                  </span>
                                  {item.separateAttachAllowed && (
                                    <span
                                      style={{
                                        background: "#f1f5f9",
                                        color: "#475569",
                                        fontSize: 11,
                                        padding: "2px 6px",
                                        borderRadius: 999,
                                      }}
                                    >
                                      별도 첨부 가능
                                    </span>
                                  )}
                                </div>
                                <div
                                  className="muted"
                                  style={{ fontSize: 12, marginTop: 4 }}
                                >
                                  {item.hint}
                                </div>
                              </div>

                              <span
                                style={{
                                  background: statusColor.bg,
                                  color: statusColor.color,
                                  border: `1px solid ${statusColor.border}`,
                                  padding: "3px 10px",
                                  borderRadius: 999,
                                  fontSize: 12,
                                  fontWeight: 800,
flexShrink: 0,
                                }}
                              >
                                {isRiskAutoHeld ? "보유 (자동)" : effectiveStatus}
                              </span>
                            </div>

                            {/* 상태 체크 버튼 + 비고 + 보조 액션 */}
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: 8,
                                marginTop: 10,
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  gap: 5,
                                  flexWrap: "wrap",
                                  alignItems: "center",
                                }}
                              >
                                {isRiskAutoHeld ? (
                                  <span
                                    style={{
                                      fontSize: 12,
                                      fontWeight: 800,
                                      color: "#15803d",
                                      background: "#dcfce7",
                                      border: "1px solid #86efac",
                                      borderRadius: 7,
                                      padding: "5px 10px",
                                    }}
                                  >
🔗 위험성평가 자료 {riskFiles.length}건 자동 연동 → 보유 처리됨
                                  </span>
                                ) : (
                                  statusOptions.map((st) => {
                                    const active = effectiveStatus === st;
                                    const stColor = getStatusColors(st);
                                    return (
                                      <button
                                        key={st}
                                        type="button"
                                        disabled={isClosed}
                                        onClick={() =>
                                          updateCheckStatus(item.code, st)
                                        }
                                        style={{
                                          padding: "5px 10px",
                                          borderRadius: 7,
                                          border: active
                                            ? `1.5px solid ${stColor.border}`
                                            : "1px solid #cbd5e1",
                                          background: active
                                            ? stColor.bg
                                            : "#f8fafc",
                                          color: active
                                            ? stColor.color
                                            : "#475569",
                                          fontSize: 12,
                                          fontWeight: active ? 800 : 600,
                                          cursor: isClosed
                                            ? "not-allowed"
                                            : "pointer",
                                        }}
                                      >
                                        {st}
                                      </button>
                                    );
                                  })
                                )}
                              </div>

                              <div
                                style={{
                                  display: "flex",
                                  gap: 6,
                                  flexWrap: "wrap",
                                  alignItems: "center",
                                }}
                              >
                                {item.linkTarget && (
                                  <a
                                    href={EVAL_LINK_PATHS[item.linkTarget]}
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
                                    {item.linkTarget === "education"
                                      ? "안전보건교육 페이지 열기 ↗"
                                      : "MSDS 페이지 열기 ↗"}
                                  </a>
                                )}

<button
                                  type="button"
                                  className="btn secondary"
                                  onClick={() =>
                                    setExpandedCode(
                                      isExpanded ? null : item.code
                                    )
                                  }
                                  style={{
                                    padding: "5px 10px",
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: "#5b21b6",
                                    borderColor: "#ddd6fe",
                                    background: isExpanded
                                      ? "#ede9fe"
                                      : "#f5f3ff",
                                  }}
                                >
{isExpanded
                                    ? "▲ 닫기"
                                    : item.kind === "write"
                                    ? itemSubmitMode === "attachment" ||
                                      isAutoPhotoOnlyPrint
                                      ? `📷 사진·PDF 증빙 열기 (${itemPhotoCount})`
                                      : `✏️ 작성 양식 열기${
                                          itemPhotoCount > 0
                                            ? ` (사진 ${itemPhotoCount})`
                                            : ""
                                        }`
                                    : item.kind === "photo_log_check"
                                    ? `📷 활동 일지 열기${
                                        itemPhotoCount > 0
                                          ? ` (사진 ${itemPhotoCount})`
                                          : ""
                                      }`
                                    : item.kind === "patrol_check"
                                    ? `📊 점검 요약 보기${
                                        itemPhotoCount > 0
                                          ? ` (사진 ${itemPhotoCount})`
                                          : ""
                                      }`
                                    : item.kind === "file_check"
                                    ? `📥 자료 확인${
                                        itemPhotoCount > 0
                                          ? ` (사진 ${itemPhotoCount})`
                                          : ""
                                      }`
                                    : itemPhotoCount > 0
                                    ? `📷 사진 첨부 (${itemPhotoCount})`
                                    : "📷 사진·증빙 첨부"}
                                </button>
                              </div>
                            </div>

                            {/* 비고 입력란 */}
                            <div style={{ marginTop: 8 }}>
                              <input
                                className="input"
                                disabled={isClosed}
                                placeholder="비고 / 메모 입력 (예: 종이 서류철 3번 보관, 별도 제출 예정 등)"
                                value={entry.memo}
                                onChange={(e) =>
                                  updateCheckMemo(item.code, e.target.value)
                                }
                                style={{
                                  padding: "6px 9px",
                                  fontSize: 12.5,
                                  background: isClosed ? "#f1f5f9" : "#ffffff",
                                }}
                              />
                            </div>

{/* 확장 영역 (Step 4 작성 양식 / Step 6 연동 모듈 + 전 항목 사진 첨부) */}
                            {isExpanded && (
                              <div
                                style={{
                                  marginTop: 10,
                                  padding: 14,
                                  borderRadius: 8,
                                  background: "#f8fafc",
                                  border: "1px solid #cbd5e1",
                                  fontSize: 12.5,
                                  color: "#0f172a",
                                }}
                              >
                                {item.kind === "write" && (
                                  <div
                                    style={{
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                      flexWrap: "wrap",
                                      gap: 8,
                                      padding: "8px 10px",
                                      marginBottom: 12,
                                      borderRadius: 8,
                                      background: "#ffffff",
                                      border: "1px solid #cbd5e1",
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                        flexWrap: "wrap",
                                      }}
                                    >
                                      <span
                                        style={{
                                          fontSize: 12,
                                          fontWeight: 800,
                                          color: "#334155",
                                          marginRight: 4,
                                        }}
                                      >
                                        제출 방식:
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isClosed}
                                        onClick={() =>
                                          updateDocSubmitMode(item.code, "form")
                                        }
                                        style={{
                                          padding: "5px 11px",
                                          borderRadius: 7,
                                          border:
                                            itemSubmitMode === "form"
                                              ? "1.5px solid #5b21b6"
                                              : "1px solid #cbd5e1",
                                          background:
                                            itemSubmitMode === "form"
                                              ? "#ede9fe"
                                              : "#f8fafc",
                                          color:
                                            itemSubmitMode === "form"
                                              ? "#5b21b6"
                                              : "#475569",
                                          fontSize: 12,
                                          fontWeight: 800,
                                          cursor: isClosed
                                            ? "not-allowed"
                                            : "pointer",
                                        }}
                                      >
                                        ✏️ 양식 직접 작성
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isClosed}
                                        onClick={() =>
                                          updateDocSubmitMode(
                                            item.code,
                                            "attachment"
                                          )
                                        }
                                        style={{
                                          padding: "5px 11px",
                                          borderRadius: 7,
                                          border:
                                            itemSubmitMode === "attachment"
                                              ? "1.5px solid #0284c7"
                                              : "1px solid #cbd5e1",
                                          background:
                                            itemSubmitMode === "attachment"
                                              ? "#e0f2fe"
                                              : "#f8fafc",
                                          color:
                                            itemSubmitMode === "attachment"
                                              ? "#0369a1"
                                              : "#475569",
                                          fontSize: 12,
                                          fontWeight: 800,
                                          cursor: isClosed
                                            ? "not-allowed"
                                            : "pointer",
                                        }}
                                      >
                                        📷 기존 서류 사진·PDF만 제출 (양식지 제외)
                                      </button>
                                    </div>

                                    {isAutoPhotoOnlyPrint && (
                                      <span
                                        style={{
                                          fontSize: 11.5,
                                          fontWeight: 700,
                                          color: "#0f766e",
                                          background: "#f0fdfa",
                                          border: "1px solid #99f6e4",
                                          borderRadius: 999,
                                          padding: "3px 9px",
                                        }}
                                      >
                                        💡 작성 내용이 없어 인쇄 시 첨부 사진만 출력됩니다
                                      </span>
                                    )}
                                  </div>
                                )}

                                {item.kind === "write" &&
                                itemSubmitMode === "attachment" ? (
                                  <div
                                    style={{
                                      padding: "9px 12px",
                                      borderRadius: 8,
                                      background: "#f0f9ff",
                                      border: "1px solid #bae6fd",
                                      color: "#0369a1",
                                      fontSize: 12,
                                      fontWeight: 700,
                                    }}
                                  >
                                    📷 기존 서류 사진·PDF 제출 모드입니다. 미리보기 및
                                    전체 인쇄 시 시스템 기본 양식지는 제외되며, 아래에
                                    첨부한 사진·PDF만 출력됩니다.
                                  </div>
                                ) : EVAL_FORM_PART_A_CODES.indexOf(
                                    item.code
                                  ) !== -1 ? (
                                  <EvalFormsPartA
                                    code={item.code}
                                    partner={
                                      pinProfile?.partner ||
                                      metaInfo?.partner ||
                                      ""
                                    }
                                    ceoName={pinProfile?.ceo_name || ""}
                                    evalYear={campaign.eval_year}
                                    disabled={isClosed}
                                    docPayloads={docPayloads}
                                    onChangePayload={updateDocPayload}
                                    onChangeStatus={updateCheckStatus}
                                  />
                                ) : item.code === "11.1" ? (
                                  <EmergencyOrgForm111
                                    partner={
                                      pinProfile?.partner ||
                                      metaInfo?.partner ||
                                      ""
                                    }
                                    ceoName={pinProfile?.ceo_name || ""}
                                    disabled={isClosed}
                                    docPayloads={docPayloads}
                                    onChangePayload={updateDocPayload}
                                    onChangeStatus={updateCheckStatus}
                                  />
                                ) : item.code === "15.1" ? (
                                  <PpeLedgerForm151
                                    partner={
                                      pinProfile?.partner ||
                                      metaInfo?.partner ||
                                      ""
                                    }
                                    ceoName={pinProfile?.ceo_name || ""}
                                    evalYear={campaign.eval_year}
                                    disabled={isClosed}
                                    docPayloads={docPayloads}
                                    onChangePayload={updateDocPayload}
                                    onChangeStatus={updateCheckStatus}
                                  />
                                ) : EVAL_FORM_PART_B_CODES.indexOf(
                                    item.code
                                  ) !== -1 ? (
                                  <EvalFormsPartB
                                    code={item.code}
                                    evalYear={campaign.eval_year}
                                    disabled={isClosed}
                                    docPayloads={docPayloads}
                                    onChangePayload={updateDocPayload}
                                    onChangeStatus={updateCheckStatus}
                                    rosterActionSlot={
                                      item.code === "15.1" ? (
                                        <button
                                          type="button"
                                          className="btn secondary"
                                          disabled={isClosed}
                                          onClick={handleOpenRosterModal}
                                          style={{
                                            padding: "5px 10px",
                                            fontSize: 12,
                                            fontWeight: 700,
                                            color: "#0f766e",
                                            borderColor: "#99f6e4",
                                            background: "#f0fdfa",
                                          }}
                                        >
                                          👥 기준 명단 불러오기
                                        </button>
                                      ) : undefined
                                    }
                                  />
                                ) : EVAL_FORM_EXTRA_CODES.indexOf(item.code) !==
                                  -1 ? (
                                  <EvalFormsExtra
                                    code={item.code}
                                    partner={
                                      pinProfile?.partner ||
                                      metaInfo?.partner ||
                                      ""
                                    }
                                    periodStart={campaign?.period_start || ""}
                                    periodEnd={campaign?.period_end || ""}
                                    disabled={isClosed}
                                    docPayloads={docPayloads}
                                    onChangePayload={updateDocPayload}
                                    onChangeStatus={updateCheckStatus}
                                  />
                                ) : item.kind === "photo_log_check" ? (
                                  <ActivityLogForm61
                                    doc={docPayloads["6.1"]}
                                    partner={
                                      pinProfile?.partner ||
                                      metaInfo?.partner ||
                                      ""
                                    }
                                    periodStart={campaign?.period_start || ""}
                                    periodEnd={campaign?.period_end || ""}
                                    attachments={
                                      docPayloads.itemAttachments?.["6.1"] || []
                                    }
                                    disabled={isClosed}
                                    onUpdate={(next) =>
                                      updateDocPayload("6.1", next)
                                    }
                                    onChangeAttachments={(nextList) =>
                                      updateDocPayload("itemAttachments", {
                                        ...(docPayloads.itemAttachments || {}),
                                        "6.1": nextList,
                                      })
                                    }
                                    onChangeStatus={(st) =>
                                      updateCheckStatus("6.1", st)
                                    }
                                  />
                                ) : EVAL_SHARED_FILE_CODES.indexOf(
                                    item.code
                                  ) !== -1 ? (
                                  <SharedFilesPanel
                                    code={item.code}
                                    files={riskFiles}
                                    disabled={isClosed}
                                    autoLinked={item.code === "8.1"}
                                    onMarkComplete={() =>
                                      updateCheckStatus(item.code, "보유")
                                    }
                                  />
                                ) : null}

{item.code === "8.1" && (
                                  <div
                                    style={{
                                      marginTop: 12,
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 8,
                                    }}
                                  >
                                    <div
                                      style={{
                                        fontSize: 12.5,
                                        fontWeight: 800,
                                        color: "#0f172a",
                                      }}
                                    >
                                      평가 문항별 개별 증빙 첨부 (9번·10번·11번
                                      미리보기 연동)
                                    </div>
                                    {(
                                      [
                                        {
                                          key: "8.1_participation",
                                          title: "① 9번 전 사원 참여 증빙",
                                          desc: "전 공정·전 사원 참여 확인서, 회의록, 서명부 등",
                                        },
                                        {
                                          key: "8.1_findings",
                                          title: "② 10번 개선사항 도출 증빙",
                                          desc: "유해·위험요인 발굴 목록 및 개선항목 도출 자료",
                                        },
                                        {
                                          key: "8.1_execution",
                                          title: "③ 11번 개선실행계획 이행 증빙",
                                          desc: "개선 완료 사진, 조치 결과서, 이행률 확인 자료",
                                        },
                                      ] as const
                                    ).map((slot) => (
                                      <ItemPhotoAttachmentBox
                                        key={slot.key}
                                        itemLabel={`나-4 ${slot.title}`}
                                        title={slot.title}
                                        description={slot.desc}
                                        attachments={
                                          docPayloads.itemAttachments?.[
                                            slot.key
                                          ] || []
                                        }
                                        disabled={isClosed}
                                        onChange={(nextList) => {
                                          updateDocPayload("itemAttachments", {
                                            ...(docPayloads.itemAttachments ||
                                              {}),
                                            [slot.key]: nextList,
                                          });
                                          if (
                                            nextList.length > 0 &&
                                            effectiveStatus === "미작성"
                                          ) {
                                            updateCheckStatus(item.code, "보유");
                                          }
                                        }}
                                      />
                                    ))}
                                  </div>
                                )}

                                {item.code !== "6.1" && (
                                  <ItemPhotoAttachmentBox
                                    itemLabel={`${
                                      item.displayNo || item.code
                                    } ${item.title}`}
                                    title={
                                      item.kind === "write" &&
                                      itemSubmitMode === "attachment"
                                        ? "📷 제출할 서류 사진 · PDF 첨부"
                                        : item.code === "4.1"
                                        ? "📷 추가 현장 사진 · 증빙 첨부"
                                        : "📷 사진 · 증빙 자료 첨부"
                                    }
                                    attachments={
                                      docPayloads.itemAttachments?.[
                                        item.code
                                      ] || []
                                    }
                                    disabled={isClosed}
                                    onChange={(nextList) => {
                                      updateDocPayload("itemAttachments", {
                                        ...(docPayloads.itemAttachments || {}),
                                        [item.code]: nextList,
                                      });
                                      if (
                                        nextList.length > 0 &&
                                        effectiveStatus === "미작성" &&
                                        (item.kind === "check" ||
                                          itemSubmitMode === "attachment" ||
                                          isWriteDocFormEmpty(
                                            item.code,
                                            docPayloads
                                          ))
                                      ) {
                                        updateCheckStatus(item.code, "보유");
                                      }
                                    }}
                                  />
                                )}

                                <div
                                  style={{
                                    marginTop: 14,
                                    paddingTop: 12,
                                    borderTop: "1px dashed #cbd5e1",
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                    gap: 10,
                                  }}
                                >
                                  <div style={{ fontSize: 12.5 }}>
                                    {isClosed ? (
                                      <span className="muted">
                                        마감된 회차입니다. [미리보기]로 작성
                                        내용을 확인하거나 출력할 수 있습니다.
                                      </span>
) : itemSavedTimes[item.code] &&
                                      !dirtyItems[item.code] ? (
                                      <span
                                        style={{
                                          color: "#15803d",
                                          fontWeight: 800,
                                        }}
                                      >
                                        ✅ 저장되었습니다 (
                                        {itemSavedTimes[item.code]})
                                      </span>
                                    ) : itemSavedTimes[item.code] ? (
                                      <span
                                        style={{
                                          color: "#b45309",
                                          fontWeight: 700,
                                        }}
                                      >
                                        최근 저장 {itemSavedTimes[item.code]} ·
                                        추가 변경사항이 있습니다.
                                      </span>
                                    ) : (
                                      <span className="muted">
                                        작성 후 [미리보기]로 확인하거나
                                        [저장하기]를 눌러 주세요.
                                      </span>
                                    )}
                                  </div>

                                  <div
                                    style={{
                                      display: "flex",
                                      gap: 8,
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    <button
                                      type="button"
                                      className="btn secondary"
                                      onClick={() =>
                                        handleOpenSinglePreview(
                                          item.code,
                                          `${item.displayNo || item.code} ${
                                            item.title
                                          }`
                                        )
                                      }
                                      style={{
                                        color: "#0369a1",
                                        borderColor: "#bae6fd",
                                        background: "#f0f9ff",
                                        fontWeight: 800,
                                        padding: "8px 16px",
                                        fontSize: 13,
                                      }}
                                    >
                                      👁️ 미리보기
                                    </button>

                                    {!isClosed && (
                                      <button
                                        type="button"
                                        className="btn"
                                        disabled={
                                          isClosed ||
                                          saving ||
                                          Boolean(savingItemCode)
                                        }
                                        onClick={() =>
                                          handleSaveItem(
                                            item.code,
                                            `${item.displayNo || item.code} ${
                                              item.title
                                            }`
                                          )
                                        }
                                        style={{
                                          background: "#1d4ed8",
                                          borderColor: "#1d4ed8",
                                          fontWeight: 800,
                                          padding: "8px 18px",
                                          fontSize: 13,
                                          minWidth: 136,
                                        }}
                                      >
                                        {savingItemCode === item.code
                                          ? "저장 중..."
                                          : "💾 이 항목 저장하기"}
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      className="btn secondary"
                                      onClick={() => setExpandedCode(null)}
                                      style={{
                                        color: "#475569",
                                        borderColor: "#cbd5e1",
                                        background: "#ffffff",
                                        fontWeight: 800,
                                        padding: "8px 14px",
                                        fontSize: 13,
                                      }}
                                    >
                                      ▲ 접기
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

{/* 하단 고정 저장 바 (평가 서류 준비 화면에서만 표시) */}
      {campaign && !(hubSelected && portalMode === "inspection") && (
        <div
          className="no-print editor-screen"
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(255, 255, 255, 0.96)",
            borderTop: "1px solid #cbd5e1",
            padding: "10px 16px",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              maxWidth: 1060,
              margin: "0 auto",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
              진행률{" "}
              <span style={{ color: "#6d28d9" }}>
                {progress.completedCount}/{progress.totalCount}건 ({progress.pct}%)
              </span>
              {isClosed ? (
                <span style={{ color: "#dc2626", marginLeft: 8 }}>
                  (마감됨 · 읽기 전용)
                </span>
              ) : isDirty ? (
                <span style={{ color: "#b45309", marginLeft: 8 }}>
                  · 미저장 변경사항 있음
                </span>
              ) : (
                <span style={{ color: "#15803d", marginLeft: 8 }}>
                  · 최신 상태 저장됨
                </span>
              )}
            </div>

<div style={{ display: "flex", gap: 8 }}>
              {docMeta?.submitted_at && !isEditingSubmitted && !isClosed ? (
                <button
                  type="button"
                  className="btn"
                  disabled={saving}
                  onClick={() => setIsEditingSubmitted(true)}
                  style={{
                    background: "#0f766e",
                    borderColor: "#0f766e",
                    fontWeight: 800,
                    padding: "8px 18px",
                  }}
                >
                  ✏️ 수정하기
                </button>
              ) : (
                <>
<button
                    type="button"
                    className="btn secondary"
                    disabled={isClosed || saving || Boolean(savingItemCode)}
                    onClick={() => handleSave(false)}
                    style={{ fontWeight: 800, padding: "8px 16px" }}
                  >
                    {saving ? "저장 중..." : "💾 임시저장"}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={isClosed || saving || Boolean(savingItemCode)}
                    onClick={() => handleSave(true)}
                    style={{
                      background: "#6d28d9",
                      borderColor: "#6d28d9",
                      fontWeight: 800,
                      padding: "8px 18px",
                    }}
                  >
                    {saving
                      ? "제출 중..."
                      : docMeta?.submitted_at
                      ? "✅ 수정 제출"
                      : "✅ 최종 제출"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* A4 일괄 인쇄 묶음 (평소 숨김, 미리보기·인쇄 시 표시) */}
      {campaign && (
        <div
          className={
            showPrintPreview ? "eval-print-preview-stage" : "eval-print-only"
          }
          style={
            showPrintPreview
              ? {
                  background: "#cbd5e1",
                  padding: "20px 14px 48px",
                  minHeight: "calc(100vh - 64px)",
                }
              : undefined
          }
        >
<EvalPrintBundle
            campaign={campaign}
            partner={pinProfile?.partner || metaInfo?.partner || ""}
            plant={pinProfile?.plant || metaInfo?.plant || "전체"}
            ceoName={pinProfile?.ceo_name || ""}
            submittedAt={docMeta?.submitted_at || null}
            checkStatuses={checkStatuses}
            docPayloads={docPayloads}
            includeCover={previewOnlyItem ? false : printIncludeCover}
            includeChecklist={previewOnlyItem ? false : printIncludeChecklist}
            includeDocs={
              previewOnlyItem
                ? previewOnlyItem.code !== "6.1"
                : printIncludeDocs
            }
            ppeExtraBlankRows={printPpeExtraBlankRows}
            includeActivityLog={
              previewOnlyItem
                ? previewOnlyItem.code === "6.1"
                : printIncludeActivityLog
            }
            includePatrolSummary={false}
            patrolSummary={null}
            onlyCode={previewOnlyItem?.code}
            sharedFilesByCode={(() => {
              const slotKey = makeSharedFileKey(
                pinProfile?.partner || metaInfo?.partner || "",
                pinProfile?.plant || metaInfo?.plant || "전체"
              );
              const companyFiles =
                ((campaign.shared_files && campaign.shared_files[slotKey]) ||
                  {}) as Record<string, EvalSharedFileEntry[]>;
              const mergedRisk = [
                ...linkedRiskFiles,
                ...getMergedRiskFiles(campaign.shared_files, slotKey),
              ];
              return {
                ...companyFiles,
                "8.1": mergedRisk,
              };
            })()}
          />
        </div>
      )}

      {/* 15.1 기준 명단(worker_roster) 불러오기 모달 */}
      {showRosterModal && (
        <div
          className="no-print"
          onClick={() => setShowRosterModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.6)",
            zIndex: 1350,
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
              maxWidth: 560,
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
                  👥 기준 명단 불러오기 (15.1 보호구 지급대장)
                </h3>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  품목·지급일을 정한 뒤 추가할 작업자를 체크해 주세요.
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "4px 9px", fontSize: 12 }}
                onClick={() => setShowRosterModal(false)}
              >
                닫기
              </button>
            </div>

            {rosterLoading ? (
              <div style={{ padding: 24, textAlign: "center", fontSize: 13 }}>
                기준 명단을 불러오는 중...
              </div>
            ) : rosterError ? (
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: "#fef2f2",
                  border: "1px solid #fca5a5",
                  color: "#dc2626",
                  fontSize: 12.5,
                  lineHeight: 1.5,
                }}
              >
                ⚠️ {rosterError}
              </div>
            ) : rosterWorkers.length === 0 ? (
              <div className="empty">
                등록된 본인 업체 기준 명단이 없습니다. 15.1 표에서 직접 행을
                추가해 주세요.
              </div>
            ) : (
              <>
                <div className="formgrid" style={{ marginBottom: 10 }}>
                  <div className="field">
                    <label style={{ fontSize: 12 }}>지급 품목</label>
                    <input
                      className="input"
                      value={rosterPpeItemName}
                      onChange={(e) => setRosterPpeItemName(e.target.value)}
                      placeholder="예: 안전모"
                    />
                  </div>
                  <div className="field">
                    <label style={{ fontSize: 12 }}>규격 / 사이즈</label>
                    <input
                      className="input"
                      value={rosterPpeSpec}
                      onChange={(e) => setRosterPpeSpec(e.target.value)}
                      placeholder="예: 프리 / 270mm"
                    />
                  </div>
                  <div className="field">
                    <label style={{ fontSize: 12 }}>수량</label>
                    <input
                      className="input"
                      value={rosterPpeQty}
                      onChange={(e) => setRosterPpeQty(e.target.value)}
                      placeholder="1"
                    />
                  </div>
                  <div className="field">
                    <label style={{ fontSize: 12 }}>지급일</label>
                    <input
                      type="date"
                      className="input"
                      value={rosterPpeDate}
                      onChange={(e) => setRosterPpeDate(e.target.value)}
                    />
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 5,
                    flexWrap: "wrap",
                    marginBottom: 10,
                  }}
                >
                  {[
                    "안전모",
                    "안전화",
                    "귀마개",
                    "보안경",
                    "방진마스크",
                    "안전장갑",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRosterPpeItemName(preset)}
                      style={{
                        padding: "3px 9px",
                        borderRadius: 999,
                        border:
                          rosterPpeItemName === preset
                            ? "1.5px solid #0f766e"
                            : "1px solid #cbd5e1",
                        background:
                          rosterPpeItemName === preset ? "#ccfbf1" : "#ffffff",
                        color:
                          rosterPpeItemName === preset ? "#0f766e" : "#334155",
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 6,
                    fontSize: 12.5,
                  }}
                >
                  <b>대상 작업자 ({rosterWorkers.length}명)</b>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ padding: "2px 8px", fontSize: 11.5 }}
                      onClick={() => {
                        const allOn: Record<string, boolean> = {};
                        for (const w of rosterWorkers) allOn[w.key] = true;
                        setSelectedRosterKeys(allOn);
                      }}
                    >
                      전체 선택
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ padding: "2px 8px", fontSize: 11.5 }}
                      onClick={() => setSelectedRosterKeys({})}
                    >
                      전체 해제
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    maxHeight: 220,
                    overflowY: "auto",
                    border: "1px solid #cbd5e1",
                    borderRadius: 8,
                    padding: 6,
                    background: "#f8fafc",
                    marginBottom: 14,
                  }}
                >
                  {rosterWorkers.map((w) => (
                    <label
                      key={w.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "5px 8px",
                        borderRadius: 6,
                        cursor: "pointer",
                        fontSize: 12.5,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(selectedRosterKeys[w.key])}
                        onChange={(e) =>
                          setSelectedRosterKeys((prev) => ({
                            ...prev,
                            [w.key]: e.target.checked,
                          }))
                        }
                      />
                      <b>{w.name}</b>
                      <span className="muted">
                        {w.role || ""}
                        {w.plant ? ` · ${w.plant}` : ""}
                      </span>
                    </label>
                  ))}
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setShowRosterModal(false)}
                  >
                    취소
                  </button>
<button
                    type="button"
                    className="btn"
                    onClick={handleApplyRosterToPpe}
                    style={{
                      background: "#0f766e",
                      borderColor: "#0f766e",
                      fontWeight: 800,
                    }}
                  >
                    선택 인원 지급대장에 추가
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 항목별 저장 완료 플로팅 알림 */}
      {saveToast && (
        <div
          className="no-print"
          role="status"
          onClick={() => setSaveToast(null)}
          style={{
            position: "fixed",
            bottom: 84,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 1400,
            padding: "11px 20px",
            borderRadius: 999,
            background:
              saveToast.type === "success" ? "#15803d" : "#dc2626",
            color: "#ffffff",
            fontSize: 13.5,
            fontWeight: 800,
            boxShadow: "0 8px 24px rgba(15, 23, 42, 0.25)",
            cursor: "pointer",
            maxWidth: "92vw",
            textAlign: "center",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {saveToast.type === "success" ? "✅ " : "⚠️ "}
          {saveToast.text}
        </div>
      )}
    </div>
  );
}

export default function PartnerEvalPage() {
  return (
    <Suspense
      fallback={
        <main className="shell" style={{ maxWidth: 520, paddingTop: 60 }}>
          <div className="card" style={{ textAlign: "center", padding: 30 }}>
            <b>협력업체 반기평가 화면을 불러오는 중...</b>
          </div>
        </main>
      }
    >
      <PartnerEvalContent />
    </Suspense>
  );
}