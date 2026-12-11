"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

type Company = { id: string; name: string };
type Team = { id: string; name: string; company_id: string };

export default function RegularTBMPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [latestWeek, setLatestWeek] = useState<{ id: string; week_label: string; topic: string } | null>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [acknowledgements, setAcknowledgements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadStatus() {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [cRes, tRes, wRes] = await Promise.all([
      supabase.from("companies").select("id,name").eq("active", true).order("name"),
      supabase.from("teams").select("id,name,company_id").eq("active", true).order("name"),
      supabase
        .from("tbm_weeks")
        .select("id,week_label,topic")
        .eq("is_published", true)
        .order("starts_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    setCompanies(cRes.data || []);
    setTeams(tRes.data || []);
    const weekObj = wRes.data || null;
    setLatestWeek(weekObj);

    if (weekObj?.id) {
      const [subRes, ackRes] = await Promise.all([
        supabase.from("tbm_team_submissions").select("*").eq("week_id", weekObj.id),
        supabase.from("tbm_acknowledgements").select("id,company_id,team_id").eq("week_id", weekObj.id),
      ]);
      setSubmissions(subRes.data || []);
      setAcknowledgements(ackRes.data || []);
    } else {
      setSubmissions([]);
      setAcknowledgements([]);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadStatus();
  }, []);

  const companyOrder = ["동아스틸", "다인스틸", "나로스틸", "세현스틸", "에스로지스"];
  const teamOrder: Record<string, string[]> = {
    동아스틸: ["1공장 전기파트", "2공장 전기파트", "품질파트", "기타부서"],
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
          <small>라인별 정기 TBM 실시 및 서명</small>
        </div>
        <nav className="nav">
          <Link href="/tbm-main">TBM 메뉴</Link>
          <Link href="/leader">조장 등록</Link>
          <Link href="/tbm">작업자 서명</Link>
          <Link href="/tbm/status">실시 현황</Link>
        </nav>
      </header>

      <main className="shell">
        <div className="pagehead">
          <div>
            <h1>라인별 정기 TBM</h1>
            <div className="muted">
              조장이 먼저 TBM을 등록·공유한 뒤, 작업자는 링크 또는 아래 라인 버튼을 눌러 안전수칙 체크 및 서명을 완료합니다.
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <Link href="/leader" className="btn">
              + 조장 TBM 등록 및 공유
            </Link>
            <button type="button" className="btn secondary" onClick={loadStatus}>
              새로고침
            </button>
          </div>
        </div>

        {latestWeek?.topic && (
          <div
            className="card section"
            style={{ background: "#eff6ff", border: "1px solid #93c5fd", padding: "12px 16px" }}
          >
            <b style={{ color: "#1e3a8a" }}>📢 금주 현장 강조 포인트 ({latestWeek.week_label}):</b>{" "}
            <span>{latestWeek.topic}</span>
          </div>
        )}

        <div className="card section">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>회사 · 라인(조)별 TBM 진행 현황</h2>
            <span className="pill ok">{latestWeek?.week_label || "금주 기준"}</span>
          </div>

          {loading ? (
            <p className="muted">라인별 진행 현황을 불러오는 중...</p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 12 }}>
              {sortedCompanies.map((comp) => {
                const order = teamOrder[comp.name] || [];
                const compTeams = teams
                  .filter((t) => t.company_id === comp.id)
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
                        const sub = submissions.find((s) => s.company_id === comp.id && s.team_id === t.id);
                        const signCount = acknowledgements.filter(
                          (a) => a.company_id === comp.id && a.team_id === t.id
                        ).length;

                        return (
                          <div
                            key={t.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                              padding: "8px 10px",
                              borderRadius: 8,
                              background: "#ffffff",
                              border: "1px solid #e2e8f0",
                            }}
                          >
                            <div>
                              <b style={{ fontSize: 13.5 }}>{t.name}</b>
                              <div style={{ fontSize: 11.5, color: sub ? "#15803d" : "#64748b", marginTop: 2 }}>
                                {sub
                                  ? `조장(${sub.leader_name}) 등록 · 서명 ${signCount}명`
                                  : `조장 미등록 · 서명 ${signCount}명`}
                              </div>
                            </div>

                            <div style={{ display: "flex", gap: 5 }}>
                              <Link
                                href={`/leader?c=${encodeURIComponent(comp.id)}&t=${encodeURIComponent(t.id)}`}
                                className="btn secondary"
                                style={{ padding: "5px 9px", fontSize: 12, textDecoration: "none" }}
                              >
                                조장
                              </Link>
                              <Link
                                href={`/tbm?c=${encodeURIComponent(comp.id)}&t=${encodeURIComponent(t.id)}`}
                                className="btn"
                                style={{ padding: "5px 9px", fontSize: 12, textDecoration: "none" }}
                              >
                                서명
                              </Link>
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