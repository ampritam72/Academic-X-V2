/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  AiChatMessage,
  AiChatThread,
  AiStudyMode,
  AiThreadDateGroup,
  GroupedAiThreads,
} from '../types/aiChat';

export function generateAiId(prefix = 'ai'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function sanitizeThreadTitle(rawTitle: string): string {
  const clean = rawTitle
    .replace(/\[Attached Document:[^\]]+\]\s*/i, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'New Study Chat';
  return clean.length > 68 ? `${clean.slice(0, 65).trim()}...` : clean;
}

export function deriveThreadTitle(prompt: string, attachmentName?: string): string {
  const cleaned = sanitizeThreadTitle(prompt);
  if (cleaned !== 'New Study Chat') {
    return cleaned;
  }
  if (attachmentName?.trim()) {
    const cleanFile = attachmentName.trim().slice(0, 56);
    return `Analyze ${cleanFile}`;
  }
  return 'New Study Chat';
}

export function derivePreviewText(text: string): string {
  const clean = text
    .replace(/```[\s\S]*?```/g, '[code]')
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  return clean.length > 180 ? `${clean.slice(0, 177).trim()}...` : clean;
}

export function formatChatMessageNoteTitle(text: string): string {
  const firstHeadingOrLine = text
    .split('\n')
    .map((line) => line.replace(/^[#>*\-\s]+/, '').replace(/[`*_]/g, '').trim())
    .find((line) => line.length > 2);

  if (!firstHeadingOrLine) return 'Xyra AI Study Note';
  return firstHeadingOrLine.length > 76
    ? `${firstHeadingOrLine.slice(0, 73).trim()}...`
    : firstHeadingOrLine;
}

export function formatChatMessageTaskTitle(text: string): string {
  const firstLine = text
    .split('\n')
    .map((line) => line.replace(/^[#>*\-\d.\s]+/, '').replace(/[`*_]/g, '').trim())
    .find((line) => line.length > 2);

  if (!firstLine) return 'Review Xyra AI study note';
  return firstLine.length > 96
    ? `${firstLine.slice(0, 93).trim()}...`
    : firstLine;
}

export function buildSmartFollowUps(aiText: string, mode: AiStudyMode): string[] {
  const lower = aiText.toLowerCase();
  if (mode === 'code' || lower.includes('```')) {
    return [
      'Analyze time & space complexity',
      'Show edge cases & dry run',
      'Convert this into exam-ready pseudocode',
    ];
  }
  if (mode === 'exam') {
    return [
      'Give 3 likely viva questions from this',
      'Summarize into 5 quick bullet points',
      'Compare with the closest related topic',
    ];
  }
  if (mode === 'bilingual') {
    return [
      'আরও সহজ একটি real-life উদাহরণ দাও',
      'এখান থেকে ৩টা শর্ট প্রশ্ন তৈরি করো',
      'English exam format-এ ২ মিনিটের summary দাও',
    ];
  }
  return [
    'Give me 3 practice quiz questions on this',
    'Summarize this for quick revision',
    'Explain with a concrete example',
  ];
}

export function groupAiThreadsByDate(
  threads: AiChatThread[],
  referenceNowMs = Date.now()
): GroupedAiThreads[] {
  const refDate = new Date(referenceNowMs);
  const startOfToday = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOf7Days = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const buckets: Record<AiThreadDateGroup, AiChatThread[]> = {
    Pinned: [],
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    Older: [],
  };

  const sorted = [...threads].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedEpoch - a.updatedEpoch;
  });

  for (const thread of sorted) {
    if (thread.pinned) {
      buckets.Pinned.push(thread);
      continue;
    }
    const ts = thread.updatedEpoch || 0;
    if (ts >= startOfToday) {
      buckets.Today.push(thread);
    } else if (ts >= startOfYesterday) {
      buckets.Yesterday.push(thread);
    } else if (ts >= startOf7Days) {
      buckets['Previous 7 Days'].push(thread);
    } else {
      buckets.Older.push(thread);
    }
  }

  const order: AiThreadDateGroup[] = [
    'Pinned',
    'Today',
    'Yesterday',
    'Previous 7 Days',
    'Older',
  ];

  return order
    .filter((group) => buckets[group].length > 0)
    .map((group) => ({ group, threads: buckets[group] }));
}

export function filterAiThreads(threads: AiChatThread[], rawQuery: string): AiChatThread[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return threads;
  return threads.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.lastMessagePreview.toLowerCase().includes(q) ||
      t.mode.toLowerCase().includes(q)
  );
}

function compactOlderTurnText(text: string, maxChars: number): string {
  const withoutBigCode = text.replace(/```[\s\S]*?```/g, '[code block omitted]');
  const normalized = withoutBigCode.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) return normalized;
  return `${normalized.slice(0, maxChars).trimEnd()}...`;
}

export function buildApiHistoryFromMessages(
  messages: AiChatMessage[],
  maxTurns = 8
): { role: 'user' | 'model'; parts: { text: string }[] }[] {
  const valid = messages
    .filter((m) => !m.isError && !m.isStreaming && m.text.trim().length > 0)
    .slice(-maxTurns);

  const recentThreshold = Math.max(0, valid.length - 4);
  return valid.map((m, idx) => {
    const isRecent = idx >= recentThreshold;
    const text = isRecent
      ? m.text.trim().replace(/\n{3,}/g, '\n\n').slice(0, 1600)
      : compactOlderTurnText(m.text, 320);
    return {
      role: m.sender === 'ai' ? 'model' : 'user',
      parts: [{ text }],
    };
  });
}
