"use client";

import React, { useEffect, useState } from "react";
import { supabase, configured } from "@/lib/supabase";
import type { TbmRefItem61 } from "@/lib/partnerEvalConfig";

interface TbmPrintSheetsProps {
  tbmRefs: TbmRefItem61[];
  companyName: string;
  hasPriorPage: boolean;
  sheetBaseStyle: React.CSSProperties;
}

type RelName =
  | { name?: string | null }
  | { name?: string | null }[]
  | null
  | undefined;

interface WeekLite {
  week_label?: string | null;
  topic?: string | null;
  content?: string | null;
  photo_paths?: string[] | null;
  starts_at?: string | null;
}

interface RegularSubmissionFull {
  id: string;
  week_id: string;
  company_id: string;
  team_id: string;
  leader_name?: string | null;
  health_status?: string | null;
  daily_hazard?: string | null;
  photo_path?: string | null;
  photo_paths?: string[] | null;
  submitted_at?: string | null;
  companies?: RelName;
  teams?: RelName;
  tbm_weeks?: WeekLite | WeekLite[] | null;
}

interface RegularAckFull {
  id: string;
  worker_name?: string | null;
  selected_rules?: string[] | null;
  signature_data?: string | null;
  acknowledged_at?: string | null;
  companies?: RelName;
  teams?: RelName;
  tbm_weeks?: WeekLite | WeekLite[] | null;
}

interface SpotSignatureFull {
  id: string;
  worker_name?: string | null;
  signature_data?: string | null;
}

interface SpotLogFull {
  id: string;
  work_date?: string | null;
  work_category?: string | null;
  work_title?: string | null;
  leader_name?: string | null;
  health_status?: string | null;
  hazard_factors?: string | null;
  safety_measures?: string | null;
  photo_path?: string | null;
  photo_paths?: string[] | null;
  created_at?: string | null;
  companies?: RelName;
  teams?: RelName;
  tbm_spot_signatures?: SpotSignatureFull[] | null;
}

interface LoadedRegularData {
  weekLabel: string;
  topic: string;
  dateTimeText: string;
  companyName: string;
  teamName: string;
  leaderName: string;
  hasLeader: boolean;
  healthStatus: string;
  dailyHazard: string;
  photoUrls: string[];
  workers: RegularAckFull[];
}

interface LoadedSpotData {
  workDate: string;
  workCategory: string;
  workTitle: string;
  companyName: string;
  teamName: string;
  leaderName: string;
  healthStatus: string;
  hazardFactors: string;
  safetyMeasures: string;
  photoUrls: string[];
  signatures: SpotSignatureFull[];
}

const TBL: React.CSSProperties = {
  width: "100%",
  minWidth: 0,
  tableLayout: "fixed",
  borderCollapse: "collapse",
  fontSize: 9.8,
  lineHeight: 1.35,
};

const TH: React.CSSProperties = {
  border: "1px solid #475569",
  background: "#f1f5f9",
  padding: "4px 6px",
  textAlign: "center",
  fontWeight: 800,
  color: "#0f172a",
  wordBreak: "keep-all",
};

const TD: React.CSSProperties = {
  border: "1px solid #475569",
  padding: "4px 7px",
  verticalAlign: "middle",
  color: "#0f172a",
  overflowWrap: "anywhere",
  wordBreak: "keep-all",
};

function getRelName(rel: RelName): string {
  if (!rel) return "";
  if (Array.isArray(rel)) return (rel[0]?.name || "").trim();
  return (rel.name || "").trim();
}

function getWeekObj(
  rel: WeekLite | WeekLite[] | null | undefined
): WeekLite | null {
  if (!rel) return null;
  if (Array.isArray(rel)) return rel[0] || null;
  return rel;
}

function formatShiftTeamName(name?: string): string {
  if (!name) return "-";
  if (name.endsWith("(야간)")) return name.replace("(야간)", " (야간조)");
  return `${name} (주간조)`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatTbmDateTime(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ");
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(
    d.getDate()
  )} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

async function resolvePhotoUrls(
  photoPaths?: string[] | null,
  singlePath?: string | null
): Promise<string[]> {
  const raw =
    Array.isArray(photoPaths) && photoPaths.length > 0
      ? photoPaths
      : singlePath
      ? [singlePath]
      : [];
  const urls: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const p = (raw[i] || "").trim();
    if (!p) continue;
    if (
      p.indexOf("http://") === 0 ||
      p.indexOf("https://") === 0 ||
      p.indexOf("data:") === 0
    ) {
      urls.push(p);
      continue;
    }
    const { data } = await supabase.storage
      .from("tbm-photos")
      .createSignedUrl(p, 3600);
    if (data?.signedUrl) urls.push(data.signedUrl);
  }
  return urls;
}

function ApprovalGridBox() {
  return (
    <div
      style={{
        width: 176,
        flexShrink: 0,
        marginLeft: "auto",
        display: "grid",
        gridTemplateColumns: "22px 1fr 1fr 1fr",
        border: "1px solid #0f172a",
        background: "#ffffff",
        fontSize: 9.5,
        textAlign: "center",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          gridRow: "1 / span 2",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#f1f5f9",
          fontWeight: 800,
          borderRight: "1px solid #0f172a",
          lineHeight: 1.4,
        }}
      >
        <span>결</span>
        <span>재</span>
      </div>
      {["담당", "검토", "확인"].map((lb, idx) => (
        <div
          key={lb}
          style={{
            background: "#f1f5f9",
            fontWeight: 800,
            padding: "3px 2px",
            borderBottom: "1px solid #0f172a",
            borderRight: idx < 2 ? "1px solid #0f172a" : "none",
            textAlign: "center",
          }}
        >
          {lb}
        </div>
      ))}
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          style={{
            height: 32,
            borderRight: idx < 2 ? "1px solid #0f172a" : "none",
          }}
        />
      ))}
    </div>
  );
}

export default function TbmPrintSheets({
  tbmRefs,
  companyName,
  hasPriorPage,
  sheetBaseStyle,
}: TbmPrintSheetsProps) {
  const refsKey = tbmRefs
    .map((r) =>
      r.kind === "spot"
        ? `s:${r.spotId || ""}`
        : `r:${r.weekId || ""}:${r.companyId || ""}:${r.teamId || ""}`
    )
    .join("|");

  const [regularById, setRegularById] = useState<
    Record<string, LoadedRegularData>
  >({});
  const [spotById, setSpotById] = useState<Record<string, LoadedSpotData>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function loadDetails() {
      if (tbmRefs.length === 0) {
        setRegularById({});
        setSpotById({});
        setLoading(false);
        setLoadError("");
        return;
      }
      if (!configured) {
        setLoadError("Supabase 연결 설정을 확인해 주세요.");
        return;
      }

      setLoading(true);
      setLoadError("");

      const nextRegular: Record<string, LoadedRegularData> = {};
      const nextSpot: Record<string, LoadedSpotData> = {};

      const regularRefs = tbmRefs.filter((r) => r.kind === "regular");
      const spotRefs = tbmRefs.filter((r) => r.kind === "spot" && r.spotId);

      // 정기 TBM 개별 조회 (4건 단위 병렬)
      for (let i = 0; i < regularRefs.length; i += 4) {
        const batch = regularRefs.slice(i, i + 4);
        await Promise.all(
          batch.map(async (ref) => {
            if (!ref.weekId || !ref.companyId || !ref.teamId) return;
            const [subRes, ackRes] = await Promise.all([
              supabase
                .from("tbm_team_submissions")
                .select(
                  "*, companies(name), teams(name), tbm_weeks(week_label, topic, content, photo_paths, starts_at)"
                )
                .eq("week_id", ref.weekId)
                .eq("company_id", ref.companyId)
                .eq("team_id", ref.teamId)
                .maybeSingle(),
              supabase
                .from("tbm_acknowledgements")
                .select(
                  "*, companies(name), teams(name), tbm_weeks(week_label, topic, content, photo_paths, starts_at)"
                )
                .eq("week_id", ref.weekId)
                .eq("company_id", ref.companyId)
                .eq("team_id", ref.teamId)
                .order("acknowledged_at", { ascending: true }),
            ]);

            if (subRes.error) {
              throw new Error(subRes.error.message);
            }
            if (ackRes.error) {
              throw new Error(ackRes.error.message);
            }

            const sub = (subRes.data || null) as RegularSubmissionFull | null;
            const workers = (ackRes.data || []) as RegularAckFull[];
            if (!sub && workers.length === 0) return;

            const week =
              getWeekObj(sub?.tbm_weeks) || getWeekObj(workers[0]?.tbm_weeks);
            const photoUrls = sub
              ? await resolvePhotoUrls(sub.photo_paths, sub.photo_path)
              : [];
            const tbmIso =
              sub?.submitted_at || workers[0]?.acknowledged_at || "";

            nextRegular[ref.id] = {
              weekLabel: week?.week_label || ref.weekLabel || "-",
              topic: week?.topic || "-",
              dateTimeText: formatTbmDateTime(tbmIso),
              companyName:
                getRelName(sub?.companies) ||
                getRelName(workers[0]?.companies) ||
                ref.companyName ||
                companyName,
              teamName: formatShiftTeamName(
                getRelName(sub?.teams) ||
                  getRelName(workers[0]?.teams) ||
                  ref.teamName
              ),
              leaderName: (sub?.leader_name || "").trim(),
              hasLeader: Boolean(sub),
              healthStatus: (sub?.health_status || "").trim() || "-",
              dailyHazard: (sub?.daily_hazard || "").trim() || "-",
              photoUrls,
              workers,
            };
          })
        );
        if (cancelled) return;
      }

      // 수시 TBM 개별 조회 (4건 단위)
      for (let i = 0; i < spotRefs.length; i += 4) {
        const batch = spotRefs.slice(i, i + 4);
        const ids = batch
          .map((r) => (r.spotId || "").trim())
          .filter(Boolean);
        if (ids.length === 0) continue;

        const { data, error } = await supabase
          .from("tbm_spot_logs")
          .select("*, companies(name), teams(name), tbm_spot_signatures(*)")
          .in("id", ids);

        if (cancelled) return;
        if (error) {
          throw new Error(error.message);
        }

        const rows = (data || []) as SpotLogFull[];
        const rowMap: Record<string, SpotLogFull> = {};
        for (let r = 0; r < rows.length; r++) {
          rowMap[rows[r].id] = rows[r];
        }

        await Promise.all(
          batch.map(async (ref) => {
            const spot = rowMap[(ref.spotId || "").trim()];
            if (!spot) return;
            const photoUrls = await resolvePhotoUrls(
              spot.photo_paths,
              spot.photo_path
            );
            nextSpot[ref.id] = {
              workDate: spot.work_date || ref.date || "-",
              workCategory: spot.work_category || "수시 작업",
              workTitle: spot.work_title || ref.title || "-",
              companyName:
                getRelName(spot.companies) || ref.companyName || companyName,
              teamName: getRelName(spot.teams) || ref.teamName || "-",
              leaderName: (spot.leader_name || ref.leaderName || "-").trim(),
              healthStatus: (spot.health_status || "").trim() || "-",
              hazardFactors: (spot.hazard_factors || "").trim() || "-",
              safetyMeasures: (spot.safety_measures || "").trim() || "-",
              photoUrls,
              signatures: Array.isArray(spot.tbm_spot_signatures)
                ? spot.tbm_spot_signatures
                : [],
            };
          })
        );
        if (cancelled) return;
      }

      if (!cancelled) {
        setRegularById(nextRegular);
        setSpotById(nextSpot);
        setLoading(false);
      }
    }

    loadDetails().catch((err) => {
      if (!cancelled) {
        setLoading(false);
        setLoadError(
          err instanceof Error
            ? `TBM 원본 조회 오류: ${err.message}`
            : "TBM 원본을 불러오지 못했습니다."
        );
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refsKey]);

  if (tbmRefs.length === 0) return null;

  let priorRendered = hasPriorPage;
  function sheetClass(): string {
    const cls = ["print-sheet"];
    if (priorRendered) cls.push("page-break-before");
    priorRendered = true;
    return cls.join(" ");
  }

  const SHEET_STYLE: React.CSSProperties = {
    ...sheetBaseStyle,
    padding: "9mm 10mm",
    fontSize: 9.8,
    lineHeight: 1.35,
  };

  if (loading) {
    return (
      <section
        className={sheetClass()}
        style={{
          ...sheetBaseStyle,
          textAlign: "center",
          padding: "40px 20px",
          color: "#334155",
          fontSize: 13,
          fontWeight: 700,
        }}
      >
        불러온 TBM 일지 원본 {tbmRefs.length}건을 불러오는 중입니다...
      </section>
    );
  }

  if (loadError) {
    return (
      <section
        className={sheetClass()}
        style={{
          ...sheetBaseStyle,
          textAlign: "center",
          padding: "36px 20px",
          color: "#dc2626",
          fontSize: 13,
          fontWeight: 700,
        }}
      >
        ⚠️ {loadError}
      </section>
    );
  }

  return (
    <>
      {tbmRefs.map((ref) => {
        if (ref.kind === "regular") {
          const item = regularById[ref.id];
          if (!item) {
            return (
              <section
                key={`tbm_missing_${ref.id}`}
                className={sheetClass()}
                style={SHEET_STYLE}
              >
                <div
                  style={{
                    borderBottom: "2px solid #0f172a",
                    paddingBottom: 6,
                    marginBottom: 12,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
                    현장 위험예지(TBM) 일지 (원본 미조회)
                  </h2>
                </div>
                <div
                  style={{
                    border: "1px solid #fca5a5",
                    background: "#fef2f2",
                    color: "#991b1b",
                    borderRadius: 6,
                    padding: "14px 12px",
                    fontSize: 12,
                  }}
                >
                  선택한 정기 TBM({ref.date} · {ref.teamName} · {ref.title})이
                  삭제되었거나 불러올 수 없습니다.
                </div>
              </section>
            );
          }

          const workers = item.workers;
          const rowCount = Math.max(4, Math.ceil(workers.length / 2));

          return (
            <section
              key={`tbm_reg_${ref.id}`}
              className={sheetClass()}
              style={SHEET_STYLE}
            >
              {/* 상단 제목 + 우측 고정폭 결재란 */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 14,
                  marginBottom: 8,
                  paddingBottom: 6,
                  borderBottom: "2px solid #0f172a",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 18.5,
                      fontWeight: 900,
                      letterSpacing: "1.2px",
                      color: "#0f172a",
                      wordBreak: "keep-all",
                    }}
                  >
                    현 장 위 험 예 지 (T B M) 일 지
                  </h2>
                  <div
                    style={{
                      fontSize: 10,
                      color: "#475569",
                      marginTop: 3,
                      wordBreak: "keep-all",
                    }}
                  >
                    작업 전 유해·위험요인 파악 및 공정별 중점 안전수칙 준수 확인
                  </div>
                </div>
                <ApprovalGridBox />
              </div>

              <table style={{ ...TBL, marginBottom: 7 }}>
                <tbody>
                  <tr>
                    <th style={{ ...TH, width: "16%" }}>실시 주차</th>
                    <td style={{ ...TD, width: "34%" }}>{item.weekLabel}</td>
                    <th style={{ ...TH, width: "16%" }}>실시 일시</th>
                    <td style={{ ...TD, width: "34%" }}>{item.dateTimeText}</td>
                  </tr>
                  <tr>
                    <th style={TH}>업체명</th>
                    <td style={TD}>
                      <b>{item.companyName}</b>
                    </td>
                    <th style={TH}>소속 조 (라인)</th>
                    <td style={TD}>
                      <b>{item.teamName}</b>
                    </td>
                  </tr>
                  <tr>
                    <th style={TH}>조장 (실시자)</th>
                    <td style={TD}>
                      {item.hasLeader
                        ? `${item.leaderName} (등록완료)`
                        : "미등록"}
                    </td>
                    <th style={TH}>건강·보호구 상태</th>
                    <td style={TD}>{item.healthStatus}</td>
                  </tr>
                  {item.topic && item.topic !== "-" && (
                    <tr>
                      <th style={TH}>금주 강조 포인트</th>
                      <td colSpan={3} style={TD}>
                        {item.topic}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <th style={TH}>
                      금일 주요 작업 및
                      <br />
                      위험요인·안전대책
                    </th>
                    <td
                      colSpan={3}
                      style={{
                        ...TD,
                        whiteSpace: "pre-wrap",
                        lineHeight: 1.45,
                      }}
                    >
                      {item.dailyHazard}
                    </td>
                  </tr>
                  <tr>
                    <th style={TH}>
                      작업자별 확인
                      <br />
                      공정 안전수칙
                    </th>
                    <td
                      colSpan={3}
                      style={{ ...TD, lineHeight: 1.42, fontSize: 9.2 }}
                    >
                      {workers.length > 0 ? (
                        workers.map((w) => (
                          <div key={w.id} style={{ marginBottom: 2 }}>
                            <b>{w.worker_name}</b> :{" "}
                            {Array.isArray(w.selected_rules) &&
                            w.selected_rules.length > 0
                              ? w.selected_rules.join(" / ")
                              : "공정 안전수칙 준수 확인"}
                          </div>
                        ))
                      ) : (
                        <span style={{ color: "#64748b" }}>
                          등록된 작업자 확인 내역이 없습니다.
                        </span>
                      )}
                    </td>
                  </tr>
                  {item.photoUrls.length > 0 && (
                    <tr>
                      <th style={TH}>
                        현장 TBM 실시 사진
                        {item.photoUrls.length > 1
                          ? ` (${item.photoUrls.length}장)`
                          : ""}
                      </th>
                      <td
                        colSpan={3}
                        style={{ ...TD, padding: 6, textAlign: "center" }}
                      >
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 6,
                            justifyContent: "center",
                          }}
                        >
                          {item.photoUrls.map((pUrl, pIdx) => (
                            <img
                              key={`trp_${ref.id}_${pIdx}`}
                              src={pUrl}
                              alt={`현장 TBM 사진 ${pIdx + 1}`}
                              style={{
                                maxHeight:
                                  item.photoUrls.length > 1 ? 140 : 168,
                                maxWidth:
                                  item.photoUrls.length > 1 ? "48%" : "100%",
                                objectFit: "contain",
                                border: "1px solid #cbd5e1",
                                display: "block",
                              }}
                            />
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div
                style={{
                  fontSize: 9.8,
                  textAlign: "center",
                  color: "#334155",
                  fontWeight: 700,
                  margin: "5px 0 6px",
                }}
              >
                위와 같이 작업 전 유해·위험요인 파악 및 공정별 중점 안전수칙
                교육을 실시하고 준수할 것을 서약합니다.
              </div>

              <table style={{ ...TBL, textAlign: "center", fontSize: 9.5 }}>
                <thead>
                  <tr>
                    <th style={{ ...TH, width: 32 }}>번호</th>
                    <th style={TH}>작업자 성명</th>
                    <th style={{ ...TH, borderRight: "2px solid #334155" }}>
                      본인 서명
                    </th>
                    <th style={{ ...TH, width: 32 }}>번호</th>
                    <th style={TH}>작업자 성명</th>
                    <th style={TH}>본인 서명</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: rowCount }).map((_, rIdx) => {
                    const leftW = workers[rIdx];
                    const rightW = workers[rIdx + rowCount];
                    return (
                      <tr key={`sg_${ref.id}_${rIdx}`}>
                        <td
                          style={{
                            ...TD,
                            textAlign: "center",
                            padding: "2px 3px",
                            height: 28,
                          }}
                        >
                          {rIdx + 1}
                        </td>
                        <td
                          style={{
                            ...TD,
                            textAlign: "center",
                            fontWeight: leftW ? 700 : 400,
                            padding: "2px 4px",
                          }}
                        >
                          {leftW?.worker_name || ""}
                        </td>
                        <td
                          style={{
                            ...TD,
                            textAlign: "center",
                            borderRight: "2px solid #334155",
                            padding: "2px 3px",
                          }}
                        >
                          {leftW?.signature_data ? (
                            <img
                              src={leftW.signature_data}
                              alt="서명"
                              style={{
                                maxHeight: 22,
                                maxWidth: "100%",
                                objectFit: "contain",
                              }}
                            />
                          ) : leftW ? (
                            "서명완료"
                          ) : (
                            ""
                          )}
                        </td>
                        <td
                          style={{
                            ...TD,
                            textAlign: "center",
                            padding: "2px 3px",
                          }}
                        >
                          {rIdx + 1 + rowCount}
                        </td>
                        <td
                          style={{
                            ...TD,
                            textAlign: "center",
                            fontWeight: rightW ? 700 : 400,
                            padding: "2px 4px",
                          }}
                        >
                          {rightW?.worker_name || ""}
                        </td>
                        <td
                          style={{
                            ...TD,
                            textAlign: "center",
                            padding: "2px 3px",
                          }}
                        >
                          {rightW?.signature_data ? (
                            <img
                              src={rightW.signature_data}
                              alt="서명"
                              style={{
                                maxHeight: 22,
                                maxWidth: "100%",
                                objectFit: "contain",
                              }}
                            />
                          ) : rightW ? (
                            "서명완료"
                          ) : (
                            ""
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          );
        }

        // 수시 작업 TBM (1건 = A4 1페이지)
        const spot = spotById[ref.id];
        if (!spot) {
          return (
            <section
              key={`tbm_spot_missing_${ref.id}`}
              className={sheetClass()}
              style={SHEET_STYLE}
            >
              <div
                style={{
                  borderBottom: "2px solid #0f172a",
                  paddingBottom: 6,
                  marginBottom: 12,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
                  수시 작업 TBM 일지 (원본 미조회)
                </h2>
              </div>
              <div
                style={{
                  border: "1px solid #fca5a5",
                  background: "#fef2f2",
                  color: "#991b1b",
                  borderRadius: 6,
                  padding: "14px 12px",
                  fontSize: 12,
                }}
              >
                선택한 수시 TBM({ref.date} · {ref.title})이 삭제되었거나 불러올
                수 없습니다.
              </div>
            </section>
          );
        }

        return (
          <section
            key={`tbm_spot_${ref.id}`}
            className={sheetClass()}
            style={SHEET_STYLE}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 14,
                marginBottom: 8,
                paddingBottom: 6,
                borderBottom: "2px solid #0f172a",
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: 18.5,
                    fontWeight: 900,
                    letterSpacing: "1.2px",
                    color: "#0f172a",
                    wordBreak: "keep-all",
                  }}
                >
                  수 시 작 업 T B M 일 지
                </h2>
                <div
                  style={{
                    fontSize: 10.5,
                    color: "#0f766e",
                    fontWeight: 800,
                    marginTop: 3,
                  }}
                >
                  작업 구분: {spot.workCategory}
                </div>
              </div>
              <ApprovalGridBox />
            </div>

            <table style={{ ...TBL, fontSize: 10.2 }}>
              <tbody>
                <tr>
                  <th style={{ ...TH, width: "17%" }}>작업일자</th>
                  <td style={{ ...TD, width: "33%" }}>{spot.workDate}</td>
                  <th style={{ ...TH, width: "17%" }}>업체명 / 조</th>
                  <td style={{ ...TD, width: "33%" }}>
                    <b>{spot.companyName}</b> / {spot.teamName}
                  </td>
                </tr>
                <tr>
                  <th style={TH}>작업명</th>
                  <td style={{ ...TD, fontWeight: 700 }}>{spot.workTitle}</td>
                  <th style={TH}>작업책임자</th>
                  <td style={TD}>{spot.leaderName}</td>
                </tr>
                <tr>
                  <th style={TH}>건강·보호구</th>
                  <td colSpan={3} style={TD}>
                    {spot.healthStatus}
                  </td>
                </tr>
                <tr>
                  <th style={TH}>유해·위험요인</th>
                  <td
                    colSpan={3}
                    style={{
                      ...TD,
                      whiteSpace: "pre-wrap",
                      lineHeight: 1.5,
                      padding: "8px 9px",
                    }}
                  >
                    {spot.hazardFactors}
                  </td>
                </tr>
                <tr>
                  <th style={TH}>안전대책</th>
                  <td
                    colSpan={3}
                    style={{
                      ...TD,
                      whiteSpace: "pre-wrap",
                      lineHeight: 1.5,
                      padding: "8px 9px",
                    }}
                  >
                    {spot.safetyMeasures}
                  </td>
                </tr>
                {spot.photoUrls.length > 0 && (
                  <tr>
                    <th style={TH}>
                      현장 실시 사진
                      {spot.photoUrls.length > 1
                        ? ` (${spot.photoUrls.length}장)`
                        : ""}
                    </th>
                    <td
                      colSpan={3}
                      style={{ ...TD, padding: 8, textAlign: "center" }}
                    >
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 8,
                          justifyContent: "center",
                        }}
                      >
                        {spot.photoUrls.map((pUrl, pIdx) => (
                          <img
                            key={`tsp_${ref.id}_${pIdx}`}
                            src={pUrl}
                            alt={`현장 TBM 사진 ${pIdx + 1}`}
                            style={{
                              maxHeight:
                                spot.photoUrls.length > 1 ? 185 : 220,
                              maxWidth:
                                spot.photoUrls.length > 1 ? "48%" : "100%",
                              objectFit: "contain",
                              border: "1px solid #cbd5e1",
                              display: "block",
                            }}
                          />
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
                <tr>
                  <th style={TH}>
                    참여자 서명
                    <br />({spot.signatures.length}명)
                  </th>
                  <td colSpan={3} style={{ ...TD, padding: 8 }}>
                    {spot.signatures.length === 0 ? (
                      <span style={{ color: "#64748b" }}>
                        등록된 참여자 서명이 없습니다.
                      </span>
                    ) : (
                      <div
                        style={{ display: "flex", flexWrap: "wrap", gap: 6 }}
                      >
                        {spot.signatures.map((sig) => (
                          <div
                            key={sig.id}
                            style={{
                              border: "1px solid #64748b",
                              padding: 4,
                              textAlign: "center",
                              width: 90,
                              boxSizing: "border-box",
                            }}
                          >
                            {sig.signature_data ? (
                              <img
                                src={sig.signature_data}
                                alt="서명"
                                style={{
                                  width: "100%",
                                  height: 36,
                                  objectFit: "contain",
                                  display: "block",
                                }}
                              />
                            ) : (
                              <div style={{ height: 36 }} />
                            )}
                            <div
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                marginTop: 2,
                              }}
                            >
                              {sig.worker_name || ""}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        );
      })}
    </>
  );
}