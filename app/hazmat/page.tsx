"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

type HazmatProduct = {
  id: string;
  product_name: string;
  hazard_class: string;
  container_unit: string;
  liters_per_unit: number;
  note: string;
  sort_order: number;
};

type HazmatStock = {
  id: string;
  plant_name: string;
  product_id: string;
  unit_count: number;
  total_liters: number;
  updated_by: string;
  updated_at: string;
};

type HazmatLog = {
  id: string;
  work_date: string;
  plant_name: string;
  product_id: string | null;
  product_name: string;
  hazard_class: string;
  container_unit: string;
  liters_per_unit: number;
  change_type: string;
  delta_units: number;
  delta_liters: number;
  after_units: number;
  after_liters: number;
  memo: string;
  actor_name: string;
  created_at: string;
};

const PLANTS = ["1공장 옥외저장소", "2공장 옥외저장소"] as const;
const HAZARD_CLASSES = ["제2석유류", "제3석유류", "제4석유류", "기타(비위험물)"] as const;
const CONTAINER_UNITS = ["드럼", "통", "캔"] as const;

const OUTBOUND_DESTINATIONS: Record<string, readonly string[]> = {
  "1공장 옥외저장소": [
    "2공장 옥외저장소",
    "P-5(조관5작업장)",
    "SL2(슬리터2작업장)",
    "SCP1(도장1작업장)",
    "기타",
  ],
  "2공장 옥외저장소": [
    "1공장 옥외저장소",
    "P-1(조관1작업장)",
    "P-7(조관7작업장)",
    "P-8(조관8작업장)",
    "P-9(조관9작업장)",
    "P-10(조관10작업장)",
    "C-1(C형강1작업장)",
    "SL5(슬리터5작업장)",
    "SCP2(도장2작업장)",
    "기타",
  ],
};

const DEST_PREFIX = "[출고장소:";
const HAZMAT_MGR_PREFIX = "[위험물담당:";

function formatTxMemo(params: {
  destination?: string;
  hazmatManager?: string;
  memo?: string;
}): string {
  const parts: string[] = [];
  const cleanDest = (params.destination || "").trim();
  const cleanHaz = (params.hazmatManager || "").trim();
  const cleanMemo = (params.memo || "").trim();
  if (cleanDest) parts.push(`${DEST_PREFIX} ${cleanDest}]`);
  if (cleanHaz) parts.push(`${HAZMAT_MGR_PREFIX} ${cleanHaz}]`);
  if (cleanMemo) parts.push(cleanMemo);
  return parts.join(" ");
}

function parseTxMemo(rawMemo: string | null | undefined): {
  destination: string;
  hazmatManager: string;
  cleanMemo: string;
} {
  let text = (rawMemo || "").trim();
  let destination = "";
  let hazmatManager = "";

  if (text.startsWith(DEST_PREFIX)) {
    const closeIdx = text.indexOf("]");
    if (closeIdx !== -1) {
      destination = text.slice(DEST_PREFIX.length, closeIdx).trim();
      text = text.slice(closeIdx + 1).trim();
    }
  }

  if (text.startsWith(HAZMAT_MGR_PREFIX)) {
    const closeIdx = text.indexOf("]");
    if (closeIdx !== -1) {
      hazmatManager = text.slice(HAZMAT_MGR_PREFIX.length, closeIdx).trim();
      text = text.slice(closeIdx + 1).trim();
    }
  }

  return { destination, hazmatManager, cleanMemo: text };
}

function getPlantOrder(plantName: string): number {
  if (plantName === "1공장 옥외저장소") return 1;
  if (plantName === "2공장 옥외저장소") return 2;
  return 99;
}

function getTodayYmd() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function roundNum(n: number) {
  return Math.round(n * 1000) / 1000;
}

function updateAuditMemoText(
  rawMemo: string | null | undefined,
  bookUnits: number,
  actualUnits: number,
  unit: string
): string {
  const text = (rawMemo || "").trim();
  const baseNote = `장부 ${bookUnits}${unit} → 실사 ${actualUnits}${unit}`;
  if (!text) return baseNote;
  const match = text.match(/^장부\s+[-0-9.]+\S*\s*→\s*실사\s+[-0-9.]+\S*(.*)$/);
  if (match) {
    return `${baseNote}${match[1]}`;
  }
  return `${baseNote} (${text})`;
}

function isAuditEffectiveAt(
  workDate: string | null | undefined,
  refDate: Date
): boolean {
  if (!workDate) return true;
  const effectiveAt = new Date(`${workDate}T17:00:00`);
  if (Number.isNaN(effectiveAt.getTime())) return true;
  return refDate.getTime() >= effectiveAt.getTime();
}

function simulateLedgerAndStocks(
  candidateLogs: HazmatLog[],
  productList: HazmatProduct[],
  asOfTime: Date = new Date()
) {
  const resolveProduct = (lg: HazmatLog) =>
    productList.find((p) => p.id === lg.product_id) ||
    productList.find((p) => p.product_name === lg.product_name) ||
    null;

  const sorted = candidateLogs.slice().sort((a, b) => {
    const dCmp = (a.work_date || "").localeCompare(b.work_date || "");
    if (dCmp !== 0) return dCmp;
    // 같은 날짜 내에서는 입·출고(17:00 이전)를 먼저 계산하고 현장실사(17:00 마감)를 마지막에 반영
    const isAuditA = a.change_type !== "입고" && a.change_type !== "출고" ? 1 : 0;
    const isAuditB = b.change_type !== "입고" && b.change_type !== "출고" ? 1 : 0;
    if (isAuditA !== isAuditB) return isAuditA - isAuditB;
    const cCmp = (a.created_at || "").localeCompare(b.created_at || "");
    if (cCmp !== 0) return cCmp;
    return (a.id || "").localeCompare(b.id || "");
  });

  const runningByKey = new Map<string, number>();
  const effectiveRunningByKey = new Map<string, number>();
  const beforeUnitsByLogId = new Map<string, number>();
  const recalculatedById = new Map<string, HazmatLog>();
  const changedExistingLogs: HazmatLog[] = [];

  for (const lg of sorted) {
    const prod = resolveProduct(lg);
    const unitL = prod
      ? Number(prod.liters_per_unit) || 0
      : Number(lg.liters_per_unit) || 0;
    const unitName = prod ? prod.container_unit : lg.container_unit;
    const key = `${lg.plant_name}::${prod ? prod.id : lg.product_name}`;
    const prevUnits = runningByKey.get(key) ?? 0;
    const effectivePrevUnits = effectiveRunningByKey.get(key) ?? 0;

    beforeUnitsByLogId.set(lg.id, prevUnits);

    if (lg.change_type === "입고" || lg.change_type === "출고") {
      const deltaU = roundNum(Number(lg.delta_units) || 0);
      const deltaL = roundNum(deltaU * unitL);
      const afterU = roundNum(Math.max(0, prevUnits + deltaU));
      const afterL = roundNum(afterU * unitL);
      const effectiveAfterU = roundNum(Math.max(0, effectivePrevUnits + deltaU));

      runningByKey.set(key, afterU);
      effectiveRunningByKey.set(key, effectiveAfterU);

      const nextLog: HazmatLog = {
        ...lg,
        delta_units: deltaU,
        delta_liters: deltaL,
        after_units: afterU,
        after_liters: afterL,
      };
      recalculatedById.set(lg.id, nextLog);

      if (
        !lg.id.startsWith("__new_") &&
        (roundNum(Number(lg.delta_liters) || 0) !== deltaL ||
          roundNum(Number(lg.after_units) || 0) !== afterU ||
          roundNum(Number(lg.after_liters) || 0) !== afterL)
      ) {
        changedExistingLogs.push(nextLog);
      }
    } else {
      const actualU = roundNum(Math.max(0, Number(lg.after_units) || 0));
      const actualL = roundNum(actualU * unitL);
      const diffU = roundNum(actualU - prevUnits);
      const diffL = roundNum(diffU * unitL);
      const nextMemo = updateAuditMemoText(lg.memo, prevUnits, actualU, unitName);

      runningByKey.set(key, actualU);
      // 해당 일자 17:00 이후가 되었을 때만 현재 보유 재고 기준점으로 반영
      if (isAuditEffectiveAt(lg.work_date, asOfTime)) {
        effectiveRunningByKey.set(key, actualU);
      }

      const nextLog: HazmatLog = {
        ...lg,
        delta_units: diffU,
        delta_liters: diffL,
        after_units: actualU,
        after_liters: actualL,
        memo: nextMemo,
      };
      recalculatedById.set(lg.id, nextLog);

      if (
        !lg.id.startsWith("__new_") &&
        (roundNum(Number(lg.delta_units) || 0) !== diffU ||
          roundNum(Number(lg.delta_liters) || 0) !== diffL ||
          roundNum(Number(lg.after_units) || 0) !== actualU ||
          roundNum(Number(lg.after_liters) || 0) !== actualL ||
          (lg.memo || "") !== nextMemo)
      ) {
        changedExistingLogs.push(nextLog);
      }
    }
  }

  const finalUnitsByPlant: Record<string, Record<string, number>> = {
    "1공장 옥외저장소": {},
    "2공장 옥외저장소": {},
  };

  for (const pl of PLANTS) {
    for (const p of productList) {
      finalUnitsByPlant[pl][p.id] = roundNum(
        Math.max(0, effectiveRunningByKey.get(`${pl}::${p.id}`) ?? 0)
      );
    }
  }

  return {
    beforeUnitsByLogId,
    recalculatedById,
    changedExistingLogs,
    finalUnitsByPlant,
  };
}

export default function HazmatInventoryPage() {
  const [products, setProducts] = useState<HazmatProduct[]>([]);
  const [stocks, setStocks] = useState<HazmatStock[]>([]);
  const [logs, setLogs] = useState<HazmatLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  // 권한 및 로그인 상태
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [managerLabel, setManagerLabel] = useState("");
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

// 현재 시각 상태 (17:00 도래 시 대기 중인 현장실사 자동 반영 트리거)
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // ERP 합산표 표시 옵션
  const [showZeroErpRows, setShowZeroErpRows] = useState(false);

  // 일자별 재고 현황(실사) 접기/펼치기 상태 (기본 모두 접힘)
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});

// 입출고 현황 기간(시작일~종료일) 및 제품명 검색 필터
  const [inOutStartDate, setInOutStartDate] = useState<string>("");
  const [inOutEndDate, setInOutEndDate] = useState<string>("");
  const [inOutFilterProductId, setInOutFilterProductId] = useState<string>("");

  // 일괄 삭제용 체크박스 선택 상태
  const [selectedInOutIds, setSelectedInOutIds] = useState<string[]>([]);
  const [selectedAuditIds, setSelectedAuditIds] = useState<string[]>([]);
  const [deletingBulk, setDeletingBulk] = useState(false);

  // [+ 입·출고 등록] 모달 상태
  const [showTxModal, setShowTxModal] = useState(false);
  const [txDate, setTxDate] = useState<string>(() => getTodayYmd());
  const [txPlant, setTxPlant] = useState<string>("1공장 옥외저장소");
  const [txType, setTxType] = useState<"입고" | "출고">("입고");
  const [txDestSelect, setTxDestSelect] = useState<string>("2공장 옥외저장소");
  const [txDestCustom, setTxDestCustom] = useState<string>("");
  const [txProductId, setTxProductId] = useState<string>("");
  const [txUnits, setTxUnits] = useState<string>("");
  const [txManagerSelect, setTxManagerSelect] = useState<string>("조상범");
  const [txManagerCustom, setTxManagerCustom] = useState<string>("");
  const [txMemo, setTxMemo] = useState<string>("");
  const [savingTx, setSavingTx] = useState(false);

  // [📋 현장 실사 일괄 등록] 모달 상태 (1·2공장 동시 입력 보관)
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditDate, setAuditDate] = useState<string>(() => getTodayYmd());
  const [auditActorName, setAuditActorName] = useState<string>("");
  const [auditPlant, setAuditPlant] = useState<string>("1공장 옥외저장소");
  const [auditInputs, setAuditInputs] = useState<Record<string, Record<string, string>>>({});
  const [auditMemos, setAuditMemos] = useState<Record<string, string>>({});
  const [savingAudit, setSavingAudit] = useState(false);

  // [⚙️ 제품별 용량] 마스터 관리 모달 상태
  const [showProductModal, setShowProductModal] = useState(false);
  const [newProdName, setNewProdName] = useState("");
  const [newProdClass, setNewProdClass] = useState<string>("제2석유류");
  const [newProdUnit, setNewProdUnit] = useState<string>("드럼");
  const [newProdLiters, setNewProdLiters] = useState<string>("200");
  const [newProdNote, setNewProdNote] = useState("");
  const [savingProd, setSavingProd] = useState(false);

  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [editProdName, setEditProdName] = useState("");
  const [editProdClass, setEditProdClass] = useState("제2석유류");
  const [editProdUnit, setEditProdUnit] = useState("드럼");
  const [editProdLiters, setEditProdLiters] = useState("200");
  const [editProdNote, setEditProdNote] = useState("");

  // [입출고 / 실사 이력 수정] 모달 상태
  const [editingLog, setEditingLog] = useState<HazmatLog | null>(null);
  const [editLogDate, setEditLogDate] = useState("");
  const [editLogPlant, setEditLogPlant] = useState<string>("1공장 옥외저장소");
  const [editLogType, setEditLogType] = useState<string>("입고");
  const [editLogDestSelect, setEditLogDestSelect] = useState<string>("");
  const [editLogDestCustom, setEditLogDestCustom] = useState<string>("");
  const [editLogProductId, setEditLogProductId] = useState<string>("");
  const [editLogQtyInput, setEditLogQtyInput] = useState<string>("");
  const [editLogHazmatManager, setEditLogHazmatManager] = useState<string>("");
  const [editLogMemo, setEditLogMemo] = useState<string>("");
  const [editLogActorSelect, setEditLogActorSelect] = useState<string>("조상범");
  const [editLogActorCustom, setEditLogActorCustom] = useState<string>("");
  const [editLogActorName, setEditLogActorName] = useState<string>("");
  const [savingLogEdit, setSavingLogEdit] = useState(false);

  async function verifyPermission() {
    if (!configured) {
      setCheckingAuth(false);
      return;
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      setCanManage(false);
      setManagerLabel("");
      setCheckingAuth(false);
      return;
    }

    const [hazRes, tbmRes] = await Promise.all([
      supabase
        .from("hazmat_admins")
        .select("user_id, manager_name")
        .eq("user_id", session.user.id)
        .maybeSingle(),
      supabase
        .from("tbm_admins")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle(),
    ]);

    if (hazRes.data) {
      setCanManage(true);
      setManagerLabel(hazRes.data.manager_name || "위험물 담당자");
    } else if (tbmRes.data) {
      setCanManage(true);
      setManagerLabel("통합 관리자");
    } else {
      setCanManage(false);
      setManagerLabel("");
      setLoginErr("위험물 재고 관리 권한이 등록되지 않은 계정입니다.");
    }
    setCheckingAuth(false);
  }

  async function loadAll() {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [pRes, sRes, lRes] = await Promise.all([
      supabase
        .from("hazmat_products")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase.from("hazmat_stocks").select("*"),
      supabase
        .from("hazmat_logs")
        .select("*")
        .order("work_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

    const pList = (pRes.data as HazmatProduct[]) || [];
    const sList = (sRes.data as HazmatStock[]) || [];
    const lList = (lRes.data as HazmatLog[]) || [];

    setProducts(pList);
    setStocks(sList);
    setLogs(lList);

    if (pList.length > 0 && !txProductId) {
      setTxProductId(pList[0].id);
    }

    setLoading(false);
  }

  useEffect(() => {
    verifyPermission();
  }, []);

useEffect(() => {
    if (canManage) {
      loadAll();
    }
  }, [canManage]);

  useEffect(() => {
    const updateClock = () => setNowTick(Date.now());
    const now = new Date();
    const next17 = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      17,
      0,
      1,
      0
    );
    if (now.getTime() >= next17.getTime()) {
      next17.setDate(next17.getDate() + 1);
    }
    const msUntil17 = Math.max(1000, next17.getTime() - now.getTime());
    const exactTimer = window.setTimeout(updateClock, msUntil17);
    const intervalTimer = window.setInterval(updateClock, 30000);
    return () => {
      window.clearTimeout(exactTimer);
      window.clearInterval(intervalTimer);
    };
  }, []);

  async function handleLogin() {
    setLoginErr("");
    const trimmed = loginId.trim();
    if (!trimmed || !loginPw) {
      setLoginErr("아이디(또는 이메일)와 비밀번호를 입력해 주세요.");
      return;
    }
    const resolvedEmail = trimmed.includes("@") ? trimmed : `${trimmed}@dosco.co.kr`;

    setLoggingIn(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: resolvedEmail,
      password: loginPw,
    });

    if (error || !data.user) {
      setLoggingIn(false);
      setLoginErr("로그인 실패: 아이디 또는 비밀번호를 확인해 주세요.");
      return;
    }

    const [hazRes, tbmRes] = await Promise.all([
      supabase
        .from("hazmat_admins")
        .select("user_id, manager_name")
        .eq("user_id", data.user.id)
        .maybeSingle(),
      supabase
        .from("tbm_admins")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle(),
    ]);

    setLoggingIn(false);

    if (!hazRes.data && !tbmRes.data) {
      await supabase.auth.signOut();
      setLoginErr("위험물 재고 관리 권한이 등록되지 않은 계정입니다.");
      return;
    }

    setCanManage(true);
    setManagerLabel(hazRes.data?.manager_name || "통합 관리자");
    setLoginId("");
    setLoginPw("");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setCanManage(false);
    setManagerLabel("");
    setProducts([]);
    setStocks([]);
    setLogs([]);
    setSelectedInOutIds([]);
    setSelectedAuditIds([]);
    setMsg("");
  }

  // 특정 공장 + 품목별 수량 맵을 기준으로 유별 보관량/허가량/가능량 계산
  function calcPlantRowsFromUnits(
    plantName: string,
    unitsByProdId: Record<string, number>
  ) {
    const sumLiters = (predicate: (p: HazmatProduct) => boolean) => {
      let total = 0;
      for (const p of products) {
        if (predicate(p)) {
          const u = Number(unitsByProdId[p.id]) || 0;
          total += u * (Number(p.liters_per_unit) || 0);
        }
      }
      return roundNum(total);
    };

    if (plantName === "1공장 옥외저장소") {
      const s2 = sumLiters((p) => p.hazard_class === "제2석유류");
      const s3 = sumLiters((p) => p.hazard_class === "제3석유류");
      const s4 = sumLiters((p) => p.hazard_class === "제4석유류");
      const etc = sumLiters((p) => p.hazard_class === "기타(비위험물)");

      return [
        {
          label: "제2석유류",
          stored: s2,
          limit: 4100,
          designated: 1000,
          available: roundNum(4100 - s2),
        },
        {
          label: "제3석유류",
          stored: s3,
          limit: 10400,
          designated: 2000,
          available: roundNum(10400 - s3),
        },
        {
          label: "제4석유류",
          stored: s4,
          limit: 3600,
          designated: 6000,
          available: roundNum(3600 - s4),
        },
        {
          label: "기타(비위험물)",
          stored: etc,
          limit: null,
          designated: null,
          available: null,
        },
      ];
    } else {
      const s2 = sumLiters((p) => p.hazard_class === "제2석유류");
      const s3Drum = sumLiters(
        (p) => p.hazard_class === "제3석유류" && p.container_unit !== "캔"
      );
      const s3Can = sumLiters(
        (p) => p.hazard_class === "제3석유류" && p.container_unit === "캔"
      );
      const s4 = sumLiters((p) => p.hazard_class === "제4석유류");
      const etc = sumLiters((p) => p.hazard_class === "기타(비위험물)");

      return [
        {
          label: "제2석유류",
          stored: s2,
          limit: 4100,
          designated: 1000,
          available: roundNum(4100 - s2),
        },
        {
          label: "제3석유류(드럼)",
          stored: s3Drum,
          limit: 4000,
          designated: 2000,
          available: roundNum(4000 - s3Drum),
        },
        {
          label: "제3석유류(캔)",
          stored: s3Can,
          limit: 6400,
          designated: 2000,
          available: roundNum(6400 - s3Can),
        },
        {
          label: "제4석유류",
          stored: s4,
          limit: 3600,
          designated: 6000,
          available: roundNum(3600 - s4),
        },
        {
          label: "기타(비위험물)",
          stored: etc,
          limit: null,
          designated: null,
          available: null,
        },
      ];
    }
  }

const nowDate = new Date(nowTick);
  const currentSim =
    logs.length > 0 ? simulateLedgerAndStocks(logs, products, nowDate) : null;

  function getPlantUnitsMap(plantName: string): Record<string, number> {
    if (currentSim) {
      return currentSim.finalUnitsByPlant[plantName] || {};
    }
    const map: Record<string, number> = {};
    for (const st of stocks) {
      if (st.plant_name === plantName) {
        map[st.product_id] = Number(st.unit_count) || 0;
      }
    }
    return map;
  }

  function getPlantSummaryRows(plantName: string) {
    return calcPlantRowsFromUnits(plantName, getPlantUnitsMap(plantName));
  }

  // 이미 17:00이 지나 확정된 최신 현장실사 일자
  const latestAuditDate = (() => {
    let maxDate = "";
    for (const lg of logs) {
      if (
        lg.change_type !== "입고" &&
        lg.change_type !== "출고" &&
        isAuditEffectiveAt(lg.work_date, nowDate)
      ) {
        const d = lg.work_date || "";
        if (d > maxDate) maxDate = d;
      }
    }
    return maxDate;
  })();

  // 아직 17:00이 되지 않아 반영 대기 중인 현장실사 일자 목록
  const pendingAuditDates = (() => {
    const set = new Set<string>();
    for (const lg of logs) {
      if (
        lg.change_type !== "입고" &&
        lg.change_type !== "출고" &&
        !isAuditEffectiveAt(lg.work_date, nowDate)
      ) {
        if (lg.work_date) set.add(lg.work_date);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  })();

  const latestPostAuditTxDate = (() => {
    if (!latestAuditDate) return "";
    let maxTxDate = "";
    for (const lg of logs) {
      if (lg.change_type === "입고" || lg.change_type === "출고") {
        const d = lg.work_date || "";
        if (d > latestAuditDate && d > maxTxDate) {
          maxTxDate = d;
        }
      }
    }
    return maxTxDate;
  })();

  const summaryBasisLabel = (() => {
    const pendingSuffix =
      pendingAuditDates.length > 0
        ? ` · ${pendingAuditDates[0]} 17:00 실사 반영 예정`
        : "";
    if (latestAuditDate) {
      if (latestPostAuditTxDate) {
        return `${latestAuditDate} 17:00 실사 기준 (${latestPostAuditTxDate} 입·출고 반영)${pendingSuffix}`;
      }
      return pendingAuditDates.length > 0
        ? `${latestAuditDate} 17:00 실사 기준${pendingSuffix}`
        : `${latestAuditDate} 17:00 (현장실사 확정)`;
    }
    if (pendingAuditDates.length > 0) {
      return `실사 반영 대기 (${pendingAuditDates[0]} 17:00 실사 예정)`;
    }
    return `${getTodayYmd()} (실사 미등록)`;
  })();

  // ==================== [+ 입·출고 등록] ====================
  function openTxModal() {
    setMsg("");
    setTxDate(getTodayYmd());
    setTxPlant("1공장 옥외저장소");
    setTxType("입고");
    setTxDestSelect(OUTBOUND_DESTINATIONS["1공장 옥외저장소"][0]);
    setTxDestCustom("");
    if (products.length > 0 && !products.some((p) => p.id === txProductId)) {
      setTxProductId(products[0].id);
    }
    setTxUnits("");
    setTxManagerSelect("조상범");
    setTxManagerCustom("");
    setTxMemo("");
    setShowTxModal(true);
  }

  const fixedTxHazmatManager =
    txPlant === "1공장 옥외저장소" ? "박일동" : "백승창";
  const resolvedTxManager =
    txManagerSelect === "직접입력" ? txManagerCustom.trim() : txManagerSelect;

  const resolvedTxDest =
    txType === "출고"
      ? txDestSelect === "기타"
        ? txDestCustom.trim()
        : txDestSelect
      : "";

  const isInterPlantTransfer =
    txType === "출고" &&
    (resolvedTxDest === "1공장 옥외저장소" || resolvedTxDest === "2공장 옥외저장소") &&
    resolvedTxDest !== txPlant;

const selectedTxProduct = products.find((p) => p.id === txProductId) || null;
  const prevUnitsNum = selectedTxProduct
    ? getPlantUnitsMap(txPlant)[selectedTxProduct.id] ?? 0
    : 0;
  const prevLitersNum = selectedTxProduct
    ? roundNum(prevUnitsNum * (Number(selectedTxProduct.liters_per_unit) || 0))
    : 0;
  const inputUnitsNum = Number(txUnits);
  const validUnitsNum =
    !Number.isNaN(inputUnitsNum) && inputUnitsNum >= 0 ? roundNum(inputUnitsNum) : 0;
  const unitLiters = Number(selectedTxProduct?.liters_per_unit) || 0;
  const calcDeltaLiters = roundNum(validUnitsNum * unitLiters);

  const txPreviewSim = (() => {
    if (!selectedTxProduct) {
      return {
        dateBookUnits: 0,
        finalUnits: 0,
        finalLiters: 0,
        overriddenAuditDate: null as string | null,
        primaryExceeded: null as ReturnType<typeof calcPlantRowsFromUnits>[number] | null,
        destExceeded: null as ReturnType<typeof calcPlantRowsFromUnits>[number] | null,
      };
    }

    const previewDeltaU = txType === "입고" ? validUnitsNum : -validUnitsNum;
    const previewDeltaL = txType === "입고" ? calcDeltaLiters : -calcDeltaLiters;

    const previewLogs: HazmatLog[] = [
      ...logs,
      {
        id: "__preview_primary__",
        work_date: txDate || getTodayYmd(),
        plant_name: txPlant,
        product_id: selectedTxProduct.id,
        product_name: selectedTxProduct.product_name,
        hazard_class: selectedTxProduct.hazard_class,
        container_unit: selectedTxProduct.container_unit,
        liters_per_unit: unitLiters,
        change_type: txType,
        delta_units: previewDeltaU,
        delta_liters: previewDeltaL,
        after_units: 0,
        after_liters: 0,
        memo: "",
        actor_name: "",
        created_at: "9999-12-31T23:59:59.999Z",
      },
    ];

    if (isInterPlantTransfer) {
      previewLogs.push({
        id: "__preview_transfer__",
        work_date: txDate || getTodayYmd(),
        plant_name: resolvedTxDest,
        product_id: selectedTxProduct.id,
        product_name: selectedTxProduct.product_name,
        hazard_class: selectedTxProduct.hazard_class,
        container_unit: selectedTxProduct.container_unit,
        liters_per_unit: unitLiters,
        change_type: "입고",
        delta_units: validUnitsNum,
        delta_liters: calcDeltaLiters,
        after_units: 0,
        after_liters: 0,
        memo: "",
        actor_name: "",
        created_at: "9999-12-31T23:59:59.999Z",
      });
    }

    const sim = simulateLedgerAndStocks(previewLogs, products);
    const dateBookUnits =
      logs.length === 0
        ? prevUnitsNum
        : sim.beforeUnitsByLogId.get("__preview_primary__") ?? 0;
    const finalUnits =
      logs.length === 0
        ? txType === "입고"
          ? roundNum(prevUnitsNum + validUnitsNum)
          : roundNum(Math.max(0, prevUnitsNum - validUnitsNum))
        : sim.finalUnitsByPlant[txPlant]?.[selectedTxProduct.id] ?? 0;
    const finalLiters = roundNum(finalUnits * unitLiters);

    const laterAudits = logs
      .filter(
        (lg) =>
          lg.change_type !== "입고" &&
          lg.change_type !== "출고" &&
          lg.plant_name === txPlant &&
          (lg.product_id === selectedTxProduct.id ||
            (!lg.product_id && lg.product_name === selectedTxProduct.product_name)) &&
          (lg.work_date || "") >= (txDate || getTodayYmd())
      )
      .sort((a, b) => (b.work_date || "").localeCompare(a.work_date || ""));

    const primaryExceeded =
      calcPlantRowsFromUnits(txPlant, sim.finalUnitsByPlant[txPlant] || {}).find(
        (r) => r.limit !== null && r.stored > r.limit
      ) || null;

    const destExceeded = isInterPlantTransfer
      ? calcPlantRowsFromUnits(
          resolvedTxDest,
          sim.finalUnitsByPlant[resolvedTxDest] || {}
        ).find((r) => r.limit !== null && r.stored > r.limit) || null
      : null;

    return {
      dateBookUnits,
      finalUnits,
      finalLiters,
      overriddenAuditDate: laterAudits[0]?.work_date || null,
      primaryExceeded,
      destExceeded,
    };
  })();

  const previewAfterUnits = txPreviewSim.finalUnits;
  const previewAfterLiters = txPreviewSim.finalLiters;
  const txLimitExceeded = txPreviewSim.primaryExceeded;
  const transferDestLimitExceeded = txPreviewSim.destExceeded;

  async function submitTransaction() {
    if (!selectedTxProduct || savingTx) return;
    if (!txDate) {
      alert("입·출고 일자를 선택해 주세요.");
      return;
    }
    if (txType === "출고" && !resolvedTxDest) {
      alert(
        txDestSelect === "기타"
          ? "기타 출고장소를 직접 입력해 주세요."
          : "출고장소를 선택해 주세요."
      );
      return;
    }
    if (txUnits.trim() === "" || Number.isNaN(inputUnitsNum) || inputUnitsNum <= 0) {
      alert(`올바른 수량(${selectedTxProduct.container_unit})을 입력해 주세요.`);
      return;
    }
    if (!resolvedTxManager) {
      alert("담당자 성명을 입력해 주세요.");
      return;
    }

    const deltaUnits = txType === "입고" ? validUnitsNum : -validUnitsNum;
    const deltaLiters = txType === "입고" ? calcDeltaLiters : -calcDeltaLiters;
    const hazmatMgr = fixedTxHazmatManager;
    const inOutMgr = resolvedTxManager;
    const nowIso = new Date().toISOString();

    const storedMemo = formatTxMemo({
      destination: txType === "출고" ? resolvedTxDest : "",
      hazmatManager: hazmatMgr,
      memo: txMemo,
    });

    const newPrimaryLog: HazmatLog = {
      id: "__new_primary__",
      work_date: txDate,
      plant_name: txPlant,
      product_id: selectedTxProduct.id,
      product_name: selectedTxProduct.product_name,
      hazard_class: selectedTxProduct.hazard_class,
      container_unit: selectedTxProduct.container_unit,
      liters_per_unit: unitLiters,
      change_type: txType,
      delta_units: deltaUnits,
      delta_liters: deltaLiters,
      after_units: previewAfterUnits,
      after_liters: previewAfterLiters,
      memo: storedMemo,
      actor_name: inOutMgr,
      created_at: nowIso,
    };

    const candidateLogs: HazmatLog[] = [...logs, newPrimaryLog];

    let transferInMemo = "";
    if (isInterPlantTransfer) {
      const transferBaseMemo = txMemo.trim()
        ? `${txPlant}에서 이동입고 (${txMemo.trim()})`
        : `${txPlant}에서 이동입고`;
      const destHazmatMgr =
        resolvedTxDest === "1공장 옥외저장소" ? "박일동" : "백승창";
      transferInMemo = formatTxMemo({
        hazmatManager: destHazmatMgr,
        memo: transferBaseMemo,
      });

      candidateLogs.push({
        id: "__new_transfer__",
        work_date: txDate,
        plant_name: resolvedTxDest,
        product_id: selectedTxProduct.id,
        product_name: selectedTxProduct.product_name,
        hazard_class: selectedTxProduct.hazard_class,
        container_unit: selectedTxProduct.container_unit,
        liters_per_unit: unitLiters,
        change_type: "입고",
        delta_units: validUnitsNum,
        delta_liters: calcDeltaLiters,
        after_units: 0,
        after_liters: 0,
        memo: transferInMemo,
        actor_name: inOutMgr,
        created_at: nowIso,
      });
    }

    const sim = simulateLedgerAndStocks(candidateLogs, products);
    const availableAtTx = sim.beforeUnitsByLogId.get("__new_primary__") ?? 0;

    if (txType === "출고" && inputUnitsNum > availableAtTx) {
      alert(
        `해당 일자(${txDate}) 기준 보유 수량(${availableAtTx}${selectedTxProduct.container_unit})보다 많은 수량을 출고할 수 없습니다.`
      );
      return;
    }

    for (const pl of PLANTS) {
      const exceeded = calcPlantRowsFromUnits(
        pl,
        sim.finalUnitsByPlant[pl] || {}
      ).find((r) => r.limit !== null && r.stored > r.limit);
      if (exceeded && exceeded.limit !== null) {
        alert(
          `허가량 한도 초과입니다!\n` +
            `${pl} [${exceeded.label}] 허가량: ${exceeded.limit.toLocaleString()}L\n` +
            `반영 후 예상 보관량: ${exceeded.stored.toLocaleString()}L`
        );
        return;
      }
    }

    setSavingTx(true);

    const calcPrimary = sim.recalculatedById.get("__new_primary__")!;
    const logsToInsert: Record<string, unknown>[] = [
      {
        work_date: txDate,
        plant_name: txPlant,
        product_id: selectedTxProduct.id,
        product_name: selectedTxProduct.product_name,
        hazard_class: selectedTxProduct.hazard_class,
        container_unit: selectedTxProduct.container_unit,
        liters_per_unit: unitLiters,
        change_type: txType,
        delta_units: deltaUnits,
        delta_liters: deltaLiters,
        after_units: calcPrimary.after_units,
        after_liters: calcPrimary.after_liters,
        memo: storedMemo,
        actor_name: inOutMgr,
        created_at: nowIso,
      },
    ];

    if (isInterPlantTransfer) {
      const calcTransfer = sim.recalculatedById.get("__new_transfer__")!;
      logsToInsert.push({
        work_date: txDate,
        plant_name: resolvedTxDest,
        product_id: selectedTxProduct.id,
        product_name: selectedTxProduct.product_name,
        hazard_class: selectedTxProduct.hazard_class,
        container_unit: selectedTxProduct.container_unit,
        liters_per_unit: unitLiters,
        change_type: "입고",
        delta_units: validUnitsNum,
        delta_liters: calcDeltaLiters,
        after_units: calcTransfer.after_units,
        after_liters: calcTransfer.after_liters,
        memo: transferInMemo,
        actor_name: inOutMgr,
        created_at: nowIso,
      });
    }

    const { error: logErr } = await supabase.from("hazmat_logs").insert(logsToInsert);
    if (logErr) {
      setSavingTx(false);
      alert("이력 저장 실패: " + logErr.message);
      return;
    }

    for (const chLog of sim.changedExistingLogs) {
      await supabase
        .from("hazmat_logs")
        .update({
          delta_units: chLog.delta_units,
          delta_liters: chLog.delta_liters,
          after_units: chLog.after_units,
          after_liters: chLog.after_liters,
          memo: chLog.memo,
        })
        .eq("id", chLog.id);
    }

    const stockUpserts = PLANTS.flatMap((pl) =>
      products.map((p) => {
        const u = sim.finalUnitsByPlant[pl]?.[p.id] ?? 0;
        return {
          plant_name: pl,
          product_id: p.id,
          unit_count: u,
          total_liters: roundNum(u * (Number(p.liters_per_unit) || 0)),
          updated_by: inOutMgr,
          updated_at: nowIso,
        };
      })
    );

    const { error: stockErr } = await supabase
      .from("hazmat_stocks")
      .upsert(stockUpserts, { onConflict: "plant_name,product_id" });

    setSavingTx(false);
    if (stockErr) {
      alert("재고 반영 실패: " + stockErr.message);
      return;
    }

    setShowTxModal(false);

    if (isInterPlantTransfer) {
      setMsg(
        `[${txPlant} → ${resolvedTxDest}] ${selectedTxProduct.product_name} ${validUnitsNum}${
          selectedTxProduct.container_unit
        } (${calcDeltaLiters.toLocaleString()}L) 이동(출고·입고) 반영 완료`
      );
    } else {
      setMsg(
        `[${txPlant}] ${selectedTxProduct.product_name} ${txType}${
          txType === "출고" ? ` → ${resolvedTxDest}` : ""
        } (${deltaUnits >= 0 ? `+${deltaUnits}` : deltaUnits}${
          selectedTxProduct.container_unit
        } / ${
          deltaLiters >= 0
            ? `+${deltaLiters.toLocaleString()}`
            : deltaLiters.toLocaleString()
        }L) 반영 완료`
      );
    }
    await loadAll();
  }

// ==================== [📋 현장 실사 일괄 등록] ====================
  function initAllAuditInputs() {
    const next: Record<string, Record<string, string>> = {};
    for (const pl of PLANTS) {
      const plantMap: Record<string, string> = {};
      for (const p of products) {
        plantMap[p.id] = "";
      }
      next[pl] = plantMap;
    }
    setAuditInputs(next);
  }

  function openAuditModal() {
    if (products.length === 0) {
      alert("먼저 [⚙️ 제품별 용량]에서 관리할 제품을 등록해 주세요.");
      return;
    }
    setMsg("");
    setAuditDate(getTodayYmd());
    setAuditActorName("");
    setAuditPlant("1공장 옥외저장소");
    initAllAuditInputs();
    setAuditMemos({
      "1공장 옥외저장소": "",
      "2공장 옥외저장소": "",
    });
    setShowAuditModal(true);
  }

const bookUnitsByPlantAsOfAuditDate: Record<string, Record<string, number>> = (() => {
    if (logs.length === 0) {
      return {
        "1공장 옥외저장소": getPlantUnitsMap("1공장 옥외저장소"),
        "2공장 옥외저장소": getPlantUnitsMap("2공장 옥외저장소"),
      };
    }
    const priorLogs = logs.filter((lg) => (lg.work_date || "") <= auditDate);
    const refAuditTime = new Date(`${auditDate}T17:00:00`);
    return simulateLedgerAndStocks(
      priorLogs,
      products,
      Number.isNaN(refAuditTime.getTime()) ? nowDate : refAuditTime
    ).finalUnitsByPlant;
  })();

  const auditProposedUnitsByPlant: Record<string, Record<string, number>> = (() => {
    const result: Record<string, Record<string, number>> = {};
    for (const pl of PLANTS) {
      const plantRaw = auditInputs[pl] || {};
      const bookMap = bookUnitsByPlantAsOfAuditDate[pl] || {};
      const map: Record<string, number> = {};
      for (const p of products) {
        const raw = plantRaw[p.id];
        const num = Number(raw);
        if (raw !== undefined && raw.trim() !== "" && !Number.isNaN(num) && num >= 0) {
          map[p.id] = roundNum(num);
        } else {
          map[p.id] = bookMap[p.id] ?? 0;
        }
      }
      result[pl] = map;
    }
    return result;
  })();

  const auditExceededRows = PLANTS.flatMap((pl) =>
    calcPlantRowsFromUnits(pl, auditProposedUnitsByPlant[pl] || {})
      .filter((r) => r.limit !== null && r.stored > r.limit)
      .map((r) => ({ ...r, plant: pl }))
  );

const auditDiffList = PLANTS.flatMap((pl) => {
    const plantRaw = auditInputs[pl] || {};
    const bookMap = bookUnitsByPlantAsOfAuditDate[pl] || {};
    return products
      .filter((p) => {
        const raw = plantRaw[p.id];
        return raw !== undefined && raw.trim() !== "" && !Number.isNaN(Number(raw));
      })
      .map((p) => {
        const bookUnits = bookMap[p.id] ?? 0;
        const actualUnits = roundNum(Math.max(0, Number(plantRaw[p.id])));
        const diffUnits = roundNum(actualUnits - bookUnits);
        const unitL = Number(p.liters_per_unit) || 0;
        return {
          plantName: pl,
          product: p,
          bookUnits,
          actualUnits,
          diffUnits,
          diffLiters: roundNum(diffUnits * unitL),
          actualLiters: roundNum(actualUnits * unitL),
        };
      });
  });

  async function submitBulkAudit() {
    if (savingAudit) return;
    if (!auditDate) {
      alert("실사 일자를 선택해 주세요.");
      return;
    }
    if (!auditActorName.trim()) {
      alert("실사 담당자를 입력해 주세요.");
      return;
    }
    for (const pl of PLANTS) {
      const plantRaw = auditInputs[pl] || {};
      for (const p of products) {
        const raw = plantRaw[p.id];
        if (raw === undefined || raw.trim() === "") continue;
        const num = Number(raw);
        if (Number.isNaN(num) || num < 0) {
          alert(`[${pl} - ${p.product_name}]의 실사 수량을 0 이상의 숫자로 입력해 주세요.`);
          return;
        }
      }
    }
    if (auditExceededRows.length > 0) {
      const warnText = auditExceededRows
        .map(
          (r) =>
            `- ${r.plant} [${r.label}]: 예상 ${r.stored.toLocaleString()}L (허가량 ${r.limit!.toLocaleString()}L)`
        )
        .join("\n");
      alert(`허가량 한도 초과 항목이 있어 저장할 수 없습니다:\n${warnText}`);
      return;
    }
    if (auditDiffList.length === 0) {
      alert("입력된 실사 수량이 없습니다. 실사를 진행한 품목의 수량을 입력해 주세요.");
      return;
    }

    setSavingAudit(true);
    const nowIso = new Date().toISOString();
    const actor = auditActorName.trim();

    const newAuditLogs: HazmatLog[] = auditDiffList.map((d, idx) => {
      const baseNote = `장부 ${d.bookUnits}${d.product.container_unit} → 실사 ${d.actualUnits}${d.product.container_unit}`;
      const plantMemo = (auditMemos[d.plantName] || "").trim();
      return {
        id: `__new_audit_${idx}__`,
        work_date: auditDate,
        plant_name: d.plantName,
        product_id: d.product.id,
        product_name: d.product.product_name,
        hazard_class: d.product.hazard_class,
        container_unit: d.product.container_unit,
        liters_per_unit: Number(d.product.liters_per_unit) || 0,
        change_type: "현장실사",
        delta_units: d.diffUnits,
        delta_liters: d.diffLiters,
        after_units: d.actualUnits,
        after_liters: d.actualLiters,
        memo: plantMemo ? `${baseNote} (${plantMemo})` : baseNote,
        actor_name: actor,
        created_at: nowIso,
      };
    });

    const candidateLogs = [...logs, ...newAuditLogs];
    const sim = simulateLedgerAndStocks(candidateLogs, products);

    const logInserts = newAuditLogs.map((nl) => {
      const recalc = sim.recalculatedById.get(nl.id)!;
      return {
        work_date: nl.work_date,
        plant_name: nl.plant_name,
        product_id: nl.product_id,
        product_name: nl.product_name,
        hazard_class: nl.hazard_class,
        container_unit: nl.container_unit,
        liters_per_unit: nl.liters_per_unit,
        change_type: nl.change_type,
        delta_units: recalc.delta_units,
        delta_liters: recalc.delta_liters,
        after_units: recalc.after_units,
        after_liters: recalc.after_liters,
        memo: recalc.memo,
        actor_name: nl.actor_name,
        created_at: nowIso,
      };
    });

    const { error: logErr } = await supabase.from("hazmat_logs").insert(logInserts);
    if (logErr) {
      setSavingAudit(false);
      alert("실사 이력 저장 실패: " + logErr.message);
      return;
    }

    for (const chLog of sim.changedExistingLogs) {
      await supabase
        .from("hazmat_logs")
        .update({
          delta_units: chLog.delta_units,
          delta_liters: chLog.delta_liters,
          after_units: chLog.after_units,
          after_liters: chLog.after_liters,
          memo: chLog.memo,
        })
        .eq("id", chLog.id);
    }

    const stockUpserts = PLANTS.flatMap((pl) =>
      products.map((p) => {
        const u = sim.finalUnitsByPlant[pl]?.[p.id] ?? 0;
        return {
          plant_name: pl,
          product_id: p.id,
          unit_count: u,
          total_liters: roundNum(u * (Number(p.liters_per_unit) || 0)),
          updated_by: actor,
          updated_at: nowIso,
        };
      })
    );

    const { error: stockErr } = await supabase
      .from("hazmat_stocks")
      .upsert(stockUpserts, { onConflict: "plant_name,product_id" });

    setSavingAudit(false);
    if (stockErr) {
      alert("실사 재고 반영 실패: " + stockErr.message);
      return;
    }

    const c1 = auditDiffList.filter((d) => d.plantName === "1공장 옥외저장소").length;
    const c2 = auditDiffList.filter((d) => d.plantName === "2공장 옥외저장소").length;

    initAllAuditInputs();
    setAuditMemos({
      "1공장 옥외저장소": "",
      "2공장 옥외저장소": "",
    });
    setAuditActorName("");
setShowAuditModal(false);
    if (isAuditEffectiveAt(auditDate, new Date())) {
      setMsg(
        `[1·2공장 옥외저장소] 현장 실사 일괄 반영 완료 — 총 ${auditDiffList.length}건(1공장 ${c1}건, 2공장 ${c2}건)의 실물 재고가 새로운 기준점으로 확정되었습니다.`
      );
    } else {
      setMsg(
        `[1·2공장 옥외저장소] 현장 실사 등록 완료 — 총 ${auditDiffList.length}건(1공장 ${c1}건, 2공장 ${c2}건)이 저장되었으며 ${auditDate} 17:00 이후 재고 현황에 자동 반영됩니다.`
      );
    }
    await loadAll();
  }

  // ==================== [입출고 / 실사 이력 수정 · 동기화 · 체크항목 일괄 삭제] ====================
  function openEditLogModal(lg: HazmatLog) {
    setEditingLog(lg);
    setEditLogDate(lg.work_date || getTodayYmd());
    setEditLogPlant(lg.plant_name);
    setEditLogType(lg.change_type);

    const { destination, hazmatManager, cleanMemo } = parseTxMemo(lg.memo);
    const destOptions = OUTBOUND_DESTINATIONS[lg.plant_name] || [];
    if (destination && destOptions.includes(destination) && destination !== "기타") {
      setEditLogDestSelect(destination);
      setEditLogDestCustom("");
    } else if (destination) {
      setEditLogDestSelect("기타");
      setEditLogDestCustom(destination);
    } else {
      setEditLogDestSelect(destOptions[0] || "기타");
      setEditLogDestCustom("");
    }

    const matchedProd =
      products.find((p) => p.id === lg.product_id) ||
      products.find((p) => p.product_name === lg.product_name) ||
      products[0];
    setEditLogProductId(matchedProd ? matchedProd.id : "");

if (lg.change_type === "입고" || lg.change_type === "출고") {
      setEditLogQtyInput(String(Math.abs(Number(lg.delta_units) || 0)));
    } else {
      setEditLogQtyInput(String(Number(lg.after_units) || 0));
    }
    const defaultHazMgr =
      lg.plant_name === "1공장 옥외저장소" ? "박일동" : "백승창";
    setEditLogHazmatManager(hazmatManager || defaultHazMgr);
    setEditLogMemo(cleanMemo);

    const savedActor = (lg.actor_name || "").trim();
    if (!savedActor || savedActor === "조상범") {
      setEditLogActorSelect("조상범");
      setEditLogActorCustom("");
    } else {
      setEditLogActorSelect("직접입력");
      setEditLogActorCustom(savedActor);
    }
    setEditLogActorName(savedActor);
  }

  async function submitEditLog() {
    if (!editingLog || savingLogEdit) return;
    if (!editLogDate) {
      alert("일자를 선택해 주세요.");
      return;
    }

    const resolvedEditDest =
      editLogType === "출고"
        ? editLogDestSelect === "기타"
          ? editLogDestCustom.trim()
          : editLogDestSelect
        : "";

    if (editLogType === "출고" && !resolvedEditDest) {
      alert(
        editLogDestSelect === "기타"
          ? "기타 출고장소를 직접 입력해 주세요."
          : "출고장소를 선택해 주세요."
      );
      return;
    }

    const newProd = products.find((p) => p.id === editLogProductId);
    if (!newProd) {
      alert("제품을 선택해 주세요.");
      return;
    }

    const rawNum = Number(editLogQtyInput);
    if (editLogQtyInput.trim() === "" || Number.isNaN(rawNum)) {
      alert("올바른 수량 숫자를 입력해 주세요.");
      return;
    }

const isInOut = editLogType === "입고" || editLogType === "출고";
    if (isInOut && rawNum <= 0) {
      alert(`입고·출고 수량(${newProd.container_unit})은 0보다 큰 숫자를 입력해 주세요.`);
      return;
    }
    if (!isInOut && rawNum < 0) {
      alert(`실사 확정 재고 수량(${newProd.container_unit})은 0 이상의 숫자를 입력해 주세요.`);
      return;
    }

    const newUnitL = Number(newProd.liters_per_unit) || 0;
    const targetAfterUnits = isInOut ? 0 : roundNum(rawNum);
    const newDeltaUnits = isInOut
      ? editLogType === "입고"
        ? roundNum(rawNum)
        : roundNum(-rawNum)
      : 0;
    const newDeltaLiters = roundNum(newDeltaUnits * newUnitL);

    const resolvedEditInOutActor =
      editLogActorSelect === "직접입력"
        ? editLogActorCustom.trim()
        : editLogActorSelect;

    if (isInOut && !resolvedEditInOutActor) {
      alert("담당자 성명을 입력해 주세요.");
      return;
    }

    const actor = isInOut
      ? resolvedEditInOutActor
      : editLogActorName.trim() || managerLabel || "담당자";

    const updatedMemo = isInOut
      ? formatTxMemo({
          destination: editLogType === "출고" ? resolvedEditDest : "",
          hazmatManager: editLogHazmatManager.trim(),
          memo: editLogMemo,
        })
      : editLogMemo.trim();

    const simulatedLogs = logs.map((lg) =>
      lg.id === editingLog.id
        ? {
            ...lg,
            work_date: editLogDate,
            plant_name: editLogPlant,
            product_id: newProd.id,
            product_name: newProd.product_name,
            hazard_class: newProd.hazard_class,
            container_unit: newProd.container_unit,
            liters_per_unit: newUnitL,
            change_type: editLogType,
            delta_units: newDeltaUnits,
            delta_liters: newDeltaLiters,
            after_units: targetAfterUnits,
            after_liters: roundNum(targetAfterUnits * newUnitL),
            memo: updatedMemo,
            actor_name: actor,
          }
        : lg
    );

    const sim = simulateLedgerAndStocks(simulatedLogs, products);
    const recalcEdited = sim.recalculatedById.get(editingLog.id)!;

    if (editLogType === "출고") {
      const availBefore = sim.beforeUnitsByLogId.get(editingLog.id) ?? 0;
      if (Math.abs(newDeltaUnits) > availBefore) {
        alert(
          `해당 일자(${editLogDate}) 기준 보유 수량(${availBefore}${newProd.container_unit})보다 많은 수량을 출고할 수 없습니다.`
        );
        return;
      }
    }

    for (const pl of PLANTS) {
      const exceeded = calcPlantRowsFromUnits(
        pl,
        sim.finalUnitsByPlant[pl] || {}
      ).find((r) => r.limit !== null && r.stored > r.limit);
      if (exceeded && exceeded.limit !== null) {
        alert(
          `허가량 한도 초과입니다!\n${pl} [${exceeded.label}] 허가량: ${exceeded.limit.toLocaleString()}L (수정 후 예상: ${exceeded.stored.toLocaleString()}L)`
        );
        return;
      }
    }

    setSavingLogEdit(true);

    const { error: logErr } = await supabase
      .from("hazmat_logs")
      .update({
        work_date: editLogDate,
        plant_name: editLogPlant,
        product_id: newProd.id,
        product_name: newProd.product_name,
        hazard_class: newProd.hazard_class,
        container_unit: newProd.container_unit,
        liters_per_unit: newUnitL,
        change_type: editLogType,
        delta_units: recalcEdited.delta_units,
        delta_liters: recalcEdited.delta_liters,
        after_units: recalcEdited.after_units,
        after_liters: recalcEdited.after_liters,
        memo: recalcEdited.memo,
        actor_name: actor,
      })
      .eq("id", editingLog.id);

    if (logErr) {
      setSavingLogEdit(false);
      alert("이력 수정 저장 실패: " + logErr.message);
      return;
    }

    const syncErr = await syncStocksFromLogs(simulatedLogs, actor);
    setSavingLogEdit(false);

    if (syncErr) {
      alert("재고 재계산 반영 실패: " + syncErr);
      return;
    }

    const finalNewUnits = sim.finalUnitsByPlant[editLogPlant]?.[newProd.id] ?? 0;
    const finalNewLiters = roundNum(finalNewUnits * newUnitL);

    setEditingLog(null);
    setMsg(
      `내역이 수정되었으며 [${editLogPlant}] ${newProd.product_name} 현재 재고(${finalNewUnits}${newProd.container_unit} / ${finalNewLiters.toLocaleString()}L) 및 실사 차이가 자동 재계산되었습니다.`
    );
    await loadAll();
  }

  async function syncStocksFromLogs(
    targetLogs: HazmatLog[],
    actorName?: string
  ): Promise<string | null> {
    const nowIso = new Date().toISOString();
    const actor = actorName || managerLabel || "담당자";

    const validProdIds = new Set(products.map((p) => p.id));
    const orphanStockIds = stocks
      .filter((s) => !validProdIds.has(s.product_id))
      .map((s) => s.id);
    if (orphanStockIds.length > 0) {
      await supabase.from("hazmat_stocks").delete().in("id", orphanStockIds);
    }

    const sim = simulateLedgerAndStocks(targetLogs, products);

    for (const chLog of sim.changedExistingLogs) {
      await supabase
        .from("hazmat_logs")
        .update({
          delta_units: chLog.delta_units,
          delta_liters: chLog.delta_liters,
          after_units: chLog.after_units,
          after_liters: chLog.after_liters,
          memo: chLog.memo,
        })
        .eq("id", chLog.id);
    }

    const upserts: {
      plant_name: string;
      product_id: string;
      unit_count: number;
      total_liters: number;
      updated_by: string;
      updated_at: string;
    }[] = [];

    for (const pl of PLANTS) {
      for (const p of products) {
        const finalUnits = sim.finalUnitsByPlant[pl]?.[p.id] ?? 0;
        const finalLiters = roundNum(
          finalUnits * (Number(p.liters_per_unit) || 0)
        );

        upserts.push({
          plant_name: pl,
          product_id: p.id,
          unit_count: finalUnits,
          total_liters: finalLiters,
          updated_by: actor,
          updated_at: nowIso,
        });
      }
    }

    if (upserts.length > 0) {
      const { error } = await supabase
        .from("hazmat_stocks")
        .upsert(upserts, { onConflict: "plant_name,product_id" });
      if (error) return error.message;
    }

    return null;
  }

  async function handleManualSyncStocks() {
    if (deletingBulk) return;
    setDeletingBulk(true);
    const syncErr = await syncStocksFromLogs(logs);
    setDeletingBulk(false);
    if (syncErr) {
      alert("재고 동기화 실패: " + syncErr);
      return;
    }
    setMsg(
      "현재 등록된 입·출고 및 실사 이력 기준으로 실사 대비 차이와 1·2공장 보유 재고가 동기화되었습니다."
    );
    await loadAll();
  }

  async function handleBulkDeleteLogs(
    targetIds: string[],
    sectionLabel: "입출고 현황" | "일자별 재고 현황"
  ) {
    if (targetIds.length === 0 || deletingBulk) return;

    const targetLogs = logs.filter((lg) => targetIds.includes(lg.id));
    if (targetLogs.length === 0) return;

    if (
      !window.confirm(
        `선택한 ${sectionLabel} ${targetLogs.length}건을 일괄 삭제하시겠습니까?\n\n※ 삭제 시 남은 이력 기준으로 실사 대비 차이와 현재 보유 재고가 자동 재계산됩니다.`
      )
    ) {
      return;
    }

    setDeletingBulk(true);

    const { error: delErr } = await supabase
      .from("hazmat_logs")
      .delete()
      .in("id", targetIds);

    if (delErr) {
      setDeletingBulk(false);
      alert("선택 항목 일괄 삭제 실패: " + delErr.message);
      return;
    }

    const remainingLogs = logs.filter((lg) => !targetIds.includes(lg.id));
    const syncErr = await syncStocksFromLogs(remainingLogs);

    setDeletingBulk(false);

    if (syncErr) {
      alert("재고 재계산 실패: " + syncErr);
      return;
    }

    if (sectionLabel === "입출고 현황") {
      setSelectedInOutIds((prev) => prev.filter((id) => !targetIds.includes(id)));
    } else {
      setSelectedAuditIds((prev) => prev.filter((id) => !targetIds.includes(id)));
    }

    setMsg(
      `${sectionLabel} ${targetLogs.length}건이 일괄 삭제되었으며 남은 이력 기준으로 실사 차이와 보유 재고가 자동 재계산되었습니다.`
    );
    await loadAll();
  }

  // ==================== [⚙️ 제품별 용량] ====================
  async function addNewProduct() {
    if (!newProdName.trim()) {
      alert("제품 이름을 입력해 주세요.");
      return;
    }
    const litersVal = Number(newProdLiters);
    if (Number.isNaN(litersVal) || litersVal <= 0) {
      alert(`1${newProdUnit}당 용량(L)을 올바르게 입력해 주세요.`);
      return;
    }

    setSavingProd(true);
    const { error } = await supabase.from("hazmat_products").insert({
      product_name: newProdName.trim(),
      hazard_class: newProdClass,
      container_unit: newProdUnit,
      liters_per_unit: litersVal,
      note: newProdNote.trim(),
      sort_order: products.length + 1,
    });
    setSavingProd(false);

    if (error) {
      alert("제품 등록 실패: " + error.message);
      return;
    }

    setNewProdName("");
    setNewProdNote("");
    await loadAll();
  }

  function startEditProduct(p: HazmatProduct) {
    setEditingProdId(p.id);
    setEditProdName(p.product_name);
    setEditProdClass(p.hazard_class);
    setEditProdUnit(p.container_unit);
    setEditProdLiters(String(p.liters_per_unit));
    setEditProdNote(p.note || "");
  }

  async function saveEditProduct(p: HazmatProduct) {
    if (!editProdName.trim()) {
      alert("제품 이름을 입력해 주세요.");
      return;
    }
    const litersVal = Number(editProdLiters);
    if (Number.isNaN(litersVal) || litersVal <= 0) {
      alert(`1${editProdUnit}당 용량(L)을 올바르게 입력해 주세요.`);
      return;
    }

    setSavingProd(true);
    const { error } = await supabase
      .from("hazmat_products")
      .update({
        product_name: editProdName.trim(),
        hazard_class: editProdClass,
        container_unit: editProdUnit,
        liters_per_unit: litersVal,
        note: editProdNote.trim(),
      })
      .eq("id", p.id);

    if (error) {
      setSavingProd(false);
      alert("제품 수정 실패: " + error.message);
      return;
    }

    if (litersVal !== Number(p.liters_per_unit)) {
      const affectedStocks = stocks.filter((s) => s.product_id === p.id);
      for (const st of affectedStocks) {
        await supabase
          .from("hazmat_stocks")
          .update({
            total_liters: roundNum((Number(st.unit_count) || 0) * litersVal),
            updated_at: new Date().toISOString(),
          })
          .eq("id", st.id);
      }
    }

    setSavingProd(false);
    setEditingProdId(null);
    await loadAll();
  }

  async function deleteProduct(p: HazmatProduct) {
    if (
      !window.confirm(
        `[${p.product_name}] 품목을 삭제하시겠습니까?\n(현재 보유 재고 목록에서도 함께 제외됩니다.)`
      )
    )
      return;
    const { error } = await supabase.from("hazmat_products").delete().eq("id", p.id);
    if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
    await loadAll();
  }

  // ==================== [엑셀 다운로드] ====================
  function triggerCsvDownload(
    headers: string[],
    rows: (string | number)[][],
    fileName: string
  ) {
    const escapeCsv = (val: string | number | null | undefined) => {
      const str = String(val ?? "");
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csvLines = [
      headers.map(escapeCsv).join(","),
      ...rows.map((r) => r.map(escapeCsv).join(",")),
    ];
    const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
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
        <div className="card">위험물 재고 관리 권한 확인 중...</div>
      </main>
    );
  }

  if (!canManage) {
    return (
      <main className="shell" style={{ maxWidth: 460, paddingTop: 60 }}>
        <div className="card">
          <div className="brand">DOSCO HAZMAT SYSTEM</div>
          <h1>위험물(유류) 재고 관리 로그인</h1>
          <p className="muted" style={{ fontSize: 13.5, marginBottom: 16 }}>
            옥외저장소 위험물 재고 현황은 지정된 담당자 및 관리자만 열람·수정할 수 있습니다.
          </p>

          <div className="field">
            <label>아이디 (또는 이메일)</label>
            <input
              className="input"
              placeholder="아이디 또는 이메일 입력"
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
            onClick={handleLogin}
            disabled={loggingIn}
          >
            {loggingIn ? "로그인 확인 중..." : "로그인"}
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
            <p style={{ color: "#dc2626", fontSize: 13, marginTop: 10 }}>{loginErr}</p>
          )}
        </div>
      </main>
    );
  }

// ERP 대조용 1+2공장 합산 제품별 목록
  const erpCombinedProducts = products
    .map((p) => {
      const unitL = Number(p.liters_per_unit) || 0;
      const u1 = getPlantUnitsMap("1공장 옥외저장소")[p.id] ?? 0;
      const l1 = roundNum(u1 * unitL);
      const u2 = getPlantUnitsMap("2공장 옥외저장소")[p.id] ?? 0;
      const l2 = roundNum(u2 * unitL);
      return {
        product: p,
        u1,
        l1,
        u2,
        l2,
        totalUnits: roundNum(u1 + u2),
        totalLiters: roundNum(l1 + l2),
      };
    })
    .filter((row) => showZeroErpRows || row.totalUnits > 0);

// 1) 입출고 현황 목록 (기간 + 제품명 복합 필터 적용)
  const allInOutLogs = logs.filter(
    (lg) => lg.change_type === "입고" || lg.change_type === "출고"
  );
  const selectedFilterProd =
    products.find((p) => p.id === inOutFilterProductId) || null;
  const hasInOutFilter = Boolean(
    inOutStartDate || inOutEndDate || inOutFilterProductId
  );

  const inOutLogs = allInOutLogs.filter((lg) => {
    const d = lg.work_date || "";
    if (inOutStartDate && d < inOutStartDate) return false;
    if (inOutEndDate && d > inOutEndDate) return false;
    if (inOutFilterProductId) {
      const matchById = lg.product_id === inOutFilterProductId;
      const matchByName =
        !!selectedFilterProd && lg.product_name === selectedFilterProd.product_name;
      if (!matchById && !matchByName) return false;
    }
    return true;
  });

  const validInOutIds = selectedInOutIds.filter((id) =>
    inOutLogs.some((lg) => lg.id === id)
  );
  const allInOutSelected =
    inOutLogs.length > 0 && validInOutIds.length === inOutLogs.length;

  function toggleSelectAllInOut() {
    if (allInOutSelected) {
      setSelectedInOutIds([]);
    } else {
      setSelectedInOutIds(inOutLogs.map((lg) => lg.id));
    }
  }

  function toggleSelectInOutItem(id: string) {
    setSelectedInOutIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  // 2) 일자별 재고 현황 목록 (현장실사: 날짜 내림차순 -> 1공장 먼저 -> 2공장 다음 -> 제품 순서)
  const auditLogs = logs
    .filter((lg) => lg.change_type !== "입고" && lg.change_type !== "출고")
    .slice()
    .sort((a, b) => {
      const dateCmp = (b.work_date || "").localeCompare(a.work_date || "");
      if (dateCmp !== 0) return dateCmp;
      const plantCmp = getPlantOrder(a.plant_name) - getPlantOrder(b.plant_name);
      if (plantCmp !== 0) return plantCmp;
      const prodA = products.find((p) => p.id === a.product_id)?.sort_order ?? 99;
      const prodB = products.find((p) => p.id === b.product_id)?.sort_order ?? 99;
      return prodA - prodB;
    });

  const validAuditIds = selectedAuditIds.filter((id) =>
    auditLogs.some((lg) => lg.id === id)
  );

  function toggleSelectAuditItem(id: string) {
    setSelectedAuditIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAuditDay(dayIds: string[]) {
    const allDaySelected =
      dayIds.length > 0 && dayIds.every((id) => validAuditIds.includes(id));
    if (allDaySelected) {
      setSelectedAuditIds((prev) => prev.filter((id) => !dayIds.includes(id)));
    } else {
      setSelectedAuditIds((prev) => Array.from(new Set([...prev, ...dayIds])));
    }
  }

const auditDateGroups = (() => {
    const map = new Map<string, HazmatLog[]>();
    for (const lg of auditLogs) {
      const key = lg.work_date || "날짜미상";
      const arr = map.get(key) || [];
      arr.push(lg);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  })();

  const editSelectedProd =
    products.find((p) => p.id === editLogProductId) || null;
  const isEditingAuditLog =
    Boolean(editingLog) &&
    editLogType !== "입고" &&
    editLogType !== "출고";

  const editAuditPreview = (() => {
    if (!editingLog || !isEditingAuditLog || !editSelectedProd) {
      return {
        bookUnits: 0,
        actualUnits: 0,
        actualLiters: 0,
        diffUnits: 0,
        diffLiters: 0,
        valid: false,
      };
    }
    const simulated = logs.map((lg) =>
      lg.id === editingLog.id
        ? {
            ...lg,
            work_date: editLogDate || lg.work_date,
            plant_name: editLogPlant || lg.plant_name,
            product_id: editSelectedProd.id,
            product_name: editSelectedProd.product_name,
            change_type: editLogType,
          }
        : lg
    );
    const sim = simulateLedgerAndStocks(simulated, products);
    const bookUnits = sim.beforeUnitsByLogId.get(editingLog.id) ?? 0;
    const parsed = Number(editLogQtyInput);
    const valid =
      editLogQtyInput.trim() !== "" && !Number.isNaN(parsed) && parsed >= 0;
    const actualUnits = valid ? roundNum(parsed) : 0;
    const unitL = Number(editSelectedProd.liters_per_unit) || 0;
    const actualLiters = roundNum(actualUnits * unitL);
    const diffUnits = roundNum(actualUnits - bookUnits);
    const diffLiters = roundNum(diffUnits * unitL);
    return { bookUnits, actualUnits, actualLiters, diffUnits, diffLiters, valid };
  })();

  function downloadInOutExcel() {
    if (inOutLogs.length === 0) {
      alert("다운로드할 입출고 현황이 없습니다.");
      return;
    }
    triggerCsvDownload(
      [
        "일자",
        "저장소",
        "구분",
        "출고장소",
        "위험물 유별",
        "제품명",
        "단위",
        "단위당 용량(L)",
        "변동 수량",
        "변동 용량(L)",
        "반영 후 재고 수량",
        "반영 후 재고 용량(L)",
        "사유 / 비고",
        "위험물안전관리자",
        "담당자",
      ],
      inOutLogs.map((lg) => {
        const { destination, hazmatManager, cleanMemo } = parseTxMemo(lg.memo);
        return [
          lg.work_date,
          lg.plant_name,
          lg.change_type,
          lg.change_type === "출고" ? destination : "",
          lg.hazard_class,
          lg.product_name,
          lg.container_unit,
          Number(lg.liters_per_unit) || 0,
          Number(lg.delta_units) || 0,
          Number(lg.delta_liters) || 0,
          Number(lg.after_units) || 0,
          Number(lg.after_liters) || 0,
          cleanMemo,
          hazmatManager,
          lg.actor_name || "",
        ];
      }),
`옥외저장소_위험물_입출고현황${
        selectedFilterProd ? `_${selectedFilterProd.product_name}` : ""
      }_${
        inOutStartDate || inOutEndDate
          ? `${inOutStartDate || "처음"}_${inOutEndDate || "현재"}`
          : getTodayYmd()
      }.csv`
    );
  }

  function downloadAuditExcel() {
    if (auditLogs.length === 0) {
      alert("다운로드할 일자별 재고 현황이 없습니다.");
      return;
    }
    triggerCsvDownload(
      [
        "실사 일자",
        "저장소",
        "구분",
        "위험물 유별",
        "제품명",
        "단위",
        "단위당 용량(L)",
        "실사 대비 차이 수량",
        "실사 대비 차이 용량(L)",
        "실사 확정 재고 수량",
        "실사 확정 재고 용량(L)",
        "상세 / 메모",
        "담당자",
      ],
      auditLogs.map((lg) => [
        lg.work_date,
        lg.plant_name,
        lg.change_type,
        lg.hazard_class,
        lg.product_name,
        lg.container_unit,
        Number(lg.liters_per_unit) || 0,
        Number(lg.delta_units) || 0,
        Number(lg.delta_liters) || 0,
        Number(lg.after_units) || 0,
        Number(lg.after_liters) || 0,
        lg.memo || "",
        lg.actor_name || "",
      ]),
      `옥외저장소_위험물_일자별재고현황_${getTodayYmd()}.csv`
    );
  }

function downloadSummaryExcel() {
    const today = latestAuditDate ? `${latestAuditDate} 17:00` : getTodayYmd();

    const escapeXml = (val: string | number | null | undefined) =>
      String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");

    const makeCell = (
      val: string | number,
      styleId: string,
      type: "String" | "Number" = "String",
      mergeAcross?: number
    ) => {
      const mergeAttr =
        mergeAcross && mergeAcross > 0 ? ` ss:MergeAcross="${mergeAcross}"` : "";
      return `<Cell ss:StyleID="${styleId}"${mergeAttr}><Data ss:Type="${type}">${escapeXml(
        val
      )}</Data></Cell>`;
    };

    const makeRow = (cells: string[], height: number) =>
      `<Row ss:AutoFitHeight="0" ss:Height="${height}">${cells.join("")}</Row>`;

    const blankRow = `<Row ss:AutoFitHeight="0" ss:Height="17.25"></Row>`;

    const xmlRows: string[] = [];

    // 1. 상단 요약표 헤더 (행 높이 32)
    xmlRows.push(
      makeRow(
        [
          "기준일자",
          "저장소",
          "위험물 구분",
          "지정수량(L)",
          "보관량(L)",
          "허가량(L)",
          "가능량(L)",
          "지정수량 배수",
        ].map((h) => makeCell(h, "sHeader")),
        32
      )
    );

    // 2. 1공장 · 2공장별 요약 (공장 사이 빈 행 구분, 행 높이 17.25)
    PLANTS.forEach((plant, pIdx) => {
      if (pIdx > 0) {
        xmlRows.push(blankRow);
      }

      const summaryRows = getPlantSummaryRows(plant).filter(
        (r) => r.designated !== null && r.limit !== null
      );

      let totalMultiple = 0;
      let maxMultiple = 0;

      for (const r of summaryRows) {
        const designated = r.designated!;
        const limit = r.limit!;
        const available = r.available ?? 0;
        const mult = designated > 0 ? roundNum(r.stored / designated) : 0;
        const maxM = designated > 0 ? roundNum(limit / designated) : 0;
        totalMultiple += mult;
        maxMultiple += maxM;

        xmlRows.push(
          makeRow(
            [
              makeCell(today, "sData"),
              makeCell(plant, "sData"),
              makeCell(r.label, "sData"),
              makeCell(designated, "sData", "Number"),
              makeCell(r.stored, "sData", "Number"),
              makeCell(limit, "sData", "Number"),
              makeCell(available, "sData", "Number"),
              makeCell(`${mult.toFixed(2)}배`, "sData"),
            ],
            17.25
          )
        );
      }

      // 합계 행 (C~G열 5칸 병합)
      xmlRows.push(
        makeRow(
          [
            makeCell(today, "sData"),
            makeCell(plant, "sData"),
            makeCell("합계 (지정수량 배수)", "sData", "String", 4),
            makeCell(
              `${totalMultiple.toFixed(2)} / ${maxMultiple.toFixed(1)}배`,
              "sData"
            ),
          ],
          17.25
        )
      );
    });

    // 요약표와 세부 제품 보유 현황 사이 빈 행
    xmlRows.push(blankRow);

    // 3. 하단 세부 보유 제품 표 헤더 (행 높이 32)
    xmlRows.push(
      makeRow(
        [
          "기준일자",
          "저장소",
          "위험물 유별",
          "제품명",
          "용기 단위",
          "보유 수량",
          "단위당 용량(L)",
          "총 보관용량(L)",
        ].map((h) => makeCell(h, "sHeader")),
        32
      )
    );

    // 4. 1공장 · 2공장별 세부 제품 보유 현황 (공장 사이 빈 행 구분, 행 높이 17.25)
    PLANTS.forEach((plant, pIdx) => {
      if (pIdx > 0) {
        xmlRows.push(blankRow);
      }

const unitsMap = getPlantUnitsMap(plant);
      const activeItems = products
        .map((p) => {
          const u = unitsMap[p.id] ?? 0;
          return {
            product: p,
            unitCount: u,
            totalLiters: roundNum(u * (Number(p.liters_per_unit) || 0)),
          };
        })
        .filter((x) => x.unitCount > 0)
        .sort(
          (a, b) =>
            (a.product.sort_order || 99) - (b.product.sort_order || 99)
        );

      if (activeItems.length === 0) {
        xmlRows.push(
          makeRow(
            [
              makeCell(today, "sData"),
              makeCell(plant, "sData"),
              makeCell("-", "sData"),
              makeCell("등록된 보유 재고 없음", "sData"),
              makeCell("-", "sData"),
              makeCell(0, "sData", "Number"),
              makeCell(0, "sData", "Number"),
              makeCell(0, "sData", "Number"),
            ],
            17.25
          )
        );
      } else {
        for (const { product, unitCount, totalLiters } of activeItems) {
          xmlRows.push(
            makeRow(
              [
                makeCell(today, "sData"),
                makeCell(plant, "sData"),
                makeCell(product.hazard_class, "sData"),
                makeCell(product.product_name, "sData"),
                makeCell(product.container_unit, "sData"),
                makeCell(unitCount, "sData", "Number"),
                makeCell(Number(product.liters_per_unit) || 0, "sData", "Number"),
                makeCell(totalLiters, "sData", "Number"),
              ],
              17.25
            )
          );
        }
      }
    });

    const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" x:CharSet="129" ss:Size="10" ss:Color="#000000"/>
  </Style>
  <Style ss:ID="sHeader">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" x:CharSet="129" ss:Size="10" ss:Color="#000000"/>
  </Style>
  <Style ss:ID="sData">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" x:CharSet="129" ss:Size="10" ss:Color="#000000"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="공장별 재고현황">
  <Table>
   <Column ss:AutoFitWidth="0" ss:Width="85"/>
   <Column ss:AutoFitWidth="0" ss:Width="125"/>
   <Column ss:AutoFitWidth="0" ss:Width="135"/>
   <Column ss:AutoFitWidth="0" ss:Width="230"/>
   <Column ss:AutoFitWidth="0" ss:Width="85"/>
   <Column ss:AutoFitWidth="0" ss:Width="85"/>
   <Column ss:AutoFitWidth="0" ss:Width="110"/>
   <Column ss:AutoFitWidth="0" ss:Width="110"/>
   ${xmlRows.join("\n   ")}
  </Table>
 </Worksheet>
</Workbook>`;

    const blob = new Blob(["\uFEFF" + workbookXml], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
a.download = `옥외저장소_공장별_재고현황_${latestAuditDate || getTodayYmd()}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <header className="topbar">
        <div className="brand">
          DOSCO SAFETY SYSTEM
          <small>옥외저장소 위험물(유류) 재고 현황 ({managerLabel})</small>
        </div>
        <nav className="nav">
          <Link href="/">전체 홈</Link>
          <button type="button" className="btn secondary" onClick={handleLogout}>
            로그아웃
          </button>
        </nav>
      </header>

      <main className="shell">
        <div className="pagehead">
          <div>
            <h1>옥외저장소 위험물(유류) 재고 현황</h1>
            <div className="muted">
              공장별 허가량·지정수량 대비 실시간 보관량·가능량 및 입출고·실사 현황
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                setEditingProdId(null);
                setShowProductModal(true);
              }}
            >
              ⚙️ 제품별 용량
            </button>
            <button
              type="button"
              className="btn"
              style={{ background: "#0f766e", borderColor: "#0f766e" }}
              onClick={openAuditModal}
            >
              📋 현장 실사 일괄 등록
            </button>
            <button type="button" className="btn" onClick={openTxModal}>
              + 입·출고 등록
            </button>
            <button
              type="button"
              className="btn secondary"
              onClick={handleManualSyncStocks}
              disabled={deletingBulk}
            >
              🔄 재고 동기화
            </button>
            <button type="button" className="btn secondary" onClick={loadAll}>
              새로고침
            </button>
          </div>
        </div>

        {msg && (
          <p style={{ color: "#15803d", fontWeight: "bold", marginBottom: 12 }}>
            {msg}
          </p>
        )}

        <style>{`
          @media print {
            .topbar,
            .no-print {
              display: none !important;
            }
            .shell {
              max-width: 100% !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            .card {
              box-shadow: none !important;
              border: 1px solid #cbd5e1 !important;
              break-inside: avoid;
            }
          }
        `}</style>

        {/* 1. 공장별 옥외저장소 재고 현황 (기준일 + 엑셀 다운로드 + PDF/인쇄) */}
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
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 17.5 }}>
              🏭 공장별 옥외저장소 재고 현황
            </h2>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
<span
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: "#1e3a8a",
                  background: "#eff6ff",
                  border: "1px solid #bfdbfe",
                  padding: "5px 11px",
                  borderRadius: 6,
                  whiteSpace: "nowrap",
                }}
              >
                📅 기준일시: {summaryBasisLabel}
              </span>
            <button
              type="button"
              className="btn secondary no-print"
              style={{
                padding: "5px 12px",
                fontSize: 12.5,
                background: "#f0fdf4",
                color: "#15803d",
                borderColor: "#86efac",
                fontWeight: 700,
              }}
              onClick={downloadSummaryExcel}
            >
              📥 엑셀 다운로드
            </button>
            <button
              type="button"
              className="btn secondary no-print"
              style={{
                padding: "5px 12px",
                fontSize: 12.5,
                background: "#eff6ff",
                color: "#1d4ed8",
                borderColor: "#93c5fd",
                fontWeight: 700,
              }}
              onClick={() => window.print()}
            >
              🖨️ PDF / 인쇄
            </button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: 16,
            marginBottom: 18,
          }}
        >
          {PLANTS.map((plant) => {
            const rows = getPlantSummaryRows(plant);
            const totalMultiple = rows.reduce((acc, r) => {
              if (!r.designated || r.designated <= 0) return acc;
              return acc + r.stored / r.designated;
            }, 0);
            const maxMultiple = rows.reduce((acc, r) => {
              if (!r.designated || !r.limit || r.designated <= 0) return acc;
              return acc + r.limit / r.designated;
            }, 0);

            return (
              <div key={plant} className="card" style={{ margin: 0, padding: "16px 14px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                    gap: 8,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 16.5 }}>🛢️ {plant}</h2>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#1e40af",
                      background: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      padding: "2px 8px",
                      borderRadius: 6,
                      whiteSpace: "nowrap",
                    }}
                  >
                    배수 {totalMultiple.toFixed(2)} / {maxMultiple.toFixed(1)}배
                  </span>
                </div>

                <div className="tablewrap" style={{ overflowX: "visible" }}>
                  <table style={{ width: "100%", minWidth: 0, tableLayout: "fixed" }}>
                    <colgroup>
                      <col style={{ width: "35%" }} />
                      <col style={{ width: "21%" }} />
                      <col style={{ width: "22%" }} />
                      <col style={{ width: "22%" }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th style={{ padding: "8px 4px 8px 8px", fontSize: 12.5 }}>
                          구분 (지정수량)
                        </th>
                        <th
                          style={{
                            textAlign: "right",
                            padding: "8px 4px",
                            fontSize: 12.5,
                          }}
                        >
                          보관량
                        </th>
                        <th
                          style={{
                            textAlign: "right",
                            padding: "8px 4px",
                            fontSize: 12.5,
                          }}
                        >
                          허가량
                        </th>
                        <th
                          style={{
                            textAlign: "right",
                            padding: "8px 8px 8px 4px",
                            fontSize: 12.5,
                          }}
                        >
                          가능량
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const ratio =
                          r.limit && r.limit > 0 ? r.stored / r.limit : 0;
                        const isWarn = ratio >= 0.8;
                        return (
                          <tr key={r.label}>
                            <td
                              style={{
                                padding: "8px 4px 8px 8px",
                                fontSize: 13,
                                lineHeight: 1.3,
                              }}
                            >
                              <b>{r.label}</b>
                              {r.designated !== null && (
                                <div style={{ fontSize: 11, color: "#64748b" }}>
                                  지정 {r.designated.toLocaleString()}L
                                </div>
                              )}
                            </td>
                            <td
                              style={{
                                textAlign: "right",
                                padding: "8px 4px",
                                fontSize: 13,
                                fontWeight: 800,
                                whiteSpace: "nowrap",
                                color: isWarn ? "#dc2626" : "#0f172a",
                              }}
                            >
                              {r.stored > 0 ? `${r.stored.toLocaleString()}L` : "-"}
                            </td>
                            <td
                              style={{
                                textAlign: "right",
                                padding: "8px 4px",
                                fontSize: 13,
                                whiteSpace: "nowrap",
                                color: "#475569",
                              }}
                            >
                              {r.limit !== null ? `${r.limit.toLocaleString()}L` : "-"}
                            </td>
                            <td
                              style={{
                                textAlign: "right",
                                padding: "8px 8px 8px 4px",
                                fontSize: 13,
                                fontWeight: 700,
                                whiteSpace: "nowrap",
                                color:
                                  r.available === null
                                    ? "#94a3b8"
                                    : isWarn
                                    ? "#dc2626"
                                    : "#15803d",
                              }}
                            >
                              {r.available !== null
                                ? `${r.available.toLocaleString()}L`
                                : "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        {/* 2. 공장별 세부 제품 보유 현황 */}
        <div className="card section">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <h2 style={{ margin: 0 }}>📦 공장별 세부 제품 보유 현황</h2>
            <span className="muted" style={{ fontSize: 12.5 }}>
              현재 보유 수량이 1단위 이상인 품목이 표시됩니다.
            </span>
          </div>

          {loading ? (
            <div className="empty">불러오는 중...</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
{PLANTS.map((plant) => {
                const unitsMap = getPlantUnitsMap(plant);
                const activeItems = products
                  .map((p) => {
                    const u = unitsMap[p.id] ?? 0;
                    return {
                      product: p,
                      unitCount: u,
                      totalLiters: roundNum(u * (Number(p.liters_per_unit) || 0)),
                    };
                  })
                  .filter((x) => x.unitCount > 0)
                  .sort(
                    (a, b) =>
                      (a.product.sort_order || 99) - (b.product.sort_order || 99)
                  );

                return (
                  <div
                    key={plant}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: 10,
                      padding: 12,
                      background: "#f8fafc",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 14,
                        color: "#1e3a8a",
                        marginBottom: 8,
                      }}
                    >
                      {plant}
                    </div>

                    {activeItems.length === 0 ? (
                      <div className="muted" style={{ fontSize: 13 }}>
                        등록된 보유 재고가 없습니다.
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {activeItems.map(({ product, unitCount, totalLiters }) => (
                          <div
                            key={`${plant}-${product.id}`}
                            style={{
                              background: "#fff",
                              border: "1px solid #cbd5e1",
                              borderRadius: 8,
                              padding: "7px 12px",
                              fontSize: 13.5,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: "2px 6px",
                                borderRadius: 4,
                                background:
                                  product.hazard_class === "기타(비위험물)"
                                    ? "#f1f5f9"
                                    : "#eff6ff",
                                color:
                                  product.hazard_class === "기타(비위험물)"
                                    ? "#475569"
                                    : "#1d4ed8",
                              }}
                            >
                              {product.hazard_class}
                            </span>
                            <b>{product.product_name}</b>
                            <span style={{ color: "#0f172a", fontWeight: 700 }}>
                              {unitCount}
                              {product.container_unit} (
                              {totalLiters.toLocaleString()}L)
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. 입출고 현황 (체크박스 일괄 삭제 + 수정 버튼) */}
        <div className="card section">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>🚚 입출고 현황</h2>
              <div className="muted" style={{ fontSize: 12.5 }}>
                항목을 체크해 일괄 삭제하거나 수정할 수 있으며, 변경 시 실사 대비 차이와 현재 재고가 자동 재계산됩니다.
              </div>
            </div>

<div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                <select
                  className="input"
                  aria-label="입출고 제품명 검색"
                  style={{
                    padding: "4px 8px",
                    fontSize: 12.5,
                    height: 31,
                    minWidth: 165,
                    maxWidth: 220,
                  }}
                  value={inOutFilterProductId}
                  onChange={(e) => {
                    setInOutFilterProductId(e.target.value);
                    setSelectedInOutIds([]);
                  }}
                >
                  <option value="">전체 제품</option>
                  {HAZARD_CLASSES.map((hc) => {
                    const group = products.filter((p) => p.hazard_class === hc);
                    if (group.length === 0) return null;
                    return (
                      <optgroup key={hc} label={`■ ${hc}`}>
                        {group.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.product_name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>

                <input
                  type="date"
                  className="input"
                  aria-label="입출고 조회 시작일"
                  style={{
                    padding: "4px 8px",
                    fontSize: 12.5,
                    height: 31,
                    width: 136,
                  }}
                  value={inOutStartDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setInOutStartDate(nextStart);
                    if (inOutEndDate && nextStart && nextStart > inOutEndDate) {
                      setInOutEndDate(nextStart);
                    }
                    setSelectedInOutIds([]);
                  }}
                />
                <span className="muted" style={{ fontSize: 12.5, fontWeight: 700 }}>
                  ~
                </span>
                <input
                  type="date"
                  className="input"
                  aria-label="입출고 조회 종료일"
                  style={{
                    padding: "4px 8px",
                    fontSize: 12.5,
                    height: 31,
                    width: 136,
                  }}
                  value={inOutEndDate}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    setInOutEndDate(nextEnd);
                    if (inOutStartDate && nextEnd && nextEnd < inOutStartDate) {
                      setInOutStartDate(nextEnd);
                    }
                    setSelectedInOutIds([]);
                  }}
                />
                <button
                  type="button"
                  className="btn secondary"
                  style={{ padding: "5px 9px", fontSize: 12 }}
                  onClick={() => {
                    const today = getTodayYmd();
                    setInOutStartDate(today);
                    setInOutEndDate(today);
                    setSelectedInOutIds([]);
                  }}
                >
                  오늘
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  style={{ padding: "5px 9px", fontSize: 12 }}
                  onClick={() => {
                    const end = getTodayYmd();
                    const d = new Date();
                    d.setDate(d.getDate() - 7);
                    const pad = (n: number) => String(n).padStart(2, "0");
                    const start = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                    setInOutStartDate(start);
                    setInOutEndDate(end);
                    setSelectedInOutIds([]);
                  }}
                >
                  최근 7일
                </button>
                {hasInOutFilter && (
                  <button
                    type="button"
                    className="btn secondary"
                    style={{
                      padding: "5px 9px",
                      fontSize: 12,
                      background: "#eff6ff",
                      color: "#1d4ed8",
                      borderColor: "#93c5fd",
                      fontWeight: 700,
                    }}
                    onClick={() => {
                      setInOutStartDate("");
                      setInOutEndDate("");
                      setInOutFilterProductId("");
                      setSelectedInOutIds([]);
                    }}
                  >
                    전체 보기
                  </button>
                )}
              </div>

              <span className="muted" style={{ fontSize: 12.5 }}>
                {hasInOutFilter ? (
                  <>
                    검색 <b>{inOutLogs.length}</b>건 (전체 {allInOutLogs.length}건)
                  </>
                ) : (
                  <>
                    총 <b>{inOutLogs.length}</b>건
                  </>
                )}
              </span>
              <button
                type="button"
                className="btn secondary"
                disabled={validInOutIds.length === 0 || deletingBulk}
                style={{
                  padding: "5px 12px",
                  fontSize: 12.5,
                  background: validInOutIds.length > 0 ? "#fee2e2" : undefined,
                  color: validInOutIds.length > 0 ? "#dc2626" : "#94a3b8",
                  borderColor: validInOutIds.length > 0 ? "#fca5a5" : undefined,
                  fontWeight: 700,
                  cursor: validInOutIds.length === 0 ? "not-allowed" : "pointer",
                }}
                onClick={() => handleBulkDeleteLogs(validInOutIds, "입출고 현황")}
              >
                🗑️ 체크항목 일괄 삭제
                {validInOutIds.length > 0 ? ` (${validInOutIds.length}건)` : ""}
              </button>
              <button
                type="button"
                className="btn secondary"
                style={{
                  padding: "5px 12px",
                  fontSize: 12.5,
                  background: "#f0fdf4",
                  color: "#15803d",
                  borderColor: "#86efac",
                  fontWeight: 700,
                }}
                onClick={downloadInOutExcel}
              >
                📥 엑셀 다운로드
              </button>
            </div>
          </div>

{inOutLogs.length === 0 ? (
            <div className="empty">
              {hasInOutFilter
                ? "선택한 조건(제품·기간)에 해당하는 입·출고 내역이 없습니다."
                : "기록된 입·출고 내역이 없습니다."}
            </div>
          ) : (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 36, textAlign: "center" }}>
                      <input
                        type="checkbox"
                        checked={allInOutSelected}
                        onChange={toggleSelectAllInOut}
                        aria-label="입출고 현황 전체 선택"
                      />
                    </th>
                    <th>일자</th>
                    <th>저장소</th>
                    <th>구분</th>
                    <th>출고장소</th>
                    <th>유별</th>
                    <th>제품명</th>
                    <th>변동 수량</th>
                    <th>환산 용량(L)</th>
                    <th>반영 후 재고</th>
<th style={{ minWidth: 160, whiteSpace: "nowrap" }}>사유 / 비고</th>
                    <th>위험물안전관리자</th>
                    <th>담당자</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {inOutLogs.map((lg) => {
                    const isIn = lg.change_type === "입고";
                    const isChecked = validInOutIds.includes(lg.id);
                    const { destination, hazmatManager, cleanMemo } = parseTxMemo(
                      lg.memo
                    );
                    return (
                      <tr
                        key={lg.id}
                        style={{
                          background: isChecked ? "#fef2f2" : undefined,
                        }}
                      >
                        <td style={{ textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectInOutItem(lg.id)}
                            aria-label={`${lg.product_name} 선택`}
                          />
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{lg.work_date}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {lg.plant_name.replace(" 옥외저장소", "")}
                        </td>
                        <td>
                          <span
                            className="pill"
                            style={{
                              background: isIn ? "#dcfce7" : "#fee2e2",
                              color: isIn ? "#15803d" : "#dc2626",
                            }}
                          >
                            {lg.change_type}
                          </span>
                        </td>
                        <td style={{ whiteSpace: "nowrap", fontWeight: isIn ? 400 : 700 }}>
                          {!isIn && destination ? destination : "-"}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{lg.hazard_class}</td>
                        <td>
                          <b>{lg.product_name}</b>
                        </td>
                        <td
                          style={{
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                            color: isIn ? "#15803d" : "#dc2626",
                          }}
                        >
                          {lg.delta_units > 0
                            ? `+${lg.delta_units}${lg.container_unit}`
                            : `${lg.delta_units}${lg.container_unit}`}
                        </td>
                        <td
                          style={{
                            fontWeight: 800,
                            whiteSpace: "nowrap",
                            color: isIn ? "#15803d" : "#dc2626",
                          }}
                        >
                          {lg.delta_liters > 0
                            ? `+${Number(lg.delta_liters).toLocaleString()}L`
                            : `${Number(lg.delta_liters).toLocaleString()}L`}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <b>
                            {Number(lg.after_units)}
                            {lg.container_unit} (
                            {Number(lg.after_liters).toLocaleString()}L)
                          </b>
                        </td>
<td
                          title={cleanMemo || ""}
                          style={{
                            minWidth: 160,
                            maxWidth: 230,
                            whiteSpace: "normal",
                            wordBreak: "keep-all",
                            overflowWrap: "break-word",
                            lineHeight: 1.4,
                          }}
                        >
                          {cleanMemo || "-"}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {hazmatManager || "-"}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{lg.actor_name || "-"}</td>
                        <td>
                          <button
                            type="button"
                            className="btn secondary"
                            style={{ padding: "4px 8px", fontSize: 12 }}
                            onClick={() => openEditLogModal(lg)}
                          >
                            수정
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 4. 일자별 재고 현황 (체크박스 일괄 삭제 + 수정 버튼 + 저장소별 정렬 + 기본 접힘) */}
        <div className="card section">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>📋 일자별 재고 현황</h2>
              <div className="muted" style={{ fontSize: 12.5 }}>
                현장 실사 내역이 일자별·저장소별(1공장 → 2공장 순)로 기록되며 체크한 항목을 일괄 삭제할 수 있습니다.
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span className="muted" style={{ fontSize: 12.5 }}>
                총 <b>{auditLogs.length}</b>건
              </span>
              <button
                type="button"
                className="btn secondary"
                disabled={validAuditIds.length === 0 || deletingBulk}
                style={{
                  padding: "5px 12px",
                  fontSize: 12.5,
                  background: validAuditIds.length > 0 ? "#fee2e2" : undefined,
                  color: validAuditIds.length > 0 ? "#dc2626" : "#94a3b8",
                  borderColor: validAuditIds.length > 0 ? "#fca5a5" : undefined,
                  fontWeight: 700,
                  cursor: validAuditIds.length === 0 ? "not-allowed" : "pointer",
                }}
                onClick={() => handleBulkDeleteLogs(validAuditIds, "일자별 재고 현황")}
              >
                🗑️ 체크항목 일괄 삭제
                {validAuditIds.length > 0 ? ` (${validAuditIds.length}건)` : ""}
              </button>
              <button
                type="button"
                className="btn secondary"
                style={{
                  padding: "5px 12px",
                  fontSize: 12.5,
                  background: "#f0fdf4",
                  color: "#15803d",
                  borderColor: "#86efac",
                  fontWeight: 700,
                }}
                onClick={downloadAuditExcel}
              >
                📥 엑셀 다운로드
              </button>
            </div>
          </div>

          {auditDateGroups.length === 0 ? (
            <div className="empty">기록된 현장 실사 내역이 없습니다.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
{auditDateGroups.map(([dateKey, dayLogs], idx) => {
                const isPendingAudit = !isAuditEffectiveAt(dateKey, nowDate);
                const isLatestEffective =
                  !isPendingAudit && dateKey === latestAuditDate;
                const isOpen = !!expandedDates[dateKey];
                const dayIds = dayLogs.map((lg) => lg.id);
                const dayCheckedCount = dayIds.filter((id) =>
                  validAuditIds.includes(id)
                ).length;
                const allDaySelected =
                  dayIds.length > 0 && dayCheckedCount === dayIds.length;

                return (
                  <div
                    key={dateKey}
                    style={{
                      border: isPendingAudit
                        ? "1.5px solid #fcd34d"
                        : isLatestEffective || idx === 0
                        ? "1.5px solid #93c5fd"
                        : "1px solid #cbd5e1",
                      borderRadius: 10,
                      overflow: "hidden",
                      background: "#fff",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDates((prev) => ({
                          ...prev,
                          [dateKey]: !prev[dateKey],
                        }))
                      }
                      style={{
                        width: "100%",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "11px 14px",
                        border: "none",
                        background: isPendingAudit
                          ? "#fffbeb"
                          : isLatestEffective
                          ? "#eff6ff"
                          : "#f8fafc",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <b style={{ fontSize: 14.5, color: "#0f172a" }}>
                          {dateKey}{" "}
                          {isPendingAudit
                            ? "(17:00 반영 예정)"
                            : isLatestEffective
                            ? "(최신 실사)"
                            : "실사 내역"}
                        </b>
                        <span className="muted" style={{ fontSize: 12.5 }}>
                          ({dayLogs.length}건
                          {dayCheckedCount > 0 ? ` · ${dayCheckedCount}건 선택됨` : ""})
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: 700,
                          color: "#334155",
                        }}
                      >
                        {isOpen ? "접기 ▲" : "펼쳐보기 ▼"}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="tablewrap" style={{ padding: 10 }}>
                        <table>
                          <thead>
                            <tr>
                              <th style={{ width: 36, textAlign: "center" }}>
                                <input
                                  type="checkbox"
                                  checked={allDaySelected}
                                  onChange={() => toggleSelectAuditDay(dayIds)}
                                  aria-label={`${dateKey} 실사 내역 전체 선택`}
                                />
                              </th>
                              <th>저장소</th>
                              <th>구분</th>
                              <th>유별</th>
                              <th>제품명</th>
                              <th>실사 대비 차이</th>
                              <th>환산 용량(L)</th>
                              <th>실사 확정 재고</th>
                              <th>상세 / 메모</th>
                              <th>담당자</th>
                              <th>관리</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dayLogs.map((lg, rowIdx) => {
                              const isPlus = lg.delta_liters > 0;
                              const isMinus = lg.delta_liters < 0;
                              const isChecked = validAuditIds.includes(lg.id);
                              const prevRow = rowIdx > 0 ? dayLogs[rowIdx - 1] : null;
                              const isPlantBoundary =
                                !!prevRow && prevRow.plant_name !== lg.plant_name;

                              return (
                                <tr
                                  key={lg.id}
                                  style={{
                                    borderTop: isPlantBoundary
                                      ? "2px solid #94a3b8"
                                      : undefined,
                                    background: isChecked ? "#fef2f2" : undefined,
                                  }}
                                >
                                  <td style={{ textAlign: "center" }}>
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleSelectAuditItem(lg.id)}
                                      aria-label={`${lg.product_name} 선택`}
                                    />
                                  </td>
                                  <td
                                    style={{
                                      whiteSpace: "nowrap",
                                      fontWeight: 700,
                                      color:
                                        lg.plant_name === "1공장 옥외저장소"
                                          ? "#1d4ed8"
                                          : "#0f766e",
                                    }}
                                  >
                                    {lg.plant_name.replace(" 옥외저장소", "")}
                                  </td>
                                  <td>
                                    <span
                                      className="pill"
                                      style={{
                                        background: "#fef3c7",
                                        color: "#b45309",
                                      }}
                                    >
                                      {lg.change_type}
                                    </span>
                                  </td>
                                  <td style={{ whiteSpace: "nowrap" }}>{lg.hazard_class}</td>
                                  <td>
                                    <b>{lg.product_name}</b>
                                  </td>
                                  <td
                                    style={{
                                      fontWeight: 700,
                                      whiteSpace: "nowrap",
                                      color: isPlus
                                        ? "#15803d"
                                        : isMinus
                                        ? "#dc2626"
                                        : "#334155",
                                    }}
                                  >
                                    {lg.delta_units > 0
                                      ? `+${lg.delta_units}${lg.container_unit}`
                                      : `${lg.delta_units}${lg.container_unit}`}
                                  </td>
                                  <td
                                    style={{
                                      fontWeight: 800,
                                      whiteSpace: "nowrap",
                                      color: isPlus
                                        ? "#15803d"
                                        : isMinus
                                        ? "#dc2626"
                                        : "#334155",
                                    }}
                                  >
                                    {lg.delta_liters > 0
                                      ? `+${Number(lg.delta_liters).toLocaleString()}L`
                                      : `${Number(lg.delta_liters).toLocaleString()}L`}
                                  </td>
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    <b>
                                      {Number(lg.after_units)}
                                      {lg.container_unit} (
                                      {Number(lg.after_liters).toLocaleString()}L)
                                    </b>
                                  </td>
                                  <td>{lg.memo || "-"}</td>
                                  <td style={{ whiteSpace: "nowrap" }}>{lg.actor_name || "-"}</td>
                                  <td>
                                    <button
                                      type="button"
                                      className="btn secondary"
                                      style={{ padding: "4px 8px", fontSize: 12 }}
                                      onClick={() => openEditLogModal(lg)}
                                    >
                                      수정
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 5. ERP 전산 대조용: 1+2공장 합산 총량표 */}
        <div className="card section">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>📊 1+2공장 합산 총량 (ERP 전산 대조용)</h2>
              <div className="muted" style={{ fontSize: 12.5 }}>
                ERP 전산의 통합 재고 수량과 1·2공장 분산 재고 합계를 바로 대조할 수 있습니다.
              </div>
            </div>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 13,
                cursor: "pointer",
                color: "#334155",
              }}
            >
              <input
                type="checkbox"
                checked={showZeroErpRows}
                onChange={(e) => setShowZeroErpRows(e.target.checked)}
              />
              재고 0 품목도 모두 보기
            </label>
          </div>

          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>유별</th>
                  <th>제품명</th>
                  <th style={{ textAlign: "right" }}>1공장</th>
                  <th style={{ textAlign: "right" }}>2공장</th>
                  <th style={{ textAlign: "right", background: "#eff6ff", color: "#1e3a8a" }}>
                    1+2공장 합계 (ERP 대조)
                  </th>
                </tr>
              </thead>
              <tbody>
                {erpCombinedProducts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="empty">
                      현재 보유 중인 재고 품목이 없습니다.
                    </td>
                  </tr>
                ) : (
                  erpCombinedProducts.map((row) => {
                    const u = row.product.container_unit;
                    return (
                      <tr key={row.product.id}>
                        <td>{row.product.hazard_class}</td>
                        <td>
                          <b>{row.product.product_name}</b>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {row.u1 > 0
                            ? `${row.u1}${u} (${row.l1.toLocaleString()}L)`
                            : "-"}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {row.u2 > 0
                            ? `${row.u2}${u} (${row.l2.toLocaleString()}L)`
                            : "-"}
                        </td>
                        <td
                          style={{
                            textAlign: "right",
                            fontWeight: 800,
                            background: "#f8fbff",
                            color: "#1e3a8a",
                          }}
                        >
                          {row.totalUnits}
                          {u} ({row.totalLiters.toLocaleString()}L)
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* 모달 1: [+ 입·출고 등록] */}
      {showTxModal && (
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
          <div className="card" style={{ maxWidth: 480, margin: "20px auto", background: "#fff" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>위험물(유류) 입·출고 등록</h3>
                <div className="muted" style={{ fontSize: 12 }}>
                  현재 확정 재고 기준에서 입고(+) 또는 출고(-)가 반영됩니다.
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowTxModal(false)}
              >
                닫기
              </button>
            </div>

            <div className="formgrid">
              <div className="field">
                <label>일자</label>
                <input
                  type="date"
                  className="input"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                />
                <small className="muted" style={{ display: "block", marginTop: 4, fontSize: 11.5 }}>
                  ※ 실사 이전 내역은 실제 입·출고일로 입력 시 실사 차이가 자동 재계산됩니다.
                </small>
              </div>

              <div className="field">
                <label>옥외저장소 선택</label>
                <select
                  className="input"
                  value={txPlant}
                  onChange={(e) => {
                    const nextPlant = e.target.value;
                    setTxPlant(nextPlant);
                    setTxDestSelect(OUTBOUND_DESTINATIONS[nextPlant]?.[0] || "기타");
                    setTxDestCustom("");
                  }}
                >
                  {PLANTS.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <label>구분</label>
              <div style={{ display: "flex", gap: 8 }}>
                {(["입고", "출고"] as const).map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    className={txType === tp ? "btn" : "btn secondary"}
                    style={{ flex: 1 }}
                    onClick={() => {
                      setTxType(tp);
                      setTxUnits("");
                      if (tp === "출고") {
                        setTxDestSelect(OUTBOUND_DESTINATIONS[txPlant]?.[0] || "기타");
                        setTxDestCustom("");
                      }
                    }}
                  >
                    {tp === "입고" ? "+ 입고" : "- 출고"}
                  </button>
                ))}
              </div>
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <label>제품 선택 (등록된 제품별 용량 기준)</label>
              <select
                className="input"
                value={txProductId}
                onChange={(e) => setTxProductId(e.target.value)}
              >
                {HAZARD_CLASSES.map((hc) => {
                  const group = products.filter((p) => p.hazard_class === hc);
                  if (group.length === 0) return null;
                  return (
                    <optgroup key={hc} label={`■ ${hc}`}>
                      {group.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.product_name} (1{p.container_unit} = {p.liters_per_unit}L)
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
              {selectedTxProduct && (
                <small className="muted" style={{ display: "block", marginTop: 4 }}>
                  구분: <b>{selectedTxProduct.hazard_class}</b> · 단위용량:{" "}
                  <b>
                    1{selectedTxProduct.container_unit} ={" "}
                    {selectedTxProduct.liters_per_unit}L
                  </b>{" "}
                  · 현재 {txPlant.replace(" 옥외저장소", "")} 보유:{" "}
                  <b>
                    {prevUnitsNum}
                    {selectedTxProduct.container_unit} ({prevLitersNum.toLocaleString()}L)
                  </b>
                </small>
              )}
            </div>

            {txType === "출고" && (
              <div className="field" style={{ marginTop: 10 }}>
                <label>출고장소</label>
                <select
                  className="input"
                  value={txDestSelect}
                  onChange={(e) => {
                    setTxDestSelect(e.target.value);
                    if (e.target.value !== "기타") {
                      setTxDestCustom("");
                    }
                  }}
                >
                  {(OUTBOUND_DESTINATIONS[txPlant] || []).map((dest) => (
                    <option key={dest} value={dest}>
                      {dest}
                    </option>
                  ))}
                </select>

                {txDestSelect === "기타" && (
                  <input
                    className="input"
                    style={{ marginTop: 8 }}
                    placeholder="출고장소를 직접 입력해 주세요"
                    value={txDestCustom}
                    onChange={(e) => setTxDestCustom(e.target.value)}
                  />
                )}

                {isInterPlantTransfer && (
                  <small
                    style={{
                      display: "block",
                      marginTop: 5,
                      color: "#0f766e",
                      fontWeight: 700,
                    }}
                  >
                    ※ {txPlant} 출고와 동시에 {resolvedTxDest} 재고에도 자동 입고 반영됩니다.
                  </small>
                )}
              </div>
            )}

            {selectedTxProduct && (
              <div className="field" style={{ marginTop: 10 }}>
                <label>
                  {txType === "입고"
                    ? `입고 수량 (${selectedTxProduct.container_unit})`
                    : `출고 수량 (${selectedTxProduct.container_unit})`}
                </label>
                <input
                  type="number"
                  step="any"
                  className="input"
                  placeholder={`예: 3 (${selectedTxProduct.container_unit} 수 입력)`}
                  value={txUnits}
                  onChange={(e) => setTxUnits(e.target.value)}
                  autoFocus
                />

                <div
                  style={{
                    marginTop: 8,
                    padding: "10px 12px",
                    borderRadius: 8,
                    background:
                      txLimitExceeded || transferDestLimitExceeded
                        ? "#fef2f2"
                        : "#f0fdf4",
                    border: `1px solid ${
                      txLimitExceeded || transferDestLimitExceeded
                        ? "#fca5a5"
                        : "#bbf7d0"
                    }`,
                    fontSize: 13,
                    lineHeight: 1.55,
                  }}
                >
                  <div>
                    자동 환산 용량:{" "}
                    <b>{calcDeltaLiters.toLocaleString()} L</b> (
                    {validUnitsNum}
                    {selectedTxProduct.container_unit} ×{" "}
                    {selectedTxProduct.liters_per_unit}L)
                  </div>
<div>
                    {txDate} 기준 장부 재고:{" "}
                    <b>
                      {txPreviewSim.dateBookUnits}
                      {selectedTxProduct.container_unit}
                    </b>{" "}
                    → 최종 현재 {txPlant.replace(" 옥외저장소", "")} 재고:{" "}
                    <b>
                      {previewAfterUnits}
                      {selectedTxProduct.container_unit} (
                      {previewAfterLiters.toLocaleString()} L)
                    </b>
                  </div>
                  {txPreviewSim.overriddenAuditDate && (
                    <div style={{ color: "#0f766e", fontSize: 12, marginTop: 4 }}>
                      ※ {txPreviewSim.overriddenAuditDate} 현장실사(17시 마감) 이전 내역이므로 이후 실사 확정 재고는 유지되고 실사 대비 차이만 재계산됩니다.
                    </div>
                  )}
                  {txLimitExceeded && txLimitExceeded.limit !== null && (
                    <div style={{ color: "#dc2626", fontWeight: 700, marginTop: 4 }}>
                      ⚠️ [{txLimitExceeded.label}] 허가량 한도(
                      {txLimitExceeded.limit.toLocaleString()}L) 초과! (예상:{" "}
                      {txLimitExceeded.stored.toLocaleString()}L)
                    </div>
                  )}
                  {transferDestLimitExceeded &&
                    transferDestLimitExceeded.limit !== null && (
                      <div style={{ color: "#dc2626", fontWeight: 700, marginTop: 4 }}>
                        ⚠️ 이동 대상({resolvedTxDest}) [{transferDestLimitExceeded.label}] 허가량 한도(
                        {transferDestLimitExceeded.limit.toLocaleString()}L) 초과! (예상:{" "}
                        {transferDestLimitExceeded.stored.toLocaleString()}L)
                      </div>
                    )}
                </div>
              </div>
            )}

            <div className="formgrid" style={{ marginTop: 10 }}>
              <div className="field">
                <label>위험물안전관리자</label>
                <input
                  className="input"
                  value={fixedTxHazmatManager}
                  readOnly
                  style={{
                    background: "#f1f5f9",
                    color: "#1e3a8a",
                    fontWeight: 700,
                  }}
                />
              </div>

              <div className="field">
                <label>담당자</label>
                <select
                  className="input"
                  value={txManagerSelect}
                  onChange={(e) => {
                    setTxManagerSelect(e.target.value);
                    if (e.target.value !== "직접입력") {
                      setTxManagerCustom("");
                    }
                  }}
                >
                  <option value="조상범">조상범</option>
                  <option value="직접입력">직접입력</option>
                </select>
              </div>
            </div>

            {txManagerSelect === "직접입력" && (
              <div className="field" style={{ marginTop: 8 }}>
                <input
                  className="input"
                  placeholder="담당자 성명을 직접 입력해 주세요"
                  value={txManagerCustom}
                  onChange={(e) => setTxManagerCustom(e.target.value)}
                  autoFocus
                />
              </div>
            )}

            <div className="field" style={{ marginTop: 10 }}>
              <label>사유 / 비고 (선택)</label>
              <input
                className="input"
                placeholder="예: 정기 납품 입고, 긴급 보충 출고 등"
                value={txMemo}
                onChange={(e) => setTxMemo(e.target.value)}
              />
            </div>

            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button
                type="button"
                className="btn secondary"
                style={{ flex: 1 }}
                onClick={() => setShowTxModal(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="btn"
                style={{ flex: 2 }}
                onClick={submitTransaction}
                disabled={savingTx}
              >
                {savingTx ? "저장 중..." : "입·출고 반영"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 모달 2: [📋 현장 실사 일괄 등록] */}
      {showAuditModal && (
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
          <div className="card" style={{ maxWidth: 740, margin: "16px auto", background: "#fff" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>📋 현장 실사 일괄 등록 (실물 재고 기준점 동기화)</h3>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  1공장·2공장 탭을 오가며 실제 수량과 메모를 모두 입력한 뒤 한 번에 확정할 수 있습니다.
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowAuditModal(false)}
              >
                닫기
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
                marginBottom: 10,
              }}
            >
              <div className="field" style={{ margin: 0 }}>
                <label>실사 일자</label>
                <input
                  type="date"
                  className="input"
                  value={auditDate}
                  onChange={(e) => setAuditDate(e.target.value)}
                />
              </div>

              <div className="field" style={{ margin: 0 }}>
                <label>실사 담당자</label>
                <input
                  className="input"
                  placeholder="실사 담당자 성명 입력"
                  value={auditActorName}
                  onChange={(e) => setAuditActorName(e.target.value)}
                />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 12 }}>
              <label>실사 대상 옥외저장소</label>
              <div style={{ display: "flex", gap: 6 }}>
                {PLANTS.map((pl) => (
                  <button
                    key={pl}
                    type="button"
                    className={auditPlant === pl ? "btn" : "btn secondary"}
                    style={{
                      flex: 1,
                      background: auditPlant === pl ? "#0f766e" : undefined,
                      borderColor: auditPlant === pl ? "#0f766e" : undefined,
                    }}
                    onClick={() => setAuditPlant(pl)}
                  >
                    {pl}
                  </button>
                ))}
              </div>
            </div>

            {auditExceededRows.length > 0 && (
              <div
                style={{
                  background: "#fef2f2",
                  border: "1px solid #fca5a5",
                  color: "#dc2626",
                  padding: "10px 12px",
                  borderRadius: 8,
                  marginBottom: 12,
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                ⚠️ 허가량 한도 초과:{" "}
                {auditExceededRows
                  .map(
                    (r) =>
                      `${r.plant} [${r.label}] ${r.stored.toLocaleString()}L (허가량 ${r.limit!.toLocaleString()}L)`
                  )
                  .join(" / ")}
              </div>
            )}

            <div
              className="tablewrap"
              style={{
                maxHeight: 380,
                overflowY: "auto",
                border: "1px solid #e2e8f0",
                borderRadius: 8,
              }}
            >
              <table style={{ width: "100%", minWidth: 0 }}>
                <thead>
                  <tr>
                    <th style={{ whiteSpace: "nowrap" }}>유별</th>
                    <th style={{ whiteSpace: "nowrap" }}>제품명 (단위용량)</th>
                    <th style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      현재 재고수량
                    </th>
                    <th
                      style={{
                        textAlign: "center",
                        width: 125,
                        whiteSpace: "nowrap",
                      }}
                    >
                      실사 확인 수량
                    </th>
                    <th style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      실사 대비 차이
                    </th>
                  </tr>
                </thead>
                <tbody>
{products.map((p) => {
                    const rawStr = auditInputs[auditPlant]?.[p.id] ?? "";
                    const hasInput =
                      rawStr.trim() !== "" && !Number.isNaN(Number(rawStr));
                    const bookU =
                      bookUnitsByPlantAsOfAuditDate[auditPlant]?.[p.id] ?? 0;
                    const actualU = hasInput
                      ? roundNum(Math.max(0, Number(rawStr)))
                      : bookU;
                    const diffU = hasInput ? roundNum(actualU - bookU) : 0;
                    const diffL = roundNum(diffU * (Number(p.liters_per_unit) || 0));
                    return (
                      <tr
                        key={p.id}
                        style={{
                          background: hasInput && diffU !== 0 ? "#fffbeb" : undefined,
                        }}
                      >
                        <td style={{ fontSize: 12.5 }}>{p.hazard_class}</td>
                        <td>
                          <b>{p.product_name}</b>
                          <div className="muted" style={{ fontSize: 11.5 }}>
                            1{p.container_unit} = {p.liters_per_unit}L
                          </div>
                        </td>
                        <td style={{ textAlign: "right", color: "#475569" }}>
                          {bookU}
                          {p.container_unit}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <input
                              type="number"
                              step="any"
                              min="0"
                              className="input"
                              placeholder="-"
                              style={{
                                width: 76,
                                textAlign: "right",
                                padding: "5px 8px",
                                fontWeight: 700,
                              }}
                              value={rawStr}
                              onChange={(e) =>
                                setAuditInputs((prev) => ({
                                  ...prev,
                                  [auditPlant]: {
                                    ...(prev[auditPlant] || {}),
                                    [p.id]: e.target.value,
                                  },
                                }))
                              }
                            />
                            <span style={{ fontSize: 12.5 }}>{p.container_unit}</span>
                          </div>
                        </td>
<td
                          style={{
                            textAlign: "right",
                            fontWeight: 700,
                            color: !hasInput
                              ? "#94a3b8"
                              : diffU > 0
                              ? "#15803d"
                              : diffU < 0
                              ? "#dc2626"
                              : "#0f766e",
                          }}
                        >
                          {!hasInput
                            ? "-"
                            : diffU === 0
                            ? "일치"
                            : `${diffU > 0 ? `+${diffU}` : diffU}${p.container_unit} (${
                                diffL > 0
                                  ? `+${diffL.toLocaleString()}`
                                  : diffL.toLocaleString()
                              }L)`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="field" style={{ marginTop: 12 }}>
              <label>{auditPlant} 실사 메모 / 특이사항 (선택)</label>
              <input
                className="input"
                placeholder={`예: ${auditPlant.replace(" 옥외저장소", "")} 정기 실사 확인, 특이사항 등`}
                value={auditMemos[auditPlant] ?? ""}
                onChange={(e) =>
                  setAuditMemos((prev) => ({
                    ...prev,
                    [auditPlant]: e.target.value,
                  }))
                }
              />
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: 8,
                marginTop: 14,
              }}
            >
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowAuditModal(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="btn"
                style={{ background: "#0f766e", borderColor: "#0f766e" }}
                disabled={savingAudit}
                onClick={submitBulkAudit}
              >
                {savingAudit ? "일괄 반영 중..." : "1·2공장 실사 결과 일괄 확정"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 모달 3: [입출고 / 실사 내역 수정] */}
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
          <div className="card" style={{ maxWidth: 480, margin: "20px auto", background: "#fff" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>
                  {editingLog.change_type === "입고" || editingLog.change_type === "출고"
                    ? "입·출고 내역 수정"
                    : "현장 실사 내역 수정"}
                </h3>
                <div className="muted" style={{ fontSize: 12 }}>
                  내역을 수정하면 실사 대비 차이와 현재 공장별 보유 재고도 자동으로 재계산됩니다.
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setEditingLog(null)}
              >
                닫기
              </button>
            </div>

            <div className="formgrid">
              <div className="field">
                <label>일자</label>
                <input
                  type="date"
                  className="input"
                  value={editLogDate}
                  onChange={(e) => setEditLogDate(e.target.value)}
                />
              </div>

              <div className="field">
                <label>옥외저장소</label>
                <select
                  className="input"
                  value={editLogPlant}
                  onChange={(e) => {
                    const nextPlant = e.target.value;
                    setEditLogPlant(nextPlant);
                    setEditLogHazmatManager(
                      nextPlant === "1공장 옥외저장소" ? "박일동" : "백승창"
                    );
                    setEditLogDestSelect(OUTBOUND_DESTINATIONS[nextPlant]?.[0] || "기타");
                    setEditLogDestCustom("");
                  }}
                >
                  {PLANTS.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <label>구분</label>
              {editingLog.change_type === "입고" || editingLog.change_type === "출고" ? (
                <select
                  className="input"
                  value={editLogType}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setEditLogType(nextType);
                    if (nextType === "출고" && !editLogDestSelect) {
                      setEditLogDestSelect(
                        OUTBOUND_DESTINATIONS[editLogPlant]?.[0] || "기타"
                      );
                    }
                  }}
                >
                  <option value="입고">입고 (+)</option>
                  <option value="출고">출고 (-)</option>
                </select>
              ) : (
                <input className="input" value={editLogType} disabled />
              )}
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <label>제품 선택</label>
              <select
                className="input"
                value={editLogProductId}
                onChange={(e) => setEditLogProductId(e.target.value)}
              >
                {HAZARD_CLASSES.map((hc) => {
                  const group = products.filter((p) => p.hazard_class === hc);
                  if (group.length === 0) return null;
                  return (
                    <optgroup key={hc} label={`■ ${hc}`}>
                      {group.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.product_name} (1{p.container_unit} = {p.liters_per_unit}L)
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>

            {editLogType === "출고" && (
              <div className="field" style={{ marginTop: 10 }}>
                <label>출고장소</label>
                <select
                  className="input"
                  value={editLogDestSelect}
                  onChange={(e) => {
                    setEditLogDestSelect(e.target.value);
                    if (e.target.value !== "기타") {
                      setEditLogDestCustom("");
                    }
                  }}
                >
                  {(OUTBOUND_DESTINATIONS[editLogPlant] || []).map((dest) => (
                    <option key={dest} value={dest}>
                      {dest}
                    </option>
                  ))}
                </select>

                {editLogDestSelect === "기타" && (
                  <input
                    className="input"
                    style={{ marginTop: 8 }}
                    placeholder="출고장소를 직접 입력해 주세요"
                    value={editLogDestCustom}
                    onChange={(e) => setEditLogDestCustom(e.target.value)}
                  />
                )}
              </div>
            )}

<div className="field" style={{ marginTop: 10 }}>
              <label>
                {editLogType === "입고"
                  ? `입고 수량${editSelectedProd ? ` (${editSelectedProd.container_unit})` : ""}`
                  : editLogType === "출고"
                  ? `출고 수량${editSelectedProd ? ` (${editSelectedProd.container_unit})` : ""}`
                  : `실사 확정 재고 수량${editSelectedProd ? ` (${editSelectedProd.container_unit})` : ""}`}
              </label>
              <input
                type="number"
                step="any"
                min={isEditingAuditLog ? "0" : undefined}
                className="input"
                value={editLogQtyInput}
                onFocus={(e) => {
                  if (isEditingAuditLog) e.target.select();
                }}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setEditLogQtyInput(nextVal);
                  if (isEditingAuditLog && editSelectedProd) {
                    const num = Number(nextVal);
                    if (
                      nextVal.trim() !== "" &&
                      !Number.isNaN(num) &&
                      num >= 0
                    ) {
                      setEditLogMemo(
                        updateAuditMemoText(
                          editLogMemo,
                          editAuditPreview.bookUnits,
                          roundNum(num),
                          editSelectedProd.container_unit
                        )
                      );
                    }
                  }
                }}
              />

              {isEditingAuditLog && editSelectedProd && (
                <div
                  style={{
                    marginTop: 8,
                    padding: "9px 12px",
                    borderRadius: 8,
                    background: "#f8fafc",
                    border: "1px solid #cbd5e1",
                    fontSize: 12.5,
                    lineHeight: 1.6,
                  }}
                >
                  <div>
                    기준 장부 재고:{" "}
                    <b>
                      {editAuditPreview.bookUnits}
                      {editSelectedProd.container_unit}
                    </b>{" "}
                    → 실사 확정 용량:{" "}
                    <b>
                      {editAuditPreview.valid
                        ? `${editAuditPreview.actualLiters.toLocaleString()} L`
                        : "-"}
                    </b>
                  </div>
                  <div>
                    실사 대비 차이:{" "}
                    <b
                      style={{
                        color: !editAuditPreview.valid
                          ? "#94a3b8"
                          : editAuditPreview.diffUnits > 0
                          ? "#15803d"
                          : editAuditPreview.diffUnits < 0
                          ? "#dc2626"
                          : "#0f766e",
                      }}
                    >
                      {!editAuditPreview.valid
                        ? "-"
                        : editAuditPreview.diffUnits === 0
                        ? `0${editSelectedProd.container_unit} (일치)`
                        : `${
                            editAuditPreview.diffUnits > 0
                              ? `+${editAuditPreview.diffUnits}`
                              : editAuditPreview.diffUnits
                          }${editSelectedProd.container_unit} (${
                            editAuditPreview.diffLiters > 0
                              ? `+${editAuditPreview.diffLiters.toLocaleString()}`
                              : editAuditPreview.diffLiters.toLocaleString()
                          }L)`}
                    </b>
                  </div>
                </div>
              )}
            </div>

            {editingLog.change_type === "입고" || editingLog.change_type === "출고" ? (
              <>
                <div className="formgrid" style={{ marginTop: 10 }}>
                  <div className="field">
                    <label>위험물안전관리자</label>
                    <input
                      className="input"
                      value={editLogHazmatManager}
                      readOnly
                      style={{
                        background: "#f1f5f9",
                        color: "#1e3a8a",
                        fontWeight: 700,
                      }}
                    />
                  </div>

                  <div className="field">
                    <label>담당자</label>
                    <select
                      className="input"
                      value={editLogActorSelect}
                      onChange={(e) => {
                        setEditLogActorSelect(e.target.value);
                        if (e.target.value !== "직접입력") {
                          setEditLogActorCustom("");
                        }
                      }}
                    >
                      <option value="조상범">조상범</option>
                      <option value="직접입력">직접입력</option>
                    </select>
                  </div>
                </div>

                {editLogActorSelect === "직접입력" && (
                  <div className="field" style={{ marginTop: 8 }}>
                    <input
                      className="input"
                      placeholder="담당자 성명을 직접 입력해 주세요"
                      value={editLogActorCustom}
                      onChange={(e) => setEditLogActorCustom(e.target.value)}
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="field" style={{ marginTop: 10 }}>
                <label>담당자</label>
                <input
                  className="input"
                  placeholder="담당자 성명 입력"
                  value={editLogActorName}
                  onChange={(e) => setEditLogActorName(e.target.value)}
                />
              </div>
            )}

            <div className="field" style={{ marginTop: 10 }}>
              <label>상세 / 비고</label>
              <input
                className="input"
                value={editLogMemo}
                onChange={(e) => setEditLogMemo(e.target.value)}
              />
            </div>

            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button
                type="button"
                className="btn secondary"
                style={{ flex: 1 }}
                onClick={() => setEditingLog(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="btn"
                style={{ flex: 2 }}
                disabled={savingLogEdit}
                onClick={submitEditLog}
              >
                {savingLogEdit ? "저장 중..." : "수정 및 재고 재계산 반영"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 모달 4: [⚙️ 제품별 용량] 관리 */}
      {showProductModal && (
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
          <div className="card" style={{ maxWidth: 760, margin: "16px auto", background: "#fff" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>⚙️ 제품별 용량 기준 관리</h3>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  제품 이름과 1드럼(또는 1통·1캔)당 리터(L) 용량을 등록해 두면 입·출고 및 실사 시 자동 계산됩니다.
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowProductModal(false)}
              >
                닫기
              </button>
            </div>

            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: 12,
                marginBottom: 14,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
                + 새 제품 용량 등록
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1.6fr 1fr 0.8fr 0.9fr",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <input
                  className="input"
                  placeholder="제품 이름 (예: 동원켐 페인트)"
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                />
                <select
                  className="input"
                  value={newProdClass}
                  onChange={(e) => setNewProdClass(e.target.value)}
                >
                  {HAZARD_CLASSES.map((hc) => (
                    <option key={hc} value={hc}>
                      {hc}
                    </option>
                  ))}
                </select>
                <select
                  className="input"
                  value={newProdUnit}
                  onChange={(e) => setNewProdUnit(e.target.value)}
                >
                  {CONTAINER_UNITS.map((u) => (
                    <option key={u} value={u}>
                      1{u} 기준
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  className="input"
                  placeholder="용량(L)"
                  value={newProdLiters}
                  onChange={(e) => setNewProdLiters(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  placeholder="비고 (선택 · 예: 방청유, 비위험물 등)"
                  value={newProdNote}
                  onChange={(e) => setNewProdNote(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={savingProd}
                  onClick={addNewProduct}
                >
                  {savingProd ? "등록 중..." : "제품 추가"}
                </button>
              </div>
            </div>

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>제품 이름</th>
                    <th>위험물 구분</th>
                    <th>단위</th>
                    <th>1단위당 용량(L)</th>
                    <th>비고</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const isEditing = editingProdId === p.id;
                    return (
                      <tr key={p.id}>
                        <td>
                          {isEditing ? (
                            <input
                              className="input"
                              value={editProdName}
                              onChange={(e) => setEditProdName(e.target.value)}
                            />
                          ) : (
                            <b>{p.product_name}</b>
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <select
                              className="input"
                              value={editProdClass}
                              onChange={(e) => setEditProdClass(e.target.value)}
                            >
                              {HAZARD_CLASSES.map((hc) => (
                                <option key={hc} value={hc}>
                                  {hc}
                                </option>
                              ))}
                            </select>
                          ) : (
                            p.hazard_class
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <select
                              className="input"
                              value={editProdUnit}
                              onChange={(e) => setEditProdUnit(e.target.value)}
                            >
                              {CONTAINER_UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          ) : (
                            `1${p.container_unit}`
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <input
                              type="number"
                              className="input"
                              style={{ width: 90 }}
                              value={editProdLiters}
                              onChange={(e) => setEditProdLiters(e.target.value)}
                            />
                          ) : (
                            <b>{Number(p.liters_per_unit).toLocaleString()} L</b>
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <input
                              className="input"
                              value={editProdNote}
                              onChange={(e) => setEditProdNote(e.target.value)}
                            />
                          ) : (
                            p.note || "-"
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <div style={{ display: "flex", gap: 4 }}>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: "4px 8px", fontSize: 12 }}
                                onClick={() => saveEditProduct(p)}
                              >
                                저장
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "4px 8px", fontSize: 12 }}
                                onClick={() => setEditingProdId(null)}
                              >
                                취소
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: 4 }}>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "4px 8px", fontSize: 12 }}
                                onClick={() => startEditProduct(p)}
                              >
                                수정
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{
                                  padding: "4px 8px",
                                  fontSize: 12,
                                  color: "#ef4444",
                                  background: "#fee2e2",
                                  borderColor: "#fca5a5",
                                }}
                                onClick={() => deleteProduct(p)}
                              >
                                삭제
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}