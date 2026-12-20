"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut,
  User,
} from "firebase/auth";
import {
  collection,
  getDocs,
  query,
  where,
  doc,
  setDoc,
  updateDoc,
  getDoc,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { compressAndUploadImage } from "@/lib/cloudinary";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PLANS,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_BUSINESS_HOURS,
  WEEK_DAYS,
} from "@/lib/constants";
import {
  Business,
  BusinessHours,
  CategoryDoc,
  DayKey,
  PlanDoc,
  SiteSettings,
} from "@/types";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  Store,
  Upload,
  Loader2,
  LogOut,
  Save,
  Trash2,
  MapPin,
  Ticket,
  Youtube,
  Image as ImageIcon,
  ExternalLink,
  Eye,
  EyeOff,
  MessageCircle,
  Lock,
  Building2,
  ShieldCheck,
  Clock,
  CheckCircle2,
  X,
  Sparkles,
  Star,
  Megaphone,
  FileEdit,
  Copy,
  Check,
  Plus,
  FolderKanban,
  Edit3,
  Compass,
  ArrowLeft,
  ArrowRight,
  Layers,
  Globe,
  AlertTriangle,
  UserPlus,
} from "lucide-react";

const MASTER_EMAIL = "caldasonline10@gmail.com";
const LEGACY_DEFAULT_DESCRIPTION =
  "Bem-vindo à nossa empresa no Caldas Novas Online!";

const COUPON_EXAMPLES = [
  "5% OFF no Pix",
  "10% de desconto na 1ª compra",
  "1 refrigerante grátis",
  "Avaliação / Orçamento grátis",
];

type ExtendedBusinessDoc = Business & {
  id: string;
  cep?: string;
  city?: string;
  googleMapsUrl?: string;
  showAddressOnSite?: boolean;
  allowExternalLinks?: boolean;
  acceptedTerms?: boolean;
  showProfileButton?: boolean;
  ownerName?: string;
};

type ExtendedPlanDoc = PlanDoc & {
  priceDisplay?: string;
};

type FormStepTab = "info" | "hours" | "media" | "finish";

function isExperienceSlug(slugOrId: string): boolean {
  const clean = (slugOrId || "").toLowerCase().trim();
  return clean === "experiencias" || clean === "experiencia";
}

function createSlug(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function formatCep(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length > 5) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return digits;
}

function isValidVideoUrl(url: string): boolean {
  if (!url.trim()) return true;
  const trimmed = url.trim();
  const isYoutube = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+$/i.test(
    trimmed
  );
  const isInstagram =
    /^(https?:\/\/)?(www\.)?instagram\.com\/(reel|reels|p|tv)\/[^/?#]+/i.test(
      trimmed
    );
  return isYoutube || isInstagram;
}

function formatPlanPrice(plan: ExtendedPlanDoc): string {
  if (!plan.price || plan.price <= 0) return "Grátis";
  if (plan.priceDisplay && plan.priceDisplay.trim()) {
    const raw = plan.priceDisplay.trim();
    return raw.startsWith("R$") ? raw : `R$ ${raw}`;
  }
  if (Number.isInteger(plan.price)) {
    return `R$ ${plan.price.toLocaleString("pt-BR")}`;
  }
  return plan.price.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result as T;
}

function formatDatePtBrShort(timestamp: number): string {
  const d = new Date(timestamp);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function BusinessDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const adminEditId = (searchParams.get("adminEdit") || "").trim();

  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "register" | "forgot">(
    "login"
  );

  // Login / Recuperar Senha
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Cadastro Rápido (Plano Grátis)
  const [regCompanyName, setRegCompanyName] = useState("");
  const [regWhatsapp, setRegWhatsapp] = useState("");
  const [regCategory, setRegCategory] = useState("");
  const [regOwnerName, setRegOwnerName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Aba principal (Editar Página vs Planos & Visibilidade) e Etapa interna da Ficha
  const [panelTab, setPanelTab] = useState<"edit" | "plans">("edit");
  const [formStep, setFormStep] = useState<FormStepTab>("info");
  const [forceFullEditor, setForceFullEditor] = useState(false);
  const categorySelectRef = useRef<HTMLSelectElement | null>(null);

  const [categories, setCategories] = useState<CategoryDoc[]>(DEFAULT_CATEGORIES);
  const [plans, setPlans] = useState<ExtendedPlanDoc[]>(DEFAULT_PLANS);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  // Lista de todas as empresas/anúncios vinculados a esta conta
  const [userBusinesses, setUserBusinesses] = useState<ExtendedBusinessDoc[]>([]);
  const [isCreatingNewAd, setIsCreatingNewAd] = useState(false);

  const [businessId, setBusinessId] = useState<string | null>(null);
  const [businessOwnerId, setBusinessOwnerId] = useState<string>("");
  const [ownerName, setOwnerName] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingCep, setLoadingCep] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingExitAction, setPendingExitAction] = useState<
    (() => void) | null
  >(null);

  // Status de aprovação, Plano e Pop-ups
  const [isApproved, setIsApproved] = useState(false);
  const [isExperienceApproved, setIsExperienceApproved] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [planId, setPlanId] = useState("");
  const [planName, setPlanName] = useState("");
  const [showCouponOnCard, setShowCouponOnCard] = useState<boolean | undefined>(
    undefined
  );
  const [showProfileButton, setShowProfileButton] = useState<
    boolean | undefined
  >(undefined);
  const [freePlanValidUntil, setFreePlanValidUntil] = useState(0);
  const [allowExternalLinks, setAllowExternalLinks] = useState<
    boolean | undefined
  >(undefined);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalStep, setApprovalStep] = useState<"initial" | "next">("initial");
  const [fastTrackClicked, setFastTrackClicked] = useState(false);
  const [showExperienceModal, setShowExperienceModal] = useState(false);
  const [showSavedSuccessModal, setShowSavedSuccessModal] = useState(false);
  const [showCouponUpgradeModal, setShowCouponUpgradeModal] = useState(false);
  const [showNoCouponConfirmModal, setShowNoCouponConfirmModal] =
    useState(false);
  const [showCategoryRequiredModal, setShowCategoryRequiredModal] =
    useState(false);
  const [highlightCategoryError, setHighlightCategoryError] = useState(false);

  // Alerta de campos/imagens obrigatórios ausentes ao tentar salvar
  const [missingRequirements, setMissingRequirements] = useState<
    { label: string; step: FormStepTab }[]
  >([]);

  // Campos da Empresa / Anúncio ativo
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const [isEditingExtraCategories, setIsEditingExtraCategories] = useState(false);
  const [hasUnsavedCategoryChanges, setHasUnsavedCategoryChanges] = useState(false);
  const [subcategory, setSubcategory] = useState("");
  const [description, setDescription] = useState("");
  const [cep, setCep] = useState("");
  const [city, setCity] = useState("Caldas Novas - GO");
  const [neighborhood, setNeighborhood] = useState("");
  const [address, setAddress] = useState("");
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");
  const [showAddressOnSite, setShowAddressOnSite] = useState(true);
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [website, setWebsite] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [showcaseUrl, setShowcaseUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [gallery, setGallery] = useState<string[]>([]);

  // Horário de Funcionamento
  const [businessHours, setBusinessHours] = useState<BusinessHours>(
    DEFAULT_BUSINESS_HOURS
  );

  // Limites controlados pelo Master / Plano
  const [maxCategories, setMaxCategories] = useState(1);
  const [maxPhotos, setMaxPhotos] = useState(0);
  const [maxVideos, setMaxVideos] = useState(0);
  const [viewsCount, setViewsCount] = useState(0);
  const [whatsappClicks, setWhatsappClicks] = useState(0);

  // Vídeos YouTube / Instagram (Exclusivo Assinantes)
  const [youtubeHorizontal, setYoutubeHorizontal] = useState("");
  const [youtubeVertical1, setYoutubeVertical1] = useState("");
  const [youtubeVertical2, setYoutubeVertical2] = useState("");
  const [youtubeVertical3, setYoutubeVertical3] = useState("");

  // Cupom
  const [couponActive, setCouponActive] = useState(false);
  const [couponTitle, setCouponTitle] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponRules, setCouponRules] = useState("");

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingShowcase, setUploadingShowcase] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);

  const isMasterUser =
    Boolean(user) && (user?.email || "").toLowerCase() === MASTER_EMAIL;
  const isAdminSupportMode = Boolean(isMasterUser && adminEditId);

  const freePlanDoc = plans.find((p) => p.id === "gratis");
  const freePlanMaxPhotos = freePlanDoc?.maxPhotos ?? 0;

  const matchedPlanDoc =
    plans.find((p) => p.id === planId) ||
    (planName.trim()
      ? plans.find(
          (p) => p.name.toLowerCase().trim() === planName.toLowerCase().trim()
        )
      : undefined);

  useEffect(() => {
    if (isCreatingNewAd) return;
    if (matchedPlanDoc && typeof matchedPlanDoc.maxPhotos === "number") {
      setMaxPhotos(matchedPlanDoc.maxPhotos);
    }
  }, [matchedPlanDoc, isCreatingNewAd]);

  const isExplicitlyFree =
    planId === "gratis" ||
    planId === "free" ||
    (matchedPlanDoc ? (matchedPlanDoc.price ?? 0) <= 0 : false);

  const currentPlanLabel =
    planName.trim() ||
    matchedPlanDoc?.name ||
    (maxVideos > 0 || maxCategories > 1 || maxPhotos > 6 || isFeatured
      ? "Plano Personalizado"
      : "Grátis");

  // Modo simplificado: ativado para empresas do Plano Grátis sem botão de perfil (novas),
  // desde que não esteja em modo suporte Master nem tenha clicado em "Abrir edição completa".
  const isSimpleFreeMode =
    !isAdminSupportMode &&
    !forceFullEditor &&
    isExplicitlyFree &&
    showProfileButton === false;

  // No novo modelo, o cupom é permitido também no Plano Grátis (só bloqueado se Master setar false)
  const canUseCoupon = showCouponOnCard !== false;

  const hasPaidTier =
    !isExplicitlyFree &&
    ((Boolean(planId) && planId !== "gratis" && planId !== "free") ||
      maxPhotos > Math.max(6, freePlanMaxPhotos) ||
      maxVideos > 0 ||
      maxCategories > 1 ||
      isFeatured);

  const canShowExternalLinks =
    typeof allowExternalLinks === "boolean" ? allowExternalLinks : hasPaidTier;

  // Bloqueia fechamento de aba/janela no navegador se houver alterações não salvas
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue =
        "Você fez alterações que ainda não foram salvas. Precisa salvar as alterações antes de sair.";
      return e.returnValue;
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const runGuardedExit = (action: () => void) => {
    if (hasUnsavedChanges) {
      setPendingExitAction(() => action);
      return;
    }
    action();
  };

  function applyBusinessToForm(data: ExtendedBusinessDoc) {
    setIsCreatingNewAd(false);
    setForceFullEditor(false);
    setBusinessId(data.id);
    setBusinessOwnerId(data.ownerId || "");
    setOwnerName(data.ownerName || "");
    setName(data.name || "");

    const primaryCat = (data.category || "").trim();
    const allowedCats = Math.max(1, data.maxCategories ?? 1);
    const savedExtras = Array.isArray(data.categories)
      ? Array.from(new Set(data.categories.filter((c) => c && c !== primaryCat)))
      : [];
    const clippedExtras = savedExtras.slice(0, Math.max(0, allowedCats - 1));

    setCategory(primaryCat);
    setHighlightCategoryError(false);
    setMaxCategories(allowedCats);
    setExtraCategories(clippedExtras);
    setIsEditingExtraCategories(clippedExtras.length === 0);
    setHasUnsavedCategoryChanges(false);

    setSubcategory(data.subcategory || "");
    const rawDesc = (data.description || "").trim();
    setDescription(rawDesc === LEGACY_DEFAULT_DESCRIPTION ? "" : rawDesc);
    setCep(formatCep(data.cep || ""));
    setCity(data.city || "Caldas Novas - GO");
    setNeighborhood(data.neighborhood || "");
    setAddress(data.address || "");
    setGoogleMapsUrl(data.googleMapsUrl || "");
    setShowAddressOnSite(data.showAddressOnSite !== false);
    setWhatsapp((data.whatsapp || "").replace(/\D/g, ""));
    setInstagram(data.instagram || "");
    setWebsite(data.website || "");
    setLogoUrl(data.logoUrl || "");
    setShowcaseUrl(data.showcaseUrl || "");
    setCoverUrl(data.coverUrl || "");
    setGallery(data.gallery || []);

    const linkedPlan =
      plans.find((p) => p.id === data.planId) ||
      (data.planName
        ? plans.find(
            (p) => p.name.toLowerCase().trim() === data.planName!.toLowerCase().trim()
          )
        : undefined);

    const effectiveMaxPhotos =
      linkedPlan && typeof linkedPlan.maxPhotos === "number"
        ? linkedPlan.maxPhotos
        : data.maxPhotos ?? 0;

    setMaxPhotos(effectiveMaxPhotos);
    setMaxVideos(data.maxVideos ?? 0);
    setIsApproved(Boolean(data.isApproved));
    setIsExperienceApproved(Boolean(data.isExperienceApproved));
    setIsFeatured(Boolean(data.isFeatured));
    setPlanId(data.planId || "");
    setPlanName(data.planName || "");
    setShowCouponOnCard(
      typeof data.showCouponOnCard === "boolean"
        ? data.showCouponOnCard
        : undefined
    );
    setShowProfileButton(
      typeof data.showProfileButton === "boolean"
        ? data.showProfileButton
        : undefined
    );
    setFreePlanValidUntil(Number(data.freePlanValidUntil) || 0);
    setAllowExternalLinks(
      typeof data.allowExternalLinks === "boolean"
        ? data.allowExternalLinks
        : undefined
    );
    setAcceptedTerms(Boolean(data.acceptedTerms ?? data.isApproved));
    setViewsCount(data.viewsCount || 0);
    setWhatsappClicks(data.whatsappClicks || 0);

    if (data.businessHours) {
      setBusinessHours({
        enabled: Boolean(data.businessHours.enabled),
        is24h: Boolean(data.businessHours.is24h),
        days: {
          ...DEFAULT_BUSINESS_HOURS.days,
          ...(data.businessHours.days || {}),
        },
      });
    } else {
      setBusinessHours(DEFAULT_BUSINESS_HOURS);
    }

    setYoutubeHorizontal(data.youtubeHorizontal || "");
    const verts = data.youtubeVerticals || [];
    setYoutubeVertical1(verts[0] || "");
    setYoutubeVertical2(verts[1] || "");
    setYoutubeVertical3(verts[2] || "");

    setCouponActive(Boolean(data.coupon?.active));
    setCouponTitle(data.coupon?.title || "");
    setCouponCode(data.coupon?.code || "");
    setCouponRules(data.coupon?.rules || "");
    setHasUnsavedChanges(false);
  }

  function handleStartNewAd() {
    setIsCreatingNewAd(true);
    setForceFullEditor(false);
    setPanelTab("edit");
    setFormStep("info");
    setBusinessId(null);
    setBusinessOwnerId(user?.uid || "");
    setOwnerName("");
    setName("");
    setCategory("");
    setHighlightCategoryError(false);
    setExtraCategories([]);
    setIsEditingExtraCategories(true);
    setHasUnsavedCategoryChanges(false);
    setMaxCategories(1);
    setSubcategory("");
    setDescription("");
    setCep("");
    setCity("Caldas Novas - GO");
    setNeighborhood("");
    setAddress("");
    setGoogleMapsUrl("");
    setShowAddressOnSite(true);
    setWhatsapp("");
    setInstagram("");
    setWebsite("");
    setLogoUrl("");
    setShowcaseUrl("");
    setCoverUrl("");
    setGallery([]);
    setBusinessHours(DEFAULT_BUSINESS_HOURS);
    setMaxPhotos(freePlanMaxPhotos);
    setMaxVideos(0);
    setIsApproved(false);
    setIsExperienceApproved(false);
    setIsFeatured(false);
    setPlanId("gratis");
    setPlanName("Grátis");
    setShowCouponOnCard(true);
    setShowProfileButton(false);
    setFreePlanValidUntil(0);
    setAllowExternalLinks(false);
    setAcceptedTerms(false);
    setViewsCount(0);
    setWhatsappClicks(0);
    setYoutubeHorizontal("");
    setYoutubeVertical1("");
    setYoutubeVertical2("");
    setYoutubeVertical3("");
    setCouponActive(false);
    setCouponTitle("");
    setCouponCode("");
    setCouponRules("");
    setHasUnsavedChanges(false);
  }

  useEffect(() => {
    async function loadShared() {
      try {
        const snapCats = await getDocs(collection(db, "categories"));
        if (!snapCats.empty) {
          const list = snapCats.docs
            .map((d) => ({
              ...(d.data() as Omit<CategoryDoc, "id">),
              id: d.id,
              slug: (d.data() as CategoryDoc).slug || d.id,
            }))
            .filter((c) => c.active !== false && (c.slug || c.id) !== "utilidades")
            .sort((a, b) => (a.order || 0) - (b.order || 0));
          if (list.length > 0) setCategories(list);
        }

        const snapPlans = await getDocs(collection(db, "plans"));
        if (!snapPlans.empty) {
          const firestorePlansMap = new Map<string, ExtendedPlanDoc>();
          snapPlans.docs.forEach((d) => {
            firestorePlansMap.set(d.id, {
              id: d.id,
              ...(d.data() as Omit<ExtendedPlanDoc, "id">),
            });
          });

          const mergedPlansMap = new Map<string, ExtendedPlanDoc>();
          DEFAULT_PLANS.forEach((def) => {
            mergedPlansMap.set(def.id, firestorePlansMap.get(def.id) || def);
          });
          firestorePlansMap.forEach((val, key) => {
            if (!mergedPlansMap.has(key)) {
              mergedPlansMap.set(key, val);
            }
          });

          const activePlans = Array.from(mergedPlansMap.values())
            .filter((p) => p.active !== false)
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          if (activePlans.length > 0) setPlans(activePlans);
        }

        const snapSet = await getDoc(doc(db, "settings", "global"));
        if (snapSet.exists()) {
          setSettings((prev) => ({
            ...prev,
            ...(snapSet.data() as Partial<SiteSettings>),
          }));
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadShared();

    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const isMaster =
          (currentUser.email || "").toLowerCase() === MASTER_EMAIL;
        if (isMaster && adminEditId) {
          await loadAdminTargetBusiness(adminEditId);
        } else {
          await loadUserBusinesses(currentUser.uid);
        }
      } else {
        setUserBusinesses([]);
        setBusinessId(null);
        setBusinessOwnerId("");
      }
      setLoadingAuth(false);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminEditId]);

  async function loadAdminTargetBusiness(targetDocId: string) {
    try {
      const targetSnap = await getDoc(doc(db, "businesses", targetDocId));
      if (!targetSnap.exists()) {
        alert("Empresa não encontrada para edição.");
        return;
      }

      const targetData: ExtendedBusinessDoc = {
        ...(targetSnap.data() as Omit<ExtendedBusinessDoc, "id">),
        id: targetSnap.id,
      };

      if (targetData.ownerId) {
        const q = query(
          collection(db, "businesses"),
          where("ownerId", "==", targetData.ownerId)
        );
        const snap = await getDocs(q);
        const list: ExtendedBusinessDoc[] = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<ExtendedBusinessDoc, "id">),
            id: d.id,
          }))
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

        setUserBusinesses(list.length > 0 ? list : [targetData]);
      } else {
        setUserBusinesses([targetData]);
      }

      applyBusinessToForm(targetData);
    } catch (err) {
      console.error("Erro ao carregar empresa no modo suporte Master:", err);
    }
  }

  async function loadUserBusinesses(uid: string, preferredSelectId?: string) {
    try {
      const q = query(collection(db, "businesses"), where("ownerId", "==", uid));
      const snap = await getDocs(q);
      const list: ExtendedBusinessDoc[] = snap.docs
        .map((d) => ({
          ...(d.data() as Omit<ExtendedBusinessDoc, "id">),
          id: d.id,
        }))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

      setUserBusinesses(list);

      if (list.length > 0) {
        const selected =
          (preferredSelectId && list.find((item) => item.id === preferredSelectId)) ||
          list[0];
        applyBusinessToForm(selected);
      } else {
        handleStartNewAd();
      }
    } catch (err) {
      console.error("Erro ao carregar empresas da conta:", err);
    }
  }

  const handlePrimaryCategoryChange = (newPrimarySlug: string) => {
    setHasUnsavedChanges(true);
    setCategory(newPrimarySlug);
    if (newPrimarySlug) {
      setHighlightCategoryError(false);
    }
    setExtraCategories((prev) => prev.filter((c) => c !== newPrimarySlug));
    setHasUnsavedCategoryChanges(true);

    if (newPrimarySlug && isExperienceSlug(newPrimarySlug) && !isExperienceApproved) {
      setShowExperienceModal(true);
    }
  };

  const handleToggleExtraCategory = (catSlug: string) => {
    const maxExtrasAllowed = Math.max(0, maxCategories - 1);
    if (maxExtrasAllowed <= 0) return;

    if (extraCategories.includes(catSlug)) {
      setHasUnsavedChanges(true);
      setHasUnsavedCategoryChanges(true);
      setExtraCategories((prev) => prev.filter((c) => c !== catSlug));
      return;
    }

    if (extraCategories.length >= maxExtrasAllowed) {
      alert(
        `Seu plano atual permite escolher até ${maxCategories} categorias no total (1 principal + ${maxExtrasAllowed} extra${
          maxExtrasAllowed > 1 ? "s" : ""
        }).`
      );
      return;
    }

    setHasUnsavedChanges(true);
    setHasUnsavedCategoryChanges(true);
    setExtraCategories((prev) => [...prev, catSlug]);

    if (isExperienceSlug(catSlug) && !isExperienceApproved) {
      setShowExperienceModal(true);
    }
  };

  const handleToggleCouponCheckbox = (checked: boolean) => {
    if (!canUseCoupon) {
      setShowCouponUpgradeModal(true);
      return;
    }
    setHasUnsavedChanges(true);
    setCouponActive(checked);
  };

  const getCategoryNameBySlug = (slugOrId: string) => {
    const found = categories.find(
      (c) => (c.slug || c.id) === slugOrId || c.id === slugOrId
    );
    return found?.name || slugOrId;
  };

  const handleCepChange = async (rawValue: string) => {
    setHasUnsavedChanges(true);
    const formatted = formatCep(rawValue);
    setCep(formatted);

    const cleanCep = formatted.replace(/\D/g, "");
    if (cleanCep.length === 8) {
      setLoadingCep(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
        const data = await res.json();
        if (!data.erro) {
          if (data.localidade) {
            setCity(data.uf ? `${data.localidade} - ${data.uf}` : data.localidade);
          }
          if (data.bairro) setNeighborhood(data.bairro);
          if (data.logradouro && !address.trim()) {
            setAddress(`${data.logradouro}, `);
          }
        }
      } catch {
        console.error("Erro ao buscar CEP");
      } finally {
        setLoadingCep(false);
      }
    }
  };

  const handleUpdateDaySchedule = (
    dayKey: DayKey,
    field: "open" | "start" | "end",
    value: boolean | string
  ) => {
    setHasUnsavedChanges(true);
    setBusinessHours((prev) => ({
      ...prev,
      days: {
        ...prev.days,
        [dayKey]: {
          ...prev.days[dayKey],
          [field]: value,
        },
      },
    }));
  };

  const handleCopyMondayToWeekdays = () => {
    setHasUnsavedChanges(true);
    const monday = businessHours.days.seg;
    setBusinessHours((prev) => ({
      ...prev,
      days: {
        ...prev.days,
        ter: { ...monday },
        qua: { ...monday },
        qui: { ...monday },
        sex: { ...monday },
      },
    }));
  };

  const handleLoginOrForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSuccess("");
    setSubmittingAuth(true);

    try {
      if (authMode === "forgot") {
        await sendPasswordResetEmail(auth, email.trim());
        setAuthSuccess(
          "E-mail de recuperação enviado! Verifique sua caixa de entrada."
        );
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch {
      if (authMode === "forgot") {
        setAuthError(
          "Não foi possível enviar o e-mail. Verifique se o endereço está correto."
        );
      } else {
        setAuthError("E-mail ou senha incorretos.");
      }
    } finally {
      setSubmittingAuth(false);
    }
  };

  // CADASTRO RÁPIDO DO PLANO GRÁTIS (CRIA CONTA + EMPRESA JÁ SALVA E CAI NO MODO SIMPLES)
  const handleQuickRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSuccess("");

    const cleanCompany = regCompanyName.trim();
    const cleanWa = regWhatsapp.replace(/\D/g, "");
    const cleanCat = regCategory.trim();
    const cleanOwner = regOwnerName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPass = regPassword.trim();

    if (!cleanCompany) {
      setAuthError("Informe o nome da sua empresa.");
      return;
    }
    if (cleanWa.length < 10) {
      setAuthError("Informe um WhatsApp válido com DDD (somente números).");
      return;
    }
    if (!cleanCat) {
      setAuthError("Escolha o segmento / categoria da sua empresa.");
      return;
    }
    if (!cleanOwner) {
      setAuthError("Informe o seu nome.");
      return;
    }
    if (!cleanEmail || cleanPass.length < 6) {
      setAuthError(
        "Informe um e-mail válido e uma senha com pelo menos 6 caracteres."
      );
      return;
    }

    setSubmittingAuth(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        cleanEmail,
        cleanPass
      );
      const uid = cred.user.uid;
      const slug = `${createSlug(cleanCompany)}-${uid.slice(0, 5)}`;

      const newBusinessDoc: ExtendedBusinessDoc = {
        id: slug,
        ownerId: uid,
        ownerName: cleanOwner,
        name: cleanCompany,
        slug,
        category: cleanCat,
        categories: [cleanCat],
        subcategory: "",
        description: "",
        neighborhood: "",
        address: "",
        city: "Caldas Novas - GO",
        lat: null,
        lng: null,
        whatsapp: cleanWa,
        logoUrl: "",
        showcaseUrl: "",
        coverUrl: "",
        gallery: [],
        businessHours: DEFAULT_BUSINESS_HOURS,
        planId: "gratis",
        planName: "Grátis",
        maxCategories: 1,
        maxPhotos: freePlanMaxPhotos,
        maxVideos: 0,
        showCouponOnCard: true,
        showProfileButton: false,
        allowExternalLinks: false,
        freePlanDays: 0,
        freePlanValidUntil: 0,
        isVerified: true,
        isExperienceApproved: false,
        isFeatured: false,
        isApproved: false,
        viewsCount: 0,
        whatsappClicks: 0,
        createdAt: Date.now(),
      };

      await setDoc(doc(db, "businesses", slug), newBusinessDoc);
      setUserBusinesses([newBusinessDoc]);
      applyBusinessToForm(newBusinessDoc);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/email-already-in-use") {
        setAuthError(
          "Este e-mail já está cadastrado. Clique em 'Já tenho conta' para entrar."
        );
      } else if (code === "auth/invalid-email") {
        setAuthError("O formato do e-mail informado é inválido.");
      } else {
        setAuthError("Não foi possível concluir o cadastro agora. Tente novamente.");
      }
    } finally {
      setSubmittingAuth(false);
    }
  };

  const persistImageImmediatelyIfExisting = async (
    field: "logoUrl" | "showcaseUrl" | "coverUrl" | "gallery",
    value: string | string[]
  ) => {
    if (!businessId || isCreatingNewAd) return;
    try {
      await updateDoc(doc(db, "businesses", businessId), {
        [field]: value,
      });
      setUserBusinesses((prev) =>
        prev.map((item) =>
          item.id === businessId ? { ...item, [field]: value } : item
        )
      );
      setHasUnsavedChanges(false);
    } catch (err) {
      console.error("Erro ao gravar imagem automaticamente:", err);
    }
  };

  const handleUploadSingle = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "logo" | "showcase" | "cover"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setHasUnsavedChanges(true);
    if (target === "logo") setUploadingLogo(true);
    else if (target === "showcase") setUploadingShowcase(true);
    else setUploadingCover(true);

    try {
      const url = await compressAndUploadImage(file);
      if (target === "logo") {
        setLogoUrl(url);
        await persistImageImmediatelyIfExisting("logoUrl", url);
      } else if (target === "showcase") {
        setShowcaseUrl(url);
        await persistImageImmediatelyIfExisting("showcaseUrl", url);
      } else {
        setCoverUrl(url);
        await persistImageImmediatelyIfExisting("coverUrl", url);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao enviar imagem.");
    } finally {
      if (target === "logo") setUploadingLogo(false);
      else if (target === "showcase") setUploadingShowcase(false);
      else setUploadingCover(false);
      e.target.value = "";
    }
  };

  const handleUploadGalleryPhoto = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (gallery.length >= maxPhotos) {
      alert(`Você atingiu o limite de ${maxPhotos} fotos do seu plano.`);
      e.target.value = "";
      return;
    }

    setHasUnsavedChanges(true);
    setUploadingGallery(true);
    try {
      const url = await compressAndUploadImage(file);
      const nextGallery = [...gallery, url];
      setGallery(nextGallery);
      await persistImageImmediatelyIfExisting("gallery", nextGallery);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao enviar foto.");
    } finally {
      setUploadingGallery(false);
      e.target.value = "";
    }
  };

  const handleRemoveGalleryPhoto = async (idx: number) => {
    setHasUnsavedChanges(true);
    const nextGallery = gallery.filter((_, i) => i !== idx);
    setGallery(nextGallery);
    await persistImageImmediatelyIfExisting("gallery", nextGallery);
  };

  const collectMissingItems = (): { label: string; step: FormStepTab }[] => {
    const missing: { label: string; step: FormStepTab }[] = [];

    if (!name.trim()) {
      missing.push({ label: "Nome da Empresa", step: "info" });
    }
    if (!category.trim()) {
      missing.push({
        label: "Segmento / Categoria Principal (obrigatório)",
        step: "info",
      });
    }
    if (!whatsapp.trim() || whatsapp.replace(/\D/g, "").length < 10) {
      missing.push({
        label: "WhatsApp com DDD (10 ou 11 dígitos)",
        step: "info",
      });
    }
    if (!neighborhood.trim()) {
      missing.push({ label: "Bairro", step: "info" });
    }
    if (!address.trim()) {
      missing.push({ label: "Endereço Completo", step: "info" });
    }
    if (!description.trim()) {
      missing.push({
        label: "Descrição dos Serviços / Produtos",
        step: "info",
      });
    }
    if (!logoUrl.trim()) {
      missing.push({
        label: "1. Logomarca Quadrada (1:1)",
        step: "media",
      });
    }
    if (!showcaseUrl.trim()) {
      missing.push({
        label: "2. Foto Vitrine / Card (3:2)",
        step: "media",
      });
    }
    if (!coverUrl.trim()) {
      missing.push({
        label: "3. Banner Capa do Topo (3:1)",
        step: "media",
      });
    }
    if (!acceptedTerms && !isMasterUser) {
      missing.push({
        label: "Aceite das Regras e Termo de Responsabilidade",
        step: "finish",
      });
    }

    return missing;
  };

  const executeSaveBusiness = async (afterSaveAction?: () => void) => {
    if (!user) return;

    const cleanWa = whatsapp.replace(/\D/g, "");
    if (!cleanWa || cleanWa.length < 10) {
      alert("O campo WhatsApp com DDD é obrigatório para salvar o anúncio.");
      return;
    }

    if (!isSimpleFreeMode) {
      const allVideoInputs = [
        youtubeHorizontal,
        youtubeVertical1,
        youtubeVertical2,
        youtubeVertical3,
      ];
      for (const link of allVideoInputs) {
        if (!isValidVideoUrl(link)) {
          alert(
            "Atenção: Aceitamos links do YouTube (youtube.com, youtu.be) ou Instagram (reel, p, tv)."
          );
          setFormStep("media");
          return;
        }
      }
    }

    setSaving(true);
    try {
      const allowedVerticalCount = Math.max(0, maxVideos - 1);
      const verticalVideos = [youtubeVertical1, youtubeVertical2, youtubeVertical3]
        .map((v) => v.trim())
        .filter(Boolean)
        .slice(0, allowedVerticalCount);

      const finalMaxPhotos = Math.max(0, Number(maxPhotos) || 0);
      const finalMaxCategories = Math.max(1, maxCategories || 1);
      const allSelectedCategories = category.trim()
        ? Array.from(
            new Set([
              category.trim(),
              ...extraCategories
                .filter((c) => c && c !== category.trim())
                .slice(0, Math.max(0, finalMaxCategories - 1)),
            ])
          )
        : [];

      const hasSelectedExperience = allSelectedCategories.some((c) =>
        isExperienceSlug(c)
      );
      const nextExperienceApproved = hasSelectedExperience
        ? Boolean(isExperienceApproved)
        : false;

      const hasCouponContent = Boolean(couponTitle.trim() || couponCode.trim());
      const finalCouponActive = canUseCoupon && hasCouponContent ? couponActive : false;

      const effectiveOwnerId = businessOwnerId || user.uid;

      const cleanHours: BusinessHours = {
        enabled: Boolean(businessHours?.enabled),
        is24h: Boolean(businessHours?.is24h),
        days: {
          dom: {
            open: Boolean(businessHours?.days?.dom?.open),
            start: businessHours?.days?.dom?.start || "08:00",
            end: businessHours?.days?.dom?.end || "18:00",
          },
          seg: {
            open: Boolean(businessHours?.days?.seg?.open),
            start: businessHours?.days?.seg?.start || "08:00",
            end: businessHours?.days?.seg?.end || "18:00",
          },
          ter: {
            open: Boolean(businessHours?.days?.ter?.open),
            start: businessHours?.days?.ter?.start || "08:00",
            end: businessHours?.days?.ter?.end || "18:00",
          },
          qua: {
            open: Boolean(businessHours?.days?.qua?.open),
            start: businessHours?.days?.qua?.start || "08:00",
            end: businessHours?.days?.qua?.end || "18:00",
          },
          qui: {
            open: Boolean(businessHours?.days?.qui?.open),
            start: businessHours?.days?.qui?.start || "08:00",
            end: businessHours?.days?.qui?.end || "18:00",
          },
          sex: {
            open: Boolean(businessHours?.days?.sex?.open),
            start: businessHours?.days?.sex?.start || "08:00",
            end: businessHours?.days?.sex?.end || "18:00",
          },
          sab: {
            open: Boolean(businessHours?.days?.sab?.open),
            start: businessHours?.days?.sab?.start || "08:00",
            end: businessHours?.days?.sab?.end || "18:00",
          },
        },
      };

      const editablePayload = stripUndefinedFields({
        ownerId: effectiveOwnerId,
        ownerName: ownerName.trim(),
        name: name.trim(),
        category: category.trim(),
        categories: allSelectedCategories,
        subcategory: subcategory.trim(),
        description: description.trim(),
        cep: formatCep(cep),
        city: (city || "Caldas Novas - GO").trim(),
        neighborhood: neighborhood.trim(),
        address: address.trim(),
        googleMapsUrl: googleMapsUrl.trim(),
        showAddressOnSite: Boolean(showAddressOnSite),
        whatsapp: cleanWa,
        instagram: instagram.trim(),
        website: website.trim(),
        logoUrl: logoUrl || "",
        showcaseUrl: showcaseUrl || "",
        coverUrl: coverUrl || "",
        gallery: (gallery || []).slice(0, finalMaxPhotos),
        businessHours: cleanHours,
        youtubeHorizontal: maxVideos >= 1 ? youtubeHorizontal.trim() : "",
        youtubeVerticals: verticalVideos,
        acceptedTerms: true,
        acceptedTermsAt: Date.now(),
        coupon: {
          active: Boolean(finalCouponActive),
          title: couponTitle.trim(),
          code: couponCode.trim().toUpperCase(),
          rules: couponRules.trim(),
        },
      });

      const fullPayload = isMasterUser
        ? stripUndefinedFields({
            ...editablePayload,
            maxCategories: finalMaxCategories,
            maxPhotos: finalMaxPhotos,
            maxVideos,
            isExperienceApproved: nextExperienceApproved,
          })
        : editablePayload;

      let savedDocId = businessId;

      if (businessId && !isCreatingNewAd) {
        await updateDoc(doc(db, "businesses", businessId), fullPayload);
      } else {
        const uniqueSuffix = `${user.uid.slice(0, 4)}-${Date.now().toString(36).slice(-4)}`;
        const newSlug = `${createSlug(name || "empresa")}-${uniqueSuffix}`;
        await setDoc(doc(db, "businesses", newSlug), {
          ...fullPayload,
          id: newSlug,
          slug: newSlug,
          planId: "gratis",
          planName: "Grátis",
          showCouponOnCard: true,
          showProfileButton: false,
          allowExternalLinks: false,
          maxCategories: 1,
          maxPhotos: freePlanMaxPhotos,
          maxVideos: 0,
          isExperienceApproved: false,
          lat: null,
          lng: null,
          isVerified: true,
          isFeatured: false,
          isApproved: false,
          viewsCount: 0,
          whatsappClicks: 0,
          createdAt: Date.now(),
        });
        savedDocId = newSlug;
        setBusinessId(newSlug);
        setIsCreatingNewAd(false);
        setIsApproved(false);
      }

      setHasUnsavedChanges(false);
      setHasUnsavedCategoryChanges(false);
      setIsEditingExtraCategories(false);

      if (savedDocId) {
        setUserBusinesses((prev) =>
          prev.map((item) =>
            item.id === savedDocId
              ? ({ ...item, ...fullPayload } as ExtendedBusinessDoc)
              : item
          )
        );
      }

      if (afterSaveAction) {
        afterSaveAction();
        return;
      }

      if (isMasterUser) {
        setShowSavedSuccessModal(true);
      } else if (!isApproved) {
        setFastTrackClicked(false);
        setApprovalStep("initial");
        setShowApprovalModal(true);
      } else {
        setShowSavedSuccessModal(true);
      }
    } catch (err: unknown) {
      console.error("Erro detalhado ao salvar empresa:", err);
      const firebaseErr = err as { code?: string; message?: string };
      const codeInfo = firebaseErr?.code ? `[${firebaseErr.code}] ` : "";
      const errMsg =
        firebaseErr?.message ||
        (err instanceof Error ? err.message : "verifique sua conexão.");
      alert(`Não foi possível salvar: ${codeInfo}${errMsg}`);
    } finally {
      setSaving(false);
    }
  };

  // Salvar no Modo Simplificado (Plano Grátis): exige WhatsApp, aceite dos termos e alerta se não tiver cupom
  const handleSaveSimpleFree = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!name.trim()) {
      alert("Informe o nome da empresa.");
      return;
    }
    if (!category.trim()) {
      alert("Escolha o segmento / categoria da empresa.");
      return;
    }
    const cleanWa = whatsapp.replace(/\D/g, "");
    if (cleanWa.length < 10) {
      alert("O campo WhatsApp com DDD é obrigatório para salvar o anúncio.");
      return;
    }
    if (!acceptedTerms && !isMasterUser) {
      alert(
        "Para salvar e enviar seu anúncio, marque a opção 'Li, concordo com as regras do guia Caldas Novas Online'."
      );
      return;
    }

    const hasCouponFilled = Boolean(
      couponActive && (couponTitle.trim() || couponCode.trim())
    );

    if (!hasCouponFilled) {
      setShowNoCouponConfirmModal(true);
      return;
    }

    await executeSaveBusiness();
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!category.trim()) {
      setFormStep("info");
      setHighlightCategoryError(true);
      setShowCategoryRequiredModal(true);
      return;
    }

    const cleanWa = whatsapp.replace(/\D/g, "");
    if (cleanWa.length < 10) {
      setFormStep("info");
      alert("O campo WhatsApp com DDD é obrigatório para salvar o anúncio.");
      return;
    }

    if (!isMasterUser) {
      const missing = collectMissingItems();
      if (missing.length > 0) {
        setMissingRequirements(missing);
        setFormStep(missing[0].step);
        return;
      }
    }

    await executeSaveBusiness();
  };

  const handleCloseApprovalModal = () => {
    setShowApprovalModal(false);
    setFastTrackClicked(false);
    setApprovalStep("initial");
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#0A4D9C]" />
      </div>
    );
  }

  const cleanMasterPhone = (settings.masterWhatsApp || "5564993049090").replace(
    /\D/g,
    ""
  );

  // TELA DE LOGIN / CADASTRO RÁPIDO (PLANO GRÁTIS) / RECUPERAR SENHA
  if (!user) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar
          vipGroupUrl={settings.vipGroupUrl}
          masterWhatsApp={settings.masterWhatsApp}
        />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-md border border-slate-100 max-w-md w-full p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="w-12 h-12 rounded-2xl bg-[#0A4D9C] text-white flex items-center justify-center mb-2">
                  {authMode === "register" ? (
                    <UserPlus className="w-6 h-6" />
                  ) : (
                    <Store className="w-6 h-6" />
                  )}
                </div>
                <h1 className="text-2xl font-black text-slate-900">
                  {authMode === "register"
                    ? "Cadastro Rápido Grátis"
                    : authMode === "forgot"
                    ? "Recuperar Senha"
                    : "Área da Empresa"}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  {authMode === "register"
                    ? "Preencha em 1 minuto e coloque sua empresa no Caldas Novas Online."
                    : authMode === "forgot"
                    ? "Digite seu e-mail cadastrado para receber o link de redefinição."
                    : "Acesse sua conta para gerenciar seus anúncios no Caldas Novas Online."}
                </p>
              </div>
            </div>

            {authMode !== "forgot" && (
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthError("");
                    setAuthSuccess("");
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    authMode === "login"
                      ? "bg-white text-[#0A4D9C] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Já tenho conta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("register");
                    setAuthError("");
                    setAuthSuccess("");
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    authMode === "register"
                      ? "bg-[#1DB954] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Criar Conta Grátis
                </button>
              </div>
            )}

            {authMode === "register" ? (
              <form onSubmit={handleQuickRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nome da Empresa *
                  </label>
                  <input
                    type="text"
                    required
                    value={regCompanyName}
                    onChange={(e) => setRegCompanyName(e.target.value)}
                    placeholder="Ex: Pizzaria Sabor das Águas"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    WhatsApp com DDD (obrigatório) *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={11}
                    value={regWhatsapp}
                    onChange={(e) =>
                      setRegWhatsapp(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="Cel: 64999999999 | Fixo: 6434530000"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Segmento / Categoria *
                  </label>
                  <select
                    required
                    value={regCategory}
                    onChange={(e) => setRegCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <option value="">👇 Escolha o segmento...</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.slug || cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Seu Nome *
                  </label>
                  <input
                    type="text"
                    required
                    value={regOwnerName}
                    onChange={(e) => setRegOwnerName(e.target.value)}
                    placeholder="Ex: João Silva"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Seu E-mail *
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="contato@suaempresa.com.br"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Crie uma Senha (mín. 6 caracteres) *
                  </label>
                  <div className="relative">
                    <input
                      type={showRegPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title={showRegPassword ? "Ocultar senha" : "Mostrar senha"}
                    >
                      {showRegPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {authError && (
                  <p className="text-xs font-semibold text-red-600 bg-red-50 p-3 rounded-xl">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingAuth}
                  className="w-full bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-sm py-3.5 rounded-xl transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  {submittingAuth ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {submittingAuth
                    ? "Criando seu cadastro..."
                    : "Salvar e Continuar"}
                </button>

                <p className="text-[11px] text-center text-slate-400">
                  Todo anúncio passa por nossa moderação antes de aparecer no guia.
                </p>
              </form>
            ) : (
              <form onSubmit={handleLoginOrForgotSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Seu E-mail *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contato@suaempresa.com.br"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                {authMode === "login" && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700">
                        Senha *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("forgot");
                          setAuthError("");
                          setAuthSuccess("");
                        }}
                        className="text-xs font-bold text-[#0A4D9C] hover:underline cursor-pointer"
                      >
                        Esqueci a senha?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        title={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {authError && (
                  <p className="text-xs font-semibold text-red-600 bg-red-50 p-3 rounded-xl">
                    {authError}
                  </p>
                )}

                {authSuccess && (
                  <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 p-3 rounded-xl">
                    {authSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingAuth}
                  className="w-full bg-[#0A4D9C] hover:bg-[#062F63] text-white font-extrabold text-sm py-3 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submittingAuth && <Loader2 className="w-4 h-4 animate-spin" />}
                  {authMode === "forgot"
                    ? "Enviar E-mail de Recuperação"
                    : "Entrar no Painel"}
                </button>

                {authMode === "forgot" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthError("");
                      setAuthSuccess("");
                    }}
                    className="text-xs font-bold text-[#0A4D9C] hover:underline block w-full text-center cursor-pointer"
                  >
                    Voltar para o Login
                  </button>
                )}
              </form>
            )}
          </div>
        </main>
        <Footer settings={settings} minimal />
      </div>
    );
  }

  const mediaHelpWaUrl = `https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
    `Olá! Preciso de ajuda para criar ou cadastrar as imagens e vídeos da empresa *${
      name || "minha empresa"
    }* no guia *Caldas Novas Online*.`
  )}`;

  const fastTrackApprovalWaUrl = `https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
    `Olá! A empresa "${name || "Nova Empresa"}" acabou de se cadastrar no guia Caldas Novas Online e solicita a verificação e liberação do anúncio.`
  )}`;

  const multiCategoryWaUrl = `https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
    `Olá! Sou da empresa "${name || "cadastrada"}" no Caldas Novas Online e quero anunciar em 2 ou mais categorias ao mesmo tempo.`
  )}`;

  const experienceApprovalWaUrl = `https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
    `Olá! Sou da empresa "${name || "cadastrada"}" no Caldas Novas Online. Selecionei a categoria *Experiências* (exclusiva para associados da Rota Além das Águas) e solicito a verificação e liberação.`
  )}`;

  const couponUnlockWaUrl = `https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
    `Olá! Sou da empresa "${name || "cadastrada"}" no Caldas Novas Online e gostaria de liberar a função de *Cupom de Desconto Exclusivo* na minha página.`
  )}`;

  const unlockedVerticalVideos = Math.max(0, maxVideos - 1);
  const maxExtrasAllowed = Math.max(0, maxCategories - 1);
  const availableExtraCategories = categories.filter(
    (c) => (c.slug || c.id) !== category
  );
  const hasSelectedExperience = [category, ...extraCategories].some((c) =>
    isExperienceSlug(c)
  );

  const isStepInfoComplete = Boolean(
    name.trim() &&
      category.trim() &&
      whatsapp.replace(/\D/g, "").length >= 10 &&
      neighborhood.trim() &&
      address.trim() &&
      description.trim()
  );
  const isStepMediaComplete = Boolean(
    logoUrl.trim() && showcaseUrl.trim() && coverUrl.trim()
  );
  const isStepFinishComplete = Boolean(acceptedTerms || isMasterUser);

  const formStepsList: {
    id: FormStepTab;
    num: string;
    title: string;
    subtitle: string;
    done: boolean;
  }[] = [
    {
      id: "info",
      num: "1",
      title: "Dados & Endereço",
      subtitle: "Nome, categoria, Zap e local",
      done: isStepInfoComplete,
    },
    {
      id: "hours",
      num: "2",
      title: "Horários",
      subtitle: "Dias e expediente",
      done: true,
    },
    {
      id: "media",
      num: "3",
      title: "Imagens & Vídeos",
      subtitle: "Logo, Vitrine, Capa e galeria",
      done: isStepMediaComplete,
    },
    {
      id: "finish",
      num: "4",
      title: "Cupom & Finalizar",
      subtitle: "Desconto, regras e envio",
      done: isStepFinishComplete,
    },
  ];

  const handleGoToStep = (nextStep: FormStepTab) => {
    if (nextStep !== "info" && !category.trim() && !isMasterUser) {
      setFormStep("info");
      setHighlightCategoryError(true);
      setShowCategoryRequiredModal(true);
      return;
    }

    setFormStep(nextStep);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 220, behavior: "smooth" });
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        vipGroupUrl={settings.vipGroupUrl}
        masterWhatsApp={settings.masterWhatsApp}
      />

      {/* TARJA DE MODO SUPORTE MASTER */}
      {isAdminSupportMode && (
        <div className="bg-slate-900 text-white px-4 py-3 border-b border-slate-800">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="bg-[#FF7A00] text-slate-950 font-black uppercase px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Modo Suporte Master
              </span>
              <span className="text-slate-200 font-semibold">
                Editando cadastro de <strong>{name || businessId}</strong>
                {hasUnsavedChanges && (
                  <span className="ml-2 text-amber-300 font-extrabold">
                    • Alterações não salvas!
                  </span>
                )}
              </span>
            </div>

            <button
              type="button"
              onClick={() => runGuardedExit(() => router.push("/master"))}
              className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white font-extrabold text-xs px-3.5 py-2 rounded-xl transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Master
            </button>
          </div>
        </div>
      )}

      <main className="max-w-5xl w-full mx-auto px-4 py-6 space-y-6 flex-1">
        {/* SELETOR MULTI-ANÚNCIOS / MULTI-EMPRESAS DA MESMA CONTA */}
        <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {userBusinesses.map((item, idx) => {
              const isSelected = !isCreatingNewAd && item.id === businessId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    runGuardedExit(() => applyBusinessToForm(item))
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
                    isSelected
                      ? "bg-[#0A4D9C] text-white shadow-xs"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      item.isApproved ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  <span className="truncate max-w-[170px]">
                    {item.name || `Anúncio ${idx + 1}`}
                  </span>
                </button>
              );
            })}

            {!isAdminSupportMode && (
              <button
                type="button"
                onClick={() => runGuardedExit(handleStartNewAd)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isCreatingNewAd
                    ? "bg-[#FF7A00] text-slate-950 shadow-xs"
                    : "bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200"
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                Novo Anúncio
              </button>
            )}
          </div>

          <span className="text-[11px] font-semibold text-slate-400 px-1">
            {userBusinesses.length}{" "}
            {userBusinesses.length === 1
              ? "empresa vinculada"
              : "empresas vinculadas"}
          </span>
        </div>

        {/* TOPO DO PAINEL */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#0A4D9C] flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  {isCreatingNewAd
                    ? "Cadastrando Novo Anúncio"
                    : "Empresa Selecionada"}
                </p>
                {isCreatingNewAd ? (
                  <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-800 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                    <Plus className="w-3 h-3" /> Novo Cadastro
                  </span>
                ) : isApproved ? (
                  <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Publicada no Guia
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                    <Clock className="w-3 h-3" /> Em Análise (Aguardando Liberação)
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setPanelTab("plans")}
                  title="Clique para ver detalhes ou fazer upgrade de plano"
                  className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full transition cursor-pointer ${
                    isExplicitlyFree
                      ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300/80"
                      : "bg-indigo-100 hover:bg-indigo-200 text-indigo-900 border border-indigo-200"
                  }`}
                >
                  <Layers className="w-3 h-3" /> Plano: {currentPlanLabel}
                </button>

                {freePlanValidUntil > 0 && isExplicitlyFree && (
                  <span className="inline-flex items-center gap-1 bg-violet-100 text-violet-900 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                    <Clock className="w-3 h-3" /> Grátis até{" "}
                    {formatDatePtBrShort(freePlanValidUntil)}
                  </span>
                )}

                {isFeatured && !isCreatingNewAd && (
                  <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                    <Star className="w-3 h-3 fill-[#FFB800] text-[#FFB800]" />{" "}
                    Destaque VIP
                  </span>
                )}
              </div>
              <h1 className="text-xl font-black text-slate-900">
                {name ||
                  (isCreatingNewAd ? "Nova Empresa / Filial" : "Minha Empresa")}
              </h1>
              <p className="text-xs text-slate-500">
                {isSimpleFreeMode ? (
                  <>
                    Modo rápido: <strong>Foto de Destaque</strong> +{" "}
                    <strong>Cupom/Vantagem</strong> + <strong>Horário</strong>{" "}
                    + <strong>WhatsApp</strong>
                  </>
                ) : (
                  <>
                    Pacote atual:{" "}
                    <strong>
                      {maxCategories}{" "}
                      {maxCategories === 1 ? "categoria" : "categorias"}
                    </strong>
                    , <strong>{maxPhotos} fotos</strong> e{" "}
                    <strong>{maxVideos} vídeo(s)</strong> liberados
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {businessId &&
              (isApproved || isMasterUser) &&
              !isCreatingNewAd &&
              showProfileButton !== false && (
                <button
                  type="button"
                  onClick={() =>
                    runGuardedExit(() =>
                      window.open(
                        `/empresa/${businessId}`,
                        "_blank",
                        "noopener,noreferrer"
                      )
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-bold bg-blue-50 text-[#0A4D9C] px-3.5 py-2.5 rounded-xl hover:bg-blue-100 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />{" "}
                  {isApproved ? "Ver Minha Página" : "Vistoriar Página"}
                </button>
              )}
            <button
              type="button"
              onClick={() => runGuardedExit(() => signOut(auth))}
              className="inline-flex items-center gap-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sair
            </button>
          </div>
        </div>

        {/* AVISO PENDENTE */}
        {!isApproved && !isCreatingNewAd && !isAdminSupportMode && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs sm:text-sm font-extrabold text-amber-950">
                  Seu anúncio passa por uma verificação de segurança antes de ir ao ar
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  {isSimpleFreeMode
                    ? "Envie sua Foto de Destaque, confira seu WhatsApp, adicione um Cupom/Vantagem ou Horário (opcional) e clique em Salvar."
                    : "Preencha as 4 etapas (dados + Logo, Foto Vitrine e Banner Capa), aceite as regras e salve. O prazo de liberação é de até 48h."}
                </p>
              </div>
            </div>
            <a
              href={fastTrackApprovalWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-xs px-4 py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 transition"
            >
              <MessageCircle className="w-4 h-4 fill-white" />
              Acelerar Liberação
            </a>
          </div>
        )}

        {/* MÉTRICAS */}
        {businessId && !isCreatingNewAd && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0A4D9C] flex items-center justify-center">
                <Eye className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-semibold">
                  Visitas na Página
                </p>
                <p className="text-xl font-black text-slate-900">
                  {viewsCount}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-semibold">
                  Cliques no WhatsApp
                </p>
                <p className="text-xl font-black text-slate-900">
                  {whatsappClicks}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPanelTab("plans")}
              className="col-span-2 sm:col-span-1 bg-gradient-to-r from-[#FF7A00] to-[#FFB800] rounded-2xl p-4 text-slate-950 shadow-sm flex flex-col justify-center text-left hover:opacity-95 transition cursor-pointer"
            >
              <p className="text-xs font-black uppercase flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Quer mais visibilidade?
              </p>
              <p className="text-xs font-semibold mt-0.5">
                Veja os planos com página completa, fotos e vídeos →
              </p>
            </button>
          </div>
        )}

        {/* ABAS PRINCIPAIS */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPanelTab("edit")}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
              panelTab === "edit"
                ? "bg-[#0A4D9C] text-white shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            <FileEdit className="w-4 h-4" />
            {isSimpleFreeMode ? "Meu Anúncio Grátis" : "Dados da Minha Página"}
          </button>

          <button
            type="button"
            onClick={() => setPanelTab("plans")}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
              panelTab === "plans"
                ? "bg-[#FF7A00] text-slate-950 shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Planos & Visibilidade
          </button>
        </div>

        {/* ABA 1A: MODO SIMPLIFICADO (PLANO GRÁTIS — SÓ CARD: FOTO + CUPOM + HORÁRIO + ZAP) */}
        {panelTab === "edit" && isSimpleFreeMode && (
          <form onSubmit={handleSaveSimpleFree} className="space-y-5">
            <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-sm border border-slate-200/80 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    Configure seu Anúncio Grátis em 1 minuto
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    No plano grátis seu card exibe <strong>Foto de Destaque</strong>,{" "}
                    <strong>Cupom/Vantagem</strong>,{" "}
                    <strong>Horário de Funcionamento</strong> (opcional) e o botão direto do{" "}
                    <strong>WhatsApp</strong>.
                  </p>
                </div>

                {hasUnsavedChanges && (
                  <span className="text-[11px] font-extrabold text-amber-800 bg-amber-100 border border-amber-300 px-3 py-1 rounded-full self-start sm:self-auto">
                    Alterações não salvas
                  </span>
                )}
              </div>

              {/* DADOS JÁ PREENCHIDOS */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nome da Empresa *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setHasUnsavedChanges(true);
                      setName(e.target.value);
                    }}
                    placeholder="Ex: Pizzaria Sabor das Águas"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Segmento / Categoria *
                  </label>
                  <select
                    required
                    value={category}
                    onChange={(e) => handlePrimaryCategoryChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <option value="">👇 Escolha sua categoria...</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.slug || cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    WhatsApp com DDD (obrigatório) *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={11}
                    value={whatsapp}
                    onChange={(e) => {
                      setHasUnsavedChanges(true);
                      setWhatsapp(e.target.value.replace(/\D/g, ""));
                    }}
                    placeholder="64999999999"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              {/* FOTO DE DESTAQUE DO CARD */}
              <div
                className={`border-2 border-dashed rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  showcaseUrl
                    ? "border-emerald-300 bg-emerald-50/25"
                    : "border-blue-300 bg-blue-50/30"
                }`}
              >
                <div className="flex items-center gap-4">
                  {showcaseUrl ? (
                    <img
                      src={showcaseUrl}
                      alt="Foto de Destaque"
                      className="w-28 h-20 rounded-xl object-cover border border-slate-200 bg-white shrink-0 shadow-xs"
                    />
                  ) : (
                    <div className="w-28 h-20 rounded-xl bg-blue-100/80 flex flex-col items-center justify-center text-[#0A4D9C] shrink-0">
                      <ImageIcon className="w-6 h-6 mb-0.5" />
                      <span className="text-[10px] font-extrabold">Foto</span>
                    </div>
                  )}

                  <div className="space-y-1">
                    <p className="text-sm font-black text-slate-900">
                      Foto de Destaque do seu Card
                    </p>
                    <p className="text-xs text-slate-600">
                      Ideal: horizontal <strong>1536×1024px (3:2)</strong> — ou uma boa foto do seu produto, fachada ou logo.
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center justify-center gap-2 text-xs font-extrabold bg-[#0A4D9C] hover:bg-[#062F63] text-white px-5 py-3 rounded-xl cursor-pointer transition shrink-0">
                  {uploadingShowcase ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  {showcaseUrl ? "Trocar Foto" : "Enviar Foto de Destaque"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadSingle(e, "showcase")}
                    className="hidden"
                  />
                </label>
              </div>

              {/* CUPOM / VANTAGEM (OPCIONAL COM EXEMPLOS PRONTOS) */}
              <div className="rounded-2xl border-2 border-orange-200 bg-orange-50/40 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#FF7A00] text-white flex items-center justify-center shrink-0">
                      <Ticket className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">
                        Cupom ou Vantagem Exclusiva (Recomendado)
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Pode ser <strong>% de desconto</strong>,{" "}
                        <strong>1 refrigerante</strong>, <strong>brinde</strong>{" "}
                        ou <strong>orçamento grátis</strong>.
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 cursor-pointer bg-white border border-orange-200 px-3 py-2 rounded-xl">
                    <input
                      type="checkbox"
                      checked={couponActive}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setCouponActive(e.target.checked);
                      }}
                      className="w-4 h-4 accent-[#FF7A00]"
                    />
                    Ativar Cupom no Card
                  </label>
                </div>

                {/* SUGESTÕES RÁPIDAS */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500">
                    Ideias prontas:
                  </span>
                  {COUPON_EXAMPLES.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => {
                        setHasUnsavedChanges(true);
                        setCouponActive(true);
                        setCouponTitle(example);
                      }}
                      className="text-[11px] font-extrabold bg-white hover:bg-orange-100 text-orange-800 border border-orange-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
                    >
                      + {example}
                    </button>
                  ))}
                </div>

                {couponActive && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Qual vantagem você oferece? *
                      </label>
                      <input
                        type="text"
                        value={couponTitle}
                        onChange={(e) => {
                          setHasUnsavedChanges(true);
                          setCouponTitle(e.target.value);
                        }}
                        placeholder="Ex: 10% OFF ou 1 refrigerante grátis"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Código (opcional)
                      </label>
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => {
                          setHasUnsavedChanges(true);
                          setCouponCode(e.target.value);
                        }}
                        placeholder="Ex: CALDAS10"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm uppercase"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* HORÁRIO DE FUNCIONAMENTO (OPCIONAL E RECOLHIDO NO PLANO GRÁTIS) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 text-[#0A4D9C] flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">
                        Horário de Funcionamento (Opcional)
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Mostra no card se sua empresa está{" "}
                        <strong className="text-emerald-700">Aberta agora</strong>{" "}
                        ou <strong className="text-red-600">Fechada</strong>.
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 cursor-pointer bg-white border border-slate-300 px-3 py-2 rounded-xl">
                    <input
                      type="checkbox"
                      checked={businessHours.enabled}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setBusinessHours({
                          ...businessHours,
                          enabled: e.target.checked,
                        });
                      }}
                      className="w-4 h-4 accent-[#0A4D9C]"
                    />
                    Exibir Horário de Funcionamento
                  </label>
                </div>

                {businessHours.enabled && (
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(businessHours.is24h)}
                          onChange={(e) => {
                            setHasUnsavedChanges(true);
                            setBusinessHours({
                              ...businessHours,
                              is24h: e.target.checked,
                            });
                          }}
                          className="w-4 h-4 accent-emerald-600"
                        />
                        Atendimento 24 horas (todos os dias)
                      </label>

                      {!businessHours.is24h && (
                        <button
                          type="button"
                          onClick={handleCopyMondayToWeekdays}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A4D9C] hover:bg-blue-50 px-3 py-2 rounded-xl transition cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Replicar Segunda para Seg–Sex
                        </button>
                      )}
                    </div>

                    {!businessHours.is24h && (
                      <div className="space-y-2">
                        {WEEK_DAYS.map((day) => {
                          const sched = businessHours.days[day.key];
                          return (
                            <div
                              key={day.key}
                              className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-slate-200/80"
                            >
                              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 min-w-[130px] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={sched.open}
                                  onChange={(e) =>
                                    handleUpdateDaySchedule(
                                      day.key,
                                      "open",
                                      e.target.checked
                                    )
                                  }
                                  className="w-4 h-4 accent-[#0A4D9C]"
                                />
                                <span>{day.label}</span>
                              </label>

                              {sched.open ? (
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="text-slate-500 font-semibold">
                                    Abre:
                                  </span>
                                  <input
                                    type="time"
                                    value={sched.start}
                                    onChange={(e) =>
                                      handleUpdateDaySchedule(
                                        day.key,
                                        "start",
                                        e.target.value
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-800"
                                  />
                                  <span className="text-slate-500 font-semibold">
                                    Fecha:
                                  </span>
                                  <input
                                    type="time"
                                    value={sched.end}
                                    onChange={(e) =>
                                      handleUpdateDaySchedule(
                                        day.key,
                                        "end",
                                        e.target.value
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-800"
                                  />
                                </div>
                              ) : (
                                <span className="text-xs font-bold text-red-600 px-2">
                                  Fechado neste dia
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* REGRAS E TERMO DE RESPONSABILIDADE (OBRIGATÓRIO) */}
              <div
                className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition ${
                  acceptedTerms
                    ? "bg-emerald-50/40 border-emerald-200"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#0A4D9C] shrink-0" />
                  <h3 className="text-sm font-black text-slate-900">
                    Regras do Guia e Termo de Responsabilidade *
                  </h3>
                </div>

                <div className="rounded-xl bg-white border border-slate-200/80 p-3 text-xs text-slate-600 leading-relaxed space-y-1">
                  <p>
                    <strong>1. Responsabilidade Integral:</strong> A empresa é responsável pela veracidade das informações, imagens e cumprimento dos cupons divulgados.
                  </p>
                  <p>
                    <strong>2. Conduta e Moderação:</strong> É proibido conteúdo ofensivo, ilegal ou enganoso. Todo cadastro passa por vistoria e pode ser bloqueado ou excluído em caso de violação.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 pt-0.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => {
                      setHasUnsavedChanges(true);
                      setAcceptedTerms(e.target.checked);
                    }}
                    className="w-4 h-4 mt-0.5 accent-[#0A4D9C] shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Li, concordo com as regras do guia Caldas Novas Online e assumo total responsabilidade pelas informações e imagens publicadas. *
                  </span>
                </label>
              </div>

              {/* AÇÃO SALVAR */}
              <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  {acceptedTerms || isMasterUser
                    ? "Ao salvar, seu anúncio é enviado para nossa equipe aprovar e liberar no guia."
                    : "Marque a opção 'Li, concordo com as regras' acima para liberar o envio."}
                </p>

                <button
                  type="submit"
                  disabled={saving}
                  className={`font-extrabold text-sm px-8 py-4 rounded-2xl shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                    acceptedTerms || isMasterUser
                      ? "bg-[#1DB954] hover:bg-[#18a349] text-white"
                      : "bg-[#1DB954]/60 hover:bg-[#1DB954]/75 text-white"
                  }`}
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {saving
                    ? "SALVANDO..."
                    : isApproved
                    ? "SALVAR ALTERAÇÕES"
                    : "SALVAR E ENVIAR PARA LIBERAÇÃO"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* ABA 1B: FORMULÁRIO COMPLETO DE 4 ETAPAS (PLANOS PAGOS / ANTIGAS COM PERFIL / MASTER) */}
        {panelTab === "edit" && !isSimpleFreeMode && (
          <form onSubmit={handleSaveBusiness} noValidate className="space-y-6">
            {/* CABEÇALHO + NAVEGAÇÃO POR ETAPAS + BOTÃO SALVAR VERDE DESTACADO */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-purple-200/80 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-900">
                    Complete seu cadastro navegando pelas 4 etapas abaixo
                  </h2>
                  <p className="text-xs text-slate-500">
                    Clique nas abas para preencher cada seção ou use{" "}
                    <strong className="text-purple-700">Próxima Etapa</strong> e{" "}
                    <strong className="text-emerald-700">Salvar</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  {hasUnsavedChanges && (
                    <span className="text-[11px] font-extrabold text-amber-800 bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-full">
                      Alterações pendentes
                    </span>
                  )}

                  <span className="text-[11px] font-extrabold text-purple-700 bg-purple-50 border border-purple-200 px-3 py-1 rounded-full">
                    Etapa {formStepsList.find((s) => s.id === formStep)?.num} de 4
                  </span>

                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    {saving ? "Salvando..." : "Salvar"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {formStepsList.map((st) => {
                  const isActive = formStep === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleGoToStep(st.id)}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                        isActive
                          ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                          : "bg-slate-50/70 hover:bg-purple-50/60 text-slate-800 border-slate-200/80 hover:border-purple-300"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 mt-0.5 ${
                          isActive
                            ? "bg-white text-purple-700"
                            : st.done
                            ? "bg-emerald-500 text-white"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {st.done && !isActive ? "✓" : st.num}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold leading-tight truncate">
                          {st.title}
                        </p>
                        <p
                          className={`text-[10px] truncate mt-0.5 ${
                            isActive ? "text-purple-100" : "text-slate-500"
                          }`}
                        >
                          {st.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ETAPA 1: DADOS PRINCIPAIS, CATEGORIAS E ENDEREÇO */}
            {formStep === "info" && (
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-100 space-y-5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <h2 className="font-extrabold text-slate-900">
                    1. Informações da Empresa, Categoria e Endereço
                  </h2>
                  <span className="text-[11px] font-bold text-slate-400">
                    Etapa 1 de 4
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nome da Empresa *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setName(e.target.value);
                      }}
                      placeholder="Ex: Pizzaria Sabor das Águas"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Segmento / Categoria Principal *{" "}
                      {!category.trim() && (
                        <span className="text-amber-600 font-extrabold">
                          (Obrigatório)
                        </span>
                      )}
                    </label>
                    <select
                      ref={categorySelectRef}
                      value={category}
                      onChange={(e) => handlePrimaryCategoryChange(e.target.value)}
                      className={`w-full rounded-xl px-3.5 py-2.5 text-sm bg-white transition ${
                        highlightCategoryError || !category.trim()
                          ? "border-2 border-amber-500 bg-amber-50/40 font-bold text-slate-900 ring-2 ring-amber-200/70"
                          : "border border-slate-300 font-semibold text-slate-900"
                      }`}
                    >
                      <option value="">👇 Escolha sua categoria...</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.slug || cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                    {!category.trim() && (
                      <p className="text-[11px] font-bold text-amber-700 mt-1">
                        Selecione o segmento principal da sua empresa para liberar as próximas etapas.
                      </p>
                    )}
                  </div>

                  {hasSelectedExperience && !isExperienceApproved && (
                    <div className="sm:col-span-2 rounded-2xl bg-cyan-50 border border-cyan-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Compass className="w-5 h-5 text-cyan-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-extrabold text-cyan-950">
                            Categoria &ldquo;Experiências&rdquo; aguardando liberação (Rota Além das Águas)
                          </p>
                          <p className="text-[11px] text-cyan-900 mt-0.5">
                            Esta categoria é exclusiva para associados da <strong>Rota Além das Águas</strong>. Sua empresa continua visível normalmente nas demais categorias enquanto aguarda liberação.
                          </p>
                        </div>
                      </div>

                      <a
                        href={experienceApprovalWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-xs px-4 py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 transition shadow-2xs"
                      >
                        <MessageCircle className="w-4 h-4 fill-white" />
                        Solicitar Liberação no WhatsApp
                      </a>
                    </div>
                  )}

                  {/* CATEGORIAS EXTRAS */}
                  <div className="sm:col-span-2 rounded-2xl bg-slate-50 border border-slate-200/90 p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="space-y-0.5">
                        <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                          <FolderKanban className="w-4 h-4 text-purple-600" />
                          Categorias Ativas no Guia (
                          {(category.trim() ? 1 : 0) + extraCategories.length} de{" "}
                          {maxCategories} liberadas)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {maxExtrasAllowed > 0
                            ? `Você pode exibir sua empresa na categoria principal e em até ${maxExtrasAllowed} categoria${
                                maxExtrasAllowed > 1 ? "s" : ""
                              } extra${
                                maxExtrasAllowed > 1 ? "s" : ""
                              } (${extraCategories.length}/${maxExtrasAllowed} extras selecionadas).`
                            : "No plano Grátis sua empresa aparece em 1 categoria. Quer aparecer em 2 ou mais segmentos (ex: Onde Comer + Sorveteria)?"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {maxExtrasAllowed > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setIsEditingExtraCategories(!isEditingExtraCategories)
                            }
                            className={`inline-flex items-center gap-1.5 font-extrabold text-[11px] px-3.5 py-2 rounded-xl transition cursor-pointer ${
                              isEditingExtraCategories
                                ? "bg-slate-900 text-white"
                                : "bg-purple-100 hover:bg-purple-200 text-purple-900"
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            {isEditingExtraCategories
                              ? "Concluir Seleção"
                              : "Alterar Categorias"}
                          </button>
                        )}

                        {maxCategories < 3 && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPanelTab("plans")}
                              className="inline-flex items-center gap-1 bg-[#FF7A00] hover:bg-orange-500 text-slate-950 font-extrabold text-[11px] px-3 py-2 rounded-xl shadow-2xs transition cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Ver Planos
                            </button>

                            <a
                              href={multiCategoryWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-[11px] px-3 py-2 rounded-xl shadow-2xs transition"
                            >
                              <MessageCircle className="w-3.5 h-3.5 fill-white" />
                              Falar no WhatsApp
                            </a>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200/80 rounded-xl p-2.5">
                      {category.trim() ? (
                        <span
                          className={`inline-flex items-center gap-1.5 text-white text-xs font-extrabold px-3 py-1.5 rounded-lg ${
                            isExperienceSlug(category) && !isExperienceApproved
                              ? "bg-cyan-700"
                              : "bg-[#0A4D9C]"
                          }`}
                        >
                          {isExperienceSlug(category) && !isExperienceApproved ? (
                            <Clock className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Principal: {getCategoryNameBySlug(category)}
                          {isExperienceSlug(category) && !isExperienceApproved
                            ? " (Aguardando Liberação)"
                            : ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-900 border border-amber-300 text-xs font-extrabold px-3 py-1.5 rounded-lg">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                          Nenhuma categoria selecionada ainda (obrigatório escolher 1 acima)
                        </span>
                      )}

                      {extraCategories.map((extraSlug) => {
                        const isExpPending =
                          isExperienceSlug(extraSlug) && !isExperienceApproved;
                        return (
                          <span
                            key={extraSlug}
                            className={`inline-flex items-center gap-1.5 text-white text-xs font-extrabold px-3 py-1.5 rounded-lg ${
                              isExpPending ? "bg-cyan-700" : "bg-purple-600"
                            }`}
                          >
                            {isExpPending ? (
                              <Clock className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            {getCategoryNameBySlug(extraSlug)}
                            {isExpPending ? " (Aguardando)" : ""}
                            {isEditingExtraCategories && (
                              <button
                                type="button"
                                onClick={() => handleToggleExtraCategory(extraSlug)}
                                title="Remover esta categoria"
                                className="ml-0.5 hover:text-purple-200 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </span>
                        );
                      })}

                      {maxExtrasAllowed > 0 && extraCategories.length === 0 && (
                        <span className="text-xs text-slate-400 font-semibold px-1">
                          Nenhuma categoria extra marcada ainda — selecione abaixo:
                        </span>
                      )}
                    </div>

                    {hasUnsavedCategoryChanges && (
                      <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2 text-xs font-extrabold text-amber-900">
                        ⚠️ Categorias alteradas! Clique em <strong>Salvar</strong> para gravar.
                      </div>
                    )}

                    {maxExtrasAllowed > 0 ? (
                      isEditingExtraCategories && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {availableExtraCategories.map((cat) => {
                            const catSlug = cat.slug || cat.id;
                            const isChecked = extraCategories.includes(catSlug);
                            const isDisabled =
                              !isChecked &&
                              extraCategories.length >= maxExtrasAllowed;

                            return (
                              <button
                                key={cat.id}
                                type="button"
                                disabled={isDisabled}
                                onClick={() => handleToggleExtraCategory(catSlug)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition ${
                                  isChecked
                                    ? "bg-purple-600 text-white border-purple-600 shadow-2xs cursor-pointer"
                                    : isDisabled
                                    ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                                    : "bg-white hover:bg-purple-50 text-slate-700 border-slate-300 cursor-pointer"
                                }`}
                              >
                                {isChecked ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5 text-slate-400" />
                                )}
                                {cat.name}
                              </button>
                            );
                          })}
                        </div>
                      )
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-400 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          Multi-categorias disponível nos planos pagos — clique em{" "}
                          <strong className="text-slate-600">&quot;Ver Planos&quot;</strong> ou{" "}
                          <strong className="text-slate-600">&quot;Falar no WhatsApp&quot;</strong> para liberar.
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Especialidade / Subcategoria
                    </label>
                    <input
                      type="text"
                      value={subcategory}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setSubcategory(e.target.value);
                      }}
                      placeholder="Ex: Pizzaria e Esfiharia"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      WhatsApp (DDD + número, sem traços/espaços) *
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={11}
                      value={whatsapp}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setWhatsapp(e.target.value.replace(/\D/g, ""));
                      }}
                      placeholder="Cel: 64999999999 | Fixo: 6434530000"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Digite apenas números com DDD (aceita celular ou fixo WhatsApp Business).
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700">
                        CEP (Preenche automático)
                      </label>
                      {loadingCep && (
                        <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" /> Buscando CEP...
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={cep}
                      maxLength={9}
                      onChange={(e) => handleCepChange(e.target.value)}
                      placeholder="75681-648"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Cidade / UF *
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setCity(e.target.value);
                      }}
                      placeholder="Ex: Caldas Novas - GO"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Bairro *
                    </label>
                    <input
                      type="text"
                      value={neighborhood}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setNeighborhood(e.target.value);
                      }}
                      placeholder="Ex: Centro / Turista I"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Endereço Completo (Rua, Número / Quadra, Lote) *
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setAddress(e.target.value);
                      }}
                      placeholder="Ex: Av. Coronel Bento de Godoy, 120"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Link do Google Maps da Empresa (opcional — libera o botão &quot;Localização&quot; nos planos pagos)
                    </label>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-orange-500 shrink-0" />
                      <input
                        type="url"
                        value={googleMapsUrl}
                        onChange={(e) => {
                          setHasUnsavedChanges(true);
                          setGoogleMapsUrl(e.target.value);
                        }}
                        placeholder="Cole aqui o link do Google Maps (ex: https://maps.app.goo.gl/...)"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2 rounded-2xl bg-slate-50 border border-slate-200/90 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#0A4D9C]" />
                        Exibir endereço e localização publicamente no site?
                      </p>
                      <p className="text-[11px] text-slate-500">
                        O cadastro do endereço é obrigatório para validação interna, mas você pode ocultá-lo no site caso atenda somente online, delivery ou em domicílio.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedChanges(true);
                          setShowAddressOnSite(true);
                        }}
                        className={`px-3 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                          showAddressOnSite
                            ? "bg-[#0A4D9C] text-white shadow-xs"
                            : "bg-white border border-slate-300 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Mostrar no Site
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedChanges(true);
                          setShowAddressOnSite(false);
                        }}
                        className={`px-3 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                          !showAddressOnSite
                            ? "bg-slate-900 text-white shadow-xs"
                            : "bg-white border border-slate-300 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Ocultar (Online / Domicílio)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Instagram (opcional)
                    </label>
                    <input
                      type="text"
                      value={instagram}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setInstagram(e.target.value);
                      }}
                      placeholder="https://instagram.com/suaempresa"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Site / Cardápio Digital (opcional)
                    </label>
                    <input
                      type="text"
                      value={website}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setWebsite(e.target.value);
                      }}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  {!canShowExternalLinks ? (
                    <div className="sm:col-span-2 rounded-2xl bg-amber-50/90 border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-start gap-2">
                        <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-amber-950 leading-relaxed">
                          <strong>Modo Plano Grátis:</strong> Você pode preencher seu Instagram, Site e Google Maps acima normalmente, mas na vitrine pública ficará ativo <strong>somente o botão do WhatsApp</strong>. Nos planos pagos os links e a localização no mapa são exibidos automaticamente.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPanelTab("plans")}
                        className="bg-[#FF7A00] hover:bg-orange-500 text-slate-950 font-extrabold text-[11px] px-3 py-2 rounded-xl shrink-0 transition cursor-pointer self-start sm:self-auto"
                      >
                        Ver Planos
                      </button>
                    </div>
                  ) : (
                    <div className="sm:col-span-2 rounded-xl bg-teal-50/70 border border-teal-200/80 px-3.5 py-2 text-[11px] font-bold text-teal-900 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      <span>
                        Instagram, Site e Localização no Mapa estão <strong>liberados</strong> para exibição pública na sua página.
                      </span>
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Descrição dos Serviços / Produtos *
                    </label>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setDescription(e.target.value);
                      }}
                      placeholder="Escreva aqui sobre sua empresa, seus produtos, serviços e diferenciais..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-3 rounded-xl inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {saving ? "Salvando..." : "Salvar Dados"}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleGoToStep("hours")}
                    className="bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs px-5 py-3 rounded-xl inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
                  >
                    Próxima Etapa: Horários
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ETAPA 2: HORÁRIO DE FUNCIONAMENTO */}
            {formStep === "hours" && (
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-100 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Clock className="w-5 h-5 text-purple-600" />
                    <div>
                      <h2 className="font-extrabold text-slate-900">
                        2. Horário de Funcionamento
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Mostra no anúncio se a loja está <strong>Aberta agora</strong> ou <strong>Fechada</strong> em tempo real
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 cursor-pointer bg-purple-50 px-3.5 py-2 rounded-xl">
                    <input
                      type="checkbox"
                      checked={businessHours.enabled}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setBusinessHours({
                          ...businessHours,
                          enabled: e.target.checked,
                        });
                      }}
                      className="w-4 h-4 accent-purple-600"
                    />
                    Exibir Horário de Funcionamento
                  </label>
                </div>

                {businessHours.enabled ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-2 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(businessHours.is24h)}
                          onChange={(e) => {
                            setHasUnsavedChanges(true);
                            setBusinessHours({
                              ...businessHours,
                              is24h: e.target.checked,
                            });
                          }}
                          className="w-4 h-4 accent-emerald-600"
                        />
                        Atendimento 24 horas (todos os dias)
                      </label>

                      {!businessHours.is24h && (
                        <button
                          type="button"
                          onClick={handleCopyMondayToWeekdays}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 hover:bg-purple-50 px-3 py-2 rounded-xl transition cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Replicar Segunda para Seg–Sex
                        </button>
                      )}
                    </div>

                    {!businessHours.is24h && (
                      <div className="space-y-2">
                        {WEEK_DAYS.map((day) => {
                          const sched = businessHours.days[day.key];
                          return (
                            <div
                              key={day.key}
                              className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70"
                            >
                              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 min-w-[130px] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={sched.open}
                                  onChange={(e) =>
                                    handleUpdateDaySchedule(
                                      day.key,
                                      "open",
                                      e.target.checked
                                    )
                                  }
                                  className="w-4 h-4 accent-purple-600"
                                />
                                <span>{day.label}</span>
                              </label>

                              {sched.open ? (
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="text-slate-500 font-semibold">
                                    Abre:
                                  </span>
                                  <input
                                    type="time"
                                    value={sched.start}
                                    onChange={(e) =>
                                      handleUpdateDaySchedule(
                                        day.key,
                                        "start",
                                        e.target.value
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-800"
                                  />
                                  <span className="text-slate-500 font-semibold">
                                    Fecha:
                                  </span>
                                  <input
                                    type="time"
                                    value={sched.end}
                                    onChange={(e) =>
                                      handleUpdateDaySchedule(
                                        day.key,
                                        "end",
                                        e.target.value
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-800"
                                  />
                                </div>
                              ) : (
                                <span className="text-xs font-bold text-red-600 px-2">
                                  Fechado neste dia
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 bg-slate-50 p-4 rounded-xl border border-slate-200/70">
                    Horário de funcionamento oculto no momento. Marque a opção acima se desejar exibir os dias e horários de atendimento.
                  </p>
                )}

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleGoToStep("info")}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs px-4 py-3 rounded-xl inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Etapa Anterior
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-3 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      {saving ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      Salvar
                    </button>

                    <button
                      type="button"
                      onClick={() => handleGoToStep("media")}
                      className="bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs px-5 py-3 rounded-xl inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
                    >
                      Próxima Etapa: Imagens & Vídeos
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ETAPA 3: LOGOMARCA, FOTO VITRINE, BANNER CAPA, GALERIA E VÍDEOS */}
            {formStep === "media" && (
              <div className="space-y-6">
                <div className="rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-2 border-[#FF7A00]/80 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="w-3 h-3 rounded-full bg-[#1DB954] animate-ping shrink-0 mt-1.5" />
                    <div>
                      <p className="text-xs sm:text-sm font-black text-slate-900 animate-pulse">
                        Precisa de ajuda para criar ou cadastrar suas imagens e vídeos?
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Nossa equipe monta ou ajusta suas artes e publica sua vitrine no guia. Chame agora no WhatsApp!
                      </p>
                    </div>
                  </div>

                  <a
                    href={mediaHelpWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-xs px-4 py-3 rounded-xl inline-flex items-center justify-center gap-2 shadow-sm shrink-0 transition"
                  >
                    <MessageCircle className="w-4 h-4 fill-white" />
                    Chamar no WhatsApp
                  </a>
                </div>

                <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-100 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="w-5 h-5 text-purple-600" />
                      <h2 className="font-extrabold text-slate-900">
                        3. Logo, Foto Vitrine, Banner Capa e Galeria ({gallery.length}/{maxPhotos} fotos do plano)
                      </h2>
                    </div>
                    <span className="text-[11px] font-bold bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-lg">
                      Fotos gravadas na hora • Máx. 1 MB final
                    </span>
                  </div>

                  <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-950 leading-relaxed">
                      <strong>Atenção (Obrigatório para liberação):</strong> Para que sua página seja aprovada e publicada no guia, é obrigatório enviar as <strong>3 imagens principais</strong> abaixo: <strong>1. Logomarca</strong>, <strong>2. Foto Vitrine (Card)</strong> e <strong>3. Banner Capa (Topo)</strong>.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* 1. LOGOMARCA QUADRADA */}
                    <div
                      className={`border-2 border-dashed rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                        logoUrl
                          ? "border-emerald-300 bg-emerald-50/20"
                          : "border-amber-400 bg-amber-50/30"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-3">
                          {logoUrl ? (
                            <img
                              src={logoUrl}
                              alt="Logo"
                              className="w-16 h-16 rounded-xl object-cover border bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400 font-bold shrink-0">
                              Logo *
                            </div>
                          )}
                          <div className="space-y-0.5">
                            <p className="text-xs font-extrabold text-slate-900">
                              1. Logomarca Quadrada *
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Tamanho: <strong>1024×1024px</strong> (1:1)
                            </p>
                            <p className="text-[10px] text-slate-400">
                              Exibe no perfil da empresa
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-bold text-slate-700">
                          🤖 Melhor no GPT: <span className="text-[#0A4D9C]">Quadrada (1:1)</span>
                        </div>
                      </div>

                      <label className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 px-3 py-2 rounded-xl cursor-pointer transition">
                        {uploadingLogo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-[#0A4D9C]" />
                        )}
                        {logoUrl ? "Trocar Logo" : "Enviar Logo *"}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadSingle(e, "logo")}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {/* 2. FOTO VITRINE */}
                    <div
                      className={`border-2 border-dashed rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                        showcaseUrl
                          ? "border-emerald-300 bg-blue-50/30"
                          : "border-amber-400 bg-amber-50/30"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-3">
                          {showcaseUrl ? (
                            <img
                              src={showcaseUrl}
                              alt="Foto Vitrine"
                              className="w-20 h-14 rounded-xl object-cover border bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-20 h-14 rounded-xl bg-blue-100/70 flex items-center justify-center text-[11px] text-[#0A4D9C] font-extrabold shrink-0 text-center px-1">
                              Vitrine *
                            </div>
                          )}
                          <div className="space-y-0.5">
                            <p className="text-xs font-extrabold text-slate-900">
                              2. Foto Vitrine (Card) *
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Tamanho: <strong>1536×1024px</strong> (3:2)
                            </p>
                            <p className="text-[10px] text-[#0A4D9C] font-semibold">
                              Capa do card na Home e Busca
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg bg-blue-100/80 px-2.5 py-1.5 text-[10px] font-bold text-[#0A4D9C]">
                          🤖 Melhor no GPT: <span className="underline">Horizontal (3:2)</span>
                        </div>
                      </div>

                      <label className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-extrabold bg-[#0A4D9C] hover:bg-[#062F63] text-white px-3 py-2 rounded-xl cursor-pointer transition">
                        {uploadingShowcase ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        {showcaseUrl ? "Trocar Foto Vitrine" : "Enviar Foto Vitrine *"}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadSingle(e, "showcase")}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {/* 3. BANNER CAPA */}
                    <div
                      className={`border-2 border-dashed rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                        coverUrl
                          ? "border-emerald-300 bg-emerald-50/20"
                          : "border-amber-400 bg-amber-50/30"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-3">
                          {coverUrl ? (
                            <img
                              src={coverUrl}
                              alt="Banner Capa"
                              className="w-24 h-12 rounded-xl object-cover border bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-24 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-[11px] text-slate-400 font-bold shrink-0">
                              Capa *
                            </div>
                          )}
                          <div className="space-y-0.5">
                            <p className="text-xs font-extrabold text-slate-900">
                              3. Banner Capa (Topo) *
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Tamanho: <strong>1200×400px</strong> (3:1)
                            </p>
                            <p className="text-[10px] text-slate-400">
                              Faixa panorâmica no topo da página
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-bold text-slate-700">
                          🤖 No GPT: <span className="text-[#0A4D9C]">Horizontal 3:1 panorâmico</span>
                        </div>
                      </div>

                      <label className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 px-3 py-2 rounded-xl cursor-pointer transition">
                        {uploadingCover ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-[#0A4D9C]" />
                        )}
                        {coverUrl ? "Trocar Banner Capa" : "Enviar Banner Capa *"}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadSingle(e, "cover")}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* GALERIA */}
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-slate-700">
                          Fotos da Galeria ({gallery.length} de {maxPhotos} fotos do plano)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          🤖 Melhor no GPT: <strong>Quadrada (1:1 • 1024×1024px)</strong> ou <strong>Vertical (2:3 • 1024×1536px)</strong> — aceita também fotos diretas do celular
                        </p>
                      </div>

                      {maxPhotos <= 0 ? (
                        <a
                          href={`https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
                            `Olá! Sou da empresa *${
                              name || "cadastrada"
                            }* (Plano *${currentPlanLabel}*) no Caldas Novas Online e gostaria de liberar fotos na galeria.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-[#1DB954] hover:bg-[#18a349] text-white px-3.5 py-2 rounded-xl shadow-xs shrink-0 self-start sm:self-auto transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5 fill-white" />
                          Falar no WhatsApp para Liberar Fotos
                        </a>
                      ) : gallery.length < maxPhotos ? (
                        <label className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-[#0A4D9C] hover:bg-[#062F63] text-white px-3.5 py-2 rounded-xl cursor-pointer shrink-0 self-start sm:self-auto">
                          {uploadingGallery ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          Adicionar Foto
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleUploadGalleryPhoto}
                            className="hidden"
                          />
                        </label>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPanelTab("plans")}
                          className="text-xs font-bold text-[#FF7A00] hover:underline cursor-pointer"
                        >
                          Limite atingido • Liberar mais fotos
                        </button>
                      )}
                    </div>

                    {maxPhotos <= 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
                        Seu plano atual (<strong>{currentPlanLabel}</strong>) possui <strong>0 fotos da galeria</strong> liberadas. Clique em <strong>Falar no WhatsApp para Liberar Fotos</strong> para ativar um pacote com fotos.
                      </div>
                    )}

                    {gallery.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                        {gallery.map((photo, idx) => (
                          <div
                            key={idx}
                            className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-50"
                          >
                            <img
                              src={photo}
                              alt={`Foto ${idx + 1}`}
                              className="w-full h-36 object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveGalleryPhoto(idx)}
                              className="absolute top-1.5 right-1.5 bg-red-600 text-white p-1.5 rounded-lg shadow opacity-90 hover:opacity-100"
                              title="Remover foto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* VÍDEOS DO YOUTUBE OU INSTAGRAM */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-100 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Youtube className="w-5 h-5 text-red-600" />
                        <h2 className="font-extrabold text-slate-900">
                          Vídeos — YouTube ou Instagram ({maxVideos} vídeo(s) liberados)
                        </h2>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Aceita links públicos do <strong>YouTube</strong> (vídeos/Shorts) ou <strong>Instagram</strong> (Reels/posts).
                      </p>
                    </div>

                    {maxVideos < 4 && (
                      <button
                        type="button"
                        onClick={() => setPanelTab("plans")}
                        className="inline-flex items-center justify-center gap-1.5 bg-[#FF7A00] hover:bg-orange-500 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl shadow-sm transition self-start sm:self-auto cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        Ver planos com vídeos
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Vídeo Principal Horizontal (YouTube ou Instagram — exibe primeiro em destaque)
                    </label>
                    {maxVideos >= 1 ? (
                      <input
                        type="url"
                        value={youtubeHorizontal}
                        onChange={(e) => {
                          setHasUnsavedChanges(true);
                          setYoutubeHorizontal(e.target.value);
                        }}
                        placeholder="https://www.youtube.com/watch?v=... ou https://www.instagram.com/reel/..."
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    ) : (
                      <div className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-400 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" /> Disponível a partir do Plano Vitrine — clique em &quot;Ver planos com vídeos&quot;
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <p className="text-xs font-bold text-slate-700">
                      Vídeos Verticais (YouTube Shorts ou Instagram Reels — {unlockedVerticalVideos} de 3 liberados)
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[
                        { num: 1, val: youtubeVertical1, set: setYoutubeVertical1 },
                        { num: 2, val: youtubeVertical2, set: setYoutubeVertical2 },
                        { num: 3, val: youtubeVertical3, set: setYoutubeVertical3 },
                      ].map((slot) => {
                        const isUnlocked = unlockedVerticalVideos >= slot.num;
                        return (
                          <div key={slot.num}>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Vídeo Vertical #{slot.num}
                            </label>
                            {isUnlocked ? (
                              <input
                                type="url"
                                value={slot.val}
                                onChange={(e) => {
                                  setHasUnsavedChanges(true);
                                  slot.set(e.target.value);
                                }}
                                placeholder="https://youtube.com/shorts/... ou instagram.com/reel/..."
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                              />
                            ) : (
                              <div className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-400 flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5" /> Exclusivo assinantes
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleGoToStep("hours")}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs px-4 py-3 rounded-xl inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Etapa Anterior
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={saving}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-3 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                      >
                        {saving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4" />
                        )}
                        Salvar
                      </button>

                      <button
                        type="button"
                        onClick={() => handleGoToStep("finish")}
                        className="bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs px-5 py-3 rounded-xl inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
                      >
                        Próxima Etapa: Cupom & Finalizar
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ETAPA 4: CUPOM DE DESCONTO, TERMOS E BOTÃO FINALIZAR */}
            {formStep === "finish" && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-100 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Ticket className="w-5 h-5 text-[#FF7A00]" />
                      <h2 className="font-extrabold text-slate-900">
                        4. Cupom de Desconto Exclusivo
                      </h2>
                      {!canUseCoupon && (
                        <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full">
                          <Lock className="w-3 h-3" /> Bloqueado pelo Admin
                        </span>
                      )}
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={canUseCoupon ? couponActive : false}
                        onChange={(e) => handleToggleCouponCheckbox(e.target.checked)}
                        className="w-4 h-4 accent-[#FF7A00]"
                      />
                      Ativar Cupom no Card e na Página
                    </label>
                  </div>

                  {!canUseCoupon ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#FF7A00] shrink-0" />
                        <span>
                          A função de cupom está temporariamente desativada pela moderação para este anúncio.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCouponUpgradeModal(true)}
                        className="bg-[#FF7A00] hover:bg-orange-500 text-slate-950 font-extrabold text-[11px] px-3.5 py-2 rounded-xl shrink-0 transition cursor-pointer self-start sm:self-auto"
                      >
                        Falar com Suporte
                      </button>
                    </div>
                  ) : (
                    couponActive && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Oferta do Cupom (%, brinde, etc.) *
                          </label>
                          <input
                            type="text"
                            value={couponTitle}
                            onChange={(e) => {
                              setHasUnsavedChanges(true);
                              setCouponTitle(e.target.value);
                            }}
                            placeholder="Ex: 5% OFF ou 1 refrigerante"
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Código do Cupom (opcional)
                          </label>
                          <input
                            type="text"
                            value={couponCode}
                            onChange={(e) => {
                              setHasUnsavedChanges(true);
                              setCouponCode(e.target.value);
                            }}
                            placeholder="Ex: CALDAS05"
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Regras (opcional)
                          </label>
                          <input
                            type="text"
                            value={couponRules}
                            onChange={(e) => {
                              setHasUnsavedChanges(true);
                              setCouponRules(e.target.value);
                            }}
                            placeholder="Válido de domingo a quinta"
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                          />
                        </div>
                      </div>
                    )
                  )}
                </div>

                <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 space-y-4">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#0A4D9C]" />
                    <h2 className="font-extrabold text-slate-900">
                      Regras do Guia e Termo de Responsabilidade
                    </h2>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600 leading-relaxed space-y-1.5">
                    <p>
                      <strong>1. Responsabilidade Integral:</strong> A empresa anunciante é responsável pela veracidade das informações, preços, promoções, direitos de imagem e cumprimento dos cupons divulgados em sua página.
                    </p>
                    <p>
                      <strong>2. Conduta e Proibições:</strong> É estritamente proibido publicar conteúdo ofensivo, ilegal, pornográfico, enganoso ou sem atividade comercial ou prestação de serviços legítima.
                    </p>
                    <p>
                      <strong>3. Moderação e Penalidades:</strong> Todo cadastro passa por vistoria prévia. Em caso de violação destas regras, fraudes ou reclamações fundamentadas de consumidores, o anúncio poderá ser <strong>bloqueado ou excluído automaticamente sem aviso prévio e sem direito a reembolso</strong> de eventuais planos contratados.
                    </p>
                  </div>

                  <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => {
                        setHasUnsavedChanges(true);
                        setAcceptedTerms(e.target.checked);
                      }}
                      className="w-4 h-4 mt-0.5 accent-[#0A4D9C] shrink-0"
                    />
                    <span className="text-xs font-bold text-slate-800">
                      Li, concordo com as regras do guia Caldas Novas Online e assumo total responsabilidade pelas informações e imagens publicadas. *
                    </span>
                  </label>

                  <div className="rounded-xl bg-purple-50/70 border border-purple-200/80 p-3.5 flex flex-wrap items-center gap-3 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 font-extrabold ${
                        category.trim() ? "text-emerald-700" : "text-amber-800"
                      }`}
                    >
                      {category.trim() ? "✅" : "⚠️"} Categoria
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-extrabold ${
                        isStepInfoComplete ? "text-emerald-700" : "text-amber-800"
                      }`}
                    >
                      {isStepInfoComplete ? "✅" : "⚠️"} Dados & Endereço
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-extrabold ${
                        logoUrl ? "text-emerald-700" : "text-amber-800"
                      }`}
                    >
                      {logoUrl ? "✅" : "⚠️"} Logo
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-extrabold ${
                        showcaseUrl ? "text-emerald-700" : "text-amber-800"
                      }`}
                    >
                      {showcaseUrl ? "✅" : "⚠️"} Foto Vitrine
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-extrabold ${
                        coverUrl ? "text-emerald-700" : "text-amber-800"
                      }`}
                    >
                      {coverUrl ? "✅" : "⚠️"} Banner Capa
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleGoToStep("media")}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs px-4 py-3.5 rounded-xl inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Etapa Anterior
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm px-8 py-4 rounded-2xl shadow-lg inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      {saving ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {saving
                        ? "SALVANDO E ENVIANDO..."
                        : isCreatingNewAd
                        ? "CADASTRAR NOVO ANÚNCIO"
                        : isApproved || isMasterUser
                        ? "SALVAR ALTERAÇÕES"
                        : "SALVAR E ENVIAR PARA APROVAÇÃO"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>
        )}

        {/* ABA 2: PLANOS & VISIBILIDADE */}
        {panelTab === "plans" && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  Aumente a visibilidade da {name || "sua empresa"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Seu plano atual é <strong>{currentPlanLabel}</strong> ({maxCategories}{" "}
                  {maxCategories === 1 ? "categoria" : "categorias"}, {maxPhotos} fotos e {maxVideos} vídeo(s)). Escolha um pacote abaixo para liberar mais recursos.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setPanelTab("edit")}
                className="text-xs font-bold text-[#0A4D9C] hover:underline shrink-0 cursor-pointer"
              >
                ← Voltar para edição
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              {plans.map((plan) => {
                const isFree = !plan.price || plan.price <= 0;
                const isBannerOnlyPlan =
                  (plan.maxPhotos ?? 0) === 0 && (plan.maxVideos ?? 0) === 0;
                const isMasterOrPurple =
                  plan.id === "master" ||
                  plan.id.includes("banner") ||
                  isBannerOnlyPlan;
                const isOrangeHighlight =
                  Boolean(plan.highlight) && !isMasterOrPurple;
                const formattedPrice = formatPlanPrice(plan);
                const planCats = Math.max(1, Number(plan.maxCategories) || 1);
                const isCurrentPlanCard =
                  (Boolean(planId) && plan.id === planId) ||
                  (!planId && isFree && isExplicitlyFree);

                const waMessage = `Olá! Sou da empresa *${
                  name || "cadastrada"
                }* no Caldas Novas Online e quero contratar o plano *${
                  plan.name
                }* (${formattedPrice}).`;
                const waUrl = `https://wa.me/${cleanMasterPhone}?text=${encodeURIComponent(
                  waMessage
                )}`;

                return (
                  <div
                    key={plan.id}
                    className={`rounded-3xl bg-white flex flex-col justify-between p-5 transition relative ${
                      isOrangeHighlight
                        ? "border-2 border-[#FF7A00] shadow-lg"
                        : isMasterOrPurple
                        ? "border-2 border-purple-500/80 shadow-md"
                        : "border border-slate-200/90 shadow-sm"
                    }`}
                  >
                    {plan.badgeText && (
                      <span
                        className={`absolute -top-3 left-1/2 -translate-x-1/2 text-[10px] font-black uppercase tracking-wider px-3 py-0.5 rounded-full shadow-xs whitespace-nowrap ${
                          isOrangeHighlight
                            ? "bg-[#FF7A00] text-slate-950"
                            : "bg-gradient-to-r from-purple-600 to-indigo-600 text-white"
                        }`}
                      >
                        {plan.badgeText}
                      </span>
                    )}

                    <div className="space-y-3">
                      <div>
                        <h3 className="text-lg font-black text-slate-900">
                          {plan.name}
                        </h3>
                        <p className="text-[11px] font-semibold text-slate-500">
                          {plan.subtitle}
                        </p>
                      </div>

                      <div className="pt-2 pb-2.5 border-b border-slate-100">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-black text-[#0A4D9C]">
                            {formattedPrice}
                          </span>
                          {!isFree && (
                            <span className="text-[11px] font-bold text-slate-500">
                              {plan.billingPeriod || "/mês"}
                            </span>
                          )}
                        </div>
                      </div>

                      <ul className="space-y-2 text-xs text-slate-700">
                        {isBannerOnlyPlan ? (
                          <li className="flex items-start gap-1.5 font-extrabold text-purple-900 bg-purple-50 p-2 rounded-lg">
                            <Megaphone className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                            <span>Exclusivo Full Banner (sem página interna)</span>
                          </li>
                        ) : (
                          <>
                            <li className="flex items-start gap-1.5 font-bold text-slate-900">
                              <FolderKanban className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                              <span>
                                Até {planCats}{" "}
                                {planCats === 1 ? "categoria" : "categorias"}
                              </span>
                            </li>

                            <li className="flex items-start gap-1.5 font-bold text-slate-900">
                              <ImageIcon className="w-3.5 h-3.5 text-[#0A4D9C] shrink-0 mt-0.5" />
                              <span>Até {plan.maxPhotos} fotos</span>
                            </li>

                            <li className="flex items-start gap-1.5 font-bold text-slate-900">
                              <Youtube className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                              <span>
                                {plan.maxVideos > 0
                                  ? `Até ${plan.maxVideos} vídeo(s)`
                                  : "Sem vídeos"}
                              </span>
                            </li>
                          </>
                        )}

                        {plan.hasFeaturedHome && (
                          <li className="flex items-start gap-1.5 font-extrabold text-amber-800 bg-amber-50 p-1.5 rounded-lg">
                            <Star className="w-3.5 h-3.5 text-[#FFB800] fill-[#FFB800] shrink-0 mt-0.5" />
                            <span>Destaque na Home</span>
                          </li>
                        )}

                        {plan.hasBannerHome && (
                          <li className="flex items-start gap-1.5 font-extrabold text-[#0A4D9C] bg-blue-50 p-1.5 rounded-lg">
                            <Megaphone className="w-3.5 h-3.5 text-[#0A4D9C] shrink-0 mt-0.5" />
                            <span>Full Banner Home</span>
                          </li>
                        )}

                        {plan.hasBannerSegment && (
                          <li className="flex items-start gap-1.5 font-extrabold text-[#0A4D9C] bg-blue-50 p-1.5 rounded-lg">
                            <Megaphone className="w-3.5 h-3.5 text-[#FF7A00] shrink-0 mt-0.5" />
                            <span>Full Banner Segmento</span>
                          </li>
                        )}

                        {(plan.features || []).map((feat, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-4 mt-4 border-t border-slate-100">
                      {isCurrentPlanCard ? (
                        <div className="w-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-extrabold text-[11px] py-2.5 px-3 rounded-xl text-center">
                          ✓ Seu Plano Atual
                        </div>
                      ) : isFree ? (
                        <div className="w-full bg-slate-100 text-slate-500 font-extrabold text-[11px] py-2.5 px-3 rounded-xl text-center">
                          Plano Base
                        </div>
                      ) : (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`w-full font-extrabold text-xs py-3 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 shadow-sm transition ${
                            isOrangeHighlight
                              ? "bg-[#1DB954] hover:bg-[#18a349] text-white"
                              : isMasterOrPurple
                              ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white"
                              : "bg-[#0A4D9C] hover:bg-[#062F63] text-white"
                          }`}
                        >
                          <MessageCircle className="w-3.5 h-3.5 fill-white shrink-0" />
                          <span>Ativar no WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* POP-UP: ALERTA AO SALVAR SEM CUPOM NO PLANO GRÁTIS */}
      {showNoCouponConfirmModal && (
        <div
          onClick={() => setShowNoCouponConfirmModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative space-y-4 text-center"
          >
            <button
              type="button"
              onClick={() => setShowNoCouponConfirmModal(false)}
              aria-label="Fechar"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-orange-100 text-[#FF7A00] flex items-center justify-center mx-auto">
              <Ticket className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-slate-900">
              Quer mesmo salvar sem cupom?
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Empresas que oferecem uma vantagem (como{" "}
              <strong>5% OFF</strong>, <strong>1 refrigerante grátis</strong> ou{" "}
              <strong>orçamento grátis</strong>) costumam chamar muito mais atenção e receber mais mensagens no WhatsApp.
            </p>

            <div className="pt-1 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowNoCouponConfirmModal(false);
                  setCouponActive(true);
                }}
                className="w-full bg-[#FF7A00] hover:bg-orange-500 text-slate-950 font-extrabold text-xs sm:text-sm py-3.5 px-5 rounded-2xl shadow-md transition cursor-pointer"
              >
                Adicionar Cupom Agora
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setShowNoCouponConfirmModal(false);
                  executeSaveBusiness();
                }}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-3 rounded-xl transition cursor-pointer"
              >
                Salvar mesmo sem cupom
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ALTERAÇÕES NÃO SALVAS AO TENTAR SAIR */}
      {pendingExitAction && (
        <div
          onClick={() => setPendingExitAction(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative space-y-4 text-center"
          >
            <button
              type="button"
              onClick={() => setPendingExitAction(null)}
              aria-label="Fechar"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-slate-900">
              Você precisa salvar as alterações!
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Existem alterações feitas na página de <strong>{name || "sua empresa"}</strong> que ainda não foram salvas. Se sair agora, o que não foi gravado será perdido.
            </p>

            <div className="pt-1 space-y-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  const actionToRun = pendingExitAction;
                  setPendingExitAction(null);
                  executeSaveBusiness(actionToRun);
                }}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm py-3.5 px-5 rounded-2xl shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Salvar Alterações Agora
              </button>

              <button
                type="button"
                onClick={() => {
                  const actionToRun = pendingExitAction;
                  setHasUnsavedChanges(false);
                  setPendingExitAction(null);
                  actionToRun();
                }}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2.5 rounded-xl transition cursor-pointer"
              >
                Sair sem Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POP-UP DE ALERTA: OBRIGATÓRIO ESCOLHER A CATEGORIA ANTES DE AVANÇAR */}
      {showCategoryRequiredModal && (
        <div
          onClick={() => setShowCategoryRequiredModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative space-y-4 text-center"
          >
            <button
              type="button"
              onClick={() => setShowCategoryRequiredModal(false)}
              aria-label="Fechar"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <FolderKanban className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-slate-900">
              Escolha sua Categoria Principal
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Antes de passar para a próxima etapa, selecione em qual{" "}
              <strong className="text-slate-950">Segmento / Categoria</strong> a sua empresa atua (ex: <em>Onde Comer, Saúde & Bem-estar, Casa & Reforma...</em>). Sem essa escolha (mínimo <strong>1 categoria</strong>) o cadastro não avança.
            </p>

            <button
              type="button"
              onClick={() => {
                setShowCategoryRequiredModal(false);
                setTimeout(() => {
                  categorySelectRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                  categorySelectRef.current?.focus();
                }, 80);
              }}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs sm:text-sm py-3.5 px-5 rounded-2xl shadow-md transition cursor-pointer"
            >
              Selecionar Categoria Agora
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE ALERTA: CAMPOS E IMAGENS OBRIGATÓRIOS PARA LIBERAÇÃO */}
      {missingRequirements.length > 0 && (
        <div
          onClick={() => setMissingRequirements([])}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative space-y-4"
          >
            <button
              type="button"
              onClick={() => setMissingRequirements([])}
              aria-label="Fechar"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-xl font-black text-slate-900">
                Complete seu Cadastro para Liberar
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Sem essas informações e imagens obrigatórias o seu cadastro <strong>não é liberado</strong> para publicação no guia:
              </p>
            </div>

            <ul className="bg-amber-50/90 border border-amber-200 rounded-2xl p-3.5 space-y-2 text-xs font-extrabold text-amber-950">
              {missingRequirements.map((item, idx) => (
                <li key={idx} className="flex items-center justify-between gap-2">
                  <span>• {item.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFormStep(item.step);
                      setMissingRequirements([]);
                    }}
                    className="text-[11px] font-black text-purple-700 underline shrink-0 cursor-pointer"
                  >
                    Preencher →
                  </button>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => {
                setFormStep(missingRequirements[0].step);
                setMissingRequirements([]);
              }}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs sm:text-sm py-3.5 px-5 rounded-2xl shadow-md transition cursor-pointer"
            >
              Completar Agora
            </button>
          </div>
        </div>
      )}

      {/* POP-UP CLEAN: SUPORTE CUPOM */}
      {showCouponUpgradeModal && (
        <div
          onClick={() => setShowCouponUpgradeModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative space-y-4 text-center"
          >
            <button
              type="button"
              onClick={() => setShowCouponUpgradeModal(false)}
              aria-label="Fechar"
              className="absolute top-4 right-4 text-slate-500 hover:text-slate-800 p-1.5 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-orange-100 text-[#FF7A00] flex items-center justify-center mx-auto">
              <Ticket className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-slate-900">
              Cupom de Desconto Exclusivo
            </h3>

            <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
              Solicite a reativação do recurso de cupom promocional diretamente com nossa equipe no WhatsApp.
            </p>

            <div className="pt-1 space-y-2.5">
              <a
                href={couponUnlockWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowCouponUpgradeModal(false)}
                className="w-full bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-xs sm:text-sm py-3.5 px-5 rounded-2xl shadow-md inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-5 h-5 fill-white" />
                Chamar no WhatsApp para Liberar
              </a>

              <button
                type="button"
                onClick={() => setShowCouponUpgradeModal(false)}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs py-2.5 rounded-xl transition cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POP-UP CLEAN DE CONFIRMAÇÃO AO SALVAR ALTERAÇÕES */}
      {showSavedSuccessModal && (
        <div
          onClick={() => setShowSavedSuccessModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative space-y-4 text-center"
          >
            <button
              type="button"
              onClick={() => setShowSavedSuccessModal(false)}
              aria-label="Fechar"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-slate-900">
              Salvo com Sucesso!
            </h3>

            <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
              As informações de <strong>{name}</strong> foram atualizadas no guia <strong>Caldas Novas Online</strong>.
            </p>

            <div className="pt-1 flex flex-col gap-2">
              {businessId && showProfileButton !== false && (
                <Link
                  href={`/empresa/${businessId}`}
                  target="_blank"
                  onClick={() => setShowSavedSuccessModal(false)}
                  className="w-full bg-blue-50 hover:bg-blue-100 text-[#0A4D9C] font-extrabold text-xs py-3 px-4 rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Visualizar Minha Página
                </Link>
              )}

              <button
                type="button"
                onClick={() => setShowSavedSuccessModal(false)}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm py-3.5 px-5 rounded-2xl shadow-md transition cursor-pointer"
              >
                OK, Continuar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POP-UP EXCLUSIVO: CATEGORIA EXPERIÊNCIAS */}
      {showExperienceModal && (
        <div
          onClick={() => setShowExperienceModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative space-y-4 text-center"
          >
            <button
              type="button"
              onClick={() => setShowExperienceModal(false)}
              aria-label="Fechar"
              className="absolute top-4 right-4 text-slate-500 hover:text-slate-800 p-1.5 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-cyan-100 text-cyan-800 flex items-center justify-center mx-auto">
              <Compass className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-slate-900">
              Categoria Exclusiva Rota Além das Águas
            </h3>

            <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
              A categoria <strong className="text-slate-950">Experiências</strong> é exclusiva para empresas associadas da <strong className="text-slate-950">Rota Além das Águas</strong> e passa por validação manual antes de aparecer neste segmento.
            </p>

            <p className="text-xs text-slate-800 font-medium bg-slate-100 border border-slate-300/90 rounded-xl p-3.5 leading-relaxed">
              Fique tranquilo: sua página continua funcionando normalmente nas demais categorias enquanto nossa equipe valida sua associação. Lembre-se também de clicar em <strong className="text-slate-950">Salvar</strong>!
            </p>

            <div className="pt-1 space-y-2.5">
              <a
                href={experienceApprovalWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowExperienceModal(false)}
                className="w-full bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-xs sm:text-sm py-3.5 px-5 rounded-2xl shadow-md inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-5 h-5 fill-white" />
                Solicitar Liberação no WhatsApp
              </a>

              <button
                type="button"
                onClick={() => setShowExperienceModal(false)}
                className="w-full bg-slate-200 hover:bg-slate-300 text-slate-900 font-extrabold text-xs py-3 rounded-xl transition cursor-pointer"
              >
                Entendi, continuar editando
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POP-UP DE CADASTRO RECEBIDO (2 ETAPAS) */}
      {showApprovalModal && (
        <div
          onClick={handleCloseApprovalModal}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative space-y-4 text-center"
          >
            <button
              type="button"
              onClick={handleCloseApprovalModal}
              aria-label="Fechar"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            {approvalStep === "next" ? (
              <>
                <h3 className="text-xl font-black text-slate-900">
                  {fastTrackClicked
                    ? "Obrigado! Já estamos organizando tudo"
                    : "Tudo certo por aqui!"}
                </h3>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Enquanto nossa equipe libera o anúncio de{" "}
                  <strong>{name}</strong>, o que você prefere fazer agora?
                </p>

                <div className="pt-2 space-y-2.5">
                  <Link
                    href="/"
                    onClick={handleCloseApprovalModal}
                    className="w-full bg-[#0A4D9C] hover:bg-[#062F63] text-white font-extrabold text-sm py-3.5 px-5 rounded-2xl shadow-md inline-flex items-center justify-center gap-2 transition"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Acessar o Guia
                  </Link>

                  <button
                    type="button"
                    onClick={handleCloseApprovalModal}
                    className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-3 rounded-xl transition cursor-pointer"
                  >
                    Continuar editando
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-xl font-black text-slate-900">
                  Cadastro Salvo com Sucesso!
                </h3>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Os dados da empresa <strong>{name}</strong> foram enviados para a nossa equipe de moderação. Num prazo de até <strong>48 horas</strong> seu anúncio estará publicado no guia <strong>Caldas Novas Online</strong>.
                </p>

                <div className="pt-2 space-y-2.5">
                  <a
                    href={fastTrackApprovalWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      setFastTrackClicked(true);
                      setApprovalStep("next");
                    }}
                    className="w-full bg-[#1DB954] hover:bg-[#18a349] text-white font-extrabold text-xs sm:text-sm py-3.5 px-5 rounded-2xl shadow-md inline-flex items-center justify-center gap-2 transition"
                  >
                    <MessageCircle className="w-5 h-5 fill-white" />
                    Clique aqui para acelerar sua publicação
                  </a>

                  <button
                    type="button"
                    onClick={() => setApprovalStep("next")}
                    className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-3 rounded-xl transition cursor-pointer"
                  >
                    Entendi, aguardar análise
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <Footer settings={settings} />
    </div>
  );
}

export default function BusinessDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#0A4D9C]" />
        </div>
      }
    >
      <BusinessDashboardContent />
    </Suspense>
  );
}
