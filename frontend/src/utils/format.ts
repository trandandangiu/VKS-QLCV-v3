// src/utils/format.ts

/**
 * Format ngày tháng hiển thị theo chuẩn Việt Nam: DD/MM/YYYY
 * Xử lý được:
 *  - Chuỗi ISO 8601 có timezone: "2026-09-09T18:00:00.000Z"
 *  - Chuỗi ISO 8601 không timezone: "2026-09-09T18:00:00"
 *  - Chuỗi ngày thuần: "2026-09-09"
 *  - Chuỗi đã đúng VN: "09/09/2026"
 *  - Date object
 *  - Dữ liệu cũ đã bị hỏng: "18T00:00:00.000Z/09/2026"
 */
export const formatDate = (dateString: string | Date | null | undefined): string => {
  if (!dateString) return '';

  // Nếu đã là Date object
  if (dateString instanceof Date) {
    if (isNaN(dateString.getTime())) return '';
    return formatToVN(dateString);
  }

  const str = String(dateString).trim();
  if (!str) return '';

  // Cứu dữ liệu đã bị hỏng từ logic cũ: "18T00:00:00.000Z/09/2026"
  const brokenMatch = str.match(/^(\d{1,2})T[\d:.]+Z\/(\d{2})\/(\d{4})$/);
  if (brokenMatch) {
    const [, d, m, y] = brokenMatch;
    return `${d.padStart(2, '0')}/${m}/${y}`;
  }

  // Chuỗi ISO 8601: "2026-09-09T18:00:00.000Z" hoặc "2026-09-09T18:00:00+07:00"
  const isoMatch = str.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/
  );
  if (isoMatch) {
    const [, y, m, d, hh, mm, , tz] = isoMatch;

    // Có giờ + timezone → convert sang giờ VN (UTC+7)
    if (hh !== undefined && tz !== undefined) {
      const iso = `${y}-${m}-${d}T${hh}:${mm}:00${tz === 'Z' ? 'Z' : tz}`;
      const dt = new Date(iso);
      if (!isNaN(dt.getTime())) return formatToVN(dt);
    }

    // Có giờ nhưng không timezone → coi như giờ local, giữ nguyên ngày
    // Chỉ có ngày YYYY-MM-DD → giữ nguyên ngày
    return `${d}/${m}/${y}`;
  }

  // Dạng DD/MM/YYYY đã đúng → chuẩn hóa padStart
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) {
    const [d, m, y] = str.split('/');
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }

  // Fallback: thử parse tự động
  const fallback = new Date(str);
  if (!isNaN(fallback.getTime())) return formatToVN(fallback);

  return str;
};

/** Helper: format Date object theo giờ Việt Nam (UTC+7) */
function formatToVN(date: Date): string {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const d = String(vn.getUTCDate()).padStart(2, '0');
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const y = vn.getUTCFullYear();
  return `${d}/${m}/${y}`;
}

/**
 * Normalize any date value (ISO timestamp, YYYY-MM-DD, DD/MM/YYYY, Date)
 * into strictly "YYYY-MM-DD" for HTML date inputs and form state.
 */
export function toISODateOnly(input?: string | Date | null): string {
  if (!input) return '';

  if (input instanceof Date) {
    if (isNaN(input.getTime())) return '';
    const vn = new Date(input.getTime() + 7 * 60 * 60 * 1000);
    const y = vn.getUTCFullYear();
    const m = String(vn.getUTCMonth() + 1).padStart(2, '0');
    const d = String(vn.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const str = String(input).trim();
  if (!str) return '';

  // Pure YYYY-MM-DD or ISO timestamp YYYY-MM-DDT...
  const isoPrefix = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/);
  if (isoPrefix) {
    const [, y, m, d, hh, mm, , tz] = isoPrefix;
    // Pure date or midnight UTC (@db.Date) -> keep calendar date directly
    if (hh === undefined || (hh === '00' && mm === '00' && (!tz || tz === 'Z'))) {
      return `${y}-${m}-${d}`;
    }
    if (tz !== undefined) {
      const dt = new Date(str);
      if (!isNaN(dt.getTime())) {
        const vn = new Date(dt.getTime() + 7 * 60 * 60 * 1000);
        return `${vn.getUTCFullYear()}-${String(vn.getUTCMonth() + 1).padStart(2, '0')}-${String(vn.getUTCDate()).padStart(2, '0')}`;
      }
    }
    return `${y}-${m}-${d}`;
  }

  // DD/MM/YYYY
  const dmy = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const fallback = new Date(str);
  if (!isNaN(fallback.getTime())) {
    return toISODateOnly(fallback);
  }
  return '';
}

/**
 * Format timestamp into Vietnam timezone (UTC+7) parts & strings.
 */
export function formatDateTimeVN(input?: string | Date | null): {
  date: string;
  time: string;
  shortTime: string;
  full: string;
  shortFull: string;
} {
  if (!input) {
    return { date: '—', time: '—', shortTime: '—', full: '—', shortFull: '—' };
  }
  const d = input instanceof Date ? input : new Date(input);
  if (isNaN(d.getTime())) {
    const fallback = String(input);
    return { date: fallback, time: '', shortTime: '', full: fallback, shortFull: fallback };
  }
  const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const day = String(vn.getUTCDate()).padStart(2, '0');
  const month = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const year = vn.getUTCFullYear();
  const hour = String(vn.getUTCHours()).padStart(2, '0');
  const min = String(vn.getUTCMinutes()).padStart(2, '0');
  const sec = String(vn.getUTCSeconds()).padStart(2, '0');

  const date = `${day}/${month}/${year}`;
  const time = `${hour}:${min}:${sec}`;
  const shortTime = `${hour}:${min}`;
  return {
    date,
    time,
    shortTime,
    full: `${time} ${date}`,
    shortFull: `${shortTime} ${date}`,
  };
}

/**
 * Hiển thị thời gian tương đối: "Vừa xong", "5 phút trước", "2 giờ trước"...
 */
export function formatRelativeTime(isoString?: string | null): string {
  if (!isoString) return '';
  const now = Date.now();
  const t = new Date(isoString).getTime();
  if (isNaN(t)) return '';

  const diff = Math.floor((now - t) / 1000); // giây

  if (diff < 30) return 'Vừa xong';
  if (diff < 60) return `${diff} giây trước`;
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  if (diff < 604800) return `${Math.floor(diff / 86400)} ngày trước`;
  return formatDate(isoString);
}