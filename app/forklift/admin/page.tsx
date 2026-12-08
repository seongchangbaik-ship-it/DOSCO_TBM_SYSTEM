"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

const FORKLIFT_TYPES = ["1공장 7톤", "1공장 14톤", "2공장 7톤"];
const STATUS_OPTIONS = ["사용중", "반납완료", "확인완료"];
const LOCATION_OPTIONS = [
  "1공장 동아스틸 사무실",
  "1공장 출하사무실",
  "2공장 협력사 사무실",
  "2공장 동아스틸 사무실",
  "기타장소",
];

const PRE_WORK_LABELS: Record<string, { hazard: string; measure: string }> = {
  "1": { hazard: "지면 파손·미끄러움으로 전도 위험", measure: "작업 전 바닥 점검, 미끄럼 방지 조치" },
  "2": { hazard: "지게차 브레이크·타이어 불량", measure: "운행 전 일상 점검 후 발견 시 운행 금지" },
  "3": { hazard: "포크 체결 부 느슨함", measure: "포크 상태 및 체결 핀 확인, 이상 시 정비 요청" },
  "4": { hazard: "배터리·연료 부족으로 작업 중단", measure: "충전·주유 상태 점검 후 충분히 확보" },
  "5": { hazard: "경사로·장애물 확인", measure: "동선 사전 점검, 위험 구간 회피 계획 수립" },
  "6": { hazard: "지게차, 화물차량 사람 또는 타물체와 충돌 위험", measure: "보행통로 이동 및 주변 확인 철저" },
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateTimeMinute(v?: string | null): string {
  if (!v) return "-";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}`;
}

function splitIsoToParts(v?: string | null): { date: string; hour: string; minute: string } {
  const d = v ? new Date(v) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return {
    date: `${safe.getFullYear()}-${pad2(safe.getMonth() + 1)}-${pad2(safe.getDate())}`,
    hour: pad2(safe.getHours()),
    minute: pad2(safe.getMinutes()),
  };
}

function buildIsoFromParts(dateYmd: string, hour: string, minute: string): string | null {
  if (!dateYmd) return null;
  const [y, m, d] = dateYmd.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, Number(hour) || 0, Number(minute) || 0, 0, 0).toISOString();
}

function isReturnedStatus(status?: string | null) {
  return status === "반납완료" || status === "확인완료" || status === "반납확인";
}

function escapeHtml(value: any) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function ForkliftAdminPage() {
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginMsg, setLoginMsg] = useState("");

  const [logs, setLogs] = useState<any[]>([]);
  const [forkliftFilter, setForkliftFilter] = useState("전체");
  const [selectedLog, setSelectedLog] = useState<any | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  // 기록 수정 모달 상태
  const [editingLog, setEditingLog] = useState<any | null>(null);
  const [editStatus, setEditStatus] = useState("사용중");
  const [editForkliftType, setEditForkliftType] = useState("1공장 7톤");
  const [editCompanyName, setEditCompanyName] = useState("");
  const [editUserName, setEditUserName] = useState("");
  const [editHasLicense, setEditHasLicense] = useState("유");
  const [editPickupLocation, setEditPickupLocation] = useState("1공장 동아스틸 사무실");
  const [editPickupDate, setEditPickupDate] = useState("");
  const [editPickupHour, setEditPickupHour] = useState("08");
  const [editPickupMinute, setEditPickupMinute] = useState("00");
  const [editReturnLocation, setEditReturnLocation] = useState("1공장 동아스틸 사무실");
  const [hasReturnTime, setHasReturnTime] = useState(false);
  const [editReturnDate, setEditReturnDate] = useState("");
  const [editReturnHour, setEditReturnHour] = useState("17");
  const [editReturnMinute, setEditReturnMinute] = useState("00");
  const [editIssueStatus, setEditIssueStatus] = useState<"없음" | "있음">("없음");
  const [editReturnNote, setEditReturnNote] = useState("");
  const [editWorkRulesAgreed, setEditWorkRulesAgreed] = useState(true);
  const [editChecklist, setEditChecklist] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  async function verifyAdmin() {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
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
      setLoginMsg("관리자 등록 정보를 찾을 수 없습니다.");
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
      setLoginMsg("로그인 실패: " + error.message);
      return;
    }
    await verifyAdmin();
  }

  async function loadLogs() {
    if (!configured || !isAdmin) return;
    const { data, error } = await supabase
      .from("forklift_logs")
      .select("*")
      .order("picked_up_at", { ascending: false })
      .limit(500);

    if (error) {
      setMsg("조회 오류: " + error.message);
      return;
    }
    setLogs(data || []);
  }

  useEffect(() => {
    if (isAdmin) loadLogs();
  }, [isAdmin]);

  function openEditModal(item: any) {
    setMsg("");
    setEditingLog(item);
    setEditStatus(item.status || "사용중");
    setEditForkliftType(item.forklift_type || "1공장 7톤");
    setEditCompanyName(item.company_name || "");
    setEditUserName(item.user_name || "");
    setEditHasLicense(item.has_license || "유");
    setEditPickupLocation(item.pickup_location || "1공장 동아스틸 사무실");

    const pParts = splitIsoToParts(item.picked_up_at);
    setEditPickupDate(pParts.date);
    setEditPickupHour(pParts.hour);
    setEditPickupMinute(pParts.minute);

    setEditReturnLocation(item.return_location || "1공장 동아스틸 사무실");
    if (item.returned_at) {
      const rParts = splitIsoToParts(item.returned_at);
      setHasReturnTime(true);
      setEditReturnDate(rParts.date);
      setEditReturnHour(rParts.hour);
      setEditReturnMinute(rParts.minute);
    } else {
      const nowParts = splitIsoToParts(null);
      setHasReturnTime(false);
      setEditReturnDate(nowParts.date);
      setEditReturnHour(nowParts.hour);
      setEditReturnMinute(nowParts.minute);
    }

    setEditIssueStatus(item.return_issue_status === "있음" ? "있음" : "없음");
    setEditReturnNote(item.return_note || "");

const chk = item.checklist || {};
    setEditWorkRulesAgreed(Boolean(chk.agreed_safety_rules || chk.work_rules_agreed));
    const nextChk: Record<string, string> = {};
    Object.keys(PRE_WORK_LABELS).forEach((k) => {
      nextChk[k] = chk[k] || "적정 ○";
    });
    setEditChecklist(nextChk);
  }

  async function saveLogEdit() {
    if (!editingLog || savingEdit) return;
    if (!editUserName.trim()) {
      alert("사용자 이름을 입력해 주세요.");
      return;
    }
if (!editPickupDate) {
      alert("수령 날짜를 선택해 주세요.");
      return;
    }
    if (editIssueStatus === "있음" && !editReturnNote.trim()) {
      alert("반납 특이사항이 '있음(유)'인 경우 특이사항 내용을 입력해 주세요.");
      return;
    }

    setSavingEdit(true);
    try {
      const pickedIso = buildIsoFromParts(editPickupDate, editPickupHour, editPickupMinute);
      const returnedIso = hasReturnTime
        ? buildIsoFromParts(editReturnDate, editReturnHour, editReturnMinute)
        : null;
      const isNowReturned = isReturnedStatus(editStatus) || Boolean(returnedIso);

const mergedChecklist = {
        ...(editingLog.checklist || {}),
        ...editChecklist,
        agreed_safety_rules: editWorkRulesAgreed,
        work_rules_agreed: editWorkRulesAgreed,
      };

      const updatePayload = {
        status: editStatus,
        forklift_type: editForkliftType,
        company_name: editCompanyName.trim() || "동아스틸",
        user_name: editUserName.trim(),
        has_license: editHasLicense,
        pickup_location: editPickupLocation.trim() || "1공장 동아스틸 사무실",
        picked_up_at: pickedIso || editingLog.picked_up_at,
        return_location: isNowReturned
          ? editReturnLocation.trim() || "1공장 동아스틸 사무실"
          : null,
        returned_at: isNowReturned ? returnedIso : null,
        return_issue_status: isNowReturned ? editIssueStatus : null,
        return_note: editReturnNote.trim() || null,
        checklist: mergedChecklist,
      };

      const { error } = await supabase
        .from("forklift_logs")
        .update(updatePayload)
        .eq("id", editingLog.id);

      if (error) {
        throw new Error(error.message);
      }

      if (selectedLog?.id === editingLog.id) {
        setSelectedLog({ ...selectedLog, ...updatePayload });
      }
      setEditingLog(null);
      setMsg("지게차 사용 기록이 수정되었습니다.");
      await loadLogs();
    } catch (err: any) {
      alert("수정 실패: " + (err?.message || "저장 중 오류가 발생했습니다."));
    } finally {
      setSavingEdit(false);
    }
  }

  async function deleteLog(id: string) {
    if (!window.confirm("이 지게차 사용 기록을 삭제하시겠습니까?")) return;
    const { error } = await supabase.from("forklift_logs").delete().eq("id", id);
    if (error) {
      setMsg("삭제 실패: " + error.message);
      return;
    }
    if (selectedLog?.id === id) setSelectedLog(null);
    if (editingLog?.id === id) setEditingLog(null);
    setMsg("지게차 사용 기록이 삭제되었습니다.");
    loadLogs();
  }

  const filtered =
    forkliftFilter === "전체"
      ? logs
      : logs.filter((l) => l.forklift_type === forkliftFilter);

  function downloadExcelWithPhotos() {
    if (!filtered.length) {
      setMsg("엑셀로 내려받을 기록이 없습니다.");
      return;
    }

    const headerCells = [
      "번호",
      "상태",
      "지게차",
      "소속업체",
      "사용자",
      "자격유무",
      "수령장소",
      "수령일시",
      "반납장소",
      "반납일시",
      "작업중 안전수칙",
      "1.지면전도",
      "2.브레이크·타이어",
      "3.포크체결",
      "4.배터리·연료",
      "5.경사로·장애물",
      "6.충돌위험",
      "반납특이사항",
      "특이사항메모",
      "반납사진",
      "서명사진",
    ]
      .map(
        (h) =>
          `<th style="background:#1e3a8a;color:#ffffff;border:1px solid #94a3b8;padding:8px;font-size:12px;">${escapeHtml(
            h
          )}</th>`
      )
      .join("");

    const rowsHtml = filtered
      .map((item, idx) => {
        const chk = item.checklist || {};
        const returned = isReturnedStatus(item.status);
        const pickedStr = item.picked_up_at ? formatDateTimeMinute(item.picked_up_at) : "-";
        const returnedStr =
          returned && item.returned_at
            ? formatDateTimeMinute(item.returned_at)
            : returned
            ? "-"
            : "미반납";

        const photoCell = item.return_photo_data
          ? `<img src="${item.return_photo_data}" width="90" height="70" style="width:90px;height:70px;object-fit:cover;" />`
          : "-";

        const signCell = item.signature_data
          ? `<img src="${item.signature_data}" width="90" height="45" style="width:90px;height:45px;object-fit:contain;" />`
          : "-";

        const cells = [
          idx + 1,
          item.status || "-",
          item.forklift_type || "-",
          item.company_name || "-",
          item.user_name || "-",
          item.has_license || "-",
          item.pickup_location || "-",
          pickedStr,
          returned ? item.return_location || "-" : "미반납",
returnedStr,
          Boolean(chk.agreed_safety_rules || chk.work_rules_agreed) ? "준수 동의" : "미기록",
          chk["1"] || "-",
          chk["2"] || "-",
          chk["3"] || "-",
          chk["4"] || "-",
          chk["5"] || "-",
          chk["6"] || "-",
          returned ? item.return_issue_status || "없음" : "-",
          item.return_note || "-",
        ]
          .map(
            (val) =>
              `<td style="border:1px solid #cbd5e1;padding:6px;font-size:12px;vertical-align:middle;">${escapeHtml(
                val
              )}</td>`
          )
          .join("");

        return `<tr style="height:82px;">${cells}<td style="border:1px solid #cbd5e1;padding:6px;text-align:center;vertical-align:middle;">${photoCell}</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:center;vertical-align:middle;">${signCell}</td></tr>`;
      })
      .join("");

    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:x="urn:schemas-microsoft-com:office:excel"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8" />
      </head>
      <body>
        <table border="1" style="border-collapse:collapse;">
          <thead><tr>${headerCells}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(["\ufeff" + excelHtml], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `지게차_사용현황_${forkliftFilter}_${today}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function printSingleTbm(item: any) {
    const printWin = window.open("", "_blank", "width=820,height=920");
    if (!printWin) {
      setMsg("팝업 차단이 켜져 있습니다. 브라우저에서 팝업을 허용한 뒤 다시 시도해 주세요.");
      return;
    }

    const chk = item.checklist || {};
    const returned = isReturnedStatus(item.status);
    const pickedStr = item.picked_up_at ? formatDateTimeMinute(item.picked_up_at) : "-";
    const returnedStr =
      returned && item.returned_at
        ? formatDateTimeMinute(item.returned_at)
        : returned
        ? "-"
        : "미반납";

    const docTitle = `지게차_TBM_${item.forklift_type}_${item.user_name}`;

    const checklistRows = Object.keys(PRE_WORK_LABELS)
      .map((num) => {
        const info = PRE_WORK_LABELS[num];
        const val = chk[num] || "-";
        const isBad = val === "부적정 △";
        return `
          <tr>
            <td style="text-align:center;font-weight:bold;">${escapeHtml(num)}</td>
            <td>
              <div style="font-weight:bold;">${escapeHtml(info.hazard)}</div>
              <div style="font-size:11.5px;color:#475569;margin-top:2px;">안전대책: ${escapeHtml(
                info.measure
              )}</div>
            </td>
            <td style="text-align:center;font-weight:bold;color:${
              isBad ? "#dc2626" : "#1d4ed8"
            };">${escapeHtml(val)}</td>
          </tr>
        `;
      })
      .join("");

    const returnPhotoBlock = item.return_photo_data
      ? `
        <div class="box">
          <div class="box-title">반납 사진</div>
          <img src="${item.return_photo_data}" alt="반납 사진" class="photo-img" />
        </div>
      `
      : `
        <div class="box">
          <div class="box-title">반납 사진</div>
          <div class="muted">첨부된 반납 사진 없음</div>
        </div>
      `;

    const signatureBlock = item.signature_data
      ? `
        <div class="box">
          <div class="box-title">사용자 서명</div>
          <img src="${item.signature_data}" alt="사용자 서명" class="sign-img" />
        </div>
      `
      : "";

    const html = `
      <!doctype html>
      <html lang="ko">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(docTitle)}</title>
        <style>
          body { font-family: "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; color: #0f172a; margin: 24px; }
          .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 16px; }
          h1 { margin: 0; font-size: 20px; }
          .sub { font-size: 12px; color: #475569; margin-top: 4px; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
          .info-table th, .info-table td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
          .info-table th { background: #f1f5f9; width: 16%; font-weight: bold; }
          .info-table td { width: 34%; }
          .chk-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12.5px; }
          .chk-table th, .chk-table td { border: 1px solid #cbd5e1; padding: 7px 9px; }
          .chk-table th { background: #1e3a8a; color: #fff; }
          .rule-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; margin-bottom: 16px; font-size: 13px; }
          .media-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 10px; }
          .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; }
          .box-title { font-weight: bold; font-size: 13px; margin-bottom: 8px; }
          .photo-img { max-width: 100%; max-height: 240px; object-fit: contain; display: block; border-radius: 4px; }
          .sign-img { max-height: 110px; object-fit: contain; display: block; }
          .muted { color: #64748b; font-size: 12.5px; }
          .no-print { margin-bottom: 14px; display: flex; gap: 8px; justify-content: flex-end; }
          .print-btn { padding: 8px 14px; font-size: 13px; font-weight: bold; background: #1d4ed8; color: #fff; border: none; border-radius: 6px; cursor: pointer; }
          @media print {
            .no-print { display: none; }
            body { margin: 10mm; }
          }
        </style>
      </head>
      <body>
        <div class="no-print">
          <button class="print-btn" onclick="window.print()">인쇄하기</button>
        </div>
        <div class="head">
          <div>
            <h1>동아스틸 지게차 사용 및 TBM 점검 기록</h1>
            <div class="sub">DOSCO SAFETY SYSTEM · 지게차 키 수령/반납 및 점검표</div>
          </div>
          <div style="font-size: 12.5px; font-weight: bold;">상태: ${escapeHtml(item.status)}</div>
        </div>

        <table class="info-table">
          <tr>
            <th>지게차 종류</th>
            <td><b>${escapeHtml(item.forklift_type)}</b></td>
            <th>소속업체 / 사용자</th>
            <td>${escapeHtml(item.company_name)} / <b>${escapeHtml(item.user_name)}</b> (자격: ${escapeHtml(
      item.has_license
    )})</td>
          </tr>
          <tr>
            <th>수령장소</th>
            <td>${escapeHtml(item.pickup_location)}</td>
            <th>수령일시</th>
            <td>${escapeHtml(pickedStr)}</td>
          </tr>
          <tr>
            <th>반납장소</th>
            <td>${escapeHtml(returned ? item.return_location || "-" : "미반납")}</td>
            <th>반납일시</th>
            <td>${escapeHtml(returnedStr)}</td>
          </tr>
          <tr>
            <th>반납 특이사항</th>
            <td>${escapeHtml(
              returned ? item.return_issue_status || "없음" : "-"
            )}</td>
            <th>특이사항 메모</th>
            <td>${escapeHtml(item.return_note || "-")}</td>
          </tr>
        </table>

        <table class="chk-table">
          <thead>
            <tr>
              <th style="width: 7%;">번호</th>
              <th>작업 전 지게차 점검 항목 및 안전대책</th>
              <th style="width: 16%;">점검결과</th>
            </tr>
          </thead>
          <tbody>
            ${checklistRows}
          </tbody>
        </table>

<div class="rule-box">
          <b>작업중 안전수칙 준수 여부:</b> ${
            Boolean(chk.agreed_safety_rules || chk.work_rules_agreed)
              ? "작업중 안전수칙을 준수하겠습니다. (동의 완료)"
              : "미기록"
          }
          <br />
          <b>점검 및 반납 서약:</b> ${
            Boolean(chk.agreed_return_pledge || item.pledge_agreed)
              ? "작업 전 지게차 점검을 완료하였고 안전하게 작업하고 종료 후 정해진 장소에 반납하겠습니다. (동의 완료)"
              : "미기록"
          }
        </div>

        <div class="media-grid">
          ${returnPhotoBlock}
          ${signatureBlock}
        </div>
      </body>
      </html>
    `;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 300);
  }

  if (!configured) {
    return (
      <main className="shell">
        <div className="card">Supabase 연결 설정을 확인해 주세요.</div>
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
      <main className="shell" style={{ maxWidth: 460, paddingTop: 60 }}>
        <div className="card">
          <div className="brand">DOSCO FORKLIFT ADMIN</div>
          <h1>관리자 로그인</h1>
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
          <Link
            href="/"
            className="btn secondary"
            style={{ display: "block", width: "100%", marginTop: 10, textAlign: "center" }}
          >
            홈으로 돌아가기
          </Link>
          {loginMsg && <p style={{ color: "#b33", fontSize: 13, marginTop: 10 }}>{loginMsg}</p>}
        </div>
      </main>
    );
  }

  const activeCnt = logs.filter((l) => l.status === "사용중").length;
  const issueCnt = logs.filter((l) => l.return_issue_status === "있음").length;

  return (
    <main className="shell">
      <div className="pagehead">
        <div>
          <h1>지게차 관리자 대시보드</h1>
          <div className="muted">수령·반납 기록 수정, 엑셀 다운로드(사진 포함), 건별 TBM 출력</div>
        </div>
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="btn" onClick={downloadExcelWithPhotos}>
            현황 엑셀 다운로드 (사진 포함)
          </button>
          <Link href="/" className="btn secondary">
            홈
          </Link>
          <Link href="/forklift-main" className="btn secondary">
            지게차 메뉴
          </Link>
          <Link href="/forklift/status" className="btn secondary">
            사용 현황
          </Link>
        </div>
      </div>

      <div className="grid section">
        <div className="card">
          <div className="muted">전체 사용 기록</div>
          <div className="metric">{logs.length}</div>
        </div>
        <div className="card">
          <div className="muted">현재 미반납(사용중)</div>
          <div className="metric">{activeCnt}</div>
        </div>
        <div className="card">
          <div className="muted">반납 특이사항 있음</div>
          <div className="metric" style={{ color: "#dc2626" }}>
            {issueCnt}
          </div>
        </div>
      </div>

      {msg && (
        <div className="card section" style={{ padding: 12 }}>
          <p style={{ margin: 0, fontSize: 13.5 }}>{msg}</p>
        </div>
      )}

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
          <h2 style={{ margin: 0 }}>지게차 사용 및 점검 기록</h2>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {["전체", "1공장 7톤", "1공장 14톤", "2공장 7톤"].map((f) => (
              <button
                key={f}
                type="button"
                className="btn secondary"
                style={{
                  background: forkliftFilter === f ? "#dbeafe" : undefined,
                  fontWeight: forkliftFilter === f ? "bold" : "normal",
                }}
                onClick={() => setForkliftFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>상태</th>
                <th>지게차</th>
                <th>소속업체</th>
                <th>사용자</th>
                <th>자격</th>
                <th>수령장소 / 시각</th>
                <th>반납장소 / 시각</th>
                <th>반납사진</th>
                <th>특이사항</th>
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const returned = isReturnedStatus(item.status);
                return (
                  <tr key={item.id}>
                    <td>
                      <span className={`pill ${returned ? "ok" : "wait"}`}>
                        {item.status}
                      </span>
                    </td>
                    <td>
                      <b>{item.forklift_type}</b>
                    </td>
                    <td>{item.company_name}</td>
                    <td>{item.user_name}</td>
                    <td>{item.has_license}</td>
                    <td>
                      <div>{item.pickup_location}</div>
                      <small className="muted">{formatDateTimeMinute(item.picked_up_at)}</small>
                    </td>
                    <td>
                      {returned ? (
                        <>
                          <div>{item.return_location || "-"}</div>
                          <small className="muted">
                            {item.returned_at ? formatDateTimeMinute(item.returned_at) : "-"}
                          </small>
                        </>
                      ) : (
                        <span className="muted">미반납</span>
                      )}
                    </td>
                    <td>
                      {item.return_photo_data ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(item.return_photo_data)}
                          style={{
                            padding: 0,
                            border: "none",
                            background: "transparent",
                            cursor: "pointer",
                          }}
                          title="사진 크게 보기"
                        >
                          <img
                            src={item.return_photo_data}
                            alt="반납 사진"
                            style={{
                              width: 44,
                              height: 44,
                              objectFit: "cover",
                              borderRadius: 6,
                              border: "1px solid #cbd5e1",
                              display: "block",
                            }}
                          />
                        </button>
                      ) : (
                        <span className="muted">-</span>
                      )}
                    </td>
                    <td>
                      {returned ? (
                        <span
                          className="pill"
                          style={{
                            background: item.return_issue_status === "있음" ? "#fee2e2" : "#dcfce7",
                            color: item.return_issue_status === "있음" ? "#dc2626" : "#15803d",
                          }}
                        >
                          {item.return_issue_status || "없음"}
                        </span>
                      ) : (
                        <span className="muted">-</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() => setSelectedLog(item)}
                        >
                          상세
                        </button>
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() => openEditModal(item)}
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          className="btn secondary"
                          style={{
                            color: "#ef4444",
                            background: "#fee2e2",
                            borderColor: "#fca5a5",
                          }}
                          onClick={() => deleteLog(item.id)}
                        >
                          삭제
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={10} className="empty">
                    기록이 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 기록 수정 모달 */}
      {editingLog && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 1000,
            overflowY: "auto",
            padding: 16,
          }}
        >
          <div className="card" style={{ maxWidth: 680, margin: "12px auto", background: "#fff" }}>
            <div className="row between" style={{ marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid #e5e7eb" }}>
              <h3 style={{ margin: 0 }}>지게차 사용 기록 수정</h3>
              <button
                type="button"
                className="btn secondary"
                disabled={savingEdit}
                onClick={() => setEditingLog(null)}
              >
                닫기
              </button>
            </div>

            <div className="formgrid">
              <div className="field">
                <label>상태</label>
                <select
                  className="input"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>지게차 종류</label>
                <select
                  className="input"
                  value={editForkliftType}
                  onChange={(e) => setEditForkliftType(e.target.value)}
                >
                  {FORKLIFT_TYPES.map((ft) => (
                    <option key={ft} value={ft}>
                      {ft}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>소속업체</label>
                <input
                  className="input"
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                />
              </div>

              <div className="field">
                <label>사용자 이름</label>
                <input
                  className="input"
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                />
              </div>

              <div className="field">
                <label>자격유무</label>
                <select
                  className="input"
                  value={editHasLicense}
                  onChange={(e) => setEditHasLicense(e.target.value)}
                >
                  <option value="유">유</option>
                  <option value="무">무</option>
                </select>
              </div>

              <div className="field">
                <label>수령장소</label>
                <input
                  className="input"
                  list="forklift-pickup-presets"
                  value={editPickupLocation}
                  onChange={(e) => setEditPickupLocation(e.target.value)}
                />
                <datalist id="forklift-pickup-presets">
                  {LOCATION_OPTIONS.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="field" style={{ marginTop: 12 }}>
              <label>수령 일시 (날짜 · 시 · 분)</label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <input
                  type="date"
                  className="input"
                  value={editPickupDate}
                  onChange={(e) => setEditPickupDate(e.target.value)}
                  style={{ flex: "1 1 140px" }}
                />
                <select
                  className="input"
                  value={editPickupHour}
                  onChange={(e) => setEditPickupHour(e.target.value)}
                  style={{ width: 88 }}
                >
                  {Array.from({ length: 24 }, (_, h) => {
                    const v = pad2(h);
                    return (
                      <option key={v} value={v}>
                        {v}시
                      </option>
                    );
                  })}
                </select>
                <select
                  className="input"
                  value={editPickupMinute}
                  onChange={(e) => setEditPickupMinute(e.target.value)}
                  style={{ width: 88 }}
                >
                  {Array.from({ length: 60 }, (_, m) => {
                    const v = pad2(m);
                    return (
                      <option key={v} value={v}>
                        {v}분
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="formgrid" style={{ marginTop: 12 }}>
              <div className="field">
                <label>반납장소</label>
                <input
                  className="input"
                  list="forklift-return-presets"
                  value={editReturnLocation}
                  onChange={(e) => setEditReturnLocation(e.target.value)}
                />
                <datalist id="forklift-return-presets">
                  {LOCATION_OPTIONS.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>

<div className="field">
                <label>반납 특이사항 유무</label>
                <select
                  className="input"
                  value={editIssueStatus}
                  onChange={(e) => {
                    const nextVal = e.target.value === "있음" ? "있음" : "없음";
                    setEditIssueStatus(nextVal);
                    if (nextVal === "있음" && editStatus === "사용중") {
                      setEditStatus("반납완료");
                    }
                    if (nextVal === "없음") {
                      setEditReturnNote("");
                    }
                  }}
                >
                  <option value="없음">없음 (무)</option>
                  <option value="있음">있음 (유)</option>
                </select>
              </div>
            </div>

            {editIssueStatus === "있음" && (
              <div
                className="field"
                style={{
                  marginTop: 12,
                  padding: 12,
                  borderRadius: 10,
                  background: "#fef2f2",
                  border: "1px solid #fca5a5",
                }}
              >
                <label style={{ color: "#dc2626", fontWeight: 700 }}>
                  반납 특이사항 내용 (필수 입력)
                </label>
                <textarea
                  className="input"
                  value={editReturnNote}
                  onChange={(e) => setEditReturnNote(e.target.value)}
                  style={{ height: 74, background: "#fff", borderColor: "#fca5a5" }}
                  placeholder="고장, 파손, 이상 증상 등 특이사항 내용을 입력하세요"
                  autoFocus
                />
              </div>
            )}

            <div className="field" style={{ marginTop: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <label style={{ margin: 0 }}>반납 일시 (날짜 · 시 · 분)</label>
                <label className="checkrow" style={{ margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={hasReturnTime}
                    onChange={(e) => setHasReturnTime(e.target.checked)}
                  />
                  <span>반납 시간 기록</span>
                </label>
              </div>
              {hasReturnTime ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                  <input
                    type="date"
                    className="input"
                    value={editReturnDate}
                    onChange={(e) => setEditReturnDate(e.target.value)}
                    style={{ flex: "1 1 140px" }}
                  />
                  <select
                    className="input"
                    value={editReturnHour}
                    onChange={(e) => setEditReturnHour(e.target.value)}
                    style={{ width: 88 }}
                  >
                    {Array.from({ length: 24 }, (_, h) => {
                      const v = pad2(h);
                      return (
                        <option key={v} value={v}>
                          {v}시
                        </option>
                      );
                    })}
                  </select>
                  <select
                    className="input"
                    value={editReturnMinute}
                    onChange={(e) => setEditReturnMinute(e.target.value)}
                    style={{ width: 88 }}
                  >
                    {Array.from({ length: 60 }, (_, m) => {
                      const v = pad2(m);
                      return (
                        <option key={v} value={v}>
                          {v}분
                        </option>
                      );
                    })}
                  </select>
                </div>
              ) : (
                <small className="muted" style={{ display: "block", marginTop: 4 }}>
                  미기록 상태(미반납)입니다. 체크하면 반납 날짜·시·분을 입력할 수 있습니다.
                </small>
              )}
            </div>

{editIssueStatus === "없음" && (
              <div className="field" style={{ marginTop: 12 }}>
                <label>확인 메모 (선택)</label>
                <textarea
                  value={editReturnNote}
                  onChange={(e) => setEditReturnNote(e.target.value)}
                  style={{ height: 64 }}
                  placeholder="특이사항 외 관리자 확인 메모가 있을 경우에만 입력하세요"
                />
              </div>
            )}

            <div className="field" style={{ marginTop: 12 }}>
              <label>작업 전 지게차 점검 (1~6번)</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                {Object.keys(PRE_WORK_LABELS).map((num) => (
                  <div
                    key={num}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 10px",
                      border: "1px solid #e2e8f0",
                      borderRadius: 6,
                      background: "#f8fafc",
                    }}
                  >
                    <span style={{ fontSize: 12.5 }}>
                      <b>{num}.</b> {PRE_WORK_LABELS[num].hazard}
                    </span>
                    <select
                      className="input"
                      style={{ width: 112 }}
                      value={editChecklist[num] || "적정 ○"}
                      onChange={(e) =>
                        setEditChecklist((prev) => ({ ...prev, [num]: e.target.value }))
                      }
                    >
                      <option value="적정 ○">적정 ○</option>
                      <option value="부적정 △">부적정 △</option>
                    </select>
                  </div>
                ))}
              </div>
              <label className="checkrow" style={{ marginTop: 10 }}>
                <input
                  type="checkbox"
                  checked={editWorkRulesAgreed}
                  onChange={(e) => setEditWorkRulesAgreed(e.target.checked)}
                />
                <span>작업중 안전수칙 준수 동의</span>
              </label>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
              <button
                type="button"
                className="btn secondary"
                disabled={savingEdit}
                onClick={() => setEditingLog(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="btn"
                disabled={savingEdit}
                onClick={saveLogEdit}
              >
                {savingEdit ? "저장 중..." : "수정 내용 저장"}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.72)",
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
            style={{ maxWidth: 640, width: "100%", background: "#fff" }}
          >
            <div className="row between" style={{ marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>반납 사진</h3>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setPreviewPhoto(null)}
              >
                닫기
              </button>
            </div>
            <img
              src={previewPhoto}
              alt="반납 사진 확대"
              style={{
                width: "100%",
                maxHeight: "75vh",
                objectFit: "contain",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                display: "block",
              }}
            />
          </div>
        </div>
      )}

      {selectedLog && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 999,
            overflowY: "auto",
            padding: 20,
          }}
        >
          <div className="card" style={{ maxWidth: 720, margin: "0 auto", background: "#fff" }}>
            <div className="row between" style={{ marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
              <h3 style={{ margin: 0 }}>지게차 사용 상세 내역</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn secondary"
                  style={{ padding: "7px 12px", fontSize: 13 }}
                  onClick={() => {
                    const target = selectedLog;
                    setSelectedLog(null);
                    openEditModal(target);
                  }}
                >
                  수정
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "7px 12px", fontSize: 13 }}
                  onClick={() => printSingleTbm(selectedLog)}
                >
                  출력
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setSelectedLog(null)}
                >
                  닫기
                </button>
              </div>
            </div>

            <p style={{ fontSize: 13.5, lineHeight: 1.65 }}>
              <b>지게차:</b> {selectedLog.forklift_type} / <b>상태:</b> {selectedLog.status}
              <br />
              <b>소속업체:</b> {selectedLog.company_name} / <b>사용자:</b> {selectedLog.user_name}{" "}
              (자격: {selectedLog.has_license})
              <br />
              <b>수령:</b> {selectedLog.pickup_location} ({formatDateTimeMinute(selectedLog.picked_up_at)})
              <br />
<b>작업중 안전수칙 준수:</b>{" "}
              {Boolean(
                selectedLog.checklist?.agreed_safety_rules ||
                  selectedLog.checklist?.work_rules_agreed
              )
                ? "준수 동의"
                : "미기록"}
              <br />
              <b>반납:</b>{" "}
              {isReturnedStatus(selectedLog.status)
                ? `${selectedLog.return_location || "-"} (${
                    selectedLog.returned_at ? formatDateTimeMinute(selectedLog.returned_at) : "-"
                  })`
                : "미반납"}
              {isReturnedStatus(selectedLog.status) && (
                <>
                  <br />
                  <b>반납 특이사항 유무:</b> {selectedLog.return_issue_status || "없음"}
                </>
              )}
              {selectedLog.return_note && (
                <>
                  <br />
                  <b>특이사항 메모:</b> {selectedLog.return_note}
                </>
              )}
            </p>

            <h4>작업 전 지게차 점검 결과</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {Object.keys(PRE_WORK_LABELS).map((num) => {
                const info = PRE_WORK_LABELS[num];
                const val = selectedLog.checklist?.[num] || "-";
                const isBad = val === "부적정 △";
                return (
                  <div
                    key={num}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 6,
                      border: "1px solid #e2e8f0",
                      background: isBad ? "#fef2f2" : "#f8fafc",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: 12.5 }}>
                      <b>{num}.</b> {info.hazard}
                    </div>
                    <span
                      className={`pill ${isBad ? "wait" : "ok"}`}
                      style={{
                        whiteSpace: "nowrap",
                        background: isBad ? "#fee2e2" : undefined,
                        color: isBad ? "#dc2626" : undefined,
                      }}
                    >
                      {val}
                    </span>
                  </div>
                );
              })}
            </div>

            {selectedLog.return_photo_data && (
              <div style={{ marginTop: 16 }}>
                <h4>반납 사진</h4>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(selectedLog.return_photo_data)}
                  style={{
                    padding: 0,
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                  }}
                  title="사진 크게 보기"
                >
                  <img
                    src={selectedLog.return_photo_data}
                    alt="반납 사진"
                    style={{
                      maxWidth: "100%",
                      maxHeight: 280,
                      border: "1px solid #cbd5e1",
                      borderRadius: 8,
                      padding: 4,
                      background: "#fafafa",
                      display: "block",
                    }}
                  />
                </button>
              </div>
            )}

            {selectedLog.signature_data && (
              <div style={{ marginTop: 16 }}>
                <h4>사용자 서명</h4>
                <img
                  src={selectedLog.signature_data}
                  alt="서명"
                  style={{
                    maxHeight: 110,
                    border: "1px solid #cbd5e1",
                    borderRadius: 6,
                    padding: 6,
                    background: "#fafafa",
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}