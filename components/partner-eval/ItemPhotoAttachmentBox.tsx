"use client";

import React, { useEffect, useState } from "react";
import {
  EvalItemAttachment,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

interface ItemPhotoAttachmentBoxProps {
  itemLabel: string;
  title?: string;
  description?: string;
  attachments: EvalItemAttachment[];
  disabled: boolean;
  maxCount?: number;
  onChange: (next: EvalItemAttachment[]) => void;
}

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

const HIDDEN_INPUT_STYLE: React.CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
  pointerEvents: "none",
};

function compressImageToJpeg(
  file: File,
  maxSide = 1100,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("이미지 파일을 읽지 못했습니다."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error("이미지 형식을 확인해 주세요. (JPG/PNG 권장)"));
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
          reject(new Error("이미지 압축 처리에 실패했습니다."));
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

async function convertPdfToJpegPages(
  file: File,
  maxPages = 50
): Promise<string[]> {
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

const limit = Math.min(pdfDoc.numPages, maxPages);
  const isMediumPdf = pdfDoc.numPages > 10 && pdfDoc.numPages <= 25;
  const isHeavyPdf = pdfDoc.numPages > 25;
  if (pdfDoc.numPages > maxPages) {
    alert(
      `'${file.name}' 파일은 ${pdfDoc.numPages}페이지입니다. 용량 제한으로 앞쪽 ${maxPages}페이지만 변환합니다.`
    );
  }

  const targetMaxSide = isHeavyPdf ? 720 : isMediumPdf ? 880 : 1150;
  const maxScale = isHeavyPdf ? 0.95 : isMediumPdf ? 1.1 : 1.45;
  const jpegQuality = isHeavyPdf ? 0.42 : isMediumPdf ? 0.52 : 0.68;

  const pages: string[] = [];
  for (let pageNo = 1; pageNo <= limit; pageNo++) {
    const page = await pdfDoc.getPage(pageNo);
    const baseVp = page.getViewport({ scale: 1 });
    const longest = Math.max(baseVp.width, baseVp.height);
    const scale = Math.min(maxScale, Math.max(0.75, targetMaxSide / longest));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    pages.push(canvas.toDataURL("image/jpeg", jpegQuality));
  }
  return pages;
}

export default function ItemPhotoAttachmentBox({
  itemLabel,
  title = "📷 사진 · 증빙 자료 첨부",
  description,
  attachments,
  disabled,
  maxCount = 12,
  onChange,
}: ItemPhotoAttachmentBoxProps) {
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [processing, setProcessing] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [previewAtt, setPreviewAtt] = useState<EvalItemAttachment | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const coarseNoHover =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(
      navigator.userAgent || ""
    );
    setIsMobile(Boolean(coarseNoHover || uaMobile));
  }, []);

  useEffect(() => {
    if (!previewAtt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewAtt(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewAtt]);

  const totalPages = attachments.reduce(
    (sum, att) => sum + (Array.isArray(att.pages) ? att.pages.length : 0),
    0
  );
  const totalApproxKb = Math.round(
    attachments.reduce(
      (sum, att) =>
        sum +
        (Array.isArray(att.pages)
          ? att.pages.reduce((ps, p) => ps + p.length, 0)
          : 0),
      0
    ) / 1024
  );

  async function handleFilesSelected(
    e: React.ChangeEvent<HTMLInputElement>,
    allowPdf: boolean
  ) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || disabled) return;
    const files = Array.from(fileList);
    e.target.value = "";

    const remaining = maxCount - attachments.length;
    if (remaining <= 0) {
      alert(`항목당 최대 ${maxCount}개까지 첨부할 수 있습니다.`);
      return;
    }

    const targets = files.slice(0, remaining);
    if (files.length > remaining) {
      alert(
        `항목당 최대 ${maxCount}개까지 첨부 가능하여 앞쪽 ${remaining}개만 추가합니다.`
      );
    }

    setProcessing(true);
    setStatusMsg("");
    const added: EvalItemAttachment[] = [];

    try {
      for (let i = 0; i < targets.length; i++) {
        const file = targets[i];
        if (file.size > 20 * 1024 * 1024) {
          alert(`'${file.name}' 파일은 20MB를 초과하여 건너뜁니다.`);
          continue;
        }
        setStatusMsg(
          `처리 중... (${i + 1} / ${targets.length}) ${file.name}`
        );

        const isPdf =
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf");
        const isImage = file.type.indexOf("image/") === 0;

        if (isImage) {
          const dataUrl = await compressImageToJpeg(file, 1100, 0.72);
          added.push({
            id: createEvalRowId("att"),
            name: file.name || `사진_${i + 1}.jpg`,
            fileType: "image",
            pages: [dataUrl],
            caption: "",
            uploadedAt: new Date().toISOString(),
          });
        } else if (isPdf && allowPdf) {
          const pages = await convertPdfToJpegPages(file, 50);
          if (pages.length > 0) {
            added.push({
              id: createEvalRowId("att"),
              name: file.name,
              fileType: "pdf",
              pages,
              caption: "",
              uploadedAt: new Date().toISOString(),
            });
          }
        } else {
          alert(
            allowPdf
              ? `'${file.name}'은 지원하지 않는 형식입니다. 사진(JPG/PNG) 또는 PDF 파일을 선택해 주세요.`
              : `'${file.name}'은 사진 파일이 아닙니다. 사진(JPG/PNG)을 선택해 주세요.`
          );
        }
      }

      if (added.length > 0) {
        onChange([...attachments, ...added]);
        setStatusMsg(
          `${added.length}건이 추가되었습니다. 아래 [💾 이 항목 저장하기]를 눌러 저장해 주세요.`
        );
      } else {
        setStatusMsg("");
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? `첨부 처리 오류: ${err.message}`
          : "파일을 처리하는 중 오류가 발생했습니다."
      );
      setStatusMsg("");
    } finally {
      setProcessing(false);
    }
  }

  function updateCaption(id: string, caption: string) {
    onChange(
      attachments.map((att) => (att.id === id ? { ...att, caption } : att))
    );
  }

  function removeAttachment(id: string) {
    onChange(attachments.filter((att) => att.id !== id));
    setStatusMsg("삭제되었습니다. 아래 [💾 이 항목 저장하기]를 눌러 저장해 주세요.");
  }

  return (
    <div
      style={{
        marginTop: 14,
        padding: 12,
        borderRadius: 10,
        border: "1px solid #cbd5e1",
        background: "#f8fafc",
      }}
    >
      {/* 상단 제목 + 첨부 버튼 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: attachments.length > 0 || statusMsg ? 8 : 0,
        }}
      >
        <div style={{ minWidth: 0, flex: "1 1 200px" }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>
            {title}
            {attachments.length > 0 && (
              <span
                style={{
                  marginLeft: 6,
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: "1px 7px",
                  borderRadius: 999,
                  background: "#dbeafe",
                  color: "#1d4ed8",
                }}
              >
                {attachments.length}건 · {totalPages}장
              </span>
            )}
          </div>
          <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
            {description ||
              (isMobile
                ? "카메라로 바로 찍거나 사진 보관함에서 선택해 첨부하세요. (최대 12건)"
                : "사진(JPG/PNG) 또는 PDF 파일을 첨부하면 미리보기·인쇄 시 A4 증빙 페이지로 함께 출력됩니다. (최대 12건)")}
          </div>
        </div>

        {!disabled && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {isMobile ? (
              <>
                <label
                  style={{
                    position: "relative",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "7px 12px",
                    borderRadius: 8,
                    border: "1.5px solid #0284c7",
                    background: "#0284c7",
                    color: "#ffffff",
                    fontSize: 12.5,
                    fontWeight: 800,
                    cursor: processing ? "wait" : "pointer",
                    margin: 0,
                    whiteSpace: "nowrap",
                  }}
                >
                  <span>📷 카메라 찍기</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={processing}
                    style={HIDDEN_INPUT_STYLE}
                    onChange={(e) => handleFilesSelected(e, false)}
                  />
                </label>

                <label
                  style={{
                    position: "relative",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "7px 12px",
                    borderRadius: 8,
                    border: "1.5px solid #93c5fd",
                    background: "#eff6ff",
                    color: "#1d4ed8",
                    fontSize: 12.5,
                    fontWeight: 800,
                    cursor: processing ? "wait" : "pointer",
                    margin: 0,
                    whiteSpace: "nowrap",
                  }}
                >
                  <span>🖼️ 보관함에서 선택</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={processing}
                    style={HIDDEN_INPUT_STYLE}
                    onChange={(e) => handleFilesSelected(e, false)}
                  />
                </label>
              </>
            ) : (
              <label
                style={{
                  position: "relative",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "7px 13px",
                  borderRadius: 8,
                  border: "1.5px solid #93c5fd",
                  background: "#eff6ff",
                  color: "#1d4ed8",
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: processing ? "wait" : "pointer",
                  margin: 0,
                  whiteSpace: "nowrap",
                }}
              >
                <span>
                  {processing ? "⏳ 처리 중..." : "📎 파일 첨부 (사진 · PDF)"}
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf,application/pdf"
                  multiple
                  disabled={processing}
                  style={HIDDEN_INPUT_STYLE}
                  onChange={(e) => handleFilesSelected(e, true)}
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* 안내 메시지 */}
      {statusMsg && (
        <div
          style={{
            padding: "6px 10px",
            borderRadius: 7,
            background: processing ? "#fffbeb" : "#f0fdf4",
            border: processing ? "1px solid #fcd34d" : "1px solid #bbf7d0",
            color: processing ? "#92400e" : "#15803d",
            fontSize: 12,
            fontWeight: 700,
            marginBottom: attachments.length > 0 ? 8 : 0,
          }}
        >
          {processing ? "⏳ " : "✅ "}
          {statusMsg}
        </div>
      )}

      {totalApproxKb > 3500 && (
        <div
          style={{
            padding: "6px 10px",
            borderRadius: 7,
            background: "#fffbeb",
            border: "1px solid #fcd34d",
            color: "#92400e",
            fontSize: 11.5,
            fontWeight: 700,
            marginBottom: 8,
          }}
        >
          ⚠️ 이 항목의 첨부 용량이 큽니다(약 {(totalApproxKb / 1024).toFixed(1)}
          MB). 저장이 느려질 수 있으니 꼭 필요한 사진만 남겨 주세요.
        </div>
      )}

      {/* 첨부된 썸네일 카드 목록 */}
      {attachments.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
            gap: 8,
          }}
        >
          {attachments.map((att) => {
            const thumb = att.pages?.[0] || "";
            const pageCount = att.pages?.length || 0;
            return (
              <div
                key={att.id}
                style={{
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: 8,
                  padding: 7,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div
                  onClick={() => setPreviewAtt(att)}
                  title="클릭하여 크게 보기"
                  style={{
                    position: "relative",
                    width: "100%",
                    height: 110,
                    background: "#f1f5f9",
                    borderRadius: 6,
                    overflow: "hidden",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {thumb && (
                    <img
                      src={thumb}
                      alt={att.caption || att.name}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  )}
                  <span
                    style={{
                      position: "absolute",
                      top: 4,
                      left: 4,
                      fontSize: 10,
                      fontWeight: 800,
                      padding: "1px 5px",
                      borderRadius: 4,
                      background:
                        att.fileType === "pdf"
                          ? "rgba(29, 78, 216, 0.9)"
                          : "rgba(15, 23, 42, 0.72)",
                      color: "#ffffff",
                    }}
                  >
                    {att.fileType === "pdf" ? `PDF ${pageCount}p` : "사진"}
                  </span>
                </div>

                <input
                  type="text"
                  disabled={disabled}
                  value={att.caption || ""}
                  onChange={(e) => updateCaption(att.id, e.target.value)}
                  placeholder="설명 (선택)"
                  style={{
                    width: "100%",
                    padding: "4px 6px",
                    fontSize: 11.5,
                    border: "1px solid #e2e8f0",
                    borderRadius: 5,
                    boxSizing: "border-box",
                  }}
                />

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setPreviewAtt(att)}
                    style={{
                      padding: "2px 7px",
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    확대
                  </button>
                  {!disabled && (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => removeAttachment(att.id)}
                      style={{
                        padding: "2px 7px",
                        fontSize: 11,
                        color: "#dc2626",
                        fontWeight: 700,
                      }}
                    >
                      삭제
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 확대 보기 모달 */}
      {previewAtt && (
        <div
          className="no-print"
          onClick={() => setPreviewAtt(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1600,
            background: "rgba(15, 23, 42, 0.85)",
            overflowY: "auto",
            padding: 16,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 820,
              background: "#0f172a",
              color: "#f8fafc",
              borderRadius: 10,
              padding: "10px 14px",
              marginBottom: 12,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: 13.5, fontWeight: 800 }}>
              [{itemLabel}] {previewAtt.caption || previewAtt.name}
              {previewAtt.pages.length > 1
                ? ` (${previewAtt.pages.length}페이지)`
                : ""}
            </span>
            <button
              type="button"
              className="btn secondary"
              onClick={() => setPreviewAtt(null)}
              style={{
                background: "#1e293b",
                color: "#f8fafc",
                borderColor: "#475569",
                padding: "4px 10px",
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              닫기 (ESC)
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 820,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            {previewAtt.pages.map((pUrl, idx) => (
              <div
                key={`pv_${previewAtt.id}_${idx}`}
                style={{
                  background: "#ffffff",
                  borderRadius: 8,
                  padding: 8,
                  textAlign: "center",
                }}
              >
                <img
                  src={pUrl}
                  alt={`${previewAtt.name} ${idx + 1}페이지`}
                  style={{
                    width: "100%",
                    maxHeight: "78vh",
                    objectFit: "contain",
                    display: "block",
                    margin: "0 auto",
                  }}
                />
                {previewAtt.pages.length > 1 && (
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "#475569",
                      marginTop: 4,
                      fontWeight: 700,
                    }}
                  >
                    {idx + 1} / {previewAtt.pages.length}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}