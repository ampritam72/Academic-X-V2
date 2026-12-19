/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Research Hub Persistence Service
 * -------------------------------------------------------------------
 * STRICTLY ZERO FIRESTORE USAGE:
 *  - All structured workspace data & real uploaded binary files live
 *    inside the user's OWN Google Drive under:
 *      Academic X / Research Hub / <Project Title> /
 *        ├── workspace.json
 *        ├── 01 - Research Proposal/
 *        ├── 02 - Literature Review/
 *        ├── 03 - Datasets/
 *        ├── 04 - Source Code/
 *        ├── 05 - Methodology/
 *        ├── 06 - Experiments/
 *        ├── 07 - Results & Analysis/
 *        ├── 08 - Supervisor Feedback/
 *        └── 09 - Final Thesis/
 *  - IndexedDB caches workspace metadata locally for instant loading
 *    and offline / token-expired continuity (`user_research_hub_<uid>`).
 */

import { getCacheData, setCacheData } from '../lib/cacheDB';
import {
  createDriveFolderInParent,
  deleteDriveFile,
  ensureDriveAccessToken,
  ensureNestedDriveFolder,
  listDriveItemsInFolderId,
  readDriveFileJson,
  renameDriveFolder,
  uploadFileToDriveFolderId,
} from '../lib/googleDriveService';
import type {
  ResearchFileItem,
  ResearchFileVersion,
  ResearchFolder,
  ResearchWorkspace,
} from '../types/research';
import { makeResearchId } from '../utils/researchUtils';

const WORKSPACE_JSON_NAME = 'workspace.json';

function cacheKey(uid: string): string {
  return `user_research_hub_${uid}`;
}

export async function loadLocalWorkspaces(uid: string): Promise<ResearchWorkspace[]> {
  if (!uid) return [];
  const data = await getCacheData<ResearchWorkspace[]>(cacheKey(uid));
  return Array.isArray(data) ? data : [];
}

export async function saveLocalWorkspaces(
  uid: string,
  workspaces: ResearchWorkspace[]
): Promise<void> {
  if (!uid) return;
  await setCacheData(cacheKey(uid), workspaces);
}

/**
 * Ensures the full organized Google Drive folder hierarchy exists for a project:
 * Academic X / Research Hub / <Project Title> / (01..09 + any custom folders)
 * and uploads/updates `workspace.json` inside the project root folder.
 */
export async function syncWorkspaceToDrive(
  workspace: ResearchWorkspace,
  options?: { createAllSubfolders?: boolean }
): Promise<ResearchWorkspace> {
  const accessToken = await ensureDriveAccessToken();
  const safeProjectFolderName = workspace.title.trim().replace(/[\\/:*?"<>|]/g, '-').slice(0, 80) || 'Untitled Project';

  let projectFolderId = workspace.driveFolderId;
  if (!projectFolderId) {
    projectFolderId = await ensureNestedDriveFolder(accessToken, [
      'Academic X',
      'Research Hub',
      safeProjectFolderName,
    ]);
  }

  const shouldCreateSubs = options?.createAllSubfolders !== false;
  const updatedFolders: ResearchFolder[] = [];
  for (const folder of workspace.folders) {
    let driveFolderId = folder.driveFolderId;
    if (!driveFolderId && shouldCreateSubs) {
      driveFolderId = await createDriveFolderInParent(accessToken, folder.name, projectFolderId);
    }
    updatedFolders.push(driveFolderId ? { ...folder, driveFolderId } : folder);
  }

  const now = Date.now();
  const prepared: ResearchWorkspace = {
    ...workspace,
    folders: updatedFolders,
    driveFolderId: projectFolderId,
    lastSyncedAt: now,
  };

  // Find existing workspace.json if ID wasn't cached locally
  let jsonFileId = prepared.driveJsonFileId;
  if (!jsonFileId) {
    const existing = await listDriveItemsInFolderId(projectFolderId, {
      nameExact: WORKSPACE_JSON_NAME,
    });
    if (existing.length > 0 && existing[0].id) {
      jsonFileId = existing[0].id;
    }
  }

  const jsonMeta = await uploadFileToDriveFolderId({
    folderId: projectFolderId,
    fileName: WORKSPACE_JSON_NAME,
    mimeType: 'application/json',
    data: JSON.stringify({ ...prepared, driveJsonFileId: jsonFileId }, null, 2),
    existingFileId: jsonFileId,
  });

  return {
    ...prepared,
    driveJsonFileId: jsonMeta.id || jsonFileId,
  };
}

/**
 * Pulls all Research Hub workspaces saved inside `Academic X / Research Hub /`
 * and merges them cleanly with local IndexedDB cache (latest `updatedAt` wins).
 */
export async function pullWorkspacesFromDrive(
  uid: string,
  localWorkspaces: ResearchWorkspace[]
): Promise<{ merged: ResearchWorkspace[]; pulledCount: number }> {
  const accessToken = await ensureDriveAccessToken();
  const hubFolderId = await ensureNestedDriveFolder(accessToken, ['Academic X', 'Research Hub']);
  const projectFolders = await listDriveItemsInFolderId(hubFolderId, { onlyFolders: true });

  const byId = new Map<string, ResearchWorkspace>();
  for (const lw of localWorkspaces) {
    byId.set(lw.id, lw);
  }

  let pulledCount = 0;
  for (const pf of projectFolders) {
    if (!pf.id) continue;
    try {
      const jsonFiles = await listDriveItemsInFolderId(pf.id, { nameExact: WORKSPACE_JSON_NAME });
      if (jsonFiles.length === 0 || !jsonFiles[0].id) continue;
      const remote = await readDriveFileJson<ResearchWorkspace>(jsonFiles[0].id);
      if (!remote || typeof remote !== 'object' || !remote.id || !remote.title) continue;
      pulledCount++;

      const hydrated: ResearchWorkspace = {
        ...remote,
        driveFolderId: pf.id,
        driveJsonFileId: jsonFiles[0].id,
        lastSyncedAt: remote.lastSyncedAt || Date.now(),
      };

      const existing = byId.get(hydrated.id);
      if (!existing || (hydrated.updatedAt || 0) >= (existing.updatedAt || 0)) {
        byId.set(hydrated.id, hydrated);
      }
    } catch (err) {
      console.warn(`Could not read Research Hub project folder "${pf.name}":`, err);
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  await saveLocalWorkspaces(uid, merged);
  return { merged, pulledCount };
}

/**
 * Uploads a real file directly into the target Drive subfolder inside the project.
 */
export async function uploadFileToResearchFolder(params: {
  workspace: ResearchWorkspace;
  folder: ResearchFolder;
  file: File;
  version: ResearchFileVersion;
  notes?: string;
}): Promise<{ fileItem: ResearchFileItem; updatedWorkspace: ResearchWorkspace }> {
  const accessToken = await ensureDriveAccessToken();

  let projectFolderId = params.workspace.driveFolderId;
  if (!projectFolderId) {
    const safeName =
      params.workspace.title.trim().replace(/[\\/:*?"<>|]/g, '-').slice(0, 80) || 'Untitled Project';
    projectFolderId = await ensureNestedDriveFolder(accessToken, [
      'Academic X',
      'Research Hub',
      safeName,
    ]);
  }

  let targetDriveFolderId = params.folder.driveFolderId;
  if (!targetDriveFolderId) {
    targetDriveFolderId = await createDriveFolderInParent(
      accessToken,
      params.folder.name,
      projectFolderId
    );
  }

  const uploaded = await uploadFileToDriveFolderId({
    folderId: targetDriveFolderId,
    fileName: params.file.name,
    mimeType: params.file.type || 'application/octet-stream',
    data: params.file,
  });

  const fileItem: ResearchFileItem = {
    id: makeResearchId('file'),
    folderId: params.folder.id,
    name: uploaded.name || params.file.name,
    mimeType: uploaded.mimeType || params.file.type || 'application/octet-stream',
    sizeBytes: uploaded.size ? Number(uploaded.size) : params.file.size,
    storage: 'drive',
    driveFileId: uploaded.id,
    url: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
    downloadUrl: uploaded.webContentLink,
    version: params.version,
    notes: params.notes?.trim() || '',
    createdAt: Date.now(),
  };

  const updatedFolders = params.workspace.folders.map((f) =>
    f.id === params.folder.id ? { ...f, driveFolderId: targetDriveFolderId } : f
  );

  const updatedWorkspace: ResearchWorkspace = {
    ...params.workspace,
    driveFolderId: projectFolderId,
    folders: updatedFolders,
    files: [fileItem, ...params.workspace.files],
    updatedAt: Date.now(),
  };

  return { fileItem, updatedWorkspace };
}

export async function syncRenameFolderOnDrive(
  folder: ResearchFolder,
  newName: string
): Promise<void> {
  if (!folder.driveFolderId) return;
  await renameDriveFolder(folder.driveFolderId, newName);
}

export async function deleteFileFromDriveIfHosted(fileItem: ResearchFileItem): Promise<void> {
  if (fileItem.storage === 'drive' && fileItem.driveFileId) {
    await deleteDriveFile(fileItem.driveFileId);
  }
}

export function triggerDownloadJson(fileName: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDownloadText(fileName: string, text: string, mime = 'text/plain'): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
