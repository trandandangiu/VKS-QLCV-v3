// src/components/admin/AdminRolesPermissions.tsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { API_BASE } from '../../config/env';
import {
  ShieldCheck,
  KeyRound,
  RefreshCw,
  Check,
  Loader2,
  AlertCircle,
  Search,
  Folder,
  Save,
  RotateCcw,
} from 'lucide-react';

interface PermissionRecord {
  id: number;
  code: string;
  name: string;
  module: string;
  action: string;
  scope?: string | null;
}

interface RoleRecord {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  level?: number;
  userCount?: number;
  permissionCount?: number;
}

interface AdminRolesPermissionsProps {
  showToast: (message: string, type?: 'success' | 'info' | 'error' | 'warning') => void;
}

const MODULE_LABELS: Record<string, string> = {
  user: 'Quản lý Tài khoản (USER)',
  dispatch: 'Quản lý Công văn (DISPATCH)',
  assignment: 'Phân công & Luân chuyển (ASSIGNMENT)',
  report: 'Báo cáo Tiến độ (REPORT)',
  stats: 'Thống kê & Xuất dữ liệu (STATS)',
  admin: 'Quản trị Hệ thống (ADMIN)',
};

const ROLE_COLORS: Record<string, string> = {
  ADMIN: 'bg-purple-50 text-purple-800 border-purple-200',
  VIEN_TRUONG: 'bg-red-50 text-red-800 border-red-200',
  PHO_VIEN_TRUONG: 'bg-blue-50 text-blue-800 border-blue-200',
  TRUONG_PHONG: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const authHeaders = () => {
  const token = localStorage.getItem('access_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const AdminRolesPermissions: React.FC<AdminRolesPermissionsProps> = ({ showToast }) => {
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [allPermissions, setAllPermissions] = useState<PermissionRecord[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [savedPermIds, setSavedPermIds] = useState<number[]>([]);
  const [draftPermIds, setDraftPermIds] = useState<number[]>([]);
  const [searchPerm, setSearchPerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingRole, setIsLoadingRole] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRolesAndPerms = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        fetch(`${API_BASE}/roles`, { headers: authHeaders() }).then(r => r.json()),
        fetch(`${API_BASE}/permissions`, { headers: authHeaders() }).then(r => r.json()),
      ]);

      if (!rolesRes.success) throw new Error(rolesRes.message || 'Không tải được danh sách vai trò');
      if (!permsRes.success) throw new Error(permsRes.message || 'Không tải được danh sách quyền');

      const roleList: RoleRecord[] = rolesRes.roles || [];
      setRoles(roleList);

      const flatPerms: PermissionRecord[] = Array.isArray(permsRes.permissions)
        ? permsRes.permissions
        : Object.values(permsRes.grouped || {}).flat() as PermissionRecord[];
      setAllPermissions(flatPerms);

      if (roleList.length > 0) {
        setSelectedRoleId(prev => prev ?? roleList[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải dữ liệu phân quyền');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadRoleDetail = useCallback(async (roleId: number) => {
    setIsLoadingRole(true);
    try {
      const res = await fetch(`${API_BASE}/roles/${roleId}`, { headers: authHeaders() }).then(r => r.json());
      if (!res.success || !res.role) {
        throw new Error(res.message || 'Không tải được quyền của vai trò');
      }
      const rawPerms = res.role.permissions || res.role.rolePermissions || [];
      const ids: number[] = rawPerms
        .map((p: any) => p.id ?? p.permissionId ?? p.permission?.id)
        .filter((x: any) => typeof x === 'number');
      setSavedPermIds(ids);
      setDraftPermIds(ids);
    } catch (err: any) {
      showToast(err?.message || 'Lỗi tải quyền vai trò', 'error');
    } finally {
      setIsLoadingRole(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadRolesAndPerms();
  }, [loadRolesAndPerms]);

  useEffect(() => {
    if (selectedRoleId !== null) {
      loadRoleDetail(selectedRoleId);
    }
  }, [selectedRoleId, loadRoleDetail]);

  const selectedRole = useMemo(
    () => roles.find(r => r.id === selectedRoleId) || null,
    [roles, selectedRoleId]
  );

  const isDirty = useMemo(() => {
    if (savedPermIds.length !== draftPermIds.length) return true;
    const savedSet = new Set(savedPermIds);
    return draftPermIds.some(id => !savedSet.has(id));
  }, [savedPermIds, draftPermIds]);

  const groupedPermissions = useMemo(() => {
    const q = searchPerm.trim().toLowerCase();
    const filtered = allPermissions.filter(p => {
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.module.toLowerCase().includes(q)
      );
    });

    const groups: Record<string, PermissionRecord[]> = {};
    filtered.forEach(p => {
      const key = p.module || 'other';
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    });
    return groups;
  }, [allPermissions, searchPerm]);

  const togglePerm = (id: number) => {
    setDraftPermIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleGroup = (items: PermissionRecord[]) => {
    const ids = items.map(i => i.id);
    const allChecked = ids.every(id => draftPermIds.includes(id));
    if (allChecked) {
      setDraftPermIds(prev => prev.filter(id => !ids.includes(id)));
    } else {
      setDraftPermIds(prev => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleSave = async () => {
    if (!selectedRole) return;
    setIsSaving(true);
    try {
      const res = await fetch(`${API_BASE}/roles/${selectedRole.id}/permissions`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ permissionIds: draftPermIds }),
      }).then(r => r.json());

      if (!res.success) {
        throw new Error(res.message || 'Không thể lưu phân quyền');
      }

      setSavedPermIds(draftPermIds);
      setRoles(prev =>
        prev.map(r =>
          r.id === selectedRole.id ? { ...r, permissionCount: draftPermIds.length } : r
        )
      );
      showToast(
        `Đã lưu ${draftPermIds.length}/${allPermissions.length} quyền cho vai trò "${selectedRole.name}" vào CSDL!`
      );
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi lưu phân quyền', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-hidden p-5 sm:p-6 space-y-5 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Vai trò & Ma trận Phân quyền (CSDL thật)</h2>
            <p className="text-xs text-slate-500">
              Chọn vai trò bên trái và tích chọn quyền bên phải — mọi thay đổi được lưu trực tiếp xuống PostgreSQL
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadRolesAndPerms}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Tải lại từ DB
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-red-700" />
          <span>Đang tải vai trò & quyền hạn từ CSDL...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: Roles List */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">
              Danh sách Vai trò ({roles.length})
            </div>
            {roles.map(role => {
              const isActive = role.id === selectedRoleId;
              const badgeCls =
                ROLE_COLORS[role.code] || 'bg-slate-100 text-slate-800 border-slate-200';
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedRoleId(role.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                    isActive
                      ? 'border-red-600 bg-red-50/40 ring-2 ring-red-500/15 shadow-xs'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold ${badgeCls}`}>
                      {role.code}
                    </span>
                    <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                      {role.permissionCount ?? 0}/{allPermissions.length} quyền
                    </span>
                  </div>
                  <div className="font-bold text-sm text-slate-900 mt-2">{role.name}</div>
                  {role.description && (
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{role.description}</p>
                  )}
                </button>
              );
            })}
          </div>

          {/* RIGHT: Permission Matrix */}
          <div className="lg:col-span-8 border border-slate-200 rounded-2xl p-4 sm:p-5 bg-slate-50/40 space-y-4">
            {selectedRole ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-amber-600" />
                      <h3 className="text-sm font-bold text-slate-900">
                        Quyền của: {selectedRole.name} ({selectedRole.code})
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Đã chọn <strong>{draftPermIds.length}</strong> / {allPermissions.length} quyền
                      {isDirty && (
                        <span className="ml-2 text-amber-700 font-bold">• Có thay đổi chưa lưu</span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {isDirty && (
                      <button
                        type="button"
                        onClick={() => setDraftPermIds(savedPermIds)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Hoàn tác
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={!isDirty || isSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white rounded-xl shadow-xs transition cursor-pointer disabled:opacity-40"
                      style={{ backgroundColor: '#B71C1C' }}
                    >
                      {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      Lưu phân quyền
                    </button>
                  </div>
                </div>

                {/* Search permission */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchPerm}
                    onChange={e => setSearchPerm(e.target.value)}
                    placeholder="Tìm nhanh quyền theo tên hoặc mã (vd: dispatch:update, user:create)..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20"
                  />
                </div>

                {isLoadingRole ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang tải quyền của vai trò...
                  </div>
                ) : (
                  <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
                    {(Object.entries(groupedPermissions) as [string, PermissionRecord[]][]).map(([mod, items]) => {
                      const checkedCount = items.filter(i => draftPermIds.includes(i.id)).length;
                      const allChecked = checkedCount === items.length && items.length > 0;

                      return (
                        <div
                          key={mod}
                          className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                              <Folder className="w-4 h-4 text-amber-500" />
                              <span>{MODULE_LABELS[mod] || mod.toUpperCase()}</span>
                              <span className="text-[11px] font-semibold text-slate-500">
                                ({checkedCount}/{items.length})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleGroup(items)}
                              className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                            >
                              {allChecked ? 'Bỏ chọn nhóm' : 'Chọn cả nhóm'}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {items.map(perm => {
                              const checked = draftPermIds.includes(perm.id);
                              return (
                                <label
                                  key={perm.id}
                                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition cursor-pointer ${
                                    checked
                                      ? 'bg-emerald-50/50 border-emerald-200'
                                      : 'bg-slate-50/50 border-slate-200 hover:bg-slate-100/70'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => togglePerm(perm.id)}
                                    className="mt-0.5 w-3.5 h-3.5 rounded accent-[#B71C1C] cursor-pointer"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-slate-900 leading-snug">
                                      {perm.name}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-500 truncate">
                                      {perm.code}
                                    </div>
                                  </div>
                                  {checked && (
                                    <Check className="w-3.5 h-3.5 text-emerald-600 ml-auto shrink-0 mt-0.5" />
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="py-12 text-center text-xs text-slate-400">
                Chọn một vai trò bên trái để xem và cấu hình phân quyền.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminRolesPermissions;
