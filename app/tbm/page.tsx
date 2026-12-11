"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

type Company = { id: string; name: string };
type Team = { id: string; name: string; company_id: string };
type ProcessRule = {
  id: string;
  process_name: string;
  rule_text: string;
};
type LeaderBriefing = {
  id: string;
  week_id: string;
  leader_name: string;
  health_status?: string;
  daily_hazard?: string;
  submitted_at?: string;
  photo_paths?: string[];
  photo_path?: string;
};

const SHIFT_TEAMS = ["P5", "P9", "P7", "SCP1", "1공무", "2공무", "1품질", "2품질"];

function formatTeamLabel(name?: string): string {
  if (!name) return "";
  if (name.endsWith("(야간)")) return name.replace("(야간)", " (야간)");
  if (SHIFT_TEAMS.includes(name)) return `${name} (주간)`;
  return name;
}

function getProcessByTeamName(teamName: string): string {
  const baseName = teamName.replace(/\s*\((주간|야간)\)/g, "").trim();
  if (["P5", "P9", "P10", "C1", "P1", "P7", "P8"].includes(baseName)) return "조관";
  if (["SL2", "SL5"].includes(baseName)) return "슬리터";
  if (["SCP1", "SCP2"].includes(baseName)) return "도장";
  if (["1출하", "2출하"].includes(baseName)) return "출하";
  if (["1공무", "2공무"].includes(baseName)) return "공무";
  if (["1공장 전기파트", "2공장 전기파트", "전기파트"].includes(baseName)) return "전기";
  if (["1품질", "2품질", "품질파트"].includes(baseName)) return "품질";
  return "전사공통";
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatKoreanDateTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}`;
}

function TBMWorkerSignForm() {
  const searchParams = useSearchParams();
  const qrCompanyId = searchParams.get("c") || "";
  const qrTeamId = searchParams.get("t") || "";
  const qrWeekId = searchParams.get("w") || "";
  const qrWorkerName = searchParams.get("name") || "";

  const [companies, setCompanies] = useState<Company[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [processRules, setProcessRules] = useState<ProcessRule[]>([]);
  const [latestWeekId, setLatestWeekId] = useState<string>("");
  const [emphasisTopic, setEmphasisTopic] = useState<string>("");

  const [company, setCompany] = useState("");
  const [team, setTeam] = useState("");
  const [qrApplied, setQrApplied] = useState(false);
  const [name, setName] = useState("");

  const [briefing, setBriefing] = useState<LeaderBriefing | null>(null);
  const [briefingPhotoUrls, setBriefingPhotoUrls] = useState<string[]>([]);
  const [loadingBriefing, setLoadingBriefing] = useState(false);

  const [selectedRules, setSelectedRules] = useState<string[]>([]);
  const [ack, setAck] = useState([false, false, false]);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [canRetry, setCanRetry] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    if (!configured) {
      setMsg("Supabase 연결 전입니다. 관리자에게 시스템 설정을 요청하세요.");
      return;
    }

(async () => {
      const now = new Date();
      const todayYmd = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
      const [c, t, w, r] = await Promise.all([
        supabase.from("companies").select("id,name").eq("active", true).order("name"),
        supabase.from("teams").select("id,name,company_id").eq("active", true).order("name"),
        supabase
          .from("tbm_weeks")
          .select("id,topic")
          .eq("is_published", true)
          .gte("starts_at", "2026-12-07")
          .lte("starts_at", todayYmd)
          .order("starts_at", { ascending: false })
          .limit(1),
        supabase
          .from("tbm_process_rules")
          .select("id,process_name,rule_text")
          .eq("active", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
      ]);

      setProcessRules((r.data as ProcessRule[]) || []);
      if (w.data && w.data[0]) {
        setLatestWeekId(w.data[0].id);
        setEmphasisTopic(w.data[0].topic || "");
      }

      const companyOrder = ["동아스틸", "다인스틸", "나로스틸", "세현스틸", "에스로지스"];
      const sortedCompanies = (c.data || []).sort(
        (a, b) => companyOrder.indexOf(a.name) - companyOrder.indexOf(b.name)
      );
      const loadedTeams = t.data || [];
      setCompanies(sortedCompanies);
      setTeams(loadedTeams);

      if (qrCompanyId && sortedCompanies.some((item) => item.id === qrCompanyId)) {
        setCompany(qrCompanyId);
        if (
          qrTeamId &&
          loadedTeams.some((item) => item.id === qrTeamId && item.company_id === qrCompanyId)
        ) {
          setTeam(qrTeamId);
          setQrApplied(true);
        }
      } else if (qrTeamId) {
        const matchedTeam = loadedTeams.find((item) => item.id === qrTeamId);
        if (matchedTeam) {
          setCompany(matchedTeam.company_id);
          setTeam(matchedTeam.id);
          setQrApplied(true);
        }
      }

      if (qrWorkerName) {
        setName(qrWorkerName);
      }
    })();
  }, [qrCompanyId, qrTeamId, qrWorkerName]);

  // 소속 회사·조 선택 시 조장이 등록한 금일 TBM 내용 자동 불러오기
  useEffect(() => {
    if (!configured || !company || !team) {
      setBriefing(null);
      setBriefingPhotoUrls([]);
      return;
    }

    let active = true;
    (async () => {
      setLoadingBriefing(true);
      let found: LeaderBriefing | null = null;

      if (qrWeekId) {
        const { data } = await supabase
          .from("tbm_team_submissions")
          .select("*")
          .eq("week_id", qrWeekId)
          .eq("company_id", company)
          .eq("team_id", team)
          .maybeSingle();
        if (data) found = data as LeaderBriefing;
      }

      if (!found) {
        const { data } = await supabase
          .from("tbm_team_submissions")
          .select("*")
          .eq("company_id", company)
          .eq("team_id", team)
          .order("submitted_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (data) found = data as LeaderBriefing;
      }

      if (!active) return;
      setBriefing(found);

      const rawPaths =
        found && Array.isArray(found.photo_paths) && found.photo_paths.length > 0
          ? found.photo_paths
          : found?.photo_path
          ? [found.photo_path]
          : [];

      if (rawPaths.length > 0) {
        const urls: string[] = [];
        for (const p of rawPaths) {
          const { data } = await supabase.storage.from("tbm-photos").createSignedUrl(p, 3600);
          if (data?.signedUrl) urls.push(data.signedUrl);
        }
        if (active) setBriefingPhotoUrls(urls);
      } else {
        setBriefingPhotoUrls([]);
      }

      setLoadingBriefing(false);
    })();

    return () => {
      active = false;
    };
  }, [company, team, qrWeekId]);

const filtered = teams.filter((t) => t.company_id === company);
  const selectedCompanyName = companies.find((c) => c.id === company)?.name;
  const teamOrder: Record<string, string[]> = {
    동아스틸: ["1공장 전기파트", "2공장 전기파트", "품질파트", "기타부서"],
    다인스틸: ["P5", "P5(야간)", "P9", "P9(야간)", "P10"],
    나로스틸: ["C1", "P1", "P7", "P7(야간)", "P8"],
    세현스틸: [
      "SL2",
      "SL5",
      "SCP1",
      "SCP1(야간)",
      "SCP2",
      "1공무",
      "1공무(야간)",
      "2공무",
      "2공무(야간)",
      "1품질",
      "1품질(야간)",
      "2품질",
      "2품질(야간)",
    ],
    에스로지스: ["1출하", "2출하"],
  };
  const orderedTeams = [...filtered].sort((a, b) => {
    const order = teamOrder[selectedCompanyName || ""] || [];
    return order.indexOf(a.name) - order.indexOf(b.name);
  });

  const getCoords = (e: React.MouseEvent | React.TouchEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ("touches" in e) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#000";
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => setIsDrawing(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const selectedTeamObj = teams.find((t) => t.id === team);
  const currentProcess = selectedTeamObj ? getProcessByTeamName(selectedTeamObj.name) : "";
  const normalizeProc = (s: string) => (s || "").replace(/\s+/g, "").trim();
  const matchedProcessRules = currentProcess
    ? processRules.filter((r) => normalizeProc(r.process_name) === normalizeProc(currentProcess))
    : [];
  const matchedCommonRules = currentProcess
    ? processRules.filter((r) => normalizeProc(r.process_name).includes("전사공통"))
    : [];
  const combinedRules = [...matchedProcessRules, ...matchedCommonRules].filter(
    (rule, idx, arr) => arr.findIndex((item) => item.id === rule.id) === idx
  );
  const applicableRules = currentProcess
    ? combinedRules.length > 0
      ? combinedRules
      : processRules
    : [];
  const minRequired = Math.min(2, applicableRules.length);

  function toggleRule(ruleText: string, checked: boolean) {
    if (checked) {
      setSelectedRules((prev) => (prev.includes(ruleText) ? prev : [...prev, ruleText]));
    } else {
      setSelectedRules((prev) => prev.filter((item) => item !== ruleText));
    }
  }

  function handleContinueNextWorker() {
    setDone(false);
    setMsg("");
    setCanRetry(false);
    setName("");
    setSelectedRules([]);
    setAck([false, false, false]);
    setHasDrawn(false);
    setTimeout(() => clearCanvas(), 0);
  }

  async function submit() {
    if (submitting) return;
    setMsg("");
    setCanRetry(false);

    if (!company || !team || !name.trim()) {
      setMsg("소속 회사, 소속 조, 본인 이름을 입력해 주세요.");
      return;
    }

    if (minRequired > 0 && selectedRules.length < minRequired) {
      setMsg(`[${currentProcess}] 공정 중점 안전수칙을 ${minRequired}개 이상 체크해 주세요.`);
      return;
    }

    if (!ack.every(Boolean)) {
      setMsg("하단 작업 전 안전·건강 확인 항목 3가지를 모두 체크해 주세요.");
      return;
    }

    if (!hasDrawn || !canvasRef.current) {
      setMsg("본인 서명란에 손가락으로 정자 서명을 해 주세요.");
      return;
    }

    const targetWeekId = briefing?.week_id || qrWeekId || latestWeekId;
    if (!targetWeekId) {
      setMsg("TBM 회차 정보를 확인할 수 없습니다. 관리자에게 문의해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const signatureData = canvasRef.current.toDataURL("image/png");
      const nowIso = briefing?.submitted_at || new Date().toISOString();
      const ackPayload = {
        week_id: targetWeekId,
        company_id: company,
        team_id: team,
        worker_name: name.trim(),
        selected_rules: selectedRules,
        signature_data: signatureData,
        status: "완료",
        is_individual_scheduled: false,
        acknowledged_at: nowIso,
      };

      const { data: existingPending } = await supabase
        .from("tbm_acknowledgements")
        .select("id")
        .eq("week_id", targetWeekId)
        .eq("company_id", company)
        .eq("team_id", team)
        .eq("worker_name", name.trim())
        .or("is_individual_scheduled.eq.true,status.eq.개별진행")
        .limit(1);

      if (existingPending && existingPending.length > 0) {
        const { error } = await supabase
          .from("tbm_acknowledgements")
          .update(ackPayload)
          .eq("id", existingPending[0].id);
        if (error) throw new Error("제출 오류: " + error.message);
      } else {
        const { error } = await supabase.from("tbm_acknowledgements").insert(ackPayload);
        if (error) throw new Error("제출 오류: " + error.message);
      }

      setDone(true);
    } catch (err: any) {
      setMsg(
        (err?.message || "제출 중 통신 오류가 발생했습니다.") +
          " 입력하신 내용은 그대로 유지되니 [다시 시도]를 눌러 주세요."
      );
      setCanRetry(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mobile">
      <div style={{ marginBottom: 10 }}>
        <Link className="btn secondary" href="/tbm-main">
          ← TBM 메뉴
        </Link>
      </div>

      <div className="mobilehero">
        <div style={{ fontSize: 12, opacity: 0.85 }}>DONG-A STEEL · FIELD TBM</div>
        <h1>작업 전 TBM 안전수칙 체크 · 서명</h1>
        <div style={{ fontSize: 13, opacity: 0.9 }}>
          금일 위험요인 확인 · 공정 안전수칙 체크 · 본인 서명
        </div>
      </div>

      {emphasisTopic && (
        <div
          className="card"
          style={{
            marginBottom: 12,
            padding: "10px 14px",
            background: "#eff6ff",
            border: "1px solid #93c5fd",
            fontSize: 13,
            color: "#1e3a8a",
          }}
        >
          <b>📢 금주 현장 강조 포인트:</b> {emphasisTopic}
        </div>
      )}

      {/* 조장이 등록한 금일 현장 TBM 요약 카드 */}
      {company && team && (
        <div
          className="card"
          style={{
            marginBottom: 12,
            border: "1.5px solid #93c5fd",
            background: "#f8fafc",
          }}
        >
<div className="row between" style={{ marginBottom: 6 }}>
            <b style={{ fontSize: 14, color: "#1e3a8a" }}>
              📋 오늘의 현장 TBM 브리핑 ({selectedCompanyName} ·{" "}
              {formatTeamLabel(selectedTeamObj?.name)})
            </b>
            {briefing ? (
              <span className="pill ok" style={{ fontSize: 11.5 }}>
                조장 {briefing.leader_name}
              </span>
            ) : (
              <span className="pill wait" style={{ fontSize: 11.5 }}>
                조장 등록 대기
              </span>
            )}
          </div>

          {loadingBriefing ? (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              조장 등록 TBM 내용을 불러오는 중...
            </p>
          ) : briefing ? (
            <>
              {briefing.submitted_at && (
                <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                  실시 일시: {formatKoreanDateTime(briefing.submitted_at)} · 건강/보호구:{" "}
                  <b>{briefing.health_status || "이상없음"}</b>
                </div>
              )}

              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: 8,
                  padding: "10px 12px",
                  fontSize: 13.5,
                  lineHeight: 1.55,
                  whiteSpace: "pre-wrap",
                  color: "#0f172a",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: "#dc2626", marginBottom: 3 }}>
                  ⚠️ 금일 주요 작업 및 중점 위험요인·안전대책
                </div>
                {briefing.daily_hazard || "공정별 중점 안전수칙 준수"}
              </div>

              {briefingPhotoUrls.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 4 }}>
                    현장 TBM 실시 사진 ({briefingPhotoUrls.length}장)
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    {briefingPhotoUrls.map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noreferrer">
                        <img
                          src={url}
                          alt={`현장 TBM 사진 ${idx + 1}`}
                          style={{
                            width: "100%",
                            height: 110,
                            objectFit: "cover",
                            borderRadius: 8,
                            border: "1px solid #cbd5e1",
                          }}
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
              조장 일지 등록 전입니다. 아래 소속 조에 맞는 중점 안전수칙을 체크하고 서명해 주세요.
            </p>
          )}
        </div>
      )}

      {!done ? (
        <>
          <div className="card section">
            <div className="row between" style={{ marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>1. 소속 및 공정 안전수칙 체크</h3>
              {qrApplied && (
                <span className="pill ok" style={{ fontSize: 11.5 }}>
                  링크 자동선택
                </span>
              )}
            </div>

            <div className="field">
              <label>소속 회사</label>
              <select
                value={company}
                onChange={(e) => {
                  setCompany(e.target.value);
                  setTeam("");
                  setSelectedRules([]);
                  setQrApplied(false);
                }}
              >
                <option value="">회사 선택</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>소속 조 (라인)</label>
              <select
                value={team}
                onChange={(e) => {
                  setTeam(e.target.value);
                  setSelectedRules([]);
                  setQrApplied(false);
                }}
              >
<option value="">조 선택</option>
                {orderedTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {formatTeamLabel(t.name)}
                  </option>
                ))}
              </select>
            </div>

            {team && applicableRules.length > 0 && (
              <div
                style={{
                  background: "#eff6ff",
                  border: "1.5px solid #93c5fd",
                  borderRadius: 10,
                  padding: 12,
                  marginTop: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 6,
                  }}
                >
                  <b style={{ fontSize: 13.5, color: "#1e3a8a" }}>
                    [{currentProcess} 공정] 중점 안전수칙 체크
                  </b>
                  <span
                    className={`pill ${selectedRules.length >= minRequired ? "ok" : "wait"}`}
                    style={{ fontSize: 11.5 }}
                  >
                    {selectedRules.length}개 선택됨 (최소 {minRequired}개)
                  </span>
                </div>
                <p style={{ fontSize: 12, color: "#1d4ed8", margin: "0 0 10px 0" }}>
                  오늘 본인 작업에 해당하는 핵심 안전수칙을 직접 <b>{minRequired}개 이상</b> 체크해 주세요.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                  {applicableRules.map((rule) => {
                    const checked = selectedRules.includes(rule.rule_text);
                    return (
                      <label
                        key={rule.id}
                        className="checkrow"
                        style={{
                          margin: 0,
                          padding: "9px 10px",
                          borderRadius: 8,
                          border: checked ? "1.5px solid #2563eb" : "1px solid #cbd5e1",
                          background: checked ? "#dbeafe" : "#fff",
                          fontSize: 13,
                          lineHeight: 1.45,
                          alignItems: "flex-start",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => toggleRule(rule.rule_text, e.target.checked)}
                          style={{ marginTop: 3 }}
                        />
                        <span>{rule.rule_text}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="card section">
            <h3 style={{ marginTop: 0 }}>2. 작업 전 안전·건강 확인 및 서명</h3>

            {[
              "조장이 안내한 금일 작업 위험요인 및 안전대책을 확인했습니다.",
              "작업 전 개인보호구 착용 및 건강상태(음주·피로 등)에 이상이 없습니다.",
              "작업 중 위험요인 발견 시 즉시 작업중지 및 보고하겠습니다.",
            ].map((s, i) => (
              <label className="checkrow" key={i}>
                <input
                  type="checkbox"
                  checked={ack[i]}
                  onChange={(e) =>
                    setAck((a) => a.map((v, j) => (j === i ? e.target.checked : v)))
                  }
                />
                <span>{s}</span>
              </label>
            ))}

            <div className="field" style={{ marginTop: 14 }}>
              <label>작업자 성명</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="본인 이름 입력"
              />
            </div>

            <div className="field">
              <label>본인 서명</label>
              <div style={{ border: "2px dashed #cbd5e1", borderRadius: 8, background: "#fafafa" }}>
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={140}
                  style={{ width: "100%", height: 140, touchAction: "none", display: "block" }}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                />
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "6px 12px",
                    borderTop: "1px solid #e5e7eb",
                  }}
                >
                  <span style={{ fontSize: 12, color: "#64748b" }}>
                    위 칸에 손가락으로 정자 서명해 주세요
                  </span>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ padding: "4px 10px", fontSize: 12 }}
                    onClick={clearCanvas}
                  >
                    지우기
                  </button>
                </div>
              </div>
            </div>

            <button
              className="btn"
              style={{ width: "100%", marginTop: 16, padding: "14px", fontSize: 15, fontWeight: 800 }}
              onClick={submit}
              disabled={submitting}
            >
              {submitting ? "제출 중..." : "✅ 안전수칙 체크 및 서명 제출"}
            </button>

            {msg && (
              <div style={{ marginTop: 10, textAlign: "center" }}>
                <p style={{ color: "#dc2626", fontSize: 13, fontWeight: 700, marginBottom: canRetry ? 8 : 0 }}>
                  {msg}
                </p>
                {canRetry && (
                  <button
                    type="button"
                    className="btn"
                    style={{ background: "#dc2626", borderColor: "#dc2626", padding: "8px 16px" }}
                    onClick={submit}
                    disabled={submitting}
                  >
                    다시 시도
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="card section" style={{ textAlign: "center" }}>
          <div className="pill ok">제출 완료</div>
          <h2>TBM 안전수칙 체크 및 서명이 등록되었습니다.</h2>
          <p className="muted">오늘도 안전작업 하시기 바랍니다.</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
            <button
              type="button"
              className="btn"
              style={{ width: "100%", padding: "12px" }}
              onClick={handleContinueNextWorker}
            >
              ✍️ 다른 조원 이어서 서명하기
            </button>
            <Link
              href="/"
              className="btn secondary"
              style={{
                display: "block",
                width: "100%",
                padding: "11px",
                textAlign: "center",
                textDecoration: "none",
              }}
            >
              종료하기 (홈으로)
            </Link>
          </div>
        </div>
      )}

      <div className="footer">동아스틸(주) 안전보건 관리</div>
    </main>
  );
}

export default function TBMPage() {
  return (
    <Suspense
      fallback={
        <main className="mobile">
          <div className="card">TBM 서명 화면을 불러오는 중...</div>
        </main>
      }
    >
      <TBMWorkerSignForm />
    </Suspense>
  );
}