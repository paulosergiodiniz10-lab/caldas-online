"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { doc, updateDoc, increment } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary";
import {
  calculateDistanceKm,
  getBusinessOpenStatus,
} from "@/lib/constants";
import { Business, CategoryDoc, SiteSettings } from "@/types";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  Ticket,
  Search,
  Navigation,
  Clock,
  Download,
  MessageCircle,
  Copy,
  Check,
  Building2,
  Loader2,
  ArrowLeft,
  ExternalLink,
  X,
  Sparkles,
} from "lucide-react";

interface CouponsClientProps {
  initialBusinesses: Business[];
  initialCategories: CategoryDoc[];
  initialSettings: SiteSettings;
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

function extractDiscountBadge(title: string): {
  main: string;
  sub: string;
} {
  const clean = (title || "").trim();

  // Procura percentual (ex: 25%, 10% OFF)
  const percentMatch = clean.match(/(\d{1,3})\s*%/);
  if (percentMatch) {
    return {
      main: `${percentMatch[1]}%`,
      sub: "DE DESCONTO",
    };
  }

  // Procura valor em reais (ex: R$ 50, R$30,00)
  const moneyMatch = clean.match(/R\$\s*(\d+(?:[.,]\d{2})?)/i);
  if (moneyMatch) {
    return {
      main: `R$ ${moneyMatch[1]}`,
      sub: "DE DESCONTO",
    };
  }

  // Fallback para ofertas sem número explícito (ex: Grátis, Brinde, Dobro)
  if (/gr[aá]tis|free|cortesia/i.test(clean)) {
    return { main: "GRÁTIS", sub: "OFERTA ESPECIAL" };
  }
  if (/dobro|2x1/i.test(clean)) {
    return { main: "2×1", sub: "EM DOBRO" };
  }

  return { main: "VIP", sub: "CUPOM ATIVO" };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(" ");
  let line = "";
  let currentY = y;

  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + " ";
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, currentY);
      line = words[n] + " ";
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, currentY);
  return currentY;
}

function formatDateTimePtBr(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
}

export function CouponsClient({
  initialBusinesses,
  initialCategories,
  initialSettings,
}: CouponsClientProps) {
  const [businesses, setBusinesses] = useState<Business[]>(initialBusinesses);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [locating, setLocating] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [couponPreviewImage, setCouponPreviewImage] = useState<{
    url: string;
    code: string;
    bizName: string;
  } | null>(null);

  useEffect(() => {
    if (initialBusinesses.length > 1) {
      setBusinesses(shuffleArray(initialBusinesses));
    }
  }, [initialBusinesses]);

  const categoryNamesMap = useMemo(() => {
    const map: Record<string, string> = {};
    initialCategories.forEach((c) => {
      if (c.slug) map[c.slug] = c.name;
      if (c.id) map[c.id] = c.name;
    });
    return map;
  }, [initialCategories]);

  // Exibe apenas categorias que realmente possuem ao menos 1 empresa com cupom ativo
  const activeCouponCategories = useMemo(() => {
    const usedSlugs = new Set<string>();
    businesses.forEach((b) => {
      if (b.category) usedSlugs.add(b.category);
      (b.categories || []).forEach((c) => usedSlugs.add(c));
    });
    return initialCategories.filter((c) => {
      const s = c.slug || c.id;
      return s !== "utilidades" && usedSlugs.has(s);
    });
  }, [businesses, initialCategories]);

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
        alert("Não foi possível acessar sua localização.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const filteredCoupons = useMemo(() => {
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
          distanceKm = calculateDistanceKm(
            userCoords.lat,
            userCoords.lng,
            biz.lat,
            biz.lng
          );
        }
        const status = getBusinessOpenStatus(biz.businessHours);
        const isClosedNow = status.hasSchedule && !status.isOpen;
        return { ...biz, distanceKm, isClosedNow, openStatus: status };
      })
      .filter((biz) => {
        if (onlyOpenNow && biz.isClosedNow) return false;

        if (selectedCategory !== "all") {
          const allCats = [biz.category, ...(biz.categories || [])].filter(Boolean);
          if (!allCats.includes(selectedCategory)) return false;
        }

        if (!term) return true;
        return (
          matchesWordStart(biz.name, term) ||
          matchesWordStart(biz.coupon?.title || "", term) ||
          matchesWordStart(biz.coupon?.code || "", term) ||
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
  }, [businesses, searchTerm, selectedCategory, onlyOpenNow, userCoords]);

  const handleTrackWhatsappClick = (bizId: string) => {
    if (!bizId) return;
    updateDoc(doc(db, "businesses", bizId), {
      whatsappClicks: increment(1),
    }).catch(() => {});
  };

  const handleCopyCode = async (bizId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(bizId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === bizId ? null : prev));
      }, 2500);
    } catch {
      alert(`Código do cupom: ${code}`);
    }
  };

  const handleDownloadCouponPng = async (biz: Business) => {
    if (downloadingId) return;
    setDownloadingId(biz.id);

    try {
      const couponCode = (biz.coupon?.code || "DESCONTO").toUpperCase();
      const couponTitle = biz.coupon?.title || "Desconto Especial";
      const couponRules = biz.coupon?.rules || "";

      const emitNow = new Date();
      const expire24h = new Date(emitNow.getTime() + 24 * 60 * 60 * 1000);

      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1080;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1080);
      bgGrad.addColorStop(0, "#0A4D9C");
      bgGrad.addColorStop(1, "#062F63");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1080, 1080);

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(70, 70, 940, 940, 44);
      } else {
        ctx.rect(70, 70, 940, 940);
      }
      ctx.fill();

      const topGrad = ctx.createLinearGradient(70, 70, 1010, 210);
      topGrad.addColorStop(0, "#FF7A00");
      topGrad.addColorStop(1, "#FFB800");
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(70, 70, 940, 130, [44, 44, 0, 0]);
      } else {
        ctx.rect(70, 70, 940, 130);
      }
      ctx.fill();

      ctx.fillStyle = "#0F172A";
      ctx.font = "900 30px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("CUPOM EXCLUSIVO • CALDAS NOVAS ONLINE", 540, 148);

      ctx.fillStyle = "#0A4D9C";
      ctx.font = "900 48px sans-serif";
      const afterNameY = wrapCanvasText(ctx, biz.name, 540, 280, 820, 56);

      ctx.fillStyle = "#0F172A";
      ctx.font = "800 40px sans-serif";
      const afterTitleY = wrapCanvasText(
        ctx,
        couponTitle,
        540,
        afterNameY + 80,
        820,
        48
      );

      const boxY = Math.max(495, afterTitleY + 50);
      ctx.fillStyle = "#FFF7ED";
      ctx.strokeStyle = "#FF7A00";
      ctx.lineWidth = 5;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(170, boxY, 740, 160, 28);
      } else {
        ctx.rect(170, boxY, 740, 160);
      }
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#9A3412";
      ctx.font = "700 22px sans-serif";
      ctx.fillText("CÓDIGO DO CUPOM", 540, boxY + 50);

      ctx.fillStyle = "#0F172A";
      ctx.font = "900 64px monospace";
      ctx.fillText(couponCode, 540, boxY + 122);

      ctx.fillStyle = "#475569";
      ctx.font = "600 25px sans-serif";
      let nextY = boxY + 215;
      if (couponRules) {
        nextY = wrapCanvasText(ctx, `Regras: ${couponRules}`, 540, nextY, 820, 32) + 40;
      }

      ctx.fillStyle = "#0A4D9C";
      ctx.font = "700 24px sans-serif";
      ctx.fillText(
        "Apresente este cupom no WhatsApp ou no balcão da empresa",
        540,
        nextY
      );

      const badgeY = Math.min(865, nextY + 32);
      ctx.fillStyle = "#FEF2F2";
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(140, badgeY, 800, 52, 16);
      } else {
        ctx.rect(140, badgeY, 800, 52);
      }
      ctx.fill();

      ctx.fillStyle = "#B91C1C";
      ctx.font = "800 22px sans-serif";
      ctx.fillText(
        `⏳ VÁLIDO POR 24H • Expira em ${formatDateTimePtBr(expire24h)}`,
        540,
        badgeY + 34
      );

      ctx.fillStyle = "#94A3B8";
      ctx.font = "600 21px sans-serif";
      ctx.fillText("Guia Comercial de Caldas Novas - GO", 540, 968);

      const fileName = `cupom-${couponCode.toLowerCase()}-${
        biz.slug || "caldas-novas-online"
      }.png`;

      const blob: Blob | null = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png", 0.95)
      );

      if (!blob) {
        setCouponPreviewImage({
          url: canvas.toDataURL("image/png"),
          code: couponCode,
          bizName: biz.name,
        });
        return;
      }

      const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
      const isInAppWebView = /Instagram|FBAN|FBAV|WhatsApp/i.test(ua);
      const isIOS = /iPad|iPhone|iPod/i.test(ua);

      if (
        (isInAppWebView || isIOS) &&
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function"
      ) {
        try {
          const imageFile = new File([blob], fileName, { type: "image/png" });
          if (navigator.canShare({ files: [imageFile] })) {
            await navigator.share({
              files: [imageFile],
              title: `Cupom ${couponCode} • ${biz.name}`,
              text: `Cupom ${couponCode} (${couponTitle}) - ${biz.name} no Caldas Novas Online`,
            });
            return;
          }
        } catch {
          // Segue para download direto
        }
      }

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = fileName;
      link.rel = "noopener";
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (isInAppWebView) {
        setCouponPreviewImage({
          url: blobUrl,
          code: couponCode,
          bizName: biz.name,
        });
      } else {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      }
    } catch (err) {
      console.error("Erro ao gerar imagem do cupom:", err);
      alert("Não foi possível baixar automaticamente. Use o botão 'Usar no WhatsApp'.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar
        vipGroupUrl={initialSettings.vipGroupUrl}
        masterWhatsApp={initialSettings.masterWhatsApp}
      />

      {/* CABEÇALHO HERO DA CENTRAL DE CUPONS */}
      <section className="bg-gradient-to-b from-[#0A4D9C] via-[#0d5bb8] to-[#f4f6f9] pt-5 pb-7 px-4">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold px-3.5 py-2 rounded-full transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Guia
            </Link>

            <span className="inline-flex items-center gap-1.5 bg-[#FFB800] text-slate-950 text-[11px] font-black uppercase px-3 py-1 rounded-full shadow-xs">
              <Ticket className="w-3.5 h-3.5" /> {filteredCoupons.length}{" "}
              {filteredCoupons.length === 1 ? "Cupom Ativo" : "Cupons Ativos"}
            </span>
          </div>

          <div className="text-center max-w-2xl mx-auto">
            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
              Cupons de Desconto em{" "}
              <span className="text-[#FFB800]">Caldas Novas</span>
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 mt-1.5 font-medium">
              Baixe o cartão do cupom direto no celular ou chame a empresa no WhatsApp para resgatar seu desconto.
            </p>
          </div>

          {/* Barra de Busca + Filtros Rápidos */}
          <div className="max-w-3xl mx-auto space-y-3">
            <div className="bg-white rounded-2xl p-1.5 shadow-xl flex items-center gap-1.5 sm:gap-2 border border-blue-200/50">
              <Search className="w-5 h-5 text-slate-400 ml-2.5 sm:ml-3 shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar cupom por empresa, pizza, hotel, código..."
                className="w-full min-w-0 flex-1 py-2.5 px-1 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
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
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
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
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-5xl w-full mx-auto px-4 space-y-5 flex-1 pb-12">
        {/* PÍLULAS DE FILTRO POR CATEGORIA */}
        {activeCouponCategories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`text-xs font-extrabold px-4 py-2 rounded-full border transition whitespace-nowrap cursor-pointer ${
                selectedCategory === "all"
                  ? "bg-[#0A4D9C] text-white border-[#0A4D9C] shadow-xs"
                  : "bg-white hover:bg-blue-50 text-slate-700 border-slate-200"
              }`}
            >
              Todos os Cupons ({businesses.length})
            </button>

            {activeCouponCategories.map((cat) => {
              const catSlug = cat.slug || cat.id;
              const isSelected = selectedCategory === catSlug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setSelectedCategory(isSelected ? "all" : catSlug)
                  }
                  className={`text-xs font-extrabold px-4 py-2 rounded-full border transition whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? "bg-[#0A4D9C] text-white border-[#0A4D9C] shadow-xs"
                      : "bg-white hover:bg-blue-50 text-[#0A4D9C] border-slate-200"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}

        {/* LISTAGEM DE TICKETS DE CUPONS */}
        {filteredCoupons.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 shadow-sm space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-orange-100 text-[#FF7A00] flex items-center justify-center mx-auto">
              <Ticket className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-black text-slate-900">
              Nenhum cupom encontrado neste filtro
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Tente limpar a busca ou selecionar outra categoria acima para ver todas as ofertas disponíveis.
            </p>
            {(searchTerm || selectedCategory !== "all" || onlyOpenNow) && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCategory("all");
                  setOnlyOpenNow(false);
                }}
                className="bg-[#0A4D9C] text-white font-extrabold text-xs px-5 py-2.5 rounded-xl cursor-pointer"
              >
                Mostrar Todos os Cupons
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCoupons.map((biz) => {
              const couponCode = (biz.coupon?.code || "DESCONTO").toUpperCase();
              const couponTitle = biz.coupon?.title || "Desconto Exclusivo";
              const couponRules = biz.coupon?.rules || "";
              const badge = extractDiscountBadge(couponTitle);

              const hasSquareLogo = Boolean(biz.logoUrl && biz.logoUrl.trim());
              const optimizedLogo = optimizeCloudinaryUrl(
                hasSquareLogo
                  ? biz.logoUrl!
                  : biz.showcaseUrl || biz.gallery?.[0] || ""
              );

              const cleanPhone = (biz.whatsapp || "").replace(/\D/g, "");
              const waPhone = cleanPhone.startsWith("55")
                ? cleanPhone
                : `55${cleanPhone}`;

              const expires24h = new Date(Date.now() + 24 * 60 * 60 * 1000);
              const waMessage = `Olá! Vi o cupom *${couponCode}* (${couponTitle}) da *${biz.name}* na Central de Cupons do *Caldas Novas Online* (válido até ${formatDateTimePtBr(
                expires24h
              )}) e quero resgatar!`;
              const waUrl = cleanPhone
                ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMessage)}`
                : "#";

              const catLabel =
                categoryNamesMap[biz.category] || biz.subcategory || "";

              return (
                <article
                  key={biz.id}
                  className="bg-white rounded-3xl border border-slate-200/90 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col sm:flex-row relative"
                >
                  {/* LADO ESQUERDO: DADOS DA EMPRESA + OFERTA */}
                  <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between space-y-3">
                    <div className="space-y-2.5">
                      {/* Cabeçalho da Empresa */}
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/empresa/${biz.slug || biz.id}`}
                          className="shrink-0"
                        >
                          {optimizedLogo ? (
                            <img
                              src={optimizedLogo}
                              alt={biz.name}
                              loading="lazy"
                              decoding="async"
                              className={
                                hasSquareLogo
                                  ? "w-12 h-12 rounded-2xl object-cover border border-slate-200 bg-white"
                                  : "w-[72px] h-12 rounded-xl object-contain border border-slate-200 bg-white p-0.5"
                              }
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0A4D9C] flex items-center justify-center border border-blue-100">
                              <Building2 className="w-6 h-6" />
                            </div>
                          )}
                        </Link>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {biz.isVerified !== false && (
                              <span className="inline-flex items-center gap-1 bg-[#1877F2]/10 text-[#1877F2] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                                <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                                Verificada
                              </span>
                            )}

                            {biz.openStatus.hasSchedule &&
                              (biz.openStatus.isOpen ? (
                                <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  Aberta
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                                  Fechada
                                </span>
                              ))}
                          </div>

                          <Link
                            href={`/empresa/${biz.slug || biz.id}`}
                            className="block text-sm sm:text-base font-black text-slate-900 hover:text-[#0A4D9C] truncate mt-0.5"
                          >
                            {biz.name}
                          </Link>

                          <p className="text-[11px] text-slate-500 truncate">
                            {catLabel}
                            {biz.showAddressOnSite !== false && biz.neighborhood
                              ? ` • ${biz.neighborhood}`
                              : ""}
                            {typeof biz.distanceKm === "number"
                              ? ` • ${biz.distanceKm.toFixed(1)} km`
                              : ""}
                          </p>
                        </div>
                      </div>

                      {/* Título da Oferta e Regras */}
                      <div className="pt-1">
                        <h2 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                          {couponTitle}
                        </h2>
                        {couponRules && (
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                            {couponRules}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Rodapé Esquerdo: Código Copiável + Ver Página */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(biz.id, couponCode)}
                        className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 font-mono font-black text-xs px-3 py-1.5 rounded-xl border border-dashed border-slate-400 transition cursor-pointer"
                        title="Copiar código do cupom"
                      >
                        {copiedId === biz.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700 font-sans">
                              Copiado!
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#FF7A00]" />
                            <span>{couponCode}</span>
                          </>
                        )}
                      </button>

                      <Link
                        href={`/empresa/${biz.slug || biz.id}`}
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0A4D9C] hover:underline"
                      >
                        Ver Empresa <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>

                  {/* DIVISÓRIA PICOTADA DE TICKET */}
                  <div className="relative flex sm:flex-col items-center justify-between border-t-2 sm:border-t-0 sm:border-l-2 border-dashed border-slate-200">
                    <span className="w-5 h-5 rounded-full bg-slate-50 border border-slate-200 -ml-2.5 -mt-2.5 sm:-ml-2.5 sm:-mt-2.5 shrink-0" />
                    <span className="w-5 h-5 rounded-full bg-slate-50 border border-slate-200 -mr-2.5 -mt-2.5 sm:mr-0 sm:-ml-2.5 sm:-mb-2.5 shrink-0" />
                  </div>

                  {/* LADO DIREITO: FUNDO CLARO + DESTAQUE NO DESCONTO E BOTÕES */}
                  <div className="sm:w-44 bg-slate-50/80 p-4 flex flex-row sm:flex-col items-center justify-between sm:justify-center text-center gap-3 shrink-0">
                    <div className="text-left sm:text-center">
                      <span className="inline-block bg-orange-50 text-[#FF7A00] border border-orange-200/80 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full">
                        Válido 24h
                      </span>
                      <p className="text-2xl sm:text-3xl font-black text-[#0A4D9C] leading-none mt-1.5 tracking-tight">
                        {badge.main}
                      </p>
                      <p className="text-[10px] font-extrabold uppercase text-slate-500 mt-1">
                        {badge.sub}
                      </p>
                    </div>

                    <div className="flex flex-col gap-1.5 w-auto sm:w-full shrink-0">
                      <button
                        type="button"
                        disabled={downloadingId === biz.id}
                        onClick={() => handleDownloadCouponPng(biz)}
                        className="bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[11px] px-3 py-2.5 rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                      >
                        {downloadingId === biz.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFB800]" />
                        ) : (
                          <Download className="w-3.5 h-3.5 text-[#FFB800]" />
                        )}
                        <span>
                          {downloadingId === biz.id ? "Gerando..." : "Baixar Cupom"}
                        </span>
                      </button>

                      {cleanPhone && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleTrackWhatsappClick(biz.id)}
                          className="bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-[11px] px-3 py-2 rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5 fill-white" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* CHAMADA PARA LOJISTAS CADASTRAREM CUPOM */}
        <div className="bg-gradient-to-r from-[#0A4D9C] to-[#062F63] text-white rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1">
            <p className="text-xs font-black uppercase text-[#FFB800] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Tem uma empresa em Caldas Novas?
            </p>
            <h3 className="text-base sm:text-lg font-black">
              Coloque o cupom da sua empresa nesta vitrine!
            </h3>
            <p className="text-xs text-blue-100">
              Atraia turistas e moradores oferecendo cupons exclusivos direto no WhatsApp.
            </p>
          </div>

          <Link
            href="/planos"
            className="bg-[#FF7A00] hover:bg-orange-500 text-slate-950 font-extrabold text-xs px-5 py-3 rounded-xl shrink-0 text-center shadow-sm transition"
          >
            Ver Planos com Cupom
          </Link>
        </div>
      </main>

      {/* MODAL FALLBACK PARA INSTAGRAM/WHATSAPP WEBVIEW */}
      {couponPreviewImage && (
        <div
          onClick={() => {
            if (couponPreviewImage.url.startsWith("blob:")) {
              URL.revokeObjectURL(couponPreviewImage.url);
            }
            setCouponPreviewImage(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col items-center justify-center p-4 gap-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-4 shadow-2xl space-y-3 text-center"
          >
            <p className="text-xs font-extrabold text-slate-800">
              📲 Pressione e segure a imagem abaixo para salvar o cupom{" "}
              <strong>{couponPreviewImage.code}</strong> na sua Galeria:
            </p>
            <img
              src={couponPreviewImage.url}
              alt={`Cupom ${couponPreviewImage.code}`}
              className="w-full rounded-2xl border border-slate-200 shadow-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (couponPreviewImage.url.startsWith("blob:")) {
                  URL.revokeObjectURL(couponPreviewImage.url);
                }
                setCouponPreviewImage(null);
              }}
              className="w-full bg-[#0A4D9C] text-white font-extrabold text-xs py-3 rounded-xl cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      <Footer settings={initialSettings} />
    </div>
  );
}
