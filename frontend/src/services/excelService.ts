// src/services/excelService.ts
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { ColumnDefinition, Dispatch, ExcelImportAnalysis, ReconciledDifference, ReconciledExistingItem, ReconciliationStrategy } from '../types/dispatch';
import { isChuyenDe, getChuyenDePhase } from '../utils/chuyenDe';
import { formatDate } from '../utils/format';
import { apiClient } from './apiClient';
import { User } from '../types/auth';

// ============================================
// NORMALIZE
// ============================================
export const normalizeString = (str: string): string => {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

export const normalizeDispatchKey = (str: string): string => {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

// ============================================
// HEADER MAPPING (Hỗ trợ đầy đủ mẫu 11 cột chuẩn VKS)
// ============================================
const HEADER_MAPPING: Record<string, string[]> = {
  ngayGui: ['ngaygui', 'ngaynhan', 'ngaytiepnhan', 'ngayden', 'ngaychuyen'],
  soCongVan: [
    'socongvan',
    'sokyhieuvb',
    'sokyhieuvanban',
    'sokyhieu',
    'scv',
    'socv',
    'sovanban',
    'sohieu',
    'sohieucv',
    'sohieuvb',
    'sohieucongvan',
    'mavanban',
    'macongvan',
    'sohieugiayto'
  ],
  ngayVanBan: ['ngayvanban', 'ngayvb', 'ngaybanhanh', 'ngayky'],
  ngayPhatHanh: ['ngayphathanh'],
  tenCongVan: ['tencongvan', 'trichyeunoidung', 'trichyeu', 'noidung', 'tenvanban', 'tieude', 'noidungvanban', 'noidungcongvan'],
  loaiCongVan: ['loaivanban', 'loaicongvan', 'loaivb', 'loaicv'],
  hanBaoCaoXuLy: ['thoihanhoanthanh', 'hanbaocaoxuly', 'hanxuly', 'hanbaocao', 'thoihanbaocao', 'deadline', 'hanhoanthanh', 'ngayhethan'],
  thoiHanXuLy: ['thoihanxuly', 'tinhtrangthoihan', 'songayconlai'],
  trangThai: ['trangthaitiendo', 'trangthai', 'tiendoxuly', 'tinhtrang'],
  donViBanHanh: ['donvibanhanh', 'noibanhanh', 'coquanbanhanh', 'coquan', 'noigui', 'coquannoigui'],
  assignedPvtName: ['phovientruongphutrach', 'pvtphutrach', 'phovientruong', 'lanhdaophutrach'],
  assignedTpName: ['donvithuchien', 'phongbanthuchien', 'phongthuchien', 'phongbanthuly', 'truongphong'],
  nguoiThucHien: ['nguoithuchien', 'canbothuchien', 'nguoiphutrach', 'chuyenvien', 'canbo', 'nguoixuly', 'nguoinhan', 'canbophutrach'],
  ghiChu: ['ghichu', 'ykienchidao', 'luuy', 'chidao', 'ketquaxuly', 'note', 'chuyen', 'ykien']
};

const LOAI_VB_LABEL_MAP: Record<string, string> = {
  CHUYEN_DE: 'Chuyên đề',
  CONG_VAN: 'Công văn',
  BAO_CAO: 'Báo cáo',
  KE_HOACH: 'Kế hoạch',
  THONG_BAO: 'Thông báo',
  QUYET_DINH: 'Quyết định',
  CHI_THI: 'Chỉ thị',
  HUONG_DAN: 'Hướng dẫn',
  TO_TRINH: 'Tờ trình',
  DE_NGHI: 'Đề nghị',
  KIEN_NGHI: 'Kiến nghị',
  KHANG_NGHI: 'Kháng nghị',
  YEU_CAU: 'Yêu cầu',
  CONG_DIEN: 'Công điện',
  GIAY_MOI: 'Giấy mời',
  BIEN_BAN: 'Biên bản',
  TAI_LIEU: 'Tài liệu',
};

export const getLoaiVanBanLabel = (code?: string): string => {
  if (!code) return '';
  return LOAI_VB_LABEL_MAP[code] || code;
};

export const normalizeLoaiVanBanCode = (raw?: string): string => {
  if (!raw) return 'CONG_VAN';
  const trimmed = String(raw).trim();
  if (!trimmed) return 'CONG_VAN';
  const upper = trimmed.toUpperCase();
  if (LOAI_VB_LABEL_MAP[upper]) return upper;

  const norm = normalizeString(trimmed);
  for (const [code, label] of Object.entries(LOAI_VB_LABEL_MAP)) {
    if (normalizeString(label) === norm) return code;
  }
  if (norm.includes('chuyende')) return 'CHUYEN_DE';
  if (norm.includes('congvan')) return 'CONG_VAN';
  if (norm.includes('baocao')) return 'BAO_CAO';
  if (norm.includes('kehoach')) return 'KE_HOACH';
  if (norm.includes('thongbao')) return 'THONG_BAO';
  if (norm.includes('quyetdinh')) return 'QUYET_DINH';
  if (norm.includes('chithi')) return 'CHI_THI';
  if (norm.includes('huongdan')) return 'HUONG_DAN';
  if (norm.includes('totrinh')) return 'TO_TRINH';
  if (norm.includes('denghi')) return 'DE_NGHI';
  if (norm.includes('kiennghi')) return 'KIEN_NGHI';
  if (norm.includes('khangnghi')) return 'KHANG_NGHI';
  if (norm.includes('yeucau')) return 'YEU_CAU';
  if (norm.includes('congdien')) return 'CONG_DIEN';
  if (norm.includes('giaymoi')) return 'GIAY_MOI';
  if (norm.includes('bienban')) return 'BIEN_BAN';
  if (norm.includes('tailieu')) return 'TAI_LIEU';
  return trimmed;
};

const normalizeStatusFromExcel = (raw?: string): Dispatch['trangThai'] | undefined => {
  if (!raw) return undefined;
  const norm = normalizeString(raw);
  if (!norm) return undefined;
  if (norm.includes('hoanthanh') || norm.includes('daxong') || norm === 'xong') return 'HOAN_THANH';
  if (norm.includes('quahan') || norm.includes('trehan') || norm.includes('hethan')) return 'QUA_HAN';
  if (norm.includes('sapdenhan') || norm.includes('saphethan') || norm === 'denhan') return 'SAP_DEN_HAN';
  if (norm.includes('dangxuly') || norm.includes('danggiaiquyet') || norm.includes('connhieu')) return 'DANG_XU_LY';
  return undefined;
};

export const matchFieldToHeader = (headerText: string, customColumns: ColumnDefinition[] = []): string | null => {
  const normalized = normalizeString(headerText);
  if (!normalized) return null;

  for (const [fieldKey, aliases] of Object.entries(HEADER_MAPPING)) {
    if (aliases.includes(normalized)) return fieldKey;
  }

  for (const [fieldKey, aliases] of Object.entries(HEADER_MAPPING)) {
    if (
      aliases.some(
        alias =>
          normalized === alias ||
          normalized.includes(alias) ||
          (alias.length > 2 && alias.includes(normalized))
      )
    ) {
      return fieldKey;
    }
  }

  for (const col of customColumns) {
    if (normalizeString(col.label) === normalized || normalizeString(col.id) === normalized) {
      return `custom_${col.id}`;
    }
  }

  return null;
};

// ============================================
// PARSE DATE AN TOÀN
// ============================================
export const parseDateSafely = (dateVal: any): Date | null => {
  if (!dateVal) return null;
  if (dateVal instanceof Date) {
    return isNaN(dateVal.getTime()) ? null : dateVal;
  }
  if (typeof dateVal === 'number') {
    const d = new Date(Math.round((dateVal - 25569) * 86400 * 1000));
    return isNaN(d.getTime()) ? null : d;
  }
  const s = String(dateVal).trim();
  if (!s) return null;

  const dmyMatch = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(year, month - 1, day);
    return isNaN(d.getTime()) ? null : d;
  }

  const ymdMatch = s.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    const day = parseInt(ymdMatch[3], 10);
    const d = new Date(year, month - 1, day);
    return isNaN(d.getTime()) ? null : d;
  }

  const fallback = new Date(s);
  return isNaN(fallback.getTime()) ? null : fallback;
};

// ============================================
// ⭐ RESOLVE STATUS — FULLY FIXED
// ============================================
export const resolveDispatchStatus = (d: Partial<Dispatch>): Dispatch['trangThai'] => {
  if (!d) return 'DANG_XU_LY';

  const thoiHanText = String(d.thoiHanXuLy || '').trim().toLowerCase();

  // 1. HOÀN THÀNH
  if (
    d.trangThai === 'HOAN_THANH' ||
    thoiHanText.includes('hoàn thành') ||
    thoiHanText.includes('đã xong') ||
    thoiHanText === 'xong' ||
    d.tienDo === 100
  ) {
    return 'HOAN_THANH';
  }

  // 2. CHỜ Ý KIẾN LÃNH ĐẠO
  if (d.trangThai === 'CHO_Y_KIEN_LANH_DAO' || thoiHanText.includes('chờ ý kiến')) {
    return 'CHO_Y_KIEN_LANH_DAO';
  }

  // 3. QUÁ HẠN (theo text)
  if (
    d.trangThai === 'QUA_HAN' ||
    thoiHanText.includes('quá hạn') ||
    thoiHanText.includes('trễ hạn') ||
    thoiHanText.includes('hết hạn')
  ) {
    return 'QUA_HAN';
  }

  // 4. SẮP ĐẾN HẠN (theo text)
  if (
    d.trangThai === 'SAP_DEN_HAN' ||
    thoiHanText.includes('sắp đến hạn') ||
    thoiHanText.includes('sắp hết hạn') ||
    thoiHanText.includes('còn 1 ngày') ||
    thoiHanText.includes('còn 2 ngày') ||
    thoiHanText.includes('còn 3 ngày') ||
    thoiHanText.includes('hôm nay') ||
    thoiHanText.includes('khẩn')
  ) {
    return 'SAP_DEN_HAN';
  }

  // 5. TÍNH THEO HẠN — QUY TẮC MỚI
  if (d.hanBaoCaoXuLy) {
    const dDate = parseDateSafely(d.hanBaoCaoXuLy);
    if (dDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      dDate.setHours(0, 0, 0, 0);
      const diffMs = dDate.getTime() - today.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays < 0) {
        return 'QUA_HAN';
      } else if (diffDays <= 3) {
        return 'SAP_DEN_HAN';
      } else {
        return 'DANG_XU_LY';
      }
    }
  }

  // ⭐ FALLBACK CUỐI — BẮT BUỘC PHẢI CÓ
  return (d.trangThai as Dispatch['trangThai']) || 'DANG_XU_LY';
};

// ============================================
// ⭐ CALCULATE TIME REMAINING
// ============================================
export const calculateTimeRemaining = (
  deadlineDateStr: string,
  currentStatus?: string,
  existingThoiHanText?: string
): { text: string; status: Dispatch['trangThai'] } => {
  const existingText = String(existingThoiHanText || '').trim();
  const lower = existingText.toLowerCase();

  if (
    currentStatus === 'HOAN_THANH' ||
    lower.includes('hoàn thành') ||
    lower.includes('đã xong') ||
    lower === 'xong'
  ) {
    return { text: existingText || 'Đã hoàn thành', status: 'HOAN_THANH' };
  }

  if (currentStatus === 'CHO_Y_KIEN_LANH_DAO' || lower.includes('chờ ý kiến')) {
    return { text: existingText || 'Chờ ý kiến Lãnh đạo', status: 'CHO_Y_KIEN_LANH_DAO' };
  }

  const dDate = parseDateSafely(deadlineDateStr);
  if (!dDate) {
    if (existingText) {
      if (lower.includes('quá hạn') || lower.includes('trễ') || lower.includes('hết hạn')) {
        return { text: existingText, status: 'QUA_HAN' };
      }
      if (
        lower.includes('sắp') ||
        lower.includes('còn 1 ngày') ||
        lower.includes('còn 2 ngày') ||
        lower.includes('còn 3 ngày') ||
        lower.includes('hôm nay') ||
        lower.includes('khẩn')
      ) {
        return { text: existingText, status: 'SAP_DEN_HAN' };
      }
      return { text: existingText, status: (currentStatus as Dispatch['trangThai']) || 'DANG_XU_LY' };
    }
    return { text: 'Chưa có hạn', status: (currentStatus as Dispatch['trangThai']) || 'DANG_XU_LY' };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  dDate.setHours(0, 0, 0, 0);

  const diffMs = dDate.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { text: `Quá hạn ${Math.abs(diffDays)} ngày`, status: 'QUA_HAN' };
  } else if (diffDays === 0) {
    return { text: 'Đến hạn', status: 'SAP_DEN_HAN' };
  } else if (diffDays <= 3) {
    return { text: `Sắp đến hạn`, status: 'SAP_DEN_HAN' };
  } else {
    return { text: `Đang xử lý`, status: 'DANG_XU_LY' };
  }
};

// ============================================
// FORMAT DATE VALUE
// ============================================
export const formatDateValue = (val: any): string => {
  if (!val) return '';
  if (val instanceof Date) {
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  if (typeof val === 'number') {
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(date.getTime())) {
      const yyyy = date.getFullYear();
      const mm = String(date.getMonth() + 1).padStart(2, '0');
      const dd = String(date.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  const str = String(val).trim();
  const dmYRegex = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;
  const match = str.match(dmYRegex);
  if (match) {
    const dd = match[1].padStart(2, '0');
    const mm = match[2].padStart(2, '0');
    const yyyy = match[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  return str;
};

// ============================================
// IS DATE LIKE
// ============================================
export const isDateLike = (val: any): boolean => {
  if (!val) return false;
  if (val instanceof Date) return true;
  if (typeof val === 'number' && val > 30000 && val < 60000) return true;
  const str = String(val).trim();
  return /^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(str) || /^\d{4}-\d{2}-\d{2}$/.test(str);
};

// ============================================
// INFERENCE
// ============================================
export const inferAgencyFromDispatchNumber = (scv: string): string => {
  if (!scv) return 'Chưa xác định';
  const parts = scv.split('/');
  if (parts.length > 1) {
    const rawAgency = parts[1].trim();
    const upper = rawAgency.toUpperCase();
    if (upper.includes('BTP') && upper.includes('CQLTHADS')) {
      return 'Bộ Tư pháp (Cục QLTHADS)';
    }
    if (upper.includes('BTP')) return 'Bộ Tư pháp';
    if (upper.includes('VKSNDTC') || upper.includes('VKSTC')) return 'VKSND Tối cao';
    if (upper.includes('TANDTC')) return 'TAND Tối cao';
    if (upper.includes('BCA')) return 'Bộ Công an';
    if (upper.includes('VPCP')) return 'Văn phòng Chính phủ';
    if (upper.includes('UBND')) return 'UBND';
    if (upper.includes('STC')) return 'Sở Tài chính';
    if (upper.includes('TTR')) return 'Thanh tra';
    return rawAgency;
  }
  return 'Chưa xác định';
};

export const inferAssigneeFromNotes = (notes: string): string => {
  if (!notes) return 'Chưa phân công';
  const nameMatch = notes.match(
    /(?:chuy[ểe]n|giao|ph[âa]n\s*c[ôo]ng|k[íi]nh\s*chuy[ểe]n|[đd]\/c|[đd][ồồ]ng\s*ch[íi])\s*(?:pvt|vt|pct|ct|pbgd|bgd|tr[ưở]ng\s*ph[òo]ng|ph[óo]\s*ph[òo]ng|chuy[êe]n\s*vi[êe]n)?\s*[-:–]?\s*([A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ][a-zàáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]+(?:\s+[A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ][a-zàáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]+){1,3})/i
  );
  if (nameMatch && nameMatch[1]) {
    return nameMatch[1].trim();
  }
  return 'Chưa phân công';
};

// ============================================
// PARSE TEXT TO ROWS
// ============================================
export const parseTextToRows = (text: string): any[][] => {
  const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
  return lines.map(line => {
    if (line.includes('\t')) {
      return line.split('\t').map(c => c.trim());
    }
    if (line.includes(',')) {
      const cells: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          cells.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      cells.push(current.trim());
      return cells;
    }
    return line.split(/\s{2,}/).map(c => c.trim());
  });
};

// ============================================
// PARSE ROWS TO ANALYSIS
// ============================================
export const parseRowsToAnalysis = (
  rows: any[][],
  sourceName: string,
  existingDispatches: Dispatch[],
  customColumns: ColumnDefinition[]
): ExcelImportAnalysis => {
  if (!rows || rows.length === 0) {
    throw new Error('Không có dữ liệu nào được cung cấp.');
  }

  let headerRowIndex = -1;
  let maxMatchedHeaders = 0;

  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;

    let matchedCount = 0;
    row.forEach((cell: any) => {
      const str = String(cell || '').trim();
      if (!str) return;
      if (matchFieldToHeader(str, customColumns)) {
        matchedCount++;
      }
    });

    if (matchedCount > maxMatchedHeaders) {
      maxMatchedHeaders = matchedCount;
      headerRowIndex = r;
    }
  }

  if (headerRowIndex === -1 || maxMatchedHeaders < 1) {
    for (let r = 0; r < Math.min(rows.length, 15); r++) {
      const row = rows[r];
      const rowStr = row.map((c: any) => normalizeString(String(c || ''))).join(' ');
      if (
        rowStr.includes('scv') ||
        rowStr.includes('socongvan') ||
        rowStr.includes('congvan') ||
        rowStr.includes('ngaygui') ||
        rowStr.includes('trichyeu')
      ) {
        headerRowIndex = r;
        break;
      }
    }
  }

  if (headerRowIndex === -1) {
    headerRowIndex = 0;
  }

  const rawHeaders: string[] = rows[headerRowIndex].map((cell: any) => String(cell || '').trim());
  const columnMapping: { index: number; originalHeader: string; mappedField: string | null }[] = [];
  const unrecognizedColumns: string[] = [];
  const detectedColumns: { excelHeader: string; mappedField: string }[] = [];

  rawHeaders.forEach((headerText, index) => {
    if (!headerText) return;
    const mapped = matchFieldToHeader(headerText, customColumns);
    columnMapping.push({ index, originalHeader: headerText, mappedField: mapped });
    if (mapped) {
      detectedColumns.push({ excelHeader: headerText, mappedField: mapped });
    } else {
      unrecognizedColumns.push(headerText);
    }
  });

  const mappedFieldSet = new Set(detectedColumns.map(c => c.mappedField));
  const hasCoreHeaders =
    mappedFieldSet.has('soCongVan') && mappedFieldSet.has('tenCongVan');
  if (!hasCoreHeaders || detectedColumns.length < 3) {
    throw new Error(
      'File Excel không đúng biểu mẫu chuẩn "THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN" (thiếu cột SỐ / KÝ HIỆU VB hoặc TRÍCH YẾU NỘI DUNG). Vui lòng tải file mẫu chuẩn (.xlsx) và nhập dữ liệu theo đúng mẫu.'
    );
  }

  const parsedItems: Dispatch[] = [];
  let lastSeenNgayGui = '';

  for (let r = headerRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((cell: any) => String(cell || '').trim() === '')) {
      continue;
    }

    const nonDateValues = row.filter((c: any) => {
      const s = String(c || '').trim();
      return s !== '' && !isDateLike(s);
    });

    if (nonDateValues.length === 0) {
      const dateCell = row.find((c: any) => isDateLike(c));
      if (dateCell) {
        lastSeenNgayGui = formatDateValue(dateCell);
      }
      continue;
    }

    const rowObj: Partial<Dispatch> = {
      id: `imported-${Date.now()}-${r}`,
      customFields: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    columnMapping.forEach(({ index, mappedField, originalHeader }) => {
      const cellValue = row[index];
      if (cellValue === undefined || cellValue === null || String(cellValue).trim() === '') return;

      if (mappedField) {
        if (mappedField.startsWith('custom_')) {
          const customKey = mappedField.replace('custom_', '');
          rowObj.customFields![customKey] = cellValue;
        } else if (
          mappedField === 'ngayGui' ||
          mappedField === 'ngayVanBan' ||
          mappedField === 'ngayPhatHanh' ||
          mappedField === 'hanBaoCaoXuLy'
        ) {
          (rowObj as any)[mappedField] = formatDateValue(cellValue);
        } else if (mappedField === 'loaiCongVan') {
          (rowObj as any).loaiCongVan = normalizeLoaiVanBanCode(String(cellValue));
        } else if (mappedField === 'trangThai') {
          const st = normalizeStatusFromExcel(String(cellValue));
          if (st) rowObj.trangThai = st;
        } else {
          (rowObj as any)[mappedField] = String(cellValue).trim();
        }
      } else {
        const cleanKey = originalHeader.trim();
        rowObj.customFields![cleanKey] = cellValue;
      }
    });

    if (!rowObj.soCongVan && !rowObj.tenCongVan) {
      const dispatchNumberCell = row.find((c: any) => {
        const s = String(c || '').trim();
        return /\d+\/[A-Za-z0-9-]+/.test(s);
      });
      if (dispatchNumberCell) {
        rowObj.soCongVan = String(dispatchNumberCell).trim();
      } else {
        continue;
      }
    }

    if (!rowObj.ngayGui) {
      rowObj.ngayGui = lastSeenNgayGui || formatDateValue(new Date());
    } else {
      lastSeenNgayGui = rowObj.ngayGui;
    }

    if (!rowObj.soCongVan) {
      rowObj.soCongVan = `CV-${Date.now().toString().slice(-4)}-${r}`;
    }

    if (!rowObj.tenCongVan) {
      rowObj.tenCongVan = 'Công văn chưa có trích yếu';
    }

    if (!rowObj.donViBanHanh || rowObj.donViBanHanh === 'Chưa xác định') {
      rowObj.donViBanHanh = inferAgencyFromDispatchNumber(rowObj.soCongVan);
    }

    if (!rowObj.nguoiThucHien || rowObj.nguoiThucHien === 'Chưa phân công') {
      if (rowObj.ghiChu) {
        const inferredName = inferAssigneeFromNotes(rowObj.ghiChu);
        if (inferredName !== 'Chưa phân công') {
          rowObj.nguoiThucHien = inferredName;
        } else {
          rowObj.nguoiThucHien = 'Chưa phân công';
        }
      } else {
        rowObj.nguoiThucHien = 'Chưa phân công';
      }
    }

    if (!rowObj.ghiChu) {
      rowObj.ghiChu = '';
    }

    if (!(rowObj as any).loaiCongVan) {
      (rowObj as any).loaiCongVan = 'CONG_VAN';
    }

    // ⭐ Đối chiếu thời hạn thực tế với ngày hiện tại để xác định trạng thái chuẩn
    if (!rowObj.hanBaoCaoXuLy || rowObj.trangThai === 'HOAN_THANH') {
      rowObj.trangThai = 'HOAN_THANH';
      rowObj.tienDo = 100;
      rowObj.thoiHanXuLy = 'Đã hoàn thành';
    } else {
      const realTiming = calculateTimeRemaining(rowObj.hanBaoCaoXuLy, 'DANG_XU_LY', '');
      rowObj.thoiHanXuLy = realTiming.text;
      rowObj.trangThai = realTiming.status;
      rowObj.tienDo = rowObj.tienDo ?? 0;
    }

    parsedItems.push(rowObj as Dispatch);
  }

  // Reconciliation (composite key: soCongVan + donViBanHanh + year)
  const extractDispatchYear = (disp: Partial<Dispatch>): string => {
    const raw =
      (disp as any).ngayVanBan ||
      disp.ngayPhatHanh ||
      disp.ngayGui ||
      (disp as any).createdAt ||
      '';
    const str = String(raw).trim();
    const isoMatch = str.match(/^(\d{4})-/);
    if (isoMatch) return isoMatch[1];
    const vnMatch = str.match(/(\d{4})$/);
    if (vnMatch) return vnMatch[1];
    return String(new Date().getFullYear());
  };

  const buildCompositeKey = (disp: Partial<Dispatch>): string => {
    const soKey = normalizeDispatchKey(disp.soCongVan || '');
    if (!soKey) return '';
    const agencyKey = (disp.donViBanHanh || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const yearKey = extractDispatchYear(disp);
    return `${soKey}|${agencyKey}|${yearKey}`;
  };

  // Layer 1: Auto-deduplicate rows inside the uploaded Excel file using composite key
  const seenInFile = new Set<string>();
  const uniqueParsedItems: Dispatch[] = [];
  const inFileDuplicates: Array<{
    rowIndex: number;
    soCongVan: string;
    tenCongVan: string;
    donViBanHanh: string;
    year: string;
  }> = [];

  parsedItems.forEach((item, idx) => {
    const key = buildCompositeKey(item);
    if (key && seenInFile.has(key)) {
      inFileDuplicates.push({
        rowIndex: idx + 1,
        soCongVan: item.soCongVan || '',
        tenCongVan: item.tenCongVan || '',
        donViBanHanh: item.donViBanHanh || '',
        year: extractDispatchYear(item),
      });
      return;
    }
    if (key) seenInFile.add(key);
    uniqueParsedItems.push(item);
  });

  const newItems: Dispatch[] = [];
  const existingMatches: ReconciledExistingItem[] = [];

  const existingMap = new Map<string, Dispatch>();
  existingDispatches.forEach(disp => {
    const key = buildCompositeKey(disp);
    if (key) {
      existingMap.set(key, disp);
    }
  });

  const fieldLabels: Record<string, string> = {
    ngayGui: 'Ngày gửi',
    soCongVan: 'Số công văn',
    ngayPhatHanh: 'Ngày phát hành',
    tenCongVan: 'Tên công văn',
    hanBaoCaoXuLy: 'Hạn báo cáo, xử lý',
    thoiHanXuLy: 'Thời hạn xử lý',
    donViBanHanh: 'Đơn vị ban hành',
    nguoiThucHien: 'Người thực hiện',
    ghiChu: 'Ghi chú'
  };

  // Layer 2: Reconcile deduplicated rows against existing DB records
  uniqueParsedItems.forEach(incoming => {
    const compositeKey = buildCompositeKey(incoming);
    const matchedExisting = compositeKey ? existingMap.get(compositeKey) : null;

    if (matchedExisting) {
      const differences: ReconciledDifference[] = [];
      const keysToCheck: (keyof Dispatch)[] = [
        'ngayGui',
        'ngayPhatHanh',
        'tenCongVan',
        'hanBaoCaoXuLy',
        'thoiHanXuLy',
        'donViBanHanh',
        'nguoiThucHien',
        'ghiChu'
      ];

      keysToCheck.forEach(key => {
        const oldVal = (matchedExisting as any)[key] || '';
        const newVal = (incoming as any)[key] || '';
        if (oldVal !== newVal && newVal !== '') {
          differences.push({
            field: String(key),
            fieldLabel: fieldLabels[String(key)] || String(key),
            oldValue: oldVal,
            newValue: newVal
          });
        }
      });

      if (incoming.customFields) {
        Object.entries(incoming.customFields).forEach(([cKey, cVal]) => {
          const oldCVal = matchedExisting.customFields?.[cKey] || '';
          if (oldCVal !== cVal && cVal !== '') {
            differences.push({
              field: `custom_${cKey}`,
              fieldLabel: cKey,
              oldValue: oldCVal,
              newValue: cVal
            });
          }
        });
      }

      existingMatches.push({
        existing: matchedExisting,
        incoming,
        differences,
        action: 'SKIP'
      });
    } else {
      newItems.push(incoming);
    }
  });

  return {
    fileName: sourceName,
    totalRowsParsed: parsedItems.length,
    newItems,
    existingMatches,
    inFileDuplicates,
    unrecognizedColumns,
    detectedColumns
  };
};

// ============================================
// PARSE EXCEL & RECONCILE
// ============================================
export const parseExcelAndReconcile = async (
  file: File,
  existingDispatches: Dispatch[],
  customColumns: ColumnDefinition[]
): Promise<ExcelImportAnalysis> => {
  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data, { cellDates: true, type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const rows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

  return parseRowsToAnalysis(rows, file.name, existingDispatches, customColumns);
};

// ============================================
// PARSE PASTED TEXT & RECONCILE
// ============================================
export const parsePastedTextAndReconcile = (
  text: string,
  existingDispatches: Dispatch[],
  customColumns: ColumnDefinition[]
): ExcelImportAnalysis => {
  const rows = parseTextToRows(text);
  return parseRowsToAnalysis(rows, 'Dữ liệu dán trực tiếp', existingDispatches, customColumns);
};

// ============================================
// EXPORT DISPATCHES TO EXCEL (CHUẨN MẪU 11 CỘT VKS — ĐỐI CHIẾU DB)
// ============================================
export interface ExcelDepartmentRef {
  id: string;
  code: string;
  name: string;
}

const cleanLeaderName = (name?: string): string => {
  if (!name) return '';
  return name.replace(/^Đ\/c\s+/i, '').replace(/^Đồng chí\s+/i, '').trim();
};

const shortenDeptLabel = (fullName?: string): string => {
  if (!fullName) return '';
  return fullName.replace(/\s*\([^)]*\)\s*$/, '').trim();
};

const resolveExportPvtText = (item: Dispatch): string => {
  const pvts = (item as any).dispatchPvts;
  if (Array.isArray(pvts) && pvts.length > 0) {
    return pvts
      .map((p: any) => cleanLeaderName(p.pvtName))
      .filter(Boolean)
      .join(', ');
  }
  return cleanLeaderName(item.assignedPvtName);
};

const resolveExportUnitText = (
  item: Dispatch,
  departments: ExcelDepartmentRef[] = []
): string => {
  const tps = (item as any).dispatchTps;
  if (Array.isArray(tps) && tps.length > 0) {
    return tps
      .map((tp: any) => {
        const dept = departments.find(
          d => d.code?.toUpperCase() === tp.roomCode?.toUpperCase()
        );
        const deptName = dept ? shortenDeptLabel(dept.name) : (tp.roomCode || '');
        const tpName = cleanLeaderName(tp.tpName);
        if (deptName && tpName && deptName.toLowerCase() !== tpName.toLowerCase()) {
          return `${deptName} - ${tpName}`;
        }
        return deptName || tpName;
      })
      .filter(Boolean)
      .join('; ');
  }
  if (item.assignedTpName) {
    return cleanLeaderName(item.assignedTpName);
  }
  if (item.nguoiThucHien && item.nguoiThucHien !== 'Chưa phân công') {
    return item.nguoiThucHien;
  }
  return '';
};

const resolveExportStatusText = (item: Dispatch): string => {
  const st = resolveDispatchStatus(item);
  if (st === 'HOAN_THANH') return 'Hoàn thành';
  if (st === 'QUA_HAN') return 'Quá hạn';
  if (st === 'SAP_DEN_HAN') return 'Sắp đến hạn';
  return 'Đang xử lý';
};

export const STANDARD_EXCEL_HEADERS = [
  'STT',
  'SỐ / KÝ HIỆU VB',
  'NGÀY VĂN BẢN',
  'NGÀY TIẾP NHẬN',
  'TRÍCH YẾU NỘI DUNG',
  'LOẠI VĂN BẢN',
  'ĐƠN VỊ BAN HÀNH',
  'PHÓ VIỆN TRƯỞNG PHỤ TRÁCH',
  'ĐƠN VỊ THỰC HIỆN',
  'THỜI HẠN HOÀN THÀNH',
  'TRẠNG THÁI TIẾN ĐỘ',
];

const triggerExcelDownload = async (workbook: ExcelJS.Workbook, fileName: string) => {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const getStatusCellStyle = (statusText: string): { bg: string; fg: string } => {
  const norm = normalizeString(statusText);
  if (norm.includes('quahan')) {
    return { bg: 'FFFEE2E2', fg: 'FFB91C1C' };
  }
  if (norm.includes('sapdenhan') || norm.includes('denhan')) {
    return { bg: 'FFFEF3C7', fg: 'FFB45309' };
  }
  if (norm.includes('hoanthanh')) {
    return { bg: 'FFD1FAE5', fg: 'FF047857' };
  }
  return { bg: 'FFDBEAFE', fg: 'FF1D4ED8' };
};

/**
 * Build styled ExcelJS workbook theo đúng mẫu chung 11 cột có màu sắc chuẩn VKS
 * Dùng chung cho cả Xuất dữ liệu và Tải file mẫu nhập liệu.
 */
const buildStyledStandardWorkbook = (
  dataRows: any[][],
  reportTitle: string,
  subtitle: string,
  sheetName: string
): ExcelJS.Workbook => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VKS-QLCV-v3';
  wb.created = new Date();

  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const colWidths = [7, 22, 15, 15, 50, 16, 26, 26, 32, 18, 18];
  ws.columns = STANDARD_EXCEL_HEADERS.map((header, idx) => ({
    key: `col_${idx}`,
    width: colWidths[idx] || 18,
  }));

  // Row 1: Title banner đỏ VKS
  const titleRow = ws.addRow([reportTitle.toUpperCase()]);
  ws.mergeCells(1, 1, 1, STANDARD_EXCEL_HEADERS.length);
  titleRow.height = 34;
  const titleCell = titleRow.getCell(1);
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB71C1C' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

  // Row 2: Subtitle / ghi chú form mẫu
  const subRow = ws.addRow([subtitle]);
  ws.mergeCells(2, 1, 2, STANDARD_EXCEL_HEADERS.length);
  subRow.height = 22;
  const subCell = subRow.getCell(1);
  subCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF7F1D1D' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };

  // Row 3: Header 11 cột
  const headerRow = ws.addRow(STANDARD_EXCEL_HEADERS);
  headerRow.height = 30;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF7F1D1D' } },
      left: { style: 'thin', color: { argb: 'FFDC2626' } },
      bottom: { style: 'medium', color: { argb: 'FF7F1D1D' } },
      right: { style: 'thin', color: { argb: 'FFDC2626' } },
    };
  });

  // Row 4+: Data rows
  const centerCols = new Set([1, 3, 4, 6, 10, 11]);
  dataRows.forEach((rowValues, rowIdx) => {
    const row = ws.addRow(rowValues);
    row.height = 26;
    const zebraBg = rowIdx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraBg } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: centerCols.has(colNumber) ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };

      // Cột Số / Ký hiệu VB in đậm
      if (colNumber === 2) {
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E293B' } };
      }

      // Cột Loại văn bản: nổi bật Chuyên đề
      if (colNumber === 6) {
        const val = String(cell.value || '');
        if (normalizeString(val).includes('chuyende')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCFBF1' } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF0F766E' } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF334155' } };
        }
      }

      // Cột Trạng thái tiến độ: tô màu chuẩn Quá hạn / Sắp đến hạn / Đang xử lý / Hoàn thành
      if (colNumber === 11) {
        const style = getStatusCellStyle(String(cell.value || ''));
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: style.bg } };
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: style.fg } };
      }
    });
  });

  return wb;
};

export const exportDispatchesToExcel = (
  dispatches: Dispatch[],
  _columns?: ColumnDefinition[],
  reportTitle: string = 'THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN',
  departments: ExcelDepartmentRef[] = [],
  fileNamePrefix: string = 'TheoDoi_TienDo_CongVan'
) => {
  // ⭐ Sắp xếp dữ liệu xuất theo đúng thứ tự: Quá hạn -> Sắp đến hạn -> Đang xử lý -> Hoàn thành
  const statusRank = (d: Dispatch): number => {
    const st = resolveDispatchStatus(d);
    if (st === 'QUA_HAN') return 1;
    if (st === 'SAP_DEN_HAN') return 2;
    if (st === 'HOAN_THANH') return 4;
    return 3;
  };
  const sorted = dispatches.slice().sort((a, b) => {
    const diff = statusRank(a) - statusRank(b);
    if (diff !== 0) return diff;
    const da = new Date(a.ngayGui || a.ngayPhatHanh || 0).getTime();
    const db = new Date(b.ngayGui || b.ngayPhatHanh || 0).getTime();
    return db - da;
  });

  const dataRows: any[][] = sorted.map((item, idx) => [
    idx + 1,
    item.soCongVan || '',
    formatDate((item as any).ngayVanBan) || '',
    formatDate(item.ngayGui) || '',
    item.tenCongVan || '',
    getLoaiVanBanLabel((item as any).loaiCongVan) || (isChuyenDe(item) ? 'Chuyên đề' : 'Công văn'),
    item.donViBanHanh || '',
    resolveExportPvtText(item),
    resolveExportUnitText(item, departments),
    formatDate(item.hanBaoCaoXuLy) || '',
    resolveExportStatusText(item),
  ]);

  const todayVN = formatDate(new Date());
  const wb = buildStyledStandardWorkbook(
    dataRows,
    reportTitle,
    `Ngày xuất dữ liệu: ${todayVN} • Tổng số: ${sorted.length} văn bản`,
    'TheoDoiCongVan'
  );

  const currentDate = new Date().toISOString().slice(0, 10);
  void triggerExcelDownload(wb, `${fileNamePrefix}_${currentDate}.xlsx`);
};

// ============================================
// EXPORT LEADERSHIP REPORT
// ============================================
export const exportLeadershipReportToExcel = (
  dispatches: Dispatch[],
  title: string = 'BÁO CÁO TIẾN ĐỘ XỬ LÝ CÔNG VĂN GỬI LÃNH ĐẠO VIỆN KIỂM SÁT'
) => {
  const headers = [
    'STT',
    'Số công văn',
    'Ngày gửi/nhận',
    'Ngày ban hành',
    'Đơn vị ban hành',
    'Trích yếu nội dung',
    'Phó Viện Trưởng phụ trách',
    'Chỉ đạo của Viện Trưởng',
    'Phòng ban thụ lý',
    'Chỉ đạo của PVT',
    'Cán bộ thực hiện',
    'Hạn báo cáo / xử lý',
    'Tình trạng thời hạn',
    'Tiến độ (%)',
    'Trạng thái',
    'Báo cáo kết quả / tiến độ'
  ];

  const tableData: any[][] = [];
  const titleRow = new Array(headers.length).fill('');
  titleRow[0] = title.toUpperCase();
  tableData.push(titleRow);
  tableData.push(headers);

  dispatches.forEach((d, idx) => {
    const st = resolveDispatchStatus(d);
    tableData.push([
      idx + 1,
      d.soCongVan || '',
      d.ngayGui || '',
      d.ngayPhatHanh || '',
      d.donViBanHanh || '',
      d.tenCongVan || '',
      d.assignedPvtName || '',
      d.vtChiDao || '',
      d.assignedTpName || '',
      d.pvtChiDao || '',
      d.nguoiThucHien || '',
      d.hanBaoCaoXuLy || '',
      d.thoiHanXuLy || '',
      `${d.tienDo ?? 0}%`,
      st === 'HOAN_THANH'
        ? 'Đã hoàn thành'
        : st === 'QUA_HAN'
          ? 'Quá hạn'
          : st === 'SAP_DEN_HAN'
            ? 'Sắp đến hạn'
            : 'Đang xử lý',
      d.baoCaoTienDo || ''
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(tableData);
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }
  ];

  ws['!cols'] = [
    { wch: 6 },
    { wch: 20 },
    { wch: 14 },
    { wch: 14 },
    { wch: 25 },
    { wch: 45 },
    { wch: 24 },
    { wch: 30 },
    { wch: 24 },
    { wch: 30 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 12 },
    { wch: 16 },
    { wch: 35 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'BaoCaoLanhDao');
  const currentDate = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `BaoCao_CongVan_Gui_LanhDao_${currentDate}.xlsx`);
};

// ============================================
// DOWNLOAD SAMPLE TEMPLATE (CHUẨN MẪU CHUNG 11 CỘT CÓ MÀU SẮC)
// ============================================
export const downloadSampleTemplate = (_columns?: ColumnDefinition[]) => {
  const sampleRows = [
    [
      1,
      '14588/STP-THPL',
      '06/11/2026',
      '09/11/2026',
      'V/v phối hợp xây dựng Báo cáo về công tác bồi thường nhà nước năm 2026',
      'Công văn',
      'VKSND Tối Cao',
      'Nguyễn Phước Trung',
      'Phòng 15 - Lê Văn Hùng',
      '14/10/2026',
      'Quá hạn',
    ],
    [
      2,
      '204/KH-VKS',
      '25/11/2026',
      '26/11/2026',
      'Kế hoạch kiểm tra chuyên đề công tác giải quyết án năm 2026',
      'Chuyên đề',
      'VP Chính phủ',
      'Bùi Xuân Thái',
      'Phòng 1 - Ma Quang Lâm',
      '25/12/2026',
      'Đang xử lý',
    ],
    [
      3,
      '98/TB-VKS',
      '20/11/2026',
      '20/11/2026',
      'Thông báo kết luận cuộc họp giao ban tháng 11 (không có hạn xử lý -> tự động Hoàn thành)',
      'Thông báo',
      'VKSND TP.HCM',
      'Ngô Xuân Thành',
      'Văn phòng VKSND - Đồng Thị Hiền',
      '',
      'Hoàn thành',
    ],
  ];

  const wb = buildStyledStandardWorkbook(
    sampleRows,
    'THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN',
    'Biểu mẫu nhập liệu chuẩn (giữ nguyên dòng tiêu đề 11 cột; khi nhập phần mềm tự đối chiếu Thời hạn hoàn thành với ngày thực tế)',
    'Mau_Nhap_CongVan'
  );

  void triggerExcelDownload(wb, 'Mau_TheoDoi_TienDo_CongVan.xlsx');
};

// ============================================
// COMMIT EXCEL IMPORT + ĐỐI CHIẾU & PHÂN CÔNG DB
// ============================================
export const commitExcelImportWithDbSync = async (
  analysis: ExcelImportAnalysis,
  strategy: ReconciliationStrategy,
  itemActions: Record<string, 'UPDATE' | 'SKIP' | 'APPEND'> | undefined,
  allUsers: User[] = [],
  departments: ExcelDepartmentRef[] = []
): Promise<{ created: number; updated: number; failed: number }> => {
  const pvtUsers = allUsers.filter(u => u.role === 'PHO_VIEN_TRUONG');
  const tpUsers = allUsers.filter(u => u.role === 'TRUONG_PHONG');

  const matchPvtUser = (raw?: string): User | undefined => {
    if (!raw) return undefined;
    const norm = normalizeString(cleanLeaderName(raw));
    if (!norm) return undefined;
    return pvtUsers.find(u => {
      const uNorm = normalizeString(cleanLeaderName(u.fullName));
      const rNorm = normalizeString(u.roomCode || '');
      return (uNorm && (uNorm.includes(norm) || norm.includes(uNorm))) || (rNorm && norm.includes(rNorm));
    });
  };

  const matchTpAndDept = (raw?: string): { tp?: User; dept?: ExcelDepartmentRef } => {
    if (!raw) return {};
    const norm = normalizeString(raw);
    if (!norm) return {};

    // Match by TP name first
    const byTpName = tpUsers.find(u => {
      const uNorm = normalizeString(cleanLeaderName(u.fullName));
      return uNorm && norm.includes(uNorm);
    });
    if (byTpName) {
      const dept = departments.find(d => d.code?.toUpperCase() === byTpName.roomCode?.toUpperCase());
      return { tp: byTpName, dept };
    }

    // Match by department name/code (e.g. "Phòng 15", "TP15")
    const byDept = departments.find(d => {
      const shortNorm = normalizeString(shortenDeptLabel(d.name));
      const codeNorm = normalizeString(d.code);
      return (shortNorm && norm.includes(shortNorm)) || (codeNorm && norm.includes(codeNorm));
    });
    if (byDept) {
      const tp = tpUsers.find(u => u.roomCode?.toUpperCase() === byDept.code?.toUpperCase());
      return { tp, dept: byDept };
    }

    // Fallback: match "Phòng X" -> "TPX"
    const roomNum = raw.match(/ph[òo]ng\s*(\d+)/i)?.[1];
    if (roomNum) {
      const targetCode = `TP${roomNum}`;
      const tp = tpUsers.find(u => u.roomCode?.toUpperCase() === targetCode);
      const dept = departments.find(d => d.code?.toUpperCase() === targetCode);
      return { tp, dept };
    }

    return {};
  };

  const syncAssignments = async (dispatchId: string, item: Partial<Dispatch>) => {
    const matchedPvt = matchPvtUser(item.assignedPvtName);
    if (matchedPvt) {
      await apiClient.assignToPvts(dispatchId, {
        pvts: [{
          pvtId: matchedPvt.id,
          pvtName: matchedPvt.fullName,
          roomCode: matchedPvt.roomCode || '',
          isPrimary: true,
        }],
      }).catch(err => console.error('Lỗi auto assign PVT từ Excel:', err));
    }

    const { tp, dept } = matchTpAndDept(item.assignedTpName);
    if (tp) {
      await apiClient.assignToTps(dispatchId, {
        tps: [{
          tpId: tp.id,
          tpName: tp.fullName,
          roomCode: dept?.code || tp.roomCode || '',
          isPrimary: true,
        }],
      }).catch(err => console.error('Lỗi auto assign TP từ Excel:', err));
    } else if (dept) {
      await apiClient.assignToTps(dispatchId, {
        tps: [{
          tpId: dept.id,
          tpName: dept.name,
          roomCode: dept.code,
          isPrimary: true,
        }],
      }).catch(err => console.error('Lỗi auto assign phòng từ Excel:', err));
    }
  };

  const buildPayload = (item: Partial<Dispatch>) => ({
    soCongVan: item.soCongVan,
    tenCongVan: item.tenCongVan,
    ngayGui: item.ngayGui || undefined,
    ngayVanBan: (item as any).ngayVanBan || undefined,
    ngayPhatHanh: item.ngayPhatHanh || undefined,
    hanBaoCaoXuLy: item.hanBaoCaoXuLy || undefined,
    thoiHanXuLy: item.thoiHanXuLy || undefined,
    donViBanHanh: item.donViBanHanh,
    loaiCongVan: (item as any).loaiCongVan || 'CONG_VAN',
    nguoiThucHien: item.nguoiThucHien && item.nguoiThucHien !== 'Chưa phân công' ? item.nguoiThucHien : undefined,
    ghiChu: item.ghiChu || undefined,
    trangThai: item.trangThai,
    tienDo: item.tienDo,
    customFields: item.customFields || {},
  });

  let created = 0;
  let updated = 0;
  let failed = 0;

  // 1. Tạo mới các dòng mới
  for (const item of analysis.newItems || []) {
    try {
      const res = await apiClient.createDispatch(buildPayload(item) as Partial<Dispatch>);
      if (res?.id) {
        created++;
        await syncAssignments(res.id, item);
      } else {
        failed++;
      }
    } catch (err) {
      console.error('Lỗi tạo mới dòng Excel:', item.soCongVan, err);
      failed++;
    }
  }

  // 2. Xử lý các dòng đã tồn tại theo chiến lược đối chiếu
  for (const match of analysis.existingMatches || []) {
    const action =
      itemActions?.[match.existing.id] ||
      (strategy === 'UPDATE_EXISTING'
        ? 'UPDATE'
        : strategy === 'APPEND_AS_NEW'
          ? 'APPEND'
          : 'SKIP');

    if (action === 'SKIP') continue;

    try {
      if (action === 'UPDATE') {
        const res = await apiClient.updateDispatch(
          match.existing.id,
          buildPayload(match.incoming) as Partial<Dispatch>
        );
        if (res?.id) {
          updated++;
          await syncAssignments(res.id, match.incoming);
        } else {
          failed++;
        }
      } else if (action === 'APPEND') {
        const appended = {
          ...buildPayload(match.incoming),
          soCongVan: `${match.incoming.soCongVan} (bản mới)`,
        };
        const res = await apiClient.createDispatch(appended as Partial<Dispatch>);
        if (res?.id) {
          created++;
          await syncAssignments(res.id, match.incoming);
        } else {
          failed++;
        }
      }
    } catch (err) {
      console.error('Lỗi xử lý dòng trùng Excel:', match.existing.soCongVan, err);
      failed++;
    }
  }

  return { created, updated, failed };
};