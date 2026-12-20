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
  minimal?: boolean;
}

export function Footer({
  settings,
  vipGroupUrl,
  masterWhatsApp,
  minimal = false,
}: FooterProps) {
  const [showVipModal, setShowVipModal] = useState(false);
  const [showAdvertiseModal, setShowAdvertiseModal] = useState(false);
  const [showUtilitiesModal, setShowUtilitiesModal] = useState(false);
  const [utilities, setUtilities] = useState<UtilityDoc[]>(DEFAULT_UTILITIES);

  const cfg: SiteSettings = {
    ...DEFAULT_SITE_SETTINGS,
    ...(settings || {}),
    ...(vipGroupUrl ? { vipGroupUrl } : {}),
    ...(masterWhatsApp ? { masterWhatsApp } : {}),
  };

  useEffect(() => {
    if (minimal) return;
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
  }, [minimal]);

  const cleanMasterPhone = (cfg.masterWhatsApp || "5564993049090").replace(
    /\D/g,
    ""
  );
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
      <footer className="mt-10 space-y-5 pb-8">
        {!minimal && (
          <div className="max-w-6xl mx-auto px-4 space-y-3">
            {/* LINHA COMPACTA: GRUPO VIP + ANUNCIE (LADO A LADO NO PC, EMPILHADOS NO CELULAR) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* FAIXA 1: GRUPO VIP DE OFERTAS */}
              <div className="rounded-2xl bg-white border border-orange-200/90 p-4 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-center sm:text-left">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FF7A00] to-[#FFB800] text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
                    <Flame className="w-5 h-5 fill-slate-950" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Grupo VIP de Ofertas
                    </h3>
                    <p className="text-xs text-slate-500">
                      Cupons secretos e ofertas relâmpago no WhatsApp
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowVipModal(true)}
                  className="bg-[#FF7A00] hover:bg-orange-600 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 w-full sm:w-auto"
                >
                  <Gift className="w-4 h-4" />
                  Participar Grátis
                </button>
              </div>

              {/* FAIXA 2: ANUNCIE SUA EMPRESA */}
              <div className="rounded-2xl bg-white border border-blue-200/90 p-4 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-center sm:text-left">
                  <div className="w-10 h-10 rounded-xl bg-[#0A4D9C] text-[#FFB800] flex items-center justify-center shrink-0 shadow-xs">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Anuncie sua Empresa
                    </h3>
                    <p className="text-xs text-slate-500">
                      Plano grátis ou destaque para milhares de clientes
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAdvertiseModal(true)}
                  className="bg-[#0A4D9C] hover:bg-[#062F63] text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 w-full sm:w-auto"
                >
                  <Sparkles className="w-4 h-4 text-[#FFB800]" />
                  Quero Anunciar
                </button>
              </div>
            </div>

            {/* FAIXA 3: UTILIDADES PÚBLICAS & TELEFONES ÚTEIS */}
            <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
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
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl shadow-xs inline-flex items-center gap-2 transition cursor-pointer shrink-0 w-full sm:w-auto justify-center"
              >
                <PhoneCall className="w-4 h-4" />
                Ver Telefones Úteis ({utilities.length})
              </button>
            </div>
          </div>
        )}

        {/* RODAPÉ INSTITUCIONAL COM ACESSO MASTER DISCRETO */}
        <div className="max-w-6xl mx-auto px-4 pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p className="font-semibold text-center sm:text-left">
            © {new Date().getFullYear()} Caldas Novas Online • O Guia Comercial de Caldas Novas - GO
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            {!minimal && (
              <button
                type="button"
                onClick={() => setShowUtilitiesModal(true)}
                className="hover:text-indigo-600 font-semibold cursor-pointer"
              >
                Utilidades Públicas
              </button>
            )}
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

      {/* POP-UP: GRUPO VIP DE OFERTAS */}
      {showVipModal && (
        <div
          onClick={() => setShowVipModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-orange-200/80 overflow-hidden"
          >
            <div className="bg-gradient-to-r from-[#FF7A00] via-orange-500 to-[#FFB800] p-5 flex items-start justify-between gap-3 text-slate-950">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 bg-slate-950 text-[#FFB800] text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                    <Flame className="w-3 h-3 fill-[#FFB800]" />
                    {cfg.vipGroupBadge}
                  </span>
                  <span className="text-[10px] font-extrabold bg-white/80 text-slate-900 px-2 py-0.5 rounded-full">
                    Acesso Gratuito • Sem spam
                  </span>
                </div>
                <h3 className="text-xl font-black leading-tight">
                  {cfg.vipGroupTitle}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setShowVipModal(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-full bg-slate-950/15 hover:bg-slate-950/25 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed">
                {cfg.vipGroupSubtitle}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="bg-orange-50/70 border border-orange-200/80 rounded-xl px-3 py-2.5 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#FF7A00] shrink-0" />
                  <span className="text-[11px] font-bold text-slate-800">
                    Pizzarias & Delivery
                  </span>
                </div>
                <div className="bg-orange-50/70 border border-orange-200/80 rounded-xl px-3 py-2.5 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#FF7A00] shrink-0" />
                  <span className="text-[11px] font-bold text-slate-800">
                    Hotéis & Parques
                  </span>
                </div>
                <div className="bg-orange-50/70 border border-orange-200/80 rounded-xl px-3 py-2.5 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#FF7A00] shrink-0" />
                  <span className="text-[11px] font-bold text-slate-800">
                    Lojas & Serviços
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-orange-900 bg-amber-50 border border-amber-200/80 rounded-xl px-3.5 py-2.5">
                <Ticket className="w-4 h-4 text-[#FF7A00] shrink-0" />
                <span>Descontos exclusivos de até 50% OFF liberados primeiro no grupo</span>
              </div>

              <a
                href={resolveVipHref()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowVipModal(false)}
                className="w-full bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-sm px-6 py-3.5 rounded-2xl shadow-md inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-5 h-5 fill-white" />
                {cfg.vipGroupButtonText}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* POP-UP: ANUNCIE NO CALDAS NOVAS ONLINE */}
      {showAdvertiseModal && (
        <div
          onClick={() => setShowAdvertiseModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-blue-200/80 overflow-hidden"
          >
            <div className="bg-gradient-to-r from-[#0A4D9C] to-[#062F63] p-5 flex items-start justify-between gap-3 text-white">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 text-[#FFB800] flex items-center justify-center shrink-0 mt-0.5">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 bg-white/15 text-[#FFB800] text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full">
                    <Sparkles className="w-3 h-3" /> Para Empresas e Profissionais
                  </span>
                  <h3 className="text-lg font-black uppercase leading-tight">
                    {cfg.advertiseTitle}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvertiseModal(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {cfg.advertiseSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-700">
                <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
                  <Star className="w-3.5 h-3.5 text-[#FFB800] fill-[#FFB800]" /> Plano Grátis ou VIP
                </span>
                <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
                  <MessageCircle className="w-3.5 h-3.5 text-[#1DB954]" /> Clientes direto no Zap
                </span>
              </div>

              <div className="space-y-2.5 pt-1">
                {isExternalRegister ? (
                  <a
                    href={cfg.advertiseRegisterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowAdvertiseModal(false)}
                    className="w-full bg-[#0A4D9C] hover:bg-[#062F63] text-white font-extrabold text-sm px-6 py-3.5 rounded-xl shadow inline-flex items-center justify-center gap-2 transition"
                  >
                    {cfg.advertiseRegisterText}
                    <ArrowRight className="w-4 h-4" />
                  </a>
                ) : (
                  <Link
                    href={cfg.advertiseRegisterUrl || "/painel-empresa"}
                    onClick={() => setShowAdvertiseModal(false)}
                    className="w-full bg-[#0A4D9C] hover:bg-[#062F63] text-white font-extrabold text-sm px-6 py-3.5 rounded-xl shadow inline-flex items-center justify-center gap-2 transition"
                  >
                    {cfg.advertiseRegisterText}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}

                <a
                  href={advertiseWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowAdvertiseModal(false)}
                  className="w-full bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-sm px-6 py-3.5 rounded-xl shadow inline-flex items-center justify-center gap-2 transition"
                >
                  <MessageCircle className="w-4 h-4 fill-white" />
                  {cfg.advertiseWhatsappText}
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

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
