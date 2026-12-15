import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Loader2,
  PackageCheck,
  Plus,
  ShieldAlert,
  Timer,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  Language,
  OrderRecord,
  WarehouseStaffRecord,
} from '../../types/grocery';
import {
  computeWarehouseStaffPerformanceRows,
  formatPackingDuration,
} from '../../utils/warehouseLogic';
import {
  deleteWarehouseStaffAdmin,
  saveWarehouseStaffAdmin,
  type AdminActor,
} from '../../admin/services/adminFirestoreService';

interface AdminWarehouseManagerProps {
  language: Language;
  actor: AdminActor;
  staffList: WarehouseStaffRecord[];
  orders: OrderRecord[];
  onStaffChanged: (next: WarehouseStaffRecord[]) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

export function AdminWarehouseManager({
  language,
  actor,
  staffList,
  orders,
  onStaffChanged,
  onToast,
}: AdminWarehouseManagerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<WarehouseStaffRecord | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [assignedZone, setAssignedZone] = useState('Main Warehouse');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const performanceRows = useMemo(
    () => computeWarehouseStaffPerformanceRows(staffList, orders),
    [staffList, orders]
  );

  const summary = useMemo(() => {
    const activeCount = staffList.filter((s) => s.isActive !== false).length;
    const totalPacked = performanceRows.reduce((sum, r) => sum + r.ordersPacked, 0);
    const totalDurationWeighted = performanceRows.reduce(
      (sum, r) => sum + r.ordersPacked * (r.averagePackingSeconds ?? 0),
      0
    );
    const overallAvgSec =
      totalPacked > 0 ? Math.round(totalDurationWeighted / totalPacked) : 0;
    const currentlyPacking = orders.filter((o) => o.status === 'Packing').length;
    return { activeCount, totalPacked, overallAvgSec, currentlyPacking };
  }, [orders, performanceRows, staffList]);

  function openCreateModal() {
    setEditingStaff(null);
    setName('');
    setUsername('');
    setPassword('');
    setAssignedZone('Erbil Central Warehouse');
    setIsActive(true);
    setModalOpen(true);
  }

  function openEditModal(staff: WarehouseStaffRecord) {
    setEditingStaff(staff);
    setName(staff.name);
    setUsername(staff.username);
    setPassword('');
    setAssignedZone(staff.assignedZone || 'Main Warehouse');
    setIsActive(staff.isActive !== false);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await saveWarehouseStaffAdmin(actor, {
        id: editingStaff?.id,
        name,
        username,
        password: password.trim() || undefined,
        existingPasswordHash: editingStaff?.passwordHash,
        assignedZone,
        isActive,
      });
      const exists = staffList.some((s) => s.id === saved.id);
      const nextList = exists
        ? staffList.map((s) => (s.id === saved.id ? saved : s))
        : [...staffList, saved].sort((a, b) => a.name.localeCompare(b.name));
      onStaffChanged(nextList);
      setModalOpen(false);
      onToast(
        language === 'ku'
          ? `کارمەندی کۆگا (${saved.username}) پاشەکەوت کرا.`
          : language === 'ar'
            ? `تم حفظ موظف المخزن (${saved.username}).`
            : `Warehouse picker "${saved.username}" saved.`,
        'success'
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Failed to save warehouse employee.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(staff: WarehouseStaffRecord) {
    try {
      const saved = await saveWarehouseStaffAdmin(actor, {
        id: staff.id,
        name: staff.name,
        username: staff.username,
        existingPasswordHash: staff.passwordHash,
        assignedZone: staff.assignedZone,
        isActive: !staff.isActive,
      });
      onStaffChanged(staffList.map((s) => (s.id === saved.id ? saved : s)));
      onToast(
        saved.isActive ? `${saved.name} enabled.` : `${saved.name} paused.`,
        'success'
      );
    } catch {
      onToast('Could not update employee status.', 'error');
    }
  }

  async function handleDelete(staff: WarehouseStaffRecord) {
    setDeletingId(staff.id);
    try {
      await deleteWarehouseStaffAdmin(actor, staff);
      onStaffChanged(staffList.filter((s) => s.id !== staff.id));
      onToast(`Removed ${staff.name} (${staff.username}).`, 'success');
    } catch {
      onToast('Could not delete employee.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div data-testid="admin-warehouse-tab" className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-black text-slate-900">
            {language === 'ku'
              ? 'ستافی کۆگا و پێوانەی خێرایی'
              : language === 'ar'
                ? 'طاقم المخزن وسرعة التجهيز'
                : 'Warehouse Staff & Packing Speed'}
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-600">
            {language === 'ku'
              ? 'دروستکردنی هەژماری کارمەندی کۆگا بۆ پۆرتاڵی /warehouse و چاودێریکردنی کاتی کۆکردنەوەی هەر داواکارییەک.'
              : language === 'ar'
                ? 'إدارة حسابات موظفي التجهيز لبوابة /warehouse ومتابعة سرعة تجهيز الطلبات مباشرة.'
                : 'Manage /warehouse picker logins and monitor live packing speed per employee.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/warehouse"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {language === 'ku'
                ? 'کردنەوەی /warehouse'
                : language === 'ar'
                  ? 'فتح /warehouse'
                  : 'Open /warehouse'}
            </span>
          </a>
          <button
            type="button"
            onClick={openCreateModal}
            data-testid="add-warehouse-staff-btn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>
              {language === 'ku'
                ? 'زیادکردنی کارمەند'
                : language === 'ar'
                  ? 'إضافة موظف مخزن'
                  : 'Add Picker Account'}
            </span>
          </button>
        </div>
      </div>

      {/* Zero-Price & Isolation Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>
          {language === 'ku'
            ? 'پاراستنی تەواو: کارمەندانی کۆگا لە /warehouse تەنها وێنەی گەورە، کۆدی کاڵا (SKU) و ژمارە دەبینن — هیچ نرخێک (IQD) پیشان نادرێت و ناتوانن بچنە ناو /admin.'
            : language === 'ar'
              ? 'حماية كاملة: يرى موظفو المخزن في /warehouse الصور الكبيرة وأكواد المنتجات والكميات فقط بدون أي أسعار، ولا يمكنهم فتح /admin.'
              : 'Strict Role Isolation: Warehouse accounts only work on /warehouse (big photos, SKU codes, quantities — ZERO prices) and cannot unlock /admin.'}
        </span>
      </div>

      {/* 4 Speed KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DCE5DE] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <Users className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Active Pickers</span>
          </div>
          <p className="mt-2 font-display text-2xl font-black text-slate-900 tabular-nums">
            {summary.activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#DCE5DE] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <PackageCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Total Orders Packed</span>
          </div>
          <p className="mt-2 font-display text-2xl font-black text-slate-900 tabular-nums">
            {summary.totalPacked}
          </p>
        </div>
        <div className="rounded-2xl border border-[#DCE5DE] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <Timer className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span>Avg Packing Speed</span>
          </div>
          <p className="mt-2 font-display text-2xl font-black text-slate-900 tabular-nums">
            {summary.overallAvgSec > 0
              ? formatPackingDuration(summary.overallAvgSec)
              : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[#DCE5DE] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <Clock className="h-4 w-4 text-sky-600" aria-hidden="true" />
            <span>Packing Right Now</span>
          </div>
          <p className="mt-2 font-display text-2xl font-black text-slate-900 tabular-nums">
            {summary.currentlyPacking}
          </p>
        </div>
      </div>

      {/* Employee Speed Performance Table */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE5DE] bg-white shadow-xs">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="font-display text-sm font-black text-slate-900">
            {language === 'ku'
              ? 'خشتەی کارکردن و خێرایی کارمەندان'
              : language === 'ar'
                ? 'جدول أداء وسرعة موظفي المخزن'
                : 'Employee Speed Performance Table'}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 text-start">Employee</th>
                <th className="px-4 py-3 text-start">Username</th>
                <th className="px-4 py-3 text-start">Zone</th>
                <th className="px-4 py-3 text-start">Status</th>
                <th className="px-4 py-3 text-end">Orders Packed</th>
                <th className="px-4 py-3 text-end">Avg Packing Time</th>
                <th className="px-4 py-3 text-end">Fastest Order</th>
                <th className="px-4 py-3 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {performanceRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No warehouse staff yet. Add your first picker or click &quot;Sync Test Accounts&quot; above.
                  </td>
                </tr>
              ) : (
                performanceRows.map((row) => {
                  const staffRecord = row.staff;
                  return (
                    <tr key={staffRecord.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>{staffRecord.name}</span>
                          {row.activePackingCount > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                              Packing ({row.activePackingCount})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-700" dir="ltr">
                        {staffRecord.username}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-600">
                        {staffRecord.assignedZone}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(staffRecord)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                            staffRecord.isActive
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'
                          }`}
                        >
                          <UserCheck className="h-3 w-3" aria-hidden="true" />
                          <span>{staffRecord.isActive ? 'Active' : 'Paused'}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-end font-display text-sm font-black text-slate-900 tabular-nums">
                        {row.ordersPacked}
                      </td>
                      <td className="px-4 py-3 text-end font-bold text-emerald-700 tabular-nums">
                        {row.ordersPacked > 0 && row.averagePackingSeconds !== null
                          ? `${row.averagePackingMinutes} min (${formatPackingDuration(row.averagePackingSeconds)})`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-end font-semibold text-slate-700 tabular-nums">
                        {row.fastestOrderSeconds !== null
                          ? formatPackingDuration(row.fastestOrderSeconds)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-end">
                        {staffRecord && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(staffRecord)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              title="Edit picker"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === staffRecord.id}
                              onClick={() => void handleDelete(staffRecord)}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                              title="Delete picker"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Picker Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-black text-slate-900">
                {editingStaff ? 'Edit Warehouse Picker' : 'Add Warehouse Picker'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-extrabold text-slate-600">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Karwan Ahmad"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-600">
                  Login Username * (lowercase letters/numbers)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  disabled={Boolean(editingStaff)}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. staff2"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm font-bold disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-600">
                  {editingStaff
                    ? 'New Password (leave blank to keep current)'
                    : 'Login Password *'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required={!editingStaff}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="e.g. 1234"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-600">
                  Assigned Zone / Aisle
                </label>
                <input
                  type="text"
                  value={assignedZone}
                  onChange={(e) => setAssignedZone(e.target.value)}
                  placeholder="e.g. Erbil Central Aisle"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                <span>Account active (allowed to log in at /warehouse)</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Save Employee</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
