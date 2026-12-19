/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

interface DefaultAvatarProps {
  className?: string;
}

/**
 * Clean first-login demo student avatar icon used whenever a user has not uploaded a custom photo yet.
 */
export function DefaultAvatar({ className = 'w-full h-full' }: DefaultAvatarProps) {
  return (
    <div
      className={`${className} bg-gradient-to-br from-[#DBEAFE] via-[#EBF3FF] to-[#BFDBFE] dark:from-[#162952] dark:via-[#1E3A78] dark:to-[#102044] flex items-center justify-center`}
      aria-label="Default student avatar"
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className="w-[74%] h-[74%]"
        aria-hidden="true"
      >
        {/* Soft Graduation Cap Hint */}
        <path
          d="M32 10L50 18L32 26L14 18L32 10Z"
          fill="#1A64F0"
        />
        <path
          d="M46 20V28"
          stroke="#1D4ED8"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="46" cy="29.5" r="2" fill="#22D3EE" />
        {/* Head */}
        <circle cx="32" cy="30" r="10.5" fill="#1A64F0" />
        <circle cx="32" cy="29.2" r="8.2" fill="#3B82F6" opacity="0.55" />
        {/* Shoulders */}
        <path
          d="M14 55C14 45.6112 22.0589 40 32 40C41.9411 40 50 45.6112 50 55V57H14V55Z"
          fill="#1A64F0"
        />
        <path
          d="M27 40.5L32 47L37 40.5"
          stroke="#E0F2FE"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
