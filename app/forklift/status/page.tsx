"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

const FORKLIFT_SUBGROUPS = ["1공장 7톤", "1공장 14톤", "2공장 7톤"] as const;
const PAGE_SIZE = 5;

type ForkliftLog = {
  id: string;
  forklift_type: string;
  company_name: string;
  user_name: string;
  has_license: string;
  pickup_location: string;
  checklist: Record<string, any>;
  status: string;
  picked_up_at: string;
  returned_at: string | null;
  return_location: string | null;
  return_issue_status: string | null;
  return_note: string | null;
  return_photo_data: string | null;
};

type DateBucket = {
  dateKey: string;
  items: ForkliftLog[];
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateTimeMinute(v?: string | null): string {
  if (!v) return "-";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}`;
}

function getDateKey(v?: string | null): string {
  if (!v) return "0000-00-00";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "0000-00-00";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function groupByLatestDate(list: ForkliftLog[]): DateBucket[] {
  const sorted = [...list].sort(
    (a, b) => new Date(b.picked_up_at).getTime() - new Date(a.picked_up_at).getTime()
  );
  const map = new Map<string, ForkliftLog[]>();
  for (const item of sorted) {
    const dk = getDateKey(item.picked_up_at);
    const bucket = map.get(dk);
    if (bucket) bucket.push(item);
    else map.set(dk, [item]);
  }
  return Array.from(map.entries())
    .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
    .map(([dateKey, items]) => ({
      dateKey: dateKey === "0000-00-00" ? "날짜 미상" : dateKey,
      items,
    }));
}

export default function ForkliftStatusPage() {
  const [logs, setLogs] = useState<ForkliftLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<
    "전체" | "사용중" | "반납완료" | "확인완료"
  >("전체");
  const [page, setPage] = useState(1);
  // key: dateKey, value: true면 펼침 / false 또는 undefined면 접힘
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  async function loadLogs(silent = false) {
    if (!configured) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    const { data, error } = await supabase
      .from("forklift_logs")
      .select("*")
      .order("picked_up_at", { ascending: false })
      .limit(300);

    if (error) {
      setMsg("현황 조회 오류: " + error.message);
    } else {
      setMsg("");
const nextLogs = data || [];
      setLogs(nextLogs);
      if (!silent) {
        setPage(1);
        const buckets = groupByLatestDate(nextLogs);
        if (buckets[0]) {
          setExpandedMap({ [buckets[0].dateKey]: true });
        } else {
          setExpandedMap({});
        }
      }
    }
    if (!silent) setLoading(false);
  }

  useEffect(() => {
    loadLogs(false);
    if (!configured) return;

    const channel = supabase
      .channel("forklift-logs-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "forklift_logs" },
        () => {
          loadLogs(true);
        }
      )
      .subscribe();

    const timer = setInterval(() => {
      loadLogs(true);
    }, 10000);

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, []);

  function countAbnormal(checklist: Record<string, any>) {
    if (!checklist) return 0;
    return Object.entries(checklist)
      .filter(([key]) => ["1", "2", "3", "4", "5", "6"].includes(key))
      .filter(([, val]) => val === "부적정 △").length;
  }

  const isReturnedOnly = (status: string) =>
    status === "반납완료" || status === "반납확인";
  const isConfirmDone = (status: string) => status === "확인완료";

  const filteredLogs = logs.filter((item) => {
    if (filterStatus === "전체") return true;
    if (filterStatus === "사용중") return item.status === "사용중";
    if (filterStatus === "반납완료") return isReturnedOnly(item.status);
    if (filterStatus === "확인완료") return isConfirmDone(item.status);
    return true;
  });

  const dateBuckets = groupByLatestDate(filteredLogs);
  const totalPages = Math.max(1, Math.ceil(dateBuckets.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedBuckets = dateBuckets.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  function handleSelectFilter(st: "전체" | "사용중" | "반납완료" | "확인완료") {
    setFilterStatus(st);
    setPage(1);
    const nextFiltered = logs.filter((item) => {
      if (st === "전체") return true;
      if (st === "사용중") return item.status === "사용중";
      if (st === "반납완료") return isReturnedOnly(item.status);
      if (st === "확인완료") return isConfirmDone(item.status);
      return true;
    });
    const nextBuckets = groupByLatestDate(nextFiltered);
    setExpandedMap(nextBuckets[0] ? { [nextBuckets[0].dateKey]: true } : {});
  }

  function handleChangePage(nextPage: number) {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setPage(clamped);
    const slice = dateBuckets.slice(
      (clamped - 1) * PAGE_SIZE,
      clamped * PAGE_SIZE
    );
    setExpandedMap(slice[0] ? { [slice[0].dateKey]: true } : {});
  }

  function toggleDateExpand(dateKey: string) {
    setExpandedMap((prev) => ({
      ...prev,
      [dateKey]: !prev[dateKey],
    }));
  }

const activeLogs = logs.filter((l) => l.status === "사용중");
  const activeCount = activeLogs.length;
  const returnedCount = logs.filter((l) => isReturnedOnly(l.status)).length;
  const confirmDoneCount = logs.filter((l) => isConfirmDone(l.status)).length;

  return (
    <main className="shell">
      <div className="pagehead">
<div>
          <h1>지게차 사용 현황</h1>
          <div className="muted">일자별·지게차별 수령·반납·확인 현황</div>
        </div>
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <Link href="/forklift-main" className="btn secondary">
            ← 지게차 메뉴
          </Link>
          <Link href="/forklift/return" className="btn">
            키 반납 신청 및 확인
          </Link>
          <button
            type="button"
            className="btn secondary"
            onClick={() => loadLogs(false)}
          >
            새로고침
          </button>
        </div>
      </div>

<style>{`
        .fl-summary-grid {
          display: grid;
          grid-template-columns: 1.65fr 1fr 1fr;
          gap: 14px;
        }
        .fl-active-card {
          display: flex;
          align-items: center;
          gap: 16px;
        }
        .fl-active-list {
          flex: 1;
          min-width: 0;
          border-left: 1px solid #e2e8f0;
          padding-left: 14px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        @media (max-width: 768px) {
          .fl-summary-grid {
            grid-template-columns: 1fr;
          }
          .fl-active-card {
            align-items: flex-start;
          }
        }
      `}</style>

      <div className="fl-summary-grid section">
        <div className="card fl-active-card">
          <div style={{ flexShrink: 0 }}>
            <div className="muted">사용중</div>
            <div className="metric">{activeCount}</div>
          </div>

          <div className="fl-active-list">
            {activeLogs.length === 0 ? (
              <span className="muted" style={{ fontSize: 13 }}>
                현재 사용중인 지게차가 없습니다.
              </span>
            ) : (
              activeLogs.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    flexWrap: "wrap",
                    fontSize: 12.5,
                    background: "#fffbeb",
                    border: "1px solid #fde68a",
                    borderRadius: 8,
                    padding: "5px 9px",
                    color: "#0f172a",
                  }}
                >
                  <span style={{ color: "#64748b", fontWeight: 600 }}>
                    {getDateKey(item.picked_up_at)}
                  </span>
                  <span style={{ color: "#cbd5e1" }}>·</span>
                  <b style={{ color: "#1e3a8a" }}>{item.forklift_type}</b>
                  <span style={{ color: "#cbd5e1" }}>·</span>
                  <b>{item.user_name}</b>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <div className="muted">반납완료</div>
          <div className="metric">{returnedCount}</div>
        </div>
        <div className="card">
          <div className="muted">확인완료</div>
          <div className="metric green">{confirmDoneCount}</div>
        </div>
      </div>

      {msg && (
        <div className="card section" style={{ padding: 12 }}>
          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600 }}>{msg}</p>
        </div>
      )}

      <div className="section card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 14,
          }}
        >
<h2 style={{ margin: 0 }}>일자별 사용 현황</h2>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["전체", "사용중", "반납완료", "확인완료"] as const).map((st) => (
              <button
                key={st}
                type="button"
                className="btn secondary"
                style={{
                  background: filterStatus === st ? "#dbeafe" : undefined,
                  fontWeight: filterStatus === st ? "bold" : "normal",
                }}
                onClick={() => handleSelectFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="empty">불러오는 중...</div>
        ) : pagedBuckets.length === 0 ? (
          <div className="empty">표시할 지게차 사용 기록이 없습니다.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {pagedBuckets.map((bucket) => {
              const isExpanded = !!expandedMap[bucket.dateKey];

              const knownSubgroups = FORKLIFT_SUBGROUPS.map((subName) => ({
                subName,
                items: bucket.items.filter((i) => i.forklift_type === subName),
              })).filter((g) => g.items.length > 0);

              const extraItems = bucket.items.filter(
                (i) =>
                  !FORKLIFT_SUBGROUPS.includes(
                    i.forklift_type as (typeof FORKLIFT_SUBGROUPS)[number]
                  )
              );
              const subgroups =
                extraItems.length > 0
                  ? [...knownSubgroups, { subName: "기타 지게차", items: extraItems }]
                  : knownSubgroups;

              return (
                <div
                  key={bucket.dateKey}
                  style={{
                    border: "1px solid #cbd5e1",
                    borderRadius: 10,
                    padding: 12,
                    background: "#f8fafc",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      paddingBottom: isExpanded ? 10 : 0,
                      borderBottom: isExpanded ? "1px solid #e2e8f0" : "none",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <b style={{ fontSize: 14.5, color: "#0f172a" }}>{bucket.dateKey}</b>
                      <span className="muted" style={{ fontSize: 12.5 }}>
                        총 {bucket.items.length}건
                      </span>
                    </div>

                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => toggleDateExpand(bucket.dateKey)}
                      style={{
                        padding: "5px 12px",
                        fontSize: 12.5,
                        fontWeight: 700,
                        background: isExpanded ? "#e2e8f0" : "#dbeafe",
                        color: "#0f172a",
                      }}
                    >
                      {isExpanded ? "접기 ▲" : "펼쳐보기 ▼"}
                    </button>
                  </div>

                  {isExpanded && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                        marginTop: 10,
                      }}
                    >
                      {subgroups.map((sub) => (
                        <div
                          key={sub.subName}
                          style={{
                            background: "#fff",
                            border: "1px solid #e2e8f0",
                            borderRadius: 8,
                            padding: 10,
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
                            <span
                              style={{
                                fontWeight: 700,
                                fontSize: 13.5,
                                color: "#1e3a8a",
                              }}
                            >
                              {sub.subName}
                            </span>
                            <span className="muted" style={{ fontSize: 12 }}>
                              {sub.items.length}건
                            </span>
                          </div>

                          <div className="tablewrap">
                            <table>
                              <thead>
                                <tr>
                                  <th>상태</th>
                                  <th>소속 / 사용자</th>
                                  <th>자격</th>
                                  <th>수령장소 / 수령일시</th>
                                  <th>반납장소 / 반납일시</th>
                                  <th>특이사항</th>
                                  <th>반납사진</th>
                                  <th>점검</th>
                                </tr>
                              </thead>
                              <tbody>
                                {sub.items.map((item) => {
                                  const abnCnt = countAbnormal(item.checklist);
                                  const isActive = item.status === "사용중";
                                  const isDone = isConfirmDone(item.status);
                                  const isReturned =
                                    !isActive && (isDone || isReturnedOnly(item.status));
                                  const displayStatus = isDone
                                    ? "확인완료"
                                    : isReturnedOnly(item.status)
                                    ? "반납완료"
                                    : item.status;
                                  const hasIssue = item.return_issue_status === "있음";

                                  return (
                                    <tr key={item.id}>
                                      <td>
                                        <span
                                          className={`pill ${isActive ? "wait" : "ok"}`}
                                          style={
                                            isDone
                                              ? {
                                                  background: "#dcfce7",
                                                  color: "#15803d",
                                                  fontWeight: 700,
                                                }
                                              : undefined
                                          }
                                        >
                                          {displayStatus}
                                        </span>
                                      </td>
                                      <td>
                                        {item.company_name} / <b>{item.user_name}</b>
                                      </td>
                                      <td>{item.has_license}</td>
                                      <td>
                                        <div>{item.pickup_location}</div>
                                        <small className="muted">
                                          {formatDateTimeMinute(item.picked_up_at)}
                                        </small>
                                      </td>
                                      <td>
                                        {isReturned ? (
                                          <>
                                            <div>{item.return_location || "-"}</div>
                                            <small className="muted">
                                              {item.returned_at
                                                ? formatDateTimeMinute(item.returned_at)
                                                : "-"}
                                            </small>
                                          </>
                                        ) : (
                                          <span className="muted">미반납</span>
                                        )}
                                      </td>
                                      <td>
                                        {isReturned ? (
                                          <div>
                                            <span
                                              className="pill"
                                              style={{
                                                background: hasIssue ? "#fee2e2" : "#dcfce7",
                                                color: hasIssue ? "#dc2626" : "#15803d",
                                              }}
                                            >
                                              {item.return_issue_status || "없음"}
                                            </span>
                                            {item.return_note && (
                                              <div style={{ fontSize: 12, marginTop: 4 }}>
                                                {item.return_note}
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="muted">-</span>
                                        )}
                                      </td>
                                      <td>
                                        {item.return_photo_data ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPreviewPhoto(item.return_photo_data)
                                            }
                                            style={{
                                              padding: 0,
                                              border: "none",
                                              background: "transparent",
                                              cursor: "pointer",
                                            }}
                                            title="사진 크게 보기"
                                          >
                                            <img
                                              src={item.return_photo_data}
                                              alt="반납 사진"
                                              style={{
                                                width: 44,
                                                height: 44,
                                                objectFit: "cover",
                                                borderRadius: 6,
                                                border: "1px solid #cbd5e1",
                                                display: "block",
                                              }}
                                            />
                                          </button>
                                        ) : (
                                          <span className="muted">-</span>
                                        )}
                                      </td>
                                      <td>
                                        {abnCnt > 0 ? (
                                          <span
                                            className="pill"
                                            style={{
                                              background: "#fee2e2",
                                              color: "#dc2626",
                                            }}
                                          >
                                            부적정 {abnCnt}건
                                          </span>
                                        ) : (
                                          <span className="pill ok">양호</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {dateBuckets.length > 0 && (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: 6,
              marginTop: 16,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="btn secondary"
              disabled={safePage <= 1}
              onClick={() => handleChangePage(safePage - 1)}
            >
              이전
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => (
              <button
                key={num}
                type="button"
                className="btn secondary"
                style={{
                  background: safePage === num ? "#dbeafe" : undefined,
                  fontWeight: safePage === num ? 700 : 400,
                }}
                onClick={() => handleChangePage(num)}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              className="btn secondary"
              disabled={safePage >= totalPages}
              onClick={() => handleChangePage(safePage + 1)}
            >
              다음
            </button>
          </div>
        )}
      </div>

      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.72)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 640, width: "100%", background: "#fff" }}
          >
            <div className="row between" style={{ marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>반납 사진</h3>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setPreviewPhoto(null)}
              >
                닫기
              </button>
            </div>
            <img
              src={previewPhoto}
              alt="반납 사진 확대"
              style={{
                width: "100%",
                maxHeight: "75vh",
                objectFit: "contain",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                display: "block",
              }}
            />
          </div>
        </div>
      )}
    </main>
  );
}