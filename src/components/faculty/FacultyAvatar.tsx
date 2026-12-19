/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { getFacultyInitials } from '../../services/facultyService';
import { isValidSafeExternalUrl } from '../../utils/academicUtils';

interface FacultyAvatarProps {
  name: string;
  photoUrl?: string;
  hasRealPhoto?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'surface' | 'brand';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<FacultyAvatarProps['size']>, string> = {
  sm: 'w-10 h-10 rounded-[13px] text-[12px]',
  md: 'w-12 h-12 rounded-[15px] text-[14px]',
  lg: 'w-16 h-16 rounded-[18px] text-[18px]',
  xl: 'w-20 h-20 rounded-[22px] text-[22px]',
};

export function FacultyAvatar({
  name,
  photoUrl,
  hasRealPhoto = false,
  size = 'md',
  variant = 'surface',
  className = '',
}: FacultyAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const cleanUrl = (photoUrl || '').trim();
  const canShowImage =
    hasRealPhoto &&
    cleanUrl.length > 0 &&
    !cleanUrl.includes('placehold.') &&
    isValidSafeExternalUrl(cleanUrl) &&
    !imgFailed;

  const initials = getFacultyInitials(name);
  const sizeClass = SIZE_CLASSES[size];

  const fallbackClass =
    variant === 'brand'
      ? 'bg-white/18 border border-white/30 text-white'
      : 'bg-[#EBF3FF] dark:bg-[#192B52] border border-[#CFE0FF] dark:border-[#243E73] text-[#1A64F0] dark:text-[#60A5FA]';

  if (canShowImage) {
    return (
      <div
        className={`${sizeClass} overflow-hidden shrink-0 ${
          variant === 'brand'
            ? 'ring-2 ring-white/40 bg-white/10'
            : 'ring-1 ring-[#DCE8FA] dark:ring-[#243E73] bg-[#F5F8FF] dark:bg-[#111B33]'
        } ${className}`}
      >
        <img
          src={cleanUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClass} ${fallbackClass} font-extrabold tracking-tight flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {initials}
    </div>
  );
}
