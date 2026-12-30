"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

type SoloPreset = {
  slot_no: number;
  hazard_factors: string;
  safety_measures: string;
};

type ProcessRule = {
  id: string;
  process_name: string;
  rule_text: string;
};

const FALLBACK_RULES: Record<"elec" | "qa", string[]> = {
  elec: [
    "무전압 확인·검전 후 작업",
    "LOTO 잠금·태그 부착",
    "절연장갑·절연화 착용",
    "아크·단락 보호구 착용",
    "활선 근접 이격거리 준수",
    "고소·사다리 작업 시 추락방지",
    "이상 징후 시 즉시 작업중지·보고",
  ],
  qa: [
    "가동 설비 정지·안전거리 확보 후 채취",
    "절단·버(Burr) 부위 베임방지장갑 착용",
    "유해물질·도료 취급 시 환기·보호구 착용",
    "중량 시편·코일 단독 취급 금지",
    "검교정 유효 계측기만 사용",
    "부적합품 격리·식별표지 명확화",
    "이동 동선 내 보행·시야 확보",
  ],
};

function SoloTbmForm() {
  const params = useSearchParams();
  const companyId = params.get("c") || "";
  const teamId = params.get("t") || "";
  const weekIdParam = params.get("w") || "";
  const shiftParam = params.get("shift") === "night" ? "night" : "day";

  const [companyName, setCompanyName] = useState("동아스틸");
  const [teamName, setTeamName] = useState("전기파트");
  const [weekLabel, setWeekLabel] = useState("이번 주");
  const [resolvedWeekId, setResolvedWeekId] = useState(weekIdParam);
  const [slotNo, setSlotNo] = useState<number>(1);

const isQa = teamName.includes("품질");
  const partKey: "elec" | "qa" = isQa ? "qa" : "elec";
  const isNightShift = !isQa && (shiftParam === "night" || teamName.endsWith("(야간)"));
  const shiftLabel = isQa ? "주간조" : isNightShift ? "야간조" : "주간조";
  const cleanTeamName = teamName.replace(/\(야간\)$/, "").trim();

  const [workerName, setWorkerName] = useState("");
  const [healthStatus, setHealthStatus] = useState("이상없음");
  const [hazardText, setHazardText] = useState("");
  const [measureText, setMeasureText] = useState("");
  const [rules, setRules] = useState<string[]>([]);
  const [selectedRules, setSelectedRules] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    if (!configured) return;

    (async () => {
      const [cRes, tRes, wRes, rRes, pRes] = await Promise.all([
        companyId
          ? supabase.from("companies").select("name").eq("id", companyId).maybeSingle()
          : Promise.resolve({ data: null }),
        teamId
          ? supabase.from("teams").select("name").eq("id", teamId).maybeSingle()
          : Promise.resolve({ data: null }),
        weekIdParam
          ? supabase
              .from("tbm_weeks")
              .select("id,week_label,starts_at")
              .eq("id", weekIdParam)
              .maybeSingle()
          : supabase
              .from("tbm_weeks")
              .select("id,week_label,starts_at")
              .eq("is_published", true)
              .order("starts_at", { ascending: false })
              .limit(1)
              .maybeSingle(),
        supabase
          .from("tbm_process_rules")
          .select("id,process_name,rule_text")
          .eq("active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("tbm_solo_presets")
          .select("slot_no,hazard_factors,safety_measures")
          .eq("company_name", "동아스틸")
          .order("slot_no", { ascending: true }),
      ]);

      if (cRes.data?.name) setCompanyName(cRes.data.name);
      const loadedTeamName = tRes.data?.name || "전기파트";
      setTeamName(loadedTeamName);

      const qaFlag = loadedTeamName.includes("품질");
      const activePart: "elec" | "qa" = qaFlag ? "qa" : "elec";

      const weekData = wRes.data as { id?: string; week_label?: string; starts_at?: string } | null;
      if (weekData?.id) setResolvedWeekId(weekData.id);
      if (weekData?.week_label) setWeekLabel(weekData.week_label);

      // 64주 순환 슬롯 계산 (기준일 2026-12-07 대비 주차 차이 + 주/야간 오프셋)
      const baseMs = new Date("2026-12-07T00:00:00").getTime();
      const targetMs = weekData?.starts_at
        ? new Date(`${weekData.starts_at}T00:00:00`).getTime()
        : Date.now();
      const weekDiff = Math.max(0, Math.floor((targetMs - baseMs) / (7 * 24 * 3600 * 1000)));
      const shiftOffset = !qaFlag && shiftParam === "night" ? 1 : 0;
      const computedSlot = ((weekDiff * (qaFlag ? 1 : 2) + shiftOffset) % 64) + 1;
      setSlotNo(computedSlot);

      const presets = (pRes.data as SoloPreset[] | null) || [];
      const matchedPreset =
        presets.find((p) => p.slot_no === computedSlot && (p as any).part_key === activePart) ||
        presets.find((p) => p.slot_no === computedSlot);

      if (matchedPreset) {
        setHazardText(matchedPreset.hazard_factors || "");
        setMeasureText(matchedPreset.safety_measures || "");
      } else {
        setHazardText(
          qaFlag
            ? "시료 채취·측정 중 설비 근접 및 에지(Burr) 접촉 위험"
            : "분전반·설비 점검 중 감전, 잔류전압 및 협착 위험"
        );
        setMeasureText(
          qaFlag
            ? "라인 정지 확인, 베임방지장갑 착용, 검교정 계측기 사용"
            : "무전압 검전, LOTO 잠금, 절연장갑 착용 후 작업"
        );
      }

      const ruleRows = (rRes.data as ProcessRule[] | null) || [];
      const filteredRules = ruleRows
        .filter((r) => r.process_name.includes(qaFlag ? "품질" : "전기"))
        .map((r) => r.rule_text)
        .slice(0, 8);
      setRules(filteredRules.length >= 3 ? filteredRules : FALLBACK_RULES[activePart]);

      // 기존 등록본이 있으면 불러와 수정 가능하게 처리
      if (weekData?.id && companyId && teamId) {
        const { data: existingSub } = await supabase
          .from("tbm_team_submissions")
          .select("leader_name,health_status,daily_hazard")
          .eq("week_id", weekData.id)
          .eq("company_id", companyId)
          .eq("team_id", teamId)
          .maybeSingle();

        if (existingSub) {
          setWorkerName(existingSub.leader_name || "");
          if (existingSub.health_status) setHealthStatus(existingSub.health_status);
          if (existingSub.daily_hazard) {
            const parts = existingSub.daily_hazard.split("\n[안전대책]\n");
            setHazardText(parts[0] || existingSub.daily_hazard);
            if (parts[1]) setMeasureText(parts[1]);
          }
        }
      }
    })();
  }, [companyId, teamId, weekIdParam, shiftParam]);

  function getPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const p = getPos(e);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0f172a";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    setHasDrawn(true);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    drawingRef.current = false;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }

  function toggleRule(rule: string) {
    setSelectedRules((prev) =>
      prev.includes(rule) ? prev.filter((x) => x !== rule) : [...prev, rule]
    );
  }

  async function handleSubmit() {
    if (saving) return;
    setMsg("");

    if (!workerName.trim()) {
      setMsg("작성자 성명을 입력해 주세요.");
      return;
    }
    if (selectedRules.length < 1) {
      setMsg("중점 안전수칙을 1개 이상 체크해 주세요.");
      return;
    }
    if (!hasDrawn || !canvasRef.current) {
      setMsg("본인 서명을 입력해 주세요.");
      return;
    }
    if (!resolvedWeekId || !companyId || !teamId) {
      setMsg("회차 또는 소속 정보가 누락되었습니다. 정기 TBM 화면에서 다시 진입해 주세요.");
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const combinedHazard = `${hazardText.trim()}\n[안전대책]\n${measureText.trim()}`;
      const signatureData = canvasRef.current.toDataURL("image/png");

      const { error: subErr } = await supabase.from("tbm_team_submissions").upsert(
        {
          week_id: resolvedWeekId,
          company_id: companyId,
          team_id: teamId,
          leader_name: workerName.trim(),
          health_status: `본인 ${healthStatus} (1인 단독)`,
          daily_hazard: combinedHazard,
          submitted_at: nowIso,
        },
        { onConflict: "week_id,company_id,team_id" }
      );
      if (subErr) throw new Error(subErr.message);

      const { data: existingAck } = await supabase
        .from("tbm_acknowledgements")
        .select("id")
        .eq("week_id", resolvedWeekId)
        .eq("company_id", companyId)
        .eq("team_id", teamId)
        .limit(1)
        .maybeSingle();

      const ackPayload = {
        week_id: resolvedWeekId,
        company_id: companyId,
        team_id: teamId,
        worker_name: workerName.trim(),
        selected_rules: selectedRules,
        signature_data: signatureData,
        status: "완료",
        is_individual_scheduled: false,
        acknowledged_at: nowIso,
      };

      if (existingAck?.id) {
        const { error: ackErr } = await supabase
          .from("tbm_acknowledgements")
          .update(ackPayload)
          .eq("id", existingAck.id);
        if (ackErr) throw new Error(ackErr.message);
      } else {
        const { error: ackErr } = await supabase
          .from("tbm_acknowledgements")
          .insert(ackPayload);
        if (ackErr) throw new Error(ackErr.message);
      }

      setDone(true);
    } catch (err: any) {
      setMsg("저장 실패: " + (err?.message || "잠시 후 다시 시도해 주세요."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mobile">
      <div style={{ marginBottom: 10 }}>
        <Link className="btn secondary" href="/tbm/regular">
          ← 라인별 정기 TBM
        </Link>
      </div>

<div className="mobilehero">
        <div style={{ fontSize: 12, opacity: 0.85 }}>
          DONG-A STEEL · FIELD TBM
        </div>
        <h1>
          {cleanTeamName} {shiftLabel} 1인 TBM 등록
        </h1>
        <div style={{ fontSize: 13, opacity: 0.9 }}>
          {companyName} · {weekLabel} · 64주 순환 #{slotNo}
        </div>
      </div>

      {done ? (
        <div className="card section" style={{ textAlign: "center" }}>
          <div className="pill ok">등록 완료</div>
          <h2>{cleanTeamName} ({shiftLabel}) 1인 TBM이 저장되었습니다.</h2>
          <p className="muted">현황판에 실시완료로 반영되었습니다.</p>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <Link href="/tbm/regular" className="btn" style={{ flex: 1, textAlign: "center", textDecoration: "none" }}>
              정기 TBM 목록
            </Link>
            <Link href="/tbm/status" className="btn secondary" style={{ flex: 1, textAlign: "center", textDecoration: "none" }}>
              실시 현황 보기
            </Link>
          </div>
        </div>
      ) : (
        <>
<div className="card section">
            <h3 style={{ marginTop: 0 }}>1. 작성자 및 금주 건강·보호구 자가점검</h3>
            <div className="field">
              <label>작성자 성명</label>
              <input
                className="input"
                value={workerName}
                onChange={(e) => setWorkerName(e.target.value)}
                placeholder="본인 이름 입력"
              />
            </div>
<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {["이상없음", "주의필요(휴식·보고 후 작업)"].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className="btn secondary"
                  onClick={() => setHealthStatus(opt)}
                  style={{
                    background: healthStatus === opt ? "#2563eb" : "#fff",
                    color: healthStatus === opt ? "#fff" : "#0f172a",
                    borderColor: healthStatus === opt ? "#2563eb" : "#cbd5e1",
                    fontWeight: 700,
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

<div className="card section">
            <h3 style={{ marginTop: 0 }}>2. 금주 중점 위험요인 및 안전대책 (매주 기본값 자동 반영)</h3>
            <div className="field">
              <label>금주 주요 작업 및 위험요인</label>
              <textarea
                value={hazardText}
                onChange={(e) => setHazardText(e.target.value)}
                style={{ height: 84 }}
              />
            </div>
            <div className="field">
              <label>안전대책</label>
              <textarea
                value={measureText}
                onChange={(e) => setMeasureText(e.target.value)}
                style={{ height: 84 }}
              />
            </div>
          </div>

<div className="card section">
            <h3 style={{ marginTop: 0 }}>3. 공정 중점 안전수칙 체크</h3>
            <div
              style={{
                background: "#eff6ff",
                border: "1.5px solid #93c5fd",
                borderRadius: 10,
                padding: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <b style={{ fontSize: 13.5, color: "#1e3a8a" }}>
                  [{isQa ? "품질" : "전기"} 공정] 중점 안전수칙
                </b>
                <span
                  className={`pill ${selectedRules.length >= 1 ? "ok" : "wait"}`}
                  style={{ fontSize: 11.5 }}
                >
                  {selectedRules.length}개 선택됨 (최소 1개)
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {rules.map((rule) => {
                  const checked = selectedRules.includes(rule);
                  return (
                    <label
                      key={rule}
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
                        onChange={() => toggleRule(rule)}
                        style={{ marginTop: 3 }}
                      />
                      <span>{rule}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="card section">
            <h3 style={{ marginTop: 0 }}>4. 본인 서명</h3>
            <div style={{ border: "2px dashed #cbd5e1", borderRadius: 8, background: "#fafafa" }}>
              <canvas
                ref={canvasRef}
                width={420}
                height={130}
                style={{ width: "100%", height: 130, display: "block", touchAction: "none" }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "6px 10px",
                  borderTop: "1px solid #e5e7eb",
                }}
              >
                <span style={{ fontSize: 12, color: "#64748b" }}>서명란에 직접 서명해 주세요</span>
                <button type="button" className="btn secondary" onClick={clearCanvas}>
                  지우기
                </button>
              </div>
            </div>

<button
              type="button"
              className="btn"
              style={{ width: "100%", marginTop: 16, padding: "14px", fontSize: 15, fontWeight: 800 }}
              onClick={handleSubmit}
              disabled={saving}
            >
              {saving ? "저장 중..." : "✅ 1인 TBM 등록 완료"}
            </button>

            {msg && (
              <p style={{ color: "#dc2626", fontSize: 13, fontWeight: 700, marginTop: 10, textAlign: "center" }}>
                {msg}
              </p>
            )}
          </div>
        </>
      )}

      <div className="footer">동아스틸(주) 안전보건 관리</div>
    </main>
  );
}

export default function SoloTbmPage() {
  return (
    <Suspense fallback={<main className="mobile"><div className="card">불러오는 중...</div></main>}>
      <SoloTbmForm />
    </Suspense>
  );
}