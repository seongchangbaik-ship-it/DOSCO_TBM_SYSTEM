"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase, configured } from "@/lib/supabase";

type EduTypeKey = "신규" | "정기" | "특별" | "관리감독자" | "MSDS" | "월별";
type ActiveTabKey = "write" | "status" | "manage";

type AttachedMaterialFile = {
  name: string;
  url: string;
  label?: string;
};

type SpecialWorkItem = {
  code: string;
  label: string;
  shortTag: string;
  isMajor: boolean;
  workDesc: string;
  appliedTrades: string;
  legalContents: string[];
  fileUrl: string;
  fileName: string;
};

type MonthlyTopicItem = {
  month: number;
  theme: string;
  points: string[];
  fileUrl: string;
  fileName: string;
};

type MsdsProductItem = {
  id: string;
  category: string;
  product_name: string;
  file_url: string;
  file_name: string;
  sort_order: number;
};

type AttendeeItem = {
  id: string;
  name: string;
  signDataUrl: string;
};

type EduContentSection = {
  heading: string;
  subHeading?: string;
  bullets: string[];
};

type SafetyEduLogRow = {
  id: string;
  partner_name: string;
  edu_date: string;
  edu_duration: string;
  edu_place: string;
  instructor_name: string;
  instructor_role: string;
  edu_type: EduTypeKey;
  sub_code: string;
  doc_subject: string;
  legal_basis: string;
  edu_methods: string[];
  material_names: string;
  material_files: AttachedMaterialFile[];
  edu_sections: EduContentSection[];
  hide_approval: boolean;
  photo1_url: string;
  photo2_url: string;
  attendees: AttendeeItem[];
  created_at: string;
};

const STORAGE_BUCKET = "safety-edu-files";

const DEFAULT_PARTNERS = [
  "다인스틸",
  "나로스틸",
  "세현스틸",
  "에스로지스",
] as const;

const PARTNER_SELECT_OPTIONS = [...DEFAULT_PARTNERS, "직접입력"] as const;

const EDU_METHODS_OPTIONS = [
  "강의식",
  "시청각",
  "현장실습",
  "TBM 토의",
] as const;

const EDU_CARDS_ORDER: EduTypeKey[] = [
  "신규",
  "월별",
  "특별",
  "관리감독자",
  "MSDS",
];

const EDU_TYPE_META: Record<
  EduTypeKey,
  {
    title: string;
    cardDesc: string;
    badge: string;
    legalBasis: string;
    recommendedHours: string;
    defaultDuration: string;
    baseContents: string[];
  }
> = {
  신규: {
    title: "신규 안전보건교육",
    cardDesc: "채용 시 및 일용근로자 신규 투입 전 필수 법정 안전보건교육",
    badge: "법정 8대 항목",
    legalBasis:
      "산업안전보건법 제29조 제2항 · 시행규칙 별표 5 (채용 시 / 일용근로자 교육)",
recommendedHours: "일용근로자 1시간 이상 / 상용·채용 시 8시간 이상",
    defaultDuration: "08:00 ~ 17:00 (8시간)",
    baseContents: [
      "산업안전 및 사고 예방에 관한 사항 (코일·강관 협착 주의, 크레인 하부 출입금지 등 현장 핵심 안전수칙)",
      "산업보건 및 직업병 예방에 관한 사항 (소음·분진·유기용제 노출 예방 및 보호구 착용법)",
      "위험성평가에 관한 사항 (작업 전 TBM 유해·위험요인 확인 및 안전대책 숙지)",
      "건강증진 및 질병 예방에 관한 사항 (작업 전 건강상태·음주 여부 확인 및 근골격계 질환 예방)",
      "유해·위험 작업환경 관리에 관한 사항 (작업장 정리정돈, 통로 확보 및 개구부·단부 추락 예방)",
      "산업안전보건법 및 일반관리에 관한 사항 (급박한 위험 시 작업중지권 행사 및 비상대피 요령)",
      "직무스트레스 예방 및 관리에 관한 사항",
      "직장 내 괴롭힘, 고객의 폭언 등으로 인한 건강장해 예방 및 관리에 관한 사항",
    ],
  },
  정기: {
    title: "정기 안전보건교육",
    cardDesc: "현장 근로자 정기 안전보건 의식 제고 및 재해사례 예방 교육",
    badge: "법정 정기교육",
    legalBasis:
      "산업안전보건법 제29조 제1항 · 시행규칙 별표 5 (근로자 정기교육)",
    recommendedHours:
      "사무직 외 근로자 매분기 6시간 이상 (월 2시간 분할 실시 권장)",
    defaultDuration: "08:00 ~ 10:00 (2시간)",
    baseContents: [
      "산업안전 및 사고 예방에 관한 사항 (최근 동종 업종 끼임·깔림·추락 재해사례 및 재발방지 대책)",
      "산업보건 및 직업병 예방에 관한 사항 (작업환경 유해요인 관리 및 개인보호구 올바른 착용·관리)",
      "위험성평가에 관한 사항 (주요 공정별 위험성평가 결과 및 감소대책 현장 이행 점검)",
      "건강증진 및 질병 예방에 관한 사항 (뇌·심혈관계 질환 예방, 작업 전 스트레칭 및 휴식 관리)",
      "유해·위험 작업환경 관리에 관한 사항 (설비 방호장치 임의해제 금지, 전기설비 접지·누전차단기 점검)",
      "산업안전보건법 및 일반관리에 관한 사항 (안전작업허가서(PTW) 사전 승인 준수 및 무단 단독작업 금지)",
    ],
  },
특별: {
    title: "특별 안전보건교육",
    cardDesc: "크레인·화기·용접·밀폐공간·중량물 등 유해·위험작업 특별교육",
    badge: "별표 5 작업선택",
    legalBasis:
      "산업안전보건법 제29조 제3항 · 시행규칙 별표 5 (유해·위험작업 특별교육)",
recommendedHours:
      "일반 16시간 (최초 4H 이상 실시 후 3개월 내 분할), 1일 8시간 2회 권장",
    defaultDuration: "08:00 ~ 17:00 (8시간)",
    baseContents: [
      "산업안전 및 산업재해 예방에 관한 사항(화재·폭발 사고 발생 시 대피에 관한 사항 포함)",
      "산업보건 및 건강장해 예방에 관한 사항",
      "위험성평가에 관한 사항",
      "유해·위험 작업환경 관리에 관한 사항",
      "산업안전보건법령 및 산업재해보상보험 제도에 관한 사항",
      "직무스트레스 예방 및 관리에 관한 사항",
      "직장 내 괴롭힘, 고객의 폭언 등으로 인한 건강장해 예방 및 관리에 관한 사항",
      "기계·기구의 위험성과 작업의 순서 및 동선에 관한 사항",
      "작업 개시 전 점검에 관한 사항",
      "정리정돈 및 청소에 관한 사항",
      "사고 발생 시 긴급조치에 관한 사항",
      "물질안전보건자료(MSDS)에 관한 사항",
      "교통안전 및 운전안전에 관한 사항",
    ],
  },
  관리감독자: {
    title: "관리감독자 안전보건교육",
    cardDesc: "현장 반장·팀장·관리감독자의 안전점검 및 작업지휘 직무 교육",
    badge: "연간 16시간",
    legalBasis:
      "산업안전보건법 제29조 제1항 · 시행규칙 별표 5 (관리감독자 정기교육)",
recommendedHours: "연간 16시간 이상, 1일 8시간 2회 권장",
    defaultDuration: "08:00 ~ 17:00 (8시간)",
    baseContents: [
      "공정안전관리 및 유해·위험 방지계획에 관한 사항 (관리감독자의 법적 직무와 현장 안전책임)",
      "산업안전·보건법령 및 표준안전작업지도에 관한 사항 (작업 전 TBM 주도 및 위험요인 전파 요령)",
      "관리감독자의 역할과 임무에 관한 사항 (불안전한 상태·불안전한 행동 발견 시 즉시 작업중지 및 시정조치)",
      "유해·위험 작업환경 관리 및 위험성평가 실무에 관한 사항 (신규·비정형 작업 위험요인 사전 통제)",
      "현장 안전점검 및 비상시 응급조치·초동대응 지휘에 관한 사항 (재해 발생 시 구호 및 보고 절차)",
    ],
  },
  MSDS: {
    title: "MSDS (물질안전보건자료) 교육",
    cardDesc: "용접봉·윤활유·스프레이·도료 등 취급 화학물질 유해성 및 응급조치 교육",
    badge: "제품별 PDF 연동",
    legalBasis:
      "산업안전보건법 제114조 · 시행규칙 제169조 (취급 화학물질 유해성·위험성 교육)",
    recommendedHours: "신규 취급·변경 시 및 정기 교육 병행 (1시간 이상 권장)",
    defaultDuration: "08:00 ~ 09:00 (1시간)",
    baseContents: [
      "대상 화학물질의 명칭(제품명) 및 유해성·위험성 분류 (인화성 액체·유기용제·용접 흄·자극성 등)",
      "안전 및 보건상의 취급주의 사항 (화기·스파크 엄금, 정전기 접지, 국소배기·환기장치 가동 기준)",
      "환경에 미치는 영향 및 누출·비산 시 흡착포·방제장비를 활용한 긴급 방제 처리 요령",
      "물질안전보건자료(MSDS) 현장 게시 위치 확인 및 경고표지(그림문자·신호어) 해독 방법",
      "긴급상황 발생 시 대처방법과 응급조치 요령 (피부·안구 접촉 시 세척, 소화기 위치 및 비상연락망)",
    ],
  },
월별: {
    title: "정기 안전보건교육",
    cardDesc: "매월 시기별·공정별 중점 안전테마 및 계절 재해 예방 정기 교육",
    badge: "법정 정기 · 월별테마",
    legalBasis:
      "산업안전보건법 제29조 제1항 · 시행규칙 별표 5 (근로자 정기교육 / 월별 중점 안전보건교육)",
    recommendedHours:
      "사무직 외 근로자 매분기 6시간 이상 (매월 2시간 이상 정기 실시 권장)",
    defaultDuration: "08:00 ~ 10:00 (2시간)",
    baseContents: [
      "이달의 현장 중점 안전보건 목표 및 전월 아차사고·안전점검 지적사항 개선 결과 공유",
      "설비 점검·정비 전 운전정지 및 전원 차단(LOTO) 잠금·표지 부착 원칙 준수",
      "지게차·천장크레인·운반차량 작업구간 보행자 통로 분리 및 신호수 유도 철저",
      "개인보호구 100% 착용(안전모 턱끈 체결, 보안경·방진마스크·안전화 착용) 상호 점검",
    ],
  },
};

const DEFAULT_MSDS_ITEMS: Omit<MsdsProductItem, "id">[] = [
  {
    category: "용접봉",
    product_name: "CR-13",
    file_url: "",
    file_name: "",
    sort_order: 1,
  },
  {
    category: "윤활유",
    product_name: "구리스 (다목적 리튬)",
    file_url: "",
    file_name: "",
    sort_order: 2,
  },
  {
    category: "스프레이",
    product_name: "아연말 방청 스프레이",
    file_url: "",
    file_name: "",
    sort_order: 3,
  },
];

const DEFAULT_MONTHLY_TOPICS: MonthlyTopicItem[] = [
  {
    month: 1,
    theme: "1월 중점 테마: 비정형 안전 작업 (기계·설비 정비·보수 및 LOTO 절차)",
    points: [
      "기계·기구·설비 정비·보수·청소 전 반드시 운전 정지 및 메인 전원 차단(LOTO 잠금장치·「점검중 조작금지」 표지판 부착) 실시",
      "방호덮개·연동장치(Interlock)·비상정지장치 임의 해제 금지 및 결함 발견 시 즉시 작업 중지·보고",
      "프레스 금형·지게차 포크 하부 작업 시 안전블록·고임목 설치 및 크레인 주행로·설비 상부 고소작업 시 안전대 체결 철저",
      "전기기계기구 점검 전 충전부 노출·외함 접지·누전차단기(ELB) 상태 확인 및 절연보호구 착용",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 2,
    theme: "2월 중점 테마: 용접·용단 작업 안전 및 화재·감전 예방",
    points: [
      "용접·용단 작업 반경 이내 인화성·가연성 물질 제거, 불티비산방지포·방화커튼 설치 및 3.3kg 이상 분말소화기 비치",
      "화기작업 허가서 사전 승인·현장 부착, 작업관계자 외 접근 통제 및 작업 종료 후 잔불 감시 철저",
      "용접봉·홀더선 피복 손상 및 충전부 노출 여부 사전 점검, 감전방지기 작동 확인 및 절연용 보호구 착용",
      "용접흄·유해가스·유해광선·화상 예방을 위한 국소배기·환기 가동 및 차광보안면·방진마스크·용접장갑 착용",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 3,
    theme: "3월 중점 테마: 밀폐공간 출입 및 산소결핍·질식 예방",
    points: [
      "피트·맨홀·탱크·집수정·배관 등 밀폐공간 출입 전 산소농도(18% 이상 23.5% 미만) 및 가연성·유독가스 농도 측정 철저",
      "연결된 파이프·덕트·밸브 차단(맹판 설치) 및 작업 전·중 연속 급·배기 환기장치 가동 유지",
      "밀폐공간 외부 감시인 1명 이상 상시 배치 및 공기호흡기·송기마스크·안전대·구명줄 등 구조장비 현장 비치",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 4,
    theme: "4월 중점 테마: 크레인 안전작업 및 양중기 작업 전 점검",
    points: [
      "크레인 작업 전 권과방지장치, 펜던트 스위치, 주행로·레일, 와이어로프 및 훅 해지장치 이상 유무 사전 점검",
      "정격하중 초과 인양 절대 금지, 줄걸이 상태·무게중심 확인 및 신호수 표준 수신호 준수",
      "화물을 매단 상태로 운전위치 이탈 금지, 인양물 하부 출입 통제 및 이상 발생 시 즉시 작업중지·설비파트 신고",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 5,
    theme: "5월 중점 테마: 위험예지훈련(TBM)과 휴먼에러 예방",
    points: [
      "에빙하우스 망각곡선(1시간 후 56%, 1일 후 66% 망각)을 고려해 매일 작업 직전 TBM으로 안전의식 환기",
      "4R 위험예지훈련(1R 현상파악 → 2R 본질추구 → 3R 대책수립 → 4R 목표설정) 실천으로 잠재 위험요인 사전 도출",
      "오조작·오판단·오작업 등 휴먼에러 방지를 위한 작업 전 전원 지적확인 및 팀 안전목표 제창 생활화",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 6,
    theme: "6월 중점 테마: 3대 재래형 재해(끼임·넘어짐·떨어짐) 예방",
    points: [
      "[끼임 예방] 작업점·기어·롤러·동력전달부 방호덮개·센서 유지, 회전체 작업 시 면장갑 착용 금지 및 정비 시 전원 차단·잠금(LOTO)",
      "[넘어짐 예방] 바닥 절삭유·윤활유 기름기 즉시 청소, 안전통로 확보·구획 표시 및 단차 구간 경계표시 실시",
      "[떨어짐 예방] 3m 미만 저소(사다리·적재함 등) 포함 고소작업 시 작업발판형 사다리 사용, 안전난간·경고라인 설치 및 안전모·안전대 착용",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 7,
    theme: "7월 중점 테마: 중량물 취급 안전 및 줄걸이(슬링벨트) 점검 기준",
    points: [
      "차량계 하역운반기계 작업 시 유도자 배치, 지반 부동침하·갓길 붕괴 방지 조치 및 작업반경 내 근로자 출입 통제",
      "지게차·운반차량 허용하중·최대적재량 초과 금지, 편하중 방지, 로프 결속 및 운전자 시야 확보 철저",
      "슬링벨트·와이어로프 작업 전 점검: 벨트 박리(봉제부 20% 이상 이탈)·본체·고리 봉재선 풀림·손상(베임·걸림·쓸림)·부식 발견 시 즉시 폐기",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 8,
    theme: "8월 중점 테마: 폭염·온열질환 예방 가이드 및 응급조치 절차",
    points: [
      "폭염(체감온도 31℃ 이상) 대비 온열질환 예방 3대 기본수칙(물·그늘(바람)·휴식) 철저 이행",
      "작업장 온·습도계 비치, 국소냉방·환기장치 가동 및 폭염특보 시 규칙적 휴식·무더운 시간대(14~17시) 옥외작업 최소화",
      "온열질환 의심자(체온 38℃ 이상·어지럼증·경련) 발생 시 즉시 작업중지, 시원한 장소 이동·수분 섭취 및 의식 저하 시 즉시 119 후송",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 9,
    theme: "9월 중점 테마: 안전불감증 예방 및 하인리히 법칙(1:29:300) 실천",
    points: [
      "하인리히 법칙(1건의 중대재해 전 29건의 경상해와 300건의 아차사고 징후 발생)에 따른 현장 불안전한 상태·행동 조기 발굴",
      "‘빨리빨리’ 조급성 및 경험 위주 관행 타파, 작업 전 사전 위험성 검토 및 표준작업절차 준수 생활화",
      "개인보호구(안전모·보안경·안전화·장갑) 100% 착용 및 아차사고·위험요인 발견 시 즉시 공유·개선 문화 조성",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 10,
    theme: "10월 중점 테마: 근골격계질환 예방 및 올바른 작업자세·스트레칭",
    points: [
      "반복 동작, 무리한 힘 사용, 부자연스러운 작업자세, 진동 및 날카로운 면 접촉 등 근골격계 유해요인 사전 개선",
      "중량물 취급 시 무릎을 굽혀 하체 힘으로 들어 올리고, 작업대 높이 조절·운반보조기구 활용으로 허리·어깨 부담 최소화",
      "작업 전·중·후 주기적인 스트레칭 실시, 적절한 휴식·작업순환 배정 및 통증·저림 전조증상 조기 관리",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 11,
    theme: "11월 중점 테마: 현장 5S 활동(정리·정돈·청소·청결·습관화)과 안전관리",
    points: [
      "[정리·정돈] 불필요한 자재·공구 과감히 처분하고 지정 위치·적재 한계선 구획 표시로 전도·충돌·낙하 사고 예방",
      "[청소·청결] 바닥 기름기·분진·이물질 즉시 제거 및 기계설비·분전반·안전통로 청결 유지로 설비 고장 및 화재 예방",
      "[습관화] 눈으로 보는 5S 기준 정착 및 전 근로자 일일 5분 정리정돈·안전점검 습관화 실천",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    month: 12,
    theme: "12월 중점 테마: 동절기 재해(화재·한랭질환·뇌심혈관·폭설) 예방",
    points: [
      "[동절기 화재 예방] 용접·그라인딩 불티 비산 방지, 난방·전열기구 과열 및 문어발식 콘센트 금지, 현장 내 모닥불·소각 엄금",
      "[한랭질환·뇌심혈관 예방] 방한장구 착용, 젖은 작업복·양말 즉시 교체, 작업 전 스트레칭 및 급격한 온도 변화 주의",
      "[시설물 안전] 배관·설비 동파 방지 점검 및 폭설 시 공장·창고 지붕 제설·출입통제로 구조물 붕괴 예방",
    ],
    fileUrl: "",
    fileName: "",
  },
];

const DEFAULT_SPECIAL_WORKS: SpecialWorkItem[] = [
  {
    code: "제1호",
    label: "고압실 내 작업(잠함공법이나 그 밖의 압기공법으로 대기압을 넘는 기압인 작업실 또는 수갱 내부에서 하는 작업만 해당한다)",
    shortTag: "제1호 · 고압실 내 작업",
    isMajor: false,
    workDesc: "고압실 내 작업(잠함공법이나 그 밖의 압기공법으로 대기압을 넘는 기압인 작업실 또는 수갱 내부에서 하는 작업만 해당한다)",
    appliedTrades: "잠함·압기공법 고압 작업실 및 수갱 내부 작업",
    legalContents: [
      "고기압 장해의 인체에 미치는 영향에 관한 사항",
      "작업의 시간·작업 방법 및 절차에 관한 사항",
      "압기공법에 관한 기초지식 및 보호구 착용에 관한 사항",
      "이상 발생 시 응급조치에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제2호",
    label: "아세틸렌 용접장치 또는 가스집합 용접장치를 사용하는 금속의 용접·용단 또는 가열작업(발생기·도관 등에 의하여 구성되는 용접장치만 해당한다)",
    shortTag: "제2호 · 가스용접·용단",
    isMajor: true,
    workDesc: "아세틸렌 용접장치 또는 가스집합 용접장치를 사용하는 금속의 용접·용단 또는 가열작업(발생기·도관 등에 의하여 구성되는 용접장치만 해당한다)",
    appliedTrades: "산소·아세틸렌·LPG 가스 절단 및 배관·철골 용접 작업",
    legalContents: [
      "용접 흄, 분진 및 유해광선 등의 유해성에 관한 사항",
      "가스용접기, 압력조정기, 호스 및 취관두(불꽃이 나오는 용접기의 앞부분) 등의 기기점검에 관한 사항",
      "작업방법·순서 및 응급처치에 관한 사항",
      "안전기 및 보호구 취급에 관한 사항",
      "화재예방 및 초기대응에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제3호",
    label: "밀폐된 장소(탱크 내 또는 환기가 극히 불량한 좁은 장소를 말한다)에서 하는 용접작업 또는 습한 장소에서 하는 전기용접 작업",
    shortTag: "제3호 · 밀폐·습한장소 용접",
    isMajor: true,
    workDesc: "밀폐된 장소(탱크 내 또는 환기가 극히 불량한 좁은 장소를 말한다)에서 하는 용접작업 또는 습한 장소에서 하는 전기용접 작업",
    appliedTrades: "탱크·피트 내부 용접 및 습윤 장소 전기용접 작업",
    legalContents: [
      "작업순서, 안전작업방법 및 수칙에 관한 사항",
      "환기설비에 관한 사항",
      "전격 방지 및 보호구 착용에 관한 사항",
      "질식 시 응급조치에 관한 사항",
      "작업환경 점검에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제4호",
    label: "폭발성·물반응성·자기반응성·자기발열성 물질, 자연발화성 액체·고체 및 인화성 액체의 제조 또는 취급작업(시험연구를 위한 취급작업은 제외한다)",
    shortTag: "제4호 · 폭발·인화성 물질",
    isMajor: true,
    workDesc: "폭발성·물반응성·자기반응성·자기발열성 물질, 자연발화성 액체·고체 및 인화성 액체의 제조 또는 취급작업(시험연구를 위한 취급작업은 제외한다)",
    appliedTrades: "위험물·인화성 액체·유기용제 취급 및 저장 작업",
    legalContents: [
      "폭발성·물반응성·자기반응성·자기발열성 물질, 자연발화성 액체·고체 및 인화성 액체의 성질이나 상태에 관한 사항",
      "폭발 한계점, 발화점 및 인화점 등에 관한 사항",
      "취급방법 및 안전수칙에 관한 사항",
      "이상 발견 시의 응급처치 및 대피 요령에 관한 사항",
      "화기·정전기·충격 및 자연발화 등의 위험방지에 관한 사항",
      "작업순서, 취급주의사항 및 방호거리 등에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제5호",
    label: "액화석유가스·수소가스 등 인화성 가스 또는 폭발성 물질 중 가스의 발생장치 취급 작업",
    shortTag: "제5호 · 인화성 가스 취급",
    isMajor: false,
    workDesc: "액화석유가스·수소가스 등 인화성 가스 또는 폭발성 물질 중 가스의 발생장치 취급 작업",
    appliedTrades: "LPG·수소 등 인화성 가스 저장설비 및 발생장치 취급 작업",
    legalContents: [
      "취급가스의 상태 및 성질에 관한 사항",
      "발생장치 등의 위험 방지에 관한 사항",
      "고압가스 저장설비 및 안전취급방법에 관한 사항",
      "설비 및 기구의 점검 요령",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제6호",
    label: "화학설비 중 반응기, 교반기·추출기의 사용 및 세척작업",
    shortTag: "제6호 · 반응기·교반기",
    isMajor: false,
    workDesc: "화학설비 중 반응기, 교반기·추출기의 사용 및 세척작업",
    appliedTrades: "반응기·교반기·추출기 운전 및 세척 작업",
    legalContents: [
      "각 계측장치의 취급 및 주의에 관한 사항",
      "투시창·수위 및 유량계 등의 점검 및 밸브의 조작주의에 관한 사항",
      "세척액의 유해성 및 인체에 미치는 영향에 관한 사항",
      "작업 절차에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제7호",
    label: "화학설비의 탱크 내 작업",
    shortTag: "제7호 · 화학설비 탱크 내",
    isMajor: false,
    workDesc: "화학설비의 탱크 내 작업",
    appliedTrades: "화학설비 탱크 내부 점검·보수·청소 작업",
    legalContents: [
      "차단장치·정지장치 및 밸브 개폐장치의 점검에 관한 사항",
      "탱크 내의 산소농도 측정 및 작업환경에 관한 사항",
      "안전보호구 및 이상 발생 시 응급조치에 관한 사항",
      "작업절차·방법 및 유해·위험에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제8호",
    label: "분말·원재료 등을 담은 호퍼(하부가 깔대기 모양으로 된 저장통)·저장창고 등 저장탱크의 내부작업",
    shortTag: "제8호 · 호퍼·저장탱크 내부",
    isMajor: false,
    workDesc: "분말·원재료 등을 담은 호퍼(하부가 깔대기 모양으로 된 저장통)·저장창고 등 저장탱크의 내부작업",
    appliedTrades: "호퍼·사일로·저장탱크 내부 점검 및 청소 작업",
    legalContents: [
      "분말·원재료의 인체에 미치는 영향에 관한 사항",
      "저장탱크 내부작업 및 복장보호구 착용에 관한 사항",
      "작업의 지정·방법·순서 및 작업환경 점검에 관한 사항",
      "팬·풍기(風旗) 조작 및 취급에 관한 사항",
      "분진 폭발에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제9호",
    label: "건조설비(위험물 관계 속부피 1㎥ 이상 또는 연료 소비량 10kg/h 이상·정격전력 10kW 이상)에 의한 물건의 가열·건조작업",
    shortTag: "제9호 · 가열·건조작업",
    isMajor: false,
    workDesc: "건조설비(위험물 관계 속부피 1㎥ 이상 또는 연료 소비량 10kg/h 이상·정격전력 10kW 이상)에 의한 물건의 가열·건조작업",
    appliedTrades: "산업용 건조로·가열설비 운전 및 정비 작업",
    legalContents: [
      "건조설비 내외면 및 기기기능의 점검에 관한 사항",
      "복장보호구 착용에 관한 사항",
      "건조 시 유해가스 및 고열 등이 인체에 미치는 영향에 관한 사항",
      "건조설비에 의한 화재·폭발 예방에 관한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제10호",
    label: "집재장치(원동기 정격출력 7.5kW 초과, 지간 경사거리 합계 350m 이상 또는 최대사용하중 200kg 이상)의 조립, 해체, 변경 또는 수리작업 및 이들 설비에 의한 집재 또는 운반 작업",
    shortTag: "제10호 · 집재장치 작업",
    isMajor: false,
    workDesc: "집재장치의 조립, 해체, 변경 또는 수리작업 및 이들 설비에 의한 집재 또는 운반 작업",
    appliedTrades: "집재장치 조립·해체·수리 및 운반 작업",
    legalContents: [
      "기계의 브레이크 비상정지장치 및 운반경로, 각종 기능 점검에 관한 사항",
      "작업 시작 전 준비사항 및 작업방법에 관한 사항",
      "취급물의 유해·위험에 관한 사항",
      "구조상의 이상 시 응급처치에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제11호",
    label: "동력에 의하여 작동되는 프레스기계를 5대 이상 보유한 사업장에서 해당 기계로 하는 작업",
    shortTag: "제11호 · 동력 프레스(5대↑)",
    isMajor: true,
    workDesc: "동력에 의하여 작동되는 프레스기계를 5대 이상 보유한 사업장에서 해당 기계로 하는 작업",
    appliedTrades: "프레스 성형·타발·절단 및 금형 작업",
    legalContents: [
      "프레스의 특성과 위험성에 관한 사항",
      "방호장치 종류와 취급에 관한 사항",
      "안전작업방법에 관한 사항",
      "프레스 안전기준에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제12호",
    label: "목재가공용 기계[둥근톱기계, 띠톱기계, 대패기계, 모떼기기계 및 라우터기(목재를 자르거나 홈을 파는 기계)만 해당하며, 휴대용은 제외한다]를 5대 이상 보유한 사업장에서 해당 기계로 하는 작업",
    shortTag: "제12호 · 목재가공용 기계",
    isMajor: false,
    workDesc: "목재가공용 기계(둥근톱·띠톱·대패·모떼기·라우터기, 휴대용 제외)를 5대 이상 보유한 사업장에서 해당 기계로 하는 작업",
    appliedTrades: "목재 절단·가공 및 받침목 제작 작업",
    legalContents: [
      "목재가공용 기계의 특성과 위험성에 관한 사항",
      "방호장치의 종류와 구조 및 취급에 관한 사항",
      "안전기준에 관한 사항",
      "안전작업방법 및 목재 취급에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제13호",
    label: "운반용 등 하역기계를 5대 이상 보유한 사업장에서의 해당 기계로 하는 작업",
    shortTag: "제13호 · 운반·하역기계(5대↑)",
    isMajor: true,
    workDesc: "운반용 등 하역기계를 5대 이상 보유한 사업장에서의 해당 기계로 하는 작업",
    appliedTrades: "지게차·운반차량 상하차 및 자재 이송 작업",
    legalContents: [
      "운반하역기계 및 부속설비의 점검에 관한 사항",
      "작업순서와 방법에 관한 사항",
      "안전운전방법에 관한 사항",
      "화물의 취급 및 작업신호에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제14호",
    label: "1톤 이상의 크레인을 사용하는 작업 또는 1톤 미만의 크레인 또는 호이스트를 5대 이상 보유한 사업장에서 해당 기계로 하는 작업(제39호의 작업은 제외한다)",
    shortTag: "제14호 · 1톤↑ 크레인",
    isMajor: true,
    workDesc: "1톤 이상의 크레인을 사용하는 작업 또는 1톤 미만의 크레인 또는 호이스트를 5대 이상 보유한 사업장에서 해당 기계로 하는 작업(제39호의 작업은 제외한다)",
    appliedTrades: "천장크레인·이동식 크레인 양중 및 줄걸이(슬링벨트·샤클) 작업",
    legalContents: [
      "방호장치의 종류, 기능 및 취급에 관한 사항",
      "걸고리·와이어로프 및 비상정지장치 등의 기계·기구 점검에 관한 사항",
      "화물의 취급 및 안전작업방법에 관한 사항",
      "신호방법 및 공동작업에 관한 사항",
      "인양 물건의 위험성 및 낙하·비래(飛來)·충돌재해 예방에 관한 사항",
      "인양물이 적재될 지반의 조건, 인양하중, 풍압 등이 인양물과 타워크레인에 미치는 영향",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제15호",
    label: "건설용 리프트·곤돌라를 이용한 작업",
    shortTag: "제15호 · 리프트·곤돌라",
    isMajor: false,
    workDesc: "건설용 리프트·곤돌라를 이용한 작업",
    appliedTrades: "리프트 자재 인양 및 곤돌라 외벽·고소 작업",
    legalContents: [
      "방호장치의 기능 및 사용에 관한 사항",
      "기계, 기구, 달기체인 및 와이어 등의 점검에 관한 사항",
      "화물의 권상·권하 작업방법 및 안전작업 지도에 관한 사항",
      "기계·기구의 특성 및 동작원리에 관한 사항",
      "신호방법 및 공동작업에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제16호",
    label: "주물 및 단조(금속을 두들기거나 눌러서 형체를 만드는 일) 작업",
    shortTag: "제16호 · 주물·단조 작업",
    isMajor: false,
    workDesc: "주물 및 단조(금속을 두들기거나 눌러서 형체를 만드는 일) 작업",
    appliedTrades: "용해·출탕·주조 및 단조 고열작업",
    legalContents: [
      "고열물의 재료 및 작업환경에 관한 사항",
      "출탕·주조 및 고열물의 취급과 안전작업방법에 관한 사항",
      "고열작업의 유해·위험 및 보호구 착용에 관한 사항",
      "안전기준 및 중량물 취급에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제17호",
    label: "전압이 75볼트 이상인 정전 및 활선작업",
    shortTag: "제17호 · 75V↑ 정전·활선",
    isMajor: true,
    workDesc: "전압이 75볼트 이상인 정전 및 활선작업",
    appliedTrades: "수변전실·분전반·설비 전기 보수 및 정전·활선 작업",
    legalContents: [
      "전기의 위험성 및 전격 방지에 관한 사항",
      "해당 설비의 보수 및 점검에 관한 사항",
      "정전작업·활선작업 시의 안전작업방법 및 순서에 관한 사항",
      "절연용 보호구, 절연용 방호구 및 활선작업용 기구 등의 사용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제18호",
    label: "콘크리트 파쇄기를 사용하여 하는 파쇄작업(2미터 이상인 구축물의 파쇄작업만 해당한다)",
    shortTag: "제18호 · 콘크리트 파쇄(2m↑)",
    isMajor: false,
    workDesc: "콘크리트 파쇄기를 사용하여 하는 파쇄작업(2미터 이상인 구축물의 파쇄작업만 해당한다)",
    appliedTrades: "2m 이상 콘크리트 구조물 파쇄·해체 작업",
    legalContents: [
      "콘크리트 해체 요령과 방호거리에 관한 사항",
      "작업안전조치 및 안전기준에 관한 사항",
      "파쇄기의 조작 및 공통작업 신호에 관한 사항",
      "보호구 및 방호장비 등에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제19호",
    label: "굴착면의 높이가 2미터 이상이 되는 지반 굴착(터널 및 수직갱 외의 갱 굴착은 제외한다)작업",
    shortTag: "제19호 · 2m↑ 지반굴착",
    isMajor: false,
    workDesc: "굴착면의 높이가 2미터 이상이 되는 지반 굴착(터널 및 수직갱 외의 갱 굴착은 제외한다)작업",
    appliedTrades: "터파기·사면 굴착·관로 트렌치 굴착 작업",
    legalContents: [
      "지반의 형태·구조 및 굴착 요령에 관한 사항",
      "지반의 붕괴재해 예방에 관한 사항",
      "붕괴 방지용 구조물 설치 및 작업방법에 관한 사항",
      "보호구의 종류 및 사용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제20호",
    label: "흙막이 지보공의 보강 또는 동바리를 설치하거나 해체하는 작업",
    shortTag: "제20호 · 흙막이 지보공",
    isMajor: false,
    workDesc: "흙막이 지보공의 보강 또는 동바리를 설치하거나 해체하는 작업",
    appliedTrades: "흙막이 가시설·띠장·버팀보 설치 및 해체 작업",
    legalContents: [
      "작업안전 점검 요령과 방법에 관한 사항",
      "동바리의 운반·취급 및 설치 시 안전작업에 관한 사항",
      "해체작업 순서와 안전기준에 관한 사항",
      "보호구 취급 및 사용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제21호",
    label: "터널 안에서의 굴착작업(굴착용 기계를 사용하여 하는 굴착작업 중 근로자가 칼날 밑에 접근하지 않고 하는 작업은 제외한다) 또는 같은 작업에서의 터널 거푸집 지보공의 조립 또는 콘크리트 작업",
    shortTag: "제21호 · 터널 굴착·지보공",
    isMajor: false,
    workDesc: "터널 안에서의 굴착작업 또는 같은 작업에서의 터널 거푸집 지보공의 조립 또는 콘크리트 작업",
    appliedTrades: "터널 내부 굴착·거푸집 지보공 및 콘크리트 작업",
    legalContents: [
      "작업환경의 점검 요령과 방법에 관한 사항",
      "붕괴 방지용 구조물 설치 및 안전작업 방법에 관한 사항",
      "재료의 운반 및 취급·설치의 안전기준에 관한 사항",
      "보호구의 종류 및 사용에 관한 사항",
      "소화설비의 설치장소 및 사용방법에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제22호",
    label: "굴착면의 높이가 2미터 이상이 되는 암석의 굴착작업",
    shortTag: "제22호 · 2m↑ 암석 굴착",
    isMajor: false,
    workDesc: "굴착면의 높이가 2미터 이상이 되는 암석의 굴착작업",
    appliedTrades: "암반 발파·천공 및 2m 이상 암석 굴착 작업",
    legalContents: [
      "폭발물 취급 요령과 대피 요령에 관한 사항",
      "안전거리 및 안전기준에 관한 사항",
      "방호물의 설치 및 기준에 관한 사항",
      "보호구 및 신호방법 등에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제23호",
    label: "높이가 2미터 이상인 물건을 쌓거나 무너뜨리는 작업(하역기계로만 하는 작업은 제외한다)",
    shortTag: "제23호 · 2m↑ 물건 적재·해체",
    isMajor: false,
    workDesc: "높이가 2미터 이상인 물건을 쌓거나 무너뜨리는 작업(하역기계로만 하는 작업은 제외한다)",
    appliedTrades: "강관·코일·원부자재 2m 이상 적재 및 해체 작업",
    legalContents: [
      "원부재료의 취급 방법 및 요령에 관한 사항",
      "물건의 위험성·낙하 및 붕괴재해 예방에 관한 사항",
      "적재방법 및 전도 방지에 관한 사항",
      "보호구 착용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제24호",
    label: "선박에 짐을 쌓거나 부리거나 이동시키는 작업",
    shortTag: "제24호 · 선박 하역 작업",
    isMajor: false,
    workDesc: "선박에 짐을 쌓거나 부리거나 이동시키는 작업",
    appliedTrades: "부두·선박 화물 선적·양하 및 이송 작업",
    legalContents: [
      "하역 기계·기구의 운전방법에 관한 사항",
      "운반·이송경로의 안전작업방법 및 기준에 관한 사항",
      "중량물 취급 요령과 신호 요령에 관한 사항",
      "작업안전 점검과 보호구 취급에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제25호",
    label: "거푸집 동바리의 조립 또는 해체작업",
    shortTag: "제25호 · 거푸집 동바리",
    isMajor: false,
    workDesc: "거푸집 동바리의 조립 또는 해체작업",
    appliedTrades: "건축·토목 거푸집 동바리 조립 및 해체 작업",
    legalContents: [
      "동바리의 조립방법 및 작업 절차에 관한 사항",
      "조립재료의 취급방법 및 설치기준에 관한 사항",
      "조립·해체 시의 사고 예방에 관한 사항",
      "보호구 착용 및 점검에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제26호",
    label: "비계의 조립·해체 또는 변경 작업",
    shortTag: "제26호 · 비계 조립·해체",
    isMajor: true,
    workDesc: "비계의 조립·해체 또는 변경 작업",
    appliedTrades: "시스템비계·강관비계·이동식비계 설치 및 해체 작업",
    legalContents: [
      "비계의 조립순서 및 방법에 관한 사항",
      "비계작업의 재료 취급 및 설치에 관한 사항",
      "추락재해 방지에 관한 사항",
      "보호구 착용에 관한 사항",
      "비계상부 작업 시 최대 적재하중에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제27호",
    label: "건축물의 골조, 다리의 상부구조 또는 탑의 금속제의 부재로 구성되는 것(5미터 이상인 것만 해당한다)의 조립·해체 또는 변경작업",
    shortTag: "제27호 · 5m↑ 철골 조립·해체",
    isMajor: false,
    workDesc: "건축물의 골조, 다리의 상부구조 또는 탑의 금속제의 부재로 구성되는 것(5미터 이상인 것만 해당한다)의 조립·해체 또는 변경작업",
    appliedTrades: "5m 이상 공장 철골·트러스·탑 구조물 조립 및 해체 작업",
    legalContents: [
      "건립 및 버팀대의 설치순서에 관한 사항",
      "조립·해체 시의 추락재해 및 위험요인에 관한 사항",
      "건립용 기계의 조작 및 작업신호 방법에 관한 사항",
      "안전장비 착용 및 해체순서에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제28호",
    label: "처마 높이가 5미터 이상인 목조건축물의 구조 부재의 조립이나 건축물의 지붕 또는 외벽 밑에서의 설치작업",
    shortTag: "제28호 · 5m↑ 목조·지붕·외벽",
    isMajor: false,
    workDesc: "처마 높이가 5미터 이상인 목조건축물의 구조 부재의 조립이나 건축물의 지붕 또는 외벽 밑에서의 설치작업",
    appliedTrades: "지붕 채광창·판넬 교체 및 외벽 보수·설치 작업",
    legalContents: [
      "붕괴·추락 및 재해 방지에 관한 사항",
      "부재의 강도·재질 및 특성에 관한 사항",
      "조립·설치 순서 및 안전작업방법에 관한 사항",
      "보호구 착용 및 작업 점검에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제29호",
    label: "콘크리트 인공구조물(그 높이가 2미터 이상인 것만 해당한다)의 해체 또는 파괴작업",
    shortTag: "제29호 · 2m↑ 구조물 해체",
    isMajor: false,
    workDesc: "콘크리트 인공구조물(그 높이가 2미터 이상인 것만 해당한다)의 해체 또는 파괴작업",
    appliedTrades: "2m 이상 콘크리트 구조물 철거·해체 작업",
    legalContents: [
      "콘크리트 해체기계의 점검에 관한 사항",
      "파괴 시의 안전거리 및 대피 요령에 관한 사항",
      "작업방법·순서 및 신호 방법 등에 관한 사항",
      "해체·파괴 시의 작업안전기준 및 보호구에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제30호",
    label: "타워크레인을 설치(상승작업을 포함한다)·해체하는 작업",
    shortTag: "제30호 · 타워크레인 설치·해체",
    isMajor: false,
    workDesc: "타워크레인을 설치(상승작업을 포함한다)·해체하는 작업",
    appliedTrades: "타워크레인 설치·마스트 상승·해체 작업",
    legalContents: [
      "붕괴·추락 및 재해 방지에 관한 사항",
      "설치·해체 순서 및 안전작업방법에 관한 사항",
      "부재의 구조·재질 및 특성에 관한 사항",
      "신호방법 및 요령에 관한 사항",
      "이상 발생 시 응급조치에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제31호",
    label: "보일러(소형 보일러 및 일정 전열면적 이하 증기·온수·관류보일러 제외)의 설치 및 취급 작업",
    shortTag: "제31호 · 보일러 설치·취급",
    isMajor: false,
    workDesc: "보일러(소형 보일러 및 일정 전열면적 이하 증기·온수·관류보일러 제외)의 설치 및 취급 작업",
    appliedTrades: "산업용 보일러 설치·운전·점검 작업",
    legalContents: [
      "기계 및 기기 점화장치 계측기의 점검에 관한 사항",
      "열관리 및 방호장치에 관한 사항",
      "작업순서 및 방법에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제32호",
    label: "게이지 압력을 제곱센티미터당 1킬로그램 이상으로 사용하는 압력용기의 설치 및 취급작업",
    shortTag: "제32호 · 압력용기 설치·취급",
    isMajor: false,
    workDesc: "게이지 압력을 제곱센티미터당 1킬로그램 이상으로 사용하는 압력용기의 설치 및 취급작업",
    appliedTrades: "에어리시버 탱크·압력용기 설치 및 취급 작업",
    legalContents: [
      "안전시설 및 안전기준에 관한 사항",
      "압력용기의 위험성에 관한 사항",
      "용기 취급 및 설치기준에 관한 사항",
      "작업안전 점검 방법 및 요령에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제33호",
    label: "방사선 업무에 관계되는 작업(의료 및 실험용은 제외한다)",
    shortTag: "제33호 · 방사선 업무",
    isMajor: false,
    workDesc: "방사선 업무에 관계되는 작업(의료 및 실험용은 제외한다)",
    appliedTrades: "비파괴검사(RT) 등 산업용 방사선 취급 작업",
    legalContents: [
      "방사선의 유해·위험 및 인체에 미치는 영향",
      "방사선의 측정기기 기능의 점검에 관한 사항",
      "방호벽 방호거리 및 방사선물질의 취급 요령에 관한 사항",
      "응급처치 및 보호구 착용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제34호",
    label: "밀폐공간에서의 작업",
    shortTag: "제34호 · 밀폐공간",
    isMajor: true,
    workDesc: "밀폐공간에서의 작업",
    appliedTrades: "맨홀·피트·탱크·집수정·관로 내부 점검 및 청소 작업",
    legalContents: [
      "산소농도 측정 및 작업환경에 관한 사항",
      "사고 시의 응급처치 및 비상 시 구출에 관한 사항",
      "보호구 착용 및 보호 장비 사용에 관한 사항",
      "작업내용 안전작업방법 및 절차에 관한 사항",
      "장비·설비 및 시설 등의 안전점검에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제35호",
    label: "허가 또는 관리 대상 유해물질의 제조 또는 취급작업",
    shortTag: "제35호 · 관리대상 유해물질",
    isMajor: true,
    workDesc: "허가 또는 관리 대상 유해물질의 제조 또는 취급작업",
    appliedTrades: "관리대상 유해화학물질·도료·세척제·산·알칼리 취급 작업",
    legalContents: [
      "취급물질의 성질 및 상태에 관한 사항",
      "유해물질이 인체에 미치는 영향",
      "국소배기장치 및 안전설비에 관한 사항",
      "안전작업방법 및 보호구 사용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제36호",
    label: "로봇작업",
    shortTag: "제36호 · 로봇작업",
    isMajor: false,
    workDesc: "로봇작업",
    appliedTrades: "산업용 로봇 교시·점검·보수 및 운전 작업",
    legalContents: [
      "로봇의 기본원리·구조 및 작업방법에 관한 사항",
      "이상 발생 시 응급조치에 관한 사항",
      "안전시설 및 안전기준에 관한 사항",
      "조작방법 및 작업순서에 관한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제37호",
    label: "석면해체·제거작업",
    shortTag: "제37호 · 석면해체·제거",
    isMajor: false,
    workDesc: "석면해체·제거작업",
    appliedTrades: "슬레이트·보온재 등 석면 함유 자재 해체·제거 작업",
    legalContents: [
      "석면의 특성과 위험성",
      "석면해체·제거의 작업방법에 관한 사항",
      "장비 및 보호구 사용에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제38호",
    label: "가연물이 있는 장소에서 하는 화재위험작업",
    shortTag: "제38호 · 화재위험작업",
    isMajor: true,
    workDesc: "가연물이 있는 장소에서 하는 화재위험작업",
    appliedTrades: "용접·용단·그라인딩 등 불꽃·불티 발생 화기작업",
    legalContents: [
      "작업준비 및 작업절차에 관한 사항",
      "작업장 내 위험물, 가연물의 사용·보관·설치 현황에 관한 사항",
      "화재위험작업에 따른 인근 인화성 액체에 대한 방호조치에 관한 사항",
      "화재위험작업으로 인한 불꽃, 불티 등의 흩날림 방지 조치에 관한 사항",
      "인화성 액체의 증기가 남아 있지 않도록 환기 등의 조치에 관한 사항",
      "화재감시자의 직무 및 피난교육 등 비상조치에 관한 사항",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
  {
    code: "제39호",
    label: "타워크레인을 사용하는 작업 시 신호업무를 하는 작업",
    shortTag: "제39호 · 타워크레인 신호",
    isMajor: false,
    workDesc: "타워크레인을 사용하는 작업 시 신호업무를 하는 작업",
    appliedTrades: "타워크레인 양중 유도 및 신호수 업무",
    legalContents: [
      "타워크레인의 기계적 특성 및 방호장치 등에 관한 사항",
      "화물의 취급 및 안전작업방법에 관한 사항",
      "신호방법 및 요령에 관한 사항",
      "인양 물건의 위험성 및 낙하·비래·충돌재해 예방에 관한 사항",
      "인양물이 적재될 지반의 조건, 인양하중, 풍압 등이 인양물과 타워크레인에 미치는 영향",
      "그 밖에 안전·보건관리에 필요한 사항",
    ],
    fileUrl: "",
    fileName: "",
  },
];

function getTodayYmd() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const TIME_OPTIONS_30M: string[] = (() => {
  const list: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 30) {
      list.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  return list;
})();

function formatEduDuration(start: string, end: string): string {
  if (!start || !end) return "";
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (
    Number.isNaN(sh) ||
    Number.isNaN(sm) ||
    Number.isNaN(eh) ||
    Number.isNaN(em)
  ) {
    return `${start} ~ ${end}`;
  }
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60;
  if (diff > 240) {
    diff -= 60; // 4시간 초과 시 점심시간 1시간 자동 제외
  }
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
let durLabel = "";
  if (hours > 0 && mins > 0) durLabel = `${hours}시간 ${mins}분`;
  else if (hours > 0) durLabel = `${hours}시간`;
  else durLabel = `${mins}분`;
  return `${start} ~ ${end} (${durLabel})`;
}

function getDefaultEduTimeRange(typeKey?: EduTypeKey | null): {
  start: string;
  end: string;
} {
  switch (typeKey) {
    case "신규":
    case "특별":
    case "관리감독자":
      return { start: "08:00", end: "17:00" };
    case "월별":
    case "정기":
      return { start: "08:00", end: "10:00" };
    case "MSDS":
    default:
      return { start: "08:00", end: "09:00" };
  }
}

async function uploadMaterialToStorage(
  file: File,
  folder: string
): Promise<{ url: string; originalName: string }> {
  const rawExt = file.name.includes(".") ? file.name.split(".").pop() || "pdf" : "pdf";
  const safeExt = rawExt.replace(/[^a-zA-Z0-9]/g, "") || "pdf";
  const safePath = `${folder}/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}.${safeExt}`;

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(safePath, file, {
      upsert: true,
      contentType: file.type || undefined,
    });

  if (error) {
    throw new Error(
      `${error.message}\n(Supabase SQL Editor에서 safety-edu-files Storage 버킷 생성 SQL을 먼저 실행해 주세요.)`
    );
  }

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(safePath);
  return {
    url: data.publicUrl,
    originalName: file.name,
  };
}

async function triggerOriginalFileDownload(url: string, originalName: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("fetch failed");
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = originalName || "교육자료.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  } catch {
    const a = document.createElement("a");
    a.href = url;
    a.download = originalName || "교육자료.pdf";
    a.target = "_blank";
    a.rel = "noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

/** PDF URL(또는 이미지 URL)을 인쇄용 고해상도 페이지 이미지 배열로 변환 */
async function renderMaterialFileToPrintPages(
  file: AttachedMaterialFile
): Promise<{ pages: string[]; unsupportedReason?: string }> {
  const cleanUrl = (file.url || "").split("?")[0].toLowerCase();
  const cleanName = (file.name || "").toLowerCase();

  if (
    cleanUrl.endsWith(".png") ||
    cleanUrl.endsWith(".jpg") ||
    cleanUrl.endsWith(".jpeg") ||
    cleanUrl.endsWith(".webp") ||
    cleanName.endsWith(".png") ||
    cleanName.endsWith(".jpg") ||
    cleanName.endsWith(".jpeg") ||
    cleanName.endsWith(".webp")
  ) {
    return { pages: [file.url] };
  }

  if (!cleanUrl.endsWith(".pdf") && !cleanName.endsWith(".pdf")) {
    return {
      pages: [],
      unsupportedReason: `'${file.name}' 파일은 PDF가 아니므로 [교육자료 다운로드] 후 별도 출력해 주세요.`,
    };
  }

  // 브라우저에 pdfjsLib 동적 로드 (별도 npm 패키지 설치 불필요)
  const w = window as unknown as {
    pdfjsLib?: {
      GlobalWorkerOptions: { workerSrc: string };
      getDocument: (src: string) => {
        promise: Promise<{
          numPages: number;
          getPage: (n: number) => Promise<{
            getViewport: (opts: { scale: number }) => { width: number; height: number };
            render: (opts: {
              canvasContext: CanvasRenderingContext2D;
              viewport: { width: number; height: number };
            }) => { promise: Promise<void> };
          }>;
        }>;
      };
    };
  };

  if (!w.pdfjsLib) {
    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector('script[data-pdfjs="true"]');
      if (existing) {
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", () =>
          reject(new Error("PDF 뷰어 스크립트 로드 실패"))
        );
        return;
      }
      const script = document.createElement("script");
      script.src =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.async = true;
      script.setAttribute("data-pdfjs", "true");
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("PDF 뷰어 스크립트 로드 실패"));
      document.head.appendChild(script);
    });
  }

  if (!w.pdfjsLib) {
    return {
      pages: [],
      unsupportedReason: "PDF 변환기를 불러오지 못했습니다. 다운로드 후 인쇄해 주세요.",
    };
  }

  w.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  const pdfDoc = await w.pdfjsLib.getDocument(file.url).promise;
  const maxPages = Math.min(pdfDoc.numPages, 40);
  const renderedPages: string[] = [];

  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    const page = await pdfDoc.getPage(pageNo);
    const viewport = page.getViewport({ scale: 1.55 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport }).promise;
    renderedPages.push(canvas.toDataURL("image/jpeg", 0.86));
  }

  return { pages: renderedPages };
}

async function resizeImageToDataUrl(
  file: File,
  maxWidth = 900,
  quality = 0.78
): Promise<string> {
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
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function SignaturePadBox({
  value,
  onChange,
  height = 150,
  placeholder = "여기에 손가락 또는 마우스로 서명해 주세요",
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

  function getPos(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      const t = e.touches[0] || e.changedTouches[0];
      return { x: t.clientX - rect.left, y: t.clientY - rect.top };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function startDraw(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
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

  function moveDraw(
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) {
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
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
        <button
          type="button"
          className="btn secondary"
          style={{ padding: "4px 10px", fontSize: 12 }}
          onClick={clearPad}
        >
          서명 지우기
        </button>
      </div>
    </div>
  );
}

/** A4 교육일지 양식 렌더링 공용 컴포넌트 (교육방법 · 사용교재 · 인원현황 · 2단 고정 서명 격자 포함) */
function EduA4Document({
  legalBasis,
  hideApprovalBox,
  partnerName,
  eduDate,
  eduDuration,
  eduTitle,
  eduPlace,
  instructorDisplay,
  eduMethods,
  materialNames,
  attendees,
  specialHeader,
  docSubject,
  eduSections,
  photo1Url,
  photo2Url,
}: {
  legalBasis: string;
  hideApprovalBox: boolean;
  partnerName: string;
  eduDate: string;
  eduDuration: string;
  eduTitle: string;
  eduPlace: string;
  instructorDisplay: string;
  eduMethods: string[];
  materialNames: string;
  attendees: AttendeeItem[];
  specialHeader?: { code: string; workDesc: string; appliedTrades: string } | null;
  docSubject: string;
  eduSections: EduContentSection[];
  photo1Url: string;
  photo2Url: string;
}) {
const attachedPhotos = [photo1Url, photo2Url].filter(Boolean);
  const attachedPhotoCount = attachedPhotos.length;
  const signedCount = attendees.filter((a) => !!a.signDataUrl).length;

  // 2페이지(사진·확인문구·서명란) 고정 출력: 최소 10칸(좌 1~5, 우 6~10), 11명 이상 자동 확장
  const signTotalSlots = Math.max(10, Math.ceil(attendees.length / 2) * 2);
  const signHalfSlots = signTotalSlots / 2;

  const signSheetTitle = (() => {
    if (eduTitle.includes("특별")) return "특별안전교육 서명란";
    if (eduTitle.includes("신규")) return "신규안전교육 서명란";
    if (eduTitle.includes("정기")) return "정기안전교육 서명란";
    if (eduTitle.includes("관리감독자")) return "관리감독자 안전교육 서명란";
    if (eduTitle.includes("MSDS")) return "MSDS 교육 서명란";
    return `${eduTitle} 서명란`;
  })();

return (
    <>
    <div
      className="a4-sheet"
      style={{
        background: "#fff",
        border: "1px solid #cbd5e1",
        borderRadius: 12,
        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
        padding: "24px 26px",
        color: "#0f172a",
      }}
    >
{/* 문서 상단 타이틀 및 선택적 결재란(담당 · 검토 · 확인) */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 14,
          marginBottom: 12,
          borderBottom: "2px solid #0f172a",
          paddingBottom: 9,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: "0 0 4px 0", fontSize: 22, letterSpacing: "0.04em" }}>
            안전보건교육 실시 일지
          </h1>
          <div style={{ fontSize: 11.5, color: "#334155" }}>{legalBasis}</div>
        </div>

        {!hideApprovalBox && (
          <table
            style={{
              width: "auto",
              minWidth: 0,
              marginLeft: "auto",
              flexShrink: 0,
              borderCollapse: "collapse",
              fontSize: 11.5,
              textAlign: "center",
            }}
          >
            <tbody>
              <tr>
                <th
                  rowSpan={2}
                  style={{
                    border: "1px solid #334155",
                    background: "#f1f5f9",
                    padding: "4px 5px",
                    width: 24,
                    textAlign: "center",
                    lineHeight: 1.35,
                  }}
                >
                  결<br />재
                </th>
                <th
                  style={{
                    border: "1px solid #334155",
                    background: "#f1f5f9",
                    padding: "4px 6px",
                    width: 58,
                    textAlign: "center",
                  }}
                >
                  담당
                </th>
                <th
                  style={{
                    border: "1px solid #334155",
                    background: "#f1f5f9",
                    padding: "4px 6px",
                    width: 58,
                    textAlign: "center",
                  }}
                >
                  검토
                </th>
                <th
                  style={{
                    border: "1px solid #334155",
                    background: "#f1f5f9",
                    padding: "4px 6px",
                    width: 58,
                    textAlign: "center",
                  }}
                >
                  확인
                </th>
              </tr>
              <tr>
                <td style={{ border: "1px solid #334155", height: 48, width: 58 }} />
                <td style={{ border: "1px solid #334155", height: 48, width: 58 }} />
                <td style={{ border: "1px solid #334155", height: 48, width: 58 }} />
              </tr>
            </tbody>
          </table>
        )}
      </div>

      {/* 기본정보 요약 표 */}
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 12,
          marginBottom: 10,
        }}
      >
        <tbody>
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                width: "16%",
                textAlign: "left",
              }}
            >
업체명
            </th>
            <td style={{ border: "1px solid #475569", padding: "6px 9px", width: "34%" }}>
              <b>{partnerName}</b>
            </td>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                width: "16%",
                textAlign: "left",
              }}
            >
              교육 일자
            </th>
            <td style={{ border: "1px solid #475569", padding: "6px 9px", width: "34%" }}>
              {eduDate} {eduDuration ? `(${eduDuration})` : ""}
            </td>
          </tr>
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                textAlign: "left",
              }}
            >
              교육 구분
            </th>
            <td style={{ border: "1px solid #475569", padding: "6px 9px" }}>
              <b>{eduTitle}</b>
            </td>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                textAlign: "left",
              }}
            >
              교육 장소
            </th>
            <td style={{ border: "1px solid #475569", padding: "6px 9px" }}>
              {eduPlace.trim() || " "}
            </td>
          </tr>
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                textAlign: "left",
              }}
            >
              교육 강사
            </th>
            <td style={{ border: "1px solid #475569", padding: "6px 9px" }}>
              {instructorDisplay || " "}
            </td>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                textAlign: "left",
              }}
            >
              인원 현황
            </th>
            <td style={{ border: "1px solid #475569", padding: "6px 9px" }}>
              대상 <b>{attendees.length}</b>명 / 참석 <b>{attendees.length}</b>명 (서명{" "}
              <b>{signedCount}</b>명)
            </td>
          </tr>
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                textAlign: "left",
              }}
            >
              교육 방법
            </th>
            <td style={{ border: "1px solid #475569", padding: "6px 9px" }}>
              {EDU_METHODS_OPTIONS.map((m) => (
                <span key={m} style={{ marginRight: 8, whiteSpace: "nowrap" }}>
                  {eduMethods.includes(m) ? "☑" : "☐"} {m}
                </span>
              ))}
            </td>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                textAlign: "left",
              }}
            >
              사용 교재
            </th>
            <td style={{ border: "1px solid #475569", padding: "6px 9px" }}>
              {materialNames.trim() || "현장 안전보건 교육자료"}
            </td>
          </tr>
          {specialHeader && (
            <tr>
              <th
                style={{
                  border: "1px solid #475569",
                  background: "#f1f5f9",
                  padding: "6px 9px",
                  textAlign: "left",
                }}
              >
                특별교육 항목
              </th>
              <td colSpan={3} style={{ border: "1px solid #475569", padding: "6px 9px" }}>
                <b>
                  [{specialHeader.code}] {specialHeader.workDesc}
                </b>
                {specialHeader.appliedTrades && (
                  <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>
                    ※ 적용 공종: {specialHeader.appliedTrades}
                  </div>
                )}
              </td>
            </tr>
          )}
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                textAlign: "left",
              }}
            >
              교육 주제
            </th>
            <td colSpan={3} style={{ border: "1px solid #475569", padding: "6px 9px" }}>
              <b style={{ fontSize: 12.5 }}>{docSubject}</b>
            </td>
          </tr>
        </tbody>
      </table>

      {/* 주요 교육 내용 및 안전보건 수칙 */}
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 12,
          marginBottom: 10,
        }}
      >
        <thead>
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "6px 9px",
                textAlign: "center",
                fontSize: 12.5,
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
                padding: "9px 11px",
                lineHeight: 1.58,
              }}
            >
              {eduSections.map((sec, sIdx) => (
                <div
                  key={`${sec.heading}-${sIdx}`}
                  style={{ marginBottom: sIdx < eduSections.length - 1 ? 8 : 0 }}
                >
                  <b>{sec.heading}</b>
                  {sec.subHeading && (
                    <div style={{ fontWeight: 700, marginTop: 2 }}>{sec.subHeading}</div>
                  )}
                  {sec.bullets.length > 0 && (
                    <ul style={{ margin: "3px 0 0 18px", padding: 0 }}>
                      {sec.bullets.map((line, bIdx) => (
                        <li key={`${bIdx}-${line.slice(0, 12)}`}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </td>
          </tr>
        </tbody>
      </table>

<div
        style={{
          textAlign: "right",
          fontSize: 11,
          color: "#64748b",
          marginTop: 6,
        }}
      >
        {attachedPhotoCount > 0
          ? "※ 교육 실시 사진 및 참석자 서명란은 다음 페이지(2페이지)에 있습니다."
          : "※ 참석자 서명란은 다음 페이지(2페이지)에 있습니다."}
      </div>
    </div>

    {/* 2페이지: 종류별 서명란 제목 + 교육 실시 사진(첨부 시) + 확인 문구 + 서명란 */}
    <div
      className="a4-sheet a4-sign-sheet"
      style={{
        background: "#fff",
        border: "1px solid #cbd5e1",
        borderRadius: 12,
        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
        padding: "24px 26px",
        marginTop: 18,
        color: "#0f172a",
      }}
    >
      <div
        style={{
          borderBottom: "2px solid #0f172a",
          paddingBottom: 8,
          marginBottom: 12,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 10,
        }}
      >
        <div>
          <h2 style={{ margin: "0 0 3px 0", fontSize: 19, letterSpacing: "0.03em" }}>
            {signSheetTitle}
          </h2>
          <div style={{ fontSize: 11.5, color: "#334155" }}>{legalBasis}</div>
        </div>
        <div style={{ fontSize: 12, color: "#334155", textAlign: "right" }}>
          대상 <b>{attendees.length}</b>명 / 서명 <b>{signedCount}</b>명
        </div>
      </div>

      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 11.5,
          marginBottom: 12,
        }}
      >
        <tbody>
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "5px 8px",
                width: "15%",
                textAlign: "left",
              }}
            >
              업체명
            </th>
            <td style={{ border: "1px solid #475569", padding: "5px 8px", width: "35%" }}>
              <b>{partnerName}</b>
            </td>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "5px 8px",
                width: "15%",
                textAlign: "left",
              }}
            >
              교육 일자
            </th>
            <td style={{ border: "1px solid #475569", padding: "5px 8px", width: "35%" }}>
              {eduDate} {eduDuration ? `(${eduDuration})` : ""}
            </td>
          </tr>
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "5px 8px",
                textAlign: "left",
              }}
            >
              교육 구분
            </th>
            <td style={{ border: "1px solid #475569", padding: "5px 8px" }}>
              <b>{eduTitle}</b>
            </td>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "5px 8px",
                textAlign: "left",
              }}
            >
              교육 장소
            </th>
            <td style={{ border: "1px solid #475569", padding: "5px 8px" }}>
              {eduPlace.trim() || " "}
            </td>
          </tr>
          <tr>
            <th
              style={{
                border: "1px solid #475569",
                background: "#f1f5f9",
                padding: "5px 8px",
                textAlign: "left",
              }}
            >
              교육 주제
            </th>
            <td colSpan={3} style={{ border: "1px solid #475569", padding: "5px 8px" }}>
              <b>{docSubject}</b>
            </td>
          </tr>
        </tbody>
      </table>

      {/* 현장 안전보건교육 실시 사진 (미첨부 시 사진 칸 전체 숨김) */}
      {attachedPhotoCount > 0 && (
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 12,
            marginBottom: 12,
            breakInside: "avoid",
            pageBreakInside: "avoid",
          }}
        >
          <thead>
            <tr>
              <th
                colSpan={attachedPhotoCount}
                style={{
                  border: "1px solid #475569",
                  background: "#f1f5f9",
                  padding: "5px 9px",
                  textAlign: "center",
                }}
              >
                현장 안전보건교육 실시 사진 ({attachedPhotoCount}매 첨부)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              {attachedPhotos.map((pUrl, idx) => (
                <td
                  key={idx}
                  style={{
                    border: "1px solid #475569",
                    width: attachedPhotoCount === 1 ? "100%" : "50%",
                    height: 220,
                    padding: 8,
                    textAlign: "center",
                    verticalAlign: "middle",
                    background: "#ffffff",
                  }}
                >
                  <img
                    src={pUrl}
                    alt={`교육 실시 사진 #${idx + 1}`}
                    style={{
                      width: "100%",
                      height: 204,
                      objectFit: "contain",
                      background: "#f8fafc",
                      borderRadius: 4,
                      display: "block",
                      margin: "0 auto",
                    }}
                  />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      )}

      <div
        style={{
          textAlign: "center",
          fontSize: 12,
          color: "#334155",
          margin: "10px 0 10px",
          fontWeight: 600,
        }}
      >
        산업안전보건법 제29조에 의거 위와 같이 안전보건교육을 성실히 실시하였음을 확인합니다.
      </div>

      <table
        className="edu-sign-grid-table"
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 11.5,
          textAlign: "center",
        }}
      >
        <thead>
          <tr style={{ background: "#f1f5f9" }}>
            <th style={{ border: "1px solid #475569", padding: "5px 4px", width: 38 }}>
              번호
            </th>
            <th style={{ border: "1px solid #475569", padding: "5px 6px", width: "21%" }}>
              성명
            </th>
            <th
              style={{
                border: "1px solid #475569",
                borderRight: "2px solid #334155",
                padding: "5px 6px",
                width: "22%",
              }}
            >
              본인 서명
            </th>
            <th style={{ border: "1px solid #475569", padding: "5px 4px", width: 38 }}>
              번호
            </th>
            <th style={{ border: "1px solid #475569", padding: "5px 6px", width: "21%" }}>
              성명
            </th>
            <th style={{ border: "1px solid #475569", padding: "5px 6px" }}>
              본인 서명
            </th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: signHalfSlots }, (_, rowIdx) => {
            const leftIdx = rowIdx;
            const rightIdx = rowIdx + signHalfSlots;
            const leftAtt = attendees[leftIdx];
            const rightAtt = attendees[rightIdx];

            return (
              <tr key={rowIdx}>
                {/* 좌측 칸 */}
                <td style={{ border: "1px solid #475569", padding: "4px", height: 34 }}>
                  {leftIdx + 1}
                </td>
                <td style={{ border: "1px solid #475569", padding: "4px 6px" }}>
                  <b>{leftAtt ? leftAtt.name : ""}</b>
                </td>
                <td
                  style={{
                    border: "1px solid #475569",
                    borderRight: "2px solid #334155",
                    padding: "2px 4px",
                  }}
                >
                  {leftAtt && leftAtt.signDataUrl ? (
                    <img
                      src={leftAtt.signDataUrl}
                      alt={`${leftAtt.name} 서명`}
                      style={{ maxHeight: 28, maxWidth: 85, objectFit: "contain" }}
                    />
                  ) : (
                    ""
                  )}
                </td>

                {/* 우측 칸 */}
                <td style={{ border: "1px solid #475569", padding: "4px" }}>
                  {rightIdx + 1}
                </td>
                <td style={{ border: "1px solid #475569", padding: "4px 6px" }}>
                  <b>{rightAtt ? rightAtt.name : ""}</b>
                </td>
                <td style={{ border: "1px solid #475569", padding: "2px 4px" }}>
                  {rightAtt && rightAtt.signDataUrl ? (
                    <img
                      src={rightAtt.signDataUrl}
                      alt={`${rightAtt.name} 서명`}
                      style={{ maxHeight: 28, maxWidth: 85, objectFit: "contain" }}
                    />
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
    </>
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

  // 상단 탭 및 보기 옵션
  const [activeTab, setActiveTab] = useState<ActiveTabKey>("write");
  const [largeFont, setLargeFont] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState("");

  // ==================== [교육 내용 및 교육자료 파일 마스터 상태] ====================
  const [baseContentsMap, setBaseContentsMap] = useState<Record<EduTypeKey, string[]>>({
    신규: [...EDU_TYPE_META["신규"].baseContents],
    정기: [...EDU_TYPE_META["정기"].baseContents],
    특별: [...EDU_TYPE_META["특별"].baseContents],
    관리감독자: [...EDU_TYPE_META["관리감독자"].baseContents],
    MSDS: [...EDU_TYPE_META["MSDS"].baseContents],
    월별: [...EDU_TYPE_META["월별"].baseContents],
  });
  const [baseMaterialMap, setBaseMaterialMap] = useState<
    Record<EduTypeKey, { url: string; name: string }>
  >({
    신규: { url: "", name: "" },
    정기: { url: "", name: "" },
    특별: { url: "", name: "" },
    관리감독자: { url: "", name: "" },
    MSDS: { url: "", name: "" },
    월별: { url: "", name: "" },
  });

  const [specialWorks, setSpecialWorks] = useState<SpecialWorkItem[]>(
    DEFAULT_SPECIAL_WORKS
  );
  const [monthlyTopics, setMonthlyTopics] = useState<MonthlyTopicItem[]>(
    DEFAULT_MONTHLY_TOPICS
  );

  // MSDS 교육용 제품종류·제품명·PDF 매칭 상태
  const [msdsItems, setMsdsItems] = useState<MsdsProductItem[]>([]);
  const [activeMsdsCategory, setActiveMsdsCategory] = useState<string>("");
  const [selectedMsdsIds, setSelectedMsdsIds] = useState<string[]>([]);
  const [newMsdsCategory, setNewMsdsCategory] = useState<string>("");
  const [newMsdsProductName, setNewMsdsProductName] = useState<string>("");
const [newMsdsFile, setNewMsdsFile] = useState<File | null>(null);
  const [savingMsdsItem, setSavingMsdsItem] = useState<boolean>(false);
  const [uploadingMsdsRowId, setUploadingMsdsRowId] = useState<string | null>(null);
  const [showMsdsDownloadModal, setShowMsdsDownloadModal] = useState<boolean>(false);
  const [msdsModalCategory, setMsdsModalCategory] = useState<string>("전체");
  const [msdsModalSearch, setMsdsModalSearch] = useState<string>("");

  // 관리자 대시보드 편집 상태
  const [manageEduType, setManageEduType] = useState<EduTypeKey>("신규");
  const [manageSpecialCode, setManageSpecialCode] = useState<string>("제14호");
  const [manageMonth, setManageMonth] = useState<number>(
    () => new Date().getMonth() + 1
  );
  const [newBulletText, setNewBulletText] = useState<string>("");
  const [editingBulletIdx, setEditingBulletIdx] = useState<number | null>(null);
  const [editingBulletVal, setEditingBulletVal] = useState<string>("");
  const [savingTemplate, setSavingTemplate] = useState<boolean>(false);
  const [uploadingTemplateFile, setUploadingTemplateFile] = useState<boolean>(false);

  // 새 특별교육 작업 추가 입력 상태
  const [showAddSpecialForm, setShowAddSpecialForm] = useState<boolean>(false);
  const [newSpecCode, setNewSpecCode] = useState<string>("");
  const [newSpecShortTag, setNewSpecShortTag] = useState<string>("");
  const [newSpecWorkDesc, setNewSpecWorkDesc] = useState<string>("");
  const [newSpecTrades, setNewSpecTrades] = useState<string>("");

  // ==================== [교육 실시 현황(제출 일지) 상태] ====================
  const [savedEduLogs, setSavedEduLogs] = useState<SafetyEduLogRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false);
  const [statusFilterPartner, setStatusFilterPartner] = useState<string>("");
  const [statusFilterType, setStatusFilterType] = useState<string>("");
  const [statusStartDate, setStatusStartDate] = useState<string>("");
  const [statusEndDate, setStatusEndDate] = useState<string>("");
const [viewingSavedLog, setViewingSavedLog] = useState<SafetyEduLogRow | null>(
    null
  );
  const [viewingFromTab, setViewingFromTab] = useState<ActiveTabKey>("status");
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editReturnTab, setEditReturnTab] = useState<ActiveTabKey>("status");
  const [qrShareLog, setQrShareLog] = useState<SafetyEduLogRow | null>(null);
  const [copiedSignLink, setCopiedSignLink] = useState<boolean>(false);

  // 저장 일지 모달 전용 인쇄 체크박스 및 렌더링 페이지
  const [modalPrintLog, setModalPrintLog] = useState<boolean>(true);
  const [modalPrintMaterial, setModalPrintMaterial] = useState<boolean>(false);
  const [modalMaterialPages, setModalMaterialPages] = useState<string[]>([]);
  const [modalMaterialWarn, setModalMaterialWarn] = useState<string>("");
  const [renderingModalPdf, setRenderingModalPdf] = useState<boolean>(false);

// ==================== [일지 작성 화면 상태] ====================
  const [selectedEduType, setSelectedEduType] = useState<EduTypeKey | null>(null);
  const [partnerSelect, setPartnerSelect] = useState<string>("");
  const [customPartnerName, setCustomPartnerName] = useState<string>("");
const [eduDate, setEduDate] = useState<string>(() => getTodayYmd());
  const [eduStartTime, setEduStartTime] = useState<string>("08:00");
  const [eduEndTime, setEduEndTime] = useState<string>("09:00");
  const eduDuration = formatEduDuration(eduStartTime, eduEndTime);
  const [eduPlace, setEduPlace] = useState<string>("");
  const [instructorName, setInstructorName] = useState<string>("");
  const [instructorRole, setInstructorRole] = useState<string>("");
const [eduMethods, setEduMethods] = useState<string[]>(["강의식"]);
  const [customMaterialText, setCustomMaterialText] = useState<string>("");
  const [hideApprovalBox, setHideApprovalBox] = useState<boolean>(false);

  // 작성 화면 인쇄 체크박스 (일지 / 교육자료) 및 변환된 PDF 페이지
  const [printIncludeLog, setPrintIncludeLog] = useState<boolean>(true);
  const [printIncludeMaterial, setPrintIncludeMaterial] = useState<boolean>(false);
  const [writeMaterialPages, setWriteMaterialPages] = useState<string[]>([]);
const [writeMaterialWarn, setWriteMaterialWarn] = useState<string>("");
  const [renderingWritePdf, setRenderingWritePdf] = useState<boolean>(false);
  const [mobileWritePane, setMobileWritePane] = useState<"form" | "preview">("form");

  // 특별교육 대상 작업 선택
  const [specialSearch, setSpecialSearch] = useState<string>("");
  const [onlyMajorSpecial, setOnlyMajorSpecial] = useState<boolean>(false);
  const [selectedSpecialCode, setSelectedSpecialCode] = useState<string>("제14호");

  // 월별 안전보건교육 대상 월
  const [selectedMonth, setSelectedMonth] = useState<number>(
    () => new Date().getMonth() + 1
  );

// 추가 메모 (제목 수정 가능 · Enter 줄바꿈마다 동그라미 항목 생성)
  const DEFAULT_EXTRA_EDU_TITLE = "추가 전달사항 / 특이사항";
  const [extraEduTitle, setExtraEduTitle] = useState<string>(
    DEFAULT_EXTRA_EDU_TITLE
  );
  const [extraEduNote, setExtraEduNote] = useState<string>("");

  // 현장 사진 2매
  const [photo1Url, setPhoto1Url] = useState<string>("");
  const [photo2Url, setPhoto2Url] = useState<string>("");

// 참석 근로자 명단 및 전자서명 (성명 + 서명 동시 입력 후 등록)
  const [attendees, setAttendees] = useState<AttendeeItem[]>([]);
  const [newAttName, setNewAttName] = useState("");
  const [newAttSignUrl, setNewAttSignUrl] = useState("");
  const [savingEduLog, setSavingEduLog] = useState<boolean>(false);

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

const { data: tbmAdmin } = await supabase
        .from("tbm_admins")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (tbmAdmin) {
        setCanManage(true);
        setAdminLabel("통합 관리자");
      } else {
        setCanManage(false);
      }
      setCheckingAuth(false);
    }

    verifyAdmin();
  }, []);

  async function loadTemplatesAndLogs() {
    if (!configured) return;
    setLoadingLogs(true);

    const [msdsRes, tplRes, logRes] = await Promise.all([
      supabase
        .from("safety_edu_msds_items")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("safety_edu_templates")
        .select("*")
        .order("sort_order", { ascending: true }),
      supabase
        .from("safety_edu_logs")
        .select("*")
        .order("edu_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

    if (!msdsRes.error && msdsRes.data) {
      let loadedMsds = msdsRes.data as MsdsProductItem[];
      if (loadedMsds.length === 0) {
        let alreadySeeded = false;
        try {
          alreadySeeded = window.localStorage.getItem("dosco_msds_seeded") === "1";
        } catch {
          // ignore
        }
        if (!alreadySeeded) {
          const { data: inserted } = await supabase
            .from("safety_edu_msds_items")
            .insert(DEFAULT_MSDS_ITEMS)
            .select("*");
          if (inserted && inserted.length > 0) {
            loadedMsds = inserted as MsdsProductItem[];
            try {
              window.localStorage.setItem("dosco_msds_seeded", "1");
            } catch {
              // ignore
            }
          }
        }
      }
      setMsdsItems(loadedMsds);
      if (loadedMsds.length > 0) {
        const cats = Array.from(new Set(loadedMsds.map((m) => m.category)));
        setActiveMsdsCategory((prev) =>
          prev && cats.includes(prev) ? prev : cats[0]
        );
      } else {
        setActiveMsdsCategory("");
      }
    }

    if (tplRes.data && tplRes.data.length > 0) {
      const nextBase: Record<EduTypeKey, string[]> = {
        신규: [...EDU_TYPE_META["신규"].baseContents],
        정기: [...EDU_TYPE_META["정기"].baseContents],
        특별: [...EDU_TYPE_META["특별"].baseContents],
        관리감독자: [...EDU_TYPE_META["관리감독자"].baseContents],
        MSDS: [...EDU_TYPE_META["MSDS"].baseContents],
        월별: [...EDU_TYPE_META["월별"].baseContents],
      };
      const nextBaseMat: Record<EduTypeKey, { url: string; name: string }> = {
        신규: { url: "", name: "" },
        정기: { url: "", name: "" },
        특별: { url: "", name: "" },
        관리감독자: { url: "", name: "" },
        MSDS: { url: "", name: "" },
        월별: { url: "", name: "" },
      };

      const specialFromDb: SpecialWorkItem[] = [];
      const monthlyMap = new Map<number, MonthlyTopicItem>();
      DEFAULT_MONTHLY_TOPICS.forEach((m) => monthlyMap.set(m.month, { ...m }));

      for (const row of tplRes.data) {
        const eType = row.edu_type as EduTypeKey;
        const arr = Array.isArray(row.items) ? (row.items as string[]) : [];
        const fUrl = (row.file_url as string) || "";
        const fName = (row.file_name as string) || "";

        if (eType === "특별" && row.sub_key !== "default") {
          specialFromDb.push({
            code: row.sub_key,
            label: row.sub_title || row.sub_key,
            shortTag: row.short_tag || `${row.sub_key} · ${row.sub_title}`,
            isMajor: Boolean(row.is_major),
            workDesc: row.sub_title || row.sub_key,
            appliedTrades: row.applied_trades || "",
            legalContents: arr,
            fileUrl: fUrl,
            fileName: fName,
          });
        } else if (eType === "월별" && row.sub_key !== "default") {
          const mNum = Number(row.sub_key);
          if (mNum >= 1 && mNum <= 12) {
            monthlyMap.set(mNum, {
              month: mNum,
              theme: row.sub_title || `${mNum}월 중점 안전보건교육`,
              points: arr,
              fileUrl: fUrl,
              fileName: fName,
            });
          }
} else if (nextBase[eType]) {
          const isOldSpecialDefault =
            eType === "특별" &&
            arr.length === 3 &&
            arr[0]?.startsWith("작업 전 안전점검표 확인");
          nextBase[eType] = isOldSpecialDefault
            ? [...EDU_TYPE_META["특별"].baseContents]
            : arr;
          nextBaseMat[eType] = { url: fUrl, name: fName };
        }
      }

      setBaseContentsMap(nextBase);
      setBaseMaterialMap(nextBaseMat);

if (specialFromDb.length > 0) {
        const dbMap = new Map(specialFromDb.map((s) => [s.code, s]));
        const mergedSpecials: SpecialWorkItem[] = DEFAULT_SPECIAL_WORKS.map(
          (def) => {
            const dbItem = dbMap.get(def.code);
            if (!dbItem) return def;
            const useLawContents =
              dbItem.legalContents.length === 0 ||
              dbItem.legalContents.some((line) =>
                line.includes("과부하방지장치·권과방지장치·브레이크") ||
                line.includes("화기작업 허가서 승인 및 주변 가연물 격리") ||
                line.includes("단위화물 100kg") ||
                line.includes("고소작업대의 구조")
              );
            return {
              ...def,
              legalContents: useLawContents
                ? def.legalContents
                : dbItem.legalContents,
              fileUrl: dbItem.fileUrl || def.fileUrl,
              fileName: dbItem.fileName || def.fileName,
            };
          }
        );

        for (const dbItem of specialFromDb) {
          if (!DEFAULT_SPECIAL_WORKS.some((d) => d.code === dbItem.code)) {
            mergedSpecials.push(dbItem);
          }
        }

        setSpecialWorks(mergedSpecials);
        if (!mergedSpecials.some((s) => s.code === selectedSpecialCode)) {
          setSelectedSpecialCode(mergedSpecials[0].code);
        }
        if (!mergedSpecials.some((s) => s.code === manageSpecialCode)) {
          setManageSpecialCode(mergedSpecials[0].code);
        }
      }
      setMonthlyTopics(
        Array.from(monthlyMap.values()).sort((a, b) => a.month - b.month)
      );
    }

    if (logRes.data) {
      setSavedEduLogs(logRes.data as SafetyEduLogRow[]);
    }

    setLoadingLogs(false);
  }

useEffect(() => {
    loadTemplatesAndLogs();
  }, []);

  // 현재 일지 작성 화면에서 연결된 교육자료 파일 목록 계산
  const activeEduType: EduTypeKey = selectedEduType || "신규";
  const selectedSpecialItem =
    specialWorks.find((item) => item.code === selectedSpecialCode) ||
    specialWorks[0];
  const currentMonthlyInfo =
    monthlyTopics.find((m) => m.month === selectedMonth) || monthlyTopics[0];
  const msdsCategories = Array.from(new Set(msdsItems.map((m) => m.category)));
  const selectedMsdsItems = msdsItems.filter((m) =>
    selectedMsdsIds.includes(m.id)
  );

  const activeMaterialFiles: AttachedMaterialFile[] = (() => {
    if (!selectedEduType) return [];
    if (selectedEduType === "MSDS") {
      const list: AttachedMaterialFile[] = [];
      for (const item of selectedMsdsItems) {
        if (item.file_url) {
          list.push({
            name: item.file_name || `${item.product_name}_MSDS.pdf`,
            url: item.file_url,
            label: `[${item.category}] ${item.product_name}`,
          });
        }
      }
      if (baseMaterialMap["MSDS"]?.url) {
        list.push({
          name: baseMaterialMap["MSDS"].name || "MSDS_공통교육자료.pdf",
          url: baseMaterialMap["MSDS"].url,
          label: "MSDS 공통 교육자료",
        });
      }
      return list;
    }
    if (selectedEduType === "특별") {
      const list: AttachedMaterialFile[] = [];
      if (selectedSpecialItem?.fileUrl) {
        list.push({
          name:
            selectedSpecialItem.fileName ||
            `특별교육_${selectedSpecialItem.code}.pdf`,
          url: selectedSpecialItem.fileUrl,
          label: `${selectedSpecialItem.code} 교육자료`,
        });
      }
      if (baseMaterialMap["특별"]?.url) {
        list.push({
          name: baseMaterialMap["특별"].name || "특별교육_공통자료.pdf",
          url: baseMaterialMap["특별"].url,
          label: "특별교육 공통자료",
        });
      }
      return list;
    }
    if (selectedEduType === "월별") {
      const list: AttachedMaterialFile[] = [];
      if (currentMonthlyInfo?.fileUrl) {
        list.push({
          name: currentMonthlyInfo.fileName || `${selectedMonth}월_안전교육자료.pdf`,
          url: currentMonthlyInfo.fileUrl,
          label: `${selectedMonth}월 교육자료`,
        });
      }
      if (baseMaterialMap["월별"]?.url) {
        list.push({
          name: baseMaterialMap["월별"].name || "월별_공통교육자료.pdf",
          url: baseMaterialMap["월별"].url,
          label: "월별 공통자료",
        });
      }
      return list;
    }
    const baseMat = baseMaterialMap[selectedEduType];
    if (baseMat?.url) {
      return [
        {
          name: baseMat.name || `${EDU_TYPE_META[selectedEduType].title}_교안.pdf`,
          url: baseMat.url,
          label: `${EDU_TYPE_META[selectedEduType].title} 교안`,
        },
      ];
    }
    return [];
  })();

  const activeMaterialUrlsKey = activeMaterialFiles.map((f) => f.url).join("|");

  // [일지 작성]에서 '교육자료' 인쇄 체크박스 선택 시 첨부 PDF를 페이지 이미지로 미리 변환
  useEffect(() => {
    let cancelled = false;

    async function convertWriteMaterials() {
      if (!printIncludeMaterial || activeMaterialFiles.length === 0) {
        setWriteMaterialPages([]);
        setWriteMaterialWarn("");
        setRenderingWritePdf(false);
        return;
      }

      setRenderingWritePdf(true);
      setWriteMaterialWarn("");
      const allPages: string[] = [];
      const warns: string[] = [];

      for (const f of activeMaterialFiles) {
        try {
          const res = await renderMaterialFileToPrintPages(f);
          allPages.push(...res.pages);
          if (res.unsupportedReason) warns.push(res.unsupportedReason);
        } catch {
          warns.push(`'${f.name}' 변환 중 오류가 발생했습니다. 다운로드 후 인쇄해 주세요.`);
        }
      }

      if (!cancelled) {
        setWriteMaterialPages(allPages);
        setWriteMaterialWarn(warns.join(" / "));
        setRenderingWritePdf(false);
      }
    }

    convertWriteMaterials();
    return () => {
      cancelled = true;
    };
  }, [printIncludeMaterial, activeMaterialUrlsKey]);

  // [저장된 교육일지 모달]에서 '교육자료' 인쇄 체크박스 선택 시 PDF 변환
  useEffect(() => {
    let cancelled = false;

    async function convertModalMaterials() {
      const files = Array.isArray(viewingSavedLog?.material_files)
        ? viewingSavedLog!.material_files
        : [];
      if (!viewingSavedLog || !modalPrintMaterial || files.length === 0) {
        setModalMaterialPages([]);
        setModalMaterialWarn("");
        setRenderingModalPdf(false);
        return;
      }

      setRenderingModalPdf(true);
      setModalMaterialWarn("");
      const allPages: string[] = [];
      const warns: string[] = [];

      for (const f of files) {
        try {
          const res = await renderMaterialFileToPrintPages(f);
          allPages.push(...res.pages);
          if (res.unsupportedReason) warns.push(res.unsupportedReason);
        } catch {
          warns.push(`'${f.name}' 변환 오류`);
        }
      }

      if (!cancelled) {
        setModalMaterialPages(allPages);
        setModalMaterialWarn(warns.join(" / "));
        setRenderingModalPdf(false);
      }
    }

    convertModalMaterials();
    return () => {
      cancelled = true;
    };
  }, [viewingSavedLog, modalPrintMaterial]);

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

const { data: tbmAdmin } = await supabase
      .from("tbm_admins")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();

    setLoggingIn(false);
    if (!tbmAdmin) {
      await supabase.auth.signOut();
      setLoginErr("통합 관리자 계정만 접근할 수 있습니다.");
      return;
    }

    setCanManage(true);
    setAdminLabel("통합 관리자");
    setLoginId("");
    setLoginPw("");
  }

async function handleLogout() {
    await supabase.auth.signOut();
    setCanManage(false);
    setAdminLabel("");
    if (activeTab === "manage") {
      setActiveTab("write");
    }
  }

function resetEducationForm(targetType?: EduTypeKey) {
    const today = getTodayYmd();
    setEditingLogId(null);
    setPartnerSelect("");
    setCustomPartnerName("");
const defaultTime = getDefaultEduTimeRange(targetType ?? selectedEduType);
    setEduDate(today);
    setEduStartTime(defaultTime.start);
    setEduEndTime(defaultTime.end);
    setEduPlace("");
    setInstructorName("");
    setInstructorRole("");
    setEduMethods(["강의식"]);
    setCustomMaterialText("");
    setHideApprovalBox(false);
    setSpecialSearch("");
    setOnlyMajorSpecial(false);
    setSelectedSpecialCode(specialWorks[0]?.code || "제14호");
    setSelectedMsdsIds([]);
    const m = Number(today.split("-")[1]);
setSelectedMonth(m >= 1 && m <= 12 ? m : new Date().getMonth() + 1);
    setExtraEduTitle(DEFAULT_EXTRA_EDU_TITLE);
    setExtraEduNote("");
    setPhoto1Url("");
    setPhoto2Url("");
    setAttendees([]);
    setNewAttName("");
    setNewAttSignUrl("");
    setPrintIncludeLog(true);
    setPrintIncludeMaterial(false);
  }

function enterEducationEditor(typeKey: EduTypeKey) {
    setNoticeMsg("");
    resetEducationForm(typeKey);
    setSelectedEduType(typeKey);
  }

  function startEditSavedLog(logRow: SafetyEduLogRow, returnTab: ActiveTabKey) {
    setNoticeMsg("");
    setEditingLogId(logRow.id);
    setEditReturnTab(returnTab);
    setViewingSavedLog(null);

const normalizedType = logRow.edu_type === "정기" ? "월별" : logRow.edu_type;
    const eType = (
      EDU_CARDS_ORDER.includes(normalizedType as EduTypeKey)
        ? normalizedType
        : "신규"
    ) as EduTypeKey;
    setSelectedEduType(eType);

    if (
      DEFAULT_PARTNERS.includes(
        logRow.partner_name as (typeof DEFAULT_PARTNERS)[number]
      )
    ) {
      setPartnerSelect(logRow.partner_name);
      setCustomPartnerName("");
    } else {
      setPartnerSelect("직접입력");
      setCustomPartnerName(logRow.partner_name || "");
    }

    setEduDate(logRow.edu_date || getTodayYmd());

    const timeMatch = (logRow.edu_duration || "").match(
      /(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})/
    );
    if (timeMatch) {
      setEduStartTime(timeMatch[1]);
      setEduEndTime(timeMatch[2]);
    } else {
      setEduStartTime("08:00");
      setEduEndTime("09:00");
    }

    setEduPlace(logRow.edu_place || "");
    setInstructorName(logRow.instructor_name || "");
    setInstructorRole(logRow.instructor_role || "");
    setEduMethods(
      Array.isArray(logRow.edu_methods) && logRow.edu_methods.length > 0
        ? logRow.edu_methods
        : ["강의식"]
    );
    setCustomMaterialText(logRow.material_names || "");
    setHideApprovalBox(Boolean(logRow.hide_approval));

    if (eType === "특별" && logRow.sub_code) {
      setSelectedSpecialCode(logRow.sub_code);
    }
    if (eType === "월별") {
      const parsedM = parseInt(
        (logRow.sub_code || "").replace(/[^0-9]/g, ""),
        10
      );
      if (parsedM >= 1 && parsedM <= 12) {
        setSelectedMonth(parsedM);
      } else {
        const dateM = Number((logRow.edu_date || "").split("-")[1]);
        if (dateM >= 1 && dateM <= 12) setSelectedMonth(dateM);
      }
    }

const extraSec = Array.isArray(logRow.edu_sections)
      ? [...logRow.edu_sections].reverse().find((s, revIdx, arr) => {
          const origIdx = arr.length - 1 - revIdx;
          const h = (s.heading || "").trim();
          if (!h) return false;
          if (h === "[추가 전달사항 / 특이사항]") return true;
          if (h.startsWith("[특별 안전보건교육 — 별표 5 ")) return false;
          if (h === "[특별 안전보건교육 공통 준수사항]") return false;
          if (h === "[월별 정기 안전보건교육 공통 필수사항]") return false;
          if (h === "[교육 대상 유해·위험물질(MSDS) 목록]") return false;
          if (h.endsWith("— 필수 교육내용]")) return false;
          if (eType === "월별" && origIdx === 0) return false;
          return true;
        })
      : undefined;
    const restoredExtraTitle = (extraSec?.heading || "")
      .replace(/^\[/, "")
      .replace(/\]$/, "")
      .trim();
    setExtraEduTitle(restoredExtraTitle || DEFAULT_EXTRA_EDU_TITLE);
    setExtraEduNote(
      Array.isArray(extraSec?.bullets) ? extraSec.bullets.join("\n") : ""
    );

    setPhoto1Url(logRow.photo1_url || "");
    setPhoto2Url(logRow.photo2_url || "");
    setAttendees(Array.isArray(logRow.attendees) ? logRow.attendees : []);
    setNewAttName("");
    setNewAttSignUrl("");
    setPrintIncludeLog(true);
    setPrintIncludeMaterial(false);
    setActiveTab("write");
  }

  async function handlePhotoUpload(
    slot: 1 | 2,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 900, 0.78);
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
        signDataUrl: newAttSignUrl || "",
      },
    ]);
    setNewAttName("");
    setNewAttSignUrl("");
  }

  function getWorkerSignUrl(logId: string) {
    if (typeof window === "undefined") return `/safety-edu/sign?id=${logId}`;
    return `${window.location.origin}/safety-edu/sign?id=${logId}`;
  }

  async function handleCopyWorkerSignUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSignLink(true);
      setTimeout(() => setCopiedSignLink(false), 2500);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopiedSignLink(true);
      setTimeout(() => setCopiedSignLink(false), 2500);
    }
  }

  function removeAttendee(id: string) {
    setAttendees((prev) => prev.filter((a) => a.id !== id));
  }

  // ==================== [관리자 대시보드: 교육 내용 + 교안 파일 업로드/삭제] ====================
  async function persistTemplateRow(params: {
    template_key: string;
    edu_type: EduTypeKey;
    sub_key: string;
    sub_title?: string;
    applied_trades?: string;
    short_tag?: string;
    is_major?: boolean;
    sort_order?: number;
    items: string[];
    file_url?: string;
    file_name?: string;
  }) {
    setSavingTemplate(true);
    const { error } = await supabase.from("safety_edu_templates").upsert(
      {
        template_key: params.template_key,
        edu_type: params.edu_type,
        sub_key: params.sub_key,
        sub_title: params.sub_title ?? "",
        applied_trades: params.applied_trades ?? "",
        short_tag: params.short_tag ?? "",
        is_major: params.is_major ?? true,
        sort_order: params.sort_order ?? 0,
        items: params.items,
        file_url: params.file_url ?? "",
        file_name: params.file_name ?? "",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "template_key" }
    );
    setSavingTemplate(false);

    if (error) {
      alert(
        "저장 실패: " +
          error.message +
          "\n(Supabase SQL Editor에서 1단계 SQL을 먼저 실행해 주세요.)"
      );
      return false;
    }
    setNoticeMsg("변경사항이 저장되어 일지 작성 양식에 즉시 반영되었습니다.");
    return true;
  }

  function getManagedMaterial(): { url: string; name: string } {
    if (manageEduType === "특별") {
      const found = specialWorks.find((s) => s.code === manageSpecialCode);
      return { url: found?.fileUrl || "", name: found?.fileName || "" };
    }
    if (manageEduType === "월별") {
      const found = monthlyTopics.find((m) => m.month === manageMonth);
      return { url: found?.fileUrl || "", name: found?.fileName || "" };
    }
    return baseMaterialMap[manageEduType] || { url: "", name: "" };
  }

  async function handleUploadManagedMaterialFile(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      setUploadingTemplateFile(true);
      const uploaded = await uploadMaterialToStorage(file, "templates");

      if (manageEduType === "특별") {
        const idx = specialWorks.findIndex((s) => s.code === manageSpecialCode);
        if (idx === -1) return;
        const target = {
          ...specialWorks[idx],
          fileUrl: uploaded.url,
          fileName: uploaded.originalName,
        };
        setSpecialWorks((prev) => prev.map((s, i) => (i === idx ? target : s)));
        await persistTemplateRow({
          template_key: `특별::${target.code}`,
          edu_type: "특별",
          sub_key: target.code,
          sub_title: target.workDesc,
          applied_trades: target.appliedTrades,
          short_tag: target.shortTag,
          is_major: target.isMajor,
          sort_order: idx + 1,
          items: target.legalContents,
          file_url: uploaded.url,
          file_name: uploaded.originalName,
        });
      } else if (manageEduType === "월별") {
        const idx = monthlyTopics.findIndex((m) => m.month === manageMonth);
        if (idx === -1) return;
        const target = {
          ...monthlyTopics[idx],
          fileUrl: uploaded.url,
          fileName: uploaded.originalName,
        };
        setMonthlyTopics((prev) => prev.map((m, i) => (i === idx ? target : m)));
        await persistTemplateRow({
          template_key: `월별::${target.month}`,
          edu_type: "월별",
          sub_key: String(target.month),
          sub_title: target.theme,
          sort_order: target.month,
          items: target.points,
          file_url: uploaded.url,
          file_name: uploaded.originalName,
        });
      } else {
        setBaseMaterialMap((prev) => ({
          ...prev,
          [manageEduType]: { url: uploaded.url, name: uploaded.originalName },
        }));
        await persistTemplateRow({
          template_key: `${manageEduType}::default`,
          edu_type: manageEduType,
          sub_key: "default",
          sub_title: EDU_TYPE_META[manageEduType].title,
          items: baseContentsMap[manageEduType] || [],
          file_url: uploaded.url,
          file_name: uploaded.originalName,
        });
      }
      setNoticeMsg(`교육자료 '${uploaded.originalName}' 파일이 업로드되었습니다.`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "파일 업로드 실패");
    } finally {
      setUploadingTemplateFile(false);
    }
  }

  async function handleRemoveManagedMaterialFile() {
    if (!window.confirm("첨부된 교육자료 파일을 삭제하시겠습니까?")) return;

    if (manageEduType === "특별") {
      const idx = specialWorks.findIndex((s) => s.code === manageSpecialCode);
      if (idx === -1) return;
      const target = { ...specialWorks[idx], fileUrl: "", fileName: "" };
      setSpecialWorks((prev) => prev.map((s, i) => (i === idx ? target : s)));
      await persistTemplateRow({
        template_key: `특별::${target.code}`,
        edu_type: "특별",
        sub_key: target.code,
        sub_title: target.workDesc,
        applied_trades: target.appliedTrades,
        short_tag: target.shortTag,
        is_major: target.isMajor,
        sort_order: idx + 1,
        items: target.legalContents,
        file_url: "",
        file_name: "",
      });
    } else if (manageEduType === "월별") {
      const idx = monthlyTopics.findIndex((m) => m.month === manageMonth);
      if (idx === -1) return;
      const target = { ...monthlyTopics[idx], fileUrl: "", fileName: "" };
      setMonthlyTopics((prev) => prev.map((m, i) => (i === idx ? target : m)));
      await persistTemplateRow({
        template_key: `월별::${target.month}`,
        edu_type: "월별",
        sub_key: String(target.month),
        sub_title: target.theme,
        sort_order: target.month,
        items: target.points,
        file_url: "",
        file_name: "",
      });
    } else {
      setBaseMaterialMap((prev) => ({
        ...prev,
        [manageEduType]: { url: "", name: "" },
      }));
      await persistTemplateRow({
        template_key: `${manageEduType}::default`,
        edu_type: manageEduType,
        sub_key: "default",
        sub_title: EDU_TYPE_META[manageEduType].title,
        items: baseContentsMap[manageEduType] || [],
        file_url: "",
        file_name: "",
      });
    }
    setNoticeMsg("첨부된 교육자료 파일이 삭제되었습니다.");
  }

  function getManagedBullets(): string[] {
    if (manageEduType === "특별") {
      const found = specialWorks.find((s) => s.code === manageSpecialCode);
      return found ? found.legalContents : [];
    }
    if (manageEduType === "월별") {
      const found = monthlyTopics.find((m) => m.month === manageMonth);
      return found ? found.points : [];
    }
    return baseContentsMap[manageEduType] || [];
  }

  async function saveManagedBullets(nextBullets: string[]) {
    const currentMat = getManagedMaterial();
    if (manageEduType === "특별") {
      const idx = specialWorks.findIndex((s) => s.code === manageSpecialCode);
      if (idx === -1) return;
      const target = { ...specialWorks[idx], legalContents: nextBullets };
      const nextList = specialWorks.map((s, i) => (i === idx ? target : s));
      setSpecialWorks(nextList);
      await persistTemplateRow({
        template_key: `특별::${target.code}`,
        edu_type: "특별",
        sub_key: target.code,
        sub_title: target.workDesc,
        applied_trades: target.appliedTrades,
        short_tag: target.shortTag,
        is_major: target.isMajor,
        sort_order: idx + 1,
        items: nextBullets,
        file_url: currentMat.url,
        file_name: currentMat.name,
      });
    } else if (manageEduType === "월별") {
      const idx = monthlyTopics.findIndex((m) => m.month === manageMonth);
      if (idx === -1) return;
      const target = { ...monthlyTopics[idx], points: nextBullets };
      const nextList = monthlyTopics.map((m, i) => (i === idx ? target : m));
      setMonthlyTopics(nextList);
      await persistTemplateRow({
        template_key: `월별::${target.month}`,
        edu_type: "월별",
        sub_key: String(target.month),
        sub_title: target.theme,
        sort_order: target.month,
        items: nextBullets,
        file_url: currentMat.url,
        file_name: currentMat.name,
      });
    } else {
      setBaseContentsMap((prev) => ({
        ...prev,
        [manageEduType]: nextBullets,
      }));
      await persistTemplateRow({
        template_key: `${manageEduType}::default`,
        edu_type: manageEduType,
        sub_key: "default",
        sub_title: EDU_TYPE_META[manageEduType].title,
        items: nextBullets,
        file_url: currentMat.url,
        file_name: currentMat.name,
      });
    }
  }

  async function handleAddBullet() {
    const trimmed = newBulletText.trim();
    if (!trimmed) {
      alert("추가할 교육 내용 항목을 입력해 주세요.");
      return;
    }
    const current = getManagedBullets();
    await saveManagedBullets([...current, trimmed]);
    setNewBulletText("");
  }

  async function handleDeleteBullet(index: number) {
    const current = getManagedBullets();
    const next = current.filter((_, idx) => idx !== index);
    await saveManagedBullets(next);
    if (editingBulletIdx === index) {
      setEditingBulletIdx(null);
      setEditingBulletVal("");
    }
  }

  async function handleSaveEditedBullet(index: number) {
    const trimmed = editingBulletVal.trim();
    if (!trimmed) {
      alert("교육 내용을 입력해 주세요.");
      return;
    }
    const current = getManagedBullets();
    const next = current.map((item, idx) => (idx === index ? trimmed : item));
    await saveManagedBullets(next);
    setEditingBulletIdx(null);
    setEditingBulletVal("");
  }

  async function handleMoveBullet(index: number, dir: -1 | 1) {
    const current = getManagedBullets();
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= current.length) return;
    const copy = [...current];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    await saveManagedBullets(copy);
  }

  // ==================== [MSDS 제품종류·제품명·PDF 1:1 관리] ====================
  async function handleAddMsdsItem() {
    const cat = newMsdsCategory.trim();
    const prodName = newMsdsProductName.trim();
    if (!cat) {
      alert("제품종류(예: 용접봉, 윤활유, 스프레이)를 입력해 주세요.");
      return;
    }
    if (!prodName) {
      alert("제품명(예: CR-13)을 입력해 주세요.");
      return;
    }
    if (
      msdsItems.some((m) => m.category === cat && m.product_name === prodName)
    ) {
      alert(`[${cat}]에 이미 등록된 제품명입니다.`);
      return;
    }

    setSavingMsdsItem(true);
    let fileUrl = "";
    let fileName = "";

    try {
      if (newMsdsFile) {
        const uploaded = await uploadMaterialToStorage(newMsdsFile, "msds");
        fileUrl = uploaded.url;
        fileName = uploaded.originalName;
      }

      const { error } = await supabase.from("safety_edu_msds_items").insert({
        category: cat,
        product_name: prodName,
        file_url: fileUrl,
        file_name: fileName,
        sort_order: msdsItems.length + 1,
      });

      if (error) {
        alert("MSDS 제품 등록 실패: " + error.message);
        setSavingMsdsItem(false);
        return;
      }

      setNewMsdsProductName("");
      setNewMsdsFile(null);
      setActiveMsdsCategory(cat);
      setNoticeMsg(
        `[${cat}] ${prodName}${
          fileName ? ` (PDF: ${fileName})` : ""
        } 제품이 등록되었습니다.`
      );
      await loadTemplatesAndLogs();
    } catch (err) {
      alert(err instanceof Error ? err.message : "MSDS 파일 업로드 실패");
    } finally {
      setSavingMsdsItem(false);
    }
  }

  async function handleReplaceMsdsPdf(
    item: MsdsProductItem,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      setUploadingMsdsRowId(item.id);
      const uploaded = await uploadMaterialToStorage(file, "msds");
      const { error } = await supabase
        .from("safety_edu_msds_items")
        .update({
          file_url: uploaded.url,
          file_name: uploaded.originalName,
        })
        .eq("id", item.id);

      if (error) {
        alert("MSDS PDF 저장 실패: " + error.message);
        return;
      }
      setNoticeMsg(
        `[${item.category}] ${item.product_name}의 MSDS PDF(${uploaded.originalName})가 연결되었습니다.`
      );
      await loadTemplatesAndLogs();
    } catch (err) {
      alert(err instanceof Error ? err.message : "MSDS PDF 업로드 실패");
    } finally {
      setUploadingMsdsRowId(null);
    }
  }

  async function handleDeleteMsdsItem(item: MsdsProductItem) {
    if (
      !window.confirm(
        `[${item.category} - ${item.product_name}] 제품을 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    const { error } = await supabase
      .from("safety_edu_msds_items")
      .delete()
      .eq("id", item.id);
    if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
    setSelectedMsdsIds((prev) => prev.filter((id) => id !== item.id));
    setNoticeMsg(`[${item.category}] ${item.product_name} 제품이 삭제되었습니다.`);
    await loadTemplatesAndLogs();
  }

  async function handleAddSpecialWork() {
    const code = newSpecCode.trim();
    const workDesc = newSpecWorkDesc.trim();
    if (!code || !workDesc) {
      alert("호수(예: 제10호)와 대상 작업명을 입력해 주세요.");
      return;
    }
    if (specialWorks.some((s) => s.code === code)) {
      alert("이미 등록된 호수입니다. 다른 호수를 입력해 주세요.");
      return;
    }
    const shortTag =
      newSpecShortTag.trim() || `${code} · ${workDesc.slice(0, 10)}`;
    const appliedTrades = newSpecTrades.trim();
    const newItem: SpecialWorkItem = {
      code,
      label: workDesc,
      shortTag,
      isMajor: true,
      workDesc,
      appliedTrades,
      legalContents: [
        "작업 순서 및 안전작업방법에 관한 사항",
        "기계·기구 및 방호장치 사전 점검에 관한 사항",
        "개인보호구 착용 및 비상시 대피 요령에 관한 사항",
      ],
      fileUrl: "",
      fileName: "",
    };
    const nextList = [...specialWorks, newItem];
    setSpecialWorks(nextList);
    setManageSpecialCode(code);
    setNewSpecCode("");
    setNewSpecShortTag("");
    setNewSpecWorkDesc("");
    setNewSpecTrades("");
    setShowAddSpecialForm(false);

    await persistTemplateRow({
      template_key: `특별::${code}`,
      edu_type: "특별",
      sub_key: code,
      sub_title: workDesc,
      applied_trades: appliedTrades,
      short_tag: shortTag,
      is_major: true,
      sort_order: nextList.length,
      items: newItem.legalContents,
      file_url: "",
      file_name: "",
    });
  }

  async function handleDeleteSpecialWork(code: string) {
    if (specialWorks.length <= 1) {
      alert("최소 1개 이상의 특별교육 작업 항목이 필요합니다.");
      return;
    }
    if (!window.confirm(`[${code}] 특별교육 작업 항목을 삭제하시겠습니까?`)) {
      return;
    }
    const nextList = specialWorks.filter((s) => s.code !== code);
    setSpecialWorks(nextList);
    setManageSpecialCode(nextList[0].code);
    if (selectedSpecialCode === code) {
      setSelectedSpecialCode(nextList[0].code);
    }
    await supabase
      .from("safety_edu_templates")
      .delete()
      .eq("template_key", `특별::${code}`);
    setNoticeMsg(`[${code}] 특별교육 항목이 삭제되었습니다.`);
  }

  async function handleSaveMonthlyThemeTitle(nextTheme: string) {
    const idx = monthlyTopics.findIndex((m) => m.month === manageMonth);
    if (idx === -1) return;
    const target = { ...monthlyTopics[idx], theme: nextTheme };
    setMonthlyTopics((prev) => prev.map((m, i) => (i === idx ? target : m)));
    await persistTemplateRow({
      template_key: `월별::${target.month}`,
      edu_type: "월별",
      sub_key: String(target.month),
      sub_title: nextTheme,
      sort_order: target.month,
      items: target.points,
      file_url: target.fileUrl,
      file_name: target.fileName,
    });
  }

  async function handleResetManagedTemplate() {
    if (
      !window.confirm(
        `[${EDU_TYPE_META[manageEduType].title}] 내용을 최초 기본 법정 기준으로 초기화하시겠습니까?`
      )
    ) {
      return;
    }
    if (manageEduType === "특별") {
      const def = DEFAULT_SPECIAL_WORKS.find((s) => s.code === manageSpecialCode);
      if (def) {
        await saveManagedBullets([...def.legalContents]);
      }
    } else if (manageEduType === "월별") {
      const def = DEFAULT_MONTHLY_TOPICS.find((m) => m.month === manageMonth);
      if (def) {
        const currentMat = getManagedMaterial();
        const nextList = monthlyTopics.map((m) =>
          m.month === manageMonth
            ? { ...def, fileUrl: currentMat.url, fileName: currentMat.name }
            : m
        );
        setMonthlyTopics(nextList);
        await persistTemplateRow({
          template_key: `월별::${def.month}`,
          edu_type: "월별",
          sub_key: String(def.month),
          sub_title: def.theme,
          sort_order: def.month,
          items: def.points,
          file_url: currentMat.url,
          file_name: currentMat.name,
        });
      }
    } else {
      await saveManagedBullets([...EDU_TYPE_META[manageEduType].baseContents]);
    }
  }

  // ==================== [교육일지 저장(실시 현황 등록) 및 삭제] ====================
  async function handleSaveEducationLog(params: {
    resolvedCompanyName: string;
    eduType: EduTypeKey;
    subCode: string;
    docSubject: string;
    legalBasis: string;
    materialNames: string;
    materialFiles: AttachedMaterialFile[];
    eduSections: EduContentSection[];
  }) {
if (savingEduLog) return;
    if (
      !partnerSelect ||
      (partnerSelect === "직접입력" && !customPartnerName.trim()) ||
      !params.resolvedCompanyName.trim()
    ) {
      alert("업체명을 선택하거나 직접 입력해 주세요.");
      return;
    }
    if (!eduDate) {
      alert("교육 일자를 선택해 주세요.");
      return;
    }

    const payload = {
      partner_name: params.resolvedCompanyName.trim(),
      edu_date: eduDate,
      edu_duration: eduDuration.trim(),
      edu_place: eduPlace.trim(),
      instructor_name: instructorName.trim(),
      instructor_role: instructorRole.trim(),
      edu_type: params.eduType,
      sub_code: params.subCode,
      doc_subject: params.docSubject,
      legal_basis: params.legalBasis,
      edu_methods: eduMethods,
      material_names: params.materialNames,
      material_files: params.materialFiles,
      edu_sections: params.eduSections,
      hide_approval: hideApprovalBox,
      photo1_url: photo1Url,
      photo2_url: photo2Url,
      attendees,
    };

    if (editingLogId) {
      setSavingEduLog(true);
      const { error } = await supabase
        .from("safety_edu_logs")
        .update(payload)
        .eq("id", editingLogId);
      setSavingEduLog(false);

      if (error) {
        alert("교육일지 수정 저장 실패: " + error.message);
        return;
      }

const returnTarget = editReturnTab;
      resetEducationForm();
      setActiveTab(returnTarget);
      setSelectedEduType(null);
      setNoticeMsg(
        `[${params.resolvedCompanyName}] ${EDU_TYPE_META[params.eduType].title} 일지가 수정되었습니다.`
      );
      await loadTemplatesAndLogs();
      return;
    }

    setSavingEduLog(true);
    const { data: insertedLog, error } = await supabase
      .from("safety_edu_logs")
      .insert(payload)
      .select("*")
      .single();
    setSavingEduLog(false);

    if (error) {
      alert(
        "교육일지 저장 실패: " +
          error.message +
          "\n(Supabase SQL Editor에서 1단계 SQL을 실행했는지 확인해 주세요.)"
      );
      return;
    }

    setNoticeMsg(
      `[${params.resolvedCompanyName}] ${EDU_TYPE_META[params.eduType].title} 일지가 저장되어 '교육 실시 현황'에 반영되었습니다.`
    );
    if (insertedLog) {
      setCopiedSignLink(false);
      setQrShareLog(insertedLog as SafetyEduLogRow);
    }
    await loadTemplatesAndLogs();
  }

  async function handleDeleteSavedEduLog(logRow: SafetyEduLogRow) {
    if (
      !window.confirm(
        `[${logRow.edu_date} · ${logRow.partner_name}] ${EDU_TYPE_META[logRow.edu_type].title} 일지를 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    const { error } = await supabase
      .from("safety_edu_logs")
      .delete()
      .eq("id", logRow.id);
    if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
    if (viewingSavedLog?.id === logRow.id) {
      setViewingSavedLog(null);
    }
    setNoticeMsg("선택한 교육 실시 일지가 삭제되었습니다.");
    await loadTemplatesAndLogs();
  }

  function executePrintWithChecks(
    includeLog: boolean,
    includeMaterial: boolean,
    hasFiles: boolean,
    isRendering: boolean
  ) {
    if (!includeLog && !includeMaterial) {
      alert("인쇄할 항목(교육일지 또는 교육자료)을 최소 1개 이상 체크해 주세요.");
      return;
    }
    if (includeMaterial && !hasFiles) {
      alert("첨부된 교육자료(PDF)가 없습니다. 교육일지만 체크 후 인쇄해 주세요.");
      return;
    }
    if (includeMaterial && isRendering) {
      alert("교육자료 PDF 페이지를 인쇄용으로 변환 중입니다. 1~2초 후 다시 눌러 주세요.");
      return;
    }
    window.print();
  }

  if (!configured) {
    return (
      <main className="shell">
        <div className="card">Supabase 연결 설정을 확인해 주세요.</div>
      </main>
    );
  }

// 일반 사용자 개방: 관리자 인증은 '관리자 대시보드' 탭 진입 시에만 확인합니다.

  const baseFontScale = largeFont ? 1.12 : 1;

// 현재 일지 작성용 파생 데이터 계산
  const resolvedCompanyName =
    partnerSelect === "직접입력"
      ? customPartnerName.trim() || "업체명 미입력"
      : partnerSelect || "업체를 선택하세요";

  const currentMeta = EDU_TYPE_META[activeEduType];

  const filteredSpecialList = specialWorks.filter((item) => {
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

  const groupedSelectedMsdsSummary = (() => {
    if (selectedMsdsItems.length === 0) return "";
    const byCat = new Map<string, string[]>();
    for (const item of selectedMsdsItems) {
      const arr = byCat.get(item.category) || [];
      arr.push(item.product_name);
      byCat.set(item.category, arr);
    }
    return Array.from(byCat.entries())
      .map(([cat, names]) => `${cat}(${names.join(", ")})`)
      .join(", ");
  })();

  const autoMaterialNames = (() => {
    if (activeMaterialFiles.length > 0) {
      return activeMaterialFiles.map((f) => f.name).join(", ");
    }
    if (activeEduType === "MSDS" && groupedSelectedMsdsSummary) {
      return `${groupedSelectedMsdsSummary} MSDS`;
    }
    return `${currentMeta.title} 교안`;
  })();

  const resolvedMaterialNames = customMaterialText.trim() || autoMaterialNames;

  const generatedDocSubject =
    activeEduType === "특별"
      ? `특별 안전보건교육 - ${selectedSpecialItem.code}${
          selectedSpecialItem.appliedTrades
            ? ` (${selectedSpecialItem.appliedTrades})`
            : ""
        }`
      : activeEduType === "MSDS"
      ? `MSDS 물질안전보건자료 교육 (${
          selectedMsdsItems.length > 0
            ? `${selectedMsdsItems[0].product_name}${
                selectedMsdsItems.length > 1
                  ? ` 외 ${selectedMsdsItems.length - 1}종`
                  : ""
              }`
            : "취급 유해·위험물질"
        })`
      : activeEduType === "월별"
      ? `${selectedMonth}월 정기 안전보건교육 (${currentMonthlyInfo.theme.replace(
          `${selectedMonth}월 중점 테마: `,
          ""
        )})`
      : `${currentMeta.title} (${resolvedCompanyName})`;

  const instructorDisplay = (() => {
    const n = instructorName.trim();
    const r = instructorRole.trim();
    if (n && r) return `${n} (${r})`;
    if (n) return n;
    if (r) return r;
    return "";
  })();

  const builtEduSections: EduContentSection[] = (() => {
    const sections: EduContentSection[] = [];

    if (activeEduType === "특별") {
      sections.push({
        heading: `[특별 안전보건교육 — 별표 5 ${selectedSpecialItem.code} 개별 교육내용]`,
        subHeading: `■ 대상 작업: ${selectedSpecialItem.workDesc}`,
        bullets: selectedSpecialItem.legalContents,
      });
      if ((baseContentsMap["특별"] || []).length > 0) {
        sections.push({
          heading: "[특별 안전보건교육 공통 준수사항]",
          bullets: baseContentsMap["특별"],
        });
      }
    } else if (activeEduType === "월별") {
      sections.push({
        heading: `[${currentMonthlyInfo.theme}]`,
        bullets: currentMonthlyInfo.points,
      });
      if ((baseContentsMap["월별"] || []).length > 0) {
        sections.push({
          heading: "[월별 정기 안전보건교육 공통 필수사항]",
          bullets: baseContentsMap["월별"],
        });
      }
    } else {
      sections.push({
        heading: `[${currentMeta.title} — 필수 교육내용]`,
        bullets: baseContentsMap[activeEduType] || [],
      });
    }

    if (activeEduType === "MSDS" && selectedMsdsItems.length > 0) {
      sections.push({
        heading: "[교육 대상 유해·위험물질(MSDS) 목록]",
        bullets: [
          `대상 물질: ${groupedSelectedMsdsSummary}`,
          "취급 기준: 경고표지 그림문자 숙지, 화기·스파크 엄금, 불침투성 보호장갑·보안경·방독(방진)마스크 착용 철저",
        ],
      });
    }

const extraBullets = extraEduNote
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/^[•·]\s*/, ""))
      .filter(Boolean);

    if (extraBullets.length > 0) {
      const rawTitle = extraEduTitle.trim() || DEFAULT_EXTRA_EDU_TITLE;
      const formattedHeading =
        rawTitle.startsWith("[") && rawTitle.endsWith("]")
          ? rawTitle
          : `[${rawTitle}]`;
      sections.push({
        heading: formattedHeading,
        bullets: extraBullets,
      });
    }

    return sections;
  })();

// 교육 실시 현황 필터링
  const filteredStatusLogs = savedEduLogs.filter((lg) => {
    if (statusFilterPartner && lg.partner_name !== statusFilterPartner) return false;
    if (statusFilterType) {
      if (statusFilterType === "월별") {
        if (lg.edu_type !== "월별" && lg.edu_type !== "정기") return false;
      } else if (lg.edu_type !== statusFilterType) {
        return false;
      }
    }
    if (statusStartDate && (lg.edu_date || "") < statusStartDate) return false;
    if (statusEndDate && (lg.edu_date || "") > statusEndDate) return false;
    return true;
  });

  const statusPartnerList = (() => {
    const set = new Set<string>(DEFAULT_PARTNERS);
    for (const lg of savedEduLogs) {
      if (lg.partner_name) set.add(lg.partner_name);
    }
    return Array.from(set);
  })();

  const managedMaterial = getManagedMaterial();
  const modalMaterialFiles: AttachedMaterialFile[] = Array.isArray(
    viewingSavedLog?.material_files
  )
    ? viewingSavedLog!.material_files
    : [];

  return (
    <div
      className={viewingSavedLog ? "has-saved-modal" : ""}
      style={{ fontSize: `${baseFontScale}rem` }}
    >
<style>{`
.mobile-pane-switcher,
        .mobile-bottom-save-box {
          display: none;
        }
        @media screen and (max-width: 1023px) {
          .mobile-pane-switcher {
            display: grid !important;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
            padding: 12px 10px 0;
          }
          .mobile-bottom-save-box {
            display: flex !important;
            flex-direction: column;
            gap: 8px;
            margin-top: 2px;
          }
          .mobile-pane-hidden {
            display: none !important;
          }
          .edu-workspace {
            display: block !important;
            max-width: 100% !important;
            padding: 10px 10px 40px !important;
          }
          .edu-workspace input,
          .edu-workspace select,
          .edu-workspace textarea {
            max-width: 100% !important;
            min-width: 0 !important;
            box-sizing: border-box !important;
          }
          .saved-log-modal-backdrop {
            padding: 6px !important;
          }
          .saved-log-modal-box {
            padding: 8px !important;
            border-radius: 10px !important;
            margin: 4px auto !important;
          }
          .mobile-a4-scroll {
            width: 100%;
            max-width: 100%;
            overflow-x: hidden;
            border-radius: 10px;
          }
          .a4-sheet {
            width: 100% !important;
            max-width: 100% !important;
            min-width: 0 !important;
            padding: 10px 8px !important;
            border-radius: 10px !important;
            box-sizing: border-box !important;
            overflow-x: hidden !important;
          }
          .a4-sheet > div:first-child {
            gap: 6px !important;
            margin-bottom: 6px !important;
            padding-bottom: 5px !important;
          }
          .a4-sheet h1 {
            font-size: 13.5px !important;
            line-height: 1.25 !important;
            letter-spacing: 0 !important;
          }
          .a4-sheet h2 {
            font-size: 12.5px !important;
          }
          .a4-sheet > div:first-child div {
            font-size: 8px !important;
            line-height: 1.25 !important;
          }
          .a4-sheet table {
            width: 100% !important;
            max-width: 100% !important;
            min-width: 0 !important;
            table-layout: fixed !important;
            font-size: 8.5px !important;
            line-height: 1.3 !important;
            margin-bottom: 6px !important;
            box-sizing: border-box !important;
          }
          .a4-sheet th,
          .a4-sheet td {
            padding: 3px 3px !important;
            height: auto !important;
            overflow-wrap: anywhere !important;
            word-break: break-word !important;
            min-width: 0 !important;
            box-sizing: border-box !important;
            font-size: 8.5px !important;
          }
          .a4-sheet > div:first-child table {
            width: auto !important;
            table-layout: auto !important;
            font-size: 7.5px !important;
            margin-bottom: 0 !important;
          }
          .a4-sheet > div:first-child table th,
          .a4-sheet > div:first-child table td {
            width: 34px !important;
            padding: 2px 1px !important;
            font-size: 7.5px !important;
          }
          .a4-sheet > div:first-child table th:first-child {
            width: 16px !important;
          }
          .a4-sheet > div:first-child table tr:last-child td {
            height: 26px !important;
          }
          .a4-sheet ul {
            margin: 2px 0 0 12px !important;
            padding: 0 !important;
          }
          .a4-sheet img {
            max-width: 100% !important;
            height: auto !important;
            max-height: 110px !important;
            object-fit: contain !important;
          }
          .a4-sheet .edu-sign-grid-table th:nth-child(1),
          .a4-sheet .edu-sign-grid-table th:nth-child(4) {
            width: 24px !important;
          }
          .a4-sheet .edu-sign-grid-table td {
            height: 24px !important;
            padding: 2px 2px !important;
          }
          .a4-sheet .edu-sign-grid-table img {
            max-height: 18px !important;
            max-width: 100% !important;
          }
        }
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
.no-print,
          .mobile-pane-switcher,
          .mobile-bottom-save-box {
            display: none !important;
          }
          .mobile-pane-hidden {
            display: block !important;
          }
          .mobile-a4-scroll {
            overflow: visible !important;
          }
          .has-saved-modal .main-edu-view {
            display: none !important;
          }
          .saved-log-modal-backdrop {
            position: static !important;
            background: transparent !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          .saved-log-modal-box {
            box-shadow: none !important;
            border: none !important;
            max-width: 100% !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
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
            min-width: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .a4-sign-sheet {
            page-break-before: always !important;
            break-before: page !important;
            margin-top: 0 !important;
          }
          .a4-sign-sheet thead {
            display: table-header-group;
          }
          .a4-sign-sheet tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .print-material-container {
            display: block !important;
          }
          .print-material-page {
            page-break-before: always;
            break-before: page;
            text-align: center;
          }
          .print-material-page.first-no-break {
            page-break-before: auto;
            break-before: auto;
          }
          .print-material-page img {
            width: 100%;
            max-height: 272mm;
            object-fit: contain;
          }
        }
      `}</style>
      {/* ==================== 메인 화면 영역 ==================== */}
      <div className="main-edu-view">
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
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {(activeTab !== "write" || selectedEduType !== null) && (
              <button
                type="button"
                className="btn secondary"
                style={{
                  background: "#1e293b",
                  color: "#f8fafc",
                  borderColor: "#475569",
                  fontWeight: 700,
                  fontSize: 12.5,
                  padding: "5px 11px",
                }}
                onClick={() => {
                  setActiveTab("write");
                  setSelectedEduType(null);
                  setNoticeMsg("");
                }}
              >
                ← 전체 메뉴로 돌아가기
              </button>
            )}
<b style={{ fontSize: 16 }}>안전보건 법정·월별 교육 통합 시스템</b>
            {canManage && (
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
                관리자 모드 ({adminLabel})
              </span>
            )}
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
                fontSize: 12.5,
              }}
              onClick={() => setLargeFont((v) => !v)}
            >
              🔍 큰 글씨 {largeFont ? "ON" : "OFF"}
            </button>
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
            {canManage && (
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
            )}
          </div>
        </header>

        {noticeMsg && (
          <div
            className="no-print"
            style={{
              maxWidth: 1480,
              margin: "12px auto 0",
              padding: "10px 16px",
              borderRadius: 10,
              background: "#f0fdf4",
              border: "1px solid #86efac",
              color: "#15803d",
              fontWeight: 700,
              fontSize: 13.5,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>✅ {noticeMsg}</span>
            <button
              type="button"
              onClick={() => setNoticeMsg("")}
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

        {/* ==================== 첫 화면: 6종 교육 카드 + 하단 2개 대시보드 카드 ==================== */}
        {activeTab === "write" && !selectedEduType && (
          <main className="shell" style={{ maxWidth: 940, paddingTop: 28, paddingBottom: 48 }}>
            <div className="card" style={{ padding: 26 }}>
<div style={{ marginBottom: 18 }}>
                <h1 style={{ margin: "0 0 6px 0", fontSize: 21 }}>
                  교육 구분 선택 (법정 안전보건교육 5종)
                </h1>
                <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                  실시하실 교육 종류를 선택하면 법정·월별 정기 교육내용과 교육자료(PDF)가 연동된 일지 작성 화면으로 이동합니다.
                </p>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: 14,
                }}
              >
                {EDU_CARDS_ORDER.map((key) => {
                  const meta = EDU_TYPE_META[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => enterEducationEditor(key)}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        textAlign: "left",
                        padding: "18px 20px",
                        borderRadius: 14,
                        border: "1.5px solid #cbd5e1",
                        background: "#f8fafc",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                        gap: 10,
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = "#f59e0b";
                        e.currentTarget.style.background = "#fffbeb";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = "#cbd5e1";
                        e.currentTarget.style.background = "#f8fafc";
                      }}
                    >
                      <div
                        style={{
                          width: "100%",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 16.5,
                            fontWeight: 800,
                            color: "#0f172a",
                          }}
                        >
                          {meta.title}
                        </span>
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: "3px 8px",
                            borderRadius: 999,
                            background: "#e2e8f0",
                            color: "#334155",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {meta.badge}
                        </span>
                      </div>

                      <div
                        style={{
                          fontSize: 13,
                          color: "#475569",
                          lineHeight: 1.5,
                        }}
                      >
                        {meta.cardDesc}
                      </div>

<div
                        style={{
                          fontSize: 12.5,
                          fontWeight: 700,
                          color: "#1d4ed8",
                          marginTop: 2,
                        }}
                      >
                        교육일지 작성하기 →
                      </div>
                    </button>
                  );
                })}

                {/* 6번째 칸: 등록된 MSDS PDF 열람 및 다운로드 */}
                <button
                  type="button"
                  onClick={() => {
                    setMsdsModalCategory("전체");
                    setMsdsModalSearch("");
                    setShowMsdsDownloadModal(true);
                  }}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    textAlign: "left",
                    padding: "18px 20px",
                    borderRadius: 14,
                    border: "1.5px solid #93c5fd",
                    background: "#eff6ff",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    gap: 10,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "#2563eb";
                    e.currentTarget.style.background = "#dbeafe";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "#93c5fd";
                    e.currentTarget.style.background = "#eff6ff";
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 16.5,
                        fontWeight: 800,
                        color: "#1e3a8a",
                      }}
                    >
                      MSDS 자료 다운로드
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: "3px 8px",
                        borderRadius: 999,
                        background: "#dbeafe",
                        color: "#1d4ed8",
                        whiteSpace: "nowrap",
                      }}
                    >
                      자료실 · {msdsItems.filter((m) => !!m.file_url).length}종
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: 13,
                      color: "#334155",
                      lineHeight: 1.5,
                    }}
                  >
                    관리자 대시보드에 등록된 제품종류별 MSDS(물질안전보건자료) PDF 조회 및 다운로드
                  </div>

                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: "#1d4ed8",
                      marginTop: 2,
                    }}
                  >
                    MSDS PDF 다운로드 →
                  </div>
                </button>
              </div>
            </div>

            {/* 하단 2열 큰 클릭 카드: 교육 실시 현황 / 관리자 대시보드 */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: 18,
                marginTop: 18,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTab("status");
                  setNoticeMsg("");
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  alignItems: "center",
                  textAlign: "center",
                  padding: "30px 24px",
                  borderRadius: 14,
                  border: "2px solid #2563eb",
                  background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
                  color: "#ffffff",
                  boxShadow: "0 6px 18px rgba(37, 99, 235, 0.22)",
                  cursor: "pointer",
                  transition: "transform 0.15s ease, box-shadow 0.15s ease",
                  gap: 8,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-2px)";
                  e.currentTarget.style.boxShadow =
                    "0 10px 24px rgba(37, 99, 235, 0.32)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow =
                    "0 6px 18px rgba(37, 99, 235, 0.22)";
                }}
              >
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: "0.02em" }}>
                  교육 실시 현황
                </div>
                <div style={{ fontSize: 13.5, color: "#dbeafe", lineHeight: 1.45 }}>
                  업체·교육종류별 실시 여부 조회 및 일지·교육자료 A4 인쇄·PDF 저장 (누적{" "}
                  <b>{savedEduLogs.length}건</b>)
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("manage");
                  setNoticeMsg("");
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  alignItems: "center",
                  textAlign: "center",
                  padding: "30px 24px",
                  borderRadius: 14,
                  border: "2px solid #0f766e",
                  background: "linear-gradient(135deg, #0f766e 0%, #115e59 100%)",
                  color: "#ffffff",
                  boxShadow: "0 6px 18px rgba(15, 118, 110, 0.22)",
                  cursor: "pointer",
                  transition: "transform 0.15s ease, box-shadow 0.15s ease",
                  gap: 8,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-2px)";
                  e.currentTarget.style.boxShadow =
                    "0 10px 24px rgba(15, 118, 110, 0.32)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow =
                    "0 6px 18px rgba(15, 118, 110, 0.22)";
                }}
              >
<div style={{ fontSize: 22, fontWeight: 800, letterSpacing: "0.02em" }}>
                  🔒 관리자 대시보드
                </div>
                <div style={{ fontSize: 13.5, color: "#ccfbf1", lineHeight: 1.45 }}>
                  교육 종류별 내용 관리, 교안 PDF 업로드 및 MSDS 제품별 PDF 매칭 관리
                </div>
              </button>
            </div>
          </main>
        )}

        {/* ==================== 탭 1-2: 선택된 교육일지 작성 및 출력 ==================== */}
        {activeTab === "write" && selectedEduType && (
          <>
            {/* 상단 액션 바: 교육자료 다운로드 + 일지 저장 + [☑ 교육일지 / ☑ 교육자료] A4 인쇄·PDF 저장 */}
            <div
              className="no-print"
              style={{
                maxWidth: 1520,
                margin: "14px auto 0",
                padding: "0 16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
{editingLogId ? (
                <button
                  type="button"
                  className="btn secondary"
                  style={{
                    fontWeight: 700,
                    fontSize: 13,
                    background: "#fffbeb",
                    borderColor: "#f59e0b",
                    color: "#92400e",
                  }}
onClick={() => {
                    resetEducationForm();
                    setActiveTab(editReturnTab);
                    setSelectedEduType(null);
                  }}
                >
                  ← 수정 취소 (목록으로 돌아가기)
                </button>
              ) : (
                <button
                  type="button"
                  className="btn secondary"
                  style={{ fontWeight: 700, fontSize: 13 }}
                  onClick={() => setSelectedEduType(null)}
                >
                  ← 교육 구분 다시 선택 (6종)
                </button>
              )}

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {/* 교육자료 다운로드 버튼(들) */}
                {activeMaterialFiles.length === 0 ? (
                  <button
                    type="button"
                    className="btn secondary"
                    disabled
                    style={{
                      fontSize: 12.5,
                      color: "#94a3b8",
                      cursor: "not-allowed",
                    }}
                    title="관리자 대시보드에서 교육자료를 등록하면 활성화됩니다"
                  >
                    📥 등록된 교육자료 없음
                  </button>
                ) : activeMaterialFiles.length === 1 ? (
                  <button
                    type="button"
                    className="btn secondary"
                    style={{
                      background: "#eff6ff",
                      color: "#1d4ed8",
                      borderColor: "#93c5fd",
                      fontWeight: 700,
                      fontSize: 13,
                    }}
                    onClick={() =>
                      triggerOriginalFileDownload(
                        activeMaterialFiles[0].url,
                        activeMaterialFiles[0].name
                      )
                    }
                  >
                    📥 교육자료 다운로드 ({activeMaterialFiles[0].name})
                  </button>
                ) : (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {activeMaterialFiles.map((f, idx) => (
                      <button
                        key={`${f.url}-${idx}`}
                        type="button"
                        className="btn secondary"
                        style={{
                          background: "#eff6ff",
                          color: "#1d4ed8",
                          borderColor: "#93c5fd",
                          fontWeight: 700,
                          fontSize: 12.5,
                        }}
                        onClick={() => triggerOriginalFileDownload(f.url, f.name)}
                      >
                        📥 {f.label || f.name} 다운로드
                      </button>
                    ))}
                  </div>
                )}

                {/* 교육일지 저장 버튼 */}
                <button
                  type="button"
                  className="btn"
                  style={{
                    background: "#15803d",
                    borderColor: "#15803d",
                    fontWeight: 700,
                    fontSize: 13.5,
                  }}
                  disabled={savingEduLog}
                  onClick={() =>
                    handleSaveEducationLog({
                      resolvedCompanyName,
                      eduType: activeEduType,
                      subCode:
                        activeEduType === "특별"
                          ? selectedSpecialItem.code
                          : activeEduType === "월별"
                          ? `${selectedMonth}월`
                          : "",
                      docSubject: generatedDocSubject,
                      legalBasis: currentMeta.legalBasis,
                      materialNames: resolvedMaterialNames,
                      materialFiles: activeMaterialFiles,
                      eduSections: builtEduSections,
                    })
                  }
                >
{savingEduLog
                    ? "저장 중..."
                    : editingLogId
                    ? "💾 수정 내용 저장"
                    : "💾 교육일지 저장 (실시 현황 등록)"}
                </button>

                {/* 인쇄 대상 체크박스 (교육일지 + 교육자료) + A4 인쇄 / PDF 저장 버튼 */}
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    background: "#ffffff",
                    border: "1.5px solid #0284c7",
                    borderRadius: 10,
                    padding: "4px 6px 4px 12px",
                  }}
                >
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 13,
                      fontWeight: 700,
                      color: "#0f172a",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={printIncludeLog}
                      onChange={(e) => setPrintIncludeLog(e.target.checked)}
                    />
                    교육일지
                  </label>

                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 13,
                      fontWeight: 700,
                      color:
                        activeMaterialFiles.length > 0 ? "#1d4ed8" : "#94a3b8",
                      cursor:
                        activeMaterialFiles.length > 0 ? "pointer" : "not-allowed",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={printIncludeMaterial}
                      disabled={activeMaterialFiles.length === 0}
                      onChange={(e) => setPrintIncludeMaterial(e.target.checked)}
                    />
                    교육자료
                    {printIncludeMaterial &&
                      (renderingWritePdf ? (
                        <span style={{ fontSize: 11, color: "#d97706" }}>
                          (변환중...)
                        </span>
                      ) : writeMaterialPages.length > 0 ? (
                        <span style={{ fontSize: 11, color: "#15803d" }}>
                          ({writeMaterialPages.length}p)
                        </span>
                      ) : null)}
                  </label>

                  <button
                    type="button"
                    className="btn"
                    style={{
                      background: "#0284c7",
                      borderColor: "#0284c7",
                      fontWeight: 700,
                      fontSize: 13.5,
                      padding: "7px 13px",
                    }}
                    onClick={() =>
                      executePrintWithChecks(
                        printIncludeLog,
                        printIncludeMaterial,
                        activeMaterialFiles.length > 0,
                        renderingWritePdf
                      )
                    }
                  >
                    🖨️ A4 인쇄 / PDF 저장
                  </button>
                </div>
              </div>
            </div>

            {writeMaterialWarn && (
              <div
                className="no-print"
                style={{
                  maxWidth: 1520,
                  margin: "8px auto 0",
                  padding: "0 16px",
                }}
              >
                <div
                  style={{
                    background: "#fffbeb",
                    border: "1px solid #fcd34d",
                    color: "#92400e",
                    borderRadius: 8,
                    padding: "8px 12px",
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  ⚠️ {writeMaterialWarn}
                </div>
              </div>
            )}

{/* 모바일 전용 전환 탭 (1024px 미만에서만 표시) */}
            <div className="no-print mobile-pane-switcher">
              <button
                type="button"
                onClick={() => setMobileWritePane("form")}
                style={{
                  padding: "11px 10px",
                  borderRadius: 10,
                  border:
                    mobileWritePane === "form"
                      ? "2px solid #1d4ed8"
                      : "1px solid #cbd5e1",
                  background: mobileWritePane === "form" ? "#1d4ed8" : "#ffffff",
                  color: mobileWritePane === "form" ? "#ffffff" : "#334155",
                  fontWeight: 800,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                ✏️ 교육내용 입력
              </button>
              <button
                type="button"
                onClick={() => setMobileWritePane("preview")}
                style={{
                  padding: "11px 10px",
                  borderRadius: 10,
                  border:
                    mobileWritePane === "preview"
                      ? "2px solid #0f766e"
                      : "1px solid #cbd5e1",
                  background: mobileWritePane === "preview" ? "#0f766e" : "#ffffff",
                  color: mobileWritePane === "preview" ? "#ffffff" : "#334155",
                  fontWeight: 800,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                📄 일지 미리보기 (A4)
              </button>
            </div>

            {/* 좌측 입력 + 우측 A4 미리보기 */}
            <div
              className="edu-workspace"
              style={{
                maxWidth: 1520,
                margin: "0 auto",
                padding: "14px 16px 40px",
                display: "grid",
                gridTemplateColumns: "minmax(360px, 530px) minmax(420px, 1fr)",
                gap: 18,
                alignItems: "start",
              }}
            >
              {/* 좌측 입력 패널 */}
              <div
                className={`no-print ${
                  mobileWritePane === "preview" ? "mobile-pane-hidden" : ""
                }`}
                style={{ display: "flex", flexDirection: "column", gap: 14 }}
              >
                {activeEduType === "월별" && (
                  <div
                    className="card"
                    style={{
                      margin: 0,
                      border: "1.5px solid #86efac",
                      background: "#f0fdf4",
                    }}
                  >
                    <h2 style={{ margin: "0 0 10px 0", fontSize: 16, color: "#14532d" }}>
                      1. 월별 교육 내용 선택
                    </h2>

                    <select
                      className="input"
                      style={{
                        width: "100%",
                        height: 44,
                        padding: "8px 12px",
                        fontSize: 15,
                        fontWeight: 800,
                        background: "#ffffff",
                        border: "1.5px solid #16a34a",
                        borderRadius: 10,
                        cursor: "pointer",
                      }}
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                        const mInfo = monthlyTopics.find((t) => t.month === m);
                        const shortTheme = (mInfo?.theme || "").replace(
                          `${m}월 중점 테마: `,
                          ""
                        );
                        return (
                          <option key={m} value={m}>
                            {m}월 교육{shortTheme ? ` — ${shortTheme}` : ""}
                          </option>
                        );
                      })}
                    </select>

                    <div
                      style={{
                        marginTop: 9,
                        padding: "8px 11px",
                        borderRadius: 8,
                        background: "#ffffff",
                        border: "1px solid #bbf7d0",
                        fontSize: 13,
                        color: "#15803d",
                        fontWeight: 700,
                        lineHeight: 1.45,
                      }}
                    >
                      📅 {currentMonthlyInfo.theme}
                      {currentMonthlyInfo.fileName && (
                        <div
                          style={{
                            marginTop: 4,
                            fontSize: 12,
                            color: "#1d4ed8",
                            fontWeight: 700,
                          }}
                        >
                          📎 연결된 교육자료: {currentMonthlyInfo.fileName}
                        </div>
                      )}
                    </div>
                  </div>
                )}

{activeEduType === "특별" && (
                  <div
                    className="card"
                    style={{
                      margin: 0,
                      border: "1.5px solid #fcd34d",
                      background: "#fffbeb",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                        marginBottom: 8,
                      }}
                    >
                      <h2 style={{ margin: 0, fontSize: 16, color: "#78350f" }}>
                        1. 특별교육 대상 작업(교육 내용) 선택
                      </h2>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{
                          padding: "4px 9px",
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

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "6px 0 10px" }}>
                      {specialWorks
                        .filter((i) => i.isMajor)
                        .map((item) => {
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
                      placeholder="🔍 호수 또는 작업명 검색 (예: 14, 크레인, 화기, 용접, 밀폐)"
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

                    {selectedSpecialItem && (
                      <div
                        style={{
                          marginTop: 9,
                          padding: "8px 11px",
                          borderRadius: 8,
                          background: "#ffffff",
                          border: "1px solid #fde68a",
                          fontSize: 12.5,
                          color: "#92400e",
                          fontWeight: 700,
                          lineHeight: 1.45,
                        }}
                      >
                        ⚠️ [{selectedSpecialItem.code}] {selectedSpecialItem.workDesc}
                        {selectedSpecialItem.fileName && (
                          <div
                            style={{
                              marginTop: 4,
                              fontSize: 12,
                              color: "#1d4ed8",
                              fontWeight: 700,
                            }}
                          >
                            📎 연결된 교육자료: {selectedSpecialItem.fileName}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="card" style={{ margin: 0 }}>
                  <h2 style={{ margin: "0 0 12px 0", fontSize: 16 }}>
                    {activeEduType === "월별" || activeEduType === "특별"
                      ? "2. 교육 기본정보"
                      : "1. 교육 기본정보"}
                  </h2>

<div className="formgrid">
                    <div className="field">
                      <label>업체 선택</label>
                      <select
                        className="input"
                        value={partnerSelect}
                        onChange={(e) => {
                          setPartnerSelect(e.target.value);
                          if (e.target.value !== "직접입력") {
                            setCustomPartnerName("");
                          }
                        }}
                      >
                        <option value="">업체를 선택하세요</option>
                        {PARTNER_SELECT_OPTIONS.map((company) => (
                          <option key={company} value={company}>
                            {company}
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
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          setEduDate(nextDate);
                          const m = Number((nextDate || "").split("-")[1]);
                          if (m >= 1 && m <= 12) {
                            setSelectedMonth(m);
                          }
                        }}
                      />
                    </div>
                  </div>

                  {partnerSelect === "직접입력" && (
                    <div className="field" style={{ marginTop: 8 }}>
                      <label>업체명 직접 입력</label>
                      <input
                        className="input"
                        placeholder="업체명을 입력해 주세요"
                        value={customPartnerName}
                        onChange={(e) => setCustomPartnerName(e.target.value)}
                      />
                    </div>
                  )}

<div className="field" style={{ marginTop: 8 }}>
<label>교육 시간 (30분 단위 · 4시간 초과 시 점심 1시간 자동 제외)</label>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <select
                        className="input"
                        style={{ width: 112, fontWeight: 700 }}
                        value={eduStartTime}
                        onChange={(e) => setEduStartTime(e.target.value)}
                      >
                        {TIME_OPTIONS_30M.map((t) => (
                          <option key={`start-${t}`} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <span style={{ fontWeight: 700, color: "#475569" }}>~</span>
                      <select
                        className="input"
                        style={{ width: 112, fontWeight: 700 }}
                        value={eduEndTime}
                        onChange={(e) => setEduEndTime(e.target.value)}
                      >
                        {TIME_OPTIONS_30M.map((t) => (
                          <option key={`end-${t}`} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
<span
                        style={{
                          padding: "6px 11px",
                          borderRadius: 8,
                          background: "#eff6ff",
                          border: "1px solid #93c5fd",
                          color: "#1d4ed8",
                          fontWeight: 800,
                          fontSize: 13,
                          whiteSpace: "nowrap",
                        }}
                      >
                        총 {eduDuration.replace(/^.*\((.*)\)$/, "$1")}
                      </span>
                    </div>

                    <div
                      style={{
                        marginTop: 7,
                        background: "#f1f5f9",
                        border: "1px solid #cbd5e1",
                        borderRadius: 8,
                        padding: "7px 11px",
                        fontSize: 12.5,
                        color: "#0f172a",
                        fontWeight: 700,
                      }}
                    >
                      · 권장시간: {currentMeta.recommendedHours}
                    </div>
                  </div>

                  <div className="field" style={{ marginTop: 8 }}>
                    <label>교육 장소</label>
                    <input
                      className="input"
                      placeholder="교육 장소 입력"
                      value={eduPlace}
                      onChange={(e) => setEduPlace(e.target.value)}
                    />
                  </div>

                  <div className="formgrid" style={{ marginTop: 8 }}>
                    <div className="field">
                      <label>교육 강사</label>
                      <input
                        className="input"
                        placeholder="교육 강사 성명 입력"
                        value={instructorName}
                        onChange={(e) => setInstructorName(e.target.value)}
                      />
                    </div>

                    <div className="field">
                      <label>강사 직책</label>
                      <input
                        className="input"
                        placeholder="강사 직책 입력"
                        value={instructorRole}
                        onChange={(e) => setInstructorRole(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* 교육 방법 체크박스 */}
                  <div className="field" style={{ marginTop: 10 }}>
                    <label>교육 방법 (일지 자동 표기)</label>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      {EDU_METHODS_OPTIONS.map((method) => {
                        const checked = eduMethods.includes(method);
                        return (
                          <label
                            key={method}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              padding: "5px 10px",
                              borderRadius: 8,
                              border: checked
                                ? "1.5px solid #2563eb"
                                : "1px solid #cbd5e1",
                              background: checked ? "#eff6ff" : "#f8fafc",
                              fontSize: 13,
                              fontWeight: checked ? 700 : 500,
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setEduMethods((prev) =>
                                  prev.includes(method)
                                    ? prev.filter((x) => x !== method)
                                    : [...prev, method]
                                )
                              }
                            />
                            <span>{method}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* 사용 교재명 표기 (첨부 파일명 자동 연동 + 수정 가능) */}
                  <div className="field" style={{ marginTop: 10 }}>
                    <label>사용 교재 / 교육자료명 (첨부파일 자동 연동)</label>
                    <input
                      className="input"
                      placeholder={autoMaterialNames}
                      value={customMaterialText}
                      onChange={(e) => setCustomMaterialText(e.target.value)}
                    />
                  </div>

                  <div
                    style={{
                      marginTop: 12,
                      paddingTop: 10,
                      borderTop: "1px solid #e2e8f0",
                    }}
                  >
                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 7,
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: "#334155",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={hideApprovalBox}
                        onChange={(e) => setHideApprovalBox(e.target.checked)}
                      />
                      일지 우측 상단 결재란(담당 · 검토 · 확인) 없애기
                    </label>
                  </div>
                </div>

<div className="card" style={{ margin: 0 }}>
                  <h2 style={{ margin: "0 0 10px 0", fontSize: 16 }}>
                    {activeEduType === "월별" || activeEduType === "특별"
                      ? "3. 추가 전달사항 / 특이사항 (선택)"
                      : `2. 세부 교육 내용 설정 (${currentMeta.title})`}
                  </h2>

                  {/* MSDS 교육: 제품종류 클릭 -> 제품명 복수 체크 + PDF 연동 */}
                  {activeEduType === "MSDS" && (
                    <div
                      style={{
                        marginTop: 12,
                        background: "#eff6ff",
                        border: "1px solid #93c5fd",
                        borderRadius: 10,
                        padding: 12,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 4,
                        }}
                      >
                        <b style={{ fontSize: 13.5, color: "#1e3a8a" }}>
                          🧪 교육 대상 화학물질(MSDS) 선택
                        </b>
                        {selectedMsdsIds.length > 0 && (
                          <button
                            type="button"
                            className="btn secondary"
                            style={{ padding: "2px 8px", fontSize: 11.5 }}
                            onClick={() => setSelectedMsdsIds([])}
                          >
                            선택 전체해제
                          </button>
                        )}
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                        1) 제품종류를 클릭한 뒤 2) 교육한 제품명을 복수 체크하면 해당 MSDS PDF 다운로드 및 인쇄가 자동 연결됩니다.
                      </div>

                      {msdsCategories.length === 0 ? (
                        <div
                          style={{
                            padding: 12,
                            borderRadius: 8,
                            background: "#fff",
                            border: "1px dashed #93c5fd",
                            fontSize: 12.5,
                            color: "#475569",
                            textAlign: "center",
                          }}
                        >
                          등록된 MSDS 제품이 없습니다. [관리자 대시보드 → MSDS 교육]에서 제품과 PDF를 등록해 주세요.
                        </div>
                      ) : (
                        <>
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 6,
                              marginBottom: 10,
                            }}
                          >
                            {msdsCategories.map((cat) => {
                              const isActive = activeMsdsCategory === cat;
                              const checkedInCat = msdsItems.filter(
                                (m) =>
                                  m.category === cat &&
                                  selectedMsdsIds.includes(m.id)
                              ).length;
                              return (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setActiveMsdsCategory(cat)}
                                  style={{
                                    padding: "6px 12px",
                                    borderRadius: 999,
                                    border: isActive
                                      ? "2px solid #1d4ed8"
                                      : checkedInCat > 0
                                      ? "1.5px solid #2563eb"
                                      : "1px solid #cbd5e1",
                                    background: isActive
                                      ? "#1d4ed8"
                                      : checkedInCat > 0
                                      ? "#dbeafe"
                                      : "#ffffff",
                                    color: isActive ? "#ffffff" : "#1e3a8a",
                                    fontWeight: 700,
                                    fontSize: 12.5,
                                    cursor: "pointer",
                                  }}
                                >
                                  {cat}
                                  {checkedInCat > 0 ? ` (${checkedInCat})` : ""}
                                </button>
                              );
                            })}
                          </div>

                          <div
                            style={{
                              background: "#ffffff",
                              border: "1px solid #bfdbfe",
                              borderRadius: 8,
                              padding: 10,
                            }}
                          >
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: "#1e3a8a",
                                marginBottom: 6,
                              }}
                            >
                              ■ [{activeMsdsCategory}] 제품명 선택 (복수 선택 가능)
                            </div>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                              {msdsItems
                                .filter((m) => m.category === activeMsdsCategory)
                                .map((item) => {
                                  const checked = selectedMsdsIds.includes(item.id);
                                  return (
                                    <label
                                      key={item.id}
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 6,
                                        padding: "6px 11px",
                                        borderRadius: 8,
                                        background: checked ? "#dbeafe" : "#f8fafc",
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
                                          setSelectedMsdsIds((prev) =>
                                            prev.includes(item.id)
                                              ? prev.filter((x) => x !== item.id)
                                              : [...prev, item.id]
                                          )
                                        }
                                      />
                                      <span>{item.product_name}</span>
                                      {item.file_url && (
                                        <span
                                          style={{
                                            fontSize: 10.5,
                                            padding: "1px 5px",
                                            borderRadius: 4,
                                            background: "#dcfce7",
                                            color: "#15803d",
                                            fontWeight: 700,
                                          }}
                                        >
                                          PDF
                                        </span>
                                      )}
                                    </label>
                                  );
                                })}
                            </div>
                          </div>

                          {selectedMsdsItems.length > 0 && (
                            <div
                              style={{
                                marginTop: 8,
                                paddingTop: 8,
                                borderTop: "1px dashed #93c5fd",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  color: "#1e40af",
                                  marginBottom: 4,
                                }}
                              >
                                선택 완료 ({selectedMsdsItems.length}종):
                              </div>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                                {selectedMsdsItems.map((item) => (
                                  <span
                                    key={item.id}
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 5,
                                      padding: "3px 8px",
                                      borderRadius: 6,
                                      background: "#1d4ed8",
                                      color: "#fff",
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                    }}
                                  >
                                    [{item.category}] {item.product_name}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedMsdsIds((prev) =>
                                          prev.filter((id) => id !== item.id)
                                        )
                                      }
                                      style={{
                                        background: "transparent",
                                        border: "none",
                                        color: "#bfdbfe",
                                        fontWeight: 800,
                                        cursor: "pointer",
                                        padding: 0,
                                      }}
                                    >
                                      ✕
                                    </button>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}


<div className="field" style={{ marginTop: 12 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <label style={{ margin: 0 }}>
                        항목 제목 (A4 출력 제목 · 자유 수정 가능)
                      </label>
                      {extraEduTitle !== DEFAULT_EXTRA_EDU_TITLE && (
                        <button
                          type="button"
                          onClick={() => setExtraEduTitle(DEFAULT_EXTRA_EDU_TITLE)}
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: "#2563eb",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            padding: 0,
                          }}
                        >
                          기본값으로 복원
                        </button>
                      )}
                    </div>
                    <input
                      className="input"
                      style={{ fontWeight: 700, marginBottom: 6 }}
                      placeholder={DEFAULT_EXTRA_EDU_TITLE}
                      value={extraEduTitle}
                      onChange={(e) => setExtraEduTitle(e.target.value)}
                    />

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <label style={{ margin: 0 }}>
                        추가 교육내용 / 특이사항 메모 (선택)
                      </label>
                      {extraEduNote.trim() && (
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: "#1d4ed8",
                          }}
                        >
                          총{" "}
                          {
                            extraEduNote
                              .split(/\r?\n/)
                              .map((l) => l.trim().replace(/^[•·]\s*/, ""))
                              .filter(Boolean).length
                          }
                          개 항목
                        </span>
                      )}
                    </div>
                    <textarea
                      className="input"
                      rows={4}
                      style={{
                        minHeight: 110,
                        lineHeight: 1.6,
                        resize: "vertical",
                      }}
                      placeholder={
                        "한 줄에 한 항목씩 입력하세요.\nEnter로 줄바꿈하면 동그라미(•) 항목이 하나씩 추가됩니다."
                      }
                      value={extraEduNote}
                      onChange={(e) => setExtraEduNote(e.target.value)}
                    />
                    <div className="muted" style={{ fontSize: 11.5 }}>
                      ※ Enter 키로 줄을 바꿀 때마다 A4 일지에 새 동그라미(•) 항목이 생성됩니다.
                    </div>
                  </div>
                </div>

                {/* 사진 첨부 */}
                <div className="card" style={{ margin: 0 }}>
<h2 style={{ margin: "0 0 10px 0", fontSize: 16 }}>
                    {activeEduType === "월별" || activeEduType === "특별"
                      ? "4. 현장 안전보건교육 실시 사진 첨부 (2매)"
                      : "3. 현장 안전보건교육 실시 사진 첨부 (2매)"}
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
                                style={{
                                  padding: "2px 7px",
                                  fontSize: 11.5,
                                  color: "#dc2626",
                                }}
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
                                height: 140,
                                objectFit: "contain",
                                background: "#ffffff",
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
                            onChange={(e) => handlePhotoUpload(slot, e)}
                            style={{ width: "100%", fontSize: 12 }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

{/* 참석 근로자 명단 및 서명 (성명만 등록 가능 + 저장 후 QR/링크 서명 연동) */}
                <div className="card" style={{ margin: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 4,
                      marginBottom: 10,
                    }}
                  >
<h2 style={{ margin: 0, fontSize: 16 }}>
                      {activeEduType === "월별" || activeEduType === "특별"
                        ? `5. 교육 참석 근로자 명단 (${attendees.length}명)`
                        : `4. 교육 참석 근로자 명단 (${attendees.length}명)`}
                    </h2>
                    <span className="muted" style={{ fontSize: 12 }}>
                      성명만 입력 후 등록 가능 (저장 후 QR·링크 서명 가능)
                    </span>
                  </div>

                  <div
                    style={{
                      background: "#f8fafc",
                      border: "1px solid #cbd5e1",
                      borderRadius: 10,
                      padding: 12,
                      marginBottom: 12,
                    }}
                  >
                    <div className="field" style={{ marginBottom: 8 }}>
                      <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                        참석 근로자 성명
                      </label>
                      <input
                        className="input"
                        style={{ background: "#ffffff" }}
                        placeholder="참석 근로자 성명을 입력해 주세요"
                        value={newAttName}
                        onChange={(e) => setNewAttName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addAttendee();
                          }
                        }}
                      />
                    </div>

                    <div className="field" style={{ marginBottom: 8 }}>
                      <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                        본인 자필 서명{" "}
                        <span style={{ fontWeight: 400, color: "#64748b" }}>
                          (선택 — 미서명 시 출력 후 서명 또는 저장 후 QR·링크 서명)
                        </span>
                      </label>
                      <SignaturePadBox
                        value={newAttSignUrl}
                        onChange={setNewAttSignUrl}
                        height={110}
                        placeholder="지금 서명하거나, 비워둔 채로 바로 등록할 수 있습니다"
                      />
                    </div>

                    <button
                      type="button"
                      className="btn"
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        fontSize: 14,
                        fontWeight: 700,
                      }}
                      onClick={addAttendee}
                    >
                      + 참석자 등록
                    </button>
                  </div>

                  {attendees.length === 0 ? (
                    <div
                      style={{
                        padding: "12px",
                        borderRadius: 8,
                        border: "1px dashed #cbd5e1",
                        background: "#ffffff",
                        color: "#64748b",
                        fontSize: 12.5,
                        textAlign: "center",
                      }}
                    >
                      등록된 참석자가 없습니다. 성명만 넣고 등록하거나, 빈 명단으로 저장 후 QR·링크로 각자 서명받을 수 있습니다.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {attendees.map((att, idx) => (
                        <div
                          key={att.id}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "6px 10px",
                            borderRadius: 8,
                            border: att.signDataUrl
                              ? "1px solid #bbf7d0"
                              : "1px solid #cbd5e1",
                            background: att.signDataUrl ? "#f0fdf4" : "#f8fafc",
                            gap: 8,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              fontSize: 13.5,
                            }}
                          >
                            <b>
                              {idx + 1}. {att.name}
                            </b>
{att.signDataUrl && (
                              <img
                                src={att.signDataUrl}
                                alt={`${att.name} 서명`}
                                style={{
                                  height: 26,
                                  maxWidth: 80,
                                  objectFit: "contain",
                                  background: "#ffffff",
                                  border: "1px solid #cbd5e1",
                                  borderRadius: 4,
                                  padding: "1px 4px",
                                }}
                              />
                            )}
                          </div>

<button
                            type="button"
                            className="btn secondary"
                            style={{
                              padding: "4px 9px",
                              fontSize: 12,
                              color: "#dc2626",
                            }}
                            onClick={() => removeAttendee(att.id)}
                          >
                            삭제
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 모바일 전용 하단 저장 / 수정 버튼 (PC에서는 숨김) */}
                <div className="no-print mobile-bottom-save-box">
                  <button
                    type="button"
                    className="btn"
                    style={{
                      width: "100%",
                      padding: "14px 16px",
                      background: "#15803d",
                      borderColor: "#15803d",
                      fontWeight: 800,
                      fontSize: 15,
                    }}
                    disabled={savingEduLog}
                    onClick={() =>
                      handleSaveEducationLog({
                        resolvedCompanyName,
                        eduType: activeEduType,
                        subCode:
                          activeEduType === "특별"
                            ? selectedSpecialItem.code
                            : activeEduType === "월별"
                            ? `${selectedMonth}월`
                            : "",
                        docSubject: generatedDocSubject,
                        legalBasis: currentMeta.legalBasis,
                        materialNames: resolvedMaterialNames,
                        materialFiles: activeMaterialFiles,
                        eduSections: builtEduSections,
                      })
                    }
                  >
                    {savingEduLog
                      ? "저장 중..."
                      : editingLogId
                      ? "💾 수정 내용 저장"
                      : "💾 교육일지 저장 (실시 현황 등록)"}
                  </button>

                  {editingLogId && (
                    <button
                      type="button"
                      className="btn secondary"
                      style={{
                        width: "100%",
                        padding: "11px 14px",
                        fontWeight: 700,
                        fontSize: 13.5,
                        background: "#fffbeb",
                        borderColor: "#f59e0b",
                        color: "#92400e",
                      }}
                      onClick={() => {
                        resetEducationForm();
                        setActiveTab(editReturnTab);
                        setSelectedEduType(null);
                      }}
                    >
                      수정 취소 (목록으로 돌아가기)
                    </button>
                  )}
                </div>
              </div>

              {/* 우측 실시간 A4 미리보기 (+ 인쇄 시 체크된 항목만 출력) */}
              <div
                className={`mobile-a4-scroll ${
                  mobileWritePane === "form" ? "mobile-pane-hidden" : ""
                }`}
              >
                <div className={printIncludeLog ? "" : "no-print"}>
                  <EduA4Document
                    legalBasis={currentMeta.legalBasis}
                    hideApprovalBox={hideApprovalBox}
                    partnerName={resolvedCompanyName}
                    eduDate={eduDate}
                    eduDuration={eduDuration}
                    eduTitle={currentMeta.title}
                    eduPlace={eduPlace}
                    instructorDisplay={instructorDisplay}
                    eduMethods={eduMethods}
                    materialNames={resolvedMaterialNames}
                    attendees={attendees}
                    specialHeader={
                      activeEduType === "특별"
                        ? {
                            code: selectedSpecialItem.code,
                            workDesc: selectedSpecialItem.workDesc,
                            appliedTrades: selectedSpecialItem.appliedTrades,
                          }
                        : null
                    }
                    docSubject={generatedDocSubject}
                    eduSections={builtEduSections}
                    photo1Url={photo1Url}
                    photo2Url={photo2Url}
                  />
                </div>

                {/* '교육자료' 인쇄 체크 시 A4 인쇄에 함께 출력되는 교육자료 페이지 */}
                {printIncludeMaterial && writeMaterialPages.length > 0 && (
                  <div
                    className="print-material-container"
                    style={{ display: "none" }}
                  >
                    {writeMaterialPages.map((pageImg, pIdx) => (
                      <div
                        key={pIdx}
                        className={`print-material-page ${
                          !printIncludeLog && pIdx === 0 ? "first-no-break" : ""
                        }`}
                      >
                        <img src={pageImg} alt={`교육자료 페이지 ${pIdx + 1}`} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

{/* ==================== 탭 2: 교육 실시 현황 (삭제 없음 · 수정/인쇄/QR 제공) ==================== */}
        {activeTab === "status" && (
          <main className="shell" style={{ maxWidth: 1320, paddingTop: 22, paddingBottom: 48 }}>
            <div className="card section">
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
                <div>
<h2 style={{ margin: 0 }}>📊 업체 · 교육종류별 실시 현황 요약</h2>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    저장된 교육일지를 기준으로 업체별 6종 교육 실시 여부와 누적 건수를 확인할 수 있습니다.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={loadTemplatesAndLogs}
                    disabled={loadingLogs}
                  >
                    🔄 새로고침
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ background: "#1e293b", borderColor: "#1e293b" }}
                    onClick={() => {
                      setActiveTab("write");
                      setSelectedEduType(null);
                    }}
                  >
                    ← 교육 구분 선택으로 돌아가기
                  </button>
                </div>
              </div>

              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
<th>업체명</th>
                      {EDU_CARDS_ORDER.map((t) => (
                        <th key={t} style={{ textAlign: "center" }}>
                          {t === "월별" ? "정기" : t} 교육
                        </th>
                      ))}
                      <th
                        style={{
                          textAlign: "center",
                          background: "#eff6ff",
                          color: "#1e3a8a",
                        }}
                      >
                        총 실시 건수
                      </th>
                    </tr>
                  </thead>
<tbody>
                    {DEFAULT_PARTNERS.map((partner) => {
                      const pLogs = savedEduLogs.filter(
                        (lg) => lg.partner_name === partner
                      );
                      return (
                        <tr key={partner}>
                          <td>
                            <b>{partner}</b>
                          </td>
{EDU_CARDS_ORDER.map((t) => {
                            const matched = pLogs.filter((lg) =>
                              t === "월별"
                                ? lg.edu_type === "월별" || lg.edu_type === "정기"
                                : lg.edu_type === t
                            );
                            const latestDate = matched[0]?.edu_date || "";
                            return (
                              <td key={t} style={{ textAlign: "center" }}>
                                {matched.length > 0 ? (
                                  <div>
                                    <span
                                      className="pill"
                                      style={{
                                        background: "#dcfce7",
                                        color: "#15803d",
                                        fontWeight: 800,
                                      }}
                                    >
                                      실시 ({matched.length}건)
                                    </span>
                                    <div
                                      style={{
                                        fontSize: 11,
                                        color: "#64748b",
                                        marginTop: 2,
                                      }}
                                    >
                                      최근 {latestDate}
                                    </div>
                                  </div>
                                ) : (
                                  <span
                                    style={{
                                      fontSize: 12,
                                      color: "#94a3b8",
                                      fontWeight: 600,
                                    }}
                                  >
                                    미실시
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td
                            style={{
                              textAlign: "center",
                              fontWeight: 800,
                              background: "#f8fbff",
                              color: "#1e3a8a",
                            }}
                          >
                            {pLogs.length}건
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card section">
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
                  <h2 style={{ margin: 0 }}>🗂️ 저장된 교육일지 목록 및 수정 · 출력</h2>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    저장된 일지를 수정하거나 서명 QR·링크를 공유하고, A4 교육일지와 교육자료를 함께 출력·PDF 저장할 수 있습니다.
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <select
                    className="input"
                    style={{ height: 34, padding: "4px 8px", fontSize: 12.5, width: 130 }}
                    value={statusFilterPartner}
                    onChange={(e) => setStatusFilterPartner(e.target.value)}
                  >
<option value="">전체 업체</option>
                    {statusPartnerList.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>

                  <select
                    className="input"
                    style={{ height: 34, padding: "4px 8px", fontSize: 12.5, width: 140 }}
                    value={statusFilterType}
                    onChange={(e) => setStatusFilterType(e.target.value)}
                  >
                    <option value="">전체 교육구분</option>
                    {EDU_CARDS_ORDER.map((t) => (
                      <option key={t} value={t}>
                        {EDU_TYPE_META[t].title}
                      </option>
                    ))}
                  </select>

                  <input
                    type="date"
                    className="input"
                    style={{ height: 34, padding: "4px 8px", fontSize: 12.5, width: 135 }}
                    value={statusStartDate}
                    onChange={(e) => setStatusStartDate(e.target.value)}
                  />
                  <span className="muted">~</span>
                  <input
                    type="date"
                    className="input"
                    style={{ height: 34, padding: "4px 8px", fontSize: 12.5, width: 135 }}
                    value={statusEndDate}
                    onChange={(e) => setStatusEndDate(e.target.value)}
                  />

                  {(statusFilterPartner ||
                    statusFilterType ||
                    statusStartDate ||
                    statusEndDate) && (
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={() => {
                        setStatusFilterPartner("");
                        setStatusFilterType("");
                        setStatusStartDate("");
                        setStatusEndDate("");
                      }}
                    >
                      초기화
                    </button>
                  )}
                </div>
              </div>

              {loadingLogs ? (
                <div className="empty">교육 실시 현황을 불러오는 중...</div>
              ) : filteredStatusLogs.length === 0 ? (
                <div className="empty">
                  저장된 교육일지가 없습니다. [교육일지 작성] 화면에서 작성 후 &lsquo;교육일지 저장&rsquo;을 눌러 주세요.
                </div>
              ) : (
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        <th>교육 일자</th>
<th>업체명</th>
                        <th>교육 구분</th>
                        <th>교육 주제</th>
                        <th>교육 강사</th>
                        <th>참석/서명</th>
                        <th>사진</th>
                        <th>수정 / 출력</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStatusLogs.map((lg) => {
                        const attList = Array.isArray(lg.attendees) ? lg.attendees : [];
                        const signedCnt = attList.filter((a) => !!a.signDataUrl).length;
                        const photoCnt =
                          (lg.photo1_url ? 1 : 0) + (lg.photo2_url ? 1 : 0);

                        return (
                          <tr key={lg.id}>
                            <td style={{ whiteSpace: "nowrap" }}>{lg.edu_date}</td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <b>{lg.partner_name}</b>
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <span
                                className="pill"
                                style={{
                                  background: "#eff6ff",
                                  color: "#1d4ed8",
                                  fontWeight: 700,
                                }}
                              >
                                {EDU_TYPE_META[lg.edu_type]?.title || lg.edu_type}
                              </span>
                            </td>
                            <td>
                              <b>{lg.doc_subject}</b>
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              {lg.instructor_name
                                ? `${lg.instructor_name}${
                                    lg.instructor_role ? ` (${lg.instructor_role})` : ""
                                  }`
                                : "-"}
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              총 {attList.length}명 (서명 {signedCnt}명)
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>{photoCnt}매</td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn secondary"
                                  style={{
                                    padding: "5px 9px",
                                    fontSize: 12,
                                    background: "#f0fdf4",
                                    color: "#15803d",
                                    borderColor: "#86efac",
                                    fontWeight: 700,
                                  }}
                                  onClick={() => {
                                    setCopiedSignLink(false);
                                    setQrShareLog(lg);
                                  }}
                                >
                                  📱 서명 QR / 링크
                                </button>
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
                                  onClick={() => startEditSavedLog(lg, "status")}
                                >
                                  ✏️ 수정
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{
                                    padding: "5px 10px",
                                    fontSize: 12,
                                    background: "#0284c7",
                                    borderColor: "#0284c7",
                                  }}
                                  onClick={() => {
                                    setViewingFromTab("status");
                                    setModalPrintLog(true);
                                    setModalPrintMaterial(false);
                                    setViewingSavedLog(lg);
                                  }}
                                >
                                  📄 일지 보기 / A4 인쇄
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </main>
        )}

{/* ==================== 탭 3: 관리자 대시보드 (관리자 전용 로그인 보호) ==================== */}
        {activeTab === "manage" && checkingAuth && (
          <main className="shell" style={{ maxWidth: 460, paddingTop: 48 }}>
            <div className="card" style={{ textAlign: "center", padding: 24 }}>
              관리자 권한 확인 중...
            </div>
          </main>
        )}

        {activeTab === "manage" && !checkingAuth && !canManage && (
          <main className="shell" style={{ maxWidth: 460, paddingTop: 48, paddingBottom: 48 }}>
            <div className="card">
              <div className="brand">DOSCO SAFETY EDUCATION</div>
              <h1>🔒 관리자 대시보드 로그인</h1>
              <p className="muted" style={{ fontSize: 13.5, marginBottom: 16 }}>
                교육 내용·교안 PDF 관리 및 교육일지 삭제는 관리자 계정 로그인 후 이용할 수 있습니다.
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

              <button
                type="button"
                className="btn secondary"
                style={{ width: "100%", marginTop: 10 }}
                onClick={() => {
                  setActiveTab("write");
                  setSelectedEduType(null);
                  setLoginErr("");
                }}
              >
                ← 교육 구분 선택으로 돌아가기
              </button>

              {loginErr && (
                <p style={{ color: "#dc2626", fontSize: 13, marginTop: 10 }}>
                  {loginErr}
                </p>
              )}
            </div>
          </main>
        )}

        {activeTab === "manage" && !checkingAuth && canManage && (
          <main className="shell" style={{ maxWidth: 1320, paddingTop: 22, paddingBottom: 48 }}>
            <div className="card section">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 14,
                }}
              >
                <div>
                  <h1 style={{ margin: "0 0 4px 0", fontSize: 20 }}>
                    ⚙️ 관리자 대시보드 — 교육 내용 및 교육자료(PDF) 관리
                  </h1>
                  <div className="muted" style={{ fontSize: 13 }}>
                    각 교육 구분별로 일지 내용 항목과 교육자료(PDF/PPT)를 등록·수정·삭제할 수 있습니다.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ fontSize: 12.5 }}
                    onClick={handleResetManagedTemplate}
                  >
                    ↺ 기본 법정 내용으로 복원
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{
                      fontSize: 12.5,
                      background: "#1e293b",
                      borderColor: "#1e293b",
                    }}
                    onClick={() => {
                      setActiveTab("write");
                      setSelectedEduType(null);
                    }}
                  >
                    ← 교육 구분 선택으로 돌아가기
                  </button>
                </div>
              </div>

              {/* 6개 교육 구분 선택 탭 */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: 8,
                  marginBottom: 16,
                }}
              >
                {EDU_CARDS_ORDER.map((key) => {
                  const active = manageEduType === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setManageEduType(key);
                        setEditingBulletIdx(null);
                        setNewBulletText("");
                      }}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: active
                          ? "2px solid #0f766e"
                          : "1px solid #cbd5e1",
                        background: active ? "#f0fdfa" : "#f8fafc",
                        color: active ? "#0f766e" : "#334155",
                        fontWeight: 800,
                        fontSize: 13.5,
                        cursor: "pointer",
                      }}
                    >
                      {EDU_TYPE_META[key].title}
                    </button>
                  );
                })}
              </div>

              {/* 특별교육일 때: 대상 작업 선택 및 새 작업 추가·삭제 */}
              {manageEduType === "특별" && (
                <div
                  style={{
                    background: "#fffbeb",
                    border: "1px solid #fcd34d",
                    borderRadius: 10,
                    padding: 14,
                    marginBottom: 16,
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
                    <b style={{ fontSize: 14 }}>
                      특별교육 대상 작업 선택 ({specialWorks.length}종)
                    </b>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn"
                        style={{
                          padding: "5px 10px",
                          fontSize: 12,
                          background: "#d97706",
                          borderColor: "#d97706",
                        }}
                        onClick={() => setShowAddSpecialForm((v) => !v)}
                      >
                        {showAddSpecialForm ? "닫기" : "+ 새 특별교육 작업 추가"}
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{
                          padding: "5px 10px",
                          fontSize: 12,
                          color: "#dc2626",
                        }}
                        onClick={() => handleDeleteSpecialWork(manageSpecialCode)}
                      >
                        선택 작업 삭제
                      </button>
                    </div>
                  </div>

                  <select
                    className="input"
                    style={{ background: "#fff", fontWeight: 700 }}
                    value={manageSpecialCode}
                    onChange={(e) => {
                      setManageSpecialCode(e.target.value);
                      setEditingBulletIdx(null);
                    }}
                  >
                    {specialWorks.map((s) => (
                      <option key={s.code} value={s.code}>
                        [{s.code}] {s.workDesc} {s.fileName ? `(📎 ${s.fileName})` : ""}
                      </option>
                    ))}
                  </select>

                  {showAddSpecialForm && (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 12,
                        borderTop: "1px dashed #f59e0b",
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 8,
                      }}
                    >
                      <input
                        className="input"
                        style={{ background: "#fff" }}
                        placeholder="호수 입력 (예: 제10호)"
                        value={newSpecCode}
                        onChange={(e) => setNewSpecCode(e.target.value)}
                      />
                      <input
                        className="input"
                        style={{ background: "#fff" }}
                        placeholder="빠른선택 태그 (예: 제10호 · 프레스 작업)"
                        value={newSpecShortTag}
                        onChange={(e) => setNewSpecShortTag(e.target.value)}
                      />
                      <input
                        className="input"
                        style={{ background: "#fff", gridColumn: "1 / -1" }}
                        placeholder="대상 작업명 (예: 동력프레스 5대 이상 보유 사업장의 해당 기계 작업)"
                        value={newSpecWorkDesc}
                        onChange={(e) => setNewSpecWorkDesc(e.target.value)}
                      />
                      <input
                        className="input"
                        style={{ background: "#fff" }}
                        placeholder="적용 공종 (선택 · 예: 성형·절단 작업)"
                        value={newSpecTrades}
                        onChange={(e) => setNewSpecTrades(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn"
                        onClick={handleAddSpecialWork}
                      >
                        특별교육 작업 등록
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 월별교육일 때: 1월~12월 선택 및 테마 제목 편집 */}
              {manageEduType === "월별" && (
                <div
                  style={{
                    background: "#f0fdf4",
                    border: "1px solid #86efac",
                    borderRadius: 10,
                    padding: 14,
                    marginBottom: 16,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      marginBottom: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <b style={{ fontSize: 14 }}>편집할 월 선택:</b>
                    <select
                      className="input"
                      style={{
                        width: 145,
                        background: "#fff",
                        padding: "5px 8px",
                        fontWeight: 700,
                      }}
                      value={manageMonth}
                      onChange={(e) => {
                        setManageMonth(Number(e.target.value));
                        setEditingBulletIdx(null);
                      }}
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                        const mObj = monthlyTopics.find((t) => t.month === m);
                        return (
                          <option key={m} value={m}>
                            {m}월 교육 {mObj?.fileName ? "(📎)" : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="field" style={{ margin: 0 }}>
                    <label>{manageMonth}월 중점 테마 제목 (포커스 해제 시 자동 저장)</label>
                    <input
                      className="input"
                      style={{ background: "#fff", fontWeight: 700 }}
                      value={
                        monthlyTopics.find((m) => m.month === manageMonth)?.theme || ""
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setMonthlyTopics((prev) =>
                          prev.map((m) =>
                            m.month === manageMonth ? { ...m, theme: val } : m
                          )
                        );
                      }}
                      onBlur={(e) => handleSaveMonthlyThemeTitle(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* ==================== [교육자료(교안) 파일 업로드 · 교체 · 삭제 카드 (6종 전체 지원)] ==================== */}
              <div
                style={{
                  background: "#f8fafc",
                  border: "1.5px solid #cbd5e1",
                  borderRadius: 10,
                  padding: 14,
                  marginBottom: 16,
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
                  <div>
                    <b style={{ fontSize: 14, color: "#0f172a" }}>
                      📎{" "}
                      {manageEduType === "특별"
                        ? `[${manageSpecialCode}] 특별교육 교안 파일`
                        : manageEduType === "월별"
                        ? `[${manageMonth}월] 안전교육 교안 파일`
                        : manageEduType === "MSDS"
                        ? "MSDS 공통 교육자료 파일 (선택 · 개별 제품 PDF는 아래에서 등록)"
                        : `${EDU_TYPE_META[manageEduType].title} 교안 파일`}
                    </b>
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                      PDF 파일을 업로드하면 일지 작성 화면에서 바로 다운로드하거나 일지와 함께 A4로 한 번에 인쇄할 수 있습니다.
                    </div>
                  </div>
                </div>

                {managedMaterial.url ? (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                      padding: "9px 12px",
                      borderRadius: 8,
                      background: "#eff6ff",
                      border: "1px solid #93c5fd",
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#1e3a8a" }}>
                      📄 {managedMaterial.name || "등록된 교육자료"}
                    </div>

                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        onClick={() =>
                          triggerOriginalFileDownload(
                            managedMaterial.url,
                            managedMaterial.name
                          )
                        }
                      >
                        📥 다운로드 확인
                      </button>

                      <label
                        className="btn secondary"
                        style={{
                          padding: "4px 10px",
                          fontSize: 12,
                          cursor: "pointer",
                          margin: 0,
                        }}
                      >
                        {uploadingTemplateFile ? "업로드 중..." : "🔄 파일 교체"}
                        <input
                          type="file"
                          accept=".pdf,.ppt,.pptx,.doc,.docx,.hwp,image/*"
                          style={{ display: "none" }}
                          disabled={uploadingTemplateFile}
                          onChange={handleUploadManagedMaterialFile}
                        />
                      </label>

                      <button
                        type="button"
                        className="btn secondary"
                        style={{
                          padding: "4px 10px",
                          fontSize: 12,
                          color: "#dc2626",
                        }}
                        onClick={handleRemoveManagedMaterialFile}
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <label
                      className="btn"
                      style={{
                        background: "#1d4ed8",
                        borderColor: "#1d4ed8",
                        fontSize: 12.5,
                        padding: "7px 14px",
                        cursor: "pointer",
                        margin: 0,
                      }}
                    >
                      {uploadingTemplateFile
                        ? "업로드 중..."
                        : "📤 교육자료 파일 업로드 (PDF 권장)"}
                      <input
                        type="file"
                        accept=".pdf,.ppt,.pptx,.doc,.docx,.hwp,image/*"
                        style={{ display: "none" }}
                        disabled={uploadingTemplateFile}
                        onChange={handleUploadManagedMaterialFile}
                      />
                    </label>
                    <span className="muted" style={{ fontSize: 12 }}>
                      현재 등록된 교안 파일이 없습니다. (최대 50MB)
                    </span>
                  </div>
                )}
              </div>

              {/* ==================== [MSDS 전용: 제품종류 + 제품명 + 1:1 MSDS PDF 등록/관리] ==================== */}
              {manageEduType === "MSDS" && (
                <div
                  style={{
                    background: "#eff6ff",
                    border: "1.5px solid #93c5fd",
                    borderRadius: 10,
                    padding: 14,
                    marginBottom: 16,
                  }}
                >
                  <div style={{ marginBottom: 8 }}>
                    <b style={{ fontSize: 14.5, color: "#1e3a8a" }}>
                      🧪 제품종류 · 제품명별 1:1 MSDS PDF 등록 관리 ({msdsItems.length}종)
                    </b>
                    <div style={{ fontSize: 12.5, color: "#475569", marginTop: 2 }}>
                      제품종류(예: 용접봉, 윤활유, 스프레이)와 제품명(예: CR-13)을 등록하면서 해당 제품의 MSDS PDF 파일을 함께 첨부하세요.
                    </div>
                  </div>

                  {msdsCategories.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 5,
                        marginBottom: 8,
                      }}
                    >
                      <span style={{ fontSize: 12, fontWeight: 700, color: "#1e40af" }}>
                        기존 종류 선택:
                      </span>
                      {msdsCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNewMsdsCategory(cat)}
                          style={{
                            padding: "3px 9px",
                            borderRadius: 999,
                            border:
                              newMsdsCategory === cat
                                ? "1.5px solid #1d4ed8"
                                : "1px solid #93c5fd",
                            background:
                              newMsdsCategory === cat ? "#dbeafe" : "#ffffff",
                            color: "#1e3a8a",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* 제품종류 + 제품명 + MSDS PDF 첨부 입력 폼 */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr 1.2fr auto",
                      gap: 8,
                      marginBottom: 12,
                      alignItems: "center",
                    }}
                  >
                    <input
                      className="input"
                      style={{ background: "#fff" }}
                      placeholder="제품종류 (예: 용접봉)"
                      value={newMsdsCategory}
                      onChange={(e) => setNewMsdsCategory(e.target.value)}
                    />
                    <input
                      className="input"
                      style={{ background: "#fff" }}
                      placeholder="제품명 (예: CR-13)"
                      value={newMsdsProductName}
                      onChange={(e) => setNewMsdsProductName(e.target.value)}
                    />
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                        background: "#fff",
                        border: "1px dashed #60a5fa",
                        borderRadius: 8,
                        padding: "7px 10px",
                        fontSize: 12,
                        color: newMsdsFile ? "#15803d" : "#475569",
                        fontWeight: newMsdsFile ? 700 : 500,
                        cursor: "pointer",
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        textOverflow: "ellipsis",
                      }}
                    >
                      <span>
                        {newMsdsFile
                          ? `📄 ${newMsdsFile.name}`
                          : "📎 MSDS PDF 첨부"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        style={{ display: "none" }}
                        onChange={(e) => setNewMsdsFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn"
                      style={{
                        background: "#1d4ed8",
                        borderColor: "#1d4ed8",
                        padding: "0 16px",
                        height: 38,
                        whiteSpace: "nowrap",
                      }}
                      disabled={savingMsdsItem}
                      onClick={handleAddMsdsItem}
                    >
                      {savingMsdsItem ? "등록 중..." : "+ 등록"}
                    </button>
                  </div>

                  {/* 등록된 제품종류별 목록 및 각 제품별 PDF 교체/다운로드 */}
                  {msdsCategories.length === 0 ? (
                    <div
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        background: "#fff",
                        border: "1px dashed #93c5fd",
                        color: "#64748b",
                        fontSize: 12.5,
                        textAlign: "center",
                      }}
                    >
                      아직 등록된 MSDS 제품이 없습니다. 위에서 제품종류·제품명·PDF를 등록해 주세요.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {msdsCategories.map((cat) => {
                        const groupItems = msdsItems.filter(
                          (m) => m.category === cat
                        );
                        return (
                          <div
                            key={cat}
                            style={{
                              background: "#ffffff",
                              border: "1px solid #bfdbfe",
                              borderRadius: 8,
                              padding: "10px 12px",
                            }}
                          >
                            <div
                              style={{
                                fontSize: 13.5,
                                fontWeight: 800,
                                color: "#1e3a8a",
                                marginBottom: 8,
                              }}
                            >
                              📂 {cat} ({groupItems.length}종)
                            </div>
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 6,
                              }}
                            >
                              {groupItems.map((item) => (
                                <div
                                  key={item.id}
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                    gap: 8,
                                    padding: "6px 10px",
                                    borderRadius: 7,
                                    background: "#f8fafc",
                                    border: "1px solid #cbd5e1",
                                    fontSize: 12.5,
                                  }}
                                >
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 8,
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    <b>{item.product_name}</b>
                                    {item.file_url ? (
                                      <span
                                        style={{
                                          fontSize: 11.5,
                                          padding: "2px 7px",
                                          borderRadius: 5,
                                          background: "#dcfce7",
                                          color: "#15803d",
                                          fontWeight: 700,
                                        }}
                                      >
                                        📄 {item.file_name || "MSDS.pdf"}
                                      </span>
                                    ) : (
                                      <span
                                        style={{
                                          fontSize: 11.5,
                                          color: "#94a3b8",
                                        }}
                                      >
                                        (PDF 미첨부)
                                      </span>
                                    )}
                                  </div>

                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 5,
                                    }}
                                  >
                                    {item.file_url && (
                                      <button
                                        type="button"
                                        className="btn secondary"
                                        style={{
                                          padding: "3px 8px",
                                          fontSize: 11.5,
                                        }}
                                        onClick={() =>
                                          triggerOriginalFileDownload(
                                            item.file_url,
                                            item.file_name ||
                                              `${item.product_name}_MSDS.pdf`
                                          )
                                        }
                                      >
                                        📥 PDF
                                      </button>
                                    )}

                                    <label
                                      className="btn secondary"
                                      style={{
                                        padding: "3px 8px",
                                        fontSize: 11.5,
                                        cursor: "pointer",
                                        margin: 0,
                                      }}
                                    >
                                      {uploadingMsdsRowId === item.id
                                        ? "업로드중..."
                                        : item.file_url
                                        ? "PDF 교체"
                                        : "+ PDF 첨부"}
                                      <input
                                        type="file"
                                        accept=".pdf,image/*"
                                        style={{ display: "none" }}
                                        disabled={uploadingMsdsRowId === item.id}
                                        onChange={(e) =>
                                          handleReplaceMsdsPdf(item, e)
                                        }
                                      />
                                    </label>

                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMsdsItem(item)}
                                      style={{
                                        background: "#fee2e2",
                                        border: "1px solid #fca5a5",
                                        color: "#dc2626",
                                        borderRadius: 5,
                                        padding: "3px 8px",
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        cursor: "pointer",
                                      }}
                                    >
                                      삭제
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 새 교육 내용 항목 추가 입력바 */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: 8,
                  marginBottom: 14,
                }}
              >
                <input
                  className="input"
                  placeholder={`[${EDU_TYPE_META[manageEduType].title}] 일지 본문에 추가할 교육 내용 항목을 입력하세요`}
                  value={newBulletText}
                  onChange={(e) => setNewBulletText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddBullet();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  style={{
                    background: "#0f766e",
                    borderColor: "#0f766e",
                    padding: "0 18px",
                  }}
                  disabled={savingTemplate}
                  onClick={handleAddBullet}
                >
                  + 항목 추가
                </button>
              </div>

              {/* 등록된 교육 내용 리스트 */}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {getManagedBullets().length === 0 ? (
                  <div className="empty">
                    등록된 교육 내용 항목이 없습니다. 위 입력창에서 항목을 추가해 주세요.
                  </div>
                ) : (
                  getManagedBullets().map((bullet, idx) => {
                    const isEditing = editingBulletIdx === idx;
                    return (
                      <div
                        key={`${idx}-${bullet.slice(0, 12)}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          padding: "10px 12px",
                          borderRadius: 10,
                          border: "1px solid #cbd5e1",
                          background: "#f8fafc",
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          {isEditing ? (
                            <input
                              className="input"
                              style={{ background: "#fff" }}
                              value={editingBulletVal}
                              onChange={(e) => setEditingBulletVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveEditedBullet(idx);
                                }
                              }}
                              autoFocus
                            />
                          ) : (
                            <div style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                              <b style={{ color: "#0f766e", marginRight: 6 }}>
                                {idx + 1}.
                              </b>
                              {bullet}
                            </div>
                          )}
                        </div>

                        <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: "5px 10px", fontSize: 12 }}
                                onClick={() => handleSaveEditedBullet(idx)}
                              >
                                저장
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "5px 10px", fontSize: 12 }}
                                onClick={() => {
                                  setEditingBulletIdx(null);
                                  setEditingBulletVal("");
                                }}
                              >
                                취소
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "4px 7px", fontSize: 12 }}
                                disabled={idx === 0}
                                onClick={() => handleMoveBullet(idx, -1)}
                                title="위로 이동"
                              >
                                ▲
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "4px 7px", fontSize: 12 }}
                                disabled={idx === getManagedBullets().length - 1}
                                onClick={() => handleMoveBullet(idx, 1)}
                                title="아래로 이동"
                              >
                                ▼
                              </button>
                              <button
                                type="button"
                                className="btn secondary"
                                style={{ padding: "4px 9px", fontSize: 12 }}
                                onClick={() => {
                                  setEditingBulletIdx(idx);
                                  setEditingBulletVal(bullet);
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
                                  background: "#fee2e2",
                                  borderColor: "#fca5a5",
                                }}
                                onClick={() => handleDeleteBullet(idx)}
                              >
                                삭제
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
})
                )}
              </div>
            </div>

            {/* 관리자 대시보드 내 협력업체 · 교육종류별 실시 현황 요약 */}
            <div className="card section">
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
                <div>
<h2 style={{ margin: 0 }}>📊 업체 · 교육종류별 실시 현황 요약</h2>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    저장된 교육일지를 기준으로 업체별 6종 교육 실시 여부와 누적 건수를 확인할 수 있습니다.
                  </div>
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={loadTemplatesAndLogs}
                  disabled={loadingLogs}
                >
                  🔄 새로고침
                </button>
              </div>

              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
<th>업체명</th>
                      {EDU_CARDS_ORDER.map((t) => (
                        <th key={t} style={{ textAlign: "center" }}>
                          {t === "월별" ? "정기" : t} 교육
                        </th>
                      ))}
                      <th
                        style={{
                          textAlign: "center",
                          background: "#eff6ff",
                          color: "#1e3a8a",
                        }}
                      >
                        총 실시 건수
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {statusPartnerList.map((partner) => {
                      const pLogs = savedEduLogs.filter(
                        (lg) => lg.partner_name === partner
                      );
                      return (
                        <tr key={partner}>
                          <td>
                            <b>{partner}</b>
                          </td>
{EDU_CARDS_ORDER.map((t) => {
                            const matched = pLogs.filter((lg) =>
                              t === "월별"
                                ? lg.edu_type === "월별" || lg.edu_type === "정기"
                                : lg.edu_type === t
                            );
                            const latestDate = matched[0]?.edu_date || "";
                            return (
                              <td key={t} style={{ textAlign: "center" }}>
                                {matched.length > 0 ? (
                                  <div>
                                    <span
                                      className="pill"
                                      style={{
                                        background: "#dcfce7",
                                        color: "#15803d",
                                        fontWeight: 800,
                                      }}
                                    >
                                      실시 ({matched.length}건)
                                    </span>
                                    <div
                                      style={{
                                        fontSize: 11,
                                        color: "#64748b",
                                        marginTop: 2,
                                      }}
                                    >
                                      최근 {latestDate}
                                    </div>
                                  </div>
                                ) : (
                                  <span
                                    style={{
                                      fontSize: 12,
                                      color: "#94a3b8",
                                      fontWeight: 600,
                                    }}
                                  >
                                    미실시
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td
                            style={{
                              textAlign: "center",
                              fontWeight: 800,
                              background: "#f8fbff",
                              color: "#1e3a8a",
                            }}
                          >
                            {pLogs.length}건
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 관리자 대시보드 내 저장된 교육일지 목록 (수정 · 삭제 · 인쇄 · QR 모두 지원) */}
            <div className="card section">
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
                  <h2 style={{ margin: 0 }}>
                    🗂️ 저장된 교육일지 통합 관리 (수정 · 삭제 · A4 인쇄)
                  </h2>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    관리자 권한으로 저장된 교육일지의 수정, 삭제, 서명 QR 공유 및 일지·교육자료 A4 인쇄를 실행할 수 있습니다.
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <select
                    className="input"
                    style={{ height: 34, padding: "4px 8px", fontSize: 12.5, width: 130 }}
                    value={statusFilterPartner}
                    onChange={(e) => setStatusFilterPartner(e.target.value)}
                  >
<option value="">전체 업체</option>
                    {statusPartnerList.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>

                  <select
                    className="input"
                    style={{ height: 34, padding: "4px 8px", fontSize: 12.5, width: 140 }}
                    value={statusFilterType}
                    onChange={(e) => setStatusFilterType(e.target.value)}
                  >
                    <option value="">전체 교육구분</option>
                    {EDU_CARDS_ORDER.map((t) => (
                      <option key={t} value={t}>
                        {EDU_TYPE_META[t].title}
                      </option>
                    ))}
                  </select>

                  <input
                    type="date"
                    className="input"
                    style={{ height: 34, padding: "4px 8px", fontSize: 12.5, width: 135 }}
                    value={statusStartDate}
                    onChange={(e) => setStatusStartDate(e.target.value)}
                  />
                  <span className="muted">~</span>
                  <input
                    type="date"
                    className="input"
                    style={{ height: 34, padding: "4px 8px", fontSize: 12.5, width: 135 }}
                    value={statusEndDate}
                    onChange={(e) => setStatusEndDate(e.target.value)}
                  />

                  {(statusFilterPartner ||
                    statusFilterType ||
                    statusStartDate ||
                    statusEndDate) && (
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={() => {
                        setStatusFilterPartner("");
                        setStatusFilterType("");
                        setStatusStartDate("");
                        setStatusEndDate("");
                      }}
                    >
                      초기화
                    </button>
                  )}
                </div>
              </div>

              {loadingLogs ? (
                <div className="empty">교육 실시 현황을 불러오는 중...</div>
              ) : filteredStatusLogs.length === 0 ? (
                <div className="empty">
                  저장된 교육일지가 없습니다.
                </div>
              ) : (
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        <th>교육 일자</th>
<th>업체명</th>
                        <th>교육 구분</th>
                        <th>교육 주제</th>
                        <th>교육 강사</th>
                        <th>참석/서명</th>
                        <th>사진</th>
                        <th>관리 / 출력</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStatusLogs.map((lg) => {
                        const attList = Array.isArray(lg.attendees) ? lg.attendees : [];
                        const signedCnt = attList.filter((a) => !!a.signDataUrl).length;
                        const photoCnt =
                          (lg.photo1_url ? 1 : 0) + (lg.photo2_url ? 1 : 0);

                        return (
                          <tr key={lg.id}>
                            <td style={{ whiteSpace: "nowrap" }}>{lg.edu_date}</td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <b>{lg.partner_name}</b>
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <span
                                className="pill"
                                style={{
                                  background: "#eff6ff",
                                  color: "#1d4ed8",
                                  fontWeight: 700,
                                }}
                              >
                                {EDU_TYPE_META[lg.edu_type]?.title || lg.edu_type}
                              </span>
                            </td>
                            <td>
                              <b>{lg.doc_subject}</b>
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              {lg.instructor_name
                                ? `${lg.instructor_name}${
                                    lg.instructor_role ? ` (${lg.instructor_role})` : ""
                                  }`
                                : "-"}
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              총 {attList.length}명 (서명 {signedCnt}명)
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>{photoCnt}매</td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn secondary"
                                  style={{
                                    padding: "5px 9px",
                                    fontSize: 12,
                                    background: "#f0fdf4",
                                    color: "#15803d",
                                    borderColor: "#86efac",
                                    fontWeight: 700,
                                  }}
                                  onClick={() => {
                                    setCopiedSignLink(false);
                                    setQrShareLog(lg);
                                  }}
                                >
                                  📱 서명 QR / 링크
                                </button>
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
                                  onClick={() => startEditSavedLog(lg, "manage")}
                                >
                                  ✏️ 수정
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{
                                    padding: "5px 10px",
                                    fontSize: 12,
                                    background: "#0284c7",
                                    borderColor: "#0284c7",
                                  }}
                                  onClick={() => {
                                    setViewingFromTab("manage");
                                    setModalPrintLog(true);
                                    setModalPrintMaterial(false);
                                    setViewingSavedLog(lg);
                                  }}
                                >
                                  📄 일지 보기 / A4 인쇄
                                </button>
                                <button
                                  type="button"
                                  className="btn secondary"
                                  style={{
                                    padding: "5px 8px",
                                    fontSize: 12,
                                    color: "#dc2626",
                                  }}
                                  onClick={() => handleDeleteSavedEduLog(lg)}
                                >
                                  삭제
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </main>
        )}
      </div>

      {/* ==================== 저장된 교육일지 A4 보기 & [☑ 교육일지 / ☑ 교육자료] 인쇄 모달 ==================== */}
      {viewingSavedLog && (
        <div
          className="saved-log-modal-backdrop"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.72)",
            zIndex: 1000,
            overflowY: "auto",
            padding: 16,
          }}
        >
          <div
            className="saved-log-modal-box"
            style={{
              maxWidth: 920,
              margin: "12px auto",
              background: "#f8fafc",
              borderRadius: 14,
              padding: 16,
            }}
          >
            <div
              className="no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
                flexWrap: "wrap",
              }}
            >
              <div>
                <b style={{ fontSize: 16 }}>
                  📄 저장된 교육일지 출력 ({viewingSavedLog.partner_name} ·{" "}
                  {viewingSavedLog.edu_date})
                </b>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  인쇄 대화상자에서 대상을 &lsquo;PDF로 저장&rsquo;으로 선택하면 PDF 파일로 저장됩니다.
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                {modalMaterialFiles.map((f, idx) => (
                  <button
                    key={`${f.url}-${idx}`}
                    type="button"
                    className="btn secondary"
                    style={{
                      background: "#eff6ff",
                      color: "#1d4ed8",
                      borderColor: "#93c5fd",
                      fontWeight: 700,
                      fontSize: 12,
                    }}
                    onClick={() => triggerOriginalFileDownload(f.url, f.name)}
                  >
                    📥 {f.name}
                  </button>
                ))}

                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    background: "#ffffff",
                    border: "1.5px solid #0284c7",
                    borderRadius: 9,
                    padding: "4px 6px 4px 10px",
                  }}
                >
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={modalPrintLog}
                      onChange={(e) => setModalPrintLog(e.target.checked)}
                    />
                    교육일지
                  </label>

                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 12.5,
                      fontWeight: 700,
                      color:
                        modalMaterialFiles.length > 0 ? "#1d4ed8" : "#94a3b8",
                      cursor:
                        modalMaterialFiles.length > 0 ? "pointer" : "not-allowed",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={modalPrintMaterial}
                      disabled={modalMaterialFiles.length === 0}
                      onChange={(e) => setModalPrintMaterial(e.target.checked)}
                    />
                    교육자료
                    {modalPrintMaterial &&
                      (renderingModalPdf ? (
                        <span style={{ fontSize: 11, color: "#d97706" }}>
                          (변환중...)
                        </span>
                      ) : modalMaterialPages.length > 0 ? (
                        <span style={{ fontSize: 11, color: "#15803d" }}>
                          ({modalMaterialPages.length}p)
                        </span>
                      ) : null)}
                  </label>

                  <button
                    type="button"
                    className="btn"
                    style={{
                      background: "#0284c7",
                      borderColor: "#0284c7",
                      fontWeight: 700,
                      fontSize: 12.5,
                      padding: "6px 11px",
                    }}
                    onClick={() =>
                      executePrintWithChecks(
                        modalPrintLog,
                        modalPrintMaterial,
                        modalMaterialFiles.length > 0,
                        renderingModalPdf
                      )
                    }
                  >
                    🖨️ A4 인쇄 / PDF 저장
                  </button>
                </div>

                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setViewingSavedLog(null)}
                >
                  닫기
                </button>
              </div>
            </div>

            {modalMaterialWarn && (
              <div
                className="no-print"
                style={{
                  background: "#fffbeb",
                  border: "1px solid #fcd34d",
                  color: "#92400e",
                  borderRadius: 8,
                  padding: "7px 11px",
                  fontSize: 12,
                  marginBottom: 10,
                }}
              >
                ⚠️ {modalMaterialWarn}
              </div>
            )}

            <div className={modalPrintLog ? "" : "no-print"}>
              <EduA4Document
                legalBasis={
                  viewingSavedLog.legal_basis ||
                  EDU_TYPE_META[viewingSavedLog.edu_type]?.legalBasis ||
                  ""
                }
                hideApprovalBox={Boolean(viewingSavedLog.hide_approval)}
                partnerName={viewingSavedLog.partner_name}
                eduDate={viewingSavedLog.edu_date}
                eduDuration={viewingSavedLog.edu_duration || ""}
                eduTitle={
                  EDU_TYPE_META[viewingSavedLog.edu_type]?.title ||
                  viewingSavedLog.edu_type
                }
                eduPlace={viewingSavedLog.edu_place || ""}
                instructorDisplay={
                  viewingSavedLog.instructor_name
                    ? `${viewingSavedLog.instructor_name}${
                        viewingSavedLog.instructor_role
                          ? ` (${viewingSavedLog.instructor_role})`
                          : ""
                      }`
                    : viewingSavedLog.instructor_role || ""
                }
eduMethods={
                  Array.isArray(viewingSavedLog.edu_methods) &&
                  viewingSavedLog.edu_methods.length > 0
                    ? viewingSavedLog.edu_methods
                    : ["강의식"]
                }
                materialNames={viewingSavedLog.material_names || ""}
                attendees={
                  Array.isArray(viewingSavedLog.attendees)
                    ? viewingSavedLog.attendees
                    : []
                }
specialHeader={
                  viewingSavedLog.edu_type === "특별" && viewingSavedLog.sub_code
                    ? (() => {
                        const matched = specialWorks.find(
                          (s) => s.code === viewingSavedLog.sub_code
                        );
                        return {
                          code: viewingSavedLog.sub_code,
                          workDesc:
                            matched?.workDesc || viewingSavedLog.doc_subject,
                          appliedTrades: matched?.appliedTrades || "",
                        };
                      })()
                    : null
                }
                docSubject={viewingSavedLog.doc_subject}
                eduSections={
                  Array.isArray(viewingSavedLog.edu_sections)
                    ? viewingSavedLog.edu_sections
                    : []
                }
                photo1Url={viewingSavedLog.photo1_url || ""}
                photo2Url={viewingSavedLog.photo2_url || ""}
              />
            </div>

{modalPrintMaterial && modalMaterialPages.length > 0 && (
              <div className="print-material-container" style={{ display: "none" }}>
                {modalMaterialPages.map((pageImg, pIdx) => (
                  <div
                    key={pIdx}
                    className={`print-material-page ${
                      !modalPrintLog && pIdx === 0 ? "first-no-break" : ""
                    }`}
                  >
                    <img src={pageImg} alt={`교육자료 페이지 ${pIdx + 1}`} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 근로자 개별 모바일·PC 자필 서명 QR / 링크 공유 모달 ==================== */}
      {qrShareLog && (
        <div
          className="no-print"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.72)",
            zIndex: 1150,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            className="card"
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#ffffff",
              margin: 0,
              padding: 20,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: 10,
                marginBottom: 14,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 17 }}>
                  📱 근로자 개별 전자서명 QR · 주소 공유
                </h3>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                  {qrShareLog.partner_name} · {qrShareLog.edu_date}
                </div>
              </div>
<button
                type="button"
                className="btn secondary"
                onClick={() => {
                  setQrShareLog(null);
                  resetEducationForm();
                }}
              >
                닫기
              </button>
            </div>

            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: 14,
                textAlign: "center",
                marginBottom: 12,
              }}
            >
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(
                  getWorkerSignUrl(qrShareLog.id)
                )}`}
                alt="교육 서명 QR 코드"
                style={{
                  width: 200,
                  height: 200,
                  margin: "0 auto",
                  display: "block",
                  borderRadius: 8,
                  border: "1px solid #e2e8f0",
                  background: "#ffffff",
                }}
              />
              <div style={{ fontSize: 12.5, color: "#334155", marginTop: 8 }}>
                스마트폰 카메라로 QR 코드를 스캔하거나 아래 주소를 카카오톡·문자로 보내면
                근로자 개인이 직접 서명할 수 있습니다.
              </div>
            </div>

            <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
              <input
                className="input"
                readOnly
                value={getWorkerSignUrl(qrShareLog.id)}
                style={{ fontSize: 12, background: "#f8fafc" }}
                onClick={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                className="btn"
                style={{
                  whiteSpace: "nowrap",
                  background: copiedSignLink ? "#15803d" : "#1d4ed8",
                  borderColor: copiedSignLink ? "#15803d" : "#1d4ed8",
                }}
                onClick={() =>
                  handleCopyWorkerSignUrl(getWorkerSignUrl(qrShareLog.id))
                }
              >
                {copiedSignLink ? "✔ 복사됨" : "📋 주소 복사"}
              </button>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "9px 12px",
                borderRadius: 8,
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                fontSize: 13,
              }}
            >
              <span>
                현재 서명 현황:{" "}
                <b>
                  {
                    (Array.isArray(qrShareLog.attendees)
                      ? qrShareLog.attendees
                      : []
                    ).filter((a) => !!a.signDataUrl).length
                  }
                </b>{" "}
                /{" "}
                <b>
                  {Array.isArray(qrShareLog.attendees)
                    ? qrShareLog.attendees.length
                    : 0}
                </b>
                명 완료
              </span>
              <button
                type="button"
                className="btn secondary"
                style={{ padding: "4px 10px", fontSize: 12 }}
                onClick={async () => {
                  const { data } = await supabase
                    .from("safety_edu_logs")
                    .select("*")
                    .eq("id", qrShareLog.id)
                    .maybeSingle();
                  if (data) setQrShareLog(data as SafetyEduLogRow);
                  await loadTemplatesAndLogs();
                }}
              >
🔄 새로고침
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MSDS 자료 다운로드 전용 모달 ==================== */}
      {showMsdsDownloadModal && (
        <div
          className="no-print"
          onClick={() => setShowMsdsDownloadModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.72)",
            zIndex: 1150,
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
              maxWidth: 660,
              maxHeight: "88vh",
              overflowY: "auto",
              background: "#ffffff",
              margin: 0,
              padding: 20,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: 10,
                marginBottom: 12,
                gap: 8,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 17.5, color: "#0f172a" }}>
                  📥 MSDS (물질안전보건자료) PDF 다운로드
                </h3>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                  제품종류 또는 제품명을 선택해 등록된 MSDS PDF 파일을 바로 내려받을 수 있습니다.
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowMsdsDownloadModal(false)}
              >
                닫기
              </button>
            </div>

            {/* MSDS 공통 교육자료가 등록되어 있는 경우 상단 노출 */}
            {baseMaterialMap["MSDS"]?.url && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "#f0fdf4",
                  border: "1px solid #86efac",
                  marginBottom: 12,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: "#14532d" }}>
                  📘 MSDS 공통 교육자료: {baseMaterialMap["MSDS"].name || "MSDS_공통교육자료.pdf"}
                </div>
<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <a
                    href={baseMaterialMap["MSDS"].url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn secondary"
                    style={{
                      padding: "6px 11px",
                      fontSize: 12.5,
                      background: "#ffffff",
                      color: "#15803d",
                      borderColor: "#86efac",
                      fontWeight: 700,
                      textDecoration: "none",
                      whiteSpace: "nowrap",
                    }}
                  >
                    👁️ 미리보기 / 인쇄
                  </a>
                  <button
                    type="button"
                    className="btn"
                    style={{
                      padding: "6px 12px",
                      fontSize: 12.5,
                      background: "#15803d",
                      borderColor: "#15803d",
                    }}
                    onClick={() =>
                      triggerOriginalFileDownload(
                        baseMaterialMap["MSDS"].url,
                        baseMaterialMap["MSDS"].name || "MSDS_공통교육자료.pdf"
                      )
                    }
                  >
                    📥 공통자료 다운로드
                  </button>
                </div>
              </div>
            )}

            {/* 검색창 */}
            <input
              className="input"
              style={{ marginBottom: 10, fontSize: 13.5 }}
              placeholder="🔍 제품종류 또는 제품명 검색 (예: 용접봉, CR-13, 구리스, 스프레이)"
              value={msdsModalSearch}
              onChange={(e) => setMsdsModalSearch(e.target.value)}
            />

            {/* 제품종류 필터 탭 */}
            {msdsCategories.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  marginBottom: 12,
                }}
              >
                {["전체", ...msdsCategories].map((cat) => {
                  const active = msdsModalCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMsdsModalCategory(cat)}
                      style={{
                        padding: "5px 11px",
                        borderRadius: 999,
                        border: active
                          ? "1.5px solid #1d4ed8"
                          : "1px solid #cbd5e1",
                        background: active ? "#1d4ed8" : "#f8fafc",
                        color: active ? "#ffffff" : "#334155",
                        fontWeight: 700,
                        fontSize: 12.5,
                        cursor: "pointer",
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 제품별 MSDS 목록 */}
            {(() => {
              const q = msdsModalSearch.trim().toLowerCase();
              const filteredList = msdsItems.filter((item) => {
                if (
                  msdsModalCategory !== "전체" &&
                  item.category !== msdsModalCategory
                ) {
                  return false;
                }
                if (!q) return true;
                return (
                  item.category.toLowerCase().includes(q) ||
                  item.product_name.toLowerCase().includes(q) ||
                  (item.file_name || "").toLowerCase().includes(q)
                );
              });

              if (filteredList.length === 0) {
                return (
                  <div
                    style={{
                      padding: 24,
                      textAlign: "center",
                      borderRadius: 10,
                      border: "1px dashed #cbd5e1",
                      color: "#64748b",
                      fontSize: 13,
                    }}
                  >
                    조건에 맞는 MSDS 자료가 없습니다. [관리자 대시보드 → MSDS 교육]에서 제품과 PDF를 등록해 주세요.
                  </div>
                );
              }

              return (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {filteredList.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: "1px solid #cbd5e1",
                        background: "#f8fafc",
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            flexWrap: "wrap",
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11.5,
                              fontWeight: 700,
                              padding: "2px 8px",
                              borderRadius: 999,
                              background: "#dbeafe",
                              color: "#1e40af",
                            }}
                          >
                            {item.category}
                          </span>
                          <b style={{ fontSize: 14, color: "#0f172a" }}>
                            {item.product_name}
                          </b>
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: item.file_url ? "#475569" : "#94a3b8",
                            marginTop: 3,
                            wordBreak: "break-all",
                          }}
                        >
                          {item.file_url
                            ? `📄 ${item.file_name || `${item.product_name}_MSDS.pdf`}`
                            : "PDF 파일 미등록"}
                        </div>
                      </div>

{item.file_url ? (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <a
                            href={item.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="btn secondary"
                            style={{
                              padding: "7px 11px",
                              fontSize: 12.5,
                              background: "#ffffff",
                              color: "#1e40af",
                              borderColor: "#93c5fd",
                              fontWeight: 700,
                              textDecoration: "none",
                              whiteSpace: "nowrap",
                            }}
                          >
                            👁️ 미리보기 / 인쇄
                          </a>
                          <button
                            type="button"
                            className="btn"
                            style={{
                              padding: "7px 13px",
                              fontSize: 12.5,
                              background: "#1d4ed8",
                              borderColor: "#1d4ed8",
                              whiteSpace: "nowrap",
                            }}
                            onClick={() =>
                              triggerOriginalFileDownload(
                                item.file_url,
                                item.file_name || `${item.product_name}_MSDS.pdf`
                              )
                            }
                          >
                            📥 PDF 다운로드
                          </button>
                        </div>
                      ) : (
                        <span
                          style={{
                            fontSize: 12,
                            color: "#94a3b8",
                            fontWeight: 600,
                            padding: "6px 10px",
                          }}
                        >
                          미첨부
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}