"use client";

import { useState, useEffect } from "react";
import { doc, updateDoc, increment } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Business } from "@/types";
import {
  Ticket,
  Copy,
  Check,
  Download,
  MessageCircle,
  Loader2,
  Clock,
  X,
} from "lucide-react";

interface CouponModalProps {
  business: Business;
  isOpen: boolean;
  onClose: () => void;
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

export function CouponModal({ business, isOpen, onClose }: CouponModalProps) {
  const [issuedAt, setIssuedAt] = useState<Date | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIssuedAt(new Date());
      setCopied(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const couponCode = (business.coupon?.code || "DESCONTO").toUpperCase();
  const couponTitle = business.coupon?.title || "Desconto Especial";
  const couponRules = business.coupon?.rules || "";

  const cleanPhone = (business.whatsapp || "").replace(/\D/g, "");
  const waPhone = cleanPhone.startsWith("55") ? cleanPhone : `55${cleanPhone}`;

  const nowDate = issuedAt || new Date();
  const issuedDateTimeText = formatDateTimePtBr(nowDate);

  const fullCouponMessage = `Olá! Estou no guia *Caldas Novas Online* vendo a empresa *${business.name}* e quero utilizar o cupom *${couponCode}* (${couponTitle}), emitido em ${issuedDateTimeText} (válido por 24h). Como devo proceder?`;

  const couponWaUrl = cleanPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(fullCouponMessage)}`
    : "#";

  const handleTrackWhatsappClick = () => {
    if (!business.id || business.isApproved === false) return;
    updateDoc(doc(db, "businesses", business.id), {
      whatsappClicks: increment(1),
    }).catch(() => {});
  };

  const handleCopyCouponMessage = async () => {
    try {
      await navigator.clipboard.writeText(fullCouponMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 3500);
    } catch {
      alert(fullCouponMessage);
    }
  };

  const buildCouponCanvas = (): HTMLCanvasElement | null => {
    const emitNow = new Date();
    setIssuedAt(emitNow);

    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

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
    const afterNameY = wrapCanvasText(ctx, business.name, 540, 280, 820, 56);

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
      ctx.roundRect(130, badgeY, 820, 52, 16);
    } else {
      ctx.rect(130, badgeY, 820, 52);
    }
    ctx.fill();

    ctx.fillStyle = "#B91C1C";
    ctx.font = "800 22px sans-serif";
    ctx.fillText(
      `📅 Emitido em ${formatDateTimePtBr(emitNow)} • Válido por 24h`,
      540,
      badgeY + 34
    );

    ctx.fillStyle = "#94A3B8";
    ctx.font = "600 21px sans-serif";
    ctx.fillText("Guia Comercial de Caldas Novas - GO", 540, 968);

    return canvas;
  };

  const handleDownloadCouponImage = async () => {
    if (downloading) return;
    setDownloading(true);

    try {
      const canvas = buildCouponCanvas();
      if (!canvas) return;

      const fileName = `cupom-${couponCode.toLowerCase()}-${
        business.slug || "caldas-novas-online"
      }.png`;

      const blob: Blob | null = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png", 0.95)
      );

      if (!blob) {
        setPreviewImage(canvas.toDataURL("image/png"));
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
              title: `Cupom ${couponCode} • ${business.name}`,
              text: fullCouponMessage,
            });
            return;
          }
        } catch {
          // Segue para download/visualização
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
        setPreviewImage(blobUrl);
      } else {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      }
    } catch (err) {
      console.error("Erro ao gerar imagem do cupom:", err);
      alert(
        "Não foi possível baixar automaticamente. Use o botão 'Copiar Cupom' ou 'Enviar no WhatsApp'."
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-md rounded-3xl bg-gradient-to-br from-[#FF7A00] via-orange-500 to-[#FFB800] p-6 shadow-2xl text-slate-950 space-y-4"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar cupom"
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-slate-950/15 hover:bg-slate-950/25 text-slate-950 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3 pr-6">
            <div className="w-12 h-12 rounded-2xl bg-slate-950 text-[#FFB800] flex items-center justify-center shrink-0">
              <Ticket className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-block bg-slate-950/15 text-slate-950 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                  Cupom Exclusivo
                </span>
                <span className="inline-flex items-center gap-1 bg-slate-950 text-[#FFB800] text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                  <Clock className="w-3 h-3" /> Válido por 24h
                </span>
              </div>
              <p className="text-xs font-extrabold text-slate-900/80">
                {business.name}
              </p>
            </div>
          </div>

          <div className="bg-white/95 rounded-2xl p-4 text-center space-y-2 shadow-sm">
            <h3 className="text-xl font-black text-slate-900 leading-tight">
              {couponTitle}
            </h3>

            <div className="border-2 border-dashed border-[#FF7A00] bg-orange-50/70 rounded-xl py-2.5 px-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-orange-800">
                Código do Cupom
              </p>
              <p className="text-2xl font-black font-mono text-slate-950 tracking-wider">
                {couponCode}
              </p>
            </div>

            {couponRules && (
              <p className="text-xs font-semibold text-slate-600">
                {couponRules}
              </p>
            )}

            <p className="text-[11px] font-semibold text-slate-500">
              Emitido em {issuedDateTimeText} • válido por 24h
            </p>
          </div>

          <div className="space-y-2">
            {cleanPhone && (
              <a
                href={couponWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleTrackWhatsappClick}
                className="w-full bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-sm py-3.5 px-4 rounded-xl shadow inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4 fill-white shrink-0" />
                <span className="truncate">
                  Enviar para o WhatsApp da {business.name}
                </span>
              </a>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyCouponMessage}
                className="w-full bg-slate-950 hover:bg-slate-900 text-white font-extrabold text-xs py-3 px-3 rounded-xl shadow inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#FFB800]" />
                    Copiar Cupom
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadCouponImage}
                className="w-full bg-white/95 hover:bg-white text-slate-950 font-extrabold text-xs py-3 px-3 rounded-xl shadow inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {downloading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#0A4D9C]" />
                ) : (
                  <Download className="w-4 h-4 text-[#0A4D9C]" />
                )}
                {downloading ? "Gerando..." : "Baixar Imagem"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Fallback para Instagram / WhatsApp salvarem a imagem */}
      {previewImage && (
        <div
          onClick={() => {
            if (previewImage.startsWith("blob:")) {
              URL.revokeObjectURL(previewImage);
            }
            setPreviewImage(null);
          }}
          className="fixed inset-0 z-[60] bg-slate-950/90 flex flex-col items-center justify-center p-4 gap-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-4 shadow-2xl space-y-3 text-center"
          >
            <p className="text-xs font-extrabold text-slate-800">
              📲 Pressione e segure a imagem abaixo para salvar na Galeria do seu celular:
            </p>
            <img
              src={previewImage}
              alt={`Cupom ${couponCode}`}
              className="w-full rounded-2xl border border-slate-200 shadow-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (previewImage.startsWith("blob:")) {
                  URL.revokeObjectURL(previewImage);
                }
                setPreviewImage(null);
              }}
              className="w-full bg-[#0A4D9C] text-white font-extrabold text-xs py-3 rounded-xl cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
