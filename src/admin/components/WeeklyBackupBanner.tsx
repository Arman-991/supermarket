import { Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import type { WeeklyBackupDueStatus } from '../../utils/excelProducts';
import type { AdminDictionary } from '../i18n/adminTranslations';

interface WeeklyBackupBannerProps {
  t: AdminDictionary;
  dueStatus: WeeklyBackupDueStatus;
  downloading: boolean;
  onDownloadBackup: () => Promise<void>;
}

export function WeeklyBackupBanner({
  t,
  dueStatus,
  downloading,
  onDownloadBackup,
}: WeeklyBackupBannerProps) {
  if (!dueStatus.isDue) return null;

  const bodyText = dueStatus.neverBackedUp
    ? t.backup.reminderNeverBody
    : t.backup.reminderOverdueBody.replace(
        '{days}',
        String(dueStatus.daysSince ?? 7)
      );

  return (
    <div
      data-testid="weekly-backup-banner"
      role="region"
      aria-label={t.backup.reminderTitle}
      className="mb-4 flex flex-col justify-between gap-3 rounded-2xl border border-[#F2D59B] bg-[#FFFBEB] p-4 shadow-xs sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
          <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#78350F]">
            {t.backup.reminderTitle}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-[#92400E]">
            {bodyText}
          </p>
        </div>
      </div>

      <button
        type="button"
        data-testid="weekly-backup-download-btn"
        disabled={downloading}
        onClick={() => void onDownloadBackup()}
        className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#15663C] px-4 text-xs font-bold text-white shadow-xs transition-transform hover:bg-[#105230] active:scale-95 disabled:opacity-60"
      >
        {downloading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {downloading ? t.backup.downloading : t.backup.downloadCta}
        </span>
      </button>
    </div>
  );
}
