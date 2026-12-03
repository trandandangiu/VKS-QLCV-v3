// src/pages/VienTruongDashboard.tsx
import React, { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Header } from '../components/Header';
import { AssignPvtModal } from '../components/AssignPvtModal';
import { AssignTpModal } from '../components/AssignTpModal';
import { DispatchModal } from '../components/DispatchModal';
import { DispatchDetailDrawer } from '../components/DispatchDetailDrawer';
import { apiClient } from '../services/apiClient';
import { API_BASE } from '../config/env';
import { Dispatch } from '../types/dispatch';
import { DEFAULT_COLUMNS } from '../constants/columns';
import {
  exportDispatchesToExcel,
  commitExcelImportWithDbSync,
  resolveDispatchStatus,
} from '../services/excelService';
import { ExcelImportModal } from '../components/ExcelImportModal';
import { useVtDashboard } from '../hooks/vt/useVtDashboard';
import { PublicDesktopTable } from '../components/public/PublicDesktopTable';
import { PublicMobileCardList } from '../components/vt/PublicMobileCardList';
import { MobileFab } from '../components/vt/MobileFab';
import { VtFilters, DEFAULT_VT_FILTERS } from '../types/vt';
import { formatDate } from '../utils/format';
import { ChuyenDeModal } from '../components/chuyende/ChuyenDeModal';
import { ChuyenDeDrawer } from '../components/chuyende/ChuyenDeDrawer';
import { isChuyenDe } from '../utils/chuyenDe';
import { VtFilterBar } from '../components/vt/VtFilterBar';
import { VtPvtDetailDrawer } from '../components/vt/VtPvtDetailDrawer';

import {
  CheckCircle2,
  Download,
  Plus,
  Upload,
} from 'lucide-react';

// ============================================
// 🎯 HELPER — XẾP HẠNG ƯU TIÊN TRẠNG THÁI
// ============================================
function getStatusPriority(d: Dispatch): number {
  if (d.trangThai === 'HOAN_THANH') return 5;
  if (!d.hanBaoCaoXuLy) return 4;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadline = parseToDate(d.hanBaoCaoXuLy);
  if (!deadline) return 4;

  const days = Math.round((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (days <= 0) return 1;
  if (days === 1) return 2;
  if (days <= 10) return 3;
  return 4;
}

// ============================================
// 🎯 HELPER — PARSE NGÀY AN TOÀN
// ============================================
function parseToDate(input?: string | null): Date | null {
  if (!input) return null;

  const d = new Date(input);
  if (!isNaN(d.getTime())) {
    d.setHours(0, 0, 0, 0);
    return d;
  }

  const formatted = formatDate(input);
  const parts = formatted.split('/');
  if (parts.length === 3) {
    const [dd, mm, yyyy] = parts;
    const d2 = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
    if (!isNaN(d2.getTime())) return d2;
  }

  return null;
}

// ============================================
// MAIN
// ============================================
export const VienTruongDashboard: React.FC = () => {
  const { allUsers, currentUser } = useAuth();

  const {
    dispatches,
    summary,
    pvtStats,
    tpStats,
    trendData,
    heatmapData,
    isLoading,
    reload,
  } = useVtDashboard(allUsers);

  const [filters, setFilters] = useState<VtFilters>(DEFAULT_VT_FILTERS);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modal states
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isAssignTpDirectOpen, setIsAssignTpDirectOpen] = useState(false);
  const [dispatchToAssign, setDispatchToAssign] = useState<Dispatch | null>(null);
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [dispatchToEdit, setDispatchToEdit] = useState<Dispatch | null>(null);

  // ⭐ Tách riêng state cho công văn và chuyên đề
  const [detailDispatch, setDetailDispatch] = useState<Dispatch | null>(null);
  const [chuyenDeDetail, setChuyenDeDetail] = useState<Dispatch | null>(null);

  // ⭐ Modal tạo/sửa chuyên đề & Nhập Excel
  const [isChuyenDeModalOpen, setIsChuyenDeModalOpen] = useState(false);
  const [chuyenDeToEdit, setChuyenDeToEdit] = useState<Dispatch | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [departments, setDepartments] = useState<Array<{ id: string; code: string; name: string }>>([]);

  useEffect(() => {
    const loadDepts = async () => {
      try {
        const token = localStorage.getItem('access_token');
        const res = await fetch(`${API_BASE}/departments`, {
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.departments)) {
          setDepartments(
            data.departments
              .filter((d: any) => d.active !== false)
              .map((d: any) => ({ id: d.id, code: d.code, name: d.name }))
          );
        }
      } catch (e) {
        console.error('Lỗi load departments:', e);
      }
    };
    loadDepts();
  }, []);

  const [pvtDetailStat, setPvtDetailStat] = useState<any>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const pvtList = useMemo(
    () => allUsers.filter(u => u.role === 'PHO_VIEN_TRUONG'),
    [allUsers]
  );

  const deptList = useMemo(() => {
    return allUsers
      .filter(u => u.role === 'TRUONG_PHONG' && u.roomCode)
      .map(u => ({ code: u.roomCode || '', name: u.fullName }))
      .sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
  }, [allUsers]);

  // ============================================
  // FILTER + SORT
  // ============================================
  const filteredDispatches = useMemo(() => {
    const safeDispatches: Dispatch[] = Array.isArray(dispatches) ? dispatches : [];

    const list: Dispatch[] = safeDispatches.filter(d => {
      if (!d) return false;

      if (filters.loaiVanBan === 'CONG_VAN' && isChuyenDe(d)) return false;
      if (filters.loaiVanBan === 'CHUYEN_DE' && !isChuyenDe(d)) return false;

      if (filters.searchQuery.trim()) {
        const q = filters.searchQuery.toLowerCase();
        const match =
          (d.soCongVan || '').toLowerCase().includes(q) ||
          (d.tenCongVan || '').toLowerCase().includes(q) ||
          (d.donViBanHanh || '').toLowerCase().includes(q) ||
          (d.assignedPvtName || '').toLowerCase().includes(q) ||
          (d.assignedTpName || '').toLowerCase().includes(q);
        if (!match) return false;
      }

      if (filters.pvtIds.length > 0) {
        const matchPvt = filters.pvtIds.some(id => {
          const pvt = pvtList.find(p => p.id === id);
          return (
            d.assignedPvtId === id ||
            (pvt && d.assignedPvtName === pvt.fullName) ||
            (pvt?.roomCode && d.assignedPvtName?.includes(pvt.roomCode))
          );
        });
        if (!matchPvt) return false;
      }

      if (filters.deptCodes.length > 0) {
        const matchDept = filters.deptCodes.some(code => {
          return (
            d.assignedTpId === code ||
            (d.assignedTpName && d.assignedTpName.includes(code)) ||
            (d.phongBan && d.phongBan.toUpperCase() === code.toUpperCase())
          );
        });
        if (!matchDept) return false;
      }

      if (filters.status !== 'ALL' && d.trangThai !== filters.status) return false;
      if (filters.urgency !== 'ALL' && d.mucDoKhan !== filters.urgency) return false;

      if (filters.dateFrom || filters.dateTo) {
        const dateStr = (d.ngayGui || d.ngayPhatHanh || '').slice(0, 10);
        if (filters.dateFrom && dateStr < filters.dateFrom) return false;
        if (filters.dateTo && dateStr > filters.dateTo) return false;
      }

      if (filters.year && filters.year !== 'ALL') {
        const rawDate = (d as any).ngayVanBan || d.ngayGui || d.ngayPhatHanh || d.createdAt || '';
        const yMatch = String(rawDate).match(/^(\d{4})/);
        if (!yMatch || yMatch[1] !== filters.year) return false;
      }

      return true;
    });

    // ⭐ Hàm sắp xếp chuẩn: Quá hạn (1) -> Sắp đến hạn (2) -> Đang xử lý (3) -> Hoàn thành (4)
    const getStatusRank = (d: Dispatch): number => {
      const st = resolveDispatchStatus(d);
      if (st === 'QUA_HAN') return 1;
      if (st === 'SAP_DEN_HAN') return 2;
      if (st === 'HOAN_THANH') return 4;
      return 3;
    };

    const sortByStatusThenDate = (arr: Dispatch[], oldestFirst = false): Dispatch[] => {
      return arr.slice().sort((a, b) => {
        const ra = getStatusRank(a);
        const rb = getStatusRank(b);
        if (ra !== rb) return ra - rb;
        const da = new Date(a.ngayGui || a.ngayPhatHanh || 0).getTime();
        const db = new Date(b.ngayGui || b.ngayPhatHanh || 0).getTime();
        return oldestFirst ? da - db : db - da;
      });
    };

    const sortMode = filters.sortMode || 'newest';

    const extractSortValue = (mode: string, prefix: string): string | null => {
      if (!mode.startsWith(prefix)) return null;
      const rest = mode.substring(prefix.length);
      if (rest.startsWith('asc_')) return rest.substring(4);
      if (rest.startsWith('desc_')) return rest.substring(5);
      return null;
    };

    const isDesc = sortMode.includes('_desc_');

    // ⭐ LỌC CỨNG theo Loại văn bản (chỉ hiển thị đúng loại đã chọn)
    const loaiVbValue = extractSortValue(sortMode, 'sort_loai_vb_');
    if (loaiVbValue !== null) {
      const target = loaiVbValue.toLowerCase();
      const filtered = list.filter(
        d => ((d as any).loaiCongVan || '').toLowerCase() === target
      );
      return sortByStatusThenDate(filtered, !isDesc);
    }

    // ⭐ LỌC CỨNG theo Đơn vị ban hành (chỉ hiển thị đúng đơn vị đã chọn)
    const donViValue = extractSortValue(sortMode, 'sort_don_vi_');
    if (donViValue !== null) {
      const target = donViValue.toLowerCase();
      const filtered = list.filter(
        d => (d.donViBanHanh || '').toLowerCase() === target
      );
      return sortByStatusThenDate(filtered, !isDesc);
    }

    // ⭐ LỌC CỨNG theo Phó Viện trưởng (chỉ hiển thị đúng PVT đã chọn)
    const pvtValue = extractSortValue(sortMode, 'sort_pvt_');
    if (pvtValue !== null) {
      const target = pvtValue.toLowerCase();
      const filtered = list.filter(
        d =>
          (d.assignedPvtId || '').toLowerCase() === target ||
          (Array.isArray((d as any).dispatchPvts) &&
            (d as any).dispatchPvts.some((p: any) => (p.pvtId || '').toLowerCase() === target))
      );
      return sortByStatusThenDate(filtered, !isDesc);
    }

    // ⭐ LỌC CỨNG theo Trạng thái tiến độ (chỉ hiển thị đúng trạng thái đã chọn)
    if (sortMode === 'sort_status_overdue_first') {
      const filtered = list.filter(d => resolveDispatchStatus(d) === 'QUA_HAN');
      return sortByStatusThenDate(filtered, false);
    }

    if (sortMode === 'sort_status_in_progress') {
      const filtered = list.filter(d => {
        const st = resolveDispatchStatus(d);
        return st !== 'QUA_HAN' && st !== 'HOAN_THANH';
      });
      return sortByStatusThenDate(filtered, false);
    }

    if (sortMode === 'sort_status_completed_last') {
      const filtered = list.filter(d => resolveDispatchStatus(d) === 'HOAN_THANH');
      return sortByStatusThenDate(filtered, false);
    }

    if (sortMode === 'oldest') {
      return sortByStatusThenDate(list, true);
    }

    // ⭐ Mặc định: luôn xếp theo Quá hạn -> Đang xử lý -> Hoàn thành (hoàn thành tự động xuống dưới)
    return sortByStatusThenDate(list, false);
  }, [dispatches, filters, pvtList]);

  useEffect(() => {
    setSelectedIds([]);
  }, [filters]);

  // ============================================
  // SELECTION HANDLERS
  // ============================================
  const toggleSelectRow = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    setSelectedIds(prev =>
      prev.length === filteredDispatches.length
        ? []
        : filteredDispatches.map(d => d.id)
    );
  };

  const selectedDispatches = useMemo(
    () => dispatches.filter(d => selectedIds.includes(d.id)),
    [dispatches, selectedIds]
  );

  const completableSelected = useMemo(
    () => selectedDispatches.filter(d => d.trangThai !== 'HOAN_THANH'),
    [selectedDispatches]
  );

  const canBulkComplete = completableSelected.length > 0;

  // ============================================
  // BULK ACTIONS
  // ============================================
  const handleBulkComplete = async () => {
    if (!canBulkComplete) return;
    const ids = completableSelected.map(d => d.id);
    const confirmed = window.confirm(
      `Xác nhận đánh dấu HOÀN THÀNH ${ids.length} công văn?`
    );
    if (!confirmed) return;

    let ok = 0;
    for (const id of ids) {
      try {
        const res = await apiClient.markComplete(id);
        if (res?.success) ok++;
      } catch (err) {
        console.error('Lỗi hoàn thành:', id, err);
      }
    }
    showToast(`Đã hoàn thành ${ok}/${ids.length} công văn`, 'success');
    setSelectedIds([]);
    reload();
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const confirmed = window.confirm(
      `Xác nhận XÓA ${selectedIds.length} công văn? Hành động không thể hoàn tác.`
    );
    if (!confirmed) return;

    let ok = 0;
    for (const id of selectedIds) {
      try {
        const success = await apiClient.deleteDispatch(id);
        if (success) ok++;
      } catch (err) {
        console.error('Lỗi xóa:', id, err);
      }
    }
    showToast(`Đã xóa ${ok}/${selectedIds.length} công văn`, 'success');
    setSelectedIds([]);
    reload();
  };

  const handleEditSingle = () => {
    if (selectedIds.length !== 1) return;
    const target = dispatches.find(d => d.id === selectedIds[0]);
    if (!target) return;
    setDispatchToEdit(target);
    setIsAddEditModalOpen(true);
  };

  const handleCloseEditModal = () => {
    setIsAddEditModalOpen(false);
    setSelectedIds([]);
    reload();
  };

  // ============================================
  // VIEW FILE TRỰC TIẾP
  // ============================================
  const handleViewFiles = async (d: Dispatch) => {
    try {
      const items = await apiClient.getAttachments(d.id);
      if (!items || items.length === 0) {
        showToast('Không có file đính kèm', 'info');
        return;
      }
      const first = items[0];
      await apiClient.downloadAttachment(first.id);
    } catch (err: any) {
      console.error('Lỗi xem file:', err);
      showToast(err?.message || 'Không mở được file', 'error');
    }
  };

  // ⭐ Handler mở detail — phân loại chuyên đề vs công văn
  const handleOpenDetail = (d: Dispatch) => {
    if (isChuyenDe(d)) {
      setChuyenDeDetail(d);
    } else {
      setDetailDispatch(d);
    }
  };

  // ⭐ Handler xóa — phân loại chuyên đề vs công văn
  const handleDeleteItem = async (d: Dispatch) => {
    const isCD = isChuyenDe(d);
    const label = isCD ? 'chuyên đề' : 'công văn';
    const confirmed = window.confirm(
      `Xác nhận xóa ${label} "${d.soCongVan}"?\n\nHành động này không thể hoàn tác.`
    );
    if (!confirmed) return;

    try {
      const ok = await apiClient.deleteDispatch(d.id);
      if (ok) {
        showToast(`Đã xóa ${label} ${d.soCongVan}`, 'success');
        if (detailDispatch?.id === d.id) setDetailDispatch(null);
        if (chuyenDeDetail?.id === d.id) setChuyenDeDetail(null);
        reload();
      } else {
        showToast(`Không thể xóa ${label}`, 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Lỗi', 'error');
    }
  };

  const handleHardDeleteChuyenDe = async (chuyenDe: Dispatch) => {
    try {
      const ok = await apiClient.hardDeleteDispatch(chuyenDe.id);

      if (ok) {
        showToast(
          `🗑️ Đã xóa vĩnh viễn chuyên đề "${chuyenDe.soCongVan}"`,
          'success'
        );

        if (chuyenDeDetail?.id === chuyenDe.id) setChuyenDeDetail(null);
        if (chuyenDeToEdit?.id === chuyenDe.id) setChuyenDeToEdit(null);
        setIsChuyenDeModalOpen(false);

        reload();
      } else {
        showToast('Không thể xóa chuyên đề', 'error');
        throw new Error('Không thể xóa chuyên đề');
      }
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi xóa chuyên đề', 'error');
      throw err;
    }
  };

  // ⭐ Đếm số chuyên đề trong kết quả
  const chuyenDeCount = useMemo(
    () => filteredDispatches.filter(d => isChuyenDe(d)).length,
    [filteredDispatches]
  );

  // ============================================
  // RENDER
  // ============================================
  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      <Header />

      <main className="flex-1 max-w-[1680px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5 pb-24 sm:pb-5">
        {/* ⭐ Mobile sticky toolbar */}
        <div className="lg:hidden sticky top-0 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2 bg-slate-100/95 backdrop-blur-md border-b border-slate-200 mb-3 flex items-center gap-2" />

        <div className="w-full space-y-3 sm:space-y-5">
          {/* ═══ HEADER BẢNG CÔNG VĂN ═══ */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white rounded-2xl px-4 sm:px-5 py-3 sm:py-4 border border-slate-200 shadow-xs">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                Tất cả công văn
              </h1>
              <span className="shrink-0 text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                {filteredDispatches.length}
              </span>
            </div>

            {/* Actions — chỉ hiện từ sm */}
            <div className="hidden sm:flex items-center gap-2 shrink-0 flex-wrap">
              {selectedIds.length > 0 && (
                <>
                  <button
                    onClick={() => {
                      const picked = filteredDispatches.filter(d => selectedIds.includes(d.id));
                      exportDispatchesToExcel(
                        picked,
                        DEFAULT_COLUMNS,
                        'THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN',
                        departments,
                        'TheoDoi_CongVan_DaChon'
                      );
                      showToast(`Đã xuất ${picked.length} văn bản đã chọn ra file Excel`);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Xuất đã chọn ({selectedIds.length})
                  </button>
                  <button
                    onClick={() => setSelectedIds([])}
                    className="inline-flex items-center h-9 px-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                  >
                    Bỏ chọn
                  </button>
                </>
              )}

              <button
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Nhập Excel
              </button>

              <button
                onClick={() => {
                  exportDispatchesToExcel(
                    filteredDispatches,
                    DEFAULT_COLUMNS,
                    'THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN',
                    departments
                  );
                  showToast(`Đã xuất ${filteredDispatches.length} văn bản ra file Excel`);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Xuất tất cả
              </button>

              <button
                onClick={() => {
                  setChuyenDeToEdit(null);
                  setIsChuyenDeModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tạo chuyên đề
              </button>

              <button
                onClick={() => { setDispatchToEdit(null); setIsAddEditModalOpen(true); }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white rounded-lg shadow-sm hover:shadow transition cursor-pointer active:scale-95"
                style={{ backgroundColor: '#B71C1C' }}
              >
                <Plus className="w-3.5 h-3.5" />
                Tạo công văn
              </button>
            </div>
          </div>

          {/* ═══ FILTER ═══ */}
          <VtFilterBar
            filters={filters}
            onChange={setFilters}
            pvtList={pvtList}
            deptList={deptList}
            totalResults={filteredDispatches.length}
            chuyenDeCount={chuyenDeCount}
            dispatches={dispatches}
          />

          {/* ═══ BẢNG / CARD LIST — responsive ═══ */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {/* Desktop / Tablet: table */}
            <div className="hidden md:block">
              <PublicDesktopTable
                dispatches={filteredDispatches}
                currentPage={1}
                pageSize={filteredDispatches.length || 20}
                selectedPvtId={null}
                onSelectDispatch={handleOpenDetail}
                onViewFiles={handleViewFiles}
                selectedIds={selectedIds}
                onToggleSelectRow={(id) =>
                  setSelectedIds(prev =>
                    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
                  )
                }
                onToggleSelectAll={() =>
                  setSelectedIds(prev =>
                    prev.length === filteredDispatches.length
                      ? []
                      : filteredDispatches.map(d => d.id)
                  )
                }
              />
            </div>

            {/* Mobile: card list */}
            <div className="md:hidden">
              <PublicMobileCardList
                dispatches={filteredDispatches}
                onSelectDispatch={handleOpenDetail}
                onViewFiles={handleViewFiles}
                selectedIds={selectedIds}
                onToggleSelectRow={(id) =>
                  setSelectedIds(prev =>
                    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
                  )
                }
              />
            </div>
          </div>
        </div>
      </main>

      {/* ⭐ FAB cho mobile */}
      <MobileFab
        onCreateCongVan={() => {
          setDispatchToEdit(null);
          setIsAddEditModalOpen(true);
        }}
        onCreateChuyenDe={() => {
          setChuyenDeToEdit(null);
          setIsChuyenDeModalOpen(true);
        }}
        onImport={() => setIsImportModalOpen(true)}
        selectedCount={selectedIds.length}
        onExportSelected={() => {
          const picked = filteredDispatches.filter(d => selectedIds.includes(d.id));
          exportDispatchesToExcel(
            picked,
            DEFAULT_COLUMNS,
            'THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN',
            departments,
            'TheoDoi_CongVan_DaChon'
          );
          showToast(`Đã xuất ${picked.length} văn bản đã chọn ra file Excel`);
        }}
        onExport={() =>
          exportDispatchesToExcel(
            filteredDispatches,
            DEFAULT_COLUMNS,
            'THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN',
            departments
          )
        }
      />

      {/* ═══ MODALS ═══ */}
      <AssignTpModal
        isOpen={isAssignTpDirectOpen}
        onClose={() => setIsAssignTpDirectOpen(false)}
        dispatch={dispatchToAssign}
        tpList={allUsers.filter(u => u.role === 'TRUONG_PHONG')}
        currentPvt={null}
        onAssign={async data => {
          if (!dispatchToAssign) return;
          try {
            const res = await apiClient.assignToTps(dispatchToAssign.id, {
              tps: [{
                tpId: data.tpId,
                tpName: data.tpName,
                roomCode: allUsers.find(u => u.id === data.tpId)?.roomCode || '',
                isPrimary: true,
              }],
              pvtChiDao: data.pvtChiDao || undefined,
              hanBaoCaoXuLy: data.hanBaoCaoXuLy || undefined,
            });
            if (res) {
              showToast(`Đã giao trực tiếp cho ${data.tpName}`);
              setIsAssignTpDirectOpen(false);
              setDispatchToAssign(null);
              reload();
            } else {
              showToast('Không thể giao TP', 'error');
            }
          } catch (err: any) {
            showToast(err.message || 'Lỗi', 'error');
          }
        }}
      />

      <AssignPvtModal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        dispatch={dispatchToAssign}
        pvtList={pvtList}
        onAssign={async data => {
          if (!dispatchToAssign) return;
          const targetPvt = pvtList.find(p => p.id === data.pvtId);
          const updated = await apiClient.assignToPvts(dispatchToAssign.id, {
            pvts: [{
              pvtId: data.pvtId,
              pvtName: data.pvtName,
              roomCode: targetPvt?.roomCode || '',
              isPrimary: true,
            }],
            vtChiDao: data.vtChiDao,
            hanBaoCaoXuLy: data.hanBaoCaoXuLy,
            mucDoKhan: data.mucDoKhan,
          });
          if (updated) {
            showToast(`Đã giao công văn ${updated.soCongVan} cho ${data.pvtName}`);
            reload();
          }
        }}
      />

      <DispatchModal
        isOpen={isAddEditModalOpen}
        onClose={handleCloseEditModal}
        dispatchToEdit={dispatchToEdit}
        columns={DEFAULT_COLUMNS}
        onSave={async (formData: any) => {
          try {
            const { __attachments, __assignPvt, __assignTp, ...dispatchData } = formData;

            if (dispatchToEdit) {
              const updated = await apiClient.updateDispatch(dispatchToEdit.id, dispatchData);
              if (updated) {
                if (__assignPvt) {
                  try {
                    await apiClient.assignToPvts(dispatchToEdit.id, { pvts: [__assignPvt] });
                  } catch (err) {
                    console.error('Lỗi cập nhật PVT:', err);
                  }
                }
                if (__assignTp) {
                  try {
                    await apiClient.assignToTps(dispatchToEdit.id, { tps: [__assignTp] });
                  } catch (err) {
                    console.error('Lỗi cập nhật TP:', err);
                  }
                }
                showToast('Đã cập nhật công việc');
              } else {
                showToast('Lỗi cập nhật', 'error');
              }
            } else {
              const created = await apiClient.createDispatch(dispatchData);
              if (!created) {
                showToast('Lỗi tạo công việc', 'error');
                return;
              }

              if (__assignPvt) {
                try {
                  await apiClient.assignToPvts(created.id, { pvts: [__assignPvt] });
                } catch (err) {
                  console.error('Lỗi phân công PVT:', err);
                }
              }

              if (__assignTp) {
                try {
                  await apiClient.assignToTps(created.id, { tps: [__assignTp] });
                } catch (err) {
                  console.error('Lỗi phân công TP:', err);
                }
              }

              const fileList = (__attachments || []) as any[];
              if (fileList.length > 0) {
                let uploadedCount = 0;
                for (const fileItem of fileList) {
                  if (fileItem.file instanceof File) {
                    const res = await apiClient.uploadAttachment(
                      created.id,
                      fileItem.file,
                      fileItem.fileCategory || 'ORIGINAL'
                    );
                    if (res.success) uploadedCount++;
                  }
                }
                if (uploadedCount > 0) {
                  showToast(`Đã tạo công việc và upload ${uploadedCount} file`, 'success');
                } else {
                  showToast('Đã tạo công việc mới', 'success');
                }
              } else {
                showToast('Đã tạo công việc mới', 'success');
              }
            }
          } catch (err: any) {
            showToast(err.message || 'Lỗi', 'error');
            throw err;
          }
        }}
      />

      {/* Drawer công văn thường */}
      <DispatchDetailDrawer
        dispatch={detailDispatch}
        onClose={() => setDetailDispatch(null)}
        columns={DEFAULT_COLUMNS}
        canEdit={true}
        onUpdate={async (id, updates) => {
          await apiClient.updateDispatch(id, updates);
          reload();
        }}
        onMarkComplete={async (d) => {
          const res = await apiClient.markComplete(d.id);
          if (!res?.success) throw new Error(res?.message || 'Lỗi');
          setDetailDispatch(prev => prev ? { ...prev, trangThai: 'HOAN_THANH', tienDo: 100 } : prev);
          reload();
        }}
        onDelete={async (d) => {
          const ok = await apiClient.deleteDispatch(d.id);
          if (!ok) throw new Error('Không thể xoá công văn');
          setDetailDispatch(null);
          reload();
        }}
      />

      <VtPvtDetailDrawer
        pvtStat={pvtDetailStat}
        allDispatches={dispatches}
        onClose={() => setPvtDetailStat(null)}
        onViewDispatch={d => {
          setPvtDetailStat(null);
          handleOpenDetail(d);
        }}
      />

      {/* ⭐ Toast */}
      {toast && (
        <div className="fixed z-[100] bottom-20 left-1/2 -translate-x-1/2 sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0 px-4 w-[calc(100%-2rem)] sm:w-auto max-w-sm">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold border ${
              toast.type === 'success'
                ? 'bg-slate-900 text-white border-slate-700'
                : toast.type === 'error'
                  ? 'bg-rose-900 text-white border-rose-700'
                  : 'bg-amber-900 text-white border-amber-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="flex-1">{toast.message}</span>
          </div>
        </div>
      )}

      {/* ⭐ MODAL CHUYÊN ĐỀ */}
      <ChuyenDeModal
        isOpen={isChuyenDeModalOpen}
        onClose={() => {
          setIsChuyenDeModalOpen(false);
          setChuyenDeToEdit(null);
        }}
        chuyenDeToEdit={chuyenDeToEdit}
        onSaved={() => {
          reload();
        }}
        onDelete={handleHardDeleteChuyenDe}
        onSave={async (formData: any) => {
          try {
            const { __attachments, __assignPvt, __assignTp, ...dispatchData } = formData;
            let createdId = chuyenDeToEdit?.id;

            if (chuyenDeToEdit) {
              const updated = await apiClient.updateDispatch(chuyenDeToEdit.id, dispatchData);
              if (!updated) {
                showToast('Lỗi cập nhật chuyên đề', 'error');
                return false;
              }
            } else {
              const created = await apiClient.createDispatch(dispatchData);
              if (!created) {
                showToast('Lỗi tạo chuyên đề', 'error');
                return false;
              }
              createdId = created.id;

              if (Array.isArray(__attachments) && __attachments.length > 0) {
                for (const item of __attachments) {
                  if (item?.file instanceof File) {
                    await apiClient.uploadAttachment(
                      created.id,
                      item.file,
                      item.fileCategory || 'ORIGINAL'
                    );
                  }
                }
              }
            }

            if (__assignPvt && createdId) {
              try {
                await apiClient.assignToPvts(createdId, { pvts: [__assignPvt] });
              } catch (err) {
                console.error('Lỗi phân công PVT:', err);
              }
            }

            if (__assignTp && createdId) {
              try {
                await apiClient.assignToTps(createdId, { tps: [__assignTp] });
              } catch (err) {
                console.error('Lỗi phân công TP:', err);
              }
            }

            showToast(
              chuyenDeToEdit ? 'Đã cập nhật chuyên đề' : 'Đã tạo chuyên đề mới',
              'success'
            );
            return true;
          } catch (err: any) {
            showToast(err?.message || 'Lỗi lưu chuyên đề', 'error');
            return false;
          }
        }}
      />

      {/* DRAWER CHI TIẾT CHUYÊN ĐỀ */}
      <ChuyenDeDrawer
        chuyenDe={chuyenDeDetail}
        onClose={() => setChuyenDeDetail(null)}
        canEdit={true}
        onUpdate={async (id, updates) => {
          await apiClient.updateDispatch(id, updates);
          reload();
        }}
        onDelete={async (cd) => {
          const ok = await apiClient.hardDeleteDispatch(cd.id);
          if (!ok) throw new Error('Không thể xoá chuyên đề');
          setChuyenDeDetail(null);
          reload();
        }}
      />

      {/* MODAL NHẬP EXCEL TỪ MẪU CHUẨN 11 CỘT */}
      <ExcelImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        existingDispatches={dispatches}
        columns={DEFAULT_COLUMNS}
        onCommitImport={async (analysis, strategy, itemActions) => {
          try {
            showToast('Đang nhập và đồng bộ dữ liệu Excel với CSDL...', 'info');
            const res = await commitExcelImportWithDbSync(
              analysis,
              strategy,
              itemActions,
              allUsers,
              departments
            );
            await reload();
            showToast(
              `Nhập Excel hoàn tất: +${res.created} mới, ${res.updated} cập nhật${res.failed > 0 ? `, ${res.failed} lỗi` : ''}`,
              res.failed > 0 ? 'info' : 'success'
            );
          } catch (err: any) {
            showToast(err?.message || 'Lỗi nhập dữ liệu Excel', 'error');
          }
        }}
      />
    </div>
  );
};

export default VienTruongDashboard;