/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface ClickBurst {
  id: number;
  x: number;
  y: number;
}

const INTERACTIVE_SELECTOR =
  'button, a, [role="button"], input[type="button"], input[type="submit"], summary, .clay-hover, label[for]';

/**
 * Global non-blocking click/tap animation layer.
 * Spawns an instant luminous Academic X shockwave ring & radial micro-sparks
 * at the exact tap/click coordinate so every single interaction feels crisp and tactile.
 */
export function GlobalClickFeedback() {
  const prefersReduced = useReducedMotion();
  const [bursts, setBursts] = useState<ClickBurst[]>([]);
  const nextIdRef = useRef(1);
  const lastSpawnTimeRef = useRef(0);

  useEffect(() => {
    if (prefersReduced) {
      setBursts([]);
      return;
    }

    const spawnAt = (x: number, y: number) => {
      const now = performance.now();
      if (now - lastSpawnTimeRef.current < 45) return;
      lastSpawnTimeRef.current = now;

      const id = nextIdRef.current++;
      setBursts((prev) => [...prev.slice(-4), { id, x, y }]);
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 480);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const interactive = target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (!interactive) return;
      if (
        (interactive as HTMLButtonElement).disabled ||
        interactive.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }

      spawnAt(e.clientX, e.clientY);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const active = document.activeElement as HTMLElement | null;
      if (!active) return;
      if (!active.matches(INTERACTIVE_SELECTOR)) return;
      if (
        (active as HTMLButtonElement).disabled ||
        active.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }
      const rect = active.getBoundingClientRect();
      if (!rect.width && !rect.height) return;
      spawnAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    };

    window.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: true });
    window.addEventListener('keydown', handleKeyDown, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [prefersReduced]);

  if (prefersReduced || bursts.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden"
    >
      {bursts.map((burst) => (
        <div
          key={burst.id}
          className="ax-click-burst"
          style={{ left: burst.x, top: burst.y }}
        >
          <span className="ax-click-burst-core" />
          <span className="ax-click-burst-ring" />
          <span className="ax-click-spark ax-click-spark-1" />
          <span className="ax-click-spark ax-click-spark-2" />
          <span className="ax-click-spark ax-click-spark-3" />
          <span className="ax-click-spark ax-click-spark-4" />
        </div>
      ))}
    </div>
  );
}
