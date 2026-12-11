"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import { supabase, configured } from "@/lib/supabase";

type Company = { id: string; name: string };
type Team = { id: string; name: string; company_id: string };
type Week = {
  id: string;
  week_label: string;
  topic: string;
  starts_at?: string;
  ends_at?: string;
};
type ProcessRule = {
  id: string;
  process_name: string;
  rule_text: string;
};
type WorkerEntry = {
  id: string;
  worker_name: string;
  selected_rules: string[];
  signature_data: string | null;
};

const QUICK_HAZARD_CHIPS = [
  "크레인·호이스트 인양 하부 출입통제 및 줄걸이 상태 확인",
  "설비 점검·정비·이물질 제거 전 전원 차단(LOTO) 준수",
  "코일·강관 중량물 전도·끼임 주의 및 받침목·고임목 확인",
  "지게차 운행구간 제한속도 준수 및 사각지대 보행자 확인",
  "용접·그라인더 화기작업 불티 비산방지 및 소화기 비치",
];

const SHIFT_TEAMS = ["P5", "P9", "P7", "SCP1", "1공무", "2공무", "1품질", "2품질"];

function formatTeamLabel(name: string): string {
  if (!name) return "";
  if (name.endsWith("(야간)")) return name.replace("(야간)", " (야간조)");
  return `${name} (주간조)`;
}

function getProcessByTeamName(teamName: string): string {
  const baseName = teamName.replace(/\s*\((주간|야간)\)/g, "").trim();
  if (["P5", "P9", "P10", "C1", "P1", "P7", "P8"].includes(baseName)) return "조관";
  if (["SL2", "SL5"].includes(baseName)) return "슬리터";
  if (["SCP1", "SCP2"].includes(baseName)) return "도장";
  if (["1출하", "2출하"].includes(baseName)) return "출하";
  if (["1공무", "2공무"].includes(baseName)) return "공무";
  if (["1공장 전기파트", "2공장 전기파트", "전기파트"].includes(baseName)) return "전기";
  if (["1품질", "2품질", "품질파트"].includes(baseName)) return "품질";
  return "전사공통";
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getTodayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function extractDateTimeParts(iso?: string | null) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) {
    return {
      date: getTodayYmd(),
      startHour: "08",
      startMinute: "00",
      endHour: "08",
      endMinute: "15",
    };
  }
  const startH = d.getHours();
  const startM = d.getMinutes();
  const endTotal = Math.min(23 * 60 + 59, startH * 60 + startM + 15);
  return {
    date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    startHour: pad2(startH),
    startMinute: pad2(startM),
    endHour: pad2(Math.floor(endTotal / 60)),
    endMinute: pad2(endTotal % 60),
  };
}

function buildEduIso(dateYmd: string, hour: string, minute: string): string {
  const [y, m, d] = dateYmd.split("-").map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  return new Date(y, m - 1, d, Number(hour) || 0, Number(minute) || 0, 0, 0).toISOString();
}

function getWeekBounds(dateYmd: string) {
  const [y, m, d] = dateYmd.split("-").map(Number);
  const base = y && m && d ? new Date(y, m - 1, d) : new Date();
  const day = base.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base);
  mon.setDate(base.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);

  const weekOfMonth = Math.ceil(mon.getDate() / 7);
  const label = `${mon.getFullYear()}년 ${mon.getMonth() + 1}월 ${weekOfMonth}주차`;
  const startsAt = `${mon.getFullYear()}-${pad2(mon.getMonth() + 1)}-${pad2(mon.getDate())}`;
  const endsAt = `${sun.getFullYear()}-${pad2(sun.getMonth() + 1)}-${pad2(sun.getDate())}`;
  return { label, startsAt, endsAt };
}

function LeaderForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCompanyId = searchParams.get("c") || "";
  const initialTeamId = searchParams.get("t") || "";
  const initialWeekId = searchParams.get("w") || "";

  function handleCloseToPrevPage() {
    setShareModal(null);
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/tbm/regular");
    }
  }

  const [companies, setCompanies] = useState<Company[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [processRules, setProcessRules] = useState<ProcessRule[]>([]);

  const [eduDate, setEduDate] = useState<string>(() => getTodayYmd());
  const [startHour, setStartHour] = useState<string>("08");
  const [startMinute, setStartMinute] = useState<string>("00");
  const [endHour, setEndHour] = useState<string>("08");
  const [endMinute, setEndMinute] = useState<string>("15");

  const [company, setCompany] = useState("");
  const [team, setTeam] = useState("");
  const [activeWeekId, setActiveWeekId] = useState("");
  const [existingSubmissionId, setExistingSubmissionId] = useState<string | null>(null);
  const [loadingExisting, setLoadingExisting] = useState<boolean>(false);

  const [leader, setLeader] = useState("");
  const [healthStatus, setHealthStatus] = useState("이상없음");
  const [dailyHazard, setDailyHazard] = useState("");

  // 기존 저장된 사진 + 새로 첨부할 사진
  const [existingPhotos, setExistingPhotos] = useState<{ path: string; url: string }[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [fileInputKey, setFileInputKey] = useState(0);

const [msg, setMsg] = useState("");
  const [isErrorMsg, setIsErrorMsg] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancelingSubmission, setCancelingSubmission] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const [submittedDone, setSubmittedDone] = useState(false);

  const skipNextAutoLoadRef = useRef(false);
  const [lastSubmittedSnapshot, setLastSubmittedSnapshot] = useState<{
    weekId: string;
    companyId: string;
    teamId: string;
    eduDate: string;
    startHour: string;
    startMinute: string;
    endHour: string;
    endMinute: string;
    leader: string;
    healthStatus: string;
    dailyHazard: string;
    savedPhotos: { path: string; url: string }[];
    workerEntries: WorkerEntry[];
    insertedAckIds: string[];
  } | null>(null);

  async function handleCancelSubmission() {
    if (!lastSubmittedSnapshot || cancelingSubmission) return;
    if (
      !window.confirm(
        "방금 등록한 TBM 제출을 취소하고 작성 화면으로 돌아가시겠습니까?"
      )
    ) {
      return;
    }

    setCancelingSubmission(true);
    try {
      const snap = lastSubmittedSnapshot;

      const { error: delSubError } = await supabase
        .from("tbm_team_submissions")
        .delete()
        .eq("week_id", snap.weekId)
        .eq("company_id", snap.companyId)
        .eq("team_id", snap.teamId);

      if (delSubError) {
        throw new Error("제출 취소 처리 실패: " + delSubError.message);
      }

      if (snap.insertedAckIds.length > 0) {
        await supabase
          .from("tbm_acknowledgements")
          .delete()
          .in("id", snap.insertedAckIds);
      }

      // 작성하던 데이터 그대로 복원
      skipNextAutoLoadRef.current = true;
      setEduDate(snap.eduDate);
      setStartHour(snap.startHour);
      setStartMinute(snap.startMinute);
      setEndHour(snap.endHour);
      setEndMinute(snap.endMinute);
      setCompany(snap.companyId);
      setTeam(snap.teamId);
      setActiveWeekId(snap.weekId);
      setExistingSubmissionId(null);
      setLeader(snap.leader);
      setHealthStatus(snap.healthStatus);
      setDailyHazard(snap.dailyHazard);
      setExistingPhotos(snap.savedPhotos);
      setWorkerEntries(snap.workerEntries);

      setShareModal(null);
      setSubmittedDone(false);
      setLastSubmittedSnapshot(null);
      setNotice(
        "제출이 취소되었습니다. 작성하시던 내용이 그대로 유지되어 있으니 수정 후 다시 등록해 주세요.",
        false
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      alert(err?.message || "제출 취소 중 오류가 발생했습니다.");
    } finally {
      setCancelingSubmission(false);
    }
  }

  // 제출/수정 완료 후 QR / URL / 카톡 공유 모달 상태
  const [shareModal, setShareModal] = useState<{
    companyName: string;
    teamName: string;
    leaderName: string;
    dateTimeText: string;
    hazardText: string;
    shareUrl: string;
    qrDataUrl: string;
    isEdited: boolean;
  } | null>(null);
  const [shareCopyMsg, setShareCopyMsg] = useState("");

  // 한 폰에서 조원 서명 같이 받기 (현장 합동 서명 모달)
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [modalMsg, setModalMsg] = useState("");
  const [workerName, setWorkerName] = useState("");
  const [workerSelectedRules, setWorkerSelectedRules] = useState<string[]>([]);
  const [workerEntries, setWorkerEntries] = useState<WorkerEntry[]>([]);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [submittedWorkers, setSubmittedWorkers] = useState<
    { id: string; worker_name: string; status?: string; is_individual_scheduled?: boolean }[]
  >([]);
  const [loadingWorkers, setLoadingWorkers] = useState(false);

  const latestEmphasisTopic = weeks[0]?.topic || "";

  function setNotice(text: string, isError = false) {
    setMsg(text);
    setIsErrorMsg(isError);
  }

  async function loadSubmittedWorkers(
    targetWeek: string,
    targetCompany: string,
    targetTeam: string
  ) {
    if (!configured || !targetWeek || !targetCompany || !targetTeam) {
      setSubmittedWorkers([]);
      return;
    }
    setLoadingWorkers(true);
    const { data } = await supabase
      .from("tbm_acknowledgements")
      .select("id, worker_name, status, is_individual_scheduled")
      .eq("week_id", targetWeek)
      .eq("company_id", targetCompany)
      .eq("team_id", targetTeam)
      .order("id", { ascending: true });
    setSubmittedWorkers(data || []);
    setLoadingWorkers(false);
  }

  useEffect(() => {
    if (activeWeekId && company && team) {
      loadSubmittedWorkers(activeWeekId, company, team);
    } else {
      setSubmittedWorkers([]);
    }
  }, [activeWeekId, company, team]);

  useEffect(() => {
    if (!configured) return;
    (async () => {
      const todayYmd = getTodayYmd();
const [c, t, w, r] = await Promise.all([
        supabase.from("companies").select("id,name").eq("active", true).order("name"),
        supabase.from("teams").select("id,name,company_id").eq("active", true).order("name"),
        supabase
          .from("tbm_weeks")
          .select("id,week_label,topic,starts_at,ends_at")
          .eq("is_published", true)
          .gte("starts_at", "2026-12-07")
          .lte("starts_at", todayYmd)
          .order("starts_at", { ascending: false })
          .limit(20),
        supabase
          .from("tbm_process_rules")
          .select("id,process_name,rule_text")
          .eq("active", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
      ]);

      const companyOrder = ["동아스틸", "다인스틸", "나로스틸", "세현스틸", "에스로지스"];
      const loadedCompanies = (c.data || []).sort(
        (a, b) => companyOrder.indexOf(a.name) - companyOrder.indexOf(b.name)
      );
      const loadedTeams = t.data || [];
      const loadedWeeks = (w.data as Week[]) || [];

      setCompanies(loadedCompanies);
      setTeams(loadedTeams);
      setWeeks(loadedWeeks);
      setProcessRules((r.data as ProcessRule[]) || []);

      if (initialCompanyId && loadedCompanies.some((item) => item.id === initialCompanyId)) {
        setCompany(initialCompanyId);
        if (
          initialTeamId &&
          loadedTeams.some((item) => item.id === initialTeamId && item.company_id === initialCompanyId)
        ) {
          setTeam(initialTeamId);
        }
      } else if (initialTeamId) {
        const matchedTeam = loadedTeams.find((item) => item.id === initialTeamId);
        if (matchedTeam) {
          setCompany(matchedTeam.company_id);
          setTeam(matchedTeam.id);
        }
      }

      if (initialWeekId && loadedWeeks.some((item) => item.id === initialWeekId)) {
        setActiveWeekId(initialWeekId);
      } else {
        const currentWeekMatch = loadedWeeks.find(
          (item) =>
            item.starts_at &&
            item.ends_at &&
            item.starts_at <= todayYmd &&
            item.ends_at >= todayYmd
        );
        if (currentWeekMatch) {
          setActiveWeekId(currentWeekMatch.id);
        }
      }
    })();
  }, [initialCompanyId, initialTeamId, initialWeekId]);

// 회사·조 선택 시 기존에 제출한 내역이 있으면 자동으로 불러와서 수정 모드로 전환
  useEffect(() => {
    if (skipNextAutoLoadRef.current) {
      skipNextAutoLoadRef.current = false;
      return;
    }
    if (!configured || !company || !team) {
      setExistingSubmissionId(null);
      setExistingPhotos([]);
      return;
    }

    let active = true;
    (async () => {
      setLoadingExisting(true);
      const todayYmd = getTodayYmd();

      let targetWeek = initialWeekId || "";
      if (!targetWeek) {
        const matchedW = weeks.find(
          (w) =>
            w.starts_at &&
            w.ends_at &&
            w.starts_at <= todayYmd &&
            w.ends_at >= todayYmd
        );
        if (matchedW) targetWeek = matchedW.id;
      }

      let foundSub: any = null;
      if (targetWeek) {
        const { data } = await supabase
          .from("tbm_team_submissions")
          .select("*")
          .eq("week_id", targetWeek)
          .eq("company_id", company)
          .eq("team_id", team)
          .maybeSingle();
        if (data) foundSub = data;
      }

      if (!active) return;

      if (foundSub) {
        setExistingSubmissionId(foundSub.id);
        setActiveWeekId(foundSub.week_id);
        setLeader(foundSub.leader_name || "");
        setHealthStatus(foundSub.health_status || "이상없음");
        setDailyHazard(foundSub.daily_hazard || "");

        const parts = extractDateTimeParts(foundSub.submitted_at);
        setEduDate(parts.date);
        setStartHour(parts.startHour);
        setStartMinute(parts.startMinute);
        setEndHour(parts.endHour);
        setEndMinute(parts.endMinute);

        const rawPaths: string[] =
          Array.isArray(foundSub.photo_paths) && foundSub.photo_paths.length > 0
            ? foundSub.photo_paths
            : foundSub.photo_path
            ? [foundSub.photo_path]
            : [];

        const loadedExisting: { path: string; url: string }[] = [];
        for (const p of rawPaths) {
          if (!p) continue;
          const { data: signed } = await supabase.storage
            .from("tbm-photos")
            .createSignedUrl(p, 3600);
          if (signed?.signedUrl) {
            loadedExisting.push({ path: p, url: signed.signedUrl });
          }
        }
        if (active) setExistingPhotos(loadedExisting);
} else {
        const pickedTeam = teams.find((item) => item.id === team);
        const isNight = Boolean(pickedTeam?.name?.includes("야간"));
        setExistingSubmissionId(null);
        setExistingPhotos([]);
        setLeader("");
        setHealthStatus("이상없음");
        setDailyHazard("");
        setEduDate(todayYmd);
        setStartHour(isNight ? "20" : "08");
        setStartMinute("00");
        setEndHour(isNight ? "20" : "08");
        setEndMinute("15");
      }

      setLoadingExisting(false);
    })();

    return () => {
      active = false;
    };
  }, [company, team, initialWeekId, weeks]);

const filtered = teams.filter((t) => t.company_id === company);
  const selectedCompanyName = companies.find((c) => c.id === company)?.name || "";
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
  const orderedTeams = [...filtered].sort((a, b) => {
    const order = teamOrder[selectedCompanyName] || [];
    return order.indexOf(a.name) - order.indexOf(b.name);
  });

  const selectedTeamObj = teams.find((t) => t.id === team);
  const currentProcess = selectedTeamObj ? getProcessByTeamName(selectedTeamObj.name) : "전사공통";
  const normalizeProc = (s: string) => (s || "").replace(/\s+/g, "").trim();
  const matchedProcessRules = processRules.filter(
    (r) => normalizeProc(r.process_name) === normalizeProc(currentProcess)
  );
  const matchedCommonRules = processRules.filter(
    (r) => normalizeProc(r.process_name).includes("전사공통")
  );
  const combinedRules = [...matchedProcessRules, ...matchedCommonRules].filter(
    (rule, idx, arr) => arr.findIndex((item) => item.id === rule.id) === idx
  );
  const applicableRules = combinedRules.length > 0 ? combinedRules : processRules;
  const minRequiredRules = Math.min(2, applicableRules.length);

  function toggleWorkerRule(ruleText: string, checked: boolean) {
    if (checked) {
      setWorkerSelectedRules((prev) => (prev.includes(ruleText) ? prev : [...prev, ruleText]));
    } else {
      setWorkerSelectedRules((prev) => prev.filter((item) => item !== ruleText));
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

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#000";
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => setIsDrawing(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  function addWorkerEntry() {
    const trimmed = workerName.trim();
    setModalMsg("");

    if (!trimmed) {
      setModalMsg("작업자 이름을 입력해 주세요.");
      return;
    }
    if (minRequiredRules > 0 && workerSelectedRules.length < minRequiredRules) {
      setModalMsg(`중점 안전수칙을 ${minRequiredRules}개 이상 체크해 주세요.`);
      return;
    }
    if (!hasDrawn || !canvasRef.current) {
      setModalMsg("서명란에 서명해 주세요.");
      return;
    }

    const sig = canvasRef.current.toDataURL("image/png");
    setWorkerEntries((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        worker_name: trimmed,
        selected_rules: workerSelectedRules,
        signature_data: sig,
      },
    ]);
    setWorkerName("");
    setWorkerSelectedRules([]);
    clearCanvas();
    setModalMsg(`${trimmed}님이 서명 명단에 추가되었습니다.`);
  }

  function removeWorkerEntry(id: string) {
    setWorkerEntries((prev) => prev.filter((item) => item.id !== id));
  }

  async function compressImage(rawFile: File): Promise<Blob | File> {
    if (!rawFile.type.startsWith("image/")) return rawFile;
    return new Promise((resolve) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(rawFile);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const maxSide = 1280;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawFile);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size < rawFile.size) resolve(blob);
            else resolve(rawFile);
          },
          "image/jpeg",
          0.75
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(rawFile);
      };
      img.src = objectUrl;
    });
  }

  function handleFilesChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;
    const oversized = picked.find((f) => f.size > 20 * 1024 * 1024);
    if (oversized) {
      setNotice("사진 한 장당 20MB 이하로 올려 주세요.", true);
      setFileInputKey((k) => k + 1);
      return;
    }
    const newUrls = picked.map((f) => URL.createObjectURL(f));
    setFiles((prev) => [...prev, ...picked]);
    setPreviewUrls((prev) => [...prev, ...newUrls]);
    setNotice("", false);
    setFileInputKey((k) => k + 1);
  }

  function handleRemoveNewPhoto(index: number) {
    setPreviewUrls((prev) => {
      if (prev[index]) URL.revokeObjectURL(prev[index]);
      return prev.filter((_, idx) => idx !== index);
    });
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleRemoveExistingPhoto(pathToRemove: string) {
    setExistingPhotos((prev) => prev.filter((item) => item.path !== pathToRemove));
  }

  function clearNewPhotos() {
    previewUrls.forEach((url) => URL.revokeObjectURL(url));
    setPreviewUrls([]);
    setFiles([]);
    setFileInputKey((k) => k + 1);
  }

  // 제출 완료 후 모든 입력 칸 빈칸으로 초기화
  function resetFormToBlank() {
    setEduDate(getTodayYmd());
    setStartHour("08");
    setStartMinute("00");
    setEndHour("08");
    setEndMinute("15");
    setCompany("");
    setTeam("");
    setActiveWeekId("");
    setExistingSubmissionId(null);
    setLeader("");
    setHealthStatus("이상없음");
    setDailyHazard("");
    setExistingPhotos([]);
    clearNewPhotos();
    setWorkerEntries([]);
    setWorkerName("");
    setWorkerSelectedRules([]);
    clearCanvas();
    setBatchModalOpen(false);
    setSubmittedWorkers([]);
  }

  async function resolveWeekIdForDate(targetDateYmd: string): Promise<string> {
    if (activeWeekId && weeks.some((w) => w.id === activeWeekId)) {
      return activeWeekId;
    }
    if (initialWeekId && weeks.some((w) => w.id === initialWeekId)) {
      return initialWeekId;
    }
    const localMatched = weeks.find(
      (w) =>
        w.starts_at &&
        w.ends_at &&
        w.starts_at <= targetDateYmd &&
        w.ends_at >= targetDateYmd
    );
    if (localMatched) return localMatched.id;

    const { data: dbMatched } = await supabase
      .from("tbm_weeks")
      .select("id")
      .eq("is_published", true)
      .lte("starts_at", targetDateYmd)
      .gte("ends_at", targetDateYmd)
      .order("starts_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (dbMatched?.id) return dbMatched.id;

    const { label, startsAt, endsAt } = getWeekBounds(targetDateYmd);
    const { data: created } = await supabase
      .from("tbm_weeks")
      .insert({
        title: "현장 위험예지(TBM)",
        topic: latestEmphasisTopic || "작업 전 위험예지 및 공정별 안전수칙 준수",
        content: "-",
        week_label: label,
        starts_at: startsAt,
        ends_at: endsAt,
        is_published: true,
      })
      .select("id,week_label,topic,starts_at,ends_at")
      .single();

    if (created?.id) {
      setWeeks((prev) => [created as Week, ...prev]);
      return created.id;
    }

    return weeks[0]?.id || "";
  }

  async function openSharePopupForTeam(params: {
    weekId: string;
    companyId: string;
    teamId: string;
    leaderName: string;
    dateTimeText: string;
    hazardText: string;
    isEdited: boolean;
  }) {
const cName = companies.find((c) => c.id === params.companyId)?.name || "";
    const rawTName = teams.find((t) => t.id === params.teamId)?.name || "";
    const tName = formatTeamLabel(rawTName);
    const shareUrl = `${window.location.origin}/tbm?w=${encodeURIComponent(
      params.weekId
    )}&c=${encodeURIComponent(params.companyId)}&t=${encodeURIComponent(params.teamId)}`;

    let qrDataUrl = "";
    try {
      qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 220, margin: 2 });
    } catch {
      qrDataUrl = "";
    }

    setShareCopyMsg("");
    setShareModal({
      companyName: cName,
      teamName: tName,
      leaderName: params.leaderName,
      dateTimeText: params.dateTimeText,
      hazardText: params.hazardText,
      shareUrl,
      qrDataUrl,
      isEdited: params.isEdited,
    });
  }

  async function upload() {
    if (submitting) return;
    setNotice("", false);
    setCanRetry(false);
    setSubmittedDone(false);

    if (!eduDate) {
      setNotice("실시 일자를 선택해 주세요.", true);
      return;
    }
    const startTotalMin = Number(startHour) * 60 + Number(startMinute);
    const endTotalMin = Number(endHour) * 60 + Number(endMinute);
    if (endTotalMin < startTotalMin) {
      setNotice("종료 시간은 시작 시간 이후로 선택해 주세요.", true);
      return;
    }
    if (!company || !team || !leader.trim()) {
      setNotice("소속 회사, 소속 조, 조장 성명을 입력해 주세요.", true);
      return;
    }
    if (!dailyHazard.trim()) {
      setNotice("금일 주요 작업 및 중점 위험요인·안전대책을 입력해 주세요.", true);
      return;
    }

    const wasEditing = Boolean(existingSubmissionId);
    const savedCompanyId = company;
    const savedTeamId = team;
    const savedLeaderName = leader.trim();
    const savedDateTimeText = `${eduDate} (${startHour}:${startMinute} ~ ${endHour}:${endMinute})`;
    const hazardFinal = dailyHazard.trim();
    const eduIso = buildEduIso(eduDate, startHour, startMinute);

    setSubmitting(true);
    setNotice(
      wasEditing ? "TBM 수정 내용을 저장하는 중..." : "현장 TBM 등록 및 서명 공유 링크 생성 중...",
      false
    );

    try {
      const targetWeekId = await resolveWeekIdForDate(eduDate);
      if (!targetWeekId) {
        throw new Error("TBM 주차 정보를 확인할 수 없습니다. 관리자에게 문의해 주세요.");
      }

      const newlyUploadedPaths: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const currentFile = files[i];
        const compressed = await compressImage(currentFile);
        const isJpeg = compressed !== currentFile;
        const ext = isJpeg ? "jpg" : currentFile.name.split(".").pop() || "jpg";
        const path = `${targetWeekId}/${savedTeamId}/${Date.now()}_${i}.${ext}`;
        const up = await supabase.storage.from("tbm-photos").upload(path, compressed, {
          upsert: false,
          contentType: isJpeg ? "image/jpeg" : currentFile.type,
        });
        if (up.error) {
          throw new Error(`사진(${i + 1}번째) 업로드 실패: ` + up.error.message);
        }
        newlyUploadedPaths.push(path);
      }

      const combinedPhotoPaths = [
        ...existingPhotos.map((item) => item.path),
        ...newlyUploadedPaths,
      ];
      const primaryPath = combinedPhotoPaths.length > 0 ? combinedPhotoPaths[0] : "";

      const { error } = await supabase.from("tbm_team_submissions").upsert(
        {
          week_id: targetWeekId,
          company_id: savedCompanyId,
          team_id: savedTeamId,
          leader_name: savedLeaderName,
          health_status: healthStatus,
          daily_hazard: hazardFinal,
          photo_path: primaryPath,
          photo_paths: combinedPhotoPaths,
          submitted_at: eduIso,
        },
        { onConflict: "week_id,team_id" }
      );

      if (error) {
        throw new Error("TBM 저장 실패: " + error.message);
      }

let insertedAckIds: string[] = [];
      if (workerEntries.length > 0) {
        const rows = workerEntries.map((entry) => ({
          week_id: targetWeekId,
          company_id: savedCompanyId,
          team_id: savedTeamId,
          worker_name: entry.worker_name,
          selected_rules: entry.selected_rules || [],
          signature_data: entry.signature_data,
          status: "완료",
          is_individual_scheduled: false,
          acknowledged_at: eduIso,
        }));
        const { data: insertedAcks, error: ackError } = await supabase
          .from("tbm_acknowledgements")
          .insert(rows)
          .select("id");
        if (ackError) {
          throw new Error("현장 합동 서명 저장 실패: " + ackError.message);
        }
        insertedAckIds = (insertedAcks || []).map((item: any) => item.id);
      }

      // 제출 취소 시 그대로 복원할 사진 URL 및 입력 데이터 스냅샷 생성
      const snapshotPhotos: { path: string; url: string }[] = [...existingPhotos];
      for (const p of newlyUploadedPaths) {
        const { data: signed } = await supabase.storage
          .from("tbm-photos")
          .createSignedUrl(p, 3600);
        if (signed?.signedUrl) {
          snapshotPhotos.push({ path: p, url: signed.signedUrl });
        }
      }

      setLastSubmittedSnapshot({
        weekId: targetWeekId,
        companyId: savedCompanyId,
        teamId: savedTeamId,
        eduDate,
        startHour,
        startMinute,
        endHour,
        endMinute,
        leader: savedLeaderName,
        healthStatus,
        dailyHazard: hazardFinal,
        savedPhotos: snapshotPhotos,
        workerEntries: [...workerEntries],
        insertedAckIds,
      });

      // 1) 방금 제출된 정보로 공유 팝업 열기
      await openSharePopupForTeam({
        weekId: targetWeekId,
        companyId: savedCompanyId,
        teamId: savedTeamId,
        leaderName: savedLeaderName,
        dateTimeText: savedDateTimeText,
        hazardText: hazardFinal,
        isEdited: wasEditing,
      });

      // 2) 뒷배경 입력 폼은 모두 빈칸으로 초기화
      resetFormToBlank();
      setSubmittedDone(true);
      setNotice(
        wasEditing
          ? "TBM 수정 내용이 저장되었으며 입력란이 초기화되었습니다."
          : "TBM 등록이 완료되었으며 입력란이 초기화되었습니다.",
        false
      );
    } catch (err: any) {
      setNotice(
        (err?.message || "전송 중 오류가 발생했습니다.") +
          " 입력하신 내용은 유지되니 [다시 시도]를 눌러 주세요.",
        true
      );
      setCanRetry(true);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyShareUrl() {
    if (!shareModal) return;
    try {
      await navigator.clipboard.writeText(shareModal.shareUrl);
      setShareCopyMsg("서명 링크가 복사되었습니다! 단톡방에 붙여넣기 하세요.");
    } catch {
      window.prompt("아래 링크를 복사해 단톡방에 공유해 주세요:", shareModal.shareUrl);
    }
  }

  async function shareToKakaoOrMobile() {
    if (!shareModal) return;
    const text = `[DOSCO 현장 TBM 서명 요청]\n• 소속/조: ${shareModal.companyName} / ${shareModal.teamName}\n• 일시: ${shareModal.dateTimeText}\n• 금일 위험요인: ${shareModal.hazardText}\n\n아래 링크를 눌러 공정 안전수칙 체크 및 본인 서명을 완료해 주세요.\n${shareModal.shareUrl}`;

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

  const isEditMode = Boolean(existingSubmissionId);

  return (
    <main className="mobile">
      <div className="row" style={{ gap: 8, marginBottom: 10 }}>
        <Link href="/tbm/regular" className="btn secondary">
          ← 라인별 정기 TBM
        </Link>
        <Link href="/tbm/status" className="btn secondary">
          실시 현황
        </Link>
      </div>

      <div className="mobilehero">
        <div style={{ fontSize: 12, opacity: 0.85 }}>DONG-A STEEL · FIELD TBM</div>
        <h1>{isEditMode ? "조장 현장 TBM 내용 수정" : "조장 현장 TBM 실시 등록"}</h1>
        <div style={{ fontSize: 13, opacity: 0.9 }}>
          {isEditMode
            ? "제출한 TBM 내용을 수정하고 저장할 수 있습니다"
            : "등록 즉시 QR코드 · 카톡 서명 링크 자동 생성"}
        </div>
      </div>

      {isEditMode && (
        <div
          className="card"
          style={{
            marginBottom: 12,
            padding: "10px 14px",
            background: "#fffbeb",
            border: "1.5px solid #fcd34d",
            fontSize: 13,
            color: "#92400e",
            fontWeight: 700,
          }}
        >
          ✏️ 이미 등록된 TBM 내역을 불러왔습니다. 내용을 수정한 뒤 하단 [수정 내용 저장]을 눌러 주세요.
        </div>
      )}

      {latestEmphasisTopic && (
        <div
          className="card"
          style={{
            marginBottom: 12,
            padding: "10px 14px",
            background: "#eff6ff",
            border: "1px solid #93c5fd",
            fontSize: 13,
            color: "#1e3a8a",
          }}
        >
          <b>📢 금주 현장 강조 포인트:</b> {latestEmphasisTopic}
        </div>
      )}

      <div className="card">
        {!configured && <p className="muted">Supabase 연결 후 사용할 수 있습니다.</p>}
        {loadingExisting && (
          <p className="muted" style={{ fontSize: 13 }}>
            기존 TBM 등록 내역을 확인하는 중...
          </p>
        )}

        <div className="field" style={{ marginTop: 0 }}>
          <label>1. 실시 일자 및 TBM 시간</label>
          <input
            type="date"
            className="input"
            value={eduDate}
            onChange={(e) => setEduDate(e.target.value)}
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
            <select value={startHour} onChange={(e) => setStartHour(e.target.value)}>
              {Array.from({ length: 24 }, (_, h) => pad2(h)).map((h) => (
                <option key={h} value={h}>
                  {h}시
                </option>
              ))}
            </select>
            <select value={startMinute} onChange={(e) => setStartMinute(e.target.value)}>
              {Array.from({ length: 60 }, (_, m) => pad2(m)).map((m) => (
                <option key={m} value={m}>
                  {m}분
                </option>
              ))}
            </select>
            <span style={{ textAlign: "center", fontWeight: 700, color: "#475569" }}>~</span>
            <select value={endHour} onChange={(e) => setEndHour(e.target.value)}>
              {Array.from({ length: 24 }, (_, h) => pad2(h)).map((h) => (
                <option key={h} value={h}>
                  {h}시
                </option>
              ))}
            </select>
            <select value={endMinute} onChange={(e) => setEndMinute(e.target.value)}>
              {Array.from({ length: 60 }, (_, m) => pad2(m)).map((m) => (
                <option key={m} value={m}>
                  {m}분
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label>2. 소속 회사</label>
          <select
            value={company}
            onChange={(e) => {
              setCompany(e.target.value);
              setTeam("");
              setWorkerSelectedRules([]);
              setSubmittedDone(false);
              clearNewPhotos();
            }}
          >
            <option value="">회사 선택</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>3. 소속 조 (라인)</label>
          <select
            value={team}
            onChange={(e) => {
              setTeam(e.target.value);
              setWorkerSelectedRules([]);
              setSubmittedDone(false);
              clearNewPhotos();
            }}
          >
<option value="">조 선택</option>
            {orderedTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {formatTeamLabel(t.name)}
              </option>
            ))}
          </select>
        </div>

        {/* 선택한 조의 공정별 중점 안전수칙 자동 안내 */}
        {team && applicableRules.length > 0 && (
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #cbd5e1",
              borderRadius: 10,
              padding: 11,
              marginTop: 12,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
              ⚙️ [{currentProcess} 공정] 작업자 체크용 중점 안전수칙 ({applicableRules.length}개)
            </div>
            <ul style={{ margin: "0 0 0 16px", padding: 0, fontSize: 12.5, color: "#334155", lineHeight: 1.5 }}>
              {applicableRules.slice(0, 5).map((r) => (
                <li key={r.id}>{r.rule_text}</li>
              ))}
            </ul>
            <div style={{ fontSize: 11.5, color: "#2563eb", marginTop: 6, fontWeight: 600 }}>
              ※ 공유 링크를 받은 작업자들은 위 안전수칙 중 2개 이상을 직접 체크 후 서명합니다.
            </div>
          </div>
        )}

{/* 우리 조 작업자 서명 현황 영역 제거됨 */}

        <div className="field">
          <label>4. 조장(실시자) 성명</label>
          <input
            className="input"
            value={leader}
            onChange={(e) => setLeader(e.target.value)}
            placeholder="조장 이름 입력"
          />
        </div>

        <div className="field">
          <label>5. 작업자 건강 및 보호구 상태 점검</label>
          <select value={healthStatus} onChange={(e) => setHealthStatus(e.target.value)}>
            <option value="이상없음">전원 이상없음 (보호구 착용 및 건강 양호)</option>
            <option value="보호구 보완 조치 완료">보호구 미비자 보완 조치 후 작업 투입</option>
            <option value="건강 이상자 작업 조정">건강 이상자(음주·피로 등) 작업 제외/조정</option>
          </select>
        </div>

        <div className="field">
          <label>6. 금일 주요 작업 및 중점 위험요인·안전대책</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 8 }}>
            {QUICK_HAZARD_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() =>
                  setDailyHazard((prev) =>
                    prev.includes(chip) ? prev : prev ? `${prev}\n- ${chip}` : `- ${chip}`
                  )
                }
                style={{
                  padding: "4px 8px",
                  borderRadius: 999,
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  color: "#334155",
                  fontSize: 11.5,
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                + {chip.slice(0, 18)}...
              </button>
            ))}
          </div>
          <textarea
            value={dailyHazard}
            onChange={(e) => setDailyHazard(e.target.value)}
            rows={3}
            placeholder="금일 작업 내용과 핵심 위험요인·안전대책을 입력하거나 위 버튼을 눌러 추가하세요."
          />
        </div>

        <div className="field">
          <label>7. 현장 TBM 실시 사진 (선택 · 첨부 없이도 등록 가능)</label>
          <div className="upload">
            <input
              key={fileInputKey}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesChange}
            />
            <p className="muted">
              {existingPhotos.length + files.length > 0
                ? `현재 사진 ${existingPhotos.length + files.length}장 (추가 첨부 또는 우측 상단 ×로 삭제 가능)`
                : "사진이 있는 경우 촬영하거나 사진첩에서 선택해 주세요. (미첨부 시에도 등록 가능)"}
            </p>
          </div>

          {(existingPhotos.length > 0 || previewUrls.length > 0) && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))",
                gap: 8,
                marginTop: 10,
              }}
            >
              {existingPhotos.map((item, idx) => (
                <div
                  key={item.path}
                  style={{
                    position: "relative",
                    borderRadius: 8,
                    overflow: "hidden",
                    border: "1.5px solid #93c5fd",
                    aspectRatio: "1 / 1",
                    background: "#f8fafc",
                  }}
                >
                  <img
                    src={item.url}
                    alt={`기존 사진 ${idx + 1}`}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveExistingPhoto(item.path)}
                    title="기존 사진 삭제"
                    style={{
                      position: "absolute",
                      top: 4,
                      right: 4,
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      border: "none",
                      background: "rgba(220, 38, 38, 0.88)",
                      color: "#fff",
                      fontSize: 14,
                      fontWeight: "bold",
                      cursor: "pointer",
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}

              {previewUrls.map((url, idx) => (
                <div
                  key={url}
                  style={{
                    position: "relative",
                    borderRadius: 8,
                    overflow: "hidden",
                    border: "1px solid #cbd5e1",
                    aspectRatio: "1 / 1",
                    background: "#f8fafc",
                  }}
                >
                  <img
                    src={url}
                    alt={`새 첨부 미리보기 ${idx + 1}`}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveNewPhoto(idx)}
                    title="첨부 취소"
                    style={{
                      position: "absolute",
                      top: 4,
                      right: 4,
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      border: "none",
                      background: "rgba(15, 23, 42, 0.78)",
                      color: "#fff",
                      fontSize: 14,
                      fontWeight: "bold",
                      cursor: "pointer",
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 현장 한 폰 서명 보조 기능 */}
        <div
          style={{
            marginTop: 14,
            marginBottom: 16,
            padding: 12,
            borderRadius: 10,
            border: "1px solid #cbd5e1",
            background: "#f8fafc",
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>
            휴대폰 미소지 작업자 현장 서명 (선택)
          </div>
          <p style={{ fontSize: 12, color: "#475569", margin: "0 0 8px 0" }}>
            기본은 저장 후 <b>카톡·QR 공유</b>로 각자 서명하며, 현장 폰에서 바로 서명을 추가할 때만 아래 버튼을 누르세요.
          </p>
          <button
            type="button"
            className="btn secondary"
            style={{
              width: "100%",
              background: "#eff6ff",
              borderColor: "#93c5fd",
              color: "#1e3a8a",
              fontWeight: 700,
              fontSize: 13,
            }}
            onClick={() => {
              setModalMsg("");
              setBatchModalOpen(true);
            }}
          >
            + 이 기기에서 작업자 서명 추가 ({workerEntries.length}명)
          </button>
        </div>

        <button
          className="btn"
          style={{
            width: "100%",
            padding: "14px",
            fontSize: 15,
            fontWeight: 800,
            ...(isEditMode ? { background: "#1d4ed8", borderColor: "#1d4ed8" } : {}),
          }}
          onClick={upload}
          disabled={submitting}
        >
          {submitting
            ? "저장 중..."
            : isEditMode
            ? "💾 수정 내용 저장 및 공유 팝업 열기"
            : "TBM 실시 등록 및 서명 QR·카톡 공유"}
        </button>

        {msg && (
          <div style={{ marginTop: 10, textAlign: "center" }}>
            <p
              className="muted"
              style={{
                color: isErrorMsg || canRetry ? "#dc2626" : "#15803d",
                fontWeight: 700,
                marginBottom: canRetry ? 8 : 0,
              }}
            >
              {msg}
            </p>
            {canRetry && (
              <button
                type="button"
                className="btn"
                style={{ background: "#dc2626", borderColor: "#dc2626", padding: "8px 16px" }}
                onClick={upload}
                disabled={submitting}
              >
                다시 시도
              </button>
            )}
          </div>
        )}
      </div>

{/* 하단 홈으로 / 종료하기 / 제출 취소 카드 */}
      <div
        className="card"
        style={{
          marginTop: 12,
          textAlign: "center",
          border: submittedDone ? "1.5px solid #86efac" : undefined,
          background: submittedDone ? "#f0fdf4" : undefined,
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4, color: "#0f172a" }}>
          {submittedDone ? "✅ TBM 제출이 완료되었습니다!" : "작성을 완료하셨나요?"}
        </div>
        <p className="muted" style={{ fontSize: 12.5, margin: "0 0 10px 0" }}>
          {submittedDone
            ? "홈으로 이동하거나 종료하기를 누르세요. 내용을 고치려면 [제출 취소]를 누르세요."
            : "메인 홈 화면으로 이동하거나 종료하기를 눌러 이전 화면으로 돌아갈 수 있습니다."}
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              submittedDone && lastSubmittedSnapshot ? "1fr 1fr 1fr" : "1fr 1fr",
            gap: 8,
          }}
        >
          <Link
            href="/"
            className="btn"
            style={{
              display: "block",
              width: "100%",
              textAlign: "center",
              textDecoration: "none",
              padding: "11px 6px",
              fontSize: 13,
            }}
          >
            🏠 홈으로
          </Link>
          <Link
            href="/tbm/regular"
            className="btn secondary"
            style={{
              display: "block",
              width: "100%",
              textAlign: "center",
              textDecoration: "none",
              padding: "11px 6px",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            종료하기
          </Link>
          {submittedDone && lastSubmittedSnapshot && (
            <button
              type="button"
              className="btn secondary"
              disabled={cancelingSubmission}
              onClick={handleCancelSubmission}
              style={{
                width: "100%",
                padding: "11px 6px",
                fontSize: 13,
                fontWeight: 700,
                background: "#fef2f2",
                borderColor: "#fca5a5",
                color: "#dc2626",
              }}
            >
              {cancelingSubmission ? "취소 중..." : "↩ 제출 취소"}
            </button>
          )}
        </div>
      </div>

      {/* ==================== 제출/수정 후 QR 코드 · URL 복사 · 카톡 공유 팝업 ==================== */}
      {shareModal && (
        <div
          onClick={handleCloseToPrevPage}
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
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <span className="pill ok" style={{ fontSize: 12 }}>
                {shareModal.isEdited ? "TBM 수정 완료 · 작업자 서명 공유" : "TBM 등록 완료 · 작업자 서명 요청"}
              </span>
              <button
                type="button"
                className="btn secondary"
                onClick={handleCloseToPrevPage}
                style={{
                  padding: "5px 12px",
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                ✕ 닫기
              </button>
            </div>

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
                onClick={shareToKakaoOrMobile}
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
                onClick={copyShareUrl}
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
                ✍️ 이 휴대폰에서 바로 작업자 서명받기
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

<div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 8,
                marginTop: 12,
                paddingTop: 12,
                borderTop: "1px solid #e2e8f0",
              }}
            >
              <Link
                href="/"
                className="btn secondary"
                style={{
                  textAlign: "center",
                  textDecoration: "none",
                  padding: "10px 6px",
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                🏠 홈으로
              </Link>
              <Link
                href="/tbm/regular"
                className="btn secondary"
                onClick={() => setShareModal(null)}
                style={{
                  textAlign: "center",
                  textDecoration: "none",
                  padding: "10px 6px",
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                종료하기
              </Link>
              <button
                type="button"
                className="btn secondary"
                disabled={cancelingSubmission}
                onClick={handleCancelSubmission}
                style={{
                  padding: "10px 6px",
                  fontSize: 13,
                  fontWeight: 700,
                  background: "#fef2f2",
                  borderColor: "#fca5a5",
                  color: "#dc2626",
                }}
              >
                {cancelingSubmission ? "취소 중..." : "↩ 제출 취소"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 현장 합동 서명 보조 모달 */}
      {batchModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            zIndex: 999,
            overflowY: "auto",
            padding: 14,
          }}
        >
          <div className="card" style={{ maxWidth: 480, margin: "12px auto", background: "#fff", borderRadius: 14 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingBottom: 10,
                marginBottom: 12,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>작업자 안전수칙 체크 · 서명 추가</h3>
                <div className="muted" style={{ fontSize: 12 }}>
                  이름 입력 → 안전수칙 {minRequiredRules}개 이상 체크 → 서명
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => setBatchModalOpen(false)}
              >
                닫기
              </button>
            </div>

            <div className="field" style={{ marginTop: 0 }}>
              <label>작업자 이름</label>
              <input
                className="input"
                value={workerName}
                onChange={(e) => setWorkerName(e.target.value)}
                placeholder="작업자 성명 입력"
              />
            </div>

            {applicableRules.length > 0 && (
              <div
                style={{
                  background: "#eff6ff",
                  border: "1.5px solid #93c5fd",
                  borderRadius: 10,
                  padding: 11,
                  marginTop: 10,
                  marginBottom: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <b style={{ fontSize: 13, color: "#1e3a8a" }}>[{currentProcess} 공정] 중점 안전수칙 체크</b>
                  <span className={`pill ${workerSelectedRules.length >= minRequiredRules ? "ok" : "wait"}`} style={{ fontSize: 11 }}>
                    {workerSelectedRules.length}개 선택
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {applicableRules.map((rule) => {
                    const checked = workerSelectedRules.includes(rule.rule_text);
                    return (
                      <label
                        key={rule.id}
                        className="checkrow"
                        style={{
                          margin: 0,
                          padding: "7px 9px",
                          borderRadius: 8,
                          border: checked ? "1.5px solid #2563eb" : "1px solid #cbd5e1",
                          background: checked ? "#dbeafe" : "#fff",
                          fontSize: 12.5,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => toggleWorkerRule(rule.rule_text, e.target.checked)}
                        />
                        <span>{rule.rule_text}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="field">
              <label>본인 서명</label>
              <div style={{ border: "2px dashed #cbd5e1", borderRadius: 8, background: "#fff" }}>
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={120}
                  style={{ width: "100%", height: 120, touchAction: "none", display: "block" }}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                />
                <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 10px", borderTop: "1px solid #e5e7eb" }}>
                  <span style={{ fontSize: 12, color: "#64748b" }}>손가락으로 정자 서명</span>
                  <button type="button" className="btn secondary" style={{ padding: "4px 10px", fontSize: 12 }} onClick={clearCanvas}>
                    지우기
                  </button>
                </div>
              </div>
            </div>

            <button type="button" className="btn" style={{ width: "100%" }} onClick={addWorkerEntry}>
              + 명단에 추가
            </button>

            {modalMsg && (
              <p style={{ marginTop: 8, fontSize: 12.5, textAlign: "center", color: "#15803d", fontWeight: 700 }}>
                {modalMsg}
              </p>
            )}

            {workerEntries.length > 0 && (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                {workerEntries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: 8,
                      padding: "7px 10px",
                      fontSize: 12.5,
                    }}
                  >
                    <b>{idx + 1}. {entry.worker_name} (서명완료)</b>
                    <button type="button" className="btn secondary" style={{ padding: "3px 8px", fontSize: 11.5 }} onClick={() => removeWorkerEntry(entry.id)}>
                      삭제
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              className="btn secondary"
              style={{ width: "100%", marginTop: 12 }}
              onClick={() => setBatchModalOpen(false)}
            >
              확인 완료
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function LeaderPage() {
  return (
    <Suspense
      fallback={
        <main className="mobile">
          <div className="card">조장 TBM 페이지를 불러오는 중...</div>
        </main>
      }
    >
      <LeaderForm />
    </Suspense>
  );
}