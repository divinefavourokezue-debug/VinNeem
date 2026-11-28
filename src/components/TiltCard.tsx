import React, { useRef, useState } from 'react';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  maxTilt?: number; // Maximum tilt angle in degrees (default: 12)
  glareOpacity?: number; // Opacity of the liquid glass sheen (default: 0.35)
}

export const TiltCard: React.FC<TiltCardProps> = ({
  children,
  className = '',
  style,
  maxTilt = 10,
  glareOpacity = 0.35,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const percentX = (x - centerX) / centerX;
    const percentY = (y - centerY) / centerY;

    const tiltX = -percentY * maxTilt;
    const tiltY = percentX * maxTilt;

    setTilt({ x: tiltX, y: tiltY });
    setGlare({
      x: (x / rect.width) * 100,
      y: (y / rect.height) * 100,
      opacity: glareOpacity,
    });
  };

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setTilt({ x: 0, y: 0 });
    setGlare((prev) => ({ ...prev, opacity: 0 }));
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        transformStyle: 'preserve-3d',
        transform: isHovered
          ? `perspective(1000px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale3d(1.025, 1.025, 1.025)`
          : 'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
        transition: isHovered
          ? 'transform 0.08s cubic-bezier(0.16, 1, 0.3, 1)'
          : 'transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
        ...style,
      }}
      className={`relative will-change-transform ${className}`}
    >
      {/* Liquid Glass Sheen Overlay */}
      <div
        style={{
          background: `radial-gradient(circle 260px at ${glare.x}% ${glare.y}%, rgba(255, 255, 255, 0.45) 0%, rgba(52, 211, 153, 0.25) 30%, transparent 70%)`,
          opacity: glare.opacity,
          transition: 'opacity 0.25s ease-out',
        }}
        className="absolute inset-0 z-20 pointer-events-none rounded-3xl mix-blend-overlay"
      />

      {/* Subtle Holographic Glass Border Edge Light */}
      <div
        style={{
          opacity: isHovered ? 1 : 0,
          transition: 'opacity 0.3s ease-out',
        }}
        className="absolute -inset-[1px] rounded-3xl bg-gradient-to-tr from-emerald-500/40 via-emerald-300/30 to-amber-300/30 pointer-events-none z-10"
      />

      {/* Card Content with 3D Depth Elevation */}
      <div style={{ transform: 'translateZ(18px)' }} className="relative z-10 h-full flex flex-col justify-between">
        {children}
      </div>
    </div>
  );
};
