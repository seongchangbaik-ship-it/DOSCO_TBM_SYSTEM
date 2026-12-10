"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

type EduTypeKey = "신규" | "정기" | "특별" | "관리감독자" | "MSDS";

type SpecialWorkItem = {
  code: string;
  label: string;
  shortTag: string;
  isMajor: boolean;
  workDesc: string;
  appliedTrades: string;
  legalContents: string[];
};

type AttendeeItem = {
  id: string;
  name: string;
  role: string;
  birthOrPhone: string;
  signDataUrl: string;
};

type HazmatProductSimple = {
  id: string;
  product_name: string;
  hazard_class: string;
  container_unit: string;
  liters_per_unit: number;
};

const PARTNER_COMPANIES = [
  { name: "성한건설(주)", ceo: "김성한", trade: "토목·흙막이·관로 공사" },
  { name: "(주)동아기공", ceo: "박진수", trade: "철강·조관 설비 정비" },
  { name: "대광산업(주)", ceo: "이대광", trade: "도장·방청 및 유류 취급" },
  { name: "한빛설비(주)", ceo: "최한빛", trade: "전기·배관·용접 공사" },
  { name: "직접입력", ceo: "", trade: "" },
] as const;

const EDU_TYPE_META: Record<
  EduTypeKey,
  {
    title: string;
    legalBasis: string;
    recommendedHours: string;
    defaultDuration: string;
    baseContents: string[];
  }
> = {
  신규: {
    title: "신규 안전보건교육",
    legalBasis: "산업안전보건법 제29조 제2항 · 시행규칙 별표 5 (채용 시 / 일용근로자 교육)",
    recommendedHours: "일용근로자 1시간 이상 / 상용·채용 시 8시간 이상",
    defaultDuration: "08:00 ~ 09:00 (1시간)",
    baseContents: [
      "산업안전 및 사고 예방에 관한 사항 (현장 3대 핵심 안전수칙 및 아차사고 예방)",
      "산업보건 및 직업병 예방에 관한 사항 (근골격계 질환 예방 및 건강관리)",
      "위험성평가에 관한 사항 (작업 전 TBM 위험요인 발굴 및 안전대책 공유)",
      "건강증진 및 질병 예방에 관한 사항 (작업 전 음주·혈압·건강상태 확인)",
      "유해·위험 작업환경 관리에 관한 사항 (정리정돈 및 통로·개구부 안전조치)",
      "산업안전보건법 및 일반관리에 관한 사항 (작업중지권 행사 및 비상대피 요령)",
      "직무스트레스 예방 및 관리에 관한 사항",
      "직장 내 괴롭힘, 고객의 폭언 등으로 인한 건강장해 예방 및 관리에 관한 사항",
    ],
  },
  정기: {
    title: "정기 안전보건교육",
    legalBasis: "산업안전보건법 제29조 제1항 · 시행규칙 별표 5 (근로자 정기교육)",
    recommendedHours: "사무직 외 근로자 매분기 6시간 이상 (월 2시간 분할 실시 권장)",
    defaultDuration: "08:00 ~ 10:00 (2시간)",
    baseContents: [
      "산업안전 및 사고 예방에 관한 사항 (최근 동종 업종 재해사례 및 재발방지 대책)",
      "산업보건 및 직업병 예방에 관한 사항 (소음·분진·유기용제 노출 저감 및 보호구 착용)",
      "위험성평가에 관한 사항 (금주 주요 공정별 유해·위험요인 및 감소대책 이행 점검)",
      "건강증진 및 질병 예방에 관한 사항 (뇌·심혈관계 질환 예방 및 스트레칭 실시)",
      "유해·위험 작업환경 관리에 관한 사항 (가설통로·비계·전기설비 접지 및 누전차단기 점검)",
      "산업안전보건법 및 일반관리에 관한 사항 (안전작업허가서(PTW) 준수 및 임의작업 금지)",
    ],
  },
  특별: {
    title: "특별 안전보건교육",
    legalBasis: "산업안전보건법 제29조 제3항 · 시행규칙 별표 5 (유해·위험작업 특별교육)",
    recommendedHours: "일용직 2시간(타워신호 8h) / 일반 16시간 (최초 4h 이상 실시 후 3개월 내 분할)",
    defaultDuration: "08:00 ~ 10:00 (2시간)",
    baseContents: [
      "작업 전 안전점검표(Checklist) 작성 및 개인보호구(안전모·안전대·안전화) 착용 상태 확인",
      "유해·위험작업 사전 허가(PTW) 승인 확인 및 신호수·감시인 배치 기준 준수",
      "비상상황(붕괴·협착·화재·질식) 발생 시 즉각 작업중지 및 대피·보고 체계 숙지",
    ],
  },
  관리감독자: {
    title: "관리감독자 안전보건교육",
    legalBasis: "산업안전보건법 제29조 제1항 · 시행규칙 별표 5 (관리감독자 정기교육)",
    recommendedHours: "연간 16시간 이상",
    defaultDuration: "13:00 ~ 17:00 (4시간)",
    baseContents: [
      "공정안전관리 및 유해·위험 방지계획에 관한 사항 (현장 관리감독자 직무와 책임)",
      "산업안전·보건법령 및 표준안전작업지도에 관한 사항 (작업 전 TBM 주도 요령)",
      "관리감독자의 역할과 임무에 관한 사항 (불안전한 상태·행동 즉시 시정조치)",
      "유해·위험 작업환경 관리 및 위험성평가 실무에 관한 사항",
      "현장 안전점검 및 비상시 응급조치·초동대응 지휘에 관한 사항",
    ],
  },
  MSDS: {
    title: "MSDS (물질안전보건자료) 교육",
    legalBasis: "산업안전보건법 제114조 · 시행규칙 제169조 (취급 화학물질 유해성·위험성 교육)",
    recommendedHours: "신규 취급·변경 시 및 정기 교육 병행 (1시간 이상 권장)",
    defaultDuration: "08:00 ~ 09:00 (1시간)",
    baseContents: [
      "대상 화학물질의 명칭(또는 제품명) 및 유해성·위험성 분류(인화성 액체·독성 등)",
      "안전 및 보건상의 취급주의 사항 (화기엄금, 정전기 방지, 환기장치 가동 기준)",
      "환경에 미치는 영향 및 누출 시 방제·흡착포 처리 요령",
      "물질안전보건자료(MSDS) 현장 게시 위치 및 경고표지(그림문자) 읽는 법",
      "긴급상황 발생 시 대처방법과 응급조치 요령 (세안설비·소화기 위치 및 119 신고)",
    ],
  },
};

const SPECIAL_WORK_ITEMS: SpecialWorkItem[] = [
  {
    code: "제19호",
    label: "굴착면의 높이가 2미터 이상이 되는 지반 굴착(터널 및 수직갱 외의 갱 굴착은 제외한다)작업",
    shortTag: "제19호 · 2m↑ 지반굴착",
    isMajor: true,
    workDesc: "굴착면의 높이가 2미터 이상이 되는 지반 굴착(터널 및 수직갱 외의 갱 굴착은 제외한다)작업",
    appliedTrades: "아파트·공장 터파기·사면 굴착·관로 트렌치 굴착",
    legalContents: [
      "지반의 형태·구조 및 굴착 요령에 관한 사항",
      "지반의 붕괴재해 예방에 관한 사항",
      "붕괴 방지용 구조물 설치 및 작업방법에 관한 사항",
      "보호구의 종류 및 사용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
  },
  {
    code: "제20호",
    label: "흙막이 지보공의 보강 또는 동바리를 설치하거나 해체하는 작업",
    shortTag: "제20호 · 흙막이 지보공",
    isMajor: true,
    workDesc: "흙막이 지보공의 보강 또는 동바리를 설치하거나 해체하는 작업",
    appliedTrades: "CIP·Sheet Pile·SCW·띠장·버팀보(Strut) 설치 및 해체",
    legalContents: [
      "작업의 순서 및 방법에 관한 사항",
      "부재의 구조·재질 및 변형·부식 유무 점검에 관한 사항",
      "기구 및 공구의 점검 및 정비에 관한 사항",
      "붕괴·낙하 재해 예방 및 작업지휘자 배치에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
  },
  {
    code: "제14호",
    label: "1톤 이상의 크레인을 사용하는 작업 또는 1톤 이하의 크레인 또는 호이스트를 5대 이상 보유한 사업장에서 해당 기계로 하는 작업",
    shortTag: "제14호 · 1톤↑ 크레인",
    isMajor: true,
    workDesc: "1톤 이상의 크레인을 사용하는 작업 또는 5대 이상 호이스트 사용 작업",
    appliedTrades: "이동식 크레인·천장크레인 양중 및 줄걸이(슬링벨트·샤클) 작업",
    legalContents: [
      "방호장치의 종류, 기능 및 취급에 관한 사항",
      "걸고리·와이어로프 및 특수 부속품 등의 점검에 관한 사항",
      "화물의 취급 및 안전작업방법에 관한 사항",
      "신호방법 및 공동작업에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
  },
  {
    code: "제34호",
    label: "밀폐공간(산소결핍, 유해가스 노출 위험 장소)에서의 작업",
    shortTag: "제34호 · 밀폐공간",
    isMajor: true,
    workDesc: "맨홀·피트·탱크·집수정·관로 내부 등 산소결핍 및 유해가스 위험 밀폐공간 작업",
    appliedTrades: "맨홀·집수정·지하피트·저장탱크 내부 청소 및 보수 작업",
    legalContents: [
      "산소농도 측정 및 작업환경에 관한 사항 (산소 18~23.5%, 황화수소·일산화탄소 측정)",
      "사고 시의 응급처치 및 비상 시 구출에 관한 사항",
      "보호구 착용 및 사용방법에 관한 사항 (송기마스크·공기호흡기·구명밧줄)",
      "작업의 시작 전과 작업 중의 환기에 관한 사항 (급·배기 환기팬 연속 가동)",
      "감시인 배치 및 출입인원 점검에 관한 사항",
    ],
  },
  {
    code: "제25호",
    label: "거푸집 동바리의 조립 또는 해체 작업",
    shortTag: "제25호 · 거푸집 동바리",
    isMajor: true,
    workDesc: "거푸집 동바리의 조립 또는 해체 작업",
    appliedTrades: "시스템 동바리·파이프 서포트·슬래브 및 기초 거푸집 작업",
    legalContents: [
      "동바리의 조립방법 및 작업 절차에 관한 사항",
      "조립재료의 취급방법 및 설치기준에 관한 사항 (수평연결재·가새·깔판 설치)",
      "조립 해체 시의 사고 예방에 관한 사항 (상·하부 동시 작업 금지)",
      "보호구 착용 및 점검에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
  },
  {
    code: "제38호",
    label: "가연물이 있는 장소에서 하는 화재위험작업(용접·용단·연삭 등 불꽃 발생 작업)",
    shortTag: "제38호 · 화재위험작업",
    isMajor: true,
    workDesc: "가연물이 있는 장소에서 하는 화재위험작업",
    appliedTrades: "아크용접·가스절단·그라인더 연삭 및 유류·도료 인접 화기작업",
    legalContents: [
      "작업준비 및 작업절차에 관한 사항 (화기작업 허가서 발급 및 가연물 격리)",
      "화재예방 및 소화기구 비치·사용법에 관한 사항 (불티비산방지포·소화기 2대 이상)",
      "화재감시자 지정·배치 및 작업 종료 후 잔불 확인에 관한 사항",
      "가스 등 농도 측정 및 환기에 관한 사항",
      "보호구 착용 및 비상시 대피 요령에 관한 사항",
    ],
  },
  {
    code: "제2호",
    label: "아세틸렌 용접장치 또는 가스집합 용접장치를 사용하는 금속의 용접·용단 또는 가열작업",
    shortTag: "제2호 · 가스용접·용단",
    isMajor: true,
    workDesc: "아세틸렌 또는 가스집합 용접장치를 사용하는 금속의 용접·용단·가열작업",
    appliedTrades: "LPG·산소·아세틸렌 가스 절단 및 배관 용접 작업",
    legalContents: [
      "용접 흄(Fume)·분진 및 유해광선 등의 유해성에 관한 사항",
      "가스용기·압력조정기·호스 및 역화방지기 취급과 점검에 관한 사항",
      "작업방법·순서 및 응급처치에 관한 사항",
      "안전기 및 보호구(차광보안경·용접장갑·방진마스크) 취급에 관한 사항",
      "화재 예방 및 소화기구 취급에 관한 사항",
    ],
  },
  {
    code: "제18호",
    label: "콘크리트 파쇄기를 사용하여 하는 파쇄작업(2미터 이상인 구축물의 파쇄작업만 해당)",
    shortTag: "제18호 · 콘크리트 파쇄기",
    isMajor: true,
    workDesc: "콘크리트 파쇄기를 사용하여 하는 2미터 이상 구축물 파쇄작업",
    appliedTrades: "브레이커·압쇄기 이용 기초·옹벽·구조물 해체 및 파쇄 작업",
    legalContents: [
      "콘크리트 파쇄기의 운전에 관한 사항",
      "파쇄기의 점검 및 정비에 관한 사항",
      "파쇄물의 비산 방지 및 출입금지 구역 설정에 관한 사항",
      "소음·진동 저감 및 보호구 착용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
  },
  {
    code: "제5호",
    label: "고소작업대(시저형·굴절형·차량탑재형)를 설치·이동·조작하는 작업",
    shortTag: "제5호 · 고소작업대",
    isMajor: false,
    workDesc: "고소작업대를 설치·이동·조작하는 고소 작업",
    appliedTrades: "배관·덕트·조명·도장 및 상부 구조물 보수 작업",
    legalContents: [
      "고소작업대의 구조 및 과상승방지장치·비상정지장치 점검에 관한 사항",
      "안전대(2중 죔줄) 체결 및 작업대 난간 이탈·발판 사용 금지에 관한 사항",
      "지반 상태 확인 및 이동 시 전도 예방에 관한 사항",
      "유도자 배치 및 가공전선 접촉 예방에 관한 사항",
    ],
  },
  {
    code: "제33호",
    label: "단위화물의 무게가 100킬로그램 이상인 화물을 싣거나 내리는 작업",
    shortTag: "제33호 · 중량물 취급",
    isMajor: false,
    workDesc: "단위화물 100kg 이상 중량물 상·하차 및 운반 작업",
    appliedTrades: "강관·코일·드럼통 및 중량 자재 상·하차·적재 작업",
    legalContents: [
      "운반용 기계·기구의 선정 및 점검에 관한 사항",
      "작업순서 및 화물 붕괴·낙하 방지(받침목·고임목·결속)에 관한 사항",
      "신호방법 및 협착 방지 안전거리 확보에 관한 사항",
      "보호구 착용 및 근골격계 질환 예방에 관한 사항",
    ],
  },
];

function getSeasonalRiskGuide(dateStr: string): {
  monthLabel: string;
  slogan: string;
  title: string;
  bullets: string[];
} {
  const parts = (dateStr || "").split("-");
  const monthNum = Number(parts[1]) || new Date().getMonth() + 1;
  const mLabel = `${monthNum}월`;

  if (monthNum === 12 || monthNum === 1 || monthNum === 2) {
    return {
      monthLabel: mLabel,
      slogan: "공기보다 생명! 장비 예열 철저! 무재해 동절기 완성! 안전! 안전! 안전!",
      title: `[${mLabel} 동절기·한파 연계 위험요인 (결빙 및 연말·연초 마무리 대응)]`,
      bullets: [
        "한파 시 건설기계·지게차 미예열 운행 및 유압호스 파열·제동 불량: 작업 전 10~15분 충분한 엔진·유압 예열 및 무부하 작동 테스트, 브레이크·타이어·유압호스 누유 사전 점검",
        "노면 결빙·서리 및 조기 일몰 시야 불량: 작업 전 통로·발판 제빙(염화칼슘·모래 살포) 및 조도 75~150lux 이상 확보, 이동식 투광기·반사조끼 착용",
        "무리한 공기 단축 및 상·하부 공정 중첩 금지: 고위험 작업 PTW 사전 승인 의무화 및 상·하부 동시 작업 원칙 금지(시간·공간 분리)",
        "밀폐·보온 양생 공간 갈탄·화기 사용 시 일산화탄소 중독 및 화재 예방: 유해가스 측정·강제환기 및 소화기 비치",
      ],
    };
  }
  if (monthNum === 3 || monthNum === 4) {
    return {
      monthLabel: mLabel,
      slogan: "해빙기 지반 점검 철저! 기본과 원칙 준수로 무재해 달성! 안전! 안전! 안전!",
      title: `[${mLabel} 해빙기·춘계 연계 위험요인 (지반 이완 및 굴착면 붕괴 대응)]`,
      bullets: [
        "동결 지반 융해로 인한 굴착 사면·옹벽·흙막이 지보공 변형 및 붕괴 위험: 작업 전 사면 균열·용수·배수로 상태 집중 점검",
        "연약 지반 위 크레인·고소작업대·지게차 전도 예방: 아웃트리거 최대 확장 및 철판·깔목 보강 철저",
        "춘곤증 및 신규 투입 근로자 증가에 따른 불안전 행동 예방: 작업 전 TBM 구호 제창 및 2인 1조 작업 준수",
      ],
    };
  }
  if (monthNum === 5 || monthNum === 6) {
    return {
      monthLabel: mLabel,
      slogan: "장마 전 배수·감전 완벽 차단! 안전보호구 100% 착용! 안전! 안전! 안전!",
      title: `[${mLabel} 우기 대비 및 초여름 연계 위험요인 (감전·침수 예방)]`,
      bullets: [
        "강우·습윤 상태에서의 용접기·전동공구·가설분전반 누전 및 감전 사고 예방: 누전차단기 작동 시험 및 절연장갑 착용",
        "집중호우 대비 트렌치·지하피트 양수기 가동 상태 확인 및 사면 비닐 보양·배수로 정비",
        "기온 상승에 따른 보호구 임의 탈착 금지: 안전모 턱끈·안전대 고리 체결 상태 상호 확인",
      ],
    };
  }
  if (monthNum === 7 || monthNum === 8) {
    return {
      monthLabel: mLabel,
      slogan: "물·그늘·휴식 3대 수칙 준수! 폭염·질식사고 제로화! 안전! 안전! 안전!",
      title: `[${mLabel} 혹서기·장마철 연계 위험요인 (온열질환 및 밀폐공간 질식 대응)]`,
      bullets: [
        "폭염특보 발령 시 3대 기본수칙(물·그늘·휴식) 준수: 시원한 식수·식염포도당 상시 비치 및 체감온도 33℃ 이상 시 매시간 휴식 부여",
        "고온 다습 환경에서의 맨홀·피트·탱크 내 황화수소·메탄 발생 급증: 밀폐공간 출입 전 산소·유해가스 농도 측정 및 연속 환기",
        "태풍·돌풍 대비 자재 결속, 가설울타리·타워크레인·크레인 붐 고정 상태 사전 점검",
      ],
    };
  }
  return {
    monthLabel: mLabel,
    slogan: "추락·화재·협착 3대 재해 근절! 확인하고 또 확인하자! 안전! 안전! 안전!",
    title: `[${mLabel} 추계·건조기 연계 위험요인 (고소 추락 및 화재 예방)]`,
    bullets: [
      "건조한 날씨 및 강풍 시 용접·용단 불티 비산 화재 예방: 불티비산방지포 설치, 가연물 제거, 화재감시자 배치 및 소화기 비치",
      "개구부·단부·고소작업 시 추락 재해 예방: 안전난간·추락방호망 설치 및 안전대 부착설비 고리 체결 철저",
      "일교차 확대에 따른 혈압 상승 및 피로 누적 관리: 작업 전 스트레칭 및 건강상태 문진 실시",
    ],
  };
}

function getTodayYmd() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function resizeImageToDataUrl(file: File, maxWidth = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("파일을 읽을 수 없습니다."));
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
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function SignaturePadBox({
  value,
  onChange,
  height = 110,
  placeholder = "마우스 또는 손가락으로 서명해 주세요",
}: {
  value: string;
  onChange: (dataUrl: string) => void;
  height?: number;
  placeholder?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(260, Math.round(rect.width * dpr));
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "#0f172a";

    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, rect.width, height);
        ctx.drawImage(img, 0, 0, rect.width, height);
      };
      img.src = value;
    } else {
      ctx.clearRect(0, 0, rect.width, height);
      hasStrokeRef.current = false;
    }
  }, [height, value]);

  function getPos(e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      const t = e.touches[0] || e.changedTouches[0];
      return { x: t.clientX - rect.left, y: t.clientY - rect.top };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function startDraw(e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    drawingRef.current = true;
    hasStrokeRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function moveDraw(e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function endDraw() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) return;
    onChange(canvas.toDataURL("image/png"));
  }

  function clearPad() {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    hasStrokeRef.current = false;
    onChange("");
  }

  return (
    <div>
      <div
        style={{
          position: "relative",
          border: "1.5px dashed #94a3b8",
          borderRadius: 8,
          background: "#fff",
          overflow: "hidden",
        }}
      >
        {!value && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#94a3b8",
              fontSize: 12.5,
              pointerEvents: "none",
            }}
          >
            {placeholder}
          </div>
        )}
        <canvas
          ref={canvasRef}
          style={{
            width: "100%",
            height,
            display: "block",
            touchAction: "none",
            cursor: "crosshair",
          }}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={moveDraw}
          onTouchEnd={endDraw}
        />
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
        <button
          type="button"
          className="btn secondary"
          style={{ padding: "3px 10px", fontSize: 12 }}
          onClick={clearPad}
        >
          서명 지우기
        </button>
      </div>
    </div>
  );
}

export default function SafetyLegalEducationPage() {
  // 관리자 인증 상태 (구축 중 관리자 전용)
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [adminLabel, setAdminLabel] = useState("");
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // 상단 보기 옵션
  const [largeFont, setLargeFont] = useState(false);

  // 1. 협력업체 및 교육 기본정보
  const [partnerSelect, setPartnerSelect] = useState<string>("성한건설(주)");
  const [customPartnerName, setCustomPartnerName] = useState<string>("");
  const [eduDate, setEduDate] = useState<string>(() => getTodayYmd());
  const [eduDuration, setEduDuration] = useState<string>(
    EDU_TYPE_META["특별"].defaultDuration
  );
  const [eduPlace, setEduPlace] = useState<string>("협력사 현장 안전교육장 (TBM 구역)");
  const [instructorName, setInstructorName] = useState<string>("김성한");
  const [instructorRole, setInstructorRole] = useState<string>("대표이사 / 안전보건관리책임자");

  // 2. 교육 구분 선택 (법정 5종)
  const [eduType, setEduType] = useState<EduTypeKey>("특별");

  // 3. 특별교육 대상 작업 선택
  const [specialSearch, setSpecialSearch] = useState<string>("");
  const [onlyMajorSpecial, setOnlyMajorSpecial] = useState<boolean>(false);
  const [selectedSpecialCode, setSelectedSpecialCode] = useState<string>("제19호");

  // MSDS 교육용 제품 목록 (기존 옥외저장소 위험물 마스터 연동)
  const [hazmatProducts, setHazmatProducts] = useState<HazmatProductSimple[]>([]);
  const [selectedMsdsNames, setSelectedMsdsNames] = useState<string[]>([
    "동원켐 페인트 (DWC-131)",
    "BW RUSTOP P-325S",
    "TECTYL HP 380HF",
  ]);

  // 4. 계절 위험요인 및 TBM 특이사항 메모
  const [includeSeasonalGuide, setIncludeSeasonalGuide] = useState<boolean>(true);
  const [customSlogan, setCustomSlogan] = useState<string>("");
  const [customTbmNote, setCustomTbmNote] = useState<string>(
    "작업 전 안전모 턱끈·개인보호구 착용 및 위험요인 상호 확인 완료."
  );

  // 5. 현장 사진 2매
  const [photo1Url, setPhoto1Url] = useState<string>("");
  const [photo2Url, setPhoto2Url] = useState<string>("");

  // 6. 강사 서명 및 참석 근로자 명단·서명
  const [instructorSignUrl, setInstructorSignUrl] = useState<string>("");
  const [attendees, setAttendees] = useState<AttendeeItem[]>([
    {
      id: "att-1",
      name: "김철수",
      role: "반장 / 굴착",
      birthOrPhone: "780512",
      signDataUrl: "",
    },
    {
      id: "att-2",
      name: "박영호",
      role: "형틀·지보공",
      birthOrPhone: "831104",
      signDataUrl: "",
    },
    {
      id: "att-3",
      name: "이민재",
      role: "신호수·보조",
      birthOrPhone: "910219",
      signDataUrl: "",
    },
  ]);
  const [newAttName, setNewAttName] = useState("");
  const [newAttRole, setNewAttRole] = useState("");
  const [newAttBirth, setNewAttBirth] = useState("");
  const [signingAttendeeId, setSigningAttendeeId] = useState<string | null>(null);

  useEffect(() => {
    async function verifyAdmin() {
      if (!configured) {
        setCheckingAuth(false);
        return;
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setCanManage(false);
        setCheckingAuth(false);
        return;
      }

      const [tbmRes, hazRes] = await Promise.all([
        supabase
          .from("tbm_admins")
          .select("user_id")
          .eq("user_id", session.user.id)
          .maybeSingle(),
        supabase
          .from("hazmat_admins")
          .select("user_id, manager_name")
          .eq("user_id", session.user.id)
          .maybeSingle(),
      ]);

      if (tbmRes.data || hazRes.data) {
        setCanManage(true);
        setAdminLabel(
          tbmRes.data ? "통합 관리자" : hazRes.data?.manager_name || "관리자"
        );
      } else {
        setCanManage(false);
        setLoginErr("현재 구축 중인 메뉴로 관리자 계정만 접근할 수 있습니다.");
      }
      setCheckingAuth(false);
    }

    verifyAdmin();
  }, []);

  useEffect(() => {
    if (!canManage || !configured) return;
    supabase
      .from("hazmat_products")
      .select("id, product_name, hazard_class, container_unit, liters_per_unit")
      .order("sort_order", { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) {
          setHazmatProducts(data as HazmatProductSimple[]);
        }
      });
  }, [canManage]);

  async function handleLogin() {
    setLoginErr("");
    const trimmed = loginId.trim();
    if (!trimmed || !loginPw) {
      setLoginErr("관리자 아이디(또는 이메일)와 비밀번호를 입력해 주세요.");
      return;
    }
    const resolvedEmail = trimmed.includes("@")
      ? trimmed
      : `${trimmed}@dosco.co.kr`;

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

    const [tbmRes, hazRes] = await Promise.all([
      supabase
        .from("tbm_admins")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle(),
      supabase
        .from("hazmat_admins")
        .select("user_id, manager_name")
        .eq("user_id", data.user.id)
        .maybeSingle(),
    ]);

    setLoggingIn(false);
    if (!tbmRes.data && !hazRes.data) {
      await supabase.auth.signOut();
      setLoginErr("관리자 권한이 등록되지 않은 계정입니다.");
      return;
    }

    setCanManage(true);
    setAdminLabel(
      tbmRes.data ? "통합 관리자" : hazRes.data?.manager_name || "관리자"
    );
    setLoginId("");
    setLoginPw("");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setCanManage(false);
    setAdminLabel("");
  }

  function handleSelectPartner(nextPartner: string) {
    setPartnerSelect(nextPartner);
    const found = PARTNER_COMPANIES.find((c) => c.name === nextPartner);
    if (found && found.name !== "직접입력") {
      setInstructorName(found.ceo);
      setCustomPartnerName("");
    }
  }

  function handleChangeEduType(nextType: EduTypeKey) {
    setEduType(nextType);
    setEduDuration(EDU_TYPE_META[nextType].defaultDuration);
  }

  async function handlePhotoUpload(
    slot: 1 | 2,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 1000);
      if (slot === 1) setPhoto1Url(dataUrl);
      else setPhoto2Url(dataUrl);
    } catch {
      alert("사진을 불러오는 중 오류가 발생했습니다.");
    } finally {
      e.target.value = "";
    }
  }

  function addAttendee() {
    if (!newAttName.trim()) {
      alert("참석 근로자 성명을 입력해 주세요.");
      return;
    }
    setAttendees((prev) => [
      ...prev,
      {
        id: `att-${Date.now()}`,
        name: newAttName.trim(),
        role: newAttRole.trim() || "작업원",
        birthOrPhone: newAttBirth.trim() || "-",
        signDataUrl: "",
      },
    ]);
    setNewAttName("");
    setNewAttRole("");
    setNewAttBirth("");
  }

  function removeAttendee(id: string) {
    setAttendees((prev) => prev.filter((a) => a.id !== id));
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
        <div className="card">안전보건 법정교육 관리자 권한 확인 중...</div>
      </main>
    );
  }

  if (!canManage) {
    return (
      <main className="shell" style={{ maxWidth: 460, paddingTop: 60 }}>
        <div className="card">
          <div className="brand">DOSCO SAFETY EDUCATION</div>
          <h1>안전보건 법정교육 (관리자 전용)</h1>
          <p className="muted" style={{ fontSize: 13.5, marginBottom: 16 }}>
            현재 시스템 구축·검수 단계로 관리자 계정 로그인 후 이용하실 수 있습니다.
          </p>

          <div className="field">
            <label>관리자 아이디 (또는 이메일)</label>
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
            {loggingIn ? "로그인 확인 중..." : "관리자 로그인"}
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

  const resolvedCompanyName =
    partnerSelect === "직접입력"
      ? customPartnerName.trim() || "협력업체명 미입력"
      : partnerSelect;

  const currentMeta = EDU_TYPE_META[eduType];
  const seasonalGuide = getSeasonalRiskGuide(eduDate);
  const activeSlogan = customSlogan.trim() || seasonalGuide.slogan;

  const filteredSpecialList = SPECIAL_WORK_ITEMS.filter((item) => {
    if (onlyMajorSpecial && !item.isMajor) return false;
    const q = specialSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.code.toLowerCase().includes(q) ||
      item.label.toLowerCase().includes(q) ||
      item.shortTag.toLowerCase().includes(q) ||
      item.appliedTrades.toLowerCase().includes(q)
    );
  });

  const selectedSpecialItem =
    SPECIAL_WORK_ITEMS.find((item) => item.code === selectedSpecialCode) ||
    SPECIAL_WORK_ITEMS[0];

  const generatedDocSubject =
    eduType === "특별"
      ? `[${seasonalGuide.monthLabel}] 특별 안전보건교육 - ${selectedSpecialItem.code} (${selectedSpecialItem.appliedTrades})`
      : eduType === "MSDS"
      ? `[${seasonalGuide.monthLabel}] MSDS 물질안전보건자료 교육 (${
          selectedMsdsNames.length > 0
            ? `${selectedMsdsNames[0]}${
                selectedMsdsNames.length > 1
                  ? ` 외 ${selectedMsdsNames.length - 1}종`
                  : ""
              }`
            : "취급 유해·위험물질"
        })`
      : `[${seasonalGuide.monthLabel}] ${currentMeta.title} (${resolvedCompanyName})`;

  const attachedPhotoCount = (photo1Url ? 1 : 0) + (photo2Url ? 1 : 0);
  const signingAttendee =
    attendees.find((a) => a.id === signingAttendeeId) || null;
  const baseFontScale = largeFont ? 1.12 : 1;

  return (
    <div style={{ fontSize: `${baseFontScale}rem` }}>
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #fff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .edu-workspace {
            display: block !important;
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .a4-sheet {
            box-shadow: none !important;
            border: none !important;
            width: 100% !important;
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }
        }
      `}</style>

      {/* 상단 시스템 바 */}
      <header
        className="no-print"
        style={{
          background: "#0f172a",
          color: "#fff",
          padding: "12px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          borderBottom: "1px solid #1e293b",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 22 }}>⛑️</span>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <b style={{ fontSize: 16 }}>
                동아스틸 · 협력사 안전보건 법정교육 일지 자동 생성 시스템
              </b>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: "2px 9px",
                  borderRadius: 999,
                  background: "#1e3a8a",
                  color: "#93c5fd",
                  border: "1px solid #3b82f6",
                }}
              >
                관리자 구축 모드 ({adminLabel})
              </span>
            </div>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>
              산업안전보건법 제29조·제114조 기준 자동 매칭 · 현장 사진 및 전자서명 · A4 즉시 출력
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn secondary"
            style={{
              background: largeFont ? "#f59e0b" : "#1e293b",
              color: largeFont ? "#0f172a" : "#e2e8f0",
              borderColor: largeFont ? "#f59e0b" : "#334155",
              fontWeight: 700,
              fontSize: 13,
            }}
            onClick={() => setLargeFont((v) => !v)}
          >
            🔍 큰 글씨 {largeFont ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className="btn"
            style={{
              background: "#0284c7",
              borderColor: "#0284c7",
              fontWeight: 700,
              fontSize: 13.5,
            }}
            onClick={() => window.print()}
          >
            🖨️ A4 인쇄 / PDF 저장
          </button>
          <Link
            href="/"
            className="btn secondary"
            style={{
              background: "#1e293b",
              color: "#e2e8f0",
              borderColor: "#334155",
              textDecoration: "none",
              fontSize: 13,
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
              fontSize: 13,
            }}
            onClick={handleLogout}
          >
            로그아웃
          </button>
        </div>
      </header>

      {/* 메인 2단 작업 영역 (좌측: 교육 설정 및 서명·사진 입력 / 우측: 실시간 A4 일지 미리보기) */}
      <div
        className="edu-workspace"
        style={{
          maxWidth: 1520,
          margin: "0 auto",
          padding: "18px 16px 40px",
          display: "grid",
          gridTemplateColumns: "minmax(360px, 540px) minmax(420px, 1fr)",
          gap: 18,
          alignItems: "start",
        }}
      >
        {/* ==================== 좌측: 교육 설정 입력 패널 ==================== */}
        <div className="no-print" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* 1. 협력업체 및 교육 기본정보 */}
          <div className="card" style={{ margin: 0 }}>
            <h2 style={{ margin: "0 0 12px 0", fontSize: 16 }}>
              1. 협력업체 및 교육 기본정보
            </h2>

            <div className="formgrid">
              <div className="field">
                <label>협력업체 선택</label>
                <select
                  className="input"
                  value={partnerSelect}
                  onChange={(e) => handleSelectPartner(e.target.value)}
                >
                  {PARTNER_COMPANIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} {c.trade ? `(${c.trade})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>교육 일자</label>
                <input
                  type="date"
                  className="input"
                  value={eduDate}
                  onChange={(e) => setEduDate(e.target.value)}
                />
              </div>
            </div>

            {partnerSelect === "직접입력" && (
              <div className="field" style={{ marginTop: 8 }}>
                <label>협력업체명 직접 입력</label>
                <input
                  className="input"
                  placeholder="예: (주)광양특수강설비"
                  value={customPartnerName}
                  onChange={(e) => setCustomPartnerName(e.target.value)}
                />
              </div>
            )}

            <div className="formgrid" style={{ marginTop: 8 }}>
              <div className="field">
                <label>교육 시간</label>
                <input
                  className="input"
                  value={eduDuration}
                  onChange={(e) => setEduDuration(e.target.value)}
                />
              </div>

              <div className="field">
                <label>교육 장소</label>
                <input
                  className="input"
                  value={eduPlace}
                  onChange={(e) => setEduPlace(e.target.value)}
                />
              </div>
            </div>

            <div className="formgrid" style={{ marginTop: 8 }}>
              <div className="field">
                <label>교육강사 (협력사 대표 / 관리감독자)</label>
                <input
                  className="input"
                  value={instructorName}
                  onChange={(e) => setInstructorName(e.target.value)}
                />
              </div>

              <div className="field">
                <label>강사 직책</label>
                <input
                  className="input"
                  value={instructorRole}
                  onChange={(e) => setInstructorRole(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* 2. 교육 구분 선택 (법정 5종) */}
          <div className="card" style={{ margin: 0 }}>
            <h2 style={{ margin: "0 0 12px 0", fontSize: 16 }}>
              2. 교육 구분 선택 (법정 5종)
            </h2>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                marginBottom: 12,
              }}
            >
              {(["신규", "정기", "특별", "관리감독자", "MSDS"] as EduTypeKey[]).map(
                (key) => {
                  const isSelected = eduType === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleChangeEduType(key)}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "11px 14px",
                        borderRadius: 10,
                        border: isSelected
                          ? "2px solid #f59e0b"
                          : "1px solid #cbd5e1",
                        background: isSelected ? "#fffbeb" : "#f8fafc",
                        color: "#0f172a",
                        fontWeight: 800,
                        fontSize: 14,
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <span>{EDU_TYPE_META[key].title}</span>
                      {isSelected && (
                        <span style={{ color: "#d97706", fontSize: 16 }}>✔</span>
                      )}
                    </button>
                  );
                }
              )}
            </div>

            {/* 법적 근거 및 권장 시간 안내 박스 */}
            <div
              style={{
                background: "#f1f5f9",
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: "10px 12px",
                fontSize: 12.5,
                lineHeight: 1.5,
                color: "#334155",
              }}
            >
              <div>
                ℹ️ <b>{currentMeta.legalBasis}</b>
              </div>
              <div style={{ color: "#0f172a", fontWeight: 700, marginTop: 2 }}>
                · 권장시간: {currentMeta.recommendedHours}
              </div>
            </div>

            {/* 2-A. 특별 안전보건교육 선택 시 대상 작업 선택 UI */}
            {eduType === "특별" && (
              <div
                style={{
                  marginTop: 12,
                  background: "#fffbeb",
                  border: "1.5px solid #fcd34d",
                  borderRadius: 12,
                  padding: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                    marginBottom: 6,
                  }}
                >
                  <div>
                    <b style={{ fontSize: 14.5, color: "#0f172a" }}>
                      특별교육 대상 작업 선택 (시행규칙 별표 5)
                    </b>
                    <div style={{ fontSize: 12, color: "#64748b" }}>
                      현장 작업 공종을 선택하면 법정 개별 교육내용이 일지에 자동 반영됩니다.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{
                      padding: "5px 10px",
                      fontSize: 12,
                      background: onlyMajorSpecial ? "#fef3c7" : "#fff",
                      borderColor: "#f59e0b",
                      fontWeight: 700,
                    }}
                    onClick={() => setOnlyMajorSpecial((v) => !v)}
                  >
                    {onlyMajorSpecial ? "전체 항목 보기" : "주요 공종만 필터"}
                  </button>
                </div>

                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#b45309",
                    margin: "8px 0 6px",
                  }}
                >
                  현장 빈출 항목 빠른 선택:
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                  {SPECIAL_WORK_ITEMS.filter((i) => i.isMajor).map((item) => {
                    const active = item.code === selectedSpecialCode;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => setSelectedSpecialCode(item.code)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 999,
                          border: active
                            ? "1.5px solid #d97706"
                            : "1px solid #cbd5e1",
                          background: active ? "#fef3c7" : "#fff",
                          color: active ? "#92400e" : "#334155",
                          fontWeight: 700,
                          fontSize: 12,
                          cursor: "pointer",
                        }}
                      >
                        {item.shortTag}
                      </button>
                    );
                  })}
                </div>

                <input
                  className="input"
                  style={{ background: "#fff", marginBottom: 8, fontSize: 13 }}
                  placeholder="🔍 호수 또는 작업명 검색 (예: 19, 굴착, 흙막이, 크레인, 밀폐, 용접)"
                  value={specialSearch}
                  onChange={(e) => setSpecialSearch(e.target.value)}
                />

                <select
                  className="input"
                  style={{
                    background: "#fff",
                    borderColor: "#f59e0b",
                    fontWeight: 700,
                    fontSize: 13,
                  }}
                  value={selectedSpecialCode}
                  onChange={(e) => setSelectedSpecialCode(e.target.value)}
                >
                  {filteredSpecialList.map((item) => (
                    <option key={item.code} value={item.code}>
                      [{item.code}] {item.label}
                    </option>
                  ))}
                </select>

                <div
                  style={{
                    marginTop: 10,
                    background: "#fff",
                    border: "1px solid #fde68a",
                    borderRadius: 8,
                    padding: "9px 11px",
                    fontSize: 12.5,
                    lineHeight: 1.5,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                    <span
                      style={{
                        background: "#f59e0b",
                        color: "#fff",
                        fontWeight: 800,
                        fontSize: 11,
                        padding: "2px 7px",
                        borderRadius: 4,
                      }}
                    >
                      {selectedSpecialItem.code}
                    </span>
                    <b style={{ color: "#b45309" }}>법정 개별교육 자동 연동 항목</b>
                  </div>
                  <div style={{ fontWeight: 700, color: "#0f172a" }}>
                    {selectedSpecialItem.workDesc}
                  </div>
                  <div style={{ color: "#b45309", fontSize: 12, marginTop: 2 }}>
                    적용 공종: {selectedSpecialItem.appliedTrades}
                  </div>
                </div>
              </div>
            )}

            {/* 2-B. MSDS 교육 선택 시 옥외저장소 취급 유해·위험물질 자동 연동 */}
            {eduType === "MSDS" && (
              <div
                style={{
                  marginTop: 12,
                  background: "#eff6ff",
                  border: "1px solid #93c5fd",
                  borderRadius: 10,
                  padding: 12,
                }}
              >
                <b style={{ fontSize: 13.5, color: "#1e3a8a" }}>
                  🧪 교육 대상 화학물질(MSDS) 선택 (옥외저장소 등록 품목 연동)
                </b>
                <div className="muted" style={{ fontSize: 12, margin: "3px 0 8px" }}>
                  체크한 제품의 유별·취급주의 사항이 교육일지 본문에 자동 기입됩니다.
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {(hazmatProducts.length > 0
                    ? hazmatProducts.map((p) => ({
                        name: p.product_name,
                        hazard: p.hazard_class,
                      }))
                    : [
                        { name: "동원켐 페인트 (DWC-131)", hazard: "제2석유류" },
                        { name: "BW RUSTOP P-325S", hazard: "제2석유류" },
                        { name: "TECTYL HP 380HF", hazard: "제3석유류" },
                        { name: "BW RUSTOP P-380", hazard: "제3석유류" },
                        { name: "OLEX ROLL OIL", hazard: "기타(비위험물)" },
                      ]
                  ).map((item) => {
                    const checked = selectedMsdsNames.includes(item.name);
                    return (
                      <label
                        key={item.name}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          padding: "5px 10px",
                          borderRadius: 8,
                          background: checked ? "#dbeafe" : "#fff",
                          border: checked
                            ? "1.5px solid #2563eb"
                            : "1px solid #cbd5e1",
                          fontSize: 12.5,
                          fontWeight: checked ? 700 : 500,
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedMsdsNames((prev) =>
                              prev.includes(item.name)
                                ? prev.filter((x) => x !== item.name)
                                : [...prev, item.name]
                            )
                          }
                        />
                        <span>{item.name}</span>
                        <span style={{ fontSize: 11, color: "#1d4ed8" }}>
                          ({item.hazard})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. 계절·공정 연계 위험요인 및 TBM 구호 */}
          <div className="card" style={{ margin: 0 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 16 }}>
                3. 계절별 위험요인 & TBM 구호 자동 연동
              </h2>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={includeSeasonalGuide}
                  onChange={(e) => setIncludeSeasonalGuide(e.target.checked)}
                />
                {seasonalGuide.monthLabel} 위험요인 자동 삽입
              </label>
            </div>

            <div className="field">
              <label>이달의 안전 슬로건 / TBM 구호</label>
              <input
                className="input"
                placeholder={seasonalGuide.slogan}
                value={customSlogan}
                onChange={(e) => setCustomSlogan(e.target.value)}
              />
            </div>

            <div className="field" style={{ marginTop: 8 }}>
              <label>특이사항 / 보호구 및 작업 전 확인 메모</label>
              <input
                className="input"
                value={customTbmNote}
                onChange={(e) => setCustomTbmNote(e.target.value)}
              />
            </div>
          </div>

          {/* 4. 현장 교육 실시 사진 첨부 (2매) */}
          <div className="card" style={{ margin: 0 }}>
            <h2 style={{ margin: "0 0 10px 0", fontSize: 16 }}>
              4. 현장 안전보건교육 실시 사진 첨부 (2매)
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {([1, 2] as const).map((slot) => {
                const currentUrl = slot === 1 ? photo1Url : photo2Url;
                return (
                  <div
                    key={slot}
                    style={{
                      border: "1px solid #cbd5e1",
                      borderRadius: 10,
                      padding: 10,
                      background: "#f8fafc",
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
                      <b style={{ fontSize: 13 }}>교육 사진 #{slot}</b>
                      {currentUrl && (
                        <button
                          type="button"
                          className="btn secondary"
                          style={{ padding: "2px 7px", fontSize: 11.5, color: "#dc2626" }}
                          onClick={() =>
                            slot === 1 ? setPhoto1Url("") : setPhoto2Url("")
                          }
                        >
                          삭제
                        </button>
                      )}
                    </div>

                    {currentUrl ? (
                      <img
                        src={currentUrl}
                        alt={`교육 실시 사진 ${slot}`}
                        style={{
                          width: "100%",
                          height: 110,
                          objectFit: "cover",
                          borderRadius: 6,
                          border: "1px solid #cbd5e1",
                          marginBottom: 6,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          height: 110,
                          border: "1px dashed #94a3b8",
                          borderRadius: 6,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#64748b",
                          fontSize: 12,
                          marginBottom: 6,
                          background: "#fff",
                        }}
                      >
                        📷 촬영 또는 사진 선택
                      </div>
                    )}

                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handlePhotoUpload(slot, e)}
                      style={{ width: "100%", fontSize: 12 }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. 교육강사 서명 및 참석 근로자 명단·전자서명 */}
          <div className="card" style={{ margin: 0 }}>
            <h2 style={{ margin: "0 0 10px 0", fontSize: 16 }}>
              5. 강사 서명 및 참석 근로자 전자서명
            </h2>

            <div className="field" style={{ marginBottom: 14 }}>
              <label>교육강사 ({instructorName || "대표자"}) 자필 서명</label>
              <SignaturePadBox
                value={instructorSignUrl}
                onChange={setInstructorSignUrl}
                height={95}
                placeholder="교육강사(협력사 대표) 서명을 입력해 주세요"
              />
            </div>

            <div
              style={{
                borderTop: "1px solid #e2e8f0",
                paddingTop: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <b style={{ fontSize: 14 }}>
                  교육 참석 근로자 명단 ({attendees.length}명)
                </b>
                <span className="muted" style={{ fontSize: 12 }}>
                  우측 [서명하기] 버튼을 눌러 본인 서명
                </span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 0.9fr auto",
                  gap: 6,
                  marginBottom: 10,
                }}
              >
                <input
                  className="input"
                  placeholder="성명"
                  value={newAttName}
                  onChange={(e) => setNewAttName(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="직종 (예: 용접)"
                  value={newAttRole}
                  onChange={(e) => setNewAttRole(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="생년월일"
                  value={newAttBirth}
                  onChange={(e) => setNewAttBirth(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "0 12px" }}
                  onClick={addAttendee}
                >
                  + 추가
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {attendees.map((att, idx) => (
                  <div
                    key={att.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "7px 10px",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      background: att.signDataUrl ? "#f0fdf4" : "#f8fafc",
                      gap: 8,
                    }}
                  >
                    <div style={{ fontSize: 13 }}>
                      <b>
                        {idx + 1}. {att.name}
                      </b>{" "}
                      <span className="muted">
                        ({att.role} · {att.birthOrPhone})
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <button
                        type="button"
                        className={att.signDataUrl ? "btn secondary" : "btn"}
                        style={{
                          padding: "4px 10px",
                          fontSize: 12,
                          background: att.signDataUrl ? "#dcfce7" : undefined,
                          color: att.signDataUrl ? "#15803d" : undefined,
                          borderColor: att.signDataUrl ? "#86efac" : undefined,
                          fontWeight: 700,
                        }}
                        onClick={() => setSigningAttendeeId(att.id)}
                      >
                        {att.signDataUrl ? "✔ 서명완료 (재서명)" : "✍️ 서명하기"}
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{ padding: "4px 8px", fontSize: 12, color: "#dc2626" }}
                        onClick={() => removeAttendee(att.id)}
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ==================== 우측: 실시간 A4 안전보건교육 일지 미리보기 ==================== */}
        <div
          className="a4-sheet"
          style={{
            background: "#fff",
            border: "1px solid #cbd5e1",
            borderRadius: 12,
            boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
            padding: "26px 28px",
            color: "#0f172a",
          }}
        >
          {/* 문서 상단 타이틀 및 결재란 */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 12,
              marginBottom: 14,
              borderBottom: "2px solid #0f172a",
              paddingBottom: 10,
            }}
          >
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "#475569" }}>
                DOSCO · 협력사 안전보건관리 표준서식
              </div>
              <h1 style={{ margin: "2px 0 4px", fontSize: 22, letterSpacing: "0.04em" }}>
                안전보건교육 실시 일지
              </h1>
              <div style={{ fontSize: 12, color: "#334155" }}>
                {currentMeta.legalBasis}
              </div>
            </div>

            {/* 결재란 */}
            <table
              style={{
                borderCollapse: "collapse",
                fontSize: 11.5,
                textAlign: "center",
                minWidth: 210,
              }}
            >
              <tbody>
                <tr>
                  <th
                    rowSpan={2}
                    style={{
                      border: "1px solid #334155",
                      background: "#f1f5f9",
                      padding: "4px 6px",
                      width: 24,
                    }}
                  >
                    결<br />재
                  </th>
                  <th style={{ border: "1px solid #334155", background: "#f1f5f9", padding: "3px 8px" }}>
                    교육강사
                  </th>
                  <th style={{ border: "1px solid #334155", background: "#f1f5f9", padding: "3px 8px" }}>
                    안전관리자
                  </th>
                  <th style={{ border: "1px solid #334155", background: "#f1f5f9", padding: "3px 8px" }}>
                    현장소장
                  </th>
                </tr>
                <tr>
                  <td
                    style={{
                      border: "1px solid #334155",
                      height: 44,
                      width: 64,
                      padding: 2,
                    }}
                  >
                    {instructorSignUrl ? (
                      <img
                        src={instructorSignUrl}
                        alt="강사 서명"
                        style={{ maxHeight: 38, maxWidth: 58, objectFit: "contain" }}
                      />
                    ) : (
                      <span style={{ color: "#94a3b8", fontSize: 10.5 }}>(서명)</span>
                    )}
                  </td>
                  <td style={{ border: "1px solid #334155", height: 44, width: 64 }} />
                  <td style={{ border: "1px solid #334155", height: 44, width: 64 }} />
                </tr>
              </tbody>
            </table>
          </div>

          {/* 기본정보 요약 표 */}
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 12.5,
              marginBottom: 12,
            }}
          >
            <tbody>
              <tr>
                <th
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "7px 10px",
                    width: "18%",
                    textAlign: "left",
                  }}
                >
                  협력업체명
                </th>
                <td style={{ border: "1px solid #475569", padding: "7px 10px", width: "32%" }}>
                  <b>{resolvedCompanyName}</b>
                </td>
                <th
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "7px 10px",
                    width: "18%",
                    textAlign: "left",
                  }}
                >
                  교육 일자
                </th>
                <td style={{ border: "1px solid #475569", padding: "7px 10px", width: "32%" }}>
                  {eduDate} ({eduDuration})
                </td>
              </tr>
              <tr>
                <th
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "7px 10px",
                    textAlign: "left",
                  }}
                >
                  교육 구분
                </th>
                <td style={{ border: "1px solid #475569", padding: "7px 10px" }}>
                  <b>{currentMeta.title}</b>
                </td>
                <th
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "7px 10px",
                    textAlign: "left",
                  }}
                >
                  교육 장소
                </th>
                <td style={{ border: "1px solid #475569", padding: "7px 10px" }}>
                  {eduPlace || "-"}
                </td>
              </tr>
              <tr>
                <th
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "7px 10px",
                    textAlign: "left",
                  }}
                >
                  교육 강사
                </th>
                <td style={{ border: "1px solid #475569", padding: "7px 10px" }}>
                  {instructorName || "-"} ({instructorRole})
                </td>
                <th
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "7px 10px",
                    textAlign: "left",
                  }}
                >
                  참석 인원
                </th>
                <td style={{ border: "1px solid #475569", padding: "7px 10px" }}>
                  총 <b>{attendees.length}</b>명 (서명 완료{" "}
                  {attendees.filter((a) => !!a.signDataUrl).length}명)
                </td>
              </tr>
              {eduType === "특별" && (
                <tr>
                  <th
                    style={{
                      border: "1px solid #475569",
                      background: "#f1f5f9",
                      padding: "7px 10px",
                      textAlign: "left",
                    }}
                  >
                    특별교육 항목
                  </th>
                  <td colSpan={3} style={{ border: "1px solid #475569", padding: "7px 10px" }}>
                    <b>
                      [{selectedSpecialItem.code}] {selectedSpecialItem.workDesc}
                    </b>
                    <div style={{ fontSize: 11.5, color: "#475569", marginTop: 2 }}>
                      ※ 적용 공종: {selectedSpecialItem.appliedTrades}
                    </div>
                  </td>
                </tr>
              )}
              <tr>
                <th
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "7px 10px",
                    textAlign: "left",
                  }}
                >
                  교육 주제
                </th>
                <td colSpan={3} style={{ border: "1px solid #475569", padding: "7px 10px" }}>
                  <b style={{ fontSize: 13 }}>{generatedDocSubject}</b>
                  <div style={{ fontSize: 11.5, color: "#334155", marginTop: 2 }}>
                    이달의 슬로건: &ldquo;{activeSlogan}&rdquo;
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* 주요 교육 내용 및 안전보건 수칙 */}
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 12.5,
              marginBottom: 12,
            }}
          >
            <thead>
              <tr>
                <th
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "7px 10px",
                    textAlign: "center",
                    fontSize: 13,
                  }}
                >
                  주요 교육 내용 및 안전보건 수칙
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td
                  style={{
                    border: "1px solid #475569",
                    padding: "11px 12px",
                    lineHeight: 1.65,
                  }}
                >
                  {eduType === "특별" ? (
                    <div style={{ marginBottom: 10 }}>
                      <b>[특별 안전보건교육 — 별표 5 {selectedSpecialItem.code} 개별 교육내용]</b>
                      <div style={{ fontWeight: 700, marginTop: 3 }}>
                        ■ 대상 작업: {selectedSpecialItem.workDesc}
                      </div>
                      <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                        {selectedSpecialItem.legalContents.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div style={{ marginBottom: 10 }}>
                      <b>[{currentMeta.title} — 법정 필수 교육내용]</b>
                      <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                        {currentMeta.baseContents.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {eduType === "MSDS" && selectedMsdsNames.length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      <b>[교육 대상 유해·위험물질(MSDS) 목록]</b>
                      <div style={{ marginTop: 3 }}>
                        - 대상 물질: <b>{selectedMsdsNames.join(", ")}</b>
                      </div>
                      <div>
                        - 취급 기준: 경고표지 그림문자 숙지, 화기·스파크 엄금, 불침투성 보호장갑·보안경·방독(방진)마스크 착용 철저
                      </div>
                    </div>
                  )}

                  {includeSeasonalGuide && (
                    <div style={{ marginBottom: 10 }}>
                      <b>{seasonalGuide.title}</b>
                      <ul style={{ margin: "4px 0 0 18px", padding: 0, listStyleType: "none" }}>
                        {seasonalGuide.bullets.map((b) => (
                          <li key={b}>- {b}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div>
                    <b>[특이사항 / TBM 메모]</b> TBM 구호: &ldquo;{activeSlogan}&rdquo;
                    {customTbmNote.trim() ? ` / ${customTbmNote.trim()}` : ""}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* 현장 안전보건교육 실시 사진 (2매) */}
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 12.5,
              marginBottom: 10,
            }}
          >
            <thead>
              <tr>
                <th
                  colSpan={2}
                  style={{
                    border: "1px solid #475569",
                    background: "#f1f5f9",
                    padding: "6px 10px",
                    textAlign: "center",
                  }}
                >
                  현장 안전보건교육 실시 사진 ({attachedPhotoCount}매 첨부)
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                {[photo1Url, photo2Url].map((pUrl, idx) => (
                  <td
                    key={idx}
                    style={{
                      border: "1px solid #475569",
                      width: "50%",
                      height: 175,
                      padding: 6,
                      textAlign: "center",
                      verticalAlign: "middle",
                    }}
                  >
                    {pUrl ? (
                      <img
                        src={pUrl}
                        alt={`교육 실시 사진 #${idx + 1}`}
                        style={{
                          width: "100%",
                          height: 162,
                          objectFit: "cover",
                          borderRadius: 4,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          height: 158,
                          border: "1px dashed #94a3b8",
                          borderRadius: 6,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#64748b",
                          fontSize: 12,
                        }}
                      >
                        <b>교육 실시 사진 #{idx + 1} 부착란</b>
                        <span style={{ fontSize: 11, marginTop: 2 }}>
                          (좌측 패널에서 현장 교육 사진을 업로드하세요)
                        </span>
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>

          <div
            style={{
              textAlign: "center",
              fontSize: 12,
              color: "#334155",
              margin: "8px 0 12px",
              fontWeight: 600,
            }}
          >
            산업안전보건법 제29조에 의거 위와 같이 안전보건교육을 성실히 실시하였음을 확인합니다.
          </div>

          {/* 교육 참석자 명단 및 서명부 */}
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 12,
              textAlign: "center",
            }}
          >
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                <th style={{ border: "1px solid #475569", padding: "5px 6px", width: 42 }}>
                  번호
                </th>
                <th style={{ border: "1px solid #475569", padding: "5px 6px", width: "22%" }}>
                  성명
                </th>
                <th style={{ border: "1px solid #475569", padding: "5px 6px", width: "26%" }}>
                  직종 / 담당작업
                </th>
                <th style={{ border: "1px solid #475569", padding: "5px 6px", width: "22%" }}>
                  생년월일
                </th>
                <th style={{ border: "1px solid #475569", padding: "5px 6px" }}>
                  본인 서명
                </th>
              </tr>
            </thead>
            <tbody>
              {attendees.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{
                      border: "1px solid #475569",
                      padding: 14,
                      color: "#64748b",
                    }}
                  >
                    좌측 패널에서 교육 참석 근로자를 추가해 주세요.
                  </td>
                </tr>
              ) : (
                attendees.map((att, idx) => (
                  <tr key={att.id}>
                    <td style={{ border: "1px solid #475569", padding: "5px 6px" }}>
                      {idx + 1}
                    </td>
                    <td style={{ border: "1px solid #475569", padding: "5px 6px" }}>
                      <b>{att.name}</b>
                    </td>
                    <td style={{ border: "1px solid #475569", padding: "5px 6px" }}>
                      {att.role}
                    </td>
                    <td style={{ border: "1px solid #475569", padding: "5px 6px" }}>
                      {att.birthOrPhone}
                    </td>
                    <td
                      style={{
                        border: "1px solid #475569",
                        padding: "3px 6px",
                        height: 36,
                      }}
                    >
                      {att.signDataUrl ? (
                        <img
                          src={att.signDataUrl}
                          alt={`${att.name} 서명`}
                          style={{ maxHeight: 30, maxWidth: 90, objectFit: "contain" }}
                        />
                      ) : (
                        <span style={{ color: "#94a3b8", fontSize: 11 }}>(미서명)</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 참석 근로자 터치 서명 모달 */}
      {signingAttendee && (
        <div
          className="no-print"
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
            style={{ width: "100%", maxWidth: 440, background: "#fff", margin: 0 }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
                paddingBottom: 8,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>
                  ✍️ 교육 참석자 자필 서명 — {signingAttendee.name}
                </h3>
                <div className="muted" style={{ fontSize: 12 }}>
                  {signingAttendee.role} · 안전보건교육 내용을 숙지하였음을 확인합니다.
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setSigningAttendeeId(null)}
              >
                닫기
              </button>
            </div>

            <SignaturePadBox
              value={signingAttendee.signDataUrl}
              height={160}
              placeholder={`${signingAttendee.name} 님, 여기에 손가락 또는 마우스로 서명해 주세요`}
              onChange={(dataUrl) => {
                setAttendees((prev) =>
                  prev.map((a) =>
                    a.id === signingAttendee.id ? { ...a, signDataUrl: dataUrl } : a
                  )
                );
              }}
            />

            <button
              type="button"
              className="btn"
              style={{ width: "100%", marginTop: 12 }}
              onClick={() => setSigningAttendeeId(null)}
            >
              서명 확인 완료
            </button>
          </div>
        </div>
      )}
    </div>
  );
}