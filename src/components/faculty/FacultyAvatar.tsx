/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { getFacultyInitials } from '../../services/facultyService';
import { isValidSafeExternalUrl } from '../../utils/academicUtils';
import { ImagePreviewModal } from '../ImagePreviewModal';

interface FacultyAvatarProps {
  name: string;
  photoUrl?: string;
  hasRealPhoto?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'surface' | 'brand';
  className?: string;
  previewable?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<FacultyAvatarProps['size']>, string> = {
  sm: 'w-10 h-10 rounded-[12px] text-[12px]',
  md: 'w-12 h-12 rounded-[14px] text-[14px]',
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
  previewable = true,
}: FacultyAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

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
      <>
        <div
          role={previewable ? 'button' : undefined}
          tabIndex={previewable ? 0 : undefined}
          aria-label={previewable ? `Preview photo of ${name}` : undefined}
          onClick={
            previewable
              ? (e) => {
                  e.stopPropagation();
                  setShowPreview(true);
                }
              : undefined
          }
          onKeyDown={
            previewable
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowPreview(true);
                  }
                }
              : undefined
          }
          className={`${sizeClass} overflow-hidden shrink-0 ${previewable ? 'cursor-zoom-in' : ''} ${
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
        {previewable && showPreview && (
          <ImagePreviewModal
            item={{ url: cleanUrl, title: name, type: 'image', fileName: `${name}.jpg` }}
            onClose={() => setShowPreview(false)}
          />
        )}
      </>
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
