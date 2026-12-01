/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import QRCode from 'qrcode';
import { Copy, Edit2, GraduationCap, QrCode, RotateCw, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../types';
import { AnimatedCheckmark, AnimatedCounter, TapRippleButton, TiltCard } from './InteractivePrimitives';
import { showToast } from './Toast';

interface DigitalStudentIDProps {
  user: UserProfile;
  attendancePct: number;
  onEdit: () => void;
}

export function DigitalStudentID({ user, attendancePct, onEdit }: DigitalStudentIDProps) {
  const prefersReduced = useReducedMotion();
  const [isFlipped, setIsFlipped] = useState(false);
  const [copied, setCopied] = useState(false);

  const cgpaValue = user.cgpa && user.cgpa > 0 ? Number(user.cgpa) : 0;

  const qrPayload = useMemo(() => {
    return [
      'ACADEMICX-STUDENT-PASS',
      `ID:${user.studentId || 'N/A'}`,
      `NAME:${user.fullName}`,
      `BATCH:${user.batch || 'N/A'}`,
      `SEC:${user.section || 'N/A'}`,
      `SEM:${user.semester || 'N/A'}`,
    ].join('|');
  }, [user.studentId, user.fullName, user.batch, user.section, user.semester]);

  const qrMatrix = useMemo(() => {
    try {
      const qr = QRCode.create(qrPayload, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const cells: { x: number; y: number }[] = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (qr.modules.get(y, x)) {
            cells.push({ x, y });
          }
        }
      }
      return { size, cells };
    } catch {
      return { size: 0, cells: [] };
    }
  }, [qrPayload]);

  const handleCopyId = async () => {
    const idText = user.studentId || user.email || user.id;
    try {
      await navigator.clipboard.writeText(idText);
      setCopied(true);
      showToast('Student ID copied to clipboard!', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Unable to copy ID', 'error');
    }
  };

  const primaryRoleLabel =
    user.roles && user.roles.length > 0 ? user.roles.join(' · ') : 'Student';

  return (
    <div className="perspective-1200 w-full">
      <motion.div
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        transition={
          prefersReduced
            ? { duration: 0.1 }
            : { type: 'spring', stiffness: 180, damping: 22, mass: 0.9 }
        }
        className="relative w-full preserve-3d grid"
      >
        {/* FRONT FACE */}
        <div
          className={`col-start-1 row-start-1 backface-hidden ${
            isFlipped ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          <TiltCard maxTilt={4}>
            <div
              className="rounded-[24px] p-5 text-white relative overflow-hidden border border-white/15"
              style={{
                background:
                  'linear-gradient(135deg, #2B7BFF 0%, #1A5AE0 48%, #10328C 100%)',
                boxShadow:
                  '0 18px 36px -12px rgba(26, 100, 240, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.28)',
              }}
            >
              {/* Atmospheric Grain, Specular Sheen & Soft Ambient Light */}
              <div aria-hidden="true" className="ax-hero-grain" />
              <div aria-hidden="true" className="ax-hero-sheen" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-12 w-44 h-44 rounded-full bg-sky-300/20 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-10 -bottom-14 w-44 h-44 rounded-full bg-indigo-950/35 blur-2xl"
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 220 90"
                className="pointer-events-none absolute right-2 bottom-10 w-44 opacity-[0.09]"
                fill="none"
              >
                <path
                  d="M10 88V44L45 24L80 44V88M95 88V34L135 16L175 34V88M185 88V48H215V88"
                  stroke="white"
                  strokeWidth="3"
                />
                <path d="M25 88V58H65V88M112 88V50H158V88" stroke="white" strokeWidth="2" />
              </svg>

              <div className="relative z-10">
                {/* Top Header Strip */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-white/15 border border-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                      <GraduationCap size={17} strokeWidth={2.2} className="text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-extrabold text-white leading-tight tracking-tight truncate">
                        Academic X
                      </p>
                      <p className="text-[10.5px] font-medium text-blue-100/85 leading-tight truncate">
                        Digital Student ID
                      </p>
                    </div>
                  </div>

                  <TapRippleButton
                    type="button"
                    onClick={() => setIsFlipped(true)}
                    className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white backdrop-blur-md shrink-0 cursor-pointer"
                    aria-label="Flip to QR Digital ID"
                    title="Show QR Pass"
                  >
                    <QrCode size={18} />
                  </TapRippleButton>
                </div>

                {/* Horizontal Student Identity Block */}
                <div className="flex items-center gap-3.5">
                  <div className="relative shrink-0">
                    <div className="w-[74px] h-[74px] rounded-full p-[2.5px] bg-white/85 shadow-lg">
                      <img
                        src={user.avatarUrl || '/assets/images/profile.png'}
                        alt={user.fullName || 'Student'}
                        className="w-full h-full rounded-full object-cover bg-slate-900"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.onerror = null;
                          target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                            user.fullName || 'U'
                          )}&background=1A64F0&color=fff`;
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={onEdit}
                      className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-white text-[#1A64F0] flex items-center justify-center shadow-md active:scale-90 transition-transform border border-blue-100 cursor-pointer"
                      title="Edit Profile"
                      aria-label="Edit Profile"
                    >
                      <Edit2 size={11} strokeWidth={2.5} />
                    </button>
                  </div>

                  <div className="flex-1 min-w-0">
                    <h2 className="text-[17.5px] font-extrabold text-white tracking-tight leading-snug truncate">
                      {user.fullName}
                    </h2>
                    <p className="text-[11.5px] font-medium text-blue-100/95 leading-snug truncate mt-0.5">
                      Computer Science &amp; Engineering
                    </p>
                    <p className="text-[11px] font-medium text-blue-200/85 leading-snug truncate">
                      Varendra University
                    </p>
                    <span className="inline-flex items-center px-2.5 py-0.5 mt-2 rounded-full bg-white/18 border border-white/25 text-[9.5px] font-extrabold uppercase tracking-wider text-white">
                      {primaryRoleLabel}
                    </span>
                  </div>
                </div>

                {/* Bottom Academic Details Row */}
                <div className="mt-4 pt-3.5 border-t border-white/15 grid grid-cols-4 gap-2 text-center">
                  <div className="min-w-0 text-left">
                    <p className="text-[10px] font-medium text-blue-200/80 uppercase tracking-wider">ID</p>
                    <p className="text-[12.5px] font-extrabold font-mono tabular-nums text-white truncate mt-0.5">
                      {user.studentId || 'N/A'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-blue-200/80 uppercase tracking-wider">Batch</p>
                    <p className="text-[13px] font-extrabold font-mono tabular-nums text-white mt-0.5">
                      {user.batch || '—'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-blue-200/80 uppercase tracking-wider">Sem</p>
                    <p className="text-[13px] font-extrabold text-white mt-0.5">
                      {user.semester || '—'}
                    </p>
                  </div>
                  <div className="min-w-0 text-right">
                    <p className="text-[10px] font-medium text-blue-200/80 uppercase tracking-wider">Sec</p>
                    <p className="text-[13px] font-extrabold text-white mt-0.5">
                      {user.section || '—'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </TiltCard>
        </div>

        {/* BACK FACE (3D Flipped QR Pass) */}
        <div
          className={`col-start-1 row-start-1 backface-hidden rotate-y-180 ${
            isFlipped ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div
            className="rounded-[24px] p-5 text-white relative overflow-hidden h-full flex flex-col justify-between border border-white/15"
            style={{
              background:
                'linear-gradient(135deg, #246BFD 0%, #1549C8 55%, #0D2A78 100%)',
              boxShadow:
                '0 18px 36px -12px rgba(26, 100, 240, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.25)',
            }}
          >
            <div className="relative z-10 flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck size={16} className="text-emerald-300" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/95">
                  Digital Student Pass
                </span>
              </div>
              <TapRippleButton
                type="button"
                onClick={() => setIsFlipped(false)}
                className="h-8 px-3 rounded-xl bg-white/18 hover:bg-white/25 border border-white/20 text-[11px] font-bold flex items-center gap-1.5 text-white cursor-pointer"
                aria-label="Flip back to Student ID front"
              >
                <RotateCw size={12} />
                Front
              </TapRippleButton>
            </div>

            <div className="relative z-10 flex items-center gap-4 my-1.5">
              {/* Compact Crisp QR */}
              <div className="bg-white p-2 rounded-2xl shadow-lg ring-2 ring-white/25 shrink-0">
                {qrMatrix.size > 0 ? (
                  <svg
                    width={92}
                    height={92}
                    viewBox={`0 0 ${qrMatrix.size} ${qrMatrix.size}`}
                    shapeRendering="crispEdges"
                    aria-label="Student Verification QR Code"
                  >
                    <rect width={qrMatrix.size} height={qrMatrix.size} fill="#ffffff" />
                    {qrMatrix.cells.map((cell, i) => (
                      <rect key={i} x={cell.x} y={cell.y} width={1} height={1} fill="#0F172A" />
                    ))}
                  </svg>
                ) : (
                  <div className="w-[92px] h-[92px] flex items-center justify-center text-slate-900 text-[10px] font-bold">
                    No QR
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-white/15 backdrop-blur-md border border-white/15 p-2 rounded-xl text-center">
                    <p className="text-[9px] text-blue-100/80 font-bold uppercase tracking-wider">CGPA</p>
                    <p className="text-[14px] font-extrabold text-white mt-0.5 tabular-nums">
                      {cgpaValue > 0 ? <AnimatedCounter value={cgpaValue} decimals={2} /> : 'N/A'}
                    </p>
                  </div>
                  <div className="bg-white/15 backdrop-blur-md border border-white/15 p-2 rounded-xl text-center">
                    <p className="text-[9px] text-blue-100/80 font-bold uppercase tracking-wider">Attend</p>
                    <p className="text-[14px] font-extrabold text-emerald-200 mt-0.5 tabular-nums">
                      <AnimatedCounter value={attendancePct} suffix="%" />
                    </p>
                  </div>
                </div>

                <TapRippleButton
                  type="button"
                  onClick={handleCopyId}
                  className="w-full py-2 rounded-xl bg-white/18 hover:bg-white/25 border border-white/20 text-[11px] font-bold flex items-center justify-center gap-1.5 text-white cursor-pointer"
                >
                  {copied ? (
                    <AnimatedCheckmark size={14} className="text-emerald-300" />
                  ) : (
                    <Copy size={13} />
                  )}
                  <span className="truncate">{copied ? 'ID Copied' : `Copy ${user.studentId || 'ID'}`}</span>
                </TapRippleButton>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
