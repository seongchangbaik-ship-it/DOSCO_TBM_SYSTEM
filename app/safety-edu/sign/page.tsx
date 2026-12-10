"use client";

import React, { useEffect, useRef, useState } from "react";
import { supabase, configured } from "@/lib/supabase";

type AttendeeItem = {
  id: string;
  name: string;
  signDataUrl: string;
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
  doc_subject: string;
  edu_sections: EduContentSection[];
  attendees: AttendeeItem[];
};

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
        "id, partner_name, edu_date, edu_duration, edu_place, instructor_name, instructor_role, edu_type, doc_subject, edu_sections, attendees"
      )
      .eq("id", targetId)
      .maybeSingle();

    setLoading(false);
    if (error || !data) {
      setErrorMsg(
        "교육일지 정보를 찾을 수 없습니다. 관리자에게 최신 서명 링크(QR)를 다시 요청해 주세요."
      );
      return;
    }

    const row = data as SafetyEduSignRow;
    const list = Array.isArray(row.attendees) ? row.attendees : [];
    setEduLog({ ...row, attendees: list });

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
    </div>
  );
}