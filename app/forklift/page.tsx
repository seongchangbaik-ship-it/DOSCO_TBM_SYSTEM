"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

const FORKLIFT_TYPES = ["1공장 7톤", "1공장 14톤", "2공장 7톤"] as const;

const COMPANIES = [
  "동아스틸",
  "에스로지스",
  "나로스틸",
  "세현스틸",
  "다인스틸",
  "기타업체",
] as const;

const PICKUP_LOCATIONS = [
  "1공장 동아스틸 사무실",
  "1공장 출하사무실",
  "2공장 협력사 사무실",
  "2공장 동아스틸 사무실",
  "기타장소",
] as const;

const CHECKLIST_ITEMS: { key: string; title: string; measure: string }[] = [
  {
    key: "1",
    title: "1. 지면 파손·미끄러움으로 전도 위험",
    measure: "안전대책: 작업 전 바닥 점검, 미끄럼 방지 조치",
  },
  {
    key: "2",
    title: "2. 지게차 브레이크·타이어 불량",
    measure: "안전대책: 운행 전 일상 점검 후 발견 시 운행 금지",
  },
  {
    key: "3",
    title: "3. 포크 체결 부 느슨함",
    measure: "안전대책: 포크 상태 및 체결 핀 확인, 이상 시 정비 요청",
  },
  {
    key: "4",
    title: "4. 배터리·연료 부족으로 작업 중단",
    measure: "안전대책: 충전·주유 상태 점검 후 충분히 확보",
  },
  {
    key: "5",
    title: "5. 경사로·장애물 확인",
    measure: "안전대책: 동선 사전 점검, 위험 구간 회피 계획 수립",
  },
  {
    key: "6",
    title: "6. 지게차, 화물차량 사람 또는 타물체와 충돌 위험",
    measure: "안전대책: 보행통로 이동 및 주변 확인 철저",
  },
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

type ActiveForkliftInfo = {
  forklift_type: string;
  user_name: string;
  company_name: string;
  picked_up_at: string;
};

function getNowDateYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function getDateYmdFromIso(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function getNowHour(): string {
  return pad2(new Date().getHours());
}

function getNowMinute(): string {
  return pad2(new Date().getMinutes());
}

function buildIsoFromParts(dateYmd: string, hour: string, minute: string): string {
  const [y, m, d] = dateYmd.split("-").map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  return new Date(
    y,
    m - 1,
    d,
    Number(hour) || 0,
    Number(minute) || 0,
    0,
    0
  ).toISOString();
}

export default function ForkliftApplyPage() {
  const [selectedForklifts, setSelectedForklifts] = useState<string[]>([
    "1공장 7톤",
  ]);
  const [companyName, setCompanyName] = useState<string>("동아스틸");
  const [customCompanyName, setCustomCompanyName] = useState<string>("");
  const [userName, setUserName] = useState<string>("");
  const [hasLicense, setHasLicense] = useState<string>("유");

  const [pickupLocationType, setPickupLocationType] = useState<string>(
    "1공장 출하사무실"
  );
  const [customPickupLocation, setCustomPickupLocation] = useState<string>("");

  const [manualPickupTime, setManualPickupTime] = useState<boolean>(false);
  const [pickupDate, setPickupDate] = useState<string>(() => getNowDateYmd());
  const [pickupHour, setPickupHour] = useState<string>(() => getNowHour());
  const [pickupMinute, setPickupMinute] = useState<string>(() => getNowMinute());

  const [inspectionOpen, setInspectionOpen] = useState<boolean>(false);
  const [checklist, setChecklist] = useState<Record<string, string>>({});
  const [abnormalNote, setAbnormalNote] = useState<string>("");
  const [agreeSafetyRules, setAgreeSafetyRules] = useState<boolean>(false);
  const [agreeReturnPledge, setAgreeReturnPledge] = useState<boolean>(false);

  const [signatureData, setSignatureData] = useState<string>("");
  const [hasDrawn, setHasDrawn] = useState<boolean>(false);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const section2Ref = useRef<HTMLDivElement>(null);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submittedRecords, setSubmittedRecords] = useState<
    {
      id: string;
      forklift_type: string;
      user_name: string;
      pickup_location: string;
      picked_up_at: string;
    }[]
  >([]);
const [msg, setMsg] = useState<string>("");
  const [activeForkliftMap, setActiveForkliftMap] = useState<
    Record<string, ActiveForkliftInfo>
  >({});

  useEffect(() => {
    if (!configured) return;
    let mounted = true;

    async function fetchTodayActiveForklifts(isInitial = false) {
      const todayYmd = getNowDateYmd();
      const { data, error } = await supabase
        .from("forklift_logs")
        .select("forklift_type, user_name, company_name, picked_up_at")
        .eq("status", "사용중")
        .order("picked_up_at", { ascending: false });

      if (error || !mounted) return;

      const map: Record<string, ActiveForkliftInfo> = {};
      for (const row of data || []) {
        if (getDateYmdFromIso(row.picked_up_at) === todayYmd && !map[row.forklift_type]) {
          map[row.forklift_type] = row;
        }
      }
      setActiveForkliftMap(map);

      if (isInitial) {
        setSelectedForklifts((prev) => prev.filter((ft) => !map[ft]));
      }
    }

    fetchTodayActiveForklifts(true);

    const channel = supabase
      .channel("forklift-apply-active-check")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "forklift_logs" },
        () => {
          fetchTodayActiveForklifts(false);
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const conflictForklifts = selectedForklifts.filter(
    (ft) => !!activeForkliftMap[ft]
  );

  useEffect(() => {
    if (!manualPickupTime) {
      setPickupDate(getNowDateYmd());
      setPickupHour(getNowHour());
      setPickupMinute(getNowMinute());
    }
  }, [manualPickupTime]);

  function toggleForklift(ft: string) {
    setSelectedForklifts((prev) =>
      prev.includes(ft) ? prev.filter((x) => x !== ft) : [...prev, ft]
    );
  }

  function openInspectionSection() {
    setMsg("");
    if (selectedForklifts.length === 0) {
      setMsg("지게차 종류를 1대 이상 선택해 주세요.");
      return;
    }
    if (conflictForklifts.length > 0) {
      setMsg("다른 사용자가 사용중인 지게차입니다. 지게차 사용 현황에서 확인해주세요.");
      return;
    }
    if (companyName === "기타업체" && !customCompanyName.trim()) {
      setMsg("기타업체명을 입력해 주세요.");
      return;
    }
    if (!userName.trim()) {
      setMsg("사용자 (이름)를 입력해 주세요.");
      return;
    }
    if (hasLicense === "무") {
      setMsg("자격증이 없는 경우 지게차를 운행할 수 없습니다.");
      return;
    }
    if (pickupLocationType === "기타장소" && !customPickupLocation.trim()) {
      setMsg("기타 키 수령 장소를 입력해 주세요.");
      return;
    }

    setInspectionOpen(true);
    setTimeout(() => {
      section2Ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function getCoords(
    e: React.MouseEvent | React.TouchEvent,
    canvas: HTMLCanvasElement
  ) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ("touches" in e && e.touches.length > 0) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      };
    }
    const me = e as React.MouseEvent;
    return {
      x: (me.clientX - rect.left) * scaleX,
      y: (me.clientY - rect.top) * scaleY,
    };
  }

  function startDrawing(e: React.MouseEvent | React.TouchEvent) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0f172a";
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  }

  function draw(e: React.MouseEvent | React.TouchEvent) {
    if (!isDrawing || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function stopDrawing() {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (canvasRef.current && hasDrawn) {
      setSignatureData(canvasRef.current.toDataURL("image/png"));
    }
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawn(false);
    setSignatureData("");
  }

  function setCheckValue(key: string, val: string) {
    setChecklist((prev) => ({
      ...prev,
      [key]: val,
    }));
  }

  const abnormalCount = Object.values(checklist).filter(
    (v) => v === "부적정 △"
  ).length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setMsg("");

    if (!configured) {
      setMsg("Supabase 환경변수가 설정되지 않았습니다.");
      return;
    }
if (selectedForklifts.length === 0) {
      setMsg("사용할 지게차를 1대 이상 선택해 주세요.");
      return;
    }
    if (conflictForklifts.length > 0) {
      setMsg("다른 사용자가 사용중인 지게차입니다. 지게차 사용 현황에서 확인해주세요.");
      return;
    }
    const finalCompanyName =
      companyName === "기타업체" ? customCompanyName.trim() : companyName;
    if (!finalCompanyName) {
      setMsg("소속업체를 선택하거나 기타업체명을 입력해 주세요.");
      return;
    }
    if (!userName.trim()) {
      setMsg("사용자 (이름)를 입력해 주세요.");
      return;
    }
    if (hasLicense === "무") {
      setMsg("자격증이 없는 경우 지게차를 운행할 수 없습니다.");
      return;
    }

    const finalPickupLocation =
      pickupLocationType === "기타장소"
        ? customPickupLocation.trim()
        : pickupLocationType;
    if (!finalPickupLocation) {
      setMsg("키 수령 장소를 선택하거나 기타장소를 입력해 주세요.");
      return;
    }

    for (const item of CHECKLIST_ITEMS) {
      if (!checklist[item.key]) {
        setMsg(`[${item.title}] 항목의 적정 ○ / 부적정 △을 선택해 주세요.`);
        return;
      }
    }

    if (abnormalCount > 0 && !abnormalNote.trim()) {
      setMsg(
        "점검 항목 중 '부적정 △'가 있습니다. 조치 또는 특이사항을 입력해 주세요."
      );
      return;
    }

    if (!agreeSafetyRules) {
      setMsg("'작업중 안전수칙을 준수하겠습니다.'에 체크해 주세요.");
      return;
    }

    if (!agreeReturnPledge) {
      setMsg("작업 전 점검 완료 및 정해진 장소 반납 서약에 체크해 주세요.");
      return;
    }

    const sigToSave =
      signatureData ||
      (hasDrawn && canvasRef.current ? canvasRef.current.toDataURL("image/png") : "");
    if (!sigToSave) {
      setMsg("사용자 서명란에 서명해 주세요.");
      return;
    }

    const pickedUpIso = manualPickupTime
      ? buildIsoFromParts(pickupDate, pickupHour, pickupMinute)
      : buildIsoFromParts(getNowDateYmd(), getNowHour(), getNowMinute());

    const companyType = finalCompanyName === "동아스틸" ? "동아스틸" : "협력사";

    const rowsToInsert = selectedForklifts.map((ft) => ({
      forklift_type: ft,
      company_type: companyType,
      company_name: finalCompanyName,
      user_name: userName.trim(),
      has_license: hasLicense,
      pickup_location_type: pickupLocationType,
      pickup_location: finalPickupLocation,
      picked_up_at: pickedUpIso,
      checklist: {
        ...checklist,
        note: abnormalNote.trim() || null,
        agreed_safety_rules: agreeSafetyRules,
        agreed_return_pledge: agreeReturnPledge,
      },
      signature_data: sigToSave,
      status: "사용중",
    }));

setSubmitting(true);
    try {
      const todayYmd = getNowDateYmd();
      const { data: latestActive } = await supabase
        .from("forklift_logs")
        .select("forklift_type, user_name, company_name, picked_up_at")
        .eq("status", "사용중")
        .in("forklift_type", selectedForklifts);

      const latestConflict = (latestActive || []).filter(
        (row) => getDateYmdFromIso(row.picked_up_at) === todayYmd
      );

      if (latestConflict.length > 0) {
        setActiveForkliftMap((prev) => {
          const next = { ...prev };
          for (const row of latestConflict) {
            next[row.forklift_type] = row;
          }
          return next;
        });
        setMsg("다른 사용자가 사용중인 지게차입니다. 지게차 사용 현황에서 확인해주세요.");
        setSubmitting(false);
        return;
      }

      const { data, error } = await supabase
        .from("forklift_logs")
        .insert(rowsToInsert)
        .select("id, forklift_type, user_name, pickup_location, picked_up_at");

      if (error || !data || data.length === 0) {
        throw new Error(error?.message || "저장 실패");
      }

      setSubmittedRecords(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setMsg("신청 저장 오류: " + (err?.message || "알 수 없는 오류"));
    } finally {
      setSubmitting(false);
    }
  }

  function resetFormForNew() {
    setSubmittedRecords([]);
    setSelectedForklifts(["1공장 7톤"]);
    setCompanyName("동아스틸");
    setCustomCompanyName("");
    setUserName("");
    setHasLicense("유");
    setPickupLocationType("1공장 출하사무실");
    setCustomPickupLocation("");
    setManualPickupTime(false);
    setPickupDate(getNowDateYmd());
    setPickupHour(getNowHour());
    setPickupMinute(getNowMinute());
    setInspectionOpen(false);
    setChecklist({});
    setAbnormalNote("");
    setAgreeSafetyRules(false);
    setAgreeReturnPledge(false);
    clearSignature();
    setMsg("");
  }

  if (submittedRecords.length > 0) {
    return (
      <main className="shell" style={{ maxWidth: 540, margin: "0 auto", padding: "24px 14px" }}>
        <div
          className="card"
          style={{ textAlign: "center", borderRadius: 16, padding: "24px 18px" }}
        >
          <div className="pill ok" style={{ marginBottom: 10 }}>
            키 수령 및 사용 신청 완료 ({submittedRecords.length}대)
          </div>
          <h2 style={{ margin: "8px 0" }}>지게차 사용 신청이 등록되었습니다.</h2>
          <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
            차량:{" "}
            <b>{submittedRecords.map((r) => r.forklift_type).join(", ")}</b> ·
            사용자: <b>{submittedRecords[0].user_name}</b>
            <br />
            수령장소: <b>{submittedRecords[0].pickup_location}</b>
          </p>
          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 18,
              justifyContent: "center",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="btn secondary"
              onClick={resetFormForNew}
            >
              추가 신청하기
            </button>
            <Link href="/forklift/status" className="btn">
              지게차 사용 현황 보기
            </Link>
            <Link href="/forklift/return" className="btn secondary">
              키 반납 화면
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <style>{`
        .fl-wrap {
          max-width: 540px;
          margin: 0 auto;
          padding: 16px 14px 48px;
        }
        .fl-top-nav {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
          gap: 8px;
        }
        .fl-nav-pill {
          display: inline-flex;
          align-items: center;
          padding: 8px 14px;
          border-radius: 10px;
          background: #e8eef5;
          color: #0f172a;
          font-size: 13px;
          font-weight: 700;
          text-decoration: underline;
        }
        .fl-hero {
          background: linear-gradient(135deg, #163b68 0%, #1e4b85 100%);
          color: #fff;
          border-radius: 16px;
          padding: 20px;
          margin-bottom: 16px;
          box-shadow: 0 6px 18px rgba(22, 59, 104, 0.14);
        }
        .fl-hero-sub {
          font-size: 11.5px;
          letter-spacing: 0.04em;
          opacity: 0.85;
          font-weight: 700;
          margin-bottom: 4px;
        }
        .fl-hero h1 {
          margin: 0 0 6px 0;
          font-size: 23px;
          font-weight: 800;
          color: #fff;
        }
        .fl-hero-desc {
          font-size: 13px;
          opacity: 0.9;
        }
        .fl-card {
          background: #fff;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 20px 18px;
          margin-bottom: 16px;
          box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
        }
        .fl-sec-title {
          font-size: 17.5px;
          font-weight: 800;
          color: #0f172a;
          margin: 0 0 16px 0;
        }
        .fl-label {
          display: block;
          font-size: 13.5px;
          font-weight: 700;
          color: #1e293b;
          margin-bottom: 8px;
        }
        .fl-option-box {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 13px 14px;
          border-radius: 10px;
          border: 1.5px solid #cbd5e1;
          background: #fff;
          cursor: pointer;
          font-size: 14px;
          font-weight: 700;
          color: #0f172a;
          transition: all 0.15s ease;
        }
.fl-option-box.active {
          border-color: #2563eb;
          background: #eff6ff;
        }
        .fl-option-box.conflict {
          border-color: #dc2626;
          background: #fef2f2;
          color: #dc2626;
        }
        .fl-option-box input {
          width: 18px;
          height: 18px;
          accent-color: #2563eb;
          margin: 0;
          cursor: pointer;
          flex-shrink: 0;
        }
        .fl-option-box.conflict input {
          accent-color: #dc2626;
        }
        .fl-grid-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        .fl-stack {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .fl-input {
          width: 100%;
          padding: 12px 14px;
          border-radius: 10px;
          border: 1.5px solid #cbd5e1;
          font-size: 14.5px;
          box-sizing: border-box;
          outline: none;
          background: #fff;
        }
        .fl-input:focus {
          border-color: #2563eb;
        }
        .fl-primary-btn {
          width: 100%;
          padding: 14px 16px;
          border-radius: 10px;
          border: none;
          background: #1e4b85;
          color: #fff;
          font-size: 15px;
          font-weight: 800;
          cursor: pointer;
        }
        .fl-primary-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .fl-banner-navy {
          background: #173873;
          color: #fff;
          border-radius: 10px;
          padding: 12px 14px;
          margin-bottom: 12px;
        }
        .fl-check-card {
          border: 1px solid #cbd5e1;
          border-radius: 12px;
          padding: 14px;
          background: #fff;
          margin-bottom: 10px;
        }
        .fl-radio-inline {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          padding: 6px 4px;
        }
        .fl-radio-inline input {
          width: 18px;
          height: 18px;
          accent-color: #2563eb;
          margin: 0;
          cursor: pointer;
        }
      `}</style>

      <main className="fl-wrap">
        <div className="fl-top-nav">
          <Link href="/forklift-main" className="fl-nav-pill">
            ← 지게차 메뉴
          </Link>
          <Link href="/forklift/status" className="fl-nav-pill">
            지게차 사용 현황 →
          </Link>
        </div>

        <div className="fl-hero">
          <div className="fl-hero-sub">DONG-A STEEL · FORKLIFT TBM</div>
          <h1>지게차 사용 신청</h1>
          <div className="fl-hero-desc">
            키 수령(복수 선택 가능) · 작업 전 점검 · 작업중 안전수칙 · 서명
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {/* 1. 지게차 · 사용자 · 키 수령 장소 */}
          <section className="fl-card">
            <h2 className="fl-sec-title">1. 지게차 · 사용자 · 키 수령 장소</h2>

<div style={{ marginBottom: 16 }}>
              <label className="fl-label">지게차 종류 (복수 선택 가능)</label>
              <div className="fl-stack">
                {FORKLIFT_TYPES.map((ft) => {
                  const checked = selectedForklifts.includes(ft);
                  const activeInfo = activeForkliftMap[ft];
                  const isConflict = checked && !!activeInfo;
                  return (
                    <label
                      key={ft}
                      className={`fl-option-box ${
                        isConflict ? "conflict" : checked ? "active" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleForklift(ft)}
                      />
                      <span style={{ flex: 1 }}>{ft}</span>
                      {activeInfo && (
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: "3px 8px",
                            borderRadius: 999,
                            background: isConflict ? "#fee2e2" : "#fef3c7",
                            color: isConflict ? "#b91c1c" : "#b45309",
                          }}
                        >
                          사용중 ({activeInfo.user_name})
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
              <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 8 }}>
                선택됨 ({selectedForklifts.length}대):{" "}
                {selectedForklifts.length > 0
                  ? selectedForklifts.join(", ")
                  : "없음"}
              </div>

              {conflictForklifts.length > 0 && (
                <div
                  style={{
                    marginTop: 8,
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#fef2f2",
                    border: "1px solid #fca5a5",
                    color: "#dc2626",
                    fontSize: 13,
                    fontWeight: 700,
                    lineHeight: 1.5,
                  }}
                >
                  <div>
                    다른 사용자가 사용중인 지게차입니다. 지게차 사용 현황에서 확인해주세요.
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600, marginTop: 3 }}>
                    사용중 차량:{" "}
                    {conflictForklifts
                      .map(
                        (ft) =>
                          `${ft} (${activeForkliftMap[ft]?.company_name} / ${activeForkliftMap[ft]?.user_name})`
                      )
                      .join(", ")}{" "}
                    ·{" "}
                    <Link
                      href="/forklift/status"
                      style={{ color: "#b91c1c", textDecoration: "underline" }}
                    >
                      사용 현황 바로가기
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="fl-label">소속업체</label>
              <div className="fl-grid-2">
                {COMPANIES.map((comp) => {
                  const active = companyName === comp;
                  return (
                    <label
                      key={comp}
                      className={`fl-option-box ${active ? "active" : ""}`}
                      style={{ fontWeight: 600 }}
                    >
                      <input
                        type="radio"
                        name="companyName"
                        checked={active}
                        onChange={() => setCompanyName(comp)}
                      />
                      <span>{comp}</span>
                    </label>
                  );
                })}
              </div>
              {companyName === "기타업체" && (
                <input
                  className="fl-input"
                  style={{ marginTop: 8 }}
                  value={customCompanyName}
                  onChange={(e) => setCustomCompanyName(e.target.value)}
                  placeholder="소속 업체명을 입력해 주세요"
                />
              )}
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="fl-label">사용자 (이름)</label>
              <input
                className="fl-input"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="사용자 이름 입력"
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="fl-label">자격유무</label>
              <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
                {["유", "무"].map((opt) => (
                  <label key={opt} className="fl-radio-inline">
                    <input
                      type="radio"
                      name="hasLicense"
                      checked={hasLicense === opt}
                      onChange={() => setHasLicense(opt)}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="fl-label">키 수령 장소</label>
              <div className="fl-stack">
                {PICKUP_LOCATIONS.map((loc) => {
                  const active = pickupLocationType === loc;
                  return (
                    <label
                      key={loc}
                      className={`fl-option-box ${active ? "active" : ""}`}
                    >
                      <input
                        type="radio"
                        name="pickupLocationType"
                        checked={active}
                        onChange={() => setPickupLocationType(loc)}
                      />
                      <span>{loc}</span>
                    </label>
                  );
                })}
              </div>
              {pickupLocationType === "기타장소" && (
                <input
                  className="fl-input"
                  style={{ marginTop: 8 }}
                  value={customPickupLocation}
                  onChange={(e) => setCustomPickupLocation(e.target.value)}
                  placeholder="기타 키 수령 장소를 입력해 주세요"
                />
              )}
            </div>

            <div
              style={{
                borderTop: "1px solid #f1f5f9",
                paddingTop: 12,
                marginBottom: 14,
              }}
            >
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={manualPickupTime}
                  onChange={(e) => setManualPickupTime(e.target.checked)}
                  style={{ width: 18, height: 18, accentColor: "#2563eb" }}
                />
                <span>수령 시간 직접 입력 (날짜·시·분)</span>
              </label>

              {manualPickupTime ? (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1.5fr 1fr 1fr",
                    gap: 8,
                    marginTop: 10,
                  }}
                >
                  <input
                    type="date"
                    className="fl-input"
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                  />
                  <select
                    className="fl-input"
                    value={pickupHour}
                    onChange={(e) => setPickupHour(e.target.value)}
                  >
                    {Array.from({ length: 24 }, (_, h) => pad2(h)).map((h) => (
                      <option key={h} value={h}>
                        {h}시
                      </option>
                    ))}
                  </select>
                  <select
                    className="fl-input"
                    value={pickupMinute}
                    onChange={(e) => setPickupMinute(e.target.value)}
                  >
                    {Array.from({ length: 60 }, (_, m) => pad2(m)).map((m) => (
                      <option key={m} value={m}>
                        {m}분
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 8 }}>
                  미체크 시 수령 제출 시점의 현재 시각(분 단위)으로 자동 기록됩니다.
                </div>
              )}
            </div>

            <button
              type="button"
              className="fl-primary-btn"
              onClick={openInspectionSection}
            >
              수령 (작업 전 점검 열기)
            </button>

            {!inspectionOpen && msg && (
              <p
                style={{
                  marginTop: 10,
                  marginBottom: 0,
                  textAlign: "center",
                  color: "#dc2626",
                  fontWeight: 700,
                  fontSize: 13.5,
                }}
              >
                {msg}
              </p>
            )}
          </section>

          {/* 2. 작업 전 지게차 점검 */}
          {inspectionOpen && (
            <section className="fl-card" ref={section2Ref}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 12,
                  flexWrap: "wrap",
                }}
              >
                <h2 className="fl-sec-title" style={{ margin: 0 }}>
                  2. 작업 전 지게차 점검
                </h2>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {selectedForklifts.map((ft) => (
                    <span
                      key={ft}
                      style={{
                        background: "#dcfce7",
                        color: "#15803d",
                        fontSize: 12,
                        fontWeight: 700,
                        padding: "4px 10px",
                        borderRadius: 999,
                      }}
                    >
                      {ft}
                    </span>
                  ))}
                </div>
              </div>

              <div className="fl-banner-navy">
                <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 3 }}>
                  작업 전 점검 항목 (1~6번)
                </div>
                <div style={{ fontSize: 12, opacity: 0.92 }}>
                  출발 전 현장·장비 상태를 확인하고 적정 ○ / 부적정 △을 선택해 주세요.
                </div>
              </div>

              {CHECKLIST_ITEMS.map((item) => {
                const val = checklist[item.key] || "";
                return (
                  <div key={item.key} className="fl-check-card">
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: 14,
                        color: "#0f172a",
                        marginBottom: 4,
                      }}
                    >
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: 12.5,
                        color: "#64748b",
                        marginBottom: 10,
                      }}
                    >
                      {item.measure}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: 22,
                        borderTop: "1px solid #f1f5f9",
                        paddingTop: 8,
                      }}
                    >
                      <label
                        className="fl-radio-inline"
                        style={{ color: "#2563eb" }}
                      >
                        <input
                          type="radio"
                          name={`check_${item.key}`}
                          checked={val === "적정 ○"}
                          onChange={() => setCheckValue(item.key, "적정 ○")}
                        />
                        <span>적정 ○</span>
                      </label>

                      <label
                        className="fl-radio-inline"
                        style={{ color: "#dc2626" }}
                      >
                        <input
                          type="radio"
                          name={`check_${item.key}`}
                          checked={val === "부적정 △"}
                          onChange={() => setCheckValue(item.key, "부적정 △")}
                        />
                        <span>부적정 △</span>
                      </label>
                    </div>
                  </div>
                );
              })}

              {abnormalCount > 0 && (
                <div style={{ marginTop: 10, marginBottom: 12 }}>
                  <label className="fl-label" style={{ color: "#dc2626" }}>
                    부적정 △ 조치 및 특이사항 (필수 입력)
                  </label>
                  <input
                    className="fl-input"
                    style={{ borderColor: "#fca5a5", background: "#fef2f2" }}
                    value={abnormalNote}
                    onChange={(e) => setAbnormalNote(e.target.value)}
                    placeholder="부적정 항목에 대한 현장 조치 내용 또는 특이사항 입력"
                  />
                </div>
              )}

              {/* 작업 중 안전수칙 안내 */}
              <div
                style={{
                  border: "1px solid #cbd5e1",
                  borderRadius: 12,
                  padding: 14,
                  background: "#fff",
                  marginTop: 12,
                  marginBottom: 12,
                }}
              >
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: 14,
                    color: "#1e3a8a",
                    marginBottom: 8,
                  }}
                >
                  작업 중 안전수칙 안내
                </div>
                <ul
                  style={{
                    margin: "0 0 12px 0",
                    paddingLeft: 18,
                    fontSize: 13,
                    color: "#475569",
                    lineHeight: 1.65,
                  }}
                >
                  <li>제한속도(10km 이하) 준수, 급정지·급회전 금지</li>
                  <li>주행 시 포크 최저 위치 유지 및 적재물 시야·균형·고정 확인</li>
                  <li>
                    보행자 접근 시 경적·경광등 사용 및 일시 정지, 조도 취약 구역 주의
                  </li>
                </ul>

                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    borderTop: "1px solid #f1f5f9",
                    paddingTop: 10,
                    fontWeight: 800,
                    fontSize: 13.5,
                    color: "#0f172a",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={agreeSafetyRules}
                    onChange={(e) => setAgreeSafetyRules(e.target.checked)}
                    style={{ width: 18, height: 18, accentColor: "#2563eb" }}
                  />
                  <span>작업중 안전수칙을 준수하겠습니다.</span>
                </label>
              </div>

              {/* 반납 서약 체크 */}
              <div
                style={{
                  border: "1.5px solid #93c5fd",
                  borderRadius: 12,
                  padding: 14,
                  background: "#eff6ff",
                  marginBottom: 16,
                }}
              >
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: "#1e293b",
                    lineHeight: 1.5,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={agreeReturnPledge}
                    onChange={(e) => setAgreeReturnPledge(e.target.checked)}
                    style={{
                      width: 18,
                      height: 18,
                      marginTop: 2,
                      accentColor: "#2563eb",
                      flexShrink: 0,
                    }}
                  />
                  <span>
                    작업 전 지게차 점검을 완료하였고 안전하게 작업하고 종료 후 정해진 장소에 반납하겠습니다.
                  </span>
                </label>
              </div>

              {/* 사용자 서명 */}
              <div style={{ marginBottom: 16 }}>
                <label className="fl-label">사용자 서명</label>
                <div
                  style={{
                    border: "1.5px dashed #cbd5e1",
                    borderRadius: 12,
                    background: "#f8fafc",
                    overflow: "hidden",
                  }}
                >
                  <canvas
                    ref={canvasRef}
                    width={460}
                    height={150}
                    style={{
                      width: "100%",
                      height: 150,
                      touchAction: "none",
                      display: "block",
                    }}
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
                      padding: "8px 12px",
                      background: "#fff",
                      borderTop: "1px solid #e2e8f0",
                    }}
                  >
                    <span style={{ fontSize: 12.5, color: "#64748b" }}>
                      서명란에 서명해 주세요
                    </span>
                    <button
                      type="button"
                      onClick={clearSignature}
                      style={{
                        padding: "5px 12px",
                        fontSize: 12.5,
                        fontWeight: 700,
                        borderRadius: 8,
                        border: "1px solid #cbd5e1",
                        background: "#f1f5f9",
                        cursor: "pointer",
                      }}
                    >
                      지우기
                    </button>
                  </div>
                </div>
              </div>

              {msg && (
                <p
                  style={{
                    marginTop: 0,
                    marginBottom: 12,
                    textAlign: "center",
                    color: "#dc2626",
                    fontWeight: 700,
                    fontSize: 13.5,
                  }}
                >
                  {msg}
                </p>
              )}

              <button
                type="submit"
                className="fl-primary-btn"
                disabled={submitting}
              >
                {submitting
                  ? "제출 중..."
                  : `제출 (수령 완료 · ${selectedForklifts.length}대)`}
              </button>
            </section>
          )}
        </form>
      </main>
    </>
  );
}