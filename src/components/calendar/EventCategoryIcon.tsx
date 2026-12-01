/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GraduationCap,
  CalendarClock,
  Presentation,
  ClipboardList,
  Target,
} from 'lucide-react';
import type { CalendarEventType } from '../../types/calendar';

interface EventCategoryIconProps {
  type: CalendarEventType;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export function EventCategoryIcon({
  type,
  size = 18,
  className = '',
  strokeWidth = 2.1,
}: EventCategoryIconProps) {
  switch (type) {
    case 'class':
      return <GraduationCap size={size} className={className} strokeWidth={strokeWidth} />;
    case 'exam':
      return <CalendarClock size={size} className={className} strokeWidth={strokeWidth} />;
    case 'presentation':
      return <Presentation size={size} className={className} strokeWidth={strokeWidth} />;
    case 'assignment':
      return <ClipboardList size={size} className={className} strokeWidth={strokeWidth} />;
    case 'study':
    default:
      return <Target size={size} className={className} strokeWidth={strokeWidth} />;
  }
}
