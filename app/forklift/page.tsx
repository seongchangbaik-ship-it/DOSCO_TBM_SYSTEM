"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

const FORKLIFT_TYPES = ["1공장 7톤", "1공장 14톤", "2공장 7톤"] as const;

const PICKUP_LOCATIONS = [
  "1공장 동아스틸 사무실",
  "1공장 출하사무실",
  "2공장 협력사 사무실",
  "2공장 동아스틸 사무실",
  "기타장소",
] as const;

const COMPANIES = [
  "동아스틸",
  "다인스틸",
  "나로스틸",
  "세현스틸",
  "에스로지스",
  "기타협력사",
] as const;

const CHECKLIST_ITEMS: { key: string; label: string }[] = [
  { key: "1", label: "마스트·포크·체인 상태 및 유압유 누유 이상 유무" },
  { key: "2", label: "제동장치(브레이크)·주차브레이크·조향장치 작동 상태" },
  { key: "3", label: "전조등·후미등·경광등·후진경보기·백미러 작동 상태" },
  { key: "4", label: "타이어 마모·손상·공기압 및 휠볼트 체결 상태" },
  { key: "5", label: "운전석·안전벨트·헤드가드·사다리/발판 안전 상태" },
  { key: "6", label: "작업반경 내 출입통제·신호수 배치 및 개인보호구 착용" },
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getNowDateYmd(): string {
  const d = new Date();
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
  const [companyName, setCompanyName] = useState<string>("에스로지스");
  const [userName, setUserName] = useState<string>("");
  const [hasLicense, setHasLicense] = useState<string>("유");

  const [pickupLocationType, setPickupLocationType] = useState<string>(
    "1공장 동아스틸 사무실"
  );
  const [customPickupLocation, setCustomPickupLocation] = useState<string>("");

  const [manualPickupTime, setManualPickupTime] = useState<boolean>(false);
  const [pickupDate, setPickupDate] = useState<string>(() => getNowDateYmd());
  const [pickupHour, setPickupHour] = useState<string>(() => getNowHour());
  const [pickupMinute, setPickupMinute] = useState<string>(() => getNowMinute());

  const [checklist, setChecklist] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const item of CHECKLIST_ITEMS) {
      init[item.key] = "적정 ○";
    }
    return init;
  });
  const [abnormalNote, setAbnormalNote] = useState<string>("");

  const [signatureData, setSignatureData] = useState<string>("");
  const [hasDrawn, setHasDrawn] = useState<boolean>(false);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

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
    if (!userName.trim()) {
      setMsg("사용자 성명을 입력해 주세요.");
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
    if (abnormalCount > 0 && !abnormalNote.trim()) {
      setMsg(
        "점검 항목 중 '부적정 △'가 있습니다. 조치 또는 특이사항을 입력해 주세요."
      );
      return;
    }

    const sigToSave =
      signatureData ||
      (hasDrawn && canvasRef.current ? canvasRef.current.toDataURL("image/png") : "");
    if (!sigToSave) {
      setMsg("수령자 서명을 입력해 주세요.");
      return;
    }

    const pickedUpIso = manualPickupTime
      ? buildIsoFromParts(pickupDate, pickupHour, pickupMinute)
      : buildIsoFromParts(getNowDateYmd(), getNowHour(), getNowMinute());

    const companyType = companyName === "동아스틸" ? "동아스틸" : "협력사";

    const rowsToInsert = selectedForklifts.map((ft) => ({
      forklift_type: ft,
      company_type: companyType,
      company_name: companyName,
      user_name: userName.trim(),
      has_license: hasLicense,
      pickup_location_type: pickupLocationType,
      pickup_location: finalPickupLocation,
      picked_up_at: pickedUpIso,
      checklist: {
        ...checklist,
        note: abnormalNote.trim() || null,
      },
      signature_data: sigToSave,
      status: "사용중",
    }));

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from("forklift_logs")
        .insert(rowsToInsert)
        .select("id, forklift_type, user_name, pickup_location, picked_up_at");

      if (error || !data || data.length === 0) {
        throw new Error(error?.message || "저장 실패");
      }

      setSubmittedRecords(data);
    } catch (err: any) {
      setMsg("신청 저장 오류: " + (err?.message || "알 수 없는 오류"));
    } finally {
      setSubmitting(false);
    }
  }

  function resetFormForNew() {
    setSubmittedRecords([]);
    setSelectedForklifts(["1공장 7톤"]);
    setUserName("");
    setCustomPickupLocation("");
    setAbnormalNote("");
    setManualPickupTime(false);
    setPickupDate(getNowDateYmd());
    setPickupHour(getNowHour());
    setPickupMinute(getNowMinute());
    const init: Record<string, string> = {};
    for (const item of CHECKLIST_ITEMS) {
      init[item.key] = "적정 ○";
    }
    setChecklist(init);
    clearSignature();
    setMsg("");
  }

  if (submittedRecords.length > 0) {
    return (
      <main className="shell">
        <div
          className="card"
          style={{ maxWidth: 560, margin: "24px auto", textAlign: "center" }}
        >
          <div className="pill ok" style={{ marginBottom: 10 }}>
            키 수령 및 사용 신청 완료 ({submittedRecords.length}건)
          </div>
          <h2 style={{ margin: "8px 0" }}>지게차 사용 신청이 등록되었습니다.</h2>
          <p className="muted" style={{ fontSize: 13.5 }}>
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
    <main className="shell">
      <div className="pagehead">
        <div>
          <h1>지게차 키 수령 및 사용 신청</h1>
          <div className="muted">
            작업 전 안전점검 체크리스트 작성 후 지게차 키를 수령해 주세요.
          </div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <Link href="/forklift-main" className="btn secondary">
            ← 지게차 메뉴
          </Link>
          <Link href="/forklift/status" className="btn secondary">
            사용 현황
          </Link>
          <Link href="/forklift/return" className="btn">
            키 반납 신청
          </Link>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="card section">
          <h2 style={{ marginTop: 0 }}>1. 지게차 및 사용자 정보</h2>

          <div className="field">
            <label>지게차 선택 (복수 선택 가능)</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
              {FORKLIFT_TYPES.map((ft) => {
                const active = selectedForklifts.includes(ft);
                return (
                  <button
                    key={ft}
                    type="button"
                    className="btn secondary"
                    onClick={() => toggleForklift(ft)}
                    style={{
                      background: active ? "#1e3a8a" : "#fff",
                      color: active ? "#fff" : "#0f172a",
                      borderColor: active ? "#1e3a8a" : "#cbd5e1",
                      fontWeight: 700,
                    }}
                  >
                    {active ? `✓ ${ft}` : ft}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field">
            <label>소속 회사</label>
            <select
              className="input"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            >
              {COMPANIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>사용자 성명</label>
            <input
              className="input"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="성명 입력"
            />
          </div>

          <div className="field">
            <label>운전면허 / 건설기계조종사면허 유무</label>
            <div style={{ display: "flex", gap: 16, marginTop: 6 }}>
              {["유", "무"].map((opt) => (
                <label key={opt} className="checkrow" style={{ margin: 0 }}>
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

          <div className="field">
            <label>키 수령 장소</label>
            <select
              className="input"
              value={pickupLocationType}
              onChange={(e) => setPickupLocationType(e.target.value)}
            >
              {PICKUP_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
            {pickupLocationType === "기타장소" && (
              <input
                className="input"
                style={{ marginTop: 8 }}
                value={customPickupLocation}
                onChange={(e) => setCustomPickupLocation(e.target.value)}
                placeholder="기타 수령 장소를 입력해 주세요"
              />
            )}
          </div>

          <div className="field">
            <label className="checkrow" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={manualPickupTime}
                onChange={(e) => setManualPickupTime(e.target.checked)}
              />
              <span>수령 일시 직접 입력(기본: 현재 시각 자동 기록)</span>
            </label>
            {manualPickupTime && (
              <div
                style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}
              >
                <input
                  type="date"
                  className="input"
                  style={{ width: "auto" }}
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                />
                <select
                  className="input"
                  style={{ width: "auto" }}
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
                  className="input"
                  style={{ width: "auto" }}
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
            )}
          </div>
        </div>

        <div className="card section">
          <div className="row between" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>2. 작업 전 안전점검 체크리스트</h2>
            <span
              className="pill"
              style={{
                background: abnormalCount > 0 ? "#fee2e2" : "#dcfce7",
                color: abnormalCount > 0 ? "#dc2626" : "#15803d",
              }}
            >
              {abnormalCount > 0 ? `부적정 ${abnormalCount}건` : "전 항목 적정"}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {CHECKLIST_ITEMS.map((item) => {
              const val = checklist[item.key] || "적정 ○";
              return (
                <div
                  key={item.key}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                    padding: 10,
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                    background: "#f8fafc",
                  }}
                >
                  <div style={{ fontSize: 13.5, flex: "1 1 260px" }}>
                    <b>{item.key}.</b> {item.label}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    {["적정 ○", "부적정 △"].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className="btn secondary"
                        onClick={() => setCheckValue(item.key, opt)}
                        style={{
                          padding: "6px 12px",
                          fontSize: 12.5,
                          fontWeight: 700,
                          background:
                            val === opt
                              ? opt === "부적정 △"
                                ? "#fee2e2"
                                : "#dcfce7"
                              : "#fff",
                          color:
                            val === opt
                              ? opt === "부적정 △"
                                ? "#dc2626"
                                : "#15803d"
                              : "#475569",
                          borderColor:
                            val === opt
                              ? opt === "부적정 △"
                                ? "#fca5a5"
                                : "#86efac"
                              : "#cbd5e1",
                        }}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="field" style={{ marginTop: 12 }}>
            <label>점검 특이사항 및 조치내용</label>
            <input
              className="input"
              value={abnormalNote}
              onChange={(e) => setAbnormalNote(e.target.value)}
              placeholder="부적정 항목이 있거나 전달할 특이사항이 있으면 입력해 주세요"
            />
          </div>
        </div>

        <div className="card section">
          <div className="row between" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>3. 수령자 서명</h2>
            <button
              type="button"
              className="btn secondary"
              style={{ fontSize: 12.5 }}
              onClick={clearSignature}
            >
              서명 지우기
            </button>
          </div>
          <div
            style={{
              border: "2px dashed #cbd5e1",
              borderRadius: 8,
              background: "#fafafa",
              overflow: "hidden",
            }}
          >
            <canvas
              ref={canvasRef}
              width={480}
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
          </div>
          <small className="muted">위 칸에 서명해 주세요.</small>
        </div>

        {msg && (
          <div
            className="card section"
            style={{ padding: 12, borderColor: "#fca5a5" }}
          >
            <p
              style={{
                margin: 0,
                color: "#dc2626",
                fontWeight: 700,
                fontSize: 13.5,
              }}
            >
              {msg}
            </p>
          </div>
        )}

        <button
          type="submit"
          className="btn"
          style={{ width: "100%", padding: 15, fontSize: 16 }}
          disabled={submitting}
        >
          {submitting ? "등록 중..." : "지게차 키 수령 신청 완료"}
        </button>
      </form>
    </main>
  );
}