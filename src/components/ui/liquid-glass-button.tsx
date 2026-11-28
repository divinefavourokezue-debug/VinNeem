import React, { useState, useRef } from 'react';

export interface LiquidButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  className?: string;
  variant?: 'glass' | 'emerald' | 'gold';
  size?: 'sm' | 'md' | 'lg';
}

export const LiquidButton: React.FC<LiquidButtonProps> = ({
  children,
  className = '',
  variant = 'glass',
  size = 'md',
  onClick,
  ...props
}) => {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [coords, setCoords] = useState({ x: 50, y: 50 });
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setCoords({ x, y });
  };

  // Variant themes
  const variantStyles = {
    glass: {
      bg: 'bg-white/10 hover:bg-white/15 active:bg-white/20',
      border: 'border-white/30 hover:border-white/50',
      text: 'text-white',
      shadow: 'shadow-[0_8px_32px_0_rgba(0,0,0,0.37),inset_0_1px_1px_0_rgba(255,255,255,0.8),inset_0_-1px_2px_0_rgba(0,0,0,0.4)]',
      glow: 'rgba(255, 255, 255, 0.45)',
      rim: 'from-white/40 via-white/10 to-transparent',
    },
    emerald: {
      bg: 'bg-emerald-500/25 hover:bg-emerald-500/35 active:bg-emerald-500/45',
      border: 'border-emerald-500/50 hover:border-emerald-600/70',
      text: 'text-emerald-950 font-black',
      shadow: 'shadow-[0_8px_32px_0_rgba(4,120,87,0.25),inset_0_1px_2px_0_rgba(255,255,255,0.9),inset_0_-1px_2px_0_rgba(6,78,59,0.3)]',
      glow: 'rgba(5, 150, 105, 0.45)',
      rim: 'from-emerald-300/50 via-emerald-400/20 to-transparent',
    },
    gold: {
      bg: 'bg-amber-500/20 hover:bg-amber-500/30 active:bg-amber-500/40',
      border: 'border-amber-400/50 hover:border-amber-300/70',
      text: 'text-amber-100 font-bold',
      shadow: 'shadow-[0_8px_32px_0_rgba(217,119,6,0.35),inset_0_1px_2px_0_rgba(253,230,138,0.8),inset_0_-1px_2px_0_rgba(146,64,14,0.6)]',
      glow: 'rgba(251, 191, 36, 0.55)',
      rim: 'from-amber-300/60 via-amber-400/20 to-transparent',
    },
  }[variant];

  // Size presets
  const sizeStyles = {
    sm: 'px-4 py-2 text-xs rounded-xl',
    md: 'px-6 py-3 text-sm rounded-2xl',
    lg: 'px-8 py-4 text-base rounded-3xl',
  }[size];

  return (
    <button
      ref={buttonRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onMouseDown={() => setIsPressed(true)}
      onMouseUp={() => setIsPressed(false)}
      onClick={onClick}
      style={{
        transform: isPressed ? 'scale(0.96)' : isHovered ? 'scale(1.03)' : 'scale(1)',
        transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s ease',
      }}
      className={`relative inline-flex items-center justify-center font-semibold select-none overflow-hidden backdrop-blur-xl border ${variantStyles.border} ${variantStyles.bg} ${variantStyles.text} ${variantStyles.shadow} ${sizeStyles} transition-all duration-300 cursor-pointer ${className}`}
      {...props}
    >
      {/* Liquid Refraction Droplet Following Pointer */}
      <div
        style={{
          background: `radial-gradient(circle 90px at ${coords.x}% ${coords.y}%, ${variantStyles.glow} 0%, transparent 80%)`,
          opacity: isHovered ? 1 : 0,
          transition: 'opacity 0.25s ease-out',
        }}
        className="absolute inset-0 pointer-events-none rounded-[inherit] mix-blend-screen"
      />

      {/* Optical Curved Lens Rim Highlight (Simulates thick curved liquid crystal) */}
      <div
        className={`absolute inset-0 pointer-events-none rounded-[inherit] bg-gradient-to-b ${variantStyles.rim} opacity-70`}
      />

      {/* Internal Shimmer Wave on Hover */}
      <div
        style={{
          transform: isHovered ? 'translateX(100%)' : 'translateX(-100%)',
          transition: isHovered ? 'transform 0.8s ease-in-out' : 'none',
        }}
        className="absolute inset-0 w-full h-full pointer-events-none bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-12"
      />

      {/* Liquid Glass Label Content */}
      <span className={`relative z-10 flex items-center justify-center gap-2 ${variant === 'emerald' ? 'drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)] text-emerald-950 font-black' : 'drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]'}`}>
        {children}
      </span>
    </button>
  );
};

export default LiquidButton;
