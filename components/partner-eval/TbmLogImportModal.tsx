"use client";

import React, { useEffect, useState } from "react";
import { supabase, configured } from "@/lib/supabase";
import {
  EVAL_PARTNERS,
  TbmRefItem61,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

interface TbmLogImportModalProps {
  partner: string;
  periodStart?: string;
  periodEnd?: string;
  existingRefs: TbmRefItem61[];
  onImport: (items: TbmRefItem61[]) => void;
  onClose: () => void;
}

type RelName =
  | { name?: string | null }
  | { name?: string | null }[]
  | null
  | undefined;

interface WeekLite {
  week_label?: string | null;
  topic?: string | null;
  starts_at?: string | null;
}

interface SubRowLite {
  id: string;
  week_id: string;
  company_id: string;
  team_id: string;
  leader_name?: string | null;
  daily_hazard?: string | null;
  submitted_at?: string | null;
  companies?: RelName;
  teams?: RelName;
  tbm_weeks?: WeekLite | WeekLite[] | null;
}

interface AckRowLite {
  id: string;
  week_id: string;
  company_id: string;
  team_id: string;
  worker_name?: string | null;
  acknowledged_at?: string | null;
  companies?: RelName;
  teams?: RelName;
  tbm_weeks?: WeekLite | WeekLite[] | null;
}

interface SpotRowLite {
  id: string;
  company_id: string;
  work_date?: string | null;
  work_category?: string | null;
  work_title?: string | null;
  leader_name?: string | null;
  created_at?: string | null;
  companies?: RelName;
  teams?: RelName;
  tbm_spot_signatures?: { id?: string; worker_name?: string }[] | null;
}

interface TbmCandidate {
  dedupeKey: string;
  kind: "regular" | "spot";
  weekId?: string;
  companyId?: string;
  teamId?: string;
  weekLabel?: string;
  spotId?: string;
  date: string;
  sortTime: string;
  companyName: string;
  teamName: string;
  title: string;
  subText: string;
  leaderName: string;
  hasLeader: boolean;
  workerCount: number;
}

function getRelName(rel: RelName): string {
  if (!rel) return "";
  if (Array.isArray(rel)) return (rel[0]?.name || "").trim();
  return (rel.name || "").trim();
}

function getWeekObj(
  rel: WeekLite | WeekLite[] | null | undefined
): WeekLite | null {
  if (!rel) return null;
  if (Array.isArray(rel)) return rel[0] || null;
  return rel;
}

function formatShiftTeamName(name?: string): string {
  if (!name) return "-";
  if (name.endsWith("(야간)")) return name.replace("(야간)", " (야간조)");
  return `${name} (주간조)`;
}

function formatDateYmdLocal(iso?: string | null): string {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function makeRefDedupeKey(ref: {
  kind: "regular" | "spot";
  weekId?: string;
  companyId?: string;
  teamId?: string;
  spotId?: string;
}): string {
  if (ref.kind === "spot") return `spot__${ref.spotId || ""}`;
  return `regular__${ref.weekId || ""}__${ref.companyId || ""}__${
    ref.teamId || ""
  }`;
}

export default function TbmLogImportModal({
  partner,
  periodStart = "",
  periodEnd = "",
  existingRefs,
  onImport,
  onClose,
}: TbmLogImportModalProps) {
  const lockedPartner = (partner || "").trim();
  const [selectedPartner, setSelectedPartner] = useState<string>(lockedPartner);
  const activePartner = lockedPartner || selectedPartner;

  const hasPeriod = Boolean(periodStart && periodEnd);
  const [onlyPeriod, setOnlyPeriod] = useState<boolean>(hasPeriod);
  const [kindFilter, setKindFilter] = useState<"" | "regular" | "spot">("");
  const [searchText, setSearchText] = useState<string>("");

  const [candidates, setCandidates] = useState<TbmCandidate[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;

    async function fetchTbmLogs() {
      if (!configured) {
        setErrorMsg("Supabase 연결 설정을 확인해 주세요.");
        return;
      }
      if (!activePartner) {
        setCandidates([]);
        return;
      }

      setLoading(true);
      setErrorMsg("");
      setSelectedKeys({});

      const { data: compRows, error: compErr } = await supabase
        .from("companies")
        .select("id, name")
        .ilike("name", `%${activePartner}%`);

      if (cancelled) return;
      if (compErr) {
        setLoading(false);
        setErrorMsg(`업체 정보 조회 실패: ${compErr.message}`);
        return;
      }

      const compIds = ((compRows || []) as { id: string; name: string }[]).map(
        (c) => c.id
      );
      if (compIds.length === 0) {
        setLoading(false);
        setCandidates([]);
        return;
      }

      const [subsRes, acksRes, spotsRes] = await Promise.all([
        supabase
          .from("tbm_team_submissions")
          .select(
            "id, week_id, company_id, team_id, leader_name, daily_hazard, submitted_at, companies(name), teams(name), tbm_weeks(week_label, topic, starts_at)"
          )
          .in("company_id", compIds)
          .order("submitted_at", { ascending: false })
          .limit(200),
        supabase
          .from("tbm_acknowledgements")
          .select(
            "id, week_id, company_id, team_id, worker_name, acknowledged_at, companies(name), teams(name), tbm_weeks(week_label, topic, starts_at)"
          )
          .in("company_id", compIds)
          .order("acknowledged_at", { ascending: false })
          .limit(800),
        supabase
          .from("tbm_spot_logs")
          .select(
            "id, company_id, work_date, work_category, work_title, leader_name, created_at, companies(name), teams(name), tbm_spot_signatures(id, worker_name)"
          )
          .in("company_id", compIds)
          .order("work_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(200),
      ]);

      if (cancelled) return;
      setLoading(false);

      if (subsRes.error || acksRes.error || spotsRes.error) {
        const msg =
          subsRes.error?.message ||
          acksRes.error?.message ||
          spotsRes.error?.message ||
          "알 수 없는 오류";
        setErrorMsg(`TBM 실시 내역 조회 실패: ${msg}`);
        return;
      }

      const regularMap: Record<string, TbmCandidate> = {};

      const subs = (subsRes.data || []) as SubRowLite[];
      for (let i = 0; i < subs.length; i++) {
        const s = subs[i];
        const week = getWeekObj(s.tbm_weeks);
        if (week?.starts_at && week.starts_at < "2026-12-07") continue;

        const key = makeRefDedupeKey({
          kind: "regular",
          weekId: s.week_id,
          companyId: s.company_id,
          teamId: s.team_id,
        });
        const compName = getRelName(s.companies) || activePartner;
        const teamDisp = formatShiftTeamName(getRelName(s.teams));
        const iso = s.submitted_at || week?.starts_at || "";

        regularMap[key] = {
          dedupeKey: key,
          kind: "regular",
          weekId: s.week_id,
          companyId: s.company_id,
          teamId: s.team_id,
          weekLabel: week?.week_label || "-",
          date: formatDateYmdLocal(iso),
          sortTime: iso,
          companyName: compName,
          teamName: teamDisp,
          title:
            (week?.topic && week.topic !== "-" ? week.topic : "") ||
            (s.daily_hazard || "").split(/\r?\n/)[0] ||
            week?.week_label ||
            "정기 TBM",
          subText: week?.week_label || "",
          leaderName: (s.leader_name || "").trim(),
          hasLeader: true,
          workerCount: 0,
        };
      }

      const acks = (acksRes.data || []) as AckRowLite[];
      for (let i = 0; i < acks.length; i++) {
        const a = acks[i];
        const week = getWeekObj(a.tbm_weeks);
        if (week?.starts_at && week.starts_at < "2026-12-07") continue;

        const key = makeRefDedupeKey({
          kind: "regular",
          weekId: a.week_id,
          companyId: a.company_id,
          teamId: a.team_id,
        });
        const existing = regularMap[key];
        if (existing) {
          existing.workerCount += 1;
          if (a.acknowledged_at && a.acknowledged_at > existing.sortTime) {
            existing.sortTime = a.acknowledged_at;
          }
          if (!existing.date && a.acknowledged_at) {
            existing.date = formatDateYmdLocal(a.acknowledged_at);
          }
        } else {
          const iso = a.acknowledged_at || week?.starts_at || "";
          regularMap[key] = {
            dedupeKey: key,
            kind: "regular",
            weekId: a.week_id,
            companyId: a.company_id,
            teamId: a.team_id,
            weekLabel: week?.week_label || "-",
            date: formatDateYmdLocal(iso),
            sortTime: iso,
            companyName: getRelName(a.companies) || activePartner,
            teamName: formatShiftTeamName(getRelName(a.teams)),
            title:
              (week?.topic && week.topic !== "-" ? week.topic : "") ||
              week?.week_label ||
              "정기 TBM",
            subText: week?.week_label || "",
            leaderName: "",
            hasLeader: false,
            workerCount: 1,
          };
        }
      }

      const merged: TbmCandidate[] = [];
      const regKeys = Object.keys(regularMap);
      for (let i = 0; i < regKeys.length; i++) {
        merged.push(regularMap[regKeys[i]]);
      }

      const spots = (spotsRes.data || []) as SpotRowLite[];
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        const sigs = Array.isArray(sp.tbm_spot_signatures)
          ? sp.tbm_spot_signatures
          : [];
        const dateVal =
          (sp.work_date || "").trim() || formatDateYmdLocal(sp.created_at);
        merged.push({
          dedupeKey: makeRefDedupeKey({ kind: "spot", spotId: sp.id }),
          kind: "spot",
          spotId: sp.id,
          companyId: sp.company_id,
          date: dateVal,
          sortTime: sp.created_at || dateVal,
          companyName: getRelName(sp.companies) || activePartner,
          teamName: getRelName(sp.teams) || "-",
          title: (sp.work_title || "").trim() || "수시 작업 TBM",
          subText: (sp.work_category || "").trim() || "수시 작업",
          leaderName: (sp.leader_name || "").trim(),
          hasLeader: Boolean((sp.leader_name || "").trim()),
          workerCount: sigs.length,
        });
      }

      merged.sort((a, b) => (b.sortTime || "").localeCompare(a.sortTime || ""));
      setCandidates(merged);
    }

    fetchTbmLogs();
    return () => {
      cancelled = true;
    };
  }, [activePartner]);

  const existingKeyMap: Record<string, boolean> = {};
  for (let i = 0; i < existingRefs.length; i++) {
    existingKeyMap[makeRefDedupeKey(existingRefs[i])] = true;
  }

  function matchesKindAndSearch(item: TbmCandidate): boolean {
    if (kindFilter && item.kind !== kindFilter) return false;
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return (
      (item.title || "").toLowerCase().indexOf(q) !== -1 ||
      (item.subText || "").toLowerCase().indexOf(q) !== -1 ||
      (item.teamName || "").toLowerCase().indexOf(q) !== -1 ||
      (item.leaderName || "").toLowerCase().indexOf(q) !== -1 ||
      (item.date || "").toLowerCase().indexOf(q) !== -1 ||
      (item.weekLabel || "").toLowerCase().indexOf(q) !== -1
    );
  }

  const filteredList = candidates.filter((item) => {
    if (hasPeriod && onlyPeriod) {
      if ((item.date || "") < periodStart || (item.date || "") > periodEnd) {
        return false;
      }
    }
    return matchesKindAndSearch(item);
  });

  const outsidePeriodCount =
    hasPeriod && onlyPeriod
      ? candidates.filter(
          (item) =>
            matchesKindAndSearch(item) &&
            ((item.date || "") < periodStart || (item.date || "") > periodEnd)
        ).length
      : 0;

  const selectableList = filteredList.filter(
    (item) => !existingKeyMap[item.dedupeKey]
  );
  const selectedItems = candidates.filter(
    (item) =>
      Boolean(selectedKeys[item.dedupeKey]) && !existingKeyMap[item.dedupeKey]
  );
  const allChecked =
    selectableList.length > 0 &&
    selectableList.every((item) => Boolean(selectedKeys[item.dedupeKey]));

  function toggleOne(key: string) {
    setSelectedKeys((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function toggleAll() {
    const next = { ...selectedKeys };
    if (allChecked) {
      for (let i = 0; i < selectableList.length; i++) {
        delete next[selectableList[i].dedupeKey];
      }
    } else {
      for (let i = 0; i < selectableList.length; i++) {
        next[selectableList[i].dedupeKey] = true;
      }
    }
    setSelectedKeys(next);
  }

  function handleConfirmImport() {
    if (selectedItems.length === 0) return;
    const sorted = [...selectedItems].sort((a, b) =>
      (a.date || "").localeCompare(b.date || "")
    );
    const converted: TbmRefItem61[] = sorted.map((it) => ({
      id: createEvalRowId("tbmref"),
      kind: it.kind,
      weekId: it.weekId,
      companyId: it.companyId,
      teamId: it.teamId,
      weekLabel: it.weekLabel,
      spotId: it.spotId,
      date: it.date,
      companyName: it.companyName,
      teamName: it.teamName,
      title: it.title,
      leaderName: it.leaderName,
      workerCount: it.workerCount,
    }));
    onImport(converted);
    onClose();
  }

  return (
    <div
      className="no-print"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1450,
        background: "rgba(15, 23, 42, 0.62)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 14,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 940,
          maxHeight: "88vh",
          background: "#ffffff",
          borderRadius: 14,
          boxShadow: "0 20px 44px rgba(15, 23, 42, 0.28)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* 헤더 */}
        <div
          style={{
            padding: "14px 18px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            background: "#f8fafc",
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <b style={{ fontSize: 16, color: "#0f172a" }}>
                📥 TBM 실시 현황 불러오기 (정기 · 수시 통합)
              </b>
              {lockedPartner && (
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 800,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: "#ccfbf1",
                    color: "#0f766e",
                  }}
                >
                  🏢 {lockedPartner} 전용
                </span>
              )}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              불러온 TBM 일지는 미리보기·인쇄 시{" "}
              <b>1건당 A4 1페이지</b>로 원본(사진·서명 포함) 그대로 출력됩니다.
            </div>
          </div>
          <button
            type="button"
            className="btn secondary"
            onClick={onClose}
            style={{ padding: "5px 11px", fontSize: 12.5, fontWeight: 700 }}
          >
            닫기 (ESC)
          </button>
        </div>

        {/* 필터 바 */}
        <div
          style={{
            padding: "10px 18px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
            background: "#ffffff",
          }}
        >
          {!lockedPartner && (
            <select
              className="input"
              value={selectedPartner}
              onChange={(e) => setSelectedPartner(e.target.value)}
              style={{
                width: 140,
                padding: "5px 8px",
                fontSize: 12.5,
                fontWeight: 700,
              }}
            >
              <option value="">업체 선택</option>
              {EVAL_PARTNERS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}

          {hasPeriod && (
            <div style={{ display: "inline-flex", gap: 4 }}>
              <button
                type="button"
                onClick={() => setOnlyPeriod(true)}
                style={{
                  padding: "5px 10px",
                  borderRadius: 7,
                  border: onlyPeriod
                    ? "1.5px solid #0284c7"
                    : "1px solid #cbd5e1",
                  background: onlyPeriod ? "#e0f2fe" : "#f8fafc",
                  color: onlyPeriod ? "#0369a1" : "#475569",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                평가 기간 ({periodStart} ~ {periodEnd})
              </button>
              <button
                type="button"
                onClick={() => setOnlyPeriod(false)}
                style={{
                  padding: "5px 10px",
                  borderRadius: 7,
                  border: !onlyPeriod
                    ? "1.5px solid #0284c7"
                    : "1px solid #cbd5e1",
                  background: !onlyPeriod ? "#e0f2fe" : "#f8fafc",
                  color: !onlyPeriod ? "#0369a1" : "#475569",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                전체 기간
              </button>
            </div>
          )}

          <select
            className="input"
            value={kindFilter}
            onChange={(e) =>
              setKindFilter(e.target.value as "" | "regular" | "spot")
            }
            style={{ width: 155, padding: "5px 8px", fontSize: 12.5 }}
          >
            <option value="">전체 (정기 + 수시)</option>
            <option value="regular">라인별 정기 TBM</option>
            <option value="spot">수시 작업 TBM</option>
          </select>

          <input
            className="input"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="주차·조/라인·작업명·조장·일자 검색"
            style={{
              flex: "1 1 180px",
              minWidth: 160,
              padding: "5px 9px",
              fontSize: 12.5,
            }}
          />
        </div>

        {/* 목록 */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "12px 18px",
            background: "#ffffff",
          }}
        >
          {errorMsg && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                background: "#fef2f2",
                border: "1px solid #fca5a5",
                color: "#dc2626",
                fontSize: 13,
                fontWeight: 700,
                marginBottom: 10,
              }}
            >
              ⚠️ {errorMsg}
            </div>
          )}

          {!activePartner ? (
            <div
              style={{
                padding: "36px 16px",
                textAlign: "center",
                color: "#64748b",
                fontSize: 13.5,
                border: "1px dashed #cbd5e1",
                borderRadius: 10,
              }}
            >
              조회할 협력업체를 먼저 선택해 주세요.
            </div>
          ) : loading ? (
            <div
              style={{
                padding: "36px 16px",
                textAlign: "center",
                color: "#475569",
                fontSize: 13.5,
              }}
            >
              TBM 실시 내역을 불러오는 중...
            </div>
          ) : filteredList.length === 0 ? (
            <div
              style={{
                padding: "36px 16px",
                textAlign: "center",
                color: "#64748b",
                fontSize: 13,
                border: "1px dashed #cbd5e1",
                borderRadius: 10,
              }}
            >
              조건에 맞는 TBM 실시 내역이 없습니다.
              {outsidePeriodCount > 0 && (
                <div style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setOnlyPeriod(false)}
                    style={{
                      padding: "5px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#0369a1",
                      borderColor: "#bae6fd",
                      background: "#f0f9ff",
                    }}
                  >
                    기간 외 저장 내역 {outsidePeriodCount}건 보기 (전체 기간)
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 8,
                  fontSize: 12.5,
                }}
              >
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontWeight: 800,
                    color: "#0f172a",
                    cursor: selectableList.length > 0 ? "pointer" : "default",
                  }}
                >
                  <input
                    type="checkbox"
                    disabled={selectableList.length === 0}
                    checked={allChecked}
                    onChange={toggleAll}
                  />
                  미등록 내역 전체 선택 ({selectableList.length}건)
                </label>

                <span className="muted">
                  조회 {filteredList.length}건
                  {outsidePeriodCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setOnlyPeriod(false)}
                      style={{
                        marginLeft: 8,
                        background: "none",
                        border: "none",
                        color: "#0369a1",
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: "pointer",
                        textDecoration: "underline",
                        padding: 0,
                      }}
                    >
                      기간 외 {outsidePeriodCount}건 더 보기
                    </button>
                  )}
                </span>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 12.2,
                    minWidth: 720,
                  }}
                >
                  <thead>
                    <tr style={{ background: "#f1f5f9" }}>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 48,
                        }}
                      >
                        선택
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 96,
                        }}
                      >
                        일자
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 82,
                        }}
                      >
                        구분
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 118,
                        }}
                      >
                        소속 조 / 라인
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 8px",
                          textAlign: "left",
                        }}
                      >
                        주차 · 주제 / 작업명
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 92,
                        }}
                      >
                        조장/책임자
                      </th>
                      <th
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: "7px 6px",
                          width: 78,
                        }}
                      >
                        서명 인원
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredList.map((item) => {
                      const imported = Boolean(existingKeyMap[item.dedupeKey]);
                      const checked =
                        Boolean(selectedKeys[item.dedupeKey]) && !imported;
                      return (
                        <tr
                          key={item.dedupeKey}
                          onClick={() => {
                            if (!imported) toggleOne(item.dedupeKey);
                          }}
                          style={{
                            background: imported
                              ? "#f8fafc"
                              : checked
                              ? "#eff6ff"
                              : "#ffffff",
                            opacity: imported ? 0.6 : 1,
                            cursor: imported ? "default" : "pointer",
                          }}
                        >
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {imported ? (
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  color: "#15803d",
                                  background: "#dcfce7",
                                  padding: "2px 5px",
                                  borderRadius: 5,
                                  whiteSpace: "nowrap",
                                }}
                              >
                                추가됨
                              </span>
                            ) : (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleOne(item.dedupeKey)}
                              />
                            )}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                              whiteSpace: "nowrap",
                              fontWeight: 700,
                            }}
                          >
                            {item.date || "-"}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                            }}
                          >
                            <span
                              style={{
                                display: "inline-block",
                                fontSize: 11,
                                fontWeight: 800,
                                padding: "2px 7px",
                                borderRadius: 999,
                                background:
                                  item.kind === "regular"
                                    ? "#dbeafe"
                                    : "#ccfbf1",
                                color:
                                  item.kind === "regular"
                                    ? "#1d4ed8"
                                    : "#0f766e",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {item.kind === "regular" ? "정기" : "수시"}
                            </span>
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                              fontWeight: 700,
                            }}
                          >
                            {item.teamName}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 8px",
                            }}
                          >
                            <div style={{ fontWeight: 700, color: "#0f172a" }}>
                              {item.title}
                            </div>
                            {item.subText && item.subText !== item.title && (
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "#64748b",
                                  marginTop: 2,
                                }}
                              >
                                {item.subText}
                              </div>
                            )}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                            }}
                          >
                            {item.leaderName || "미등록"}
                          </td>
                          <td
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "7px 6px",
                              textAlign: "center",
                              whiteSpace: "nowrap",
                              fontWeight: 700,
                              color:
                                item.workerCount > 0 ? "#15803d" : "#64748b",
                            }}
                          >
                            {item.workerCount}명
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* 하단 버튼 바 */}
        <div
          style={{
            padding: "12px 18px",
            borderTop: "1px solid #e2e8f0",
            background: "#f8fafc",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 13, color: "#334155" }}>
            선택됨: <b style={{ color: "#0f766e" }}>{selectedItems.length}건</b>
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn secondary"
              onClick={onClose}
              style={{ fontWeight: 700 }}
            >
              취소
            </button>
            <button
              type="button"
              className="btn"
              disabled={selectedItems.length === 0}
              onClick={handleConfirmImport}
              style={{
                background: "#0f766e",
                borderColor: "#0f766e",
                fontWeight: 800,
              }}
            >
              선택한 {selectedItems.length}건 불러오기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}