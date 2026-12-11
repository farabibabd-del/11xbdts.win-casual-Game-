import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, X, Check } from 'lucide-react';
import { COUNTRIES, Country } from '../data/countries';

interface CountryCodeSelectProps {
  selectedCountry: Country;
  onSelectCountry: (country: Country) => void;
  id?: string;
  dark?: boolean;
}

export const CountryCodeSelect: React.FC<CountryCodeSelectProps> = ({
  selectedCountry,
  onSelectCountry,
  id = 'country-code-select',
  dark = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      // Auto-focus search input when opened
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Filter countries based on search term
  const query = searchQuery.trim().toLowerCase();
  const filteredCountries = COUNTRIES.filter((c) => {
    if (!query) return true;
    return (
      c.name.toLowerCase().includes(query) ||
      (c.nameBn && c.nameBn.toLowerCase().includes(query)) ||
      c.dialCode.includes(query) ||
      c.code.toLowerCase().includes(query)
    );
  });

  const popularCountries = filteredCountries.filter((c) => c.popular);
  const otherCountries = filteredCountries.filter((c) => !c.popular);

  const handleSelect = (country: Country) => {
    onSelectCountry(country);
    setIsOpen(false);
    setSearchTerm('');
  };

  return (
    <div ref={containerRef} className="relative shrink-0" id={id}>
      {/* Trigger Button */}
      <button
        type="button"
        id={`${id}-trigger`}
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Select Country Code"
        aria-expanded={isOpen}
        className={`flex items-center gap-1.5 sm:gap-2 px-3 py-3 border-r text-sm font-semibold transition-colors cursor-pointer select-none rounded-l-xl ${
          dark
            ? 'border-white/15 bg-[#0b0d13] hover:bg-white/5 text-white'
            : 'border-gray-300 bg-white hover:bg-gray-50 text-black'
        }`}
      >
        <span className="text-base sm:text-lg leading-none" role="img" aria-label={selectedCountry.name}>
          {selectedCountry.flag}
        </span>
        <span className={`font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
          {selectedCountry.dialCode}
        </span>
        <ChevronDown
          size={14}
          className={`${dark ? 'text-gray-400' : 'text-gray-500'} transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div
          id={`${id}-dropdown`}
          className={`absolute left-0 top-full mt-1 w-72 sm:w-80 max-w-[90vw] border rounded-xl shadow-2xl z-50 overflow-hidden flex flex-col animate-in fade-in-0 zoom-in-95 duration-150 text-left ${
            dark
              ? 'bg-[#141720] border-[#FFCC00]/35 text-white'
              : 'bg-white border-gray-300 text-gray-900'
          }`}
        >
          {/* Header & Search */}
          <div className={`p-2.5 border-b ${dark ? 'bg-[#0b0d13] border-white/10' : 'bg-gray-50 border-gray-200'}`}>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                ref={searchInputRef}
                type="text"
                id={`${id}-search`}
                placeholder="দেশ বা কান্ট্রি কোড খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`w-full pl-9 pr-8 py-2 text-xs sm:text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCC00] focus:border-transparent transition-all ${
                  dark
                    ? 'bg-[#141720] border-white/15 text-white placeholder:text-gray-500'
                    : 'bg-white border-gray-300 text-gray-900 placeholder:text-gray-400'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 ${
                    dark ? 'text-gray-400 hover:text-white' : 'text-gray-400 hover:text-gray-700'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Countries List */}
          <div
            className={`max-h-64 sm:max-h-72 overflow-y-auto divide-y overscroll-contain ${
              dark ? 'divide-white/5' : 'divide-gray-100'
            }`}
          >
            {filteredCountries.length === 0 ? (
              <div className={`py-6 px-4 text-center text-xs sm:text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
                কোনো দেশ খুঁজে পাওয়া যায়নি
              </div>
            ) : (
              <>
                {popularCountries.length > 0 && !query && (
                  <div>
                    <div
                      className={`px-3 py-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider ${
                        dark ? 'bg-white/5 text-gray-400' : 'bg-gray-100/80 text-gray-500'
                      }`}
                    >
                      জনপ্রিয় / Popular
                    </div>
                    {popularCountries.map((country) => (
                      <button
                        key={`pop-${country.code}-${country.dialCode}`}
                        type="button"
                        onClick={() => handleSelect(country)}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs sm:text-sm transition-colors text-left ${
                          dark
                            ? selectedCountry.code === country.code
                              ? 'bg-[#FFCC00]/20 font-bold text-[#FFCC00]'
                              : 'text-gray-200 hover:bg-white/5'
                            : selectedCountry.code === country.code
                            ? 'bg-[#FFCC00]/25 font-bold text-black'
                            : 'text-gray-700 hover:bg-[#FFCC00]/15'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate pr-2">
                          <span className="text-lg shrink-0">{country.flag}</span>
                          <span className="truncate">
                            {country.name}{' '}
                            {country.nameBn && (
                              <span className={`text-[11px] ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
                                ({country.nameBn})
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={`font-mono font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                            {country.dialCode}
                          </span>
                          {selectedCountry.code === country.code && (
                            <Check className={`w-4 h-4 ml-1 ${dark ? 'text-[#FFCC00]' : 'text-black'}`} />
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div>
                  {!query && popularCountries.length > 0 && (
                    <div
                      className={`px-3 py-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider ${
                        dark ? 'bg-white/5 text-gray-400' : 'bg-gray-100/80 text-gray-500'
                      }`}
                    >
                      সকল দেশ / All Countries
                    </div>
                  )}
                  {(query ? filteredCountries : otherCountries).map((country) => (
                    <button
                      key={`${country.code}-${country.dialCode}`}
                      type="button"
                      onClick={() => handleSelect(country)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs sm:text-sm transition-colors text-left ${
                        dark
                          ? selectedCountry.code === country.code
                            ? 'bg-[#FFCC00]/20 font-bold text-[#FFCC00]'
                            : 'text-gray-200 hover:bg-white/5'
                          : selectedCountry.code === country.code
                          ? 'bg-[#FFCC00]/25 font-bold text-black'
                          : 'text-gray-700 hover:bg-[#FFCC00]/15'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate pr-2">
                        <span className="text-lg shrink-0">{country.flag}</span>
                        <span className="truncate">
                          {country.name}{' '}
                          {country.nameBn && (
                            <span className={`text-[11px] ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
                              ({country.nameBn})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`font-mono font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                          {country.dialCode}
                        </span>
                        {selectedCountry.code === country.code && (
                          <Check className={`w-4 h-4 ml-1 ${dark ? 'text-[#FFCC00]' : 'text-black'}`} />
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
