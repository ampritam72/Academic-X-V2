/**
 * Firebase Security Rules Emulator Test Suite for Academic X v2.0
 * Requires Java + Firebase Emulator Suite running or installed (`npx firebase emulators:exec ...`).
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

const PROJECT_ID = 'academic-x-f325b';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: fs.readFileSync(RULES_PATH, 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'studentA'), {
      fullName: 'Student A',
      email: 'a@vu.edu',
      studentId: '231311001',
      batch: '60',
      semester: '7th',
      section: 'A',
      roles: ['Student'],
      points: 0,
      streakDays: 0,
      cgpa: 0,
      myClubs: [],
    });
    await setDoc(doc(db, 'users', 'studentB'), {
      fullName: 'Student B',
      email: 'b@vu.edu',
      studentId: '231311002',
      batch: '60',
      semester: '7th',
      section: 'B',
      roles: ['Student'],
      points: 0,
      streakDays: 0,
      cgpa: 0,
      myClubs: [],
    });
    await setDoc(doc(db, 'users', 'crSecB'), {
      fullName: 'CR Sec B',
      email: 'crb@vu.edu',
      studentId: '231311049',
      batch: '60',
      semester: '7th',
      section: 'B',
      roles: ['CR'],
      points: 0,
      streakDays: 0,
      cgpa: 0,
      myClubs: [],
    });
    await setDoc(doc(db, 'roleGrants', 'crSecB'), {
      uid: 'crSecB',
      studentId: '231311049',
      fullName: 'CR Sec B',
      roles: ['CR'],
    });
    await setDoc(doc(db, 'users', 'admin1'), {
      fullName: 'Admin One',
      email: 'admin@vu.edu',
      studentId: '231311070',
      batch: '60',
      semester: '7th',
      section: 'B',
      roles: ['Admin'],
      points: 0,
      streakDays: 0,
      cgpa: 0,
      myClubs: [],
    });
    await setDoc(doc(db, 'admins', 'admin1'), { uid: 'admin1' });
    await setDoc(doc(db, 'roleGrants', 'admin1'), {
      uid: 'admin1',
      studentId: '231311070',
      fullName: 'Admin One',
      roles: ['Admin'],
    });
    await setDoc(doc(db, 'studentIds', '231311001'), { uid: 'studentA', studentId: '231311001' });
    await setDoc(doc(db, 'studentIds', '231311002'), { uid: 'studentB', studentId: '231311002' });
    await setDoc(doc(db, 'publicProfiles', 'studentA'), {
      uid: 'studentA',
      fullName: 'Student A',
      studentId: '231311001',
      roles: ['Student'],
    });
    await setDoc(doc(db, 'assignments', 'asgn1'), {
      title: 'Lab 1',
      course: 'CSE-321',
      deadline: '2026-05-01',
      status: 'pending',
      type: 'assignment',
      authorId: 'crSecB',
      completedBy: [],
    });
    await setDoc(doc(db, 'clubs', 'club1'), {
      name: 'VUWDC',
      description: 'Web Dev',
      leaderUid: 'leader1',
    });
    await setDoc(doc(db, 'clubs', 'club1', 'events', 'ev1'), {
      clubId: 'club1',
      title: 'Workshop',
      description: 'JS Workshop',
      date: '2026-05-10T10:00:00',
      location: 'Lab 302',
      interestedUids: [],
    });
    await setDoc(doc(db, 'roleGrants', 'leader1'), {
      uid: 'leader1',
      roles: ['Club Leader'],
    });
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe('Academic X Firestore Security Rules', () => {
  it('denies unauthenticated access to users, publicProfiles, and chats', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonDb, 'users', 'studentA')));
    await assertFails(getDoc(doc(anonDb, 'publicProfiles', 'studentA')));
    await assertFails(getDocs(collection(anonDb, 'users')));
  });

  it('prevents peers from reading private /users docs while allowing /publicProfiles', async () => {
    const dbA = testEnv.authenticatedContext('studentA').firestore();
    await assertSucceeds(getDoc(doc(dbA, 'users', 'studentA')));
    await assertFails(getDoc(doc(dbA, 'users', 'studentB')));
    await assertFails(getDocs(collection(dbA, 'users')));
    await assertSucceeds(getDoc(doc(dbA, 'publicProfiles', 'studentA')));
    await assertSucceeds(getDocs(collection(dbA, 'publicProfiles')));
  });

  it('prevents ordinary students from escalating roles or fabricating points/roleGrants', async () => {
    const dbA = testEnv.authenticatedContext('studentA').firestore();
    await assertFails(updateDoc(doc(dbA, 'users', 'studentA'), { roles: ['Admin'] }));
    await assertFails(updateDoc(doc(dbA, 'users', 'studentA'), { points: 9999 }));
    await assertFails(setDoc(doc(dbA, 'admins', 'studentA'), { uid: 'studentA' }));
    await assertFails(setDoc(doc(dbA, 'roleGrants', 'studentA'), { uid: 'studentA', roles: ['Admin'] }));
  });

  it('enforces atomic /studentIds uniqueness reservation', async () => {
    const dbAttacker = testEnv.authenticatedContext('newUser1').firestore();
    await assertFails(
      setDoc(doc(dbAttacker, 'studentIds', '231311001'), {
        uid: 'newUser1',
        studentId: '231311001',
      })
    );
    await assertSucceeds(
      setDoc(doc(dbAttacker, 'studentIds', '231311999'), {
        uid: 'newUser1',
        studentId: '231311999',
      })
    );
  });

  it('allows CR to post section_notices only to their own section & semester', async () => {
    const dbCrB = testEnv.authenticatedContext('crSecB').firestore();
    await assertSucceeds(
      setDoc(doc(dbCrB, 'section_notices', 'noticeOk'), {
        sender: 'CR Sec B',
        role: 'CR',
        content: 'Class shifted to 304',
        authorId: 'crSecB',
        semester: '7th',
        section: 'B',
      })
    );
    // Spoofed section blocked
    await assertFails(
      setDoc(doc(dbCrB, 'section_notices', 'noticeSpoof'), {
        sender: 'CR Sec B',
        role: 'CR',
        content: 'Fake notice for Sec A',
        authorId: 'crSecB',
        semester: '7th',
        section: 'A',
      })
    );
    // Student A cannot read Section B notices
    const dbA = testEnv.authenticatedContext('studentA').firestore();
    await assertFails(
      getDocs(query(collection(dbA, 'section_notices'), where('section', '==', 'B'), where('semester', '==', '7th')))
    );
  });

  it('isolates personal assignment completion under /assignments/{id}/completions/{uid}', async () => {
    const dbA = testEnv.authenticatedContext('studentA').firestore();
    await assertFails(updateDoc(doc(dbA, 'assignments', 'asgn1'), { completedBy: ['studentA'], title: 'Hacked' }));
    await assertSucceeds(
      setDoc(doc(dbA, 'assignments', 'asgn1', 'completions', 'studentA'), {
        completed: true,
      })
    );
    await assertFails(
      setDoc(doc(dbA, 'assignments', 'asgn1', 'completions', 'studentB'), {
        completed: true,
      })
    );
  });

  it('restricts group_all_crs and group_sem_* membership in chats', async () => {
    const dbA = testEnv.authenticatedContext('studentA').firestore();
    const dbCrB = testEnv.authenticatedContext('crSecB').firestore();

    await assertFails(
      setDoc(doc(dbA, 'chats', 'group_all_crs'), {
        type: 'group',
        participants: ['studentA'],
        name: "All CR's",
      })
    );
    await assertSucceeds(
      setDoc(doc(dbCrB, 'chats', 'group_all_crs'), {
        type: 'group',
        participants: ['crSecB'],
        name: "All CR's",
      })
    );
    await assertFails(
      setDoc(doc(dbA, 'chats', 'group_sem_7th_sec_B'), {
        type: 'group',
        participants: ['studentA'],
        name: '7th Semester - Section B',
      })
    );
    // Spoofed senderId inside messages denied
    await assertFails(
      setDoc(doc(dbCrB, 'chats', 'group_all_crs', 'messages', 'm1'), {
        senderId: 'admin1',
        text: 'Impersonated',
      })
    );
  });

  it('allows self-only interestedUids RSVP on club events while blocking unauthorized event edits', async () => {
    const dbA = testEnv.authenticatedContext('studentA').firestore();
    await assertSucceeds(
      updateDoc(doc(dbA, 'clubs', 'club1', 'events', 'ev1'), {
        interestedUids: ['studentA'],
      })
    );
    await assertFails(
      updateDoc(doc(dbA, 'clubs', 'club1', 'events', 'ev1'), {
        interestedUids: ['studentB'],
      })
    );
    await assertFails(
      updateDoc(doc(dbA, 'clubs', 'club1', 'events', 'ev1'), {
        title: 'Defaced',
      })
    );
  });

  it('protects auditLogs from non-admins and forbids updates/deletes', async () => {
    const dbA = testEnv.authenticatedContext('studentA').firestore();
    const dbAdmin = testEnv.authenticatedContext('admin1').firestore();

    await assertFails(
      setDoc(doc(dbA, 'auditLogs', 'log1'), { actorUid: 'studentA', action: 'test' })
    );
    await assertSucceeds(
      setDoc(doc(dbAdmin, 'auditLogs', 'log1'), { actorUid: 'admin1', action: 'role_assigned' })
    );
    await assertFails(
      updateDoc(doc(dbAdmin, 'auditLogs', 'log1'), { action: 'tampered' })
    );
  });

  it('requires atomic comment creation/deletion to step student_posts commentCount', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'student_posts', 'post1'), {
        authorId: 'studentA',
        authorName: 'Student A',
        category: 'Help',
        title: 'Need notes',
        content: 'Can anyone share lecture 4 notes?',
        status: 'open',
        isPinned: false,
        likedBy: [],
        likeCount: 0,
        commentCount: 0,
      });
    });

    const dbB = testEnv.authenticatedContext('studentB').firestore();
    const postRef = doc(dbB, 'student_posts', 'post1');

    // Forged standalone counter bump must fail
    await assertFails(updateDoc(postRef, { commentCount: 1 }));
    await assertFails(updateDoc(postRef, { commentCount: 1, lastCommentId: 'ghostComment' }));

    // Atomic comment create + counter bump must succeed
    const commentRef = doc(dbB, 'student_posts', 'post1', 'comments', 'c1');
    const createBatch = writeBatch(dbB);
    createBatch.set(commentRef, {
      postId: 'post1',
      authorId: 'studentB',
      authorName: 'Student B',
      text: 'Shared on Drive!',
    });
    createBatch.update(postRef, {
      commentCount: 1,
      lastCommentId: 'c1',
    });
    await assertSucceeds(createBatch.commit());

    // Forged standalone decrement must fail
    await assertFails(updateDoc(postRef, { commentCount: 0, lastCommentId: 'c1' }));

    // Atomic comment delete + counter decrement must succeed
    const deleteBatch = writeBatch(dbB);
    deleteBatch.delete(commentRef);
    deleteBatch.update(postRef, {
      commentCount: 0,
      lastCommentId: 'c1',
    });
    await assertSucceeds(deleteBatch.commit());
  });
});
