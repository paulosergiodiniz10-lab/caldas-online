"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Search,
  Navigation,
  Ticket,
  TrendingUp,
  Star,
  ShieldAlert,
  PhoneCall,
  Store,
  Loader2,
  Clock,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  Business,
  PromoBanner,
  SiteSettings,
  CategoryDoc,
  UtilityDoc,
} from "@/types";
import {
  calculateDistanceKm,
  getBusinessOpenStatus,
} from "@/lib/constants";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { BannerSlider } from "@/components/BannerSlider";
import { CategoryIcon } from "@/components/CategoryIcon";
import { BusinessCard } from "@/components/BusinessCard";

const CATEGORY_BG_CLASSES: Record<string, string> = {
  "bg-orange-500": "bg-orange-500",
  "bg-red-500": "bg-red-500",
  "bg-red-700": "bg-red-700",
  "bg-blue-600": "bg-blue-600",
  "bg-blue-900": "bg-blue-900",
  "bg-emerald-600": "bg-emerald-600",
  "bg-purple-600": "bg-purple-600",
  "bg-amber-600": "bg-amber-600",
  "bg-sky-500": "bg-sky-500",
  "bg-pink-500": "bg-pink-500",
  "bg-teal-600": "bg-teal-600",
  "bg-indigo-600": "bg-indigo-600",
  "bg-yellow-500": "bg-yellow-500",
  "bg-slate-600": "bg-slate-600",
};

interface HomeClientProps {
  initialBusinesses: Business[];
  initialBanners: PromoBanner[];
  initialCategories: CategoryDoc[];
  initialUtilities: UtilityDoc[];
  initialSettings: SiteSettings;
}

// Embaralhamento justo (Fisher-Yates) para rotacionar empresas a cada acesso
function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeSearchText(text: string): string {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesWordStart(text: string, query: string): boolean {
  const normalizedText = normalizeSearchText(text);
  const normalizedQuery = normalizeSearchText(query).trim();
  if (!normalizedQuery) return true;
  const regex = new RegExp(`(?:^|\\s)${escapeRegExp(normalizedQuery)}`);
  return regex.test(normalizedText);
}

function isBusinessCouponEligible(biz: Business): boolean {
  const hasPaidTierFallback =
    (Boolean(biz.planId) && biz.planId !== "gratis" && biz.planId !== "free") ||
    (biz.maxPhotos ?? 6) > 6 ||
    (biz.maxVideos ?? 0) > 0 ||
    (biz.maxCategories ?? 1) > 1 ||
    Boolean(biz.isFeatured);

  return typeof biz.showCouponOnCard === "boolean"
    ? biz.showCouponOnCard
    : hasPaidTierFallback;
}

export function HomeClient({
  initialBusinesses,
  initialBanners,
  initialCategories,
  initialUtilities,
  initialSettings,
}: HomeClientProps) {
  const [businesses, setBusinesses] = useState<Business[]>(initialBusinesses);
  const [openingCatId, setOpeningCatId] = useState<string | null>(null);
  const [openingCouponsPage, setOpeningCouponsPage] = useState(false);
  const [showUtilitiesModal, setShowUtilitiesModal] = useState(false);

  // Carrossel de Empresas e Serviços no Guia
  const regularCarouselRef = useRef<HTMLDivElement | null>(null);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);

  // Filtros e Busca
  const [searchTerm, setSearchTerm] = useState("");
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  // Embaralha no cliente após a montagem para manter rotação justa sem erro de hidratação
  useEffect(() => {
    if (initialBusinesses.length > 1) {
      setBusinesses(shuffleArray(initialBusinesses));
    }
  }, [initialBusinesses]);

  const activeCouponsCount = useMemo(() => {
    return initialBusinesses.filter(
      (b) =>
        b.coupon?.active === true &&
        Boolean(b.coupon?.title || b.coupon?.code) &&
        isBusinessCouponEligible(b)
    ).length;
  }, [initialBusinesses]);

  const categoryNamesMap = useMemo(() => {
    const map: Record<string, string> = {};
    initialCategories.forEach((c) => {
      if (c.slug) map[c.slug] = c.name;
      if (c.id) map[c.id] = c.name;
    });
    return map;
  }, [initialCategories]);

  const handleActivateLocation = () => {
    if (userCoords) {
      setUserCoords(null);
      return;
    }
    if (!navigator.geolocation) {
      alert("Seu navegador não suporta geolocalização.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        alert("Não foi possível acessar sua localização. Verifique as permissões do navegador.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const processedBusinesses = useMemo(() => {
    const term = searchTerm.trim();

    return businesses
      .map((biz) => {
        let distanceKm: number | null = null;
        if (
          userCoords &&
          biz.showAddressOnSite !== false &&
          typeof biz.lat === "number" &&
          typeof biz.lng === "number"
        ) {
          distanceKm = calculateDistanceKm(userCoords.lat, userCoords.lng, biz.lat, biz.lng);
        }
        const status = getBusinessOpenStatus(biz.businessHours);
        const isClosedNow = status.hasSchedule && !status.isOpen;
        return { ...biz, distanceKm, isClosedNow };
      })
      .filter((biz) => {
        if (onlyOpenNow && biz.isClosedNow) return false;
        if (!term) return true;
        return (
          matchesWordStart(biz.name, term) ||
          matchesWordStart(biz.subcategory || "", term)
        );
      })
      .sort((a, b) => {
        if (!a.isClosedNow && b.isClosedNow) return -1;
        if (a.isClosedNow && !b.isClosedNow) return 1;

        if (userCoords) {
          if (a.distanceKm !== null && b.distanceKm !== null) {
            return a.distanceKm - b.distanceKm;
          }
          if (a.distanceKm !== null) return -1;
          if (b.distanceKm !== null) return 1;
        }

        if (a.isFeatured && !b.isFeatured) return -1;
        if (!a.isFeatured && b.isFeatured) return 1;
        return 0;
      });
  }, [businesses, searchTerm, onlyOpenNow, userCoords]);

  const isFiltering = Boolean(
    searchTerm.trim() || onlyOpenNow || userCoords
  );

  const handleClearAllFilters = () => {
    setSearchTerm("");
    setOnlyOpenNow(false);
    setUserCoords(null);
  };

  const validMostSearched = useMemo(() => {
    if (initialSettings.showMostSearched === false) return [];
    return (initialSettings.mostSearchedItems || []).filter(
      (item) => item && item.label && item.label.trim().length > 0
    );
  }, [initialSettings.showMostSearched, initialSettings.mostSearchedItems]);

  const featuredBusinesses = useMemo(() => {
    return businesses
      .filter((b) => b.isFeatured === true)
      .sort((a, b) => {
        const aClosed =
          getBusinessOpenStatus(a.businessHours).hasSchedule &&
          !getBusinessOpenStatus(a.businessHours).isOpen;
        const bClosed =
          getBusinessOpenStatus(b.businessHours).hasSchedule &&
          !getBusinessOpenStatus(b.businessHours).isOpen;
        if (!aClosed && bClosed) return -1;
        if (aClosed && !bClosed) return 1;
        return 0;
      });
  }, [businesses]);

  const regularBusinesses = useMemo(() => {
    return businesses
      .filter((b) => !b.isFeatured)
      .sort((a, b) => {
        const aClosed =
          getBusinessOpenStatus(a.businessHours).hasSchedule &&
          !getBusinessOpenStatus(a.businessHours).isOpen;
        const bClosed =
          getBusinessOpenStatus(b.businessHours).hasSchedule &&
          !getBusinessOpenStatus(b.businessHours).isOpen;
        if (!aClosed && bClosed) return -1;
        if (aClosed && !bClosed) return 1;
        return 0;
      });
  }, [businesses]);

  // Rolagem automática lenta do carrossel (pausa ao passar o mouse/tocar ou durante busca)
  useEffect(() => {
    if (isFiltering || isCarouselPaused || regularBusinesses.length <= 1) return;

    const timer = setInterval(() => {
      const container = regularCarouselRef.current;
      if (!container) return;

      const maxScroll = container.scrollWidth - container.clientWidth;
      if (maxScroll <= 4) return;

      const step = 288; // largura aproximada de 1 card + espaçamento
      if (container.scrollLeft >= maxScroll - 8) {
        container.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        container.scrollBy({ left: step, behavior: "smooth" });
      }
    }, 3800);

    return () => clearInterval(timer);
  }, [isFiltering, isCarouselPaused, regularBusinesses.length]);

  const handleScrollRegularCarousel = (direction: "prev" | "next") => {
    const container = regularCarouselRef.current;
    if (!container) return;

    const step = 288;
    const maxScroll = container.scrollWidth - container.clientWidth;

    if (direction === "next") {
      if (container.scrollLeft >= maxScroll - 8) {
        container.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        container.scrollBy({ left: step, behavior: "smooth" });
      }
    } else {
      if (container.scrollLeft <= 8) {
        container.scrollTo({ left: maxScroll, behavior: "smooth" });
      } else {
        container.scrollBy({ left: -step, behavior: "smooth" });
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col">
      <Navbar
        vipGroupUrl={initialSettings.vipGroupUrl}
        masterWhatsApp={initialSettings.masterWhatsApp}
      />

      {/* HERO COM BUSCA RÁPIDA E FILTROS NA MÃO */}
      <section
        className={`bg-gradient-to-b from-[#0A4D9C] via-[#0d5bb8] to-[#f4f6f9] pt-6 px-4 ${
          isFiltering ? "pb-6" : "pb-8"
        }`}
      >
        <div className="max-w-5xl mx-auto text-center">
          <p className="text-blue-100 text-[11px] sm:text-sm font-semibold uppercase tracking-wider mb-1.5">
            {initialSettings.heroBadge}
          </p>
          <h1 className="text-[23px] sm:text-4xl font-black text-white tracking-tight leading-snug">
            <span>{initialSettings.heroTitlePrefix}</span>{" "}
            <span className="text-[#FFB800] whitespace-nowrap">
              {initialSettings.heroTitleHighlight}
            </span>
          </h1>

          {/* Barra de Busca Principal */}
          <div className="mt-5 max-w-2xl mx-auto bg-white rounded-2xl p-1.5 shadow-xl flex items-center gap-1.5 sm:gap-2 border border-blue-200/50">
            <Search className="w-5 h-5 text-slate-400 ml-2.5 sm:ml-3 shrink-0" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={initialSettings.searchPlaceholder}
              className="w-full min-w-0 flex-1 py-2.5 px-1 text-sm sm:text-base text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="inline-flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-extrabold text-xs px-3 py-2 rounded-xl transition shrink-0 cursor-pointer active:scale-95"
                title="Limpar busca"
              >
                <X className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Limpar</span>
              </button>
            )}
            <button
              type="button"
              className="bg-[#0A4D9C] hover:bg-[#062F63] text-white font-bold text-sm px-4 sm:px-5 py-2.5 rounded-xl transition shrink-0"
            >
              Buscar
            </button>
          </div>

          {/* Pills de Ação Instantânea */}
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyOpenNow(!onlyOpenNow)}
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-full transition shadow-sm cursor-pointer active:scale-95 ${
                onlyOpenNow
                  ? "bg-emerald-600 text-white"
                  : "bg-white/95 hover:bg-white text-slate-800"
              }`}
            >
              <Clock
                className={`w-3.5 h-3.5 ${
                  onlyOpenNow ? "text-white" : "text-emerald-600"
                }`}
              />
              Abertas agora
            </button>

            <button
              type="button"
              onClick={handleActivateLocation}
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-full transition shadow-sm cursor-pointer active:scale-95 ${
                userCoords
                  ? "bg-emerald-500 text-white"
                  : "bg-white/95 hover:bg-white text-slate-800"
              }`}
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Navigation
                  className={`w-3.5 h-3.5 ${
                    userCoords ? "text-white" : "text-orange-500"
                  }`}
                />
              )}
              {userCoords ? "Perto de mim (Ativo)" : "Ordenar por mais perto"}
            </button>

            <Link
              href="/cupons"
              prefetch={true}
              onClick={() => setOpeningCouponsPage(true)}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold px-4 py-2 rounded-full transition shadow-sm active:scale-95 bg-[#FF7A00] hover:bg-orange-500 text-slate-950"
            >
              {openingCouponsPage ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Ticket className="w-3.5 h-3.5 text-slate-950" />
              )}
              <span>
                {openingCouponsPage
                  ? "Abrindo Cupons..."
                  : "Com Cupom de Desconto"}
              </span>
              {activeCouponsCount > 0 && !openingCouponsPage && (
                <span className="bg-slate-950 text-[#FFB800] text-[10px] font-black px-1.5 py-0.2 rounded-full">
                  {activeCouponsCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* GRID DE SEGMENTOS DINÂMICOS (oculto durante busca/filtro) */}
        {!isFiltering && (
          <div className="max-w-6xl mx-auto mt-7">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3.5">
              {initialCategories.map((cat) => {
                const catSlug = (cat.slug || cat.id || "").toLowerCase();
                const isUtilitiesCard =
                  catSlug === "utilidades" ||
                  cat.name.toLowerCase().includes("utilidade");
                const isOpeningThis = openingCatId === cat.id;
                const resolvedBgClass =
                  CATEGORY_BG_CLASSES[cat.bgColor] || cat.bgColor || "bg-blue-600";

                const cardContent = (
                  <>
                    <div
                      className={`w-12 h-12 rounded-2xl ${resolvedBgClass} flex items-center justify-center shadow-sm transition-transform duration-150 ${
                        isOpeningThis
                          ? "scale-95"
                          : "group-hover:scale-105 group-active:scale-95"
                      }`}
                    >
                      {isOpeningThis ? (
                        <Loader2 className="w-6 h-6 text-white animate-spin" />
                      ) : (
                        <CategoryIcon
                          name={cat.iconName}
                          customIconUrl={cat.customIconUrl}
                          className="w-6 h-6 text-white"
                        />
                      )}
                    </div>
                    <span className="font-bold text-slate-900 text-sm mt-2.5 leading-tight">
                      {cat.name}
                    </span>
                    <span
                      className={`text-[11px] mt-0.5 line-clamp-1 ${
                        isOpeningThis ? "text-[#0A4D9C] font-bold" : "text-slate-500"
                      }`}
                    >
                      {isOpeningThis ? "Abrindo..." : cat.subtitle}
                    </span>
                  </>
                );

                if (isUtilitiesCard) {
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setShowUtilitiesModal(true)}
                      className="bg-white active:bg-blue-50/80 rounded-2xl p-3.5 shadow-sm hover:shadow-md border border-slate-100 active:border-[#0A4D9C]/40 flex flex-col items-center text-center transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.96] select-none touch-manipulation group cursor-pointer"
                    >
                      {cardContent}
                    </button>
                  );
                }

                return (
                  <Link
                    key={cat.id}
                    href={`/categoria/${cat.slug || cat.id}`}
                    prefetch={true}
                    onClick={() => setOpeningCatId(cat.id)}
                    className={`rounded-2xl p-3.5 shadow-sm hover:shadow-md border flex flex-col items-center text-center transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.96] select-none touch-manipulation group ${
                      isOpeningThis
                        ? "bg-blue-50/90 border-[#0A4D9C] ring-2 ring-[#0A4D9C]/30 scale-[0.98]"
                        : "bg-white active:bg-blue-50/80 border-slate-100 active:border-[#0A4D9C]/40"
                    }`}
                  >
                    {cardContent}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <main className="max-w-6xl w-full mx-auto px-4 space-y-8 flex-1 pb-10">
        {isFiltering ? (
          /* MODO BUSCA / FILTRO: exibe apenas os resultados encontrados */
          <section className="bg-white rounded-2xl p-5 shadow-sm border border-blue-100">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Resultados encontrados ({processedBusinesses.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {onlyOpenNow
                    ? "Mostrando apenas empresas abertas neste momento"
                    : userCoords
                    ? "Ordenados da menor distância para a maior até você"
                    : searchTerm.trim()
                    ? `Mostrando resultados para "${searchTerm.trim()}" (lojas fechadas vão para o final)`
                    : "Mostrando empresas correspondentes (lojas fechadas vão para o final)"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-extrabold text-xs px-3.5 py-2 rounded-xl transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Limpar busca e voltar
              </button>
            </div>

            {processedBusinesses.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <p className="text-slate-500 text-sm">
                  Nenhuma empresa encontrada com esse filtro no momento.
                </p>
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="bg-[#0A4D9C] hover:bg-[#062F63] text-white font-bold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
                >
                  Ver todo o guia novamente
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {processedBusinesses.map((biz) => (
                  <BusinessCard
                    key={biz.id}
                    business={biz}
                    distanceKm={biz.distanceKm}
                    categoryNamesMap={categoryNamesMap}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* SLIDE DE BANNERS PROMOCIONAIS PRINCIPAIS */}
            <section>
              <BannerSlider banners={initialBanners} />
            </section>

            {/* MAIS PROCURADOS */}
            {validMostSearched.length > 0 && (
              <section>
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="w-5 h-5 text-red-500" />
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900 leading-none">
                      {initialSettings.mostSearchedTitle || "Mais Procurados"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {initialSettings.mostSearchedSubtitle ||
                        "Acesso rápido aos termos mais buscados em Caldas Novas"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {validMostSearched.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSearchTerm(item.query || item.label)}
                      className="bg-white hover:bg-blue-50 active:scale-95 border border-slate-200 text-slate-800 font-bold text-sm px-4 py-2.5 rounded-xl shadow-sm whitespace-nowrap transition cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* EMPRESAS EM DESTAQUE */}
            {featuredBusinesses.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Star className="w-5 h-5 text-[#FFB800] fill-[#FFB800]" />
                    <div>
                      <h2 className="text-lg font-extrabold text-slate-900 leading-none">
                        {initialSettings.featuredTitle}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {initialSettings.featuredSubtitle}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {featuredBusinesses.map((biz) => (
                    <BusinessCard
                      key={biz.id}
                      business={biz}
                      categoryNamesMap={categoryNamesMap}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* EMPRESAS E SERVIÇOS NO GUIA (CARROSSEL EM LINHA ÚNICA) */}
            <section>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <Store className="w-5 h-5 text-[#0A4D9C] shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-lg font-extrabold text-slate-900 leading-none">
                      Empresas e Serviços no Guia
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Deslize para explorar • Use a busca ou as categorias acima para filtrar
                    </p>
                  </div>
                </div>

                {regularBusinesses.length > 1 && (
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleScrollRegularCarousel("prev")}
                      aria-label="Ver anteriores"
                      className="w-9 h-9 rounded-full bg-white hover:bg-blue-50 border border-slate-200 text-slate-700 hover:text-[#0A4D9C] flex items-center justify-center shadow-2xs transition cursor-pointer active:scale-95"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScrollRegularCarousel("next")}
                      aria-label="Ver próximos"
                      className="w-9 h-9 rounded-full bg-white hover:bg-blue-50 border border-slate-200 text-slate-700 hover:text-[#0A4D9C] flex items-center justify-center shadow-2xs transition cursor-pointer active:scale-95"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>

              {businesses.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center border border-slate-100">
                  <p className="text-slate-600 font-semibold">
                    Ainda não há empresas publicadas. Seja a primeira a aparecer aqui!
                  </p>
                  <Link
                    href="/painel-empresa"
                    className="inline-block mt-3 bg-[#0A4D9C] text-white font-bold text-sm px-5 py-2.5 rounded-xl"
                  >
                    Cadastrar Minha Empresa Grátis
                  </Link>
                </div>
              ) : regularBusinesses.length > 0 ? (
                <div
                  ref={regularCarouselRef}
                  onMouseEnter={() => setIsCarouselPaused(true)}
                  onMouseLeave={() => setIsCarouselPaused(false)}
                  onTouchStart={() => setIsCarouselPaused(true)}
                  onTouchEnd={() => setIsCarouselPaused(false)}
                  className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
                >
                  {regularBusinesses.map((biz) => (
                    <div
                      key={biz.id}
                      className="shrink-0 w-[78vw] max-w-[272px] sm:w-[272px] snap-start flex flex-col"
                    >
                      <BusinessCard
                        business={biz}
                        categoryNamesMap={categoryNamesMap}
                      />
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          </>
        )}
      </main>

      {/* POP-UP COMPLETO DE UTILIDADES RÁPIDAS */}
      {showUtilitiesModal && (
        <div
          onClick={() => setShowUtilitiesModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden"
          >
            <div className="bg-[#0A4D9C] text-white p-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-[#FFB800]" />
                </div>
                <div>
                  <h3 className="text-lg font-black leading-tight">
                    {initialSettings.utilitiesTitle || "Utilidades Públicas"}
                  </h3>
                  <p className="text-xs text-blue-100">
                    {initialSettings.utilitiesSubtitle ||
                      "Toque no serviço desejado para ligar diretamente"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowUtilitiesModal(false)}
                aria-label="Fechar"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
              {initialUtilities.map((util) => (
                <a
                  key={util.id}
                  href={`tel:${util.number.replace(/\D/g, "")}`}
                  className="bg-slate-50 hover:bg-blue-50/70 active:scale-95 border border-slate-200/80 hover:border-[#0A4D9C]/40 rounded-2xl p-3.5 flex flex-col items-center text-center shadow-2xs transition group"
                >
                  <div
                    className={`w-11 h-11 rounded-xl ${
                      CATEGORY_BG_CLASSES[util.color] || util.color
                    } text-white flex items-center justify-center mb-2 shadow-sm group-hover:scale-105 transition-transform`}
                  >
                    <CategoryIcon
                      name={util.iconName}
                      customIconUrl={util.customIconUrl}
                      className="w-5 h-5 text-white"
                    />
                  </div>
                  <span className="text-xs font-extrabold text-slate-900 leading-tight">
                    {util.name}
                  </span>
                  <span className="mt-1.5 inline-flex items-center gap-1 bg-white border border-red-200 text-red-600 text-xs font-black px-2.5 py-1 rounded-full">
                    <PhoneCall className="w-3 h-3" />
                    {util.number}
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      <Footer settings={initialSettings} />
    </div>
  );
}
