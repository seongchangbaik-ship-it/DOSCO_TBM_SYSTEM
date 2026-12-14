"use client";

import React, { useEffect, useRef, useState } from "react";
import { supabase, configured } from "@/lib/supabase";

type AttendeeItem = {
  id: string;
  name: string;
  signDataUrl: string;
};

type AttachedMaterialFile = {
  name: string;
  url: string;
  label?: string;
};

type EduContentSection = {
  heading: string;
  subHeading?: string;
  bullets: string[];
};

type SafetyEduSignRow = {
  id: string;
  partner_name: string;
  edu_date: string;
  edu_duration: string;
  edu_place: string;
  instructor_name: string;
  instructor_role: string;
  edu_type: string;
  sub_code?: string;
  doc_subject: string;
  edu_sections: EduContentSection[];
  material_files?: AttachedMaterialFile[];
  attendees: AttendeeItem[];
};

async function renderMaterialForMobilePreview(
  file: AttachedMaterialFile
): Promise<{ pages: string[]; unsupportedMsg?: string }> {
  const cleanUrl = (file.url || "").split("?")[0].toLowerCase();
  const cleanName = (file.name || "").toLowerCase();

  if (
    cleanUrl.endsWith(".png") ||
    cleanUrl.endsWith(".jpg") ||
    cleanUrl.endsWith(".jpeg") ||
    cleanUrl.endsWith(".webp") ||
    cleanName.endsWith(".png") ||
    cleanName.endsWith(".jpg") ||
    cleanName.endsWith(".jpeg") ||
    cleanName.endsWith(".webp")
  ) {
    return { pages: [file.url] };
  }

  if (!cleanUrl.endsWith(".pdf") && !cleanName.endsWith(".pdf")) {
    return {
      pages: [],
      unsupportedMsg:
        "PDF·이미지 외 형식의 파일입니다. 아래 [새 창으로 원본 열기] 버튼을 눌러 확인해 주세요.",
    };
  }

  const w = window as unknown as {
    pdfjsLib?: {
      GlobalWorkerOptions: { workerSrc: string };
      getDocument: (src: string) => {
        promise: Promise<{
          numPages: number;
          getPage: (n: number) => Promise<{
            getViewport: (opts: { scale: number }) => { width: number; height: number };
            render: (opts: {
              canvasContext: CanvasRenderingContext2D;
              viewport: { width: number; height: number };
            }) => { promise: Promise<void> };
          }>;
        }>;
      };
    };
  };

  if (!w.pdfjsLib) {
    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector('script[data-pdfjs="true"]');
      if (existing) {
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", () =>
          reject(new Error("PDF 뷰어 로드 실패"))
        );
        return;
      }
      const script = document.createElement("script");
      script.src =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.async = true;
      script.setAttribute("data-pdfjs", "true");
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("PDF 뷰어 로드 실패"));
      document.head.appendChild(script);
    });
  }

  if (!w.pdfjsLib) {
    return {
      pages: [],
      unsupportedMsg: "미리보기 뷰어를 불러오지 못했습니다. 원본 열기를 이용해 주세요.",
    };
  }

  w.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  const pdfDoc = await w.pdfjsLib.getDocument(file.url).promise;
  const maxPages = Math.min(pdfDoc.numPages, 40);
  const rendered: string[] = [];

  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    const page = await pdfDoc.getPage(pageNo);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport }).promise;
    rendered.push(canvas.toDataURL("image/jpeg", 0.88));
  }

  return { pages: rendered };
}

function WorkerSignaturePad({
  value,
  onChange,
  height = 170,
  placeholder = "여기에 손가락 또는 마우스로 정자 서명해 주세요",
}: {
  value: string;
  onChange: (dataUrl: string) => void;
  height?: number;
  placeholder?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(260, Math.round(rect.width * dpr));
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "#0f172a";

    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, rect.width, height);
        ctx.drawImage(img, 0, 0, rect.width, height);
      };
      img.src = value;
    } else {
      ctx.clearRect(0, 0, rect.width, height);
      hasStrokeRef.current = false;
    }
  }, [height, value]);

  function getPos(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      const t = e.touches[0] || e.changedTouches[0];
      return { x: t.clientX - rect.left, y: t.clientY - rect.top };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function startDraw(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    drawingRef.current = true;
    hasStrokeRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function moveDraw(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    if (!drawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function endDraw() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) return;
    onChange(canvas.toDataURL("image/png"));
  }

  function clearPad() {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    hasStrokeRef.current = false;
    onChange("");
  }

  return (
    <div>
      <div
        style={{
          position: "relative",
          border: "2px dashed #64748b",
          borderRadius: 10,
          background: "#ffffff",
          overflow: "hidden",
        }}
      >
        {!value && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#94a3b8",
              fontSize: 13.5,
              fontWeight: 600,
              pointerEvents: "none",
              padding: "0 12px",
              textAlign: "center",
            }}
          >
            {placeholder}
          </div>
        )}
        <canvas
          ref={canvasRef}
          style={{
            width: "100%",
            height,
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
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
        <button
          type="button"
          className="btn secondary"
          style={{ padding: "5px 12px", fontSize: 12.5 }}
          onClick={clearPad}
        >
          서명 다시 쓰기
        </button>
      </div>
    </div>
  );
}

export default function SafetyEduWorkerSignPage() {
  const [logId, setLogId] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [eduLog, setEduLog] = useState<SafetyEduSignRow | null>(null);

  const [selectedAttId, setSelectedAttId] = useState<string>("");
  const [isDirectInput, setIsDirectInput] = useState<boolean>(false);
  const [signerName, setSignerName] = useState<string>("");
  const [signDataUrl, setSignDataUrl] = useState<string>("");
const [submitting, setSubmitting] = useState<boolean>(false);
  const [completedName, setCompletedName] = useState<string>("");
  const [showContents, setShowContents] = useState<boolean>(false);
  const [isClosed, setIsClosed] = useState<boolean>(false);

  // 교육자료 미리보기 팝업 전용 상태 (닫기 시 팝업만 닫힘)
  const [previewModalOpen, setPreviewModalOpen] = useState<boolean>(false);
  const [previewFileIdx, setPreviewFileIdx] = useState<number>(0);
  const [previewPages, setPreviewPages] = useState<string[]>([]);
  const [renderingPreview, setRenderingPreview] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string>("");

  async function loadMaterialPreviewFile(idx: number) {
    const files = Array.isArray(eduLog?.material_files) ? eduLog!.material_files : [];
    const target = files[idx];
    setPreviewFileIdx(idx);
    setPreviewPages([]);
    setPreviewError("");
    if (!target) return;

    setRenderingPreview(true);
    try {
      const res = await renderMaterialForMobilePreview(target);
      setPreviewPages(res.pages);
      if (res.unsupportedMsg) {
        setPreviewError(res.unsupportedMsg);
      }
    } catch {
      setPreviewError(
        "교육자료를 불러오는 중 오류가 발생했습니다. 아래 [새 창으로 원본 열기] 버튼을 이용해 주세요."
      );
    } finally {
      setRenderingPreview(false);
    }
  }

  function openMaterialPreviewModal(idx = 0) {
    setPreviewModalOpen(true);
    loadMaterialPreviewFile(idx);
  }

  function handleClosePage() {
    setIsClosed(true);
    try {
      const ua = navigator.userAgent.toLowerCase();
      if (ua.includes("kakaotalk")) {
        if (/iphone|ipad|ipod/.test(ua)) {
          window.location.href = "kakaoweb://closeBrowser";
        } else {
          window.location.href = "kakaotalk://inappbrowser/close";
        }
      }
      window.open("", "_self");
      window.close();
    } catch {
      // 브라우저 정책으로 자동 닫기가 제한된 경우 종료 화면 유지
    }
  }

  async function fetchEduLog(targetId: string) {
    setLoading(true);
    setErrorMsg("");
const { data, error } = await supabase
      .from("safety_edu_logs")
      .select(
        "id, partner_name, edu_date, edu_duration, edu_place, instructor_name, instructor_role, edu_type, sub_code, doc_subject, edu_sections, material_files, attendees"
      )
      .eq("id", targetId)
      .maybeSingle();

    if (error || !data) {
      setLoading(false);
      setErrorMsg(
        "교육일지 정보를 찾을 수 없습니다. 관리자에게 최신 서명 링크(QR)를 다시 요청해 주세요."
      );
      return;
    }

    const row = data as SafetyEduSignRow;
    const list = Array.isArray(row.attendees) ? row.attendees : [];
    let files = Array.isArray(row.material_files)
      ? row.material_files.filter((f) => Boolean(f?.url))
      : [];

    // 기존 저장 일지에 첨부파일이 비어 있으면 관리자 대시보드에 등록된 교육자료를 자동 조회
    if (files.length === 0 && row.edu_type) {
      const { data: tplRows } = await supabase
        .from("safety_edu_templates")
        .select("sub_key, sub_title, file_url, file_name")
        .eq("edu_type", row.edu_type);

      if (tplRows && tplRows.length > 0) {
        const cleanSub = (row.sub_code || "").replace("월", "").trim();
        const matched = tplRows.filter((t: any) => {
          if (!t.file_url) return false;
          if (cleanSub && t.sub_key === cleanSub) return true;
          if (t.sub_key === "default") return true;
          return !cleanSub;
        });

        files = matched.map((t: any) => ({
          name: t.file_name || `${row.edu_type}_교육자료.pdf`,
          url: t.file_url,
          label: t.sub_title || t.file_name || `${row.edu_type} 교육자료`,
        }));
      }
    }

    setLoading(false);
    setEduLog({ ...row, material_files: files, attendees: list });

    if (list.length === 0) {
      setIsDirectInput(true);
    }
  }

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      setErrorMsg("시스템 연결 설정을 확인해 주세요.");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const idParam = (params.get("id") || "").trim();
    if (!idParam) {
      setLoading(false);
      setErrorMsg("잘못된 접근입니다. 안내받은 QR 코드 또는 서명 주소를 통해 접속해 주세요.");
      return;
    }
    setLogId(idParam);
    fetchEduLog(idParam);
  }, []);

  async function handleSubmitSignature() {
    if (!eduLog || submitting) return;
    const trimmedName = signerName.trim();
    if (!trimmedName) {
      alert("본인 성명을 선택하거나 직접 입력해 주세요.");
      return;
    }
    if (!signDataUrl) {
      alert("아래 서명란에 손가락 또는 마우스로 자필 서명을 입력해 주세요.");
      return;
    }

    setSubmitting(true);

    // 1순위: 동시 서명 충돌 방지용 RPC 함수가 설치되어 있으면 원자적 업데이트 실행
    const { error: rpcErr } = await supabase.rpc("append_safety_edu_signature", {
      p_log_id: eduLog.id,
      p_name: trimmedName,
      p_sign_data_url: signDataUrl,
    });

    if (rpcErr) {
      // 2순위: 기본 테이블 업데이트 (최신 명단 재조회 후 병합)
      const { data: latestRow, error: fetchErr } = await supabase
        .from("safety_edu_logs")
        .select("attendees")
        .eq("id", eduLog.id)
        .single();

      if (fetchErr) {
        setSubmitting(false);
        alert("서명 저장 중 오류가 발생했습니다: " + fetchErr.message);
        return;
      }

      const currentList: AttendeeItem[] = Array.isArray(latestRow?.attendees)
        ? (latestRow.attendees as AttendeeItem[])
        : [];

      let updated = false;
      const nextList = currentList.map((att) => {
        if (selectedAttId && att.id === selectedAttId) {
          updated = true;
          return { ...att, name: trimmedName, signDataUrl };
        }
        return att;
      });

      if (!updated) {
        const sameNameIdx = nextList.findIndex(
          (a) => a.name.trim() === trimmedName && !a.signDataUrl
        );
        if (sameNameIdx !== -1) {
          nextList[sameNameIdx] = {
            ...nextList[sameNameIdx],
            signDataUrl,
          };
          updated = true;
        }
      }

      if (!updated) {
        nextList.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: trimmedName,
          signDataUrl,
        });
      }

      const { error: updateErr } = await supabase
        .from("safety_edu_logs")
        .update({ attendees: nextList })
        .eq("id", eduLog.id);

      if (updateErr) {
        setSubmitting(false);
        alert("서명 등록 실패: " + updateErr.message);
        return;
      }
    }

    setSubmitting(false);
    setCompletedName(trimmedName);
    setSignDataUrl("");
    setSelectedAttId("");
    setSignerName("");
    await fetchEduLog(eduLog.id);
  }

  if (loading) {
    return (
      <main className="shell" style={{ maxWidth: 520, paddingTop: 40 }}>
        <div className="card" style={{ textAlign: "center", padding: 30 }}>
          안전보건교육 서명 정보를 불러오는 중...
        </div>
      </main>
    );
  }

if (errorMsg || !eduLog) {
    return (
      <main className="shell" style={{ maxWidth: 520, paddingTop: 40 }}>
        <div className="card" style={{ textAlign: "center", padding: 28 }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#dc2626", marginBottom: 8 }}>
            서명 페이지 안내
          </div>
          <p className="muted" style={{ fontSize: 14, margin: 0 }}>
            {errorMsg}
          </p>
        </div>
      </main>
    );
  }

  if (isClosed) {
    return (
      <div
        style={{
          background: "#0f172a",
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
          color: "#f8fafc",
        }}
      >
        <div
          style={{
            maxWidth: 420,
            width: "100%",
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: 16,
            padding: "32px 24px",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 36, marginBottom: 10 }}>✅</div>
          <div style={{ fontSize: 19, fontWeight: 800, marginBottom: 8 }}>
            서명이 종료되었습니다
          </div>
          <p
            style={{
              fontSize: 13.5,
              color: "#cbd5e1",
              lineHeight: 1.6,
              margin: 0,
            }}
          >
            안전보건교육 서명이 정상적으로 반영되었습니다.
            <br />
            이제 현재 브라우저 화면(창)을 닫으셔도 됩니다.
          </p>
        </div>
      </div>
    );
  }

const attendees = eduLog.attendees || [];
  const signedCount = attendees.filter((a) => !!a.signDataUrl).length;
  const materialFiles = Array.isArray(eduLog.material_files)
    ? eduLog.material_files
    : [];
  const currentPreviewFile = materialFiles[previewFileIdx] || materialFiles[0];

  return (
    <div style={{ background: "#f1f5f9", minHeight: "100vh", paddingBottom: 40 }}>
      <header
        style={{
          background: "#0f172a",
          color: "#fff",
          padding: "14px 18px",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: 11.5, color: "#93c5fd", fontWeight: 700 }}>
          DOSCO SAFETY EDUCATION
        </div>
        <div style={{ fontSize: 17, fontWeight: 800, marginTop: 2 }}>
          안전보건교육 참석자 전자서명
        </div>
      </header>

      <main className="shell" style={{ maxWidth: 540, paddingTop: 16 }}>
        {/* 교육 정보 요약 카드 */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <span
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                background: "#eff6ff",
                color: "#1d4ed8",
                fontWeight: 800,
                fontSize: 12.5,
              }}
            >
              {eduLog.partner_name}
            </span>
            <span style={{ fontSize: 12.5, color: "#475569", fontWeight: 700 }}>
              서명 현황: {signedCount} / {attendees.length}명
            </span>
          </div>

          <h2 style={{ margin: "0 0 8px 0", fontSize: 16.5, lineHeight: 1.4 }}>
            {eduLog.doc_subject}
          </h2>

          <div
            style={{
              fontSize: 13,
              color: "#334155",
              lineHeight: 1.65,
              background: "#f8fafc",
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #e2e8f0",
            }}
          >
            <div>
              · <b>교육 일시:</b> {eduLog.edu_date}{" "}
              {eduLog.edu_duration ? `(${eduLog.edu_duration})` : ""}
            </div>
            {eduLog.edu_place && (
              <div>
                · <b>교육 장소:</b> {eduLog.edu_place}
              </div>
            )}
            {eduLog.instructor_name && (
              <div>
                · <b>교육 강사:</b> {eduLog.instructor_name}
                {eduLog.instructor_role ? ` (${eduLog.instructor_role})` : ""}
              </div>
            )}
          </div>

          {Array.isArray(eduLog.edu_sections) && eduLog.edu_sections.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn secondary"
                style={{ width: "100%", fontSize: 12.5, padding: "6px 10px" }}
                onClick={() => setShowContents((v) => !v)}
              >
                {showContents ? "▲ 주요 교육내용 접기" : "▼ 주요 교육내용 확인하기"}
              </button>

              {showContents && (
                <div
                  style={{
                    marginTop: 8,
                    padding: "10px 12px",
                    borderRadius: 8,
                    background: "#fffbeb",
                    border: "1px solid #fde68a",
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    color: "#1e293b",
                  }}
                >
{eduLog.edu_sections.map((sec, idx) => (
                    <div
                      key={idx}
                      style={{
                        marginBottom: idx < eduLog.edu_sections.length - 1 ? 8 : 0,
                      }}
                    >
                      <b>{sec.heading}</b>
                      <ul style={{ margin: "3px 0 0 16px", padding: 0 }}>
                        {sec.bullets.map((b, bIdx) => (
                          <li key={bIdx}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

<div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="btn secondary"
              style={{
                width: "100%",
                fontSize: 13,
                fontWeight: 700,
                padding: "8px 12px",
                background: materialFiles.length > 0 ? "#eff6ff" : "#f8fafc",
                borderColor: materialFiles.length > 0 ? "#93c5fd" : "#cbd5e1",
                color: materialFiles.length > 0 ? "#1d4ed8" : "#64748b",
              }}
              onClick={() => {
                if (materialFiles.length === 0) {
                  alert(
                    "현재 이 교육에 등록된 교육자료(PDF)가 없습니다.\n관리자 대시보드에서 교육자료를 업로드하면 바로 미리보기가 가능합니다."
                  );
                  return;
                }
                openMaterialPreviewModal(0);
              }}
            >
              {materialFiles.length > 0
                ? `📄 교육자료 미리보기 (${materialFiles.length}건)`
                : "📄 교육자료 미리보기 (등록된 자료 없음)"}
            </button>
          </div>
        </div>

        {/* 서명 완료 안내 배너 */}
        {completedName && (
          <div
            className="card"
            style={{
              background: "#f0fdf4",
              border: "1.5px solid #4ade80",
              marginBottom: 14,
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, color: "#15803d" }}>
              ✅ [{completedName}] 님 서명이 완료되었습니다!
            </div>
            <div style={{ fontSize: 13, color: "#166534", marginTop: 4 }}>
              교육 실시 현황 및 교육일지 서명란에 자동 반영되었습니다.
            </div>
<div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginTop: 12,
              }}
            >
              <button
                type="button"
                className="btn secondary"
                style={{ width: "100%", fontSize: 13.5, fontWeight: 700 }}
                onClick={() => setCompletedName("")}
              >
                다른 참석자 이어서 서명하기
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  width: "100%",
                  fontSize: 13.5,
                  fontWeight: 700,
                  background: "#334155",
                  borderColor: "#334155",
                }}
                onClick={handleClosePage}
              >
                종료하기
              </button>
            </div>
          </div>
        )}

        {/* 본인 선택 / 직접 입력 + 자필 서명 카드 */}
        <div className="card">
          <h3 style={{ margin: "0 0 10px 0", fontSize: 16 }}>
            1. 본인 성명 선택 또는 입력
          </h3>

          {attendees.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
                아래 명단에서 본인 성명을 터치해 주세요:
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                {attendees.map((att) => {
                  const isSigned = Boolean(att.signDataUrl);
                  const isSelected = selectedAttId === att.id && !isDirectInput;
                  return (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => {
                        if (isSigned) {
                          const ok = window.confirm(
                            `[${att.name}] 님은 이미 서명이 완료되었습니다. 다시 서명하시겠습니까?`
                          );
                          if (!ok) return;
                        }
                        setIsDirectInput(false);
                        setSelectedAttId(att.id);
                        setSignerName(att.name);
                        setSignDataUrl("");
                        setCompletedName("");
                      }}
                      style={{
                        padding: "8px 13px",
                        borderRadius: 9,
                        border: isSelected
                          ? "2px solid #1d4ed8"
                          : isSigned
                          ? "1px solid #86efac"
                          : "1.5px solid #cbd5e1",
                        background: isSelected
                          ? "#dbeafe"
                          : isSigned
                          ? "#f0fdf4"
                          : "#ffffff",
                        color: isSelected
                          ? "#1e3a8a"
                          : isSigned
                          ? "#15803d"
                          : "#0f172a",
                        fontWeight: 700,
                        fontSize: 13.5,
                        cursor: "pointer",
                      }}
                    >
                      {isSigned ? `✔ ${att.name} (완료)` : `✍️ ${att.name}`}
                    </button>
                  );
                })}
              </div>

              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="btn secondary"
                  style={{
                    fontSize: 12.5,
                    padding: "6px 11px",
                    background: isDirectInput ? "#eff6ff" : undefined,
                    borderColor: isDirectInput ? "#2563eb" : undefined,
                  }}
                  onClick={() => {
                    setIsDirectInput(true);
                    setSelectedAttId("");
                    setSignerName("");
                    setSignDataUrl("");
                    setCompletedName("");
                  }}
                >
                  + 명단에 이름이 없는 경우 직접 입력하기
                </button>
              </div>
            </div>
          )}

          {(isDirectInput || attendees.length === 0) && (
            <div className="field" style={{ marginBottom: 12 }}>
              <label style={{ fontWeight: 700, fontSize: 13 }}>
                참석 근로자 성명 직접 입력
              </label>
              <input
                className="input"
                placeholder="본인 성명을 정확히 입력해 주세요"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
              />
            </div>
          )}

          {signerName && (
            <div
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                color: "#1e3a8a",
                fontSize: 13.5,
                fontWeight: 700,
                marginBottom: 12,
              }}
            >
              서명 대상자: <b>{signerName}</b> 님
            </div>
          )}

          <h3 style={{ margin: "12px 0 8px 0", fontSize: 16 }}>
            2. 본인 자필 서명 입력
          </h3>

          <WorkerSignaturePad
            value={signDataUrl}
            onChange={setSignDataUrl}
            height={170}
          />

          <div
            style={{
              fontSize: 12,
              color: "#475569",
              marginTop: 10,
              marginBottom: 10,
              lineHeight: 1.45,
            }}
          >
            ※ 위 산업안전보건법 법정 안전보건교육 내용을 충분히 숙지하였음을 확인하고 서명합니다.
          </div>

          <button
            type="button"
            className="btn"
            style={{
              width: "100%",
              padding: "13px 16px",
              fontSize: 15.5,
              fontWeight: 800,
              background: "#15803d",
              borderColor: "#15803d",
            }}
            disabled={submitting}
            onClick={handleSubmitSignature}
          >
            {submitting ? "서명 등록 중..." : "✅ 서명 완료 및 제출하기"}
          </button>
        </div>

<div style={{ textAlign: "center", marginTop: 10 }}>
          <button
            type="button"
            className="btn secondary"
            style={{ fontSize: 12 }}
            onClick={() => logId && fetchEduLog(logId)}
          >
            🔄 명단 새로고침
          </button>
        </div>
      </main>

      {/* ==================== 교육자료 미리보기 팝업 (닫기 시 팝업만 닫힘) ==================== */}
      {previewModalOpen && currentPreviewFile && (
        <div
          onClick={() => setPreviewModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.78)",
            zIndex: 1200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 10,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 760,
              maxHeight: "92vh",
              background: "#ffffff",
              borderRadius: 14,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              boxShadow: "0 20px 40px rgba(0, 0, 0, 0.35)",
            }}
          >
            {/* 팝업 상단 헤더 */}
            <div
              style={{
                padding: "12px 14px",
                background: "#0f172a",
                color: "#ffffff",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                flexShrink: 0,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14.5, fontWeight: 800 }}>
                  📄 교육자료 미리보기
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "#cbd5e1",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    marginTop: 2,
                  }}
                >
                  {currentPreviewFile.label || currentPreviewFile.name}
                </div>
              </div>

              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                <a
                  href={currentPreviewFile.url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn secondary"
                  style={{
                    padding: "6px 10px",
                    fontSize: 12,
                    background: "#1e293b",
                    color: "#93c5fd",
                    borderColor: "#334155",
                    textDecoration: "none",
                    fontWeight: 700,
                  }}
                >
                  새 창 열기
                </a>
                <button
                  type="button"
                  className="btn"
                  style={{
                    padding: "6px 13px",
                    fontSize: 12.5,
                    background: "#ef4444",
                    borderColor: "#ef4444",
                    fontWeight: 800,
                  }}
                  onClick={() => setPreviewModalOpen(false)}
                >
                  ✕ 닫기
                </button>
              </div>
            </div>

            {/* 첨부 자료가 2건 이상일 때 파일 선택 탭 */}
            {materialFiles.length > 1 && (
              <div
                style={{
                  padding: "8px 12px",
                  background: "#f1f5f9",
                  borderBottom: "1px solid #cbd5e1",
                  display: "flex",
                  gap: 6,
                  overflowX: "auto",
                  flexShrink: 0,
                }}
              >
                {materialFiles.map((f, idx) => {
                  const active = idx === previewFileIdx;
                  return (
                    <button
                      key={`${f.url}-${idx}`}
                      type="button"
                      onClick={() => loadMaterialPreviewFile(idx)}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 999,
                        border: active
                          ? "1.5px solid #1d4ed8"
                          : "1px solid #cbd5e1",
                        background: active ? "#1d4ed8" : "#ffffff",
                        color: active ? "#ffffff" : "#334155",
                        fontSize: 12,
                        fontWeight: 700,
                        whiteSpace: "nowrap",
                        cursor: "pointer",
                      }}
                    >
                      {idx + 1}. {f.label || f.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 팝업 본문 (페이지 스크롤 영역) */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                WebkitOverflowScrolling: "touch",
                background: "#e2e8f0",
                padding: 12,
              }}
            >
              {renderingPreview ? (
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: 10,
                    padding: "36px 16px",
                    textAlign: "center",
                    fontSize: 13.5,
                    color: "#334155",
                    fontWeight: 700,
                  }}
                >
                  교육자료 페이지를 불러오는 중입니다...
                </div>
              ) : previewError ? (
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: 10,
                    padding: "24px 16px",
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{
                      fontSize: 13.5,
                      color: "#b45309",
                      fontWeight: 700,
                      marginBottom: 12,
                    }}
                  >
                    {previewError}
                  </div>
                  <a
                    href={currentPreviewFile.url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn"
                    style={{ textDecoration: "none", display: "inline-block" }}
                  >
                    📥 새 창으로 원본 열기 / 다운로드
                  </a>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {previewPages.map((pageSrc, pIdx) => (
                    <div
                      key={pIdx}
                      style={{
                        background: "#ffffff",
                        borderRadius: 8,
                        padding: 4,
                        boxShadow: "0 2px 8px rgba(15, 23, 42, 0.12)",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11,
                          color: "#64748b",
                          textAlign: "right",
                          padding: "2px 6px 4px",
                          fontWeight: 700,
                        }}
                      >
                        {pIdx + 1} / {previewPages.length} 페이지
                      </div>
                      <img
                        src={pageSrc}
                        alt={`교육자료 ${pIdx + 1}페이지`}
                        style={{
                          width: "100%",
                          height: "auto",
                          display: "block",
                          borderRadius: 4,
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 팝업 하단 닫기 버튼 */}
            <div
              style={{
                padding: "10px 14px",
                background: "#ffffff",
                borderTop: "1px solid #e2e8f0",
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                className="btn secondary"
                style={{
                  width: "100%",
                  padding: "10px",
                  fontSize: 14,
                  fontWeight: 800,
                }}
                onClick={() => setPreviewModalOpen(false)}
              >
                닫기 (서명 화면으로 돌아가기)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}