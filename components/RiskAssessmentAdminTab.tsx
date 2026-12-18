"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import * as XLSX from "xlsx";
import { supabase } from "@/lib/supabase";
import MissingWorkersPanel from "@/components/MissingWorkersPanel";

const ADMIN_COMPANIES = [
  "동아스틸",
  "다인스틸",
  "나로스틸",
  "세현스틸",
  "에스로지스",
];

const ADMIN_PLANT_LINES: Record<
  "광양 1공장" | "광양 2공장",
  Record<string, string[]>
> = {
  "광양 1공장": {
    동아스틸: ["전기파트", "품질파트", "기타부서"],
    다인스틸: ["P5"],
    나로스틸: [],
    세현스틸: ["SL2", "SCP1", "1공무", "1품질"],
    에스로지스: ["1출하", "지게차"],
  },
  "광양 2공장": {
    동아스틸: ["전기파트", "품질파트", "기타부서"],
    다인스틸: ["P9", "P10"],
    나로스틸: ["C1", "P1", "P7", "P8"],
    세현스틸: ["SL5", "SCP2", "2공무", "2품질"],
    에스로지스: ["2출하", "지게차"],
  },
};

type RiskCampaign = {
  id: string;
  title: string;
  eval_type: string;
  sign_mode: "combined" | "split";
  active_stage: "both" | "eval" | "result" | "closed";
  plant1_eval_url: string;
  plant1_eval_name: string;
  plant1_result_url: string;
  plant1_result_name: string;
  plant2_eval_url: string;
  plant2_eval_name: string;
  plant2_result_url: string;
  plant2_result_name: string;
  is_active: boolean;
  created_at: string;
};

type RiskSignatureRow = {
  id: string;
  campaign_id: string;
  plant: "광양 1공장" | "광양 2공장";
  company_name: string;
  line_name: string;
  worker_name: string;
  eval_viewed: boolean;
  result_viewed: boolean;
  eval_signed_at: string | null;
  eval_signature_data: string;
  result_signed_at: string | null;
  result_signature_data: string;
  created_at: string;
};

function formatDateOnlyKo(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toInputDateYmd(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function buildIsoFromDateYmd(ymd: string): string | null {
  if (!ymd) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 9, 0, 0, 0).toISOString();
}

export default function RiskAssessmentAdminTab() {
  const [campaigns, setCampaigns] = useState<RiskCampaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
  const [signatures, setSignatures] = useState<RiskSignatureRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  // 새 회차 등록 폼 상태
  const [newTitle, setNewTitle] = useState("");
  const [newEvalType, setNewEvalType] = useState("정기");
  const [newSignMode, setNewSignMode] = useState<"combined" | "split">("combined");
  const [p1EvalFile, setP1EvalFile] = useState<File | null>(null);
  const [p1ResultFile, setP1ResultFile] = useState<File | null>(null);
  const [p2EvalFile, setP2EvalFile] = useState<File | null>(null);
  const [p2ResultFile, setP2ResultFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  // 선택된 회차 PDF 추가/교체 업로드 상태
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  // QR 코드 Data URL 상태
  const [qrUnified, setQrUnified] = useState("");
  const [qrPlant1, setQrPlant1] = useState("");
  const [qrPlant2, setQrPlant2] = useState("");

// 서명 목록 필터 & 전체 항목 수정 모달 & A4 출력 모달
  const [filterPlant, setFilterPlant] = useState("전체");
  const [filterCompany, setFilterCompany] = useState("전체");
  const [searchWorker, setSearchWorker] = useState("");
  const [editingSigRow, setEditingSigRow] = useState<RiskSignatureRow | null>(
    null
  );
  const [editSigPlant, setEditSigPlant] = useState<"광양 1공장" | "광양 2공장">(
    "광양 1공장"
  );
  const [editSigCompany, setEditSigCompany] = useState<string>("동아스틸");
  const [editSigCustomCompany, setEditSigCustomCompany] = useState<string>("");
  const [editSigLine, setEditSigLine] = useState<string>("");
  const [editSigCustomLine, setEditSigCustomLine] = useState<string>("");
  const [editSigWorkerName, setEditSigWorkerName] = useState<string>("");
  const [editEvalDate, setEditEvalDate] = useState<string>("");
  const [editResultDate, setEditResultDate] = useState<string>("");
  const [editSigAction, setEditSigAction] = useState<
    "keep" | "redraw" | "clear"
  >("keep");
  const [hasEditStroke, setHasEditStroke] = useState<boolean>(false);
  const editCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isEditDrawingRef = useRef<boolean>(false);
  const [savingSigEdit, setSavingSigEdit] = useState<boolean>(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  useEffect(() => {
    if (!editingSigRow || editSigAction !== "redraw") return;
    const canvas = editCanvasRef.current;
    if (!canvas) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      canvas.width = rect.width * ratio;
      canvas.height = rect.height * ratio;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(ratio, ratio);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#0f172a";
      }
    }
  }, [editingSigRow, editSigAction]);

  function getEditCanvasPos(
    e:
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>
  ) {
    const canvas = editCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e && e.touches.length > 0) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    }
    const me = e as React.MouseEvent<HTMLCanvasElement>;
    return {
      x: me.clientX - rect.left,
      y: me.clientY - rect.top,
    };
  }

  function startEditDraw(
    e:
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>
  ) {
    const canvas = editCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    isEditDrawingRef.current = true;
    const { x, y } = getEditCanvasPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function moveEditDraw(
    e:
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>
  ) {
    if (!isEditDrawingRef.current) return;
    const canvas = editCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getEditCanvasPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasEditStroke(true);
  }

  function endEditDraw() {
    isEditDrawingRef.current = false;
  }

  function clearEditCanvas() {
    const canvas = editCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasEditStroke(false);
  }

  function openEditSignatureModal(row: RiskSignatureRow) {
    setEditingSigRow(row);
    const targetPlant =
      row.plant === "광양 2공장" ? "광양 2공장" : "광양 1공장";
    setEditSigPlant(targetPlant);

    const isKnownCompany = ADMIN_COMPANIES.includes(row.company_name);
    if (isKnownCompany) {
      setEditSigCompany(row.company_name);
      setEditSigCustomCompany("");
    } else {
      setEditSigCompany("직접입력");
      setEditSigCustomCompany(row.company_name || "");
    }

    const lines = isKnownCompany
      ? ADMIN_PLANT_LINES[targetPlant]?.[row.company_name] || []
      : [];
    if (!row.line_name) {
      setEditSigLine("");
      setEditSigCustomLine("");
    } else if (lines.includes(row.line_name)) {
      setEditSigLine(row.line_name);
      setEditSigCustomLine("");
    } else {
      setEditSigLine("직접입력");
      setEditSigCustomLine(row.line_name);
    }

    setEditSigWorkerName(row.worker_name || "");
    setEditEvalDate(toInputDateYmd(row.eval_signed_at));
    setEditResultDate(toInputDateYmd(row.result_signed_at));
    setEditSigAction("keep");
    setHasEditStroke(false);
  }

  async function handleSaveSignatureEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSigRow || savingSigEdit) return;

    const resolvedCompany =
      editSigCompany === "직접입력"
        ? editSigCustomCompany.trim()
        : editSigCompany;
    if (!resolvedCompany) {
      alert("소속 업체명을 선택하거나 입력해 주세요.");
      return;
    }

    const resolvedLine =
      editSigLine === "직접입력"
        ? editSigCustomLine.trim()
        : editSigLine.trim();

    const trimmedWorker = editSigWorkerName.trim();
    if (!trimmedWorker) {
      alert("근로자 성명을 입력해 주세요.");
      return;
    }

    const existingSig =
      editingSigRow.result_signature_data ||
      editingSigRow.eval_signature_data ||
      "";
    let finalSigData = existingSig;

    if (editSigAction === "redraw") {
      if (!hasEditStroke || !editCanvasRef.current) {
        alert("새 서명을 그리거나 [기존 서명 유지]를 선택해 주세요.");
        return;
      }
      finalSigData = editCanvasRef.current.toDataURL("image/png");
    } else if (editSigAction === "clear") {
      finalSigData = "";
    }

    const nextEvalIso = buildIsoFromDateYmd(editEvalDate);
    const nextResultIso = buildIsoFromDateYmd(editResultDate);

    setSavingSigEdit(true);
    try {
      const updatePayload = {
        plant: editSigPlant,
        company_name: resolvedCompany,
        line_name: resolvedLine,
        worker_name: trimmedWorker,
        eval_signed_at: nextEvalIso,
        eval_viewed: Boolean(nextEvalIso),
        eval_signature_data: nextEvalIso ? finalSigData : "",
        result_signed_at: nextResultIso,
        result_viewed: Boolean(nextResultIso),
        result_signature_data: nextResultIso ? finalSigData : "",
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from("risk_assessment_signatures")
        .update(updatePayload)
        .eq("id", editingSigRow.id);

      if (error) {
        if (
          error.code === "23505" ||
          error.message.includes("duplicate key")
        ) {
          throw new Error(
            "이미 동일한 공장·소속 업체·성명으로 등록된 서명 내역이 있습니다."
          );
        }
        throw new Error(error.message);
      }

      setSignatures((prev) =>
        prev.map((s) =>
          s.id === editingSigRow.id ? { ...s, ...updatePayload } : s
        )
      );
      setEditingSigRow(null);
      setNotice(
        `[${editSigPlant} · ${resolvedCompany} · ${trimmedWorker}] 서명 내역이 수정되었습니다.`
      );
    } catch (err) {
      alert(
        err instanceof Error
          ? "수정 실패: " + err.message
          : "저장 중 오류가 발생했습니다."
      );
    } finally {
      setSavingSigEdit(false);
    }
  }

  async function loadCampaigns() {
    setLoading(true);
    const { data } = await supabase
      .from("risk_assessment_campaigns")
      .select("*")
      .order("created_at", { ascending: false });

    const list = (data || []) as RiskCampaign[];
    setCampaigns(list);
    if (list.length > 0 && !list.some((c) => c.id === selectedCampaignId)) {
      setSelectedCampaignId(list[0].id);
    }
    setLoading(false);
  }

  async function loadSignatures(campaignId: string) {
    if (!campaignId) {
      setSignatures([]);
      return;
    }
    const { data } = await supabase
      .from("risk_assessment_signatures")
      .select("*")
      .eq("campaign_id", campaignId)
      .order("plant", { ascending: true })
      .order("company_name", { ascending: true })
      .order("created_at", { ascending: true });

    setSignatures((data || []) as RiskSignatureRow[]);
  }

  useEffect(() => {
    loadCampaigns();
  }, []);

  useEffect(() => {
    if (!selectedCampaignId) return;
    loadSignatures(selectedCampaignId);

    if (typeof window !== "undefined") {
      const origin = window.location.origin;
      const urlAll = `${origin}/risk-share?id=${selectedCampaignId}`;
      const urlP1 = `${origin}/risk-share?id=${selectedCampaignId}&plant=1`;
      const urlP2 = `${origin}/risk-share?id=${selectedCampaignId}&plant=2`;

      Promise.all([
        QRCode.toDataURL(urlAll, { width: 220, margin: 1 }),
        QRCode.toDataURL(urlP1, { width: 220, margin: 1 }),
        QRCode.toDataURL(urlP2, { width: 220, margin: 1 }),
      ]).then(([uAll, uP1, uP2]) => {
        setQrUnified(uAll);
        setQrPlant1(uP1);
        setQrPlant2(uP2);
      });
    }
  }, [selectedCampaignId]);

  const currentCampaign =
    campaigns.find((c) => c.id === selectedCampaignId) || null;

  async function uploadPdfToStorage(
    folderPrefix: string,
    slotKey: string,
    file: File
  ): Promise<string> {
    const safePath = `${folderPrefix}/${slotKey}_${Date.now()}.pdf`;
    const { error } = await supabase.storage
      .from("risk-assessment-pdfs")
      .upload(safePath, file, {
        contentType: "application/pdf",
        upsert: true,
      });

    if (error) {
      throw new Error("PDF 업로드 실패: " + error.message);
    }

    const { data } = supabase.storage
      .from("risk-assessment-pdfs")
      .getPublicUrl(safePath);
    return data.publicUrl;
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    if (!newTitle.trim()) {
      alert("위험성평가 회차명을 입력해 주세요. (예: 2026년 하반기 정기 위험성평가)");
      return;
    }

    setCreating(true);
    setNotice("");
    try {
      const folder = `campaign_${Date.now()}`;
      const p1EvalUrl = p1EvalFile
        ? await uploadPdfToStorage(folder, "p1_eval", p1EvalFile)
        : "";
      const p1ResultUrl = p1ResultFile
        ? await uploadPdfToStorage(folder, "p1_result", p1ResultFile)
        : "";
      const p2EvalUrl = p2EvalFile
        ? await uploadPdfToStorage(folder, "p2_eval", p2EvalFile)
        : "";
      const p2ResultUrl = p2ResultFile
        ? await uploadPdfToStorage(folder, "p2_result", p2ResultFile)
        : "";

      const initialStage = newSignMode === "combined" ? "both" : "eval";

      const { data, error } = await supabase
        .from("risk_assessment_campaigns")
        .insert({
          title: newTitle.trim(),
          eval_type: newEvalType,
          sign_mode: newSignMode,
          active_stage: initialStage,
          plant1_eval_url: p1EvalUrl,
          plant1_eval_name: p1EvalFile?.name || "",
          plant1_result_url: p1ResultUrl,
          plant1_result_name: p1ResultFile?.name || "",
          plant2_eval_url: p2EvalUrl,
          plant2_eval_name: p2EvalFile?.name || "",
          plant2_result_url: p2ResultUrl,
          plant2_result_name: p2ResultFile?.name || "",
          is_active: true,
        })
        .select("*")
        .single();

      if (error) throw new Error(error.message);

      setNewTitle("");
      setP1EvalFile(null);
      setP1ResultFile(null);
      setP2EvalFile(null);
      setP2ResultFile(null);
      await loadCampaigns();
      if (data?.id) {
        setSelectedCampaignId(data.id);
      }
      setNotice(
        `[${data?.title}] 위험성평가 공유 회차가 등록되고 근로자 전용 QR·링크가 생성되었습니다.`
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "등록 중 오류가 발생했습니다.");
    } finally {
      setCreating(false);
    }
  }

  async function handleReplacePdf(
    slot: "plant1_eval" | "plant1_result" | "plant2_eval" | "plant2_result",
    file: File | null
  ) {
    if (!currentCampaign || !file) return;
    setUploadingSlot(slot);
    setNotice("");
    try {
      const uploadedUrl = await uploadPdfToStorage(
        currentCampaign.id,
        slot,
        file
      );
      const { error } = await supabase
        .from("risk_assessment_campaigns")
        .update({
          [`${slot}_url`]: uploadedUrl,
          [`${slot}_name`]: file.name,
        })
        .eq("id", currentCampaign.id);

      if (error) throw new Error(error.message);

      await loadCampaigns();
      setNotice(`PDF 파일(${file.name})이 업로드·교체되었습니다. 기존 QR과 링크가 그대로 유지됩니다.`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "파일 교체 중 오류가 발생했습니다.");
    } finally {
      setUploadingSlot(null);
    }
  }

  async function handleChangeStage(
    nextMode: "combined" | "split",
    nextStage: "both" | "eval" | "result" | "closed"
  ) {
    if (!currentCampaign) return;
    const { error } = await supabase
      .from("risk_assessment_campaigns")
      .update({
        sign_mode: nextMode,
        active_stage: nextStage,
      })
      .eq("id", currentCampaign.id);

    if (error) {
      alert("상태 변경 실패: " + error.message);
      return;
    }
    await loadCampaigns();
    setNotice("위험성평가 서명 운영 단계가 변경되었습니다.");
  }

  async function handleDeleteCampaign() {
    if (!currentCampaign) return;
    if (
      !window.confirm(
        `[${currentCampaign.title}] 회차와 누적된 서명 내역(${signatures.length}건)을 모두 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    const { error } = await supabase
      .from("risk_assessment_campaigns")
      .delete()
      .eq("id", currentCampaign.id);

    if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
    setSelectedCampaignId("");
    await loadCampaigns();
    setNotice("위험성평가 공유 회차가 삭제되었습니다.");
  }

  async function handleDeleteSignature(row: RiskSignatureRow) {
    if (
      !window.confirm(
        `[${row.plant} · ${row.company_name} · ${row.worker_name}] 서명 기록을 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    const { error } = await supabase
      .from("risk_assessment_signatures")
      .delete()
      .eq("id", row.id);
    if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
    setSignatures((prev) => prev.filter((s) => s.id !== row.id));
  }

  function copyLink(url: string, label: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setNotice(`[${label}] 공유 링크가 복사되었습니다. 카카오톡 등에 붙여넣어 전달하세요.`);
    }
  }

  const originUrl =
    typeof window !== "undefined" ? window.location.origin : "";
  const unifiedLink = currentCampaign
    ? `${originUrl}/risk-share?id=${currentCampaign.id}`
    : "";
  const plant1Link = currentCampaign
    ? `${originUrl}/risk-share?id=${currentCampaign.id}&plant=1`
    : "";
  const plant2Link = currentCampaign
    ? `${originUrl}/risk-share?id=${currentCampaign.id}&plant=2`
    : "";

  const filteredSignatures = signatures.filter((s) => {
    if (filterPlant !== "전체" && s.plant !== filterPlant) return false;
    if (filterCompany !== "전체" && s.company_name !== filterCompany) return false;
    if (
      searchWorker.trim() &&
      !s.worker_name.includes(searchWorker.trim()) &&
      !(s.line_name || "").includes(searchWorker.trim())
    ) {
      return false;
    }
    return true;
  });

const p1Count = signatures.filter((s) => s.plant === "광양 1공장").length;
  const p2Count = signatures.filter((s) => s.plant === "광양 2공장").length;

  function handleDownloadExcel() {
    if (!currentCampaign) return;
    if (filteredSignatures.length === 0) {
      alert("다운로드할 서명 내역이 없습니다.");
      return;
    }

    // 시트 1: 개별 서명 현황
    const detailRows = filteredSignatures.map((row, idx) => ({
      번호: idx + 1,
      공장: row.plant,
      "소속 업체": row.company_name,
      "라인/파트": row.line_name || "-",
      성명: row.worker_name,
      "위험성평가 확인일자": row.eval_signed_at
        ? formatDateOnlyKo(row.eval_signed_at)
        : "미서명",
      "개선결과 확인일자": row.result_signed_at
        ? formatDateOnlyKo(row.result_signed_at)
        : "미서명",
      "전자서명 여부":
        row.result_signature_data || row.eval_signature_data
          ? "서명완료"
          : "미서명",
    }));

    // 시트 2: 공장·업체별 집계
    const summaryMap = new Map<
      string,
      {
        plant: string;
        company: string;
        total: number;
        evalDone: number;
        resultDone: number;
        sigDone: number;
      }
    >();

    for (const row of filteredSignatures) {
      const key = `${row.plant}__${row.company_name}`;
      const prev = summaryMap.get(key) || {
        plant: row.plant,
        company: row.company_name,
        total: 0,
        evalDone: 0,
        resultDone: 0,
        sigDone: 0,
      };
      prev.total += 1;
      if (row.eval_signed_at) prev.evalDone += 1;
      if (row.result_signed_at) prev.resultDone += 1;
      if (row.result_signature_data || row.eval_signature_data) {
        prev.sigDone += 1;
      }
      summaryMap.set(key, prev);
    }

    const summaryRows = Array.from(summaryMap.values())
      .sort((a, b) => {
        if (a.plant !== b.plant) return a.plant.localeCompare(b.plant, "ko");
        return a.company.localeCompare(b.company, "ko");
      })
      .map((item) => ({
        공장: item.plant,
        "소속 업체": item.company,
        "인원(건수)": item.total,
        "위험성평가 완료": item.evalDone,
        "개선결과 완료": item.resultDone,
        "전자서명 완료": item.sigDone,
      }));

    summaryRows.push({
      공장: "합계",
      "소속 업체": "-",
      "인원(건수)": filteredSignatures.length,
      "위험성평가 완료": filteredSignatures.filter((r) => r.eval_signed_at)
        .length,
      "개선결과 완료": filteredSignatures.filter((r) => r.result_signed_at)
        .length,
      "전자서명 완료": filteredSignatures.filter(
        (r) => r.result_signature_data || r.eval_signature_data
      ).length,
    });

    function calcTextWidth(value: unknown): number {
      const str = String(value ?? "");
      let width = 0;
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (
          /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF]/.test(
            ch
          )
        ) {
          width += 2.2;
        } else if (ch === " ") {
          width += 0.6;
        } else if (/[A-Z0-9]/.test(ch)) {
          width += 1.2;
        } else {
          width += 1.0;
        }
      }
      return width;
    }

    function fitSheet<T extends object>(
      ws: XLSX.WorkSheet,
      rows: T[],
      opts?: { enableFilter?: boolean; lastRowHeight?: number }
    ) {
      if (rows.length === 0) return;
      const headers = Object.keys(rows[0]);
      ws["!cols"] = headers.map((header) => {
        let maxWidth = calcTextWidth(header) + (opts?.enableFilter ? 2.5 : 0);
        for (let r = 0; r < rows.length; r++) {
          const cellVal = (rows[r] as Record<string, unknown>)[header];
          const lines = String(cellVal ?? "").split(/\r?\n/);
          for (let l = 0; l < lines.length; l++) {
            const lineWidth = calcTextWidth(lines[l]);
            if (lineWidth > maxWidth) {
              maxWidth = lineWidth;
            }
          }
        }
        return {
          wch: Math.min(50, Math.max(8, Math.ceil(maxWidth) + 3)),
        };
      });

      ws["!rows"] = [
        { hpt: 28 },
        ...rows.map((_, idx) => ({
          hpt:
            opts?.lastRowHeight && idx === rows.length - 1
              ? opts.lastRowHeight
              : 22,
        })),
      ];

      if (opts?.enableFilter && ws["!ref"]) {
        ws["!autofilter"] = { ref: ws["!ref"] };
      }
    }

    const wb = XLSX.utils.book_new();

    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    fitSheet(wsDetail, detailRows, { enableFilter: true });
    XLSX.utils.book_append_sheet(wb, wsDetail, "서명현황");

    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    fitSheet(wsSummary, summaryRows, { lastRowHeight: 25 });
    XLSX.utils.book_append_sheet(wb, wsSummary, "공장·업체별 집계");

    const now = new Date();
    const todayYmd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}${String(now.getDate()).padStart(2, "0")}`;
    const safeTitle = (currentCampaign.title || "위험성평가").replace(
      /[\\/:*?"<>|]/g,
      "_"
    );
    const filterTag = [
      filterPlant !== "전체" ? filterPlant.replace(/\s+/g, "") : "",
      filterCompany !== "전체" ? filterCompany : "",
    ]
      .filter(Boolean)
      .join("_");

    const fileName = `${safeTitle}_서명현황${
      filterTag ? `_${filterTag}` : ""
    }_${todayYmd}.xlsx`;

    XLSX.writeFile(wb, fileName);
    setNotice(
      `엑셀 파일(${filteredSignatures.length}명)이 다운로드되었습니다.`
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {notice && (
        <div
          className="no-print"
          style={{
            background: "#f0fdf4",
            border: "1px solid #86efac",
            color: "#15803d",
            padding: "10px 14px",
            borderRadius: 10,
            fontSize: 13.5,
            fontWeight: 700,
          }}
        >
          {notice}
        </div>
      )}

      {/* 1. 새 위험성평가 공유 회차 등록 폼 */}
      <form className="card no-print" onSubmit={handleCreateCampaign}>
        <h2 style={{ margin: "0 0 4px 0", fontSize: 17 }}>
          ➕ 새 위험성평가 근로자 공유·서명 회차 등록
        </h2>
        <p className="muted" style={{ fontSize: 12.5, marginBottom: 14 }}>
          1공장·2공장 PDF(위험성평가서·개선결과서)를 등록하면 <b>로그인 없이 열람·서명 가능한 전용 링크와 QR코드</b>가 자동 생성됩니다.
        </p>

        <div className="formgrid">
          <div className="field">
            <label>회차명 (제목) *</label>
            <input
              className="input"
              placeholder="예: 2026년 하반기 정기 위험성평가 및 개선결과"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>

          <div className="field">
            <label>위험성평가 구분</label>
            <select
              className="input"
              value={newEvalType}
              onChange={(e) => setNewEvalType(e.target.value)}
            >
              <option value="정기">정기 위험성평가</option>
              <option value="수시">수시 위험성평가</option>
              <option value="최초">최초 위험성평가</option>
            </select>
          </div>
        </div>

        <div className="field" style={{ marginTop: 8 }}>
          <label>서명 운영 방식 선택</label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label
              style={{
                flex: 1,
                minWidth: 240,
                padding: "10px 12px",
                borderRadius: 10,
                border:
                  newSignMode === "combined"
                    ? "2px solid #1d4ed8"
                    : "1px solid #cbd5e1",
                background: newSignMode === "combined" ? "#eff6ff" : "#f8fafc",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                <input
                  type="radio"
                  name="newSignMode"
                  checked={newSignMode === "combined"}
                  onChange={() => setNewSignMode("combined")}
                  style={{ marginRight: 6 }}
                />
                통합 1회 서명 (위평 + 개선결과 동시 확인)
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                위험성평가와 개선결과 PDF를 함께 열람한 뒤 1번만 서명하면 둘 다 완료 처리됩니다.
              </div>
            </label>

            <label
              style={{
                flex: 1,
                minWidth: 240,
                padding: "10px 12px",
                borderRadius: 10,
                border:
                  newSignMode === "split"
                    ? "2px solid #1d4ed8"
                    : "1px solid #cbd5e1",
                background: newSignMode === "split" ? "#eff6ff" : "#f8fafc",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                <input
                  type="radio"
                  name="newSignMode"
                  checked={newSignMode === "split"}
                  onChange={() => setNewSignMode("split")}
                  style={{ marginRight: 6 }}
                />
                단계별 2회 분할 서명 (1차 수립 → 2차 개선결과)
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                먼저 위험성평가만 1차 서명받고, 추후 개선결과 PDF를 올려 같은 QR로 2차 서명을 받습니다.
              </div>
            </label>
          </div>
        </div>

        <div className="formgrid" style={{ marginTop: 10 }}>
          <div className="field">
            <label>🏭 광양 1공장 — 위험성평가 PDF</label>
            <input
              type="file"
              accept="application/pdf"
              className="input"
              onChange={(e) => setP1EvalFile(e.target.files?.[0] || null)}
            />
          </div>

          <div className="field">
            <label>🏭 광양 1공장 — 개선결과 PDF</label>
            <input
              type="file"
              accept="application/pdf"
              className="input"
              onChange={(e) => setP1ResultFile(e.target.files?.[0] || null)}
            />
          </div>

          <div className="field">
            <label>🏭 광양 2공장 — 위험성평가 PDF</label>
            <input
              type="file"
              accept="application/pdf"
              className="input"
              onChange={(e) => setP2EvalFile(e.target.files?.[0] || null)}
            />
          </div>

          <div className="field">
            <label>🏭 광양 2공장 — 개선결과 PDF</label>
            <input
              type="file"
              accept="application/pdf"
              className="input"
              onChange={(e) => setP2ResultFile(e.target.files?.[0] || null)}
            />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
          <button
            type="submit"
            className="btn"
            disabled={creating}
            style={{ padding: "10px 20px", fontSize: 14, fontWeight: 800 }}
          >
            {creating ? "PDF 업로드 및 생성 중..." : "+ 위험성평가 공유 회차 생성"}
          </button>
        </div>
      </form>

      {/* 2. 선택된 회차 운영 관리 · QR/링크 공유 · PDF 교체 */}
      {loading ? (
        <div className="card">회차 정보를 불러오는 중...</div>
      ) : !currentCampaign ? (
        <div className="card">
          <div className="empty">
            등록된 위험성평가 공유 회차가 없습니다. 위 폼에서 첫 회차를 등록해 주세요.
          </div>
        </div>
      ) : (
        <>
          <div className="card no-print">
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
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <b style={{ fontSize: 15 }}>조회·관리 회차:</b>
                <select
                  className="input"
                  style={{ width: "auto", minWidth: 260, fontWeight: 800 }}
                  value={selectedCampaignId}
                  onChange={(e) => setSelectedCampaignId(e.target.value)}
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.eval_type}] {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                className="btn secondary"
                style={{ color: "#dc2626", fontSize: 12.5 }}
                onClick={handleDeleteCampaign}
              >
                회차 삭제
              </button>
            </div>

            {/* 서명 단계 제어 버튼 (통합 1회 / 1차 위평 / 2차 개선결과 / 마감) */}
            <div
              style={{
                padding: 12,
                borderRadius: 10,
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                marginBottom: 14,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>
                현재 근로자 서명 단계 전환 (링크·QR 변경 없이 즉시 반영):
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={
                    currentCampaign.sign_mode === "combined" &&
                    currentCampaign.active_stage === "both"
                      ? "btn"
                      : "btn secondary"
                  }
                  style={{ fontSize: 12.5, padding: "7px 12px" }}
                  onClick={() => handleChangeStage("combined", "both")}
                >
                  통합 1회 서명 (위평+개선결과 동시)
                </button>
                <button
                  type="button"
                  className={
                    currentCampaign.sign_mode === "split" &&
                    currentCampaign.active_stage === "eval"
                      ? "btn"
                      : "btn secondary"
                  }
                  style={{ fontSize: 12.5, padding: "7px 12px" }}
                  onClick={() => handleChangeStage("split", "eval")}
                >
                  분할 1차: 위험성평가 수립 서명중
                </button>
                <button
                  type="button"
                  className={
                    currentCampaign.sign_mode === "split" &&
                    currentCampaign.active_stage === "result"
                      ? "btn"
                      : "btn secondary"
                  }
                  style={{ fontSize: 12.5, padding: "7px 12px" }}
                  onClick={() => handleChangeStage("split", "result")}
                >
                  분할 2차: 개선결과 서명중
                </button>
                <button
                  type="button"
                  className={
                    currentCampaign.active_stage === "closed"
                      ? "btn"
                      : "btn secondary"
                  }
                  style={{
                    fontSize: 12.5,
                    padding: "7px 12px",
                    background:
                      currentCampaign.active_stage === "closed"
                        ? "#dc2626"
                        : undefined,
                  }}
                  onClick={() =>
                    handleChangeStage(currentCampaign.sign_mode, "closed")
                  }
                >
                  서명 마감
                </button>
              </div>
            </div>

            {/* 근로자 비로그인 공유 링크 & QR코드 3종 (통합 / 1공장 전용 / 2공장 전용) */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 12,
                marginBottom: 16,
              }}
            >
              {[
                {
                  label: "통합 공유 (1·2공장 선택형)",
                  url: unifiedLink,
                  qr: qrUnified,
                  file: `${currentCampaign.title}_통합QR.png`,
                },
                {
                  label: "광양 1공장 전용 게시용",
                  url: plant1Link,
                  qr: qrPlant1,
                  file: `${currentCampaign.title}_1공장QR.png`,
                },
                {
                  label: "광양 2공장 전용 게시용",
                  url: plant2Link,
                  qr: qrPlant2,
                  file: `${currentCampaign.title}_2공장QR.png`,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    border: "1px solid #cbd5e1",
                    borderRadius: 10,
                    padding: 12,
                    textAlign: "center",
                    background: "#ffffff",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 13.5, marginBottom: 6 }}>
                    {item.label}
                  </div>
                  {item.qr && (
                    <img
                      src={item.qr}
                      alt={item.label}
                      style={{
                        width: 140,
                        height: 140,
                        margin: "0 auto 8px auto",
                        display: "block",
                        border: "1px solid #e2e8f0",
                        borderRadius: 6,
                      }}
                    />
                  )}
                  <div
                    style={{
                      display: "flex",
                      gap: 6,
                      justifyContent: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: "6px 10px", fontSize: 12 }}
                      onClick={() => copyLink(item.url, item.label)}
                    >
                      링크 복사
                    </button>
                    {item.qr && (
                      <a
                        href={item.qr}
                        download={item.file}
                        className="btn secondary"
                        style={{
                          padding: "6px 10px",
                          fontSize: 12,
                          textDecoration: "none",
                        }}
                      >
                        QR 저장
                      </a>
                    )}
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn secondary"
                      style={{
                        padding: "6px 10px",
                        fontSize: 12,
                        textDecoration: "none",
                      }}
                    >
                      열어보기
                    </a>
                  </div>
                </div>
              ))}
            </div>

            {/* 4개 PDF 파일 개별 등록/교체 */}
            <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
              공장별 첨부 PDF 파일 관리 (개별 추가 및 교체 가능):
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                gap: 10,
              }}
            >
              {[
                {
                  slot: "plant1_eval" as const,
                  title: "광양 1공장 — 위험성평가서",
                  url: currentCampaign.plant1_eval_url,
                  name: currentCampaign.plant1_eval_name,
                },
                {
                  slot: "plant1_result" as const,
                  title: "광양 1공장 — 개선결과서",
                  url: currentCampaign.plant1_result_url,
                  name: currentCampaign.plant1_result_name,
                },
                {
                  slot: "plant2_eval" as const,
                  title: "광양 2공장 — 위험성평가서",
                  url: currentCampaign.plant2_eval_url,
                  name: currentCampaign.plant2_eval_name,
                },
                {
                  slot: "plant2_result" as const,
                  title: "광양 2공장 — 개선결과서",
                  url: currentCampaign.plant2_result_url,
                  name: currentCampaign.plant2_result_name,
                },
              ].map((doc) => (
                <div
                  key={doc.slot}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                    padding: 10,
                    background: "#f8fafc",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 4,
                    }}
                  >
                    <b style={{ fontSize: 13 }}>{doc.title}</b>
                    {doc.url ? (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: 12, color: "#1d4ed8", fontWeight: 700 }}
                      >
                        원본 확인
                      </a>
                    ) : (
                      <span style={{ fontSize: 11.5, color: "#94a3b8" }}>미등록</span>
                    )}
                  </div>
                  <div
                    className="muted"
                    style={{
                      fontSize: 12,
                      marginBottom: 6,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {doc.name || "첨부된 파일 없음"}
                  </div>
                  <input
                    type="file"
                    accept="application/pdf"
                    disabled={uploadingSlot === doc.slot}
                    style={{ fontSize: 12, width: "100%" }}
                    onChange={(e) =>
                      handleReplacePdf(doc.slot, e.target.files?.[0] || null)
                    }
                  />
                </div>
              ))}
            </div>
          </div>

<MissingWorkersPanel
            title="위험성평가"
            campaignTitle={currentCampaign.title}
            stageLabel={
              currentCampaign.sign_mode === "split" &&
              currentCampaign.active_stage === "eval"
                ? "분할 1차 (위험성평가 수립 서명 기준)"
                : currentCampaign.sign_mode === "split" &&
                  currentCampaign.active_stage === "result"
                ? "분할 2차 (개선결과 서명 기준)"
                : currentCampaign.active_stage === "closed"
                ? "서명 마감 (전체 서명 기준)"
                : "통합 서명 기준"
            }
            accentColor="#1d4ed8"
            signedEntries={signatures
              .filter((s) => {
                if (currentCampaign.sign_mode === "split") {
                  if (currentCampaign.active_stage === "eval") {
                    return Boolean(s.eval_signed_at);
                  }
                  if (currentCampaign.active_stage === "result") {
                    return Boolean(s.result_signed_at);
                  }
                }
                return Boolean(s.eval_signed_at || s.result_signed_at);
              })
              .map((s) => ({
                plant: s.plant,
                company_name: s.company_name,
                line_name: s.line_name,
                worker_name: s.worker_name,
              }))}
            onRosterNotice={(msg) => setNotice(msg)}
          />

          {/* 3. 근로자 열람 및 전자서명 현황 + A4 증빙 확인서 인쇄 */}
          <div className="card no-print">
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
                <h2 style={{ margin: 0, fontSize: 17 }}>
                  ✍️ 근로자 위험성평가 열람·서명 현황 (총 {signatures.length}명)
                </h2>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                  광양 1공장: <b>{p1Count}명</b> · 광양 2공장: <b>{p2Count}명</b>
                </div>
              </div>

<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn"
                  style={{
                    fontWeight: 800,
                    background: "#15803d",
                    borderColor: "#15803d",
                  }}
                  onClick={handleDownloadExcel}
                >
                  📥 엑셀 다운로드 ({filteredSignatures.length}명)
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ fontWeight: 800 }}
                  onClick={() => setShowPrintModal(true)}
                >
                  🖨️ A4 주지·공유 확인서 인쇄 / PDF 저장
                </button>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
                marginBottom: 12,
              }}
            >
              <select
                className="input"
                style={{ width: 130, padding: "6px 8px", fontSize: 13 }}
                value={filterPlant}
                onChange={(e) => setFilterPlant(e.target.value)}
              >
                <option value="전체">전체 공장</option>
                <option value="광양 1공장">광양 1공장</option>
                <option value="광양 2공장">광양 2공장</option>
              </select>

              <select
                className="input"
                style={{ width: 130, padding: "6px 8px", fontSize: 13 }}
                value={filterCompany}
                onChange={(e) => setFilterCompany(e.target.value)}
              >
                <option value="전체">전체 업체</option>
                {Array.from(
                  new Set([
                    "동아스틸",
                    "다인스틸",
                    "나로스틸",
                    "세현스틸",
                    "에스로지스",
                    ...signatures.map((s) => s.company_name),
                  ])
                ).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <input
                className="input"
                style={{ width: 180, padding: "6px 10px", fontSize: 13 }}
                placeholder="성명 또는 라인 검색"
                value={searchWorker}
                onChange={(e) => setSearchWorker(e.target.value)}
              />
            </div>

<div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>공장</th>
                    <th>소속 업체</th>
                    <th>라인/파트</th>
                    <th>성명</th>
                    <th>위험성평가 확인일시</th>
                    <th>개선결과 확인일시</th>
                    <th>서명</th>
                    <th>관리</th>
                  </tr>
                </thead>
<tbody>
                  {filteredSignatures.map((row) => {
                    const sigImg =
                      row.result_signature_data || row.eval_signature_data;

                    return (
                      <tr key={row.id}>
                        <td>
                          <span
                            className="pill"
                            style={{
                              background:
                                row.plant === "광양 1공장"
                                  ? "#eff6ff"
                                  : "#f0fdf4",
                              color:
                                row.plant === "광양 1공장"
                                  ? "#1d4ed8"
                                  : "#15803d",
                            }}
                          >
                            {row.plant}
                          </span>
                        </td>
                        <td>
                          <b>{row.company_name}</b>
                        </td>
                        <td>{row.line_name || "-"}</td>
                        <td>
                          <b>{row.worker_name}</b>
                        </td>
                        <td style={{ fontSize: 12 }}>
                          {row.eval_signed_at ? (
                            <span className="pill ok">
                              {formatDateOnlyKo(row.eval_signed_at)}
                            </span>
                          ) : (
                            <span className="pill wait">미서명</span>
                          )}
                        </td>
                        <td style={{ fontSize: 12 }}>
                          {row.result_signed_at ? (
                            <span className="pill ok">
                              {formatDateOnlyKo(row.result_signed_at)}
                            </span>
                          ) : (
                            <span className="pill wait">미서명</span>
                          )}
                        </td>
                        <td>
                          {sigImg ? (
                            <img
                              src={sigImg}
                              alt="서명"
                              style={{
                                height: 28,
                                maxWidth: 80,
                                objectFit: "contain",
                                background: "#fff",
                                border: "1px solid #e2e8f0",
                              }}
                            />
                          ) : (
                            "-"
                          )}
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 4 }}>
                            <button
                              type="button"
                              className="btn secondary"
                              style={{
                                padding: "4px 8px",
                                fontSize: 11.5,
                                background: "#fffbeb",
                                color: "#b45309",
                                borderColor: "#fcd34d",
                                fontWeight: 700,
                              }}
                              onClick={() => openEditSignatureModal(row)}
                            >
                              ✏️ 수정
                            </button>
                            <button
                              type="button"
                              className="btn secondary"
                              style={{
                                padding: "4px 8px",
                                fontSize: 11.5,
                                color: "#dc2626",
                              }}
                              onClick={() => handleDeleteSignature(row)}
                            >
                              삭제
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredSignatures.length === 0 && (
                    <tr>
                      <td colSpan={8} className="empty">
                        조건에 해당하는 서명 기록이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3-2. 근로자 서명 내역 전체 수정 모달 */}
          {editingSigRow && (
            <div
              className="no-print"
              onClick={() => setEditingSigRow(null)}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.65)",
                zIndex: 1250,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
                overflowY: "auto",
              }}
            >
              <form
                className="card"
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleSaveSignatureEdit}
                style={{
                  maxWidth: 540,
                  width: "100%",
                  background: "#ffffff",
                  borderRadius: 14,
                  padding: 20,
                  maxHeight: "92vh",
                  overflowY: "auto",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingBottom: 10,
                    marginBottom: 14,
                    borderBottom: "1px solid #e2e8f0",
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16.5 }}>
                      ✏️ 근로자 위험성평가 서명 내역 수정
                    </h3>
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      공장, 소속 업체, 라인/파트, 성명, 확인일자 및 서명을 모두 수정할 수 있습니다.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ padding: "5px 10px", fontSize: 12 }}
                    onClick={() => setEditingSigRow(null)}
                  >
                    닫기
                  </button>
                </div>

                <div className="formgrid">
                  <div className="field">
                    <label>대상 공장 *</label>
                    <select
                      className="input"
                      value={editSigPlant}
                      onChange={(e) => {
const nextPlant = e.target.value as
                          | "광양 1공장"
                          | "광양 2공장";
                        setEditSigPlant(nextPlant);
                        if (nextPlant === "광양 1공장" && editSigCompany === "나로스틸") {
                          setEditSigCompany("동아스틸");
                        }
                        setEditSigLine("");
                        setEditSigCustomLine("");
                      }}
                    >
                      <option value="광양 1공장">광양 1공장</option>
                      <option value="광양 2공장">광양 2공장</option>
                    </select>
                  </div>

                  <div className="field">
                    <label>근로자 성명 *</label>
                    <input
                      className="input"
                      value={editSigWorkerName}
                      onChange={(e) => setEditSigWorkerName(e.target.value)}
                      placeholder="근로자 성명"
                    />
                  </div>
                </div>

                <div className="formgrid" style={{ marginTop: 8 }}>
                  <div className="field">
                    <label>소속 업체 *</label>
                    <select
                      className="input"
                      value={editSigCompany}
                      onChange={(e) => {
                        setEditSigCompany(e.target.value);
                        setEditSigLine("");
                        setEditSigCustomLine("");
                      }}
                    >
{ADMIN_COMPANIES.filter(
                        (c) => !(editSigPlant === "광양 1공장" && c === "나로스틸")
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="직접입력">직접입력</option>
                    </select>
                    {editSigCompany === "직접입력" && (
                      <input
                        className="input"
                        style={{ marginTop: 6 }}
                        placeholder="업체명 직접 입력"
                        value={editSigCustomCompany}
                        onChange={(e) =>
                          setEditSigCustomCompany(e.target.value)
                        }
                      />
                    )}
                  </div>

                  <div className="field">
                    <label>세부 라인 / 파트</label>
                    <select
                      className="input"
                      value={editSigLine}
                      onChange={(e) => {
                        setEditSigLine(e.target.value);
                        if (e.target.value !== "직접입력") {
                          setEditSigCustomLine("");
                        }
                      }}
                    >
                      <option value="">선택안함</option>
                      {(editSigCompany === "직접입력"
                        ? []
                        : ADMIN_PLANT_LINES[editSigPlant]?.[editSigCompany] ||
                          []
                      ).map((ln) => (
                        <option key={ln} value={ln}>
                          {ln}
                        </option>
                      ))}
                      <option value="직접입력">직접입력</option>
                    </select>
                    {editSigLine === "직접입력" && (
                      <input
                        className="input"
                        style={{ marginTop: 6 }}
                        placeholder="라인 또는 부서명 직접 입력"
                        value={editSigCustomLine}
                        onChange={(e) => setEditSigCustomLine(e.target.value)}
                      />
                    )}
                  </div>
                </div>

                <div className="formgrid" style={{ marginTop: 8 }}>
                  <div className="field">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 4,
                      }}
                    >
                      <label style={{ margin: 0 }}>위험성평가 확인일자</label>
                      {editEvalDate && (
                        <button
                          type="button"
                          onClick={() => setEditEvalDate("")}
                          style={{
                            fontSize: 11,
                            color: "#dc2626",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontWeight: 700,
                          }}
                        >
                          미서명으로 비우기
                        </button>
                      )}
                    </div>
                    <input
                      type="date"
                      className="input"
                      value={editEvalDate}
                      onChange={(e) => setEditEvalDate(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 4,
                      }}
                    >
                      <label style={{ margin: 0 }}>개선결과 확인일자</label>
                      {editResultDate && (
                        <button
                          type="button"
                          onClick={() => setEditResultDate("")}
                          style={{
                            fontSize: 11,
                            color: "#dc2626",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontWeight: 700,
                          }}
                        >
                          미서명으로 비우기
                        </button>
                      )}
                    </div>
                    <input
                      type="date"
                      className="input"
                      value={editResultDate}
                      onChange={(e) => setEditResultDate(e.target.value)}
                    />
                  </div>
                </div>

                {/* 전자서명 유지 / 다시 그리기 / 삭제 */}
                <div className="field" style={{ marginTop: 10 }}>
                  <label>전자서명 관리</label>
                  <div
                    style={{
                      display: "flex",
                      gap: 6,
                      flexWrap: "wrap",
                      marginBottom: 8,
                    }}
                  >
                    <button
                      type="button"
                      className={
                        editSigAction === "keep" ? "btn" : "btn secondary"
                      }
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={() => setEditSigAction("keep")}
                    >
                      기존 서명 유지
                    </button>
                    <button
                      type="button"
                      className={
                        editSigAction === "redraw" ? "btn" : "btn secondary"
                      }
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={() => {
                        setEditSigAction("redraw");
                        setHasEditStroke(false);
                      }}
                    >
                      ✍️ 서명 다시 그리기
                    </button>
                    <button
                      type="button"
                      className={
                        editSigAction === "clear" ? "btn" : "btn secondary"
                      }
                      style={{
                        padding: "5px 10px",
                        fontSize: 12,
                        background:
                          editSigAction === "clear" ? "#dc2626" : undefined,
                        borderColor:
                          editSigAction === "clear" ? "#dc2626" : undefined,
                      }}
                      onClick={() => setEditSigAction("clear")}
                    >
                      서명 지우기
                    </button>
                  </div>

                  {editSigAction === "keep" && (
                    <div
                      style={{
                        border: "1px solid #e2e8f0",
                        borderRadius: 8,
                        padding: 10,
                        background: "#f8fafc",
                        textAlign: "center",
                      }}
                    >
                      {editingSigRow.result_signature_data ||
                      editingSigRow.eval_signature_data ? (
                        <img
                          src={
                            editingSigRow.result_signature_data ||
                            editingSigRow.eval_signature_data
                          }
                          alt="기존 서명"
                          style={{
                            maxHeight: 60,
                            objectFit: "contain",
                            background: "#ffffff",
                            border: "1px solid #cbd5e1",
                            borderRadius: 6,
                            padding: 4,
                          }}
                        />
                      ) : (
                        <span className="muted" style={{ fontSize: 12.5 }}>
                          등록된 서명 이미지가 없습니다.
                        </span>
                      )}
                    </div>
                  )}

                  {editSigAction === "redraw" && (
                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          marginBottom: 4,
                        }}
                      >
                        <button
                          type="button"
                          className="btn secondary"
                          style={{ padding: "3px 8px", fontSize: 11.5 }}
                          onClick={clearEditCanvas}
                        >
                          캔버스 지우기
                        </button>
                      </div>
                      <div
                        style={{
                          border: "1.5px solid #94a3b8",
                          borderRadius: 8,
                          background: "#ffffff",
                          overflow: "hidden",
                        }}
                      >
                        <canvas
                          ref={editCanvasRef}
                          style={{
                            width: "100%",
                            height: 120,
                            display: "block",
                            touchAction: "none",
                            cursor: "crosshair",
                          }}
                          onMouseDown={startEditDraw}
                          onMouseMove={moveEditDraw}
                          onMouseUp={endEditDraw}
                          onMouseLeave={endEditDraw}
                          onTouchStart={startEditDraw}
                          onTouchMove={moveEditDraw}
                          onTouchEnd={endEditDraw}
                        />
                      </div>
                    </div>
                  )}

                  {editSigAction === "clear" && (
                    <div
                      style={{
                        border: "1px solid #fecaca",
                        borderRadius: 8,
                        padding: 10,
                        background: "#fef2f2",
                        color: "#b91c1c",
                        fontSize: 12.5,
                        textAlign: "center",
                      }}
                    >
                      저장 시 기존 서명 이미지가 삭제됩니다.
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                  <button
                    type="submit"
                    className="btn"
                    style={{ flex: 1, fontWeight: 800 }}
                    disabled={savingSigEdit}
                  >
                    {savingSigEdit ? "저장 중..." : "💾 수정 내용 저장"}
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setEditingSigRow(null)}
                  >
                    취소
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4. A4 감독 제출용 주지·공유 확인서 인쇄 모달 */}
          {showPrintModal && (
            <div
              className="risk-print-backdrop"
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.72)",
                zIndex: 1300,
                overflowY: "auto",
                padding: 16,
              }}
            >
              <style>{`
                @media print {
                  .risk-print-backdrop {
                    position: static !important;
                    inset: auto !important;
                    background: #ffffff !important;
                    padding: 0 !important;
                    overflow: visible !important;
                    height: auto !important;
                    display: block !important;
                  }
                  .risk-print-sheet {
                    max-width: 100% !important;
                    width: 100% !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    border: none !important;
                    border-radius: 0 !important;
                    box-shadow: none !important;
                  }
                  .risk-print-sheet thead {
                    display: table-header-group;
                  }
                  .risk-print-sheet tr {
                    break-inside: avoid;
                    page-break-inside: avoid;
                  }
                }
              `}</style>

              <div
                className="card risk-print-sheet"
                style={{
                  maxWidth: 840,
                  margin: "0 auto",
                  background: "#ffffff",
                  padding: 24,
                }}
              >
                <div
                  className="no-print"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 14,
                    paddingBottom: 10,
                    borderBottom: "1px solid #cbd5e1",
                  }}
                >
                  <button
                    type="button"
                    className="btn"
                    onClick={() => window.print()}
                  >
                    🖨️ A4 인쇄 / PDF 저장 ({filteredSignatures.length}명)
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setShowPrintModal(false)}
                  >
                    닫기
                  </button>
                </div>

                {/* 상단 제목 (결재란 제외) */}
                <div
                  style={{
                    borderBottom: "2px solid #0f172a",
                    paddingBottom: 10,
                    marginBottom: 12,
                  }}
                >
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 19,
                      fontWeight: 900,
                      letterSpacing: 0.5,
                      wordBreak: "keep-all",
                    }}
                  >
                    위험성평가 및 개선결과 근로자 주지·공유 확인서
                  </h2>
                  <div
                    style={{
                      fontSize: 12,
                      color: "#475569",
                      marginTop: 4,
                      wordBreak: "keep-all",
                    }}
                  >
                    산업안전보건법 제36조 및 위험성평가 지침 제13조에 따른 결과 공유·주지 기록
                  </div>
                </div>

                {/* 개요 표 */}
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 12,
                    marginBottom: 12,
                  }}
                >
                  <tbody>
                    <tr>
                      <th
                        style={{
                          border: "1px solid #334155",
                          background: "#f1f5f9",
                          padding: "6px 8px",
                          width: 110,
                        }}
                      >
                        평가 회차명
                      </th>
                      <td style={{ border: "1px solid #334155", padding: "6px 8px" }}>
                        <b>{currentCampaign.title}</b>
                      </td>
                      <th
                        style={{
                          border: "1px solid #334155",
                          background: "#f1f5f9",
                          padding: "6px 8px",
                          width: 110,
                        }}
                      >
                        평가 구분
                      </th>
                      <td style={{ border: "1px solid #334155", padding: "6px 8px" }}>
                        {currentCampaign.eval_type} 위험성평가
                      </td>
                    </tr>
                    <tr>
                      <th
                        style={{
                          border: "1px solid #334155",
                          background: "#f1f5f9",
                          padding: "6px 8px",
                        }}
                      >
                        대상 공장 필터
                      </th>
                      <td style={{ border: "1px solid #334155", padding: "6px 8px" }}>
                        {filterPlant} ({filterCompany})
                      </td>
                      <th
                        style={{
                          border: "1px solid #334155",
                          background: "#f1f5f9",
                          padding: "6px 8px",
                        }}
                      >
                        확인 인원
                      </th>
                      <td style={{ border: "1px solid #334155", padding: "6px 8px" }}>
                        총 <b>{filteredSignatures.length}명</b>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* 근로자 서명부 */}
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 11.5,
                    textAlign: "center",
                  }}
                >
                  <thead>
                    <tr style={{ background: "#f1f5f9" }}>
                      <th style={{ border: "1px solid #334155", padding: 5, width: 38 }}>
                        번호
                      </th>
                      <th style={{ border: "1px solid #334155", padding: 5, width: 85 }}>
                        대상 공장
                      </th>
                      <th style={{ border: "1px solid #334155", padding: 5 }}>
                        소속 업체 / 라인
                      </th>
                      <th style={{ border: "1px solid #334155", padding: 5, width: 75 }}>
                        성명
                      </th>
                      <th style={{ border: "1px solid #334155", padding: 5, width: 115 }}>
                        위험성평가 확인일시
                      </th>
                      <th style={{ border: "1px solid #334155", padding: 5, width: 115 }}>
                        개선결과 확인일시
                      </th>
                      <th style={{ border: "1px solid #334155", padding: 5, width: 85 }}>
                        전자서명
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSignatures.map((row, idx) => {
                      const sigImg =
                        row.result_signature_data || row.eval_signature_data;
                      return (
                        <tr key={row.id}>
                          <td style={{ border: "1px solid #334155", padding: 4 }}>
                            {idx + 1}
                          </td>
                          <td style={{ border: "1px solid #334155", padding: 4 }}>
                            {row.plant}
                          </td>
                          <td style={{ border: "1px solid #334155", padding: 4 }}>
                            {row.company_name}
                            {row.line_name ? ` (${row.line_name})` : ""}
                          </td>
                          <td
                            style={{
                              border: "1px solid #334155",
                              padding: 4,
                              fontWeight: 700,
                            }}
                          >
                            {row.worker_name}
                          </td>
                          <td style={{ border: "1px solid #334155", padding: 4 }}>
                            {formatDateOnlyKo(row.eval_signed_at)}
                          </td>
                          <td style={{ border: "1px solid #334155", padding: 4 }}>
                            {formatDateOnlyKo(row.result_signed_at)}
                          </td>
                          <td style={{ border: "1px solid #334155", height: 32 }}>
                            {sigImg ? (
                              <img
                                src={sigImg}
                                alt="서명"
                                style={{
                                  maxHeight: 26,
                                  maxWidth: 75,
                                  objectFit: "contain",
                                }}
                              />
                            ) : (
                              "-"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}