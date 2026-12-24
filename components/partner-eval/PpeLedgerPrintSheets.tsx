"use client";

import React from "react";
import {
  EvalDocPayloads,
  createDefaultPpeDoc,
} from "@/lib/partnerEvalConfig";
import {
  DEFAULT_PPE_ITEMS_7,
  PpeDocWithMonthly151,
  getDefaultCeoByPartner,
  resolvePpeMonthlySheets,
} from "@/components/partner-eval/PpeLedgerForm151";

type BasePpeDoc151 = NonNullable<EvalDocPayloads["15.1"]>;

interface PpeLedgerPrintSheetsProps {
  doc: BasePpeDoc151 | undefined;
  partner: string;
  companyName: string;
  ceoName: string;
  policyCeoName?: string;
  evalYear: number;
  extraBlankRows: number;
  hasPriorPage: boolean;
  sheetBaseStyle: React.CSSProperties;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export default function PpeLedgerPrintSheets({
  doc,
  partner,
  companyName,
  ceoName,
  policyCeoName,
  evalYear,
  extraBlankRows,
  hasPriorPage,
  sheetBaseStyle,
}: PpeLedgerPrintSheetsProps) {
  const safeDoc = (doc || createDefaultPpeDoc()) as PpeDocWithMonthly151;
  const defaultManager = getDefaultCeoByPartner(
    partner,
    ceoName,
    policyCeoName
  );

  let priorRendered = hasPriorPage;
  function sheetClass(): string {
    const cls = ["print-sheet"];
    if (priorRendered) cls.push("page-break-before");
    priorRendered = true;
    return cls.join(" ");
  }

  // 기존 개별 작업자 방식으로만 저장되어 있고 월별 시트를 아직 안 쓴 경우 하위 호환
  const hasMonthly =
    Array.isArray(safeDoc.monthlySheets) && safeDoc.monthlySheets.length > 0;
  const hasLegacyRows =
    !hasMonthly && Array.isArray(safeDoc.rows) && safeDoc.rows.length > 0;

  if (hasLegacyRows) {
    const effectiveBlank = Math.max(0, Math.min(20, extraBlankRows));
    const TH_LEG: React.CSSProperties = {
      border: "1px solid #0f172a",
      background: "#f1f5f9",
      padding: "5px 6px",
      fontWeight: 800,
      textAlign: "center",
      color: "#0f172a",
    };
    const TD_LEG: React.CSSProperties = {
      border: "1px solid #0f172a",
      padding: "5px 6px",
      verticalAlign: "middle",
      textAlign: "center",
      color: "#0f172a",
    };
    return (
      <section className={sheetClass()} style={sheetBaseStyle}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            borderBottom: "2px solid #0f172a",
            paddingBottom: 7,
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>
            개인보호구 지급대장
          </h2>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#334155" }}>
            {companyName}
          </span>
        </div>
        <table
          style={{
            width: "100%",
            minWidth: 0,
            borderCollapse: "collapse",
            fontSize: 10.8,
          }}
        >
          <thead>
            <tr>
              <th style={{ ...TH_LEG, width: "5%" }}>No</th>
              <th style={{ ...TH_LEG, width: "11%" }}>성명</th>
              <th style={{ ...TH_LEG, width: "12%" }}>직책/소속</th>
              <th style={{ ...TH_LEG, width: "15%" }}>지급 품목</th>
              <th style={{ ...TH_LEG, width: "12%" }}>규격/사이즈</th>
              <th style={{ ...TH_LEG, width: "7%" }}>수량</th>
              <th style={{ ...TH_LEG, width: "13%" }}>지급일</th>
              <th style={{ ...TH_LEG, width: "12%" }}>비고</th>
              <th style={{ ...TH_LEG, width: "13%" }}>수령 서명</th>
            </tr>
          </thead>
          <tbody>
            {safeDoc.rows.map((row, idx) => (
              <tr key={`leg_ppe_${row.id}`}>
                <td style={{ ...TD_LEG, height: 28 }}>{idx + 1}</td>
                <td style={{ ...TD_LEG, fontWeight: 700 }}>{row.workerName}</td>
                <td style={TD_LEG}>{row.role}</td>
                <td style={TD_LEG}>{row.itemName}</td>
                <td style={TD_LEG}>{row.spec}</td>
                <td style={TD_LEG}>{row.quantity}</td>
                <td style={TD_LEG}>{row.issuedDate}</td>
                <td style={TD_LEG}>{row.note}</td>
                <td style={{ ...TD_LEG, height: 28 }} />
              </tr>
            ))}
            {Array.from({ length: effectiveBlank }).map((_, idx) => (
              <tr key={`leg_ppe_b_${idx}`}>
                <td style={{ ...TD_LEG, height: 28 }}>
                  {safeDoc.rows.length + idx + 1}
                </td>
                {Array.from({ length: 8 }).map((__, cIdx) => (
                  <td key={cIdx} style={{ ...TD_LEG, height: 28 }} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  const sheets = resolvePpeMonthlySheets(safeDoc, evalYear, defaultManager);

  return (
    <>
      {sheets.map((sheet) => {
        const monthStr = pad2(sheet.month);
        const blankBlocks = Math.min(5, Math.max(0, sheet.blankBlocks || 0));

        type RenderBlock = {
          key: string;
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
            key: g.id,
            seq: blocks.length + 1,
            issuedDate: g.issuedDate || "",
            lineName: g.lineName || "",
            headcount: g.headcount || "",
            items: itemsToUse,
            receiverName: g.receiverName || "",
            signatureDataUrl: g.signatureDataUrl || "",
            managerName:
              g.managerName || sheet.managerDefault || defaultManager,
            note: g.note || "",
          });
        }

        for (let b = 0; b < blankBlocks; b++) {
          blocks.push({
            key: `blank_${sheet.id}_${b}`,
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
            key: `empty_${sheet.id}`,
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

        const totalSubRows = blocks.reduce((sum, b) => sum + b.items.length, 0);
        const veryDense = totalSubRows >= 36;
        const dense = totalSubRows >= 26;
        const rowHeight = veryDense ? 18.5 : dense ? 21.5 : 25;
        const fontSize = veryDense ? 9.4 : dense ? 10 : 10.6;
        const cellPad = veryDense ? "1.5px 3px" : "2.5px 4px";

        const TH_CELL: React.CSSProperties = {
          border: "1px solid #0f172a",
          borderBottom: "1.5px solid #0f172a",
          background: "#f3e8ee",
          padding: "5px 3px",
          fontWeight: 900,
          textAlign: "center",
          color: "#0f172a",
          wordBreak: "keep-all",
        };

        const TD_CELL: React.CSSProperties = {
          border: "1px solid #0f172a",
          padding: cellPad,
          textAlign: "center",
          verticalAlign: "middle",
          color: "#0f172a",
          wordBreak: "keep-all",
          overflowWrap: "anywhere",
        };

        return (
          <section
            key={`pr_ppem_${sheet.id}`}
            className={sheetClass()}
            style={{
              ...sheetBaseStyle,
              padding: veryDense ? "9mm 10mm" : "11mm 11mm",
            }}
          >
            {/* 상단 제목 (보호구 지급대장( 06 월)) + 우측 업체명 */}
            <div
              style={{
                position: "relative",
                textAlign: "center",
                marginBottom: 8,
                paddingBottom: 4,
              }}
            >
              <h2
                style={{
                  margin: 0,
                  fontSize: 20,
                  fontWeight: 900,
                  letterSpacing: "1px",
                  color: "#0f172a",
                }}
              >
                보호구 지급대장( {monthStr} 월)
              </h2>
              <span
                style={{
                  position: "absolute",
                  right: 2,
                  bottom: 4,
                  fontSize: 11,
                  fontWeight: 800,
                  color: "#334155",
                }}
              >
                {companyName}
              </span>
            </div>

            <table
              style={{
                width: "100%",
                minWidth: 0,
                tableLayout: "fixed",
                borderCollapse: "collapse",
                border: "1.8px solid #0f172a",
                fontSize,
                lineHeight: 1.25,
              }}
            >
              <colgroup>
                <col style={{ width: "6%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "10%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "10%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={TH_CELL}>연번</th>
                  <th style={TH_CELL}>지급년월일</th>
                  <th style={TH_CELL}>지급라인</th>
                  <th style={TH_CELL}>인원</th>
                  <th style={TH_CELL}>보호구명</th>
                  <th style={TH_CELL}>수량</th>
                  <th style={TH_CELL}>수령자확인</th>
                  <th style={TH_CELL}>지급담당</th>
                  <th style={TH_CELL}>기타</th>
                </tr>
              </thead>
              <tbody>
                {blocks.map((blk) => {
                  const span = blk.items.length;
                  const maxSigH = Math.max(30, Math.round(span * rowHeight - 16));
                  return blk.items.map((it, rIdx) => {
                    const topBorderStyle: React.CSSProperties =
                      rIdx === 0 ? { borderTop: "1.5px solid #0f172a" } : {};

                    if (rIdx === 0) {
                      return (
                        <tr
                          key={`ppe_r_${blk.key}_${rIdx}`}
                          style={{ height: rowHeight }}
                        >
                          <td
                            rowSpan={span}
                            style={{
                              ...TD_CELL,
                              ...topBorderStyle,
                              fontWeight: 800,
                            }}
                          >
                            {blk.seq}
                          </td>
                          <td
                            rowSpan={span}
                            style={{ ...TD_CELL, ...topBorderStyle }}
                          >
                            {blk.issuedDate}
                          </td>
                          <td
                            rowSpan={span}
                            style={{
                              ...TD_CELL,
                              ...topBorderStyle,
                              fontWeight: 800,
                            }}
                          >
                            {blk.lineName}
                          </td>
                          <td
                            rowSpan={span}
                            style={{
                              ...TD_CELL,
                              ...topBorderStyle,
                              fontWeight: 700,
                            }}
                          >
                            {blk.headcount}
                          </td>
                          <td style={{ ...TD_CELL, ...topBorderStyle }}>
                            {it.name}
                          </td>
                          <td
                            style={{
                              ...TD_CELL,
                              ...topBorderStyle,
                              fontWeight: 700,
                            }}
                          >
                            {it.qty}
                          </td>
                          <td
                            rowSpan={span}
                            style={{
                              ...TD_CELL,
                              ...topBorderStyle,
                              padding: 3,
                            }}
                          >
                            {blk.signatureDataUrl ? (
                              <div>
                                <img
                                  src={blk.signatureDataUrl}
                                  alt="수령자 서명"
                                  style={{
                                    maxWidth: "94%",
                                    maxHeight: maxSigH,
                                    objectFit: "contain",
                                    display: "block",
                                    margin: "0 auto",
                                  }}
                                />
                                {blk.receiverName && (
                                  <div
                                    style={{
                                      fontSize: 8.8,
                                      fontWeight: 700,
                                      color: "#334155",
                                      marginTop: 1,
                                    }}
                                  >
                                    {blk.receiverName}
                                  </div>
                                )}
                              </div>
                            ) : blk.receiverName ? (
                              <span
                                style={{ fontSize: 9.2, color: "#64748b" }}
                              >
                                ({blk.receiverName})
                              </span>
                            ) : null}
                          </td>
                          <td
                            rowSpan={span}
                            style={{
                              ...TD_CELL,
                              ...topBorderStyle,
                              fontWeight: 700,
                            }}
                          >
                            {blk.managerName}
                          </td>
                          <td
                            rowSpan={span}
                            style={{ ...TD_CELL, ...topBorderStyle }}
                          >
                            {blk.note}
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr
                        key={`ppe_r_${blk.key}_${rIdx}`}
                        style={{ height: rowHeight }}
                      >
                        <td style={TD_CELL}>{it.name}</td>
                        <td style={{ ...TD_CELL, fontWeight: 700 }}>
                          {it.qty}
                        </td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </>
  );
}