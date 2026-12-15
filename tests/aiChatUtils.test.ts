/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  buildApiHistoryFromMessages,
  buildSmartFollowUps,
  derivePreviewText,
  deriveThreadTitle,
  filterAiThreads,
  formatChatMessageNoteTitle,
  formatChatMessageTaskTitle,
  generateAiId,
  groupAiThreadsByDate,
  sanitizeThreadTitle,
} from '../src/utils/aiChatUtils';
import type { AiChatMessage, AiChatThread } from '../src/types/aiChat';

describe('Xyra AI Chat Utilities', () => {
  it('sanitizes and derives clean thread titles from prompts or attachments', () => {
    expect(sanitizeThreadTitle('### **Binary Search Tree** explanation')).toBe(
      'Binary Search Tree explanation'
    );
    expect(
      sanitizeThreadTitle('[Attached Document: "notes.pdf" (4 pages)] Summarize key formulas')
    ).toBe('Summarize key formulas');
    expect(deriveThreadTitle('', 'Lecture_05_OS.pdf')).toBe('Analyze Lecture_05_OS.pdf');
    expect(deriveThreadTitle('')).toBe('New Study Chat');
  });

  it('derives compact markdown-stripped previews and note/task titles', () => {
    expect(derivePreviewText('## Deadlock Prevention\n```cpp\nint x = 0;\n```\nKey steps')).toBe(
      'Deadlock Prevention [code] Key steps'
    );
    expect(formatChatMessageNoteTitle('# TCP vs UDP\nTCP is connection-oriented.')).toBe(
      'TCP vs UDP'
    );
    expect(formatChatMessageTaskTitle('1. Revise **Dijkstra algorithm** before CT')).toBe(
      'Revise Dijkstra algorithm before CT'
    );
  });

  it('generates safe Firestore-compatible IDs', () => {
    const id = generateAiId('thr');
    expect(id).toMatch(/^thr_[a-z0-9_]+$/);
    expect(id.length).toBeGreaterThanOrEqual(8);
  });

  it('groups threads accurately into Pinned, Today, Yesterday, Previous 7 Days, and Older', () => {
    const ref = new Date(2026, 6, 15, 14, 0, 0).getTime(); // July 15, 2026 14:00
    const threads: AiChatThread[] = [
      {
        id: 't1',
        userId: 'u1',
        title: 'Older chat',
        mode: 'general',
        pinned: false,
        lastMessagePreview: 'old',
        messageCount: 2,
        updatedEpoch: ref - 15 * 24 * 60 * 60 * 1000,
      },
      {
        id: 't2',
        userId: 'u1',
        title: 'Pinned exam prep',
        mode: 'exam',
        pinned: true,
        lastMessagePreview: 'pinned',
        messageCount: 4,
        updatedEpoch: ref - 20 * 24 * 60 * 60 * 1000,
      },
      {
        id: 't3',
        userId: 'u1',
        title: 'Today chat',
        mode: 'code',
        pinned: false,
        lastMessagePreview: 'today',
        messageCount: 6,
        updatedEpoch: ref - 60 * 60 * 1000,
      },
      {
        id: 't4',
        userId: 'u1',
        title: 'Yesterday chat',
        mode: 'bilingual',
        pinned: false,
        lastMessagePreview: 'yesterday',
        messageCount: 2,
        updatedEpoch: ref - 24 * 60 * 60 * 1000,
      },
      {
        id: 't5',
        userId: 'u1',
        title: 'Recent week chat',
        mode: 'general',
        pinned: false,
        lastMessagePreview: 'week',
        messageCount: 2,
        updatedEpoch: ref - 4 * 24 * 60 * 60 * 1000,
      },
    ];

    const grouped = groupAiThreadsByDate(threads, ref);
    expect(grouped.map((g) => g.group)).toEqual([
      'Pinned',
      'Today',
      'Yesterday',
      'Previous 7 Days',
      'Older',
    ]);
    expect(grouped[0].threads[0].id).toBe('t2');
    expect(grouped[1].threads[0].id).toBe('t3');
    expect(grouped[2].threads[0].id).toBe('t4');
    expect(grouped[3].threads[0].id).toBe('t5');
    expect(grouped[4].threads[0].id).toBe('t1');
  });

  it('filters threads by title, preview, or mode and builds mode-aware follow-ups', () => {
    const threads: AiChatThread[] = [
      {
        id: 't1',
        userId: 'u1',
        title: 'Operating Systems Deadlock',
        mode: 'exam',
        pinned: false,
        lastMessagePreview: 'Coffman conditions',
        messageCount: 2,
        updatedEpoch: 1000,
      },
      {
        id: 't2',
        userId: 'u1',
        title: 'QuickSort Debug',
        mode: 'code',
        pinned: false,
        lastMessagePreview: 'Partition pivot fix',
        messageCount: 2,
        updatedEpoch: 2000,
      },
    ];

    expect(filterAiThreads(threads, 'coffman').map((t) => t.id)).toEqual(['t1']);
    expect(filterAiThreads(threads, 'code').map((t) => t.id)).toEqual(['t2']);
    expect(buildSmartFollowUps('```ts\nconst x = 1;\n```', 'general')).toContain(
      'Analyze time & space complexity'
    );
    expect(buildSmartFollowUps('Summary', 'bilingual')).toHaveLength(3);
  });

  it('builds sanitized API history omitting error/streaming messages', () => {
    const msgs: AiChatMessage[] = [
      {
        id: 'm1',
        threadId: 't1',
        sender: 'user',
        text: 'What is normalization?',
        mode: 'general',
        createdEpoch: 1,
      },
      {
        id: 'm2',
        threadId: 't1',
        sender: 'ai',
        text: 'Failed request',
        mode: 'general',
        createdEpoch: 2,
        isError: true,
      },
      {
        id: 'm3',
        threadId: 't1',
        sender: 'ai',
        text: 'Normalization reduces redundancy.',
        mode: 'general',
        createdEpoch: 3,
      },
    ];

    expect(buildApiHistoryFromMessages(msgs)).toEqual([
      { role: 'user', parts: [{ text: 'What is normalization?' }] },
      { role: 'model', parts: [{ text: 'Normalization reduces redundancy.' }] },
    ]);
  });
});
