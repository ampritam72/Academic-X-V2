/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  linkWithPopup,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from './firebase';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export type DriveSubfolder =
  | 'Study Notes'
  | 'Personal Notepad'
  | 'Task Planner'
  | 'Resumes'
  | 'Lab Reports'
  | 'CGPA Reports'
  | 'Class Slides'
  | 'Question Bank'
  | 'Research Hub'
  | 'Writing Studio'
  | 'Attendance'
  | 'Spending Tracker'
  | 'Backups';

export const ALL_DRIVE_SUBFOLDERS: DriveSubfolder[] = [
  'Study Notes',
  'Personal Notepad',
  'Task Planner',
  'Resumes',
  'Lab Reports',
  'CGPA Reports',
  'Class Slides',
  'Question Bank',
  'Research Hub',
  'Writing Studio',
  'Attendance',
  'Spending Tracker',
  'Backups',
];

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType?: string;
  webViewLink?: string;
  webContentLink?: string;
  modifiedTime?: string;
  size?: string;
}

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let cachedDriveToken: string | null = null;
let cachedTokenUid: string | null = null;
let cachedTokenExpiresAt = 0;
let cachedFolderIds: Record<string, string> = {};
const tokenListeners = new Set<(connected: boolean) => void>();

function notifyTokenListeners() {
  const connected = isDriveConnected();
  tokenListeners.forEach((cb) => {
    try {
      cb(connected);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeDriveConnection(cb: (connected: boolean) => void): () => void {
  tokenListeners.add(cb);
  cb(isDriveConnected());
  return () => {
    tokenListeners.delete(cb);
  };
}

export function clearDriveAccessToken(): void {
  cachedDriveToken = null;
  cachedTokenUid = null;
  cachedTokenExpiresAt = 0;
  cachedFolderIds = {};
  notifyTokenListeners();
}

export function isDriveConnected(): boolean {
  const currentUid = auth.currentUser?.uid || null;
  if (!cachedDriveToken || !currentUid || cachedTokenUid !== currentUid) {
    return false;
  }
  if (Date.now() >= cachedTokenExpiresAt) {
    return false;
  }
  return true;
}

export function getDriveAccessToken(): string | null {
  return isDriveConnected() ? cachedDriveToken : null;
}

function setDriveAccessToken(token: string, uid: string) {
  cachedDriveToken = token;
  cachedTokenUid = uid;
  // Google OAuth access tokens typically last 3600s; refresh slightly before 55m
  cachedTokenExpiresAt = Date.now() + 55 * 60 * 1000;
  notifyTokenListeners();
}

function buildDriveProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of DRIVE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent',
    include_granted_scopes: 'true',
  });
  return provider;
}

/**
 * Must be called from a direct user interaction (click handler) so popup auth is allowed.
 * Obtains a Google Drive OAuth access token for the current user's own Google Drive
 * without switching away from their Firebase Auth account.
 */
export async function connectGoogleDrive(): Promise<string> {
  const currentUser = auth.currentUser;

  // Native Capacitor APK: use native Google Sign-In plugin with Drive scope
  // because web OAuth popups fail or get blocked inside Android WebView.
  if (Capacitor.isNativePlatform()) {
    try {
      const nativeResult = await FirebaseAuthentication.signInWithGoogle({
        skipNativeAuth: true,
        scopes: [...DRIVE_SCOPES],
      });
      const accessToken = nativeResult.credential?.accessToken;
      if (!accessToken) {
        throw new Error(
          'Google Drive permission token was not granted. Make sure Drive API scope and SHA-1 are configured for com.academicx.vucse.'
        );
      }
      setDriveAccessToken(accessToken, currentUser?.uid || 'native');
      return accessToken;
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('cancel')) {
        throw new Error('Google Drive sign-in was cancelled.');
      }
      throw new Error(msg || 'Could not connect to Google Drive on this device.');
    }
  }

  const provider = buildDriveProvider();

  if (!currentUser) {
    const result = await signInWithPopup(auth, provider);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    if (!cred?.accessToken) {
      throw new Error('Could not obtain Google Drive permission token.');
    }
    setDriveAccessToken(cred.accessToken, result.user.uid);
    return cred.accessToken;
  }

  const hasGoogleProvider = currentUser.providerData.some((p) => p.providerId === 'google.com');

  try {
    const result = hasGoogleProvider
      ? await reauthenticateWithPopup(currentUser, provider)
      : await linkWithPopup(currentUser, provider);

    const cred = GoogleAuthProvider.credentialFromResult(result);
    if (!cred?.accessToken) {
      throw new Error('Google Drive permission was not granted.');
    }
    setDriveAccessToken(cred.accessToken, currentUser.uid);
    return cred.accessToken;
  } catch (err: any) {
    // If email/password user picks a Gmail already linked to another Firebase record,
    // GoogleAuthProvider.credentialFromError still exposes the valid Drive access token
    // while keeping their active Academic X session intact.
    const errCred = GoogleAuthProvider.credentialFromError(err);
    if (errCred?.accessToken) {
      setDriveAccessToken(errCred.accessToken, currentUser.uid);
      return errCred.accessToken;
    }

    if (err?.code === 'auth/provider-already-linked') {
      const retry = await reauthenticateWithPopup(currentUser, provider);
      const cred = GoogleAuthProvider.credentialFromResult(retry);
      if (cred?.accessToken) {
        setDriveAccessToken(cred.accessToken, currentUser.uid);
        return cred.accessToken;
      }
    }

    if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
      throw new Error('Google sign-in popup was closed before completing.');
    }
    if (err?.code === 'auth/popup-blocked') {
      throw new Error('Popup was blocked by browser. Please allow popups and try again.');
    }

    throw new Error(err?.message || 'Could not connect to Google Drive.');
  }
}

export async function ensureDriveAccessToken(): Promise<string> {
  const existing = getDriveAccessToken();
  if (existing) return existing;
  return connectGoogleDrive();
}

async function driveFetch(url: string, accessToken: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    clearDriveAccessToken();
    throw new Error('Google Drive session expired. Please reconnect and try again.');
  }

  return res;
}

async function findOrCreateFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  const cacheKey = `${cachedTokenUid || 'anon'}:${parentId || 'root'}:${name}`;
  if (cachedFolderIds[cacheKey]) {
    return cachedFolderIds[cacheKey];
  }

  const safeName = name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const qParts = [
    `name = '${safeName}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    `trashed = false`,
  ];
  if (parentId) {
    qParts.push(`'${parentId}' in parents`);
  }

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    qParts.join(' and ')
  )}&fields=files(id,name)&pageSize=5`;

  const searchRes = await driveFetch(searchUrl, accessToken);
  if (searchRes.ok) {
    const searchJson = await searchRes.json();
    if (Array.isArray(searchJson.files) && searchJson.files.length > 0) {
      const folderId = searchJson.files[0].id as string;
      cachedFolderIds[cacheKey] = folderId;
      return folderId;
    }
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create Drive folder "${name}": ${errText.slice(0, 140)}`);
  }

  const created = await createRes.json();
  cachedFolderIds[cacheKey] = created.id;
  return created.id as string;
}

export async function ensureDriveSubfolder(
  accessToken: string,
  subfolder: DriveSubfolder
): Promise<string> {
  const rootId = await findOrCreateFolder(accessToken, 'Academic X');
  return findOrCreateFolder(accessToken, subfolder, rootId);
}

/**
 * Ensures the central "Academic X" root folder and all data-wise subfolders exist in user's Google Drive.
 */
export async function initializeDriveWorkspaceFolders(
  accessToken?: string
): Promise<{ rootId: string; folderCount: number }> {
  const token = accessToken || (await ensureDriveAccessToken());
  const rootId = await findOrCreateFolder(token, 'Academic X');
  await Promise.all(
    ALL_DRIVE_SUBFOLDERS.map((sub) => findOrCreateFolder(token, sub, rootId))
  );
  return { rootId, folderCount: ALL_DRIVE_SUBFOLDERS.length };
}

export async function uploadFileToDrive(params: {
  subfolder: DriveSubfolder;
  fileName: string;
  mimeType: string;
  data: Blob | string;
  makePublicReadable?: boolean;
  existingFileId?: string;
}): Promise<DriveFileMeta> {
  const accessToken = await ensureDriveAccessToken();
  const folderId = await ensureDriveSubfolder(accessToken, params.subfolder);

  const metadata: Record<string, any> = {
    name: params.fileName,
    mimeType: params.mimeType,
  };
  if (!params.existingFileId) {
    metadata.parents = [folderId];
  }

  const mediaBlob =
    params.data instanceof Blob
      ? params.data
      : new Blob([params.data], { type: params.mimeType });

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('media', mediaBlob);

  const endpoint = params.existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        params.existingFileId
      )}?uploadType=multipart&fields=id,name,mimeType,webViewLink,webContentLink,modifiedTime,size`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,webContentLink,modifiedTime,size';

  const res = await driveFetch(endpoint, accessToken, {
    method: params.existingFileId ? 'PATCH' : 'POST',
    body: form,
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Google Drive upload failed: ${errBody.slice(0, 180)}`);
  }

  const uploaded = (await res.json()) as DriveFileMeta;

  if (params.makePublicReadable && uploaded.id) {
    const permRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploaded.id)}/permissions`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      }
    );
    if (!permRes.ok) {
      console.warn('Could not set public reader permission on uploaded slide.');
    }
  }

  return uploaded;
}

export async function listFilesInDriveFolder(
  subfolder: DriveSubfolder,
  nameContains?: string
): Promise<DriveFileMeta[]> {
  const accessToken = await ensureDriveAccessToken();
  const folderId = await ensureDriveSubfolder(accessToken, subfolder);

  const qParts = [`'${folderId}' in parents`, `trashed = false`];
  if (nameContains) {
    const escapedSearch = nameContains.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    qParts.push(`name contains '${escapedSearch}'`);
  }

  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    qParts.join(' and ')
  )}&orderBy=modifiedTime desc&pageSize=25&fields=files(id,name,mimeType,webViewLink,webContentLink,modifiedTime,size)`;

  const res = await driveFetch(url, accessToken);
  if (!res.ok) {
    throw new Error('Could not list files in Google Drive.');
  }
  const data = await res.json();
  return Array.isArray(data.files) ? (data.files as DriveFileMeta[]) : [];
}

export async function readDriveFileJson<T = unknown>(fileId: string): Promise<T> {
  const accessToken = await ensureDriveAccessToken();
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await driveFetch(url, accessToken);
  if (!res.ok) {
    throw new Error('Could not read backup file from Google Drive.');
  }
  return (await res.json()) as T;
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const accessToken = await ensureDriveAccessToken();
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 204) {
    throw new Error('Failed to delete file from Google Drive.');
  }
}

export async function ensureNestedDriveFolder(
  accessToken: string,
  pathSegments: string[]
): Promise<string> {
  let parentId: string | undefined = undefined;
  for (const seg of pathSegments) {
    const clean = seg.trim().slice(0, 90);
    if (!clean) continue;
    parentId = await findOrCreateFolder(accessToken, clean, parentId);
  }
  if (!parentId) {
    throw new Error('Invalid Google Drive folder path.');
  }
  return parentId;
}

export async function createDriveFolderInParent(
  accessToken: string,
  name: string,
  parentId: string
): Promise<string> {
  return findOrCreateFolder(accessToken, name.trim().slice(0, 90), parentId);
}

export async function renameDriveFolder(
  folderId: string,
  newName: string
): Promise<void> {
  const accessToken = await ensureDriveAccessToken();
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim().slice(0, 90) }),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to rename folder on Drive: ${errText.slice(0, 120)}`);
  }
  Object.keys(cachedFolderIds).forEach((k) => {
    if (cachedFolderIds[k] === folderId) {
      delete cachedFolderIds[k];
    }
  });
}

export async function uploadFileToDriveFolderId(params: {
  folderId: string;
  fileName: string;
  mimeType: string;
  data: Blob | string;
  existingFileId?: string;
}): Promise<DriveFileMeta> {
  const accessToken = await ensureDriveAccessToken();
  const metadata: Record<string, any> = {
    name: params.fileName,
    mimeType: params.mimeType,
  };
  if (!params.existingFileId) {
    metadata.parents = [params.folderId];
  }

  const mediaBlob =
    params.data instanceof Blob
      ? params.data
      : new Blob([params.data], { type: params.mimeType });

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('media', mediaBlob);

  const endpoint = params.existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        params.existingFileId
      )}?uploadType=multipart&fields=id,name,mimeType,webViewLink,webContentLink,modifiedTime,size`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,webContentLink,modifiedTime,size';

  const res = await driveFetch(endpoint, accessToken, {
    method: params.existingFileId ? 'PATCH' : 'POST',
    body: form,
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Google Drive upload failed: ${errBody.slice(0, 180)}`);
  }

  return (await res.json()) as DriveFileMeta;
}

export async function listDriveItemsInFolderId(
  folderId: string,
  options?: { onlyFolders?: boolean; nameExact?: string }
): Promise<DriveFileMeta[]> {
  const accessToken = await ensureDriveAccessToken();
  const qParts = [`'${folderId}' in parents`, `trashed = false`];
  if (options?.onlyFolders) {
    qParts.push(`mimeType = 'application/vnd.google-apps.folder'`);
  }
  if (options?.nameExact) {
    const safeName = options.nameExact.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    qParts.push(`name = '${safeName}'`);
  }
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    qParts.join(' and ')
  )}&orderBy=modifiedTime desc&pageSize=100&fields=files(id,name,mimeType,webViewLink,webContentLink,modifiedTime,size)`;

  const res = await driveFetch(url, accessToken);
  if (!res.ok) {
    throw new Error('Could not read Google Drive folder contents.');
  }
  const data = await res.json();
  return Array.isArray(data.files) ? (data.files as DriveFileMeta[]) : [];
}
