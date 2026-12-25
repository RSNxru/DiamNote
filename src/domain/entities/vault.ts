import { z } from "zod";

export const syncReportSchema = z.object({
  added: z.number(),
  updated: z.number(),
  restored: z.number(),
  folders: z.number(),
  files: z.number(),
});

export const storageInfoSchema = z.object({
  vaultPath: z.string(),
  recovered: z.boolean(),
  sync: syncReportSchema,
});

export const importReportSchema = z.object({
  notes: z.number(),
  folders: z.number(),
  files: z.number(),
  skipped: z.number(),
  failed: z.array(z.string()),
});

export const backupOverviewSchema = z.object({
  directory: z.string(),
  isDefault: z.boolean(),
  backups: z.array(
    z.object({
      fileName: z.string(),
      size: z.number(),
      createdAt: z.string(),
    }),
  ),
});

export type SyncReport = z.infer<typeof syncReportSchema>;
export type StorageInfo = z.infer<typeof storageInfoSchema>;
export type ImportReport = z.infer<typeof importReportSchema>;
export type BackupOverview = z.infer<typeof backupOverviewSchema>;
