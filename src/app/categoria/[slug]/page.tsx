import {
  getPublicApprovedCardBusinesses,
  getPublicBannersByPlacement,
  getPublicCategories,
  getPublicSettings,
} from "@/lib/publicData";
import { CategoryClient } from "@/components/CategoryClient";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

const LEGACY_SLUG_ALIASES: Record<string, string[]> = {
  "onde-comer": ["onde-comer", "alimentacao", "onde comer"],
  "onde-ficar": ["onde-ficar", "onde ficar", "hospedagem", "hoteis"],
  turismo: ["turismo", "lazer", "turismo e parques", "turismo & parques"],
  experiencias: ["experiencias", "experiencia"],
  imoveis: ["imoveis", "imóveis"],
  saude: ["saude", "saúde", "beleza", "saude e bem-estar", "saúde & bem-estar"],
  "reforma-construcao": [
    "reforma-construcao",
    "construcao",
    "construção",
    "casa e reforma",
    "casa & reforma",
  ],
  "energia-solar": ["energia-solar", "energia solar"],
  "ar-condicionado": ["ar-condicionado", "ar condicionado"],
  "automotivo-mobilidade": [
    "automotivo-mobilidade",
    "automotivo",
    "automotivo e mobilidade",
    "automotivo & mobilidade",
  ],
  "servicos-profissionais": [
    "servicos-profissionais",
    "serviços profissionais",
    "servicos",
    "serviços",
    "comercio",
    "comércio",
    "profissionais e servicos",
    "profissionais & serviços",
  ],
};

function normalizeToken(value: string): string {
  return String(value || "")
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isExperienceSlug(slugValue: string): boolean {
  const clean = normalizeToken(slugValue);
  return clean === "experiencias" || clean === "experiencia";
}

export default async function CategoryPage({ params }: PageProps) {
  const { slug } = await params;
  const cleanSlug = normalizeToken(String(slug || ""));
  const rawAliases = LEGACY_SLUG_ALIASES[cleanSlug] || [cleanSlug];
  const normalizedTargetSlugs = new Set(
    rawAliases.map((item) => normalizeToken(item)).filter(Boolean)
  );

  const [allBusinesses, banners, categories, settings] = await Promise.all([
    getPublicApprovedCardBusinesses(),
    getPublicBannersByPlacement(cleanSlug),
    getPublicCategories(),
    getPublicSettings(),
  ]);

  const currentCategory = categories.find(
    (c) =>
      normalizeToken(c.slug || "") === cleanSlug ||
      normalizeToken(c.id || "") === cleanSlug
  );

  if (currentCategory) {
    if (currentCategory.slug) {
      normalizedTargetSlugs.add(normalizeToken(currentCategory.slug));
    }
    if (currentCategory.id) {
      normalizedTargetSlugs.add(normalizeToken(currentCategory.id));
    }
    if (currentCategory.name) {
      normalizedTargetSlugs.add(normalizeToken(currentCategory.name));
    }
  }

  const categoryNamesMap: Record<string, string> = {};
  categories.forEach((c) => {
    if (c.slug) categoryNamesMap[c.slug] = c.name;
    if (c.id) categoryNamesMap[c.id] = c.name;
  });

  const filteredBusinesses = allBusinesses.filter((biz) => {
    if (biz.isApproved === false) {
      return false;
    }

    // Regra exclusiva Rota Além das Águas: categoria Experiências só exibe empresas aprovadas no Master
    if (isExperienceSlug(cleanSlug) && biz.isExperienceApproved !== true) {
      return false;
    }

    const primaryNorm = normalizeToken(biz.category || "");
    const matchesPrimary =
      Boolean(primaryNorm) && normalizedTargetSlugs.has(primaryNorm);

    const matchesExtra =
      Array.isArray(biz.categories) &&
      biz.categories.some((c) => {
        const extraNorm = normalizeToken(c || "");
        return Boolean(extraNorm) && normalizedTargetSlugs.has(extraNorm);
      });

    return matchesPrimary || matchesExtra;
  });

  return (
    <CategoryClient
      slug={cleanSlug}
      initialCategory={currentCategory}
      initialBusinesses={filteredBusinesses}
      initialBanners={banners}
      initialSettings={settings}
      categoryNamesMap={categoryNamesMap}
    />
  );
}
