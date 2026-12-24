"use client";

import React, { useRef } from "react";
import {
  EvalCheckStatus,
  EvalDocPayloads,
  createDefaultEmergencyDoc,
  createDefaultOrgChartDoc,
  createEvalRowId,
} from "@/lib/partnerEvalConfig";

type BaseEmergencyDoc111 = NonNullable<EvalDocPayloads["11.1"]>;
type BaseOrgChartDoc22 = NonNullable<EvalDocPayloads["2.2"]>;

export interface EmergencyWorkerNode111 {
  id: string;
  name: string;
  phone: string;
}

export interface EmergencySupervisorNode111 {
  id: string;
  affiliation: string;
  role: string;
  name: string;
  phone: string;
  workers: EmergencyWorkerNode111[];
}

export interface EmergencyOrgTree111 {
  updatedDate: string;
  ceo: {
    role: string;
    name: string;
    phone: string;
    affiliation: string;
  };
  advisor: {
    enabled: boolean;
    role: string;
    name: string;
    phone: string;
    affiliation: string;
  };
  supervisors: EmergencySupervisorNode111[];
}

export interface EmergencyDocWithTree111 extends BaseEmergencyDoc111 {
  orgTree?: EmergencyOrgTree111;
}

interface EmergencyOrgForm111Props {
  partner: string;
  ceoName: string;
  disabled: boolean;
  docPayloads: EvalDocPayloads;
  onChangePayload: <K extends keyof EvalDocPayloads>(
    key: K,
    nextValue: EvalDocPayloads[K]
  ) => void;
  onChangeStatus: (code: string, nextStatus: EvalCheckStatus) => void;
}

function getTodayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatPhoneAuto(raw: string): string {
  const trimmed = raw.replace(/^\s+/, "");
  if (!trimmed) return "";
  if (/[^0-9-\s]/.test(trimmed)) return raw;

  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";

  if (digits.indexOf("02") === 0) {
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `02-${digits.slice(2)}`;
    if (digits.length <= 9) {
      return `02-${digits.slice(2, 5)}-${digits.slice(5)}`;
    }
    return `02-${digits.slice(2, 6)}-${digits.slice(6, 10)}`;
  }

  if (digits.indexOf("0") === 0) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 7) {
      return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    }
    if (digits.length <= 10) {
      return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    }
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`;
  }

  if (digits.length === 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  }
  return raw;
}

/** 저장된 orgTree가 없으면 가-4(2.2) 조직도 및 기존 11.1 사내 연락처를 조합해 기본 트리를 생성 */
export function resolveEmergencyOrgTree(
  rawEmergencyDoc: BaseEmergencyDoc111 | undefined,
  rawOrgChartDoc: BaseOrgChartDoc22 | undefined,
  partner: string,
  ceoName: string
): EmergencyOrgTree111 {
  const emDoc = (rawEmergencyDoc ||
    createDefaultEmergencyDoc()) as EmergencyDocWithTree111;
  const orgDoc =
    rawOrgChartDoc || createDefaultOrgChartDoc(partner, ceoName);

  if (emDoc.orgTree) {
    const t = emDoc.orgTree;
    return {
      updatedDate: t.updatedDate || orgDoc.updatedDate || getTodayYmd(),
      ceo: {
        role: t.ceo?.role || "대표이사 (안전보건관리책임자)",
        name: t.ceo?.name || ceoName || "",
        phone: t.ceo?.phone || "",
        affiliation: t.ceo?.affiliation || partner || "",
      },
      advisor: {
        enabled: Boolean(t.advisor?.enabled),
        role: t.advisor?.role || "안전관리 위탁기관 / 담당자",
        name: t.advisor?.name || "",
        phone: t.advisor?.phone || "",
        affiliation: t.advisor?.affiliation || "",
      },
      supervisors: Array.isArray(t.supervisors)
        ? t.supervisors.map((s) => ({
            id: s.id || createEvalRowId("emsup"),
            affiliation: s.affiliation || "",
            role: s.role || "관리감독자",
            name: s.name || "",
            phone: s.phone || "",
            workers: Array.isArray(s.workers) ? s.workers : [],
          }))
        : [],
    };
  }

  const legacyContacts = Array.isArray(emDoc.companyContacts)
    ? emDoc.companyContacts
    : [];
  const phoneByName: Record<string, string> = {};
  let legacyCeoPhone = "";

  for (let i = 0; i < legacyContacts.length; i++) {
    const c = legacyContacts[i];
    const nm = (c.name || "").trim();
    const ph = (c.phone || "").trim();
    if (nm && ph) phoneByName[nm] = ph;
    if (
      !legacyCeoPhone &&
      ph &&
      ((c.role || "").indexOf("대표") !== -1 ||
        (c.role || "").indexOf("책임자") !== -1)
    ) {
      legacyCeoPhone = ph;
    }
  }

  const resolvedCeoName = (orgDoc.ceo?.name || ceoName || "").trim();
  const orgSupervisors = Array.isArray(orgDoc.supervisors)
    ? orgDoc.supervisors
    : [];

  let supervisors: EmergencySupervisorNode111[] = [];
  if (orgSupervisors.length > 0) {
    supervisors = orgSupervisors.map((sup) => {
      const nm = (sup.name || "").trim();
      return {
        id: sup.id || createEvalRowId("emsup"),
        affiliation: sup.affiliation || "",
        role: sup.role || "관리감독자",
        name: nm,
        phone: (nm && phoneByName[nm]) || "",
        workers: [],
      };
    });
  } else {
    const nonCeoLegacy = legacyContacts.filter(
      (c) =>
        ((c.name || "").trim() || (c.phone || "").trim()) &&
        (c.role || "").indexOf("대표") === -1
    );
    if (nonCeoLegacy.length > 0) {
      supervisors = nonCeoLegacy.map((c) => ({
        id: c.id || createEvalRowId("emsup"),
        affiliation: c.note || "",
        role: c.role || "관리감독자",
        name: c.name || "",
        phone: c.phone || "",
        workers: [],
      }));
    } else {
      supervisors = [
        {
          id: createEvalRowId("emsup"),
          affiliation: "",
          role: "관리감독자",
          name: "",
          phone: "",
          workers: [],
        },
      ];
    }
  }

  return {
    updatedDate: orgDoc.updatedDate || getTodayYmd(),
    ceo: {
      role: orgDoc.ceo?.role || "대표이사 (안전보건관리책임자)",
      name: resolvedCeoName,
      phone:
        (resolvedCeoName && phoneByName[resolvedCeoName]) ||
        legacyCeoPhone ||
        "",
      affiliation: orgDoc.ceo?.affiliation || partner || "",
    },
    advisor: {
      enabled: Boolean(orgDoc.safetyAdvisor?.enabled),
      role: orgDoc.safetyAdvisor?.role || "안전관리 위탁기관 / 담당자",
      name: orgDoc.safetyAdvisor?.name || "",
      phone: "",
      affiliation: orgDoc.safetyAdvisor?.affiliation || "",
    },
    supervisors,
  };
}

function buildSyncedCompanyContacts(
  tree: EmergencyOrgTree111
): BaseEmergencyDoc111["companyContacts"] {
  const list: BaseEmergencyDoc111["companyContacts"] = [];
  if (tree.ceo.name.trim() || tree.ceo.phone.trim()) {
    list.push({
      id: "em_ceo",
      role: tree.ceo.role || "대표이사",
      name: tree.ceo.name.trim(),
      phone: tree.ceo.phone.trim(),
      note: tree.ceo.affiliation.trim(),
    });
  }
  for (let i = 0; i < tree.supervisors.length; i++) {
    const s = tree.supervisors[i];
    if (!s.name.trim() && !s.phone.trim()) continue;
    list.push({
      id: `em_sup_${s.id}`,
      role: s.role || "관리감독자",
      name: s.name.trim(),
      phone: s.phone.trim(),
      note: s.affiliation.trim(),
    });
  }
  return list;
}

const SMALL_INPUT_STYLE: React.CSSProperties = {
  width: "100%",
  padding: "5px 7px",
  fontSize: 12,
  border: "1px solid #cbd5e1",
  borderRadius: 6,
  boxSizing: "border-box",
  background: "#ffffff",
};

export default function EmergencyOrgForm111({
  partner,
  ceoName,
  disabled,
  docPayloads,
  onChangePayload,
  onChangeStatus,
}: EmergencyOrgForm111Props) {
  const baseDoc = (docPayloads["11.1"] ||
    createDefaultEmergencyDoc()) as EmergencyDocWithTree111;
  const orgChartDoc = docPayloads["2.2"];
  const tree = resolveEmergencyOrgTree(
    baseDoc,
    orgChartDoc,
    partner,
    ceoName
  );
  const agencyContacts = Array.isArray(baseDoc.agencyContacts)
    ? baseDoc.agencyContacts
    : [];

  const workerNameRefs = useRef<Record<string, HTMLInputElement | null>>({});

  function commitDoc(
    nextTree: EmergencyOrgTree111,
    nextAgencies = agencyContacts
  ) {
    const nextDoc: EmergencyDocWithTree111 = {
      ...baseDoc,
      companyContacts: buildSyncedCompanyContacts(nextTree),
      agencyContacts: nextAgencies,
      orgTree: nextTree,
    };
    onChangePayload("11.1", nextDoc as BaseEmergencyDoc111);
  }

  function handleSyncFromOrgChart() {
    if (disabled) return;
    const srcOrg =
      orgChartDoc || createDefaultOrgChartDoc(partner, ceoName);
    const srcSups = Array.isArray(srcOrg.supervisors)
      ? srcOrg.supervisors
      : [];

    if (srcSups.length === 0 && !(srcOrg.ceo?.name || "").trim()) {
      alert("가-4. 안전보건관리 조직도에 입력된 구성원이 없습니다.");
      return;
    }

    const existingById: Record<string, EmergencySupervisorNode111> = {};
    const existingByKey: Record<string, EmergencySupervisorNode111> = {};
    for (let i = 0; i < tree.supervisors.length; i++) {
      const s = tree.supervisors[i];
      existingById[s.id] = s;
      const k = `${s.name.trim()}__${s.affiliation.trim()}`;
      if (s.name.trim()) existingByKey[k] = s;
    }

    const nextSups: EmergencySupervisorNode111[] =
      srcSups.length > 0
        ? srcSups.map((sup) => {
            const k = `${(sup.name || "").trim()}__${(
              sup.affiliation || ""
            ).trim()}`;
            const matched = existingById[sup.id] || existingByKey[k];
            return {
              id: matched?.id || sup.id || createEvalRowId("emsup"),
              affiliation: sup.affiliation || matched?.affiliation || "",
              role: sup.role || matched?.role || "관리감독자",
              name: sup.name || matched?.name || "",
              phone: matched?.phone || "",
              workers: matched?.workers || [],
            };
          })
        : tree.supervisors;

    commitDoc({
      ...tree,
      updatedDate: srcOrg.updatedDate || tree.updatedDate,
      ceo: {
        ...tree.ceo,
        role: srcOrg.ceo?.role || tree.ceo.role,
        name: srcOrg.ceo?.name || tree.ceo.name || ceoName,
        affiliation: srcOrg.ceo?.affiliation || tree.ceo.affiliation || partner,
      },
      advisor: {
        ...tree.advisor,
        enabled: Boolean(srcOrg.safetyAdvisor?.enabled),
        role: srcOrg.safetyAdvisor?.role || tree.advisor.role,
        name: srcOrg.safetyAdvisor?.name || tree.advisor.name,
        affiliation:
          srcOrg.safetyAdvisor?.affiliation || tree.advisor.affiliation,
      },
      supervisors: nextSups,
    });
  }

  function addSupervisorColumn() {
    if (disabled) return;
    const nextSup: EmergencySupervisorNode111 = {
      id: createEvalRowId("emsup"),
      affiliation: "",
      role: "관리감독자",
      name: "",
      phone: "",
      workers: [{ id: createEvalRowId("emwk"), name: "", phone: "" }],
    };
    commitDoc({
      ...tree,
      supervisors: [...tree.supervisors, nextSup],
    });
  }

  function updateSupervisor(
    supId: string,
    patch: Partial<EmergencySupervisorNode111>
  ) {
    commitDoc({
      ...tree,
      supervisors: tree.supervisors.map((s) =>
        s.id === supId ? { ...s, ...patch } : s
      ),
    });
  }

  function moveSupervisor(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= tree.supervisors.length) return;
    const copy = [...tree.supervisors];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    commitDoc({ ...tree, supervisors: copy });
  }

  function removeSupervisor(supId: string) {
    const found = tree.supervisors.find((s) => s.id === supId);
    if (
      found &&
      found.workers.some((w) => w.name.trim() || w.phone.trim()) &&
      !window.confirm(
        `[${found.name || "이 관리감독자"}] 열에 입력된 소속 작업자 연락처도 함께 삭제됩니다. 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    commitDoc({
      ...tree,
      supervisors: tree.supervisors.filter((s) => s.id !== supId),
    });
  }

  function addWorkersToSupervisor(supId: string, count = 1, focusFirst = false) {
    if (disabled) return;
    const created: EmergencyWorkerNode111[] = Array.from(
      { length: count },
      () => ({
        id: createEvalRowId("emwk"),
        name: "",
        phone: "",
      })
    );
    commitDoc({
      ...tree,
      supervisors: tree.supervisors.map((s) =>
        s.id === supId ? { ...s, workers: [...s.workers, ...created] } : s
      ),
    });
    if (focusFirst && created[0]) {
      const targetId = created[0].id;
      window.setTimeout(() => {
        workerNameRefs.current[targetId]?.focus();
      }, 40);
    }
  }

  function updateWorker(
    supId: string,
    workerId: string,
    patch: Partial<EmergencyWorkerNode111>
  ) {
    commitDoc({
      ...tree,
      supervisors: tree.supervisors.map((s) =>
        s.id === supId
          ? {
              ...s,
              workers: s.workers.map((w) =>
                w.id === workerId ? { ...w, ...patch } : w
              ),
            }
          : s
      ),
    });
  }

  function removeWorker(supId: string, workerId: string) {
    commitDoc({
      ...tree,
      supervisors: tree.supervisors.map((s) =>
        s.id === supId
          ? { ...s, workers: s.workers.filter((w) => w.id !== workerId) }
          : s
      ),
    });
  }

  function addAgencyRow(orgPreset = "", phonePreset = "", notePreset = "") {
    if (disabled) return;
    const nextRow = {
      id: createEvalRowId("ag"),
      orgName: orgPreset,
      phone: phonePreset,
      note: notePreset,
    };
    commitDoc(tree, [...agencyContacts, nextRow]);
  }

  function updateAgencyRow(
    id: string,
    patch: Partial<BaseEmergencyDoc111["agencyContacts"][number]>
  ) {
    commitDoc(
      tree,
      agencyContacts.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  }

  function removeAgencyRow(id: string) {
    commitDoc(
      tree,
      agencyContacts.filter((r) => r.id !== id)
    );
  }

  return (
    <div>
      {/* 헤더 바 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 8,
          paddingBottom: 10,
          marginBottom: 12,
          borderBottom: "1px solid #cbd5e1",
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: 14.5, color: "#0f172a" }}>
            다-1. 비상연락망 (조직도형 라인·작업자 연락체계)
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            대표·관리감독자 아래에 소속 작업자 이름과 전화번호를 추가하면 A4에
            1줄 조직도 형태로 자동 축소·배치됩니다.
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {!disabled && (
            <button
              type="button"
              className="btn secondary"
              onClick={handleSyncFromOrgChart}
              style={{
                padding: "5px 10px",
                fontSize: 12,
                fontWeight: 800,
                color: "#5b21b6",
                borderColor: "#ddd6fe",
                background: "#f5f3ff",
              }}
            >
              🔄 가-4 조직도 구성원 불러오기
            </button>
          )}
          <button
            type="button"
            className="btn"
            disabled={disabled}
            onClick={() => onChangeStatus("11.1", "보유")}
            style={{
              padding: "5px 11px",
              fontSize: 12,
              fontWeight: 800,
              background: "#15803d",
              borderColor: "#15803d",
            }}
          >
            ✓ 작성 완료(보유) 처리
          </button>
        </div>
      </div>

      {/* 1. 대표자 및 우측 참모(위탁기관/안전담당) */}
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #cbd5e1",
          borderRadius: 10,
          padding: 12,
          marginBottom: 12,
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
          <b style={{ fontSize: 13, color: "#1e3a8a" }}>
            1) 상단 대표자 (비상총괄책임자) 및 안전담당 연락처
          </b>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 11.5, color: "#475569", fontWeight: 700 }}>
              기준일:
            </span>
            <input
              type="date"
              disabled={disabled}
              value={tree.updatedDate}
              onChange={(e) =>
                commitDoc({ ...tree, updatedDate: e.target.value })
              }
              style={{ ...SMALL_INPUT_STYLE, width: 138 }}
            />
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 11.5, color: "#475569", marginBottom: 3 }}>
              직책 표기
            </div>
            <input
              style={SMALL_INPUT_STYLE}
              disabled={disabled}
              value={tree.ceo.role}
              onChange={(e) =>
                commitDoc({
                  ...tree,
                  ceo: { ...tree.ceo, role: e.target.value },
                })
              }
              placeholder="대표이사 (안전보건관리책임자)"
            />
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: "#475569", marginBottom: 3 }}>
              대표자 성명
            </div>
            <input
              style={{ ...SMALL_INPUT_STYLE, fontWeight: 800 }}
              disabled={disabled}
              value={tree.ceo.name}
              onChange={(e) =>
                commitDoc({
                  ...tree,
                  ceo: { ...tree.ceo, name: e.target.value },
                })
              }
              placeholder="성명"
            />
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: "#475569", marginBottom: 3 }}>
              대표 연락처
            </div>
            <input
              style={{ ...SMALL_INPUT_STYLE, fontWeight: 700 }}
              disabled={disabled}
              value={tree.ceo.phone}
              onChange={(e) =>
                commitDoc({
                  ...tree,
                  ceo: {
                    ...tree.ceo,
                    phone: formatPhoneAuto(e.target.value),
                  },
                })
              }
              placeholder="010-0000-0000"
            />
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: "#475569", marginBottom: 3 }}>
              소속 표기
            </div>
            <input
              style={SMALL_INPUT_STYLE}
              disabled={disabled}
              value={tree.ceo.affiliation}
              onChange={(e) =>
                commitDoc({
                  ...tree,
                  ceo: { ...tree.ceo, affiliation: e.target.value },
                })
              }
              placeholder={partner || "업체명"}
            />
          </div>
        </div>

        <div style={{ marginTop: 10 }}>
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              fontWeight: 700,
              color: "#334155",
              cursor: disabled ? "default" : "pointer",
            }}
          >
            <input
              type="checkbox"
              disabled={disabled}
              checked={tree.advisor.enabled}
              onChange={(e) =>
                commitDoc({
                  ...tree,
                  advisor: { ...tree.advisor, enabled: e.target.checked },
                })
              }
            />
            대표 우측에 안전관리 위탁기관 / 안전담당자 박스 함께 표시
          </label>

          {tree.advisor.enabled && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                gap: 8,
                marginTop: 8,
                padding: 8,
                borderRadius: 8,
                background: "#f8fafc",
                border: "1px dashed #cbd5e1",
              }}
            >
              <input
                style={SMALL_INPUT_STYLE}
                disabled={disabled}
                value={tree.advisor.role}
                onChange={(e) =>
                  commitDoc({
                    ...tree,
                    advisor: { ...tree.advisor, role: e.target.value },
                  })
                }
                placeholder="안전관리 위탁기관 / 담당자"
              />
              <input
                style={SMALL_INPUT_STYLE}
                disabled={disabled}
                value={tree.advisor.name}
                onChange={(e) =>
                  commitDoc({
                    ...tree,
                    advisor: { ...tree.advisor, name: e.target.value },
                  })
                }
                placeholder="담당자 성명"
              />
              <input
                style={SMALL_INPUT_STYLE}
                disabled={disabled}
                value={tree.advisor.phone}
                onChange={(e) =>
                  commitDoc({
                    ...tree,
                    advisor: {
                      ...tree.advisor,
                      phone: formatPhoneAuto(e.target.value),
                    },
                  })
                }
                placeholder="연락처 (선택)"
              />
              <input
                style={SMALL_INPUT_STYLE}
                disabled={disabled}
                value={tree.advisor.affiliation}
                onChange={(e) =>
                  commitDoc({
                    ...tree,
                    advisor: { ...tree.advisor, affiliation: e.target.value },
                  })
                }
                placeholder="기관명 / 부서"
              />
            </div>
          )}
        </div>
      </div>

      {/* 2. 관리감독자 및 소속 작업자 열 편집 */}
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #cbd5e1",
          borderRadius: 10,
          padding: 12,
          marginBottom: 12,
        }}
      >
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
          <div>
            <b style={{ fontSize: 13, color: "#5b21b6" }}>
              2) 라인·조별 관리감독자 및 소속 작업자 연락망 (
              {tree.supervisors.length}개 열 · 인쇄 시 1줄 자동 맞춤)
            </b>
            <div className="muted" style={{ fontSize: 11.5, marginTop: 1 }}>
              작업자 전화번호 칸에서 <b>Enter</b> 키를 누르면 바로 다음 작업자
              입력칸이 추가됩니다.
            </div>
          </div>
          {!disabled && (
            <button
              type="button"
              className="btn secondary"
              onClick={addSupervisorColumn}
              style={{
                padding: "5px 11px",
                fontSize: 12,
                fontWeight: 800,
                color: "#5b21b6",
                borderColor: "#c4b5fd",
                background: "#f5f3ff",
              }}
            >
              + 관리감독자(라인) 열 추가
            </button>
          )}
        </div>

        {tree.supervisors.length === 0 ? (
          <div
            style={{
              padding: 18,
              border: "1px dashed #cbd5e1",
              borderRadius: 8,
              textAlign: "center",
              color: "#64748b",
              fontSize: 12.5,
            }}
          >
            등록된 관리감독자 열이 없습니다. 상단{" "}
            <b>[🔄 가-4 조직도 구성원 불러오기]</b> 또는{" "}
            <b>[+ 관리감독자(라인) 열 추가]</b>를 눌러 주세요.
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(235px, 1fr))",
              gap: 10,
            }}
          >
            {tree.supervisors.map((sup, sIdx) => (
              <div
                key={sup.id}
                style={{
                  border: "1.5px solid #c4b5fd",
                  borderRadius: 10,
                  background: "#faf8ff",
                  padding: 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                {/* 열 상단 컨트롤 */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <b style={{ fontSize: 12, color: "#5b21b6" }}>
                    #{sIdx + 1} 관리감독자 열
                  </b>
                  {!disabled && (
                    <div style={{ display: "flex", gap: 3 }}>
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={sIdx === 0}
                        onClick={() => moveSupervisor(sIdx, -1)}
                        style={{ padding: "2px 6px", fontSize: 10.5 }}
                        title="왼쪽으로 이동"
                      >
                        ◀
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={sIdx === tree.supervisors.length - 1}
                        onClick={() => moveSupervisor(sIdx, 1)}
                        style={{ padding: "2px 6px", fontSize: 10.5 }}
                        title="오른쪽으로 이동"
                      >
                        ▶
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => removeSupervisor(sup.id)}
                        style={{
                          padding: "2px 6px",
                          fontSize: 10.5,
                          color: "#dc2626",
                        }}
                      >
                        삭제
                      </button>
                    </div>
                  )}
                </div>

                {/* 관리감독자 정보 */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 5,
                  }}
                >
                  <input
                    style={SMALL_INPUT_STYLE}
                    disabled={disabled}
                    value={sup.role}
                    onChange={(e) =>
                      updateSupervisor(sup.id, { role: e.target.value })
                    }
                    placeholder="직책 (관리감독자/반장)"
                  />
                  <input
                    style={SMALL_INPUT_STYLE}
                    disabled={disabled}
                    value={sup.affiliation}
                    onChange={(e) =>
                      updateSupervisor(sup.id, { affiliation: e.target.value })
                    }
                    placeholder="소속/라인 (예: P5)"
                  />
                  <input
                    style={{ ...SMALL_INPUT_STYLE, fontWeight: 800 }}
                    disabled={disabled}
                    value={sup.name}
                    onChange={(e) =>
                      updateSupervisor(sup.id, { name: e.target.value })
                    }
                    placeholder="감독자 성명"
                  />
                  <input
                    style={{ ...SMALL_INPUT_STYLE, fontWeight: 700 }}
                    disabled={disabled}
                    value={sup.phone}
                    onChange={(e) =>
                      updateSupervisor(sup.id, {
                        phone: formatPhoneAuto(e.target.value),
                      })
                    }
                    placeholder="010-0000-0000"
                  />
                </div>

                {/* 소속 작업자 목록 */}
                <div
                  style={{
                    borderTop: "1px dashed #c4b5fd",
                    paddingTop: 7,
                    display: "flex",
                    flexDirection: "column",
                    gap: 5,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 800,
                        color: "#334155",
                      }}
                    >
                      소속 작업자 ({sup.workers.length}명)
                    </span>
                    {!disabled && (
                      <div style={{ display: "flex", gap: 4 }}>
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() =>
                            addWorkersToSupervisor(sup.id, 1, true)
                          }
                          style={{
                            padding: "2px 7px",
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          + 작업자
                        </button>
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() =>
                            addWorkersToSupervisor(sup.id, 3, true)
                          }
                          style={{
                            padding: "2px 6px",
                            fontSize: 11,
                            color: "#475569",
                          }}
                        >
                          +3칸
                        </button>
                      </div>
                    )}
                  </div>

                  {sup.workers.length === 0 ? (
                    <div
                      style={{
                        padding: "8px 6px",
                        borderRadius: 6,
                        border: "1px dashed #cbd5e1",
                        background: "#ffffff",
                        textAlign: "center",
                        fontSize: 11.5,
                        color: "#64748b",
                      }}
                    >
                      [+ 작업자]를 눌러 이름·번호를 추가하세요.
                    </div>
                  ) : (
                    sup.workers.map((wk, wIdx) => (
                      <div
                        key={wk.id}
                        style={{
                          display: "grid",
                          gridTemplateColumns: disabled
                            ? "74px 1fr"
                            : "74px 1fr 24px",
                          gap: 4,
                          alignItems: "center",
                        }}
                      >
                        <input
                          ref={(el) => {
                            workerNameRefs.current[wk.id] = el;
                          }}
                          style={{
                            ...SMALL_INPUT_STYLE,
                            padding: "4px 6px",
                            fontWeight: 700,
                          }}
                          disabled={disabled}
                          value={wk.name}
                          onChange={(e) =>
                            updateWorker(sup.id, wk.id, {
                              name: e.target.value,
                            })
                          }
                          placeholder={`성명 ${wIdx + 1}`}
                        />
                        <input
                          style={{
                            ...SMALL_INPUT_STYLE,
                            padding: "4px 6px",
                          }}
                          disabled={disabled}
                          value={wk.phone}
                          onChange={(e) =>
                            updateWorker(sup.id, wk.id, {
                              phone: formatPhoneAuto(e.target.value),
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addWorkersToSupervisor(sup.id, 1, true);
                            }
                          }}
                          placeholder="010-0000-0000"
                        />
                        {!disabled && (
                          <button
                            type="button"
                            onClick={() => removeWorker(sup.id, wk.id)}
                            title="작업자 삭제"
                            style={{
                              border: "1px solid #fecaca",
                              background: "#fef2f2",
                              color: "#dc2626",
                              borderRadius: 5,
                              height: 26,
                              fontSize: 11,
                              fontWeight: 800,
                              cursor: "pointer",
                              padding: 0,
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. 유관기관 및 원청 비상연락망 */}
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #cbd5e1",
          borderRadius: 10,
          padding: 12,
        }}
      >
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
          <b style={{ fontSize: 13, color: "#0f172a" }}>
            3) 유관기관 및 원청 · 타 협력사 비상연락망
          </b>
          {!disabled && (
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn secondary"
                onClick={() =>
                  addAgencyRow(
                    "동아스틸 안전환경팀",
                    "061-797-8031",
                    "원청 안전보건 총괄"
                  )
                }
                style={{ padding: "3px 8px", fontSize: 11.5, fontWeight: 700 }}
              >
                + 원청 안전환경팀
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() =>
                  addAgencyRow("119 안전신고센터", "119", "화재·구조·구급")
                }
                style={{ padding: "3px 8px", fontSize: 11.5, fontWeight: 700 }}
              >
                + 119 소방서
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => addAgencyRow("", "", "")}
                style={{ padding: "3px 8px", fontSize: 11.5, fontWeight: 700 }}
              >
                + 연락처 행 추가
              </button>
            </div>
          )}
        </div>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              minWidth: 540,
            }}
          >
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                <th
                  style={{
                    border: "1px solid #cbd5e1",
                    padding: "5px 6px",
                    fontSize: 12,
                    width: "32%",
                  }}
                >
                  기관 / 업체명
                </th>
                <th
                  style={{
                    border: "1px solid #cbd5e1",
                    padding: "5px 6px",
                    fontSize: 12,
                    width: "26%",
                  }}
                >
                  전화번호
                </th>
                <th
                  style={{
                    border: "1px solid #cbd5e1",
                    padding: "5px 6px",
                    fontSize: 12,
                  }}
                >
                  비고 (담당자 등)
                </th>
                {!disabled && (
                  <th
                    style={{
                      border: "1px solid #cbd5e1",
                      padding: "5px 6px",
                      fontSize: 12,
                      width: 52,
                    }}
                  >
                    삭제
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {agencyContacts.length === 0 ? (
                <tr>
                  <td
                    colSpan={disabled ? 3 : 4}
                    style={{
                      border: "1px solid #cbd5e1",
                      padding: 12,
                      textAlign: "center",
                      fontSize: 12,
                      color: "#64748b",
                    }}
                  >
                    등록된 유관기관 연락처가 없습니다.
                  </td>
                </tr>
              ) : (
                agencyContacts.map((row) => (
                  <tr key={row.id}>
                    <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                      <input
                        style={SMALL_INPUT_STYLE}
                        disabled={disabled}
                        value={row.orgName}
                        onChange={(e) =>
                          updateAgencyRow(row.id, { orgName: e.target.value })
                        }
                        placeholder="동아스틸 안전환경팀 / 소방서 등"
                      />
                    </td>
                    <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                      <input
                        style={SMALL_INPUT_STYLE}
                        disabled={disabled}
                        value={row.phone}
                        onChange={(e) =>
                          updateAgencyRow(row.id, {
                            phone: formatPhoneAuto(e.target.value),
                          })
                        }
                        placeholder="전화번호"
                      />
                    </td>
                    <td style={{ border: "1px solid #cbd5e1", padding: 4 }}>
                      <input
                        style={SMALL_INPUT_STYLE}
                        disabled={disabled}
                        value={row.note}
                        onChange={(e) =>
                          updateAgencyRow(row.id, { note: e.target.value })
                        }
                        placeholder="비고"
                      />
                    </td>
                    {!disabled && (
                      <td
                        style={{
                          border: "1px solid #cbd5e1",
                          padding: 4,
                          textAlign: "center",
                        }}
                      >
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() => removeAgencyRow(row.id)}
                          style={{
                            padding: "2px 6px",
                            fontSize: 11,
                            color: "#dc2626",
                          }}
                        >
                          삭제
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}