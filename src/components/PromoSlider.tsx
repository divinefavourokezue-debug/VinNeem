import React, { useState, useEffect, useRef } from 'react';
import { PromoBanner } from '../types';
import { ChevronLeft, ChevronRight, ArrowRight, MessageCircle, Volume2, VolumeX } from 'lucide-react';
import { useI18n } from '../services/i18n';
import { LiquidButton } from './ui/liquid-glass-button';

interface PromoSliderProps {
  banners: PromoBanner[];
  onActionClick?: (action: PromoBanner['targetAction']) => void;
}

export const PromoSlider: React.FC<PromoSliderProps> = ({ banners }) => {
  const { lang } = useI18n();
  const [currentIndex, setCurrentIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [failedVideoKey, setFailedVideoKey] = useState<string | null>(null);

  useEffect(() => {
    if (!banners || banners.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % banners.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [banners]);

  const safeIndex = banners && banners.length > 0 ? currentIndex % banners.length : 0;
  const current = banners && banners.length > 0 ? banners[safeIndex] : undefined;
  const videoKey = current ? `${current.id}:${current.videoUrl || ''}` : '';
  const hasActiveVideo = Boolean(current?.videoUrl) && failedVideoKey !== videoKey;

  // Enforce muted property & autoplay reliably whenever the active banner or video source changes
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !hasActiveVideo) return;
    el.muted = isMuted;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Retry muted autoplay if browser blocked unmuted playback
        if (!el.muted) {
          el.muted = true;
          setIsMuted(true);
          el.play().catch(() => {});
        }
      });
    }
  }, [videoKey, hasActiveVideo, isMuted]);

  if (!banners || banners.length === 0 || !current) return null;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev === 0 ? banners.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % banners.length);
  };

  // Touch Swipe Handlers for mobile gestures
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const distance = touchStartX.current - touchEndX.current;
    const isLeftSwipe = distance > 50;
    const isRightSwipe = distance < -50;

    if (isLeftSwipe) {
      setCurrentIndex((prev) => (prev + 1) % banners.length);
    } else if (isRightSwipe) {
      setCurrentIndex((prev) => (prev === 0 ? banners.length - 1 : prev - 1));
    }

    touchStartX.current = null;
    touchEndX.current = null;
  };

  const whatsappUrl = `https://wa.me/${(current.whatsappNumber || '+22602569646').replace(/[^0-9]/g, '')}?text=Hello%20${encodeURIComponent(current.companyName || 'VinNeem Partner')}%20regarding%20${encodeURIComponent(current.title)}`;

  return (
    <div className="w-full">
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative w-full overflow-hidden shadow-2xl border-b border-gray-800 bg-[#0a0f1e] text-white min-h-[360px] sm:min-h-[420px] flex items-center select-none"
      >
        {/* Background Luxury Media (Video or Image) - Highly Visible & Vibrant */}
        <div className="absolute inset-0 sm:left-auto sm:right-0 sm:w-3/5 lg:w-2/3 z-0 overflow-hidden">
          {hasActiveVideo && current.videoUrl && (
            <video
              key={videoKey}
              ref={videoRef}
              src={current.videoUrl}
              poster={current.imageUrl}
              autoPlay
              muted={isMuted}
              loop
              playsInline
              preload="auto"
              onCanPlay={(e) => {
                const el = e.currentTarget;
                el.muted = isMuted;
                el.play().catch(() => {});
              }}
              onError={() => {
                setFailedVideoKey(videoKey);
              }}
              className="relative z-10 w-full h-full object-cover object-center opacity-100 brightness-[1.08] contrast-[1.05]"
            />
          )}
          <img
            src={current.imageUrl}
            alt={current.title}
            className={`w-full h-full object-cover object-center transition-transform duration-1000 scale-100 hover:scale-105 ${hasActiveVideo ? 'absolute inset-0 z-0' : 'opacity-85 sm:opacity-95'}`}
          />
        </div>

        {/* Multi-gradient Scrim tuned for maximum video visibility while preserving text legibility */}
        <div className="absolute inset-0 z-0 bg-gradient-to-t from-[#0a0f1e]/95 via-[#0a0f1e]/40 to-transparent sm:bg-gradient-to-r sm:from-[#0a0f1e] sm:via-[#0a0f1e]/75 sm:to-transparent/10 pointer-events-none" />

        {/* Video Audio Mute/Unmute Toggle Button */}
        {hasActiveVideo && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              const nextMuted = !isMuted;
              setIsMuted(nextMuted);
              if (videoRef.current) {
                videoRef.current.muted = nextMuted;
              }
            }}
            aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
            className="absolute top-4 right-4 sm:top-5 sm:right-6 z-20 px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/90 backdrop-blur-md border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xl hover:scale-105 active:scale-95"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-emerald-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            <span className="text-[11px] font-semibold hidden sm:inline">{isMuted ? (lang === 'fr' ? 'Son coupé' : 'Muted') : (lang === 'fr' ? 'Son activé' : 'Sound on')}</span>
          </button>
        )}

        {/* Content Container aligned with site grid */}
        <div className="relative z-10 w-full px-5 py-8 sm:px-8 lg:px-12 sm:py-14 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
          <div className="max-w-2xl space-y-4 sm:space-y-5">
          {/* Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[10px] sm:text-xs font-bold tracking-wider uppercase backdrop-blur-md">
            <span>{current.badge}</span>
          </div>

          {/* Title with balanced line wrapping */}
          <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-[1.15] sm:leading-[1.1] break-words text-balance">
            {current.title}
          </h2>

          {/* Subtitle */}
          <p className="text-xs sm:text-base text-gray-300/90 leading-relaxed max-w-lg line-clamp-3 sm:line-clamp-none font-medium">
            {current.subtitle}
          </p>

          {/* CTA & Company Info with Liquid Glass */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-block"
            >
              <LiquidButton
                variant="emerald"
                size="md"
                className="w-full sm:w-auto flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 text-emerald-300" />
                <span>{lang === 'fr' ? 'Contactez-nous sur WhatsApp' : 'Contact Us on WhatsApp'}</span>
                <ArrowRight className="w-3.5 h-3.5 text-white" />
              </LiquidButton>
            </a>

            {current.companyName && (
              <span className="text-[11px] sm:text-xs text-gray-400 font-medium text-center sm:text-left">
                {lang === 'fr' ? 'Par ' : 'By '} <strong className="text-gray-200">{current.companyName}</strong>
              </span>
            )}
          </div>
          </div>
        </div>

        {/* Previous / Next Arrow Controls */}
        {banners.length > 1 && (
          <>
            <button
              onClick={handlePrev}
              aria-label="Previous banner"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/50 hover:bg-black/80 backdrop-blur-md border border-white/20 text-white items-center justify-center transition-all cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={handleNext}
              aria-label="Next banner"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/50 hover:bg-black/80 backdrop-blur-md border border-white/20 text-white items-center justify-center transition-all cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Carousel Pagination Dots */}
        {banners.length > 1 && (
          <div className="absolute bottom-3 right-4 sm:bottom-4 sm:right-6 z-20 flex items-center gap-1.5 bg-black/40 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-white/10">
            {banners.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentIndex(idx)}
                className={`transition-all rounded-full ${
                  idx === safeIndex
                    ? 'w-5 h-1.5 bg-white'
                    : 'w-1.5 h-1.5 bg-white/40 hover:bg-white/70'
                }`}
                aria-label={`Go to slide ${idx + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
