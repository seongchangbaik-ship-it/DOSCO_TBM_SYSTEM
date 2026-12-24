"use client";

import React, { useEffect, useState } from "react";
import TbmLogImportModal from "@/components/partner-eval/TbmLogImportModal";
import {
  ActivityLogDoc61,
  ActivityLogEntry61,
  ActivityPhotoItem,
  EvalCheckStatus,
  EvalItemAttachment,
  EvalSharedFileEntry,
  TbmRefItem61,
  createDefaultActivityLogDoc,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

export const EVAL_SHARED_FILE_CODES: string[] = ["8.1"];

export const EVAL_SHARED_FILE_LABELS: Record<string, string> = {
  "8.1": "위험성평가 결과 및 실시 자료",
};

export interface PatrolSummaryItem {
  id: string;
  inspection_date: string;
  plant: string;
  line_name: string;
  partner: string;
  category: string;
  check_item: string;
  finding_text: string;
  action_text: string;
  inspection_result: "불량" | "미흡" | "양호" | string;
  status: "미개선" | "개선중" | "개선완료" | string;
  before_photo_url: string;
  after_photo_url: string;
}

export interface PatrolSummaryResponse {
  ok: boolean;
  code?: string;
  message?: string;
  period_start?: string;
  period_end?: string;
  partner?: string;
  plant?: string;
  total_count?: number;
  bad_count?: number;
  warn_count?: number;
  good_count?: number;
  unimproved_count?: number;
  in_progress_count?: number;
  completed_count?: number;
  items?: PatrolSummaryItem[];
}

export interface EvalRosterWorkerRaw {
  name: string;
  role: string;
  plant: string;
}

export interface EvalRosterWorker extends EvalRosterWorkerRaw {
  key: string;
}

export interface EvalRosterResponse {
  ok: boolean;
  code?: string;
  message?: string;
  partner?: string;
  plant?: string;
  count?: number;
  workers?: EvalRosterWorkerRaw[];
  columns?: string[];
}

function getTodayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatFileSizeShort(bytes: number | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function isImageFileName(name: string): boolean {
  return /\.(jpe?g|png|webp|gif|bmp)$/i.test(name || "");
}

export async function downloadSharedFile(url: string, filename: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename || "file";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("이미지 인코딩 실패"));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(blob);
  });
}

function encodeImageCanvasToBlob(
  img: HTMLImageElement,
  maxWidth: number,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("캔버스 초기화 실패"));
      return;
    }
    ctx.drawImage(img, 0, 0, w, h);
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("이미지 압축 실패"));
      },
      "image/jpeg",
      quality
    );
  });
}

async function compressActivityPhotoToDataUrl(
  file: File
): Promise<{ dataUrl: string; sizeKb: number }> {
  const originalDataUrl = await blobToDataUrl(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onerror = () => reject(new Error("이미지 파일을 불러올 수 없습니다."));
    el.onload = () => resolve(el);
    el.src = originalDataUrl;
  });

  let blob = await encodeImageCanvasToBlob(img, 900, 0.72);
  if (blob.size > 180 * 1024) {
    blob = await encodeImageCanvasToBlob(img, 720, 0.58);
  }
  const dataUrl = await blobToDataUrl(blob);
  return {
    dataUrl,
    sizeKb: Math.max(1, Math.round(blob.size / 1024)),
  };
}

// ---- 6.1 안전캠페인, 결의대회, TBM 등 실시 (TBM 연동 + 파일 첨부 + 활동일지 작성) ----

interface ActivityLogForm61Props {
  doc: ActivityLogDoc61 | undefined;
  partner?: string;
  periodStart?: string;
  periodEnd?: string;
  attachments?: EvalItemAttachment[];
  disabled: boolean;
  onUpdate: (next: ActivityLogDoc61) => void;
  onChangeAttachments?: (next: EvalItemAttachment[]) => void;
  onChangeStatus: (nextStatus: EvalCheckStatus) => void;
}

const ACTIVITY_CATEGORIES = [
  "안전 캠페인",
  "안전보건 결의대회",
  "자체 안전환경점검",
  "무재해 선포·간담회",
  "기타 활동",
];

const HIDDEN_FILE_INPUT_STYLE: React.CSSProperties = {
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

function compressFileImageToJpeg(
  file: File,
  maxSide = 1200,
  quality = 0.74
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

async function convertAttachedPdfToPages(
  file: File,
  maxPages = 15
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
  if (pdfDoc.numPages > maxPages) {
    alert(
      `'${file.name}' 파일은 ${pdfDoc.numPages}페이지입니다. 용량 제한으로 앞쪽 ${maxPages}페이지만 변환합니다.`
    );
  }

  const pages: string[] = [];
  for (let pageNo = 1; pageNo <= limit; pageNo++) {
    const page = await pdfDoc.getPage(pageNo);
    const baseVp = page.getViewport({ scale: 1 });
    const longest = Math.max(baseVp.width, baseVp.height);
    const scale = Math.min(1.55, Math.max(1.0, 1240 / longest));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    pages.push(canvas.toDataURL("image/jpeg", 0.72));
  }
  return pages;
}

export function ActivityLogForm61({
  doc,
  partner = "",
  periodStart = "",
  periodEnd = "",
  attachments = [],
  disabled,
  onUpdate,
  onChangeAttachments,
  onChangeStatus,
}: ActivityLogForm61Props) {
  const safeDoc = doc || createDefaultActivityLogDoc();
  const tbmRefs: TbmRefItem61[] = Array.isArray(safeDoc.tbmRefs)
    ? safeDoc.tbmRefs
    : [];
  const entries: ActivityLogEntry61[] = Array.isArray(safeDoc.entries)
    ? safeDoc.entries
    : [];

  const [showTbmModal, setShowTbmModal] = useState<boolean>(false);
  const [compressingId, setCompressingId] = useState<string | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string>("");
  const [isMobile, setIsMobile] = useState<boolean>(false);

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

  const totalAttachPages = attachments.reduce(
    (sum, att) => sum + (Array.isArray(att.pages) ? att.pages.length : 0),
    0
  );
  const totalCount = tbmRefs.length + attachments.length + entries.length;

  function handleImportTbm(newItems: TbmRefItem61[]) {
    if (newItems.length === 0) return;
    onUpdate({
      ...safeDoc,
      entries,
      tbmRefs: [...tbmRefs, ...newItems],
    });
    setActionNotice(
      `TBM 실시 일지 ${newItems.length}건을 불러왔습니다. 하단 [👁️ 미리보기]로 확인 후 [💾 이 항목 저장하기]를 눌러 주세요.`
    );
  }

  function removeTbmRef(id: string) {
    onUpdate({
      ...safeDoc,
      entries,
      tbmRefs: tbmRefs.filter((r) => r.id !== id),
    });
  }

  async function handleAttachFiles(
    e: React.ChangeEvent<HTMLInputElement>,
    allowPdf: boolean
  ) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || disabled || !onChangeAttachments) {
      return;
    }
    const files = Array.from(fileList);
    e.target.value = "";

    const maxCount = 20;
    const remain = maxCount - attachments.length;
    if (remain <= 0) {
      alert(`최대 ${maxCount}개까지 첨부할 수 있습니다.`);
      return;
    }

    const targets = files.slice(0, remain);
    if (files.length > remain) {
      alert(`최대 ${maxCount}개까지 가능하여 앞쪽 ${remain}개만 추가합니다.`);
    }

    setUploadingFiles(true);
    setActionNotice("");
    const added: EvalItemAttachment[] = [];
    let addedPages = 0;

    try {
      for (let i = 0; i < targets.length; i++) {
        const file = targets[i];
        if (file.size > 25 * 1024 * 1024) {
          alert(`'${file.name}' 파일은 25MB를 초과하여 건너뜁니다.`);
          continue;
        }
        setActionNotice(
          `첨부 파일 처리 중... (${i + 1} / ${targets.length}) ${file.name}`
        );

        const isPdf =
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf");
        const isImage = file.type.indexOf("image/") === 0;

        if (isImage) {
          const dataUrl = await compressFileImageToJpeg(file, 1200, 0.74);
          added.push({
            id: createEvalRowId("actatt"),
            name: file.name || `첨부사진_${i + 1}.jpg`,
            fileType: "image",
            pages: [dataUrl],
            caption: "",
            uploadedAt: new Date().toISOString(),
          });
          addedPages += 1;
        } else if (isPdf && allowPdf) {
          const pages = await convertAttachedPdfToPages(file, 15);
          if (pages.length > 0) {
            added.push({
              id: createEvalRowId("actatt"),
              name: file.name,
              fileType: "pdf",
              pages,
              caption: "",
              uploadedAt: new Date().toISOString(),
            });
            addedPages += pages.length;
          }
        } else {
          alert(
            allowPdf
              ? `'${file.name}'은 지원하지 않는 형식입니다. 사진(JPG/PNG) 또는 PDF 파일만 선택해 주세요.`
              : `'${file.name}'은 사진 파일이 아닙니다. 사진(JPG/PNG)을 선택해 주세요.`
          );
        }
      }

      if (added.length > 0) {
        onChangeAttachments([...attachments, ...added]);
        setActionNotice(
          `파일 ${added.length}건(총 ${addedPages}장)이 첨부되었습니다. 하단 [👁️ 미리보기]로 확인 후 [💾 이 항목 저장하기]를 눌러 주세요.`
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

  function updateAttachmentCaption(id: string, caption: string) {
    if (!onChangeAttachments) return;
    onChangeAttachments(
      attachments.map((att) => (att.id === id ? { ...att, caption } : att))
    );
  }

  function removeAttachment(id: string) {
    if (!onChangeAttachments) return;
    onChangeAttachments(attachments.filter((att) => att.id !== id));
  }

  function addEntry() {
    const nextEntry: ActivityLogEntry61 = {
      id: createEvalRowId("act"),
      activityDate: getTodayYmd(),
      category: "안전 캠페인",
      participantCount: "",
      location: "",
      title: "",
      content: "",
      photos: [],
    };
    onUpdate({
      ...safeDoc,
      tbmRefs,
      entries: [...entries, nextEntry],
    });
    setActionNotice(
      "새 활동일지 입력칸이 아래에 추가되었습니다. 작성 후 [💾 이 항목 저장하기]를 눌러 주세요."
    );
  }

  function updateEntry(id: string, patch: Partial<ActivityLogEntry61>) {
    onUpdate({
      ...safeDoc,
      tbmRefs,
      entries: entries.map((entry) =>
        entry.id === id ? { ...entry, ...patch } : entry
      ),
    });
  }

  function removeEntry(id: string) {
    if (!window.confirm("이 활동 일지 항목을 삭제하시겠습니까?")) return;
    onUpdate({
      ...safeDoc,
      tbmRefs,
      entries: entries.filter((entry) => entry.id !== id),
    });
  }

  async function handleAddPhotos(
    entry: ActivityLogEntry61,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const picked = Array.prototype.slice.call(files) as File[];
    e.target.value = "";

    const remain = 2 - (entry.photos || []).length;
    if (remain <= 0) {
      alert("활동 1건당 사진은 최대 2장까지 첨부할 수 있습니다.");
      return;
    }

    const targets = picked.slice(0, remain);
    if (picked.length > remain) {
      alert(`최대 2장까지만 첨부 가능하여 앞의 ${remain}장만 추가합니다.`);
    }

    setCompressingId(entry.id);
    try {
      const added: ActivityPhotoItem[] = [];
      for (const file of targets) {
        const result = await compressActivityPhotoToDataUrl(file);
        added.push({
          url: result.dataUrl,
          path: `inline_${result.sizeKb}kb`,
          caption: "",
        });
      }
      updateEntry(entry.id, {
        photos: [...(entry.photos || []), ...added],
      });
    } catch (err) {
      alert(
        err instanceof Error
          ? `사진 압축 실패: ${err.message}`
          : "사진 처리 중 오류가 발생했습니다."
      );
    } finally {
      setCompressingId(null);
    }
  }

  function updatePhotoCaption(
    entry: ActivityLogEntry61,
    photoIdx: number,
    caption: string
  ) {
    updateEntry(entry.id, {
      photos: (entry.photos || []).map((ph, idx) =>
        idx === photoIdx ? { ...ph, caption } : ph
      ),
    });
  }

  function removePhoto(entry: ActivityLogEntry61, photoIdx: number) {
    updateEntry(entry.id, {
      photos: (entry.photos || []).filter((_, idx) => idx !== photoIdx),
    });
  }

  return (
    <div>
      {/* 상단 헤더 */}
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
            나-2. 안전캠페인, 결의대회, TBM 등 실시
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            TBM 실시현황 불러오기 · 파일 첨부(사진·PDF) · 활동일지 직접 작성 중
            원하는 방식으로 등록하면 각각 <b>A4 1장</b>씩 출력됩니다.
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <a
            href="/tbm/status"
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
            TBM 실시 현황 열기 ↗
          </a>
          <button
            type="button"
            className="btn"
            disabled={disabled}
            onClick={() => onChangeStatus("보유")}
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

      {showTbmModal && (
        <TbmLogImportModal
          partner={partner}
          periodStart={periodStart}
          periodEnd={periodEnd}
          existingRefs={tbmRefs}
          onImport={handleImportTbm}
          onClose={() => setShowTbmModal(false)}
        />
      )}

      {/* 3개 메인 액션 버튼 */}
      {!disabled && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 10,
            marginBottom: 12,
          }}
        >
          {/* 1. TBM 현황 불러오기 */}
          <button
            type="button"
            disabled={uploadingFiles}
            onClick={() => setShowTbmModal(true)}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              padding: "14px 12px",
              borderRadius: 10,
              border: "1.5px solid #5eead4",
              background: "#f0fdfa",
              color: "#0f766e",
              cursor: uploadingFiles ? "wait" : "pointer",
              fontWeight: 800,
              fontSize: 13.5,
            }}
          >
            <span>📥 TBM 현황 불러오기</span>
            <span style={{ fontSize: 11.2, fontWeight: 500, color: "#115e59" }}>
              정기·수시 TBM 일지 선택 (1건=1장)
            </span>
          </button>

          {/* 2. 파일 첨부 (모바일: 카메라·보관함 / PC: 사진·PDF) */}
          {isMobile ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: "10px 12px",
                borderRadius: 10,
                border: "1.5px solid #93c5fd",
                background: "#eff6ff",
              }}
            >
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: "#1d4ed8",
                }}
              >
                {uploadingFiles ? "⏳ 파일 처리 중..." : "📎 사진 파일 첨부"}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  justifyContent: "center",
                }}
              >
                <label
                  style={{
                    position: "relative",
                    padding: "5px 10px",
                    borderRadius: 7,
                    background: "#0284c7",
                    color: "#ffffff",
                    fontSize: 11.5,
                    fontWeight: 800,
                    cursor: uploadingFiles ? "wait" : "pointer",
                    margin: 0,
                  }}
                >
                  📷 카메라 찍기
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={uploadingFiles}
                    style={HIDDEN_FILE_INPUT_STYLE}
                    onChange={(e) => handleAttachFiles(e, false)}
                  />
                </label>
                <label
                  style={{
                    position: "relative",
                    padding: "5px 10px",
                    borderRadius: 7,
                    border: "1px solid #93c5fd",
                    background: "#ffffff",
                    color: "#1d4ed8",
                    fontSize: 11.5,
                    fontWeight: 800,
                    cursor: uploadingFiles ? "wait" : "pointer",
                    margin: 0,
                  }}
                >
                  🖼️ 보관함 선택
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingFiles}
                    style={HIDDEN_FILE_INPUT_STYLE}
                    onChange={(e) => handleAttachFiles(e, false)}
                  />
                </label>
              </div>
            </div>
          ) : (
            <label
              style={{
                position: "relative",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                padding: "14px 12px",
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
                  : "📎 파일 첨부 (사진 · PDF)"}
              </span>
              <span
                style={{ fontSize: 11.2, fontWeight: 500, color: "#1e40af" }}
              >
                1장당 A4 1페이지 출력 (다중 선택)
              </span>
              <input
                type="file"
                accept="image/*,.pdf,application/pdf"
                multiple
                disabled={uploadingFiles}
                style={HIDDEN_FILE_INPUT_STYLE}
                onChange={(e) => handleAttachFiles(e, true)}
              />
            </label>
          )}

          {/* 3. 활동일지 작성하기 */}
          <button
            type="button"
            disabled={uploadingFiles}
            onClick={addEntry}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              padding: "14px 12px",
              borderRadius: 10,
              border: "1.5px solid #fdba74",
              background: "#fff7ed",
              color: "#c2410c",
              cursor: uploadingFiles ? "wait" : "pointer",
              fontWeight: 800,
              fontSize: 13.5,
            }}
          >
            <span>✏️ 활동일지 작성하기</span>
            <span style={{ fontSize: 11.2, fontWeight: 500, color: "#9a3412" }}>
              캠페인·결의대회 결과서 직접 작성
            </span>
          </button>
        </div>
      )}

      {/* 작업 안내 배너 */}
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

      {/* 등록 현황 요약 */}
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
          등록된 자료가 없습니다.
          <br />
          위 <b>[TBM 현황 불러오기]</b>, <b>[파일 첨부]</b>,{" "}
          <b>[활동일지 작성하기]</b> 중 원하는 방식으로 등록해 주세요.
        </div>
      ) : (
        <div
          style={{
            border: "1.5px solid #86efac",
            borderRadius: 10,
            background: "#f0fdf4",
            padding: "14px 16px",
            marginBottom: entries.length > 0 ? 12 : 0,
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontWeight: 900,
              color: "#15803d",
              marginBottom: 3,
            }}
          >
            총 {totalCount}건이 등록되었습니다.
          </div>
          <div style={{ fontSize: 12.5, color: "#166534", lineHeight: 1.5 }}>
            TBM 연동 <b>{tbmRefs.length}건</b> · 파일 첨부{" "}
            <b>{attachments.length}건</b>
            {totalAttachPages > 0 ? ` (${totalAttachPages}장)` : ""} · 활동일지
            작성 <b>{entries.length}건</b>
            <br />
            하단 <b>[👁️ 미리보기]</b> 버튼으로 확인하시고,{" "}
            <b>[💾 이 항목 저장하기]</b>를 눌러 저장해 주세요.
          </div>

          {(tbmRefs.length > 0 || attachments.length > 0) && (
            <details style={{ marginTop: 10 }}>
              <summary
                style={{
                  cursor: "pointer",
                  fontSize: 12,
                  fontWeight: 700,
                  color: "#334155",
                }}
              >
                불러온 TBM · 첨부 파일 개별 확인 · 삭제 (
                {tbmRefs.length + attachments.length}건)
              </summary>

              <div
                style={{
                  marginTop: 8,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                {tbmRefs.map((ref) => (
                  <div
                    key={ref.id}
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
                          background:
                            ref.kind === "regular" ? "#dbeafe" : "#ccfbf1",
                          color:
                            ref.kind === "regular" ? "#1d4ed8" : "#0f766e",
                          marginRight: 6,
                        }}
                      >
                        {ref.kind === "regular" ? "정기 TBM" : "수시 TBM"}
                      </span>
                      <b>{ref.date}</b> · {ref.teamName} · {ref.title}
                      {ref.workerCount > 0 ? ` (${ref.workerCount}명)` : ""}
                    </div>
                    {!disabled && (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeTbmRef(ref.id)}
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
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        minWidth: 0,
                        flex: "1 1 200px",
                      }}
                    >
                      {att.pages?.[0] && (
                        <img
                          src={att.pages[0]}
                          alt={att.name}
                          style={{
                            width: 30,
                            height: 38,
                            objectFit: "cover",
                            borderRadius: 3,
                            border: "1px solid #cbd5e1",
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div>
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
                          <b
                            style={{
                              color: "#0f172a",
                              wordBreak: "break-all",
                            }}
                          >
                            {att.name}
                          </b>
                          <span
                            className="muted"
                            style={{ marginLeft: 5, fontSize: 11 }}
                          >
                            ({att.pages?.length || 0}장)
                          </span>
                        </div>
                        <input
                          type="text"
                          disabled={disabled}
                          value={att.caption || ""}
                          onChange={(e) =>
                            updateAttachmentCaption(att.id, e.target.value)
                          }
                          placeholder="사진 설명 (선택)"
                          style={{
                            width: "100%",
                            marginTop: 4,
                            padding: "3px 6px",
                            fontSize: 11.5,
                            border: "1px solid #e2e8f0",
                            borderRadius: 5,
                            boxSizing: "border-box",
                          }}
                        />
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
              </div>
            </details>
          )}
        </div>
      )}

      {/* 직접 작성한 활동일지 입력 카드 */}
      {entries.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {entries.map((entry, idx) => {
            const photoCount = (entry.photos || []).length;
            const isCompressing = compressingId === entry.id;
            return (
              <div
                key={entry.id}
                style={{
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  padding: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 8,
                  }}
                >
                  <b style={{ fontSize: 13.5, color: "#c2410c" }}>
                    활동일지 #{idx + 1}
                  </b>
                  {!disabled && (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => removeEntry(entry.id)}
                      style={{
                        padding: "3px 8px",
                        fontSize: 11.5,
                        color: "#dc2626",
                      }}
                    >
                      이 일지 삭제
                    </button>
                  )}
                </div>

                <div className="formgrid">
                  <div className="field">
                    <label style={{ fontSize: 12 }}>활동 일자</label>
                    <input
                      type="date"
                      className="input"
                      disabled={disabled}
                      value={entry.activityDate}
                      onChange={(e) =>
                        updateEntry(entry.id, { activityDate: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label style={{ fontSize: 12 }}>활동 구분</label>
                    <select
                      className="input"
                      disabled={disabled}
                      value={entry.category}
                      onChange={(e) =>
                        updateEntry(entry.id, { category: e.target.value })
                      }
                    >
                      {ACTIVITY_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label style={{ fontSize: 12 }}>참석 인원 (명)</label>
                    <input
                      className="input"
                      disabled={disabled}
                      placeholder="예: 12명"
                      value={entry.participantCount}
                      onChange={(e) =>
                        updateEntry(entry.id, {
                          participantCount: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label style={{ fontSize: 12 }}>장소 / 라인</label>
                    <input
                      className="input"
                      disabled={disabled}
                      placeholder="예: 제1공장 P5 앞"
                      value={entry.location}
                      onChange={(e) =>
                        updateEntry(entry.id, { location: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="field" style={{ marginTop: 8 }}>
                  <label style={{ fontSize: 12 }}>활동 제목</label>
                  <input
                    className="input"
                    disabled={disabled}
                    placeholder="예: 하반기 무재해 결의대회 및 현장 정리정돈 캠페인"
                    value={entry.title}
                    onChange={(e) =>
                      updateEntry(entry.id, { title: e.target.value })
                    }
                  />
                </div>

                <div className="field" style={{ marginTop: 8 }}>
                  <label style={{ fontSize: 12 }}>주요 활동 내용</label>
                  <textarea
                    disabled={disabled}
                    value={entry.content}
                    onChange={(e) =>
                      updateEntry(entry.id, { content: e.target.value })
                    }
                    placeholder="실시 내용, 주요 점검사항, 근로자 참여 결과 등을 간단히 입력해 주세요."
                    style={{
                      width: "100%",
                      minHeight: 74,
                      padding: "8px 10px",
                      fontSize: 12.5,
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      boxSizing: "border-box",
                      background: disabled ? "#f1f5f9" : "#ffffff",
                    }}
                  />
                </div>

                <div style={{ marginTop: 10 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 6,
                      marginBottom: 8,
                    }}
                  >
                    <b style={{ fontSize: 12 }}>
                      활동 사진 ({photoCount} / 2장)
                    </b>
                    {!disabled && photoCount < 2 && (
                      <label
                        className="btn secondary"
                        style={{
                          padding: "4px 10px",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: isCompressing ? "wait" : "pointer",
                          margin: 0,
                          color: "#c2410c",
                          borderColor: "#fdba74",
                          background: "#fff7ed",
                        }}
                      >
                        {isCompressing
                          ? "사진 압축 중..."
                          : "📷 사진 첨부 (자동 압축)"}
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={isCompressing}
                          style={{ display: "none" }}
                          onChange={(e) => handleAddPhotos(entry, e)}
                        />
                      </label>
                    )}
                  </div>

                  {photoCount > 0 && (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(220px, 1fr))",
                        gap: 10,
                      }}
                    >
                      {(entry.photos || []).map((ph, pIdx) => (
                        <div
                          key={`${entry.id}_ph_${pIdx}`}
                          style={{
                            border: "1px solid #e2e8f0",
                            borderRadius: 8,
                            padding: 8,
                            background: "#f8fafc",
                          }}
                        >
                          <img
                            src={ph.url}
                            alt={`활동 사진 ${pIdx + 1}`}
                            style={{
                              width: "100%",
                              height: 155,
                              objectFit: "contain",
                              borderRadius: 6,
                              background: "#ffffff",
                              border: "1px solid #e2e8f0",
                              display: "block",
                            }}
                          />
                          <div
                            style={{
                              display: "flex",
                              gap: 5,
                              marginTop: 6,
                              alignItems: "center",
                            }}
                          >
                            <input
                              className="input"
                              disabled={disabled}
                              placeholder={`사진 ${pIdx + 1} 설명 (선택)`}
                              value={ph.caption}
                              onChange={(e) =>
                                updatePhotoCaption(entry, pIdx, e.target.value)
                              }
                              style={{
                                flex: 1,
                                padding: "4px 7px",
                                fontSize: 12,
                              }}
                            />
                            {!disabled && (
                              <button
                                type="button"
                                className="btn secondary"
                                onClick={() => removePhoto(entry, pIdx)}
                                style={{
                                  padding: "4px 7px",
                                  fontSize: 11,
                                  color: "#dc2626",
                                }}
                              >
                                삭제
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---- 7.2 안전 순회점검 및 개선 결과 자동 요약표 ----

interface PatrolSummaryPanel72Props {
  summary: PatrolSummaryResponse | null;
  loading: boolean;
  error: string;
  disabled: boolean;
  onRefresh: () => void;
  onMarkComplete: () => void;
}

export function PatrolSummaryPanel72({
  summary,
  loading,
  error,
  disabled,
  onRefresh,
  onMarkComplete,
}: PatrolSummaryPanel72Props) {
  const items = summary?.items || [];
  const total = summary?.total_count ?? items.length;
  const completed = summary?.completed_count ?? 0;
  const rate = total > 0 ? Math.round((completed / total) * 100) : 100;

  return (
    <div>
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
            7.2 안전 순회점검 및 개선 결과 (자동 연동 요약표)
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {summary?.period_start && summary?.period_end
              ? `조회 기간: ${summary.period_start} ~ ${summary.period_end} · 해당 반기 본인 업체 지적·조치 내역`
              : "현재 평가 회차 기간의 본인 업체 순회점검 지적·조치 내역을 자동으로 불러옵니다."}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn secondary"
            disabled={loading}
            onClick={onRefresh}
            style={{ padding: "5px 10px", fontSize: 12, fontWeight: 700 }}
          >
            {loading ? "조회 중..." : "🔄 다시 불러오기"}
          </button>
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
            ✓ 확인 완료(보유) 처리
          </button>
        </div>
      </div>

      {loading && !summary ? (
        <div style={{ padding: 18, textAlign: "center", fontSize: 12.5 }}>
          순회점검 내역을 불러오는 중...
        </div>
      ) : error ? (
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: "#fef2f2",
            border: "1px solid #fca5a5",
            color: "#dc2626",
            fontSize: 12.5,
          }}
        >
          ⚠️ {error}
        </div>
      ) : (
        <>
          <div
            style={{
              display: "flex",
              gap: 6,
              flexWrap: "wrap",
              marginBottom: 10,
              fontSize: 12,
            }}
          >
            <span
              className="pill"
              style={{
                background: "#e2e8f0",
                color: "#0f172a",
                fontWeight: 800,
              }}
            >
              총 건수: {total}건
            </span>
            <span
              className="pill"
              style={{
                background: "#fee2e2",
                color: "#dc2626",
                fontWeight: 700,
              }}
            >
              불량(X) {summary?.bad_count ?? 0}
            </span>
            <span
              className="pill"
              style={{
                background: "#fef3c7",
                color: "#b45309",
                fontWeight: 700,
              }}
            >
              미흡(△) {summary?.warn_count ?? 0}
            </span>
            <span
              className="pill"
              style={{
                background: "#dcfce7",
                color: "#15803d",
                fontWeight: 700,
              }}
            >
              양호(○) {summary?.good_count ?? 0}
            </span>
            <span
              className="pill"
              style={{
                background: "#eff6ff",
                color: "#1d4ed8",
                fontWeight: 800,
              }}
            >
              개선완료 {completed} / {total} (개선율 {rate}%)
            </span>
          </div>

          {items.length === 0 ? (
            <div
              style={{
                padding: 16,
                borderRadius: 8,
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                color: "#15803d",
                fontSize: 12.5,
                fontWeight: 700,
                textAlign: "center",
              }}
            >
              해당 반기 기간에 등록된 순회점검 지적 내역이 없습니다. (양호)
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 12,
                  minWidth: 700,
                  background: "#ffffff",
                }}
              >
                <thead>
                  <tr style={{ background: "#f1f5f9" }}>
                    <th
                      style={{
                        border: "1px solid #cbd5e1",
                        padding: "6px",
                        width: 88,
                      }}
                    >
                      일자
                    </th>
                    <th
                      style={{
                        border: "1px solid #cbd5e1",
                        padding: "6px",
                        width: 96,
                      }}
                    >
                      공장 / 라인
                    </th>
                    <th
                      style={{
                        border: "1px solid #cbd5e1",
                        padding: "6px",
                        width: 120,
                      }}
                    >
                      점검항목
                    </th>
                    <th
                      style={{
                        border: "1px solid #cbd5e1",
                        padding: "6px",
                        textAlign: "left",
                      }}
                    >
                      지적 · 조치 내용
                    </th>
                    <th
                      style={{
                        border: "1px solid #cbd5e1",
                        padding: "6px",
                        width: 58,
                      }}
                    >
                      결과
                    </th>
                    <th
                      style={{
                        border: "1px solid #cbd5e1",
                        padding: "6px",
                        width: 72,
                      }}
                    >
                      상태
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "5px 6px",
                          textAlign: "center",
                          fontWeight: 700,
                        }}
                      >
                        {it.inspection_date}
                      </td>
                      <td
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "5px 6px",
                          textAlign: "center",
                        }}
                      >
                        {it.plant.replace("광양 ", "")}
                        {it.line_name ? ` (${it.line_name})` : ""}
                      </td>
                      <td
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "5px 6px",
                        }}
                      >
                        <div style={{ fontSize: 10.5, color: "#64748b" }}>
                          [{it.category}]
                        </div>
                        {it.check_item}
                      </td>
                      <td
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "5px 7px",
                        }}
                      >
                        <div>
                          <b>지적:</b> {it.finding_text}
                        </div>
                        {it.action_text && (
                          <div style={{ color: "#15803d", marginTop: 2 }}>
                            <b>조치:</b> {it.action_text}
                          </div>
                        )}
                      </td>
                      <td
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "5px 6px",
                          textAlign: "center",
                          fontWeight: 800,
                          color:
                            it.inspection_result === "불량"
                              ? "#dc2626"
                              : it.inspection_result === "미흡"
                              ? "#b45309"
                              : "#15803d",
                        }}
                      >
                        {it.inspection_result}
                      </td>
                      <td
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "5px 6px",
                          textAlign: "center",
                          fontWeight: 800,
                          color:
                            it.status === "개선완료"
                              ? "#15803d"
                              : it.status === "개선중"
                              ? "#b45309"
                              : "#dc2626",
                        }}
                      >
                        {it.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>
            ※ [전체 서류 A4 일괄 인쇄 / PDF] 실행 시 이 요약표가 자동으로
            포함됩니다.
          </div>
        </>
      )}
    </div>
  );
}

// ---- 8.1 · 9.1 · 10.1 · 17.1 관리자 업로드 파일 다운로드 패널 ----

interface SharedFilesPanelProps {
  code: string;
  files: EvalSharedFileEntry[];
  disabled: boolean;
  autoLinked?: boolean;
  onMarkComplete: () => void;
}

export function SharedFilesPanel({
  code,
  files,
  disabled,
  autoLinked = false,
  onMarkComplete,
}: SharedFilesPanelProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const label = EVAL_SHARED_FILE_LABELS[code] || "평가 첨부 자료";

  async function handleDownload(file: EvalSharedFileEntry) {
    setDownloadingId(file.id);
    try {
      await downloadSharedFile(file.url, file.name);
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 8,
          paddingBottom: 10,
          marginBottom: 10,
          borderBottom: "1px solid #cbd5e1",
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: 14, color: "#0f172a" }}>
            {label} — 관리자 연동 자료
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {autoLinked && files.length > 0
              ? "관리자가 등록한 자료가 자동 연동되어 [보유]로 전환되었습니다. 필요 시 내려받아 인쇄하세요."
              : "아래 파일을 내려받아 인쇄·확인한 뒤 보유 체크를 진행해 주세요."}
          </div>
        </div>
        {autoLinked && files.length > 0 ? (
          <span
            className="pill"
            style={{
              background: "#dcfce7",
              color: "#15803d",
              border: "1px solid #86efac",
              fontWeight: 800,
              fontSize: 12,
              padding: "5px 10px",
            }}
          >
            ✓ 자료 연동 자동 보유
          </span>
        ) : (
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
            ✓ 확인 완료(보유) 처리
          </button>
        )}
      </div>

      {files.length === 0 ? (
        <div
          style={{
            padding: 14,
            borderRadius: 8,
            background: "#ffffff",
            border: "1px dashed #cbd5e1",
            fontSize: 12.5,
            color: "#64748b",
          }}
        >
          아직 관리자가 업로드한 자료가 없습니다. 별도로 보유한 출력물이 있다면
          바로 보유 체크하셔도 됩니다.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {files.map((file) => {
            const isImg = isImageFileName(file.name);
            return (
              <div
                key={file.id}
                style={{
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: 8,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: 1 }}>
                  {isImg && (
                    <img
                      src={file.url}
                      alt={file.name}
                      style={{
                        width: 48,
                        height: 48,
                        objectFit: "cover",
                        borderRadius: 6,
                        border: "1px solid #e2e8f0",
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 13,
                        color: "#0f172a",
                        wordBreak: "break-all",
                      }}
                    >
                      📄 {file.name}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                      {file.uploaded_at
                        ? file.uploaded_at.slice(0, 10)
                        : ""}
                      {file.size ? ` · ${formatFileSizeShort(file.size)}` : ""}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn secondary"
                    style={{
                      padding: "5px 10px",
                      fontSize: 12,
                      textDecoration: "none",
                      fontWeight: 700,
                    }}
                  >
                    🔍 열기 / 인쇄
                  </a>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={downloadingId === file.id}
                    onClick={() => handleDownload(file)}
                    style={{
                      padding: "5px 10px",
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#1d4ed8",
                      borderColor: "#bfdbfe",
                      background: "#eff6ff",
                    }}
                  >
                    {downloadingId === file.id ? "저장 중..." : "📥 다운로드"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}