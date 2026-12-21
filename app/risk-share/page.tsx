"use client";

import { useEffect, useRef, useState } from "react";
import { supabase, configured } from "@/lib/supabase";

type PlantOption = "광양 1공장" | "광양 2공장";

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

const COMPANIES = [
  "동아스틸",
  "다인스틸",
  "나로스틸",
  "세현스틸",
  "에스로지스",
];

const PLANT_COMPANY_LINES: Record<PlantOption, Record<string, string[]>> = {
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

const PLANT_EVAL_BOOKMARKS: Record<
  PlantOption,
  { label: string; page: number }[]
> = {
  "광양 1공장": [
    { label: "P5", page: 1 },
    { label: "SL2", page: 6 },
    { label: "SCP1", page: 10 },
    { label: "1출하", page: 13 },
    { label: "품질", page: 16 },
    { label: "지게차", page: 18 },
    { label: "1공무", page: 20 },
  ],
  "광양 2공장": [
    { label: "P9,P10", page: 1 },
    { label: "P1,P7,P8,C1", page: 6 },
    { label: "SL5", page: 11 },
    { label: "SCP2", page: 14 },
    { label: "2출하", page: 16 },
    { label: "지게차", page: 19 },
    { label: "품질", page: 21 },
    { label: "2공무", page: 23 },
  ],
};

declare global {
  interface Window {
    pdfjsLib?: any;
  }
}

function loadPdfJsFromCdn(): Promise<any> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("브라우저 환경이 아닙니다."));
      return;
    }
    if (window.pdfjsLib) {
      resolve(window.pdfjsLib);
      return;
    }
    const existing = document.querySelector('script[data-pdfjs="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.pdfjsLib));
      existing.addEventListener("error", () =>
        reject(new Error("PDF 뷰어 스크립트 로드 실패"))
      );
      return;
    }
    const script = document.createElement("script");
    script.src =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.async = true;
    script.dataset.pdfjs = "true";
    script.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(window.pdfjsLib);
      } else {
        reject(new Error("PDF 뷰어 초기화 실패"));
      }
    };
    script.onerror = () =>
      reject(new Error("PDF 뷰어를 불러오지 못했습니다."));
    document.head.appendChild(script);
  });
}

export default function RiskShareWorkerPage() {
const [campaigns, setCampaigns] = useState<RiskCampaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [invalidCampaignLink, setInvalidCampaignLink] = useState(false);

const [lockedPlant, setLockedPlant] = useState<PlantOption | null>(null);
  const [selectedPlant, setSelectedPlant] = useState<PlantOption | null>(null);  const [companySelect, setCompanySelect] = useState<string>("");
  const [customCompany, setCustomCompany] = useState<string>("");
  const [lineSelect, setLineSelect] = useState<string>("");
  const [customLine, setCustomLine] = useState<string>("");
  const [workerName, setWorkerName] = useState<string>("");

  // 열람 확인 상태 (공장별 관리)
  const [viewedDocs, setViewedDocs] = useState<Record<string, boolean>>({});

// PDF 미리보기 팝업 상태
  const [previewModal, setPreviewModal] = useState<{
    docKey: string;
    title: string;
    fileName: string;
    url: string;
    docType: "eval" | "result";
    plant: PlantOption;
  } | null>(null);
  const [pdfZoom, setPdfZoom] = useState<number>(1);
  const [pdfRendering, setPdfRendering] = useState<boolean>(false);
  const [pdfPageInfo, setPdfPageInfo] = useState<string>("");
  const [pdfRenderError, setPdfRenderError] = useState<string>("");
  const [activeBookmarkPage, setActiveBookmarkPage] = useState<number | null>(
    null
  );
  const pendingTargetPageRef = useRef<number | null>(null);
  const pdfContainerRef = useRef<HTMLDivElement | null>(null);

  function jumpToPdfPage(targetPage: number) {
    setActiveBookmarkPage(targetPage);
    pendingTargetPageRef.current = targetPage;
    const container = pdfContainerRef.current;
    if (!container) return;
    const targetEl = container.querySelector(
      `[data-page-number="${targetPage}"]`
    ) as HTMLElement | null;
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      pendingTargetPageRef.current = null;
    }
  }

  // 전자서명 캔버스 상태
  const signCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const [hasSignedStroke, setHasSignedStroke] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [completedReceipt, setCompletedReceipt] = useState<{
    campaignTitle: string;
    plant: PlantOption;
    companyName: string;
    lineName: string;
    workerName: string;
    modeLabel: string;
    signedAt: string;
  } | null>(null);

  useEffect(() => {
    async function initLoad() {
      if (!configured) {
        setLoading(false);
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const qId = params.get("id") || "";
      const qPlant = params.get("plant") || "";

if (qPlant === "2" || qPlant === "광양 2공장") {
        setLockedPlant("광양 2공장");
        setSelectedPlant("광양 2공장");
      } else if (qPlant === "1" || qPlant === "광양 1공장") {
        setLockedPlant("광양 1공장");
        setSelectedPlant("광양 1공장");
      } else {
        setLockedPlant(null);
        setSelectedPlant(null);
      }

      const { data } = await supabase
        .from("risk_assessment_campaigns")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      const list = (data || []) as RiskCampaign[];
      setCampaigns(list);

if (qId) {
        if (list.some((c) => c.id === qId)) {
          setSelectedCampaignId(qId);
        } else {
          setInvalidCampaignLink(true);
          setSelectedCampaignId("");
        }
      } else if (list.length > 0) {
        const openCampaign = list.find((c) => c.active_stage !== "closed");
        setSelectedCampaignId(openCampaign ? openCampaign.id : list[0].id);
      }
      setLoading(false);
    }
    initLoad();
  }, []);

  const currentCampaign =
    campaigns.find((c) => c.id === selectedCampaignId) || null;

  // PDF.js 렌더링 효과
  useEffect(() => {
    let cancelled = false;
    async function renderPdfPages() {
      if (!previewModal || !pdfContainerRef.current) return;
      const container = pdfContainerRef.current;
      container.innerHTML = "";
      setPdfRendering(true);
      setPdfRenderError("");
      setPdfPageInfo("PDF 문서를 불러오는 중...");

      try {
        const pdfjsLib = await loadPdfJsFromCdn();
        const loadingTask = pdfjsLib.getDocument({
          url: previewModal.url,
          cMapUrl: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/",
          cMapPacked: true,
        });
        const pdf = await loadingTask.promise;
        if (cancelled) return;

        const numPages = pdf.numPages;
        const baseWidth = Math.max(280, container.clientWidth - 16);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= numPages; pageNum++) {
          if (cancelled) return;
          setPdfPageInfo(`페이지 렌더링 중 (${pageNum} / ${numPages})`);
          const page = await pdf.getPage(pageNum);
          const unscaledViewport = page.getViewport({ scale: 1 });
          const scale = (baseWidth / unscaledViewport.width) * pdfZoom;
          const viewport = page.getViewport({ scale });

const pageWrapper = document.createElement("div");
          pageWrapper.dataset.pageNumber = String(pageNum);
          pageWrapper.style.marginBottom = "12px";
          pageWrapper.style.background = "#ffffff";
          pageWrapper.style.borderRadius = "6px";
          pageWrapper.style.boxShadow = "0 1px 4px rgba(0,0,0,0.16)";
          pageWrapper.style.overflow = "hidden";
          pageWrapper.style.display = "inline-block";

          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.style.display = "block";

          const label = document.createElement("div");
          label.textContent = `${pageNum} / ${numPages} 페이지`;
          label.style.fontSize = "11px";
          label.style.color = "#475569";
          label.style.background = "#f1f5f9";
          label.style.padding = "4px 8px";
          label.style.textAlign = "center";

pageWrapper.appendChild(canvas);
          pageWrapper.appendChild(label);
          container.appendChild(pageWrapper);

          if (pendingTargetPageRef.current === pageNum) {
            pageWrapper.scrollIntoView({ behavior: "smooth", block: "start" });
            pendingTargetPageRef.current = null;
          }

          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            await page.render({ canvasContext: ctx, viewport }).promise;
          }
        }

        if (!cancelled) {
          setPdfPageInfo(`총 ${numPages}페이지 (손가락으로 확대/스크롤 가능)`);
          setViewedDocs((prev) => ({ ...prev, [previewModal.docKey]: true }));
        }
      } catch (err) {
        if (!cancelled) {
          setPdfRenderError(
            err instanceof Error
              ? err.message
              : "PDF 미리보기를 표시할 수 없습니다."
          );
          setPdfPageInfo("");
          setViewedDocs((prev) => ({ ...prev, [previewModal.docKey]: true }));
        }
      } finally {
        if (!cancelled) {
          setPdfRendering(false);
        }
      }
    }

    renderPdfPages();
    return () => {
      cancelled = true;
    };
  }, [previewModal, pdfZoom]);

  // 서명 캔버스 초기화
  useEffect(() => {
    const canvas = signCanvasRef.current;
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
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = "#0f172a";
      }
    }
  }, [currentCampaign, selectedPlant, completedReceipt]);

  function getCanvasPos(
    e:
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>
  ) {
    const canvas = signCanvasRef.current!;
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

  function startDraw(
    e:
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>
  ) {
    const canvas = signCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    isDrawingRef.current = true;
    const { x, y } = getCanvasPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function moveDraw(
    e:
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>
  ) {
    if (!isDrawingRef.current) return;
    const canvas = signCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCanvasPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasSignedStroke(true);
  }

  function endDraw() {
    isDrawingRef.current = false;
  }

  function clearSignature() {
    const canvas = signCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignedStroke(false);
  }

  if (!configured) {
    return (
      <main className="shell">
        <div className="card">
          <h2>시스템 연결 설정이 필요합니다.</h2>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="shell" style={{ maxWidth: 640, paddingTop: 40 }}>
        <div className="card" style={{ textAlign: "center", padding: 30 }}>
          위험성평가 공유 자료를 불러오는 중입니다...
        </div>
      </main>
    );
  }

if (!currentCampaign) {
    return (
      <>
        <header className="topbar">
          <div className="brand">
            DOSCO SAFETY SYSTEM
            <small>동아스틸 위험성평가 및 개선결과 근로자 공유·서명</small>
          </div>
        </header>
        <main className="shell" style={{ maxWidth: 640, paddingTop: 40 }}>
          <div className="card" style={{ textAlign: "center", padding: 32 }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>
              {invalidCampaignLink ? "🔒" : "📭"}
            </div>
            <h2 style={{ margin: "0 0 8px 0", color: "#0f172a" }}>
              {invalidCampaignLink
                ? "종료되었거나 접속할 수 없는 링크입니다"
                : "현재 공유 중인 위험성평가 자료가 없습니다"}
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
              {invalidCampaignLink
                ? "해당 위험성평가 회차가 종료·삭제되어 더 이상 접속할 수 없습니다. 추가 확인이 필요한 경우 안전관리자에게 문의해 주세요."
                : "안전관리자가 위험성평가 자료를 등록한 뒤 전달된 링크 또는 QR코드로 다시 접속해 주세요."}
            </p>
          </div>
        </main>
      </>
    );
  }

const isPlant1 = selectedPlant === "광양 1공장";
  const isPlant2 = selectedPlant === "광양 2공장";
  const evalUrl = isPlant1
    ? currentCampaign.plant1_eval_url
    : isPlant2
    ? currentCampaign.plant2_eval_url
    : "";
  const evalName = isPlant1
    ? currentCampaign.plant1_eval_name
    : isPlant2
    ? currentCampaign.plant2_eval_name
    : "";
  const resultUrl = isPlant1
    ? currentCampaign.plant1_result_url
    : isPlant2
    ? currentCampaign.plant2_result_url
    : "";
  const resultName = isPlant1
    ? currentCampaign.plant1_result_name
    : isPlant2
    ? currentCampaign.plant2_result_name
    : "";

const isClosed = currentCampaign.active_stage === "closed";
  const isCombined = currentCampaign.sign_mode === "combined";

  if (isClosed) {
    return (
      <>
        <header className="topbar">
          <div className="brand">
            DOSCO SAFETY SYSTEM
            <small>동아스틸 위험성평가 및 개선결과 근로자 공유·서명</small>
          </div>
        </header>
        <main className="shell" style={{ maxWidth: 640, paddingTop: 40 }}>
          <div className="card" style={{ textAlign: "center", padding: 32 }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>🔒</div>
            <h2 style={{ margin: "0 0 8px 0", color: "#0f172a" }}>
              서명이 마감된 위험성평가 회차입니다
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
              <b>[{currentCampaign.title}]</b>의 근로자 열람 및 전자서명 기간이 종료되어 더 이상 접속할 수 없습니다.
              <br />
              추가 확인이 필요한 경우 안전관리자에게 문의해 주세요.
            </p>
          </div>
        </main>
      </>
    );
  }
  const needEvalView =
    Boolean(selectedPlant) &&
    !isClosed &&
    Boolean(evalUrl) &&
    (isCombined || currentCampaign.active_stage === "eval");
  const needResultView =
    Boolean(selectedPlant) &&
    !isClosed &&
    Boolean(resultUrl) &&
    (isCombined || currentCampaign.active_stage === "result");

  const evalDocKey = `${currentCampaign.id}_${selectedPlant || "none"}_eval`;
  const resultDocKey = `${currentCampaign.id}_${selectedPlant || "none"}_result`;
  const isEvalViewed = Boolean(viewedDocs[evalDocKey]);
  const isResultViewed = Boolean(viewedDocs[resultDocKey]);

  const plantPrefix = isPlant1 ? "p1" : isPlant2 ? "p2" : "none";
  const availableLines =
    !selectedPlant || companySelect === "직접입력"
      ? []
      : PLANT_COMPANY_LINES[selectedPlant]?.[companySelect] || [];

async function verifyCampaignOpenOrLock(
    campaignId: string,
    notifyOnLock = false
  ): Promise<Pick<RiskCampaign, "sign_mode" | "active_stage"> | null> {
    const { data: latest, error } = await supabase
      .from("risk_assessment_campaigns")
      .select("id, is_active, sign_mode, active_stage")
      .eq("id", campaignId)
      .maybeSingle();

    if (error) {
      alert("회차 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      return null;
    }

    if (!latest || !latest.is_active) {
      setPreviewModal(null);
      setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
      setInvalidCampaignLink(true);
      setSelectedCampaignId("");
      if (notifyOnLock) {
        alert("종료되었거나 삭제된 회차입니다. 더 이상 제출할 수 없습니다.");
      }
      return null;
    }

    if (latest.active_stage === "closed") {
      setPreviewModal(null);
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === campaignId
            ? {
                ...c,
                sign_mode: latest.sign_mode as RiskCampaign["sign_mode"],
                active_stage: "closed" as const,
              }
            : c
        )
      );
      if (notifyOnLock) {
        alert("서명이 마감된 회차입니다. 더 이상 제출할 수 없습니다.");
      }
      return null;
    }

    return {
      sign_mode: latest.sign_mode as RiskCampaign["sign_mode"],
      active_stage: latest.active_stage as RiskCampaign["active_stage"],
    };
  }

  async function handleSubmitSignature(e: React.FormEvent) {
    e.preventDefault();
    if (!currentCampaign || submitting) return;

    if (!selectedPlant) {
      alert(
        "먼저 1단계에서 작업 공장(광양 1공장 또는 광양 2공장)을 선택해 주세요."
      );
      return;
    }

    if (isClosed) {
      alert("현재 마감된 위험성평가 공유 회차입니다.");
      return;
    }

    if (!evalUrl && !resultUrl) {
      alert(
        `${selectedPlant}에 등록된 위험성평가 PDF 파일이 아직 없습니다. 관리자에게 문의해 주세요.`
      );
      return;
    }

    if (needEvalView && !isEvalViewed) {
      alert(
        `먼저 [${selectedPlant} 위험성평가 내용] 미리보기 팝업을 열어 내용을 확인해 주세요.`
      );
      return;
    }

    if (needResultView && !isResultViewed) {
      alert(
        `먼저 [${selectedPlant} 개선조치 결과] 미리보기 팝업을 열어 내용을 확인해 주세요.`
      );
      return;
    }

    const resolvedCompany =
      companySelect === "직접입력" ? customCompany.trim() : companySelect;
    if (!resolvedCompany) {
      alert("소속 업체명을 선택하거나 직접 입력해 주세요.");
      return;
    }

    const resolvedLine =
      lineSelect === "직접입력" ? customLine.trim() : lineSelect.trim();

    const trimmedName = workerName.trim();
    if (!trimmedName) {
      alert("근로자 성명을 입력해 주세요.");
      return;
    }

    if (!hasSignedStroke || !signCanvasRef.current) {
      alert("하단 서명란에 손가락 또는 마우스로 서명해 주세요.");
      return;
    }

    const sigDataUrl = signCanvasRef.current.toDataURL("image/png");
    const nowIso = new Date().toISOString();

setSubmitting(true);
    try {
      const latestStatus = await verifyCampaignOpenOrLock(
        currentCampaign.id,
        true
      );
      if (!latestStatus) return;

      if (
        latestStatus.sign_mode !== currentCampaign.sign_mode ||
        latestStatus.active_stage !== currentCampaign.active_stage
      ) {
        setCampaigns((prev) =>
          prev.map((c) =>
            c.id === currentCampaign.id
              ? {
                  ...c,
                  sign_mode: latestStatus.sign_mode,
                  active_stage: latestStatus.active_stage,
                }
              : c
          )
        );
        alert(
          "서명 운영 단계가 변경되었습니다. 화면 내용을 다시 확인한 뒤 제출해 주세요."
        );
        return;
      }

      const { data: existingRow } = await supabase
        .from("risk_assessment_signatures")
        .select("*")
        .eq("campaign_id", currentCampaign.id)
        .eq("plant", selectedPlant)
        .eq("company_name", resolvedCompany)
        .eq("worker_name", trimmedName)
        .maybeSingle();

      const applyEval =
        isCombined || currentCampaign.active_stage === "eval";
      const applyResult =
        isCombined || currentCampaign.active_stage === "result";

      const payload: any = {
        campaign_id: currentCampaign.id,
        plant: selectedPlant,
        company_name: resolvedCompany,
        line_name: resolvedLine || existingRow?.line_name || "",
        worker_name: trimmedName,
        eval_viewed: applyEval
          ? true
          : Boolean(existingRow?.eval_viewed),
        result_viewed: applyResult
          ? true
          : Boolean(existingRow?.result_viewed),
        eval_signed_at: applyEval
          ? nowIso
          : existingRow?.eval_signed_at || null,
        eval_signature_data: applyEval
          ? sigDataUrl
          : existingRow?.eval_signature_data || "",
        result_signed_at: applyResult
          ? nowIso
          : existingRow?.result_signed_at || null,
        result_signature_data: applyResult
          ? sigDataUrl
          : existingRow?.result_signature_data || "",
        updated_at: nowIso,
      };

      if (existingRow?.id) {
        const { error } = await supabase
          .from("risk_assessment_signatures")
          .update(payload)
          .eq("id", existingRow.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase
          .from("risk_assessment_signatures")
          .insert(payload);
        if (error) throw new Error(error.message);
      }

      const modeLabel = isCombined
        ? "위험성평가 + 개선결과 통합 서명 완료"
        : currentCampaign.active_stage === "eval"
        ? "1차 위험성평가 수립 내용 서명 완료"
        : "2차 위험성평가 개선결과 서명 완료";

      setCompletedReceipt({
        campaignTitle: currentCampaign.title,
        plant: selectedPlant,
        companyName: resolvedCompany,
        lineName: resolvedLine,
        workerName: trimmedName,
        modeLabel,
        signedAt: new Date(nowIso).toLocaleString("ko-KR"),
      });
    } catch (err) {
      alert(
        err instanceof Error
          ? "서명 저장 오류: " + err.message
          : "서명 제출 중 오류가 발생했습니다."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="brand">
          DOSCO SAFETY SYSTEM
          <small>동아스틸 위험성평가 및 개선결과 근로자 공유·서명</small>
        </div>
      </header>

      <main className="shell" style={{ maxWidth: 680, paddingTop: 20 }}>
        {/* 회차 안내 배너 */}
        <div
          className="card"
          style={{
            marginBottom: 14,
            borderColor: "#bfdbfe",
            background: "#f8fbff",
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
            <span
              className="pill"
              style={{
                background: "#dbeafe",
                color: "#1e40af",
                fontWeight: 800,
              }}
            >
              {currentCampaign.eval_type} 위험성평가
            </span>
            <span
              className="pill"
              style={{
                background: isClosed
                  ? "#fee2e2"
                  : isCombined
                  ? "#dcfce7"
                  : "#fef3c7",
                color: isClosed
                  ? "#b91c1c"
                  : isCombined
                  ? "#15803d"
                  : "#b45309",
                fontWeight: 800,
              }}
            >
              {isClosed
                ? "서명 마감됨"
                : isCombined
                ? "위평 + 개선결과 통합 1회 서명"
                : currentCampaign.active_stage === "eval"
                ? "1차 위험성평가 내용 공유·서명"
                : "2차 개선조치 결과 공유·서명"}
            </span>
          </div>

          {campaigns.length > 1 ? (
            <select
              className="input"
              style={{ fontWeight: 800, fontSize: 15, marginTop: 4 }}
              value={selectedCampaignId}
              onChange={(e) => {
                setSelectedCampaignId(e.target.value);
                setCompletedReceipt(null);
              }}
            >
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          ) : (
            <h1 style={{ margin: "4px 0 6px 0", fontSize: 19 }}>
              {currentCampaign.title}
            </h1>
          )}

          <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
            소속 공장을 선택한 뒤 <b>미리보기 팝업</b>으로 위험성평가 자료를 열람하시고, 하단에 소속과 성명·서명을 제출해 주세요.
          </p>
        </div>

{/* 1. 공장 선택 (통합 링크: 1·2공장 미체크 표시 / 전용 링크: 해당 공장만 표시·자동 선택) */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 14.5, fontWeight: 800, marginBottom: 10 }}>
            1단계. 작업 공장 선택
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: lockedPlant ? "1fr" : "1fr 1fr",
              gap: 10,
            }}
          >
            {(lockedPlant
              ? [lockedPlant]
              : (["광양 1공장", "광양 2공장"] as PlantOption[])
            ).map((pl) => {
              const active = selectedPlant === pl;
              return (
                <button
                  key={pl}
                  type="button"
                  onClick={() => {
                    setSelectedPlant(pl);
                    setLineSelect("");
                    setCustomLine("");
                    setCompletedReceipt(null);
                  }}
                  style={{
                    padding: "14px 10px",
                    borderRadius: 12,
                    border: active
                      ? "2.5px solid #1d4ed8"
                      : "1.5px solid #cbd5e1",
                    background: active ? "#eff6ff" : "#ffffff",
                    color: active ? "#1e3a8a" : "#334155",
                    fontWeight: 800,
                    fontSize: 15.5,
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <span>🏭 {pl}</span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: active ? "#2563eb" : "#dc2626",
                    }}
                  >
                    {active ? "✓ 선택됨" : "터치하여 선택"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 선택한 공장의 위험성평가 / 개선결과 PDF 미리보기 팝업 */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 14.5, fontWeight: 800, marginBottom: 4 }}>
            2단계.{" "}
            {selectedPlant
              ? `[${selectedPlant}] 자료 열람 확인 (필수)`
              : "자료 열람 확인 (공장 선택 후 표시)"}
          </div>
          <p className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
            {selectedPlant
              ? "버튼을 누르면 별도 다운로드 없이 스마트폰 화면에 PDF 미리보기 팝업이 열립니다."
              : "위 1단계에서 작업 공장을 먼저 선택해 주세요."}
          </p>

          {!selectedPlant ? (
            <div
              style={{
                padding: "18px 12px",
                borderRadius: 10,
                border: "1px dashed #cbd5e1",
                background: "#f8fafc",
                textAlign: "center",
                fontSize: 13,
                color: "#64748b",
              }}
            >
              공장을 선택하시면 해당 공장의 위험성평가 PDF가 표시됩니다.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {/* 위험성평가 내용 PDF 카드 */}
            {(isCombined || currentCampaign.active_stage === "eval" || Boolean(evalUrl)) && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: isEvalViewed
                    ? "1.5px solid #22c55e"
                    : "1.5px solid #93c5fd",
                  background: isEvalViewed ? "#f0fdf4" : "#f8fafc",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <b style={{ fontSize: 14, color: "#0f172a" }}>
                      📄 {selectedPlant} 위험성평가 내용
                    </b>
                    {evalUrl ? (
                      <span
                        className="pill"
                        style={{
                          background: isEvalViewed ? "#dcfce7" : "#fef3c7",
                          color: isEvalViewed ? "#15803d" : "#b45309",
                          fontWeight: 800,
                        }}
                      >
                        {isEvalViewed ? "✓ 열람완료" : "열람 필요"}
                      </span>
                    ) : (
                      <span className="pill wait">미등록</span>
                    )}
                  </div>
                  <div
                    className="muted"
                    style={{
                      fontSize: 12,
                      marginTop: 3,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {evalName || "등록된 위험성평가 PDF가 없습니다."}
                  </div>
                </div>

                {evalUrl && (
                  <button
                    type="button"
                    className="btn"
                    style={{
                      background: isEvalViewed ? "#15803d" : "#1d4ed8",
                      borderColor: isEvalViewed ? "#15803d" : "#1d4ed8",
                      padding: "9px 14px",
                      fontSize: 13,
                      fontWeight: 800,
                      whiteSpace: "nowrap",
                    }}
onClick={async () => {
                      const latestStatus = await verifyCampaignOpenOrLock(
                        currentCampaign.id
                      );
                      if (!latestStatus) return;
                      setPdfZoom(1);
                      setActiveBookmarkPage(null);
                      pendingTargetPageRef.current = null;
                      setPreviewModal({
                        docKey: evalDocKey,
                        title: `${selectedPlant} 위험성평가 내용`,
                        fileName: evalName || "위험성평가서.pdf",
                        url: evalUrl,
                        docType: "eval",
                        plant: selectedPlant,
                      });
                    }}
                  >
                    {isEvalViewed ? "다시 보기" : "미리보기 팝업 열기"}
                  </button>
                )}
              </div>
            )}

            {/* 개선결과 PDF 카드 */}
            {(isCombined || currentCampaign.active_stage === "result") && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: isResultViewed
                    ? "1.5px solid #22c55e"
                    : "1.5px solid #93c5fd",
                  background: isResultViewed ? "#f0fdf4" : "#f8fafc",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <b style={{ fontSize: 14, color: "#0f172a" }}>
                      ✅ {selectedPlant} 위험성평가 개선결과
                    </b>
                    {resultUrl ? (
                      <span
                        className="pill"
                        style={{
                          background: isResultViewed ? "#dcfce7" : "#fef3c7",
                          color: isResultViewed ? "#15803d" : "#b45309",
                          fontWeight: 800,
                        }}
                      >
                        {isResultViewed ? "✓ 열람완료" : "열람 필요"}
                      </span>
                    ) : (
                      <span className="pill wait">미등록</span>
                    )}
                  </div>
                  <div
                    className="muted"
                    style={{
                      fontSize: 12,
                      marginTop: 3,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {resultName || "등록된 개선결과 PDF가 없습니다."}
                  </div>
                </div>

                {resultUrl && (
                  <button
                    type="button"
                    className="btn"
                    style={{
                      background: isResultViewed ? "#15803d" : "#1d4ed8",
                      borderColor: isResultViewed ? "#15803d" : "#1d4ed8",
                      padding: "9px 14px",
                      fontSize: 13,
                      fontWeight: 800,
                      whiteSpace: "nowrap",
                    }}
onClick={async () => {
                      const latestStatus = await verifyCampaignOpenOrLock(
                        currentCampaign.id
                      );
                      if (!latestStatus) return;
                      setPdfZoom(1);
                      setActiveBookmarkPage(null);
                      pendingTargetPageRef.current = null;
                      setPreviewModal({
                        docKey: resultDocKey,
                        title: `${selectedPlant} 위험성평가 개선결과`,
                        fileName: resultName || "위험성평가_개선결과.pdf",
                        url: resultUrl,
                        docType: "result",
                        plant: selectedPlant,
                      });
                    }}
                  >
                    {isResultViewed ? "다시 보기" : "미리보기 팝업 열기"}
                  </button>
)}
              </div>
            )}
            </div>
          )}
        </div>

        {/* 완료 영수증 카드 또는 서명 폼 */}
        {completedReceipt ? (
          <div
            className="card"
            style={{
              border: "2px solid #22c55e",
              background: "#f0fdf4",
              textAlign: "center",
              padding: 24,
            }}
          >
            <div style={{ fontSize: 32, marginBottom: 6 }}>✅</div>
            <h2 style={{ margin: "0 0 6px 0", color: "#15803d" }}>
              {completedReceipt.plant} 열람 및 서명이 완료되었습니다
            </h2>
            <p style={{ margin: "0 0 14px 0", fontSize: 13.5, color: "#166534", fontWeight: 700 }}>
              {completedReceipt.modeLabel}
            </p>
            <div
              style={{
                background: "#ffffff",
                border: "1px solid #bbf7d0",
                borderRadius: 10,
                padding: 12,
                fontSize: 13,
                textAlign: "left",
                lineHeight: 1.7,
                marginBottom: 14,
              }}
            >
              <div>
                <b>평가 회차:</b> {completedReceipt.campaignTitle}
              </div>
              <div>
                <b>대상 공장:</b> {completedReceipt.plant}
              </div>
              <div>
                <b>소속 / 라인:</b> {completedReceipt.companyName}
                {completedReceipt.lineName ? ` (${completedReceipt.lineName})` : ""}
              </div>
              <div>
                <b>근로자 성명:</b> {completedReceipt.workerName}
              </div>
              <div>
                <b>서명 일시:</b> {completedReceipt.signedAt}
              </div>
            </div>
<button
              type="button"
              className="btn secondary"
              style={{ width: "100%", fontWeight: 700 }}
onClick={() => {
                if (!lockedPlant) {
                  setSelectedPlant(null);
                }
                setCompanySelect("");
                setCustomCompany("");
                setLineSelect("");
                setCustomLine("");
                setWorkerName("");
                clearSignature();
                setCompletedReceipt(null);
              }}
            >
              {lockedPlant
                ? `다른 근로자 (${lockedPlant}) 추가 서명하기`
                : "다른 근로자 또는 다른 공장(1·2공장) 추가 서명하기"}
            </button>
          </div>
        ) : (
          <form className="card" onSubmit={handleSubmitSignature}>
            <div style={{ fontSize: 14.5, fontWeight: 800, marginBottom: 10 }}>
              3단계. 소속 입력 및 열람 확인 서명{" "}
              {selectedPlant ? `(${selectedPlant})` : ""}
            </div>

{/* 소속 업체 분산 버튼 선택 */}
            <div className="field">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <label style={{ margin: 0 }}>소속 업체 선택 *</label>
                {!companySelect && (
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#dc2626",
                    }}
                  >
                    ※ 본인 소속 업체를 눌러주세요
                  </span>
                )}
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: "#fffbeb",
                  border: !companySelect
                    ? "1.5px solid #fcd34d"
                    : "1px solid #e2e8f0",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
{[
                  ...COMPANIES.filter(
                    (c) => !(selectedPlant === "광양 1공장" && c === "나로스틸")
                  ),
                  "직접입력",
                ].map((comp) => {
                  const isSelected = companySelect === comp;
                  return (
                    <button
                      key={comp}
                      type="button"
                      onClick={() => {
                        setCompanySelect(comp);
                        setLineSelect("");
                        setCustomLine("");
                        if (comp !== "직접입력") {
                          setCustomCompany("");
                        }
                      }}
                      style={{
                        padding: "9px 15px",
                        borderRadius: 999,
                        border: isSelected
                          ? "2px solid #1d4ed8"
                          : "1.5px solid #cbd5e1",
                        background: isSelected ? "#1d4ed8" : "#ffffff",
                        color: isSelected ? "#ffffff" : "#1e293b",
                        fontWeight: 800,
                        fontSize: 13.5,
                        cursor: "pointer",
                        boxShadow: isSelected
                          ? "0 2px 6px rgba(29, 78, 216, 0.25)"
                          : "none",
                      }}
                    >
                      {isSelected ? `✓ ${comp}` : comp}
                    </button>
                  );
                })}
              </div>

              {companySelect === "직접입력" && (
                <input
                  className="input"
                  style={{ marginTop: 8 }}
                  placeholder="소속 업체명을 직접 입력하세요"
                  value={customCompany}
                  onChange={(e) => setCustomCompany(e.target.value)}
                />
              )}
            </div>

{/* 선택한 업체의 세부 라인 / 파트 버튼 선택 */}
            {companySelect &&
              !(selectedPlant === "광양 1공장" && companySelect === "나로스틸") && (
              <div className="field" style={{ marginTop: 10 }}>
                <label style={{ marginBottom: 8 }}>
                  세부 라인 / 파트 선택{" "}
                  {selectedPlant ? `(${selectedPlant} · ${companySelect})` : ""}
                </label>

                {!selectedPlant ? (
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    위 1단계에서 작업 공장을 선택하시면 해당 업체의 라인 목록이 표시됩니다.
                  </div>
                ) : (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      background: "#f8fafc",
                      border: "1px solid #cbd5e1",
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    {[...availableLines, "직접입력"].map((ln) => {
                      const isLineSelected = lineSelect === ln;
                      return (
                        <button
                          key={`${plantPrefix}-${companySelect}-${ln}`}
                          type="button"
                          onClick={() => {
                            if (isLineSelected) {
                              setLineSelect("");
                              setCustomLine("");
                            } else {
                              setLineSelect(ln);
                              if (ln !== "직접입력") {
                                setCustomLine("");
                              }
                            }
                          }}
                          style={{
                            padding: "8px 14px",
                            borderRadius: 999,
                            border: isLineSelected
                              ? "2px solid #0f766e"
                              : "1.5px solid #cbd5e1",
                            background: isLineSelected ? "#0f766e" : "#ffffff",
                            color: isLineSelected ? "#ffffff" : "#334155",
                            fontWeight: 700,
                            fontSize: 13,
                            cursor: "pointer",
                          }}
                        >
                          {isLineSelected ? `✓ ${ln}` : ln}
                        </button>
                      );
                    })}
                  </div>
                )}

                {lineSelect === "직접입력" && (
                  <input
                    className="input"
                    style={{ marginTop: 8 }}
                    placeholder="세부 라인 또는 부서명을 직접 입력하세요"
                    value={customLine}
                    onChange={(e) => setCustomLine(e.target.value)}
                  />
                )}
              </div>
            )}

            <div className="field" style={{ marginTop: 8 }}>
              <label>근로자 성명 *</label>
              <input
                className="input"
                placeholder="본인 성명을 입력하세요"
                value={workerName}
                onChange={(e) => setWorkerName(e.target.value)}
              />
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <label style={{ margin: 0 }}>본인 전자서명 *</label>
                <button
                  type="button"
                  className="btn secondary"
                  style={{ padding: "4px 10px", fontSize: 12 }}
                  onClick={clearSignature}
                >
                  서명 지우기
                </button>
              </div>

              <div
                style={{
                  border: "1.5px solid #94a3b8",
                  borderRadius: 10,
                  background: "#ffffff",
                  overflow: "hidden",
                }}
              >
                <canvas
                  ref={signCanvasRef}
                  style={{
                    width: "100%",
                    height: 150,
                    display: "block",
                    touchAction: "none",
                    cursor: "crosshair",
                  }}
                  onMouseDown={startDraw}
                  onMouseMove={moveDraw}
                  onMouseUp={endDraw}
                  onMouseLeave={endDraw}
                  onTouchStart={startDraw}
                  onTouchMove={moveDraw}
                  onTouchEnd={endDraw}
                />
              </div>
<div className="muted" style={{ fontSize: 12, marginTop: 5 }}>
                ※ 본인은 <b>{selectedPlant || "선택한 공장"}</b>의 위험성평가 및 감소대책(개선결과) 내용을 열람·숙지하였음을 확인합니다.
              </div>
            </div>

            <button
              type="submit"
              className="btn"
              disabled={submitting || isClosed || !selectedPlant}
              style={{
                width: "100%",
                padding: "13px 16px",
                fontSize: 15.5,
                fontWeight: 800,
                marginTop: 12,
              }}
            >
              {submitting
                ? "서명 저장 중..."
                : selectedPlant
                ? `✍️ ${selectedPlant} 내용 확인 및 서명 제출`
                : "먼저 1단계에서 작업 공장을 선택해 주세요"}
            </button>
          </form>
        )}

        <div className="footer" style={{ marginTop: 28 }}>
          DOSCO SAFETY SYSTEM · 동아스틸(주)
        </div>
      </main>

      {/* 모바일 전용 PDF.js 미리보기 팝업 */}
      {previewModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.85)",
            zIndex: 1200,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* 팝업 상단 툴바 */}
          <div
            style={{
              background: "#0f172a",
              color: "#ffffff",
              padding: "10px 14px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
              borderBottom: "1px solid #334155",
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 14.5, fontWeight: 800 }}>
                {previewModal.title}
              </div>
              <div style={{ fontSize: 11.5, color: "#cbd5e1" }}>
                {pdfPageInfo || previewModal.fileName}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "5px 9px", fontSize: 12 }}
                onClick={() => setPdfZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
              >
                -
              </button>
              <span style={{ fontSize: 12, fontWeight: 700, minWidth: 42, textAlign: "center" }}>
                {Math.round(pdfZoom * 100)}%
              </span>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "5px 9px", fontSize: 12 }}
                onClick={() => setPdfZoom((z) => Math.min(2.25, +(z + 0.25).toFixed(2)))}
              >
                +
              </button>
              <a
                href={previewModal.url}
                target="_blank"
                rel="noreferrer"
                className="btn secondary"
                style={{ padding: "5px 9px", fontSize: 12, textDecoration: "none" }}
              >
                원본 열기
              </a>
            </div>
          </div>

{/* 위험성평가 공정·라인별 페이지 바로가기 바 */}
          {previewModal.docType === "eval" && (
            <div
              style={{
                background: "#1e293b",
                padding: "8px 12px",
                borderBottom: "1px solid #334155",
                display: "flex",
                alignItems: "center",
                gap: 6,
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  color: "#93c5fd",
                  marginRight: 2,
                  whiteSpace: "nowrap",
                }}
              >
                📍 공정 바로가기:
              </span>
              {(PLANT_EVAL_BOOKMARKS[previewModal.plant] || []).map((bm) => {
                const isSelected = activeBookmarkPage === bm.page;
                return (
                  <button
                    key={`${bm.label}-${bm.page}`}
                    type="button"
                    onClick={() => jumpToPdfPage(bm.page)}
                    style={{
                      padding: "5px 9px",
                      borderRadius: 999,
                      border: isSelected
                        ? "1.5px solid #38bdf8"
                        : "1px solid #475569",
                      background: isSelected ? "#0284c7" : "#0f172a",
                      color: "#f8fafc",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {bm.label}{" "}
                    <span style={{ color: "#bae6fd", fontSize: 11 }}>
                      ({bm.page}p)
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* PDF 페이지 스크롤 영역 */}
          <div
            ref={pdfContainerRef}
            style={{
              flex: 1,
              overflow: "auto",
              WebkitOverflowScrolling: "touch",
              padding: "12px 8px",
              textAlign: "center",
              background: "#334155",
            }}
          />

          {pdfRenderError && (
            <div
              style={{
                background: "#fef2f2",
                color: "#b91c1c",
                padding: 14,
                textAlign: "center",
                fontSize: 13,
              }}
            >
              {pdfRenderError}{" "}
              <a
                href={previewModal.url}
                target="_blank"
                rel="noreferrer"
                style={{ fontWeight: 800, textDecoration: "underline" }}
              >
                여기를 눌러 원본 PDF로 열기
              </a>
            </div>
          )}

          {/* 하단 확인 완료 버튼 */}
          <div
            style={{
              background: "#ffffff",
              padding: "10px 14px",
              borderTop: "1px solid #cbd5e1",
              display: "flex",
              gap: 8,
            }}
          >
            <button
              type="button"
              className="btn"
              disabled={pdfRendering}
              style={{
                flex: 1,
                padding: "12px 16px",
                fontSize: 14.5,
                fontWeight: 800,
                background: "#15803d",
                borderColor: "#15803d",
              }}
              onClick={() => {
                setViewedDocs((prev) => ({
                  ...prev,
                  [previewModal.docKey]: true,
                }));
                setPreviewModal(null);
              }}
            >
              ✅ 내용 확인 완료 (닫고 서명하기)
            </button>
          </div>
        </div>
      )}
    </>
  );
}