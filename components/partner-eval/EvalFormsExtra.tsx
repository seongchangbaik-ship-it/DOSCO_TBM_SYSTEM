"use client";

import React, { useState } from "react";
import EduLogImportModal from "@/components/partner-eval/EduLogImportModal";
import {
  EVAL_LINK_PATHS,
  EduResultAttachment41,
  EduResultDoc41,
  EduResultRow41,
  EmergencyEduDoc112,
  EmergencyEduRow112,
  EvalCheckStatus,
  EvalDocPayloads,
  SiteInspectionDoc72,
  SiteInspectionRow72,
  createDefaultEduResultDoc,
  createDefaultEmergencyEduDoc,
  createDefaultSiteInspectionDoc,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

export const EVAL_FORM_EXTRA_CODES: string[] = ["4.1", "7.2", "11.2"];

interface EvalFormsExtraProps {
  code: string;
  partner?: string;
  periodStart?: string;
  periodEnd?: string;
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

function getTodayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function FormHeaderBar({
  title,
  desc,
  disabled,
  onMarkComplete,
  extraActions,
}: {
  title: string;
  desc: string;
  disabled: boolean;
  onMarkComplete: () => void;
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
          ✓ 작성 완료(보유) 처리
        </button>
      </div>
    </div>
  );
}

// ---- 나-1 (4.1) 안전보건교육 (원본 일지 연동 + 파일 첨부) ----

interface PdfJsViewport {
  width: number;
  height: number;
}
interface PdfJsPage {
  getViewport: (opts: { scale: number }) => PdfJsViewport;
  render: (opts: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfJsViewport;
  }) => { promise: Promise<void> };
}
interface PdfJsDoc {
  numPages: number;
  getPage: (n: number) => Promise<PdfJsPage>;
}
interface PdfJsLib {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: { data: Uint8Array }) => { promise: Promise<PdfJsDoc> };
}

function compressImageFileToDataUrl(
  file: File,
  maxSide = 1400,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("이미지 파일을 읽지 못했습니다."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("이미지 형식을 확인해 주세요."));
      img.onload = () => {
        const longest = Math.max(img.width, img.height);
        const scale = longest > maxSide ? maxSide / longest : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("이미지 변환에 실패했습니다."));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

async function renderPdfFileToJpegPages(file: File): Promise<string[]> {
  const w = window as unknown as { pdfjsLib?: PdfJsLib };
  if (!w.pdfjsLib) {
    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector('script[data-pdfjs="true"]');
      if (existing) {
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", () =>
          reject(new Error("PDF 변환기를 불러오지 못했습니다."))
        );
        return;
      }
      const script = document.createElement("script");
      script.src =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.async = true;
      script.setAttribute("data-pdfjs", "true");
      script.onload = () => resolve();
      script.onerror = () =>
        reject(new Error("PDF 변환기를 불러오지 못했습니다."));
      document.head.appendChild(script);
    });
  }

  if (!w.pdfjsLib) {
    throw new Error("PDF 변환기를 초기화하지 못했습니다.");
  }

  w.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  const arrayBuffer = await file.arrayBuffer();
  const pdfDoc = await w.pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  }).promise;

  const maxPages = Math.min(pdfDoc.numPages, 20);
  if (pdfDoc.numPages > 20) {
    alert(
      `'${file.name}' 파일은 ${pdfDoc.numPages}페이지입니다. 용량 제한으로 앞쪽 20페이지만 변환합니다.`
    );
  }

  const pages: string[] = [];
  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    const page = await pdfDoc.getPage(pageNo);
    const baseVp = page.getViewport({ scale: 1 });
    const longest = Math.max(baseVp.width, baseVp.height);
    const scale = Math.min(1.6, Math.max(1.0, 1280 / longest));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    pages.push(canvas.toDataURL("image/jpeg", 0.74));
  }

  return pages;
}

function EduResultForm41({
  doc,
  partner = "",
  periodStart = "",
  periodEnd = "",
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: EduResultDoc41;
  partner?: string;
  periodStart?: string;
  periodEnd?: string;
  disabled: boolean;
  onUpdate: (next: EduResultDoc41) => void;
  onMarkComplete: () => void;
}) {
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [uploadingFiles, setUploadingFiles] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string>("");

  const allRows = Array.isArray(doc.rows) ? doc.rows : [];
  const importedRows = allRows.filter((r) =>
    Boolean((r.sourceLogId || "").trim())
  );
  const legacyRows = allRows.filter((r) => !((r.sourceLogId || "").trim()));
  const attachments = Array.isArray(doc.attachments) ? doc.attachments : [];
  const totalAttachPages = attachments.reduce(
    (sum, att) => sum + (Array.isArray(att.pages) ? att.pages.length : 0),
    0
  );
  const totalCount =
    importedRows.length + attachments.length + legacyRows.length;

  function handleImportRows(newRows: EduResultRow41[]) {
    if (newRows.length === 0) return;
    onUpdate({
      ...doc,
      rows: [...allRows, ...newRows],
    });
    setActionNotice(
      `교육 실시 일지 ${newRows.length}건을 가져왔습니다. 하단 [👁️ 미리보기]로 확인 후 [💾 이 항목 저장하기]를 눌러 주세요.`
    );
  }

  async function handleAttachFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || disabled) return;
    const files = Array.from(fileList);
    e.target.value = "";

    setUploadingFiles(true);
    setActionNotice("");
    const added: EduResultAttachment41[] = [];
    let addedPages = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 25 * 1024 * 1024) {
          alert(`'${file.name}' 파일은 25MB를 초과하여 건너뜁니다.`);
          continue;
        }
        setActionNotice(
          `첨부 파일 처리 중... (${i + 1} / ${files.length}) ${file.name}`
        );

        const isPdf =
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf");
        const isImage = file.type.indexOf("image/") === 0;

        if (isPdf) {
          const pages = await renderPdfFileToJpegPages(file);
          if (pages.length > 0) {
            added.push({
              id: createEvalRowId("eduatt"),
              name: file.name,
              fileType: "pdf",
              pages,
              uploadedAt: new Date().toISOString(),
            });
            addedPages += pages.length;
          }
        } else if (isImage) {
          const dataUrl = await compressImageFileToDataUrl(file, 1400, 0.78);
          added.push({
            id: createEvalRowId("eduatt"),
            name: file.name,
            fileType: "image",
            pages: [dataUrl],
            uploadedAt: new Date().toISOString(),
          });
          addedPages += 1;
        } else {
          alert(
            `'${file.name}'은 지원하지 않는 형식입니다. 사진(JPG/PNG) 또는 PDF 파일만 첨부해 주세요.`
          );
        }
      }

      if (added.length > 0) {
        onUpdate({
          ...doc,
          attachments: [...attachments, ...added],
        });
        setActionNotice(
          `교육일지 파일 ${added.length}건(총 ${addedPages}장)이 첨부되었습니다. 하단 [👁️ 미리보기]로 확인 후 [💾 이 항목 저장하기]를 눌러 주세요.`
        );
      } else {
        setActionNotice("");
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? `파일 첨부 오류: ${err.message}`
          : "파일을 처리하는 중 오류가 발생했습니다."
      );
      setActionNotice("");
    } finally {
      setUploadingFiles(false);
    }
  }

  function removeRow(id: string) {
    onUpdate({
      ...doc,
      rows: allRows.filter((r) => r.id !== id),
    });
  }

  function removeAttachment(id: string) {
    onUpdate({
      ...doc,
      attachments: attachments.filter((a) => a.id !== id),
    });
  }

  return (
    <div>
      <FormHeaderBar
        title="나-1. 안전보건교육 (정기/특별/채용/관리감독자/MSDS)"
        desc="법정교육 실시현황에서 일지를 가져오거나, 직접 작성한 교육일지 파일(사진·PDF)을 첨부하면 미리보기·인쇄 시 전체 일지가 한 장씩 출력됩니다."
        disabled={disabled}
        onMarkComplete={onMarkComplete}
        extraActions={
          <a
            href={EVAL_LINK_PATHS.education}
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
            안전보건 법정교육 페이지 열기 ↗
          </a>
        }
      />

      {showImportModal && (
        <EduLogImportModal
          partner={partner}
          periodStart={periodStart}
          periodEnd={periodEnd}
          existingRows={allRows}
          onImport={handleImportRows}
          onClose={() => setShowImportModal(false)}
        />
      )}

      {!disabled && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <button
            type="button"
            disabled={uploadingFiles}
            onClick={() => setShowImportModal(true)}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              padding: "14px 16px",
              borderRadius: 10,
              border: "1.5px solid #5eead4",
              background: "#f0fdfa",
              color: "#0f766e",
              cursor: uploadingFiles ? "wait" : "pointer",
              fontWeight: 800,
              fontSize: 13.5,
            }}
          >
            <span>📥 교육 실시 데이터 가져오기</span>
            <span style={{ fontSize: 11.5, fontWeight: 500, color: "#115e59" }}>
              법정교육 실시현황 일지 전체 불러오기 (2p/건)
            </span>
          </button>

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              padding: "14px 16px",
              borderRadius: 10,
              border: "1.5px solid #93c5fd",
              background: "#eff6ff",
              color: "#1d4ed8",
              cursor: uploadingFiles ? "wait" : "pointer",
              fontWeight: 800,
              fontSize: 13.5,
              margin: 0,
            }}
          >
            <span>
              {uploadingFiles
                ? "⏳ 파일 처리 중..."
                : "📎 교육일지 파일 첨부 (사진 · PDF)"}
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 500, color: "#1e40af" }}>
              이미지·PDF 1장당 A4 1페이지로 출력 (다중 선택 가능)
            </span>
            <input
              type="file"
              multiple
              disabled={uploadingFiles}
              accept="image/*,.pdf,application/pdf"
              style={{ display: "none" }}
              onChange={handleAttachFiles}
            />
          </label>
        </div>
      )}

      {actionNotice && (
        <div
          style={{
            background: uploadingFiles ? "#fffbeb" : "#f0fdfa",
            border: uploadingFiles
              ? "1px solid #fcd34d"
              : "1px solid #99f6e4",
            color: uploadingFiles ? "#92400e" : "#0f766e",
            borderRadius: 8,
            padding: "8px 12px",
            fontSize: 12.5,
            fontWeight: 700,
            marginBottom: 10,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span>
            {uploadingFiles ? "⏳ " : "✅ "}
            {actionNotice}
          </span>
          {!uploadingFiles && (
            <button
              type="button"
              onClick={() => setActionNotice("")}
              style={{
                background: "transparent",
                border: "none",
                color: "#0f766e",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          )}
        </div>
      )}

      {totalCount === 0 ? (
        <div
          style={{
            border: "1.5px dashed #cbd5e1",
            borderRadius: 10,
            background: "#f8fafc",
            padding: "24px 16px",
            textAlign: "center",
            color: "#64748b",
            fontSize: 13,
            lineHeight: 1.55,
          }}
        >
          등록된 교육일지가 없습니다.
          <br />
          위 <b>[교육 실시 데이터 가져오기]</b> 또는{" "}
          <b>[교육일지 파일 첨부]</b>로 교육일지를 등록해 주세요.
        </div>
      ) : (
        <div
          style={{
            border: "1.5px solid #86efac",
            borderRadius: 10,
            background: "#f0fdf4",
            padding: "16px 18px",
          }}
        >
          <div
            style={{
              fontSize: 14.5,
              fontWeight: 900,
              color: "#15803d",
              marginBottom: 4,
            }}
          >
            총 {totalCount}건의 교육일지가 등록되었습니다.
          </div>
          <div style={{ fontSize: 12.5, color: "#166534", lineHeight: 1.5 }}>
            법정교육 데이터 연동 <b>{importedRows.length}건</b> · 파일 첨부{" "}
            <b>{attachments.length}건</b>
            {totalAttachPages > 0 ? ` (${totalAttachPages}장)` : ""}
            {legacyRows.length > 0
              ? ` · 기존 수기 입력 ${legacyRows.length}건`
              : ""}
            <br />
            하단 <b>[👁️ 미리보기]</b> 버튼으로 등록한 일지를 확인하시고,{" "}
            <b>[💾 이 항목 저장하기]</b>를 눌러 저장해 주세요.
          </div>

          <details style={{ marginTop: 10 }}>
            <summary
              style={{
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 700,
                color: "#334155",
              }}
            >
              등록 항목 개별 확인 · 삭제 ({totalCount}건)
            </summary>

            <div
              style={{
                marginTop: 8,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              {importedRows.map((row) => (
                <div
                  key={row.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    background: "#ffffff",
                    border: "1px solid #bbf7d0",
                    borderRadius: 7,
                    padding: "6px 10px",
                    fontSize: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1, color: "#0f172a" }}>
                    <span
                      style={{
                        display: "inline-block",
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: "1px 6px",
                        borderRadius: 999,
                        background: "#ccfbf1",
                        color: "#0f766e",
                        marginRight: 6,
                      }}
                    >
                      연동
                    </span>
                    <b>{row.eduDate}</b> · {row.eduType} ·{" "}
                    {row.content || "(제목 없음)"}
                  </div>
                  {!disabled && (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => removeRow(row.id)}
                      style={{
                        padding: "2px 7px",
                        fontSize: 11,
                        color: "#dc2626",
                        flexShrink: 0,
                      }}
                    >
                      삭제
                    </button>
                  )}
                </div>
              ))}

              {attachments.map((att) => (
                <div
                  key={att.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    background: "#ffffff",
                    border: "1px solid #bfdbfe",
                    borderRadius: 7,
                    padding: "6px 10px",
                    fontSize: 12,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    {att.pages?.[0] && (
                      <img
                        src={att.pages[0]}
                        alt={att.name}
                        style={{
                          width: 30,
                          height: 40,
                          objectFit: "cover",
                          borderRadius: 3,
                          border: "1px solid #cbd5e1",
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <span
                        style={{
                          display: "inline-block",
                          fontSize: 10.5,
                          fontWeight: 800,
                          padding: "1px 6px",
                          borderRadius: 999,
                          background: "#dbeafe",
                          color: "#1d4ed8",
                          marginRight: 6,
                        }}
                      >
                        {att.fileType === "pdf" ? "PDF" : "사진"}
                      </span>
                      <b style={{ color: "#0f172a", wordBreak: "break-all" }}>
                        {att.name}
                      </b>
                      <span
                        className="muted"
                        style={{ marginLeft: 6, fontSize: 11 }}
                      >
                        ({att.pages?.length || 0}장)
                      </span>
                    </div>
                  </div>
                  {!disabled && (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => removeAttachment(att.id)}
                      style={{
                        padding: "2px 7px",
                        fontSize: 11,
                        color: "#dc2626",
                        flexShrink: 0,
                      }}
                    >
                      삭제
                    </button>
                  )}
                </div>
              ))}

              {legacyRows.map((row) => (
                <div
                  key={row.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    background: "#ffffff",
                    border: "1px solid #cbd5e1",
                    borderRadius: 7,
                    padding: "6px 10px",
                    fontSize: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1, color: "#0f172a" }}>
                    <span
                      style={{
                        display: "inline-block",
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: "1px 6px",
                        borderRadius: 999,
                        background: "#f1f5f9",
                        color: "#475569",
                        marginRight: 6,
                      }}
                    >
                      기존 수기
                    </span>
                    <b>{row.eduDate}</b> · {row.eduType} · {row.content}
                  </div>
                  {!disabled && (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => removeRow(row.id)}
                      style={{
                        padding: "2px 7px",
                        fontSize: 11,
                        color: "#dc2626",
                        flexShrink: 0,
                      }}
                    >
                      삭제
                    </button>
                  )}
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

// ---- 나-3 (7.2) 현장 안전점검 ----

const PARTNER_INSPECTION_LOCATIONS: Record<string, string[]> = {
  다인스틸: ["P5", "P9", "P10"],
  나로스틸: ["C1", "P1", "P7", "P8"],
  세현스틸: ["SL2", "SL5", "SCP1", "SCP2", "1공무", "2공무", "1품질", "2품질"],
  에스로지스: ["1공장 출하", "2공장 출하", "지게차"],
};

export function getDefaultInspectionLocations(partner?: string): string[] {
  const p = (partner || "").trim();
  const keys = Object.keys(PARTNER_INSPECTION_LOCATIONS);
  for (let i = 0; i < keys.length; i++) {
    if (p.indexOf(keys[i]) !== -1) return PARTNER_INSPECTION_LOCATIONS[keys[i]];
  }
  return ["현장 1구역", "현장 2구역"];
}

function SiteInspectionForm72({
  doc,
  partner = "",
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: SiteInspectionDoc72;
  partner?: string;
  disabled: boolean;
  onUpdate: (next: SiteInspectionDoc72) => void;
  onMarkComplete: () => void;
}) {
  const locationPresets = getDefaultInspectionLocations(partner);

  function addRow(kindPreset: string, locationPreset = "") {
    const newRow: SiteInspectionRow72 = {
      id: createEvalRowId("insp"),
      inspectionDate: getTodayYmd(),
      kind: kindPreset,
      location: locationPreset,
      inspector: "",
      findingText: "",
      actionText: "",
      note: "",
    };
    onUpdate({ ...doc, rows: [...doc.rows, newRow] });
  }

  function updateRow(id: string, patch: Partial<SiteInspectionRow72>) {
    onUpdate({
      ...doc,
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function removeRow(id: string) {
    onUpdate({ ...doc, rows: doc.rows.filter((r) => r.id !== id) });
  }

  return (
    <div>
      <FormHeaderBar
        title="나-3. 현장 안전점검 실시 기록"
        desc="업체 자체 현장 순회점검 및 개선 조치 내역을 직접 작성하고 저장·출력하여 제출해 주세요. (관리자 순회점검과 별도)"
        disabled={disabled}
        onMarkComplete={onMarkComplete}
      />

      {!disabled && (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            alignItems: "center",
            marginBottom: 8,
          }}
        >
          {["자체점검", "정기순회", "합동점검"].map((kindName) => (
            <button
              key={kindName}
              type="button"
              className="btn secondary"
              onClick={() => addRow(kindName)}
              style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700 }}
            >
              + {kindName} 추가
            </button>
          ))}
          {locationPresets.map((locName) => (
            <button
              key={`loc_${locName}`}
              type="button"
              className="btn secondary"
              onClick={() => addRow("정기순회", locName)}
              style={{
                padding: "4px 10px",
                fontSize: 12,
                fontWeight: 700,
                background: "#f0f9ff",
                borderColor: "#bae6fd",
                color: "#0369a1",
              }}
            >
              + {locName} 점검
            </button>
          ))}
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table
          style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 126 }}>점검 일자</th>
              <th style={{ ...TH_STYLE, width: 88 }}>구분</th>
              <th style={{ ...TH_STYLE, width: 112 }}>장소 / 라인</th>
              <th style={{ ...TH_STYLE, width: 92 }}>점검자</th>
              <th style={TH_STYLE}>점검·지적 사항</th>
              <th style={{ ...TH_STYLE, width: 180 }}>조치 결과</th>
              <th style={{ ...TH_STYLE, width: 82 }}>비고</th>
              {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={disabled ? 7 : 8}
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    padding: 16,
                    color: "#64748b",
                    fontSize: 12.5,
                  }}
                >
                  입력된 현장 안전점검 기록이 없습니다. 위 버튼으로 점검 항목을
                  추가해 직접 작성해 주세요.
                </td>
              </tr>
            ) : (
              doc.rows.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      type="date"
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.inspectionDate}
                      onChange={(e) =>
                        updateRow(row.id, { inspectionDate: e.target.value })
                      }
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.kind}
                      onChange={(e) =>
                        updateRow(row.id, { kind: e.target.value })
                      }
                      placeholder="자체/순회"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.location}
                      onChange={(e) =>
                        updateRow(row.id, { location: e.target.value })
                      }
                      placeholder="예: P5 라인"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.inspector}
                      onChange={(e) =>
                        updateRow(row.id, { inspector: e.target.value })
                      }
                      placeholder="성명"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.findingText}
                      onChange={(e) =>
                        updateRow(row.id, { findingText: e.target.value })
                      }
                      placeholder="점검·지적 내용 (없으면 '이상없음')"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.actionText}
                      onChange={(e) =>
                        updateRow(row.id, { actionText: e.target.value })
                      }
                      placeholder="개선 조치 내용"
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

// ---- 다-2 (11.2) 비상 시 교육 ----

function EmergencyEduForm112({
  doc,
  disabled,
  onUpdate,
  onMarkComplete,
}: {
  doc: EmergencyEduDoc112;
  disabled: boolean;
  onUpdate: (next: EmergencyEduDoc112) => void;
  onMarkComplete: () => void;
}) {
  function addRow(typePreset: string) {
    const newRow: EmergencyEduRow112 = {
      id: createEvalRowId("emedu"),
      eduDate: getTodayYmd(),
      eduType: typePreset,
      location: "",
      attendees: "",
      content: "",
      resultNote: "",
      note: "",
    };
    onUpdate({ rows: [...doc.rows, newRow] });
  }

  function updateRow(id: string, patch: Partial<EmergencyEduRow112>) {
    onUpdate({
      rows: doc.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function removeRow(id: string) {
    onUpdate({ rows: doc.rows.filter((r) => r.id !== id) });
  }

  return (
    <div>
      <FormHeaderBar
        title="다-2. 비상 시 교육·훈련 실시 결과"
        desc="화재·대피, 소화기 사용, 응급처치, 비상연락 대응 교육·훈련 결과를 입력해 주세요."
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
          {[
            "화재·대피 훈련",
            "소화기 사용 교육",
            "응급처치/CPR 교육",
            "비상연락·정전 대응",
            "",
          ].map((preset, idx) => (
            <button
              key={`emedu_preset_${idx}`}
              type="button"
              className="btn secondary"
              onClick={() => addRow(preset)}
              style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700 }}
            >
              + {preset || "빈 행"}
            </button>
          ))}
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table
          style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_STYLE, width: 126 }}>실시 일자</th>
              <th style={{ ...TH_STYLE, width: 132 }}>교육/훈련 구분</th>
              <th style={{ ...TH_STYLE, width: 105 }}>장소</th>
              <th style={{ ...TH_STYLE, width: 88 }}>참석 인원</th>
              <th style={TH_STYLE}>주요 교육·훈련 내용</th>
              <th style={{ ...TH_STYLE, width: 150 }}>결과 / 개선사항</th>
              <th style={{ ...TH_STYLE, width: 80 }}>비고</th>
              {!disabled && <th style={{ ...TH_STYLE, width: 52 }}>삭제</th>}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={disabled ? 7 : 8}
                  style={{
                    ...TD_STYLE,
                    textAlign: "center",
                    padding: 16,
                    color: "#64748b",
                    fontSize: 12.5,
                  }}
                >
                  입력된 비상 시 교육·훈련 기록이 없습니다. 위 버튼으로 항목을
                  추가해 주세요.
                </td>
              </tr>
            ) : (
              doc.rows.map((row) => (
                <tr key={row.id}>
                  <td style={TD_STYLE}>
                    <input
                      type="date"
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.eduDate}
                      onChange={(e) =>
                        updateRow(row.id, { eduDate: e.target.value })
                      }
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.eduType}
                      onChange={(e) =>
                        updateRow(row.id, { eduType: e.target.value })
                      }
                      placeholder="화재·대피 등"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.location}
                      onChange={(e) =>
                        updateRow(row.id, { location: e.target.value })
                      }
                      placeholder="장소"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.attendees}
                      onChange={(e) =>
                        updateRow(row.id, { attendees: e.target.value })
                      }
                      placeholder="전원 / 8명"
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
                      placeholder="대피경로, 소화기 분사 등"
                    />
                  </td>
                  <td style={TD_STYLE}>
                    <input
                      style={CELL_INPUT_STYLE}
                      disabled={disabled}
                      value={row.resultNote}
                      onChange={(e) =>
                        updateRow(row.id, { resultNote: e.target.value })
                      }
                      placeholder="양호 / 숙지 완료"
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

export default function EvalFormsExtra({
  code,
  partner,
  periodStart,
  periodEnd,
  disabled,
  docPayloads,
  onChangePayload,
  onChangeStatus,
}: EvalFormsExtraProps) {
  if (code === "4.1") {
    const doc = docPayloads["4.1"] || createDefaultEduResultDoc();
    return (
      <EduResultForm41
        doc={doc}
        partner={partner || docPayloads["1.1"]?.companyName || ""}
        periodStart={periodStart}
        periodEnd={periodEnd}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("4.1", next)}
        onMarkComplete={() => onChangeStatus("4.1", "보유")}
      />
    );
  }

if (code === "7.2") {
    const doc = docPayloads["7.2"] || createDefaultSiteInspectionDoc();
    const sheets = Array.isArray(doc.monthlySheets) ? doc.monthlySheets : [];
    return (
      <div>
        <SiteInspectionForm72
          doc={doc}
          partner={partner || docPayloads["1.1"]?.companyName || ""}
          disabled={disabled}
          onUpdate={(next) => onChangePayload("7.2", next)}
          onMarkComplete={() => onChangeStatus("7.2", "보유")}
        />
        <div
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 8,
            background: "#ffffff",
            border: "1px solid #cbd5e1",
          }}
        >
          <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 6 }}>
            연동된 현장 순회 점검일지 (1p 점검표 + 2p 사진 대지): {sheets.length}건
          </div>
          {sheets.length === 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>
              현장 안전점검 메뉴에서 일지를 작성·저장한 뒤 이 화면으로 불러와 등록해 주세요.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {sheets.map((sh) => (
                <div
                  key={sh.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    fontSize: 12,
                  }}
                >
                  <span>
                    <b>{sh.inspectionDate}</b> · {sh.partnerName} · 순찰자:{" "}
                    {sh.inspectorName || "-"} · 사진 {(sh.photos || []).length}장
                  </span>
                  {!disabled && (
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ padding: "2px 8px", fontSize: 11, color: "#dc2626" }}
                      onClick={() =>
                        onUpdate({
                          ...doc,
                          monthlySheets: sheets.filter((x) => x.id !== sh.id),
                        })
                      }
                    >
                      제외
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (code === "11.2") {
    const doc = docPayloads["11.2"] || createDefaultEmergencyEduDoc();
    return (
      <EmergencyEduForm112
        doc={doc}
        disabled={disabled}
        onUpdate={(next) => onChangePayload("11.2", next)}
        onMarkComplete={() => onChangeStatus("11.2", "보유")}
      />
    );
  }

  return null;
}