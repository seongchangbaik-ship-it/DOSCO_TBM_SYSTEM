"use client";

import React, { useRef } from "react";
import type { EvalPlantKey } from "@/lib/partnerEvalConfig";

export interface EvalMachineryItem {
  id?: string;
  plant: "1공장" | "2공장";
  item_name: string;
  model_no: string;
  capacity: string;
  cert_no: string;
  valid_until: string;
  location: string;
  note: string;
  sort_order: number;
}

export const INITIAL_MACHINERY_SEED: EvalMachineryItem[] = [
  // 1공장
  { plant: "1공장", item_name: "천장주행크레인", model_no: "TA-74(E-21)", capacity: "7.5", cert_no: "25CK61C50218", valid_until: "2027/04/18", location: "중앙동 주차장측 기준3", note: "", sort_order: 1 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-C301 (E-20)", capacity: "7.5", cert_no: "25CK61C50217", valid_until: "2027/04/18", location: "중앙동 주차장측 기준2", note: "", sort_order: 2 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-C302(E-19)", capacity: "", cert_no: "25CK61C50216", valid_until: "2027/04/18", location: "중앙동 주차장측 기준1", note: "", sort_order: 3 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "HJC30(A-4)", capacity: "30", cert_no: "25CK61C50215", valid_until: "2027/04/18", location: "SL2 입측", note: "", sort_order: 4 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-C234(B-9)", capacity: "10", cert_no: "25CK61C50214", valid_until: "2027/04/18", location: "SCP 입측", note: "", sort_order: 5 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-C233(B-6)", capacity: "10", cert_no: "25CK61C50213", valid_until: "2027/04/18", location: "SCP 중앙", note: "", sort_order: 6 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-C234(B-5)", capacity: "10", cert_no: "25CK61C50212", valid_until: "2027/04/18", location: "SCP 출측", note: "", sort_order: 7 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-C234(A-2)", capacity: "10", cert_no: "25CK61C50211", valid_until: "2027/04/18", location: "압연기", note: "", sort_order: 8 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "HJC30(A-3)", capacity: "30", cert_no: "25CK61C50210", valid_until: "2027/04/18", location: "", note: "", sort_order: 9 },
  { plant: "1공장", item_name: "컨베이어", model_no: "N1", capacity: "16", cert_no: "25CK61L50151", valid_until: "2027/03/29", location: "압연기 SL2 사이", note: "", sort_order: 10 },
  { plant: "1공장", item_name: "컨베이어", model_no: "N2", capacity: "15", cert_no: "25CK61L50150", valid_until: "2027/03/29", location: "P5", note: "", sort_order: 11 },
  { plant: "1공장", item_name: "컨베이어", model_no: "N4", capacity: "15", cert_no: "25CK61L50149", valid_until: "2027/03/29", location: "P5", note: "", sort_order: 12 },
  { plant: "1공장", item_name: "컨베이어", model_no: "N3", capacity: "5", cert_no: "25CK61L50148", valid_until: "2027/03/29", location: "P5", note: "", sort_order: 13 },
  { plant: "1공장", item_name: "컨베이어", model_no: "N5", capacity: "10", cert_no: "25CK61L50147", valid_until: "2027/03/29", location: "P5", note: "", sort_order: 14 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SSH-14023", capacity: "10", cert_no: "25CK61C50209", valid_until: "2027/04/09", location: "C형강 입측", note: "", sort_order: 15 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SSH-14022", capacity: "30", cert_no: "25CK61 C50208", valid_until: "2027/04/09", location: "SL3", note: "", sort_order: 16 },
  { plant: "1공장", item_name: "압력용기", model_no: "DR-0500A", capacity: "0.5", cert_no: "26CK61E50006", valid_until: "2027/12/11", location: "P5 입측", note: "", sort_order: 17 },
  { plant: "1공장", item_name: "압력용기", model_no: "DR-0500A", capacity: "0.5", cert_no: "26CK61E50005", valid_until: "2027/12/11", location: "P5 후단", note: "", sort_order: 18 },
  { plant: "1공장", item_name: "압력용기", model_no: "DR-1000", capacity: "", cert_no: "26CK61E50004", valid_until: "2027/12/11", location: "P5컨베이어옆", note: "", sort_order: 19 },
  { plant: "1공장", item_name: "압력용기", model_no: "GMT-0300", capacity: "3", cert_no: "26CK61E50003", valid_until: "2027/12/11", location: "COMP (소방콤프레샤쪽)", note: "", sort_order: 20 },
  { plant: "1공장", item_name: "갠트리크레인", model_no: "MS2.8-101108", capacity: "2.8", cert_no: "26CK61C50029", valid_until: "2027/12/11", location: "P1 엔트리 기준 3", note: "", sort_order: 21 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-C234", capacity: "10", cert_no: "26CK61C50027", valid_until: "2027/12/11", location: "CGL 보일러실 위", note: "", sort_order: 22 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "B-6", capacity: "10", cert_no: "26CK61C50026", valid_until: "2027/12/11", location: "CGL 출측", note: "", sort_order: 23 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "HK12-D10-8", capacity: "10", cert_no: "26CK61C50028", valid_until: "2027/12/11", location: "C형강 공무측", note: "", sort_order: 24 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "M7.5-090523", capacity: "7.5", cert_no: "26CK61C50024", valid_until: "2027/12/11", location: "P1 엔트리", note: "", sort_order: 25 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-240", capacity: "10", cert_no: "26CK61C50023", valid_until: "2027/12/11", location: "P4 형강측 1", note: "", sort_order: 26 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-236", capacity: "5", cert_no: "26CK61C50022", valid_until: "2027/12/11", location: "P5 엔트리기준 2", note: "", sort_order: 27 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-236", capacity: "5", cert_no: "26CK61C50021", valid_until: "2027/12/11", location: "P5 엔트리기준 3", note: "", sort_order: 28 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-236", capacity: "5", cert_no: "26CK61C50018", valid_until: "2027/12/11", location: "P4 형강측 5", note: "", sort_order: 29 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-243", capacity: "15", cert_no: "26CK61C50019", valid_until: "2027/12/11", location: "P5 엔트리기준 1", note: "", sort_order: 30 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-236", capacity: "", cert_no: "26CK61 C50020", valid_until: "2027/12/11", location: "P4 형강측 4", note: "", sort_order: 31 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-236", capacity: "", cert_no: "26CK61C50017", valid_until: "2027/12/11", location: "P4 형강측 3", note: "", sort_order: 32 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "SW-236", capacity: "", cert_no: "26CK61C50016", valid_until: "2027/12/11", location: "P4 형강측 2", note: "", sort_order: 33 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "HJC25/5(A1)", capacity: "25", cert_no: "26CK61C50015", valid_until: "2027/12/11", location: "압연기 출측", note: "", sort_order: 34 },
  { plant: "1공장", item_name: "압력용기", model_no: "P1-0027", capacity: "0.27", cert_no: "25CK61E50845", valid_until: "2027/03/29", location: "공무기계", note: "", sort_order: 35 },
  { plant: "1공장", item_name: "압력용기", model_no: "P6-0001", capacity: "0.4", cert_no: "25CK61E50844", valid_until: "2027/03/29", location: "P5에 있음", note: "", sort_order: 36 },
  { plant: "1공장", item_name: "압력용기", model_no: "BI-20", capacity: "2", cert_no: "25CK61E50842", valid_until: "2027/03/30", location: "공무화장실앞", note: "", sort_order: 37 },
  { plant: "1공장", item_name: "압력용기", model_no: "MR-10", capacity: "", cert_no: "25CK61E50841", valid_until: "2027/03/30", location: "압연기", note: "", sort_order: 38 },
  { plant: "1공장", item_name: "압력용기", model_no: "SRT-20", capacity: "2", cert_no: "25CK61E50840", valid_until: "2027/03/30", location: "SCP COPM", note: "", sort_order: 39 },
  { plant: "1공장", item_name: "압력용기", model_no: "-001", capacity: "0.03", cert_no: "25CK61E50839", valid_until: "2027/03/30", location: "공무화장실앞", note: "", sort_order: 40 },
  { plant: "1공장", item_name: "압력용기", model_no: "-002", capacity: "0.03", cert_no: "25CK61E50838", valid_until: "2027/03/30", location: "공무화장실앞", note: "", sort_order: 41 },
  { plant: "1공장", item_name: "천장주행크레인", model_no: "KS-0910-1(2)", capacity: "5", cert_no: "25CK61C50219", valid_until: "2027/03/29", location: "P1 엔트리 기준 2", note: "", sort_order: 42 },
  { plant: "1공장", item_name: "컨베이어", model_no: "N-1", capacity: "76", cert_no: "25CK61L50146", valid_until: "2027/04/02", location: "SCP1", note: "", sort_order: 43 },
  { plant: "1공장", item_name: "컨베이어", model_no: "N-2", capacity: "46", cert_no: "25CK61L50145", valid_until: "2027/04/02", location: "SCP1", note: "", sort_order: 44 },
  { plant: "1공장", item_name: "압력용기", model_no: "DR-T2000", capacity: "2", cert_no: "25CK61E51009", valid_until: "2027/09/25", location: "P5 포장대 앞", note: "", sort_order: 45 },
  { plant: "1공장", item_name: "압력용기", model_no: "YJAT-0500D", capacity: "0.5", cert_no: "25CK61E50836", valid_until: "2027-03-30", location: "P5 포장대 앞", note: "", sort_order: 46 },

  // 2공장
  { plant: "2공장", item_name: "갠트리크레인", model_no: "KG15-G05-41", capacity: "5", cert_no: "26CK61C56178", valid_until: "2028/08/16", location: "C형강 입측", note: "", sort_order: 1 },
  { plant: "2공장", item_name: "압력용기", model_no: "DR-AT500-03", capacity: "0.5", cert_no: "26CK61E50275", valid_until: "2028/06/26", location: "F-001", note: "", sort_order: 2 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "25CK61C50680", valid_until: "2027/09/27", location: "C-1호기", note: "", sort_order: 3 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "25CK61C50681", valid_until: "2027/09/27", location: "D-1호기", note: "", sort_order: 4 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0150", capacity: "1.5", cert_no: "25CK61E51040", valid_until: "2027/11/02", location: "C형강DDS", note: "", sort_order: 5 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0150D", capacity: "1.5", cert_no: "25CK61E51039", valid_until: "2027/11/02", location: "SCP-2뒤", note: "", sort_order: 6 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0100A", capacity: "1", cert_no: "25CK61E51038", valid_until: "2027/11/02", location: "P7입측", note: "", sort_order: 7 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0100A", capacity: "1", cert_no: "25CK61E51037", valid_until: "2027/11/02", location: "C1출측", note: "", sort_order: 8 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0100A", capacity: "1", cert_no: "25CK61E51036", valid_until: "2027/11/02", location: "P8입측", note: "", sort_order: 9 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0150", capacity: "1.5", cert_no: "25CK61E51035", valid_until: "2027/11/02", location: "P7출측", note: "", sort_order: 10 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0150", capacity: "1.5", cert_no: "25CK61E51034", valid_until: "2027/11/02", location: "P7제품BLOWING", note: "", sort_order: 11 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0150", capacity: "1.5", cert_no: "25CK61E51033", valid_until: "2027/11/02", location: "P8출측", note: "", sort_order: 12 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0400", capacity: "4", cert_no: "25CK61E51032", valid_until: "2027/11/02", location: "COMP-1", note: "", sort_order: 13 },
  { plant: "2공장", item_name: "압력용기", model_no: "UF-80S", capacity: "0.03", cert_no: "25CK61E51010", valid_until: "2027/09/27", location: "AIRFILTER-6", note: "", sort_order: 14 },
  { plant: "2공장", item_name: "압력용기", model_no: "UF-80S", capacity: "0.03", cert_no: "25CK61E51011", valid_until: "2027/09/27", location: "AIRFILTER-5", note: "", sort_order: 15 },
  { plant: "2공장", item_name: "압력용기", model_no: "UF-80S", capacity: "0.03", cert_no: "25CK61E51012", valid_until: "2027/09/27", location: "AIRFILTER-4", note: "", sort_order: 16 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50382", valid_until: "2028/04/29", location: "C동2호기", note: "", sort_order: 17 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50519", valid_until: "2028/06/26", location: "G동 4호기", note: "", sort_order: 18 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50381", valid_until: "2028/04/29", location: "D동2호기", note: "", sort_order: 19 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50380", valid_until: "2028/04/29", location: "D동3호기", note: "", sort_order: 20 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0100A", capacity: "1", cert_no: "26CK61E50153", valid_until: "2028/04/29", location: "P1 제품BLOWING", note: "", sort_order: 21 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398-1", capacity: "10", cert_no: "26CK61C50379", valid_until: "2028/04/29", location: "D동4호기", note: "", sort_order: 22 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50378", valid_until: "2028/04/29", location: "D동5호기", note: "", sort_order: 23 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50377", valid_until: "2028/04/29", location: "D동6호기", note: "", sort_order: 24 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398-1", capacity: "10", cert_no: "26CK61C50376", valid_until: "2028/04/29", location: "E동1호기", note: "", sort_order: 25 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50375", valid_until: "2028/04/29", location: "E동2호기", note: "", sort_order: 26 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50374", valid_until: "2028/04/29", location: "E동3호기", note: "", sort_order: 27 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50373", valid_until: "2028/04/29", location: "E동4호기", note: "", sort_order: 28 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "KG15-D10-47-01", capacity: "10", cert_no: "26CK61C50518", valid_until: "2028/06/26", location: "G동 3호기", note: "", sort_order: 29 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50368", valid_until: "2028/04/29", location: "G동 2호기", note: "", sort_order: 30 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50369", valid_until: "2028/04/29", location: "G동 1호기", note: "", sort_order: 31 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50370", valid_until: "2028/04/29", location: "F동4호기", note: "", sort_order: 32 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50371", valid_until: "2028/04/29", location: "F동3호기", note: "", sort_order: 33 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398-1", capacity: "10", cert_no: "26CK61C50372", valid_until: "2028/04/29", location: "F동2호기", note: "", sort_order: 34 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398-1", capacity: "10", cert_no: "26CK61C50367", valid_until: "2028/04/29", location: "B동1호기", note: "", sort_order: 35 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "30", cert_no: "26CK61C50171", valid_until: "2028/03/17", location: "B동2호기", note: "", sort_order: 36 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "30", cert_no: "26CK61C50014", valid_until: "2027/12/11", location: "B동4호기", note: "", sort_order: 37 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0150", capacity: "1.5", cert_no: "26CK61E50152", valid_until: "2028/03/17", location: "P1중앙", note: "", sort_order: 38 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-0100A", capacity: "1", cert_no: "26CK61E50151", valid_until: "2028/03/17", location: "P1입측", note: "", sort_order: 39 },
  { plant: "2공장", item_name: "갠트리크레인", model_no: "KG15-G3+3-57", capacity: "6", cert_no: "26CK61C56179", valid_until: "2028/08/16", location: "스크랩장", note: "", sort_order: 40 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "KG15-D10-48", capacity: "10", cert_no: "26CK61C56176", valid_until: "2028/08/16", location: "E동 5호기", note: "", sort_order: 41 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "BD-398", capacity: "10", cert_no: "26CK61C50172", valid_until: "2028/03/17", location: "F동1호기", note: "", sort_order: 42 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "KG15-D10-47", capacity: "10", cert_no: "26CK61C56177", valid_until: "2028/08/16", location: "C동 4호기", note: "", sort_order: 43 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-1(P1-2)", capacity: "22", cert_no: "26CK61L50110", valid_until: "2028/10/24", location: "P-1", note: "", sort_order: 44 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-2(P1-1)", capacity: "20", cert_no: "26CK61L50109", valid_until: "2028/10/24", location: "P-1", note: "", sort_order: 45 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-3(P7-1)", capacity: "45", cert_no: "26CK61L50108", valid_until: "2028/10/24", location: "P-7", note: "", sort_order: 46 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-4(P7-2)", capacity: "12", cert_no: "26CK61L50107", valid_until: "2028/10/24", location: "P-7", note: "", sort_order: 47 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-5(P8-1)", capacity: "33", cert_no: "26CK61L50106", valid_until: "2028/10/24", location: "P-8", note: "", sort_order: 48 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-6(P9-1)", capacity: "40", cert_no: "26CK61L50105", valid_until: "2028/10/24", location: "P-9", note: "", sort_order: 49 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-7(SCP2-1)", capacity: "40", cert_no: "26CK61L50104", valid_until: "2028/10/24", location: "SCP2", note: "", sort_order: 50 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-8(C1-1)", capacity: "45", cert_no: "26CK61L50103", valid_until: "2028/10/24", location: "C1", note: "", sort_order: 51 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-4000L", capacity: "4", cert_no: "25CK61E51013", valid_until: "2027/09/27", location: "COMP-2", note: "", sort_order: 52 },
  { plant: "2공장", item_name: "압력용기", model_no: "UF-80S", capacity: "0.03", cert_no: "25CK61E51029", valid_until: "2027/11/02", location: "AIRFILTER-1", note: "", sort_order: 53 },
  { plant: "2공장", item_name: "압력용기", model_no: "UF-80S", capacity: "0.03", cert_no: "25CK61E51030", valid_until: "2027/11/02", location: "AIRFILTER-2", note: "", sort_order: 54 },
  { plant: "2공장", item_name: "압력용기", model_no: "UF-80S", capacity: "0.03", cert_no: "25CK61E51031", valid_until: "2027/11/02", location: "AIRFILTER-3", note: "", sort_order: 55 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "SSH-16112", capacity: "20", cert_no: "26CK61C50170", valid_until: "2028/03/17", location: "B동 3호기", note: "", sort_order: 56 },
  { plant: "2공장", item_name: "천장주행크레인", model_no: "SSH-16103", capacity: "30", cert_no: "26CK61C50169", valid_until: "2028/03/17", location: "A동 1호기", note: "", sort_order: 57 },
  { plant: "2공장", item_name: "압력용기", model_no: "DR-1000", capacity: "1", cert_no: "25CK61E50834", valid_until: "2027/03/30", location: "P1중앙2", note: "", sort_order: 58 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-1000L", capacity: "1", cert_no: "25CK61E50837", valid_until: "2027/03/30", location: "P9 입측", note: "", sort_order: 59 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-1000L", capacity: "1", cert_no: "25CK61E50835", valid_until: "2027/03/30", location: "P9 중앙", note: "", sort_order: 60 },
  { plant: "2공장", item_name: "압력용기", model_no: "HAT-100", capacity: "1", cert_no: "25CK61E50843", valid_until: "2027/03/30", location: "P10 컨베이어", note: "", sort_order: 61 },
  { plant: "2공장", item_name: "압력용기", model_no: "MR-10", capacity: "1", cert_no: "25CK61E50841", valid_until: "2027/03/30", location: "P10 출측", note: "", sort_order: 62 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-09", capacity: "127", cert_no: "26CK61L55401", valid_until: "2028-04-27", location: "P10", note: "", sort_order: 63 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-10", capacity: "23", cert_no: "26CK61L55402", valid_until: "2028-04-27", location: "P10", note: "", sort_order: 64 },
  { plant: "2공장", item_name: "컨베이어", model_no: "N-11", capacity: "4", cert_no: "26CK61L55403", valid_until: "2028-04-27", location: "P10", note: "", sort_order: 65 },
  { plant: "2공장", item_name: "압력용기", model_no: "YJAT-500L-AM", capacity: "0.5", cert_no: "26CK61E50272", valid_until: "2028/06/26", location: "P10출측", note: "", sort_order: 66 },
  { plant: "2공장", item_name: "압력용기", model_no: "P6-0001", capacity: "0.4", cert_no: "25CK61E50844", valid_until: "2027-03-29", location: "P10출측(미사용)", note: "", sort_order: 67 },
  { plant: "2공장", item_name: "압력용기", model_no: "DH-AT2.0-01", capacity: "2", cert_no: "신규설치", valid_until: "", location: "P1컴프레셔실", note: "", sort_order: 68 },
];

function getMachineryPlantRank(plant?: string): number {
  if (plant === "1공장") return 1;
  if (plant === "2공장") return 2;
  return 99;
}

function getMachineryItemRank(itemName?: string): number {
  const name = (itemName || "").replace(/\s+/g, "").trim();
  if (name.includes("천장주행크레인")) return 1;
  if (name.includes("갠트리크레인")) return 2;
  if (name.includes("크레인")) return 3;
  if (name.includes("압력용기")) return 4;
  if (name.includes("컨베이어")) return 5;
  return 99;
}

export function sortMachineryItems(
  items: EvalMachineryItem[]
): EvalMachineryItem[] {
  return [...items].sort((a, b) => {
    const plantDiff =
      getMachineryPlantRank(a.plant) - getMachineryPlantRank(b.plant);
    if (plantDiff !== 0) return plantDiff;

    const itemDiff =
      getMachineryItemRank(a.item_name) - getMachineryItemRank(b.item_name);
    if (itemDiff !== 0) return itemDiff;

    const orderDiff = (a.sort_order ?? 9999) - (b.sort_order ?? 9999);
    if (orderDiff !== 0) return orderDiff;

    return (a.model_no || "").localeCompare(b.model_no || "", "ko");
  });
}

export function summarizeMachineryCounts(items: EvalMachineryItem[]): {
  total: number;
  entries: { name: string; count: number }[];
  summaryText: string;
} {
  const countMap = new Map<string, number>();
  for (const item of items) {
    const key = (item.item_name || "").trim() || "기타";
    countMap.set(key, (countMap.get(key) || 0) + 1);
  }
  const entries = Array.from(countMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => {
      const rankDiff =
        getMachineryItemRank(a.name) - getMachineryItemRank(b.name);
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name, "ko");
    });
  const total = items.length;
  const detail = entries.map((e) => `${e.name} ${e.count}`).join(" · ");
  const summaryText =
    entries.length > 0 ? `총 ${total}대 (${detail})` : "총 0대";
  return { total, entries, summaryText };
}

function getMachineryRightLabel(
  partner: string,
  plant: EvalPlantKey
): string {
  const trimmed = (partner || "").trim();
  const isAdminLabel =
    !trimmed || trimmed.includes("전체") || trimmed.includes("공장");
  if (isAdminLabel) {
    if (plant === "광양 공장") return "1공장";
    if (plant === "광양 제2공장") return "2공장";
    if (trimmed.includes("2공장") && !trimmed.includes("1")) return "2공장";
    if (trimmed.includes("1공장") && !trimmed.includes("2")) return "1공장";
    return trimmed || "전체 (1·2공장)";
  }
  return trimmed;
}

export function getApplicablePlantsForPartner(
  partner: string,
  plant: EvalPlantKey
): ("1공장" | "2공장")[] {
  if (plant === "광양 공장") return ["1공장"];
  if (plant === "광양 제2공장") return ["2공장"];
  if ((partner || "").trim() === "나로스틸") return ["2공장"];
  return ["1공장", "2공장"];
}

export function MachineryLedgerPrintSheets({
  items,
  partner,
  plant,
  sheetBaseStyle,
  pageBreakClass = "page-break-before",
}: {
  items: EvalMachineryItem[];
  partner: string;
  plant: EvalPlantKey;
  sheetBaseStyle: React.CSSProperties;
  pageBreakClass?: string;
}) {
  const sheetsRef = useRef<HTMLDivElement>(null);
  const sortedItems = sortMachineryItems(items);
  const rightLabel = getMachineryRightLabel(partner, plant);
  const plants = getApplicablePlantsForPartner(partner, plant);
  const pages: {
    plant: "1공장" | "2공장";
    partNo: number;
    totalParts: number;
    rows: EvalMachineryItem[];
    summary: {
      total: number;
      entries: { name: string; count: number }[];
      summaryText: string;
    };
  }[] = [];

  for (const p of plants) {
    const list = sortedItems.filter((it) => it.plant === p);
    const summary = summarizeMachineryCounts(list);
    if (p === "1공장") {
      // 1공장은 1장 시도하되 48건 초과 시만 분할
      const chunkSize = 48;
      const total = Math.max(1, Math.ceil(list.length / chunkSize));
      for (let i = 0; i < total; i++) {
        pages.push({
          plant: p,
          partNo: i + 1,
          totalParts: total,
          rows: list.slice(i * chunkSize, (i + 1) * chunkSize),
          summary,
        });
      }
    } else {
      // 2공장은 기본 2장 분할
      const chunkSize = Math.max(1, Math.ceil(list.length / 2));
      const total = list.length === 0 ? 1 : Math.ceil(list.length / chunkSize);
      for (let i = 0; i < total; i++) {
        pages.push({
          plant: p,
          partNo: i + 1,
          totalParts: total,
          rows: list.slice(i * chunkSize, (i + 1) * chunkSize),
          summary,
        });
      }
    }
  }

  function handlePrintPdf() {
    const container = sheetsRef.current;
    if (!container || typeof window === "undefined") return;

    const prevFrame = document.getElementById("machinery-print-iframe");
    if (prevFrame) prevFrame.remove();

    const safeLabel = rightLabel
      .replace(/[\\/:*?"<>|&]/g, "_")
      .replace(/\s+/g, "_");
    const docTitle = `유해위험_기계기구_보유현황_${safeLabel}`;

    const iframe = document.createElement("iframe");
    iframe.id = "machinery-print-iframe";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "210mm";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow?.document;
    if (!iframeDoc) {
      iframe.remove();
      window.print();
      return;
    }

    iframeDoc.open();
    iframeDoc.write(`<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <title>${docTitle}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
    }
    .print-sheet {
      width: 210mm !important;
      max-width: 210mm !important;
      margin: 0 auto !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      background: #ffffff !important;
    }
    .page-break-before {
      break-before: page !important;
      page-break-before: always !important;
    }
    table {
      border-collapse: collapse;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
  </style>
</head>
<body>${container.innerHTML}</body>
</html>`);
    iframeDoc.close();

    const prevTitle = document.title;
    document.title = docTitle;

    const cleanup = () => {
      document.title = prevTitle;
      window.setTimeout(() => {
        iframe.remove();
      }, 1000);
    };

    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }

    win.addEventListener("afterprint", cleanup, { once: true });
    window.setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        window.print();
        cleanup();
      }
    }, 150);

    window.setTimeout(() => {
      if (document.title === docTitle) {
        document.title = prevTitle;
      }
    }, 60000);
  }

  return (
    <div>
      <div
        className="no-print"
        style={{
          width: "210mm",
          maxWidth: "100%",
          margin: "0 auto 10px auto",
          padding: "8px 12px",
          borderRadius: 8,
          border: "1px solid #cbd5e1",
          background: "#f8fafc",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          boxSizing: "border-box",
        }}
      >
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#334155" }}>
          총 <b style={{ color: "#0f172a" }}>{pages.length}장</b> ({rightLabel}) · 인쇄 창에서 대상을{" "}
          <b style={{ color: "#1d4ed8" }}>[PDF로 저장]</b>으로 선택하세요.
        </div>
        <button
          type="button"
          className="btn"
          onClick={handlePrintPdf}
          style={{
            padding: "6px 14px",
            fontSize: 12.5,
            fontWeight: 800,
            background: "#1e3a8a",
            borderColor: "#1e3a8a",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          🖨️ A4 인쇄 / PDF 저장
        </button>
      </div>

      <div ref={sheetsRef}>
        {pages.map((pg, idx) => {
          const dense = pg.plant === "1공장";
          return (
            <section
              key={`mach_${pg.plant}_${pg.partNo}`}
              className={idx > 0 ? `print-sheet ${pageBreakClass}` : "print-sheet"}
              style={{ ...sheetBaseStyle, padding: dense ? "9mm 9mm" : "11mm 10mm" }}
            >
              <div style={{ borderBottom: "2px solid #0f172a", paddingBottom: dense ? 4 : 5, marginBottom: dense ? 6 : 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 8 }}>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>
                    유해·위험 기계기구 보유 현황 ({pg.plant}
                    {pg.totalParts > 1 ? ` · ${pg.partNo}/${pg.totalParts}장` : ""})
                  </h2>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#334155", whiteSpace: "nowrap" }}>{rightLabel}</span>
                </div>
                {pg.partNo === 1 && (
                  <div
                    style={{
                      marginTop: dense ? 2 : 4,
                      fontSize: dense ? 9 : 10,
                      fontWeight: 700,
                      color: "#334155",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <span style={{ color: "#0f172a" }}>
                      {pg.plant} 전체 합계 {pg.summary.total}대
                    </span>
                    {pg.summary.entries.length > 0 && (
                      <span>
                        ({pg.summary.entries.map((entry) => `${entry.name} ${entry.count}`).join(" · ")})
                      </span>
                    )}
                  </div>
                )}
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: dense ? 8.8 : 9.6, lineHeight: dense ? 1.2 : 1.3 }}>
                <thead>
                  <tr style={{ background: "#f1f5f9" }}>
                    <th style={{ border: "1px solid #0f172a", padding: dense ? "2px 3px" : "4px", width: "5%" }}>No</th>
                    <th style={{ border: "1px solid #0f172a", padding: dense ? "2px 4px" : "4px", width: "16%" }}>대상품</th>
                    <th style={{ border: "1px solid #0f172a", padding: dense ? "2px 4px" : "4px", width: "17%" }}>형식번호</th>
                    <th style={{ border: "1px solid #0f172a", padding: dense ? "2px 3px" : "4px", width: "8%" }}>용량</th>
                    <th style={{ border: "1px solid #0f172a", padding: dense ? "2px 4px" : "4px", width: "17%" }}>최근합격번호</th>
                    <th style={{ border: "1px solid #0f172a", padding: dense ? "2px 4px" : "4px", width: "12%" }}>유효기간</th>
                    <th style={{ border: "1px solid #0f172a", padding: dense ? "2px 4px" : "4px", width: "25%" }}>위치</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((r, rIdx) => (
                    <tr key={`${pg.plant}_${r.cert_no}_${rIdx}`}>
                      <td style={{ border: "1px solid #0f172a", padding: dense ? "1.5px 3px" : "3px 4px", textAlign: "center" }}>{rIdx + 1}</td>
                      <td style={{ border: "1px solid #0f172a", padding: dense ? "1.5px 4px" : "3px 5px" }}>{r.item_name}</td>
                      <td style={{ border: "1px solid #0f172a", padding: dense ? "1.5px 4px" : "3px 5px" }}>{r.model_no}</td>
                      <td style={{ border: "1px solid #0f172a", padding: dense ? "1.5px 3px" : "3px 4px", textAlign: "center" }}>{r.capacity}</td>
                      <td style={{ border: "1px solid #0f172a", padding: dense ? "1.5px 4px" : "3px 5px" }}>{r.cert_no}</td>
                      <td style={{ border: "1px solid #0f172a", padding: dense ? "1.5px 4px" : "3px 5px", textAlign: "center", fontWeight: 700 }}>{r.valid_until}</td>
                      <td style={{ border: "1px solid #0f172a", padding: dense ? "1.5px 4px" : "3px 5px" }}>{r.location}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })}
      </div>
    </div>
  );
}