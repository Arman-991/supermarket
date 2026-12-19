import { useMemo, useState } from 'react';
import {
  Bike,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  PackageCheck,
  Plus,
  Shield,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { StoreHubSvg } from '../../components/icons/BrandIcons';
import { formatOrderTimestamp } from '../../i18n/format';
import type {
  AdminRole,
  AdminUserRecord,
  DriverAccountRecord,
  Language,
  WarehouseStaffRecord,
} from '../../types/grocery';
import type { AdminDictionary } from '../i18n/adminTranslations';
import {
  deleteAdminUserRecord,
  deleteDriverAccountAdmin,
  deleteWarehouseStaffAdmin,
  saveAdminUserRecord,
  saveDriverAccountAdmin,
  saveWarehouseStaffAdmin,
  type AdminActor,
} from '../services/adminFirestoreService';

interface AdminUsersTabProps {
  t: AdminDictionary;
  language: Language;
  actor: AdminActor;
  admins: AdminUserRecord[];
  warehouseStaff?: WarehouseStaffRecord[];
  drivers?: DriverAccountRecord[];
  ownerUsername?: string;
  ordersCount?: number;
  loading: boolean;
  seedingAccounts?: boolean;
  onSeedTestAccounts?: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
  onOpenResetOrders?: () => void;
}

type TeamRoleFilter = 'all' | 'admin' | 'staff' | 'driver';
type AccountEditorKind = 'admin' | 'staff' | 'driver';

interface UnifiedAccountRow {
  key: string;
  kind: AccountEditorKind;
  id: string;
  displayName: string;
  identifier: string;
  roleBadge: string;
  subInfo: string;
  isActive: boolean;
  isTemporary: boolean;
  isProtectedSelf: boolean;
  createdAtMs?: number;
  adminRecord?: AdminUserRecord;
  staffRecord?: WarehouseStaffRecord;
  driverRecord?: DriverAccountRecord;
}

interface AccountModalDraft {
  mode: 'create' | 'edit';
  kind: AccountEditorKind;
  originalId?: string;
  // Admin fields
  uid: string;
  email: string;
  adminRole: AdminRole;
  // Shared staff/driver fields
  name: string;
  username: string;
  passwordOrPin: string;
  existingPasswordHash?: string;
  assignedZone: string;
  phone: string;
  driverCode: string;
  vehicle: string;
  isActive: boolean;
}

const TEMP_IDENTIFIERS = new Set(['staff1', 'driver1', 'test', 'demo']);

function looksTemporary(identifier: string, name: string): boolean {
  const lowerId = identifier.trim().toLowerCase();
  const lowerName = name.trim().toLowerCase();
  if (TEMP_IDENTIFIERS.has(lowerId)) return true;
  return (
    lowerId.includes('temp') ||
    lowerId.includes('test') ||
    lowerId.includes('demo') ||
    lowerName.includes('temp') ||
    lowerName.includes('test')
  );
}

export function AdminUsersTab({
  t,
  language,
  actor,
  admins,
  warehouseStaff = [],
  drivers = [],
  ordersCount = 0,
  loading,
  seedingAccounts = false,
  onSeedTestAccounts,
  onRefresh,
  onToast,
  onOpenResetOrders,
}: AdminUsersTabProps) {
  const [roleFilter, setRoleFilter] = useState<TeamRoleFilter>('all');
  const [portalLinksOpen, setPortalLinksOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const [modalDraft, setModalDraft] = useState<AccountModalDraft | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedAccountRow | null>(null);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://suppermart.app';

  const copy = useMemo(() => {
    if (language === 'ku') {
      return {
        heading: 'بەڕێوەبردنی تیم و هەژمارە کاتییەکان',
        subheading:
          'هەموو هەژمارەکانی ئەدمین، کۆگا (ستاف)، و شۆفێر لە Firestore — زیادکردن، دەستکاری، یان سڕینەوەی هەمیشەیی.',
        addAccount: 'زیادکردنی هەژمار',
        allTab: 'هەموو',
        adminTab: 'ئەدمین',
        staffTab: 'کۆگا / ستاف',
        driverTab: 'شۆفێر',
        active: 'چالاک',
        disabled: 'ناچالاک',
        temporary: 'کاتی / تاقیکاری',
        currentOwner: 'خاوەنی ئێستا',
        edit: 'دەستکاری',
        delete: 'سڕینەوە',
        cancel: 'پاشگەزبوونەوە',
        saveChanges: 'پاشەکەوتکردن',
        createAccount: 'دروستکردنی هەژمار',
        confirmDeleteTitle: 'سڕینەوەی هەمیشەیی هەژمار',
        confirmDeleteBody:
          'ئەم هەژمارە بە تەواوی لە Firestore دەسڕێتەوە و چیتر ناتوانێت بچێتە ژوورەوە و بە خۆکار دروست ناکرێتەوە.',
        quickPortalsTitle: 'لینکی خێرای پۆرتاڵەکان',
        quickPortalsSub: 'کردنەوە یان کۆپیکردنی ناونیشانی فرۆشگا، کۆگا، شۆفێر، و ئەدمین',
        seedSampleBtn: 'دروستکردنی هەژمارە تاقیکارییەکان (دەستی)',
        seeding: 'دروستدەکرێت...',
        open: 'کردنەوە',
        emptyList: 'هیچ هەژمارێک لەم بەشەدا نییە.',
      };
    }
    if (language === 'ar') {
      return {
        heading: 'إدارة الفريق والحسابات المؤقتة',
        subheading:
          'جميع حسابات الإدارة والمخزن (الموظفين) والسائقين في Firestore — إضافة أو تعديل أو حذف نهائي.',
        addAccount: 'إضافة حساب',
        allTab: 'الكل',
        adminTab: 'الإدارة',
        staffTab: 'المخزن / الموظفين',
        driverTab: 'السائقين',
        active: 'نشط',
        disabled: 'معطل',
        temporary: 'مؤقت / تجريبي',
        currentOwner: 'المالك الحالي',
        edit: 'تعديل',
        delete: 'حذف',
        cancel: 'إلغاء',
        saveChanges: 'حفظ التغييرات',
        createAccount: 'إنشاء الحساب',
        confirmDeleteTitle: 'حذف الحساب نهائياً',
        confirmDeleteBody:
          'سيتم حذف هذا الحساب نهائياً من Firestore ولن يتمكن من تسجيل الدخول ولن يُعاد إنشاؤه تلقائياً.',
        quickPortalsTitle: 'روابط البوابات السريعة',
        quickPortalsSub: 'فتح أو نسخ روابط المتجر والمخزن والسائق والإدارة',
        seedSampleBtn: 'إنشاء حسابات تجريبية (يدوي)',
        seeding: 'جاري الإنشاء...',
        open: 'فتح',
        emptyList: 'لا توجد حسابات في هذا القسم.',
      };
    }
    return {
      heading: 'Team & Temporary Accounts',
      subheading:
        'Manage all live Admin, Warehouse Staff, and Driver accounts stored in Firestore — add, edit, disable, or permanently delete.',
      addAccount: 'Add Account',
      allTab: 'All',
      adminTab: 'Admin',
      staffTab: 'Staff / Warehouse',
      driverTab: 'Driver',
      active: 'Active',
      disabled: 'Disabled',
      temporary: 'Temporary / Test',
      currentOwner: 'Current Owner',
      edit: 'Edit',
      delete: 'Delete',
      cancel: 'Cancel',
      saveChanges: 'Save Changes',
      createAccount: 'Create Account',
      confirmDeleteTitle: 'Permanently Delete Account',
      confirmDeleteBody:
        'This account will be permanently deleted from Firestore, immediately losing portal access without being auto-recreated.',
      quickPortalsTitle: 'Quick Portal Links',
      quickPortalsSub: 'Open or copy Customer, Warehouse, Driver, and Admin URLs',
      seedSampleBtn: 'Create Sample Test Accounts (Manual)',
      seeding: 'Creating...',
      open: 'Open',
      emptyList: 'No accounts found in this group.',
    };
  }, [language]);

  const unifiedRows = useMemo<UnifiedAccountRow[]>(() => {
    const list: UnifiedAccountRow[] = [];

    for (const adm of admins) {
      const isSelf =
        adm.uid === actor.uid ||
        (Boolean(actor.email) &&
          adm.email.toLowerCase() === actor.email.toLowerCase() &&
          adm.role === 'owner');
      list.push({
        key: `admin:${adm.uid}`,
        kind: 'admin',
        id: adm.uid,
        displayName: adm.email,
        identifier: adm.uid,
        roleBadge: adm.role === 'owner' ? t.ownerRole : t.staffRole,
        subInfo: `UID: ${adm.uid}`,
        isActive: true,
        isTemporary: !isSelf && looksTemporary(adm.uid, adm.email),
        isProtectedSelf: isSelf,
        createdAtMs: adm.createdAtMs,
        adminRecord: adm,
      });
    }

    for (const st of warehouseStaff) {
      list.push({
        key: `staff:${st.id}`,
        kind: 'staff',
        id: st.id,
        displayName: st.name,
        identifier: st.username,
        roleBadge: copy.staffTab,
        subInfo: `@${st.username} · ${st.assignedZone || 'Main Warehouse'}`,
        isActive: st.isActive !== false,
        isTemporary: looksTemporary(st.username, st.name),
        isProtectedSelf: false,
        createdAtMs: st.createdAtMs,
        staffRecord: st,
      });
    }

    for (const drv of drivers) {
      list.push({
        key: `driver:${drv.id}`,
        kind: 'driver',
        id: drv.id,
        displayName: drv.name,
        identifier: drv.driverCode || drv.id,
        roleBadge: copy.driverTab,
        subInfo: `${drv.phone} · ${drv.driverCode || drv.id} · ${drv.vehicle || 'Motorcycle'}`,
        isActive: drv.isActive !== false,
        isTemporary: looksTemporary(drv.id, drv.name) || looksTemporary(drv.driverCode || '', drv.name),
        isProtectedSelf: false,
        createdAtMs: drv.createdAtMs,
        driverRecord: drv,
      });
    }

    return list;
  }, [admins, warehouseStaff, drivers, actor.uid, actor.email, t.ownerRole, t.staffRole, copy.staffTab, copy.driverTab]);

  const filteredRows = useMemo(() => {
    if (roleFilter === 'all') return unifiedRows;
    return unifiedRows.filter((row) => row.kind === roleFilter);
  }, [unifiedRows, roleFilter]);

  const counts = useMemo(
    () => ({
      all: unifiedRows.length,
      admin: admins.length,
      staff: warehouseStaff.length,
      driver: drivers.length,
    }),
    [unifiedRows.length, admins.length, warehouseStaff.length, drivers.length]
  );

  const openCreateModal = (defaultKind: AccountEditorKind = 'staff') => {
    setErrorText(null);
    setModalDraft({
      mode: 'create',
      kind: defaultKind,
      uid: '',
      email: '',
      adminRole: 'staff',
      name: '',
      username: '',
      passwordOrPin: '',
      assignedZone: 'Erbil Central Aisle',
      phone: '',
      driverCode: '',
      vehicle: 'Motorcycle',
      isActive: true,
    });
  };

  const openEditModal = (row: UnifiedAccountRow) => {
    setErrorText(null);
    if (row.kind === 'admin' && row.adminRecord) {
      setModalDraft({
        mode: 'edit',
        kind: 'admin',
        originalId: row.adminRecord.uid,
        uid: row.adminRecord.uid,
        email: row.adminRecord.email,
        adminRole: row.adminRecord.role,
        name: '',
        username: '',
        passwordOrPin: '',
        assignedZone: '',
        phone: '',
        driverCode: '',
        vehicle: '',
        isActive: true,
      });
    } else if (row.kind === 'staff' && row.staffRecord) {
      setModalDraft({
        mode: 'edit',
        kind: 'staff',
        originalId: row.staffRecord.id,
        uid: '',
        email: '',
        adminRole: 'staff',
        name: row.staffRecord.name,
        username: row.staffRecord.username,
        passwordOrPin: '',
        existingPasswordHash: row.staffRecord.passwordHash,
        assignedZone: row.staffRecord.assignedZone || 'Main Warehouse',
        phone: '',
        driverCode: '',
        vehicle: '',
        isActive: row.staffRecord.isActive !== false,
      });
    } else if (row.kind === 'driver' && row.driverRecord) {
      setModalDraft({
        mode: 'edit',
        kind: 'driver',
        originalId: row.driverRecord.id,
        uid: '',
        email: '',
        adminRole: 'staff',
        name: row.driverRecord.name,
        username: row.driverRecord.id,
        passwordOrPin: row.driverRecord.pin || '',
        assignedZone: '',
        phone: row.driverRecord.phone,
        driverCode: row.driverRecord.driverCode || row.driverRecord.id,
        vehicle: row.driverRecord.vehicle || 'Motorcycle',
        isActive: row.driverRecord.isActive !== false,
      });
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalDraft) return;
    setErrorText(null);
    setSaving(true);

    try {
      if (modalDraft.kind === 'admin') {
        const cleanUid = modalDraft.uid.trim();
        const cleanEmail = modalDraft.email.trim();
        if (!cleanUid || !cleanEmail) {
          throw new Error('Admin UID and Email are required.');
        }
        await saveAdminUserRecord(actor, cleanUid, cleanEmail, modalDraft.adminRole);
        if (
          modalDraft.mode === 'edit' &&
          modalDraft.originalId &&
          modalDraft.originalId !== cleanUid
        ) {
          const oldRec = admins.find((a) => a.uid === modalDraft.originalId);
          if (oldRec && oldRec.uid !== actor.uid) {
            await deleteAdminUserRecord(actor, oldRec);
          }
        }
        onToast?.(`Saved admin account (${cleanEmail}).`);
      } else if (modalDraft.kind === 'staff') {
        const cleanName = modalDraft.name.trim();
        const cleanUsername = modalDraft.username.trim().toLowerCase();
        const saved = await saveWarehouseStaffAdmin(actor, {
          id: modalDraft.originalId,
          name: cleanName,
          username: cleanUsername,
          password: modalDraft.passwordOrPin.trim() || undefined,
          existingPasswordHash: modalDraft.existingPasswordHash,
          assignedZone: modalDraft.assignedZone.trim() || 'Main Warehouse',
          isActive: modalDraft.isActive,
        });
        if (
          modalDraft.mode === 'edit' &&
          modalDraft.originalId &&
          modalDraft.originalId !== saved.id
        ) {
          const oldStaff = warehouseStaff.find((s) => s.id === modalDraft.originalId);
          if (oldStaff) {
            await deleteWarehouseStaffAdmin(actor, oldStaff);
          }
        }
        onToast?.(`Saved warehouse staff account (@${saved.username}).`);
      } else if (modalDraft.kind === 'driver') {
        const cleanId = modalDraft.username.trim() || modalDraft.originalId || undefined;
        const saved = await saveDriverAccountAdmin(actor, {
          id: cleanId,
          name: modalDraft.name.trim(),
          phone: modalDraft.phone.trim(),
          driverCode: modalDraft.driverCode.trim() || cleanId,
          pin: modalDraft.passwordOrPin.trim(),
          vehicle: modalDraft.vehicle.trim() || 'Motorcycle',
          isActive: modalDraft.isActive,
        });
        if (
          modalDraft.mode === 'edit' &&
          modalDraft.originalId &&
          modalDraft.originalId !== saved.id
        ) {
          const oldDrv = drivers.find((d) => d.id === modalDraft.originalId);
          if (oldDrv) {
            await deleteDriverAccountAdmin(actor, oldDrv);
          }
        }
        onToast?.(`Saved driver account (${saved.name}).`);
      }

      setModalDraft(null);
      await onRefresh();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to save account.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.isProtectedSelf) return;
    setErrorText(null);
    setSaving(true);
    try {
      if (deleteTarget.kind === 'admin' && deleteTarget.adminRecord) {
        await deleteAdminUserRecord(actor, deleteTarget.adminRecord);
      } else if (deleteTarget.kind === 'staff' && deleteTarget.staffRecord) {
        await deleteWarehouseStaffAdmin(actor, deleteTarget.staffRecord);
      } else if (deleteTarget.kind === 'driver' && deleteTarget.driverRecord) {
        await deleteDriverAccountAdmin(actor, deleteTarget.driverRecord);
      }
      onToast?.(`Permanently deleted ${deleteTarget.displayName}.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to delete account.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPortal = async (id: string, path: string) => {
    try {
      await navigator.clipboard.writeText(`${origin}${path}`);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const portalLinks = [
    {
      id: 'customer',
      title: language === 'ku' ? 'فرۆشگای کڕیار' : language === 'ar' ? 'متجر العميل' : 'Customer Store',
      path: '/',
      icon: Smartphone,
    },
    {
      id: 'warehouse',
      title: language === 'ku' ? 'پۆرتاڵی کۆگا' : language === 'ar' ? 'بوابة المخزن' : 'Warehouse Portal',
      path: '/warehouse',
      icon: PackageCheck,
    },
    {
      id: 'driver',
      title: language === 'ku' ? 'پۆرتاڵی شۆفێر' : language === 'ar' ? 'بوابة السائق' : 'Driver Portal',
      path: '/driver',
      icon: Bike,
    },
    {
      id: 'admin',
      title: language === 'ku' ? 'پانێڵی ئەدمین' : language === 'ar' ? 'لوحة الإدارة' : 'Admin Panel',
      path: '/admin',
      icon: Shield,
    },
  ];

  return (
    <div data-testid="admin-users-team-tab" className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-black text-slate-900">
            {copy.heading}
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm">
            {copy.subheading}
          </p>
        </div>
        <button
          type="button"
          data-testid="team-add-account-btn"
          onClick={() => openCreateModal(roleFilter === 'all' ? 'staff' : roleFilter)}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{copy.addAccount}</span>
        </button>
      </div>

      {errorText && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700"
        >
          {errorText}
        </div>
      )}

      {/* Role Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: copy.allTab, count: counts.all },
            { id: 'admin', label: copy.adminTab, count: counts.admin },
            { id: 'staff', label: copy.staffTab, count: counts.staff },
            { id: 'driver', label: copy.driverTab, count: counts.driver },
          ] as Array<{ id: TeamRoleFilter; label: string; count: number }>
        ).map((tab) => {
          const active = roleFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`team-filter-${tab.id}`}
              onClick={() => setRoleFilter(tab.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#059669] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Firestore Team & Temporary Accounts Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {loading && unifiedRows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{t.common.loading}</p>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center">
            <Users className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-500">{copy.emptyList}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRows.map((row) => (
              <div
                key={row.key}
                data-testid={`team-account-row-${row.kind}-${row.id}`}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        row.kind === 'admin'
                          ? 'bg-emerald-50 text-emerald-700'
                          : row.kind === 'staff'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-sky-50 text-sky-700'
                      }`}
                    >
                      {row.kind === 'admin' ? (
                        <Shield className="h-4 w-4" aria-hidden="true" />
                      ) : row.kind === 'staff' ? (
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Bike className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <span className="truncate text-sm font-extrabold text-slate-900">
                      {row.displayName}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        row.kind === 'admin'
                          ? 'bg-emerald-100 text-emerald-800'
                          : row.kind === 'staff'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-sky-100 text-sky-900'
                      }`}
                    >
                      {row.roleBadge}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        row.isActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {row.isActive ? copy.active : copy.disabled}
                    </span>
                    {row.isTemporary && (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        {copy.temporary}
                      </span>
                    )}
                    {row.isProtectedSelf && (
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                        {copy.currentOwner}
                      </span>
                    )}
                  </div>
                  <p className="truncate font-mono text-xs text-slate-500">
                    {row.subInfo}
                    {row.createdAtMs
                      ? ` · ${formatOrderTimestamp(row.createdAtMs, language)}`
                      : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    disabled={saving}
                    data-testid={`team-edit-${row.kind}-${row.id}`}
                    onClick={() => openEditModal(row)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copy.edit}</span>
                  </button>
                  {!row.isProtectedSelf && (
                    <button
                      type="button"
                      disabled={saving}
                      data-testid={`team-delete-${row.kind}-${row.id}`}
                      onClick={() => setDeleteTarget(row)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{copy.delete}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible Quick Portal Links Drawer (Users/Team Tab ONLY — Collapsed by Default, Zero Plaintext Passwords) */}
      <section
        data-testid="team-quick-portal-links"
        className="rounded-2xl border border-slate-200 bg-white shadow-2xs"
      >
        <button
          type="button"
          aria-expanded={portalLinksOpen}
          data-testid="toggle-quick-portal-links-btn"
          onClick={() => setPortalLinksOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <StoreHubSvg className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-slate-900">{copy.quickPortalsTitle}</p>
              <p className="text-[11px] font-medium text-slate-500">{copy.quickPortalsSub}</p>
            </div>
          </div>
          {portalLinksOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          )}
        </button>

        {portalLinksOpen && (
          <div className="border-t border-slate-100 p-4 space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {portalLinks.map((portal) => {
                const Icon = portal.icon;
                const isCopied = copiedId === portal.id;
                return (
                  <div
                    key={portal.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-slate-900">
                          {portal.title}
                        </p>
                        <p dir="ltr" className="truncate font-mono text-[11px] text-slate-500">
                          {portal.path}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <a
                        href={portal.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${copy.open} ${portal.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:text-emerald-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyPortal(portal.id, portal.path)}
                        aria-label={`Copy ${portal.path}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:text-emerald-700"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {onSeedTestAccounts && (
              <div className="flex items-center justify-end border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={seedingAccounts}
                  data-testid="manual-seed-test-accounts-btn"
                  onClick={() => void onSeedTestAccounts()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{seedingAccounts ? copy.seeding : copy.seedSampleBtn}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Owner-only Order History Reset Card */}
      {onOpenResetOrders && actor.role === 'owner' && (
        <section className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-black text-rose-900">
              {language === 'ku'
                ? 'سڕینەوەی داواکارییەکان و ڕیسێتکردنی تۆماری تاقیکردنەوە'
                : language === 'ar'
                  ? 'حذف الطلبات وإعادة ضبط سجل الاختبار'
                  : 'Security & Reset — Delete Test Orders'}
            </h3>
            <p className="mt-1 text-xs font-medium text-rose-800/90 tabular-nums">
              {language === 'ku'
                ? `${ordersCount} داواکاری تۆمارکراوە · تەنها بە وشەی نهێنی خاوەن کار دەکرێتەوە.`
                : language === 'ar'
                  ? `${ordersCount} طلب محفوظ · يتطلب كلمة مرور المالك للتأكيد.`
                  : `${ordersCount} orders stored · Protected by Owner Login Password.`}
            </p>
          </div>
          <button
            type="button"
            data-testid="admins-open-reset-modal-btn"
            onClick={onOpenResetOrders}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-rose-600 bg-white px-4 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 active:scale-[0.98]"
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {language === 'ku'
                ? 'سڕینەوەی داواکارییەکان'
                : language === 'ar'
                  ? 'حذف الطلبات والسجل'
                  : 'Delete Orders / Reset History'}
            </span>
          </button>
        </section>
      )}

      {/* Add / Edit Account Modal */}
      {modalDraft && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="team-account-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(e) => void handleSaveModal(e)}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-black text-slate-900">
                {modalDraft.mode === 'create' ? copy.addAccount : copy.edit}
              </h3>
              <button
                type="button"
                onClick={() => setModalDraft(null)}
                aria-label={t.common.close}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {modalDraft.mode === 'create' && (
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'staff', label: copy.staffTab },
                    { id: 'driver', label: copy.driverTab },
                    { id: 'admin', label: copy.adminTab },
                  ] as Array<{ id: AccountEditorKind; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setModalDraft((prev) =>
                        prev ? { ...prev, kind: opt.id } : prev
                      )
                    }
                    className={`rounded-lg py-2 text-xs font-extrabold transition ${
                      modalDraft.kind === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {modalDraft.kind === 'admin' && (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {t.admins.uidLabel}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={modalDraft.uid}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, uid: e.target.value } : p))
                    }
                    placeholder="Firebase Auth UID"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 font-mono text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {t.admins.emailLabel}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={modalDraft.email}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, email: e.target.value } : p))
                    }
                    placeholder="staff@suppermart.iq"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {t.admins.roleLabel}
                  </label>
                  <select
                    value={modalDraft.adminRole}
                    onChange={(e) =>
                      setModalDraft((p) =>
                        p ? { ...p, adminRole: e.target.value as AdminRole } : p
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-[#059669] focus:outline-none"
                  >
                    <option value="staff">{t.staffRole} (Orders &amp; Products)</option>
                    <option value="owner">{t.ownerRole} (Full Access)</option>
                  </select>
                </div>
              </div>
            )}

            {modalDraft.kind === 'staff' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={modalDraft.name}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, name: e.target.value } : p))
                    }
                    placeholder="Karwan Picker"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Username
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={modalDraft.username}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, username: e.target.value } : p))
                    }
                    placeholder="picker1"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 font-mono text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {modalDraft.mode === 'create'
                      ? 'Password / PIN'
                      : 'New Password (optional)'}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    required={modalDraft.mode === 'create'}
                    value={modalDraft.passwordOrPin}
                    onChange={(e) =>
                      setModalDraft((p) =>
                        p ? { ...p, passwordOrPin: e.target.value } : p
                      )
                    }
                    placeholder="••••"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Assigned Zone
                  </label>
                  <input
                    type="text"
                    value={modalDraft.assignedZone}
                    onChange={(e) =>
                      setModalDraft((p) =>
                        p ? { ...p, assignedZone: e.target.value } : p
                      )
                    }
                    placeholder="Erbil Central Aisle"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <label className="sm:col-span-2 flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={modalDraft.isActive}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, isActive: e.target.checked } : p))
                    }
                    className="h-4 w-4 rounded accent-[#059669]"
                  />
                  <span>{copy.active}</span>
                </label>
              </div>
            )}

            {modalDraft.kind === 'driver' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Driver Name
                  </label>
                  <input
                    type="text"
                    required
                    value={modalDraft.name}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, name: e.target.value } : p))
                    }
                    placeholder="Soran Delivery"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Driver Username / ID
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={modalDraft.username}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, username: e.target.value } : p))
                    }
                    placeholder="driver2"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 font-mono text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={modalDraft.phone}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, phone: e.target.value } : p))
                    }
                    placeholder="0750 123 4567"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    4-Digit PIN
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    maxLength={4}
                    pattern="[0-9]{4}"
                    value={modalDraft.passwordOrPin}
                    onChange={(e) =>
                      setModalDraft((p) =>
                        p
                          ? {
                              ...p,
                              passwordOrPin: e.target.value.replace(/\D/g, '').slice(0, 4),
                            }
                          : p
                      )
                    }
                    placeholder="1234"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 font-mono text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Vehicle
                  </label>
                  <input
                    type="text"
                    value={modalDraft.vehicle}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, vehicle: e.target.value } : p))
                    }
                    placeholder="Motorcycle / Van"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <label className="sm:col-span-2 flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={modalDraft.isActive}
                    onChange={(e) =>
                      setModalDraft((p) => (p ? { ...p, isActive: e.target.checked } : p))
                    }
                    className="h-4 w-4 rounded accent-[#059669]"
                  />
                  <span>{copy.active}</span>
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalDraft(null)}
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {copy.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                data-testid="team-modal-submit-btn"
                className="min-h-[42px] rounded-xl bg-[#059669] px-5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
              >
                {saving
                  ? t.common.saving
                  : modalDraft.mode === 'create'
                    ? copy.createAccount
                    : copy.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="team-delete-confirm-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-black text-slate-900">
                  {copy.confirmDeleteTitle}
                </h3>
                <p className="mt-1 text-xs font-semibold text-slate-600">
                  {deleteTarget.displayName} ({deleteTarget.roleBadge})
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  {copy.confirmDeleteBody}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                disabled={saving}
                data-testid="team-confirm-delete-btn"
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {saving ? '...' : copy.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
