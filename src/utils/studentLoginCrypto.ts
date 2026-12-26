/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { normalizeStudentId } from './academicUtils';

const PBKDF2_ITERATIONS = 210_000;
const STUDENT_ID_PATTERN = /^[a-zA-Z0-9_-]{3,24}$/;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export interface EncryptedStudentLoginEnvelope {
  v: 1 | 2;
  salt: string;
  iv: string;
  ciphertext: string;
}

/**
 * Encrypts the user's email using AES-256-GCM with a key derived from their password
 * via PBKDF2-SHA256 (210,000 iterations). Zero plaintext email is stored in Firestore.
 */
export async function encryptEmailForStudentLogin(
  email: string,
  password: string
): Promise<EncryptedStudentLoginEnvelope> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }

  const encoder = new TextEncoder();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));

  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const aesKey = await subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const encryptedBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoder.encode(email.trim().toLowerCase())
  );

  return {
    v: 2,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };
}

/**
 * Persists an encrypted Student ID login envelope in `studentIdLogins/{studentId}`
 * so the student can sign in using their Student ID + Password without exposing PII.
 */
export async function saveEncryptedStudentLogin(
  uid: string,
  studentId: string,
  email: string,
  password: string
): Promise<void> {
  const cleanId = normalizeStudentId(studentId);
  const cleanEmail = email.trim().toLowerCase();
  if (!uid || !cleanEmail || !password || !STUDENT_ID_PATTERN.test(cleanId)) {
    return;
  }

  try {
    const envelope = await encryptEmailForStudentLogin(cleanEmail, password);
    await setDoc(doc(db, 'studentIdLogins', cleanId), {
      uid,
      studentId: cleanId,
      v: envelope.v,
      salt: envelope.salt,
      iv: envelope.iv,
      ciphertext: envelope.ciphertext,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not sync Student ID login envelope:', err);
  }
}
