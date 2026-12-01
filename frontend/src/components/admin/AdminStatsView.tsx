// src/components/admin/AdminStatsView.tsx
import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  Building,
  Calendar,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  AlertCircle,
  Filter,
} from 'lucide-react';
import { Dispatch } from '../../types/dispatch';
import { User } from '../../types/auth';
import { resolveDispatchStatus } from '../../services/excelService';
import { formatDate, toISODateOnly } from '../../utils/format';

interface AdminStatsViewProps {
  dispatches: Dispatch[];
  allUsers: User[];
}

export const AdminStatsView: React.FC<AdminStatsViewProps> = ({ dispatches, allUsers }) => {
  const [subTab, setSubTab] = useState<'overview' | 'by-dept' | 'by-time'>('overview');
  const [timeMode, setTimeMode] = useState<'all' | 'today' | 'month' | 'quarter' | 'year'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const pvtUsers = useMemo(() => allUsers.filter(u => u.role === 'PHO_VIEN_TRUONG'), [allUsers]);
  const tpUsers = useMemo(() => allUsers.filter(u => u.role === 'TRUONG_PHONG'), [allUsers]);

  const overviewCounts = useMemo(() => {
    const total = dispatches.length;
    let done = 0;
    let overdue = 0;
    let soon = 0;
    let processing = 0;
    dispatches.forEach(d => {
      const st = resolveDispatchStatus(d);
      if (st === 'HOAN_THANH') done++;
      else if (st === 'QUA_HAN') overdue++;
      else if (st === 'SAP_DEN_HAN') soon++;
      else processing++;
    });
    return { total, done, overdue, soon, active: soon + processing };
  }, [dispatches]);

  const filteredByTime = useMemo(() => {
    const now = new Date();
    return dispatches.filter(d => {
      const dateStr = toISODateOnly(d.ngayGui || d.ngayPhatHanh || (d as any).ngayVanBan || d.createdAt);
      if (startDate && dateStr && dateStr < startDate) return false;
      if (endDate && dateStr && dateStr > endDate) return false;
      if (timeMode === 'today') return dateStr === toISODateOnly(now);
      if (timeMode === 'month') {
        const mStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        return dateStr.startsWith(mStr);
      }
      if (timeMode === 'quarter') {
        const currentQ = Math.floor(now.getMonth() / 3) + 1;
        const mNum = parseInt(dateStr.slice(5, 7), 10);
        if (isNaN(mNum)) return false;
        return Math.floor((mNum - 1) / 3) + 1 === currentQ && dateStr.startsWith(String(now.getFullYear()));
      }
      if (timeMode === 'year') return dateStr.startsWith(String(now.getFullYear()));
      return true;
    });
  }, [dispatches, timeMode, startDate, endDate]);

  return (
    <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-hidden p-5 sm:p-6 space-y-5 animate-fadeIn">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Thống kê & Tiến độ Xử lý</h2>
            <p className="text-xs text-slate-500">Tổng hợp toàn viện, theo phòng ban và theo mốc thời gian</p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
          {[
            { id: 'overview', label: 'Tổng quan', icon: BarChart3 },
            { id: 'by-dept', label: 'Theo phòng ban', icon: Building },
            { id: 'by-time', label: 'Theo thời gian', icon: Calendar },
          ].map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  subTab === t.id
                    ? 'bg-white text-red-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
                <span>Tổng văn bản</span>
                <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-2">{overviewCounts.total}</div>
            </div>

            <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/50">
              <div className="flex items-center justify-between text-xs font-bold text-rose-700 uppercase">
                <span>Quá hạn</span>
                <AlertCircle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-2xl font-black text-rose-950 mt-2">{overviewCounts.overdue}</div>
            </div>

            <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/50">
              <div className="flex items-center justify-between text-xs font-bold text-amber-700 uppercase">
                <span>Đang xử lý</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-2xl font-black text-amber-950 mt-2">{overviewCounts.active}</div>
            </div>

            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-700 uppercase">
                <span>Hoàn thành</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-emerald-950 mt-2">{overviewCounts.done}</div>
              <div className="text-[11px] text-emerald-700 mt-1 font-medium">
                Đạt{' '}
                {overviewCounts.total > 0
                  ? Math.round((overviewCounts.done / overviewCounts.total) * 100)
                  : 0}
                %
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Tỷ lệ hoàn thành toàn viện</span>
              <span className="text-emerald-700">
                {overviewCounts.done} / {overviewCounts.total} văn bản
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden flex">
              {overviewCounts.total > 0 && (
                <>
                  <div
                    className="bg-emerald-600 h-full transition-all"
                    style={{ width: `${(overviewCounts.done / overviewCounts.total) * 100}%` }}
                  />
                  <div
                    className="bg-amber-500 h-full transition-all"
                    style={{ width: `${(overviewCounts.active / overviewCounts.total) * 100}%` }}
                  />
                  <div
                    className="bg-rose-600 h-full transition-all"
                    style={{ width: `${(overviewCounts.overdue / overviewCounts.total) * 100}%` }}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BY DEPARTMENT */}
      {subTab === 'by-dept' && (
        <div className="overflow-x-auto border border-slate-200 rounded-2xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-bold uppercase border-b border-slate-200">
                <th className="py-3 px-4 w-24">Mã phòng</th>
                <th className="py-3 px-4">Trưởng phòng</th>
                <th className="py-3 px-4">PVT phụ trách</th>
                <th className="py-3 px-3 text-center">Tổng CV</th>
                <th className="py-3 px-3 text-center text-rose-700">Quá hạn</th>
                <th className="py-3 px-3 text-center text-amber-700">Đang xử lý</th>
                <th className="py-3 px-3 text-center text-emerald-700">Hoàn thành</th>
                <th className="py-3 px-4 w-40 text-right">Tỷ lệ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tpUsers.map(tp => {
                const pvt = pvtUsers.find(p => p.id === tp.pvtManagerId);
                const list = dispatches.filter(
                  d =>
                    d.assignedTpId === tp.id ||
                    d.assignedTpId === tp.roomCode ||
                    (Array.isArray((d as any).dispatchTps) &&
                      (d as any).dispatchTps.some(
                        (dt: any) =>
                          dt.tpId === tp.id ||
                          (tp.roomCode && dt.roomCode?.toUpperCase() === tp.roomCode.toUpperCase())
                      ))
                );
                const total = list.length;
                const done = list.filter(d => resolveDispatchStatus(d) === 'HOAN_THANH').length;
                const overdue = list.filter(d => resolveDispatchStatus(d) === 'QUA_HAN').length;
                const active = Math.max(0, total - done - overdue);
                const rate = total > 0 ? Math.round((done / total) * 100) : 0;

                return (
                  <tr key={tp.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 font-mono font-bold text-blue-800">{tp.roomCode || '—'}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">{tp.fullName}</td>
                    <td className="py-3 px-4 text-slate-600">{pvt ? pvt.fullName : '—'}</td>
                    <td className="py-3 px-3 text-center font-bold">{total}</td>
                    <td className="py-3 px-3 text-center font-bold text-rose-700">{overdue}</td>
                    <td className="py-3 px-3 text-center font-bold text-amber-700">{active}</td>
                    <td className="py-3 px-3 text-center font-bold text-emerald-700">{done}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-700">{rate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: BY TIME */}
      {subTab === 'by-time' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              {([
                { id: 'all', label: 'Tất cả' },
                { id: 'today', label: 'Hôm nay' },
                { id: 'month', label: 'Tháng này' },
                { id: 'quarter', label: 'Quý này' },
                { id: 'year', label: `Năm ${new Date().getFullYear()}` },
              ] as const).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTimeMode(m.id)}
                  className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                    timeMode === m.id
                      ? 'bg-red-700 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs"
              />
              <span className="text-slate-400">→</span>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs"
              />
              {(startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                  }}
                  className="text-rose-700 font-semibold underline cursor-pointer"
                >
                  Xóa lọc
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-700 font-bold uppercase border-b border-slate-200">
                  <th className="py-2.5 px-4 w-32">Số CV</th>
                  <th className="py-2.5 px-4">Trích yếu nội dung</th>
                  <th className="py-2.5 px-4 w-32 text-center">Ngày tiếp nhận</th>
                  <th className="py-2.5 px-4 w-32 text-center">Hạn hoàn thành</th>
                  <th className="py-2.5 px-4 w-32 text-center">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredByTime.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Không có văn bản nào trong khoảng thời gian này.
                    </td>
                  </tr>
                ) : (
                  filteredByTime.slice(0, 25).map(d => {
                    const st = resolveDispatchStatus(d);
                    return (
                      <tr key={d.id} className="hover:bg-slate-50 transition">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{d.soCongVan}</td>
                        <td className="py-2.5 px-4 text-slate-800 max-w-md truncate">{d.tenCongVan}</td>
                        <td className="py-2.5 px-4 text-center font-mono text-slate-600">
                          {formatDate(d.ngayGui || d.ngayPhatHanh || (d as any).ngayVanBan || d.createdAt) || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono text-slate-600">
                          {formatDate(d.hanBaoCaoXuLy) || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              st === 'HOAN_THANH'
                                ? 'bg-emerald-100 text-emerald-800'
                                : st === 'QUA_HAN'
                                  ? 'bg-rose-100 text-rose-800'
                                  : st === 'SAP_DEN_HAN'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {st === 'HOAN_THANH'
                              ? 'Hoàn thành'
                              : st === 'QUA_HAN'
                                ? 'Quá hạn'
                                : st === 'SAP_DEN_HAN'
                                  ? 'Sắp đến hạn'
                                  : 'Đang xử lý'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminStatsView;
