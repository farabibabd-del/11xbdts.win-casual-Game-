import React, { useEffect, useMemo, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { DEFAULT_HOME_BANNERS } from '../data/defaultHomeBanners';
import FeaturedGamesSection from '../components/home/FeaturedGamesSection';

const HERO_SLIDE_LABELS = [
  'Popular Casual Games',
  '8-Ball Pool Championship',
  'Classic Carrom Board',
  'Fruit Slice Blade Arcade',
  'Quick Ludo 4-Color Board',
];

export default function Home() {
  const { paymentSettings, supportWhatsAppUrl } = useAppContext();

  const banners = useMemo(() => {
    const custom = Array.isArray(paymentSettings.homeBanners) ? paymentSettings.homeBanners : [];
    return DEFAULT_HOME_BANNERS.map((fallback, idx) => {
      const candidate = custom[idx]?.trim();
      return candidate || fallback;
    });
  }, [paymentSettings.homeBanners]);

  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % banners.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  return (
    <div className="flex-1 bg-[#f1f5f9] pb-20 md:pb-10">
      {/* Main Container matching signature mobile/desktop lobby width */}
      <div className="container mx-auto px-1.5 sm:px-4 md:px-6 pt-1.5 sm:pt-3 max-w-5xl space-y-2.5 sm:space-y-4">
        {/* 1. Hero Banner Carousel — Non-clickable Showcase with Permanent Slogan */}
        <div className="relative rounded-[4px] sm:rounded-lg overflow-hidden border border-slate-300 bg-[#0a0a0a] shadow-sm aspect-[16/7.6] sm:aspect-[21/8.2] select-none">
          {banners.map((src, idx) => (
            <div
              key={idx}
              aria-hidden={idx !== activeSlide}
              className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ${
                idx === activeSlide ? 'opacity-100 z-10' : 'opacity-0 z-0'
              }`}
            >
              <img
                src={src}
                alt={HERO_SLIDE_LABELS[idx] || HERO_SLIDE_LABELS[0]}
                className="w-full h-full object-cover object-center pointer-events-none"
                draggable={false}
                referrerPolicy="no-referrer"
              />
            </div>
          ))}

          {/* Permanent Slogan Overlay across all banner slides */}
          <div className="absolute inset-0 z-20 pointer-events-none bg-gradient-to-t from-black/90 via-black/35 to-transparent flex items-end p-3 sm:p-6">
            <div className="max-w-xl">
              <h1 className="text-white font-extrabold text-sm sm:text-xl md:text-2xl leading-tight text-balance drop-shadow">
                পপুলার ক্যাজুয়াল গেম খেলে পুরস্কার জিতুন
              </h1>
              <p className="text-slate-200 text-[11px] sm:text-sm mt-0.5 sm:mt-1 drop-shadow">
                লুডু, ক্যারাম, ৮-বল পুল, সাপ-লুডু ও আর্কেড স্কিল গেম খেলুন সরাসরি।
              </p>
            </div>
          </div>
        </div>

        {/* Games Showcase — Casual Games First, Classic & Card Games Below */}
        <FeaturedGamesSection />
      </div>

      {/* Floating 24/7 WhatsApp Support Button */}
      <a
        href={supportWhatsAppUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="24/7 Customer Support"
        className="animate-saba-bob fixed bottom-[74px] md:bottom-6 right-3 sm:right-5 z-40 w-[52px] h-[52px] sm:w-[58px] sm:h-[58px] rounded-full overflow-hidden shadow-[0_4px_14px_rgba(0,0,0,0.45)] ring-2 ring-amber-400/80 hover:brightness-110 transition select-none bg-[#8d1700]"
      >
        <img
          src="/assets/aistudio/depositphotos_164251754-stock-illustration-247-support-customer-care-team_88e665b2.jpg"
          alt="24/7 Support"
          className="w-full h-full object-cover object-[50%_48%] scale-[1.16] pointer-events-none"
          draggable={false}
        />
      </a>
    </div>
  );
}
