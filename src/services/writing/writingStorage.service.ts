/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Writing Studio Persistence Service
 * -------------------------------------------------------------------
 * STRICTLY ZERO FIRESTORE USAGE:
 *  - Every document, session, export, and uploaded source lives inside
 *    the user's OWN Google Drive under:
 *      Academic X / Writing Studio /
 *        ├── 01 - Drafts & Documents/
 *        ├── 02 - Paraphraser Sessions/
 *        ├── 03 - Grammar Reports/
 *        ├── 04 - Exports/
 *        ├── 05 - Uploaded Sources/
 *        └── studio_index.json
 *  - IndexedDB provides instant local caching & offline continuity
 *    while the in-memory Google OAuth token is disconnected/expired.
 */

import { getCacheData, setCacheData } from '../../lib/cacheDB';
import {
  createDriveFolderInParent,
  deleteDriveFile,
  ensureDriveAccessToken,
  ensureNestedDriveFolder,
  listDriveItemsInFolderId,
  readDriveFileJson,
  uploadFileToDriveFolderId,
} from '../../lib/googleDriveService';
import {
  WRITING_DRIVE_FOLDERS,
  type WritingDocument,
  type WritingFolderKey,
  type WritingStudioDriveMeta,
  type WritingStudioStoreState,
} from '../../types/writing';
import { getFolderKeyForTool, sanitizeDriveFileName } from '../../utils/writingUtils';

const STUDIO_INDEX_NAME = 'studio_index.json';

function cacheKey(uid: string): string {
  return `user_writing_studio_${uid}`;
}

export async function loadLocalWritingStudio(uid: string): Promise<WritingStudioStoreState> {
  if (!uid) {
    return { documents: [], driveMeta: { folderIds: {} } };
  }
  const saved = await getCacheData<WritingStudioStoreState>(cacheKey(uid));
  if (!saved || typeof saved !== 'object') {
    return { documents: [], driveMeta: { folderIds: {} } };
  }
  return {
    documents: Array.isArray(saved.documents) ? saved.documents : [],
    driveMeta:
      saved.driveMeta && typeof saved.driveMeta === 'object'
        ? { ...saved.driveMeta, folderIds: saved.driveMeta.folderIds || {} }
        : { folderIds: {} },
  };
}

export async function saveLocalWritingStudio(
  uid: string,
  state: WritingStudioStoreState
): Promise<void> {
  if (!uid) return;
  await setCacheData(cacheKey(uid), state);
}

/**
 * Ensures the full organized Writing Studio folder tree exists inside the
 * user's Google Drive: Academic X / Writing Studio / (01–05 subfolders).
 * Safe to call repeatedly — reuses existing folders without duplicating.
 */
export async function ensureWritingStudioDriveFolders(
  existingMeta?: WritingStudioDriveMeta
): Promise<WritingStudioDriveMeta> {
  const accessToken = await ensureDriveAccessToken();
  let rootFolderId = existingMeta?.rootFolderId;

  if (!rootFolderId) {
    rootFolderId = await ensureNestedDriveFolder(accessToken, ['Academic X', 'Writing Studio']);
  }

  const folderIds: Partial<Record<WritingFolderKey, string>> = {
    ...(existingMeta?.folderIds || {}),
  };

  for (const folder of WRITING_DRIVE_FOLDERS) {
    if (!folderIds[folder.key]) {
      folderIds[folder.key] = await createDriveFolderInParent(
        accessToken,
        folder.key,
        rootFolderId
      );
    }
  }

  return {
    rootFolderId,
    folderIds,
    indexFileId: existingMeta?.indexFileId,
    lastSyncedAt: Date.now(),
  };
}

async function saveStudioIndexOnDrive(
  meta: WritingStudioDriveMeta,
  documents: WritingDocument[]
): Promise<WritingStudioDriveMeta> {
  const rootFolderId = meta.rootFolderId;
  if (!rootFolderId) {
    throw new Error('Writing Studio Drive folder is not initialized.');
  }

  let indexFileId = meta.indexFileId;
  if (!indexFileId) {
    const existing = await listDriveItemsInFolderId(rootFolderId, {
      nameExact: STUDIO_INDEX_NAME,
    });
    if (existing.length > 0 && existing[0].id) {
      indexFileId = existing[0].id;
    }
  }

  const indexPayload = {
    app: 'Academic X',
    module: 'Xyra Writing Studio',
    updatedAt: Date.now(),
    documents: documents.map((d) => ({
      id: d.id,
      title: d.title,
      tool: d.tool,
      language: d.language,
      status: d.status,
      wordCount: d.wordCount,
      charCount: d.charCount,
      driveFileId: d.driveFileId,
      driveFolderKey: d.driveFolderKey,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    })),
  };

  const uploaded = await uploadFileToDriveFolderId({
    folderId: rootFolderId,
    fileName: STUDIO_INDEX_NAME,
    mimeType: 'application/json',
    data: JSON.stringify(indexPayload, null, 2),
    existingFileId: indexFileId,
  });

  return {
    ...meta,
    indexFileId: uploaded.id,
    lastSyncedAt: Date.now(),
  };
}

export async function syncWritingDocumentToDrive(
  doc: WritingDocument,
  allDocuments: WritingDocument[],
  existingMeta: WritingStudioDriveMeta
): Promise<{ syncedDoc: WritingDocument; nextMeta: WritingStudioDriveMeta }> {
  const meta = await ensureWritingStudioDriveFolders(existingMeta);
  const folderKey = doc.driveFolderKey || getFolderKeyForTool(doc.tool);
  const folderId = meta.folderIds[folderKey];
  if (!folderId) {
    throw new Error(`Could not resolve Google Drive folder "${folderKey}".`);
  }

  const fileName = sanitizeDriveFileName(`${doc.title} (${doc.id.slice(-5)})`, 'json');
  const uploaded = await uploadFileToDriveFolderId({
    folderId,
    fileName,
    mimeType: 'application/json',
    data: JSON.stringify({ ...doc, driveFolderKey: folderKey }, null, 2),
    existingFileId: doc.driveFileId,
  });

  const now = Date.now();
  const syncedDoc: WritingDocument = {
    ...doc,
    driveFileId: uploaded.id,
    driveFolderKey: folderKey,
    lastSyncedAt: now,
  };

  const mergedDocs = allDocuments.map((item) => (item.id === syncedDoc.id ? syncedDoc : item));
  if (!mergedDocs.some((item) => item.id === syncedDoc.id)) {
    mergedDocs.unshift(syncedDoc);
  }

  const nextMeta = await saveStudioIndexOnDrive(meta, mergedDocs);
  return { syncedDoc, nextMeta };
}

export async function uploadExportToWritingDrive(
  existingMeta: WritingStudioDriveMeta,
  fileName: string,
  mimeType: string,
  data: Blob | string
): Promise<{ fileId: string; webViewLink?: string; nextMeta: WritingStudioDriveMeta }> {
  const meta = await ensureWritingStudioDriveFolders(existingMeta);
  const exportsFolderId = meta.folderIds['04 - Exports'];
  if (!exportsFolderId) {
    throw new Error('Could not resolve 04 - Exports folder on Drive.');
  }
  const uploaded = await uploadFileToDriveFolderId({
    folderId: exportsFolderId,
    fileName,
    mimeType,
    data,
  });
  return { fileId: uploaded.id, webViewLink: uploaded.webViewLink, nextMeta: meta };
}

export async function uploadSourceToWritingDrive(
  existingMeta: WritingStudioDriveMeta,
  file: File
): Promise<{ fileId: string; webViewLink?: string; nextMeta: WritingStudioDriveMeta }> {
  const meta = await ensureWritingStudioDriveFolders(existingMeta);
  const srcFolderId = meta.folderIds['05 - Uploaded Sources'];
  if (!srcFolderId) {
    throw new Error('Could not resolve 05 - Uploaded Sources folder on Drive.');
  }
  const uploaded = await uploadFileToDriveFolderId({
    folderId: srcFolderId,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    data: file,
  });
  return { fileId: uploaded.id, webViewLink: uploaded.webViewLink, nextMeta: meta };
}

export async function pullWritingStudioFromDrive(
  uid: string,
  localState: WritingStudioStoreState
): Promise<{ merged: WritingStudioStoreState; pulledCount: number }> {
  const meta = await ensureWritingStudioDriveFolders(localState.driveMeta);
  const docFolderKeys: WritingFolderKey[] = [
    '01 - Drafts & Documents',
    '02 - Paraphraser Sessions',
    '03 - Grammar Reports',
  ];

  const byId = new Map<string, WritingDocument>();
  for (const doc of localState.documents) {
    byId.set(doc.id, doc);
  }

  let pulledCount = 0;
  for (const key of docFolderKeys) {
    const folderId = meta.folderIds[key];
    if (!folderId) continue;
    const files = await listDriveItemsInFolderId(folderId);
    for (const f of files) {
      if (!f.name.toLowerCase().endsWith('.json')) continue;
      try {
        const remote = await readDriveFileJson<WritingDocument>(f.id);
        if (!remote || typeof remote !== 'object' || !remote.id || !remote.title) continue;
        const normalized: WritingDocument = {
          ...remote,
          driveFileId: f.id,
          driveFolderKey: key,
          lastSyncedAt: remote.lastSyncedAt || Date.now(),
        };
        const existing = byId.get(normalized.id);
        if (!existing || (normalized.updatedAt || 0) >= (existing.updatedAt || 0)) {
          byId.set(normalized.id, normalized);
          pulledCount++;
        }
      } catch {
        // skip unreadable individual files
      }
    }
  }

  const nextDocs = Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const merged: WritingStudioStoreState = {
    documents: nextDocs,
    driveMeta: {
      ...meta,
      lastSyncedAt: Date.now(),
    },
  };

  await saveLocalWritingStudio(uid, merged);
  return { merged, pulledCount };
}

export async function removeWritingDocumentFromDrive(driveFileId?: string): Promise<void> {
  if (!driveFileId) return;
  try {
    await deleteDriveFile(driveFileId);
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    // Treat already-deleted Drive files as removed gracefully
    if (msg.includes('404') || msg.includes('not found')) return;
    throw err;
  }
}

export function triggerTextDownload(fileName: string, content: string, mimeType = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
