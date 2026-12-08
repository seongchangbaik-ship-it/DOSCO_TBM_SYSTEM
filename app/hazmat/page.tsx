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

function getTodayYmd() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function HazmatInventoryPage() {
  const [products, setProducts] = useState<HazmatProduct[]>([]);
  const [stocks, setStocks] = useState<HazmatStock[]>([]);
  const [logs, setLogs] = useState<HazmatLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  // 권한 및 로그인 상태
  const [canManage, setCanManage] = useState(false);
  const [managerLabel, setManagerLabel] = useState("");
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // 비밀번호 변경 모달
  const [showPwModal, setShowPwModal] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  // 일자별 누적 이력 접기/펼치기 상태
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});

  // [+ 입·출고 등록] 모달 상태
  const [showTxModal, setShowTxModal] = useState(false);
  const [txDate, setTxDate] = useState<string>(() => getTodayYmd());
  const [txPlant, setTxPlant] = useState<string>("1공장 옥외저장소");
  const [txType, setTxType] = useState<"입고" | "출고" | "실사조정">("입고");
  const [txProductId, setTxProductId] = useState<string>("");
  const [txUnits, setTxUnits] = useState<string>("");
  const [txMemo, setTxMemo] = useState<string>("");
  const [savingTx, setSavingTx] = useState(false);

  // [제품별 용량] 마스터 관리 모달 상태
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

  async function verifyPermission() {
    if (!configured) return;
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      setCanManage(false);
      setManagerLabel("");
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
    }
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
        .limit(200),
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

    // 가장 최신 갱신 일자는 자동으로 펼쳐둠
    if (lList.length > 0) {
      const latestDate = lList[0].work_date;
      setExpandedDates((prev) =>
        Object.keys(prev).length === 0 ? { [latestDate]: true } : prev
      );
    }

    setLoading(false);
  }

  useEffect(() => {
    verifyPermission();
    loadAll();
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
    setShowLoginModal(false);
    setLoginId("");
    setLoginPw("");
    setMsg("위험물 재고 관리 모드로 로그인되었습니다.");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setCanManage(false);
    setManagerLabel("");
    setMsg("로그아웃되었습니다.");
  }

  async function handleChangePassword() {
    if (newPassword.length < 6) {
      alert("새 비밀번호는 6자 이상으로 입력해 주세요.");
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      alert("새 비밀번호 확인이 일치하지 않습니다.");
      return;
    }
    setSavingPw(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPw(false);
    if (error) {
      alert("비밀번호 변경 실패: " + error.message);
      return;
    }
    setShowPwModal(false);
    setNewPassword("");
    setNewPasswordConfirm("");
    setMsg("비밀번호가 변경되었습니다.");
  }

  // 공장별 · 유별 요약 계산 함수 (1장 · 2장 지정수량 기준 자동 매핑)
  function getPlantSummaryRows(plantName: string) {
    const plantStocks = stocks.filter((s) => s.plant_name === plantName);

    const sumLiters = (predicate: (p: HazmatProduct) => boolean) => {
      let total = 0;
      for (const st of plantStocks) {
        const prod = products.find((p) => p.id === st.product_id);
        if (prod && predicate(prod)) {
          total += Number(st.total_liters) || 0;
        }
      }
      return total;
    };

    if (plantName === "1공장 옥외저장소") {
      const s2 = sumLiters((p) => p.hazard_class === "제2석유류");
      const s3 = sumLiters((p) => p.hazard_class === "제3석유류");
      const s4 = sumLiters((p) => p.hazard_class === "제4석유류");
      const etc = sumLiters((p) => p.hazard_class === "기타(비위험물)");

      return [
        { label: "제2석유류", stored: s2, limit: 4100, available: 4100 - s2 },
        { label: "제3석유류", stored: s3, limit: 5200, available: 5200 - s3 },
        { label: "제4석유류", stored: s4, limit: 3600, available: 3600 - s4 },
        { label: "기타(비위험물)", stored: etc, limit: null, available: null },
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
        { label: "제2석유류", stored: s2, limit: 4100, available: 4100 - s2 },
        { label: "제3석유류(드럼)", stored: s3Drum, limit: 4000, available: 4000 - s3Drum },
        { label: "제3석유류(캔)", stored: s3Can, limit: 6400, available: 6400 - s3Can },
        { label: "제4석유류", stored: s4, limit: 3600, available: 3600 - s4 },
        { label: "기타(비위험물)", stored: etc, limit: null, available: null },
      ];
    }
  }

  // 입·출고 등록 열기
  function openTxModal() {
    setMsg("");
    setTxDate(getTodayYmd());
    setTxPlant("1공장 옥외저장소");
    setTxType("입고");
    if (products.length > 0 && !products.some((p) => p.id === txProductId)) {
      setTxProductId(products[0].id);
    }
    setTxUnits("");
    setTxMemo("");
    setShowTxModal(true);
  }

  const selectedTxProduct = products.find((p) => p.id === txProductId) || null;
  const currentTxStock = selectedTxProduct
    ? stocks.find(
        (s) => s.plant_name === txPlant && s.product_id === selectedTxProduct.id
      )
    : undefined;
  const prevUnitsNum = Number(currentTxStock?.unit_count) || 0;
  const prevLitersNum = Number(currentTxStock?.total_liters) || 0;
  const inputUnitsNum = Number(txUnits);
  const validUnitsNum = !Number.isNaN(inputUnitsNum) && inputUnitsNum >= 0 ? inputUnitsNum : 0;
  const unitLiters = Number(selectedTxProduct?.liters_per_unit) || 0;
  const calcDeltaLiters = validUnitsNum * unitLiters;

  let previewAfterUnits = prevUnitsNum;
  let previewAfterLiters = prevLitersNum;
  if (txType === "입고") {
    previewAfterUnits = prevUnitsNum + validUnitsNum;
    previewAfterLiters = prevLitersNum + calcDeltaLiters;
  } else if (txType === "출고") {
    previewAfterUnits = Math.max(0, prevUnitsNum - validUnitsNum);
    previewAfterLiters = Math.max(0, prevLitersNum - calcDeltaLiters);
  } else {
    previewAfterUnits = validUnitsNum;
    previewAfterLiters = calcDeltaLiters;
  }

  // 입고·조정 시 지정수량 한도 초과 여부 사전 계산
  const limitCheckInfo = (() => {
    if (!selectedTxProduct || selectedTxProduct.hazard_class === "기타(비위험물)") {
      return { exceeded: false, limit: null, nextCategoryLiters: 0 };
    }
    const rows = getPlantSummaryRows(txPlant);
    let targetLabel = selectedTxProduct.hazard_class;
    if (txPlant === "2공장 옥외저장소" && selectedTxProduct.hazard_class === "제3석유류") {
      targetLabel =
        selectedTxProduct.container_unit === "캔" ? "제3석유류(캔)" : "제3석유류(드럼)";
    }
    const targetRow = rows.find((r) => r.label === targetLabel);
    if (!targetRow || targetRow.limit === null) {
      return { exceeded: false, limit: null, nextCategoryLiters: 0 };
    }
    const nextCategoryLiters =
      targetRow.stored - prevLitersNum + previewAfterLiters;
    return {
      exceeded: nextCategoryLiters > targetRow.limit,
      limit: targetRow.limit,
      nextCategoryLiters,
    };
  })();

  async function submitTransaction() {
    if (!selectedTxProduct || savingTx) return;
    if (!txDate) {
      alert("입·출고 일자를 선택해 주세요.");
      return;
    }
    if (
      txUnits.trim() === "" ||
      Number.isNaN(inputUnitsNum) ||
      inputUnitsNum < 0 ||
      (txType !== "실사조정" && inputUnitsNum === 0)
    ) {
      alert(`올바른 수량(${selectedTxProduct.container_unit})을 입력해 주세요.`);
      return;
    }
    if (txType === "출고" && inputUnitsNum > prevUnitsNum) {
      alert(
        `현재 보유 수량(${prevUnitsNum}${selectedTxProduct.container_unit})보다 많은 수량을 출고할 수 없습니다.`
      );
      return;
    }
    if (limitCheckInfo.exceeded && limitCheckInfo.limit !== null) {
      alert(
        `지정수량 한도 초과입니다!\n` +
          `${txPlant} [${selectedTxProduct.hazard_class}] 한도: ${limitCheckInfo.limit.toLocaleString()}L\n` +
          `반영 후 예상 보관량: ${limitCheckInfo.nextCategoryLiters.toLocaleString()}L`
      );
      return;
    }

    const deltaUnits =
      txType === "입고"
        ? inputUnitsNum
        : txType === "출고"
        ? -inputUnitsNum
        : previewAfterUnits - prevUnitsNum;
    const deltaLiters =
      txType === "입고"
        ? calcDeltaLiters
        : txType === "출고"
        ? -calcDeltaLiters
        : previewAfterLiters - prevLitersNum;

    setSavingTx(true);
    const nowIso = new Date().toISOString();

    const { error: stockErr } = await supabase.from("hazmat_stocks").upsert(
      {
        plant_name: txPlant,
        product_id: selectedTxProduct.id,
        unit_count: previewAfterUnits,
        total_liters: previewAfterLiters,
        updated_by: managerLabel || "담당자",
        updated_at: nowIso,
      },
      { onConflict: "plant_name,product_id" }
    );

    if (stockErr) {
      setSavingTx(false);
      alert("재고 반영 실패: " + stockErr.message);
      return;
    }

    const { error: logErr } = await supabase.from("hazmat_logs").insert({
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
      memo: txMemo.trim(),
      actor_name: managerLabel || "담당자",
    });

    setSavingTx(false);
    if (logErr) {
      alert("이력 저장 실패: " + logErr.message);
      return;
    }

    setExpandedDates((prev) => ({ ...prev, [txDate]: true }));
    setShowTxModal(false);
    setMsg(
      `[${txPlant}] ${selectedTxProduct.product_name} ${txType} (${
        deltaUnits >= 0 ? `+${deltaUnits}` : deltaUnits
      }${selectedTxProduct.container_unit} / ${
        deltaLiters >= 0 ? `+${deltaLiters.toLocaleString()}` : deltaLiters.toLocaleString()
      }L) 반영 완료`
    );
    await loadAll();
  }

  // [제품별 용량] 신규 등록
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

    // 단위당 용량(L)이 변경된 경우 현재 보유 드럼/통 수 기준 총 리터도 동기화
    if (litersVal !== Number(p.liters_per_unit)) {
      const affectedStocks = stocks.filter((s) => s.product_id === p.id);
      for (const st of affectedStocks) {
        await supabase
          .from("hazmat_stocks")
          .update({
            total_liters: (Number(st.unit_count) || 0) * litersVal,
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

  // 일자별 누적 이력 그룹핑
  const dateGroups = (() => {
    const map = new Map<string, HazmatLog[]>();
    for (const lg of logs) {
      const key = lg.work_date || "날짜미상";
      const arr = map.get(key) || [];
      arr.push(lg);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  })();

  return (
    <div>
      <header className="topbar">
        <div className="brand">
          DOSCO SAFETY SYSTEM
          <small>옥외저장소 위험물(유류) 재고 현황</small>
        </div>
        <nav className="nav">
          <Link href="/">전체 홈</Link>
          {canManage ? (
            <button type="button" className="btn secondary" onClick={handleLogout}>
              로그아웃 ({managerLabel})
            </button>
          ) : (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setLoginErr("");
                setShowLoginModal(true);
              }}
            >
              담당자·관리자 로그인
            </button>
          )}
        </nav>
      </header>

      <main className="shell">
        <div className="pagehead">
          <div>
            <h1>옥외저장소 위험물(유류) 재고 현황</h1>
            <div className="muted">
              공장별 지정수량 대비 실시간 보관량·가능량 및 세부 유류 입·출고 현황
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {canManage && (
              <>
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
                <button type="button" className="btn" onClick={openTxModal}>
                  + 입·출고 등록
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setShowPwModal(true)}
                >
                  비밀번호 변경
                </button>
              </>
            )}
            <button type="button" className="btn secondary" onClick={loadAll}>
              새로고침
            </button>
          </div>
        </div>

        {canManage && (
          <div
            style={{
              background: "#eff6ff",
              border: "1px solid #bfdbfe",
              color: "#1e40af",
              padding: "10px 14px",
              borderRadius: 10,
              marginBottom: 14,
              fontSize: 13.5,
              fontWeight: 600,
            }}
          >
            🔓 <b>{managerLabel}</b> 로그인됨 — [제품별 용량]에서 제품별 1드럼/1통 용량(L)을 설정하고, [+ 입·출고 등록]에서 수량만 입력하면 자동 환산·반영됩니다.
          </div>
        )}

        {msg && (
          <p style={{ color: "#15803d", fontWeight: "bold", marginBottom: 12 }}>
            {msg}
          </p>
        )}

        {/* 1. 공장별 · 위험물 종류별 보관량 / 한도 / 가능량 (2장 양식) */}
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
            return (
              <div key={plant} className="card" style={{ margin: 0 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 12,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 17 }}>🛢️ {plant}</h2>
                  <span className="muted" style={{ fontSize: 12 }}>
                    단위: L
                  </span>
                </div>

                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        <th>구분</th>
                        <th style={{ textAlign: "right" }}>보관량</th>
                        <th style={{ textAlign: "right" }}>한도</th>
                        <th style={{ textAlign: "right" }}>가능량</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const ratio =
                          r.limit && r.limit > 0 ? r.stored / r.limit : 0;
                        const isWarn = ratio >= 0.8;
                        return (
                          <tr key={r.label}>
                            <td>
                              <b>{r.label}</b>
                            </td>
                            <td
                              style={{
                                textAlign: "right",
                                fontWeight: 800,
                                color: isWarn ? "#dc2626" : "#0f172a",
                              }}
                            >
                              {r.stored > 0 ? `${r.stored.toLocaleString()}L` : "-"}
                            </td>
                            <td style={{ textAlign: "right", color: "#475569" }}>
                              {r.limit !== null ? `${r.limit.toLocaleString()}L` : "-"}
                            </td>
                            <td
                              style={{
                                textAlign: "right",
                                fontWeight: 700,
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
                const activeStocks = stocks
                  .filter(
                    (s) => s.plant_name === plant && Number(s.unit_count) > 0
                  )
                  .map((s) => ({
                    stock: s,
                    product: products.find((p) => p.id === s.product_id),
                  }))
                  .filter((x) => !!x.product)
                  .sort(
                    (a, b) =>
                      (a.product?.sort_order || 99) - (b.product?.sort_order || 99)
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

                    {activeStocks.length === 0 ? (
                      <div className="muted" style={{ fontSize: 13 }}>
                        등록된 보유 재고가 없습니다.
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {activeStocks.map(({ stock, product }) => (
                          <div
                            key={stock.id}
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
                                  product!.hazard_class === "기타(비위험물)"
                                    ? "#f1f5f9"
                                    : "#eff6ff",
                                color:
                                  product!.hazard_class === "기타(비위험물)"
                                    ? "#475569"
                                    : "#1d4ed8",
                              }}
                            >
                              {product!.hazard_class}
                            </span>
                            <b>{product!.product_name}</b>
                            <span style={{ color: "#0f172a", fontWeight: 700 }}>
                              {Number(stock.unit_count)}
                              {product!.container_unit} (
                              {Number(stock.total_liters).toLocaleString()}L)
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

        {/* 3. 일자별 재고 최신화 누적 이력 (TBM 방식 접기/펼치기) */}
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
            <h2 style={{ margin: 0 }}>📋 일자별 재고 최신화 누적 이력</h2>
            <span className="muted" style={{ fontSize: 12.5 }}>
              가장 최근 갱신 내역이 상단에 펼쳐지며 이전 일자는 클릭해 확인할 수 있습니다.
            </span>
          </div>

          {dateGroups.length === 0 ? (
            <div className="empty">기록된 입·출고 및 최신화 이력이 없습니다.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {dateGroups.map(([dateKey, dayLogs], idx) => {
                const isLatest = idx === 0;
                const isOpen = !!expandedDates[dateKey];

                return (
                  <div
                    key={dateKey}
                    style={{
                      border: isLatest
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
                        background: isLatest ? "#eff6ff" : "#f8fafc",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <b style={{ fontSize: 14.5, color: "#0f172a" }}>
                          {dateKey} {isLatest ? "(최신)" : "갱신 이력"}
                        </b>
                        <span className="muted" style={{ fontSize: 12.5 }}>
                          ({dayLogs.length}건)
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
                              <th>저장소</th>
                              <th>구분</th>
                              <th>유별</th>
                              <th>제품명</th>
                              <th>변동 수량</th>
                              <th>환산 용량(L)</th>
                              <th>변경 후 재고</th>
                              <th>사유 / 비고</th>
                              <th>담당자</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dayLogs.map((lg) => {
                              const isIn = lg.delta_liters > 0;
                              const isOut = lg.delta_liters < 0;
                              return (
                                <tr key={lg.id}>
                                  <td>{lg.plant_name.replace(" 옥외저장소", "")}</td>
                                  <td>
                                    <span
                                      className="pill"
                                      style={{
                                        background:
                                          lg.change_type === "입고"
                                            ? "#dcfce7"
                                            : lg.change_type === "출고"
                                            ? "#fee2e2"
                                            : "#e0f2fe",
                                        color:
                                          lg.change_type === "입고"
                                            ? "#15803d"
                                            : lg.change_type === "출고"
                                            ? "#dc2626"
                                            : "#0369a1",
                                      }}
                                    >
                                      {lg.change_type}
                                    </span>
                                  </td>
                                  <td>{lg.hazard_class}</td>
                                  <td>
                                    <b>{lg.product_name}</b>
                                  </td>
                                  <td
                                    style={{
                                      fontWeight: 700,
                                      color: isIn
                                        ? "#15803d"
                                        : isOut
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
                                      color: isIn
                                        ? "#15803d"
                                        : isOut
                                        ? "#dc2626"
                                        : "#334155",
                                    }}
                                  >
                                    {lg.delta_liters > 0
                                      ? `+${Number(lg.delta_liters).toLocaleString()}L`
                                      : `${Number(lg.delta_liters).toLocaleString()}L`}
                                  </td>
                                  <td>
                                    {Number(lg.after_units)}
                                    {lg.container_unit} (
                                    {Number(lg.after_liters).toLocaleString()}L)
                                  </td>
                                  <td>{lg.memo || "-"}</td>
                                  <td>{lg.actor_name || "-"}</td>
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
              <h3 style={{ margin: 0 }}>위험물(유류) 입·출고 등록</h3>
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
              </div>

              <div className="field">
                <label>옥외저장소 선택</label>
                <select
                  className="input"
                  value={txPlant}
                  onChange={(e) => setTxPlant(e.target.value)}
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
                {(["입고", "출고", "실사조정"] as const).map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    className={txType === tp ? "btn" : "btn secondary"}
                    style={{ flex: 1 }}
                    onClick={() => {
                      setTxType(tp);
                      setTxUnits(tp === "실사조정" ? String(prevUnitsNum) : "");
                    }}
                  >
                    {tp}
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

            {selectedTxProduct && (
              <div className="field" style={{ marginTop: 10 }}>
                <label>
                  {txType === "입고"
                    ? `입고 수량 (${selectedTxProduct.container_unit})`
                    : txType === "출고"
                    ? `출고 수량 (${selectedTxProduct.container_unit})`
                    : `실사 후 최종 보유 수량 (${selectedTxProduct.container_unit})`}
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
                    background: limitCheckInfo.exceeded ? "#fef2f2" : "#f0fdf4",
                    border: `1px solid ${
                      limitCheckInfo.exceeded ? "#fca5a5" : "#bbf7d0"
                    }`,
                    fontSize: 13,
                    lineHeight: 1.55,
                  }}
                >
                  <div>
                    자동 환산 용량:{" "}
                    <b>
                      {calcDeltaLiters.toLocaleString()} L
                    </b>{" "}
                    ({validUnitsNum}
                    {selectedTxProduct.container_unit} ×{" "}
                    {selectedTxProduct.liters_per_unit}L)
                  </div>
                  <div>
                    반영 후 품목 재고:{" "}
                    <b>
                      {previewAfterUnits}
                      {selectedTxProduct.container_unit} (
                      {previewAfterLiters.toLocaleString()} L)
                    </b>
                  </div>
                  {limitCheckInfo.exceeded && limitCheckInfo.limit !== null && (
                    <div style={{ color: "#dc2626", fontWeight: 700, marginTop: 4 }}>
                      ⚠️ 지정수량 한도({limitCheckInfo.limit.toLocaleString()}L)를 초과합니다! (예상 합계:{" "}
                      {limitCheckInfo.nextCategoryLiters.toLocaleString()}L)
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="field" style={{ marginTop: 10 }}>
              <label>사유 / 비고 (선택)</label>
              <input
                className="input"
                placeholder="예: 1공장 도장라인 출고, 정기 납품 입고"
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
                {savingTx ? "저장 중..." : "재고 최신화 반영"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 모달 2: [⚙️ 제품별 용량] 관리 */}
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
                  제품 이름과 1드럼(또는 1통·1캔)당 리터(L) 용량을 등록해 두면 입·출고 시 자동 계산됩니다.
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

            {/* 새 제품 추가 폼 */}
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

            {/* 등록된 제품 목록 */}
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

      {/* 모달 3: 담당자·관리자 로그인 */}
      {showLoginModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div className="card" style={{ width: "100%", maxWidth: 420, background: "#fff" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <h3 style={{ margin: 0 }}>위험물 재고 관리 로그인</h3>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowLoginModal(false)}
              >
                닫기
              </button>
            </div>
            <p className="muted" style={{ fontSize: 13, marginBottom: 14 }}>
              지정된 위험물 담당자 또는 통합 관리자 계정으로 로그인해 주세요.
            </p>
            <div className="field">
              <label>아이디 (또는 이메일)</label>
              <input
                className="input"
                placeholder="예: hazmat"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                autoFocus
              />
            </div>
            <div className="field">
              <label>비밀번호</label>
              <input
                type="password"
                className="input"
                placeholder="비밀번호 입력"
                value={loginPw}
                onChange={(e) => setLoginPw(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleLogin();
                }}
              />
            </div>
            {loginErr && (
              <p style={{ color: "#dc2626", fontSize: 13, marginTop: 8 }}>{loginErr}</p>
            )}
            <button
              type="button"
              className="btn"
              style={{ width: "100%", marginTop: 12 }}
              onClick={handleLogin}
              disabled={loggingIn}
            >
              {loggingIn ? "로그인 확인 중..." : "로그인"}
            </button>
          </div>
        </div>
      )}

      {/* 모달 4: 비밀번호 변경 */}
      {showPwModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div className="card" style={{ width: "100%", maxWidth: 400, background: "#fff" }}>
            <h3 style={{ marginTop: 0 }}>비밀번호 변경</h3>
            <div className="field">
              <label>새 비밀번호 (6자 이상)</label>
              <input
                type="password"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label>새 비밀번호 확인</label>
              <input
                type="password"
                className="input"
                value={newPasswordConfirm}
                onChange={(e) => setNewPasswordConfirm(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button
                type="button"
                className="btn secondary"
                style={{ flex: 1 }}
                onClick={() => setShowPwModal(false)}
              >
                취소
              </button>
              <button
                type="button"
                className="btn"
                style={{ flex: 1 }}
                onClick={handleChangePassword}
                disabled={savingPw}
              >
                {savingPw ? "변경 중..." : "변경 저장"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}