import React, { useEffect, useRef } from 'react';

interface LiveBackgroundProps {
  scrollY?: number;
  wallpaperOpacity?: number;
  wallpaperSrc?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  baseAlpha: number;
  alpha: number;
  pulseSpeed: number;
  pulseOffset: number;
  hue: string; // 'emerald' | 'mint' | 'gold' | 'white'
}

export const LiveBackground: React.FC<LiveBackgroundProps> = ({
  scrollY = 0,
  wallpaperOpacity = 0.62,
  wallpaperSrc = '/assets/aistudio/image_2aacb055.png',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef<{ x: number; y: number; targetX: number; targetY: number; active: boolean }>({
    x: -1000,
    y: -1000,
    targetX: -1000,
    targetY: -1000,
    active: false,
  });

  // Interactive mouse tracking
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current.targetX = e.clientX;
      mouseRef.current.targetY = e.clientY;
      mouseRef.current.active = true;
    };

    const handleMouseLeave = () => {
      mouseRef.current.active = false;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  // Canvas Particle & Live Radiant Mesh Animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.scale(dpr, dpr);
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    // Check reduced motion preference
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Generate balanced luxury starlight & crystalline emerald particles
    const particleCount = Math.min(Math.floor((width * height) / 45000), 28);
    const hues = [
      'rgba(52, 211, 153, ',  // Emerald 400
      'rgba(110, 231, 183, ', // Mint 300
      'rgba(16, 185, 129, ',  // Emerald 500
      'rgba(245, 230, 180, ', // Gold
      'rgba(255, 255, 255, ', // White
    ];

    const particles: Particle[] = Array.from({ length: particleCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: -0.15 - Math.random() * 0.25,
      size: 1.2 + Math.random() * 2.0,
      baseAlpha: 0.15 + Math.random() * 0.35,
      alpha: 0.2,
      pulseSpeed: 0.01 + Math.random() * 0.02,
      pulseOffset: Math.random() * Math.PI * 2,
      hue: hues[Math.floor(Math.random() * hues.length)],
    }));

    let time = 0;

    const render = () => {
      time += 0.015;

      const mouse = mouseRef.current;
      if (mouse.active) {
        mouse.x += (mouse.targetX - mouse.x) * 0.1;
        mouse.y += (mouse.targetY - mouse.y) * 0.1;
      }

      ctx.clearRect(0, 0, width, height);

      // Connect neighboring particles with subtle threads
      const maxDistance = 85;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < maxDistance) {
            const lineAlpha = (1 - dist / maxDistance) * 0.12;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(52, 211, 153, ${lineAlpha})`;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }

      // Render particles fast without shadowBlur overhead
      for (const p of particles) {
        if (!prefersReducedMotion) {
          p.x += p.vx + Math.sin(time + p.pulseOffset) * 0.15;
          p.y += p.vy;

          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
          if (p.y < -10) p.y = height + 10;
          if (p.y > height + 10) p.y = -10;
        }

        const pulse = Math.sin(time * p.pulseSpeed * 60 + p.pulseOffset);
        p.alpha = Math.max(0.08, p.baseAlpha + pulse * 0.18);

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `${p.hue}${Math.min(p.alpha, 0.85)})`;
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none bg-[#03140e]"
    >
      {/* 1. Underlying Faceted Geometric Wallpaper with scale-zoom and refined fading */}
      <div
        className="absolute -inset-10 bg-cover bg-center bg-no-repeat will-change-transform"
        style={{
          backgroundImage: `url(${wallpaperSrc})`,
          transform: `scale(${1 + Math.min(scrollY * 0.0035, 1.35)})`,
          transition: 'transform 0.14s cubic-bezier(0.16, 1, 0.3, 1)',
          opacity: wallpaperOpacity,
          filter: 'contrast(1.05) saturate(1.1) brightness(0.96)',
        }}
      />

      {/* 2. Measured Fading Overlay (velvety deep-emerald dark scrim ensuring supreme contrast) */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#02140d]/55 via-[#01110a]/35 to-[#02140d]/70" />

      {/* 3. Live Animated Aurora Glow Orbs */}
      <div
        className="absolute top-1/6 right-[-8%] w-[38rem] h-[38rem] rounded-full blur-[110px] pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(52, 211, 153, 0.22) 0%, rgba(16, 185, 129, 0.08) 50%, transparent 75%)',
          animation: 'floatSlow 14s ease-in-out infinite',
        }}
      />
      <div
        className="absolute bottom-1/4 left-[-10%] w-[42rem] h-[42rem] rounded-full blur-[130px] pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(16, 185, 129, 0.18) 0%, rgba(4, 120, 87, 0.08) 55%, transparent 80%)',
          animation: 'floatSlow 18s ease-in-out infinite reverse',
        }}
      />
      <div
        className="absolute top-2/3 right-1/4 w-[28rem] h-[28rem] rounded-full blur-[90px] pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(110, 231, 183, 0.12) 0%, rgba(5, 150, 105, 0.04) 60%, transparent 80%)',
          animation: 'pulseGlow 8s ease-in-out infinite',
        }}
      />

      {/* 4. Live Ambient Diagonal Light Sweep (subtle breathing crystalline light ray) */}
      <div
        className="absolute -inset-[50%] pointer-events-none opacity-20"
        style={{
          background: 'linear-gradient(115deg, transparent 40%, rgba(52, 211, 153, 0.15) 50%, rgba(255, 255, 255, 0.12) 53%, transparent 60%)',
          animation: 'shimmer 15s ease-in-out infinite',
          backgroundSize: '250% 250%',
        }}
      />

      {/* 5. Canvas Layer for Live Interactive Particle Swarm & Starlight Constellation */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* 6. Soft Perimeter Vignette for framing */}
      <div className="absolute inset-0 bg-radial-[circle_at_center,transparent_40%,rgba(1,15,10,0.65)_100%] pointer-events-none" />
    </div>
  );
};
