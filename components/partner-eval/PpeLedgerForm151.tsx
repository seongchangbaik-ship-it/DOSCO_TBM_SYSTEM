"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  EvalCheckStatus,
  EvalDocPayloads,
  createDefaultPpeDoc,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

type BasePpeDoc151 = NonNullable<EvalDocPayloads["15.1"]>;

export interface PpeItemEntry151 {
  id: string;
  name: string;
  qty: string;
  enabled: boolean;
}

export interface PpeLineGroup151 {
  id: string;
  issuedDate: string;
  lineName: string;
  headcount: string;
  items: PpeItemEntry151[];
  receiverName: string;
  signatureDataUrl: string;
  managerName: string;
  note: string;
}

export interface PpeMonthlySheet151 {
  id: string;
  month: number; // 1 ~ 12
  managerDefault: string;
  blankBlocks: number; // 하단 수기용 빈 라인 블록 수 (0 ~ 3)
  customItemNames?: string[];
  groups: PpeLineGroup151[];
}

export interface PpeDocWithMonthly151 extends BasePpeDoc151 {
  monthlySheets?: PpeMonthlySheet151[];
}

export const DEFAULT_PPE_ITEMS_7: string[] = [
  "면장갑",
  "토시",
  "귀마개",
  "비닐장갑",
  "마스크",
  "용접장갑",
  "안전모",
];

const EXTRA_PPE_SUGGESTIONS: string[] = [
  "안전화",
  "보안경",
  "방진마스크",
  "안전대",
  "방열장갑",
];

const PARTNER_LINE_PRESETS: Record<string, string[]> = {
  다인스틸: ["P5", "P9", "P10", "P5(야간)", "P9(야간)"],
  나로스틸: ["C1", "P1", "P7", "P8", "P7(야간)"],
  세현스틸: [
    "SL2",
    "SL5",
    "SCP1",
    "SCP2",
    "1공무",
    "2공무",
    "1품질",
    "2품질",
  ],
  에스로지스: ["1출하", "2출하"],
};

const PARTNER_DEFAULT_CEO: Record<string, string> = {
  다인스틸: "유정호",
  나로스틸: "홍정원",
  세현스틸: "박필광",
};

export function getDefaultCeoByPartner(
  partner: string,
  ceoName: string,
  policyCeoName?: string
): string {
  const direct = (ceoName || policyCeoName || "").trim();
  if (direct) return direct;
  const p = (partner || "").trim();
  const keys = Object.keys(PARTNER_DEFAULT_CEO);
  for (let i = 0; i < keys.length; i++) {
    if (p.indexOf(keys[i]) !== -1) return PARTNER_DEFAULT_CEO[keys[i]];
  }
  return "";
}

function getPartnerLines(partner: string): string[] {
  const p = (partner || "").trim();
  const keys = Object.keys(PARTNER_LINE_PRESETS);
  for (let i = 0; i < keys.length; i++) {
    if (p.indexOf(keys[i]) !== -1) return PARTNER_LINE_PRESETS[keys[i]];
  }
  return [];
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function makeDefaultDateForMonth(evalYear: number, month: number): string {
  const now = new Date();
  const y = evalYear || now.getFullYear();
  const m = Math.min(12, Math.max(1, month));
  if (now.getFullYear() === y && now.getMonth() + 1 === m) {
    return `${y}-${pad2(m)}-${pad2(now.getDate())}`;
  }
  return `${y}-${pad2(m)}-01`;
}

export function createDefaultPpeItems(
  extraNames: string[] = []
): PpeItemEntry151[] {
  const base = DEFAULT_PPE_ITEMS_7.map((nm) => ({
    id: createEvalRowId("ppei"),
    name: nm,
    qty: "",
    enabled: true,
  }));
  const extras = extraNames
    .filter((nm) => DEFAULT_PPE_ITEMS_7.indexOf(nm) === -1)
    .map((nm) => ({
      id: createEvalRowId("ppei"),
      name: nm,
      qty: "",
      enabled: true,
    }));
  return [...base, ...extras];
}

export function createNewLineGroup(
  evalYear: number,
  month: number,
  lineName: string,
  managerName: string,
  customItemNames: string[] = []
): PpeLineGroup151 {
  return {
    id: createEvalRowId("ppel"),
    issuedDate: makeDefaultDateForMonth(evalYear, month),
    lineName,
    headcount: "",
    items: createDefaultPpeItems(customItemNames),
    receiverName: "",
    signatureDataUrl: "",
    managerName,
    note: "",
  };
}

export function resolvePpeMonthlySheets(
  rawPpeDoc: BasePpeDoc151 | undefined,
  evalYear: number,
  defaultManager: string
): PpeMonthlySheet151[] {
  const doc = (rawPpeDoc || createDefaultPpeDoc()) as PpeDocWithMonthly151;
  if (Array.isArray(doc.monthlySheets) && doc.monthlySheets.length > 0) {
    return doc.monthlySheets.map((sh) => ({
      id: sh.id || createEvalRowId("ppem"),
      month: Math.min(12, Math.max(1, Number(sh.month) || 1)),
      managerDefault: sh.managerDefault ?? defaultManager,
      blankBlocks: Math.min(5, Math.max(0, Number(sh.blankBlocks) || 0)),
      customItemNames: Array.isArray(sh.customItemNames)
        ? sh.customItemNames
        : [],
      groups: Array.isArray(sh.groups)
        ? sh.groups.map((g) => ({
            id: g.id || createEvalRowId("ppel"),
            issuedDate: g.issuedDate || makeDefaultDateForMonth(evalYear, sh.month || 1),
            lineName: g.lineName || "",
            headcount: g.headcount || "",
            items:
              Array.isArray(g.items) && g.items.length > 0
                ? g.items
                : createDefaultPpeItems(),
            receiverName: g.receiverName || "",
            signatureDataUrl: g.signatureDataUrl || "",
            managerName: g.managerName ?? (sh.managerDefault || defaultManager),
            note: g.note || "",
          }))
        : [],
    }));
  }

  const curMonth = new Date().getMonth() + 1;
  return [
    {
      id: createEvalRowId("ppem"),
      month: curMonth,
      managerDefault: defaultManager,
      blankBlocks: 0,
      customItemNames: [],
      groups: [createNewLineGroup(evalYear, curMonth, "", defaultManager)],
    },
  ];
}

function escapeHtml(str: string): string {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** 선택한 해당 월 대장 1장만 새 창에서 즉시 A4 인쇄 */
function openSingleMonthPrintWindow(
  sheet: PpeMonthlySheet151,
  companyName: string,
  defaultManager: string
) {
  const win = window.open("", "_blank", "width=880,height=980");
  if (!win) {
    alert("팝업 차단을 해제하거나 하단 [👁️ 미리보기]를 이용해 인쇄해 주세요.");
    return;
  }

  const monthStr = pad2(sheet.month);
  const blankCount = Math.min(5, Math.max(0, sheet.blankBlocks || 0));

  type RenderBlock = {
    seq: number;
    issuedDate: string;
    lineName: string;
    headcount: string;
    items: { name: string; qty: string }[];
    receiverName: string;
    signatureDataUrl: string;
    managerName: string;
    note: string;
  };

  const blocks: RenderBlock[] = [];
  for (let i = 0; i < sheet.groups.length; i++) {
    const g = sheet.groups[i];
    const activeItems = (g.items || []).filter((it) => it.enabled);
    const itemsToUse =
      activeItems.length > 0
        ? activeItems.map((it) => ({ name: it.name, qty: it.qty }))
        : DEFAULT_PPE_ITEMS_7.map((nm) => ({ name: nm, qty: "" }));
    blocks.push({
      seq: blocks.length + 1,
      issuedDate: g.issuedDate || "",
      lineName: g.lineName || "",
      headcount: g.headcount || "",
      items: itemsToUse,
      receiverName: g.receiverName || "",
      signatureDataUrl: g.signatureDataUrl || "",
      managerName: g.managerName || sheet.managerDefault || defaultManager,
      note: g.note || "",
    });
  }

  for (let b = 0; b < blankCount; b++) {
    blocks.push({
      seq: blocks.length + 1,
      issuedDate: "",
      lineName: "",
      headcount: "",
      items: DEFAULT_PPE_ITEMS_7.map((nm) => ({ name: nm, qty: "" })),
      receiverName: "",
      signatureDataUrl: "",
      managerName: sheet.managerDefault || defaultManager,
      note: "",
    });
  }

  if (blocks.length === 0) {
    blocks.push({
      seq: 1,
      issuedDate: "",
      lineName: "",
      headcount: "",
      items: DEFAULT_PPE_ITEMS_7.map((nm) => ({ name: nm, qty: "" })),
      receiverName: "",
      signatureDataUrl: "",
      managerName: sheet.managerDefault || defaultManager,
      note: "",
    });
  }

  const totalSubRows = blocks.reduce((s, b) => s + b.items.length, 0);
  const compact = totalSubRows >= 28;
  const rowH = totalSubRows >= 36 ? 19 : compact ? 22 : 26;
  const fontSize = totalSubRows >= 36 ? 9.5 : compact ? 10 : 10.8;

  let tbodyHtml = "";
  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const span = blk.items.length;
    for (let r = 0; r < span; r++) {
      const it = blk.items[r];
      const topBorder = r === 0 ? "border-top:1.5px solid #0f172a;" : "";
      if (r === 0) {
        const sigHtml = blk.signatureDataUrl
          ? `<img src="${blk.signatureDataUrl}" alt="서명" style="max-width:94%;max-height:${Math.max(
              32,
              span * rowH - 18
            )}px;object-fit:contain;display:block;margin:0 auto;" />${
              blk.receiverName
                ? `<div style="font-size:9px;color:#334155;margin-top:2px;font-weight:700;">${escapeHtml(
                    blk.receiverName
                  )}</div>`
                : ""
            }`
          : blk.receiverName
          ? `<div style="font-size:9.5px;color:#64748b;">(${escapeHtml(
              blk.receiverName
            )})</div>`
          : "";

        tbodyHtml += `<tr style="height:${rowH}px;${topBorder}">
          <td rowspan="${span}" style="font-weight:800;">${blk.seq}</td>
          <td rowspan="${span}">${escapeHtml(blk.issuedDate)}</td>
          <td rowspan="${span}" style="font-weight:800;">${escapeHtml(
          blk.lineName
        )}</td>
          <td rowspan="${span}" style="font-weight:700;">${escapeHtml(
          blk.headcount
        )}</td>
          <td>${escapeHtml(it.name)}</td>
          <td style="font-weight:700;">${escapeHtml(it.qty)}</td>
          <td rowspan="${span}" style="padding:3px;">${sigHtml}</td>
          <td rowspan="${span}" style="font-weight:700;">${escapeHtml(
          blk.managerName
        )}</td>
          <td rowspan="${span}">${escapeHtml(blk.note)}</td>
        </tr>`;
      } else {
        tbodyHtml += `<tr style="height:${rowH}px;">
          <td>${escapeHtml(it.name)}</td>
          <td style="font-weight:700;">${escapeHtml(it.qty)}</td>
        </tr>`;
      }
    }
  }

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>보호구 지급대장(${monthStr}월) - ${escapeHtml(companyName)}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  body {
    font-family: "Malgun Gothic", "Apple SD Gothic Neo", sans-serif;
    color: #0f172a;
    margin: 0;
    padding: 12px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .top-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-bottom: 10px;
  }
  .top-actions button {
    padding: 7px 14px;
    font-size: 13px;
    font-weight: 800;
    border-radius: 7px;
    cursor: pointer;
    border: 1px solid #0284c7;
    background: #0284c7;
    color: #fff;
  }
  .top-actions button.close-btn {
    background: #f1f5f9;
    color: #334155;
    border-color: #cbd5e1;
  }
  .title-wrap {
    position: relative;
    text-align: center;
    margin-bottom: 8px;
  }
  .title-wrap h1 {
    margin: 0;
    font-size: 21px;
    font-weight: 900;
    letter-spacing: 1px;
  }
  .company-tag {
    position: absolute;
    right: 2px;
    bottom: 2px;
    font-size: 11.5px;
    font-weight: 800;
    color: #334155;
  }
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    border: 1.8px solid #0f172a;
    font-size: ${fontSize}px;
  }
  th, td {
    border: 1px solid #0f172a;
    padding: 2px 4px;
    text-align: center;
    vertical-align: middle;
    word-break: keep-all;
    overflow-wrap: anywhere;
  }
  thead th {
    background: #f3e8ee;
    font-weight: 900;
    height: 28px;
    border-bottom: 1.5px solid #0f172a;
  }
  @media print {
    body { padding: 0; }
    .top-actions { display: none !important; }
  }
</style>
</head>
<body>
  <div class="top-actions">
    <button onclick="window.print()">🖨️ 인쇄 / PDF 저장</button>
    <button class="close-btn" onclick="window.close()">닫기</button>
  </div>
  <div class="title-wrap">
    <h1>보호구 지급대장( ${monthStr} 월)</h1>
    <span class="company-tag">${escapeHtml(companyName)}</span>
  </div>
  <table>
    <colgroup>
      <col style="width:6%" />
      <col style="width:13%" />
      <col style="width:10%" />
      <col style="width:7%" />
      <col style="width:16%" />
      <col style="width:12%" />
      <col style="width:15%" />
      <col style="width:11%" />
      <col style="width:10%" />
    </colgroup>
    <thead>
      <tr>
        <th>연번</th>
        <th>지급년월일</th>
        <th>지급라인</th>
        <th>인원</th>
        <th>보호구명</th>
        <th>수량</th>
        <th>수령자확인</th>
        <th>지급담당</th>
        <th>기타</th>
      </tr>
    </thead>
    <tbody>${tbodyHtml}</tbody>
  </table>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 180);
    };
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

// ---- 전자서명 모달 컴포넌트 ----

function ReceiverSignModal({
  lineLabel,
  initialName,
  initialSignUrl,
  onSave,
  onClose,
}: {
  lineLabel: string;
  initialName: string;
  initialSignUrl: string;
  onSave: (receiverName: string, signDataUrl: string) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<boolean>(false);
  const dirtyRef = useRef<boolean>(false);
  const [receiverName, setReceiverName] = useState<string>(initialName);
  const [hasSign, setHasSign] = useState<boolean>(Boolean(initialSignUrl));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const logicalW = 380;
    const logicalH = 165;
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "#0f172a";

    if (initialSignUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, logicalW, logicalH);
        ctx.drawImage(img, 0, 0, logicalW, logicalH);
      };
      img.src = initialSignUrl;
    }
  }, [initialSignUrl]);

  function getPos(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = 380 / rect.width;
    const scaleY = 165 / rect.height;
    if ("touches" in e) {
      const t = e.touches[0] || e.changedTouches[0];
      return {
        x: (t.clientX - rect.left) * scaleX,
        y: (t.clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function startDraw(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    e.preventDefault();
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    drawingRef.current = true;
    dirtyRef.current = true;
    setHasSign(true);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function moveDraw(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    if (!drawingRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function endDraw() {
    drawingRef.current = false;
  }

  function handleClear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, 380, 165);
    }
    dirtyRef.current = true;
    setHasSign(false);
  }

  function handleConfirm() {
    if (!hasSign) {
      onSave(receiverName.trim(), "");
      onClose();
      return;
    }
    if (!dirtyRef.current && initialSignUrl) {
      onSave(receiverName.trim(), initialSignUrl);
      onClose();
      return;
    }
    const dataUrl = canvasRef.current?.toDataURL("image/png") || "";
    onSave(receiverName.trim(), dataUrl);
    onClose();
  }

  return (
    <div
      className="no-print"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1550,
        background: "rgba(15, 23, 42, 0.65)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 430,
          background: "#ffffff",
          borderRadius: 14,
          padding: 18,
          boxShadow: "0 20px 44px rgba(15, 23, 42, 0.3)",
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
          <b style={{ fontSize: 15.5, color: "#0f172a" }}>
            ✍️ 수령자 확인 서명 ({lineLabel || "라인 미지정"})
          </b>
          <button
            type="button"
            className="btn secondary"
            onClick={onClose}
            style={{ padding: "3px 9px", fontSize: 12 }}
          >
            닫기
          </button>
        </div>

        <div style={{ marginBottom: 10 }}>
          <label
            style={{
              display: "block",
              fontSize: 12,
              fontWeight: 700,
              color: "#334155",
              marginBottom: 4,
            }}
          >
            수령 대표자 성명 (선택)
          </label>
          <input
            className="input"
            value={receiverName}
            onChange={(e) => setReceiverName(e.target.value)}
            placeholder="예: 강정민 반장 (비워두면 서명만 표시)"
            style={{ padding: "6px 9px", fontSize: 12.5 }}
          />
        </div>

        <div
          style={{
            position: "relative",
            border: "2px dashed #94a3b8",
            borderRadius: 10,
            background: "#f8fafc",
            overflow: "hidden",
          }}
        >
          {!hasSign && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#94a3b8",
                fontSize: 12.5,
                pointerEvents: "none",
              }}
            >
              손가락 또는 마우스로 서명해 주세요
            </div>
          )}
          <canvas
            ref={canvasRef}
            style={{
              width: "100%",
              height: 165,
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

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 12,
            gap: 8,
          }}
        >
          <button
            type="button"
            className="btn secondary"
            onClick={handleClear}
            style={{ padding: "7px 11px", fontSize: 12, color: "#dc2626" }}
          >
            서명 지우기 (수기 전환)
          </button>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="btn secondary"
              onClick={onClose}
              style={{ padding: "7px 12px", fontSize: 12.5 }}
            >
              취소
            </button>
            <button
              type="button"
              className="btn"
              onClick={handleConfirm}
              style={{
                padding: "7px 16px",
                fontSize: 12.5,
                fontWeight: 800,
                background: "#0f766e",
                borderColor: "#0f766e",
              }}
            >
              서명 적용
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- 메인 폼 컴포넌트 ----

interface PpeLedgerForm151Props {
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

const INPUT_SM: React.CSSProperties = {
  width: "100%",
  padding: "5px 7px",
  fontSize: 12,
  border: "1px solid #cbd5e1",
  borderRadius: 6,
  boxSizing: "border-box",
  background: "#ffffff",
};

export default function PpeLedgerForm151({
  partner,
  ceoName,
  evalYear,
  disabled,
  docPayloads,
  onChangePayload,
  onChangeStatus,
}: PpeLedgerForm151Props) {
  const defaultManager = getDefaultCeoByPartner(
    partner,
    ceoName,
    docPayloads["1.1"]?.ceoName
  );
  const baseDoc = (docPayloads["15.1"] ||
    createDefaultPpeDoc()) as PpeDocWithMonthly151;
  const sheets = resolvePpeMonthlySheets(baseDoc, evalYear, defaultManager);

  const [activeSheetId, setActiveSheetId] = useState<string>(
    sheets[0]?.id || ""
  );
  const [monthToAdd, setMonthToAdd] = useState<number>(() => {
    const used = sheets.map((s) => s.month);
    for (let m = 1; m <= 12; m++) {
      if (used.indexOf(m) === -1) return m;
    }
    return new Date().getMonth() + 1;
  });
  const [customItemInputs, setCustomItemInputs] = useState<
    Record<string, string>
  >({});
  const [signModalGroupId, setSignModalGroupId] = useState<string | null>(null);

  const activeSheet =
    sheets.find((s) => s.id === activeSheetId) || sheets[0];
  const partnerLines = getPartnerLines(partner);

  function commitSheets(nextSheets: PpeMonthlySheet151[]) {
    const sorted = [...nextSheets].sort((a, b) => a.month - b.month);
    const nextDoc: PpeDocWithMonthly151 = {
      ...baseDoc,
      monthlySheets: sorted,
    };
    onChangePayload("15.1", nextDoc as BasePpeDoc151);
  }

  function updateActiveSheet(patch: Partial<PpeMonthlySheet151>) {
    if (!activeSheet) return;
    commitSheets(
      sheets.map((sh) =>
        sh.id === activeSheet.id ? { ...sh, ...patch } : sh
      )
    );
  }

  function handleAddMonthSheet(targetMonth: number) {
    if (disabled) return;
    const existing = sheets.find((s) => s.month === targetMonth);
    if (existing) {
      setActiveSheetId(existing.id);
      return;
    }
    const newSheet: PpeMonthlySheet151 = {
      id: createEvalRowId("ppem"),
      month: targetMonth,
      managerDefault: defaultManager,
      blankBlocks: 0,
      customItemNames: activeSheet?.customItemNames || [],
      groups: [
        createNewLineGroup(
          evalYear,
          targetMonth,
          partnerLines[0] || "",
          defaultManager,
          activeSheet?.customItemNames || []
        ),
      ],
    };
    commitSheets([...sheets, newSheet]);
    setActiveSheetId(newSheet.id);
  }

  function handleCopyToNextMonth() {
    if (disabled || !activeSheet) return;
    const usedMonths = sheets.map((s) => s.month);
    let nextM = activeSheet.month < 12 ? activeSheet.month + 1 : 1;
    if (usedMonths.indexOf(nextM) !== -1) {
      const free = Array.from({ length: 12 }, (_, i) => i + 1).find(
        (m) => usedMonths.indexOf(m) === -1
      );
      if (!free) {
        alert("1월~12월 대장이 모두 생성되어 있습니다.");
        return;
      }
      nextM = free;
    }

    const copiedGroups: PpeLineGroup151[] = activeSheet.groups.map((g) => ({
      ...g,
      id: createEvalRowId("ppel"),
      issuedDate: makeDefaultDateForMonth(evalYear, nextM),
      signatureDataUrl: "", // 새 달은 서명만 초기화
      items: g.items.map((it) => ({
        ...it,
        id: createEvalRowId("ppei"),
      })),
    }));

    const newSheet: PpeMonthlySheet151 = {
      id: createEvalRowId("ppem"),
      month: nextM,
      managerDefault: activeSheet.managerDefault || defaultManager,
      blankBlocks: activeSheet.blankBlocks,
      customItemNames: [...(activeSheet.customItemNames || [])],
      groups:
        copiedGroups.length > 0
          ? copiedGroups
          : [createNewLineGroup(evalYear, nextM, "", defaultManager)],
    };

    commitSheets([...sheets, newSheet]);
    setActiveSheetId(newSheet.id);
  }

  function handleDeleteActiveSheet() {
    if (disabled || !activeSheet) return;
    if (sheets.length <= 1) {
      alert("최소 1개 월의 지급대장은 유지해야 합니다.");
      return;
    }
    if (
      !window.confirm(
        `[${pad2(activeSheet.month)}월] 보호구 지급대장을 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    const remain = sheets.filter((s) => s.id !== activeSheet.id);
    commitSheets(remain);
    setActiveSheetId(remain[0]?.id || "");
  }

  function addLineGroup(linePreset = "") {
    if (disabled || !activeSheet) return;
    const mgr = activeSheet.managerDefault || defaultManager;
    const nextGroup = createNewLineGroup(
      evalYear,
      activeSheet.month,
      linePreset,
      mgr,
      activeSheet.customItemNames || []
    );
    updateActiveSheet({
      groups: [...activeSheet.groups, nextGroup],
    });
  }

  function addAllPartnerMajorLines() {
    if (disabled || !activeSheet || partnerLines.length === 0) return;
    const mainLines = partnerLines.filter((l) => l.indexOf("(야간)") === -1);
    const targets = mainLines.length > 0 ? mainLines : partnerLines;
    const mgr = activeSheet.managerDefault || defaultManager;
    const existingEmpty =
      activeSheet.groups.length === 1 &&
      !activeSheet.groups[0].lineName.trim() &&
      !activeSheet.groups[0].headcount.trim();

    const created = targets.map((ln) =>
      createNewLineGroup(
        evalYear,
        activeSheet.month,
        ln,
        mgr,
        activeSheet.customItemNames || []
      )
    );
    updateActiveSheet({
      groups: existingEmpty ? created : [...activeSheet.groups, ...created],
    });
  }

  function updateGroup(groupId: string, patch: Partial<PpeLineGroup151>) {
    if (!activeSheet) return;
    updateActiveSheet({
      groups: activeSheet.groups.map((g) =>
        g.id === groupId ? { ...g, ...patch } : g
      ),
    });
  }

  function removeGroup(groupId: string) {
    if (!activeSheet) return;
    if (
      activeSheet.groups.length > 1 &&
      !window.confirm("이 지급라인 내역을 삭제하시겠습니까?")
    ) {
      return;
    }
    updateActiveSheet({
      groups: activeSheet.groups.filter((g) => g.id !== groupId),
    });
  }

  function toggleGroupItemByName(group: PpeLineGroup151, itemName: string) {
    const found = group.items.find((it) => it.name === itemName);
    if (found) {
      const enabledCnt = group.items.filter((it) => it.enabled).length;
      if (found.enabled && enabledCnt <= 1) {
        alert("최소 1개 이상의 지급품목이 선택되어야 합니다.");
        return;
      }
      updateGroup(group.id, {
        items: group.items.map((it) =>
          it.id === found.id ? { ...it, enabled: !it.enabled } : it
        ),
      });
    } else {
      updateGroup(group.id, {
        items: [
          ...group.items,
          {
            id: createEvalRowId("ppei"),
            name: itemName,
            qty: "",
            enabled: true,
          },
        ],
      });
    }
  }

  function updateItemQty(
    group: PpeLineGroup151,
    itemId: string,
    qty: string
  ) {
    updateGroup(group.id, {
      items: group.items.map((it) => (it.id === itemId ? { ...it, qty } : it)),
    });
  }

  function handleAddCustomItem(group: PpeLineGroup151) {
    if (disabled || !activeSheet) return;
    const raw = (customItemInputs[group.id] || "").trim();
    if (!raw) return;

    const existing = group.items.find((it) => it.name === raw);
    const nextGroupItems = existing
      ? group.items.map((it) =>
          it.id === existing.id ? { ...it, enabled: true } : it
        )
      : [
          ...group.items,
          {
            id: createEvalRowId("ppei"),
            name: raw,
            qty: "",
            enabled: true,
          },
        ];

    const prevCustom = activeSheet.customItemNames || [];
    const isNewCustom =
      DEFAULT_PPE_ITEMS_7.indexOf(raw) === -1 &&
      EXTRA_PPE_SUGGESTIONS.indexOf(raw) === -1 &&
      prevCustom.indexOf(raw) === -1;

    updateActiveSheet({
      customItemNames: isNewCustom ? [...prevCustom, raw] : prevCustom,
      groups: activeSheet.groups.map((g) =>
        g.id === group.id ? { ...g, items: nextGroupItems } : g
      ),
    });

    setCustomItemInputs((prev) => ({ ...prev, [group.id]: "" }));
  }

  const signingGroup = activeSheet?.groups.find(
    (g) => g.id === signModalGroupId
  );

  const allChipNames = [
    ...DEFAULT_PPE_ITEMS_7,
    ...EXTRA_PPE_SUGGESTIONS,
    ...((activeSheet?.customItemNames || []).filter(
      (nm) =>
        DEFAULT_PPE_ITEMS_7.indexOf(nm) === -1 &&
        EXTRA_PPE_SUGGESTIONS.indexOf(nm) === -1
    )),
  ];

  return (
    <div>
      {/* 상단 타이틀 바 */}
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
            다-6. 개인보호구 지급대장 (월별 · 라인 대표 일괄 수령)
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            라인별 인원·품목·수량을 입력한 뒤 화면에서 바로 서명받거나, 빈 서명칸으로
            출력해 현장에서 수기 서명을 받을 수 있습니다.
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {activeSheet && (
            <button
              type="button"
              className="btn secondary"
              onClick={() =>
                openSingleMonthPrintWindow(
                  activeSheet,
                  partner || "협력사",
                  defaultManager
                )
              }
              style={{
                padding: "5px 10px",
                fontSize: 12,
                fontWeight: 800,
                color: "#0369a1",
                borderColor: "#7dd3fc",
                background: "#f0f9ff",
              }}
            >
              🖨️ 이 달({pad2(activeSheet.month)}월) 대장만 바로 인쇄
            </button>
          )}
          <button
            type="button"
            className="btn"
            disabled={disabled}
            onClick={() => onChangeStatus("15.1", "보유")}
            style={{
              padding: "5px 11px",
              fontSize: 12,
              fontWeight: 800,
              background: "#15803d",
              borderColor: "#15803d",
            }}
          >
            ✓ 작성 완료(보유) 처리
          </button>
        </div>
      </div>

      {/* 월별 탭 바 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          background: "#ffffff",
          border: "1px solid #cbd5e1",
          borderRadius: 10,
          padding: "9px 12px",
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: "#334155" }}>
            📅 지급 월:
          </span>
          {sheets.map((sh) => {
            const isAct = sh.id === activeSheet?.id;
            return (
              <button
                key={sh.id}
                type="button"
                onClick={() => setActiveSheetId(sh.id)}
                style={{
                  padding: "5px 12px",
                  borderRadius: 999,
                  border: isAct ? "1.5px solid #0f766e" : "1px solid #cbd5e1",
                  background: isAct ? "#0f766e" : "#f8fafc",
                  color: isAct ? "#ffffff" : "#334155",
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {pad2(sh.month)}월 ({sh.groups.length}건)
              </button>
            );
          })}
        </div>

        {!disabled && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className="btn secondary"
              onClick={handleCopyToNextMonth}
              style={{
                padding: "4px 9px",
                fontSize: 11.5,
                fontWeight: 800,
                color: "#0f766e",
                borderColor: "#99f6e4",
                background: "#f0fdfa",
              }}
            >
              📋 현재 달 복사 → 다음 달 생성
            </button>

            <div style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
              <select
                value={monthToAdd}
                onChange={(e) => setMonthToAdd(Number(e.target.value))}
                style={{
                  padding: "4px 6px",
                  fontSize: 12,
                  borderRadius: 6,
                  border: "1px solid #cbd5e1",
                }}
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {pad2(m)}월
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn secondary"
                onClick={() => handleAddMonthSheet(monthToAdd)}
                style={{ padding: "4px 8px", fontSize: 11.5, fontWeight: 700 }}
              >
                + 월 추가
              </button>
            </div>

            {sheets.length > 1 && (
              <button
                type="button"
                className="btn secondary"
                onClick={handleDeleteActiveSheet}
                style={{
                  padding: "4px 8px",
                  fontSize: 11.5,
                  color: "#dc2626",
                }}
              >
                이 달 삭제
              </button>
            )}
          </div>
        )}
      </div>

      {activeSheet && (
        <>
          {/* 해당 월 공통 설정 + 빠른 라인 추가 바 */}
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              borderRadius: 10,
              padding: "10px 12px",
              marginBottom: 12,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <b style={{ fontSize: 13.5, color: "#0f172a" }}>
                보호구 지급대장( {pad2(activeSheet.month)} 월)
              </b>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 700,
                  color: "#334155",
                }}
              >
                기본 지급담당:
                <input
                  disabled={disabled}
                  value={activeSheet.managerDefault}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateActiveSheet({
                      managerDefault: val,
                      groups: activeSheet.groups.map((g) =>
                        !g.managerName ||
                        g.managerName === activeSheet.managerDefault
                          ? { ...g, managerName: val }
                          : g
                      ),
                    });
                  }}
                  placeholder={defaultManager || "대표자명"}
                  style={{ ...INPUT_SM, width: 96, fontWeight: 800 }}
                />
              </label>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 700,
                  color: "#334155",
                }}
              >
                하단 수기용 빈 칸:
                <select
                  disabled={disabled}
                  value={activeSheet.blankBlocks}
                  onChange={(e) =>
                    updateActiveSheet({
                      blankBlocks: Number(e.target.value) || 0,
                    })
                  }
                  style={{ ...INPUT_SM, width: 78 }}
                >
                  <option value={0}>0칸</option>
                  <option value={1}>1칸</option>
                  <option value={2}>2칸</option>
                  <option value={3}>3칸</option>
                </select>
              </label>
            </div>

            {!disabled && (
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
                {partnerLines.length > 0 && (
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={addAllPartnerMajorLines}
                    style={{
                      padding: "4px 9px",
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: "#5b21b6",
                      borderColor: "#ddd6fe",
                      background: "#f5f3ff",
                    }}
                  >
                    + 주요 라인 일괄 추가
                  </button>
                )}
                {partnerLines.map((ln) => (
                  <button
                    key={ln}
                    type="button"
                    className="btn secondary"
                    onClick={() => addLineGroup(ln)}
                    style={{
                      padding: "4px 8px",
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    + {ln}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn"
                  onClick={() => addLineGroup("")}
                  style={{
                    padding: "4px 10px",
                    fontSize: 12,
                    fontWeight: 800,
                    background: "#0f766e",
                    borderColor: "#0f766e",
                  }}
                >
                  + 라인 지급 추가
                </button>
              </div>
            )}
          </div>

          {/* 라인별 지급 내역 카드 목록 */}
          {activeSheet.groups.length === 0 ? (
            <div
              style={{
                border: "1.5px dashed #cbd5e1",
                borderRadius: 10,
                background: "#ffffff",
                padding: "24px 16px",
                textAlign: "center",
                color: "#64748b",
                fontSize: 13,
              }}
            >
              등록된 지급라인 내역이 없습니다. 위{" "}
              <b>[+ 주요 라인 일괄 추가]</b> 또는 <b>[+ 라인 지급 추가]</b>를 눌러
              추가해 주세요.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {activeSheet.groups.map((grp, gIdx) => {
                const enabledItems = grp.items.filter((it) => it.enabled);
                return (
                  <div
                    key={grp.id}
                    style={{
                      background: "#ffffff",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: 10,
                      padding: 12,
                    }}
                  >
                    {/* 1줄: 연번 + 기본 메타 + 수령자 서명 + 삭제 */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                        marginBottom: 10,
                        paddingBottom: 8,
                        borderBottom: "1px dashed #e2e8f0",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                          flex: "1 1 520px",
                        }}
                      >
                        <span
                          style={{
                            background: "#0f172a",
                            color: "#ffffff",
                            fontSize: 12,
                            fontWeight: 800,
                            padding: "3px 9px",
                            borderRadius: 6,
                          }}
                        >
                          연번 {gIdx + 1}
                        </span>

                        <label
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          지급일
                          <input
                            type="date"
                            disabled={disabled}
                            value={grp.issuedDate}
                            onChange={(e) =>
                              updateGroup(grp.id, {
                                issuedDate: e.target.value,
                              })
                            }
                            style={{ ...INPUT_SM, width: 132 }}
                          />
                        </label>

                        <label
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          지급라인
                          <input
                            disabled={disabled}
                            list={`ppe_lines_${activeSheet.id}`}
                            value={grp.lineName}
                            onChange={(e) =>
                              updateGroup(grp.id, { lineName: e.target.value })
                            }
                            placeholder="예: P5"
                            style={{
                              ...INPUT_SM,
                              width: 88,
                              fontWeight: 800,
                            }}
                          />
                        </label>

                        <label
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          인원
                          <input
                            disabled={disabled}
                            value={grp.headcount}
                            onChange={(e) =>
                              updateGroup(grp.id, { headcount: e.target.value })
                            }
                            placeholder="예: 12"
                            style={{
                              ...INPUT_SM,
                              width: 64,
                              textAlign: "center",
                              fontWeight: 700,
                            }}
                          />
                        </label>

                        <label
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          지급담당
                          <input
                            disabled={disabled}
                            value={grp.managerName}
                            onChange={(e) =>
                              updateGroup(grp.id, {
                                managerName: e.target.value,
                              })
                            }
                            placeholder={defaultManager || "담당자"}
                            style={{ ...INPUT_SM, width: 84, fontWeight: 700 }}
                          />
                        </label>

                        <label
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          기타
                          <input
                            disabled={disabled}
                            value={grp.note}
                            onChange={(e) =>
                              updateGroup(grp.id, { note: e.target.value })
                            }
                            placeholder="비고"
                            style={{ ...INPUT_SM, width: 100 }}
                          />
                        </label>
                      </div>

                      {/* 수령자확인 서명 버튼 + 삭제 */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        {grp.signatureDataUrl ? (
                          <div
                            onClick={() => {
                              if (!disabled) setSignModalGroupId(grp.id);
                            }}
                            title="클릭하여 다시 서명하거나 지우기"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "3px 9px",
                              borderRadius: 8,
                              border: "1.5px solid #16a34a",
                              background: "#f0fdf4",
                              cursor: disabled ? "default" : "pointer",
                            }}
                          >
                            <img
                              src={grp.signatureDataUrl}
                              alt="수령 서명"
                              style={{
                                height: 26,
                                width: 56,
                                objectFit: "contain",
                                background: "#ffffff",
                                borderRadius: 4,
                                border: "1px solid #bbf7d0",
                              }}
                            />
                            <span
                              style={{
                                fontSize: 11.5,
                                fontWeight: 800,
                                color: "#15803d",
                              }}
                            >
                              {grp.receiverName
                                ? `${grp.receiverName} 서명됨`
                                : "서명 완료"}
                            </span>
                          </div>
                        ) : (
                          !disabled && (
                            <button
                              type="button"
                              className="btn secondary"
                              onClick={() => setSignModalGroupId(grp.id)}
                              style={{
                                padding: "5px 10px",
                                fontSize: 12,
                                fontWeight: 800,
                                color: "#0f766e",
                                borderColor: "#5eead4",
                                background: "#f0fdfa",
                              }}
                            >
                              ✍️ 바로 서명하기
                            </button>
                          )
                        )}

                        {!disabled && (
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={() => removeGroup(grp.id)}
                            style={{
                              padding: "5px 8px",
                              fontSize: 11.5,
                              color: "#dc2626",
                            }}
                          >
                            삭제
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 2줄: 지급품목 선택 칩 + 직접 추가 */}
                    {!disabled && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 5,
                          marginBottom: 8,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 800,
                            color: "#475569",
                            marginRight: 2,
                          }}
                        >
                          품목 선택:
                        </span>
                        {allChipNames.map((nm) => {
                          const active = grp.items.some(
                            (it) => it.name === nm && it.enabled
                          );
                          return (
                            <button
                              key={`${grp.id}_chip_${nm}`}
                              type="button"
                              onClick={() => toggleGroupItemByName(grp, nm)}
                              style={{
                                padding: "3px 8px",
                                borderRadius: 999,
                                border: active
                                  ? "1.5px solid #2563eb"
                                  : "1px solid #cbd5e1",
                                background: active ? "#eff6ff" : "#f8fafc",
                                color: active ? "#1d4ed8" : "#64748b",
                                fontSize: 11.5,
                                fontWeight: active ? 800 : 600,
                                cursor: "pointer",
                              }}
                            >
                              {active ? `✓ ${nm}` : `+ ${nm}`}
                            </button>
                          );
                        })}

                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            marginLeft: 4,
                          }}
                        >
                          <input
                            value={customItemInputs[grp.id] || ""}
                            onChange={(e) =>
                              setCustomItemInputs((prev) => ({
                                ...prev,
                                [grp.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddCustomItem(grp);
                              }
                            }}
                            placeholder="새 품목명 입력"
                            style={{
                              ...INPUT_SM,
                              width: 108,
                              padding: "3px 7px",
                              fontSize: 11.5,
                            }}
                          />
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={() => handleAddCustomItem(grp)}
                            style={{
                              padding: "3px 8px",
                              fontSize: 11.5,
                              fontWeight: 800,
                              color: "#1d4ed8",
                              borderColor: "#93c5fd",
                              background: "#eff6ff",
                            }}
                          >
                            + 품목 추가
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 3줄: 선택된 품목별 수량 입력 그리드 */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fill, minmax(175px, 1fr))",
                        gap: 6,
                        background: "#f8fafc",
                        padding: 8,
                        borderRadius: 8,
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      {enabledItems.map((it) => (
                        <div
                          key={it.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            background: "#ffffff",
                            border: "1px solid #cbd5e1",
                            borderRadius: 6,
                            padding: "4px 7px",
                          }}
                        >
                          <span
                            style={{
                              fontSize: 12,
                              fontWeight: 800,
                              color: "#0f172a",
                              minWidth: 56,
                              wordBreak: "keep-all",
                            }}
                          >
                            {it.name}
                          </span>
                          <input
                            disabled={disabled}
                            value={it.qty}
                            onChange={(e) =>
                              updateItemQty(grp, it.id, e.target.value)
                            }
                            placeholder="수량 (예: 600EA)"
                            style={{
                              width: "100%",
                              border: "none",
                              borderBottom: "1px solid #e2e8f0",
                              padding: "2px 4px",
                              fontSize: 12,
                              fontWeight: 700,
                              textAlign: "right",
                              outline: "none",
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <datalist id={`ppe_lines_${activeSheet.id}`}>
            {partnerLines.map((ln) => (
              <option key={ln} value={ln} />
            ))}
          </datalist>
        </>
      )}

      {/* 수령자 서명 모달 */}
      {signingGroup && (
        <ReceiverSignModal
          lineLabel={signingGroup.lineName}
          initialName={signingGroup.receiverName}
          initialSignUrl={signingGroup.signatureDataUrl}
          onSave={(rName, sUrl) =>
            updateGroup(signingGroup.id, {
              receiverName: rName,
              signatureDataUrl: sUrl,
            })
          }
          onClose={() => setSignModalGroupId(null)}
        />
      )}
    </div>
  );
}