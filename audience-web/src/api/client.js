// 서버 주소: audience-web/.env.local 의 VITE_API_BASE_URL (예: https://api.safeq.kr)
// 비어 있으면 목업 모드 (개발 콘솔의 window.__mock 으로 공지를 띄워 볼 수 있음)
const ORIGIN = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export const USE_MOCK = !ORIGIN;
export const API_BASE = `${ORIGIN}/api`;

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function request(path, { signal } = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { signal });
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    throw new ApiError(0, 'network', '서버에 연결할 수 없습니다.');
  }
  if (!res.ok) {
    const detail = await res
      .json()
      .then((body) => body?.detail ?? null)
      .catch(() => null);
    throw new ApiError(res.status, detail?.code ?? 'unknown', detail?.message ?? '요청에 실패했습니다.');
  }
  return res.json();
}
