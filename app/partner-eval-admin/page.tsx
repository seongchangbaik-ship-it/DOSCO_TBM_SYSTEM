"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";
import PartnerEvalAdminTab from "@/components/PartnerEvalAdminTab";

export default function PartnerEvalAdminPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isOwnerAdmin, setIsOwnerAdmin] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    async function verifyOwner() {
      if (!configured) {
        setCheckingAuth(false);
        return;
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setIsOwnerAdmin(false);
        setCheckingAuth(false);
        return;
      }

      // 위험물 담당자(hazmat_admins) 제외, 통합 관리자(tbm_admins)만 허용
      const { data: tbmAdmin } = await supabase
        .from("tbm_admins")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      setIsOwnerAdmin(Boolean(tbmAdmin));
      setCheckingAuth(false);
    }

    verifyOwner();
  }, []);

  async function handleLogin() {
    setLoginErr("");
    const trimmed = loginId.trim();
    if (!trimmed || !loginPw) {
      setLoginErr("관리자 아이디와 비밀번호를 입력해 주세요.");
      return;
    }

    const email = trimmed.includes("@") ? trimmed : `${trimmed}@dosco.co.kr`;
    setLoggingIn(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: loginPw,
    });

    if (error || !data.user) {
      setLoggingIn(false);
      setLoginErr("로그인 실패: 아이디 또는 비밀번호를 확인해 주세요.");
      return;
    }

    const { data: tbmAdmin } = await supabase
      .from("tbm_admins")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();

    setLoggingIn(false);
    if (!tbmAdmin) {
      await supabase.auth.signOut();
      setLoginErr(
        "접근 권한이 없습니다. 개발 중에는 통합 관리자 전용 계정으로만 접속할 수 있습니다."
      );
      return;
    }

    setIsOwnerAdmin(true);
    setLoginId("");
    setLoginPw("");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setIsOwnerAdmin(false);
  }

  if (!configured) {
    return (
      <main className="shell">
        <div className="card">Supabase 연결 설정을 확인해 주세요.</div>
      </main>
    );
  }

  if (checkingAuth) {
    return (
      <main className="shell">
        <div className="card">관리자 권한 확인 중...</div>
      </main>
    );
  }

  if (!isOwnerAdmin) {
    return (
      <main className="shell" style={{ maxWidth: 440, paddingTop: 60 }}>
        <div className="card">
          <div className="brand">DOSCO SAFETY SYSTEM</div>
          <div style={{ marginBottom: 8 }}>
            <span
              style={{
                display: "inline-block",
                padding: "3px 9px",
                borderRadius: 999,
                background: "#ede9fe",
                color: "#5b21b6",
                fontSize: 11.5,
                fontWeight: 800,
              }}
            >
              개발중 · 관리자 전용
            </span>
          </div>
          <h1 style={{ marginTop: 4 }}>📁 협력업체 반기평가</h1>
          <p className="muted" style={{ fontSize: 13.5, marginBottom: 16 }}>
            현재 개발 중인 메뉴입니다. 통합 관리자 본인 계정으로 로그인한 경우에만 접속할 수 있습니다.
          </p>

          <div className="field">
            <label>관리자 아이디</label>
            <input
              className="input"
              placeholder="관리자 아이디 입력"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              autoFocus
            />
          </div>

          <div className="field">
            <label>비밀번호</label>
            <input
              className="input"
              type="password"
              placeholder="비밀번호 입력"
              value={loginPw}
              onChange={(e) => setLoginPw(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleLogin();
              }}
            />
          </div>

          <button
            type="button"
            className="btn"
            style={{
              width: "100%",
              marginTop: 6,
              background: "#6d28d9",
              borderColor: "#6d28d9",
              fontWeight: 800,
            }}
            disabled={loggingIn}
            onClick={handleLogin}
          >
            {loggingIn ? "확인 중..." : "로그인"}
          </button>

          <Link
            href="/"
            className="btn secondary"
            style={{
              display: "block",
              width: "100%",
              marginTop: 10,
              textAlign: "center",
              textDecoration: "none",
            }}
          >
            메인 화면으로 돌아가기
          </Link>

          {loginErr && (
            <p style={{ color: "#dc2626", fontSize: 13, marginTop: 10 }}>
              {loginErr}
            </p>
          )}
        </div>
      </main>
    );
  }

  return (
    <div style={{ background: "#f1f5f9", minHeight: "100vh", paddingBottom: 48 }}>
      <header
        style={{
          background: "#0f172a",
          color: "#f8fafc",
          padding: "12px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <b style={{ fontSize: 16 }}>📁 협력업체 반기평가</b>
          <span
            style={{
              padding: "2px 8px",
              borderRadius: 999,
              background: "#5b21b6",
              color: "#ede9fe",
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            개발중 · 관리자 전용
          </span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Link
            href="/"
            className="btn secondary"
            style={{
              background: "#1e293b",
              color: "#e2e8f0",
              borderColor: "#334155",
              textDecoration: "none",
              fontSize: 12.5,
            }}
          >
            전체 홈
          </Link>
          <button
            type="button"
            className="btn secondary"
            style={{
              background: "#1e293b",
              color: "#fca5a5",
              borderColor: "#334155",
              fontSize: 12.5,
            }}
            onClick={handleLogout}
          >
            로그아웃
          </button>
        </div>
      </header>

      <main className="shell" style={{ maxWidth: 1240, paddingTop: 18 }}>
        <PartnerEvalAdminTab />
      </main>
    </div>
  );
}