"use client";

import { useEffect, useRef, useState } from "react";
import { supabase, configured } from "@/lib/supabase";

type PlantOption = "광양 1공장" | "광양 2공장";

type WorkEnvCampaign = {
  id: string;
  title: string;
  measure_type: string;
  plant1_result_url: string;
  plant1_result_name: string;
  plant1_action_url: string;
  plant1_action_name: string;
  plant2_result_url: string;
  plant2_result_name: string;
  plant2_action_url: string;
  plant2_action_name: string;
  is_active: boolean;
  is_closed: boolean;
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

export default function WorkEnvShareWorkerPage() {
const [campaigns, setCampaigns] = useState<WorkEnvCampaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [invalidCampaignLink, setInvalidCampaignLink] = useState(false);

const [lockedPlant, setLockedPlant] = useState<PlantOption | null>(null);
  const [selectedPlant, setSelectedPlant] = useState<PlantOption | null>(null);
const [companySelect, setCompanySelect] = useState<string>("");
  const [customCompany, setCustomCompany] = useState<string>("");
  const [lineSelect, setLineSelect] = useState<string>("");
  const [customLine, setCustomLine] = useState<string>("");
  const [workerName, setWorkerName] = useState<string>("");

  // 열람 확인 상태
  const [viewedDocs, setViewedDocs] = useState<Record<string, boolean>>({});

  // PDF 미리보기 팝업 상태
  const [previewModal, setPreviewModal] = useState<{
    docKey: string;
    title: string;
    fileName: string;
    url: string;
  } | null>(null);
  const [pdfZoom, setPdfZoom] = useState<number>(1);
  const [pdfRendering, setPdfRendering] = useState<boolean>(false);
  const [pdfPageInfo, setPdfPageInfo] = useState<string>("");
  const [pdfRenderError, setPdfRenderError] = useState<string>("");
  const pdfContainerRef = useRef<HTMLDivElement | null>(null);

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
        .from("work_env_campaigns")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      const list = (data || []) as WorkEnvCampaign[];
      setCampaigns(list);

if (qId) {
        if (list.some((c) => c.id === qId)) {
          setSelectedCampaignId(qId);
        } else {
          setInvalidCampaignLink(true);
          setSelectedCampaignId("");
        }
      } else if (list.length > 0) {
        const openCampaign = list.find((c) => !c.is_closed);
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
          cMapUrl:
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/",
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
          작업환경측정 결과 공유 자료를 불러오는 중입니다...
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
            <small>동아스틸 작업환경측정 결과 근로자 공유·서명</small>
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
                : "현재 공유 중인 작업환경측정 결과 자료가 없습니다"}
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
              {invalidCampaignLink
                ? "해당 작업환경측정 회차가 종료·삭제되어 더 이상 접속할 수 없습니다. 추가 확인이 필요한 경우 안전관리자에게 문의해 주세요."
                : "안전관리자가 작업환경측정 결과 자료를 등록한 뒤 전달된 링크 또는 QR코드로 다시 접속해 주세요."}
            </p>
          </div>
        </main>
      </>
    );
  }

const isPlant1 = selectedPlant === "광양 1공장";
  const isPlant2 = selectedPlant === "광양 2공장";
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
  const actionUrl = isPlant1
    ? currentCampaign.plant1_action_url
    : isPlant2
    ? currentCampaign.plant2_action_url
    : "";
  const actionName = isPlant1
    ? currentCampaign.plant1_action_name
    : isPlant2
    ? currentCampaign.plant2_action_name
    : "";

const isClosed = Boolean(currentCampaign.is_closed);

  if (isClosed) {
    return (
      <>
        <header className="topbar">
          <div className="brand">
            DOSCO SAFETY SYSTEM
            <small>동아스틸 작업환경측정 결과 근로자 공유·서명</small>
          </div>
        </header>
        <main className="shell" style={{ maxWidth: 640, paddingTop: 40 }}>
          <div className="card" style={{ textAlign: "center", padding: 32 }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>🔒</div>
            <h2 style={{ margin: "0 0 8px 0", color: "#0f172a" }}>
              서명이 마감된 작업환경측정 회차입니다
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

  const needResultView = Boolean(selectedPlant) && !isClosed && Boolean(resultUrl);
  const needActionView = Boolean(selectedPlant) && !isClosed && Boolean(actionUrl);

  const resultDocKey = `${currentCampaign.id}_${selectedPlant || "none"}_result`;
  const actionDocKey = `${currentCampaign.id}_${selectedPlant || "none"}_action`;
  const isResultViewed = Boolean(viewedDocs[resultDocKey]);
  const isActionViewed = Boolean(viewedDocs[actionDocKey]);

  const plantPrefix = isPlant1 ? "p1" : isPlant2 ? "p2" : "none";
  const availableLines =
    !selectedPlant || companySelect === "직접입력"
      ? []
      : PLANT_COMPANY_LINES[selectedPlant]?.[companySelect] || [];

async function verifyCampaignOpenOrLock(
    campaignId: string,
    notifyOnLock = false
  ): Promise<boolean> {
    const { data: latest, error } = await supabase
      .from("work_env_campaigns")
      .select("id, is_active, is_closed")
      .eq("id", campaignId)
      .maybeSingle();

    if (error) {
      alert("회차 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      return false;
    }

    if (!latest || !latest.is_active) {
      setPreviewModal(null);
      setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
      setInvalidCampaignLink(true);
      setSelectedCampaignId("");
      if (notifyOnLock) {
        alert("종료되었거나 삭제된 회차입니다. 더 이상 제출할 수 없습니다.");
      }
      return false;
    }

    if (latest.is_closed) {
      setPreviewModal(null);
      setCampaigns((prev) =>
        prev.map((c) => (c.id === campaignId ? { ...c, is_closed: true } : c))
      );
      if (notifyOnLock) {
        alert("서명이 마감된 회차입니다. 더 이상 제출할 수 없습니다.");
      }
      return false;
    }

    return true;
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
      alert("현재 마감된 작업환경측정 결과 공유 회차입니다.");
      return;
    }

    if (!resultUrl && !actionUrl) {
      alert(
        `${selectedPlant}에 등록된 작업환경측정 결과 PDF 파일이 아직 없습니다. 관리자에게 문의해 주세요.`
      );
      return;
    }

    if (needResultView && !isResultViewed) {
      alert(
        `먼저 [${selectedPlant} 작업환경측정 결과] 미리보기 팝업을 열어 내용을 확인해 주세요.`
      );
      return;
    }

    if (needActionView && !isActionViewed) {
      alert(
        `먼저 [${selectedPlant} 사후관리·개선결과] 미리보기 팝업을 열어 내용을 확인해 주세요.`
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
      const stillOpen = await verifyCampaignOpenOrLock(
        currentCampaign.id,
        true
      );
      if (!stillOpen) return;

      const { data: existingRow } = await supabase
        .from("work_env_signatures")
        .select("*")
        .eq("campaign_id", currentCampaign.id)
        .eq("plant", selectedPlant)
        .eq("company_name", resolvedCompany)
        .eq("worker_name", trimmedName)
        .maybeSingle();

      const payload = {
        campaign_id: currentCampaign.id,
        plant: selectedPlant,
        company_name: resolvedCompany,
        line_name: resolvedLine || existingRow?.line_name || "",
        worker_name: trimmedName,
        result_viewed: Boolean(resultUrl),
        action_viewed: Boolean(actionUrl),
        signed_at: nowIso,
        signature_data: sigDataUrl,
        updated_at: nowIso,
      };

      if (existingRow?.id) {
        const { error } = await supabase
          .from("work_env_signatures")
          .update(payload)
          .eq("id", existingRow.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase
          .from("work_env_signatures")
          .insert(payload);
        if (error) throw new Error(error.message);
      }

      setCompletedReceipt({
        campaignTitle: currentCampaign.title,
        plant: selectedPlant,
        companyName: resolvedCompany,
        lineName: resolvedLine,
        workerName: trimmedName,
        signedAt: new Date(nowIso).toLocaleDateString("ko-KR"),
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
          <small>동아스틸 작업환경측정 결과 근로자 공유·서명</small>
        </div>
      </header>

      <main className="shell" style={{ maxWidth: 680, paddingTop: 20 }}>
        {/* 회차 안내 배너 */}
        <div
          className="card"
          style={{
            marginBottom: 14,
            borderColor: "#99f6e4",
            background: "#f0fdfa",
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
                background: "#ccfbf1",
                color: "#0f766e",
                fontWeight: 800,
              }}
            >
              🧪 {currentCampaign.measure_type} 작업환경측정
            </span>
            <span
              className="pill"
              style={{
                background: isClosed ? "#fee2e2" : "#dcfce7",
                color: isClosed ? "#b91c1c" : "#15803d",
                fontWeight: 800,
              }}
            >
              {isClosed ? "서명 마감됨" : "측정 결과 공유·서명 진행중"}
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
            소속 공장을 선택한 뒤 <b>미리보기 팝업</b>으로 작업환경측정 결과 자료를 열람하시고, 하단에 소속과 성명·서명을 제출해 주세요.
          </p>
        </div>

{/* 1. 공장 선택 (공용 링크: 1·2공장 미체크 표시 / 전용 링크: 해당 공장만 표시·자동 선택) */}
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
                      ? "2.5px solid #0f766e"
                      : "1.5px solid #cbd5e1",
                    background: active ? "#f0fdfa" : "#ffffff",
                    color: active ? "#115e59" : "#334155",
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
                      color: active ? "#0f766e" : "#dc2626",
                    }}
                  >
                    {active ? "✓ 선택됨" : "터치하여 선택"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 선택한 공장의 작업환경측정 결과 PDF 미리보기 팝업 */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 14.5, fontWeight: 800, marginBottom: 4 }}>
            2단계.{" "}
            {selectedPlant
              ? `[${selectedPlant}] 작업환경측정 결과 열람 확인 (필수)`
              : "작업환경측정 결과 열람 확인 (공장 선택 후 표시)"}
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
              공장을 선택하시면 해당 공장의 작업환경측정 결과 PDF가 표시됩니다.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {/* 작업환경측정 결과서 PDF 카드 */}
            <div
              style={{
                padding: 12,
                borderRadius: 10,
                border: isResultViewed
                  ? "1.5px solid #22c55e"
                  : "1.5px solid #5eead4",
                background: isResultViewed ? "#f0fdf4" : "#f8fafc",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <b style={{ fontSize: 14, color: "#0f172a" }}>
                    🧪 {selectedPlant} 작업환경측정 결과서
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
                  {resultName || "등록된 작업환경측정 결과 PDF가 없습니다."}
                </div>
              </div>

              {resultUrl && (
                <button
                  type="button"
                  className="btn"
                  style={{
                    background: isResultViewed ? "#15803d" : "#0f766e",
                    borderColor: isResultViewed ? "#15803d" : "#0f766e",
                    padding: "9px 14px",
                    fontSize: 13,
                    fontWeight: 800,
                    whiteSpace: "nowrap",
                  }}
onClick={async () => {
                    const stillOpen = await verifyCampaignOpenOrLock(
                      currentCampaign.id
                    );
                    if (!stillOpen) return;
                    setPdfZoom(1);
                    setPreviewModal({
                      docKey: resultDocKey,
                      title: `${selectedPlant} 작업환경측정 결과서`,
                      fileName: resultName || "작업환경측정_결과서.pdf",
                      url: resultUrl,
                    });
                  }}
                >
                  {isResultViewed ? "다시 보기" : "미리보기 팝업 열기"}
                </button>
              )}
            </div>

            {/* 사후관리·개선조치 결과 PDF (등록된 경우에만 표시) */}
            {actionUrl && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: isActionViewed
                    ? "1.5px solid #22c55e"
                    : "1.5px solid #93c5fd",
                  background: isActionViewed ? "#f0fdf4" : "#f8fafc",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      flexWrap: "wrap",
                    }}
                  >
                    <b style={{ fontSize: 14, color: "#0f172a" }}>
                      ✅ {selectedPlant} 사후관리·개선결과
                    </b>
                    <span
                      className="pill"
                      style={{
                        background: isActionViewed ? "#dcfce7" : "#fef3c7",
                        color: isActionViewed ? "#15803d" : "#b45309",
                        fontWeight: 800,
                      }}
                    >
                      {isActionViewed ? "✓ 열람완료" : "열람 필요"}
                    </span>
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
                    {actionName || "사후관리·개선결과.pdf"}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn"
                  style={{
                    background: isActionViewed ? "#15803d" : "#1d4ed8",
                    borderColor: isActionViewed ? "#15803d" : "#1d4ed8",
                    padding: "9px 14px",
                    fontSize: 13,
                    fontWeight: 800,
                    whiteSpace: "nowrap",
                  }}
onClick={async () => {
                    const stillOpen = await verifyCampaignOpenOrLock(
                      currentCampaign.id
                    );
                    if (!stillOpen) return;
                    setPdfZoom(1);
                    setPreviewModal({
                      docKey: actionDocKey,
                      title: `${selectedPlant} 사후관리·개선결과`,
                      fileName: actionName || "사후관리_개선결과.pdf",
                      url: actionUrl,
                    });
                  }}
                >
                  {isActionViewed ? "다시 보기" : "미리보기 팝업 열기"}
</button>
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
              {completedReceipt.plant} 작업환경측정 결과 열람·서명 완료
            </h2>
            <p
              style={{
                margin: "0 0 14px 0",
                fontSize: 13.5,
                color: "#166534",
                fontWeight: 700,
              }}
            >
              작업환경측정 결과 주지·공유 확인 서명이 정상 제출되었습니다.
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
                <b>측정 회차:</b> {completedReceipt.campaignTitle}
              </div>
              <div>
                <b>대상 공장:</b> {completedReceipt.plant}
              </div>
              <div>
                <b>소속 / 라인:</b> {completedReceipt.companyName}
                {completedReceipt.lineName
                  ? ` (${completedReceipt.lineName})`
                  : ""}
              </div>
              <div>
                <b>근로자 성명:</b> {completedReceipt.workerName}
              </div>
              <div>
                <b>확인 일자:</b> {completedReceipt.signedAt}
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
              3단계. 소속 입력 및 결과 확인 서명{" "}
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
                          ? "2px solid #0f766e"
                          : "1.5px solid #cbd5e1",
                        background: isSelected ? "#0f766e" : "#ffffff",
                        color: isSelected ? "#ffffff" : "#1e293b",
                        fontWeight: 800,
                        fontSize: 13.5,
                        cursor: "pointer",
                        boxShadow: isSelected
                          ? "0 2px 6px rgba(15, 118, 110, 0.25)"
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
                              ? "2px solid #1d4ed8"
                              : "1.5px solid #cbd5e1",
                            background: isLineSelected ? "#1d4ed8" : "#ffffff",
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
                ※ 본인은 <b>{selectedPlant || "선택한 공장"}</b>의 작업환경측정 결과 내용을 열람·안내받았음을 확인합니다.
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
                background: "#0f766e",
                borderColor: "#0f766e",
              }}
            >
              {submitting
                ? "서명 저장 중..."
                : selectedPlant
                ? `✍️ ${selectedPlant} 작업환경측정 결과 확인 및 서명 제출`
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
                onClick={() =>
                  setPdfZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))
                }
              >
                -
              </button>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  minWidth: 42,
                  textAlign: "center",
                }}
              >
                {Math.round(pdfZoom * 100)}%
              </span>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "5px 9px", fontSize: 12 }}
                onClick={() =>
                  setPdfZoom((z) => Math.min(2.25, +(z + 0.25).toFixed(2)))
                }
              >
                +
              </button>
              <a
                href={previewModal.url}
                target="_blank"
                rel="noreferrer"
                className="btn secondary"
                style={{
                  padding: "5px 9px",
                  fontSize: 12,
                  textDecoration: "none",
                }}
              >
                원본 열기
              </a>
            </div>
          </div>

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