import { useEffect, useState } from 'react';

export function AmbientBackdrop() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) return;

    let rafId = 0;
    const handleMove = (event: PointerEvent) => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const nx = (event.clientX / window.innerWidth - 0.5) * 2;
        const ny = (event.clientY / window.innerHeight - 0.5) * 2;
        setTilt({ x: nx, y: ny });
      });
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const textTransform = `rotateX(${16 - tilt.y * 6}deg) rotateY(${-11 + tilt.x * 9}deg) translate3d(${tilt.x * -18}px, ${tilt.y * -12}px, 0)`;
  const haloTransform = `rotateX(${16 - tilt.y * 5}deg) rotateY(${-11 + tilt.x * 7}deg) translate3d(${tilt.x * 16}px, ${tilt.y * 12}px, -120px) scale(1.06)`;

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden bg-[#04050a]"
      aria-hidden="true"
    >
      {/* Dual-tone neon obsidian lighting wells */}
      <div
        className="absolute -top-[18%] left-1/2 h-[720px] w-[1200px] -translate-x-1/2 rounded-full opacity-70 blur-[140px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(34, 211, 238, 0.24) 0%, rgba(56, 189, 248, 0.16) 34%, rgba(99, 102, 241, 0.12) 56%, rgba(4, 5, 10, 0) 76%)',
        }}
      />
      <div
        className="absolute bottom-[-18%] right-[-10%] h-[580px] w-[580px] rounded-full opacity-45 blur-[130px]"
        style={{
          background:
            'radial-gradient(circle at center, rgba(99, 102, 241, 0.28) 0%, rgba(14, 165, 233, 0.12) 42%, rgba(4, 5, 10, 0) 72%)',
        }}
      />
      <div
        className="absolute top-[34%] left-[-12%] h-[520px] w-[520px] rounded-full opacity-40 blur-[130px]"
        style={{
          background:
            'radial-gradient(circle at center, rgba(6, 182, 212, 0.26) 0%, rgba(15, 23, 42, 0) 72%)',
        }}
      />

      {/* Receding 3D neon perspective floor grid */}
      <div className="perspective-grid absolute inset-x-[-22%] top-[46%] h-[70vh] opacity-45" />

      {/* Huge blurred glowing 3D background text: ZUHAIB */}
      <div className="zuhaib-3d-stage absolute inset-0 flex items-center justify-center pb-[5vh]">
        <span
          className="zuhaib-3d-halo absolute text-[clamp(3.8rem,19.5vw,21.5rem)]"
          style={{ transform: haloTransform }}
        >
          ZUHAIB
        </span>
        <span
          className="zuhaib-3d-text relative text-[clamp(3.8rem,19.5vw,21.5rem)] transition-transform duration-300 ease-out"
          style={{ transform: textTransform }}
        >
          ZUHAIB
        </span>
      </div>

      {/* Subtle architectural vignette keeping glass foreground crisp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(4, 5, 10, 0.04) 0%, rgba(4, 5, 10, 0.50) 64%, rgba(4, 5, 10, 0.90) 100%)',
        }}
      />
    </div>
  );
}
