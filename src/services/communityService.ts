/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isSafeImageUrl, isValidSafeExternalUrl } from '../utils/academicUtils';
import {
  resolvePrimaryAuthorRole,
  validateJobPostInput,
  validateStudentPostInput,
  type JobPost,
  type JobPostInput,
  type PostReport,
  type StudentPost,
  type StudentPostComment,
  type StudentPostInput,
  type StudentPostStatus,
} from '../types/community';

export interface CommunityAuthorContext {
  id: string;
  fullName: string;
  avatarUrl?: string;
  batch?: string;
  roles?: string[];
}

const POSTS_PAGE_SIZE = 25;

/* -------------------------------------------------------------------------- */
/* Students Corner (student_posts + comments)                                 */
/* -------------------------------------------------------------------------- */

export async function fetchStudentPostsPage(
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<{
  posts: StudentPost[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const baseQuery = cursor
    ? query(
        collection(db, 'student_posts'),
        orderBy('createdAt', 'desc'),
        startAfter(cursor),
        limit(POSTS_PAGE_SIZE)
      )
    : query(collection(db, 'student_posts'), orderBy('createdAt', 'desc'), limit(POSTS_PAGE_SIZE));

  const snap = await getDocs(baseQuery);
  const posts: StudentPost[] = snap.docs.map((d) => {
    const data = d.data() as Partial<StudentPost>;
    return {
      id: d.id,
      authorId: String(data.authorId || ''),
      authorName: String(data.authorName || 'VU Student'),
      authorAvatar: String(data.authorAvatar || ''),
      authorBatch: String(data.authorBatch || ''),
      authorRole: data.authorRole || 'Student',
      category: data.category || 'Help',
      title: String(data.title || ''),
      content: String(data.content || ''),
      imageUrl: String(data.imageUrl || ''),
      contactInfo: String(data.contactInfo || ''),
      status: data.status || 'open',
      isPinned: Boolean(data.isPinned),
      likedBy: Array.isArray(data.likedBy) ? data.likedBy.map(String) : [],
      likeCount: typeof data.likeCount === 'number' ? data.likeCount : 0,
      commentCount: typeof data.commentCount === 'number' ? data.commentCount : 0,
      bestCommentId: String(data.bestCommentId || ''),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  });

  const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return { posts, lastDoc, hasMore: snap.docs.length === POSTS_PAGE_SIZE };
}

export async function createStudentPost(
  input: StudentPostInput,
  author: CommunityAuthorContext
): Promise<string> {
  const validationError = validateStudentPostInput(input);
  if (validationError) throw new Error(validationError);

  const safeImage = input.imageUrl && isSafeImageUrl(input.imageUrl) ? input.imageUrl : '';
  const safeAvatar = author.avatarUrl && isSafeImageUrl(author.avatarUrl) ? author.avatarUrl : '';

  const docRef = await addDoc(collection(db, 'student_posts'), {
    authorId: author.id,
    authorName: (author.fullName || 'VU Student').trim().slice(0, 120),
    authorAvatar: safeAvatar,
    authorBatch: String(author.batch || '').trim().slice(0, 20),
    authorRole: resolvePrimaryAuthorRole(author.roles),
    category: input.category,
    title: input.title.trim().slice(0, 160),
    content: input.content.trim().slice(0, 4000),
    imageUrl: safeImage,
    contactInfo: String(input.contactInfo || '').trim().slice(0, 160),
    status: 'open',
    isPinned: false,
    likedBy: [],
    likeCount: 0,
    commentCount: 0,
    bestCommentId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return docRef.id;
}

export async function updateStudentPost(
  postId: string,
  input: StudentPostInput
): Promise<void> {
  const validationError = validateStudentPostInput(input);
  if (validationError) throw new Error(validationError);

  const safeImage = input.imageUrl && isSafeImageUrl(input.imageUrl) ? input.imageUrl : '';
  await updateDoc(doc(db, 'student_posts', postId), {
    category: input.category,
    title: input.title.trim().slice(0, 160),
    content: input.content.trim().slice(0, 4000),
    imageUrl: safeImage,
    contactInfo: String(input.contactInfo || '').trim().slice(0, 160),
    updatedAt: serverTimestamp(),
  });
}

export async function updateStudentPostStatus(
  postId: string,
  status: StudentPostStatus
): Promise<void> {
  await updateDoc(doc(db, 'student_posts', postId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function toggleStudentPostPin(postId: string, isPinned: boolean): Promise<void> {
  await updateDoc(doc(db, 'student_posts', postId), {
    isPinned,
    updatedAt: serverTimestamp(),
  });
}

export async function setStudentPostBestAnswer(
  postId: string,
  bestCommentId: string
): Promise<void> {
  await updateDoc(doc(db, 'student_posts', postId), {
    bestCommentId: bestCommentId.slice(0, 128),
    updatedAt: serverTimestamp(),
  });
}

export async function toggleStudentPostLike(
  postId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<void> {
  await updateDoc(doc(db, 'student_posts', postId), {
    likedBy: currentlyLiked ? arrayRemove(userId) : arrayUnion(userId),
    likeCount: increment(currentlyLiked ? -1 : 1),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteStudentPost(postId: string): Promise<void> {
  await deleteDoc(doc(db, 'student_posts', postId));
}

export async function fetchStudentPostComments(postId: string): Promise<StudentPostComment[]> {
  const snap = await getDocs(
    query(collection(db, 'student_posts', postId, 'comments'), orderBy('createdAt', 'asc'), limit(100))
  );
  return snap.docs.map((d) => {
    const data = d.data() as Partial<StudentPostComment>;
    return {
      id: d.id,
      postId,
      authorId: String(data.authorId || ''),
      authorName: String(data.authorName || 'VU Student'),
      authorAvatar: String(data.authorAvatar || ''),
      authorBatch: String(data.authorBatch || ''),
      authorRole: data.authorRole || 'Student',
      text: String(data.text || ''),
      createdAt: data.createdAt,
    };
  });
}

export async function addStudentPostComment(
  postId: string,
  text: string,
  author: CommunityAuthorContext
): Promise<StudentPostComment> {
  const cleanText = text.trim().slice(0, 1500);
  if (!cleanText) throw new Error('Comment cannot be empty.');

  const safeAvatar = author.avatarUrl && isSafeImageUrl(author.avatarUrl) ? author.avatarUrl : '';
  const commentRef = doc(collection(db, 'student_posts', postId, 'comments'));
  const postRef = doc(db, 'student_posts', postId);

  const payload = {
    postId,
    authorId: author.id,
    authorName: (author.fullName || 'VU Student').trim().slice(0, 120),
    authorAvatar: safeAvatar,
    authorBatch: String(author.batch || '').trim().slice(0, 20),
    authorRole: resolvePrimaryAuthorRole(author.roles),
    text: cleanText,
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(commentRef, payload);
  batch.update(postRef, {
    commentCount: increment(1),
    lastCommentId: commentRef.id,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return {
    id: commentRef.id,
    ...payload,
    createdAt: Date.now(),
  };
}

export async function deleteStudentPostComment(postId: string, commentId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'student_posts', postId, 'comments', commentId));
  batch.update(doc(db, 'student_posts', postId), {
    commentCount: increment(-1),
    lastCommentId: commentId,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

/* -------------------------------------------------------------------------- */
/* Job & Internship Corner (job_posts + user bookmarks)                       */
/* -------------------------------------------------------------------------- */

function mapJobDoc(d: QueryDocumentSnapshot<DocumentData>): JobPost {
  const data = d.data() as Partial<JobPost>;
  return {
    id: d.id,
    role: String(data.role || ''),
    company: String(data.company || ''),
    jobType: data.jobType || 'Internship',
    workMode: data.workMode || 'On-site',
    location: String(data.location || ''),
    salary: String(data.salary || ''),
    deadline: String(data.deadline || ''),
    skills: Array.isArray(data.skills) ? data.skills.map(String).slice(0, 12) : [],
    description: String(data.description || ''),
    requirements: String(data.requirements || ''),
    applyUrl: String(data.applyUrl || ''),
    applyEmail: String(data.applyEmail || ''),
    imageUrl: String(data.imageUrl || ''),
    status: data.status === 'pending' ? 'pending' : 'approved',
    isVerified: Boolean(data.isVerified),
    isPinned: Boolean(data.isPinned),
    authorId: String(data.authorId || ''),
    authorName: String(data.authorName || 'VU Member'),
    authorRole: data.authorRole || 'Student',
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function fetchJobPosts(
  userId: string,
  canModerate: boolean
): Promise<JobPost[]> {
  if (canModerate) {
    const snap = await getDocs(
      query(collection(db, 'job_posts'), orderBy('createdAt', 'desc'), limit(80))
    );
    return snap.docs.map(mapJobDoc);
  }

  // Regular students fetch approved jobs + their own pending submissions
  const [approvedSnap, ownSnap] = await Promise.all([
    getDocs(
      query(collection(db, 'job_posts'), where('status', '==', 'approved'), limit(70))
    ),
    getDocs(
      query(collection(db, 'job_posts'), where('authorId', '==', userId), limit(20))
    ),
  ]);

  const byId = new Map<string, JobPost>();
  approvedSnap.docs.forEach((d) => byId.set(d.id, mapJobDoc(d)));
  ownSnap.docs.forEach((d) => byId.set(d.id, mapJobDoc(d)));

  return Array.from(byId.values()).sort((a, b) => {
    const aMs = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const bMs = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return bMs - aMs;
  });
}

export async function createJobPost(
  input: JobPostInput,
  author: CommunityAuthorContext,
  canPublishDirectly: boolean
): Promise<{ id: string; status: 'approved' | 'pending' }> {
  const validationError = validateJobPostInput(input);
  if (validationError) throw new Error(validationError);

  const safeApplyUrl =
    input.applyUrl.trim() && isValidSafeExternalUrl(input.applyUrl.trim())
      ? input.applyUrl.trim().slice(0, 1000)
      : '';
  const safeImage = input.imageUrl && isSafeImageUrl(input.imageUrl) ? input.imageUrl : '';
  const status: 'approved' | 'pending' = canPublishDirectly ? 'approved' : 'pending';

  const docRef = await addDoc(collection(db, 'job_posts'), {
    role: input.role.trim().slice(0, 160),
    company: input.company.trim().slice(0, 120),
    jobType: input.jobType,
    workMode: input.workMode,
    location: input.location.trim().slice(0, 120),
    salary: input.salary.trim().slice(0, 80),
    deadline: input.deadline.trim().slice(0, 10),
    skills: input.skills.slice(0, 12).map((s) => s.trim().slice(0, 32)).filter(Boolean),
    description: input.description.trim().slice(0, 4000),
    requirements: input.requirements.trim().slice(0, 3000),
    applyUrl: safeApplyUrl,
    applyEmail: input.applyEmail.trim().slice(0, 160),
    imageUrl: safeImage,
    status,
    isVerified: canPublishDirectly,
    isPinned: false,
    authorId: author.id,
    authorName: (author.fullName || 'VU Member').trim().slice(0, 120),
    authorRole: resolvePrimaryAuthorRole(author.roles),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { id: docRef.id, status };
}

export async function updateJobPost(jobId: string, input: JobPostInput): Promise<void> {
  const validationError = validateJobPostInput(input);
  if (validationError) throw new Error(validationError);

  const safeApplyUrl =
    input.applyUrl.trim() && isValidSafeExternalUrl(input.applyUrl.trim())
      ? input.applyUrl.trim().slice(0, 1000)
      : '';
  const safeImage = input.imageUrl && isSafeImageUrl(input.imageUrl) ? input.imageUrl : '';

  await updateDoc(doc(db, 'job_posts', jobId), {
    role: input.role.trim().slice(0, 160),
    company: input.company.trim().slice(0, 120),
    jobType: input.jobType,
    workMode: input.workMode,
    location: input.location.trim().slice(0, 120),
    salary: input.salary.trim().slice(0, 80),
    deadline: input.deadline.trim().slice(0, 10),
    skills: input.skills.slice(0, 12).map((s) => s.trim().slice(0, 32)).filter(Boolean),
    description: input.description.trim().slice(0, 4000),
    requirements: input.requirements.trim().slice(0, 3000),
    applyUrl: safeApplyUrl,
    applyEmail: input.applyEmail.trim().slice(0, 160),
    imageUrl: safeImage,
    updatedAt: serverTimestamp(),
  });
}

export async function approveJobPost(jobId: string): Promise<void> {
  await updateDoc(doc(db, 'job_posts', jobId), {
    status: 'approved',
    isVerified: true,
    updatedAt: serverTimestamp(),
  });
}

export async function toggleJobPostPin(jobId: string, isPinned: boolean): Promise<void> {
  await updateDoc(doc(db, 'job_posts', jobId), {
    isPinned,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteJobPost(jobId: string): Promise<void> {
  await deleteDoc(doc(db, 'job_posts', jobId));
}

export async function fetchUserJobBookmarks(userId: string): Promise<string[]> {
  const snap = await getDocs(
    query(collection(db, 'users', userId, 'jobBookmarks'), limit(150))
  );
  return snap.docs.map((d) => d.id);
}

export async function setUserJobBookmark(
  userId: string,
  jobId: string,
  saved: boolean
): Promise<void> {
  const ref = doc(db, 'users', userId, 'jobBookmarks', jobId);
  if (saved) {
    await setDoc(ref, {
      userId,
      jobId,
      savedAt: Date.now(),
    });
  } else {
    await deleteDoc(ref);
  }
}

/* -------------------------------------------------------------------------- */
/* Moderation Reports (post_reports)                                          */
/* -------------------------------------------------------------------------- */

export async function submitPostReport(params: {
  targetType: 'student_post' | 'job_post';
  targetId: string;
  targetTitle: string;
  reason: string;
  userId: string;
  reporterName: string;
}): Promise<void> {
  const cleanReason = params.reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Please write a brief reason for reporting.');
  }
  await addDoc(collection(db, 'post_reports'), {
    targetType: params.targetType,
    targetId: params.targetId.slice(0, 128),
    targetTitle: params.targetTitle.trim().slice(0, 180),
    reason: cleanReason,
    reportedBy: params.userId,
    reporterName: (params.reporterName || 'VU Student').trim().slice(0, 120),
    status: 'open',
    createdAt: serverTimestamp(),
  });
}

export async function fetchOpenPostReports(): Promise<PostReport[]> {
  const snap = await getDocs(
    query(collection(db, 'post_reports'), where('status', '==', 'open'), limit(50))
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PostReport, 'id'>),
  }));
}

export async function resolvePostReport(reportId: string): Promise<void> {
  await updateDoc(doc(db, 'post_reports', reportId), {
    status: 'resolved',
  });
}
