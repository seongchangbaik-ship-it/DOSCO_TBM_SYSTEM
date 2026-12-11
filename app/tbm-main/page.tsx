"use client";
import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, Wrench, ClipboardCheck, ClipboardList, QrCode } from "lucide-react";

export default function TBMMainPage() {
  const [guideModal, setGuideModal] = useState<{
    title: string;
    imageSrc: string;
  } | null>(null);

  return (
    <>
      <style>{`
        .tbm-main-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 18px;
          align-items: stretch;
        }
        .tbm-main-card {
          display: flex;
          flex-direction: column;
        }
        .tbm-main-card .btn {
          margin-top: 0;
          text-align: center;
          text-decoration: none;
          justify-content: center;
        }
        .tbm-card-actions {
          margin-top: auto;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .tbm-card-spacer {
          visibility: hidden;
          pointer-events: none;
        }
        @media (max-width: 768px) {
          .tbm-main-grid {
            grid-template-columns: 1fr;
            gap: 14px;
          }
          .tbm-main-card {
            padding: 20px;
          }
          .tbm-main-card .btn {
            width: 100%;
          }
          .tbm-card-spacer {
            display: none;
          }
        }
      `}</style>

      <header className="topbar no-print">
        <div className="brand">
          DOSCO TBM SYSTEM
          <small>동아스틸 현장 위험예지(TBM) 통합 관리</small>
        </div>
        <nav className="nav">
          <Link href="/">전체 홈</Link>
          <Link href="/leader">조장 TBM 등록</Link>
          <Link href="/tbm">작업자 체크·서명</Link>
          <Link href="/tbm/spot">수시 TBM</Link>
          <Link href="/tbm/status">실시 현황</Link>
          <Link href="/admin">관리자</Link>
        </nav>
      </header>

      <main className="shell">
        <div className="pagehead">
          <div>
            <h1>TBM 통합 관리 시스템</h1>
            <div className="muted">
              조장이 작업 전 위험예지(TBM)를 등록·공유하면 작업자가 링크로 접속해 공정 안전수칙 체크 및 서명을 완료합니다.
            </div>
          </div>
        </div>

        <div className="tbm-main-grid section">
          <div className="card tbm-main-card">
            <CalendarCheck />
            <h3>라인별 정기 TBM</h3>
            <p className="muted">조장 TBM 실시 등록 · 카톡/QR 서명 링크 공유 및 라인별 실시 현황</p>
            <div className="tbm-card-actions">
              <Link className="btn" href="/leader">
                조장 TBM 등록 및 공유
              </Link>
              <Link
                className="btn secondary"
                href="/tbm"
                style={{
                  background: "#eff6ff",
                  color: "#1e40af",
                  borderColor: "#bfdbfe",
                  fontWeight: 700,
                }}
              >
                작업자 안전수칙 체크·서명
              </Link>
            </div>
          </div>

          <div
            className="card tbm-main-card"
            style={{ borderColor: "#99f6e4", background: "#f0fdfa" }}
          >
            <Wrench color="#0f766e" />
            <h3 style={{ color: "#0f766e" }}>수시 작업 TBM 작성</h3>
            <p className="muted">R/C(롤 교체)·설비 정비·돌발작업 전 현장 TBM 일지 및 서명</p>
            <div className="tbm-card-actions">
              <Link
                className="btn"
                href="/tbm/spot"
                style={{
                  background: "#0f766e",
                  borderColor: "#0f766e",
                }}
              >
                수시 TBM 작성
              </Link>
              <button
                type="button"
                className="btn secondary"
                style={{
                  background: "#ffffff",
                  color: "#0f766e",
                  borderColor: "#99f6e4",
                  fontWeight: 700,
                }}
                onClick={() =>
                  setGuideModal({
                    title: "수시 작업 TBM 작성 가이드",
                    imageSrc: "/spot-tbm-guide.png",
                  })
                }
              >
                작성 가이드
              </button>
            </div>
          </div>

          <div className="card tbm-main-card">
            <ClipboardCheck />
            <h3>TBM 실시 현황</h3>
            <p className="muted">조별 정기·수시 TBM 실시 현황판 조회 및 A4 위험예지일지 출력</p>
            <div className="tbm-card-actions">
              <Link className="btn secondary" href="/tbm/status">
                실시 현황 보기
              </Link>
              <Link className="btn secondary" href="/tbm/regular">
                조별 바로가기 현황판
              </Link>
            </div>
          </div>

          <div className="card tbm-main-card">
            <ClipboardList />
            <h3>공정 수칙 및 실적 관리</h3>
            <p className="muted">공정별 중점 안전수칙 관리, 라인별 QR 엑셀 및 TBM 실적 다운로드</p>
            <div className="tbm-card-actions">
              <Link className="btn secondary" href="/admin">
                관리자 대시보드
              </Link>
              <button
                type="button"
                className="btn secondary tbm-card-spacer"
                aria-hidden="true"
                tabIndex={-1}
              >
                여백
              </button>
            </div>
          </div>
        </div>

        <div className="section card">
          <h2>
            <QrCode size={18} style={{ verticalAlign: "middle", marginRight: 8 }} />
            조장 등록 → 작업자 링크·QR 서명 운영 안내
          </h2>
          <p className="muted" style={{ marginBottom: 0 }}>
            조장이 <b>[조장 TBM 등록 및 공유]</b>에서 금일 위험요인과 현장 사진을 제출하면 <b>QR코드와 카카오톡 공유 링크</b>가 즉시 생성됩니다. 작업자는 공유된 링크 또는 라인 게시판 QR로 접속해 <b>공정 안전수칙 체크 및 서명</b>만 진행하면 TBM 일지가 자동 완성됩니다.
          </p>
        </div>

        <div className="footer">DOSCO TBM SYSTEM · 동아스틸(주)</div>
      </main>

      {guideModal && (
        <div
          onClick={() => setGuideModal(null)}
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
                <b style={{ fontSize: 16, color: "#0f172a" }}>{guideModal.title}</b>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  모바일에서는 이미지를 좌우로 밀거나 두 손가락으로 확대해 크게 보실 수 있습니다.
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <a
                  href={guideModal.imageSrc}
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
                  onClick={() => setGuideModal(null)}
                >
                  닫기
                </button>
              </div>
            </div>

            <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
              <img
                src={guideModal.imageSrc}
                alt={guideModal.title}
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