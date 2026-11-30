"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

const RETURN_LOCATIONS = [
  "1공장 동아스틸 사무실",
  "1공장 출하사무실",
  "2공장 협력사 사무실",
  "2공장 동아스틸 사무실",
  "기타장소",
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getNowDateYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function getNowHour(): string {
  return pad2(new Date().getHours());
}

function getNowMinute(): string {
  return pad2(new Date().getMinutes());
}

function buildIsoFromParts(dateYmd: string, hour: string, minute: string): string {
  const [y, m, d] = dateYmd.split("-").map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  return new Date(y, m - 1, d, Number(hour) || 0, Number(minute) || 0, 0, 0).toISOString();
}

function formatDateTimeMinute(isoOrStr?: string | null): string {
  if (!isoOrStr) return "-";
  const dt = new Date(isoOrStr);
  if (Number.isNaN(dt.getTime())) return String(isoOrStr);
  return `${dt.getFullYear()}. ${dt.getMonth() + 1}. ${dt.getDate()}. ${pad2(
    dt.getHours()
  )}:${pad2(dt.getMinutes())}`;
}

function getMinuteBucketKey(isoOrStr?: string | null): string {
  if (!isoOrStr) return "none";
  const dt = new Date(isoOrStr);
  if (Number.isNaN(dt.getTime())) return String(isoOrStr);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())} ${pad2(
    dt.getHours()
  )}:${pad2(dt.getMinutes())}`;
}

type ForkliftLog = {
  id: string;
  forklift_type: string;
  company_name: string;
  user_name: string;
  has_license: string;
  pickup_location: string;
  checklist: Record<string, any>;
  status: string;
  picked_up_at: string;
  returned_at: string | null;
  return_location: string | null;
  return_issue_status: string | null;
  return_note: string | null;
  return_photo_data: string | null;
};

type LogGroup = {
  groupKey: string;
  items: ForkliftLog[];
  lead: ForkliftLog;
};

function groupLogs(list: ForkliftLog[], mode: "pickup" | "return"): LogGroup[] {
  const map = new Map<string, ForkliftLog[]>();
  for (const item of list) {
    const timeKey =
      mode === "pickup"
        ? getMinuteBucketKey(item.picked_up_at)
        : `${getMinuteBucketKey(item.returned_at)}__${item.return_location || ""}`;
    const key = `${item.company_name}__${item.user_name}__${timeKey}`;
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(key, [item]);
    }
  }
  return Array.from(map.entries()).map(([groupKey, items]) => ({
    groupKey,
    items,
    lead: items[0],
  }));
}

export default function ForkliftReturnPage() {
  const [logs, setLogs] = useState<ForkliftLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // 반납 신청 모달 상태 (묶음 전체 후보 + 실제 반납 체크된 ID 목록)
  const [returnCandidates, setReturnCandidates] = useState<ForkliftLog[]>([]);
  const [checkedReturnIds, setCheckedReturnIds] = useState<string[]>([]);
  const [partialConfirmText, setPartialConfirmText] = useState<string | null>(null);
  const [returnType, setReturnType] = useState<string>("1공장 동아스틸 사무실");
  const [customReturnLocation, setCustomReturnLocation] = useState("");
const [returnConfirmed, setReturnConfirmed] = useState(false);
  const [itemIssues, setItemIssues] = useState<
    Record<string, { status: "없음" | "있음"; note: string }>
  >({});
  const [returnPhotos, setReturnPhotos] = useState<string[]>([]);
  const [returnPhotoInputKey, setReturnPhotoInputKey] = useState(0);
  const [manualReturnTime, setManualReturnTime] = useState(false);
  const [returnDate, setReturnDate] = useState<string>(() => getNowDateYmd());
  const [returnHour, setReturnHour] = useState<string>(() => getNowHour());
  const [returnMinute, setReturnMinute] = useState<string>(() => getNowMinute());
  const [savingReturn, setSavingReturn] = useState(false);

  // 반납 확인 모달 상태 (묶음 전체를 한 번에 확인)
  const [confirmTargets, setConfirmTargets] = useState<ForkliftLog[]>([]);
  const [confirmerName, setConfirmerName] = useState("");
  const [manualConfirmTime, setManualConfirmTime] = useState(false);
  const [confirmDate, setConfirmDate] = useState<string>(() => getNowDateYmd());
  const [confirmHour, setConfirmHour] = useState<string>(() => getNowHour());
  const [confirmMinute, setConfirmMinute] = useState<string>(() => getNowMinute());
  const [savingConfirm, setSavingConfirm] = useState(false);

  async function loadLogs() {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("forklift_logs")
      .select("*")
      .order("picked_up_at", { ascending: false })
      .limit(200);

    if (error) {
      setMsg("목록 조회 오류: " + error.message);
    } else {
      const nextLogs = data || [];
      setLogs(nextLogs);
      const activeIdSet = new Set(
        nextLogs.filter((l) => l.status === "사용중").map((l) => l.id)
      );
      setSelectedIds((prev) => prev.filter((id) => activeIdSet.has(id)));
    }
    setLoading(false);
  }

  useEffect(() => {
    loadLogs();
  }, []);

  function toggleGroupSelect(groupItems: ForkliftLog[]) {
    const ids = groupItems.map((i) => i.id);
    const allChecked = ids.every((id) => selectedIds.includes(id));
    if (allChecked) {
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  }

  function openReturnModal(candidates: ForkliftLog[]) {
    if (!candidates.length) return;
    setMsg("");
    setPartialConfirmText(null);
    setReturnCandidates(candidates);
    setCheckedReturnIds(candidates.map((c) => c.id));
    const firstPickup = candidates[0].pickup_location;
    setReturnType(
      firstPickup === "1공장 동아스틸 사무실" ||
        firstPickup === "1공장 출하사무실" ||
        firstPickup === "2공장 협력사 사무실" ||
        firstPickup === "2공장 동아스틸 사무실"
        ? firstPickup
        : "1공장 동아스틸 사무실"
    );
    setCustomReturnLocation("");
setReturnConfirmed(false);
    const initialIssues: Record<string, { status: "없음" | "있음"; note: string }> = {};
    for (const c of candidates) {
      initialIssues[c.id] = { status: "없음", note: "" };
    }
    setItemIssues(initialIssues);
    setReturnPhotos([]);
    setReturnPhotoInputKey((k) => k + 1);
    setManualReturnTime(false);
    setReturnDate(getNowDateYmd());
    setReturnHour(getNowHour());
    setReturnMinute(getNowMinute());
  }

  function toggleReturnCandidate(id: string) {
    setPartialConfirmText(null);
    setCheckedReturnIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const dataUrls = await Promise.all(
      files.map(
        (file) =>
          new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve(typeof reader.result === "string" ? reader.result : "");
            reader.onerror = () => resolve("");
            reader.readAsDataURL(file);
          })
      )
    );

    const validUrls = dataUrls.filter(Boolean);
    if (validUrls.length > 0) {
      setReturnPhotos((prev) => [...prev, ...validUrls]);
    }
    setReturnPhotoInputKey((k) => k + 1);
  }

  function handleRemoveReturnPhoto(index: number) {
    setReturnPhotos((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function executeReturnUpdate(selectedToReturn: ForkliftLog[]) {
    if (!selectedToReturn.length || savingReturn) return;
    setSavingReturn(true);

try {
      const finalReturnLocation =
        returnType === "기타장소" ? customReturnLocation.trim() : returnType;
      const targetIds = selectedToReturn.map((t) => t.id);

      const returnedAtIso = manualReturnTime
        ? buildIsoFromParts(returnDate, returnHour, returnMinute)
        : buildIsoFromParts(getNowDateYmd(), getNowHour(), getNowMinute());

      for (const item of selectedToReturn) {
        const issue = itemIssues[item.id] || { status: "없음" as const, note: "" };
        const { error } = await supabase
          .from("forklift_logs")
          .update({
            status: "반납완료",
            returned_at: returnedAtIso,
            return_location: finalReturnLocation,
            return_issue_status: issue.status,
            return_note: issue.status === "있음" ? issue.note.trim() || null : null,
            return_photo_data: returnPhotos[0] || null,
          })
          .eq("id", item.id);

        if (error) {
          throw new Error(error.message);
        }
      }

      const targetNames = selectedToReturn.map((t) => t.forklift_type).join(", ");
      const remainingCount = returnCandidates.length - selectedToReturn.length;
      setMsg(
        remainingCount > 0
          ? `${targetNames} (${selectedToReturn.length}건)이 [${finalReturnLocation}]에 반납완료 처리되었습니다. 남은 ${remainingCount}건은 미반납(사용중)으로 유지됩니다.`
          : `${targetNames} (${selectedToReturn.length}건)이 [${finalReturnLocation}]에 반납완료 처리되었습니다.`
      );
      setReturnCandidates([]);
      setCheckedReturnIds([]);
      setPartialConfirmText(null);
      setSelectedIds((prev) => prev.filter((id) => !targetIds.includes(id)));
      await loadLogs();
    } catch (err: any) {
      setMsg("반납 처리 오류: " + (err?.message || "잠시 후 다시 시도해 주세요."));
    } finally {
      setSavingReturn(false);
    }
  }

  async function confirmReturn(skipPartialCheck = false) {
    if (!returnCandidates.length || savingReturn) return;
    setMsg("");

    const selectedToReturn = returnCandidates.filter((c) => checkedReturnIds.includes(c.id));
    if (!selectedToReturn.length) {
      setMsg("반납할 지게차를 1대 이상 체크해 주세요.");
      return;
    }

    if (returnType === "기타장소" && !customReturnLocation.trim()) {
      setMsg("기타장소를 선택하셨습니다. 반납 장소를 직접 입력해 주세요.");
      return;
    }
    if (manualReturnTime && !returnDate) {
      setMsg("반납 시간 직접 입력 시 날짜를 선택해 주세요.");
      return;
    }

    if (!returnConfirmed) {
      setMsg('"지정된 반납장소에 반납하셨습니까?" 항목의 예에 체크해 주세요.');
      return;
    }

const missingNoteItem = selectedToReturn.find((c) => {
      const issue = itemIssues[c.id];
      return issue?.status === "있음" && !issue.note.trim();
    });
    if (missingNoteItem) {
      setMsg(
        `${missingNoteItem.forklift_type}의 이상 사유를 입력해 주세요.`
      );
      return;
    }

    const uncheckedItems = returnCandidates.filter((c) => !checkedReturnIds.includes(c.id));
    if (!skipPartialCheck && uncheckedItems.length > 0) {
      const uncheckedNames = uncheckedItems.map((u) => u.forklift_type).join(", ");
      setPartialConfirmText(
        `${uncheckedNames} (${uncheckedItems.length}건)은 미반납상태입니다. 그래도 반납하시겠습니까?`
      );
      return;
    }

    await executeReturnUpdate(selectedToReturn);
  }

  function openConfirmModal(groupItems: ForkliftLog[]) {
    if (!groupItems.length) return;
    setMsg("");
    setConfirmTargets(groupItems);
    setConfirmerName("");
    setManualConfirmTime(false);
    setConfirmDate(getNowDateYmd());
    setConfirmHour(getNowHour());
    setConfirmMinute(getNowMinute());
  }

  async function submitConfirm() {
    if (!confirmTargets.length || savingConfirm) return;
    setMsg("");

    const trimmedName = confirmerName.trim();
    if (!trimmedName) {
      setMsg("확인자 이름을 입력해 주세요.");
      return;
    }
    if (manualConfirmTime && !confirmDate) {
      setMsg("확인 시간 직접 입력 시 날짜를 선택해 주세요.");
      return;
    }

    setSavingConfirm(true);

    try {
      const confirmIso = manualConfirmTime
        ? buildIsoFromParts(confirmDate, confirmHour, confirmMinute)
        : buildIsoFromParts(getNowDateYmd(), getNowHour(), getNowMinute());
      const nowStr = formatDateTimeMinute(confirmIso);
      const confirmTag = `[반납확인: ${trimmedName} (${nowStr})]`;

      for (const target of confirmTargets) {
        const baseNote = (target.return_note || "").trim();
        const nextNote = /\[(대표확인|반납확인):[^\]]*\]/.test(baseNote)
          ? baseNote.replace(/\[(대표확인|반납확인):[^\]]*\]/, confirmTag)
          : baseNote
          ? `${baseNote} / ${confirmTag}`
          : confirmTag;

        const { error } = await supabase
          .from("forklift_logs")
          .update({
            status: "확인완료",
            return_note: nextNote,
          })
          .eq("id", target.id);

        if (error) {
          throw new Error(error.message);
        }
      }

      const lead = confirmTargets[0];
      const names = confirmTargets.map((t) => t.forklift_type).join(", ");
      setMsg(
        `${names} (${lead.user_name}님) 건이 [${trimmedName}] 확인으로 [확인완료] 처리되었습니다.`
      );
      setConfirmTargets([]);
      setConfirmerName("");
      await loadLogs();
    } catch (err: any) {
      setMsg("확인 처리 오류: " + (err?.message || "잠시 후 다시 시도해 주세요."));
    } finally {
      setSavingConfirm(false);
    }
  }

  const activeLogs = logs.filter((l) => l.status === "사용중");
  const activeGroups = groupLogs(activeLogs, "pickup");

  const pendingConfirmLogs = logs.filter(
    (l) => l.status === "반납완료" || l.status === "반납확인"
  );
  const pendingConfirmGroups = groupLogs(pendingConfirmLogs, "return");

  const selectedActiveLogs = activeLogs.filter((l) => selectedIds.includes(l.id));
  const allActiveSelected =
    activeLogs.length > 0 && activeLogs.every((l) => selectedIds.includes(l.id));

  function toggleSelectAllActive() {
    if (allActiveSelected) {
      const activeIdSet = new Set(activeLogs.map((l) => l.id));
      setSelectedIds((prev) => prev.filter((id) => !activeIdSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...activeLogs.map((l) => l.id)]);
      setSelectedIds(Array.from(merged));
    }
  }

  return (
    <main className="shell">
      <div className="pagehead">
        <div>
          <h1>키 반납 신청 및 확인</h1>
          <div className="muted">사용중 키 반납 신청 및 반납완료 건 확인자 이름 입력 처리</div>
        </div>
        <div className="row">
          <Link href="/forklift-main" className="btn secondary">
            ← 지게차 메뉴
          </Link>
          <Link href="/forklift/status" className="btn secondary">
            사용 현황 보기
          </Link>
        </div>
      </div>

      {msg && returnCandidates.length === 0 && confirmTargets.length === 0 && (
        <div className="card section" style={{ padding: 12 }}>
          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600 }}>{msg}</p>
        </div>
      )}

      {/* 1. 키 반납 신청 (사용중 목록) */}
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
          <h2 style={{ margin: 0 }}>
            키 반납 신청 (사용중 {activeGroups.length}건 · 총 {activeLogs.length}대)
          </h2>
          {selectedActiveLogs.length > 0 && (
            <button
              type="button"
              className="btn"
              style={{ padding: "7px 14px", fontSize: 13 }}
              onClick={() => openReturnModal(selectedActiveLogs)}
            >
              선택 반납 ({selectedActiveLogs.length}대)
            </button>
          )}
        </div>

        {loading ? (
          <div className="empty">불러오는 중...</div>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 38 }}>
                    <input
                      type="checkbox"
                      checked={allActiveSelected}
                      disabled={activeLogs.length === 0}
                      onChange={toggleSelectAllActive}
                      title="사용중 전체 선택"
                    />
                  </th>
                  <th>상태</th>
                  <th>지게차</th>
                  <th>소속 / 사용자</th>
                  <th>수령장소 / 수령일시</th>
                  <th>반납</th>
                </tr>
              </thead>
              <tbody>
                {activeGroups.map((grp) => {
                  const item = grp.lead;
                  const grpIds = grp.items.map((i) => i.id);
                  const isGrpChecked = grpIds.every((id) => selectedIds.includes(id));
                  return (
                    <tr key={grp.groupKey}>
                      <td>
                        <input
                          type="checkbox"
                          checked={isGrpChecked}
                          onChange={() => toggleGroupSelect(grp.items)}
                        />
                      </td>
                      <td>
                        <span className="pill wait">{item.status}</span>
                      </td>
                      <td>
                        <b>{grp.items.map((i) => i.forklift_type).join(", ")}</b>
                        {grp.items.length > 1 && (
                          <small className="muted" style={{ display: "block" }}>
                            ({grp.items.length}대 묶음)
                          </small>
                        )}
                      </td>
                      <td>
                        {item.company_name} / <b>{item.user_name}</b>
                      </td>
                      <td>
                        <div>{item.pickup_location}</div>
                        <small className="muted">{formatDateTimeMinute(item.picked_up_at)}</small>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: "6px 12px", fontSize: 12.5 }}
                          onClick={() => openReturnModal(grp.items)}
                        >
                          반납
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!activeGroups.length && (
                  <tr>
                    <td colSpan={6} className="empty">
                      현재 반납 대기 중인 사용중 건이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. 반납 확인 대기 목록 (반납완료 -> 확인완료) */}
      <div className="section card">
        <div style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>반납 확인 (확인 대기 {pendingConfirmGroups.length}건)</h2>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            반납완료된 건의 확인 버튼을 누르고 확인자 이름을 입력하면 상태가 확인완료로 변경됩니다.
          </div>
        </div>

        {loading ? (
          <div className="empty">불러오는 중...</div>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>상태</th>
                  <th>지게차</th>
                  <th>소속 / 사용자</th>
                  <th>반납장소 / 반납일시</th>
                  <th>특이사항</th>
                  <th>반납사진</th>
                  <th>확인</th>
                </tr>
              </thead>
              <tbody>
                {pendingConfirmGroups.map((grp) => {
                  const item = grp.lead;
                  const photo = grp.items.find((i) => i.return_photo_data)?.return_photo_data || null;
                  const issueItem = grp.items.find((i) => i.return_issue_status === "있음") || item;
                  const hasIssue = issueItem.return_issue_status === "있음";
                  return (
                    <tr key={grp.groupKey}>
                      <td>
                        <span className="pill ok">반납완료</span>
                      </td>
                      <td>
                        <b>{grp.items.map((i) => i.forklift_type).join(", ")}</b>
                        {grp.items.length > 1 && (
                          <small className="muted" style={{ display: "block" }}>
                            ({grp.items.length}대 묶음)
                          </small>
                        )}
                      </td>
                      <td>
                        {item.company_name} / <b>{item.user_name}</b>
                      </td>
                      <td>
                        <div>{item.return_location || "-"}</div>
                        <small className="muted">
                          {item.returned_at ? formatDateTimeMinute(item.returned_at) : "-"}
                        </small>
                      </td>
                      <td>
                        <span
                          className="pill"
                          style={{
                            background: hasIssue ? "#fee2e2" : "#dcfce7",
                            color: hasIssue ? "#dc2626" : "#15803d",
                          }}
                        >
                          {issueItem.return_issue_status || "없음"}
                        </span>
                        {issueItem.return_note && (
                          <div style={{ fontSize: 12, marginTop: 4 }}>{issueItem.return_note}</div>
                        )}
                      </td>
                      <td>
                        {photo ? (
                          <button
                            type="button"
                            onClick={() => setPreviewPhoto(photo)}
                            style={{
                              padding: 0,
                              border: "none",
                              background: "transparent",
                              cursor: "pointer",
                            }}
                            title="사진 크게 보기"
                          >
                            <img
                              src={photo}
                              alt="반납 사진"
                              style={{
                                width: 48,
                                height: 48,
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
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: "6px 12px", fontSize: 12.5, background: "#0f766e" }}
                          onClick={() => openConfirmModal(grp.items)}
                        >
                          확인
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!pendingConfirmGroups.length && (
                  <tr>
                    <td colSpan={7} className="empty">
                      확인 대기 중인 반납완료 건이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 반납 사진 확대 모달 */}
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

      {/* 1단계: 키 반납 신청 모달 */}
      {returnCandidates.length > 0 && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            zIndex: 999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            overflowY: "auto",
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: 460,
              width: "100%",
              background: "#fff",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <h3 style={{ marginTop: 0 }}>
              지게차 키 반납{" "}
              {returnCandidates.length > 1
                ? `(${checkedReturnIds.length}/${returnCandidates.length}대 선택)`
                : ""}
            </h3>
            <p className="muted" style={{ marginTop: 4, lineHeight: 1.5, fontSize: 13 }}>
              {returnCandidates[0].company_name} {returnCandidates[0].user_name}님 · 수령:{" "}
              {formatDateTimeMinute(returnCandidates[0].picked_up_at)}
            </p>

            <div className="field">
              <label>반납할 지게차 선택</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                {returnCandidates.map((cand) => {
                  const isChecked = checkedReturnIds.includes(cand.id);
                  return (
                    <label
                      key={cand.id}
                      className="checkrow"
                      style={{
                        margin: 0,
                        padding: "9px 12px",
                        borderRadius: 8,
                        border: isChecked ? "1.5px solid #2563eb" : "1px solid #cbd5e1",
                        background: isChecked ? "#eff6ff" : "#fff",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleReturnCandidate(cand.id)}
                      />
                      <b>{cand.forklift_type}</b>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="field">
              <label>반납장소 선택</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                {RETURN_LOCATIONS.map((loc) => (
                  <label
                    key={loc}
                    className="checkrow"
                    style={{
                      margin: 0,
                      padding: "9px 12px",
                      borderRadius: 8,
                      border: returnType === loc ? "1.5px solid #2563eb" : "1px solid #cbd5e1",
                      background: returnType === loc ? "#eff6ff" : "#fff",
                    }}
                  >
                    <input
                      type="radio"
                      name="returnType"
                      checked={returnType === loc}
                      onChange={() => setReturnType(loc)}
                    />
                    <span>{loc}</span>
                  </label>
                ))}
              </div>
            </div>

            {returnType === "기타장소" && (
              <div className="field">
                <label>기타 반납 장소 직접 입력</label>
                <input
                  className="input"
                  value={customReturnLocation}
                  onChange={(e) => setCustomReturnLocation(e.target.value)}
                  placeholder="반납한 장소를 입력하세요"
                />
              </div>
            )}

            <div
              style={{
                marginTop: 12,
                padding: 12,
                borderRadius: 8,
                background: "#eff6ff",
                border: "1px solid #93c5fd",
              }}
            >
              <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 6 }}>
                지정된 반납장소에 반납하셨습니까?
              </div>
              <label className="checkrow" style={{ margin: 0 }}>
                <input
                  type="checkbox"
                  checked={returnConfirmed}
                  onChange={(e) => setReturnConfirmed(e.target.checked)}
                />
                <span style={{ fontWeight: 600 }}>예</span>
              </label>
            </div>

<div className="field" style={{ marginTop: 12 }}>
              <label>지게차별 운행중 이상·고장·접촉 등 특이사항 유무</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                {returnCandidates
                  .filter((c) => checkedReturnIds.includes(c.id))
                  .map((cand) => {
                    const current = itemIssues[cand.id] || { status: "없음" as const, note: "" };
                    return (
                      <div
                        key={cand.id}
                        style={{
                          padding: 10,
                          borderRadius: 8,
                          border: "1px solid #cbd5e1",
                          background: "#f8fafc",
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{cand.forklift_type}</div>
                        <div style={{ display: "flex", gap: 16, marginTop: 6 }}>
                          {(["없음", "있음"] as const).map((opt) => (
                            <label key={opt} className="checkrow" style={{ margin: 0 }}>
                              <input
                                type="radio"
                                name={`issueStatus_${cand.id}`}
                                checked={current.status === opt}
                                onChange={() =>
                                  setItemIssues((prev) => ({
                                    ...prev,
                                    [cand.id]: {
                                      status: opt,
                                      note: opt === "없음" ? "" : prev[cand.id]?.note || "",
                                    },
                                  }))
                                }
                              />
                              <span
                                style={{
                                  fontWeight: 600,
                                  color: opt === "있음" ? "#dc2626" : "#0f172a",
                                }}
                              >
                                {opt}
                              </span>
                            </label>
                          ))}
                        </div>
                        {current.status === "있음" && (
                          <div style={{ marginTop: 8 }}>
                            <input
                              className="input"
                              value={current.note}
                              onChange={(e) =>
                                setItemIssues((prev) => ({
                                  ...prev,
                                  [cand.id]: {
                                    status: "있음",
                                    note: e.target.value,
                                  },
                                }))
                              }
                              placeholder={`${cand.forklift_type} 이상 사유를 입력해 주세요`}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="field" style={{ marginTop: 12 }}>
              <label>반납 사진 첨부 (선택 · 여러 장 가능)</label>
              <input
                key={returnPhotoInputKey}
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotoChange}
                style={{ marginTop: 6, fontSize: 13 }}
              />
              {returnPhotos.length > 0 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(92px, 1fr))",
                    gap: 8,
                    marginTop: 8,
                  }}
                >
                  {returnPhotos.map((url, idx) => (
                    <div
                      key={idx}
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
                        alt={`반납 사진 미리보기 ${idx + 1}`}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                      <button
                        type="button"
                        aria-label={`반납 사진 ${idx + 1} 삭제`}
                        onClick={() => handleRemoveReturnPhoto(idx)}
                        style={{
                          position: "absolute",
                          top: 4,
                          right: 4,
                          width: 22,
                          height: 22,
                          borderRadius: "50%",
                          border: "none",
                          background: "rgba(15, 23, 42, 0.78)",
                          color: "#fff",
                          fontSize: 13,
                          fontWeight: "bold",
                          lineHeight: "22px",
                          textAlign: "center",
                          cursor: "pointer",
                          padding: 0,
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="field" style={{ marginTop: 12 }}>
              <label className="checkrow" style={{ margin: 0 }}>
                <input
                  type="checkbox"
                  checked={manualReturnTime}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setManualReturnTime(checked);
                    if (checked) {
                      setReturnDate(getNowDateYmd());
                      setReturnHour(getNowHour());
                      setReturnMinute(getNowMinute());
                    }
                  }}
                />
                <span>반납 시간 직접 입력 (날짜·시·분)</span>
              </label>

              {manualReturnTime ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                  <input
                    type="date"
                    className="input"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    style={{ flex: "1 1 130px" }}
                  />
                  <select
                    className="input"
                    value={returnHour}
                    onChange={(e) => setReturnHour(e.target.value)}
                    style={{ width: 84 }}
                  >
                    {Array.from({ length: 24 }, (_, h) => {
                      const val = pad2(h);
                      return (
                        <option key={val} value={val}>
                          {val}시
                        </option>
                      );
                    })}
                  </select>
                  <select
                    className="input"
                    value={returnMinute}
                    onChange={(e) => setReturnMinute(e.target.value)}
                    style={{ width: 84 }}
                  >
                    {Array.from({ length: 60 }, (_, m) => {
                      const val = pad2(m);
                      return (
                        <option key={val} value={val}>
                          {val}분
                        </option>
                      );
                    })}
                  </select>
                </div>
              ) : (
                <small className="muted" style={{ display: "block", marginTop: 4 }}>
                  미체크 시 반납 제출 시점의 현재 시각(분 단위)으로 자동 기록됩니다.
                </small>
              )}
            </div>

            {partialConfirmText && (
              <div
                style={{
                  marginTop: 12,
                  padding: 12,
                  borderRadius: 8,
                  background: "#fef2f2",
                  border: "1px solid #fca5a5",
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: "#b91c1c", lineHeight: 1.45 }}>
                  {partialConfirmText}
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ padding: "5px 12px", fontSize: 12.5 }}
                    disabled={savingReturn}
                    onClick={() => setPartialConfirmText(null)}
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 12px", fontSize: 12.5, background: "#dc2626" }}
                    disabled={savingReturn}
                    onClick={() => confirmReturn(true)}
                  >
                    {savingReturn ? "처리 중..." : "예"}
                  </button>
                </div>
              </div>
            )}

            {msg && (
              <p style={{ color: "#dc2626", fontSize: 13, marginTop: 8, marginBottom: 0 }}>
                {msg}
              </p>
            )}

            <div
              style={{
                display: "flex",
                gap: 8,
                justifyContent: "flex-end",
                marginTop: 14,
              }}
            >
              <button
                type="button"
                className="btn secondary"
                disabled={savingReturn}
                onClick={() => {
                  setReturnCandidates([]);
                  setCheckedReturnIds([]);
                  setPartialConfirmText(null);
                }}
              >
                취소
              </button>
              <button
                type="button"
                className="btn"
                disabled={savingReturn}
                onClick={() => confirmReturn(false)}
              >
                {savingReturn
                  ? "반납 처리 중..."
                  : checkedReturnIds.length > 1
                  ? `반납 (${checkedReturnIds.length}대)`
                  : "반납"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2단계: 반납 확인 모달 */}
      {confirmTargets.length > 0 && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            zIndex: 999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div className="card" style={{ maxWidth: 420, width: "100%", background: "#fff" }}>
            <h3 style={{ marginTop: 0 }}>반납 확인</h3>
            <p className="muted" style={{ marginTop: 4, lineHeight: 1.55, fontSize: 13 }}>
              <b>{confirmTargets.map((t) => t.forklift_type).join(", ")}</b> ·{" "}
              {confirmTargets[0].company_name} {confirmTargets[0].user_name}님
              <br />
              반납장소: <b>{confirmTargets[0].return_location || "-"}</b>
              <br />
              특이사항:{" "}
              <b>
                {confirmTargets.find((t) => t.return_issue_status === "있음")
                  ?.return_issue_status ||
                  confirmTargets[0].return_issue_status ||
                  "없음"}
              </b>
              {confirmTargets.find((t) => t.return_note)?.return_note
                ? ` (${confirmTargets.find((t) => t.return_note)?.return_note})`
                : ""}
            </p>

            <div className="field">
              <label>확인자 이름</label>
              <input
                className="input"
                value={confirmerName}
                onChange={(e) => setConfirmerName(e.target.value)}
                placeholder="확인자 성함을 입력하세요"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitConfirm();
                }}
              />
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <label className="checkrow" style={{ margin: 0 }}>
                <input
                  type="checkbox"
                  checked={manualConfirmTime}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setManualConfirmTime(checked);
                    if (checked) {
                      setConfirmDate(getNowDateYmd());
                      setConfirmHour(getNowHour());
                      setConfirmMinute(getNowMinute());
                    }
                  }}
                />
                <span>확인 시간 직접 입력 (날짜·시·분)</span>
              </label>

              {manualConfirmTime ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                  <input
                    type="date"
                    className="input"
                    value={confirmDate}
                    onChange={(e) => setConfirmDate(e.target.value)}
                    style={{ flex: "1 1 130px" }}
                  />
                  <select
                    className="input"
                    value={confirmHour}
                    onChange={(e) => setConfirmHour(e.target.value)}
                    style={{ width: 84 }}
                  >
                    {Array.from({ length: 24 }, (_, h) => {
                      const val = pad2(h);
                      return (
                        <option key={val} value={val}>
                          {val}시
                        </option>
                      );
                    })}
                  </select>
                  <select
                    className="input"
                    value={confirmMinute}
                    onChange={(e) => setConfirmMinute(e.target.value)}
                    style={{ width: 84 }}
                  >
                    {Array.from({ length: 60 }, (_, m) => {
                      const val = pad2(m);
                      return (
                        <option key={val} value={val}>
                          {val}분
                        </option>
                      );
                    })}
                  </select>
                </div>
              ) : (
                <small className="muted" style={{ display: "block", marginTop: 4 }}>
                  미체크 시 확인 처리 시점의 현재 시각(분 단위)으로 자동 기록됩니다.
                </small>
              )}
            </div>

            {msg && (
              <p style={{ color: "#dc2626", fontSize: 13, marginTop: 6, marginBottom: 0 }}>
                {msg}
              </p>
            )}

            <div
              style={{
                display: "flex",
                gap: 8,
                justifyContent: "flex-end",
                marginTop: 14,
              }}
            >
              <button
                type="button"
                className="btn secondary"
                disabled={savingConfirm}
                onClick={() => {
                  setConfirmTargets([]);
                  setConfirmerName("");
                  setMsg("");
                }}
              >
                취소
              </button>
              <button
                type="button"
                className="btn"
                style={{ background: "#0f766e" }}
                disabled={savingConfirm}
                onClick={submitConfirm}
              >
                {savingConfirm ? "확인 중..." : "확인"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}