// src/components/admin/AdminUsersManager.tsx
import React, { useState, useMemo } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Edit3,
  Trash2,
  Lock,
  Unlock,
  KeyRound,
  RefreshCw,
  X,
  Check,
  ShieldCheck,
  Building,
  Loader2,
} from 'lucide-react';
import { User, UserRole } from '../../types/auth';
import { apiClient } from '../../services/apiClient';

interface DepartmentOption {
  id: string;
  code: string;
  name: string;
}

interface AdminUsersManagerProps {
  allUsers: User[];
  departments: DepartmentOption[];
  onReloadUsers: () => void | Promise<void>;
  showToast: (message: string, type?: 'success' | 'info' | 'error' | 'warning') => void;
  onRequestConfirm: (opts: {
    title: string;
    message: string;
    confirmText?: string;
    onConfirm: () => void | Promise<void>;
  }) => void;
}

const ROLE_META: Record<string, { label: string; id: number; badge: string }> = {
  ADMIN: { label: 'Quản trị viên', id: 1, badge: 'bg-purple-50 text-purple-800 border-purple-200' },
  VIEN_TRUONG: { label: 'Viện trưởng', id: 2, badge: 'bg-red-50 text-red-800 border-red-200' },
  PHO_VIEN_TRUONG: { label: 'Phó Viện trưởng', id: 3, badge: 'bg-blue-50 text-blue-800 border-blue-200' },
  TRUONG_PHONG: { label: 'Trưởng phòng', id: 4, badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

export const AdminUsersManager: React.FC<AdminUsersManagerProps> = ({
  allUsers,
  departments,
  onReloadUsers,
  showToast,
  onRequestConfirm,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newUser, setNewUser] = useState({
    username: '',
    password: 'vks@2026',
    fullName: '',
    email: '',
    phone: '',
    position: '',
    role: 'TRUONG_PHONG' as UserRole,
    departmentId: '',
    roomCode: '',
    pvtManagerId: '',
  });

  // Edit Modal
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    position: '',
    role: 'TRUONG_PHONG' as UserRole,
    departmentId: '',
    roomCode: '',
    pvtManagerId: '',
    newPassword: '',
  });

  const pvtUsers = useMemo(
    () => allUsers.filter(u => u.role === 'PHO_VIEN_TRUONG' && u.active !== false),
    [allUsers]
  );

  const filteredUsers = useMemo(() => {
    return allUsers.filter(u => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && u.active === false) return false;
      if (statusFilter === 'LOCKED' && u.active !== false) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hit =
          (u.username || '').toLowerCase().includes(q) ||
          (u.fullName || '').toLowerCase().includes(q) ||
          (u.roomCode || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [allUsers, roleFilter, statusFilter, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const paginatedUsers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, page]);

  const openEditModal = (u: User) => {
    const matchedDept = departments.find(
      d => d.id === (u as any).departmentId || (u.roomCode && d.code.toUpperCase() === u.roomCode.toUpperCase())
    );
    setEditingUser(u);
    setEditForm({
      fullName: u.fullName || '',
      email: (u as any).email || '',
      phone: (u as any).phone || '',
      position: (u as any).position || '',
      role: (u.role as UserRole) || 'TRUONG_PHONG',
      departmentId: matchedDept?.id || (u as any).departmentId || '',
      roomCode: u.roomCode || matchedDept?.code || '',
      pvtManagerId: u.pvtManagerId || '',
      newPassword: '',
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.username.trim() || !newUser.fullName.trim()) {
      showToast('Vui lòng nhập Tên đăng nhập và Họ tên', 'warning');
      return;
    }

    const selectedDept = departments.find(
      d => d.id === newUser.departmentId || (newUser.roomCode && d.code === newUser.roomCode)
    );

    if (newUser.role === 'TRUONG_PHONG' && !selectedDept) {
      showToast('Vui lòng chọn Phòng ban cho tài khoản Trưởng phòng', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      const roleMeta = ROLE_META[newUser.role];
      const payload: any = {
        username: newUser.username.trim().toLowerCase(),
        password: newUser.password.trim() || 'vks@2026',
        fullName: newUser.fullName.trim(),
        role: newUser.role,
        roleIds: roleMeta ? [roleMeta.id] : undefined,
        departmentId: selectedDept?.id || undefined,
        roomCode:
          selectedDept?.code ||
          (newUser.role === 'ADMIN'
            ? 'ADMIN'
            : newUser.role === 'VIEN_TRUONG'
              ? 'VT'
              : newUser.roomCode.trim() || 'PVT'),
        pvtManagerId: newUser.role === 'TRUONG_PHONG' ? newUser.pvtManagerId || undefined : undefined,
        email: newUser.email.trim() || undefined,
        phone: newUser.phone.trim() || undefined,
        position: newUser.position.trim() || undefined,
      };

      const res = await apiClient.createUser(payload);
      if (res.success) {
        showToast(`Đã tạo tài khoản "${payload.username}" thành công!`);
        setIsCreateOpen(false);
        setNewUser({
          username: '',
          password: 'vks@2026',
          fullName: '',
          email: '',
          phone: '',
          position: '',
          role: 'TRUONG_PHONG',
          departmentId: '',
          roomCode: '',
          pvtManagerId: '',
        });
        await onReloadUsers();
      } else {
        showToast(res.message || 'Không thể tạo tài khoản', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi tạo tài khoản', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editForm.fullName.trim()) {
      showToast('Họ và tên không được để trống', 'warning');
      return;
    }

    const selectedDept = departments.find(d => d.id === editForm.departmentId);
    if (editForm.role === 'TRUONG_PHONG' && !selectedDept && !editForm.roomCode) {
      showToast('Trưởng phòng cần được gán vào phòng ban', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      const payload: any = {
        fullName: editForm.fullName.trim(),
        email: editForm.email.trim() || null,
        phone: editForm.phone.trim() || null,
        position: editForm.position.trim() || null,
        departmentId: selectedDept?.id || null,
        roomCode: selectedDept?.code || editForm.roomCode.trim() || null,
        pvtManagerId: editForm.role === 'TRUONG_PHONG' ? editForm.pvtManagerId || null : null,
      };

      await apiClient.updateUser(editingUser.id, payload);

      // Đổi role nếu có thay đổi
      if (editForm.role !== editingUser.role && ROLE_META[editForm.role]) {
        await apiClient.assignRoles(editingUser.id, [ROLE_META[editForm.role].id]);
      }

      // Đặt lại mật khẩu nếu có nhập
      if (editForm.newPassword.trim()) {
        await apiClient.resetPassword(editingUser.id, editForm.newPassword.trim());
      }

      showToast(`Đã cập nhật tài khoản "${editingUser.username}" thành công!`);
      setEditingUser(null);
      await onReloadUsers();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi cập nhật tài khoản', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (u: User) => {
    try {
      const res = await apiClient.toggleActive(u.id);
      if (res.success) {
        showToast(res.active ? `Đã mở khóa "${u.username}"` : `Đã khóa "${u.username}"`);
        await onReloadUsers();
      }
    } catch (err: any) {
      showToast(err?.message || 'Không thể đổi trạng thái tài khoản', 'error');
    }
  };

  const handleResetPassword = (u: User) => {
    onRequestConfirm({
      title: 'Đặt lại mật khẩu mặc định',
      message: `Đặt lại mật khẩu cho "${u.fullName}" (${u.username}) về mặc định "vks@2026"?`,
      confirmText: 'Đặt lại mật khẩu',
      onConfirm: async () => {
        try {
          const res = await apiClient.resetPassword(u.id, 'vks@2026');
          if (res.success) {
            showToast(`Đã đặt lại mật khẩu cho "${u.username}" thành vks@2026`);
          }
        } catch (err: any) {
          showToast(err?.message || 'Lỗi đặt lại mật khẩu', 'error');
        }
      },
    });
  };

  const handleDeleteUser = (u: User) => {
    onRequestConfirm({
      title: 'Xác nhận xóa tài khoản',
      message: `Bạn có chắc chắn muốn xóa tài khoản "${u.fullName}" (${u.username})?`,
      confirmText: 'Xóa tài khoản',
      onConfirm: async () => {
        try {
          const res = await apiClient.deleteUser(u.id);
          if (res.success) {
            showToast(`Đã xóa tài khoản "${u.username}"`);
            await onReloadUsers();
          } else {
            showToast(res.message || 'Không thể xóa tài khoản', 'error');
          }
        } catch (err: any) {
          showToast(err?.message || 'Lỗi xóa tài khoản', 'error');
        }
      },
    });
  };

  const getDeptDisplay = (u: User) => {
    const dept = departments.find(
      d => d.id === (u as any).departmentId || (u.roomCode && d.code.toUpperCase() === u.roomCode.toUpperCase())
    );
    return dept ? `${dept.code} — ${dept.name}` : u.roomCode || '—';
  };

  const getPvtDisplay = (u: User) => {
    if (!u.pvtManagerId) return '';
    const pvt = allUsers.find(p => p.id === u.pvtManagerId);
    return pvt ? pvt.fullName : '';
  };

  return (
    <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-hidden p-5 sm:p-6 space-y-5 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Quản lý Tài khoản Người dùng</h2>
            <p className="text-xs text-slate-500">
              Tổng cộng <strong>{allUsers.length}</strong> tài khoản • Đang hiển thị{' '}
              <strong>{filteredUsers.length}</strong> kết quả
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onReloadUsers()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition cursor-pointer hover:opacity-95"
            style={{ backgroundColor: '#B71C1C' }}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Tạo tài khoản mới
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
        <div className="md:col-span-5 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo tên đăng nhập, họ tên, mã phòng..."
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="md:col-span-4">
          <select
            value={roleFilter}
            onChange={e => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium cursor-pointer"
          >
            <option value="ALL">Tất cả vai trò</option>
            <option value="ADMIN">Quản trị viên (ADMIN)</option>
            <option value="VIEN_TRUONG">Viện trưởng (VT)</option>
            <option value="PHO_VIEN_TRUONG">Phó Viện trưởng (PVT)</option>
            <option value="TRUONG_PHONG">Trưởng phòng (TP)</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={e => {
              setStatusFilter(e.target.value as any);
              setPage(1);
            }}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium cursor-pointer"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="LOCKED">Đã khóa</option>
          </select>
        </div>
      </div>

      {/* Mobile Card List (< md) — không cần cuộn ngang trên điện thoại */}
      <div className="md:hidden space-y-2.5">
        {paginatedUsers.length === 0 ? (
          <div className="py-10 text-center text-slate-400 text-xs">
            Không tìm thấy tài khoản nào phù hợp.
          </div>
        ) : (
          paginatedUsers.map(u => {
            const roleInfo = ROLE_META[u.role] || {
              label: u.role,
              badge: 'bg-slate-100 text-slate-700 border-slate-200',
            };
            const pvtName = getPvtDisplay(u);
            const isLocked = u.active === false;

            return (
              <div
                key={u.id}
                className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/40 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-sm truncate">{u.fullName}</div>
                    <div className="text-[11px] font-mono text-slate-500">@{u.username}</div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isLocked ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {isLocked ? 'Đã khóa' : 'Hoạt động'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${roleInfo.badge}`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {roleInfo.label}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[10px] font-semibold text-slate-700">
                    <Building className="w-3 h-3 text-slate-400" />
                    {getDeptDisplay(u)}
                  </span>
                </div>

                {pvtName && (
                  <div className="text-[11px] text-blue-700">
                    PVT phụ trách: <strong>{pvtName}</strong>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200/80 grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(u)}
                    className="py-1.5 rounded-lg text-blue-700 bg-blue-50 border border-blue-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetPassword(u)}
                    className="py-1.5 rounded-lg text-purple-700 bg-purple-50 border border-purple-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" /> MK
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(u)}
                    className={`py-1.5 rounded-lg border font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
                      isLocked
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                        : 'text-amber-700 bg-amber-50 border-amber-200'
                    }`}
                  >
                    {isLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    {isLocked ? 'Mở' : 'Khóa'}
                  </button>
                  {u.username !== 'admin' ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u)}
                      className="py-1.5 rounded-lg text-rose-700 bg-rose-50 border border-rose-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Xóa
                    </button>
                  ) : (
                    <div />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-2xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-700 font-bold uppercase border-b border-slate-200">
              <th className="py-3 px-3 w-12 text-center">STT</th>
              <th className="py-3 px-4">Tài khoản & Họ tên</th>
              <th className="py-3 px-4 w-40">Vai trò</th>
              <th className="py-3 px-4">Phòng ban / PVT phụ trách</th>
              <th className="py-3 px-3 w-28 text-center">Trạng thái</th>
              <th className="py-3 px-3 w-40 text-center">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedUsers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Không tìm thấy tài khoản nào phù hợp.
                </td>
              </tr>
            ) : (
              paginatedUsers.map((u, idx) => {
                const roleInfo = ROLE_META[u.role] || {
                  label: u.role,
                  badge: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                const pvtName = getPvtDisplay(u);
                const isLocked = u.active === false;

                return (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-3 text-center font-semibold text-slate-500">
                      {(page - 1) * pageSize + idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{u.fullName}</div>
                      <div className="text-[11px] font-mono text-slate-500">@{u.username}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${roleInfo.badge}`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {roleInfo.label}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800 flex items-center gap-1">
                        <Building className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{getDeptDisplay(u)}</span>
                      </div>
                      {pvtName && (
                        <div className="text-[11px] text-blue-700 mt-0.5">
                          PVT phụ trách: <strong>{pvtName}</strong>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          isLocked
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isLocked ? 'Đã khóa' : 'Hoạt động'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          title="Chỉnh sửa thông tin / Đổi phòng / Gán PVT"
                          className="p-1.5 rounded-lg text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetPassword(u)}
                          title="Đặt lại mật khẩu về vks@2026"
                          className="p-1.5 rounded-lg text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          title={isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                            isLocked
                              ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                              : 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200'
                          }`}
                        >
                          {isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        </button>
                        {u.username !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            title="Xóa tài khoản"
                            className="p-1.5 rounded-lg text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
          <span>
            Trang <strong>{page}</strong> / {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>
      )}

      {/* CREATE USER MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-fadeIn">
            <div
              className="px-5 py-4 text-white flex items-center justify-between"
              style={{ backgroundColor: '#B71C1C' }}
            >
              <div className="font-bold text-sm flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-amber-300" />
                Tạo tài khoản cán bộ mới
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tên đăng nhập *</label>
                  <input
                    type="text"
                    required
                    value={newUser.username}
                    onChange={e => setNewUser({ ...newUser, username: e.target.value })}
                    placeholder="vd: tp16, pvt.nguyenvana"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mật khẩu mặc định</label>
                  <input
                    type="text"
                    value={newUser.password}
                    onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Họ và tên *</label>
                  <input
                    type="text"
                    required
                    value={newUser.fullName}
                    onChange={e => setNewUser({ ...newUser, fullName: e.target.value })}
                    placeholder="Nguyễn Văn A"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vai trò *</label>
                  <select
                    value={newUser.role}
                    onChange={e => setNewUser({ ...newUser, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="TRUONG_PHONG">Trưởng phòng (TP)</option>
                    <option value="PHO_VIEN_TRUONG">Phó Viện trưởng (PVT)</option>
                    <option value="VIEN_TRUONG">Viện trưởng (VT)</option>
                    <option value="ADMIN">Quản trị viên (ADMIN)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Phòng ban {newUser.role === 'TRUONG_PHONG' && <span className="text-rose-600">*</span>}
                  </label>
                  <select
                    value={newUser.departmentId}
                    onChange={e => {
                      const dept = departments.find(d => d.id === e.target.value);
                      setNewUser({
                        ...newUser,
                        departmentId: e.target.value,
                        roomCode: dept?.code || '',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">-- Chọn phòng ban --</option>
                    {departments.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.code} - {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {newUser.role === 'TRUONG_PHONG' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">PVT phụ trách</label>
                    <select
                      value={newUser.pvtManagerId}
                      onChange={e => setNewUser({ ...newUser, pvtManagerId: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="">-- Chưa gán --</option>
                      {pvtUsers.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={newUser.email}
                    onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                    placeholder="email@vks.gov.vn"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    value={newUser.phone}
                    onChange={e => setNewUser({ ...newUser, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-bold text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: '#B71C1C' }}
                >
                  {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Tạo tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-fadeIn">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="font-bold text-sm">
                Chỉnh sửa tài khoản: <span className="text-amber-300">@{editingUser.username}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Họ và tên *</label>
                  <input
                    type="text"
                    required
                    value={editForm.fullName}
                    onChange={e => setEditForm({ ...editForm, fullName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vai trò</label>
                  <select
                    value={editForm.role}
                    disabled={editingUser.username === 'admin'}
                    onChange={e => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white disabled:bg-slate-100"
                  >
                    <option value="TRUONG_PHONG">Trưởng phòng (TP)</option>
                    <option value="PHO_VIEN_TRUONG">Phó Viện trưởng (PVT)</option>
                    <option value="VIEN_TRUONG">Viện trưởng (VT)</option>
                    <option value="ADMIN">Quản trị viên (ADMIN)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phòng ban công tác</label>
                  <select
                    value={editForm.departmentId}
                    onChange={e => {
                      const dept = departments.find(d => d.id === e.target.value);
                      setEditForm({
                        ...editForm,
                        departmentId: e.target.value,
                        roomCode: dept?.code || '',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">-- Không thuộc phòng --</option>
                    {departments.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.code} - {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {editForm.role === 'TRUONG_PHONG' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Phó Viện trưởng phụ trách</label>
                    <select
                      value={editForm.pvtManagerId}
                      onChange={e => setEditForm({ ...editForm, pvtManagerId: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="">-- Chưa gán --</option>
                      {pvtUsers.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Đặt lại mật khẩu mới (để trống nếu giữ nguyên)
                </label>
                <input
                  type="password"
                  value={editForm.newPassword}
                  onChange={e => setEditForm({ ...editForm, newPassword: e.target.value })}
                  placeholder="Nhập mật khẩu mới..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUsersManager;
