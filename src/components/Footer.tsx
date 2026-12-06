"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  Flame,
  Megaphone,
  MessageCircle,
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  PhoneCall,
  X,
  Ticket,
  Sparkles,
  CheckCircle2,
  Star,
  Gift,
} from "lucide-react";
import { SiteSettings, UtilityDoc } from "@/types";
import { DEFAULT_SITE_SETTINGS, DEFAULT_UTILITIES } from "@/lib/constants";
import { CategoryIcon } from "@/components/CategoryIcon";

interface FooterProps {
  settings?: Partial<SiteSettings>;
  vipGroupUrl?: string;
  masterWhatsApp?: string;
}

export function Footer({ settings, vipGroupUrl, masterWhatsApp }: FooterProps) {
  const [showUtilitiesModal, setShowUtilitiesModal] = useState(false);
  const [utilities, setUtilities] = useState<UtilityDoc[]>(DEFAULT_UTILITIES);

  const cfg: SiteSettings = {
    ...DEFAULT_SITE_SETTINGS,
    ...(settings || {}),
    ...(vipGroupUrl ? { vipGroupUrl } : {}),
    ...(masterWhatsApp ? { masterWhatsApp } : {}),
  };

  useEffect(() => {
    let isMounted = true;
    async function loadUtilities() {
      try {
        const snapUtils = await getDocs(collection(db, "utilities"));
        if (!snapUtils.empty && isMounted) {
          const list = snapUtils.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<UtilityDoc, "id">) }))
            .filter((u) => u.active !== false)
            .sort((a, b) => (a.order || 0) - (b.order || 0));
          if (list.length > 0) {
            setUtilities(list);
          }
        }
      } catch (err) {
        console.error("Erro ao carregar utilidades no rodapé:", err);
      }
    }
    loadUtilities();
    return () => {
      isMounted = false;
    };
  }, []);

  const cleanMasterPhone = (cfg.masterWhatsApp || "5564993049090").replace(/\D/g, "");
  const advertiseWaUrl = `https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
    cfg.advertiseWhatsappMessage || ""
  )}`;

  const resolveVipHref = () => {
    const raw = (cfg.vipGroupUrl || "").trim();
    if (!raw || raw === "https://chat.whatsapp.com/") {
      return `https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
        cfg.vipGroupMessage || ""
      )}`;
    }
    if (/^\d+$/.test(raw.replace(/\D/g, "")) && !raw.startsWith("http")) {
      return `https://wa.me/${raw.replace(/\D/g, "")}?text=${encodeURIComponent(
        cfg.vipGroupMessage || ""
      )}`;
    }
    return raw;
  };

  const isExternalRegister = (cfg.advertiseRegisterUrl || "").startsWith("http");

  return (
    <>
      <footer className="mt-12 space-y-6 pb-8">
        <div className="max-w-6xl mx-auto px-4 space-y-5">
          {/* BANNER 1: CLUBE EXCLUSIVO / GRUPO VIP (VITRINE ILUMINADA COM CUPONS) */}
          <div className="rounded-3xl bg-white border border-emerald-200/90 shadow-md overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Coluna Esquerda: Vitrine Iluminada de Cupons VIP */}
            <div className="lg:col-span-4 relative bg-gradient-to-br from-[#059669] via-[#10B981] to-[#047857] p-6 flex flex-col justify-between overflow-hidden text-white">
              {/* Brilhos decorativos */}
              <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-[#FFB800]/30 blur-2xl pointer-events-none" />
              <div className="absolute -bottom-10 -left-10 w-36 h-36 rounded-full bg-white/20 blur-xl pointer-events-none" />

              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-xs text-white text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border border-white/25">
                  <Gift className="w-3.5 h-3.5 text-[#FFB800]" />
                  Acesso Gratuito
                </span>
                <span className="w-9 h-9 rounded-full bg-white text-[#1DB954] flex items-center justify-center shadow-md">
                  <MessageCircle className="w-5 h-5 fill-[#1DB954]" />
                </span>
              </div>

              {/* Card visual de Cupom em destaque */}
              <div className="relative z-10 my-4 bg-white text-slate-900 rounded-2xl p-4 shadow-xl border-2 border-[#FFB800] transform -rotate-1">
                <div className="flex items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-2.5 mb-2.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                    CUPOM VIP DO DIA
                  </span>
                  <span className="text-xs font-black text-[#FF7A00]">
                    ATÉ 50% OFF
                  </span>
                </div>
                <p className="text-sm font-black text-slate-900 leading-snug">
                  Descontos exclusivos em Caldas Novas
                </p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                  Liberados primeiro para membros do grupo
                </p>
              </div>

              <div className="relative z-10 flex items-center gap-2 text-xs font-extrabold text-emerald-50">
                <Ticket className="w-4 h-4 text-[#FFB800] shrink-0" />
                <span>Ofertas Relâmpago Todo Dia no WhatsApp</span>
              </div>
            </div>

            {/* Coluna Direita: Conteúdo e Botão */}
            <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-5 bg-gradient-to-br from-white via-emerald-50/30 to-emerald-100/35">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 bg-slate-950 text-[#FFB800] text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full shadow-2xs">
                    <Flame className="w-3.5 h-3.5 fill-[#FFB800]" />
                    {cfg.vipGroupBadge}
                  </span>
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-full">
                    Vagas abertas • Sem spam
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                  {cfg.vipGroupTitle}
                </h2>

                <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed">
                  {cfg.vipGroupSubtitle}
                </p>

                {/* Mini-cards de vantagens */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <div className="bg-white border border-emerald-200/80 rounded-xl px-3 py-2 flex items-center gap-2 shadow-2xs">
                    <CheckCircle2 className="w-4 h-4 text-[#1DB954] shrink-0" />
                    <span className="text-[11px] font-bold text-slate-800">
                      Pizzarias & Delivery
                    </span>
                  </div>
                  <div className="bg-white border border-emerald-200/80 rounded-xl px-3 py-2 flex items-center gap-2 shadow-2xs">
                    <CheckCircle2 className="w-4 h-4 text-[#1DB954] shrink-0" />
                    <span className="text-[11px] font-bold text-slate-800">
                      Hotéis & Parques
                    </span>
                  </div>
                  <div className="bg-white border border-emerald-200/80 rounded-xl px-3 py-2 flex items-center gap-2 shadow-2xs">
                    <CheckCircle2 className="w-4 h-4 text-[#1DB954] shrink-0" />
                    <span className="text-[11px] font-bold text-slate-800">
                      Lojas & Serviços
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-emerald-200/60">
                <p className="text-[11px] font-semibold text-slate-500">
                  Toque no botão ao lado para entrar agora na comunidade oficial:
                </p>

                <a
                  href={resolveVipHref()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#1DB954] hover:bg-[#18a349] active:scale-[0.98] text-white font-extrabold text-xs sm:text-sm px-6 py-3.5 rounded-2xl shadow-md inline-flex items-center justify-center gap-2.5 transition shrink-0"
                >
                  <MessageCircle className="w-5 h-5 fill-white" />
                  {cfg.vipGroupButtonText}
                </a>
              </div>
            </div>
          </div>

          {/* BANNER 2: ANUNCIE NO CALDAS NOVAS ONLINE */}
          <div className="rounded-3xl bg-gradient-to-r from-[#0A4D9C] via-[#0b56b0] to-[#062F63] p-6 sm:p-8 shadow-md flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 text-white relative overflow-hidden">
            <div className="flex items-start gap-4 max-w-2xl relative z-10">
              <div className="w-13 h-13 rounded-2xl bg-white/12 border border-white/15 text-[#FFB800] flex items-center justify-center shrink-0 mt-0.5 shadow-inner">
                <Megaphone className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 bg-white/12 text-[#FFB800] text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                  <Sparkles className="w-3 h-3" /> Para Empresas e Profissionais
                </span>

                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight leading-tight">
                  {cfg.advertiseTitle}
                </h2>

                <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
                  {cfg.advertiseSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold text-blue-100">
                  <span className="inline-flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-lg">
                    <Star className="w-3 h-3 text-[#FFB800] fill-[#FFB800]" /> Plano Grátis ou VIP
                  </span>
                  <span className="inline-flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-lg">
                    <MessageCircle className="w-3 h-3 text-[#1DB954]" /> Clientes direto no Zap
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 w-full lg:w-auto shrink-0 relative z-10">
              {isExternalRegister ? (
                <a
                  href={cfg.advertiseRegisterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-white hover:bg-blue-50 text-[#0A4D9C] font-extrabold text-xs sm:text-sm px-6 py-3.5 rounded-xl shadow inline-flex items-center justify-center gap-2 transition"
                >
                  {cfg.advertiseRegisterText}
                  <ArrowRight className="w-4 h-4" />
                </a>
              ) : (
                <Link
                  href={cfg.advertiseRegisterUrl || "/painel-empresa"}
                  className="bg-white hover:bg-blue-50 text-[#0A4D9C] font-extrabold text-xs sm:text-sm px-6 py-3.5 rounded-xl shadow inline-flex items-center justify-center gap-2 transition"
                >
                  {cfg.advertiseRegisterText}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}

              <a
                href={advertiseWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-xs sm:text-sm px-6 py-3.5 rounded-xl shadow inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4 fill-white" />
                {cfg.advertiseWhatsappText}
              </a>
            </div>
          </div>

          {/* FAIXA DE UTILIDADES PÚBLICAS & TELEFONES ÚTEIS */}
          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  {cfg.utilitiesTitle || "Utilidades Públicas & Emergências"}
                </h3>
                <p className="text-xs text-slate-500">
                  Polícia Militar, Bombeiros, SAMU, UPA, Prefeitura, Saneamento e Energia em Caldas Novas
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowUtilitiesModal(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs px-5 py-3 rounded-xl shadow-xs inline-flex items-center gap-2 transition cursor-pointer shrink-0 w-full sm:w-auto justify-center"
            >
              <PhoneCall className="w-4 h-4" />
              Ver Telefones Úteis ({utilities.length})
            </button>
          </div>
        </div>

        {/* RODAPÉ INSTITUCIONAL COM ACESSO MASTER DISCRETO */}
        <div className="max-w-6xl mx-auto px-4 pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p className="font-semibold text-center sm:text-left">
            © {new Date().getFullYear()} Caldas Novas Online • O Guia Comercial de Caldas Novas - GO
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setShowUtilitiesModal(true)}
              className="hover:text-indigo-600 font-semibold cursor-pointer"
            >
              Utilidades Públicas
            </button>
            <Link href="/planos" className="hover:text-[#0A4D9C] font-semibold">
              Planos e Anúncios
            </Link>
            <Link href="/painel-empresa" className="hover:text-[#0A4D9C] font-semibold">
              Área do Lojista
            </Link>
            <Link
              href="/master"
              title="Acesso Administrativo"
              aria-label="Acesso Administrativo"
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg transition"
            >
              <ShieldCheck className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </footer>

      {/* POP-UP COMPLETO DE UTILIDADES PÚBLICAS */}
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
                    {cfg.utilitiesTitle || "Utilidades Públicas"}
                  </h3>
                  <p className="text-xs text-blue-100">
                    {cfg.utilitiesSubtitle ||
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
              {utilities.map((util) => (
                <a
                  key={util.id}
                  href={`tel:${util.number.replace(/\D/g, "")}`}
                  className="bg-slate-50 hover:bg-blue-50/70 border border-slate-200/80 hover:border-[#0A4D9C]/40 rounded-2xl p-3.5 flex flex-col items-center text-center shadow-2xs transition group"
                >
                  <div
                    className={`w-11 h-11 rounded-xl ${util.color} text-white flex items-center justify-center mb-2 shadow-sm group-hover:scale-105 transition-transform`}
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
    </>
  );
}

export default Footer;
