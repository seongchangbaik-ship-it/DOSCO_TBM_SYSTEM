"use client";

import React, { useEffect, useRef } from "react";
import {
  AppointmentDoc21,
  AppointmentRow21,
  DEFAULT_POLICY_GOALS_TEMPLATE,
  DEFAULT_POLICY_MOTTO_LINE1,
  DEFAULT_POLICY_MOTTO_LINE2,
  buildDefaultPolicyStatement,
  EvalCheckStatus,
  EvalDocPayloads,
  OrgChartDoc22,
  OrgSupervisorGroup,
  PolicyDoc11,
  createDefaultAppointmentDoc,
  createDefaultEduPlanDoc,
  createDefaultOrgChartDoc,
  createDefaultPolicyDoc,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";
import EduPlanForm12 from "@/components/partner-eval/EduPlanForm12";

export const EVAL_FORM_PART_A_CODES: string[] = ["1.1", "1.2", "2.1", "2.2"];

interface EvalFormsPartAProps {
  code: string;
  partner: string;
  ceoName: string;
  evalYear: number;
  disabled: boolean;
  docPayloads: EvalDocPayloads;
  onChangePayload: <K extends keyof EvalDocPayloads>(
    key: K,
    nextValue: EvalDocPayloads[K]
  ) => void;
  onChangeStatus: (code: string, nextStatus: EvalCheckStatus) => void;
}

const TH_STYLE: React.CSSProperties = {
  border: "1px solid #cbd5e1",
  background: "#f1f5f9",
  padding: "6px 6px",
  fontSize: 12,
  fontWeight: 800,
  color: "#0f172a",
  textAlign: "center",
  whiteSpace: "nowrap",
};

const TD_STYLE: React.CSSProperties = {
  border: "1px solid #cbd5e1",
  padding: "4px",
  verticalAlign: "middle",
  background: "#ffffff",
};

const CELL_INPUT_STYLE: React.CSSProperties = {
  width: "100%",
  padding: "5px 6px",
  fontSize: 12,
  border: "1px solid #e2e8f0",
  borderRadius: 6,
  boxSizing: "border-box",
};

// ---- 대표자 서명 패드 (PC 마우스 + 모바일 터치 지원) ----

interface SignaturePadProps {
  value: string;
  disabled: boolean;
  onChange: (dataUrl: string) => void;
}

function SignaturePad({ value, disabled, onChange }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<boolean>(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastEmittedRef = useRef<string>("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (drawingRef.current || lastEmittedRef.current === value) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!value) {
      lastEmittedRef.current = "";
      return;
    }

    const img = new Image();
    img.onload = () => {
      if (drawingRef.current) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      lastEmittedRef.current = value;
    };
    img.src = value;
  }, [value]);

  function getPoint(
    canvas: HTMLCanvasElement,
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // 일부 구형 WebView는 미지원
    }

    const pt = getPoint(canvas, e);
    drawingRef.current = true;
    lastPointRef.current = pt;

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx || !lastPointRef.current) return;

    e.preventDefault();
    const pt = getPoint(canvas, e);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  }

  function finishStroke(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // 무시
    }
    const dataUrl = canvas.toDataURL("image/png");
    lastEmittedRef.current = dataUrl;
    onChange(dataUrl);
  }

  function handleClear() {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
    lastEmittedRef.current = "";
    onChange("");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div
        style={{
          border: "1.5px dashed #94a3b8",
          borderRadius: 8,
          background: "#ffffff",
          overflow: "hidden",
          maxWidth: 460,
        }}
      >
        <canvas
          ref={canvasRef}
          width={460}
          height={136}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={finishStroke}
          style={{
            display: "block",
            width: "100%",
            height: 136,
            touchAction: "none",
            cursor: disabled ? "not-allowed" : "crosshair",
            background: "#ffffff",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          maxWidth: 460,
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span className="muted" style={{ fontSize: 11.5 }}>
          {value
            ? "서명이 입력되었습니다. 인쇄 시 경영방침 하단에 출력됩니다."
            : "위 흰 칸에 마우스 또는 손가락으로 서명해 주세요."}
        </span>
        {!disabled && (
          <button
            type="button"
            className="btn secondary"
            onClick={handleClear}
            style={{ padding: "4px 10px", fontSize: 11.5 }}
          >
            서명 지우기
          </button>
        )}
      </div>
    </div>
  );
}

// ---- 공통 폼 헤더 ----

function FormHeaderBar({
  title,
  desc,
  disabled,
  onMarkComplete,
  completeLabel = "작성 완료(보유) 처리",
  extraActions,
}: {
  title: string;
  desc: string;
  disabled: boolean;
  onMarkComplete: () => void;
  completeLabel?: string;
  extraActions?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        flexWrap: "wrap",
        gap: 8,
        paddingBottom: 10,
        marginBottom: 12,
        borderBottom: "1px solid #cbd5e1",
      }}
    >
      <div>
        <div style={{ fontWeight: 800, fontSize: 14.5, color: "#0f172a" }}>
          {title}
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
          {desc}
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {extraActions}
        <button
          type="button"
          className="btn"
          disabled={disabled}
          onClick={onMarkComplete}
          style={{
            padding: "5px 11px",
            fontSize: 12,
            fontWeight: 800,
            background: "#15803d",
            borderColor: "#15803d",
          }}
        >
          ✓ {completeLabel}
        </button>
      </div>
    </div>
  );
}

// ---- 1.1 안전보건경영방침 ----

function PolicyForm11({
  doc,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: PolicyDoc11;
  disabled: boolean;
  onUpdate: (next: PolicyDoc11) => void;
  onMarkComplete: () => void;
}) {
function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || disabled) return;

    if (file.size > 5 * 1024 * 1024) {
      alert("로고 이미지는 5MB 이하만 등록할 수 있습니다.");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => alert("로고 파일을 읽지 못했습니다.");
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      if (file.type === "image/svg+xml") {
        if (rawUrl.length > 200 * 1024) {
          alert("SVG 로고 파일이 너무 큽니다. PNG 또는 JPG로 등록해 주세요.");
          return;
        }
        onUpdate({ ...doc, logoDataUrl: rawUrl });
        return;
      }

      const img = new Image();
      img.onerror = () => alert("이미지 형식을 확인해 주세요.");
      img.onload = () => {
        const scale = Math.min(1, 420 / img.width, 140 / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          alert("이미지 처리에 실패했습니다.");
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL("image/png");
        if (dataUrl.length > 150000) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        }
        onUpdate({ ...doc, logoDataUrl: dataUrl });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }

  function handleLoadTemplate() {
    if (disabled) return;
    const nextStatement = buildDefaultPolicyStatement(doc.companyName);
    const hasCustomText =
      doc.policyStatement.trim() &&
      doc.policyStatement.trim() !== nextStatement.trim();
    if (
      hasCustomText &&
      !window.confirm(
        "현재 입력된 핵심 목표·방침 본문·세부 목표(6개)를 기본 예시 양식으로 덮어쓰시겠습니까?"
      )
    ) {
      return;
    }
    onUpdate({
      ...doc,
      mottoLine1: DEFAULT_POLICY_MOTTO_LINE1,
      mottoLine2: DEFAULT_POLICY_MOTTO_LINE2,
      policyStatement: nextStatement,
      goals: [...DEFAULT_POLICY_GOALS_TEMPLATE],
    });
  }

  function updateGoal(idx: number, val: string) {
    const nextGoals = doc.goals.map((g, i) => (i === idx ? val : g));
    onUpdate({ ...doc, goals: nextGoals });
  }

  function addGoal() {
    onUpdate({ ...doc, goals: [...doc.goals, ""] });
  }

  function removeGoal(idx: number) {
    onUpdate({ ...doc, goals: doc.goals.filter((_, i) => i !== idx) });
  }

  return (
    <div>
      <FormHeaderBar
        title="1.1 안전보건경영방침 작성"
        desc="회사명·대표자·방침 본문·추진 목표·서명을 입력하면 A4 출력물에 그대로 반영됩니다."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
        extraActions={
          <button
            type="button"
            className="btn secondary"
            disabled={disabled}
            onClick={handleLoadTemplate}
            style={{
              padding: "5px 10px",
              fontSize: 12,
              fontWeight: 700,
              color: "#5b21b6",
              borderColor: "#ddd6fe",
              background: "#f5f3ff",
            }}
          >
            📄 기본 예시 문구 불러오기
          </button>
        }
      />

      <div className="formgrid">
        <div className="field">
          <label style={{ fontSize: 12.5 }}>회사명 (협력사명)</label>
          <input
            className="input"
            disabled={disabled}
            value={doc.companyName}
            onChange={(e) => onUpdate({ ...doc, companyName: e.target.value })}
            placeholder="예: 다인스틸"
          />
        </div>
        <div className="field">
          <label style={{ fontSize: 12.5 }}>대표자 성명</label>
          <input
            className="input"
            disabled={disabled}
            value={doc.ceoName}
            onChange={(e) => onUpdate({ ...doc, ceoName: e.target.value })}
            placeholder="예: 홍길동"
          />
        </div>
        <div className="field">
          <label style={{ fontSize: 12.5 }}>공표 / 작성 일자</label>
          <input
            type="date"
            className="input"
            disabled={disabled}
            value={doc.effectiveDate}
            onChange={(e) => onUpdate({ ...doc, effectiveDate: e.target.value })}
          />
        </div>
      </div>

<div className="formgrid" style={{ marginTop: 10 }}>
        <div className="field">
          <label style={{ fontSize: 12.5 }}>상단 핵심 목표 문구 (1줄)</label>
          <input
            className="input"
            disabled={disabled}
            value={doc.mottoLine1 ?? DEFAULT_POLICY_MOTTO_LINE1}
            onChange={(e) => onUpdate({ ...doc, mottoLine1: e.target.value })}
            placeholder={DEFAULT_POLICY_MOTTO_LINE1}
          />
        </div>
        <div className="field">
          <label style={{ fontSize: 12.5 }}>상단 핵심 목표 문구 (2줄)</label>
          <input
            className="input"
            disabled={disabled}
            value={doc.mottoLine2 ?? DEFAULT_POLICY_MOTTO_LINE2}
            onChange={(e) => onUpdate({ ...doc, mottoLine2: e.target.value })}
            placeholder={DEFAULT_POLICY_MOTTO_LINE2}
          />
        </div>
      </div>

<div className="field" style={{ marginTop: 10 }}>
        <label style={{ fontSize: 12.5 }}>
          업체 로고 (선택 · 인쇄 시 하단 날짜 바로 위에 자동 표시)
        </label>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            padding: "8px 10px",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            background: "#ffffff",
          }}
        >
          {doc.logoDataUrl ? (
            <img
              src={doc.logoDataUrl}
              alt="업체 로고 미리보기"
              style={{
                maxHeight: 42,
                maxWidth: 180,
                objectFit: "contain",
                border: "1px solid #e2e8f0",
                borderRadius: 4,
                padding: 3,
                background: "#ffffff",
              }}
            />
          ) : (
            <span className="muted" style={{ fontSize: 12 }}>
              등록된 로고 없음
            </span>
          )}
          {!disabled && (
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <label
                className="btn secondary"
                style={{
                  padding: "4px 10px",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                  margin: 0,
                }}
              >
                {doc.logoDataUrl ? "로고 변경" : "🖼️ 로고 등록"}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={handleLogoUpload}
                />
              </label>
              {doc.logoDataUrl && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => onUpdate({ ...doc, logoDataUrl: "" })}
                  style={{
                    padding: "4px 9px",
                    fontSize: 12,
                    color: "#dc2626",
                  }}
                >
                  삭제
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="field" style={{ marginTop: 10 }}>
        <label style={{ fontSize: 12.5 }}>안전보건경영방침 본문</label>
        <textarea
          disabled={disabled}
          value={doc.policyStatement}
          onChange={(e) =>
            onUpdate({ ...doc, policyStatement: e.target.value })
          }
          style={{
            width: "100%",
            minHeight: 135,
            padding: "10px 12px",
            fontSize: 13,
            lineHeight: 1.6,
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            boxSizing: "border-box",
            resize: "vertical",
            background: disabled ? "#f1f5f9" : "#ffffff",
          }}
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
          <label style={{ fontSize: 12.5, margin: 0 }}>
            안전보건 세부 목표 ({doc.goals.length}건)
          </label>
          {!disabled && (
            <button
              type="button"
              className="btn secondary"
              onClick={addGoal}
              style={{ padding: "4px 10px", fontSize: 12 }}
            >
              + 목표 추가
            </button>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {doc.goals.length === 0 ? (
            <div className="muted" style={{ fontSize: 12.5 }}>
              등록된 목표가 없습니다. [+ 목표 추가] 또는 [기본 예시 문구 불러오기]를 눌러 주세요.
            </div>
          ) : (
            doc.goals.map((goal, idx) => (
              <div
                key={`goal_${idx}`}
                style={{ display: "flex", gap: 6, alignItems: "center" }}
              >
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: "#475569",
                    width: 24,
                    textAlign: "center",
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}.
                </span>
                <input
                  className="input"
                  disabled={disabled}
                  value={goal}
                  onChange={(e) => updateGoal(idx, e.target.value)}
                  placeholder="예: 중대재해 및 산업재해 ZERO(0건) 달성"
                  style={{ flex: 1, padding: "6px 9px", fontSize: 12.5 }}
                />
                {!disabled && (
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => removeGoal(idx)}
                    style={{
                      padding: "5px 8px",
                      fontSize: 12,
                      color: "#dc2626",
                    }}
                  >
                    삭제
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="field" style={{ marginTop: 12 }}>
        <label style={{ fontSize: 12.5 }}>대표자 전자 서명 (선택)</label>
        <SignaturePad
          value={doc.signatureDataUrl || ""}
          disabled={disabled}
          onChange={(nextUrl) => onUpdate({ ...doc, signatureDataUrl: nextUrl })}
        />
      </div>
    </div>
  );
}

// ---- 1.2 안전보건 교육 계획 수립 및 시행 ----

function EduPlanForm12({
  doc,
  evalYear,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: EduPlanDoc12;
  evalYear: number;
  disabled: boolean;
  onUpdate: (next: EduPlanDoc12) => void;
  onMarkComplete: () => void;
}) {
  function updateRow(
    id: string,
    patch: Partial<EduPlanRow12>
  ) {
    onUpdate({
      ...doc,
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function addRow() {
    const newRow: EduPlanRow12 = {
      id: createEvalRowId("edu"),
      eduType: "",
      target: "",
      content: "",
      method: "",
      schedule: "",
      hours: "",
      instructor: "",
      note: "",
    };
    onUpdate({ ...doc, rows: [...doc.rows, newRow] });
  }

  function removeRow(id: string) {
    onUpdate({ ...doc, rows: doc.rows.filter((r) => r.id !== id) });
  }

  function restoreDefaults() {
    if (disabled) return;
    if (
      doc.rows.length > 0 &&
      !window.confirm("현재 교육 계획표를 기본 예시 표로 다시 채우시겠습니까?")
    ) {
      return;
    }
    const def = createDefaultEduPlanDoc(doc.planYear || evalYear);
    onUpdate(def);
  }

  return (
    <div>
      <FormHeaderBar
        title="1.2 안전보건 교육 계획표"
        desc="연간·반기 교육 계획을 입력하거나 기본 예시를 회사 실정에 맞게 수정해 주세요."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
        extraActions={
          <button
            type="button"
            className="btn secondary"
            disabled={disabled}
            onClick={restoreDefaults}
            style={{ padding: "5px 10px", fontSize: 12 }}
          >
            기본 예시표 불러오기
          </button>
        }
      />

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <b style={{ fontSize: 12.5 }}>계획 연도:</b>
          <input
            type="number"
            className="input"
            disabled={disabled}
            min={2024}
            max={2035}
            value={doc.planYear}
            onChange={(e) =>
              onUpdate({
                ...doc,
                planYear: Number(e.target.value) || evalYear,
              })
            }
            style={{ width: 92, padding: "5px 8px", fontSize: 12.5 }}
          />
        </div>
        {!disabled && (
          <button
            type="button"
            className="btn secondary"
            onClick={addRow}
            style={{ padding: "5px 10px", fontSize: 12, fontWeight: 700 }}
          >
            + 교육 행 추가
          </button>
        )}
      </div>

      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            minWidth: 820,
          }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 130 }}>교육 구분</th>
              <th style={{ ...TH_STYLE, width: 92 }}>교육 대상</th>
              <th style={{ ...TH_STYLE }}>주요 교육 내용</th>
              <th style={{ ...TH_STYLE, width: 100 }}>교육 방법</th>
              <th style={{ ...TH_STYLE, width: 105 }}>시기 / 일정</th>
              <th style={{ ...TH_STYLE, width: 78 }}>시간</th>
              <th style={{ ...TH_STYLE, width: 88 }}>강사</th>
              <th style={{ ...TH_STYLE, width: 88 }}>비고</th>
              {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={disabled ? 8 : 9}
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    padding: 16,
                    color: "#64748b",
                    fontSize: 12.5,
                  }}
                >
                  입력된 교육 계획이 없습니다. [+ 교육 행 추가]를 눌러 주세요.
                </td>
              </tr>
            ) : (
              doc.rows.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.eduType}
                      onChange={(e) =>
                        updateRow(row.id, { eduType: e.target.value })
                      }
                      placeholder="정기/특별/MSDS"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.target}
                      onChange={(e) =>
                        updateRow(row.id, { target: e.target.value })
                      }
                      placeholder="전 근로자"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.content}
                      onChange={(e) =>
                        updateRow(row.id, { content: e.target.value })
                      }
                      placeholder="작업안전수칙 등"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.method}
                      onChange={(e) =>
                        updateRow(row.id, { method: e.target.value })
                      }
                      placeholder="집체·현장"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.schedule}
                      onChange={(e) =>
                        updateRow(row.id, { schedule: e.target.value })
                      }
                      placeholder="매분기"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.hours}
                      onChange={(e) =>
                        updateRow(row.id, { hours: e.target.value })
                      }
                      placeholder="6시간"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.instructor}
                      onChange={(e) =>
                        updateRow(row.id, { instructor: e.target.value })
                      }
                      placeholder="관리감독자"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.note}
                      onChange={(e) =>
                        updateRow(row.id, { note: e.target.value })
                      }
                    />
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeRow(row.id)}
                        style={{
                          padding: "3px 6px",
                          fontSize: 11,
                          color: "#dc2626",
                        }}
                      >
                        삭제
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- 2.1 안전보건관리 선임 현황 ----

function AppointmentForm21({
  doc,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: AppointmentDoc21;
  disabled: boolean;
  onUpdate: (next: AppointmentDoc21) => void;
  onMarkComplete: () => void;
}) {
  function updateRow(id: string, patch: Partial<AppointmentRow21>) {
    onUpdate({
      ...doc,
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function addRoleRow(rolePreset: string) {
    const row: AppointmentRow21 = {
      id: createEvalRowId("apt"),
      role: rolePreset,
      name: "",
      department: "",
      appointedDate: "",
      eduCompletedDate: "",
      note: "",
    };
    onUpdate({ ...doc, rows: [...doc.rows, row] });
  }

  function removeRow(id: string) {
    onUpdate({ ...doc, rows: doc.rows.filter((r) => r.id !== id) });
  }

  return (
    <div>
      <FormHeaderBar
        title="2.1 안전보건관리 선임 현황 (관리감독자 등)"
        desc="대표·관리감독자·안전/보건담당자 등 선임 인원과 법정 교육이수일을 입력해 주세요."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
      />

      {!disabled && (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            marginBottom: 8,
          }}
        >
          {["관리감독자", "안전보건관리담당자", "명예/작업반장", ""].map(
            (roleName, idx) => (
              <button
                key={`preset_apt_${idx}`}
                type="button"
                className="btn secondary"
                onClick={() => addRoleRow(roleName)}
                style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700 }}
              >
                + {roleName || "빈 행"} 추가
              </button>
            )
          )}
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            minWidth: 740,
          }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 170 }}>직책 / 선임 구분</th>
              <th style={{ ...TH_STYLE, width: 100 }}>성명</th>
              <th style={{ ...TH_STYLE, width: 115 }}>소속 / 라인</th>
              <th style={{ ...TH_STYLE, width: 132 }}>선임일</th>
              <th style={{ ...TH_STYLE, width: 132 }}>교육 이수일</th>
              <th style={TH_STYLE}>비고</th>
              {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={disabled ? 6 : 7}
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    padding: 16,
                    color: "#64748b",
                    fontSize: 12.5,
                  }}
                >
                  선임 내역이 없습니다. 위 버튼으로 인원을 추가해 주세요.
                </td>
              </tr>
            ) : (
              doc.rows.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.role}
                      onChange={(e) =>
                        updateRow(row.id, { role: e.target.value })
                      }
                      placeholder="예: 관리감독자"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.name}
                      onChange={(e) =>
                        updateRow(row.id, { name: e.target.value })
                      }
                      placeholder="성명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.department}
                      onChange={(e) =>
                        updateRow(row.id, { department: e.target.value })
                      }
                      placeholder="예: P5 라인"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      type="date"
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.appointedDate}
                      onChange={(e) =>
                        updateRow(row.id, { appointedDate: e.target.value })
                      }
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      type="date"
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.eduCompletedDate}
                      onChange={(e) =>
                        updateRow(row.id, { eduCompletedDate: e.target.value })
                      }
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.note}
                      onChange={(e) =>
                        updateRow(row.id, { note: e.target.value })
                      }
                      placeholder="자격·위탁기관 등"
                    />
                  </td>
                  {!disabled && (
                    <td style={{ ...TD_STYLE, textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeRow(row.id)}
                        style={{
                          padding: "3px 6px",
                          fontSize: 11,
                          color: "#dc2626",
                        }}
                      >
                        삭제
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- 2.2 안전보건관리 조직도 ----

function OrgChartForm22({
  doc,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: OrgChartDoc22;
  disabled: boolean;
  onUpdate: (next: OrgChartDoc22) => void;
  onMarkComplete: () => void;
}) {
  function updateSupervisor(id: string, patch: Partial<OrgSupervisorGroup>) {
    onUpdate({
      ...doc,
      supervisors: doc.supervisors.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    });
  }

  function addSupervisor() {
    const newGroup: OrgSupervisorGroup = {
      id: createEvalRowId("org"),
      role: "관리감독자",
      name: "",
      affiliation: "",
      membersText: "소속 작업자",
    };
    onUpdate({ ...doc, supervisors: [...doc.supervisors, newGroup] });
  }

  function removeSupervisor(id: string) {
    onUpdate({
      ...doc,
      supervisors: doc.supervisors.filter((s) => s.id !== id),
    });
  }

  return (
    <div>
      <FormHeaderBar
        title="2.2 안전보건관리 조직도"
        desc="직책·성명·구성원을 입력하면 아래 미리보기처럼 박스형 조직도가 자동으로 그려집니다."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
      />

      <div className="formgrid">
        <div className="field">
          <label style={{ fontSize: 12.5 }}>조직도 제목</label>
          <input
            className="input"
            disabled={disabled}
            value={doc.title}
            onChange={(e) => onUpdate({ ...doc, title: e.target.value })}
          />
        </div>
        <div className="field">
          <label style={{ fontSize: 12.5 }}>작성 / 개정 일자</label>
          <input
            type="date"
            className="input"
            disabled={disabled}
            value={doc.updatedDate}
            onChange={(e) => onUpdate({ ...doc, updatedDate: e.target.value })}
          />
        </div>
      </div>

      {/* 최상위: 대표이사 */}
      <div
        style={{
          marginTop: 10,
          padding: 10,
          borderRadius: 8,
          background: "#eff6ff",
          border: "1px solid #bfdbfe",
        }}
      >
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 800,
            color: "#1e40af",
            marginBottom: 6,
          }}
        >
          1단계 · 총괄 책임 (대표이사)
        </div>
        <div className="formgrid">
          <div className="field">
            <label style={{ fontSize: 11.5 }}>직책</label>
            <input
              className="input"
              disabled={disabled}
              value={doc.ceo.role}
              onChange={(e) =>
                onUpdate({ ...doc, ceo: { ...doc.ceo, role: e.target.value } })
              }
            />
          </div>
          <div className="field">
            <label style={{ fontSize: 11.5 }}>성명</label>
            <input
              className="input"
              disabled={disabled}
              value={doc.ceo.name}
              onChange={(e) =>
                onUpdate({ ...doc, ceo: { ...doc.ceo, name: e.target.value } })
              }
              placeholder="대표자 성명"
            />
          </div>
          <div className="field">
            <label style={{ fontSize: 11.5 }}>소속</label>
            <input
              className="input"
              disabled={disabled}
              value={doc.ceo.affiliation}
              onChange={(e) =>
                onUpdate({
                  ...doc,
                  ceo: { ...doc.ceo, affiliation: e.target.value },
                })
              }
            />
          </div>
        </div>
      </div>

      {/* 참모/자문: 위탁기관 */}
      <div
        style={{
          marginTop: 8,
          padding: 10,
          borderRadius: 8,
          background: "#f8fafc",
          border: "1px solid #cbd5e1",
        }}
      >
        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12.5,
            fontWeight: 800,
            color: "#334155",
            cursor: disabled ? "default" : "pointer",
            marginBottom: doc.safetyAdvisor.enabled ? 6 : 0,
          }}
        >
          <input
            type="checkbox"
            disabled={disabled}
            checked={doc.safetyAdvisor.enabled}
            onChange={(e) =>
              onUpdate({
                ...doc,
                safetyAdvisor: {
                  ...doc.safetyAdvisor,
                  enabled: e.target.checked,
                },
              })
            }
          />
          안전관리 위탁기관 / 자문 담당자 박스 표시
        </label>

        {doc.safetyAdvisor.enabled && (
          <div className="formgrid">
            <div className="field">
              <label style={{ fontSize: 11.5 }}>구분 / 직책</label>
              <input
                className="input"
                disabled={disabled}
                value={doc.safetyAdvisor.role}
                onChange={(e) =>
                  onUpdate({
                    ...doc,
                    safetyAdvisor: {
                      ...doc.safetyAdvisor,
                      role: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label style={{ fontSize: 11.5 }}>담당자 성명</label>
              <input
                className="input"
                disabled={disabled}
                value={doc.safetyAdvisor.name}
                onChange={(e) =>
                  onUpdate({
                    ...doc,
                    safetyAdvisor: {
                      ...doc.safetyAdvisor,
                      name: e.target.value,
                    },
                  })
                }
                placeholder="담당자명"
              />
            </div>
            <div className="field">
              <label style={{ fontSize: 11.5 }}>위탁기관명 / 소속</label>
              <input
                className="input"
                disabled={disabled}
                value={doc.safetyAdvisor.affiliation}
                onChange={(e) =>
                  onUpdate({
                    ...doc,
                    safetyAdvisor: {
                      ...doc.safetyAdvisor,
                      affiliation: e.target.value,
                    },
                  })
                }
                placeholder="예: ○○안전기술원"
              />
            </div>
          </div>
        )}
      </div>

      {/* 하위 조직: 관리감독자 및 작업반 */}
      <div
        style={{
          marginTop: 8,
          padding: 10,
          borderRadius: 8,
          background: "#f5f3ff",
          border: "1px solid #ddd6fe",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 8,
            flexWrap: "wrap",
            gap: 6,
          }}
        >
          <b style={{ fontSize: 12.5, color: "#5b21b6" }}>
            2단계 · 관리감독자 및 소속 작업반 ({doc.supervisors.length}개 팀)
          </b>
          {!disabled && (
            <button
              type="button"
              className="btn secondary"
              onClick={addSupervisor}
              style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700 }}
            >
              + 팀 / 관리감독자 추가
            </button>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {doc.supervisors.map((sup, idx) => (
            <div
              key={sup.id}
              style={{
                background: "#ffffff",
                border: "1px solid #c4b5fd",
                borderRadius: 8,
                padding: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 800, color: "#475569" }}>
                  조직 #{idx + 1}
                </span>
                {!disabled && (
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => removeSupervisor(sup.id)}
                    style={{
                      padding: "2px 7px",
                      fontSize: 11,
                      color: "#dc2626",
                    }}
                  >
                    삭제
                  </button>
                )}
              </div>
              <div className="formgrid">
                <div className="field">
                  <label style={{ fontSize: 11.5 }}>직책</label>
                  <input
                    className="input"
                    disabled={disabled}
                    value={sup.role}
                    onChange={(e) =>
                      updateSupervisor(sup.id, { role: e.target.value })
                    }
                    placeholder="관리감독자"
                  />
                </div>
                <div className="field">
                  <label style={{ fontSize: 11.5 }}>성명</label>
                  <input
                    className="input"
                    disabled={disabled}
                    value={sup.name}
                    onChange={(e) =>
                      updateSupervisor(sup.id, { name: e.target.value })
                    }
                    placeholder="성명 입력"
                  />
                </div>
                <div className="field">
                  <label style={{ fontSize: 11.5 }}>부서 / 라인</label>
                  <input
                    className="input"
                    disabled={disabled}
                    value={sup.affiliation}
                    onChange={(e) =>
                      updateSupervisor(sup.id, { affiliation: e.target.value })
                    }
                    placeholder="예: P5 작업반"
                  />
                </div>
                <div className="field">
                  <label style={{ fontSize: 11.5 }}>
                    하위 구성원 (쉼표 구분)
                  </label>
                  <input
                    className="input"
                    disabled={disabled}
                    value={sup.membersText}
                    onChange={(e) =>
                      updateSupervisor(sup.id, { membersText: e.target.value })
                    }
                    placeholder="예: 김철수, 박영희 외 3명"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 실시간 박스형 조직도 자동 렌더링 미리보기 */}
      <div
        style={{
          marginTop: 12,
          padding: "16px 12px",
          borderRadius: 10,
          background: "#ffffff",
          border: "1.5px solid #0f172a",
        }}
      >
        <div
          style={{
            textAlign: "center",
            fontWeight: 900,
            fontSize: 15,
            color: "#0f172a",
            marginBottom: 2,
          }}
        >
          {doc.title || "안전보건관리 조직도"}
        </div>
        <div
          style={{
            textAlign: "center",
            fontSize: 11,
            color: "#64748b",
            marginBottom: 14,
          }}
        >
          [미리보기] 기준일자: {doc.updatedDate || "-"}
        </div>

        {/* 상단 대표이사 + 우측 위탁기관 */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexWrap: "wrap",
              gap: 0,
            }}
          >
            <div
              style={{
                border: "2px solid #1e3a8a",
                background: "#eff6ff",
                borderRadius: 8,
                padding: "8px 18px",
                minWidth: 190,
                textAlign: "center",
              }}
            >
              <div
                style={{ fontSize: 11, fontWeight: 800, color: "#1e3a8a" }}
              >
                {doc.ceo.role || "대표이사"}
              </div>
              <div
                style={{
                  fontSize: 14.5,
                  fontWeight: 900,
                  color: "#0f172a",
                  marginTop: 2,
                }}
              >
                {doc.ceo.name || "(미입력)"}
              </div>
              {doc.ceo.affiliation && (
                <div style={{ fontSize: 11, color: "#475569" }}>
                  {doc.ceo.affiliation}
                </div>
              )}
            </div>

            {doc.safetyAdvisor.enabled && (
              <div style={{ display: "flex", alignItems: "center" }}>
                <div
                  style={{
                    width: 24,
                    borderTop: "1.5px dashed #475569",
                  }}
                />
                <div
                  style={{
                    border: "1.5px dashed #475569",
                    background: "#f8fafc",
                    borderRadius: 8,
                    padding: "7px 14px",
                    minWidth: 155,
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{
                      fontSize: 10.5,
                      fontWeight: 800,
                      color: "#334155",
                    }}
                  >
                    {doc.safetyAdvisor.role || "안전관리 위탁기관"}
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 800,
                      color: "#0f172a",
                      marginTop: 2,
                    }}
                  >
                    {doc.safetyAdvisor.name || "(미입력)"}
                  </div>
                  {doc.safetyAdvisor.affiliation && (
                    <div style={{ fontSize: 10.5, color: "#475569" }}>
                      {doc.safetyAdvisor.affiliation}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {doc.supervisors.length > 0 && (
            <>
              <div
                style={{ width: 2, height: 22, background: "#0f172a" }}
              />
              <div
                style={{
                  width: "80%",
                  borderTop: "2px solid #0f172a",
                  marginBottom: 0,
                }}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                  gap: 12,
                  width: "100%",
                  paddingTop: 10,
                }}
              >
                {doc.supervisors.map((sup) => (
                  <div
                    key={`preview_${sup.id}`}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      minWidth: 145,
                      maxWidth: 195,
                    }}
                  >
                    <div
                      style={{
                        border: "1.5px solid #5b21b6",
                        background: "#f5f3ff",
                        borderRadius: 7,
                        padding: "7px 12px",
                        width: "100%",
                        textAlign: "center",
                        boxSizing: "border-box",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          color: "#5b21b6",
                        }}
                      >
                        {sup.role || "관리감독자"}
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 900,
                          color: "#0f172a",
                          marginTop: 2,
                        }}
                      >
                        {sup.name || "(미입력)"}
                      </div>
                      {sup.affiliation && (
                        <div style={{ fontSize: 10.5, color: "#475569" }}>
                          {sup.affiliation}
                        </div>
                      )}
                    </div>
                    <div
                      style={{ width: 1.5, height: 12, background: "#64748b" }}
                    />
                    <div
                      style={{
                        border: "1px solid #94a3b8",
                        background: "#ffffff",
                        borderRadius: 6,
                        padding: "5px 9px",
                        width: "100%",
                        fontSize: 11,
                        color: "#334155",
                        textAlign: "center",
                        boxSizing: "border-box",
                        wordBreak: "keep-all",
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
      </div>
    </div>
  );
}

// ---- Part A 라우터 컴포넌트 ----

export default function EvalFormsPartA({
  code,
  partner,
  ceoName,
  evalYear,
  disabled,
  docPayloads,
  onChangePayload,
  onChangeStatus,
}: EvalFormsPartAProps) {
  if (code === "1.1") {
    const doc = docPayloads["1.1"] || createDefaultPolicyDoc(partner, ceoName);
    return (
      <PolicyForm11
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("1.1", next)}
        onMarkComplete={() => onChangeStatus("1.1", "보유")}
      />
    );
  }

if (code === "1.2") {
    const doc = docPayloads["1.2"] || createDefaultEduPlanDoc(evalYear);
    return (
      <EduPlanForm12
        doc={doc}
        evalYear={evalYear}
        disabled={disabled}
        eduRows41={docPayloads["4.1"]?.rows || []}
        emergencyRows112={docPayloads["11.2"]?.rows || []}
        onUpdate={(next) => onChangePayload("1.2", next)}
        onMarkComplete={() => onChangeStatus("1.2", "보유")}
      />
    );
  }

  if (code === "2.1") {
    const doc = docPayloads["2.1"] || createDefaultAppointmentDoc();
    return (
      <AppointmentForm21
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("2.1", next)}
        onMarkComplete={() => onChangeStatus("2.1", "보유")}
      />
    );
  }

  if (code === "2.2") {
    const doc = docPayloads["2.2"] || createDefaultOrgChartDoc(partner, ceoName);
    return (
      <OrgChartForm22
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("2.2", next)}
        onMarkComplete={() => onChangeStatus("2.2", "보유")}
      />
    );
  }

  return null;
}