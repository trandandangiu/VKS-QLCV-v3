// src/pages/AdminDashboard.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { Header } from '../components/Header';
import { PublicDesktopTable } from '../components/public/PublicDesktopTable';
import { PublicMobileCardList } from '../components/vt/PublicMobileCardList';
import { VtFilterBar } from '../components/vt/VtFilterBar';
import { VtFilters, DEFAULT_VT_FILTERS } from '../types/vt';
import { ChuyenDeModal } from '../components/chuyende/ChuyenDeModal';
import { ChuyenDeDrawer } from '../components/chuyende/ChuyenDeDrawer';
import { ExcelImportModal } from '../components/ExcelImportModal';
import { DispatchModal } from '../components/DispatchModal';
import { DispatchDetailDrawer } from '../components/DispatchDetailDrawer';
import { ConfirmModal } from '../components/ConfirmModal';
import { DatabaseBrowser } from '../components/admin/DatabaseBrowser';
import { AdminDepartments } from '../components/admin/AdminDepartments';
import { AdminDashboardHome } from '../components/admin/AdminDashboardHome';
import { AdminAuditLogs } from '../components/admin/AdminAuditLogs';
import { AdminSessions } from '../components/admin/AdminSessions';
import { AdminUsersManager } from '../components/admin/AdminUsersManager';
import { AdminRolesPermissions } from '../components/admin/AdminRolesPermissions';
import { AdminStatsView } from '../components/admin/AdminStatsView';
import { useDispatches } from '../hooks/useDispatches';
import { apiClient } from '../services/apiClient';
import { API_BASE } from '../config/env';
import {
  exportDispatchesToExcel,
  resolveDispatchStatus,
  commitExcelImportWithDbSync,
} from '../services/excelService';
import { isChuyenDe } from '../utils/chuyenDe';
import { toISODateOnly } from '../utils/format';
import { Dispatch } from '../types/dispatch';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Users,
  Building,
  ShieldCheck,
  BarChart3,
  Database,
  History,
  Activity,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Upload,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Menu,
  X,
} from 'lucide-react';

type AdminTab =
  | 'dashboard'
  | 'tab-dispatches'
  | 'tab-users'
  | 'departments'
  | 'roles'
  | 'stats'
  | 'system';

type SystemSubTab = 'database' | 'audit-logs' | 'sessions';

export const AdminDashboard: React.FC = () => {
  const { allUsers, reloadUsers } = useAuth();
  const {
    dispatches,
    columns,
    selectedIds,
    setSelectedIds,
    toggleSelectRow,
    addDispatch,
    updateDispatch,
    deleteDispatch,
    reload: reloadDispatches,
  } = useDispatches({ includeDeleted: false });

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [systemSubTab, setSystemSubTab] = useState<SystemSubTab>('database');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Departments from API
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

  // Filters for Dispatches (đồng bộ 100% với trang Người dùng)
  const [vtFilters, setVtFilters] = useState<VtFilters>(DEFAULT_VT_FILTERS);

  // Modals & Drawers
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [dispatchToEdit, setDispatchToEdit] = useState<Dispatch | null>(null);
  const [detailDispatch, setDetailDispatch] = useState<Dispatch | null>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkDeleteHard, setBulkDeleteHard] = useState(false);
  const [chuyenDeDetail, setChuyenDeDetail] = useState<Dispatch | null>(null);
  const [isChuyenDeModalOpen, setIsChuyenDeModalOpen] = useState(false);
  const [chuyenDeToEdit, setChuyenDeToEdit] = useState<Dispatch | null>(null);

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'info' | 'error' | 'warning';
  } | null>(null);

  const showToast = (
    message: string,
    type: 'success' | 'info' | 'error' | 'warning' = 'success'
  ) => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const requestConfirm = (opts: {
    title: string;
    message: string;
    confirmText?: string;
    onConfirm: () => void | Promise<void>;
  }) => {
    setConfirmModal({
      isOpen: true,
      title: opts.title,
      message: opts.message,
      confirmText: opts.confirmText || 'Xác nhận',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        await opts.onConfirm();
      },
    });
  };

  // Handle navigation from AdminDashboardHome cards
  const handleHomeNavigate = (mod: string) => {
    if (mod === 'audit-logs') {
      setActiveTab('system');
      setSystemSubTab('audit-logs');
    } else if (mod === 'sessions') {
      setActiveTab('system');
      setSystemSubTab('sessions');
    } else if (mod === 'database-tables') {
      setActiveTab('system');
      setSystemSubTab('database');
    } else if (
      mod === 'dashboard' ||
      mod === 'tab-dispatches' ||
      mod === 'tab-users' ||
      mod === 'departments' ||
      mod === 'roles' ||
      mod === 'stats'
    ) {
      setActiveTab(mod);
    }
  };

  const pvtList = useMemo(
    () => allUsers.filter(u => u.role === 'PHO_VIEN_TRUONG'),
    [allUsers]
  );

  // Lọc cứng + Sắp xếp chuẩn Quá hạn -> Sắp đến hạn -> Đang xử lý -> Hoàn thành
  const visibleDispatches = useMemo(() => {
    const baseList = dispatches.filter(d => {
      if (!d) return false;
      if (vtFilters.loaiVanBan === 'CONG_VAN' && isChuyenDe(d)) return false;
      if (vtFilters.loaiVanBan === 'CHUYEN_DE' && !isChuyenDe(d)) return false;

      if (vtFilters.searchQuery.trim()) {
        const q = vtFilters.searchQuery.toLowerCase();
        const match =
          (d.soCongVan || '').toLowerCase().includes(q) ||
          (d.tenCongVan || '').toLowerCase().includes(q) ||
          (d.donViBanHanh || '').toLowerCase().includes(q) ||
          (d.assignedPvtName || '').toLowerCase().includes(q) ||
          (d.assignedTpName || '').toLowerCase().includes(q);
        if (!match) return false;
      }

      if (vtFilters.pvtIds.length > 0) {
        const matchPvt = vtFilters.pvtIds.some(id => {
          const pvt = pvtList.find(p => p.id === id);
          return (
            d.assignedPvtId === id ||
            (Array.isArray((d as any).dispatchPvts) &&
              (d as any).dispatchPvts.some((p: any) => p.pvtId === id)) ||
            (pvt && d.assignedPvtName === pvt.fullName)
          );
        });
        if (!matchPvt) return false;
      }

      if (vtFilters.status !== 'ALL' && resolveDispatchStatus(d) !== vtFilters.status) {
        return false;
      }

      if (vtFilters.dateFrom || vtFilters.dateTo) {
        const dateStr = toISODateOnly(
          d.ngayGui || d.ngayPhatHanh || (d as any).ngayVanBan || d.createdAt
        );
        if (vtFilters.dateFrom && dateStr < vtFilters.dateFrom) return false;
        if (vtFilters.dateTo && dateStr > vtFilters.dateTo) return false;
      }

      if (vtFilters.year && vtFilters.year !== 'ALL') {
        const rawDate = (d as any).ngayVanBan || d.ngayGui || d.ngayPhatHanh || d.createdAt || '';
        const yMatch = String(rawDate).match(/^(\d{4})/);
        if (!yMatch || yMatch[1] !== vtFilters.year) return false;
      }

      return true;
    });

    const getStatusRank = (d: Dispatch): number => {
      const st = resolveDispatchStatus(d);
      if (st === 'QUA_HAN') return 1;
      if (st === 'SAP_DEN_HAN') return 2;
      if (st === 'HOAN_THANH') return 4;
      return 3;
    };

    const sortByStatusThenDate = (arr: Dispatch[], oldestFirst = false): Dispatch[] =>
      arr.slice().sort((a, b) => {
        const ra = getStatusRank(a);
        const rb = getStatusRank(b);
        if (ra !== rb) return ra - rb;
        const da = new Date(a.ngayGui || a.ngayPhatHanh || 0).getTime();
        const db = new Date(b.ngayGui || b.ngayPhatHanh || 0).getTime();
        return oldestFirst ? da - db : db - da;
      });

    const sortMode = vtFilters.sortMode || 'newest';
    const extractSortValue = (mode: string, prefix: string): string | null => {
      if (!mode.startsWith(prefix)) return null;
      const rest = mode.substring(prefix.length);
      if (rest.startsWith('asc_')) return rest.substring(4);
      if (rest.startsWith('desc_')) return rest.substring(5);
      return null;
    };
    const isDesc = sortMode.includes('_desc_');

    const loaiVbValue = extractSortValue(sortMode, 'sort_loai_vb_');
    if (loaiVbValue !== null) {
      const target = loaiVbValue.toLowerCase();
      return sortByStatusThenDate(
        baseList.filter(d => ((d as any).loaiCongVan || '').toLowerCase() === target),
        !isDesc
      );
    }

    const donViValue = extractSortValue(sortMode, 'sort_don_vi_');
    if (donViValue !== null) {
      const target = donViValue.toLowerCase();
      return sortByStatusThenDate(
        baseList.filter(d => (d.donViBanHanh || '').toLowerCase() === target),
        !isDesc
      );
    }

    const pvtValue = extractSortValue(sortMode, 'sort_pvt_');
    if (pvtValue !== null) {
      const target = pvtValue.toLowerCase();
      return sortByStatusThenDate(
        baseList.filter(
          d =>
            (d.assignedPvtId || '').toLowerCase() === target ||
            (Array.isArray((d as any).dispatchPvts) &&
              (d as any).dispatchPvts.some((p: any) => (p.pvtId || '').toLowerCase() === target))
        ),
        !isDesc
      );
    }

    if (sortMode === 'sort_status_overdue_first') {
      return sortByStatusThenDate(
        baseList.filter(d => resolveDispatchStatus(d) === 'QUA_HAN'),
        false
      );
    }
    if (sortMode === 'sort_status_in_progress') {
      return sortByStatusThenDate(
        baseList.filter(d => {
          const st = resolveDispatchStatus(d);
          return st !== 'QUA_HAN' && st !== 'HOAN_THANH';
        }),
        false
      );
    }
    if (sortMode === 'sort_status_completed_last') {
      return sortByStatusThenDate(
        baseList.filter(d => resolveDispatchStatus(d) === 'HOAN_THANH'),
        false
      );
    }

    return sortByStatusThenDate(baseList, sortMode === 'oldest');
  }, [dispatches, vtFilters, pvtList]);

  // Dispatch CRUD Handlers
  const handleOpenDetail = (d: Dispatch) => {
    if (isChuyenDe(d)) setChuyenDeDetail(d);
    else setDetailDispatch(d);
  };

  const handleEditDispatch = (d: Dispatch) => {
    if (isChuyenDe(d)) {
      setChuyenDeToEdit(d);
      setIsChuyenDeModalOpen(true);
    } else {
      setDispatchToEdit(d);
      setIsDispatchModalOpen(true);
    }
  };

  const handleDeleteDispatch = (d: Dispatch) => {
    const label = isChuyenDe(d) ? 'chuyên đề' : 'công văn';
    requestConfirm({
      title: `Xác nhận xóa ${label}`,
      message: `Bạn có chắc chắn muốn xóa ${label} "${d.soCongVan || d.tenCongVan}"?`,
      confirmText: 'Xóa',
      onConfirm: async () => {
        const ok = await deleteDispatch(d.id);
        if (ok) {
          showToast(`Đã xóa ${label} "${d.soCongVan}"`);
          if (detailDispatch?.id === d.id) setDetailDispatch(null);
          if (chuyenDeDetail?.id === d.id) setChuyenDeDetail(null);
          reloadDispatches();
        } else {
          showToast(`Không thể xóa ${label}`, 'error');
        }
      },
    });
  };

  const handleViewFiles = async (d: Dispatch) => {
    try {
      const items = await apiClient.getAttachments(d.id);
      if (!items || items.length === 0) {
        showToast('Không có file đính kèm', 'info');
        return;
      }
      await apiClient.downloadAttachment(items[0].id);
    } catch (err: any) {
      showToast(err?.message || 'Không mở được file', 'error');
    }
  };

  const handleSaveDispatchForm = async (formData: any): Promise<boolean> => {
    try {
      const { __attachments, __assignPvt, __assignTp, ...dispatchData } = formData;

      if (dispatchToEdit) {
        const updated = await apiClient.updateDispatch(dispatchToEdit.id, dispatchData);
        if (!updated) {
          showToast('Không thể cập nhật văn bản', 'error');
          return false;
        }
        const assignErrors: string[] = [];
        if (__assignPvt) {
          try {
            await apiClient.assignToPvts(dispatchToEdit.id, { pvts: [__assignPvt] });
          } catch (err: any) {
            console.error('Lỗi cập nhật PVT:', err);
            assignErrors.push(err?.message || 'Không thể cập nhật PVT');
          }
        }
        if (__assignTp) {
          try {
            await apiClient.assignToTps(dispatchToEdit.id, { tps: [__assignTp] });
          } catch (err: any) {
            console.error('Lỗi cập nhật TP:', err);
            assignErrors.push(err?.message || 'Không thể cập nhật Đơn vị thực hiện');
          }
        }
        if (Array.isArray(__attachments)) {
          for (const item of __attachments) {
            if (item?.file instanceof File) {
              await apiClient
                .uploadAttachment(dispatchToEdit.id, item.file, item.fileCategory || 'ORIGINAL', item.description)
                .catch(console.error);
            }
          }
        }
        await reloadDispatches();
        if (assignErrors.length > 0) {
          showToast(`Đã lưu nội dung nhưng lỗi phân công: ${assignErrors.join('; ')}`, 'warning');
        } else {
          showToast('Đã cập nhật văn bản thành công');
        }
        return true;
      }

      const ok = await addDispatch(formData);
      if (ok) {
        await reloadDispatches();
        showToast('Đã tạo văn bản mới thành công');
      } else {
        showToast('Không thể tạo văn bản mới', 'error');
      }
      return ok;
    } catch (err: any) {
      showToast(err?.message || 'Có lỗi xảy ra khi lưu văn bản', 'error');
      throw err;
    }
  };

  // 7 Mục Sidebar cốt lõi, gọn gàng
  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ElementType;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { id: 'tab-dispatches', label: 'Quản lý Công văn', icon: FileSpreadsheet, badge: dispatches.length },
    { id: 'tab-users', label: 'Quản lý Người dùng', icon: Users, badge: allUsers.length },
    { id: 'departments', label: 'Phòng ban', icon: Building, badge: departments.length },
    { id: 'roles', label: 'Vai trò & Phân quyền', icon: ShieldCheck },
    { id: 'stats', label: 'Thống kê & Tiến độ', icon: BarChart3 },
    { id: 'system', label: 'Hệ thống & Nhật ký', icon: Database },
  ];

  const renderSidebarNav = (isMobile = false) => (
    <nav className="p-3 space-y-1">
      {navItems.map(item => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              if (isMobile) setIsMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              active
                ? 'text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
            style={active ? { backgroundColor: '#B71C1C' } : undefined}
            title={!isSidebarOpen && !isMobile ? item.label : undefined}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-slate-500'}`} />
            {(isSidebarOpen || isMobile) && (
              <>
                <span className="flex-1 text-left truncate">{item.label}</span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      <Header />

      {/* Mobile Top Bar */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between sticky top-0 z-30">
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          Menu Quản trị
        </button>
        <span className="text-xs font-bold text-red-800">
          {navItems.find(i => i.id === activeTab)?.label}
        </span>
      </div>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex">
          <div className="w-72 bg-white h-full shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-black uppercase text-red-800 tracking-wider">
                Quản trị Hệ thống
              </span>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderSidebarNav(true)}</div>
          </div>
          <div className="flex-1" onClick={() => setIsMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Layout */}
      <div className="flex-1 flex max-w-[1760px] w-full mx-auto">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex flex-col bg-white border-r border-slate-200 transition-all duration-200 shrink-0 ${
            isSidebarOpen ? 'w-64' : 'w-16'
          }`}
        >
          <div className="px-3.5 py-3 border-b border-slate-100 flex items-center justify-between">
            {isSidebarOpen && (
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Bảng điều khiển Admin
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsSidebarOpen(prev => !prev)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer mx-auto lg:mx-0"
              title={isSidebarOpen ? 'Thu gọn menu' : 'Mở rộng menu'}
            >
              {isSidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">{renderSidebarNav(false)}</div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-3 sm:p-6 pb-24 lg:pb-6">
          {/* 1. DASHBOARD HOME */}
          {activeTab === 'dashboard' && (
            <AdminDashboardHome onNavigate={handleHomeNavigate} />
          )}

          {/* 2. DISPATCHES MANAGEMENT */}
          {activeTab === 'tab-dispatches' && (
            <div className="space-y-4 animate-fadeIn">
              {/* Top Action Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl px-4 sm:px-5 py-3.5 border border-slate-200 shadow-xs">
                <div className="flex items-baseline gap-2.5">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900">
                    Quản lý Công văn & Chuyên đề
                  </h1>
                  <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    {visibleDispatches.length} / {dispatches.length}
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {selectedIds.filter(id => visibleDispatches.some(d => d.id === id)).length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const picked = visibleDispatches.filter(d => selectedIds.includes(d.id));
                          exportDispatchesToExcel(
                            picked,
                            columns,
                            'THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN',
                            departments,
                            'TheoDoi_CongVan_DaChon'
                          );
                          showToast(`Đã xuất ${picked.length} văn bản đã chọn ra Excel`);
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Xuất đã chọn ({selectedIds.filter(id => visibleDispatches.some(d => d.id === id)).length})
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setBulkDeleteHard(false);
                          setIsBulkDeleteModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Xóa đã chọn ({selectedIds.filter(id => visibleDispatches.some(d => d.id === id)).length})
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="inline-flex items-center gap-1 h-9 px-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                        title="Bỏ chọn tất cả"
                      >
                        <X className="w-3.5 h-3.5" />
                        Bỏ chọn
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsImportModalOpen(true)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Nhập Excel
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      exportDispatchesToExcel(
                        visibleDispatches,
                        columns,
                        'THEO DÕI TIẾN ĐỘ XỬ LÝ CÔNG VĂN',
                        departments
                      );
                      showToast(`Đã xuất ${visibleDispatches.length} văn bản ra Excel theo mẫu chuẩn`);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Xuất tất cả
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setChuyenDeToEdit(null);
                      setIsChuyenDeModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tạo chuyên đề
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDispatchToEdit(null);
                      setIsDispatchModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold text-white rounded-lg shadow-xs transition cursor-pointer hover:opacity-95"
                    style={{ backgroundColor: '#B71C1C' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tạo công văn
                  </button>

                  <button
                    type="button"
                    onClick={reloadDispatches}
                    title="Tải lại danh sách"
                    className="inline-flex items-center justify-center h-9 w-9 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Filter Bar (đồng bộ 100% với trang người dùng — lọc cứng) */}
              <VtFilterBar
                filters={vtFilters}
                onChange={setVtFilters}
                pvtList={pvtList}
                totalResults={visibleDispatches.length}
                chuyenDeCount={visibleDispatches.filter(d => isChuyenDe(d)).length}
                dispatches={dispatches}
              />

              {/* Table / Mobile Cards */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="hidden md:block">
                  <PublicDesktopTable
                    dispatches={visibleDispatches}
                    currentPage={1}
                    pageSize={visibleDispatches.length || 20}
                    selectedPvtId={null}
                    onSelectDispatch={handleOpenDetail}
                    onViewFiles={handleViewFiles}
                    onEdit={handleEditDispatch}
                    onDelete={handleDeleteDispatch}
                    selectedIds={selectedIds}
                    onToggleSelectRow={toggleSelectRow}
                    onToggleSelectAll={() => {
                      const visibleIds = visibleDispatches.map(d => d.id);
                      const allSelected =
                        visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id));
                      setSelectedIds(allSelected ? [] : visibleIds);
                    }}
                  />
                </div>
                <div className="md:hidden">
                  <PublicMobileCardList
                    dispatches={visibleDispatches}
                    onSelectDispatch={handleOpenDetail}
                    onViewFiles={handleViewFiles}
                    selectedIds={selectedIds}
                    onToggleSelectRow={toggleSelectRow}
                    onEdit={handleEditDispatch}
                    onDelete={handleDeleteDispatch}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3. USERS MANAGEMENT */}
          {activeTab === 'tab-users' && (
            <AdminUsersManager
              allUsers={allUsers}
              departments={departments}
              onReloadUsers={reloadUsers}
              showToast={showToast}
              onRequestConfirm={requestConfirm}
            />
          )}

          {/* 4. DEPARTMENTS */}
          {activeTab === 'departments' && <AdminDepartments />}

          {/* 5. ROLES & PERMISSIONS (REAL API) */}
          {activeTab === 'roles' && <AdminRolesPermissions showToast={showToast} />}

          {/* 6. STATS & ANALYTICS */}
          {activeTab === 'stats' && (
            <AdminStatsView dispatches={dispatches} allUsers={allUsers} />
          )}

          {/* 7. SYSTEM & LOGS (3 SUB-TABS) */}
          {activeTab === 'system' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="bg-white rounded-2xl border border-slate-200 p-2 flex flex-wrap items-center gap-1.5 shadow-xs">
                {[
                  { id: 'database', label: 'Cơ sở dữ liệu', icon: Database },
                  { id: 'audit-logs', label: 'Nhật ký thao tác', icon: History },
                  { id: 'sessions', label: 'Phiên đăng nhập', icon: Activity },
                ].map(t => {
                  const Icon = t.icon;
                  const active = systemSubTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSystemSubTab(t.id as SystemSubTab)}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                      style={active ? { backgroundColor: '#B71C1C' } : undefined}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {systemSubTab === 'database' && <DatabaseBrowser />}
              {systemSubTab === 'audit-logs' && <AdminAuditLogs />}
              {systemSubTab === 'sessions' && <AdminSessions />}
            </div>
          )}
        </main>
      </div>

      {/* MODALS & DRAWERS */}
      <ExcelImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        existingDispatches={dispatches}
        columns={columns}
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
            await reloadDispatches();
            showToast(
              `Nhập Excel hoàn tất: +${res.created} mới, ${res.updated} cập nhật${res.failed > 0 ? `, ${res.failed} lỗi` : ''}`,
              res.failed > 0 ? 'warning' : 'success'
            );
          } catch (err: any) {
            showToast(err?.message || 'Lỗi nhập dữ liệu Excel', 'error');
          }
        }}
      />

      <DispatchModal
        isOpen={isDispatchModalOpen}
        onClose={() => {
          setIsDispatchModalOpen(false);
          setDispatchToEdit(null);
        }}
        dispatchToEdit={dispatchToEdit}
        columns={columns}
        onSave={handleSaveDispatchForm}
      />

      <DispatchDetailDrawer
        dispatch={detailDispatch}
        onClose={() => setDetailDispatch(null)}
        columns={columns}
        canEdit={true}
        onUpdate={async (id, updates) => {
          const ok = await updateDispatch(id, updates);
          if (ok) {
            await reloadDispatches();
            showToast('Đã cập nhật công văn');
          }
        }}
        onMarkComplete={async d => {
          const res = await apiClient.markComplete(d.id);
          if (!res?.success) throw new Error(res?.message || 'Lỗi');
          setDetailDispatch(prev =>
            prev ? { ...prev, trangThai: 'HOAN_THANH', tienDo: 100 } : prev
          );
          await reloadDispatches();
          showToast('Đã đánh dấu hoàn thành công văn');
        }}
        onReopen={async d => {
          const res = await apiClient.reopenDispatch(d.id);
          if (!res?.success) throw new Error(res?.message || 'Lỗi');
          setDetailDispatch(prev =>
            prev ? { ...prev, trangThai: 'DANG_XU_LY', tienDo: 50 } : prev
          );
          await reloadDispatches();
          showToast('Đã mở lại công văn');
        }}
        onDelete={async d => {
          const ok = await deleteDispatch(d.id);
          if (!ok) throw new Error('Không thể xóa công văn');
          setDetailDispatch(null);
          await reloadDispatches();
          showToast(`Đã xóa công văn ${d.soCongVan}`);
        }}
      />

      <ChuyenDeModal
        isOpen={isChuyenDeModalOpen}
        onClose={() => {
          setIsChuyenDeModalOpen(false);
          setChuyenDeToEdit(null);
        }}
        chuyenDeToEdit={chuyenDeToEdit}
        onSaved={reloadDispatches}
        onDelete={async cd => {
          const ok = await apiClient.hardDeleteDispatch(cd.id);
          if (ok) {
            showToast(`Đã xóa vĩnh viễn chuyên đề "${cd.soCongVan}"`);
            if (chuyenDeDetail?.id === cd.id) setChuyenDeDetail(null);
            setChuyenDeToEdit(null);
            setIsChuyenDeModalOpen(false);
            reloadDispatches();
          } else {
            showToast('Không thể xóa chuyên đề', 'error');
            throw new Error('Không thể xóa chuyên đề');
          }
        }}
        onSave={async (formData: any) => {
          try {
            const { __attachments, __assignPvt, __assignTp, ...dispatchData } = formData;
            let targetId = chuyenDeToEdit?.id;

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
              targetId = created.id;
              if (Array.isArray(__attachments)) {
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

            if (__assignPvt && targetId) {
              await apiClient.assignToPvts(targetId, { pvts: [__assignPvt] }).catch(console.error);
            }
            if (__assignTp && targetId) {
              await apiClient.assignToTps(targetId, { tps: [__assignTp] }).catch(console.error);
            }

            await reloadDispatches();
            showToast(chuyenDeToEdit ? 'Đã cập nhật chuyên đề' : 'Đã tạo chuyên đề mới');
            return true;
          } catch (err: any) {
            showToast(err?.message || 'Lỗi lưu chuyên đề', 'error');
            return false;
          }
        }}
      />

      <ChuyenDeDrawer
        chuyenDe={chuyenDeDetail}
        onClose={() => setChuyenDeDetail(null)}
        canEdit={true}
        onUpdate={async (id, updates) => {
          await apiClient.updateDispatch(id, updates);
          await reloadDispatches();
        }}
        onDelete={async cd => {
          const ok = await apiClient.hardDeleteDispatch(cd.id);
          if (!ok) throw new Error('Không thể xóa chuyên đề');
          setChuyenDeDetail(null);
          await reloadDispatches();
          showToast(`Đã xóa chuyên đề ${cd.soCongVan}`);
        }}
      />

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText={confirmModal.confirmText}
      />

      {/* Bulk Delete Confirmation Modal */}
      {isBulkDeleteModalOpen && (() => {
        const picked = visibleDispatches.filter(d => selectedIds.includes(d.id));
        const isSelectingAll =
          visibleDispatches.length > 0 && picked.length === visibleDispatches.length;
        const previewList = picked.slice(0, 5);
        const remainingCount = Math.max(0, picked.length - previewList.length);

        const handleConfirmBulkDelete = async () => {
          if (picked.length === 0 || isBulkDeleting) return;
          setIsBulkDeleting(true);
          try {
            const res = await apiClient.bulkDeleteDispatches(
              picked.map(d => d.id),
              bulkDeleteHard
            );
            setIsBulkDeleteModalOpen(false);
            setSelectedIds([]);
            await reloadDispatches();
            showToast(
              res?.message || `Đã xóa thành công ${res?.deletedCount ?? picked.length} công văn`,
              'success'
            );
          } catch (err: any) {
            showToast(err?.message || 'Lỗi khi xóa hàng loạt công văn', 'error');
          } finally {
            setIsBulkDeleting(false);
          }
        };

        return (
          <div className="fixed inset-0 z-[90] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-fadeIn">
              <div className="px-5 py-4 bg-rose-50 border-b border-rose-100 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-rose-900">
                    Xác nhận xóa {picked.length} công văn đã chọn
                  </h3>
                  <p className="text-xs text-rose-700 mt-0.5">
                    {isSelectingAll
                      ? 'Cảnh báo: Bạn đang chọn XÓA TOÀN BỘ danh sách đang hiển thị!'
                      : 'Vui lòng kiểm tra kỹ trước khi xác nhận xóa.'}
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Danh sách công văn sẽ xóa ({picked.length}):
                  </p>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {previewList.map(item => (
                      <li key={item.id} className="flex items-center gap-2 truncate">
                        <span className="font-mono font-bold text-rose-700 shrink-0">
                          {item.soCongVan || '(Không số)'}
                        </span>
                        <span className="truncate text-slate-600">— {item.tenCongVan}</span>
                      </li>
                    ))}
                  </ul>
                  {remainingCount > 0 && (
                    <p className="text-xs font-semibold text-slate-500 pt-1">
                      ...và {remainingCount} công văn khác
                    </p>
                  )}
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bulkDeleteHard}
                    onChange={e => setBulkDeleteHard(e.target.checked)}
                    disabled={isBulkDeleting}
                    className="mt-0.5 w-4 h-4 rounded border-amber-400 text-rose-600 focus:ring-rose-500"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-amber-900 block">
                      Xóa vĩnh viễn khỏi CSDL (Hard Delete)
                    </span>
                    <span className="text-amber-800">
                      Mặc định bỏ tick sẽ xóa mềm an toàn. Nếu tick ô này, toàn bộ lịch sử & tệp đính kèm sẽ bị xóa vĩnh viễn và không thể khôi phục.
                    </span>
                  </div>
                </label>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isBulkDeleting}
                  onClick={() => setIsBulkDeleteModalOpen(false)}
                  className="h-9 px-4 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={isBulkDeleting || picked.length === 0}
                  onClick={handleConfirmBulkDelete}
                  className="h-9 px-4 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {isBulkDeleting
                    ? 'Đang xóa...'
                    : bulkDeleteHard
                      ? `Xóa vĩnh viễn (${picked.length})`
                      : `Xác nhận xóa (${picked.length})`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mobile Bottom Navigation Bar — thao tác 1 tay cực nhanh cho Admin */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-5 h-15">
          {[
            { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
            { id: 'tab-dispatches', label: 'Công văn', icon: FileSpreadsheet },
            { id: 'tab-users', label: 'Người dùng', icon: Users },
            { id: 'roles', label: 'Phân quyền', icon: ShieldCheck },
          ].map(item => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as AdminTab)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
                  active ? 'text-[#B71C1C]' : 'text-slate-500'
                }`}
              >
                <Icon className={`w-4.5 h-4.5 ${active ? 'text-[#B71C1C]' : 'text-slate-400'}`} />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-500 cursor-pointer"
          >
            <Menu className="w-4.5 h-4.5 text-slate-400" />
            <span>Thêm</span>
          </button>
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed z-[100] bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm animate-fadeIn">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold border ${
              toast.type === 'success'
                ? 'bg-slate-900 text-white border-slate-700'
                : toast.type === 'error'
                  ? 'bg-rose-900 text-white border-rose-700'
                  : 'bg-amber-900 text-white border-amber-700'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span className="flex-1">{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
