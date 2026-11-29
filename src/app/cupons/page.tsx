import type { Metadata } from "next";
import {
  getPublicApprovedCardBusinesses,
  getPublicCategories,
  getPublicSettings,
} from "@/lib/publicData";
import { CouponsClient } from "@/components/CouponsClient";
import { Business } from "@/types";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Cupons de Desconto em Caldas Novas | Caldas Novas Online",
  description:
    "Resgate cupons de desconto exclusivos em restaurantes, hotéis, parques, passeios e lojas de Caldas Novas - GO. Baixe o cupom ou use direto no WhatsApp.",
};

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

export default async function CouponsPage() {
  const [allBusinesses, categories, settings] = await Promise.all([
    getPublicApprovedCardBusinesses(),
    getPublicCategories(),
    getPublicSettings(),
  ]);

  const couponBusinesses = allBusinesses.filter(
    (biz) =>
      biz.coupon?.active === true &&
      Boolean(biz.coupon?.title || biz.coupon?.code) &&
      isBusinessCouponEligible(biz)
  );

  return (
    <CouponsClient
      initialBusinesses={couponBusinesses}
      initialCategories={categories}
      initialSettings={settings}
    />
  );
}
