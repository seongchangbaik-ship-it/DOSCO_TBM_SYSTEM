"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { supabase, configured } from "@/lib/supabase";

type RegularMergedItem = {
  key: string;
  weekId: string;
  weekLabel: string;
  topic: string;
  content: string;
  photoPaths?: string[];
  companyId: string;
  companyName: string;
  teamId: string;
  teamName: string;
  leaderSubmission?: {
    id: string;
    leader_name: string;
    health_status?: string;
    daily_hazard?: string;
    photo_path?: string;
    photo_paths?: string[];
    submitted_at: string;
  };
  workers: {
    id: string;
    worker_name: string;
    selected_rules?: string[];
    signature_data?: string;
    acknowledged_at: string;
  }[];
  latestTime: string;
};

type SpotLogItem = {
  id: string;
  work_date: string;
  work_category: string;
  work_title: string;
  leader_name: string;
  health_status?: string;
  hazard_factors?: string;
  safety_measures?: string;
  photo_path?: string | null;
  photo_paths?: string[] | null;
  created_at: string;
  companies?: { name: string } | null;
  teams?: { name: string } | null;
  tbm_spot_signatures?: {
    id: string;
    worker_name: string;
    signature_data: string;
    signed_at: string;
  }[];
};

const PAGE_SIZE = 5;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatTbmDateTime(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}`;
}

export default function TbmStatusPage() {
  const [tab, setTab] = useState<"all" | "regular" | "spot">("all");
  const [loading, setLoading] = useState(true);
  const [regularItems, setRegularItems] = useState<RegularMergedItem[]>([]);
  const [spotItems, setSpotItems] = useState<SpotLogItem[]>([]);

  // 목록 필터 및 페이지네이션 상태
  const [selectedRegularWeekId, setSelectedRegularWeekId] = useState<string>("all");
  const [regularPage, setRegularPage] = useState<number>(1);
  const [spotPage, setSpotPage] = useState<number>(1);

  // 라인별 정기 TBM 미실시 조 현황판 상태
  const [weeksList, setWeeksList] = useState<
    { id: string; week_label: string; topic: string; is_published: boolean }[]
  >([]);
  const [companiesList, setCompaniesList] = useState<{ id: string; name: string }[]>([]);
  const [teamsList, setTeamsList] = useState<
    { id: string; name: string; company_id: string }[]
  >([]);
  const [checkWeekId, setCheckWeekId] = useState<string>("");
  const [onlyUnfinished, setOnlyUnfinished] = useState<boolean>(false);
  const [missingCopyMsg, setMissingCopyMsg] = useState<string>("");

// 상세 모달 상태
  const [selectedRegular, setSelectedRegular] = useState<RegularMergedItem | null>(null);
  const [selectedSpot, setSelectedSpot] = useState<SpotLogItem | null>(null);
  const [detailPhotoUrl, setDetailPhotoUrl] = useState("");
  const [detailPhotoUrls, setDetailPhotoUrls] = useState<string[]>([]);
  const [copyMsg, setCopyMsg] = useState("");

  // 정기 TBM QR · 카톡 공유 팝업 상태
  const [shareModal, setShareModal] = useState<{
    companyName: string;
    teamName: string;
    leaderName: string;
    dateTimeText: string;
    hazardText: string;
    shareUrl: string;
    qrDataUrl: string;
  } | null>(null);
  const [shareCopyMsg, setShareCopyMsg] = useState("");

  async function openRegularSharePopup(item: RegularMergedItem) {
    const shareUrl = `${window.location.origin}/tbm?w=${encodeURIComponent(
      item.weekId
    )}&c=${encodeURIComponent(item.companyId)}&t=${encodeURIComponent(item.teamId)}`;

    let qrDataUrl = "";
    try {
      qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 220, margin: 2 });
    } catch {
      qrDataUrl = "";
    }

    const tbmIso =
      item.leaderSubmission?.submitted_at || item.workers[0]?.acknowledged_at;

    setShareCopyMsg("");
    setShareModal({
      companyName: item.companyName,
      teamName: item.teamName,
      leaderName: item.leaderSubmission?.leader_name || "조장",
      dateTimeText: `${item.weekLabel} (${formatTbmDateTime(tbmIso)})`,
      hazardText: item.leaderSubmission?.daily_hazard || "공정별 중점 안전수칙 준수",
      shareUrl,
      qrDataUrl,
    });
  }

  async function copyRegularShareUrl() {
    if (!shareModal) return;
    try {
      await navigator.clipboard.writeText(shareModal.shareUrl);
      setShareCopyMsg("서명 링크가 복사되었습니다! 단톡방에 붙여넣기 하세요.");
    } catch {
      window.prompt("아래 링크를 복사해 단톡방에 공유해 주세요:", shareModal.shareUrl);
    }
  }

  async function shareRegularToKakaoOrMobile() {
    if (!shareModal) return;
    const text = `[DOSCO 현장 TBM 서명 요청]\n• 업체/조: ${shareModal.companyName} / ${shareModal.teamName}\n• 일시: ${shareModal.dateTimeText}\n• 금일 위험요인: ${shareModal.hazardText}\n\n아래 링크를 눌러 공정 안전수칙 체크 및 본인 서명을 완료해 주세요.\n${shareModal.shareUrl}`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${shareModal.companyName} ${shareModal.teamName} TBM 서명`,
          text,
          url: shareModal.shareUrl,
        });
        return;
      } catch {
        // 공유 창 취소 시 클립보드 복사로 대체
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      setShareCopyMsg("카카오톡 공유용 안내 문구와 링크가 복사되었습니다! 카톡방에 붙여넣기 하세요.");
    } catch {
      window.prompt("아래 문구를 복사해 카카오톡에 붙여넣어 주세요:", text);
    }
  }

  // 수시 TBM 상세창 내 즉시 추가 서명 상태
  const [addSignName, setAddSignName] = useState("");
  const [addHasDrawn, setAddHasDrawn] = useState(false);
  const [addSaving, setAddSaving] = useState(false);
  const addCanvasRef = useRef<HTMLCanvasElement>(null);
  const [addDrawing, setAddDrawing] = useState(false);

  async function loadAll() {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);

const [acksRes, subsRes, spotsRes] = await Promise.all([
      supabase
        .from("tbm_acknowledgements")
        .select("*, companies(name), teams(name), tbm_weeks(week_label, topic, content, photo_paths, starts_at)")
        .order("acknowledged_at", { ascending: false })
        .limit(1000),
      supabase
        .from("tbm_team_submissions")
        .select("*, companies(name), teams(name), tbm_weeks(week_label, topic, content, photo_paths, starts_at)")
        .order("submitted_at", { ascending: false })
        .limit(500),
      supabase
        .from("tbm_spot_logs")
        .select("*, companies(name), teams(name), tbm_spot_signatures(*)")
        .order("created_at", { ascending: false })
        .limit(300),
    ]);

    // 라인별 정기 TBM (주차 + 업체 + 조 기준 자동 통합 · 2026-12-07 이후 데이터만 표시)
    const map = new Map<string, RegularMergedItem>();

    (subsRes.data || []).forEach((s: any) => {
      if (s.tbm_weeks?.starts_at && s.tbm_weeks.starts_at < "2026-12-07") return;
      const key = `${s.week_id}_${s.company_id}_${s.team_id}`;
      map.set(key, {
        key,
        weekId: s.week_id,
        weekLabel: s.tbm_weeks?.week_label || "-",
        topic: s.tbm_weeks?.topic || "-",
        content: s.tbm_weeks?.content || "-",
        photoPaths: s.tbm_weeks?.photo_paths || [],
companyId: s.company_id,
        companyName: s.companies?.name || "-",
        teamId: s.team_id,
        teamName: formatShiftTeamName(s.teams?.name),
        leaderSubmission: s,
        workers: [],
        latestTime: s.submitted_at,
      });
    });

    (acksRes.data || []).forEach((a: any) => {
      if (a.tbm_weeks?.starts_at && a.tbm_weeks.starts_at < "2026-12-07") return;
      const key = `${a.week_id}_${a.company_id}_${a.team_id}`;
      const existing = map.get(key);
      if (existing) {
        existing.workers.push(a);
        if (a.acknowledged_at && a.acknowledged_at > existing.latestTime) {
          existing.latestTime = a.acknowledged_at;
        }
      } else {
        map.set(key, {
          key,
          weekId: a.week_id,
          weekLabel: a.tbm_weeks?.week_label || "-",
          topic: a.tbm_weeks?.topic || "-",
          content: a.tbm_weeks?.content || "-",
          photoPaths: a.tbm_weeks?.photo_paths || [],
          companyId: a.company_id,
          companyName: a.companies?.name || "-",
          teamId: a.team_id,
          teamName: formatShiftTeamName(a.teams?.name),
          workers: [a],
          latestTime: a.acknowledged_at || "",
        });
      }
    });

    const mergedList = Array.from(map.values()).sort((a, b) =>
      (b.latestTime || "").localeCompare(a.latestTime || "")
    );
    setRegularItems(mergedList);
    setSpotItems((spotsRes.data as SpotLogItem[]) || []);

    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;
    const [weeksRes, companiesRes, teamsRes] = await Promise.all([
      supabase
        .from("tbm_weeks")
        .select("id, week_label, topic, is_published")
        .eq("is_published", true)
        .gte("starts_at", "2026-12-07")
        .lte("starts_at", todayYmd)
        .order("starts_at", { ascending: false })
        .limit(30),
      supabase.from("companies").select("id, name").eq("active", true).order("name"),
      supabase.from("teams").select("id, name, company_id").eq("active", true).order("name"),
    ]);

    const fetchedWeeks = weeksRes.data || [];
    setWeeksList(fetchedWeeks);
    setCompaniesList(companiesRes.data || []);
    setTeamsList(teamsRes.data || []);

    if (fetchedWeeks.length > 0) {
      setCheckWeekId((prev) => {
        if (prev && fetchedWeeks.some((w) => w.id === prev)) return prev;
        const pub = fetchedWeeks.find((w) => w.is_published);
        return pub ? pub.id : fetchedWeeks[0].id;
      });
    }

    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, []);

const SHIFT_TEAMS = ["P5", "P9", "P7", "SCP1", "1공무", "2공무", "1품질", "2품질"];
  function formatShiftTeamName(name?: string): string {
    if (!name) return "-";
    if (name.endsWith("(야간)")) return name.replace("(야간)", " (야간)");
    if (SHIFT_TEAMS.includes(name)) return `${name} (주간)`;
    return name;
  }

  // 협력사 정렬 및 선택 주차별 실시/미실시 현황 계산 (동아스틸 제외)
  const companyOrder = ["다인스틸", "나로스틸", "세현스틸", "에스로지스"];
  const teamOrder: Record<string, string[]> = {
    다인스틸: ["P5", "P5(야간)", "P9", "P9(야간)", "P10"],
    나로스틸: ["C1", "P1", "P7", "P7(야간)", "P8"],
    세현스틸: [
      "SL2",
      "SL5",
      "SCP1",
      "SCP1(야간)",
      "SCP2",
      "1공무",
      "1공무(야간)",
      "2공무",
      "2공무(야간)",
      "1품질",
      "1품질(야간)",
      "2품질",
      "2품질(야간)",
    ],
    에스로지스: ["1출하", "2출하"],
  };

  const sortedCompanies = companiesList
    .filter((c) => c.name !== "동아스틸")
    .sort((a, b) => {
      const ia = companyOrder.indexOf(a.name);
      const ib = companyOrder.indexOf(b.name);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

  const targetWeekObj = weeksList.find((w) => w.id === checkWeekId);
  const weekRegularItems = regularItems.filter((item) => item.weekId === checkWeekId);

  const companyStatusList = sortedCompanies
    .map((comp) => {
      const order = teamOrder[comp.name] || [];
      const compTeams = teamsList
        .filter((t) => t.company_id === comp.id)
        .sort((a, b) => {
          const ia = order.indexOf(a.name);
          const ib = order.indexOf(b.name);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        })
        .map((team) => {
          const found = weekRegularItems.find(
            (r) => r.companyId === comp.id && r.teamId === team.id
          );
          const hasLeader = Boolean(found?.leaderSubmission);
          const workerCount = found?.workers.length || 0;
          let status: "done" | "partial" | "missing" = "missing";
          if (hasLeader && workerCount > 0) status = "done";
          else if (hasLeader || workerCount > 0) status = "partial";

          return {
            ...team,
            hasLeader,
            workerCount,
            status,
            mergedItem: found || null,
          };
        });

      return {
        ...comp,
        teams: compTeams,
      };
    })
    .filter((comp) => comp.teams.length > 0);

  const allTeamStatuses = companyStatusList.flatMap((c) =>
    c.teams.map((t) => ({ ...t, companyName: c.name }))
  );
  const totalTeamCount = allTeamStatuses.length;
  const doneTeamCount = allTeamStatuses.filter((t) => t.status === "done").length;
  const partialTeamCount = allTeamStatuses.filter((t) => t.status === "partial").length;
  const missingTeamCount = allTeamStatuses.filter((t) => t.status === "missing").length;

  // 라인별 정기 TBM 주차별 필터 및 5개 단위 페이지네이션 계산
  const filteredRegularItems =
    selectedRegularWeekId === "all"
      ? regularItems
      : regularItems.filter((item) => item.weekId === selectedRegularWeekId);

  const totalRegularPages = Math.max(1, Math.ceil(filteredRegularItems.length / PAGE_SIZE));
  const currentRegularPage = Math.min(regularPage, totalRegularPages);
  const pagedRegularItems = filteredRegularItems.slice(
    (currentRegularPage - 1) * PAGE_SIZE,
    currentRegularPage * PAGE_SIZE
  );

  // 수시 작업 TBM 5개 단위 페이지네이션 계산
  const totalSpotPages = Math.max(1, Math.ceil(spotItems.length / PAGE_SIZE));
  const currentSpotPage = Math.min(spotPage, totalSpotPages);
  const pagedSpotItems = spotItems.slice(
    (currentSpotPage - 1) * PAGE_SIZE,
    currentSpotPage * PAGE_SIZE
  );

async function copyMissingTeamsNotice() {
    const weekTitle = targetWeekObj ? targetWeekObj.week_label : "금주 라인별 정기 TBM";
    const missingByCompany = companyStatusList
      .map((c) => {
        const targets = c.teams.filter((t) => t.status !== "done");
        if (targets.length === 0) return null;
        const labels = targets.map((t) => {
          const dispName = formatShiftTeamName(t.name);
          return t.status === "partial"
            ? `${dispName}(${t.hasLeader ? "작업자서명 미완" : "조장일지 미등록"})`
            : dispName;
        });
        return `- ${c.name}: ${labels.join(", ")}`;
      })
      .filter(Boolean);

    if (missingByCompany.length === 0) {
      setMissingCopyMsg("모든 조가 라인별 정기 TBM을 완료했습니다!");
      setTimeout(() => setMissingCopyMsg(""), 3000);
      return;
    }

    const noticeText = `[라인별 정기 TBM 미실시·미완료 조 안내]\n대상 주차: ${weekTitle}\n\n${missingByCompany.join(
      "\n"
    )}\n\n※ 작업 시작 전 조장 TBM 등록·공유 및 작업자 안전수칙 체크·서명을 완료해 주세요.\n바로가기: ${window.location.origin}/tbm/regular`;

    try {
      await navigator.clipboard.writeText(noticeText);
      setMissingCopyMsg("미실시 조 안내 문구가 복사되었습니다! 단톡방에 붙여넣기 하세요.");
    } catch {
      window.prompt("아래 안내 문구를 복사해 단톡방에 공유해 주세요:", noticeText);
    }
    setTimeout(() => setMissingCopyMsg(""), 4000);
  }

  async function getPhotoUrls(paths: string[]) {
    const urls: string[] = [];
    for (const p of paths) {
      if (!p) continue;
      const { data } = await supabase.storage.from("tbm-photos").createSignedUrl(p, 3600);
      if (data?.signedUrl) urls.push(data.signedUrl);
    }
    return urls;
  }

  async function openRegularModal(item: RegularMergedItem) {
    setSelectedSpot(null);
    setSelectedRegular(item);
    setDetailPhotoUrl("");
    setDetailPhotoUrls([]);

    const rawPaths =
      Array.isArray(item.leaderSubmission?.photo_paths) &&
      item.leaderSubmission.photo_paths.length > 0
        ? item.leaderSubmission.photo_paths
        : item.leaderSubmission?.photo_path
        ? [item.leaderSubmission.photo_path]
        : [];

    if (rawPaths.length > 0) {
      const urls = await getPhotoUrls(rawPaths);
      setDetailPhotoUrls(urls);
      setDetailPhotoUrl(urls[0] || "");
    }
  }

  async function openSpotModal(item: SpotLogItem) {
    setSelectedRegular(null);
    setSelectedSpot(item);
    setDetailPhotoUrl("");
    setDetailPhotoUrls([]);
    setCopyMsg("");
    setAddSignName("");
    setAddHasDrawn(false);

    const rawPaths =
      Array.isArray(item.photo_paths) && item.photo_paths.length > 0
        ? item.photo_paths
        : item.photo_path
        ? [item.photo_path]
        : [];

    if (rawPaths.length > 0) {
      const urls = await getPhotoUrls(rawPaths);
      setDetailPhotoUrls(urls);
      setDetailPhotoUrl(urls[0] || "");
    }
  }

  async function copySpotShareLink(id: string) {
    const shareUrl = `${window.location.origin}/tbm/spot/sign?id=${id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyMsg("서명 링크가 복사되었습니다! 카톡방에 공유해 주세요.");
    } catch {
      window.prompt("아래 링크를 복사해 카톡방에 공유해 주세요:", shareUrl);
    }
  }

  const getCoords = (e: React.MouseEvent | React.TouchEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ("touches" in e) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startAddDraw = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = addCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#000";
    ctx.beginPath();
    ctx.moveTo(x, y);
    setAddDrawing(true);
    setAddHasDrawn(true);
  };

  const moveAddDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!addDrawing || !addCanvasRef.current) return;
    const canvas = addCanvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopAddDraw = () => setAddDrawing(false);

  const clearAddCanvas = () => {
    const canvas = addCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setAddHasDrawn(false);
  };

  async function submitExtraSpotSignature() {
    if (!selectedSpot) return;
    if (!addSignName.trim()) {
      alert("작업자 성명을 입력하세요.");
      return;
    }
    if (!addHasDrawn || !addCanvasRef.current) {
      alert("서명란에 서명해 주세요.");
      return;
    }

    setAddSaving(true);
    const dataUrl = addCanvasRef.current.toDataURL("image/png");
    const { error } = await supabase.from("tbm_spot_signatures").insert({
      spot_id: selectedSpot.id,
      worker_name: addSignName.trim(),
      signature_data: dataUrl,
    });
    setAddSaving(false);
    if (error) {
      alert("서명 추가 오류: " + error.message);
      return;
    }

    setAddSignName("");
    clearAddCanvas();
    const { data: refreshed } = await supabase
      .from("tbm_spot_logs")
      .select("*, companies(name), teams(name), tbm_spot_signatures(*)")
      .eq("id", selectedSpot.id)
      .maybeSingle();
    if (refreshed) setSelectedSpot(refreshed as SpotLogItem);
    loadAll();
  }

  return (
    <div>
      <style>{`
        .tbm-table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; width: 100%; }
        .tbm-table-scroll table { min-width: 650px; width: 100%; }
        .tbm-table-scroll th, .tbm-table-scroll td { white-space: nowrap; }
.print-modal-card { box-sizing: border-box; max-width: 820px; width: 100%; overflow: visible; padding-bottom: 24px !important; }
        .tbm-sheet-scroll { width: 100%; max-width: 100%; overflow: visible; padding-bottom: 4px; }
        .tbm-sheet-table { width: 100%; max-width: 100%; min-width: 0; border-collapse: collapse; border: 1.5px solid #334155; font-size: 12px; table-layout: fixed; box-sizing: border-box; }
        .tbm-sheet-table th, .tbm-sheet-table td { border: 1px solid #475569; padding: 6px 8px; overflow-wrap: anywhere; word-break: break-word; min-width: 0; box-sizing: border-box; }
        .tbm-sig-card { border: 1px solid #999; padding: 4px; text-align: center; width: 95px; max-width: 100%; box-sizing: border-box; }
        .tbm-sign-grid { width: 100%; border-collapse: collapse; border: 1.5px solid #334155; font-size: 11.5px; text-align: center; table-layout: fixed; box-sizing: border-box; }
        .tbm-sign-grid th, .tbm-sign-grid td { border: 1px solid #475569; padding: 4px; }
        @media (max-width: 640px) {
          .print-modal-wrapper { padding: 6px !important; }
          .print-modal-card { padding: 8px !important; border-radius: 10px !important; width: 100% !important; }
          .tbm-sheet-table { font-size: 9px; line-height: 1.3; }
          .tbm-sheet-table th, .tbm-sheet-table td { padding: 3px 4px; }
          .tbm-sheet-title { font-size: 13px !important; padding: 6px 4px !important; }
          .tbm-sheet-label { width: 54px !important; font-size: 8.5px !important; }
          .tbm-sheet-img { width: 100% !important; max-width: 100% !important; height: auto !important; max-height: 140px !important; object-fit: contain; display: block; margin: 0 auto; }
          .tbm-sig-card { width: calc((100% - 12px) / 3) !important; min-width: 0; padding: 2px; }
          .tbm-sig-card img { height: 30px !important; }
          .tbm-sig-card div { font-size: 9px !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .tbm-sign-grid { font-size: 8.5px !important; }
          .tbm-sign-grid td { height: 24px !important; padding: 2px !important; }
          .tbm-sign-grid img { max-height: 18px !important; }
        }
        @page { size: A4 portrait; margin: 10mm; }
        @media print {
          html, body { height: auto !important; overflow: visible !important; background: #fff !important; margin: 0 !important; padding: 0 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none !important; }
          .print-modal-wrapper { position: static !important; inset: auto !important; overflow: visible !important; background: none !important; padding: 0 !important; }
          .print-modal-card { box-shadow: none !important; border: none !important; max-width: 100% !important; width: 100% !important; margin: 0 !important; padding: 0 !important; }
          .tbm-sheet-scroll { overflow: visible !important; }
          .tbm-sheet-table { font-size: 12px !important; }
          .tbm-sheet-table th, .tbm-sheet-table td { padding: 6px 8px !important; }
          .tbm-sheet-title { font-size: 18px !important; }
          .tbm-sheet-label { width: 115px !important; }
          .tbm-sig-card { width: 95px !important; padding: 4px !important; }
        }
      `}</style>

      <header className="topbar no-print">
        <div className="brand">
          DOSCO TBM SYSTEM
          <small>TBM 실시 현황 (라인별 정기 · 수시 통합)</small>
        </div>
        <nav className="nav">
          <Link href="/tbm-main">← TBM 메뉴</Link>
          <Link href="/">전체 홈</Link>
          <Link href="/tbm/regular">라인별 정기 TBM</Link>
          <Link href="/tbm/spot">수시 TBM 작성</Link>
          <Link href="/leader">조장 등록</Link>
        </nav>
      </header>

      <main className="shell no-print">
        <div className="pagehead">
          <div>
            <h1>TBM 실시 현황</h1>
            <div className="muted">
              라인별 정기 TBM(조별 통합)과 수시 작업 TBM(R/C·정비) 기록을 확인하고 A4 위험예지일지를 출력할 수 있습니다.
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/tbm/regular" className="btn">
              + 라인별 정기 TBM 등록
            </Link>
            <Link href="/tbm/spot" className="btn" style={{ background: "#0f766e", borderColor: "#0f766e" }}>
              + 수시 작업 TBM 작성
            </Link>
            <button className="btn secondary" onClick={loadAll}>
              새로고침
            </button>
          </div>
        </div>

        {/* 라인별 정기 TBM 조별 실시·미실시 현황판 */}
        {tab !== "spot" && weeksList.length > 0 && (
          <div className="card section" style={{ borderLeft: "4px solid #dc2626" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div>
                <h2 style={{ margin: 0 }}>📊 라인별 정기 TBM 조별 실시 · 미실시 현황판</h2>
                <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                  조장 TBM 등록(사진·위험요인)과 작업자 안전수칙 체크·서명이 완료되어야 <b>실시완료</b>로 집계됩니다.
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <select
                  value={checkWeekId}
                  onChange={(e) => setCheckWeekId(e.target.value)}
                  style={{ minWidth: 210, fontWeight: "bold" }}
                >
                  {weeksList.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.week_label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setOnlyUnfinished((prev) => !prev)}
                  style={{
                    background: onlyUnfinished ? "#fee2e2" : "#fff",
                    color: onlyUnfinished ? "#b91c1c" : "#1e293b",
                    borderColor: onlyUnfinished ? "#fca5a5" : "#cbd5e1",
                    fontWeight: "bold",
                  }}
                >
                  {onlyUnfinished
                    ? "전체 조 보기"
                    : `미실시·미완만 보기 (${missingTeamCount + partialTeamCount})`}
                </button>

                <button
                  type="button"
                  className="btn"
                  style={{ background: "#1e3a8a", borderColor: "#1e3a8a" }}
                  onClick={copyMissingTeamsNotice}
                >
                  카톡방 미실시 안내 복사
                </button>
              </div>
            </div>

            {missingCopyMsg && (
              <div
                style={{
                  background: "#f0fdf4",
                  border: "1px solid #86efac",
                  color: "#15803d",
                  padding: "8px 12px",
                  borderRadius: 8,
                  fontSize: 13,
                  marginBottom: 12,
                  fontWeight: 600,
                }}
              >
                {missingCopyMsg}
              </div>
            )}

            {/* 요약 배지 */}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14, fontSize: 13 }}>
              <span className="pill" style={{ background: "#f1f5f9", color: "#334155", fontWeight: "bold" }}>
                전체 대상: {totalTeamCount}개 조
              </span>
              <span className="pill ok" style={{ fontWeight: "bold" }}>
                실시완료: {doneTeamCount}개 조
              </span>
              <span className="pill" style={{ background: "#fef3c7", color: "#92400e", fontWeight: "bold" }}>
                일부미완(조장 또는 서명 누락): {partialTeamCount}개 조
              </span>
              <span className="pill" style={{ background: "#fee2e2", color: "#b91c1c", fontWeight: "bold" }}>
                미실시: {missingTeamCount}개 조
              </span>
            </div>

            {/* 업체별 조 상태 그리드 */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 10 }}>
              {companyStatusList.map((comp) => {
                const visibleTeams = onlyUnfinished
                  ? comp.teams.filter((t) => t.status !== "done")
                  : comp.teams;
                if (visibleTeams.length === 0) return null;

                const compDoneCount = comp.teams.filter((t) => t.status === "done").length;

                return (
                  <div
                    key={comp.id}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: 10,
                      padding: 12,
                      background: "#f8fafc",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 8,
                        paddingBottom: 6,
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <b style={{ fontSize: 14, color: "#0f172a" }}>{comp.name}</b>
                      <span style={{ fontSize: 12, color: "#475569", fontWeight: 600 }}>
                        완료 {compDoneCount}/{comp.teams.length}
                      </span>
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {visibleTeams.map((t) => {
                        const isDone = t.status === "done";
                        const isPartial = t.status === "partial";
                        const bg = isDone ? "#dcfce7" : isPartial ? "#fef3c7" : "#fee2e2";
                        const border = isDone ? "#86efac" : isPartial ? "#fcd34d" : "#fca5a5";
                        const color = isDone ? "#166534" : isPartial ? "#92400e" : "#b91c1c";

                        const subLabel = isDone
                          ? `완료(${t.workerCount}명)`
                          : isPartial
                          ? `${t.hasLeader ? "서명0명" : "조장미등록"}`
                          : "미실시";

                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              if (t.mergedItem) openRegularModal(t.mergedItem);
                            }}
                            title={
                              t.mergedItem
                                ? "클릭하면 상세 위험예지(TBM) 일지를 확인할 수 있습니다"
                                : "아직 제출된 기록이 없습니다"
                            }
                            style={{
                              background: bg,
                              border: `1px solid ${border}`,
                              color,
                              borderRadius: 8,
                              padding: "5px 9px",
                              fontSize: 12.5,
                              fontWeight: 700,
                              cursor: t.mergedItem ? "pointer" : "default",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
<span>{formatShiftTeamName(t.name)}</span>
                            <span style={{ fontSize: 11, fontWeight: 500, opacity: 0.9 }}>
                              · {subLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 필터 탭 */}
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <button
            className="btn secondary"
            onClick={() => setTab("all")}
            style={{
              background: tab === "all" ? "#1e3a8a" : "#fff",
              color: tab === "all" ? "#fff" : "#1e293b",
              fontWeight: "bold",
            }}
          >
            전체 보기
          </button>
          <button
            className="btn secondary"
            onClick={() => setTab("regular")}
            style={{
              background: tab === "regular" ? "#2563eb" : "#fff",
              color: tab === "regular" ? "#fff" : "#1e293b",
              fontWeight: "bold",
            }}
          >
            📋 라인별 정기 TBM ({regularItems.length})
          </button>
          <button
            className="btn secondary"
            onClick={() => setTab("spot")}
            style={{
              background: tab === "spot" ? "#0f766e" : "#fff",
              color: tab === "spot" ? "#fff" : "#1e293b",
              fontWeight: "bold",
            }}
          >
            🛠️ 수시 작업 TBM ({spotItems.length})
          </button>
        </div>

        {/* 1. 라인별 정기 TBM 조별 통합 현황 */}
        {(tab === "all" || tab === "regular") && (
          <div className="card section">
            <h2>📋 라인별 정기 TBM 실시 현황 (조별 통합)</h2>

            <div style={{ margin: "12px 0 16px" }}>
              <select
                value={selectedRegularWeekId}
                onChange={(e) => {
                  setSelectedRegularWeekId(e.target.value);
                  setRegularPage(1);
                }}
                style={{ width: "100%", maxWidth: 520, fontWeight: "bold" }}
              >
                <option value="all">전체 (모든 주차 라인별 정기 TBM)</option>
                {weeksList.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.week_label}
                  </option>
                ))}
              </select>
            </div>

            <div className="tablewrap tbm-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>실시 주차 · 일시</th>
                    <th>업체명</th>
                    <th>소속 조</th>
                    <th>조장 일지·사진</th>
                    <th>작업자 서명 인원</th>
                    <th>상세 / 일지출력</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="empty">
                        불러오는 중...
                      </td>
                    </tr>
                  ) : pagedRegularItems.length > 0 ? (
                    pagedRegularItems.map((item) => {
                      const tbmIso =
                        item.leaderSubmission?.submitted_at || item.workers[0]?.acknowledged_at;
                      return (
                        <tr key={item.key}>
                          <td>
                            <div>{item.weekLabel}</div>
                            <small className="muted" style={{ fontSize: 12 }}>
                              {formatTbmDateTime(tbmIso)}
                            </small>
                          </td>
                          <td>
                            <b>{item.companyName}</b>
                          </td>
                          <td>{item.teamName}</td>
                          <td>
                            {item.leaderSubmission ? (
                              <span className="pill ok">
                                등록완료 ({item.leaderSubmission.leader_name})
                              </span>
                            ) : (
                              <span className="pill wait">조장 미등록</span>
                            )}
                          </td>
                          <td>
                            <span className="pill" style={{ background: "#eff6ff", color: "#1d4ed8" }}>
                              {item.workers.length}명 서명완료
                            </span>
                          </td>
<td>
                            <div style={{ display: "flex", gap: 6, flexWrap: "nowrap" }}>
                              <button
                                type="button"
                                className="btn secondary"
                                onClick={() => openRegularModal(item)}
                              >
                                상세 / 일지출력
                              </button>
                              <button
                                type="button"
                                className="btn"
                                style={{
                                  background: "#fee500",
                                  borderColor: "#eab308",
                                  color: "#191919",
                                  fontWeight: 700,
                                }}
                                onClick={() => openRegularSharePopup(item)}
                              >
                                📲 QR·카톡공유
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="empty">
                        라인별 정기 TBM 기록이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {!loading && totalRegularPages > 1 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 6,
                  marginTop: 16,
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  className="btn secondary"
                  disabled={currentRegularPage === 1}
                  onClick={() => setRegularPage(Math.max(1, currentRegularPage - 1))}
                  style={{
                    padding: "6px 12px",
                    fontSize: 13,
                    opacity: currentRegularPage === 1 ? 0.5 : 1,
                  }}
                >
                  이전
                </button>
                {Array.from({ length: totalRegularPages }, (_, idx) => idx + 1).map((pageNum) => {
                  const isActive = pageNum === currentRegularPage;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      className={isActive ? "btn" : "btn secondary"}
                      onClick={() => setRegularPage(pageNum)}
                      style={{
                        padding: "6px 12px",
                        fontSize: 13,
                        minWidth: 36,
                        fontWeight: isActive ? "bold" : "normal",
                      }}
                    >
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="btn secondary"
                  disabled={currentRegularPage === totalRegularPages}
                  onClick={() => setRegularPage(Math.min(totalRegularPages, currentRegularPage + 1))}
                  style={{
                    padding: "6px 12px",
                    fontSize: 13,
                    opacity: currentRegularPage === totalRegularPages ? 0.5 : 1,
                  }}
                >
                  다음
                </button>
              </div>
            )}
          </div>
        )}

        {/* 2. 수시 작업 TBM 목록 */}
        {(tab === "all" || tab === "spot") && (
          <div className="card section">
            <h2>🛠️ 수시 작업 TBM 현황 (R/C · 정비 · 돌발작업)</h2>
            <div className="tablewrap tbm-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>작업일자</th>
                    <th>구분</th>
                    <th>업체명 / 조</th>
                    <th>작업명</th>
                    <th>책임자</th>
                    <th>참여 서명</th>
                    <th>상세 / 서명추가</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="empty">
                        불러오는 중...
                      </td>
                    </tr>
                  ) : pagedSpotItems.length > 0 ? (
                    pagedSpotItems.map((item) => (
                      <tr key={item.id}>
                        <td>{item.work_date}</td>
                        <td>
                          <span className="pill" style={{ background: "#ccfbf1", color: "#0f766e" }}>
                            {item.work_category}
                          </span>
                        </td>
                        <td>
                          <b>{item.companies?.name || "-"}</b> / {item.teams?.name || "-"}
                        </td>
                        <td>{item.work_title}</td>
                        <td>{item.leader_name}</td>
                        <td>
                          <span className="pill ok">
                            {(item.tbm_spot_signatures || []).length}명 서명
                          </span>
                        </td>
                        <td>
                          <button className="btn secondary" onClick={() => openSpotModal(item)}>
                            상세 / 서명·출력
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="empty">
                        등록된 수시 작업 TBM이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {!loading && totalSpotPages > 1 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 6,
                  marginTop: 16,
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  className="btn secondary"
                  disabled={currentSpotPage === 1}
                  onClick={() => setSpotPage(Math.max(1, currentSpotPage - 1))}
                  style={{
                    padding: "6px 12px",
                    fontSize: 13,
                    opacity: currentSpotPage === 1 ? 0.5 : 1,
                  }}
                >
                  이전
                </button>
                {Array.from({ length: totalSpotPages }, (_, idx) => idx + 1).map((pageNum) => {
                  const isActive = pageNum === currentSpotPage;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      className={isActive ? "btn" : "btn secondary"}
                      onClick={() => setSpotPage(pageNum)}
                      style={{
                        padding: "6px 12px",
                        fontSize: 13,
                        minWidth: 36,
                        fontWeight: isActive ? "bold" : "normal",
                      }}
                    >
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="btn secondary"
                  disabled={currentSpotPage === totalSpotPages}
                  onClick={() => setSpotPage(Math.min(totalSpotPages, currentSpotPage + 1))}
                  style={{
                    padding: "6px 12px",
                    fontSize: 13,
                    opacity: currentSpotPage === totalSpotPages ? 0.5 : 1,
                  }}
                >
                  다음
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ================= 수시 작업 TBM 상세 및 A4 출력 / 서명추가 모달 ================= */}
      {selectedSpot && (
        <div
          className="print-modal-wrapper"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 999,
            overflowY: "auto",
            padding: 16,
          }}
        >
          <div className="card print-modal-card" style={{ maxWidth: 820, margin: "0 auto", background: "#fff" }}>
            <div
              className="no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
                paddingBottom: 10,
                borderBottom: "1px solid #ddd",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn" onClick={() => window.print()}>
                  A4 인쇄 / PDF 저장
                </button>
                <button className="btn secondary" onClick={() => copySpotShareLink(selectedSpot.id)}>
                  동료 서명 링크 복사 (카톡방 공유)
                </button>
              </div>
              <button className="btn secondary" onClick={() => setSelectedSpot(null)}>
                닫기
              </button>
            </div>

            {copyMsg && (
              <div
                className="no-print"
                style={{
                  background: "#f0fdf4",
                  border: "1px solid #86efac",
                  color: "#15803d",
                  padding: "8px 12px",
                  borderRadius: 8,
                  fontSize: 13,
                  marginBottom: 12,
                }}
              >
                {copyMsg}
              </div>
            )}

            <div className="tbm-sheet-scroll">
              <table className="tbm-sheet-table">
                <tbody>
                  <tr>
                    <th
                      colSpan={4}
                      className="tbm-sheet-title"
                      style={{ fontSize: 18, padding: 10, background: "#f3f4f6" }}
                    >
                      수 시 작 업 T B M 일 지 ({selectedSpot.work_category})
                    </th>
                  </tr>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f9fafb", width: 115 }}>
                      작업일자
                    </th>
                    <td>{selectedSpot.work_date}</td>
                    <th className="tbm-sheet-label" style={{ background: "#f9fafb", width: 115 }}>
                      업체명 / 조
                    </th>
                    <td>
                      {selectedSpot.companies?.name} / {selectedSpot.teams?.name}
                    </td>
                  </tr>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f9fafb" }}>
                      작업명
                    </th>
                    <td>{selectedSpot.work_title}</td>
                    <th className="tbm-sheet-label" style={{ background: "#f9fafb" }}>
                      작업책임자
                    </th>
                    <td>{selectedSpot.leader_name}</td>
                  </tr>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f9fafb" }}>
                      건강·보호구
                    </th>
                    <td colSpan={3}>{selectedSpot.health_status || "-"}</td>
                  </tr>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f9fafb" }}>
                      유해·위험요인
                    </th>
                    <td colSpan={3} style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                      {selectedSpot.hazard_factors || "-"}
                    </td>
                  </tr>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f9fafb" }}>
                      안전대책
                    </th>
                    <td colSpan={3} style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                      {selectedSpot.safety_measures || "-"}
                    </td>
                  </tr>
                  {(detailPhotoUrls.length > 0 || detailPhotoUrl) && (
                    <tr>
                      <th className="tbm-sheet-label" style={{ background: "#f9fafb" }}>
                        현장 실시 사진
                        {detailPhotoUrls.length > 1 ? ` (${detailPhotoUrls.length}장)` : ""}
                      </th>
                      <td colSpan={3} style={{ padding: 8, textAlign: "center" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                          {(detailPhotoUrls.length > 0 ? detailPhotoUrls : [detailPhotoUrl]).map((pUrl, idx) => (
                            <img
                              key={idx}
                              src={pUrl}
                              alt={`현장 TBM 사진 ${idx + 1}`}
                              className="tbm-sheet-img"
                              style={{
                                maxHeight: 220,
                                maxWidth: detailPhotoUrls.length > 1 ? "48%" : "100%",
                                objectFit: "contain",
                                border: "1px solid #ccc",
                              }}
                            />
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f9fafb" }}>
                      참여자 서명
                      <br />({(selectedSpot.tbm_spot_signatures || []).length}명)
                    </th>
                    <td colSpan={3} style={{ padding: 8 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {(selectedSpot.tbm_spot_signatures || []).map((sig) => (
                          <div key={sig.id} className="tbm-sig-card">
                            <img
                              src={sig.signature_data}
                              alt="서명"
                              style={{ width: "100%", height: 38, objectFit: "contain" }}
                            />
                            <div style={{ fontSize: 11, fontWeight: "bold" }}>{sig.worker_name}</div>
                          </div>
                        ))}
                        {(selectedSpot.tbm_spot_signatures || []).length === 0 && (
                          <span className="muted">등록된 참여자 서명이 없습니다.</span>
                        )}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 현장에서 즉시 추가 서명 */}
            <div
              className="no-print"
              style={{
                marginTop: 16,
                padding: 12,
                border: "1px solid #cbd5e1",
                borderRadius: 8,
                background: "#f8fafc",
              }}
            >
              <div style={{ fontWeight: "bold", fontSize: 13.5, marginBottom: 8 }}>
                + 이 기기에서 참여자 서명 추가하기
              </div>
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input
                  className="input"
                  placeholder="추가할 작업자 성명"
                  value={addSignName}
                  onChange={(e) => setAddSignName(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button type="button" className="btn secondary" onClick={clearAddCanvas}>
                  지우기
                </button>
              </div>
              <div style={{ border: "2px dashed #cbd5e1", borderRadius: 8, background: "#fff", marginBottom: 8 }}>
                <canvas
                  ref={addCanvasRef}
                  width={360}
                  height={110}
                  style={{ width: "100%", height: 110, touchAction: "none", display: "block" }}
                  onMouseDown={startAddDraw}
                  onMouseMove={moveAddDraw}
                  onMouseUp={stopAddDraw}
                  onMouseLeave={stopAddDraw}
                  onTouchStart={startAddDraw}
                  onTouchMove={moveAddDraw}
                  onTouchEnd={stopAddDraw}
                />
              </div>
              <button
                type="button"
                className="btn"
                style={{ width: "100%" }}
                onClick={submitExtraSpotSignature}
                disabled={addSaving}
              >
                {addSaving ? "등록 중..." : "서명 추가 등록"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 라인별 정기 TBM (현장 위험예지 TBM 일지) A4 출력 모달 ================= */}
      {selectedRegular && (
        <div
          className="print-modal-wrapper"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 999,
            overflowY: "auto",
            padding: 16,
          }}
        >
          <div className="card print-modal-card" style={{ maxWidth: 820, margin: "0 auto", background: "#fff" }}>
<div
              className="no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
                paddingBottom: 10,
                borderBottom: "1px solid #ddd",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn" onClick={() => window.print()}>
                  A4 인쇄 / PDF 저장
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{
                    background: "#fee500",
                    borderColor: "#eab308",
                    color: "#191919",
                    fontWeight: 700,
                  }}
                  onClick={() => openRegularSharePopup(selectedRegular)}
                >
                  📲 QR·카톡공유
                </button>
              </div>
              <button className="btn secondary" onClick={() => setSelectedRegular(null)}>
                닫기
              </button>
            </div>

<div className="tbm-sheet-scroll">
              <style>{`
                .tbm-approval-box {
                  width: 180px !important;
                  min-width: 180px !important;
                  max-width: 180px !important;
                  table-layout: fixed !important;
                  border-collapse: collapse !important;
                  margin: 0 !important;
                  flex-shrink: 0 !important;
                }
                .tbm-approval-box th,
                .tbm-approval-box td {
                  border: 1px solid #475569 !important;
                  text-align: center !important;
                  vertical-align: middle !important;
                  padding: 3px 2px !important;
                  font-size: 10.5px !important;
                  line-height: 1.2 !important;
                }
                .tbm-approval-box .app-label {
                  width: 24px !important;
                  background: #f1f5f9 !important;
                }
                .tbm-approval-box .app-col {
                  width: 52px !important;
                  background: #f1f5f9 !important;
                }
                .tbm-approval-box .app-sign {
                  width: 52px !important;
                  height: 36px !important;
                  background: #ffffff !important;
                }
                @media screen and (max-width: 640px) {
                  .tbm-approval-box {
                    width: 124px !important;
                    min-width: 124px !important;
                    max-width: 124px !important;
                  }
                  .tbm-approval-box th,
                  .tbm-approval-box td {
                    font-size: 8px !important;
                    padding: 2px 1px !important;
                  }
                  .tbm-approval-box .app-label {
                    width: 16px !important;
                  }
                  .tbm-approval-box .app-col,
                  .tbm-approval-box .app-sign {
                    width: 36px !important;
                  }
                  .tbm-approval-box .app-sign {
                    height: 24px !important;
                  }
                }
              `}</style>

              {/* 상단 제목 + 우측 결재란 */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 10,
                  paddingBottom: 8,
                  borderBottom: "2px solid #1e293b",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2
                    className="tbm-sheet-title"
                    style={{
                      margin: 0,
                      fontSize: 20,
                      fontWeight: 900,
                      letterSpacing: 1.5,
                      color: "#0f172a",
                      wordBreak: "keep-all",
                    }}
                  >
                    현 장 위 험 예 지 (T B M) 일 지
                  </h2>
                  <div style={{ fontSize: 11.5, color: "#475569", marginTop: 4, wordBreak: "keep-all" }}>
                    작업 전 유해·위험요인 파악 및 공정별 중점 안전수칙 준수 확인
                  </div>
                </div>

                <table className="tbm-approval-box">
                  <tbody>
                    <tr>
                      <th rowSpan={2} className="app-label">
                        결
                        <br />
                        재
                      </th>
                      <th className="app-col">담당</th>
                      <th className="app-col">검토</th>
                      <th className="app-col">확인</th>
                    </tr>
                    <tr>
                      <td className="app-sign" />
                      <td className="app-sign" />
                      <td className="app-sign" />
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 기본정보 및 위험예지 내용 표 */}
              <table className="tbm-sheet-table" style={{ marginBottom: 8 }}>
                <tbody>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f1f5f9", width: 115 }}>
                      실시 주차
                    </th>
                    <td>{selectedRegular.weekLabel}</td>
                    <th className="tbm-sheet-label" style={{ background: "#f1f5f9", width: 115 }}>
                      실시 일시
                    </th>
                    <td>
                      {formatTbmDateTime(
                        selectedRegular.leaderSubmission?.submitted_at ||
                          selectedRegular.workers[0]?.acknowledged_at
                      )}
                    </td>
                  </tr>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f1f5f9" }}>
                      업체명
                    </th>
                    <td>
                      <b>{selectedRegular.companyName}</b>
                    </td>
                    <th className="tbm-sheet-label" style={{ background: "#f1f5f9" }}>
                      소속 조 (라인)
                    </th>
                    <td>
                      <b>{selectedRegular.teamName}</b>
                    </td>
                  </tr>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f1f5f9" }}>
                      조장 (실시자)
                    </th>
                    <td>
                      {selectedRegular.leaderSubmission
                        ? `${selectedRegular.leaderSubmission.leader_name} (등록완료)`
                        : "미등록"}
                    </td>
                    <th className="tbm-sheet-label" style={{ background: "#f1f5f9" }}>
                      건강·보호구 상태
                    </th>
                    <td>{selectedRegular.leaderSubmission?.health_status || "-"}</td>
                  </tr>
                  {selectedRegular.topic && selectedRegular.topic !== "-" && (
                    <tr>
                      <th className="tbm-sheet-label" style={{ background: "#f1f5f9" }}>
                        금주 강조 포인트
                      </th>
                      <td colSpan={3}>{selectedRegular.topic}</td>
                    </tr>
                  )}
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f1f5f9" }}>
                      금일 주요 작업 및
                      <br />
                      위험요인·안전대책
                    </th>
                    <td colSpan={3} style={{ whiteSpace: "pre-wrap", lineHeight: 1.55, minHeight: 54 }}>
                      {selectedRegular.leaderSubmission?.daily_hazard || "-"}
                    </td>
                  </tr>
                  <tr>
                    <th className="tbm-sheet-label" style={{ background: "#f1f5f9" }}>
                      작업자별 확인
                      <br />
                      공정 안전수칙
                    </th>
                    <td colSpan={3} style={{ lineHeight: 1.6 }}>
                      {selectedRegular.workers.length > 0 ? (
                        selectedRegular.workers.map((w) => (
                          <div key={w.id} style={{ marginBottom: 4 }}>
                            <b>{w.worker_name}</b> :{" "}
                            {Array.isArray(w.selected_rules) && w.selected_rules.length > 0
                              ? w.selected_rules.join(" / ")
                              : "공정 안전수칙 준수 확인"}
                          </div>
                        ))
                      ) : (
                        <span className="muted">등록된 작업자 확인 내역이 없습니다.</span>
                      )}
                    </td>
                  </tr>
                  {(detailPhotoUrls.length > 0 || detailPhotoUrl) && (
                    <tr>
                      <th className="tbm-sheet-label" style={{ background: "#f1f5f9" }}>
                        현장 TBM 실시 사진
                        {detailPhotoUrls.length > 1 ? ` (${detailPhotoUrls.length}장)` : ""}
                      </th>
                      <td colSpan={3} style={{ padding: 8, textAlign: "center" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                          {(detailPhotoUrls.length > 0 ? detailPhotoUrls : [detailPhotoUrl]).map(
                            (pUrl, idx) => (
                              <img
                                key={idx}
                                src={pUrl}
                                alt={`현장 TBM 사진 ${idx + 1}`}
                                className="tbm-sheet-img"
                                style={{
                                  maxHeight: 210,
                                  maxWidth: detailPhotoUrls.length > 1 ? "48%" : "100%",
                                  objectFit: "contain",
                                  border: "1px solid #cbd5e1",
                                }}
                              />
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div style={{ fontSize: 11.5, textAlign: "center", color: "#334155", margin: "6px 0" }}>
                위와 같이 작업 전 유해·위험요인 파악 및 공정별 중점 안전수칙 교육을 실시하고 준수할 것을 서약합니다.
              </div>

              {/* 2단 고정 격자 작업자 서명부 (최소 8칸, 9명 이상 자동 행 확장) */}
              {(() => {
                const rowCount = Math.max(4, Math.ceil(selectedRegular.workers.length / 2));
                return (
                  <table className="tbm-sign-grid">
                    <thead>
                      <tr style={{ background: "#f1f5f9" }}>
                        <th style={{ width: 34 }}>번호</th>
                        <th>작업자 성명</th>
                        <th>본인 서명</th>
                        <th style={{ width: 34 }}>번호</th>
                        <th>작업자 성명</th>
                        <th>본인 서명</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: rowCount }, (_, rIdx) => {
                        const leftW = selectedRegular.workers[rIdx];
                        const rightW = selectedRegular.workers[rIdx + rowCount];
                        return (
                          <tr key={rIdx}>
                            <td>{rIdx + 1}</td>
                            <td style={{ fontWeight: leftW ? 700 : 400 }}>
                              {leftW?.worker_name || ""}
                            </td>
                            <td style={{ height: 32 }}>
                              {leftW?.signature_data ? (
                                <img
                                  src={leftW.signature_data}
                                  alt="서명"
                                  style={{ maxHeight: 26, maxWidth: "100%", objectFit: "contain" }}
                                />
                              ) : leftW ? (
                                "서명완료"
                              ) : (
                                ""
                              )}
                            </td>
                            <td>{rIdx + 1 + rowCount}</td>
                            <td style={{ fontWeight: rightW ? 700 : 400 }}>
                              {rightW?.worker_name || ""}
                            </td>
                            <td style={{ height: 32 }}>
                              {rightW?.signature_data ? (
                                <img
                                  src={rightW.signature_data}
                                  alt="서명"
                                  style={{ maxHeight: 26, maxWidth: "100%", objectFit: "contain" }}
                                />
                              ) : rightW ? (
                                "서명완료"
                              ) : (
                                ""
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
})()}
            </div>
          </div>
        </div>
      )}

      {/* ================= 정기 TBM QR 코드 · 카톡 공유 팝업 ================= */}
      {shareModal && (
        <div
          className="no-print"
          onClick={() => setShareModal(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.75)",
            zIndex: 1100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 14,
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 460,
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#ffffff",
              borderRadius: 16,
              padding: 20,
              textAlign: "center",
            }}
          >
            <span className="pill ok" style={{ fontSize: 12, marginBottom: 6 }}>
              작업자 안전수칙 체크 · 서명 공유
            </span>
            <h2 style={{ margin: "6px 0 4px", fontSize: 18 }}>
              {shareModal.companyName} · {shareModal.teamName}
            </h2>
            <div className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
              {shareModal.dateTimeText} · 조장 {shareModal.leaderName}
            </div>

            {shareModal.qrDataUrl && (
              <div
                style={{
                  display: "inline-block",
                  padding: 10,
                  borderRadius: 12,
                  border: "2px solid #cbd5e1",
                  background: "#ffffff",
                  marginBottom: 10,
                }}
              >
                <img
                  src={shareModal.qrDataUrl}
                  alt="TBM 작업자 서명 QR코드"
                  style={{ width: 190, height: 190, display: "block" }}
                />
              </div>
            )}

            <p style={{ fontSize: 12.5, color: "#334155", margin: "0 0 12px 0", lineHeight: 1.5 }}>
              현장 작업자들이 위 <b>QR코드를 스캔</b>하거나 아래 <b>카톡·링크</b>로 접속하면 공정 안전수칙 체크 및 본인 서명을 바로 완료할 수 있습니다.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button
                type="button"
                className="btn"
                style={{
                  width: "100%",
                  padding: "12px",
                  background: "#fee500",
                  borderColor: "#eab308",
                  color: "#191919",
                  fontWeight: 800,
                }}
                onClick={shareRegularToKakaoOrMobile}
              >
                💬 카카오톡 / 문자로 서명 링크 뿌리기
              </button>

              <button
                type="button"
                className="btn"
                style={{
                  width: "100%",
                  padding: "11px",
                  background: "#1d4ed8",
                  borderColor: "#1d4ed8",
                  fontWeight: 700,
                }}
                onClick={copyRegularShareUrl}
              >
                📋 서명 페이지 URL 복사
              </button>

              <Link
                href={shareModal.shareUrl}
                className="btn secondary"
                style={{
                  width: "100%",
                  padding: "11px",
                  textAlign: "center",
                  textDecoration: "none",
                  fontWeight: 700,
                  background: "#f0fdf4",
                  borderColor: "#86efac",
                  color: "#15803d",
                }}
              >
                ✍️ 이 기기에서 바로 작업자 서명받기
              </Link>
            </div>

            {shareCopyMsg && (
              <div
                style={{
                  marginTop: 10,
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: "#f0fdf4",
                  border: "1px solid #86efac",
                  color: "#15803d",
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                {shareCopyMsg}
              </div>
            )}

            <button
              type="button"
              className="btn secondary"
              style={{ width: "100%", marginTop: 12 }}
              onClick={() => setShareModal(null)}
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}