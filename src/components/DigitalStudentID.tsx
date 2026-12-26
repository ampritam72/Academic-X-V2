/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import QRCode from 'qrcode';
import { Download, Edit2, QrCode, RotateCw, Share2, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../types';
import { TapRippleButton, TiltCard } from './InteractivePrimitives';
import { showToast } from './Toast';
import { DefaultAvatar } from './DefaultAvatar';
import { ImagePreviewModal } from './ImagePreviewModal';

interface DigitalStudentIDProps {
  user: UserProfile;
  attendancePct?: number;
  onEdit: () => void;
}

export function DigitalStudentID({ user, onEdit }: DigitalStudentIDProps) {
  const prefersReduced = useReducedMotion();
  const [isFlipped, setIsFlipped] = useState(false);
  const [showPhotoPreview, setShowPhotoPreview] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'share' | null>(null);

  const qrPayload = useMemo(() => {
    const parts = [
      'ACADEMICX-CONTACT',
      `NAME:${user.fullName}`,
      `ID:${user.studentId || 'N/A'}`,
      `PHONE:${user.phone || 'N/A'}`,
      `SEC:${user.section || 'N/A'}`,
      `SEM:${user.semester || 'N/A'}`,
      `BATCH:${user.batch || 'N/A'}`,
    ];
    return parts.join('|');
  }, [user.fullName, user.studentId, user.phone, user.section, user.semester, user.batch]);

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

  const renderQrCardBlob = async (): Promise<Blob | null> => {
    try {
      const width = 720;
      const height = 900;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // Brand header backdrop
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#0B2264');
      grad.addColorStop(0.55, '#1A64F0');
      grad.addColorStop(1, '#2563EB');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // White inner card
      ctx.fillStyle = '#FFFFFF';
      const pad = 52;
      const r = 36;
      ctx.beginPath();
      ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, r);
      ctx.fill();

      // Title
      ctx.fillStyle = '#0B2264';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Academic X Student Pass', width / 2, 130);

      // Draw crisp QR canvas
      const qrSize = 440;
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, qrPayload, {
        width: qrSize,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0B1228', light: '#FFFFFF' },
      });
      ctx.drawImage(qrCanvas, (width - qrSize) / 2, 170);

      // Student info below QR (No CGPA, No Attendance)
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 32px system-ui, -apple-system, sans-serif';
      ctx.fillText(user.fullName || 'Student', width / 2, 668);

      ctx.fillStyle = '#1A64F0';
      ctx.font = 'bold 26px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`ID: ${user.studentId || 'N/A'}`, width / 2, 714);

      ctx.fillStyle = '#475569';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      const meta = `Batch ${user.batch || '—'} · Sem ${user.semester || '—'} · Sec ${user.section || '—'}`;
      ctx.fillText(meta, width / 2, 756);

      if (user.phone) {
        ctx.fillStyle = '#334155';
        ctx.font = '600 22px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(user.phone, width / 2, 796);
      }

      return await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((blob) => resolve(blob), 'image/png', 1)
      );
    } catch {
      return null;
    }
  };

  const handleSaveQr = async () => {
    setBusyAction('save');
    try {
      const blob = await renderQrCardBlob();
      if (!blob) {
        showToast('Could not generate QR image', 'error');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AcademicX-QR-${user.studentId || 'student'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('QR pass saved to your device!', 'success');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareQr = async () => {
    setBusyAction('share');
    try {
      const blob = await renderQrCardBlob();
      if (!blob) {
        showToast('Could not generate QR image', 'error');
        return;
      }
      const fileName = `AcademicX-QR-${user.studentId || 'student'}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          title: `${user.fullName} — Academic X QR`,
          text: `Connect with ${user.fullName} (${user.studentId || 'Student'}) on Academic X`,
          files: [file],
        });
        return;
      }
      // Graceful fallback if device does not support file sharing
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('QR downloaded — ready to share from Gallery', 'info');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        showToast('Sharing cancelled or unavailable', 'info');
      }
    } finally {
      setBusyAction(null);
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
            <div className="rounded-[22px] p-5 ax-hero-blue text-white relative overflow-hidden">
              <svg
                aria-hidden="true"
                viewBox="0 0 260 140"
                fill="none"
                className="pointer-events-none select-none absolute right-0 bottom-0 w-56 h-32 opacity-[0.14] text-white"
              >
                <rect x="28" y="48" width="46" height="92" fill="currentColor" />
                <rect x="82" y="24" width="64" height="116" fill="currentColor" />
                <rect x="154" y="42" width="52" height="98" fill="currentColor" />
                <rect x="214" y="64" width="38" height="76" fill="currentColor" />
                <rect x="74" y="18" width="80" height="6" fill="currentColor" />
              </svg>

              <div className="relative z-10">
                {/* Top Header Strip */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl overflow-hidden border border-white/25 shadow-sm shrink-0">
                      <img
                        src="/assets/images/logo.png"
                        alt="Academic X"
                        className="w-full h-full object-cover"
                      />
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
                    <button
                      type="button"
                      onClick={() => {
                        if (user.avatarUrl) setShowPhotoPreview(true);
                      }}
                      aria-label="Preview profile photo"
                      className={`w-[78px] h-[78px] rounded-[18px] p-[2.5px] bg-white/85 shadow-lg overflow-hidden block ${
                        user.avatarUrl ? 'cursor-zoom-in' : 'cursor-default'
                      }`}
                    >
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.fullName || 'Student'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full rounded-[15px] object-cover object-top bg-slate-900"
                        />
                      ) : (
                        <DefaultAvatar className="w-full h-full rounded-[15px]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onEdit}
                      className="absolute -bottom-1 -right-1 w-6 h-6 rounded-[8px] bg-white text-[#1A64F0] flex items-center justify-center shadow-md active:scale-90 transition-transform border border-blue-100 cursor-pointer"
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

        {/* BACK FACE (Contact-Only QR Pass — Save & Share) */}
        <div
          className={`col-start-1 row-start-1 backface-hidden rotate-y-180 ${
            isFlipped ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div
            className="rounded-[24px] p-4 text-white relative overflow-hidden h-full flex flex-col justify-between border border-white/18"
            style={{
              background:
                'linear-gradient(135deg, #0D2266 0%, #1956EB 52%, #3D38D0 100%)',
            }}
          >
            <div className="relative z-10 flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck size={15} className="text-emerald-300" />
                <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-white/95">
                  Connect QR Pass
                </span>
              </div>
              <TapRippleButton
                type="button"
                onClick={() => setIsFlipped(false)}
                className="h-7 px-2.5 rounded-xl bg-white/18 hover:bg-white/25 border border-white/20 text-[10.5px] font-bold flex items-center gap-1 text-white cursor-pointer"
                aria-label="Flip back to Student ID front"
              >
                <RotateCw size={11} />
                Front
              </TapRippleButton>
            </div>

            {/* QR Raised Up + Compact Info */}
            <div className="relative z-10 flex items-center gap-3.5 my-1">
              <div className="bg-white p-2 rounded-[16px] ring-2 ring-white/30 shrink-0">
                {qrMatrix.size > 0 ? (
                  <svg
                    width={96}
                    height={96}
                    viewBox={`0 0 ${qrMatrix.size} ${qrMatrix.size}`}
                    shapeRendering="crispEdges"
                    aria-label="Student Contact QR Code"
                  >
                    <rect width={qrMatrix.size} height={qrMatrix.size} fill="#ffffff" />
                    {qrMatrix.cells.map((cell, i) => (
                      <rect key={i} x={cell.x} y={cell.y} width={1} height={1} fill="#0F172A" />
                    ))}
                  </svg>
                ) : (
                  <div className="w-[96px] h-[96px] flex items-center justify-center text-slate-900 text-[10px] font-bold">
                    No QR
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-[13.5px] font-extrabold text-white truncate leading-tight">
                  {user.fullName}
                </p>
                <p className="text-[11.5px] font-mono font-bold text-[#BAE6FD] truncate">
                  ID: {user.studentId || 'N/A'}
                </p>
                <p className="text-[10.5px] font-semibold text-white/85 truncate">
                  Batch {user.batch || '—'} · Sem {user.semester || '—'} · Sec {user.section || '—'}
                </p>
                {user.phone && (
                  <p className="text-[10.5px] font-mono font-semibold text-emerald-200 truncate">
                    {user.phone}
                  </p>
                )}
              </div>
            </div>

            {/* 2 Action Buttons Below QR: Save QR & Share QR */}
            <div className="relative z-10 grid grid-cols-2 gap-2.5 mt-2.5">
              <TapRippleButton
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSaveQr()}
                className="py-2 rounded-xl bg-white text-[#1A64F0] hover:bg-blue-50 text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Download size={13} />
                {busyAction === 'save' ? 'Saving...' : 'Save QR'}
              </TapRippleButton>
              <TapRippleButton
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleShareQr()}
                className="py-2 rounded-xl bg-white/18 hover:bg-white/25 border border-white/25 text-white text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Share2 size={13} />
                {busyAction === 'share' ? 'Opening...' : 'Share QR'}
              </TapRippleButton>
            </div>
          </div>
        </div>
      </motion.div>

      {showPhotoPreview && user.avatarUrl && (
        <ImagePreviewModal
          item={{
            url: user.avatarUrl,
            title: user.fullName || 'Profile Photo',
            type: 'image',
            fileName: `${user.studentId || 'profile'}.png`,
          }}
          onClose={() => setShowPhotoPreview(false)}
        />
      )}
    </div>
  );
}
