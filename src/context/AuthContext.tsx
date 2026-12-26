/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createContext, useContext, useState, useEffect, ReactNode, useRef } from 'react';
import { UserProfile, UserRole } from '../types';
import { auth, db, handleFirestoreError } from '../lib/firebase';
import { clearPrivateCaches } from '../lib/cacheDB';
import { clearDriveAccessToken } from '../lib/googleDriveService';
import { normalizeSection, normalizeSemester, normalizeStudentId } from '../utils/academicUtils';
import { saveEncryptedStudentLogin } from '../utils/studentLoginCrypto';
import { syncDailyStudyStreak } from '../services/gamificationService';
import { getApiUrl } from '../utils/apiBase';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithCredential,
  GoogleAuthProvider,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile as updateFirebaseAuthProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (identifier: string, pass: string) => Promise<void>;
  registerWithEmail: (
    email: string,
    pass: string,
    name: string,
    studentId: string,
    batch: string,
    section: string,
    semester: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
  hasRole: (role: UserRole) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const VALID_ROLES: UserRole[] = ['Student', 'CR', 'Club Leader', 'Admin'];
const BOOTSTRAP_ADMIN_EMAILS = new Set(['abirmahmudpritam001@gmail.com', 'admin@academicx.tech']);
const STUDENT_ID_REGEX = /^[a-zA-Z0-9_-]{3,24}$/;
const OWNER_EDITABLE_PROFILE_FIELDS = new Set<keyof UserProfile | 'photoUrl'>([
  'fullName',
  'avatarUrl',
  'batch',
  'section',
  'semester',
  'department',
  'cgpa',
  'myClubs',
  'studentId',
  'phone',
]);

function normalizeRoles(raw: unknown): UserRole[] {
  if (!Array.isArray(raw)) return ['Student'];
  const filtered = raw.filter((r): r is UserRole => typeof r === 'string' && VALID_ROLES.includes(r as UserRole));
  return filtered.length > 0 ? Array.from(new Set(filtered)) : ['Student'];
}

async function syncOwnPublicProfile(uid: string, profile: Partial<UserProfile>) {
  try {
    const publicRef = doc(db, 'publicProfiles', uid);
    const snap = await getDoc(publicRef);
    const baseData = {
      uid,
      fullName: String(profile.fullName || 'Student').trim().slice(0, 120) || 'Student',
      studentId: normalizeStudentId(profile.studentId || '').slice(0, 24),
      avatarUrl: String(profile.avatarUrl || '').slice(0, 200000),
      batch: String(profile.batch || '').trim().slice(0, 20),
      section: normalizeSection(profile.section || '').slice(0, 10),
      semester: normalizeSemester(profile.semester || '').slice(0, 20),
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(publicRef, {
        ...baseData,
        roles: ['Student'],
      });
    } else {
      await setDoc(publicRef, baseData, { merge: true });
    }
  } catch (err) {
    console.warn('Could not sync public directory profile:', err);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const registrationDetailsRef = useRef<Partial<UserProfile> | null>(null);
  const isRegisteringRef = useRef(false);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubRoleGrant: (() => void) | null = null;

    const cleanupListeners = () => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubRoleGrant) {
        unsubRoleGrant();
        unsubRoleGrant = null;
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      cleanupListeners();

      if (!firebaseUser) {
        clearDriveAccessToken();
        setUser(null);
        setIsLoading(false);
        return;
      }

      const uid = firebaseUser.uid;
      let latestProfileData: Record<string, any> | null = null;
      let grantedRoles: UserRole[] | null = null;
      let syncedPublicOnce = false;
      let recomputeSeq = 0;

      const recomputeUserState = async () => {
        const mySeq = ++recomputeSeq;
        if (auth.currentUser?.uid !== uid) return;

        if (!latestProfileData) {
          if (isRegisteringRef.current) {
            return;
          }
          const fallbackProfile = registrationDetailsRef.current || {
            fullName: firebaseUser.displayName || 'Anonymous User',
            email: firebaseUser.email || '',
            roles: ['Student'] as UserRole[],
            studentId: '',
            batch: '',
            section: '',
            semester: '',
          };
          setUser({
            id: uid,
            ...fallbackProfile,
            roles: grantedRoles || normalizeRoles(fallbackProfile.roles),
          } as UserProfile);
          setIsLoading(false);
          return;
        }

        let effectiveRoles = grantedRoles || normalizeRoles(latestProfileData.roles);

        // Legacy compatibility: check userRoles/{studentId} if roleGrants/{uid} not yet seeded
        if (!grantedRoles && latestProfileData.studentId) {
          try {
            const legacyRoleSnap = await getDoc(
              doc(db, 'userRoles', String(latestProfileData.studentId).trim())
            );
            if (legacyRoleSnap.exists()) {
              effectiveRoles = normalizeRoles(legacyRoleSnap.data().roles);
            }
          } catch {
            // ignore if unavailable
          }
        }

        // Check /admins/{uid} authoritative marker or verified bootstrap admin email
        const normalizedAuthEmail = (firebaseUser.email || '').trim().toLowerCase();
        const isBootstrapAdminAccount =
          firebaseUser.emailVerified && BOOTSTRAP_ADMIN_EMAILS.has(normalizedAuthEmail);
        if (isBootstrapAdminAccount && !effectiveRoles.includes('Admin')) {
          effectiveRoles = Array.from(new Set([...effectiveRoles, 'Admin'])) as UserRole[];
        }
        try {
          const adminSnap = await getDoc(doc(db, 'admins', uid));
          if (adminSnap.exists()) {
            if (!effectiveRoles.includes('Admin')) {
              effectiveRoles = Array.from(new Set([...effectiveRoles, 'Admin'])) as UserRole[];
            }
          } else if (isBootstrapAdminAccount) {
            const cleanSeedId = normalizeStudentId(latestProfileData.studentId || '').slice(0, 24);
            const cleanSeedName = String(latestProfileData.fullName || firebaseUser.displayName || 'Admin')
              .trim()
              .slice(0, 120) || 'Admin';
            await Promise.all([
              setDoc(doc(db, 'admins', uid), {
                uid,
                studentId: cleanSeedId,
                grantedBy: 'bootstrap',
                updatedAt: serverTimestamp(),
              }),
              setDoc(doc(db, 'roleGrants', uid), {
                uid,
                studentId: cleanSeedId,
                fullName: cleanSeedName,
                roles: effectiveRoles,
                updatedBy: uid,
                updatedAt: serverTimestamp(),
              }),
            ]);
          }
        } catch {
          // ignore permission/offline errors
        }

        // Discard stale async resolution if a newer snapshot arrived or user logged out
        if (mySeq !== recomputeSeq || auth.currentUser?.uid !== uid) return;

        const resolvedUser: UserProfile = {
          id: uid,
          ...(latestProfileData as any),
          studentId: normalizeStudentId(latestProfileData.studentId || ''),
          section: normalizeSection(latestProfileData.section || ''),
          semester: normalizeSemester(latestProfileData.semester || ''),
          roles: effectiveRoles,
        };

        setUser(resolvedUser);
        setIsLoading(false);

        if (!syncedPublicOnce) {
          syncedPublicOnce = true;
          syncOwnPublicProfile(uid, resolvedUser);
          void syncDailyStudyStreak(uid, {
            streakDays: latestProfileData.streakDays,
            points: latestProfileData.points,
            lastActiveDate: latestProfileData.lastActiveDate,
          });
        }
      };

      const userRef = doc(db, 'users', uid);
      const roleGrantRef = doc(db, 'roleGrants', uid);

      unsubRoleGrant = onSnapshot(
        roleGrantRef,
        (grantSnap) => {
          grantedRoles = grantSnap.exists() ? normalizeRoles(grantSnap.data().roles) : null;
          if (latestProfileData) {
            recomputeUserState();
          }
        },
        () => {
          // roleGrants may not exist yet for standard students; keep profile sync running
        }
      );

      unsubProfile = onSnapshot(
        userRef,
        (docSnap) => {
          latestProfileData = docSnap.exists() ? docSnap.data() : null;
          recomputeUserState();
        },
        (error) => {
          console.error('Profile sync error:', error);
          setIsLoading(false);
        }
      );
    });

    return () => {
      unsubscribe();
      cleanupListeners();
    };
  }, []);

  const loginWithGoogle = async () => {
    try {
      let firebaseUser: FirebaseUser;
      if (Capacitor.isNativePlatform()) {
        const nativeResult = await FirebaseAuthentication.signInWithGoogle({
          skipNativeAuth: true,
        });
        const idToken = nativeResult.credential?.idToken;
        if (!idToken) {
          throw new Error(
            'Google Sign-In could not retrieve an ID token. Make sure the Android app (com.academicx.vucse) and its SHA-1 fingerprint are added in Firebase Console.'
          );
        }
        const credential = GoogleAuthProvider.credential(idToken);
        const result = await signInWithCredential(auth, credential);
        firebaseUser = result.user;
      } else {
        const provider = new GoogleAuthProvider();
        const result = await signInWithPopup(auth, provider);
        firebaseUser = result.user;
      }

      const userRef = doc(db, 'users', firebaseUser.uid);
      const docSnap = await getDoc(userRef);

      if (!docSnap.exists()) {
        const batch = writeBatch(db);
        const fullName = (firebaseUser.displayName || 'Student').trim().slice(0, 120);
        const email = (firebaseUser.email || '').trim().toLowerCase();

        batch.set(userRef, {
          fullName,
          email,
          roles: ['Student'],
          studentId: '',
          batch: '',
          section: '',
          semester: '',
          points: 0,
          streakDays: 0,
          cgpa: 0,
          myClubs: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'publicProfiles', firebaseUser.uid), {
          uid: firebaseUser.uid,
          fullName,
          studentId: '',
          avatarUrl: '',
          batch: '',
          section: '',
          semester: '',
          roles: ['Student'],
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
      }
    } catch (error) {
      console.error('Google login error:', error);
      throw error;
    }
  };

  const loginWithEmail = async (identifier: string, pass: string) => {
    try {
      const cleanIdentifier = identifier.trim();
      if (!cleanIdentifier || !pass) {
        throw new Error('Email/Student ID and password are required.');
      }

      let resolvedEmail = cleanIdentifier.toLowerCase();

      if (!cleanIdentifier.includes('@')) {
        const cleanStudentId = normalizeStudentId(cleanIdentifier);
        if (!STUDENT_ID_REGEX.test(cleanStudentId)) {
          throw new Error('Please enter a valid Email address or Student ID (3–24 characters).');
        }

        let resp: Response;
        try {
          resp = await fetch(getApiUrl('/api/auth/student-login'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId: cleanStudentId, password: pass }),
          });
        } catch {
          throw new Error(
            'Unable to verify Student ID right now. Check your connection or sign in with your Email.'
          );
        }

        let payload: { ok?: boolean; email?: string; error?: string } = {};
        try {
          payload = await resp.json();
        } catch {
          payload = {};
        }

        if (!resp.ok || !payload.ok || !payload.email) {
          throw new Error(
            payload.error ||
              'Invalid Student ID or password. Sign in once with your Email to activate Student ID login.'
          );
        }
        resolvedEmail = payload.email.trim().toLowerCase();
      }

      try {
        const credential = await signInWithEmailAndPassword(auth, resolvedEmail, pass);
        const firebaseUser = credential.user;

        // Auto-provision Firestore profile if the account was added directly in Firebase Console
        const userRef = doc(db, 'users', firebaseUser.uid);
        const docSnap = await getDoc(userRef);
        if (!docSnap.exists()) {
          const email = (firebaseUser.email || resolvedEmail).trim().toLowerCase();
          const isBootstrapAdmin = firebaseUser.emailVerified && BOOTSTRAP_ADMIN_EMAILS.has(email);
          const initialRoles: UserRole[] = isBootstrapAdmin ? ['Admin'] : ['Student'];
          const fullName = (
            firebaseUser.displayName ||
            email.split('@')[0] ||
            'Student'
          )
            .trim()
            .slice(0, 120);

          const batch = writeBatch(db);
          batch.set(userRef, {
            fullName,
            email,
            roles: initialRoles,
            studentId: '',
            batch: '',
            section: '',
            semester: '',
            points: 0,
            streakDays: 0,
            cgpa: 0,
            myClubs: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'publicProfiles', firebaseUser.uid), {
            uid: firebaseUser.uid,
            fullName,
            studentId: '',
            avatarUrl: '',
            batch: '',
            section: '',
            semester: '',
            roles: initialRoles,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } else {
          const existingStudentId = normalizeStudentId(String(docSnap.data()?.studentId || ''));
          if (existingStudentId && STUDENT_ID_REGEX.test(existingStudentId)) {
            try {
              const studentIdRef = doc(db, 'studentIds', existingStudentId);
              const reservationSnap = await getDoc(studentIdRef);
              if (!reservationSnap.exists()) {
                await setDoc(studentIdRef, {
                  uid: firebaseUser.uid,
                  studentId: existingStudentId,
                  createdAt: serverTimestamp(),
                });
              }
            } catch {
              // Ignore if reservation check/backfill is unavailable
            }
            await saveEncryptedStudentLogin(
              firebaseUser.uid,
              existingStudentId,
              firebaseUser.email || resolvedEmail,
              pass
            );
          }
        }
      } catch (error: any) {
        if (error.code === 'auth/operation-not-allowed') {
          throw new Error(
            'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method, or sign in with Google.'
          );
        }
        if (
          error.code === 'auth/invalid-credential' ||
          error.code === 'auth/wrong-password' ||
          error.code === 'auth/invalid-password' ||
          error.code === 'auth/user-not-found'
        ) {
          throw new Error('Invalid credentials. Please verify your email/Student ID and password.');
        }
        throw error;
      }
    } catch (error: any) {
      console.error('Login error:', error);
      throw error;
    }
  };

  const registerWithEmail = async (
    email: string,
    pass: string,
    name: string,
    studentId: string,
    batch: string,
    section: string,
    semester: string
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanId = normalizeStudentId(studentId);
    const cleanName = name.trim();
    const cleanBatch = batch.trim();
    const cleanSection = normalizeSection(section);
    const cleanSemester = normalizeSemester(semester);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 120) {
      throw new Error('Please enter a valid full name (2-120 characters).');
    }
    if (!STUDENT_ID_REGEX.test(cleanId)) {
      throw new Error('Student ID must be 3-24 characters (letters, numbers, hyphen, or underscore).');
    }
    if (!cleanBatch || !cleanSection || !cleanSemester) {
      throw new Error('Batch, Semester, and Section are required.');
    }
    if (pass.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    let createdFirebaseUser: any = null;
    let studentIdReserved = false;
    isRegisteringRef.current = true;

    try {
      const initialRoles: UserRole[] = ['Student'];
      registrationDetailsRef.current = {
        fullName: cleanName,
        email: cleanEmail,
        roles: initialRoles,
        studentId: cleanId,
        batch: cleanBatch,
        section: cleanSection,
        semester: cleanSemester,
        points: 0,
        streakDays: 0,
        cgpa: 0,
      };

      const result = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
      createdFirebaseUser = result.user;

      try {
        await updateFirebaseAuthProfile(result.user, { displayName: cleanName });
      } catch (profileError) {
        console.warn('Auth Display Name update failed (non-critical):', profileError);
      }

      // Atomic primary-key reservation preventing concurrent duplicate Student ID registration
      const studentIdRef = doc(db, 'studentIds', cleanId);
      try {
        await setDoc(studentIdRef, {
          uid: result.user.uid,
          studentId: cleanId,
          createdAt: serverTimestamp(),
        });
        studentIdReserved = true;
      } catch (reserveErr: any) {
        await result.user.delete().catch(() => {});
        if (reserveErr?.code === 'permission-denied' || reserveErr?.code === 'already-exists') {
          throw new Error(`Student ID ${cleanId} is already registered. Please sign in instead.`);
        }
        throw reserveErr;
      }

      const batchWrite = writeBatch(db);
      const userRef = doc(db, 'users', result.user.uid);
      const publicRef = doc(db, 'publicProfiles', result.user.uid);

      batchWrite.set(userRef, {
        fullName: cleanName,
        email: cleanEmail,
        roles: initialRoles,
        studentId: cleanId,
        batch: cleanBatch,
        section: cleanSection,
        semester: cleanSemester,
        points: 0,
        streakDays: 0,
        cgpa: 0,
        myClubs: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batchWrite.set(publicRef, {
        uid: result.user.uid,
        fullName: cleanName,
        studentId: cleanId,
        avatarUrl: '',
        batch: cleanBatch,
        section: cleanSection,
        semester: cleanSemester,
        roles: initialRoles,
        updatedAt: serverTimestamp(),
      });

      try {
        await batchWrite.commit();
        await saveEncryptedStudentLogin(result.user.uid, cleanId, cleanEmail, pass);
        isRegisteringRef.current = false;
      } catch (writeErr) {
        if (studentIdReserved) {
          await deleteDoc(studentIdRef).catch(() => {});
        }
        await result.user.delete().catch(() => {});
        handleFirestoreError(writeErr, 'write', `users/${result.user.uid}`);
        throw writeErr;
      }
    } catch (error: any) {
      registrationDetailsRef.current = null;
      isRegisteringRef.current = false;
      if (createdFirebaseUser && !studentIdReserved && error?.code !== 'auth/email-already-in-use') {
        await createdFirebaseUser.delete().catch(() => {});
      }
      if (error.code === 'auth/email-already-in-use') {
        throw new Error('This email address is already in use. Try logging in.');
      }
      if (error.code === 'auth/weak-password') {
        throw new Error('Password is too weak. Please use at least 6 characters.');
      }
      console.error('Email Register error:', error);
      throw error;
    } finally {
      isRegisteringRef.current = false;
    }
  };

  const logout = async () => {
    registrationDetailsRef.current = null;
    clearDriveAccessToken();
    await clearPrivateCaches();
    if (Capacitor.isNativePlatform()) {
      await FirebaseAuthentication.signOut().catch(() => {});
    }
    await signOut(auth);
  };

  const updateProfile = async (data: Partial<UserProfile>) => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('You must be signed in to update your profile.');
    }

    const sanitizedUpdate: Record<string, any> = {};
    for (const [key, val] of Object.entries(data)) {
      if (OWNER_EDITABLE_PROFILE_FIELDS.has(key as keyof UserProfile) && val !== undefined) {
        if (key === 'semester') {
          sanitizedUpdate[key] = normalizeSemester(String(val));
        } else if (key === 'section') {
          sanitizedUpdate[key] = normalizeSection(String(val));
        } else if (key === 'studentId') {
          sanitizedUpdate[key] = normalizeStudentId(String(val));
        } else {
          sanitizedUpdate[key] = typeof val === 'string' && key !== 'avatarUrl' ? val.trim() : val;
        }
      }
    }

    if (sanitizedUpdate.fullName !== undefined && String(sanitizedUpdate.fullName).length < 1) {
      throw new Error('Full name cannot be empty.');
    }

    const userRef = doc(db, 'users', currentUser.uid);
    const publicRef = doc(db, 'publicProfiles', currentUser.uid);

    try {
      const batch = writeBatch(db);
      const currentStudentId = String(user?.studentId || '').trim();
      const incomingStudentId =
        sanitizedUpdate.studentId !== undefined ? String(sanitizedUpdate.studentId).trim() : currentStudentId;

      if (incomingStudentId !== currentStudentId) {
        if (currentStudentId !== '') {
          // Prevent users from overwriting an already assigned Student ID directly
          delete sanitizedUpdate.studentId;
        } else if (incomingStudentId !== '') {
          if (!STUDENT_ID_REGEX.test(incomingStudentId)) {
            throw new Error('Invalid Student ID format (3-24 alphanumeric characters).');
          }
          const studentIdRef = doc(db, 'studentIds', incomingStudentId);
          const existingReservation = await getDoc(studentIdRef);
          if (existingReservation.exists() && existingReservation.data()?.uid !== currentUser.uid) {
            throw new Error(`Student ID ${incomingStudentId} is already linked to another account.`);
          }
          if (!existingReservation.exists()) {
            batch.set(studentIdRef, {
              uid: currentUser.uid,
              studentId: incomingStudentId,
              createdAt: serverTimestamp(),
            });
          }
          sanitizedUpdate.studentId = incomingStudentId;
        }
      }

      batch.update(userRef, {
        ...sanitizedUpdate,
        updatedAt: serverTimestamp(),
      });

      const publicUpdates: Record<string, any> = { updatedAt: serverTimestamp() };
      for (const pubField of ['fullName', 'studentId', 'avatarUrl', 'batch', 'section', 'semester']) {
        if (sanitizedUpdate[pubField] !== undefined) {
          publicUpdates[pubField] = sanitizedUpdate[pubField];
        }
      }
      if (Object.keys(publicUpdates).length > 1) {
        const publicSnap = await getDoc(publicRef);
        if (publicSnap.exists()) {
          batch.update(publicRef, publicUpdates);
        } else {
          batch.set(publicRef, {
            uid: currentUser.uid,
            fullName: sanitizedUpdate.fullName || user?.fullName || currentUser.displayName || 'Student',
            studentId: sanitizedUpdate.studentId ?? user?.studentId ?? '',
            avatarUrl: sanitizedUpdate.avatarUrl ?? user?.avatarUrl ?? '',
            batch: sanitizedUpdate.batch ?? user?.batch ?? '',
            section: sanitizedUpdate.section ?? user?.section ?? '',
            semester: sanitizedUpdate.semester ?? user?.semester ?? '',
            roles: ['Student'],
            updatedAt: serverTimestamp(),
          });
        }
      }

      try {
        await batch.commit();
      } catch (commitErr: any) {
        if (
          currentStudentId === '' &&
          incomingStudentId !== '' &&
          (commitErr?.code === 'permission-denied' || commitErr?.code === 'already-exists')
        ) {
          throw new Error(`Student ID ${incomingStudentId} is already linked to another account.`);
        }
        throw commitErr;
      }

      // Mirror profile photo keyed by Student ID so avatars are tracked reliably by Student ID
      const finalStudentId = String(sanitizedUpdate.studentId ?? currentStudentId).trim();
      if (sanitizedUpdate.avatarUrl !== undefined && STUDENT_ID_REGEX.test(finalStudentId)) {
        try {
          await setDoc(
            doc(db, 'studentAvatars', finalStudentId),
            {
              uid: currentUser.uid,
              studentId: finalStudentId,
              avatarUrl: String(sanitizedUpdate.avatarUrl || ''),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (avatarErr) {
          console.warn('studentAvatars sync skipped:', avatarErr);
        }
      }
    } catch (error) {
      console.error('updateProfile error', error);
      throw error;
    }
  };

  const hasRole = (role: UserRole) => {
    if (!user) return false;
    if (user.roles.includes('Admin')) return true;
    return user.roles.includes(role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        logout,
        updateProfile,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
