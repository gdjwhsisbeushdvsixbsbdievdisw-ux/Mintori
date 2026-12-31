// Safe localStorage wrapper with in-memory fallback for restricted environments or quota errors

let memoryFallback: Record<string, string> = {};

export function safeReadStorage<T>(key: string, fallbackValue: T): { data: T; error: string | null } {
  try {
    const raw =
      typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(key)
        : memoryFallback[key] ?? null;

    if (!raw) {
      return { data: fallbackValue, error: null };
    }

    const parsed = JSON.parse(raw) as T;
    if (parsed === null || typeof parsed !== 'object') {
      return { data: fallbackValue, error: null };
    }
    return { data: parsed, error: null };
  } catch {
    return {
      data: fallbackValue,
      error: 'Không thể đọc dữ liệu đã lưu; hệ thống đang dùng dữ liệu mặc định.',
    };
  }
}

export function safeWriteStorage<T>(key: string, value: T): { ok: boolean; error: string | null } {
  const serialized = JSON.stringify(value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, serialized);
    } else {
      memoryFallback[key] = serialized;
    }
    return { ok: true, error: null };
  } catch {
    memoryFallback[key] = serialized;
    return {
      ok: false,
      error: 'Bộ nhớ trình duyệt bị giới hạn; thay đổi tạm thời chỉ lưu trong phiên hiện tại.',
    };
  }
}
