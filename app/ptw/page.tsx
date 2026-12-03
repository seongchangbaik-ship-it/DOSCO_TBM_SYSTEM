"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { FileEdit, ClipboardCheck, ShieldCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase, configured } from "@/lib/supabase";

const PTW_GUIDE_SLIDES = [
  { label: "1페이지", src: "/ptw-guide-1.png" },
  { label: "2페이지", src: "/ptw-guide-2.png" },
  { label: "3페이지", src: "/ptw-guide-3.png" },
  { label: "4페이지", src: "/ptw-guide-4.png" },
];

export default function PtwHubPage() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [showPtwGuide, setShowPtwGuide] = useState(false);
  const [guideIndex, setGuideIndex] = useState(0);

  useEffect(() => {
    if (!configured) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      setLoggedIn(!!session);
    });
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    setLoggedIn(false);
    alert("로그아웃 되었습니다.");
  }

return (
    <div>
      <style>{`
        .ptw-card-actions {
          margin-top: auto;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .ptw-card-spacer {
          visibility: hidden;
          pointer-events: none;
        }
        @media (max-width: 768px) {
          .ptw-card-spacer {
            display: none;
          }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">
          DOSCO PTW SYSTEM
          <small>동아스틸 안전작업허가서 통합 관리</small>
        </div>
        <nav className="nav">
          <Link href="/">전체 홈</Link>
          <Link href="/ptw/status">승인 현황</Link>
          <Link href="/ptw/admin">허가서 관리자</Link>
          {loggedIn && (
            <button className="btn secondary" onClick={handleLogout}>
              로그아웃
            </button>
          )}
        </nav>
      </header>

      <main className="shell" style={{ maxWidth: 1040, paddingTop: 36 }}>
        <div className="pagehead">
          <div>
            <h1>안전작업허가서 관리 시스템</h1>
            <div className="muted">
              비정기 위험작업(정비·R/C·외주공사 등) 사전 허가 신청 및 승인 현황 확인·양식 출력을 관리합니다.
            </div>
          </div>
          <span className="pill ok">운영 중</span>
        </div>

<div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
          <div className="card" style={{ padding: 28, display: "flex", flexDirection: "column" }}>
            <FileEdit size={32} />
            <h2 style={{ marginTop: 14, marginBottom: 8 }}>작업허가서 작성 및 요청</h2>
            <p className="muted" style={{ marginBottom: 24 }}>
              협력사 및 외부업체 작업 신청, 교육일지 첨부 및 작업자 전원 전자서명
            </p>
            <div className="ptw-card-actions">
              <Link
                className="btn"
                href="/ptw/apply"
                style={{ display: "block", textAlign: "center", textDecoration: "none", padding: "14px 16px", fontSize: 16 }}
              >
                허가서 작성하기
              </Link>
              <button
                type="button"
                className="btn secondary"
                style={{
                  width: "100%",
                  padding: "11px 16px",
                  fontSize: 15,
                  background: "#eff6ff",
                  color: "#1e40af",
                  borderColor: "#bfdbfe",
                  fontWeight: 700,
                }}
                onClick={() => {
                  setGuideIndex(0);
                  setShowPtwGuide(true);
                }}
              >
                작성 가이드 (4장)
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: 28, display: "flex", flexDirection: "column" }}>
            <ClipboardCheck size={32} />
            <h2 style={{ marginTop: 14, marginBottom: 8 }}>작업허가서 승인 현황</h2>
            <p className="muted" style={{ marginBottom: 24 }}>
              제출한 허가서의 승인 상태(승인대기·허가완료) 확인 및 현장 비치용 양식 출력
            </p>
            <div className="ptw-card-actions">
              <Link
                className="btn secondary"
                href="/ptw/status"
                style={{ display: "block", textAlign: "center", textDecoration: "none", padding: "14px 16px", fontSize: 16 }}
              >
                승인 현황 및 출력
              </Link>
              <button
                type="button"
                className="btn secondary ptw-card-spacer"
                style={{ width: "100%", padding: "11px 16px", fontSize: 15 }}
                aria-hidden="true"
                tabIndex={-1}
              >
                작성 가이드 (4장)
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: 28, display: "flex", flexDirection: "column" }}>
            <ShieldCheck size={32} />
            <h2 style={{ marginTop: 14, marginBottom: 8 }}>관리자 메뉴 (승인·출력)</h2>
            <p className="muted" style={{ marginBottom: 24 }}>
              제출된 허가서 검토 및 승인 처리, 회사 양식 엑셀 다운로드 및 A4/PDF 출력
            </p>
            <div className="ptw-card-actions">
              <Link
                className="btn secondary"
                href="/ptw/admin"
                style={{ display: "block", textAlign: "center", textDecoration: "none", padding: "14px 16px", fontSize: 16 }}
              >
                허가서 관리자 대시보드
              </Link>
              <button
                type="button"
                className="btn secondary ptw-card-spacer"
                style={{ width: "100%", padding: "11px 16px", fontSize: 15 }}
                aria-hidden="true"
                tabIndex={-1}
              >
                작성 가이드 (4장)
              </button>
            </div>
          </div>
        </div>

<div className="footer" style={{ marginTop: 48 }}>
          DOSCO PTW SYSTEM · 동아스틸(주)
        </div>
      </main>

      {showPtwGuide && (
        <div
          onClick={() => setShowPtwGuide(false)}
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
                  안전작업허가서 작성 가이드 ({guideIndex + 1} / {PTW_GUIDE_SLIDES.length})
                </b>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  아래 [다음] 버튼 또는 페이지 번호를 눌러 총 4장의 안내를 순서대로 확인하세요.
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <a
                  href={PTW_GUIDE_SLIDES[guideIndex].src}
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
                  onClick={() => setShowPtwGuide(false)}
                >
                  닫기
                </button>
              </div>
            </div>

            <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
              <img
                src={PTW_GUIDE_SLIDES[guideIndex].src}
                alt={`안전작업허가서 작성 가이드 ${PTW_GUIDE_SLIDES[guideIndex].label}`}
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

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                marginTop: 12,
                paddingTop: 10,
                borderTop: "1px solid #e2e8f0",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="btn secondary"
                disabled={guideIndex === 0}
                onClick={() => setGuideIndex((prev) => Math.max(0, prev - 1))}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "8px 14px",
                  fontSize: 13.5,
                  fontWeight: 700,
                  opacity: guideIndex === 0 ? 0.45 : 1,
                }}
              >
                <ChevronLeft size={16} />
                이전
              </button>

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {PTW_GUIDE_SLIDES.map((slide, idx) => {
                  const active = idx === guideIndex;
                  return (
                    <button
                      key={slide.src}
                      type="button"
                      onClick={() => setGuideIndex(idx)}
                      style={{
                        minWidth: 34,
                        height: 34,
                        padding: "0 10px",
                        borderRadius: 8,
                        border: active ? "1.5px solid #1e40af" : "1px solid #cbd5e1",
                        background: active ? "#1e40af" : "#f8fafc",
                        color: active ? "#ffffff" : "#334155",
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="btn"
                disabled={guideIndex === PTW_GUIDE_SLIDES.length - 1}
                onClick={() =>
                  setGuideIndex((prev) => Math.min(PTW_GUIDE_SLIDES.length - 1, prev + 1))
                }
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "8px 14px",
                  fontSize: 13.5,
                  fontWeight: 700,
                  opacity: guideIndex === PTW_GUIDE_SLIDES.length - 1 ? 0.45 : 1,
                }}
              >
                다음
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}