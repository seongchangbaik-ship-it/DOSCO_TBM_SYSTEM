"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { supabase } from "@/lib/supabase";

export type RosterPlant = "광양 1공장" | "광양 2공장";

export type SignedEntry = {
  plant: string;
  company_name: string;
  line_name?: string;
  worker_name: string;
};

type WorkerRosterRow = {
  id: string;
  plant: RosterPlant;
  company_name: string;
  line_name: string;
  worker_name: string;
  created_at: string;
};

type ViewMode = "missing" | "done" | "all" | "unregistered";

type MissingWorkersPanelProps = {
  title: string;
  campaignTitle: string;
  stageLabel?: string;
  accentColor?: string;
  signedEntries: SignedEntry[];
  onRosterNotice?: (msg: string) => void;
};

const ROSTER_COMPANIES = [
  "동아스틸",
  "다인스틸",
  "나로스틸",
  "세현스틸",
  "에스로지스",
];

const ROSTER_PLANT_LINES: Record<RosterPlant, Record<string, string[]>> = {
  "광양 1공장": {
    동아스틸: ["전기파트", "품질파트", "기타부서"],
    다인스틸: ["P5"],
    나로스틸: [],
    세현스틸: ["SL2", "SCP1", "1공무", "1품질"],
    에스로지스: ["1출하", "지게차"],
  },
  "광양 2공장": {
    동아스틸: ["전기파트", "품질파트", "기타부서"],
    다인스틸: ["P9", "P10"],
    나로스틸: ["C1", "P1", "P7", "P8"],
    세현스틸: ["SL5", "SCP2", "2공무", "2품질"],
    에스로지스: ["2출하", "지게차"],
  },
};

function normalizeKey(value: string): string {
  return (value || "").replace(/\s+/g, "").toLowerCase();
}

function makePersonKey(plant: string, company: string, name: string): string {
  return `${plant}__${normalizeKey(company)}__${normalizeKey(name)}`;
}

/** 줄바꿈 · 쉼표 · 슬래시 · 탭 · 한글 띄어쓰기 · 번호목록(1. 홍길동) 자동 분리 */
function parseWorkerNames(raw: string): string[] {
  const chunks = raw.split(/[\r\n,;|\t/]+/);
  const result: string[] = [];
  const seen = new Set<string>();

  for (const rawChunk of chunks) {
    const cleaned = rawChunk.replace(/^\d+[.)]\s*/, "").trim();
    if (!cleaned) continue;

    // 한 줄에 한글 이름만 띄어쓰기로 여러 명 적힌 경우 분리 ("홍길동 김철수 박영희")
    const parts = /^[가-힣]{2,4}(?:\s+[가-힣]{2,4})+$/.test(cleaned)
      ? cleaned.split(/\s+/)
      : [cleaned];

    for (const part of parts) {
      const name = part.trim();
      const key = normalizeKey(name);
      if (!name || seen.has(key)) continue;
      seen.add(key);
      result.push(name);
    }
  }
  return result;
}

function calcTextWidth(value: unknown): number {
  const str = String(value ?? "");
  let width = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (
      /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF]/.test(
        ch
      )
    ) {
      width += 2.2;
    } else if (ch === " ") {
      width += 0.6;
    } else if (/[A-Z0-9]/.test(ch)) {
      width += 1.2;
    } else {
      width += 1.0;
    }
  }
  return width;
}

function fitSheet<T extends object>(ws: XLSX.WorkSheet, rows: T[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  ws["!cols"] = headers.map((header) => {
    let maxWidth = calcTextWidth(header) + 2.5;
    for (let r = 0; r < rows.length; r++) {
      const val = (rows[r] as Record<string, unknown>)[header];
      const w = calcTextWidth(val);
      if (w > maxWidth) maxWidth = w;
    }
    return { wch: Math.min(50, Math.max(8, Math.ceil(maxWidth) + 3)) };
  });
  ws["!rows"] = [{ hpt: 28 }, ...rows.map(() => ({ hpt: 22 }))];
  if (ws["!ref"]) {
    ws["!autofilter"] = { ref: ws["!ref"] };
  }
}

export default function MissingWorkersPanel({
  title,
  campaignTitle,
  stageLabel,
  accentColor = "#1d4ed8",
  signedEntries,
  onRosterNotice,
}: MissingWorkersPanelProps) {
  const [roster, setRoster] = useState<WorkerRosterRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");

  // 현황 조회 필터
  const [viewMode, setViewMode] = useState<ViewMode>("missing");
  const [filterPlant, setFilterPlant] = useState<string>("전체");
  const [filterCompany, setFilterCompany] = useState<string>("전체");
  const [searchKeyword, setSearchKeyword] = useState<string>("");

  // 명단 등록/관리 모달 상태
  const [showManageModal, setShowManageModal] = useState<boolean>(false);
  const [bulkPlant, setBulkPlant] = useState<RosterPlant>("광양 1공장");
  const [bulkCompany, setBulkCompany] = useState<string>("");
  const [bulkCustomCompany, setBulkCustomCompany] = useState<string>("");
  const [bulkLine, setBulkLine] = useState<string>("");
  const [bulkCustomLine, setBulkCustomLine] = useState<string>("");
  const [bulkText, setBulkText] = useState<string>("");
  const [savingBulk, setSavingBulk] = useState<boolean>(false);

  // 모달 내부 명단 목록 필터
  const [modalPlant, setModalPlant] = useState<string>("전체");
  const [modalCompany, setModalCompany] = useState<string>("전체");
  const [modalSearch, setModalSearch] = useState<string>("");

  function notify(msg: string) {
    if (onRosterNotice) onRosterNotice(msg);
  }

  async function loadRoster() {
    setLoading(true);
    setLoadError("");
    const { data, error } = await supabase
      .from("worker_roster")
      .select("*")
      .order("plant", { ascending: true })
      .order("company_name", { ascending: true })
      .order("line_name", { ascending: true })
      .order("worker_name", { ascending: true });

    if (error) {
      setLoadError(error.message);
      setRoster([]);
    } else {
      setRoster((data || []) as WorkerRosterRow[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadRoster();
  }, []);

  const parsedPreviewNames = useMemo(
    () => parseWorkerNames(bulkText),
    [bulkText]
  );

  // 서명 완료 인덱스 + 명단 대비 자동 매칭
  const matchedData = useMemo(() => {
    const exactSignedSet = new Set<string>();
    const byNameMap = new Map<string, SignedEntry[]>();

    for (const entry of signedEntries) {
      const pKey = makePersonKey(
        entry.plant,
        entry.company_name,
        entry.worker_name
      );
      exactSignedSet.add(pKey);

      const nKey = normalizeKey(entry.worker_name);
      const arr = byNameMap.get(nKey) || [];
      arr.push(entry);
      byNameMap.set(nKey, arr);
    }

    const rosterKeySet = new Set<string>();
    const evaluated = roster.map((r) => {
      const pKey = makePersonKey(r.plant, r.company_name, r.worker_name);
      rosterKeySet.add(pKey);
      const isSigned = exactSignedSet.has(pKey);
      const otherMatches = isSigned
        ? []
        : byNameMap.get(normalizeKey(r.worker_name)) || [];
      return {
        ...r,
        isSigned,
        otherMatches,
      };
    });

    // 서명했으나 기준 명단에 없는 인원(신규입사·미등록·오타)
    const seenUnreg = new Set<string>();
    const unregistered: SignedEntry[] = [];
    for (const entry of signedEntries) {
      const pKey = makePersonKey(
        entry.plant,
        entry.company_name,
        entry.worker_name
      );
      if (!rosterKeySet.has(pKey) && !seenUnreg.has(pKey)) {
        seenUnreg.add(pKey);
        unregistered.push(entry);
      }
    }

    // 공장·업체별 집계
    const groupMap = new Map<
      string,
      {
        plant: RosterPlant;
        company_name: string;
        total: number;
        done: number;
        missing: number;
      }
    >();

    for (const r of evaluated) {
      const gKey = `${r.plant}__${r.company_name}`;
      const prev = groupMap.get(gKey) || {
        plant: r.plant,
        company_name: r.company_name,
        total: 0,
        done: 0,
        missing: 0,
      };
      prev.total += 1;
      if (r.isSigned) prev.done += 1;
      else prev.missing += 1;
      groupMap.set(gKey, prev);
    }

    const groups = Array.from(groupMap.values()).sort((a, b) => {
      if (a.plant !== b.plant) return a.plant.localeCompare(b.plant, "ko");
      return a.company_name.localeCompare(b.company_name, "ko");
    });

    const missingRows = evaluated.filter((r) => !r.isSigned);
    const doneRows = evaluated.filter((r) => r.isSigned);

    return {
      evaluated,
      missingRows,
      doneRows,
      unregistered,
      groups,
    };
  }, [roster, signedEntries]);

  const allCompanies = useMemo(() => {
    return Array.from(
      new Set([
        ...ROSTER_COMPANIES,
        ...roster.map((r) => r.company_name),
        ...signedEntries.map((s) => s.company_name),
      ])
    );
  }, [roster, signedEntries]);

  // 현재 필터 적용
  const matchFilter = (item: {
    plant: string;
    company_name: string;
    line_name?: string;
    worker_name: string;
  }) => {
    if (filterPlant !== "전체" && item.plant !== filterPlant) return false;
    if (filterCompany !== "전체" && item.company_name !== filterCompany)
      return false;
    const kw = searchKeyword.trim();
    if (kw) {
      const hay = `${item.worker_name} ${item.line_name || ""} ${item.company_name}`;
      if (!hay.includes(kw)) return false;
    }
    return true;
  };

  const filteredMissing = matchedData.missingRows.filter(matchFilter);
  const filteredDone = matchedData.doneRows.filter(matchFilter);
  const filteredAll = matchedData.evaluated.filter(matchFilter);
  const filteredUnreg = matchedData.unregistered.filter(matchFilter);

  const visibleRosterTotal = filteredAll.length;
  const visibleDoneTotal = filteredDone.length;
  const visibleMissingTotal = filteredMissing.length;
  const completionRate =
    visibleRosterTotal > 0
      ? Math.round((visibleDoneTotal / visibleRosterTotal) * 100)
      : 0;

  function openManageModal() {
    if (filterPlant === "광양 1공장" || filterPlant === "광양 2공장") {
      setBulkPlant(filterPlant);
      setModalPlant(filterPlant);
    } else {
      setModalPlant("전체");
    }
    if (filterCompany !== "전체") {
      if (ROSTER_COMPANIES.includes(filterCompany)) {
        setBulkCompany(filterCompany);
        setBulkCustomCompany("");
      } else {
        setBulkCompany("직접입력");
        setBulkCustomCompany(filterCompany);
      }
      setModalCompany(filterCompany);
    } else {
      setBulkCompany("");
      setBulkCustomCompany("");
      setModalCompany("전체");
    }
    setBulkLine("");
    setBulkCustomLine("");
    setBulkText("");
    setShowManageModal(true);
  }

  async function handleBulkAdd(e: React.FormEvent) {
    e.preventDefault();
    if (savingBulk) return;

    const resolvedCompany =
      bulkCompany === "직접입력" ? bulkCustomCompany.trim() : bulkCompany;
    if (!resolvedCompany) {
      alert("소속 업체를 선택하거나 직접 입력해 주세요.");
      return;
    }

    const resolvedLine =
      bulkLine === "직접입력" ? bulkCustomLine.trim() : bulkLine.trim();

    if (parsedPreviewNames.length === 0) {
      alert("등록할 근로자 성명을 입력하거나 붙여넣어 주세요.");
      return;
    }

    // 기존 명단과 공백 무시 비교해 중복 제외
    const existingKeys = new Set(
      roster.map((r) =>
        makePersonKey(r.plant, r.company_name, r.worker_name)
      )
    );

    const newNames = parsedPreviewNames.filter(
      (name) => !existingKeys.has(makePersonKey(bulkPlant, resolvedCompany, name))
    );
    const skippedCount = parsedPreviewNames.length - newNames.length;

    if (newNames.length === 0) {
      alert(
        `입력한 ${parsedPreviewNames.length}명은 이미 [${bulkPlant} · ${resolvedCompany}] 명단에 모두 등록되어 있습니다.`
      );
      return;
    }

    setSavingBulk(true);
    try {
      const payload = newNames.map((name) => ({
        plant: bulkPlant,
        company_name: resolvedCompany,
        line_name: resolvedLine,
        worker_name: name,
      }));

      const { error } = await supabase
        .from("worker_roster")
        .upsert(payload, {
          onConflict: "plant,company_name,worker_name",
          ignoreDuplicates: true,
        });

      if (error) {
        throw new Error(error.message);
      }

      setBulkText("");
      setModalPlant(bulkPlant);
      setModalCompany(resolvedCompany);
      await loadRoster();
      notify(
        `[${bulkPlant} · ${resolvedCompany}] 신규 ${newNames.length}명 등록 완료${
          skippedCount > 0 ? ` (중복 ${skippedCount}명 제외)` : ""
        }`
      );
    } catch (err) {
      alert(
        err instanceof Error
          ? "명단 등록 실패: " + err.message
          : "명단 등록 중 오류가 발생했습니다."
      );
    } finally {
      setSavingBulk(false);
    }
  }

  async function handleDeleteRosterPerson(row: WorkerRosterRow) {
    if (
      !window.confirm(
        `[${row.plant} · ${row.company_name} · ${row.worker_name}] 인원을 기준 명단에서 삭제(퇴사 처리)하시겠습니까?\n\n삭제하면 위험성평가와 작업환경측정 미실시자 목록에서 모두 즉시 제외됩니다.`
      )
    ) {
      return;
    }

    const { error } = await supabase
      .from("worker_roster")
      .delete()
      .eq("id", row.id);

    if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }

    setRoster((prev) => prev.filter((r) => r.id !== row.id));
    notify(
      `[${row.plant} · ${row.company_name} · ${row.worker_name}] 퇴사·명단 삭제 완료 (양쪽 미실시자에서 즉시 제외됨)`
    );
  }

  async function handleDeleteFilteredRosterGroup() {
    if (modalPlant === "전체" || modalCompany === "전체") {
      alert("전체 삭제는 특정 공장과 특정 업체를 모두 선택한 상태에서만 가능합니다.");
      return;
    }
    const targetRows = roster.filter(
      (r) => r.plant === modalPlant && r.company_name === modalCompany
    );
    if (targetRows.length === 0) return;

    if (
      !window.confirm(
        `[${modalPlant} · ${modalCompany}] 기준 명단 ${targetRows.length}명을 모두 삭제하시겠습니까?\n위험성평가와 작업환경측정 기준 명단이 함께 삭제됩니다.`
      )
    ) {
      return;
    }

    const { error } = await supabase
      .from("worker_roster")
      .delete()
      .eq("plant", modalPlant)
      .eq("company_name", modalCompany);

    if (error) {
      alert("일괄 삭제 실패: " + error.message);
      return;
    }

    setRoster((prev) =>
      prev.filter(
        (r) => !(r.plant === modalPlant && r.company_name === modalCompany)
      )
    );
    notify(
      `[${modalPlant} · ${modalCompany}] 기준 명단 ${targetRows.length}명이 초기화되었습니다.`
    );
  }

  async function handleAddUnregistered(entry: SignedEntry) {
    const targetPlant: RosterPlant =
      entry.plant === "광양 2공장" ? "광양 2공장" : "광양 1공장";

    const { error } = await supabase.from("worker_roster").upsert(
      {
        plant: targetPlant,
        company_name: entry.company_name,
        line_name: entry.line_name || "",
        worker_name: entry.worker_name,
      },
      {
        onConflict: "plant,company_name,worker_name",
        ignoreDuplicates: true,
      }
    );

    if (error) {
      alert("명단 추가 실패: " + error.message);
      return;
    }

    await loadRoster();
    notify(
      `[${targetPlant} · ${entry.company_name} · ${entry.worker_name}] 기준 명단에 추가되었습니다.`
    );
  }

  function handleCopyMissingText() {
    if (filteredMissing.length === 0) {
      alert("현재 조건에 해당하는 미실시자가 없습니다.");
      return;
    }

    const grouped = new Map<string, string[]>();
    for (const r of filteredMissing) {
      const key = `${r.plant} · ${r.company_name}`;
      const list = grouped.get(key) || [];
      list.push(r.line_name ? `${r.worker_name}(${r.line_name})` : r.worker_name);
      grouped.set(key, list);
    }

    const lines: string[] = [
      `[${campaignTitle}] ${title} 미서명(미실시) 인원 안내`,
      `${stageLabel ? `${stageLabel} / ` : ""}총 ${filteredMissing.length}명`,
      "",
    ];

    for (const [label, names] of Array.from(grouped.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], "ko")
    )) {
      lines.push(`■ ${label} (${names.length}명)`);
      lines.push(names.join(", "));
      lines.push("");
    }

    lines.push(
      "※ 아직 확인·서명 전이신 분들은 서명 완료 부탁드립니다. (퇴사·전출 인원이 있을 경우 회신해 주세요.)"
    );

    const text = lines.join("\n");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      notify(
        `미실시자 명단(${filteredMissing.length}명)이 복사되었습니다. 카카오톡 등에 붙여넣어 전달하세요.`
      );
    } else {
      window.prompt("아래 내용을 복사해 주세요 (Ctrl+C):", text);
    }
  }

  function handleDownloadMissingExcel() {
    if (filteredMissing.length === 0) {
      alert("다운로드할 미실시자가 없습니다.");
      return;
    }

    const rows = filteredMissing.map((r, idx) => ({
      번호: idx + 1,
      공장: r.plant,
      "소속 업체": r.company_name,
      "라인/파트": r.line_name || "-",
      성명: r.worker_name,
      상태:
        r.otherMatches.length > 0
          ? `다른 소속 서명됨 (${r.otherMatches
              .map((m) => `${m.plant}·${m.company_name}`)
              .join(", ")})`
          : "미실시",
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    fitSheet(ws, rows);
    XLSX.utils.book_append_sheet(wb, ws, "미실시자 명단");

    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}${String(now.getDate()).padStart(2, "0")}`;
    const safeTitle = (campaignTitle || title).replace(/[\\/:*?"<>|]/g, "_");
    XLSX.writeFile(wb, `${safeTitle}_${title}_미실시자_${ymd}.xlsx`);
    notify(`미실시자 엑셀 파일(${filteredMissing.length}명)이 다운로드되었습니다.`);
  }

  const availableBulkLines =
    bulkCompany === "직접입력" || !bulkCompany
      ? []
      : ROSTER_PLANT_LINES[bulkPlant]?.[bulkCompany] || [];

  const filteredModalRoster = roster.filter((r) => {
    if (modalPlant !== "전체" && r.plant !== modalPlant) return false;
    if (modalCompany !== "전체" && r.company_name !== modalCompany) return false;
    const kw = modalSearch.trim();
    if (kw) {
      const hay = `${r.worker_name} ${r.line_name || ""} ${r.company_name}`;
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  return (
    <div className="card no-print">
      {/* 상단 제목 및 버튼 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 12,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: 17 }}>
              🎯 기준 명단 대비 미실시자 자동 확인
            </h2>
            <span
              className="pill"
              style={{
                background: "#f1f5f9",
                color: "#334155",
                fontWeight: 700,
              }}
            >
              위평·작측 공통 명단
            </span>
          </div>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            {stageLabel ? `${stageLabel} · ` : ""}
            업체별 명단을 한 번 등록하면 미실시자가 자동 추출되며, 퇴사자를 삭제하면 양쪽에서 즉시 제외됩니다.
          </div>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn secondary"
            style={{ fontSize: 12.5, padding: "7px 11px" }}
            onClick={loadRoster}
          >
            🔄 명단 새로고침
          </button>
          <button
            type="button"
            className="btn secondary"
            style={{
              fontSize: 12.5,
              padding: "7px 11px",
              background: "#fff7ed",
              borderColor: "#fdba74",
              color: "#c2410c",
              fontWeight: 700,
            }}
            onClick={handleCopyMissingText}
          >
            📋 미실시자 복사 (카톡용)
          </button>
          <button
            type="button"
            className="btn"
            style={{
              fontSize: 12.5,
              padding: "7px 12px",
              background: "#15803d",
              borderColor: "#15803d",
              fontWeight: 700,
            }}
            onClick={handleDownloadMissingExcel}
          >
            📥 미실시자 엑셀
          </button>
          <button
            type="button"
            className="btn"
            style={{
              fontSize: 12.5,
              padding: "7px 13px",
              background: accentColor,
              borderColor: accentColor,
              fontWeight: 800,
            }}
            onClick={openManageModal}
          >
            👥 명단 등록·퇴사자 삭제 ({roster.length}명)
          </button>
        </div>
      </div>

      {/* 오류 또는 초기 안내 */}
      {loadError ? (
        <div
          style={{
            padding: "12px 14px",
            borderRadius: 10,
            border: "1px solid #fecaca",
            background: "#fef2f2",
            color: "#b91c1c",
            fontSize: 13,
          }}
        >
          기준 명단 테이블(<code>worker_roster</code>)을 불러오지 못했습니다: {loadError}
          <br />
          Supabase SQL Editor에서 안내된 1단계 SQL을 먼저 실행해 주세요.
        </div>
      ) : loading ? (
        <div className="muted" style={{ padding: "12px 0", fontSize: 13 }}>
          기준 명단을 불러오는 중...
        </div>
      ) : roster.length === 0 ? (
        <div
          style={{
            padding: "20px 16px",
            borderRadius: 12,
            border: "1.5px dashed #cbd5e1",
            background: "#f8fafc",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginBottom: 4 }}>
            아직 등록된 기준 명단이 없습니다.
          </div>
          <div className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>
            오른쪽 위 <b>[👥 명단 등록·퇴사자 삭제]</b> 버튼을 눌러 공장·업체별 근로자 이름을 붙여넣으면 미실시자가 바로 표시됩니다.
          </div>
          <button
            type="button"
            className="btn"
            style={{ background: accentColor, borderColor: accentColor }}
            onClick={openManageModal}
          >
            + 첫 업체 명단 등록하기
          </button>
        </div>
      ) : (
        <>
          {/* KPI 요약 카드 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(125px, 1fr))",
              gap: 8,
              marginBottom: 12,
            }}
          >
            <div
              style={{
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                borderRadius: 10,
                padding: "10px 12px",
              }}
            >
              <div className="muted" style={{ fontSize: 11.5 }}>
                기준 명단
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#0f172a" }}>
                {visibleRosterTotal}명
              </div>
            </div>
            <div
              style={{
                border: "1px solid #bbf7d0",
                background: "#f0fdf4",
                borderRadius: 10,
                padding: "10px 12px",
              }}
            >
              <div style={{ fontSize: 11.5, color: "#15803d", fontWeight: 700 }}>
                서명 완료
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#15803d" }}>
                {visibleDoneTotal}명
              </div>
            </div>
            <div
              style={{
                border:
                  visibleMissingTotal > 0
                    ? "1.5px solid #fca5a5"
                    : "1px solid #e2e8f0",
                background: visibleMissingTotal > 0 ? "#fef2f2" : "#f8fafc",
                borderRadius: 10,
                padding: "10px 12px",
              }}
            >
              <div
                style={{
                  fontSize: 11.5,
                  color: visibleMissingTotal > 0 ? "#dc2626" : "#475569",
                  fontWeight: 700,
                }}
              >
                미실시 (미서명)
              </div>
              <div
                style={{
                  fontSize: 20,
                  fontWeight: 800,
                  color: visibleMissingTotal > 0 ? "#dc2626" : "#0f172a",
                }}
              >
                {visibleMissingTotal}명
              </div>
            </div>
            <div
              style={{
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                borderRadius: 10,
                padding: "10px 12px",
              }}
            >
              <div className="muted" style={{ fontSize: 11.5 }}>
                이행률
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: accentColor }}>
                {completionRate}%
              </div>
            </div>
          </div>

          {/* 공장·업체별 클릭형 요약 칩 */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              marginBottom: 12,
            }}
          >
            {matchedData.groups.map((g) => {
              const isSelected =
                filterPlant === g.plant && filterCompany === g.company_name;
              const allDone = g.missing === 0;
              return (
                <button
                  key={`${g.plant}__${g.company_name}`}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      setFilterPlant("전체");
                      setFilterCompany("전체");
                    } else {
                      setFilterPlant(g.plant);
                      setFilterCompany(g.company_name);
                    }
                  }}
                  style={{
                    padding: "6px 11px",
                    borderRadius: 999,
                    border: isSelected
                      ? `2px solid ${accentColor}`
                      : allDone
                      ? "1px solid #86efac"
                      : "1px solid #fca5a5",
                    background: isSelected
                      ? "#eff6ff"
                      : allDone
                      ? "#f0fdf4"
                      : "#fef2f2",
                    color: allDone ? "#15803d" : "#b91c1c",
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {g.plant.replace("광양 ", "")} · {g.company_name} ({g.done}/{g.total})
                  {g.missing > 0 ? ` · 미실시 ${g.missing}` : " ✓"}
                </button>
              );
            })}
          </div>

          {/* 탭 및 필터 */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 10,
            }}
          >
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              {[
                { key: "missing" as const, label: `미실시자 (${filteredMissing.length})` },
                { key: "done" as const, label: `서명 완료 (${filteredDone.length})` },
                { key: "all" as const, label: `전체 명단 (${filteredAll.length})` },
                {
                  key: "unregistered" as const,
                  label: `명단 외 서명자 (${filteredUnreg.length})`,
                },
              ].map((t) => {
                const active = viewMode === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    className={active ? "btn" : "btn secondary"}
                    style={{
                      padding: "6px 11px",
                      fontSize: 12.5,
                      background:
                        active && t.key === "missing"
                          ? "#dc2626"
                          : active
                          ? accentColor
                          : undefined,
                    }}
                    onClick={() => setViewMode(t.key)}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <select
                className="input"
                style={{ width: 125, padding: "5px 8px", fontSize: 12.5 }}
                value={filterPlant}
                onChange={(e) => setFilterPlant(e.target.value)}
              >
                <option value="전체">전체 공장</option>
                <option value="광양 1공장">광양 1공장</option>
                <option value="광양 2공장">광양 2공장</option>
              </select>

              <select
                className="input"
                style={{ width: 125, padding: "5px 8px", fontSize: 12.5 }}
                value={filterCompany}
                onChange={(e) => setFilterCompany(e.target.value)}
              >
                <option value="전체">전체 업체</option>
                {allCompanies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <input
                className="input"
                style={{ width: 155, padding: "5px 9px", fontSize: 12.5 }}
                placeholder="성명·라인 검색"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
              />
            </div>
          </div>

          {/* 결과 테이블 */}
          <div className="tablewrap">
            {viewMode === "unregistered" ? (
              <table>
                <thead>
                  <tr>
                    <th style={{ padding: "9px 12px" }}>공장</th>
                    <th style={{ padding: "9px 12px" }}>소속 업체</th>
                    <th style={{ padding: "9px 12px" }}>라인/파트</th>
                    <th style={{ padding: "9px 12px" }}>성명</th>
                    <th style={{ padding: "9px 12px" }}>비고</th>
                    <th style={{ padding: "9px 12px" }}>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUnreg.map((entry, idx) => (
                    <tr
                      key={`${entry.plant}_${entry.company_name}_${entry.worker_name}_${idx}`}
                    >
                      <td style={{ padding: "8px 12px" }}>{entry.plant}</td>
                      <td style={{ padding: "8px 12px" }}>
                        <b>{entry.company_name}</b>
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        {entry.line_name || "-"}
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        <b>{entry.worker_name}</b>
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        <span className="pill wait">서명됨 · 명단 미등록</span>
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        <button
                          type="button"
                          className="btn secondary"
                          style={{
                            padding: "4px 9px",
                            fontSize: 11.5,
                            color: "#15803d",
                            background: "#f0fdf4",
                            fontWeight: 700,
                          }}
                          onClick={() => handleAddUnregistered(entry)}
                        >
                          + 명단 추가
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredUnreg.length === 0 && (
                    <tr>
                      <td colSpan={6} className="empty" style={{ padding: 20 }}>
                        명단에 등록되지 않은 서명자가 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th style={{ padding: "9px 12px" }}>공장</th>
                    <th style={{ padding: "9px 12px" }}>소속 업체</th>
                    <th style={{ padding: "9px 12px" }}>라인/파트</th>
                    <th style={{ padding: "9px 12px" }}>성명</th>
                    <th style={{ padding: "9px 12px" }}>상태</th>
                    <th style={{ padding: "9px 12px" }}>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {(viewMode === "missing"
                    ? filteredMissing
                    : viewMode === "done"
                    ? filteredDone
                    : filteredAll
                  ).map((row) => (
                    <tr key={row.id}>
                      <td style={{ padding: "8px 12px" }}>
                        <span
                          className="pill"
                          style={{
                            background:
                              row.plant === "광양 1공장" ? "#eff6ff" : "#f0fdf4",
                            color:
                              row.plant === "광양 1공장" ? "#1d4ed8" : "#15803d",
                          }}
                        >
                          {row.plant}
                        </span>
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        <b>{row.company_name}</b>
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        {row.line_name || "-"}
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        <b>{row.worker_name}</b>
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        {row.isSigned ? (
                          <span className="pill ok">서명 완료</span>
                        ) : row.otherMatches.length > 0 ? (
                          <span className="pill wait">
                            다른 소속 서명됨 (
                            {row.otherMatches
                              .map((m) => `${m.plant.replace("광양 ", "")}·${m.company_name}`)
                              .join(", ")}
                            )
                          </span>
                        ) : (
                          <span className="pill bad">미실시</span>
                        )}
                      </td>
                      <td style={{ padding: "8px 12px" }}>
                        <button
                          type="button"
                          className="btn danger"
                          style={{ padding: "4px 9px", fontSize: 11.5 }}
                          onClick={() => handleDeleteRosterPerson(row)}
                        >
                          퇴사·삭제
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(viewMode === "missing"
                    ? filteredMissing
                    : viewMode === "done"
                    ? filteredDone
                    : filteredAll
                  ).length === 0 && (
                    <tr>
                      <td colSpan={6} className="empty" style={{ padding: 20 }}>
                        {viewMode === "missing"
                          ? "현재 조건의 모든 인원이 서명을 완료했습니다."
                          : "조건에 해당하는 인원이 없습니다."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* 기준 명단 일괄 등록 및 퇴사자 삭제 모달 */}
      {showManageModal && (
        <div
          className="no-print"
          onClick={() => setShowManageModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            zIndex: 1260,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            overflowY: "auto",
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 680,
              width: "100%",
              maxHeight: "92vh",
              overflowY: "auto",
              padding: 20,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: 10,
                marginBottom: 14,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 17 }}>
                  👥 공장·업체별 공통 기준 명단 관리
                </h3>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  등록·삭제 내용은 위험성평가와 작업환경측정 양쪽에 동시에 적용됩니다.
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => setShowManageModal(false)}
              >
                닫기
              </button>
            </div>

            {/* 1. 명단 일괄 붙여넣기 등록 폼 */}
            <form
              onSubmit={handleBulkAdd}
              style={{
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: 12,
                padding: 14,
                marginBottom: 16,
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 8 }}>
                1. 업체별 명단 일괄 등록
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
<div className="field" style={{ margin: 0 }}>
                  <label style={{ fontSize: 12 }}>공장 *</label>
                  <select
                    className="input"
                    style={{ padding: "8px 10px", fontSize: 13 }}
                    value={bulkPlant}
                    onChange={(e) => {
                      const nextPlant = e.target.value as RosterPlant;
                      setBulkPlant(nextPlant);
                      if (nextPlant === "광양 1공장" && bulkCompany === "나로스틸") {
                        setBulkCompany("");
                      }
                      setBulkLine("");
                      setBulkCustomLine("");
                    }}
                  >
                    <option value="광양 1공장">광양 1공장</option>
                    <option value="광양 2공장">광양 2공장</option>
                  </select>
                </div>

                <div className="field" style={{ margin: 0 }}>
                  <label style={{ fontSize: 12 }}>소속 업체 *</label>
                  <select
                    className="input"
                    style={{ padding: "8px 10px", fontSize: 13 }}
                    value={bulkCompany}
                    onChange={(e) => {
                      setBulkCompany(e.target.value);
                      setBulkLine("");
                      setBulkCustomLine("");
                    }}
                  >
                    <option value="">업체 선택</option>
                    {ROSTER_COMPANIES.filter(
                      (c) => !(bulkPlant === "광양 1공장" && c === "나로스틸")
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="직접입력">직접입력</option>
                  </select>
                </div>

                <div className="field" style={{ margin: 0 }}>
                  <label style={{ fontSize: 12 }}>라인/파트 (선택)</label>
                  <select
                    className="input"
                    style={{ padding: "8px 10px", fontSize: 13 }}
                    value={bulkLine}
                    onChange={(e) => {
                      setBulkLine(e.target.value);
                      if (e.target.value !== "직접입력") setBulkCustomLine("");
                    }}
                  >
                    <option value="">선택안함</option>
                    {availableBulkLines.map((ln) => (
                      <option key={ln} value={ln}>
                        {ln}
                      </option>
                    ))}
                    <option value="직접입력">직접입력</option>
                  </select>
                </div>
              </div>

              {(bulkCompany === "직접입력" || bulkLine === "직접입력") && (
                <div className="formgrid" style={{ marginBottom: 8 }}>
                  {bulkCompany === "직접입력" ? (
                    <input
                      className="input"
                      style={{ padding: "8px 10px", fontSize: 13 }}
                      placeholder="업체명 직접 입력"
                      value={bulkCustomCompany}
                      onChange={(e) => setBulkCustomCompany(e.target.value)}
                    />
                  ) : (
                    <div />
                  )}
                  {bulkLine === "직접입력" && (
                    <input
                      className="input"
                      style={{ padding: "8px 10px", fontSize: 13 }}
                      placeholder="라인/파트 직접 입력"
                      value={bulkCustomLine}
                      onChange={(e) => setBulkCustomLine(e.target.value)}
                    />
                  )}
                </div>
              )}

              <div className="field" style={{ margin: "6px 0 8px" }}>
                <label style={{ fontSize: 12 }}>
                  근로자 성명 붙여넣기 (줄바꿈 · 쉼표 · 띄어쓰기 자동 구분, 중복 자동 제외)
                </label>
                <textarea
                  style={{ minHeight: 96, padding: "9px 11px", fontSize: 13 }}
                  placeholder={`예시:\n홍길동\n김철수\n박영희\n또는: 홍길동, 김철수, 박영희`}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                />
              </div>

              {parsedPreviewNames.length > 0 && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#334155",
                    background: "#ffffff",
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                    padding: "7px 10px",
                    marginBottom: 8,
                    lineHeight: 1.6,
                  }}
                >
                  <b>인식된 인원 ({parsedPreviewNames.length}명):</b>{" "}
                  {parsedPreviewNames.join(", ")}
                </div>
              )}

              <button
                type="submit"
                className="btn"
                disabled={savingBulk}
                style={{
                  width: "100%",
                  background: accentColor,
                  borderColor: accentColor,
                  fontWeight: 800,
                }}
              >
                {savingBulk
                  ? "등록 중..."
                  : `+ 명단 일괄 추가 (${parsedPreviewNames.length}명)`}
              </button>
            </form>

            {/* 2. 등록된 전체 명단 조회 및 퇴사자 삭제 */}
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <b style={{ fontSize: 14 }}>
                  2. 등록된 인원 목록 및 퇴사자 삭제 ({filteredModalRoster.length}명)
                </b>
                {modalPlant !== "전체" &&
                  modalCompany !== "전체" &&
                  filteredModalRoster.length > 0 && (
                    <button
                      type="button"
                      className="btn danger"
                      style={{ padding: "4px 9px", fontSize: 11.5 }}
                      onClick={handleDeleteFilteredRosterGroup}
                    >
                      선택 업체 명단 전체 삭제
                    </button>
                  )}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  marginBottom: 8,
                }}
              >
                <select
                  className="input"
                  style={{ width: 120, padding: "5px 8px", fontSize: 12.5 }}
                  value={modalPlant}
                  onChange={(e) => setModalPlant(e.target.value)}
                >
                  <option value="전체">전체 공장</option>
                  <option value="광양 1공장">광양 1공장</option>
                  <option value="광양 2공장">광양 2공장</option>
                </select>
                <select
                  className="input"
                  style={{ width: 125, padding: "5px 8px", fontSize: 12.5 }}
                  value={modalCompany}
                  onChange={(e) => setModalCompany(e.target.value)}
                >
                  <option value="전체">전체 업체</option>
                  {allCompanies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 130, padding: "5px 9px", fontSize: 12.5 }}
                  placeholder="성명 검색"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                />
              </div>

              <div className="tablewrap" style={{ maxHeight: 280, overflowY: "auto" }}>
                <table style={{ minWidth: 460 }}>
                  <thead>
                    <tr>
                      <th style={{ padding: "8px 10px" }}>공장</th>
                      <th style={{ padding: "8px 10px" }}>업체</th>
                      <th style={{ padding: "8px 10px" }}>라인/파트</th>
                      <th style={{ padding: "8px 10px" }}>성명</th>
                      <th style={{ padding: "8px 10px", width: 92 }}>퇴사 처리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredModalRoster.map((row) => (
                      <tr key={row.id}>
                        <td style={{ padding: "7px 10px", fontSize: 12.5 }}>
                          {row.plant}
                        </td>
                        <td style={{ padding: "7px 10px", fontSize: 12.5 }}>
                          <b>{row.company_name}</b>
                        </td>
                        <td style={{ padding: "7px 10px", fontSize: 12.5 }}>
                          {row.line_name || "-"}
                        </td>
                        <td style={{ padding: "7px 10px", fontSize: 12.5 }}>
                          <b>{row.worker_name}</b>
                        </td>
                        <td style={{ padding: "7px 10px" }}>
                          <button
                            type="button"
                            className="btn danger"
                            style={{ padding: "3px 8px", fontSize: 11.5 }}
                            onClick={() => handleDeleteRosterPerson(row)}
                          >
                            퇴사·삭제
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredModalRoster.length === 0 && (
                      <tr>
                        <td colSpan={5} className="empty" style={{ padding: 18 }}>
                          등록된 인원이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}