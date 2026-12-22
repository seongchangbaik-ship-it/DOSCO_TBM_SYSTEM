"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  FileText,
  Truck,
  Smartphone,
  GraduationCap,
  FolderCheck,
} from "lucide-react";
import { supabase, configured } from "@/lib/supabase";

export default function Home() {
  const [safetyPoint, setSafetyPoint] = useState(
    "설비 점검·정비 전 반드시 정지 및 전원 차단(LOTO)을 확인하고, 작업 전 주변 인원 안전을 살피세요."
  );
  const [showShortcutGuide, setShowShortcutGuide] = useState(false);

  useEffect(() => {
    try {
      const savedPoint = window.localStorage.getItem("dosco_main_safety_point");
      if (savedPoint && savedPoint.trim()) {
        setSafetyPoint(savedPoint.trim());
      }
    } catch {
      // ignore storage read error
    }
  }, []);

  return (
    <>
      <style>{`
        .safety-point-bar {
          display: flex;
          align-items: center;
          gap: 10px;
          background: #0f172a;
          color: #f8fafc;
          border-radius: 10px;
          padding: 10px 14px;
          margin-bottom: 22px;
          border: 1px solid #1e293b;
        }
        .safety-point-badge {
          background: #ef4444;
          color: #ffffff;
          font-size: 12px;
          font-weight: 800;
          padding: 4px 9px;
          border-radius: 6px;
          white-space: nowrap;
          flex-shrink: 0;
          letter-spacing: 0.3px;
        }
        .safety-point-text {
          font-size: 13.5px;
          font-weight: 600;
          line-height: 1.45;
          color: #f8fafc;
          min-width: 0;
        }
        .shortcut-banner {
          margin-top: 18px;
          padding: 16px 20px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          border: 1.5px solid #bfdbfe;
          background: #f8fbff;
          border-radius: 12px;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .shortcut-banner:hover {
          background: #eff6ff;
          border-color: #93c5fd;
        }
        @media (max-width: 640px) {
          .shortcut-banner {
            flex-direction: column;
            align-items: stretch;
            padding: 15px 16px;
          }
          .shortcut-banner-btn {
            width: 100%;
            text-align: center;
            justify-content: center;
          }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">
          DOSCO SAFETY SYSTEM
          <small>동아스틸 안전보건 통합 관리</small>
        </div>
<nav
          className="nav"
          style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}
        >
          <Link
            href="/hazmat"
            style={{
              fontSize: 12.5,
              padding: "6px 11px",
              borderRadius: 8,
              background: "rgba(255, 255, 255, 0.12)",
              border: "1px solid rgba(255, 255, 255, 0.22)",
              color: "#f8fafc",
              textDecoration: "none",
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            🔒 위험물 재고 관리
          </Link>
<Link
            href="/super-admin"
            style={{
              fontSize: 12.5,
              padding: "6px 11px",
              borderRadius: 8,
              background: "rgba(251, 191, 36, 0.18)",
              border: "1px solid rgba(251, 191, 36, 0.45)",
              color: "#fde68a",
              textDecoration: "none",
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            🔒 관리자용
          </Link>
        </nav>
      </header>

      <main className="shell" style={{ maxWidth: 1080, paddingTop: 28 }}>
        <div
          className="safety-point-bar"
          role="region"
          aria-label="안전 POINT"
        >
          <span className="safety-point-badge">안전 POINT</span>
          <span className="safety-point-text">{safetyPoint}</span>
        </div>

        <div className="pagehead">
          <div>
            <h1>동아스틸-협력사 안전보건 통합 시스템</h1>
            <div className="muted">이용하실 업무 시스템을 선택해 주세요.</div>
          </div>
        </div>

        <div
          className="grid"
          style={{
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: 16,
          }}
        >
          <div
            className="card"
            style={{ padding: 22, display: "flex", flexDirection: "column" }}
          >
            <ClipboardList size={28} />
            <h2 style={{ marginTop: 12, marginBottom: 6, fontSize: 19 }}>
              TBM 통합관리시스템
            </h2>
            <p
              className="muted"
              style={{ marginBottom: 20, fontSize: 13.5, lineHeight: 1.5 }}
            >
              정기 안전교육 확인, 수시 작업 TBM(R/C·정비) 작성 및 실시 현황 관리
            </p>
            <Link
              className="btn"
              href="/tbm-main"
              style={{
                display: "block",
                textAlign: "center",
                textDecoration: "none",
                padding: "12px 14px",
                fontSize: 14.5,
                marginTop: "auto",
              }}
            >
              TBM 통합관리시스템 이동
            </Link>
          </div>

          <div
            className="card"
            style={{ padding: 22, display: "flex", flexDirection: "column" }}
          >
            <FileText size={28} />
            <h2 style={{ marginTop: 12, marginBottom: 6, fontSize: 19 }}>
              안전작업허가서 작성
            </h2>
            <p
              className="muted"
              style={{ marginBottom: 20, fontSize: 13.5, lineHeight: 1.5 }}
            >
              위험작업 사전 허가서 작성, 안전조치 확인 및 승인 관리
            </p>
            <Link
              className="btn"
              href="/ptw"
              style={{
                display: "block",
                textAlign: "center",
                textDecoration: "none",
                padding: "12px 14px",
                fontSize: 14.5,
                marginTop: "auto",
              }}
            >
              안전작업허가서 작성 이동
            </Link>
          </div>

          <div
            className="card"
            style={{ padding: 22, display: "flex", flexDirection: "column" }}
          >
            <Truck size={28} />
            <h2 style={{ marginTop: 12, marginBottom: 6, fontSize: 19 }}>
              지게차 사용
            </h2>
            <p
              className="muted"
              style={{ marginBottom: 20, fontSize: 13.5, lineHeight: 1.5 }}
            >
              지게차 키 수령·반납, 작업전/중/후 TBM 체크리스트 및 사용 현황·관리자 조회
            </p>
            <Link
              className="btn"
              href="/forklift-main"
              style={{
                display: "block",
                textAlign: "center",
                textDecoration: "none",
                padding: "12px 14px",
                fontSize: 14.5,
                marginTop: "auto",
              }}
            >
              지게차 사용 이동
            </Link>
          </div>

<div
            className="card"
            style={{ padding: 22, display: "flex", flexDirection: "column" }}
          >
            <GraduationCap size={28} />
            <h2 style={{ marginTop: 12, marginBottom: 6, fontSize: 19 }}>
              안전보건 법정교육
            </h2>
<p
              className="muted"
              style={{ marginBottom: 20, fontSize: 13.5, lineHeight: 1.5 }}
            >
              법정 5종(신규·정기·특별·관리감독자·MSDS) 및 월별 안전교육일지 자동 생성, 현장 사진 및 서명·A4 출력
            </p>
<Link
              className="btn"
              href="/safety-edu"
              style={{
                display: "block",
                textAlign: "center",
                textDecoration: "none",
                padding: "12px 14px",
                fontSize: 14.5,
                marginTop: "auto",
              }}
            >
              안전보건 법정교육 이동
            </Link>
          </div>

          <div
            className="card"
            style={{ padding: 22, display: "flex", flexDirection: "column" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 8,
              }}
            >
              <FolderCheck size={28} />
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  padding: "3px 8px",
                  borderRadius: 999,
                  background: "#ede9fe",
                  color: "#5b21b6",
                  whiteSpace: "nowrap",
                }}
              >
                🔒 개발중 · 관리자 전용
              </span>
            </div>
            <h2 style={{ marginTop: 12, marginBottom: 6, fontSize: 19 }}>
              협력업체 반기평가
            </h2>
            <p
              className="muted"
              style={{ marginBottom: 20, fontSize: 13.5, lineHeight: 1.5 }}
            >
              반기별 안전보건 제출 서류 체크리스트 점검, 직접 작성 서류 입력 및 A4 일괄 출력 관리
            </p>
            <Link
              className="btn"
              href="/partner-eval-admin"
              style={{
                display: "block",
                textAlign: "center",
                textDecoration: "none",
                padding: "12px 14px",
                fontSize: 14.5,
                marginTop: "auto",
                background: "#6d28d9",
                borderColor: "#6d28d9",
              }}
            >
              협력업체 반기평가 이동
            </Link>
          </div>
        </div>

        <div
          className="shortcut-banner"
          role="button"
          tabIndex={0}
          onClick={() => setShowShortcutGuide(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setShowShortcutGuide(true);
            }
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: "#dbeafe",
                color: "#1d4ed8",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                marginTop: 2,
              }}
            >
              <Smartphone size={20} />
            </div>
            <div>
              <div style={{ fontSize: 15.5, fontWeight: 800, color: "#0f172a" }}>
                휴대폰 바탕화면에 아이콘 설정 방법
              </div>
              <div className="muted" style={{ fontSize: 13.5, marginTop: 3 }}>
                편리하게 이용할 수 있도록 휴대폰 바탕화면에 아이콘을 설정하여 이용해 보세요.
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn secondary shortcut-banner-btn"
            style={{
              whiteSpace: "nowrap",
              background: "#1e40af",
              color: "#ffffff",
              borderColor: "#1e40af",
              fontWeight: 700,
              padding: "9px 16px",
              fontSize: 13.5,
            }}
            onClick={(e) => {
              e.stopPropagation();
              setShowShortcutGuide(true);
            }}
          >
            설정 방법 보기
          </button>
        </div>

        <div className="footer" style={{ marginTop: 44 }}>
          DOSCO SAFETY SYSTEM · 동아스틸(주)
        </div>
      </main>

      {showShortcutGuide && (
        <div
          onClick={() => setShowShortcutGuide(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.72)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 980,
              width: "100%",
              maxHeight: "92vh",
              overflowY: "auto",
              padding: 16,
              background: "#ffffff",
              borderRadius: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                marginBottom: 10,
                flexWrap: "wrap",
              }}
            >
              <div>
                <b style={{ fontSize: 16, color: "#0f172a" }}>
                  휴대폰 바탕화면에 아이콘 설정 방법
                </b>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  모바일에서는 이미지를 좌우로 밀거나 두 손가락으로 확대해 크게 보실 수 있습니다.
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <a
                  href="/shortcut-guide.png"
                  target="_blank"
                  rel="noreferrer"
                  className="btn secondary"
                  style={{ padding: "6px 12px", fontSize: 12.5, textDecoration: "none" }}
                >
                  원본 크게 보기
                </a>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "6px 14px", fontSize: 12.5 }}
                  onClick={() => setShowShortcutGuide(false)}
                >
                  닫기
                </button>
              </div>
            </div>

            <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
              <img
                src="/shortcut-guide.png"
                alt="갤럭시와 아이폰 홈 화면 바로가기 설정 방법"
                style={{
                  width: "100%",
                  minWidth: 640,
                  height: "auto",
                  display: "block",
                  borderRadius: 10,
                  border: "1px solid #e2e8f0",
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}