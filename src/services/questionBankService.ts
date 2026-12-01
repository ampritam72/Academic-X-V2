/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { getCacheData, setCacheData } from '../lib/cacheDB';
import { SEMESTER_LIST, type SemesterId } from '../data/cseCourses';
import {
  buildSessionKey,
  compareQuestionPapers,
  detectQuestionFileType,
  extractGoogleDriveFileId,
} from '../utils/questionBankUtils';
import {
  EXAM_TYPES,
  SESSION_TERMS,
  type ExamType,
  type QuestionPaper,
  type QuestionPaperInput,
  type QuestionPaperStatus,
  type QuestionRequest,
  type QuestionRequestInput,
  type SessionTerm,
} from '../types/questionBank';

const PAPERS_CACHE_KEY = 'qbank_approved_papers_v1';
const REQUESTS_CACHE_KEY = 'qbank_requests_v1';
const recentCreates = new Map<string, number>();

export function getBookmarksCacheKey(userId: string): string {
  return `user_qbank_bookmarks_${userId}`;
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

function toMillis(ts: any): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return Date.now();
}

function mapDocToPaper(
  id: string,
  data: Record<string, any>,
  pendingSync: boolean
): QuestionPaper | null {
  if (!data || !data.title || !data.fileUrl) return null;
  const semester: SemesterId = SEMESTER_LIST.includes(data.semester) ? data.semester : '1st';
  const sessionTerm: SessionTerm = SESSION_TERMS.includes(data.sessionTerm)
    ? data.sessionTerm
    : 'Spring';
  const sessionYear =
    typeof data.sessionYear === 'number' && data.sessionYear >= 2018 && data.sessionYear <= 2035
      ? Math.round(data.sessionYear)
      : 2026;
  const examType: ExamType = EXAM_TYPES.includes(data.examType) ? data.examType : 'Midterm';
  const status: QuestionPaperStatus = data.status === 'pending' ? 'pending' : 'approved';
  const fileUrl = String(data.fileUrl).trim();
  const driveFileId = String(data.driveFileId || extractGoogleDriveFileId(fileUrl) || '');
  const fileType = ['pdf', 'image', 'drive', 'link'].includes(data.fileType)
    ? data.fileType
    : detectQuestionFileType(fileUrl, driveFileId);

  return {
    id,
    title: String(data.title),
    semester,
    courseCode: String(data.courseCode || 'CSE').trim(),
    courseTitle: String(data.courseTitle || data.courseCode || 'Course').trim(),
    sessionTerm,
    sessionYear,
    sessionKey: String(data.sessionKey || buildSessionKey(sessionTerm, sessionYear)),
    examType,
    paperLabel: String(data.paperLabel || ''),
    fileUrl,
    fileType,
    driveFileId,
    teacherName: String(data.teacherName || ''),
    notes: String(data.notes || ''),
    status,
    uploadedBy: String(data.uploadedBy || ''),
    uploaderName: String(data.uploaderName || 'Student'),
    uploaderRole: String(data.uploaderRole || 'Student'),
    createdAtMs: toMillis(data.createdAt),
    pendingSync,
  };
}

function mapDocToRequest(id: string, data: Record<string, any>): QuestionRequest | null {
  if (!data || !data.courseCode) return null;
  const semester: SemesterId = SEMESTER_LIST.includes(data.semester) ? data.semester : '1st';
  const sessionTerm: SessionTerm = SESSION_TERMS.includes(data.sessionTerm)
    ? data.sessionTerm
    : 'Spring';
  const sessionYear =
    typeof data.sessionYear === 'number' && data.sessionYear >= 2018 && data.sessionYear <= 2035
      ? Math.round(data.sessionYear)
      : 2026;
  const examType: ExamType = EXAM_TYPES.includes(data.examType) ? data.examType : 'Midterm';

  return {
    id,
    semester,
    courseCode: String(data.courseCode),
    courseTitle: String(data.courseTitle || data.courseCode),
    sessionTerm,
    sessionYear,
    sessionKey: String(data.sessionKey || buildSessionKey(sessionTerm, sessionYear)),
    examType,
    details: String(data.details || ''),
    requestedBy: String(data.requestedBy || ''),
    requesterName: String(data.requesterName || 'Student'),
    upvoterIds: Array.isArray(data.upvoterIds) ? data.upvoterIds.filter((x) => typeof x === 'string') : [],
    status: data.status === 'fulfilled' ? 'fulfilled' : 'open',
    fulfilledPaperId: String(data.fulfilledPaperId || ''),
    createdAtMs: toMillis(data.createdAt),
  };
}

export async function loadCachedQuestionBank(userId: string): Promise<{
  papers: QuestionPaper[];
  requests: QuestionRequest[];
  bookmarkIds: string[];
}> {
  const [papers, requests, bookmarks] = await Promise.all([
    getCacheData<QuestionPaper[]>(PAPERS_CACHE_KEY),
    getCacheData<QuestionRequest[]>(REQUESTS_CACHE_KEY),
    userId ? getCacheData<string[]>(getBookmarksCacheKey(userId)) : Promise.resolve(null),
  ]);
  return {
    papers: Array.isArray(papers) ? papers : [],
    requests: Array.isArray(requests) ? requests : [],
    bookmarkIds: Array.isArray(bookmarks) ? bookmarks : [],
  };
}

/**
 * Subscribes to Question Bank papers cleanly while obeying Firestore list security rules:
 * - CR/Admin subscribe to the full collection (approved + pending review queue)
 * - Regular students subscribe to approved papers + their own pending submissions
 */
export function subscribeQuestionPapers(
  userId: string,
  canModerate: boolean,
  onUpdate: (papers: QuestionPaper[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (canModerate) {
    const q = query(collection(db, 'question_papers'), limit(500));
    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        const list: QuestionPaper[] = [];
        snap.docs.forEach((d) => {
          const mapped = mapDocToPaper(d.id, d.data() as Record<string, any>, d.metadata.hasPendingWrites);
          if (mapped) list.push(mapped);
        });
        list.sort(compareQuestionPapers);
        onUpdate(list);
        setCacheData(
          PAPERS_CACHE_KEY,
          list.filter((p) => p.status === 'approved')
        ).catch(() => {});
      },
      (err) => {
        console.warn('Question papers snapshot error:', err);
        onError?.(err);
      }
    );
  }

  let approvedMap = new Map<string, QuestionPaper>();
  let ownMap = new Map<string, QuestionPaper>();

  const emitMerged = () => {
    const merged = new Map<string, QuestionPaper>();
    approvedMap.forEach((p, id) => merged.set(id, p));
    ownMap.forEach((p, id) => merged.set(id, p));
    const list = Array.from(merged.values()).sort(compareQuestionPapers);
    onUpdate(list);
    setCacheData(
      PAPERS_CACHE_KEY,
      list.filter((p) => p.status === 'approved')
    ).catch(() => {});
  };

  const approvedQ = query(
    collection(db, 'question_papers'),
    where('status', '==', 'approved'),
    limit(400)
  );
  const ownQ = query(
    collection(db, 'question_papers'),
    where('uploadedBy', '==', userId),
    limit(100)
  );

  const unsubApproved = onSnapshot(
    approvedQ,
    { includeMetadataChanges: true },
    (snap) => {
      approvedMap = new Map();
      snap.docs.forEach((d) => {
        const mapped = mapDocToPaper(d.id, d.data() as Record<string, any>, d.metadata.hasPendingWrites);
        if (mapped) approvedMap.set(d.id, mapped);
      });
      emitMerged();
    },
    (err) => {
      console.warn('Approved papers snapshot error:', err);
      onError?.(err);
    }
  );

  const unsubOwn = onSnapshot(
    ownQ,
    { includeMetadataChanges: true },
    (snap) => {
      ownMap = new Map();
      snap.docs.forEach((d) => {
        const mapped = mapDocToPaper(d.id, d.data() as Record<string, any>, d.metadata.hasPendingWrites);
        if (mapped) ownMap.set(d.id, mapped);
      });
      emitMerged();
    },
    (err) => {
      console.warn('Own pending papers snapshot error:', err);
    }
  );

  return () => {
    unsubApproved();
    unsubOwn();
  };
}

export function subscribeQuestionRequests(
  onUpdate: (requests: QuestionRequest[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'question_requests'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: QuestionRequest[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToRequest(d.id, d.data() as Record<string, any>);
        if (mapped) list.push(mapped);
      });
      list.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        if (b.upvoterIds.length !== a.upvoterIds.length) {
          return b.upvoterIds.length - a.upvoterIds.length;
        }
        return b.createdAtMs - a.createdAtMs;
      });
      onUpdate(list);
      setCacheData(REQUESTS_CACHE_KEY, list).catch(() => {});
    },
    (err) => {
      console.warn('Question requests snapshot error:', err);
      onError?.(err);
    }
  );
}

export function subscribeQuestionBookmarks(
  userId: string,
  onUpdate: (paperIds: string[]) => void
): () => void {
  const q = query(collection(db, 'users', userId, 'questionBookmarks'), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      const ids = snap.docs.map((d) => d.id);
      onUpdate(ids);
      setCacheData(getBookmarksCacheKey(userId), ids).catch(() => {});
    },
    (err) => {
      console.warn('Question bookmarks snapshot error:', err);
    }
  );
}

export async function createQuestionPaper(
  params: {
    userId: string;
    uploaderName: string;
    uploaderRole: string;
    canPublishDirectly: boolean;
    input: QuestionPaperInput;
  }
): Promise<{ id: string; status: QuestionPaperStatus }> {
  const { userId, uploaderName, uploaderRole, canPublishDirectly, input } = params;
  const cleanUrl = input.fileUrl.trim().slice(0, 1200);
  const driveFileId = (input.driveFileId || extractGoogleDriveFileId(cleanUrl) || '').slice(0, 128);
  const fileType = input.fileType || detectQuestionFileType(cleanUrl, driveFileId);
  const sessionKey = buildSessionKey(input.sessionTerm, input.sessionYear);
  const status: QuestionPaperStatus = canPublishDirectly ? 'approved' : 'pending';

  const fp = `${userId}|${input.semester}|${input.courseCode.trim().toUpperCase()}|${sessionKey}|${input.examType}|${cleanUrl}`;
  const prevTs = recentCreates.get(fp);
  if (prevTs && Date.now() - prevTs < 3500) {
    throw new Error('This question paper was just submitted. Please wait a moment.');
  }
  recentCreates.set(fp, Date.now());

  const id = generateId('qp');
  const path = `question_papers/${id}`;
  try {
    await setDoc(doc(db, 'question_papers', id), {
      title: input.title.trim().slice(0, 180),
      semester: input.semester,
      courseCode: input.courseCode.trim().toUpperCase().slice(0, 24),
      courseTitle: input.courseTitle.trim().slice(0, 140),
      sessionTerm: input.sessionTerm,
      sessionYear: Math.round(input.sessionYear),
      sessionKey,
      examType: input.examType,
      paperLabel: String(input.paperLabel || '').trim().slice(0, 40),
      fileUrl: cleanUrl,
      fileType,
      driveFileId,
      teacherName: String(input.teacherName || '').trim().slice(0, 100),
      notes: String(input.notes || '').trim().slice(0, 400),
      status,
      uploadedBy: userId,
      uploaderName: uploaderName.trim().slice(0, 120) || 'Student',
      uploaderRole: uploaderRole.trim().slice(0, 30) || 'Student',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, status };
  } catch (err) {
    recentCreates.delete(fp);
    handleFirestoreError(err, 'create', path);
    throw err;
  }
}

export async function updateQuestionPaper(
  paperId: string,
  existing: QuestionPaper,
  input: QuestionPaperInput,
  nextStatus?: QuestionPaperStatus
): Promise<void> {
  const cleanUrl = input.fileUrl.trim().slice(0, 1200);
  const driveFileId = (input.driveFileId || extractGoogleDriveFileId(cleanUrl) || '').slice(0, 128);
  const fileType = input.fileType || detectQuestionFileType(cleanUrl, driveFileId);
  const sessionKey = buildSessionKey(input.sessionTerm, input.sessionYear);
  const path = `question_papers/${paperId}`;
  try {
    await updateDoc(doc(db, 'question_papers', paperId), {
      title: input.title.trim().slice(0, 180),
      semester: input.semester,
      courseCode: input.courseCode.trim().toUpperCase().slice(0, 24),
      courseTitle: input.courseTitle.trim().slice(0, 140),
      sessionTerm: input.sessionTerm,
      sessionYear: Math.round(input.sessionYear),
      sessionKey,
      examType: input.examType,
      paperLabel: String(input.paperLabel || '').trim().slice(0, 40),
      fileUrl: cleanUrl,
      fileType,
      driveFileId,
      teacherName: String(input.teacherName || '').trim().slice(0, 100),
      notes: String(input.notes || '').trim().slice(0, 400),
      status: nextStatus || existing.status,
      uploadedBy: existing.uploadedBy,
      uploaderName: existing.uploaderName,
      uploaderRole: existing.uploaderRole,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, 'update', path);
    throw err;
  }
}

export async function approveQuestionPaper(paper: QuestionPaper): Promise<void> {
  const path = `question_papers/${paper.id}`;
  try {
    await updateDoc(doc(db, 'question_papers', paper.id), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, 'update', path);
    throw err;
  }
}

export async function deleteQuestionPaper(paperId: string): Promise<void> {
  const path = `question_papers/${paperId}`;
  try {
    await deleteDoc(doc(db, 'question_papers', paperId));
  } catch (err) {
    handleFirestoreError(err, 'delete', path);
    throw err;
  }
}

export async function toggleQuestionBookmark(
  userId: string,
  paperId: string,
  currentlySaved: boolean
): Promise<void> {
  const path = `users/${userId}/questionBookmarks/${paperId}`;
  try {
    if (currentlySaved) {
      await deleteDoc(doc(db, 'users', userId, 'questionBookmarks', paperId));
    } else {
      await setDoc(doc(db, 'users', userId, 'questionBookmarks', paperId), {
        userId,
        paperId,
        savedAt: Date.now(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, currentlySaved ? 'delete' : 'create', path);
    throw err;
  }
}

export async function createQuestionRequest(params: {
  userId: string;
  requesterName: string;
  input: QuestionRequestInput;
}): Promise<string> {
  const { userId, requesterName, input } = params;
  const id = generateId('qreq');
  const sessionKey = buildSessionKey(input.sessionTerm, input.sessionYear);
  const path = `question_requests/${id}`;
  try {
    await setDoc(doc(db, 'question_requests', id), {
      semester: input.semester,
      courseCode: input.courseCode.trim().toUpperCase().slice(0, 24),
      courseTitle: input.courseTitle.trim().slice(0, 140),
      sessionTerm: input.sessionTerm,
      sessionYear: Math.round(input.sessionYear),
      sessionKey,
      examType: input.examType,
      details: String(input.details || '').trim().slice(0, 300),
      requestedBy: userId,
      requesterName: requesterName.trim().slice(0, 120) || 'Student',
      upvoterIds: [userId],
      status: 'open',
      fulfilledPaperId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, 'create', path);
    throw err;
  }
}

export async function toggleQuestionRequestUpvote(
  req: QuestionRequest,
  userId: string
): Promise<void> {
  const hasUpvoted = req.upvoterIds.includes(userId);
  const nextUpvoters = hasUpvoted
    ? req.upvoterIds.filter((id) => id !== userId)
    : [...req.upvoterIds.slice(0, 199), userId];
  const path = `question_requests/${req.id}`;
  try {
    await updateDoc(doc(db, 'question_requests', req.id), {
      upvoterIds: nextUpvoters,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, 'update', path);
    throw err;
  }
}

export async function markQuestionRequestFulfilled(
  requestId: string,
  paperId: string
): Promise<void> {
  const path = `question_requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'question_requests', requestId), {
      status: 'fulfilled',
      fulfilledPaperId: paperId.slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, 'update', path);
    throw err;
  }
}

export async function deleteQuestionRequest(requestId: string): Promise<void> {
  const path = `question_requests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'question_requests', requestId));
  } catch (err) {
    handleFirestoreError(err, 'delete', path);
    throw err;
  }
}
