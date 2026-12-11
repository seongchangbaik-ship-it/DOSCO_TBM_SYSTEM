"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import ExcelJS from "exceljs";
import { supabase, configured } from "@/lib/supabase";

type Week = {
  id: string;
  title: string;
  topic: string;
  content: string;
  week_label: string;
  starts_at: string;
  ends_at: string;
  is_published: boolean;
  photo_paths?: string[];
};

const PROCESS_LIST = ["조관", "슬리터", "도장", "출하", "공무", "전기", "품질", "전사공통"];

function pad2Admin(n: number): string {
  return String(n).padStart(2, "0");
}

function getTodayYmdAdmin(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2Admin(d.getMonth() + 1)}-${pad2Admin(d.getDate())}`;
}

function extractDateTimePartsAdmin(iso?: string | null) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) {
    return {
      date: getTodayYmdAdmin(),
      startHour: "08",
      startMinute: "00",
      endHour: "08",
      endMinute: "15",
    };
  }
  const startH = d.getHours();
  const startM = d.getMinutes();
  const endTotal = Math.min(23 * 60 + 59, startH * 60 + startM + 15);
  const endH = Math.floor(endTotal / 60);
  const endM = endTotal % 60;

  return {
    date: `${d.getFullYear()}-${pad2Admin(d.getMonth() + 1)}-${pad2Admin(d.getDate())}`,
    startHour: pad2Admin(startH),
    startMinute: pad2Admin(startM),
    endHour: pad2Admin(endH),
    endMinute: pad2Admin(endM),
  };
}

function buildAdminEduIso(dateYmd: string, hour: string, minute: string): string {
  const [y, m, d] = dateYmd.split("-").map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  return new Date(y, m - 1, d, Number(hour) || 0, Number(minute) || 0, 0, 0).toISOString();
}

function formatAdminEduDateTime(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return `${d.getFullYear()}-${pad2Admin(d.getMonth() + 1)}-${pad2Admin(d.getDate())} ${pad2Admin(
    d.getHours()
  )}:${pad2Admin(d.getMinutes())}`;
}

export default function Admin() {
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [acks, setAcks] = useState<any[]>([]);
  const [photos, setPhotos] = useState<any[]>([]);
  const [spotLogs, setSpotLogs] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  type AdminTbmPrintEntry = {
    type: "regular" | "spot";
    data: any;
    photoUrl: string;
    photoUrls: string[];
  };

  const [detailModal, setDetailModal] = useState<AdminTbmPrintEntry | null>(null);
  const [selectedRegularKeys, setSelectedRegularKeys] = useState<string[]>([]);
  const [selectedSpotIds, setSelectedSpotIds] = useState<string[]>([]);
  const [bulkDetailModal, setBulkDetailModal] = useState<{
    type: "regular" | "spot";
    entries: AdminTbmPrintEntry[];
  } | null>(null);
  const [loadingBulkPrint, setLoadingBulkPrint] = useState(false);

  const [editRegularModal, setEditRegularModal] = useState<any | null>(null);
  const [editRegDate, setEditRegDate] = useState<string>(() => getTodayYmdAdmin());
  const [editRegStartHour, setEditRegStartHour] = useState<string>("08");
  const [editRegStartMinute, setEditRegStartMinute] = useState<string>("00");
  const [editRegEndHour, setEditRegEndHour] = useState<string>("08");
  const [editRegEndMinute, setEditRegEndMinute] = useState<string>("15");
  const [editRegLeader, setEditRegLeader] = useState<string>("");
  const [editRegHealth, setEditRegHealth] = useState<string>("이상없음");
  const [editRegHazard, setEditRegHazard] = useState<string>("");
  const [savingRegularEdit, setSavingRegularEdit] = useState<boolean>(false);

  const [processRules, setProcessRules] = useState<any[]>([]);
  const [selectedProcess, setSelectedProcess] = useState("조관");
  const [newRuleText, setNewRuleText] = useState("");
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingRuleText, setEditingRuleText] = useState("");

  const PAGE_SIZE = 5;
  const [selectedWeekId, setSelectedWeekId] = useState<string>("all");
  const [regularPage, setRegularPage] = useState<number>(1);
  const [spotPage, setSpotPage] = useState<number>(1);

  useEffect(() => {
    setRegularPage(1);
    setSelectedRegularKeys([]);
  }, [selectedWeekId]);

  const filteredAcks =
    selectedWeekId === "all" ? acks : acks.filter((a) => a.week_id === selectedWeekId);
  const filteredPhotos =
    selectedWeekId === "all" ? photos : photos.filter((p) => p.week_id === selectedWeekId);

  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginMsg, setLoginMsg] = useState("");
  const [resetSending, setResetSending] = useState(false);

  const DEFAULT_SAFETY_POINT =
    "설비 점검·정비 전 반드시 정지 및 전원 차단(LOTO)을 확인하고, 작업 전 주변 인원 안전을 살피세요.";
  const SAFETY_POINT_STORAGE_KEY = "dosco_main_safety_point";

  const [safetyPointInput, setSafetyPointInput] = useState(DEFAULT_SAFETY_POINT);
  const [safetyPointMsg, setSafetyPointMsg] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SAFETY_POINT_STORAGE_KEY);
      if (saved && saved.trim()) {
        setSafetyPointInput(saved);
      }
    } catch {
      // ignore storage read error
    }
  }, []);

async function saveSafetyPoint() {
    const trimmed = safetyPointInput.trim();
    if (!trimmed) {
      setSafetyPointMsg("전광판 및 강조 포인트에 표시할 문구를 입력해 주세요.");
      return;
    }
    try {
      window.localStorage.setItem(SAFETY_POINT_STORAGE_KEY, trimmed);
      setSafetyPointInput(trimmed);

      if (configured) {
        const { data: updatedRows, error } = await supabase
          .from("tbm_weeks")
          .update({ topic: trimmed })
          .gte("starts_at", "2026-12-07")
          .select("id");

        if (error) {
          setSafetyPointMsg("DB 저장 오류: " + error.message);
          return;
        }

        if (!updatedRows || updatedRows.length === 0) {
          const now = new Date();
          const day = now.getDay();
          const diffToMon = day === 0 ? -6 : 1 - day;
          const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
          const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
          const startsAt = `${mon.getFullYear()}-${pad2Admin(mon.getMonth() + 1)}-${pad2Admin(
            mon.getDate()
          )}`;
          const endsAt = `${sun.getFullYear()}-${pad2Admin(sun.getMonth() + 1)}-${pad2Admin(
            sun.getDate()
          )}`;
          await supabase.from("tbm_weeks").insert({
            title: "현장 위험예지(TBM)",
            topic: trimmed,
            content: "-",
            week_label: `${mon.getFullYear()}년 ${mon.getMonth() + 1}월 ${Math.ceil(
              mon.getDate() / 7
            )}주차`,
            starts_at: startsAt,
            ends_at: endsAt,
            is_published: true,
          });
        }

        await load();
      }
      setSafetyPointMsg(
        "전광판 문구 및 모든 조장·작업자 TBM 화면의 금주 현장 강조 포인트에 반영되었습니다."
      );
    } catch {
      setSafetyPointMsg("문구 저장 중 오류가 발생했습니다.");
    }
  }

  function resetSafetyPoint() {
    try {
      window.localStorage.removeItem(SAFETY_POINT_STORAGE_KEY);
    } catch {
      // ignore storage remove error
    }
    setSafetyPointInput(DEFAULT_SAFETY_POINT);
    setSafetyPointMsg("기본 안전 문구로 초기화했습니다.");
  }

  async function verifyAdmin() {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session) {
      setIsAdmin(false);
      setChecking(false);
      return;
    }

    const { data, error } = await supabase
      .from("tbm_admins")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (error || !data) {
      setIsAdmin(false);
      setLoginMsg(
        error
          ? "관리자 조회 오류: " + error.message
          : "관리자 등록 정보를 찾을 수 없습니다."
      );
    } else {
      setIsAdmin(true);
      setLoginMsg("");
    }

    setChecking(false);
  }

  useEffect(() => {
    if (!configured) {
      setChecking(false);
      return;
    }
    verifyAdmin();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setIsAdmin(false);
        setChecking(false);
      } else {
        setTimeout(() => verifyAdmin(), 0);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  async function login() {
    setLoginMsg("");
    if (!email.trim() || !password) {
      setLoginMsg("이메일과 비밀번호를 입력해 주세요.");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setLoginMsg(
        "로그인 실패: " +
          error.message +
          (error.status ? " (상태코드: " + error.status + ")" : "")
      );
      return;
    }
    await verifyAdmin();
  }

  async function sendResetEmail() {
    setLoginMsg("");
    if (!email.trim()) {
      setLoginMsg("먼저 관리자 이메일을 입력해 주세요.");
      return;
    }
    setResetSending(true);
    const redirectTo = `${window.location.origin}/auth/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (error) {
      setLoginMsg("메일 발송 실패: " + error.message);
    } else {
      setLoginMsg("비밀번호 재설정 메일을 발송했습니다. 최신 이메일을 확인해 주세요.");
    }
    setResetSending(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    setIsAdmin(false);
    setPassword("");
  }

async function load() {
    if (!configured || !isAdmin) return;

    const todayYmd = getTodayYmdAdmin();

    const [w, a, p, s, r] = await Promise.all([
      supabase
        .from("tbm_weeks")
        .select("*")
        .eq("is_published", true)
        .gte("starts_at", "2026-12-07")
        .lte("starts_at", todayYmd)
        .order("starts_at", { ascending: false }),
      supabase
        .from("tbm_acknowledgements")
        .select("*,companies(name),teams(name),tbm_weeks(week_label,topic,content,starts_at)")
        .order("acknowledged_at", { ascending: false })
        .limit(1000),
      supabase
        .from("tbm_team_submissions")
        .select("*,companies(name),teams(name),tbm_weeks(week_label,topic,content,starts_at)")
        .order("submitted_at", { ascending: false })
        .limit(500),
      supabase
        .from("tbm_spot_logs")
        .select("*,companies(name),teams(name),tbm_spot_signatures(*)")
        .order("created_at", { ascending: false })
        .limit(300),
      supabase
        .from("tbm_process_rules")
        .select("*")
        .eq("active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    const loadedWeeks = w.data || [];
    const filteredAckRows = (a.data || []).filter(
      (item: any) =>
        !item.tbm_weeks?.starts_at ||
        (item.tbm_weeks.starts_at >= "2026-12-07" && item.tbm_weeks.starts_at <= todayYmd)
    );
    const filteredSubRows = (p.data || []).filter(
      (item: any) =>
        !item.tbm_weeks?.starts_at ||
        (item.tbm_weeks.starts_at >= "2026-12-07" && item.tbm_weeks.starts_at <= todayYmd)
    );

    setWeeks(loadedWeeks);
    setAcks(filteredAckRows);
    setSpotLogs(s.data || []);
    setProcessRules(r.data || []);

    const activeWeek = loadedWeeks.find(
      (item: any) =>
        item.is_published && item.starts_at >= "2026-12-07" && item.starts_at <= todayYmd
    );
    if (activeWeek?.topic) {
      setSafetyPointInput(activeWeek.topic);
      try {
        window.localStorage.setItem(SAFETY_POINT_STORAGE_KEY, activeWeek.topic);
      } catch {
        // ignore storage write error
      }
    }

    const submissionPhotos = await Promise.all(
      filteredSubRows.map(async (item) => {
        if (!item.photo_path) return { ...item, photo_url: "" };

        const { data, error } = await supabase.storage
          .from("tbm-photos")
          .createSignedUrl(item.photo_path, 3600);

        return {
          ...item,
          photo_url: error ? "" : data?.signedUrl || "",
        };
      })
    );

    setPhotos(submissionPhotos);
  }

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin]);

  async function addProcessRule() {
    const lines = newRuleText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      alert("추가할 안전수칙 내용을 입력해 주세요.");
      return;
    }
    const currentCount = processRules.filter((r) => r.process_name === selectedProcess).length;
    const inserts = lines.map((text, idx) => ({
      process_name: selectedProcess,
      rule_text: text,
      sort_order: currentCount + idx + 1,
    }));
    const { error } = await supabase.from("tbm_process_rules").insert(inserts);
    if (error) {
      alert("수칙 추가 실패: " + error.message);
      return;
    }
    setNewRuleText("");
    load();
  }

  async function saveEditRule(id: string) {
    if (!editingRuleText.trim()) return;
    const { error } = await supabase
      .from("tbm_process_rules")
      .update({ rule_text: editingRuleText.trim() })
      .eq("id", id);
    if (error) {
      alert("수정 실패: " + error.message);
      return;
    }
    setEditingRuleId(null);
    setEditingRuleText("");
    load();
  }

  async function deleteProcessRule(id: string) {
    if (!window.confirm("이 안전수칙을 삭제하시겠습니까?")) return;
    await supabase.from("tbm_process_rules").delete().eq("id", id);
    load();
  }

  async function buildTbmPrintEntry(
    type: "regular" | "spot",
    data: any
  ): Promise<AdminTbmPrintEntry> {
    const rawPaths: string[] =
      type === "regular"
        ? Array.isArray(data.leaderSubmission?.photo_paths) &&
          data.leaderSubmission.photo_paths.length > 0
          ? data.leaderSubmission.photo_paths
          : data.leaderSubmission?.photo_path
          ? [data.leaderSubmission.photo_path]
          : []
        : Array.isArray(data.photo_paths) && data.photo_paths.length > 0
        ? data.photo_paths
        : data.photo_path
        ? [data.photo_path]
        : [];

    const photoUrls: string[] = [];
    for (let i = 0; i < rawPaths.length; i++) {
      const p = rawPaths[i];
      if (i === 0 && type === "regular" && data.leaderSubmission?.photo_url) {
        photoUrls.push(data.leaderSubmission.photo_url);
      } else if (p) {
        const { data: signed } = await supabase.storage
          .from("tbm-photos")
          .createSignedUrl(p, 3600);
        if (signed?.signedUrl) {
          photoUrls.push(signed.signedUrl);
        }
      }
    }
    const url = photoUrls[0] || "";

    return { type, data, photoUrl: url, photoUrls };
  }

  async function openAdminTbmDetail(type: "regular" | "spot", data: any) {
    const entry = await buildTbmPrintEntry(type, data);
    setDetailModal(entry);
  }

  async function openBulkTbmPrint(type: "regular" | "spot", targetList: any[]) {
    if (targetList.length === 0) {
      alert("일괄 출력할 TBM 기록을 1건 이상 선택해 주세요.");
      return;
    }
    setLoadingBulkPrint(true);
    try {
      const entries = await Promise.all(
        targetList.map((item) => buildTbmPrintEntry(type, item))
      );
      setBulkDetailModal({ type, entries });
    } finally {
      setLoadingBulkPrint(false);
    }
  }

  async function deleteSpotLog(id: string) {
    if (!window.confirm("이 수시 작업 TBM 기록을 삭제하시겠습니까?")) return;
    await supabase.from("tbm_spot_signatures").delete().eq("spot_id", id);
    const { error } = await supabase.from("tbm_spot_logs").delete().eq("id", id);
    if (error) {
      setMsg("삭제 실패: " + error.message);
      return;
    }
    if (detailModal?.type === "spot" && detailModal.data?.id === id) {
      setDetailModal(null);
    }
    setMsg("수시 작업 TBM 기록이 삭제되었습니다.");
    load();
  }

  async function deleteRegularTeamRecord(item: any) {
    if (deletingKey) return;
    const confirmText =
      `[${item.weekLabel} / ${item.companyName} - ${item.teamName}] 라인별 정기 TBM 기록을 삭제하시겠습니까?\n` +
      `조장 일지·사진 및 작업자 서명(${item.workers.length}명) 기록이 삭제됩니다.`;
    if (!window.confirm(confirmText)) return;

    setDeletingKey(item.key);
    setMsg("");

    try {
      if (item.leaderSubmission?.photo_path) {
        await supabase.storage.from("tbm-photos").remove([item.leaderSubmission.photo_path]);
      }

      if (item.leaderSubmission?.id) {
        const { error: subErr } = await supabase
          .from("tbm_team_submissions")
          .delete()
          .eq("id", item.leaderSubmission.id);
        if (subErr) {
          throw new Error("조장 일지·사진 삭제 실패: " + subErr.message);
        }
      }

      const { error: ackErr } = await supabase
        .from("tbm_acknowledgements")
        .delete()
        .eq("week_id", item.weekId)
        .eq("company_id", item.companyId)
        .eq("team_id", item.teamId);

      if (ackErr) {
        throw new Error("작업자 서명 삭제 실패: " + ackErr.message);
      }

      if (detailModal?.type === "regular" && detailModal.data?.key === item.key) {
        setDetailModal(null);
      }

      setMsg(`[${item.companyName} - ${item.teamName}] 라인별 정기 TBM 기록이 삭제되었습니다.`);
      await load();
    } catch (err: any) {
      setMsg("삭제 오류: " + (err?.message || "삭제 중 문제가 발생했습니다."));
    } finally {
      setDeletingKey(null);
    }
  }

  function openEditRegularModal(item: any) {
    const rawIso =
      item.leaderSubmission?.submitted_at || item.workers?.[0]?.acknowledged_at || "";
    const parts = extractDateTimePartsAdmin(rawIso);
    setEditRegDate(parts.date);
    setEditRegStartHour(parts.startHour);
    setEditRegStartMinute(parts.startMinute);
    setEditRegEndHour(parts.endHour);
    setEditRegEndMinute(parts.endMinute);
    setEditRegLeader(item.leaderSubmission?.leader_name || "");
    setEditRegHealth(item.leaderSubmission?.health_status || "이상없음");
    setEditRegHazard(item.leaderSubmission?.daily_hazard || "");
    setEditRegularModal(item);
  }

  async function saveEditRegularRecord() {
    if (!editRegularModal || savingRegularEdit) return;
    if (!editRegDate) {
      alert("실시 일자를 선택해 주세요.");
      return;
    }
    const startTotal = Number(editRegStartHour) * 60 + Number(editRegStartMinute);
    const endTotal = Number(editRegEndHour) * 60 + Number(editRegEndMinute);
    if (endTotal < startTotal) {
      alert("종료 시간은 시작 시간 이후로 선택해 주세요.");
      return;
    }

    const newIso = buildAdminEduIso(editRegDate, editRegStartHour, editRegStartMinute);
    setSavingRegularEdit(true);
    setMsg("");

    try {
      if (editRegularModal.leaderSubmission?.id) {
        const { error: subErr } = await supabase
          .from("tbm_team_submissions")
          .update({
            submitted_at: newIso,
            leader_name:
              editRegLeader.trim() || editRegularModal.leaderSubmission.leader_name,
            health_status: editRegHealth,
            daily_hazard: editRegHazard.trim() || "특이사항 없음",
          })
          .eq("id", editRegularModal.leaderSubmission.id);

        if (subErr) {
          throw new Error("조장 기록 수정 실패: " + subErr.message);
        }
      }

      if (editRegularModal.workers && editRegularModal.workers.length > 0) {
        const completedIds = editRegularModal.workers
          .filter((w: any) => w.acknowledged_at || w.status === "완료")
          .map((w: any) => w.id);

        if (completedIds.length > 0) {
          const { error: ackErr } = await supabase
            .from("tbm_acknowledgements")
            .update({ acknowledged_at: newIso })
            .in("id", completedIds);

          if (ackErr) {
            throw new Error("작업자 서명 일시 수정 실패: " + ackErr.message);
          }
        }
      }

      const targetLabel = `${editRegularModal.companyName} - ${editRegularModal.teamName}`;
      setEditRegularModal(null);
      setMsg(
        `[${targetLabel}] TBM 일시(${editRegDate} ${editRegStartHour}:${editRegStartMinute}~${editRegEndHour}:${editRegEndMinute}) 및 내용이 수정되었습니다.`
      );
      await load();
    } catch (err: any) {
      alert("수정 오류: " + (err?.message || "저장 중 문제가 발생했습니다."));
    } finally {
      setSavingRegularEdit(false);
    }
  }

  async function qr() {
    const { data: companiesData } = await supabase
      .from("companies")
      .select("id, name")
      .eq("active", true)
      .order("name");
    const { data: teamsData } = await supabase
      .from("teams")
      .select("id, name, company_id")
      .eq("active", true)
      .order("name");

    if (!companiesData || !teamsData) {
      alert("업체 또는 조 정보를 불러오지 못했습니다.");
      return;
    }

    const companyOrder = ["동아스틸", "다인스틸", "나로스틸", "세현스틸", "에스로지스"];
    companiesData.sort((a, b) => companyOrder.indexOf(a.name) - companyOrder.indexOf(b.name));

const teamOrder: Record<string, string[]> = {
      동아스틸: ["1공장 전기파트", "2공장 전기파트", "품질파트", "기타부서"],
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

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("라인별 TBM QR코드");
    ws.columns = [{ width: 25 }, { width: 35 }, { width: 25 }, { width: 35 }];

    let row = 1;
    let col = 1;

    for (const company of companiesData) {
      const order = teamOrder[company.name] || [];
      const companyTeams = teamsData
        .filter((t) => t.company_id === company.id)
        .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));

      for (const team of companyTeams) {
        const url = `${window.location.origin}/tbm?c=${company.id}&t=${team.id}`;
        const dataUrl = await QRCode.toDataURL(url, { width: 200, margin: 2 });
        const base64 = dataUrl.split(",")[1];
        const imageId = wb.addImage({ base64, extension: "png" });

        if (col > 3) {
          row += 10;
          col = 1;
        }

        ws.getCell(row, col).value = `${company.name} - ${team.name}`;
        ws.getCell(row, col).font = { bold: true, size: 14 };
        ws.getCell(row, col).alignment = { horizontal: "center" };

        ws.addImage(imageId, {
          tl: { col: col - 1, row: row },
          ext: { width: 160, height: 160 },
        });

        col += 2;
      }
    }

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = "DOSCO_라인별_TBM_QR코드.xlsx";
    link.click();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  }

  async function excel() {
    const wb = new ExcelJS.Workbook();
    const dateStr = new Date().toISOString().slice(0, 10);

    const ackSheet = wb.addWorksheet("작업자별 서명 현황");
    ackSheet.columns = [
      { header: "실시 주차", key: "week", width: 16 },
      { header: "업체명", key: "company", width: 16 },
      { header: "소속 조", key: "team", width: 14 },
      { header: "작업자 성명", key: "name", width: 14 },
      { header: "체크한 공정 안전수칙", key: "rules", width: 45 },
      { header: "확인 일시", key: "date", width: 22 },
      { header: "작업자 서명", key: "sig", width: 22 },
    ];

    for (const a of acks) {
      const rulesText =
        Array.isArray(a.selected_rules) && a.selected_rules.length > 0
          ? a.selected_rules.join(" / ")
          : "-";
      const row = ackSheet.addRow({
        week: a.tbm_weeks?.week_label || "",
        company: a.companies?.name || "",
        team: a.teams?.name || "",
        name: a.worker_name || "",
        rules: rulesText,
        date: a.acknowledged_at ? new Date(a.acknowledged_at).toLocaleString("ko-KR") : "-",
        sig: "",
      });
      row.getCell(5).alignment = { wrapText: true, vertical: "middle" };

      if (a.signature_data) {
        row.height = 42;
        try {
          const base64 = a.signature_data.split(",")[1];
          const imageId = wb.addImage({ base64, extension: "png" });
          ackSheet.addImage(imageId, {
            tl: { col: 6, row: row.number - 1 },
            ext: { width: 90, height: 40 },
          });
        } catch {
          row.getCell(7).value = "서명오류";
        }
      } else {
        row.getCell(7).value = "서명없음";
      }
    }

    const photoSheet = wb.addWorksheet("라인별 TBM 일지");
    photoSheet.columns = [
      { header: "실시 주차", key: "week", width: 16 },
      { header: "업체명 / 조", key: "team", width: 22 },
      { header: "조장 (실시자)", key: "leader", width: 15 },
      { header: "실시 일시", key: "date", width: 22 },
      { header: "작업자 건강상태", key: "health", width: 18 },
      { header: "금일 위험요인 및 안전대책", key: "hazard", width: 35 },
      { header: "현장 실시 사진", key: "image", width: 25 },
    ];

    for (const p of photos) {
      const row = photoSheet.addRow({
        week: p.tbm_weeks?.week_label || "",
        team: `${p.companies?.name || ""} - ${p.teams?.name || ""}`,
        leader: p.leader_name || "",
        date: new Date(p.submitted_at).toLocaleString("ko-KR"),
        health: p.health_status || "이상없음",
        hazard: p.daily_hazard || "해당없음",
        image: "",
      });

      row.height = 85;

      if (!p.photo_url) {
        row.getCell(7).value = "사진 없음";
        continue;
      }

      try {
        const res = await fetch(p.photo_url);
        const blob = await res.blob();
        const base64: string = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
        const imgId = wb.addImage({ base64: base64.split(",")[1], extension: "jpeg" });
        photoSheet.addImage(imgId, {
          tl: { col: 6, row: row.number - 1 },
          ext: { width: 130, height: 90 },
        });
      } catch {
        row.getCell(7).value = "사진 삽입 실패";
      }
    }

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DOSCO_현장TBM_실적_${dateStr}.xlsx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const latest = weeks.find((w) => w.is_published);
  const count = acks.filter((a) => a.tbm_weeks?.week_label === latest?.week_label).length;

  if (!configured) {
    return (
      <main className="shell">
        <div className="card">
          <h1>Supabase 연결 필요</h1>
          <p className="muted">
            프로젝트 루트의 .env.local 설정을 확인하고 개발 서버를 다시 시작해 주세요.
          </p>
        </div>
      </main>
    );
  }

  if (checking) {
    return (
      <main className="shell">
        <div className="card">관리자 권한 확인 중...</div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="shell" style={{ maxWidth: 480, paddingTop: 70 }}>
        <div className="card">
          <div className="brand">DOSCO TBM SYSTEM</div>
          <h1>관리자 로그인</h1>
          <p className="muted">등록된 관리자 계정으로 로그인해 주세요.</p>

          <div className="field">
            <label>이메일</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="관리자 이메일"
            />
          </div>

          <div className="field">
            <label>비밀번호</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호"
              onKeyDown={(e) => {
                if (e.key === "Enter") login();
              }}
            />
          </div>

          <button className="btn" style={{ width: "100%" }} onClick={login}>
            로그인
          </button>

          <button
            className="btn secondary"
            style={{ width: "100%", marginTop: 10 }}
            onClick={sendResetEmail}
            disabled={resetSending}
          >
            {resetSending ? "메일 발송 중..." : "비밀번호 찾기"}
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
            홈으로 돌아가기
          </Link>

          {loginMsg && <p style={{ color: "#b33", fontSize: 13, marginTop: 10 }}>{loginMsg}</p>}
        </div>
      </main>
    );
  }

const SHIFT_TEAMS_ADMIN = ["P5", "P9", "P7", "SCP1", "1공무", "2공무", "1품질", "2품질"];
  const formatAdminTeamName = (name?: string) => {
    if (!name) return "-";
    if (name.endsWith("(야간)")) return name.replace("(야간)", " (야간)");
    if (SHIFT_TEAMS_ADMIN.includes(name)) return `${name} (주간)`;
    return name;
  };

  const mergedMap = new Map<string, any>();
  filteredPhotos.forEach((p: any) => {
    const key = `${p.week_id}_${p.company_id}_${p.team_id}`;
    mergedMap.set(key, {
      key,
      weekId: p.week_id,
      companyId: p.company_id,
      teamId: p.team_id,
      weekLabel: p.tbm_weeks?.week_label || "-",
      topic: p.tbm_weeks?.topic || "-",
      content: p.tbm_weeks?.content || "-",
      companyName: p.companies?.name || "-",
      teamName: formatAdminTeamName(p.teams?.name),
      leaderSubmission: p,
      workers: [],
    });
  });
  filteredAcks.forEach((a: any) => {
    const key = `${a.week_id}_${a.company_id}_${a.team_id}`;
    if (mergedMap.has(key)) {
      mergedMap.get(key).workers.push(a);
    } else {
      mergedMap.set(key, {
        key,
        weekId: a.week_id,
        companyId: a.company_id,
        teamId: a.team_id,
        weekLabel: a.tbm_weeks?.week_label || "-",
        topic: a.tbm_weeks?.topic || "-",
        content: a.tbm_weeks?.content || "-",
        companyName: a.companies?.name || "-",
        teamName: formatAdminTeamName(a.teams?.name),
        leaderSubmission: null,
        workers: [a],
      });
    }
  });
  const mergedRegular = Array.from(mergedMap.values());

  const totalRegularPages = Math.max(1, Math.ceil(mergedRegular.length / PAGE_SIZE));
  const currentRegularPage = Math.min(regularPage, totalRegularPages);
  const pagedRegular = mergedRegular.slice(
    (currentRegularPage - 1) * PAGE_SIZE,
    currentRegularPage * PAGE_SIZE
  );

  const totalSpotPages = Math.max(1, Math.ceil(spotLogs.length / PAGE_SIZE));
  const currentSpotPage = Math.min(spotPage, totalSpotPages);
  const pagedSpotLogs = spotLogs.slice(
    (currentSpotPage - 1) * PAGE_SIZE,
    currentSpotPage * PAGE_SIZE
  );

  function renderFieldTbmSheet(entry: AdminTbmPrintEntry) {
    const workersList = entry.data.workers || [];
    const rowCount = Math.max(4, Math.ceil(workersList.length / 2));

    return (
      <div>
<style>{`
          .admin-approval-box {
            width: 180px !important;
            min-width: 180px !important;
            max-width: 180px !important;
            table-layout: fixed !important;
            border-collapse: collapse !important;
            margin: 0 !important;
            flex-shrink: 0 !important;
          }
          .admin-approval-box th,
          .admin-approval-box td {
            border: 1px solid #475569 !important;
            text-align: center !important;
            vertical-align: middle !important;
            padding: 3px 2px !important;
            font-size: 10.5px !important;
            line-height: 1.2 !important;
          }
          .admin-approval-box .app-label {
            width: 24px !important;
            background: #f1f5f9 !important;
          }
          .admin-approval-box .app-col {
            width: 52px !important;
            background: #f1f5f9 !important;
          }
          .admin-approval-box .app-sign {
            width: 52px !important;
            height: 36px !important;
            background: #ffffff !important;
          }
          @media screen and (max-width: 640px) {
            .admin-approval-box {
              width: 124px !important;
              min-width: 124px !important;
              max-width: 124px !important;
            }
            .admin-approval-box th,
            .admin-approval-box td {
              font-size: 8px !important;
              padding: 2px 1px !important;
            }
            .admin-approval-box .app-label {
              width: 16px !important;
            }
            .admin-approval-box .app-col,
            .admin-approval-box .app-sign {
              width: 36px !important;
            }
            .admin-approval-box .app-sign {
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
              className="admin-sheet-title"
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

          <table className="admin-approval-box">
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
        <table className="admin-sheet-table" style={{ marginBottom: 8 }}>
          <tbody>
            <tr>
              <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                실시 주차
              </th>
              <td>{entry.data.weekLabel}</td>
              <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                실시 일시
              </th>
              <td>
                {formatAdminEduDateTime(
                  entry.data.leaderSubmission?.submitted_at ||
                    entry.data.workers?.[0]?.acknowledged_at
                )}
              </td>
            </tr>
            <tr>
              <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                업체명
              </th>
              <td>
                <b>{entry.data.companyName}</b>
              </td>
              <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                소속 조 (라인)
              </th>
              <td>
                <b>{entry.data.teamName}</b>
              </td>
            </tr>
            <tr>
              <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                조장 (실시자)
              </th>
              <td>
                {entry.data.leaderSubmission
                  ? `${entry.data.leaderSubmission.leader_name} (등록완료)`
                  : "미등록"}
              </td>
              <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                건강·보호구 상태
              </th>
              <td>{entry.data.leaderSubmission?.health_status || "-"}</td>
            </tr>
            {entry.data.topic && entry.data.topic !== "-" && (
              <tr>
                <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                  금주 강조 포인트
                </th>
                <td colSpan={3}>{entry.data.topic}</td>
              </tr>
            )}
            <tr>
              <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                금일 주요 작업 및
                <br />
                위험요인·안전대책
              </th>
              <td colSpan={3} style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>
                {entry.data.leaderSubmission?.daily_hazard || "-"}
              </td>
            </tr>
            <tr>
              <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                작업자별 확인
                <br />
                공정 안전수칙
              </th>
              <td colSpan={3} style={{ lineHeight: 1.6 }}>
                {workersList.length > 0 ? (
                  workersList.map((w: any) => (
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
            {(entry.photoUrls?.length > 0 || entry.photoUrl) && (
              <tr>
                <th className="admin-sheet-label" style={{ background: "#f1f5f9" }}>
                  현장 TBM 실시 사진
                  {entry.photoUrls?.length > 1 ? ` (${entry.photoUrls.length}장)` : ""}
                </th>
                <td colSpan={3} style={{ padding: 8, textAlign: "center" }}>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                      justifyContent: "center",
                    }}
                  >
                    {(entry.photoUrls?.length > 0 ? entry.photoUrls : [entry.photoUrl]).map(
                      (pUrl, idx) => (
                        <img
                          key={idx}
                          src={pUrl}
                          alt={`현장 TBM 사진 ${idx + 1}`}
                          style={{
                            maxHeight: 210,
                            maxWidth: (entry.photoUrls?.length || 1) > 1 ? "48%" : "100%",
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

        {/* 2단 고정 격자 작업자 서명부 */}
        <table className="admin-sign-grid">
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
              const leftW = workersList[rIdx];
              const rightW = workersList[rIdx + rowCount];
              return (
                <tr key={rIdx}>
                  <td>{rIdx + 1}</td>
                  <td style={{ fontWeight: leftW ? 700 : 400 }}>{leftW?.worker_name || ""}</td>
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
                  <td style={{ fontWeight: rightW ? 700 : 400 }}>{rightW?.worker_name || ""}</td>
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
      </div>
    );
  }

  return (
    <>
      <style>{`
.admin-print-card { box-sizing: border-box; max-width: 820px; width: 100%; overflow: visible; padding-bottom: 24px !important; }
        .admin-sheet-table { width: 100%; max-width: 100%; min-width: 0; border-collapse: collapse; border: 1.5px solid #334155; font-size: 12px; table-layout: fixed; box-sizing: border-box; }
        .admin-sheet-table th, .admin-sheet-table td { border: 1px solid #475569; padding: 6px 8px; overflow-wrap: anywhere; word-break: break-word; min-width: 0; box-sizing: border-box; }
        .admin-sheet-label { background: #f1f5f9; width: 115px; }
        .admin-print-sig-card { border: 1px solid #999; padding: 4px; text-align: center; width: 95px; max-width: 100%; box-sizing: border-box; }
        .admin-sign-grid { width: 100%; border-collapse: collapse; border: 1.5px solid #334155; font-size: 11.5px; text-align: center; table-layout: fixed; box-sizing: border-box; }
        .admin-sign-grid th, .admin-sign-grid td { border: 1px solid #475569; padding: 4px; }
        @media (max-width: 640px) {
          .admin-print-wrapper { padding: 6px !important; }
          .admin-print-card { padding: 8px !important; border-radius: 10px !important; width: 100% !important; }
          .admin-sheet-table { font-size: 9px; line-height: 1.3; }
          .admin-sheet-table th, .admin-sheet-table td { padding: 3px 4px; }
          .admin-sheet-title { font-size: 13px !important; padding: 6px 4px !important; }
          .admin-sheet-label { width: 54px !important; font-size: 8.5px !important; }
          .admin-print-card img { max-width: 100% !important; height: auto !important; max-height: 140px !important; object-fit: contain; display: block; margin: 0 auto; }
          .admin-print-sig-card { width: calc((100% - 12px) / 3) !important; min-width: 0; padding: 2px; }
          .admin-print-sig-card img { height: 30px !important; }
          .admin-print-sig-card div { font-size: 9px !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .admin-sign-grid { font-size: 8.5px !important; }
          .admin-sign-grid td { height: 24px !important; padding: 2px !important; }
          .admin-sign-grid img { max-height: 18px !important; }
        }
        @page { size: A4 portrait; margin: 10mm; }
        @media print {
          html, body { height: auto !important; overflow: visible !important; background: #fff !important; margin: 0 !important; padding: 0 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none !important; }
          .admin-print-wrapper { position: static !important; inset: auto !important; overflow: visible !important; background: none !important; padding: 0 !important; display: block !important; height: auto !important; }
          .admin-print-card { box-shadow: none !important; border: none !important; max-width: 100% !important; width: 100% !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; }
          .admin-sheet-table { font-size: 12px !important; }
          .admin-sheet-table th, .admin-sheet-table td { padding: 6px 8px !important; }
          .admin-sheet-title { font-size: 18px !important; }
          .admin-sheet-label { width: 115px !important; font-size: 12px !important; }
          .admin-print-sig-card { width: 95px !important; padding: 4px !important; }
          .page-break { break-before: page !important; page-break-before: always !important; margin-top: 0 !important; padding-top: 0 !important; border-top: none !important; }
        }
      `}</style>

      <header className="topbar no-print">
        <div className="brand">
          DOSCO TBM SYSTEM
          <small>관리자 대시보드</small>
        </div>
        <nav className="nav">
          <Link href="/tbm-main">← TBM 메뉴</Link>
          <Link href="/">전체 홈</Link>
          <Link href="/tbm/regular">라인별 정기 TBM</Link>
          <Link href="/tbm/status">실시 현황</Link>
          <button className="btn secondary" onClick={logout}>
            로그아웃
          </button>
        </nav>
      </header>

      <main className="shell no-print">
        <div className="pagehead">
          <div>
            <h1>관리자 대시보드</h1>
            <div className="muted">공정별 중점 안전수칙 관리 및 현장 위험예지(TBM) 실시 현황 관리</div>
          </div>
          <div className="row">
            <button className="btn secondary" onClick={qr}>
              라인별 맞춤 QR 엑셀 다운로드
            </button>
            <button className="btn" onClick={excel}>
              TBM 실적 엑셀 다운로드 (서명/일지)
            </button>
          </div>
        </div>

        {msg && (
          <div
            style={{
              background: "#f0fdf4",
              border: "1px solid #86efac",
              color: "#15803d",
              padding: "10px 14px",
              borderRadius: 10,
              fontSize: 13.5,
              fontWeight: 700,
              marginBottom: 14,
            }}
          >
            {msg}
          </div>
        )}

        <div className="grid section">
          <div className="card">
            <div className="muted">누적 TBM 주차</div>
            <div className="metric">{weeks.length}</div>
          </div>
          <div className="card">
            <div className="muted">작업자 서명 기록</div>
            <div className="metric green">{acks.length}</div>
          </div>
          <div className="card">
            <div className="muted">조장 TBM 등록</div>
            <div className="metric">{photos.length}</div>
          </div>
          <div className="card">
            <div className="muted">최근 주차 서명 인원</div>
            <div className="metric">{count}</div>
          </div>
        </div>

        {/* 메인 화면 안전 POINT 및 금주 현장 강조 포인트 관리 */}
        <div className="section card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <div>
              <h2 style={{ margin: 0 }}>📢 메인 화면 ‘안전 POINT’ 및 금주 현장 강조 포인트</h2>
              <div className="muted" style={{ fontSize: 13 }}>
                저장 시 메인 홈(/) 상단 전광판과 모든 조장·작업자 TBM 화면 상단 ‘금주 현장 강조 포인트’에 동시에 반영됩니다.
              </div>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 10 }}>
            <label>강조 포인트 문구 (1줄 권장)</label>
            <input
              className="input"
              value={safetyPointInput}
              onChange={(e) => setSafetyPointInput(e.target.value)}
              placeholder="예: 설비 점검·정비 전 반드시 정지 및 전원 차단(LOTO) 후 작업하세요."
              onKeyDown={(e) => {
                if (e.key === "Enter") saveSafetyPoint();
              }}
            />
          </div>

          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn" onClick={saveSafetyPoint}>
              강조 포인트 저장
            </button>
            <button type="button" className="btn secondary" onClick={resetSafetyPoint}>
              기본값으로 초기화
            </button>
          </div>

          {safetyPointMsg && (
            <p className="muted" style={{ marginTop: 10, marginBottom: 0, fontSize: 13 }}>
              {safetyPointMsg}
            </p>
          )}
        </div>

        {/* 1. 라인별 정기 TBM 조별 통합 현황 */}
        <div className="section card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <h2 style={{ margin: 0 }}>
              📋 라인별 정기 TBM 조별 통합 현황 (조장 일지·사진 + 작업자 서명)
            </h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn"
                disabled={loadingBulkPrint || selectedRegularKeys.length === 0}
                onClick={() =>
                  openBulkTbmPrint(
                    "regular",
                    mergedRegular.filter((m: any) => selectedRegularKeys.includes(m.key))
                  )
                }
              >
                {loadingBulkPrint
                  ? "준비 중..."
                  : `선택 일괄 출력 (${selectedRegularKeys.length}건)`}
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={loadingBulkPrint || mergedRegular.length === 0}
                onClick={() => openBulkTbmPrint("regular", mergedRegular)}
              >
                현재 필터 전체 일괄 출력 ({mergedRegular.length}건)
              </button>
            </div>
          </div>

          <div style={{ margin: "12px 0 16px" }}>
            <select
              className="input"
              value={selectedWeekId}
              onChange={(e) => {
                setSelectedWeekId(e.target.value);
                setRegularPage(1);
              }}
              style={{
                width: "100%",
                maxWidth: 560,
                padding: "10px 14px",
                fontSize: 15,
                fontWeight: 700,
                borderRadius: 10,
                border: "1px solid #cbd5e1",
                backgroundColor: "#fff",
                cursor: "pointer",
              }}
            >
              <option value="all">전체 (모든 주차 라인별 정기 TBM)</option>
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.week_label}
                </option>
              ))}
            </select>
          </div>

          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 38, textAlign: "center" }}>
                    <input
                      type="checkbox"
                      checked={
                        mergedRegular.length > 0 &&
                        selectedRegularKeys.length === mergedRegular.length
                      }
                      onChange={(e) =>
                        setSelectedRegularKeys(
                          e.target.checked ? mergedRegular.map((m: any) => m.key) : []
                        )
                      }
                      title="전체 선택"
                    />
                  </th>
                  <th>실시 주차 · 일시</th>
                  <th>업체명</th>
                  <th>소속 조</th>
                  <th>조장 일지·사진</th>
                  <th>작업자 서명 인원</th>
                  <th>상세 / 일지출력</th>
                </tr>
              </thead>
              <tbody>
                {pagedRegular.map((m: any) => {
                  const eduIso =
                    m.leaderSubmission?.submitted_at || m.workers?.[0]?.acknowledged_at;
                  return (
                    <tr key={m.key}>
                      <td style={{ textAlign: "center" }}>
                        <input
                          type="checkbox"
                          checked={selectedRegularKeys.includes(m.key)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedRegularKeys((prev) => [...prev, m.key]);
                            } else {
                              setSelectedRegularKeys((prev) =>
                                prev.filter((k) => k !== m.key)
                              );
                            }
                          }}
                        />
                      </td>
                      <td>
                        <div>{m.weekLabel}</div>
                        <small className="muted" style={{ fontSize: 12 }}>
                          일시: {formatAdminEduDateTime(eduIso)}
                        </small>
                      </td>
                      <td>
                        <b>{m.companyName}</b>
                      </td>
                      <td>{m.teamName}</td>
                      <td>
                        {m.leaderSubmission ? (
                          <span className="pill ok">
                            등록완료 ({m.leaderSubmission.leader_name})
                          </span>
                        ) : (
                          <span className="pill wait">조장 미등록</span>
                        )}
                      </td>
                      <td>
                        <span className="pill" style={{ background: "#eff6ff", color: "#1d4ed8" }}>
                          {m.workers.length}명 서명완료
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{
                              color: "#1d4ed8",
                              background: "#eff6ff",
                              borderColor: "#93c5fd",
                              fontWeight: 700,
                            }}
                            onClick={() => openEditRegularModal(m)}
                          >
                            수정
                          </button>
                          <button
                            className="btn secondary"
                            onClick={() => openAdminTbmDetail("regular", m)}
                          >
                            상세 / 일지출력
                          </button>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{
                              color: "#ef4444",
                              background: "#fee2e2",
                              borderColor: "#fca5a5",
                            }}
                            disabled={deletingKey === m.key}
                            onClick={() => deleteRegularTeamRecord(m)}
                          >
                            {deletingKey === m.key ? "삭제 중..." : "삭제"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!mergedRegular.length && (
                  <tr>
                    <td colSpan={7} className="empty">
                      라인별 정기 TBM 기록이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalRegularPages > 1 && (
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

        {/* 2. 수시 작업 TBM 현황 */}
        <div className="section card">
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
            <h2 style={{ margin: 0 }}>🛠️ 수시 작업 TBM 실시 현황 (R/C · 정비 · 돌발작업)</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn"
                disabled={loadingBulkPrint || selectedSpotIds.length === 0}
                onClick={() =>
                  openBulkTbmPrint(
                    "spot",
                    spotLogs.filter((s: any) => selectedSpotIds.includes(s.id))
                  )
                }
              >
                {loadingBulkPrint
                  ? "준비 중..."
                  : `선택 일괄 출력 (${selectedSpotIds.length}건)`}
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={loadingBulkPrint || spotLogs.length === 0}
                onClick={() => openBulkTbmPrint("spot", spotLogs)}
              >
                전체 일괄 출력 ({spotLogs.length}건)
              </button>
            </div>
          </div>

          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 38, textAlign: "center" }}>
                    <input
                      type="checkbox"
                      checked={spotLogs.length > 0 && selectedSpotIds.length === spotLogs.length}
                      onChange={(e) =>
                        setSelectedSpotIds(e.target.checked ? spotLogs.map((s: any) => s.id) : [])
                      }
                      title="전체 선택"
                    />
                  </th>
                  <th>작업일자</th>
                  <th>작업구분</th>
                  <th>업체명 / 조</th>
                  <th>작업명</th>
                  <th>책임자</th>
                  <th>서명인원</th>
                  <th>관리</th>
                </tr>
              </thead>
              <tbody>
                {pagedSpotLogs.map((s: any) => (
                  <tr key={s.id}>
                    <td style={{ textAlign: "center" }}>
                      <input
                        type="checkbox"
                        checked={selectedSpotIds.includes(s.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedSpotIds((prev) => [...prev, s.id]);
                          } else {
                            setSelectedSpotIds((prev) => prev.filter((id) => id !== s.id));
                          }
                        }}
                      />
                    </td>
                    <td>{s.work_date}</td>
                    <td>
                      <span className="pill" style={{ background: "#ccfbf1", color: "#0f766e" }}>
                        {s.work_category}
                      </span>
                    </td>
                    <td>
                      <b>{s.companies?.name || "-"}</b> / {s.teams?.name || "-"}
                    </td>
                    <td>{s.work_title}</td>
                    <td>{s.leader_name}</td>
                    <td>
                      <span className="pill ok">
                        {(s.tbm_spot_signatures || []).length}명 서명
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          className="btn secondary"
                          onClick={() => openAdminTbmDetail("spot", s)}
                        >
                          상세/출력
                        </button>
                        <button
                          className="btn secondary"
                          style={{
                            color: "#ef4444",
                            background: "#fee2e2",
                            borderColor: "#fca5a5",
                          }}
                          onClick={() => deleteSpotLog(s.id)}
                        >
                          삭제
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!spotLogs.length && (
                  <tr>
                    <td colSpan={8} className="empty">
                      등록된 수시 작업 TBM이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalSpotPages > 1 && (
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

        {/* 3. 공정별 안전수칙 풀 관리 */}
        <div className="section card">
          <div style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>⚙️ 공정별 중점 안전수칙 관리</h2>
            <div className="muted" style={{ fontSize: 13 }}>
              작업자가 TBM 서명 시 자기 공정 목록에서 직접 2개 이상 선택합니다. (개수 제한 없이 추가 가능)
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
            {PROCESS_LIST.map((proc) => {
              const cnt = processRules.filter((r) => r.process_name === proc).length;
              const activeTab = selectedProcess === proc;
              return (
                <button
                  key={proc}
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    setSelectedProcess(proc);
                    setEditingRuleId(null);
                  }}
                  style={{
                    background: activeTab ? "#1e3a8a" : "#fff",
                    color: activeTab ? "#fff" : "#1e293b",
                    borderColor: activeTab ? "#1e3a8a" : "#cbd5e1",
                    fontWeight: "bold",
                  }}
                >
                  {proc} ({cnt})
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: 8, marginBottom: 14, alignItems: "flex-start" }}>
            <textarea
              value={newRuleText}
              onChange={(e) => setNewRuleText(e.target.value)}
              placeholder={`[${selectedProcess}] 공정에 추가할 안전수칙을 입력하세요.\n(엔터로 줄바꿈하면 여러 개를 한 번에 등록할 수 있습니다)`}
              style={{ flex: 1, height: 64 }}
            />
            <button
              type="button"
              className="btn"
              style={{ height: 64, whiteSpace: "nowrap" }}
              onClick={addProcessRule}
            >
              + 수칙 추가
            </button>
          </div>

          <div
            style={{
              maxHeight: 280,
              overflowY: "auto",
              border: "1px solid #e2e8f0",
              borderRadius: 8,
            }}
          >
            {processRules
              .filter((r) => r.process_name === selectedProcess)
              .map((rule, idx) => (
                <div
                  key={rule.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 12px",
                    borderBottom: "1px solid #f1f5f9",
                    background: idx % 2 === 0 ? "#fff" : "#f8fafc",
                  }}
                >
                  {editingRuleId === rule.id ? (
                    <>
                      <input
                        className="input"
                        value={editingRuleText}
                        onChange={(e) => setEditingRuleText(e.target.value)}
                        style={{ flex: 1 }}
                      />
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: "5px 10px", fontSize: 12 }}
                        onClick={() => saveEditRule(rule.id)}
                      >
                        저장
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{ padding: "5px 10px", fontSize: 12 }}
                        onClick={() => setEditingRuleId(null)}
                      >
                        취소
                      </button>
                    </>
                  ) : (
                    <>
                      <span style={{ fontSize: 13.5, flex: 1 }}>
                        <b>{idx + 1}.</b> {rule.rule_text}
                      </span>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn secondary"
                          style={{ padding: "4px 9px", fontSize: 12 }}
                          onClick={() => {
                            setEditingRuleId(rule.id);
                            setEditingRuleText(rule.rule_text);
                          }}
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          className="btn secondary"
                          style={{
                            padding: "4px 9px",
                            fontSize: 12,
                            color: "#dc2626",
                            borderColor: "#fca5a5",
                          }}
                          onClick={() => deleteProcessRule(rule.id)}
                        >
                          삭제
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            {processRules.filter((r) => r.process_name === selectedProcess).length === 0 && (
              <div className="empty" style={{ padding: 20 }}>
                등록된 안전수칙이 없습니다.
              </div>
            )}
          </div>
        </div>
      </main>

      {/* 라인별 정기 TBM 일시 및 내역 수정 모달 */}
      {editRegularModal && (
        <div
          className="no-print"
          onClick={() => setEditRegularModal(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 500,
              width: "100%",
              background: "#fff",
              borderRadius: 14,
              padding: 20,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingBottom: 10,
                marginBottom: 14,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 16.5 }}>라인별 정기 TBM 일시·내역 수정</h3>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  {editRegularModal.weekLabel} · {editRegularModal.companyName} (
                  {editRegularModal.teamName})
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => setEditRegularModal(null)}
              >
                닫기
              </button>
            </div>

            <div className="field" style={{ marginTop: 0 }}>
              <label>실시 일시 (연·월·일 / 시작 시·분 ~ 종료 시·분)</label>
              <input
                type="date"
                className="input"
                value={editRegDate}
                onChange={(e) => setEditRegDate(e.target.value)}
                style={{ marginBottom: 8 }}
              />
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr auto 1fr 1fr",
                  gap: 6,
                  alignItems: "center",
                }}
              >
                <select
                  value={editRegStartHour}
                  onChange={(e) => setEditRegStartHour(e.target.value)}
                >
                  {Array.from({ length: 24 }, (_, h) => pad2Admin(h)).map((h) => (
                    <option key={h} value={h}>
                      {h}시
                    </option>
                  ))}
                </select>
                <select
                  value={editRegStartMinute}
                  onChange={(e) => setEditRegStartMinute(e.target.value)}
                >
                  {Array.from({ length: 60 }, (_, m) => pad2Admin(m)).map((m) => (
                    <option key={m} value={m}>
                      {m}분
                    </option>
                  ))}
                </select>
                <span style={{ textAlign: "center", fontWeight: 700, color: "#475569" }}>~</span>
                <select
                  value={editRegEndHour}
                  onChange={(e) => setEditRegEndHour(e.target.value)}
                >
                  {Array.from({ length: 24 }, (_, h) => pad2Admin(h)).map((h) => (
                    <option key={h} value={h}>
                      {h}시
                    </option>
                  ))}
                </select>
                <select
                  value={editRegEndMinute}
                  onChange={(e) => setEditRegEndMinute(e.target.value)}
                >
                  {Array.from({ length: 60 }, (_, m) => pad2Admin(m)).map((m) => (
                    <option key={m} value={m}>
                      {m}분
                    </option>
                  ))}
                </select>
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 5 }}>
                저장 시 조장 등록 일시와 참여 작업자({editRegularModal.workers?.length || 0}명)의 서명 일시가 함께 변경됩니다.
              </div>
            </div>

            {editRegularModal.leaderSubmission && (
              <>
                <div className="field">
                  <label>조장 (실시자) 성명</label>
                  <input
                    className="input"
                    value={editRegLeader}
                    onChange={(e) => setEditRegLeader(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>작업자 건강 및 보호구 상태</label>
                  <select
                    value={editRegHealth}
                    onChange={(e) => setEditRegHealth(e.target.value)}
                  >
                    <option value="이상없음">
                      전원 이상없음 (보호구 착용 및 건강 양호)
                    </option>
                    <option value="보호구 보완 조치 완료">
                      보호구 미비자 보완 조치 후 작업 투입
                    </option>
                    <option value="건강 이상자 작업 조정">
                      건강 이상자(음주·피로 등) 작업 제외/조정
                    </option>
                  </select>
                </div>
                <div className="field">
                  <label>금일 주요 작업 및 위험요인·안전대책</label>
                  <textarea
                    rows={3}
                    value={editRegHazard}
                    onChange={(e) => setEditRegHazard(e.target.value)}
                  />
                </div>
              </>
            )}

            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button
                type="button"
                className="btn"
                style={{ flex: 1 }}
                disabled={savingRegularEdit}
                onClick={saveEditRegularRecord}
              >
                {savingRegularEdit ? "저장 중..." : "수정 내용 저장"}
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setEditRegularModal(null)}
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 관리자용 통합 TBM 일지 상세 및 A4 출력 모달 */}
      {detailModal && (
        <div
          className="admin-print-wrapper"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 999,
            overflowY: "auto",
            padding: 20,
          }}
        >
          <div
            className="card admin-print-card"
            style={{ maxWidth: 820, margin: "0 auto", background: "#fff" }}
          >
            <div
              className="no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
                paddingBottom: 10,
                borderBottom: "1px solid #ddd",
              }}
            >
              <button className="btn" onClick={() => window.print()}>
                A4 인쇄 / PDF 저장
              </button>
              <button className="btn secondary" onClick={() => setDetailModal(null)}>
                닫기
              </button>
            </div>

            {detailModal.type === "spot" ? (
              <table className="admin-sheet-table">
                <tbody>
                  <tr>
                    <th
                      colSpan={4}
                      className="admin-sheet-title"
                      style={{
                        padding: 10,
                        fontSize: 18,
                        background: "#f3f4f6",
                      }}
                    >
                      수 시 작 업 T B M 일 지 ({detailModal.data.work_category})
                    </th>
                  </tr>
                  <tr>
                    <th className="admin-sheet-label">작업일자</th>
                    <td>{detailModal.data.work_date}</td>
                    <th className="admin-sheet-label">업체명 / 조</th>
                    <td>
                      {detailModal.data.companies?.name} / {detailModal.data.teams?.name}
                    </td>
                  </tr>
                  <tr>
                    <th className="admin-sheet-label">작업명</th>
                    <td>{detailModal.data.work_title}</td>
                    <th className="admin-sheet-label">작업책임자</th>
                    <td>{detailModal.data.leader_name}</td>
                  </tr>
                  <tr>
                    <th className="admin-sheet-label">건강·보호구</th>
                    <td colSpan={3}>{detailModal.data.health_status || "-"}</td>
                  </tr>
                  <tr>
                    <th className="admin-sheet-label">유해·위험요인</th>
                    <td
                      colSpan={3}
                      style={{
                        whiteSpace: "pre-wrap",
                        lineHeight: 1.5,
                      }}
                    >
                      {detailModal.data.hazard_factors || "-"}
                    </td>
                  </tr>
                  <tr>
                    <th className="admin-sheet-label">안전대책</th>
                    <td
                      colSpan={3}
                      style={{
                        whiteSpace: "pre-wrap",
                        lineHeight: 1.5,
                      }}
                    >
                      {detailModal.data.safety_measures || "-"}
                    </td>
                  </tr>
                  {(detailModal.photoUrls?.length > 0 || detailModal.photoUrl) && (
                    <tr>
                      <th className="admin-sheet-label">
                        현장 실시 사진
                        {detailModal.photoUrls?.length > 1
                          ? ` (${detailModal.photoUrls.length}장)`
                          : ""}
                      </th>
                      <td colSpan={3} style={{ padding: 8, textAlign: "center" }}>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 8,
                            justifyContent: "center",
                          }}
                        >
                          {(detailModal.photoUrls?.length > 0
                            ? detailModal.photoUrls
                            : [detailModal.photoUrl]
                          ).map((pUrl, idx) => (
                            <img
                              key={idx}
                              src={pUrl}
                              alt={`현장 사진 ${idx + 1}`}
                              style={{
                                maxHeight: 220,
                                maxWidth:
                                  (detailModal.photoUrls?.length || 1) > 1 ? "48%" : "100%",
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
                    <th className="admin-sheet-label">
                      참여자 서명
                      <br />({(detailModal.data.tbm_spot_signatures || []).length}명)
                    </th>
                    <td colSpan={3} style={{ padding: 8 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {(detailModal.data.tbm_spot_signatures || []).map((sig: any) => (
                          <div key={sig.id} className="admin-print-sig-card">
                            <img
                              src={sig.signature_data}
                              alt="서명"
                              style={{ width: "100%", height: 40, objectFit: "contain" }}
                            />
                            <div style={{ fontSize: 11.5, fontWeight: "bold" }}>
                              {sig.worker_name}
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              renderFieldTbmSheet(detailModal)
            )}
          </div>
        </div>
      )}

      {/* 관리자용 TBM 일지 일괄 A4 출력 모달 */}
      {bulkDetailModal && (
        <div
          className="admin-print-wrapper"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
            zIndex: 999,
            overflowY: "auto",
            padding: 20,
          }}
        >
          <div
            className="card admin-print-card"
            style={{ maxWidth: 820, margin: "0 auto", background: "#fff" }}
          >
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
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button className="btn" onClick={() => window.print()}>
                  총 {bulkDetailModal.entries.length}건 A4 일괄 인쇄 / PDF 저장
                </button>
                <span className="muted" style={{ fontSize: 12.5 }}>
                  ※ 일지 1건마다 자동으로 새 페이지로 나뉘어 인쇄됩니다.
                </span>
              </div>
              <button className="btn secondary" onClick={() => setBulkDetailModal(null)}>
                닫기
              </button>
            </div>

            {bulkDetailModal.entries.map((entry, entryIdx) => (
              <div
                key={entry.type === "spot" ? entry.data.id : entry.data.key}
                className={entryIdx > 0 ? "page-break" : undefined}
                style={
                  entryIdx > 0
                    ? { marginTop: 28, borderTop: "2px dashed #cbd5e1", paddingTop: 22 }
                    : undefined
                }
              >
                {entry.type === "spot" ? (
                  <table className="admin-sheet-table">
                    <tbody>
                      <tr>
                        <th
                          colSpan={4}
                          className="admin-sheet-title"
                          style={{ padding: 10, fontSize: 18, background: "#f3f4f6" }}
                        >
                          수 시 작 업 T B M 일 지 ({entry.data.work_category})
                        </th>
                      </tr>
                      <tr>
                        <th className="admin-sheet-label">작업일자</th>
                        <td>{entry.data.work_date}</td>
                        <th className="admin-sheet-label">업체명 / 조</th>
                        <td>
                          {entry.data.companies?.name} / {entry.data.teams?.name}
                        </td>
                      </tr>
                      <tr>
                        <th className="admin-sheet-label">작업명</th>
                        <td>{entry.data.work_title}</td>
                        <th className="admin-sheet-label">작업책임자</th>
                        <td>{entry.data.leader_name}</td>
                      </tr>
                      <tr>
                        <th className="admin-sheet-label">건강·보호구</th>
                        <td colSpan={3}>{entry.data.health_status || "-"}</td>
                      </tr>
                      <tr>
                        <th className="admin-sheet-label">유해·위험요인</th>
                        <td colSpan={3} style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                          {entry.data.hazard_factors || "-"}
                        </td>
                      </tr>
                      <tr>
                        <th className="admin-sheet-label">안전대책</th>
                        <td colSpan={3} style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                          {entry.data.safety_measures || "-"}
                        </td>
                      </tr>
                      {(entry.photoUrls?.length > 0 || entry.photoUrl) && (
                        <tr>
                          <th className="admin-sheet-label">
                            현장 실시 사진
                            {entry.photoUrls?.length > 1 ? ` (${entry.photoUrls.length}장)` : ""}
                          </th>
                          <td colSpan={3} style={{ padding: 8, textAlign: "center" }}>
                            <div
                              style={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 8,
                                justifyContent: "center",
                              }}
                            >
                              {(entry.photoUrls?.length > 0 ? entry.photoUrls : [entry.photoUrl]).map(
                                (pUrl, idx) => (
                                  <img
                                    key={idx}
                                    src={pUrl}
                                    alt={`현장 사진 ${idx + 1}`}
                                    style={{
                                      maxHeight: 220,
                                      maxWidth: (entry.photoUrls?.length || 1) > 1 ? "48%" : "100%",
                                      objectFit: "contain",
                                      border: "1px solid #ccc",
                                    }}
                                  />
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                      <tr>
                        <th className="admin-sheet-label">
                          참여자 서명
                          <br />({(entry.data.tbm_spot_signatures || []).length}명)
                        </th>
                        <td colSpan={3} style={{ padding: 8 }}>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                            {(entry.data.tbm_spot_signatures || []).map((sig: any) => (
                              <div key={sig.id} className="admin-print-sig-card">
                                <img
                                  src={sig.signature_data}
                                  alt="서명"
                                  style={{ width: "100%", height: 40, objectFit: "contain" }}
                                />
                                <div style={{ fontSize: 11.5, fontWeight: "bold" }}>
                                  {sig.worker_name}
                                </div>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  renderFieldTbmSheet(entry)
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}