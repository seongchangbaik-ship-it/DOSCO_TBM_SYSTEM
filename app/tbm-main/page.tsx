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
          <small>동아스틸 안전보건교육 관리</small>
        </div>
        <nav className="nav">
          <Link href="/">전체 홈</Link>
          <Link href="/tbm/regular">정기 TBM</Link>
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
              정기 TBM(교육자료·조장/근로자 등록), 수시 작업 TBM(R/C·정비·돌발작업) 작성 및 조별 실시 현황을 한 곳에서 관리합니다.
            </div>
          </div>
        </div>

<div className="tbm-main-grid section">
          <div className="card tbm-main-card">
            <CalendarCheck />
            <h3>정기 TBM</h3>
            <p className="muted">누적 교육자료 열람 현황판 및 우측 실시등록(조장등록·근로자등록)</p>
            <div className="tbm-card-actions">
              <Link className="btn" href="/tbm/regular">
                정기 TBM 입장
              </Link>
              <button
                type="button"
                className="btn secondary"
                style={{
                  background: "#eff6ff",
                  color: "#1e40af",
                  borderColor: "#bfdbfe",
                  fontWeight: 700,
                }}
                onClick={() =>
                  setGuideModal({
                    title: "정기 TBM 작성 가이드",
                    imageSrc: "/regular-tbm-guide.png",
                  })
                }
              >
                작성 가이드
              </button>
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
            <p className="muted">정기·수시 TBM 통합 현황 조회 및 A4 일지 출력</p>
            <div className="tbm-card-actions">
              <Link className="btn secondary" href="/tbm/status">
                실시 현황 보기
              </Link>
              <button
                type="button"
                className="btn secondary tbm-card-spacer"
                aria-hidden="true"
                tabIndex={-1}
              >
                작성 가이드
              </button>
            </div>
          </div>

          <div className="card tbm-main-card">
            <ClipboardList />
            <h3>교육자료 및 실적 관리</h3>
            <p className="muted">주간 교육자료 게시, 라인별 QR 액자 및 교육실적 출력</p>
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
                작성 가이드
              </button>
            </div>
          </div>
        </div>

        <div className="section card">
          <h2>
            <QrCode size={18} style={{ verticalAlign: "middle", marginRight: 8 }} />
            현장 라인별 QR코드 운영 안내
          </h2>
          <p className="muted" style={{ marginBottom: 0 }}>
            관리자 대시보드의 <b>[라인별 맞춤 QR 액자 다운로드]</b>로 출력한 QR코드를 각 라인 게시판에 부착하면 근로자가 스캔 즉시 소속 회사·조가 자동 선택된 화면에서 간편하게 서명할 수 있습니다.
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