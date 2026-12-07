import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const safeUrl =
  url && url.startsWith("https://")
    ? url
    : "https://placeholder.supabase.co";

const safeAnon = anon || "placeholder-anon-key";

// 기존 localStorage에 남아 있던 자동 로그인 토큰 정리
if (typeof window !== "undefined") {
  try {
    Object.keys(window.localStorage).forEach((key) => {
      if (key.startsWith("sb-") && key.endsWith("-auth-token")) {
        window.localStorage.removeItem(key);
      }
    });
  } catch {
    // ignore storage access errors
  }
}

export const supabase = createClient(safeUrl, safeAnon, {
  auth: {
    storage: typeof window !== "undefined" ? window.sessionStorage : undefined,
    persistSession: true,
    autoRefreshToken: true,
  },
});

export const configured = Boolean(
  url && anon && !url.includes("YOUR_PROJECT")
);