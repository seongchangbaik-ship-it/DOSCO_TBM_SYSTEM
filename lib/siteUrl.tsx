export const CANONICAL_SITE_URL = "https://dosco-tbm-system.pages.dev";

/**
 * 링크 복사 · QR코드 생성 시 항상 최신 배포본이 열리는 대표 주소를 반환합니다.
 * 내 컴퓨터(localhost)에서 테스트할 때만 로컬 주소를 그대로 사용합니다.
 */
export function getSiteOrigin(): string {
  if (typeof window !== "undefined") {
    const { hostname, origin } = window.location;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return origin;
    }
  }
  return CANONICAL_SITE_URL;
}