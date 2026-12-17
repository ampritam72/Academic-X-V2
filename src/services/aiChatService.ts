/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { deleteCacheData, getCacheData, setCacheData } from '../lib/cacheDB';
import type {
  AiAttachmentType,
  AiChatMessage,
  AiChatThread,
  AiStudyMode,
} from '../types/aiChat';
import { derivePreviewText } from '../utils/aiChatUtils';

const VALID_MODES = new Set<AiStudyMode>(['general', 'exam', 'code', 'bilingual']);
const VALID_ATTACHMENT_TYPES = new Set<AiAttachmentType>(['', 'image', 'pdf', 'video']);

export function getAiThreadsCacheKey(userId: string): string {
  return `user_ai_threads_${userId}`;
}

export function getAiMessagesCacheKey(userId: string, threadId: string): string {
  return `user_ai_messages_${userId}_${threadId}`;
}

export async function loadCachedAiThreads(userId: string): Promise<AiChatThread[]> {
  const cached = await getCacheData<AiChatThread[]>(getAiThreadsCacheKey(userId));
  return Array.isArray(cached) ? cached : [];
}

export async function loadCachedThreadMessages(
  userId: string,
  threadId: string
): Promise<AiChatMessage[]> {
  const cached = await getCacheData<AiChatMessage[]>(getAiMessagesCacheKey(userId, threadId));
  return Array.isArray(cached) ? cached : [];
}

function mapDocToThread(id: string, userId: string, data: Record<string, any>): AiChatThread | null {
  if (!data || typeof data.title !== 'string') return null;
  const mode: AiStudyMode = VALID_MODES.has(data.mode) ? data.mode : 'general';
  return {
    id,
    userId: String(data.userId || userId),
    title: String(data.title || 'New Study Chat'),
    mode,
    pinned: Boolean(data.pinned),
    lastMessagePreview: String(data.lastMessagePreview || ''),
    messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
    updatedEpoch: typeof data.updatedEpoch === 'number' ? data.updatedEpoch : Date.now(),
  };
}

function mapDocToMessage(
  id: string,
  threadId: string,
  data: Record<string, any>
): AiChatMessage | null {
  if (!data || typeof data.text !== 'string') return null;
  const mode: AiStudyMode = VALID_MODES.has(data.mode) ? data.mode : 'general';
  const attachmentType: AiAttachmentType = VALID_ATTACHMENT_TYPES.has(data.attachmentType)
    ? data.attachmentType
    : '';
  return {
    id,
    threadId,
    sender: data.sender === 'user' ? 'user' : 'ai',
    text: String(data.text || ''),
    mode,
    attachmentName: typeof data.attachmentName === 'string' ? data.attachmentName : '',
    attachmentType,
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
    followUps: Array.isArray(data.followUps)
      ? data.followUps.filter((item): item is string => typeof item === 'string').slice(0, 4)
      : [],
    createdEpoch: typeof data.createdEpoch === 'number' ? data.createdEpoch : Date.now(),
  };
}

export function subscribeAiThreads(
  userId: string,
  onUpdate: (threads: AiChatThread[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${userId}/aiThreads`;
  const q = query(
    collection(db, 'users', userId, 'aiThreads'),
    orderBy('updatedEpoch', 'desc'),
    limit(60)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: AiChatThread[] = [];
      snap.docs.forEach((docSnap) => {
        const mapped = mapDocToThread(docSnap.id, userId, docSnap.data() as Record<string, any>);
        if (mapped) list.push(mapped);
      });
      onUpdate(list);
      setCacheData(getAiThreadsCacheKey(userId), list).catch(() => {});
    },
    (err) => {
      console.warn('AI threads listener warning:', err);
      onError?.(err);
      try {
        handleFirestoreError(err, 'list', path);
      } catch {
        // surfaced cleanly to caller
      }
    }
  );
}

export async function fetchThreadMessages(
  userId: string,
  threadId: string
): Promise<AiChatMessage[]> {
  const cached = await loadCachedThreadMessages(userId, threadId);
  const path = `users/${userId}/aiThreads/${threadId}/messages`;

  try {
    const q = query(
      collection(db, 'users', userId, 'aiThreads', threadId, 'messages'),
      orderBy('createdEpoch', 'asc'),
      limit(200)
    );
    const snap = await getDocs(q);
    const list: AiChatMessage[] = [];
    snap.docs.forEach((docSnap) => {
      const mapped = mapDocToMessage(docSnap.id, threadId, docSnap.data() as Record<string, any>);
      if (mapped) list.push(mapped);
    });
    await setCacheData(getAiMessagesCacheKey(userId, threadId), list);
    return list;
  } catch (err) {
    if (cached.length > 0) return cached;
    handleFirestoreError(err, 'list', path);
    return [];
  }
}

function sanitizeImageForFirestore(imageUrl?: string): string {
  if (!imageUrl || typeof imageUrl !== 'string') return '';
  if (imageUrl.length <= 215000) return imageUrl;
  return '';
}

function sanitizeMessageForWrite(userId: string, threadId: string, msg: AiChatMessage) {
  const safeText = (msg.text || '...').slice(0, 44900);
  const safeFollowUps = (msg.followUps || [])
    .filter((item) => typeof item === 'string' && item.trim().length > 0)
    .slice(0, 4)
    .map((item) => item.trim().slice(0, 140));

  return {
    userId,
    threadId,
    sender: msg.sender,
    text: safeText.length > 0 ? safeText : '...',
    mode: VALID_MODES.has(msg.mode) ? msg.mode : 'general',
    attachmentName: (msg.attachmentName || '').slice(0, 180),
    attachmentType: VALID_ATTACHMENT_TYPES.has(msg.attachmentType || '')
      ? msg.attachmentType || ''
      : '',
    imageUrl: sanitizeImageForFirestore(msg.imageUrl),
    followUps: safeFollowUps,
    createdEpoch: Math.max(0, Math.round(msg.createdEpoch || Date.now())),
    createdAt: serverTimestamp(),
  };
}

export async function persistAiTurn(params: {
  userId: string;
  thread: AiChatThread;
  isNewThread: boolean;
  messagesToAdd: AiChatMessage[];
  allThreadMessagesForCache: AiChatMessage[];
  removedMessageIds?: string[];
}): Promise<void> {
  const {
    userId,
    thread,
    isNewThread,
    messagesToAdd,
    allThreadMessagesForCache,
    removedMessageIds = [],
  } = params;

  const threadRef = doc(db, 'users', userId, 'aiThreads', thread.id);
  const nowEpoch = Math.max(0, Math.round(thread.updatedEpoch || Date.now()));
  const safeTitle = (thread.title || 'New Study Chat').trim().slice(0, 160) || 'New Study Chat';
  const safePreview = derivePreviewText(thread.lastMessagePreview || '').slice(0, 220);

  const buildBatch = (createDoc: boolean) => {
    const batch = writeBatch(db);
    if (createDoc) {
      batch.set(threadRef, {
        userId,
        title: safeTitle,
        mode: VALID_MODES.has(thread.mode) ? thread.mode : 'general',
        pinned: Boolean(thread.pinned),
        lastMessagePreview: safePreview,
        messageCount: Math.min(500, Math.max(0, Math.round(thread.messageCount))),
        updatedEpoch: nowEpoch,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(threadRef, {
        title: safeTitle,
        mode: VALID_MODES.has(thread.mode) ? thread.mode : 'general',
        pinned: Boolean(thread.pinned),
        lastMessagePreview: safePreview,
        messageCount: Math.min(500, Math.max(0, Math.round(thread.messageCount))),
        updatedEpoch: nowEpoch,
        updatedAt: serverTimestamp(),
      });
    }

    for (const oldId of removedMessageIds) {
      if (oldId && /^[a-zA-Z0-9_-]{3,128}$/.test(oldId)) {
        batch.delete(doc(db, 'users', userId, 'aiThreads', thread.id, 'messages', oldId));
      }
    }

    for (const msg of messagesToAdd) {
      const msgRef = doc(db, 'users', userId, 'aiThreads', thread.id, 'messages', msg.id);
      batch.set(msgRef, sanitizeMessageForWrite(userId, thread.id, msg));
    }

    return batch;
  };

  await setCacheData(getAiMessagesCacheKey(userId, thread.id), allThreadMessagesForCache);

  try {
    await buildBatch(isNewThread).commit();
  } catch (err: any) {
    if (!isNewThread && err?.code === 'not-found') {
      try {
        await buildBatch(true).commit();
        return;
      } catch (retryErr) {
        handleFirestoreError(retryErr, 'create', `users/${userId}/aiThreads/${thread.id}`);
      }
    }
    handleFirestoreError(err, isNewThread ? 'create' : 'update', `users/${userId}/aiThreads/${thread.id}`);
  }
}

export async function renameAiThread(userId: string, threadId: string, title: string): Promise<void> {
  const cleanTitle = title.trim().slice(0, 160);
  if (!cleanTitle) return;
  const threadRef = doc(db, 'users', userId, 'aiThreads', threadId);
  try {
    await updateDoc(threadRef, {
      title: cleanTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, 'update', `users/${userId}/aiThreads/${threadId}`);
  }
}

export async function togglePinAiThread(
  userId: string,
  threadId: string,
  nextPinned: boolean
): Promise<void> {
  const threadRef = doc(db, 'users', userId, 'aiThreads', threadId);
  try {
    await updateDoc(threadRef, {
      pinned: nextPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, 'update', `users/${userId}/aiThreads/${threadId}`);
  }
}

export async function deleteAiThread(userId: string, threadId: string): Promise<void> {
  const messagesCol = collection(db, 'users', userId, 'aiThreads', threadId, 'messages');
  try {
    const snap = await getDocs(messagesCol);
    if (!snap.empty) {
      const chunks: typeof snap.docs[] = [];
      for (let i = 0; i < snap.docs.length; i += 400) {
        chunks.push(snap.docs.slice(i, i + 400));
      }
      for (const chunk of chunks) {
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'users', userId, 'aiThreads', threadId));
    await deleteCacheData(getAiMessagesCacheKey(userId, threadId));
  } catch (err) {
    handleFirestoreError(err, 'delete', `users/${userId}/aiThreads/${threadId}`);
  }
}
