"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";
import RiskAssessmentAdminTab from "@/components/RiskAssessmentAdminTab";
import WorkEnvAdminTab from "@/components/WorkEnvAdminTab";

type PlantKey = "광양 공장" | "광양 제2공장";
type PartnerKey = "다인스틸" | "나로스틸" | "세현스틸" | "에스로지스";
type StatusKey = "미개선" | "개선중" | "개선완료";
type TabKey = "register" | "daily" | "monthly";

type PatrolItemRow = {
  id: string;
  inspection_date: string;
  plant: PlantKey;
  line_name: string;
  partner: string;
  category: string;
  check_item: string;
  finding_text: string;
  action_text: string;
  status: StatusKey;
  before_photo_url: string;
  after_photo_url: string;
  created_at: string;
};

const PLANTS: { key: PlantKey; fullTitle: string }[] = [
  { key: "광양 공장", fullTitle: "동아스틸(주) 광양 공장" },
  { key: "광양 제2공장", fullTitle: "동아스틸(주) 광양 제2공장" },
];

const PARTNERS: PartnerKey[] = [
  "다인스틸",
  "나로스틸",
  "세현스틸",
  "에스로지스",
];

const PLANT_PARTNER_LINES: Record<PlantKey, Record<PartnerKey, string[]>> = {
  "광양 공장": {
    다인스틸: ["P5"],
    세현스틸: ["SL2", "SCP1", "1공무", "1품질"],
    나로스틸: [],
    에스로지스: ["1출하", "지게차"],
  },
  "광양 제2공장": {
    다인스틸: ["P9", "P10"],
    나로스틸: ["P1", "P7", "P8"],
    세현스틸: ["SL5", "SCP2", "2공무", "2품질"],
    에스로지스: ["2출하", "지게차"],
  },
};

const CHECKLIST_GROUPS: { category: string; items: string[] }[] = [
  {
    category: "안전위생",
    items: ["근로자 건강상태"],
  },
  {
    category: "작업환경",
    items: [
      "위험구간 안전펜스 설치 유무",
      "위험설비 안전커버 설치 유무",
      "현장 정리정돈 상태 / 불필요품 현장 방치",
      "비상정지장치 설치 유무",
      "크레인 훅 해지장치 설치 유무",
      "방재기기(소화기,비상방재기구 등) 비치여부",
      "물질안전보건자료 게시 및 소분용기 경고표지 부착",
    ],
  },
  {
    category: "작업안전",
    items: [
      "보호구 착용 여부",
      "중량물 작업 2인 1조 여부",
      "추락 위험 요소",
      "끼임 위험 요소",
      "부딪힘 위험 요소",
      "넘어짐, 미끄러움 위험요소",
      "크레인 작업 시 제품 정상 체결 및 슬링벨트 상태",
      "크레인 및 지게차 작업 시 주위 장애물 확인 여부",
      "전기재해방지 처치 여부",
      "용접, 그라인더 작업 시 안전 보호구 유무",
      "기타 재해발생 위험요소",
    ],
  },
];

const PATROL_BUCKET = "patrol-photos";

function getTodayYmd() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getCurrentYm() {
  return getTodayYmd().slice(0, 7);
}

async function resizeImageToBlob(
  file: File,
  maxWidth = 900,
  quality = 0.78
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("이미지 파일을 읽을 수 없습니다."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("이미지 로드 실패"));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("캔버스 초기화 실패"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error("이미지 압축 실패"));
          },
          "image/jpeg",
          quality
        );
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

async function uploadPatrolPhoto(file: File, prefix: string): Promise<string> {
  const compressed = await resizeImageToBlob(file, 900, 0.78);
  const path = `${prefix}/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}.jpg`;

  const { error } = await supabase.storage
    .from(PATROL_BUCKET)
    .upload(path, compressed, {
      upsert: true,
      contentType: "image/jpeg",
    });

  if (error) {
    throw new Error("사진 업로드 실패: " + error.message);
  }

  const { data } = supabase.storage.from(PATROL_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

async function removePatrolPhotoByUrl(url: string) {
  if (!url || !url.includes(`/${PATROL_BUCKET}/`)) return;
  const idx = url.indexOf(`/${PATROL_BUCKET}/`);
  const relPath = url.slice(idx + PATROL_BUCKET.length + 2).split("?")[0];
  if (relPath) {
    await supabase.storage.from(PATROL_BUCKET).remove([relPath]);
  }
}

export default function SuperAdminWorkspacePage() {
  // 본인(통합 관리자) 전용 인증 상태
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isOwnerAdmin, setIsOwnerAdmin] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

// 탭 및 데이터 상태
  const [activeTab, setActiveTab] = useState<
    "register" | "daily" | "monthly" | "risk" | "work_env"
  >("register");
  const [items, setItems] = useState<PatrolItemRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");

// 1) 현장 즉시 지적 등록 폼 상태
  const [formDate, setFormDate] = useState(getTodayYmd());
  const [formPlant, setFormPlant] = useState<PlantKey>("광양 공장");
  const [formPartner, setFormPartner] = useState<string>("다인스틸");
  const [formCustomPartner, setFormCustomPartner] = useState("");
  const [formLineSelect, setFormLineSelect] = useState("");
  const [formCustomLine, setFormCustomLine] = useState("");
  const [formCategory, setFormCategory] = useState<string>("작업안전");
  const [formCheckItem, setFormCheckItem] = useState<string>("보호구 착용 여부");
const [formFinding, setFormFinding] = useState("");
  const [formAction, setFormAction] = useState("");
  const [formStatus, setFormStatus] = useState<StatusKey>("개선중");
  const [beforeFile, setBeforeFile] = useState<File | null>(null);
  const [afterFile, setAfterFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [editingItem, setEditingItem] = useState<PatrolItemRow | null>(null);
  const [removeExistingBefore, setRemoveExistingBefore] = useState(false);
  const [removeExistingAfter, setRemoveExistingAfter] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // 목록 필터 상태
  const [filterMonth, setFilterMonth] = useState(getCurrentYm());
  const [filterPlant, setFilterPlant] = useState<string>("전체");
  const [filterPartner, setFilterPartner] = useState<string>("전체");
  const [filterStatus, setFilterStatus] = useState<string>("전체");
  const [uploadingAfterId, setUploadingAfterId] = useState<string | null>(null);

  // 2) 일일 순회점검 일지(공장별 1장) 상태
  const [dailyDate, setDailyDate] = useState(getTodayYmd());
  const [dailyPrintTarget, setDailyPrintTarget] = useState<
    "all" | "광양 공장" | "광양 제2공장"
  >("all");

  // 3) 월별 안전보건협의체 집계표 상태
  const [reportMonth, setReportMonth] = useState(getCurrentYm());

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

      // 위험물 담당자(hazmat_admins)는 제외하고 통합 관리자(tbm_admins)만 허용
      const { data: tbmAdmin } = await supabase
        .from("tbm_admins")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (tbmAdmin) {
        setIsOwnerAdmin(true);
      } else {
        setIsOwnerAdmin(false);
      }
      setCheckingAuth(false);
    }

    verifyOwner();
  }, []);

  async function loadAllPatrolItems() {
    if (!configured) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("patrol_inspection_items")
      .select("*")
      .order("inspection_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000);

    setLoading(false);
    if (error) {
      setNotice("데이터 조회 오류: " + error.message);
      return;
    }
    setItems((data || []) as PatrolItemRow[]);
  }

  useEffect(() => {
    if (isOwnerAdmin) {
      loadAllPatrolItems();
    }
  }, [isOwnerAdmin]);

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

    // 위험물 담당자(hazmat_admins) 차단, 오직 tbm_admins(본인 계정)만 허용
    const { data: tbmAdmin } = await supabase
      .from("tbm_admins")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();

    setLoggingIn(false);
    if (!tbmAdmin) {
      await supabase.auth.signOut();
      setLoginErr("접근 권한이 없습니다. 통합 관리자 전용 계정으로만 로그인할 수 있습니다.");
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

  // 점검항목 선택 시 분류(안전위생/작업환경/작업안전) 자동 매칭
  function handleSelectCheckItem(itemTitle: string) {
    setFormCheckItem(itemTitle);
    const foundGroup = CHECKLIST_GROUPS.find((g) => g.items.includes(itemTitle));
    if (foundGroup) {
      setFormCategory(foundGroup.category);
    }
  }

function startEditPatrolItem(row: PatrolItemRow) {
    setEditingItem(row);
    setFormDate(row.inspection_date || getTodayYmd());
    setFormPlant(row.plant || "광양 공장");

    const isKnownPartner = PARTNERS.includes(row.partner as PartnerKey);
    if (isKnownPartner) {
      setFormPartner(row.partner);
      setFormCustomPartner("");
    } else {
      setFormPartner("직접입력");
      setFormCustomPartner(row.partner || "");
    }

    const plantLines = isKnownPartner
      ? PLANT_PARTNER_LINES[row.plant]?.[row.partner as PartnerKey] || []
      : [];
    if (!row.line_name) {
      setFormLineSelect(plantLines.length === 0 ? "직접입력" : "");
      setFormCustomLine("");
    } else if (plantLines.includes(row.line_name)) {
      setFormLineSelect(row.line_name);
      setFormCustomLine("");
    } else {
      setFormLineSelect("직접입력");
      setFormCustomLine(row.line_name);
    }

    setFormCheckItem(row.check_item || "보호구 착용 여부");
    const foundGroup = CHECKLIST_GROUPS.find((g) =>
      g.items.includes(row.check_item)
    );
    setFormCategory(foundGroup ? foundGroup.category : row.category || "작업안전");

    setFormFinding(row.finding_text || "");
    setFormAction(row.action_text || "");
    setFormStatus(row.status || "개선중");
    setBeforeFile(null);
    setAfterFile(null);
    setRemoveExistingBefore(false);
    setRemoveExistingAfter(false);
    setFileInputKey((k) => k + 1);

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function cancelEditPatrolItem() {
    const currentLines =
      formPartner === "직접입력"
        ? []
        : PLANT_PARTNER_LINES[formPlant]?.[formPartner as PartnerKey] || [];
    setEditingItem(null);
    setFormCustomPartner("");
    setFormLineSelect(currentLines.length === 0 ? "직접입력" : "");
    setFormCustomLine("");
    setFormFinding("");
    setFormAction("");
    setFormStatus("개선중");
    setBeforeFile(null);
    setAfterFile(null);
    setRemoveExistingBefore(false);
    setRemoveExistingAfter(false);
    setFileInputKey((k) => k + 1);
  }

  async function handleAddPatrolItem(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!formDate) {
      alert("점검일자를 선택해 주세요.");
      return;
    }
    const resolvedPartner =
      formPartner === "직접입력" ? formCustomPartner.trim() : formPartner;

    if (!resolvedPartner) {
      alert("협력사(대상 업체)명을 직접 입력해 주세요.");
      return;
    }
    if (!formFinding.trim()) {
      alert("지적내용을 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const currentLines =
        formPartner === "직접입력"
          ? []
          : PLANT_PARTNER_LINES[formPlant]?.[formPartner as PartnerKey] || [];
      const resolvedLineName =
        formLineSelect === "직접입력"
          ? formCustomLine.trim()
          : formLineSelect.trim();

      if (editingItem) {
        let beforeUrl = editingItem.before_photo_url || "";
        let afterUrl = editingItem.after_photo_url || "";

        if (beforeFile) {
          if (beforeUrl) await removePatrolPhotoByUrl(beforeUrl);
          beforeUrl = await uploadPatrolPhoto(beforeFile, "before");
        } else if (removeExistingBefore && beforeUrl) {
          await removePatrolPhotoByUrl(beforeUrl);
          beforeUrl = "";
        }

        if (afterFile) {
          if (afterUrl) await removePatrolPhotoByUrl(afterUrl);
          afterUrl = await uploadPatrolPhoto(afterFile, "after");
        } else if (removeExistingAfter && afterUrl) {
          await removePatrolPhotoByUrl(afterUrl);
          afterUrl = "";
        }

        const { error } = await supabase
          .from("patrol_inspection_items")
          .update({
            inspection_date: formDate,
            plant: formPlant,
            line_name: resolvedLineName,
            partner: resolvedPartner,
            category: formCategory,
            check_item: formCheckItem,
            finding_text: formFinding.trim(),
            action_text: formAction.trim(),
            status: afterFile ? "개선완료" : formStatus,
            before_photo_url: beforeUrl,
            after_photo_url: afterUrl,
          })
          .eq("id", editingItem.id);

        if (error) {
          throw new Error(error.message);
        }

        cancelEditPatrolItem();
        setDailyDate(formDate);
        setReportMonth(formDate.slice(0, 7));
        setNotice(
          `[${formDate} · ${formPlant} · ${resolvedPartner}] 지적사항 수정 내용이 저장되었습니다.`
        );
        await loadAllPatrolItems();
        return;
      }

      let beforeUrl = "";
      let afterUrl = "";

      if (beforeFile) {
        beforeUrl = await uploadPatrolPhoto(beforeFile, "before");
      }
      if (afterFile) {
        afterUrl = await uploadPatrolPhoto(afterFile, "after");
      }

      const { error } = await supabase.from("patrol_inspection_items").insert({
        inspection_date: formDate,
        plant: formPlant,
        line_name: resolvedLineName,
        partner: resolvedPartner,
        category: formCategory,
        check_item: formCheckItem,
        finding_text: formFinding.trim(),
        action_text: formAction.trim(),
        status: afterUrl ? "개선완료" : formStatus,
        before_photo_url: beforeUrl,
        after_photo_url: afterUrl,
      });

      if (error) {
        throw new Error(error.message);
      }

      setFormCustomPartner("");
      setFormLineSelect(currentLines.length === 0 ? "직접입력" : "");
      setFormCustomLine("");
      setFormFinding("");
      setFormAction("");
      setFormStatus("개선중");
      setBeforeFile(null);
      setAfterFile(null);
      setFileInputKey((k) => k + 1);
      setDailyDate(formDate);
      setReportMonth(formDate.slice(0, 7));
      setNotice(
        `[${formDate} · ${formPlant} · ${resolvedPartner}] 지적사항이 등록되어 해당 날짜 공장 일지에 자동 합산되었습니다.`
      );
      await loadAllPatrolItems();
    } catch (err) {
      alert(err instanceof Error ? err.message : "저장 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(row: PatrolItemRow, nextStatus: StatusKey) {
    const { error } = await supabase
      .from("patrol_inspection_items")
      .update({ status: nextStatus })
      .eq("id", row.id);

    if (error) {
      alert("상태 변경 실패: " + error.message);
      return;
    }
    setItems((prev) =>
      prev.map((it) => (it.id === row.id ? { ...it, status: nextStatus } : it))
    );
  }

  async function handleUploadAfterPhoto(
    row: PatrolItemRow,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingAfterId(row.id);
    try {
      if (row.after_photo_url) {
        await removePatrolPhotoByUrl(row.after_photo_url);
      }
      const nextUrl = await uploadPatrolPhoto(file, "after");
      const { error } = await supabase
        .from("patrol_inspection_items")
        .update({
          after_photo_url: nextUrl,
          status: "개선완료",
        })
        .eq("id", row.id);

      if (error) throw new Error(error.message);

      setNotice(
        `[${row.partner} · ${row.check_item}] 개선 후 사진 등록 및 '개선완료' 처리되었습니다.`
      );
      await loadAllPatrolItems();
    } catch (err) {
      alert(err instanceof Error ? err.message : "사진 업로드 실패");
    } finally {
      setUploadingAfterId(null);
    }
  }

  async function handleDeleteItem(row: PatrolItemRow) {
    if (
      !window.confirm(
        `[${row.inspection_date} · ${row.plant} · ${row.partner}] 항목을 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    await removePatrolPhotoByUrl(row.before_photo_url);
    await removePatrolPhotoByUrl(row.after_photo_url);
    const { error } = await supabase
      .from("patrol_inspection_items")
      .delete()
      .eq("id", row.id);

if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
    if (editingItem?.id === row.id) {
      cancelEditPatrolItem();
    }
    setItems((prev) => prev.filter((it) => it.id !== row.id));
  }

  // 월별 협의체 집계표 엑셀(CSV) 다운로드
  function handleDownloadMonthlyCsv() {
    const monthItems = items.filter((it) =>
      (it.inspection_date || "").startsWith(reportMonth)
    );
    const [yyyy, mm] = reportMonth.split("-");
    const lines: string[] = [];

    lines.push(`${yyyy}년 안전순찰결과 (${Number(mm)}월)`);
    lines.push("");

for (const p of PLANTS) {
      lines.push(p.fullTitle);
      const plantItems = monthItems.filter((it) => it.plant === p.key);
      const csvPartners = Array.from(
        new Set([
          ...PARTNERS,
          ...plantItems.map((it) => it.partner).filter(Boolean),
        ])
      );
      lines.push(`분류,점검항목,${csvPartners.join(",")},합계`);
      const colTotals = csvPartners.map(() => 0);

      for (const grp of CHECKLIST_GROUPS) {
        for (const cItem of grp.items) {
          const counts = csvPartners.map(
            (pt) =>
              plantItems.filter(
                (it) => it.check_item === cItem && it.partner === pt
              ).length
          );
          counts.forEach((c, idx) => (colTotals[idx] += c));
          const rowSum = counts.reduce((a, b) => a + b, 0);
          lines.push(
            `"${grp.category}","${cItem}",${counts.join(",")},${rowSum}`
          );
        }
      }
      const grand = colTotals.reduce((a, b) => a + b, 0);
      lines.push(`"합계","",${colTotals.join(",")},${grand}`);
      lines.push("");
    }

    lines.push("세부 지적 및 개선 조치 내역");
    lines.push(
      "점검일자,공장,라인/위치,협력사,분류,점검항목,지적내용,조치내용,진행상태"
    );
    for (const it of monthItems) {
      const esc = (s: string) => `"${(s || "").replace(/"/g, '""')}"`;
      lines.push(
        [
          esc(it.inspection_date),
          esc(it.plant),
          esc(it.line_name),
          esc(it.partner),
          esc(it.category),
          esc(it.check_item),
          esc(it.finding_text),
          esc(it.action_text),
          esc(it.status),
        ].join(",")
      );
    }

    const csvContent = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${yyyy}년_${Number(mm)}월_안전순찰결과_협의체집계.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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

  // 통합 관리자 본인 외 접근 차단 화면
  if (!isOwnerAdmin) {
    return (
      <main className="shell" style={{ maxWidth: 440, paddingTop: 60 }}>
        <div className="card">
          <div className="brand">DOSCO SAFETY ADMIN</div>
          <h1>🔒 관리자용 전용 로그인</h1>
          <p className="muted" style={{ fontSize: 13.5, marginBottom: 16 }}>
            통합 관리자 본인 계정으로 로그인한 경우에만 이용할 수 있습니다.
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
            style={{ width: "100%", marginTop: 6 }}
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
            홈으로 돌아가기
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

  // 필터링된 지적 내역 목록
  const filteredItems = items.filter((it) => {
    if (filterMonth && !(it.inspection_date || "").startsWith(filterMonth))
      return false;
    if (filterPlant !== "전체" && it.plant !== filterPlant) return false;
    if (filterPartner !== "전체" && it.partner !== filterPartner) return false;
    if (filterStatus !== "전체" && it.status !== filterStatus) return false;
    return true;
  });

  // 월별 협의체 통계 계산
  const monthlyItems = items.filter((it) =>
    (it.inspection_date || "").startsWith(reportMonth)
  );
  const totalCount = monthlyItems.length;
  const unimprovedCount = monthlyItems.filter((it) => it.status === "미개선").length;
  const inProgressCount = monthlyItems.filter((it) => it.status === "개선중").length;
  const completedCount = monthlyItems.filter((it) => it.status === "개선완료").length;
  const improvementRate =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const [repYear, repMonthNum] = reportMonth.split("-");

  return (
    <div style={{ background: "#f1f5f9", minHeight: "100vh", paddingBottom: 48 }}>
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .print-sheet {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
          }
          .page-break-before {
            page-break-before: always !important;
            break-before: page !important;
          }
        }
      `}</style>

      {/* 상단 바 */}
      <header
        className="no-print"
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
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <b style={{ fontSize: 16 }}>🔒 관리자 전용 · 안전순회점검 및 협의체 관리</b>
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
        {notice && (
          <div
            className="no-print"
            style={{
              background: "#f0fdf4",
              border: "1px solid #86efac",
              color: "#15803d",
              borderRadius: 10,
              padding: "10px 14px",
              marginBottom: 14,
              fontSize: 13.5,
              fontWeight: 700,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>✅ {notice}</span>
            <button
              type="button"
              onClick={() => setNotice("")}
              style={{
                background: "transparent",
                border: "none",
                color: "#15803d",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        )}

{/* 상단 5개 탭 메뉴 */}
        <div
          className="no-print"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
            gap: 8,
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("register")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "register"
                  ? "2px solid #1d4ed8"
                  : "1px solid #cbd5e1",
              background: activeTab === "register" ? "#1d4ed8" : "#ffffff",
              color: activeTab === "register" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            ➕ 현장 즉시 등록 & 개선관리
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("daily")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "daily"
                  ? "2px solid #0f766e"
                  : "1px solid #cbd5e1",
              background: activeTab === "daily" ? "#0f766e" : "#ffffff",
              color: activeTab === "daily" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            📋 일일 점검일지 (공장별 1장)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("monthly")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "monthly"
                  ? "2px solid #1e40af"
                  : "1px solid #cbd5e1",
              background: activeTab === "monthly" ? "#1e40af" : "#ffffff",
              color: activeTab === "monthly" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            📊 월별 협의체 집계표 (엑셀/인쇄)
          </button>

<button
            type="button"
            onClick={() => setActiveTab("risk")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "risk"
                  ? "2px solid #b45309"
                  : "1px solid #cbd5e1",
              background: activeTab === "risk" ? "#b45309" : "#ffffff",
              color: activeTab === "risk" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            📋 위험성평가 공유·서명 관리
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("work_env")}
            style={{
              padding: "12px 10px",
              borderRadius: 10,
              border:
                activeTab === "work_env"
                  ? "2px solid #0f766e"
                  : "1px solid #cbd5e1",
              background: activeTab === "work_env" ? "#0f766e" : "#ffffff",
              color: activeTab === "work_env" ? "#ffffff" : "#1e293b",
              fontWeight: 800,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            🧪 작업환경측정 공유·서명
          </button>
        </div>

{/* ==================== 탭 1: 현장 즉시 지적 등록 & 개선상태 관리 ==================== */}
        {activeTab === "register" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <form
              className="card"
              onSubmit={handleAddPatrolItem}
              style={
                editingItem
                  ? {
                      border: "2px solid #f59e0b",
                      background: "#fffbeb",
                    }
                  : undefined
              }
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: 4,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 17 }}>
                  {editingItem
                    ? `✏️ 순회점검 지적사항 수정 (${editingItem.inspection_date} · ${editingItem.partner})`
                    : "➕ 현장 순회점검 지적사항 즉시 등록"}
                </h2>
                {editingItem && (
                  <button
                    type="button"
                    className="btn secondary"
                    style={{
                      padding: "5px 11px",
                      fontSize: 12.5,
                      fontWeight: 700,
                      background: "#ffffff",
                      borderColor: "#f59e0b",
                      color: "#b45309",
                    }}
                    onClick={cancelEditPatrolItem}
                  >
                    ✕ 수정 취소
                  </button>
                )}
              </div>
              <p className="muted" style={{ fontSize: 12.5, marginBottom: 14 }}>
                {editingItem
                  ? "점검일자, 공장, 협력사, 세부라인, 점검항목, 지적·조치내용, 진행상태 및 사진을 수정한 뒤 [수정 내용 저장하기]를 눌러 주세요."
                  : (
                    <>
                      라인별로 순회하며 건별로 등록해도, 같은 날짜·같은 공장 내역은 자동으로 <b>공장별 1장의 점검일지</b>로 합산됩니다.
                    </>
                  )}
              </p>

<div className="formgrid">
                <div className="field">
                  <label>점검 일자</label>
                  <input
                    type="date"
                    className="input"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                  />
                </div>

<div className="field">
                  <label>공장 선택</label>
                  <select
                    className="input"
                    value={formPlant}
                    onChange={(e) => {
                      const nextPlant = e.target.value as PlantKey;
                      setFormPlant(nextPlant);
                      const nextLines =
                        formPartner === "직접입력"
                          ? []
                          : PLANT_PARTNER_LINES[nextPlant]?.[
                              formPartner as PartnerKey
                            ] || [];
                      setFormLineSelect(
                        nextLines.length === 0 ? "직접입력" : ""
                      );
                      setFormCustomLine("");
                    }}
                  >
                    <option value="광양 공장">동아스틸(주) 광양 공장</option>
                    <option value="광양 제2공장">동아스틸(주) 광양 제2공장</option>
                  </select>
                </div>

                <div className="field">
                  <label>협력사 (대상 업체)</label>
                  <select
                    className="input"
                    value={formPartner}
                    onChange={(e) => {
                      const nextPartner = e.target.value;
                      setFormPartner(nextPartner);
                      if (nextPartner !== "직접입력") {
                        setFormCustomPartner("");
                      }
                      const nextLines =
                        nextPartner === "직접입력"
                          ? []
                          : PLANT_PARTNER_LINES[formPlant]?.[
                              nextPartner as PartnerKey
                            ] || [];
                      setFormLineSelect(
                        nextLines.length === 0 ? "직접입력" : ""
                      );
                      setFormCustomLine("");
                    }}
                  >
                    {PARTNERS.map((pt) => {
                      const hasLines =
                        (PLANT_PARTNER_LINES[formPlant]?.[pt] || []).length > 0;
                      return (
                        <option key={pt} value={pt}>
                          {hasLines ? pt : `${pt} (배치없음 · 직접입력)`}
                        </option>
                      );
                    })}
                    <option value="직접입력">직접입력</option>
                  </select>

                  {formPartner === "직접입력" && (
                    <input
                      className="input"
                      style={{ marginTop: 6 }}
                      placeholder="협력사(업체명)를 직접 입력하세요"
                      value={formCustomPartner}
                      onChange={(e) => setFormCustomPartner(e.target.value)}
                    />
                  )}
                </div>

                <div className="field">
                  <label>세부 라인 / 위치</label>
                  <select
                    className="input"
                    value={formLineSelect}
                    onChange={(e) => {
                      setFormLineSelect(e.target.value);
                      if (e.target.value !== "직접입력") {
                        setFormCustomLine("");
                      }
                    }}
                  >
                    <option value="">세부라인 / 위치 선택 (선택사항)</option>
                    {(formPartner === "직접입력"
                      ? []
                      : PLANT_PARTNER_LINES[formPlant]?.[
                          formPartner as PartnerKey
                        ] || []
                    ).map((line) => (
                      <option key={line} value={line}>
                        {line}
                      </option>
                    ))}
                    <option value="직접입력">직접입력</option>
                  </select>

                  {formLineSelect === "직접입력" && (
                    <input
                      className="input"
                      style={{ marginTop: 6 }}
                      placeholder="세부라인 또는 위치를 직접 입력하세요"
                      value={formCustomLine}
                      onChange={(e) => setFormCustomLine(e.target.value)}
                    />
                  )}
                </div>
              </div>

              <div className="field" style={{ marginTop: 8 }}>
                <label>점검항목 (19개 표준 항목)</label>
                <select
                  className="input"
                  value={formCheckItem}
                  onChange={(e) => handleSelectCheckItem(e.target.value)}
                >
                  {CHECKLIST_GROUPS.map((grp) => (
                    <optgroup key={grp.category} label={`[${grp.category}]`}>
                      {grp.items.map((itemTitle) => (
                        <option key={itemTitle} value={itemTitle}>
                          [{grp.category}] {itemTitle}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="formgrid" style={{ marginTop: 8 }}>
                <div className="field">
                  <label>지적내용 (필수)</label>
                  <input
                    className="input"
                    placeholder="예: 조관기 구동부 안전커버 미부착 상태로 가동 중"
                    value={formFinding}
                    onChange={(e) => setFormFinding(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>조치요구 / 개선내용</label>
                  <input
                    className="input"
                    placeholder="예: 안전커버 즉시 제작 및 볼트 체결 조치"
                    value={formAction}
                    onChange={(e) => setFormAction(e.target.value)}
                  />
                </div>
              </div>

<div className="formgrid" style={{ marginTop: 8 }}>
                <div className="field">
                  <label>
                    개선 전(Before) 사진 {editingItem ? "(새 파일 선택 시 교체)" : "(자동 900px 압축)"}
                  </label>
                  {editingItem?.before_photo_url && !beforeFile && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 6,
                        padding: "6px 8px",
                        borderRadius: 8,
                        background: "#ffffff",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      {!removeExistingBefore ? (
                        <>
                          <img
                            src={editingItem.before_photo_url}
                            alt="기존 개선 전 사진"
                            style={{
                              width: 56,
                              height: 44,
                              objectFit: "cover",
                              borderRadius: 5,
                              border: "1px solid #e2e8f0",
                            }}
                          />
                          <span style={{ fontSize: 12, color: "#334155", flex: 1 }}>
                            기존 개선 전 사진 등록됨
                          </span>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{
                              padding: "4px 8px",
                              fontSize: 11.5,
                              color: "#dc2626",
                            }}
                            onClick={() => setRemoveExistingBefore(true)}
                          >
                            사진 삭제
                          </button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>
                            기존 개선 전 사진 삭제 예정
                          </span>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{ padding: "4px 8px", fontSize: 11.5 }}
                            onClick={() => setRemoveExistingBefore(false)}
                          >
                            취소
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <input
                    key={`before-${fileInputKey}`}
                    type="file"
                    accept="image/*"
                    className="input"
                    onChange={(e) => {
                      setBeforeFile(e.target.files?.[0] || null);
                      setRemoveExistingBefore(false);
                    }}
                  />
                </div>

                <div className="field">
                  <label>
                    개선 후(After) 사진 {editingItem ? "(새 파일 선택 시 교체)" : "(조치 완료 시 첨부)"}
                  </label>
                  {editingItem?.after_photo_url && !afterFile && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 6,
                        padding: "6px 8px",
                        borderRadius: 8,
                        background: "#ffffff",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      {!removeExistingAfter ? (
                        <>
                          <img
                            src={editingItem.after_photo_url}
                            alt="기존 개선 후 사진"
                            style={{
                              width: 56,
                              height: 44,
                              objectFit: "cover",
                              borderRadius: 5,
                              border: "1px solid #e2e8f0",
                            }}
                          />
                          <span style={{ fontSize: 12, color: "#334155", flex: 1 }}>
                            기존 개선 후 사진 등록됨
                          </span>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{
                              padding: "4px 8px",
                              fontSize: 11.5,
                              color: "#dc2626",
                            }}
                            onClick={() => setRemoveExistingAfter(true)}
                          >
                            사진 삭제
                          </button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 12, color: "#dc2626", flex: 1 }}>
                            기존 개선 후 사진 삭제 예정
                          </span>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{ padding: "4px 8px", fontSize: 11.5 }}
                            onClick={() => setRemoveExistingAfter(false)}
                          >
                            취소
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <input
                    key={`after-${fileInputKey}`}
                    type="file"
                    accept="image/*"
                    className="input"
                    onChange={(e) => {
                      setAfterFile(e.target.files?.[0] || null);
                      setRemoveExistingAfter(false);
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginTop: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <b style={{ fontSize: 13 }}>진행 상태:</b>
                  {(["미개선", "개선중", "개선완료"] as StatusKey[]).map((st) => (
                    <label
                      key={st}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "5px 10px",
                        borderRadius: 8,
                        border:
                          formStatus === st
                            ? "1.5px solid #1d4ed8"
                            : "1px solid #cbd5e1",
                        background: formStatus === st ? "#eff6ff" : "#f8fafc",
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="radio"
                        name="formStatus"
                        checked={formStatus === st}
                        onChange={() => setFormStatus(st)}
                      />
                      {st}
                    </label>
                  ))}
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {editingItem && (
                    <button
                      type="button"
                      className="btn secondary"
                      style={{
                        padding: "10px 14px",
                        fontSize: 13.5,
                        fontWeight: 700,
                        background: "#ffffff",
                      }}
                      onClick={cancelEditPatrolItem}
                    >
                      수정 취소
                    </button>
                  )}
                  <button
                    type="submit"
                    className="btn"
                    disabled={submitting}
                    style={{
                      padding: "10px 20px",
                      fontSize: 14,
                      fontWeight: 800,
                      background: editingItem ? "#d97706" : undefined,
                      borderColor: editingItem ? "#d97706" : undefined,
                    }}
                  >
                    {submitting
                      ? "사진 압축 및 저장 중..."
                      : editingItem
                      ? "💾 수정 내용 저장하기"
                      : "+ 지적사항 등록하기"}
                  </button>
                </div>
              </div>
            </form>

            {/* 누적 지적사항 및 개선 전·후 사진 관리 목록 */}
            <div className="card">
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
                <h2 style={{ margin: 0, fontSize: 17 }}>
                  🔍 누적 지적사항 및 개선 조치 현황 ({filteredItems.length}건)
                </h2>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <input
                    type="month"
                    className="input"
                    style={{ width: 145, padding: "5px 8px", fontSize: 12.5 }}
                    value={filterMonth}
                    onChange={(e) => setFilterMonth(e.target.value)}
                  />
                  <select
                    className="input"
                    style={{ width: 125, padding: "5px 8px", fontSize: 12.5 }}
                    value={filterPlant}
                    onChange={(e) => setFilterPlant(e.target.value)}
                  >
                    <option value="전체">전체 공장</option>
                    <option value="광양 공장">광양 공장</option>
                    <option value="광양 제2공장">광양 제2공장</option>
                  </select>
<select
                    className="input"
                    style={{ width: 115, padding: "5px 8px", fontSize: 12.5 }}
                    value={filterPartner}
                    onChange={(e) => setFilterPartner(e.target.value)}
                  >
                    <option value="전체">전체 업체</option>
                    {Array.from(
                      new Set([
                        ...PARTNERS,
                        ...items.map((it) => it.partner).filter(Boolean),
                      ])
                    ).map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input"
                    style={{ width: 110, padding: "5px 8px", fontSize: 12.5 }}
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                  >
                    <option value="전체">전체 상태</option>
                    <option value="미개선">미개선</option>
                    <option value="개선중">개선중</option>
                    <option value="개선완료">개선완료</option>
                  </select>
                </div>
              </div>

              {loading ? (
                <div className="empty">데이터를 불러오는 중...</div>
              ) : filteredItems.length === 0 ? (
                <div className="empty">해당 조건에 등록된 지적사항이 없습니다.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {filteredItems.map((row) => {
                    const badgeStyle =
                      row.status === "개선완료"
                        ? { background: "#dcfce7", color: "#15803d" }
                        : row.status === "개선중"
                        ? { background: "#fef3c7", color: "#b45309" }
                        : { background: "#fee2e2", color: "#dc2626" };

                    return (
                      <div
                        key={row.id}
                        style={{
                          border: "1px solid #cbd5e1",
                          borderRadius: 12,
                          padding: 14,
                          background: "#ffffff",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 8,
                            marginBottom: 8,
                          }}
                        >
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                            <span
                              style={{
                                ...badgeStyle,
                                padding: "3px 9px",
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 800,
                              }}
                            >
                              {row.status}
                            </span>
                            <b style={{ fontSize: 13.5 }}>{row.inspection_date}</b>
                            <span className="pill">{row.plant}</span>
                            <span
                              className="pill"
                              style={{ background: "#eff6ff", color: "#1d4ed8" }}
                            >
                              {row.partner}
                              {row.line_name ? ` (${row.line_name})` : ""}
                            </span>
                          </div>

                          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                            <select
                              className="input"
                              style={{
                                padding: "4px 8px",
                                fontSize: 12,
                                fontWeight: 700,
                                width: 100,
                              }}
                              value={row.status}
                              onChange={(e) =>
                                handleStatusChange(row, e.target.value as StatusKey)
                              }
                            >
                              <option value="미개선">미개선</option>
                              <option value="개선중">개선중</option>
                              <option value="개선완료">개선완료</option>
                            </select>

                            <label
                              className="btn secondary"
                              style={{
                                padding: "5px 9px",
                                fontSize: 12,
                                cursor: "pointer",
                                margin: 0,
                              }}
                            >
                              {uploadingAfterId === row.id
                                ? "업로드중..."
                                : row.after_photo_url
                                ? "📷 개선후 교체"
                                : "📷 개선후 첨부"}
                              <input
                                type="file"
                                accept="image/*"
                                style={{ display: "none" }}
                                disabled={uploadingAfterId === row.id}
                                onChange={(e) => handleUploadAfterPhoto(row, e)}
                              />
                            </label>

<button
                              type="button"
                              className="btn secondary"
                              style={{
                                padding: "5px 9px",
                                fontSize: 12,
                                background: "#fffbeb",
                                color: "#b45309",
                                borderColor: "#fcd34d",
                                fontWeight: 700,
                              }}
                              onClick={() => startEditPatrolItem(row)}
                            >
                              ✏️ 수정
                            </button>

                            <button
                              type="button"
                              className="btn secondary"
                              style={{
                                padding: "5px 8px",
                                fontSize: 12,
                                color: "#dc2626",
                              }}
                              onClick={() => handleDeleteItem(row)}
                            >
                              삭제
                            </button>
                          </div>
                        </div>

                        <div style={{ fontSize: 13, marginBottom: 6 }}>
                          <span style={{ color: "#475569", fontWeight: 700 }}>
                            [{row.category}] {row.check_item}
                          </span>
                          <div style={{ fontWeight: 700, fontSize: 14, marginTop: 2 }}>
                            · 지적: {row.finding_text}
                          </div>
                          {row.action_text && (
                            <div style={{ color: "#15803d", marginTop: 2 }}>
                              · 조치: {row.action_text}
                            </div>
                          )}
                        </div>

                        {(row.before_photo_url || row.after_photo_url) && (
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr",
                              gap: 10,
                              marginTop: 8,
                            }}
                          >
                            <div
                              style={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 8,
                                padding: 6,
                                background: "#f8fafc",
                                textAlign: "center",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  color: "#dc2626",
                                  marginBottom: 4,
                                }}
                              >
                                개선 전 (Before)
                              </div>
                              {row.before_photo_url ? (
                                <img
                                  src={row.before_photo_url}
                                  alt="개선 전"
                                  style={{
                                    width: "100%",
                                    maxHeight: 190,
                                    objectFit: "contain",
                                    borderRadius: 6,
                                  }}
                                />
                              ) : (
                                <div className="muted" style={{ padding: "36px 0", fontSize: 12 }}>
                                  사진 없음
                                </div>
                              )}
                            </div>

                            <div
                              style={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 8,
                                padding: 6,
                                background: "#f8fafc",
                                textAlign: "center",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  color: "#15803d",
                                  marginBottom: 4,
                                }}
                              >
                                개선 후 (After)
                              </div>
                              {row.after_photo_url ? (
                                <img
                                  src={row.after_photo_url}
                                  alt="개선 후"
                                  style={{
                                    width: "100%",
                                    maxHeight: 190,
                                    objectFit: "contain",
                                    borderRadius: 6,
                                  }}
                                />
                              ) : (
                                <div className="muted" style={{ padding: "36px 0", fontSize: 12 }}>
                                  조치 완료 후 첨부
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== 탭 2: 일일 순회점검 일지 (공장별 1장 통합) ==================== */}
        {activeTab === "daily" && (
          <div>
            <div
              className="card no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 16,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <b style={{ fontSize: 14 }}>점검 일자 선택:</b>
                <input
                  type="date"
                  className="input"
                  style={{ width: 160 }}
                  value={dailyDate}
                  onChange={(e) => setDailyDate(e.target.value)}
                />
                <select
                  className="input"
                  style={{ width: 185 }}
                  value={dailyPrintTarget}
                  onChange={(e) =>
                    setDailyPrintTarget(
                      e.target.value as "all" | "광양 공장" | "광양 제2공장"
                    )
                  }
                >
                  <option value="all">전체 출력 (광양 1·2공장 각 1장)</option>
                  <option value="광양 공장">광양 공장만 (1장)</option>
                  <option value="광양 제2공장">광양 제2공장만 (1장)</option>
                </select>
              </div>

              <button
                type="button"
                className="btn"
                style={{ background: "#0284c7", borderColor: "#0284c7" }}
                onClick={() => window.print()}
              >
                🖨️ 일일 점검일지 A4 인쇄 / PDF 저장
              </button>
            </div>

            {PLANTS.filter(
              (p) => dailyPrintTarget === "all" || dailyPrintTarget === p.key
            ).map((plantObj, pIdx) => {
const dayPlantItems = items.filter(
                (it) =>
                  it.inspection_date === dailyDate && it.plant === plantObj.key
              );
              const dayPartners = Array.from(
                new Set([
                  ...PARTNERS,
                  ...dayPlantItems.map((it) => it.partner).filter(Boolean),
                ])
              );
              const colTotals = dayPartners.map(() => 0);

              return (
                <div
                  key={plantObj.key}
                  className={`card print-sheet ${
                    pIdx > 0 ? "page-break-before" : ""
                  }`}
                  style={{
                    background: "#ffffff",
                    padding: "22px 24px",
                    marginBottom: 20,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                      borderBottom: "2px solid #0f172a",
                      paddingBottom: 8,
                      marginBottom: 12,
                    }}
                  >
                    <div>
                      <h2 style={{ margin: 0, fontSize: 19 }}>
                        안전순회점검 일지 — {plantObj.fullTitle}
                      </h2>
                      <div style={{ fontSize: 12.5, color: "#334155", marginTop: 3 }}>
                        점검일자: <b>{dailyDate}</b> · 총 지적건수:{" "}
                        <b>{dayPlantItems.length}건</b> (이 날짜의 해당 공장 전체 라인 통합본)
                      </div>
                    </div>
                  </div>

                  {/* 19개 표준 점검항목 집계표 */}
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 11.5,
                      marginBottom: 12,
                    }}
                  >
                    <thead>
                      <tr style={{ background: "#f1f5f9" }}>
                        <th
                          colSpan={2}
                          rowSpan={2}
                          style={{
                            border: "1px solid #334155",
                            padding: "5px 8px",
                            textAlign: "center",
                          }}
                        >
                          점검항목
                        </th>
<th
                          colSpan={dayPartners.length + 1}
                          style={{
                            border: "1px solid #334155",
                            padding: "4px 6px",
                            textAlign: "center",
                          }}
                        >
                          지적건수
                        </th>
                      </tr>
                      <tr style={{ background: "#f8fafc" }}>
                        {dayPartners.map((pt) => (
                          <th
                            key={pt}
                            style={{
                              border: "1px solid #334155",
                              padding: "4px 6px",
                              width: "11%",
                              textAlign: "center",
                            }}
                          >
                            {pt}
                          </th>
                        ))}
                        <th
                          style={{
                            border: "1px solid #334155",
                            padding: "4px 6px",
                            width: "9%",
                            textAlign: "center",
                          }}
                        >
                          합계
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {CHECKLIST_GROUPS.map((grp) =>
                        grp.items.map((cItem, itemIdx) => {
                          const counts = dayPartners.map(
                            (pt) =>
                              dayPlantItems.filter(
                                (it) =>
                                  it.check_item === cItem && it.partner === pt
                              ).length
                          );
                          counts.forEach((c, idx) => (colTotals[idx] += c));
                          const rowSum = counts.reduce((a, b) => a + b, 0);

                          return (
                            <tr key={cItem}>
                              {itemIdx === 0 && (
                                <td
                                  rowSpan={grp.items.length}
                                  style={{
                                    border: "1px solid #334155",
                                    padding: "4px 6px",
                                    textAlign: "center",
                                    fontWeight: 700,
                                    width: "11%",
                                    background: "#f8fafc",
                                  }}
                                >
                                  {grp.category}
                                </td>
                              )}
                              <td
                                style={{
                                  border: "1px solid #334155",
                                  padding: "4px 8px",
                                }}
                              >
                                {cItem}
                              </td>
                              {counts.map((cnt, cIdx) => (
                                <td
                                  key={cIdx}
                                  style={{
                                    border: "1px solid #334155",
                                    padding: "4px 6px",
                                    textAlign: "center",
                                    fontWeight: cnt > 0 ? 800 : 400,
                                    color: cnt > 0 ? "#dc2626" : "#64748b",
                                  }}
                                >
                                  {cnt > 0 ? cnt : ""}
                                </td>
                              ))}
                              <td
                                style={{
                                  border: "1px solid #334155",
                                  padding: "4px 6px",
                                  textAlign: "center",
                                  fontWeight: 700,
                                }}
                              >
                                {rowSum}
                              </td>
                            </tr>
                          );
                        })
                      )}
                      <tr style={{ background: "#f1f5f9", fontWeight: 800 }}>
                        <td
                          colSpan={2}
                          style={{
                            border: "1px solid #334155",
                            padding: "5px 8px",
                            textAlign: "center",
                          }}
                        >
                          합계
                        </td>
                        {colTotals.map((tot, idx) => (
                          <td
                            key={idx}
                            style={{
                              border: "1px solid #334155",
                              padding: "5px 6px",
                              textAlign: "center",
                            }}
                          >
                            {tot}
                          </td>
                        ))}
                        <td
                          style={{
                            border: "1px solid #334155",
                            padding: "5px 6px",
                            textAlign: "center",
                          }}
                        >
                          {colTotals.reduce((a, b) => a + b, 0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* 해당 날짜·공장 세부 지적 내역 */}
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 11.5,
                    }}
                  >
                    <thead>
                      <tr style={{ background: "#f1f5f9" }}>
                        <th style={{ border: "1px solid #334155", padding: "5px", width: 38 }}>
                          No
                        </th>
                        <th style={{ border: "1px solid #334155", padding: "5px", width: "16%" }}>
                          업체 / 라인
                        </th>
                        <th style={{ border: "1px solid #334155", padding: "5px", width: "26%" }}>
                          점검항목
                        </th>
                        <th style={{ border: "1px solid #334155", padding: "5px" }}>
                          지적 및 조치내용
                        </th>
                        <th style={{ border: "1px solid #334155", padding: "5px", width: 68 }}>
                          상태
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {dayPlantItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            style={{
                              border: "1px solid #334155",
                              padding: "12px",
                              textAlign: "center",
                              color: "#475569",
                            }}
                          >
                            특이 지적사항 없음 (양호)
                          </td>
                        </tr>
                      ) : (
                        dayPlantItems.map((it, idx) => (
                          <tr key={it.id}>
                            <td
                              style={{
                                border: "1px solid #334155",
                                padding: "5px",
                                textAlign: "center",
                              }}
                            >
                              {idx + 1}
                            </td>
                            <td style={{ border: "1px solid #334155", padding: "5px" }}>
                              <b>{it.partner}</b>
                              {it.line_name ? ` (${it.line_name})` : ""}
                            </td>
                            <td style={{ border: "1px solid #334155", padding: "5px" }}>
                              {it.check_item}
                            </td>
                            <td style={{ border: "1px solid #334155", padding: "5px" }}>
                              <div>{it.finding_text}</div>
                              {it.action_text && (
                                <div style={{ color: "#15803d", marginTop: 2 }}>
                                  → {it.action_text}
                                </div>
                              )}
                            </td>
                            <td
                              style={{
                                border: "1px solid #334155",
                                padding: "5px",
                                textAlign: "center",
                                fontWeight: 700,
                              }}
                            >
                              {it.status}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== 탭 3: 월별 안전보건협의체 집계표 & 엑셀 ==================== */}
        {activeTab === "monthly" && (
          <div>
            <div
              className="card no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 16,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <b style={{ fontSize: 14 }}>협의체 보고 월 선택:</b>
                <input
                  type="month"
                  className="input"
                  style={{ width: 165 }}
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn"
                  style={{ background: "#15803d", borderColor: "#15803d" }}
                  onClick={handleDownloadMonthlyCsv}
                >
                  📥 엑셀(CSV) 파일 다운로드
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ background: "#0284c7", borderColor: "#0284c7" }}
                  onClick={() => window.print()}
                >
                  🖨️ A4 보고서 인쇄 / PDF 저장
                </button>
              </div>
            </div>

            {/* 협의체 보고용 요약 카드 */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                gap: 10,
                marginBottom: 16,
              }}
            >
              <div className="card" style={{ textAlign: "center", padding: 14 }}>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  총 지적건수
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: "#0f172a" }}>
                  {totalCount}건
                </div>
              </div>
              <div className="card" style={{ textAlign: "center", padding: 14 }}>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  미개선
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: "#dc2626" }}>
                  {unimprovedCount}건
                </div>
              </div>
              <div className="card" style={{ textAlign: "center", padding: 14 }}>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  개선중
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: "#d97706" }}>
                  {inProgressCount}건
                </div>
              </div>
              <div className="card" style={{ textAlign: "center", padding: 14 }}>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  개선완료 (개선율 {improvementRate}%)
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: "#15803d" }}>
                  {completedCount}건
                </div>
              </div>
            </div>

            {/* 엑셀 양식과 동일한 2026년 안전순찰결과 집계표 */}
            <div className="card print-sheet" style={{ background: "#ffffff", padding: 24 }}>
              <h1 style={{ margin: "0 0 16px 0", fontSize: 21, textAlign: "center" }}>
                {repYear}년 안전순찰결과 ({Number(repMonthNum)}월)
              </h1>

              {PLANTS.map((plantObj, pIdx) => {
const plantMonthItems = monthlyItems.filter(
                  (it) => it.plant === plantObj.key
                );
                const monthPartners = Array.from(
                  new Set([
                    ...PARTNERS,
                    ...plantMonthItems.map((it) => it.partner).filter(Boolean),
                  ])
                );
                const colTotals = monthPartners.map(() => 0);

                return (
                  <div
                    key={plantObj.key}
                    style={{ marginBottom: pIdx === 0 ? 22 : 0 }}
                  >
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 800,
                        marginBottom: 6,
                        color: "#0f172a",
                      }}
                    >
                      {plantObj.fullTitle}
                    </div>

                    <table
                      style={{
                        width: "100%",
                        borderCollapse: "collapse",
                        fontSize: 11.5,
                      }}
                    >
                      <thead>
                        <tr style={{ background: "#f1f5f9" }}>
                          <th
                            colSpan={2}
                            rowSpan={2}
                            style={{
                              border: "1px solid #334155",
                              padding: "5px 8px",
                              textAlign: "center",
                            }}
                          >
                            점검항목
                          </th>
                          <th
                            colSpan={monthPartners.length + 1}
                            style={{
                              border: "1px solid #334155",
                              padding: "4px 6px",
                              textAlign: "center",
                            }}
                          >
                            지적건수
                          </th>
                        </tr>
                        <tr style={{ background: "#f8fafc" }}>
                          {monthPartners.map((pt) => (
                            <th
                              key={pt}
                              style={{
                                border: "1px solid #334155",
                                padding: "4px 6px",
                                width: "11%",
                                textAlign: "center",
                              }}
                            >
                              {pt}
                            </th>
                          ))}
                          <th
                            style={{
                              border: "1px solid #334155",
                              padding: "4px 6px",
                              width: "9%",
                              textAlign: "center",
                            }}
                          >
                            합계
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {CHECKLIST_GROUPS.map((grp) =>
                          grp.items.map((cItem, itemIdx) => {
                            const counts = monthPartners.map(
                              (pt) =>
                                plantMonthItems.filter(
                                  (it) =>
                                    it.check_item === cItem && it.partner === pt
                                ).length
                            );
                            counts.forEach((c, idx) => (colTotals[idx] += c));
                            const rowSum = counts.reduce((a, b) => a + b, 0);

                            return (
                              <tr key={cItem}>
                                {itemIdx === 0 && (
                                  <td
                                    rowSpan={grp.items.length}
                                    style={{
                                      border: "1px solid #334155",
                                      padding: "4px 6px",
                                      textAlign: "center",
                                      fontWeight: 700,
                                      width: "11%",
                                      background: "#f8fafc",
                                    }}
                                  >
                                    {grp.category}
                                  </td>
                                )}
                                <td
                                  style={{
                                    border: "1px solid #334155",
                                    padding: "4px 8px",
                                  }}
                                >
                                  {cItem}
                                </td>
                                {counts.map((cnt, cIdx) => (
                                  <td
                                    key={cIdx}
                                    style={{
                                      border: "1px solid #334155",
                                      padding: "4px 6px",
                                      textAlign: "center",
                                      fontWeight: cnt > 0 ? 800 : 400,
                                      color: cnt > 0 ? "#dc2626" : "#64748b",
                                    }}
                                  >
                                    {cnt > 0 ? cnt : ""}
                                  </td>
                                ))}
                                <td
                                  style={{
                                    border: "1px solid #334155",
                                    padding: "4px 6px",
                                    textAlign: "center",
                                    fontWeight: 700,
                                  }}
                                >
                                  {rowSum}
                                </td>
                              </tr>
                            );
                          })
                        )}
                        <tr style={{ background: "#f1f5f9", fontWeight: 800 }}>
                          <td
                            colSpan={2}
                            style={{
                              border: "1px solid #334155",
                              padding: "5px 8px",
                              textAlign: "center",
                            }}
                          >
                            합계
                          </td>
                          {colTotals.map((tot, idx) => (
                            <td
                              key={idx}
                              style={{
                                border: "1px solid #334155",
                                padding: "5px 6px",
                                textAlign: "center",
                              }}
                            >
                              {tot}
                            </td>
                          ))}
                          <td
                            style={{
                              border: "1px solid #334155",
                              padding: "5px 6px",
                              textAlign: "center",
                            }}
                          >
                            {colTotals.reduce((a, b) => a + b, 0)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
);
              })}
            </div>
          </div>
        )}

{/* ==================== 탭 4: 위험성평가 공유·서명 관리 ==================== */}
        {activeTab === "risk" && <RiskAssessmentAdminTab />}

        {/* ==================== 탭 5: 작업환경측정 결과 공유·서명 관리 ==================== */}
        {activeTab === "work_env" && <WorkEnvAdminTab />}
      </main>
    </div>
  );
}