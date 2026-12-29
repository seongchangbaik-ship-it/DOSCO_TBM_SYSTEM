"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

type Company = { id: string; name: string };
type Team = { id: string; name: string; company_id: string };
type WeekItem = {
  id: string;
  week_label: string;
  topic: string;
  starts_at: string;
  ends_at: string;
};

const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getCurrentWeekBounds(baseDate = new Date()) {
  const day = baseDate.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + diffToMon
  );
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  const weekOfMonth = Math.ceil(mon.getDate() / 7);

  return {
    label: `${mon.getFullYear()}년 ${mon.getMonth() + 1}월 ${weekOfMonth}주차`,
    startsAt: `${mon.getFullYear()}-${pad2(mon.getMonth() + 1)}-${pad2(mon.getDate())}`,
    endsAt: `${sun.getFullYear()}-${pad2(sun.getMonth() + 1)}-${pad2(sun.getDate())}`,
  };
}

function formatKoreanShortDate(d: Date): string {
  const yy = String(d.getFullYear()).slice(-2);
  return `${yy}년 ${d.getMonth() + 1}월 ${d.getDate()}일(${DAY_NAMES[d.getDay()]})`;
}

function formatWorkWeekRange(startsAt?: string, endsAt?: string): string {
  if (!startsAt) return "";
  const [sy, sm, sd] = startsAt.split("-").map(Number);
  if (!sy || !sm || !sd) return startsAt;
  const startDate = new Date(sy, sm - 1, sd);

  // 월요일 시작 주차는 월~금(5일) 표기
  if (startDate.getDay() === 1) {
    const friDate = new Date(sy, sm - 1, sd + 4);
    return `${formatKoreanShortDate(startDate)} ~ ${formatKoreanShortDate(friDate)}`;
  }

  if (endsAt) {
    const [ey, em, ed] = endsAt.split("-").map(Number);
    if (ey && em && ed) {
      const endDate = new Date(ey, em - 1, ed);
      return `${formatKoreanShortDate(startDate)} ~ ${formatKoreanShortDate(endDate)}`;
    }
  }
  return formatKoreanShortDate(startDate);
}

export default function RegularTBMPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [weeksList, setWeeksList] = useState<WeekItem[]>([]);
  const [currentWeekId, setCurrentWeekId] = useState<string>("");
  const [selectedWeekId, setSelectedWeekId] = useState<string>("");
  const [emphasisTopic, setEmphasisTopic] = useState<string>("");
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [acknowledgements, setAcknowledgements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const selectedWeek =
    weeksList.find((w) => w.id === selectedWeekId) || weeksList[0] || null;

  async function loadWeekRecords(targetWeekId: string) {
    if (!configured || !targetWeekId) {
      setSubmissions([]);
      setAcknowledgements([]);
      return;
    }
    const [subRes, ackRes] = await Promise.all([
      supabase.from("tbm_team_submissions").select("*").eq("week_id", targetWeekId),
      supabase
        .from("tbm_acknowledgements")
        .select("id,company_id,team_id")
        .eq("week_id", targetWeekId),
    ]);
    setSubmissions(subRes.data || []);
    setAcknowledgements(ackRes.data || []);
  }

  async function handleSelectWeek(newWeekId: string) {
    setSelectedWeekId(newWeekId);
    setLoading(true);
    await loadWeekRecords(newWeekId);
    setLoading(false);
  }

  async function loadStatus() {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(
      now.getDate()
    )}`;
    const thisWeekBounds = getCurrentWeekBounds(now);

const [cRes, tRes, wRes] = await Promise.all([
      supabase.from("companies").select("id,name").eq("active", true).order("name"),
      supabase.from("teams").select("id,name,company_id").eq("active", true).order("name"),
      supabase
        .from("tbm_weeks")
        .select("id,week_label,topic,starts_at,ends_at")
        .eq("is_published", true)
        .gte("starts_at", "2026-12-07")
        .lte("starts_at", todayYmd)
        .order("starts_at", { ascending: false })
        .limit(40),
    ]);

    setCompanies(cRes.data || []);
    setTeams(tRes.data || []);

    let loadedWeeks: WeekItem[] = (wRes.data as WeekItem[]) || [];
    const latestTopic =
      loadedWeeks[0]?.topic || "작업 전 위험예지 및 공정별 안전수칙 준수";
    setEmphasisTopic(latestTopic);

    // 매주 월요일이 되면 이번 주차가 없을 경우 자동으로 새 주차 생성 (전체 라인 실시하기 초기화)
    let activeWeekObj =
      loadedWeeks.find(
        (w) =>
          w.starts_at &&
          w.ends_at &&
          w.starts_at <= todayYmd &&
          w.ends_at >= todayYmd
      ) || null;

    if (!activeWeekObj) {
      const { data: existingCheck } = await supabase
        .from("tbm_weeks")
        .select("id,week_label,topic,starts_at,ends_at")
        .eq("starts_at", thisWeekBounds.startsAt)
        .limit(1)
        .maybeSingle();

      if (existingCheck) {
        activeWeekObj = existingCheck as WeekItem;
      } else {
        const { data: insertedWeek } = await supabase
          .from("tbm_weeks")
          .insert({
            title: "현장 위험예지(TBM)",
            topic: latestTopic,
            content: "-",
            week_label: thisWeekBounds.label,
            starts_at: thisWeekBounds.startsAt,
            ends_at: thisWeekBounds.endsAt,
            is_published: true,
          })
          .select("id,week_label,topic,starts_at,ends_at")
          .single();

        if (insertedWeek) {
          activeWeekObj = insertedWeek as WeekItem;
        }
      }

      if (activeWeekObj && !loadedWeeks.some((w) => w.id === activeWeekObj!.id)) {
        loadedWeeks = [activeWeekObj, ...loadedWeeks];
      }
    }

    setWeeksList(loadedWeeks);
    const activeId = activeWeekObj?.id || loadedWeeks[0]?.id || "";
    setCurrentWeekId(activeId);

    const targetId =
      selectedWeekId && loadedWeeks.some((w) => w.id === selectedWeekId)
        ? selectedWeekId
        : activeId;
    setSelectedWeekId(targetId);

    await loadWeekRecords(targetId);
    setLoading(false);
  }

  useEffect(() => {
    loadStatus();
  }, []);

const NIGHT_SHIFT_LINES = [
    "P5",
    "P9",
    "P7",
    "SCP1",
    "1공무",
    "2공무",
    "1품질",
    "2품질",
    "전기파트",
  ];

  const companyOrder = ["동아스틸", "다인스틸", "나로스틸", "세현스틸", "에스로지스"];
  const teamOrder: Record<string, string[]> = {
동아스틸: ["전기파트", "품질파트", "기타부서"],
    다인스틸: ["P5", "P9", "P10"],
    나로스틸: ["C1", "P1", "P7", "P8"],
    세현스틸: ["SL2", "SL5", "SCP1", "SCP2", "1공무", "2공무", "1품질", "2품질"],
    에스로지스: ["1출하", "2출하"],
  };

  const sortedCompanies = [...companies].sort((a, b) => {
    const ia = companyOrder.indexOf(a.name);
    const ib = companyOrder.indexOf(b.name);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  return (
    <>
      <header className="topbar no-print">
        <div className="brand">
          DOSCO TBM SYSTEM
          <small>라인별 정기 TBM 실시 및 관리</small>
        </div>
        <nav className="nav">
          <Link href="/tbm-main">← TBM 메뉴</Link>
          <Link href="/tbm/status">실시 현황</Link>
          <Link href="/admin">관리자</Link>
        </nav>
      </header>

      <main className="shell">
        <div className="pagehead">
<div>
            <h1>라인별 정기 TBM</h1>
            <div className="muted">
              소속 업체 및 라인(조)의 <b>[주간조/야간조 실시하기(조장용)]</b>을 눌러 현장 TBM을 등록하고, 등록 후에는 <b>[제출완료(수정하기)]</b>로 내용을 수정할 수 있습니다.
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <Link href="/tbm-main" className="btn secondary">
              ← TBM 메뉴
            </Link>
            <button type="button" className="btn secondary" onClick={loadStatus}>
              새로고침
            </button>
          </div>
        </div>

        {emphasisTopic && (
          <div
            className="card section"
            style={{ background: "#eff6ff", border: "1px solid #93c5fd", padding: "12px 16px" }}
          >
            <b style={{ color: "#1e3a8a" }}>📢 금주 현장 강조 포인트:</b>{" "}
            <span>{emphasisTopic}</span>
          </div>
        )}

<div className="card section">
          <div className="row between" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>업체 · 라인(조)별 TBM 실시</h2>
            <span className="pill ok">
              {selectedWeek?.id === currentWeekId
                ? `${selectedWeek?.week_label || "이번 주"} · 진행중`
                : `${selectedWeek?.week_label || "이전 주차"} 조회`}
            </span>
          </div>

          {/* 클릭하여 주차별 목록 선택 가능한 실시일자 드롭다운 */}
          <div
            style={{
              marginBottom: 14,
              padding: "10px 12px",
              borderRadius: 10,
              background: "#f8fafc",
              border: "1.5px solid #cbd5e1",
            }}
          >
            <label
              htmlFor="tbm-week-selector"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 700,
                color: "#475569",
                marginBottom: 5,
              }}
            >
              📅 실시일자 선택 (클릭하면 매주 목록을 조회·수정할 수 있습니다)
            </label>
            <select
              id="tbm-week-selector"
              value={selectedWeek?.id || ""}
              onChange={(e) => handleSelectWeek(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: 8,
                border: "1px solid #94a3b8",
                background: "#ffffff",
                fontSize: 14,
                fontWeight: 800,
                color: "#0f172a",
                cursor: "pointer",
              }}
            >
{weeksList.map((w) => {
                const rangeText = formatWorkWeekRange(w.starts_at, w.ends_at);
                const isThisWeek = w.id === currentWeekId;
                const cleanLabel =
                  w.week_label && !w.week_label.endsWith("일") ? w.week_label : "";
                const suffix = [cleanLabel, isThisWeek ? "이번 주" : ""]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <option key={w.id} value={w.id}>
                    실시일자 : {rangeText}
                    {suffix ? ` (${suffix})` : ""}
                  </option>
                );
              })}
            </select>
          </div>

          {loading ? (
            <p className="muted">라인별 진행 현황을 불러오는 중...</p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
                gap: 12,
              }}
            >
{sortedCompanies.map((comp) => {
                const order = teamOrder[comp.name] || [];
                const compTeams = teams
                  .filter((t) => t.company_id === comp.id && !t.name.endsWith("(야간)"))
                  .sort((a, b) => {
                    const ia = order.indexOf(a.name);
                    const ib = order.indexOf(b.name);
                    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
                  });

                if (compTeams.length === 0) return null;

                return (
                  <div
                    key={comp.id}
                    style={{
                      border: "1px solid #cbd5e1",
                      borderRadius: 12,
                      padding: 14,
                      background: "#f8fafc",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: 15,
                        color: "#0f172a",
                        paddingBottom: 8,
                        marginBottom: 10,
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      {comp.name}
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {compTeams.map((t) => {
                        const daySub = submissions.find(
                          (s) => s.company_id === comp.id && s.team_id === t.id
                        );
                        const daySignCount = acknowledgements.filter(
                          (a) => a.company_id === comp.id && a.team_id === t.id
                        ).length;

const isDongASolo =
                          comp.name === "동아스틸" &&
                          (t.name === "전기파트" || t.name === "품질파트");
                        const hasNight =
                          comp.name === "동아스틸" && t.name === "품질파트"
                            ? false
                            : NIGHT_SHIFT_LINES.includes(t.name);
                        const nightTeam = hasNight
                          ? teams.find(
                              (nt) => nt.company_id === comp.id && nt.name === `${t.name}(야간)`
                            )
                          : null;
                        const nightSub = nightTeam
                          ? submissions.find(
                              (s) => s.company_id === comp.id && s.team_id === nightTeam.id
                            )
                          : null;
                        const nightSignCount = nightTeam
                          ? acknowledgements.filter(
                              (a) => a.company_id === comp.id && a.team_id === nightTeam.id
                            ).length
                          : 0;

                        const dayBase = isDongASolo ? "/tbm/solo" : "/leader";
                        const dayHref = selectedWeek?.id
                          ? `${dayBase}?c=${encodeURIComponent(comp.id)}&t=${encodeURIComponent(
                              t.id
                            )}&w=${encodeURIComponent(selectedWeek.id)}${
                              isDongASolo ? "&shift=day" : ""
                            }`
                          : `${dayBase}?c=${encodeURIComponent(comp.id)}&t=${encodeURIComponent(
                              t.id
                            )}${isDongASolo ? "&shift=day" : ""}`;

                        const nightTargetId = nightTeam ? nightTeam.id : t.id;
                        const nightHref = selectedWeek?.id
                          ? `${dayBase}?c=${encodeURIComponent(comp.id)}&t=${encodeURIComponent(
                              nightTargetId
                            )}&w=${encodeURIComponent(selectedWeek.id)}${
                              isDongASolo ? "&shift=night" : ""
                            }`
                          : `${dayBase}?c=${encodeURIComponent(comp.id)}&t=${encodeURIComponent(
                              nightTargetId
                            )}${isDongASolo ? "&shift=night" : ""}`;

                        return (
                          <div
                            key={t.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                              padding: "9px 11px",
                              borderRadius: 8,
                              background: "#ffffff",
                              border: "1px solid #e2e8f0",
                            }}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <b style={{ fontSize: 14, color: "#0f172a" }}>{t.name}</b>
                              {hasNight ? (
                                <div style={{ marginTop: 3, lineHeight: 1.45 }}>
                                  <div
                                    style={{
                                      fontSize: 11.5,
                                      color: daySub ? "#15803d" : "#64748b",
                                      fontWeight: daySub ? 700 : 400,
                                    }}
                                  >
                                    주간:{" "}
                                    {daySub
                                      ? `완료 (${daySub.leader_name} · ${daySignCount}명)`
                                      : `미실시${daySignCount > 0 ? ` · ${daySignCount}명` : ""}`}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 11.5,
                                      color: nightSub ? "#15803d" : "#64748b",
                                      fontWeight: nightSub ? 700 : 400,
                                    }}
                                  >
                                    야간:{" "}
                                    {nightSub
                                      ? `완료 (${nightSub.leader_name} · ${nightSignCount}명)`
                                      : `미실시${
                                          nightSignCount > 0 ? ` · ${nightSignCount}명` : ""
                                        }`}
                                  </div>
                                </div>
                              ) : (
                                <div
                                  style={{
                                    fontSize: 11.5,
                                    color: daySub ? "#15803d" : "#64748b",
                                    fontWeight: daySub ? 700 : 400,
                                    marginTop: 2,
                                  }}
                                >
                                  {daySub
                                    ? `실시완료 (조장 ${daySub.leader_name} · 서명 ${daySignCount}명)`
                                    : `미실시${daySignCount > 0 ? ` · 서명 ${daySignCount}명` : ""}`}
                                </div>
                              )}
                            </div>

<div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 5,
                                flexShrink: 0,
                              }}
                            >
                              <Link
                                href={dayHref}
                                className={daySub ? "btn secondary" : "btn"}
                                style={{
                                  padding: "6px 10px",
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  textDecoration: "none",
                                  textAlign: "center",
                                  whiteSpace: "nowrap",
                                  ...(daySub
                                    ? {
                                        background: "#eff6ff",
                                        borderColor: "#93c5fd",
                                        color: "#1d4ed8",
                                      }
                                    : isDongASolo
                                    ? {
                                        background: "#0f766e",
                                        borderColor: "#0f766e",
                                      }
                                    : {}),
                                }}
                              >
                                {isDongASolo
                                  ? daySub
                                    ? "제출완료(1인 수정)"
                                    : "주간조 1인 TBM"
                                  : daySub
                                  ? "제출완료(수정하기)"
                                  : "주간조 실시하기(조장용)"}
                              </Link>

                              {hasNight && (
                                <Link
                                  href={nightHref}
                                  className={nightSub ? "btn secondary" : "btn"}
                                  style={{
                                    padding: "6px 10px",
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    textDecoration: "none",
                                    textAlign: "center",
                                    whiteSpace: "nowrap",
                                    ...(nightSub
                                      ? {
                                          background: "#eff6ff",
                                          borderColor: "#93c5fd",
                                          color: "#1d4ed8",
                                        }
                                      : {
                                          background: "#1e293b",
                                          borderColor: "#1e293b",
                                        }),
                                  }}
                                >
                                  {isDongASolo
                                    ? nightSub
                                      ? "제출완료(1인 수정)"
                                      : "야간조 1인 TBM"
                                    : nightSub
                                    ? "제출완료(수정하기)"
                                    : "야간조 실시하기(조장용)"}
                                </Link>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </>
  );
}