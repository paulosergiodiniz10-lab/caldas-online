"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Navigation,
  Ticket,
  Search,
  Loader2,
  Clock,
  X,
} from "lucide-react";
import { Business, CategoryDoc, PromoBanner, SiteSettings } from "@/types";
import {
  calculateDistanceKm,
  getBusinessOpenStatus,
} from "@/lib/constants";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { BannerSlider } from "@/components/BannerSlider";
import { BusinessCard } from "@/components/BusinessCard";
import { CategoryIcon } from "@/components/CategoryIcon";

interface CategoryClientProps {
  slug: string;
  initialCategory?: CategoryDoc;
  initialBusinesses: Business[];
  initialBanners: PromoBanner[];
  initialSettings: SiteSettings;
  categoryNamesMap?: Record<string, string>;
}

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

export function CategoryClient({
  slug,
  initialCategory,
  initialBusinesses,
  initialBanners,
  initialSettings,
  categoryNamesMap,
}: CategoryClientProps) {
  const [businesses, setBusinesses] = useState<Business[]>(initialBusinesses);
  const [searchTerm, setSearchTerm] = useState("");
  const [onlyCoupons, setOnlyCoupons] = useState(false);
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  // Embaralha após montar para rotacionar empresas sem erro de hidratação
  useEffect(() => {
    if (initialBusinesses.length > 1) {
      setBusinesses(shuffleArray(initialBusinesses));
    } else {
      setBusinesses(initialBusinesses);
    }
  }, [initialBusinesses]);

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
        alert("Não foi possível obter sua localização.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Temas rápidos cadastrados no Master para este segmento (ignora vazios)
  const validQuickTags = useMemo(() => {
    return (initialCategory?.quickTags || [])
      .map((t) => (t || "").trim())
      .filter((t) => t.length > 0);
  }, [initialCategory?.quickTags]);

  const isFiltering = Boolean(
    searchTerm.trim() || onlyCoupons || onlyOpenNow || userCoords
  );

  const handleClearAllFilters = () => {
    setSearchTerm("");
    setOnlyCoupons(false);
    setOnlyOpenNow(false);
    setUserCoords(null);
  };

  const filteredList = useMemo(() => {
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
        if (onlyCoupons && !biz.coupon?.active) return false;
        if (!term) return true;
        return (
          matchesWordStart(biz.name, term) ||
          matchesWordStart(biz.subcategory || "", term)
        );
      })
      .sort((a, b) => {
        // 1. Lojas fechadas no momento vão automaticamente para o final da fila
        if (!a.isClosedNow && b.isClosedNow) return -1;
        if (a.isClosedNow && !b.isClosedNow) return 1;

        // 2. GPS mais próximo
        if (userCoords) {
          if (a.distanceKm !== null && b.distanceKm !== null) {
            return a.distanceKm - b.distanceKm;
          }
          if (a.distanceKm !== null) return -1;
          if (b.distanceKm !== null) return 1;
        }

        // 3. Destaques no topo
        if (a.isFeatured && !b.isFeatured) return -1;
        if (!a.isFeatured && b.isFeatured) return 1;
        return 0;
      });
  }, [businesses, searchTerm, onlyCoupons, onlyOpenNow, userCoords]);

  return (
    <div className="flex-1 flex flex-col">
      <Navbar
        vipGroupUrl={initialSettings.vipGroupUrl}
        masterWhatsApp={initialSettings.masterWhatsApp}
      />

      {/* Cabeçalho do Segmento */}
      <div className="bg-white border-b border-slate-200 py-5 px-4">
        <div className="max-w-6xl mx-auto">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A4D9C] hover:underline mb-3 active:scale-95 transition"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar para o início
          </Link>

          <div className="flex items-center gap-3.5">
            {initialCategory && (
              <div
                className={`w-12 h-12 rounded-2xl ${initialCategory.bgColor} flex items-center justify-center shadow-sm shrink-0`}
              >
                <CategoryIcon
                  name={initialCategory.iconName}
                  customIconUrl={initialCategory.customIconUrl}
                  className="w-6 h-6 text-white"
                />
              </div>
            )}
            <div>
              <h1 className="text-2xl font-black text-slate-900">
                {initialCategory ? initialCategory.name : "Segmento"}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                {initialCategory?.subtitle || "Empresas cadastradas em Caldas Novas"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <main className="max-w-6xl w-full mx-auto px-4 py-6 space-y-6 flex-1">
        {/* Slide de Banners Exclusivos do Segmento (oculto durante busca/filtro) */}
        {!isFiltering && (
          <BannerSlider banners={initialBanners} categoryName={initialCategory?.name} />
        )}

        {/* Barra de Filtros do Segmento + Temas Rápidos */}
        <div className="space-y-3">
          <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-1.5 flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={`Buscar em ${initialCategory?.name || "categoria"}...`}
                className="bg-transparent text-sm w-full min-w-0 py-1 focus:outline-none text-slate-800"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  title="Limpar busca"
                  className="inline-flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-extrabold text-xs px-2.5 py-1.5 rounded-lg transition shrink-0 cursor-pointer active:scale-95"
                >
                  <X className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Limpar</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setOnlyOpenNow(!onlyOpenNow)}
                className={`inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2.5 rounded-xl transition active:scale-95 cursor-pointer ${
                  onlyOpenNow
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800"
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
                className={`inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2.5 rounded-xl transition active:scale-95 cursor-pointer ${
                  userCoords
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800"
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
                {userCoords ? "Mais perto (Ativo)" : "Ordenar por mais perto"}
              </button>

              <button
                type="button"
                onClick={() => setOnlyCoupons(!onlyCoupons)}
                className={`inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2.5 rounded-xl transition active:scale-95 cursor-pointer ${
                  onlyCoupons
                    ? "bg-[#FF7A00] text-white"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800"
                }`}
              >
                <Ticket
                  className={`w-3.5 h-3.5 ${
                    onlyCoupons ? "text-white" : "text-orange-500"
                  }`}
                />
                Com Cupom
              </button>
            </div>
          </div>

          {/* PÍLULAS DE TEMAS RÁPIDOS (EXIBE SOMENTE SE CADASTRADO NO MASTER PARA ESTE SEGMENTO) */}
          {validQuickTags.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className={`text-xs font-extrabold px-4 py-2 rounded-full border transition active:scale-95 whitespace-nowrap cursor-pointer ${
                  searchTerm.trim() === ""
                    ? "bg-[#0A4D9C] text-white border-[#0A4D9C] shadow-xs"
                    : "bg-white hover:bg-blue-50 text-slate-700 border-slate-200"
                }`}
              >
                Todos
              </button>

              {validQuickTags.map((tag, idx) => {
                const isSelected =
                  normalizeSearchText(searchTerm.trim()) ===
                  normalizeSearchText(tag);

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSearchTerm(isSelected ? "" : tag)}
                    className={`text-xs font-extrabold px-4 py-2 rounded-full border transition active:scale-95 whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? "bg-[#0A4D9C] text-white border-[#0A4D9C] shadow-xs"
                        : "bg-white hover:bg-blue-50 text-[#0A4D9C] border-slate-200"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Cabeçalho de Resultados quando houver busca ou filtro ativo */}
        {isFiltering && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl px-4 py-3 border border-blue-100 shadow-2xs">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Resultados encontrados ({filteredList.length})
              </h2>
              <p className="text-xs text-slate-500">
                {searchTerm.trim()
                  ? `Filtrando por "${searchTerm.trim()}"`
                  : onlyOpenNow
                  ? "Mostrando apenas empresas abertas neste momento"
                  : onlyCoupons
                  ? "Mostrando apenas empresas com cupom ativo"
                  : "Ordenados da menor distância para a maior até você"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-extrabold text-xs px-3.5 py-2 rounded-xl transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Limpar filtros
            </button>
          </div>
        )}

        {/* Listagem das Empresas */}
        {filteredList.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center border border-slate-100 space-y-3">
            <p className="text-slate-600 font-semibold">
              Nenhuma empresa encontrada neste segmento com os filtros atuais.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {isFiltering && (
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold text-sm px-5 py-2.5 rounded-xl cursor-pointer transition"
                >
                  Limpar filtros e ver tudo
                </button>
              )}
              <Link
                href="/painel-empresa"
                className="bg-[#0A4D9C] hover:bg-[#062F63] text-white font-bold text-sm px-5 py-2.5 rounded-xl transition"
              >
                Cadastrar empresa neste segmento
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredList.map((biz) => (
              <BusinessCard
                key={biz.id}
                business={biz}
                distanceKm={biz.distanceKm}
                activeCategorySlug={slug}
                categoryNamesMap={categoryNamesMap}
              />
            ))}
          </div>
        )}
      </main>

      <Footer settings={initialSettings} />
    </div>
  );
}
