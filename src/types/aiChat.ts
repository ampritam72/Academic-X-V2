/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AiStudyMode } from '../services/geminiService';

export type { AiStudyMode };

export interface AiStudyModeMeta {
  id: AiStudyMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const AI_STUDY_MODES: AiStudyModeMeta[] = [
  {
    id: 'general',
    label: 'General Study',
    shortLabel: 'General',
    description: 'Clear structured explanations & academic notes',
  },
  {
    id: 'exam',
    label: 'Exam Prep',
    shortLabel: 'Exam',
    description: 'Definitions, formulas, comparison tables & viva tips',
  },
  {
    id: 'code',
    label: 'Code Helper',
    shortLabel: 'Code',
    description: 'Clean code, complexity analysis & bug fixes',
  },
  {
    id: 'bilingual',
    label: 'Bangla + English',
    shortLabel: 'Bn+En',
    description: 'Explain concepts in Bangla with English key terms',
  },
];

export type AiAttachmentType = '' | 'image' | 'pdf' | 'video';

export interface AiChatMessage {
  id: string;
  threadId: string;
  sender: 'user' | 'ai';
  text: string;
  mode: AiStudyMode;
  attachmentName?: string;
  attachmentType?: AiAttachmentType;
  imageUrl?: string;
  followUps?: string[];
  createdEpoch: number;
  isStreaming?: boolean;
  isError?: boolean;
  aborted?: boolean;
}

export interface AiChatThread {
  id: string;
  userId: string;
  title: string;
  mode: AiStudyMode;
  pinned: boolean;
  lastMessagePreview: string;
  messageCount: number;
  updatedEpoch: number;
}

export type AiThreadDateGroup =
  | 'Pinned'
  | 'Today'
  | 'Yesterday'
  | 'Previous 7 Days'
  | 'Older';

export interface GroupedAiThreads {
  group: AiThreadDateGroup;
  threads: AiChatThread[];
}

export interface AiModalLaunchAction {
  mode?: 'chat' | 'voice' | 'photo';
  initialPrompt?: string;
  studyMode?: AiStudyMode;
}
