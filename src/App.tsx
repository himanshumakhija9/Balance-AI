import React, { useState, useRef, useEffect, useMemo } from "react";
import { 
  Flame, 
  Dumbbell, 
  Wheat, 
  Droplet, 
  Camera, 
  Image as ImageIcon, 
  Activity, 
  Clock, 
  Heart, 
  Coffee,
  Trash2, 
  AlertCircle, 
  CheckCircle2, 
  ChevronRight, 
  RefreshCw, 
  Compass, 
  X, 
  Sparkles,
  Info,
  Sun,
  Moon,
  Cloud,
  CloudOff,
  Download,
  Scale,
  Settings,
  LogIn,
  LogOut,
  Edit,
  Save,
  Calendar,
  User,
  Leaf,
  Key,
  Lock,
  Coins,
  Eye,
  EyeOff,
  ExternalLink,
  ShieldCheck,
  Share2,
  Check,
  ArrowRight,
  ChevronDown,
  Search,
  Mic,
  Square
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { MealLog, MealAnalysisResponse } from "./types";
import BalanceScoreHero from "./components/BalanceScoreHero";
import WorthALookSection from "./components/WorthALookSection";
import BalanceScoreDetailSheet from "./components/BalanceScoreDetailSheet";
import LifestyleGoalModal from "./components/LifestyleGoalModal";
import { LifestyleGoal, normalizeGoal, calculateBalaviScore, computeWorthALookFlags, generateCoachNote } from "./lib/scoring";
import BalanceMealCard from "./components/BalanceMealCard";
import CalorieChart from "./components/CalorieChart";
import MealCard from "./components/MealCard";
import HistoryDateNavigator from "./components/HistoryDateNavigator";
import HistoryDailySummary from "./components/HistoryDailySummary";
import HistoryMealsCard from "./components/HistoryMealsCard";
import HistoryCalorieTrend from "./components/HistoryCalorieTrend";
import HistorySearchModal from "./components/HistorySearchModal";
import MealDetailModal from "./components/MealDetailModal";
import { calculateTargets, Lifestyle } from "./lib/nutrition";
import { auth, db, googleProvider } from "./firebase";
import { signInWithPopup, signOut, onAuthStateChanged, reauthenticateWithPopup, deleteUser, setPersistence, browserLocalPersistence } from "firebase/auth";
import { collection, doc, setDoc, deleteDoc, getDocs, query, writeBatch } from "firebase/firestore";
import { saveMealPhoto, deleteMealPhoto, clearAllMealPhotos, getAllMealPhotosMap } from "./lib/photoStore";

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function cleanForFirestore(obj: any): any {
  if (obj === undefined) return null;
  if (obj === null) return null;
  if (Array.isArray(obj)) return obj.map(item => cleanForFirestore(item));
  if (typeof obj === 'object') {
    const result: any = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value === undefined) continue;
      if (key === 'image' || key === 'photoUrl' || key === 'storagePath' || key === 'uploadedAt' || key === 'autoDeleteAt') continue;
      result[key] = cleanForFirestore(value);
    }
    return result;
  }
  return obj;
}

function compressImage(base64Str: string, maxWidth = 1200, maxHeight = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } else {
        resolve(base64Str);
      }
    };
    img.onerror = () => {
      resolve(base64Str);
    };
  });
}

function getCombinedWhatToDo(whatToDo?: string, bestTimeOfDay?: string): string {
  const cleanWhat = (whatToDo || "").trim();
  const cleanBest = (bestTimeOfDay || "").trim();
  if (!cleanWhat && !cleanBest) return "";
  if (!cleanWhat) return cleanBest;
  if (!cleanBest) return cleanWhat;
  if (cleanWhat.toLowerCase() === cleanBest.toLowerCase()) return cleanWhat;
  if (cleanWhat.toLowerCase().includes(cleanBest.toLowerCase())) return cleanWhat;
  if (cleanBest.toLowerCase().includes(cleanWhat.toLowerCase())) return cleanBest;

  let start = cleanBest;
  if (!start.endsWith(".") && !start.endsWith("!") && !start.endsWith("?")) {
    start += ".";
  }
  let end = cleanWhat;
  const firstChar = end.charAt(0);
  const rest = end.slice(1);
  const transition = "To support this and put this into active practice,";
  return `${start} ${transition} ${firstChar.toLowerCase()}${rest}`;
}

function parseLifestyleAdvice(advice: string) {
  let whatToDo = "";
  let whatNotToDo = "";
  if (!advice) return { whatToDo, whatNotToDo };

  const parts = advice.split(/❌|\bAVOID NOW\b|\bWHAT NOT TO DO\b/i);
  if (parts.length >= 2) {
    whatToDo = parts[0].replace(/✅|\bCAN DO\b|\bWHAT TO DO\b|[\*:]/gi, "").trim();
    whatNotToDo = parts[1].replace(/[\*:]/g, "").trim();
  } else {
    const lines = advice.split("\n").map(l => l.trim()).filter(Boolean);
    const todoLines = lines.filter(l => l.includes("✅") || l.toLowerCase().includes("can do") || l.toLowerCase().includes("what to do"));
    const avoidLines = lines.filter(l => l.includes("❌") || l.toLowerCase().includes("avoid") || l.toLowerCase().includes("what not to do"));
    if (todoLines.length > 0 || avoidLines.length > 0) {
      whatToDo = todoLines.map(l => l.replace(/✅|\bCAN DO\b|\bWHAT TO DO\b|[\*:]/gi, "").trim()).join(" ");
      whatNotToDo = avoidLines.map(l => l.replace(/❌|\bAVOID NOW\b|\bWHAT NOT TO DO\b|[\*:]/gi, "").trim()).join(" ");
    } else {
      whatToDo = advice;
    }
  }
  return { whatToDo, whatNotToDo };
}

const formatMacro = (val: number | undefined): string => {
  if (val === undefined || isNaN(val)) return "0";
  return (Math.round(val * 10) / 10).toString();
};

const formatCalories = (val: number | undefined): string => {
  if (val === undefined || isNaN(val)) return "0";
  return Math.round(val).toString();
};

const calculateMealPeriod = (mealName: string, hour: number): string => {
  const lowerName = (mealName || "").toLowerCase();
  if (lowerName.includes("breakfast") || lowerName.includes("morning")) return "Breakfast";
  if (lowerName.includes("lunch") || lowerName.includes("midday")) return "Lunch";
  if (lowerName.includes("afternoon snack")) return "Afternoon Snack";
  if (lowerName.includes("late night")) return "Late Night Snack";
  if (lowerName.includes("dinner") || lowerName.includes("supper")) return "Dinner";
  if (lowerName.includes("snack")) {
    if (hour >= 5 && hour < 11) return "Breakfast";
    if (hour >= 11 && hour < 15) return "Lunch";
    if (hour >= 15 && hour < 18) return "Afternoon Snack";
    if (hour >= 18 && hour < 22) return "Dinner";
    return "Late Night Snack";
  }
  if (hour >= 5 && hour < 11) return "Breakfast";
  if (hour >= 11 && hour < 15) return "Lunch";
  if (hour >= 15 && hour < 18) return "Afternoon Snack";
  if (hour >= 18 && hour < 22) return "Dinner";
  return "Late Night Snack";
};

const BrandMark = ({ size = 34 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 200 200" fill="none" className="shrink-0">
    <defs>
      <linearGradient id="bm-em" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5FE3AC"/>
        <stop offset="1" stopColor="#2FA671"/>
      </linearGradient>
      <linearGradient id="bm-gd" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#F6C868"/>
        <stop offset="1" stopColor="#F0913C"/>
      </linearGradient>
    </defs>
    <path d="M 106.8 44.4 A 56 56 0 0 1 155.6 93.2" stroke="url(#bm-gd)" strokeWidth="10" strokeLinecap="round"/>
    <path d="M 155.6 106.8 A 56 56 0 0 1 106.8 155.6" stroke="url(#bm-em)" strokeWidth="10" strokeLinecap="round"/>
    <path d="M 93.2 155.6 A 56 56 0 0 1 44.4 106.8" stroke="url(#bm-em)" strokeOpacity="0.62" strokeWidth="10" strokeLinecap="round"/>
    <path d="M 44.4 93.2 A 56 56 0 0 1 93.2 44.4" stroke="currentColor" strokeOpacity="0.9" strokeWidth="10" strokeLinecap="round"/>
    <circle cx="100" cy="100" r="6.5" fill="currentColor"/>
  </svg>
);

export default function App() {
  const [textInput, setTextInput] = useState("");
  const [imageInput, setImageInput] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Real-time Dynamic Local Clock
  const [currentTime, setCurrentTime] = useState("");
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Premium Dark Mode / Light Mode Theme state
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      const savedTheme = localStorage.getItem("mindful_flow_theme");
      if (savedTheme === "dark" || savedTheme === "light") {
        return savedTheme;
      }
    } catch {}
    return "dark";
  });

  // Sync document class and theme-color meta tag
  useEffect(() => {
    if (themeMode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    const metaTheme = document.querySelector("meta[name='theme-color']");
    if (metaTheme) {
      metaTheme.setAttribute("content", "#0D0D0D");
    }
  }, [themeMode]);

  // Cheers state for Strava-style kudos
  const [cheers, setCheers] = useState<Record<string, number>>(() => {
    try {
      const cached = localStorage.getItem("mindful_flow_meal_cheers");
      return cached ? JSON.parse(cached) : {};
    } catch (_) {
      return {};
    }
  });

  const handleCheer = (logId: string) => {
    const updated = { ...cheers, [logId]: (cheers[logId] || 0) + 1 };
    setCheers(updated);
    localStorage.setItem("mindful_flow_meal_cheers", JSON.stringify(updated));
  };

  // Unified Auth state variables
  const [user, setUser] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [profileFetched, setProfileFetched] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Personalized Diet Type indicating text
  const [dietType, setDietType] = useState<string>(() => {
    const saved = localStorage.getItem("mindful_flow_diet_type");
    if (!saved) return "";
    const valid = ["vegetarian", "vegan", "pescatarian", "non-vegetarian", "keto"];
    if (valid.includes(saved.toLowerCase())) {
      const match = ["Vegetarian", "Vegan", "Pescatarian", "Non-vegetarian", "Keto"].find(
        (v) => v.toLowerCase() === saved.toLowerCase()
      );
      return match || saved;
    }
    return "";
  });

  // Body weight state in kilograms
  const [bodyWeight, setBodyWeight] = useState<number>(() => {
    const cached = localStorage.getItem("mindful_flow_body_weight");
    return cached ? Number(cached) : 70;
  });

  // Body height state in centimeters
  const [bodyHeight, setBodyHeight] = useState<number>(() => {
    const cached = localStorage.getItem("mindful_flow_body_height");
    return cached ? Number(cached) : 170;
  });

  // Lifestyle / Activity Level state (sedentary, moderate, active)
  const [lifestyle, setLifestyle] = useState<Lifestyle>(() => {
    const cached = localStorage.getItem("mindful_flow_lifestyle");
    if (cached === 'sedentary' || cached === 'moderate' || cached === 'active') {
      return cached as Lifestyle;
    }
    return 'moderate';
  });

  // Lifestyle Goal state (balanced, strength, fat_loss, endurance)
  const [lifestyleGoal, setLifestyleGoal] = useState<LifestyleGoal>(() => {
    const cached = localStorage.getItem("mindful_flow_lifestyle_goal");
    return normalizeGoal(cached || undefined);
  });

  // Goal Setup Modal state (one-time overlay on launch/update)
  const [hasSeenGoalSetup, setHasSeenGoalSetup] = useState<boolean>(() => {
    return localStorage.getItem("balavie_has_seen_goal_setup") === "true";
  });
  const [showGoalSetupModal, setShowGoalSetupModal] = useState<boolean>(false);

  // Balance Score Explained bottom sheet state
  const [isScoreDetailOpen, setIsScoreDetailOpen] = useState<boolean>(false);

  // Unique chronological timestamps when app was active to trace long usage streak
  const [activeDates, setActiveDates] = useState<string[]>(() => {
    try {
      const localDates = localStorage.getItem("mindful_flow_active_dates");
      return localDates ? JSON.parse(localDates) : [];
    } catch {}
    return [];
  });

  // Cache last time donation reminder prompt was displayed
  const [lastDonationPromptDate, setLastDonationPromptDate] = useState<string | null>(() => {
    return localStorage.getItem("mindful_flow_last_donation_prompt");
  });

  // Remembers if checkout payment succeeded
  const [hasDonated, setHasDonated] = useState<boolean>(() => {
    return localStorage.getItem("mindful_flow_has_donated") === "true";
  });

  const [donationSuccessMessage, setDonationSuccessMessage] = useState<string | null>(null);
  const [selectedDonationAmount, setSelectedDonationAmount] = useState<number>(5);
  const [isCoffeeLoading, setIsCoffeeLoading] = useState(false);

  // Remembers if coffee callout card was shown to prevent repeated overlays
  const [showCoffeePrompt, setShowCoffeePrompt] = useState(false);

  // Synchronize or guest status banner indicator
  const [syncStatus, setSyncStatus] = useState<'syncing' | 'synced' | 'failed' | 'offline'>('offline');

  // Multi-screen layout navigation index
  const [activeTab, setActiveTab] = useState<'balance' | 'history' | 'settings'>('balance');

  // Historical meal logs loaded locally or synced from Firestore
  const [pastLogs, setPastLogs] = useState<MealLog[]>([]);

  // Selected date for History daily nutrition diary
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<Date>(() => new Date());

  // History secondary search modal state
  const [isHistorySearchOpen, setIsHistorySearchOpen] = useState(false);

  // Selected meal for detail view modal
  const [selectedMealForDetail, setSelectedMealForDetail] = useState<MealLog | null>(null);

  // Search filter query string
  const [searchQuery, setSearchQuery] = useState("");

  // Intermediate Gemini analysis session holding state in case of clarification dialog
  const [currentAnalysis, setCurrentAnalysis] = useState<MealAnalysisResponse | null>(null);
  const [clarificationAnswers, setClarificationAnswers] = useState<Record<string, string>>({});

  // Inline Log Edit mode variables
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCalories, setEditCalories] = useState<number>(0);
  const [editProtein, setEditProtein] = useState<number>(0);
  const [editCarbs, setEditCarbs] = useState<number>(0);
  const [editFat, setEditFat] = useState<number>(0);
  const [editFiber, setEditFiber] = useState<number>(0);
  const [tempEditDate, setTempEditDate] = useState("");
  const [tempEditTime, setTempEditTime] = useState("");

  // PWA elements holding states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isDietDropdownOpen, setIsDietDropdownOpen] = useState(false);

  // 18+ Age Verification & Onboarding States
  const [ageVerified18Plus, setAgeVerified18Plus] = useState<boolean>(() => {
    try {
      const cached = localStorage.getItem("mindful_flow_age_verification");
      if (cached) {
        const parsed = JSON.parse(cached);
        return Boolean(parsed?.ageVerified18Plus);
      }
    } catch (_) {}
    return false;
  });
  const [ageVerifiedAt, setAgeVerifiedAt] = useState<string | null>(() => {
    try {
      const cached = localStorage.getItem("mindful_flow_age_verification");
      if (cached) {
        const parsed = JSON.parse(cached);
        return parsed?.ageVerifiedAt || null;
      }
    } catch (_) {}
    return null;
  });
  const [agePolicyVersion, setAgePolicyVersion] = useState<string>(() => {
    try {
      const cached = localStorage.getItem("mindful_flow_age_verification");
      if (cached) {
        const parsed = JSON.parse(cached);
        return parsed?.agePolicyVersion || "1.0";
      }
    } catch (_) {}
    return "1.0";
  });
  const [ageCheckboxChecked, setAgeCheckboxChecked] = useState<boolean>(false);
  const [showOnboardingModal, setShowOnboardingModal] = useState<boolean>(false);

  // Gemini Data Processing Consent States
  const [geminiConsentGranted, setGeminiConsentGranted] = useState<boolean>(() => {
    try {
      const cached = localStorage.getItem("mindful_flow_gemini_consent");
      if (cached) {
        const parsed = JSON.parse(cached);
        return Boolean(parsed?.geminiConsentGranted);
      }
    } catch (_) {}
    return false;
  });
  const [geminiConsentTimestamp, setGeminiConsentTimestamp] = useState<string | null>(() => {
    try {
      const cached = localStorage.getItem("mindful_flow_gemini_consent");
      if (cached) {
        const parsed = JSON.parse(cached);
        return parsed?.geminiConsentTimestamp || null;
      }
    } catch (_) {}
    return null;
  });
  const [geminiConsentVersion, setGeminiConsentVersion] = useState<string>(() => {
    try {
      const cached = localStorage.getItem("mindful_flow_gemini_consent");
      if (cached) {
        const parsed = JSON.parse(cached);
        return parsed?.geminiConsentVersion || "1.0";
      }
    } catch (_) {}
    return "1.0";
  });
  const [geminiConsentCheckboxChecked, setGeminiConsentCheckboxChecked] = useState<boolean>(false);

  // User custom Gemini API key state (stored strictly in local environment / localStorage)
  const [customApiKey, setCustomApiKey] = useState<string>(() => {
    return localStorage.getItem("mindful_flow_custom_api_key") || "";
  });
  const [tempApiKeyInput, setTempApiKeyInput] = useState<string>(customApiKey);
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [apiKeySaveNotice, setApiKeySaveNotice] = useState<string | null>(null);

  // First-time Gemini API Key Intro Modal state (gated on 'Analyse meal' or PATH B recording stop)
  const [hasSeenKeyIntro, setHasSeenKeyIntro] = useState<boolean>(() => {
    return localStorage.getItem("hasSeenKeyIntro") === "true";
  });
  const [showKeyIntroModal, setShowKeyIntroModal] = useState<boolean>(false);

  const handleDismissKeyIntro = () => {
    localStorage.setItem("hasSeenKeyIntro", "true");
    setHasSeenKeyIntro(true);
    setShowKeyIntroModal(false);
  };

  const handleAddKeyFromIntro = () => {
    localStorage.setItem("hasSeenKeyIntro", "true");
    setHasSeenKeyIntro(true);
    setShowKeyIntroModal(false);
    setActiveTab("settings");
    setTimeout(() => {
      document.getElementById("ai-connection-section")?.scrollIntoView({ behavior: "smooth" });
    }, 150);
  };

  // Voice recording state (Browser SpeechRecognition)
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Voice recording refs
  const voiceTimerRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);
  const baseTextRef = useRef<string>("");
  const finalTranscriptRef = useRef<string>("");

  const startVoiceTimer = () => {
    if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    setRecordingSeconds(0);
    voiceTimerRef.current = setInterval(() => {
      setRecordingSeconds((prev) => {
        if (prev >= 59) {
          // Hard cap at 60 seconds - stop recognition
          if (voiceTimerRef.current) {
            clearInterval(voiceTimerRef.current);
            voiceTimerRef.current = null;
          }
          handleStopVoiceRecording();
          return 60;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const stopVoiceTimer = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
  };

  const cleanupVoiceRecording = () => {
    stopVoiceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch (_) {}
      recognitionRef.current = null;
    }
    setIsRecordingVoice(false);
  };

  const handleStartVoiceRecording = () => {
    setVoiceError(null);

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError("Speech recognition is not supported in this browser. Please type your meal.");
      return;
    }

    try {
      // If an existing recognition instance is somehow active, clean it up first
      if (recognitionRef.current) {
        cleanupVoiceRecording();
      }

      const recognition = new SpeechRec();

      // Key architectural fix: continuous = false so the session naturally ends after a single utterance
      // (or when user pauses / finishes), rather than needing to be kept alive indefinitely via restarts.
      // NO auto-restart-on-end logic exists, preventing browser result index resets from multiplying words.
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      // Store baseline existing text so voice input appends smoothly to existing input
      const currentText = textInput.trim();
      baseTextRef.current = currentText;
      finalTranscriptRef.current = "";

      let interimTranscript = "";

      recognition.onstart = () => {
        setIsRecordingVoice(true);
        setVoiceError(null);
        startVoiceTimer();
      };

      recognition.onresult = (event: any) => {
        // Reset interim guess completely on every event — never accumulate interim text
        interimTranscript = "";

        // Iterate strictly from event.resultIndex onwards
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          const piece = item[0]?.transcript || "";
          if (item.isFinal) {
            // Only finalized segments get permanently appended to finalTranscript
            finalTranscriptRef.current = finalTranscriptRef.current
              ? `${finalTranscriptRef.current} ${piece.trim()}`
              : piece.trim();
          } else {
            // Interim is an in-progress preview only, replaced each event
            interimTranscript = interimTranscript ? `${interimTranscript} ${piece}` : piece;
          }
        }

        // Combine finalized text + current active interim preview
        const spoken = (
          finalTranscriptRef.current +
          (interimTranscript ? (finalTranscriptRef.current ? " " : "") + interimTranscript : "")
        ).trim();

        const base = baseTextRef.current;
        const combined = base ? (spoken ? `${base} ${spoken}` : base) : spoken;
        setTextInput(combined);
      };

      recognition.onerror = (event: any) => {
        console.warn("Speech recognition error:", event?.error);
        if (event?.error === "not-allowed" || event?.error === "permission-denied") {
          setVoiceError("Microphone access is off. You can still type or upload a photo instead.");
        } else if (event?.error === "no-speech") {
          // No speech detected during the session
          setVoiceError("Didn't catch that — try again or type it in.");
        } else if (event?.error !== "aborted") {
          setVoiceError("Couldn't recognize speech. Try again or type it in.");
        }
        cleanupVoiceRecording();
      };

      recognition.onend = () => {
        // Recognition naturally ended (pause in speech or manually stopped).
        // CRITICAL: DO NOT auto-restart recognition here!
        stopVoiceTimer();
        setTextInput((prev) => prev.trim());
        setIsRecordingVoice(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      console.warn("Failed to start SpeechRecognition:", err);
      cleanupVoiceRecording();
      setVoiceError("Microphone could not be started. Try again or type it in.");
    }
  };

  const handleStopVoiceRecording = () => {
    stopVoiceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (_) {}
    }
    setTextInput((prev) => prev.trim());
    setIsRecordingVoice(false);
  };

  useEffect(() => {
    return () => {
      cleanupVoiceRecording();
    };
  }, []);

  // Meal Photo Sharing and Privacy Modal state
  const [sharingLog, setSharingLog] = useState<MealLog | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  const getShareText = (log: MealLog): string => {
    return `🥗 ${log.name}\n🔥 ${log.calories} kcal | 🥩 ${log.protein}g Protein | 🌾 ${log.carbs}g Carbs | 🥑 ${log.fat}g Fat\nLogged with Balavie`;
  };

  const handleNativeShare = async () => {
    if (!sharingLog) return;
    const shareText = getShareText(sharingLog);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Balavie Meal: ${sharingLog.name}`,
          text: shareText
        });
        setShareNotice("Shared successfully!");
        setTimeout(() => setShareNotice(null), 3000);
      } catch (e: any) {
        if (e.name !== 'AbortError') {
          handleCopyShareSummary();
        }
      }
    } else {
      handleCopyShareSummary();
    }
  };

  const handleCopyShareSummary = () => {
    if (!sharingLog) return;
    const shareText = getShareText(sharingLog);
    navigator.clipboard.writeText(shareText).then(() => {
      setShareNotice("Copied meal summary to clipboard!");
      setTimeout(() => setShareNotice(null), 3000);
    }).catch(() => {
      setShareNotice("Unable to copy to clipboard.");
    });
  };

  // Delete Account Modal and process state
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState<boolean>(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState<boolean>(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const [deleteAccountSuccess, setDeleteAccountSuccess] = useState<boolean>(false);

  const executeAccountDeletion = async () => {
    setIsDeletingAccount(true);
    setDeleteAccountError(null);

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error("No active signed-in user found. Please sign in first.");
      }

      // Force refresh the ID token
      let idToken = await currentUser.getIdToken(true);

      // Call server endpoint /api/delete-account
      let response = await fetch("/api/delete-account", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({ idToken })
      });

      let resData = await response.json().catch(() => ({}));

      // Handle token freshness / reauthentication requirement if necessary
      if (response.status === 401 && (resData.error === "auth/requires-recent-login" || resData.error?.includes("recent"))) {
        try {
          console.log("Reauthenticating user before account deletion...");
          await reauthenticateWithPopup(currentUser, googleProvider);
          idToken = await currentUser.getIdToken(true);

          response = await fetch("/api/delete-account", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${idToken}`
            },
            body: JSON.stringify({ idToken })
          });
          resData = await response.json().catch(() => ({}));
        } catch (reauthErr: any) {
          throw new Error("Reauthentication failed or was canceled. Recent authentication is required before account deletion can proceed.");
        }
      }

      if (!response.ok || resData.status !== "success" || !resData.authDeleted) {
        throw new Error(resData.error || resData.message || "Account deletion failed on server. Please try again.");
      }

      // Client-side cleanup double verification
      try {
        if (auth.currentUser) {
          await deleteUser(auth.currentUser).catch(() => {});
        }
      } catch (_) {}

      try {
        await signOut(auth).catch(() => {});
      } catch (_) {}

      // Clear local Balavie data and IndexedDB photos after cloud deletion succeeds
      await clearAllMealPhotos();
      localStorage.clear();
      setPastLogs([]);
      setUser(null);
      setCustomApiKey("");
      setTempApiKeyInput("");
      setSyncStatus("offline");
      setDeleteAccountSuccess(true);
      setIsDeletingAccount(false);

      // Auto-close modal after brief success presentation
      setTimeout(() => {
        setShowDeleteAccountModal(false);
        setDeleteAccountSuccess(false);
      }, 2500);

    } catch (err: any) {
      console.error("Account deletion failed:", err);
      setDeleteAccountError(err.message || "An unexpected error occurred during account deletion.");
      setIsDeletingAccount(false);
    }
  };

  const handleConfirmAgeVerification = async () => {
    if (!ageCheckboxChecked) return;
    const nowIso = new Date().toISOString();
    const versionStr = "1.0";

    setAgeVerified18Plus(true);
    setAgeVerifiedAt(nowIso);
    setAgePolicyVersion(versionStr);

    const record = {
      ageVerified18Plus: true,
      ageVerifiedAt: nowIso,
      agePolicyVersion: versionStr
    };
    localStorage.setItem("mindful_flow_age_verification", JSON.stringify(record));

    if (user) {
      try {
        await setDoc(doc(db, "users", user.uid, "profile", "settings"), {
          ageVerified18Plus: true,
          ageVerifiedAt: nowIso,
          agePolicyVersion: versionStr
        }, { merge: true });
      } catch (e) {
        console.warn("Could not sync age verification to Firestore:", e);
      }
    }

    setAgeCheckboxChecked(false);
    if (geminiConsentGranted) {
      setShowOnboardingModal(false);
    }
  };

  const handleConfirmGeminiConsent = async () => {
    if (!geminiConsentCheckboxChecked) return;
    const nowIso = new Date().toISOString();
    const versionStr = "1.0";

    setGeminiConsentGranted(true);
    setGeminiConsentTimestamp(nowIso);
    setGeminiConsentVersion(versionStr);

    const record = {
      geminiConsentGranted: true,
      geminiConsentTimestamp: nowIso,
      geminiConsentVersion: versionStr
    };
    localStorage.setItem("mindful_flow_gemini_consent", JSON.stringify(record));

    if (user) {
      try {
        await setDoc(doc(db, "users", user.uid, "profile", "settings"), {
          geminiConsentGranted: true,
          geminiConsentTimestamp: nowIso,
          geminiConsentVersion: versionStr
        }, { merge: true });
      } catch (e) {
        console.warn("Could not sync Gemini consent to Firestore:", e);
      }
    }

    setShowOnboardingModal(false);
    setGeminiConsentCheckboxChecked(false);
  };

  const handleSaveApiKey = async () => {
    if (!ageVerified18Plus || !geminiConsentGranted) {
      setApiKeySaveNotice("18+ verification and Gemini consent are required before saving an API key.");
      setShowOnboardingModal(true);
      return;
    }
    const trimmed = tempApiKeyInput.trim();
    setCustomApiKey(trimmed);
    localStorage.setItem("mindful_flow_custom_api_key", trimmed);
    localStorage.setItem("hasSeenKeyIntro", "true");
    setHasSeenKeyIntro(true);
    setApiKeySaveNotice("API Key saved securely in local storage! AI meal analysis enabled.");
    setTimeout(() => setApiKeySaveNotice(null), 4000);
  };

  const handleClearApiKey = () => {
    setCustomApiKey("");
    setTempApiKeyInput("");
    localStorage.removeItem("mindful_flow_custom_api_key");
    setApiKeySaveNotice("API Key removed.");
    setTimeout(() => setApiKeySaveNotice(null), 4000);
  };



  const formatAuthError = (err: any): string => {
    if (!err) return "Sign in failed. Please try again.";
    const code = err.code || "";
    const msg = err.message || String(err);

    if (code === "auth/popup-blocked") {
      return "Sign-in popup was blocked by your browser. Please tap Sign In again and allow popups if prompted.";
    }
    if (code === "auth/popup-closed-by-user") {
      return "Sign-in window was closed before completing.";
    }
    if (code === "auth/cancelled-popup-request") {
      return "Sign-in request was cancelled by a newer request.";
    }
    if (code === "auth/unauthorized-domain") {
      const currentDomain = typeof window !== "undefined" ? window.location.hostname : "this domain";
      return `Domain not authorized in Firebase (${currentDomain}). Please add "${currentDomain}" to Authorized Domains in Firebase Console > Authentication > Settings.`;
    }
    if (code === "auth/web-storage-unsupported") {
      return "Web storage or cookies are disabled/unsupported in this browser environment. Please enable third-party cookies or web storage in browser settings.";
    }
    if (code === "auth/operation-not-supported-in-this-environment") {
      return "Popup sign-in is not supported in this browser environment.";
    }
    if (code === "auth/operation-not-allowed") {
      return "Google Sign-In is not enabled in Firebase Console. Enable Google under Authentication > Sign-in method.";
    }
    if (code === "auth/network-request-failed") {
      return "Network error during sign-in. Please check your internet connection.";
    }
    if (code === "auth/user-disabled") {
      return "This user account has been disabled.";
    }

    let cleanMsg = msg.replace(/^Firebase:\ *Error\ *\(auth\//, "").replace(/\)\.$/, "");
    return `Sign-in error: ${cleanMsg || msg}`;
  };

  // Initialize Firebase Auth persistence and set up auth state listener
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch (pErr) {
        console.warn("Could not explicitly set auth persistence:", pErr);
      }

      const unsub = onAuthStateChanged(auth, (firebaseUser) => {
        if (isMounted) {
          setUser(firebaseUser);
          setAuthChecking(false);
        }
      });

      return unsub;
    };

    let unsubFn: (() => void) | null = null;
    initAuth().then(unsub => {
      if (unsub) unsubFn = unsub;
    });

    return () => {
      isMounted = false;
      if (unsubFn) unsubFn();
    };
  }, []);

  // Log active dates to calculate daily consistency streak
  useEffect(() => {
    const todayStr = new Date().toDateString();
    if (!activeDates.includes(todayStr)) {
      const updated = [...activeDates, todayStr];
      setActiveDates(updated);
      localStorage.setItem("mindful_flow_active_dates", JSON.stringify(updated));
      
      // Write to cloud profile if authenticated
      if (user) {
        try {
          setDoc(doc(db, "users", user.uid, "profile", "settings"), {
            activeDates: updated
          }, { merge: true });
        } catch(e) {}
      }
    }
  }, [user]);

  // Synchronize past logs on authentication
  useEffect(() => {
    const fetchLogsAndProfile = async () => {
      const cachedUserLogs = user ? localStorage.getItem(`mindful_flow_logs_${user.uid}`) : null;
      let initialUserLogs: MealLog[] = [];
      try {
        if (cachedUserLogs) {
          initialUserLogs = JSON.parse(cachedUserLogs);
          setPastLogs(initialUserLogs);
        }
      } catch(_) {}

      if (user) {
        setSyncStatus("syncing");
        localStorage.setItem("mindful_flow_last_uid", user.uid);
        
        // Migrate guest local logs to authenticated account
        try {
          const guestLogsStr = localStorage.getItem("mindful_flow_logs");
          if (guestLogsStr) {
            const guestLogs = JSON.parse(guestLogsStr) as MealLog[];
            if (guestLogs.length > 0) {
              const batch = writeBatch(db);
              guestLogs.forEach((log) => {
                const docRef = doc(db, "users", user.uid, "logs", log.id);
                batch.set(docRef, cleanForFirestore(log));
                initialUserLogs.push(log);
              });
              await batch.commit();
              localStorage.removeItem("mindful_flow_logs");
              
              initialUserLogs.sort((a, b) => {
                const timeA = a.epochTime || (a.dateStr ? new Date(a.dateStr).getTime() : 0) || 0;
                const timeB = b.epochTime || (b.dateStr ? new Date(b.dateStr).getTime() : 0) || 0;
                return timeB - timeA;
              });
              
              setPastLogs(initialUserLogs);
              localStorage.setItem(`mindful_flow_logs_${user.uid}`, JSON.stringify(initialUserLogs));
            }
          }
        } catch (e) {
          console.warn("Could not migrate guest logs:", e);
        }

        try {
          // Fetch settings
          const profilePath = `users/${user.uid}/profile`;
          const snap = await getDocs(query(collection(db, "users", user.uid, "profile")));
          snap.forEach((doc) => {
            if (doc.id === "settings") {
              const dat = doc.data();
              if (dat.dietType !== undefined) {
                setDietType(dat.dietType);
              }
              if (dat.bodyWeight !== undefined) {
                setBodyWeight(Number(dat.bodyWeight));
              }
              if (dat.bodyHeight !== undefined) {
                setBodyHeight(Number(dat.bodyHeight));
              }
              if (dat.lifestyle !== undefined && (dat.lifestyle === 'sedentary' || dat.lifestyle === 'moderate' || dat.lifestyle === 'active')) {
                setLifestyle(dat.lifestyle as Lifestyle);
                localStorage.setItem("mindful_flow_lifestyle", dat.lifestyle);
              }
              if (dat.activeDates !== undefined) {
                const parsedDates = Array.isArray(dat.activeDates) ? dat.activeDates : [];
                setActiveDates(parsedDates);
                localStorage.setItem("mindful_flow_active_dates", JSON.stringify(parsedDates));
              }
              if (dat.lastDonationPromptDate !== undefined) {
                setLastDonationPromptDate(dat.lastDonationPromptDate);
                localStorage.setItem("mindful_flow_last_donation_prompt", dat.lastDonationPromptDate);
              }
              if (dat.hasDonated !== undefined) {
                setHasDonated(Boolean(dat.hasDonated));
                localStorage.setItem("mindful_flow_has_donated", String(dat.hasDonated));
              }
              if (dat.ageVerified18Plus !== undefined) {
                const isVerified = Boolean(dat.ageVerified18Plus);
                setAgeVerified18Plus(isVerified);
                if (dat.ageVerifiedAt) setAgeVerifiedAt(String(dat.ageVerifiedAt));
                if (dat.agePolicyVersion) setAgePolicyVersion(String(dat.agePolicyVersion));
                localStorage.setItem("mindful_flow_age_verification", JSON.stringify({
                  ageVerified18Plus: isVerified,
                  ageVerifiedAt: dat.ageVerifiedAt || null,
                  agePolicyVersion: dat.agePolicyVersion || "1.0"
                }));
              }
              if (dat.geminiConsentGranted !== undefined) {
                const isConsent = Boolean(dat.geminiConsentGranted);
                setGeminiConsentGranted(isConsent);
                if (dat.geminiConsentTimestamp) setGeminiConsentTimestamp(String(dat.geminiConsentTimestamp));
                if (dat.geminiConsentVersion) setGeminiConsentVersion(String(dat.geminiConsentVersion));
                localStorage.setItem("mindful_flow_gemini_consent", JSON.stringify({
                  geminiConsentGranted: isConsent,
                  geminiConsentTimestamp: dat.geminiConsentTimestamp || null,
                  geminiConsentVersion: dat.geminiConsentVersion || "1.0"
                }));
              }
              if (dat.lifestyleGoal !== undefined) {
                const canonical = normalizeGoal(String(dat.lifestyleGoal));
                setLifestyleGoal(canonical);
                localStorage.setItem("mindful_flow_lifestyle_goal", canonical);
              }
            }
          });
          setProfileFetched(true);

          // Fetch logs
          const q = query(collection(db, "users", user.uid, "logs"));
          const logsSnap = await getDocs(q);
          const photosMap = await getAllMealPhotosMap();
          const logsList: MealLog[] = [];

          for (const docSnap of logsSnap.docs) {
            const logData = { id: docSnap.id, ...docSnap.data() } as MealLog;
            if (photosMap[docSnap.id]) {
              logData.image = photosMap[docSnap.id];
            }
            logsList.push(logData);
          }

          const mergedLogs = [...logsList];
          initialUserLogs.forEach(localLog => {
            if (!mergedLogs.some(l => l.id === localLog.id)) {
              if (photosMap[localLog.id]) {
                localLog.image = photosMap[localLog.id];
              }
              mergedLogs.push(localLog);
            }
          });

          mergedLogs.sort((a, b) => {
            const timeA = a.epochTime || (a.dateStr ? new Date(a.dateStr).getTime() : 0) || 0;
            const timeB = b.epochTime || (b.dateStr ? new Date(b.dateStr).getTime() : 0) || 0;
            return timeB - timeA;
          });

          setPastLogs(mergedLogs);
          localStorage.setItem(`mindful_flow_logs_${user.uid}`, JSON.stringify(mergedLogs.map(l => {
            const c = { ...l };
            delete c.image;
            return c;
          })));
          setSyncStatus("synced");
        } catch (err) {
          console.error("Sync error:", err);
          setSyncStatus("offline");
        }
      } else {
        // Guest mode
        try {
          const photosMap = await getAllMealPhotosMap();
          const localData = localStorage.getItem("mindful_flow_logs");
          let loadedLogs: MealLog[] = [];
          if (localData) {
            loadedLogs = JSON.parse(localData);
          } else {
            const lastUid = localStorage.getItem("mindful_flow_last_uid");
            if (lastUid) {
              const userCached = localStorage.getItem(`mindful_flow_logs_${lastUid}`);
              if (userCached) loadedLogs = JSON.parse(userCached);
            }
          }
          loadedLogs.forEach(l => {
            if (photosMap[l.id]) {
              l.image = photosMap[l.id];
            }
          });
          setPastLogs(loadedLogs);
          setSyncStatus("offline");
        } catch(e) {}
      }
    };

    if (!authChecking) {
      fetchLogsAndProfile();
    }
  }, [user, authChecking]);

  // Listen for PWA installation trigger
  useEffect(() => {
    const handleBeforePrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };
    window.addEventListener("beforeinstallprompt", handleBeforePrompt);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforePrompt);
  }, []);

  const triggerPwaInstallation = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`PWA decision: ${outcome}`);
    setDeferredPrompt(null);
    setIsInstallable(false);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/") && !file.name.match(/\.(jpg|jpeg|png|webp|heic|heif)$/i)) {
      setErrorMessage("Please select a valid image file (JPG, PNG, WebP).");
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      const rawBase64 = reader.result as string;
      if (!rawBase64 || typeof rawBase64 !== "string") {
        setErrorMessage("Could not load image file. Please try another photo.");
        return;
      }
      // Show raw image preview immediately for instant UI feedback
      setImageInput(rawBase64);
      setErrorMessage(null);

      // Compress asynchronously in background for storage & API payload
      try {
        const compressed = await compressImage(rawBase64, 1200, 1200, 0.82);
        if (compressed && compressed.startsWith("data:image/")) {
          setImageInput(compressed);
        }
      } catch (err) {
        console.warn("Image compression fallback triggered:", err);
      }
    };
    reader.onerror = () => setErrorMessage("Could not load image file. Please try another photo.");
    reader.readAsDataURL(file);
  };

  const removeCapturedImage = () => {
    setImageInput(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  // Submit to backend
  const submitAnalyzeMeal = async (answersOverride?: Record<string, string>) => {
    if (!ageVerified18Plus) {
      setErrorMessage("You must confirm you are at least 18 years old to use Balavie and Gemini AI features.");
      setShowOnboardingModal(true);
      return;
    }

    if (!geminiConsentGranted) {
      setErrorMessage("You must grant Gemini data-processing consent before analyzing meals.");
      setShowOnboardingModal(true);
      return;
    }

    if (!textInput.trim() && !imageInput) {
      setErrorMessage("Please type what you ate or snap a picture of your plate.");
      return;
    }

    const hasCustomKey = customApiKey && customApiKey.trim().length > 0;
    if (!hasCustomKey) {
      setShowKeyIntroModal(true);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const todayLogs = pastLogs.filter(log => {
        if (log.dateStr) return log.dateStr === new Date().toDateString();
        const todayFormatted = new Date().toLocaleString("en-US", { month: "short", day: "numeric" });
        return log.timestamp && log.timestamp.includes(todayFormatted);
      });

      const todayProtein = todayLogs.reduce((acc, log) => acc + (log.protein || 0), 0);
      const todayCarbs = todayLogs.reduce((acc, log) => acc + (log.carbs || 0), 0);
      const todayFat = todayLogs.reduce((acc, log) => acc + (log.fat || 0), 0);
      const todayFiber = todayLogs.reduce((acc, log) => {
        if (log.fiber !== undefined) return acc + log.fiber;
        return acc + Math.round((log.carbs || 0) * 0.1);
      }, 0);
      const todayPhosphorus = todayLogs.reduce((acc, log) => {
        if (log.phosphorus !== undefined) return acc + log.phosphorus;
        return acc + Math.round((log.protein || 0) * 6);
      }, 0);
      const todayAntioxidants = todayLogs.reduce((acc, log) => {
        if (log.antioxidants !== undefined) return acc + log.antioxidants;
        const name = (log.name || "").toLowerCase();
        if (name.includes("salad") || name.includes("garden") || name.includes("berry") || name.includes("spinach") || name.includes("greens") || name.includes("avocado") || name.includes("oat")) return acc + 6;
        return acc + 2;
      }, 0);

      const payload: any = {
        textInput,
        imageInput,
        localHour: new Date().getHours(),
        dietType,
        bodyWeight,
        customApiKey: hasCustomKey ? customApiKey.trim() : undefined,
        todayMacros: {
          protein: todayProtein,
          carbs: todayCarbs,
          fat: todayFat,
          fiber: todayFiber,
          phosphorus: todayPhosphorus,
          antioxidants: todayAntioxidants
        },
        history: pastLogs.map(l => ({
          name: l.name,
          calories: l.calories,
          protein: l.protein,
          carbs: l.carbs,
          fat: l.fat,
          timestamp: l.timestamp,
          mealPeriod: l.mealPeriod
        }))
      };

      if (answersOverride && currentAnalysis?.sessionKey) {
        payload.sessionKey = currentAnalysis.sessionKey;
        payload.clarificationAnswers = answersOverride;
      }

      const res = await fetch("/api/analyze-meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Add your Gemini API key in Settings to use AI meal analysis.");
      }

      const data: MealAnalysisResponse = await res.json();
      if ((data as any).error) {
        throw new Error((data as any).error);
      }
      
      if (data.status === "success") {
        setCurrentAnalysis(null);
        setClarificationAnswers({});
        setTextInput("");
        const currentCapturedImage = imageInput;
        setImageInput(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (cameraInputRef.current) cameraInputRef.current.value = "";

        if (data.mealAnalysis && data.insights) {
          const cleanName = data.mealAnalysis.name.toLowerCase().trim();
          const cleanInput = textInput.toLowerCase().trim();
          
          const matchedPrevLog = pastLogs.find(l => {
            if (!l.editedByUser) return false;
            const ln = l.name.toLowerCase().trim();
            return ln === cleanName || ln === cleanInput;
          });

          let finalCalories = data.mealAnalysis.calories;
          let finalProtein = data.mealAnalysis.protein;
          let finalCarbs = data.mealAnalysis.carbs;
          let finalFat = data.mealAnalysis.fat;
          let finalFiber = data.mealAnalysis.fiber;
          let finalPhosphorus = data.mealAnalysis.phosphorus;
          let finalAntioxidants = data.mealAnalysis.antioxidants;
          let portionDetectedToUse = data.mealAnalysis.portionDetected;
          let ingredientsToUse = data.mealAnalysis.ingredients;
          let isLearned = false;

          if (matchedPrevLog) {
            const hasDeviation = 
              Math.abs((matchedPrevLog.calories || 0) - (data.mealAnalysis.calories || 0)) > 1 ||
              Math.abs((matchedPrevLog.protein || 0) - (data.mealAnalysis.protein || 0)) > 0.5 ||
              Math.abs((matchedPrevLog.carbs || 0) - (data.mealAnalysis.carbs || 0)) > 0.5 ||
              Math.abs((matchedPrevLog.fat || 0) - (data.mealAnalysis.fat || 0)) > 0.5;

            if (hasDeviation) {
              finalCalories = matchedPrevLog.calories;
              finalProtein = matchedPrevLog.protein;
              finalCarbs = matchedPrevLog.carbs;
              finalFat = matchedPrevLog.fat;
              if (matchedPrevLog.fiber !== undefined) finalFiber = matchedPrevLog.fiber;
              if (matchedPrevLog.phosphorus !== undefined) finalPhosphorus = matchedPrevLog.phosphorus;
              if (matchedPrevLog.antioxidants !== undefined) finalAntioxidants = matchedPrevLog.antioxidants;
              portionDetectedToUse = matchedPrevLog.portionDetected || data.mealAnalysis.portionDetected;
              ingredientsToUse = matchedPrevLog.ingredients || data.mealAnalysis.ingredients;
              isLearned = true;
            }
          }

          const nameToUse = isLearned && matchedPrevLog ? matchedPrevLog.name : data.mealAnalysis.name;
          const newLogId = Math.random().toString(36).substring(2, 9) + Date.now().toString(36);

          if (currentCapturedImage) {
            saveMealPhoto(newLogId, currentCapturedImage).catch((err) => {
              console.warn("Could not save photo to IndexedDB:", err);
            });
          }

          const newLog: MealLog = {
            id: newLogId,
            timestamp: new Date().toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            }),
            name: nameToUse,
            image: currentCapturedImage || undefined,
            ownerUid: user ? user.uid : undefined,
            calories: finalCalories,
            protein: finalProtein,
            carbs: finalCarbs,
            fat: finalFat,
            fiber: finalFiber,
            phosphorus: finalPhosphorus,
            antioxidants: finalAntioxidants,
            portionDetected: portionDetectedToUse,
            ingredients: ingredientsToUse,
            digestBetter: (() => {
              const activeFlagsNow = computeWorthALookFlags(
                todayCalories + finalCalories,
                todayProtein + finalProtein,
                todayCarbs + finalCarbs,
                todayFat + finalFat,
                todayFiber + finalFiber,
                computedTargets,
                lifestyleGoal
              );
              return generateCoachNote(
                {
                  name: nameToUse,
                  calories: finalCalories,
                  protein: finalProtein,
                  carbs: finalCarbs,
                  fat: finalFat,
                  fiber: finalFiber,
                },
                activeFlagsNow,
                computedTargets,
                data.insights.digestBetter
              );
            })(),
            bestTimeOfDay: data.insights.bestTimeOfDay,
            activityToEliminate: data.insights.activityToEliminate,
            whatToDo: data.insights.whatToDo,
            whatNotToDo: data.insights.whatNotToDo,
            mealPeriod: calculateMealPeriod(nameToUse, new Date().getHours()),
            dateStr: new Date().toDateString(),
            epochTime: Date.now(),
            isLearned
          };

          const updatedLogs = [newLog, ...pastLogs];
          setPastLogs(updatedLogs);
          await saveLogToDb(newLog);
        }
      } else {
        setCurrentAnalysis(data);
        const initialAnswers: Record<string, string> = {};
        data.clarificationQuestions?.forEach(q => {
          initialAnswers[q] = "";
        });
        setClarificationAnswers(initialAnswers);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to analyze. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClarificationChange = (question: string, value: string) => {
    setClarificationAnswers(prev => ({ ...prev, [question]: value }));
  };

  const submitClarificationFeedback = () => {
    const answeredCount = Object.values(clarificationAnswers).filter((v: string) => v.trim()).length;
    if (answeredCount === 0) {
      setErrorMessage("Please write a quick response before submitting.");
      return;
    }
    submitAnalyzeMeal(clarificationAnswers);
  };

  const saveLogToDb = async (logToSave: MealLog) => {
    setSyncStatus("syncing");
    const logForLocalStorage = { ...logToSave };
    delete logForLocalStorage.image;

    if (user) {
      try {
        const cachedUserLogs = localStorage.getItem(`mindful_flow_logs_${user.uid}`);
        let parsed: MealLog[] = cachedUserLogs ? JSON.parse(cachedUserLogs) : [];
        parsed = parsed.filter(l => l.id !== logToSave.id);
        parsed.unshift(logForLocalStorage);
        localStorage.setItem(`mindful_flow_logs_${user.uid}`, JSON.stringify(parsed));
      } catch(_) {}

      try {
        const firestoreData = cleanForFirestore(logToSave);
        await setDoc(doc(db, "users", user.uid, "logs", logToSave.id), firestoreData);
        setSyncStatus("synced");
      } catch (e) {
        setSyncStatus("offline");
      }
    } else {
      try {
        const localData = localStorage.getItem("mindful_flow_logs");
        const logs = localData ? JSON.parse(localData) : [];
        const filtered = logs.filter((l: any) => l.id !== logToSave.id);
        filtered.unshift(logForLocalStorage);
        localStorage.setItem("mindful_flow_logs", JSON.stringify(filtered));
        setSyncStatus("offline");
      } catch(e) {}
    }
  };

  const startEditingLog = (log: MealLog) => {
    setEditingLogId(log.id);
    setEditName(log.name);
    setEditCalories(log.calories);
    setEditProtein(log.protein);
    setEditCarbs(log.carbs);
    setEditFat(log.fat);
    setEditFiber(log.fiber || 0);
    
    const pDate = new Date(log.dateStr || Date.now());
    const year = pDate.getFullYear();
    const month = String(pDate.getMonth() + 1).padStart(2, '0');
    const day = String(pDate.getDate()).padStart(2, '0');
    setTempEditDate(`${year}-${month}-${day}`);
    
    let timeStr = "12:00";
    if (log.timestamp && log.timestamp.includes(",")) {
      const tPart = log.timestamp.split(",")[1]?.trim();
      if (tPart) {
        const [hourMinStr, ampm] = tPart.split(" ");
        if (hourMinStr) {
          let [h, m] = hourMinStr.split(":").map(Number);
          if (ampm === "PM" && h < 12) h += 12;
          if (ampm === "AM" && h === 12) h = 0;
          timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        }
      }
    } else {
      const now = new Date();
      timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }
    setTempEditTime(timeStr);
  };

  const saveEditedLog = async () => {
    if (!editingLogId) return;
    const originalLog = pastLogs.find(l => l.id === editingLogId);
    if (!originalLog) return;

    const parsedDate = new Date(`${tempEditDate}T${tempEditTime}`);
    const newTimestamp = parsedDate.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    
    const updatedLog: MealLog = {
      ...originalLog,
      name: editName,
      calories: Number(editCalories),
      protein: Number(editProtein),
      carbs: Number(editCarbs),
      fat: Number(editFat),
      fiber: Number(editFiber),
      timestamp: newTimestamp,
      dateStr: parsedDate.toDateString(),
      epochTime: parsedDate.getTime(),
      mealPeriod: calculateMealPeriod(editName, parsedDate.getHours()),
      isLearned: false,
      editedByUser: true
    };

    await saveLogToDb(updatedLog);
    setPastLogs(prev => prev.map(l => l.id === editingLogId ? updatedLog : l));
    setEditingLogId(null);
  };

  const deleteHistoryLog = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    // Delete photo from local IndexedDB
    deleteMealPhoto(id).catch(() => {});

    setSyncStatus("syncing");
    setPastLogs(prev => prev.filter(item => item.id !== id));

    if (user) {
      try {
        const cachedUserLogs = localStorage.getItem(`mindful_flow_logs_${user.uid}`);
        if (cachedUserLogs) {
          const parsed = JSON.parse(cachedUserLogs).filter((item: any) => item.id !== id);
          localStorage.setItem(`mindful_flow_logs_${user.uid}`, JSON.stringify(parsed));
        }
      } catch(_) {}

      try {
        await deleteDoc(doc(db, "users", user.uid, "logs", id));
        setSyncStatus("synced");
      } catch (e) {
        setSyncStatus("offline");
      }
    } else {
      try {
        const localData = localStorage.getItem("mindful_flow_logs");
        if (localData) {
          const logs = JSON.parse(localData);
          const filtered = logs.filter((item: any) => item.id !== id);
          localStorage.setItem("mindful_flow_logs", JSON.stringify(filtered));
        }
        setSyncStatus("offline");
      } catch(e) {}
    }
  };

  const clearAllLogs = async () => {
    setSyncStatus("syncing");
    await clearAllMealPhotos();
    if (user) {
      try {
        const q = query(collection(db, "users", user.uid, "logs"));
        const snapshot = await getDocs(q);
        const batch = writeBatch(db);
        snapshot.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
        localStorage.removeItem(`mindful_flow_logs_${user.uid}`);
        setPastLogs([]);
        setSyncStatus("synced");
      } catch (e) {
        setSyncStatus("failed");
      }
    } else {
      localStorage.removeItem("mindful_flow_logs");
      setPastLogs([]);
      setSyncStatus("offline");
    }
  };

  const handleBuyMeACoffee = () => {
    setIsCoffeeLoading(true);
    setErrorMessage(null);
    try {
      setHasDonated(true);
      localStorage.setItem("mindful_flow_has_donated", "true");
      setDonationSuccessMessage(`Opening Stripe donation page to support Balavie! Thank you for supporting continued health innovation! 💖`);

      if (auth.currentUser) {
        try {
          setDoc(doc(db, "users", auth.currentUser.uid, "profile", "settings"), {
            hasDonated: true
          }, { merge: true });
        } catch (e) {
          console.warn("Could not save donation status to DB:", e);
        }
      }

      const donationUrl = "https://donate.stripe.com/7sY6oI0fQ0XQeiWcK9gIo00";
      window.open(donationUrl, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to proceed to donation page.");
    } finally {
      setIsCoffeeLoading(false);
    }
  };

  // Login handler using popup flow on desktop and Android Chrome
  const handleLogin = async () => {
    try {
      setErrorMessage(null);
      setAuthError(null);
      setIsLoggingIn(true);

      const result = await signInWithPopup(auth, googleProvider);
      if (result?.user) {
        setAuthError(null);
      }
    } catch (e: any) {
      console.error("Sign in error:", e);
      setAuthError(formatAuthError(e));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setUser(null);
      setPastLogs([]);
      localStorage.removeItem("mindful_flow_last_uid");
    } catch(e) {}
  };

  // Helper values for calculations
  const filteredLogs = pastLogs.filter(log => 
    log.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (log.ingredients || []).some(ing => ing.name.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const todayLogs = pastLogs.filter(log => {
    if (log.dateStr) return log.dateStr === new Date().toDateString();
    const todayFormatted = new Date().toLocaleString("en-US", { month: "short", day: "numeric" });
    return log.timestamp && log.timestamp.includes(todayFormatted);
  });

  const todayCalories = todayLogs.reduce((sum, item) => sum + (item.calories || 0), 0);
  const todayProtein = todayLogs.reduce((sum, item) => sum + (item.protein || 0), 0);
  const todayCarbs = todayLogs.reduce((sum, item) => sum + (item.carbs || 0), 0);
  const todayFat = todayLogs.reduce((sum, item) => sum + (item.fat || 0), 0);
  const todayFiber = todayLogs.reduce((sum, item) => {
    if (item.fiber !== undefined) return sum + item.fiber;
    return sum + Math.round((item.carbs || 0) * 0.1);
  }, 0);

  // User calculated targets
  const computedTargets = calculateTargets(bodyWeight, bodyHeight, lifestyle, lifestyleGoal);

  // Balavie Score details using Macro-First Algorithm
  const scoreDetails = calculateBalaviScore(
    todayCalories,
    todayProtein,
    todayCarbs,
    todayFat,
    todayFiber,
    computedTargets,
    lifestyleGoal
  );

  // "Worth a look" flags and paired recommendations (memoized to prevent flickering)
  const worthALookFlags = useMemo(() => {
    return computeWorthALookFlags(
      todayCalories,
      todayProtein,
      todayCarbs,
      todayFat,
      todayFiber,
      computedTargets,
      lifestyleGoal
    );
  }, [todayCalories, todayProtein, todayCarbs, todayFat, todayFiber, computedTargets, lifestyleGoal]);

  // Filtered meals specifically for the selected date in History
  const selectedHistoryDayLogs = pastLogs.filter(log => {
    const targetDateStr = selectedHistoryDate.toDateString();
    if (log.dateStr) return log.dateStr === targetDateStr;
    if (log.epochTime) return new Date(log.epochTime).toDateString() === targetDateStr;
    if (log.timestamp) {
      try {
        const parsed = new Date(log.timestamp);
        if (!isNaN(parsed.getTime())) return parsed.toDateString() === targetDateStr;
      } catch (_) {}
      const targetFormatted = selectedHistoryDate.toLocaleString("en-US", { month: "short", day: "numeric" });
      return log.timestamp.includes(targetFormatted);
    }
    return false;
  });

  const selectedHistoryCalories = selectedHistoryDayLogs.reduce((sum, item) => sum + (item.calories || 0), 0);
  const selectedHistoryProtein = selectedHistoryDayLogs.reduce((sum, item) => sum + (item.protein || 0), 0);
  const selectedHistoryCarbs = selectedHistoryDayLogs.reduce((sum, item) => sum + (item.carbs || 0), 0);
  const selectedHistoryFat = selectedHistoryDayLogs.reduce((sum, item) => sum + (item.fat || 0), 0);
  const selectedHistoryFiber = selectedHistoryDayLogs.reduce((sum, item) => {
    if (item.fiber !== undefined) return sum + item.fiber;
    return sum + Math.round((item.carbs || 0) * 0.1);
  }, 0);

  const daysTrackedCount = Array.from(new Set(
    pastLogs.map(log => {
      if (log.dateStr) return log.dateStr;
      if (log.timestamp) {
        try {
          const d = new Date(log.timestamp);
          if (!isNaN(d.getTime())) return d.toDateString();
        } catch (_) {}
      }
      return null;
    }).filter(Boolean)
  )).length;

  const currentStreak = (() => {
    // If no meals have been recorded today, active streak is 0
    if (todayLogs.length === 0) return 0;

    const sortedDates = Array.from(new Set(
      pastLogs.map(log => {
        if (log.dateStr) return new Date(log.dateStr).setHours(0,0,0,0);
        if (log.timestamp) {
          try {
            const d = new Date(log.timestamp);
            if (!isNaN(d.getTime())) return d.setHours(0,0,0,0);
          } catch (_) {}
        }
        return null;
      }).filter(Boolean) as number[]
    )).sort((a,b) => b - a);

    if (sortedDates.length === 0) return 0;

    let today = new Date();
    today.setHours(0,0,0,0);
    let check = today.getTime();

    // Today must have logged meals to start/continue a streak
    if (sortedDates[0] !== check) return 0;

    let streak = 1;
    let current = check;
    for (let i = 1; i < sortedDates.length; i++) {
      const diff = current - sortedDates[i];
      if (diff > 0 && diff <= 86400000 * 1.5) {
        streak++;
        current = sortedDates[i];
      } else {
        break;
      }
    }
    return streak;
  })();

  const usageStreak = currentStreak;

  const isDark = themeMode === 'dark';

  // Lifestyle options for protein and calorie weighting
  const lifestyles: { label: string; value: Lifestyle; desc: string; proteinRate: string }[] = [
    { label: "Sedentary", value: "sedentary", desc: "Desk job / minimal physical movement", proteinRate: "1.1g / kg" },
    { label: "Moderate", value: "moderate", desc: "Active 3-5 days / balanced exercise", proteinRate: "1.6g / kg" },
    { label: "Active", value: "active", desc: "Intense training / highly physical daily life", proteinRate: "2.1g / kg" },
  ];

  const handleLifestyleChange = (value: Lifestyle) => {
    setLifestyle(value);
    localStorage.setItem("mindful_flow_lifestyle", value);
    if (user) {
      try {
        setDoc(doc(db, "users", user.uid, "profile", "settings"), {
          lifestyle: value
        }, { merge: true });
      } catch(e) {}
    }
  };

  // Trigger one-time lifestyle goal setup modal for users
  useEffect(() => {
    if (!authChecking && ageVerified18Plus && geminiConsentGranted && !showOnboardingModal) {
      if (!hasSeenGoalSetup) {
        setShowGoalSetupModal(true);
      }
    }
  }, [authChecking, ageVerified18Plus, geminiConsentGranted, showOnboardingModal, hasSeenGoalSetup]);

  const handleSelectLifestyleGoal = (goal: LifestyleGoal) => {
    const canonical = normalizeGoal(goal);
    setLifestyleGoal(canonical);
    localStorage.setItem("mindful_flow_lifestyle_goal", canonical);
    setHasSeenGoalSetup(true);
    localStorage.setItem("balavie_has_seen_goal_setup", "true");
    if (user) {
      try {
        setDoc(
          doc(db, "users", user.uid, "profile", "settings"),
          { lifestyleGoal: canonical },
          { merge: true }
        );
      } catch (e) {}
    }
  };

  const handleUpdateLifestyleGoal = (goal: LifestyleGoal) => {
    const canonical = normalizeGoal(goal);
    setLifestyleGoal(canonical);
    localStorage.setItem("mindful_flow_lifestyle_goal", canonical);
    if (user) {
      try {
        setDoc(
          doc(db, "users", user.uid, "profile", "settings"),
          { lifestyleGoal: canonical },
          { merge: true }
        );
      } catch (e) {}
    }
  };

  // Preset eating preferences
  const diets = [
    { label: "Vegetarian", value: "Vegetarian" },
    { label: "Vegan", value: "Vegan" },
    { label: "Pescatarian", value: "Pescatarian" },
    { label: "Non-vegetarian", value: "Non-vegetarian" },
    { label: "Keto", value: "Keto" },
  ];

  const handleDietClick = (value: string) => {
    setDietType(value);
    localStorage.setItem("mindful_flow_diet_type", value);
    if (user) {
      try {
        setDoc(doc(db, "users", user.uid, "profile", "settings"), {
          dietType: value
        }, { merge: true });
      } catch(e) {}
    }
  };

  const handleWeightChange = (newWeight: number) => {
    const val = Math.max(30, Math.min(250, newWeight));
    setBodyWeight(val);
    localStorage.setItem("mindful_flow_body_weight", String(val));
    if (user) {
      try {
        setDoc(doc(db, "users", user.uid, "profile", "settings"), {
          bodyWeight: val
        }, { merge: true });
      } catch(e) {}
    }
  };

  const handleHeightChange = (newHeight: number) => {
    const val = Math.max(100, Math.min(250, newHeight));
    setBodyHeight(val);
    localStorage.setItem("mindful_flow_body_height", String(val));
    if (user) {
      try {
        setDoc(doc(db, "users", user.uid, "profile", "settings"), {
          bodyHeight: val
        }, { merge: true });
      } catch(e) {}
    }
  };

  const toggleTheme = () => {
    const nextTheme = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(nextTheme);
    localStorage.setItem("mindful_flow_theme", nextTheme);
  };

  // Get weekday formatting
  const formattedDay = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric"
  }).toUpperCase();

  return (
    <div className={`min-h-[100dvh] transition-colors duration-300 pb-[calc(92px+env(safe-area-inset-bottom,0px))] overflow-x-hidden ${isDark ? 'dark bg-[#0D0D0D] text-[#F5F2EC]' : 'bg-[#F3F6F1] text-[#15241B]'}`}>
      
      {/* Absolute Glow Background Accent */}
      <div className={`absolute top-0 inset-x-0 h-64 -z-10 pointer-events-none transition-opacity duration-300 ${isDark ? 'bg-gradient-to-b from-emerald-950/15 via-transparent to-transparent' : 'bg-gradient-to-b from-[#1CA35A]/5 via-transparent to-transparent'}`} />

      {/* Main Single Feed Stage */}
      <main className="w-full max-w-[430px] mx-auto px-3 sm:px-3.5 pt-safe space-y-2.5 box-border">

        {/* Header Switcher: Clean History Header on History tab vs Standard Branded Header Card on Balance & Settings */}
        {activeTab === 'history' ? (
          <div className="w-full">
            {/* Top row: 64px, padding 8px 4px, flex items-center justify-between */}
            <div className="w-full h-[64px] py-2 px-1 flex items-center justify-between">
              {/* Left: Balavie Logo with classy 'balance life' subtitle */}
              <div className="flex items-center gap-2.5 max-w-[150px] shrink-0">
                <BrandMark size={28} />
                <div className="flex flex-col text-left justify-center">
                  <div className="flex items-center gap-0.5 leading-none">
                    <span className={`font-sans text-[20px] font-bold tracking-tight ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                      bala
                    </span>
                    <span className="font-sans text-[20px] font-light tracking-tight bg-gradient-to-r from-[#F6C868] to-[#F0913C] bg-clip-text text-transparent font-black">
                      vie
                    </span>
                  </div>
                  <span className={`text-[8.5px] font-semibold tracking-[0.24em] uppercase font-sans mt-0.5 leading-tight ${
                    isDark ? 'text-[#A09A90]' : 'text-[#67776B]'
                  }`}>
                    balance life
                  </span>
                </div>
              </div>

              {/* Right-side controls (Gap: 8px) */}
              <div className="flex items-center gap-2 shrink-0">
                {/* Profile image/control (34px x 34px, rounded-full) */}
                {user?.photoURL ? (
                  <img 
                    src={user.photoURL} 
                    alt="avatar" 
                    className="w-[34px] h-[34px] rounded-full object-cover border border-[#1CA35A]/30 shrink-0" 
                  />
                ) : user ? (
                  <div className="w-[34px] h-[34px] rounded-full bg-[#1CA35A] dark:bg-[#3ECF8E] text-white flex items-center justify-center font-display font-extrabold text-xs shrink-0">
                    {user.displayName?.charAt(0) || "U"}
                  </div>
                ) : (
                  <button
                    onClick={() => setActiveTab('settings')}
                    title="Profile & Settings"
                    className={`w-[34px] h-[34px] rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                      isDark ? 'bg-[#1E1C1A] border-[#2C2A27] text-[#8B867E]' : 'bg-white border-[#E4EAE2] text-[#7D8A80]'
                    }`}
                  >
                    <User className="w-4 h-4 text-[#1CA35A] dark:text-[#3ECF8E]" />
                  </button>
                )}

                {/* Search button: 38px x 38px, search icon 20px in green */}
                <button
                  onClick={() => setIsHistorySearchOpen(true)}
                  title="Search meals"
                  aria-label="Search meals"
                  className={`w-[38px] h-[38px] rounded-xl border flex items-center justify-center cursor-pointer active:scale-[0.96] transition-all shadow-sm ${
                    isDark 
                      ? 'bg-[#1E1C1A] border-[#2C2A27] text-[#3ECF8E] hover:border-[#3ECF8E]/40' 
                      : 'bg-white border-[#E4EAE2] text-[#1CA35A] hover:border-[#1CA35A]/40'
                  }`}
                >
                  <Search className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* History Title: font size 22px, weight 700, line height 28px, margin-top 4px, margin-bottom 10px */}
            <h1
              className={`text-left text-[22px] font-bold leading-[28px] mt-1 mb-2.5 ${
                isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'
              }`}
            >
              History
            </h1>
          </div>
        ) : (
          /* Combined Branded Header Card with Balavie Logo and Google Sign-in for Balance and Settings */
          <div className={`w-full h-[72px] min-h-[72px] max-h-[72px] border rounded-[18px] p-[10px_14px] flex items-center justify-between gap-3 shadow-sm transition-all duration-300 box-border ${isDark ? 'bg-[#1E1C1A] border-[#2C2A27]' : 'bg-white border-[#E4EAE2]'}`}>
            {/* Left: Balavie Logo with classy 'balance life' subtitle */}
            <div className="flex items-center gap-2.5 max-w-[160px] shrink-0">
              <BrandMark size={28} />
              <div className="flex flex-col text-left justify-center">
                <div className="flex items-center gap-0.5 leading-none">
                  <span className={`font-sans text-[19px] font-bold tracking-tight ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                    bala
                  </span>
                  <span className="font-sans text-[19px] font-light tracking-tight bg-gradient-to-r from-[#F6C868] to-[#F0913C] bg-clip-text text-transparent font-black">
                    vie
                  </span>
                </div>
                <span className={`text-[8px] font-semibold tracking-[0.24em] uppercase font-sans mt-0.5 leading-tight ${
                  isDark ? 'text-[#A09A90]' : 'text-[#67776B]'
                }`}>
                  balance life
                </span>
              </div>
            </div>

            {/* Right: Google Sign-in Action or User Profile */}
            <div className="flex items-center justify-end shrink-0">
              {user ? (
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt="avatar" className="w-[34px] h-[34px] rounded-xl shrink-0 object-cover" />
                    ) : (
                      <div className="w-[34px] h-[34px] rounded-xl bg-[#1CA35A] text-white flex items-center justify-center font-display font-extrabold text-xs shrink-0">
                        {user.displayName?.charAt(0) || "U"}
                      </div>
                    )}
                  </div>
                  <button 
                    onClick={handleLogout}
                    className="w-[34px] h-[34px] border rounded-xl flex items-center justify-center hover:bg-red-500/10 hover:border-red-500/20 text-red-500 bg-transparent cursor-pointer transition-colors shrink-0"
                    title="Sign Out"
                    aria-label="Sign Out"
                  >
                    <LogOut className="w-[17px] h-[17px]" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleLogin}
                  disabled={isLoggingIn}
                  className="h-[38px] px-3 bg-[#1CA35A] dark:bg-[#3ECF8E] text-white font-sans text-[12px] font-semibold rounded-[11px] border-0 cursor-pointer active:scale-[0.98] transition-all shadow-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  {isLoggingIn ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Sign in</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Global Authentication Error Alert */}
        {authError && (
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs space-y-1 text-left">
            <div className="flex items-center justify-between font-bold">
              <div className="flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Authentication error</span>
              </div>
              <button 
                onClick={() => setAuthError(null)}
                className="p-0.5 border-0 bg-transparent text-red-500 hover:text-red-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[12px] leading-snug">{authError}</p>
          </div>
        )}

        {/* PWA launcher banner */}
        <AnimatePresence>
          {isInstallable && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={`border rounded-2xl p-3.5 flex gap-3 items-center justify-between shadow-sm ${isDark ? 'bg-[#1E1C1A] border-[#2C2A27]' : 'bg-white border-[#E4EAE2]'}`}
            >
              <div className="flex gap-2.5 items-center min-w-0">
                <div className="p-2 bg-[#1CA35A] rounded-xl text-white shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <div className="text-left min-w-0">
                  <h4 className="text-xs font-bold font-sans truncate">Install Balavie</h4>
                  <p className="text-[10px] font-mono opacity-60 truncate">Instant offline dashboard</p>
                </div>
              </div>
              <button 
                onClick={triggerPwaInstallation}
                className="py-1.5 px-3 bg-[#1CA35A] text-white hover:opacity-90 font-mono text-[10px] font-bold rounded-lg border-0 cursor-pointer shrink-0"
              >
                INSTALL
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Header Greeting layout (Main Dashboard only): 21px 700 greeting, 12px date, 32px streak badge */}
        {activeTab === 'balance' && (
          <div className="w-full max-h-[54px] my-1 flex items-center justify-between gap-2">
            <div className="text-left min-w-0">
              <h2 className={`font-sans text-[21px] font-bold leading-[25px] tracking-tight truncate ${isDark ? "text-[#F5F2EC]" : "text-[#15241B]"}`}>
                {user?.displayName ? `Go for it, ${user.displayName.split(" ")[0]}!` : "Go for it, Athlete!"}
              </h2>
              <p className={`font-sans text-[12px] leading-[16px] mt-0.5 truncate ${isDark ? "text-[#8B867E]" : "text-[#7D8A80]"}`}>
                {new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "short" })}
              </p>
            </div>
            {usageStreak > 0 ? (
              <div className="h-[32px] px-2.5 rounded-[16px] flex items-center gap-1 bg-[#FF7A1A]/10 dark:bg-[#FF9440]/10 border border-[#FF7A1A]/20 text-[#FF7A1A] dark:text-[#FF9440] text-[11px] font-semibold shrink-0">
                <Flame className="w-4 h-4 fill-current" />
                <span>{usageStreak}-day streak</span>
              </div>
            ) : (
              <div className="h-[32px] px-2.5 rounded-[16px] flex items-center gap-1 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#8B867E] dark:text-[#7D8A80] text-[11px] font-semibold shrink-0">
                <Flame className="w-4 h-4 opacity-60" />
                <span>0-day streak</span>
              </div>
            )}
          </div>
        )}

        {/* ==================== SCREEN 1: BALANCE ==================== */}
        {activeTab === 'balance' && (
          <div className="space-y-2.5">
            
            {/* 1. Hero Balance Score (Dominant Visual Weight, Tappable to View Sheet) */}
            <BalanceScoreHero 
              finalScore={scoreDetails.finalScore}
              hasLogged={scoreDetails.hasLogged}
              onOpenExplanation={() => setIsScoreDetailOpen(true)}
              isDark={isDark}
            />

            {/* 2. 'Worth a look' Section & Paired Recommendations (Conditional, Max 2 Flags) */}
            <WorthALookSection 
              flags={worthALookFlags}
              hasLogged={scoreDetails.hasLogged}
              isDark={isDark}
            />

            {/* 3. Log a Meal Card */}
            <div className={`w-full rounded-[18px] border p-3 shadow-sm text-left transition-colors duration-300 box-border ${isDark ? 'bg-[#1E1C1A] border-[#2C2A27]' : 'bg-white border-[#E4EAE2]'}`}>
              <h3 className={`text-[16px] font-semibold leading-[20px] mb-2 ${isDark ? "text-[#F5F2EC]" : "text-[#15241B]"}`}>
                Log a meal
              </h3>

              <div className="space-y-2">
                {isRecordingVoice ? (
                  /* Active recording UI */
                  <div className={`w-full h-[60px] min-h-[60px] max-h-[60px] px-3.5 rounded-[11px] border border-[#FF7A1A] dark:border-[#FF9440] flex items-center justify-between box-border transition-all ${
                    isDark ? 'bg-[#0D0D0D]' : 'bg-[#F3F6F1]'
                  }`}>
                    {/* Left: Red recording dot + animated waveform */}
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                      <div className="flex items-center gap-1 h-6">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <motion.span
                            key={i}
                            className="w-[3px] bg-[#FF7A1A] dark:bg-[#FF9440] rounded-full"
                            animate={{
                              height: ["6px", "22px", "10px", "24px", "8px"],
                            }}
                            transition={{
                              duration: 0.8 + (i % 3) * 0.2,
                              repeat: Infinity,
                              repeatType: "mirror",
                              ease: "easeInOut",
                              delay: i * 0.12,
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Center: Elapsed timer (m:ss) */}
                    <div className="flex-1 text-center px-2 min-w-0">
                      <div className="flex flex-col items-center justify-center overflow-hidden">
                        <span className="font-mono text-[13px] font-semibold text-[#15241B] dark:text-[#F5F2EC] leading-tight">
                          {Math.floor(recordingSeconds / 60)}:{(recordingSeconds % 60).toString().padStart(2, '0')}
                        </span>
                        <span className="text-[10px] text-[#FF7A1A] dark:text-[#FF9440] font-medium tracking-wide uppercase mt-0.5">
                          Listening…
                        </span>
                      </div>
                    </div>

                    {/* Right: Stop button (filled square icon) */}
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={handleStopVoiceRecording}
                        aria-label="Stop recording"
                        title="Stop recording"
                        className="w-[32px] h-[32px] rounded-lg bg-[#FF7A1A] dark:bg-[#FF9440] text-white flex items-center justify-center cursor-pointer border-0 shadow-sm active:scale-95 transition-all"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Standard text field with mic icon */
                  <div className="relative w-full h-[60px]">
                    <textarea
                      value={textInput}
                      onChange={(e) => {
                        setTextInput(e.target.value);
                        if (voiceError) setVoiceError(null);
                      }}
                      placeholder="Describe what you ate, or tap the mic"
                      rows={2}
                      className={`w-full h-[60px] min-h-[60px] max-h-[60px] pt-[10px] pb-[10px] pl-[12px] pr-[38px] border rounded-[11px] text-[13px] leading-[18px] focus:outline-none focus:ring-1 transition-colors resize-none box-border ${
                        isDark 
                          ? 'bg-[#0D0D0D] border-[#2C2A27] text-[#F5F2EC] placeholder-[#7A766E] focus:ring-[#3ECF8E] focus:border-transparent' 
                          : 'bg-[#F3F6F1] border-[#E4EAE2] text-[#15241B] placeholder-[#8B978D] focus:ring-[#1CA35A] focus:border-transparent'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={handleStartVoiceRecording}
                      aria-label="Record voice description"
                      title="Tap to speak"
                      className={`absolute right-[10px] top-1/2 -translate-y-1/2 w-[28px] h-[28px] rounded-full flex items-center justify-center transition-all cursor-pointer border-0 ${
                        isDark
                          ? 'bg-[#1E1C1A] text-[#A8A49C] hover:text-[#3ECF8E] hover:bg-[#2C2A27]'
                          : 'bg-[#E4EAE2] text-[#5D6B60] hover:text-[#1CA35A] hover:bg-[#D5DED3]'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Inline voice error note */}
                {voiceError && (
                  <p className={`text-[12px] leading-[16px] transition-opacity ${
                    isDark ? 'text-[#8B867E]' : 'text-[#7D8A80]'
                  }`}>
                    {voiceError}
                  </p>
                )}

                {/* Uploaded photo strip */}
                {imageInput && (
                  <div className="flex items-center gap-2.5 p-2 rounded-[11px] bg-orange-500/10 border border-orange-500/20 overflow-hidden">
                    <div className="w-9 h-9 rounded-[8px] overflow-hidden shrink-0 border border-orange-500/20 bg-black/10 relative">
                      <img 
                        src={imageInput} 
                        alt="Meal preview" 
                        className="w-full h-full object-cover" 
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <p className="text-[11px] truncate font-semibold text-[#FF7A1A] dark:text-[#FF9440] flex items-center gap-1">
                        <span>Meal photo attached</span>
                      </p>
                      <p className="text-[10px] opacity-75 truncate">Will be saved and analyzed with your meal</p>
                    </div>
                    <button 
                      onClick={removeCapturedImage}
                      className="p-1 rounded-full text-red-500 hover:bg-red-500/10 border-0 bg-transparent cursor-pointer active:scale-95 transition-all"
                      title="Remove photo"
                      aria-label="Remove photo"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Camera / Gallery Row: 2 Equal Columns (50% each), height 44px */}
                <div className="grid grid-cols-2 gap-2 h-[44px]">
                  {/* Camera Button */}
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    aria-label="Open Camera"
                    className={`h-[44px] px-2 rounded-[11px] border text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer bg-transparent transition-all active:scale-[0.98] ${
                      isDark 
                        ? 'border-[#2C2A27] text-[#A8A49C] hover:bg-[#2C2A27]' 
                        : 'border-[#E4EAE2] text-[#5D6B60] hover:bg-[#F3F6F1]'
                    }`}
                  >
                    <Camera className="w-[17px] h-[17px] text-[#FF7A1A] dark:text-[#FF9440]" />
                    <span>Camera</span>
                  </button>
                  <input
                    type="file"
                    ref={cameraInputRef}
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />

                  {/* Gallery Button */}
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Open Gallery"
                    className={`h-[44px] px-2 rounded-[11px] border text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer bg-transparent transition-all active:scale-[0.98] ${
                      isDark 
                        ? 'border-[#2C2A27] text-[#A8A49C] hover:bg-[#2C2A27]' 
                        : 'border-[#E4EAE2] text-[#5D6B60] hover:bg-[#F3F6F1]'
                    }`}
                  >
                    <ImageIcon className="w-[17px] h-[17px] opacity-70" />
                    <span>Gallery</span>
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </div>

                {/* Analyse Meal Button: Separate Row Beneath Camera/Gallery, height 44px */}
                <button
                  onClick={() => submitAnalyzeMeal()}
                  disabled={isLoading || (!textInput.trim() && !imageInput)}
                  aria-label="Analyse meal"
                  className={`w-full h-[44px] mt-2 rounded-[11px] text-white font-sans font-semibold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer transition-all border-0 shadow-sm active:scale-[0.98] ${
                    isLoading || (!textInput.trim() && !imageInput)
                      ? 'bg-[#FF7A1A]/30 dark:bg-[#FF9440]/30 text-white/70 cursor-not-allowed'
                      : 'bg-[#FF7A1A] dark:bg-[#FF9440] hover:opacity-95 shadow-[0_4px_14px_rgba(255,122,26,0.25)]'
                  }`}
                >
                  {isLoading ? (
                    <>
                      <RefreshCw className="w-[17px] h-[17px] animate-spin" />
                      <span>Analysing…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-[17px] h-[17px]" />
                      <span>Analyse meal</span>
                    </>
                  )}
                </button>
              </div>

              {/* Stage 2 Clarification dialog */}
              <AnimatePresence>
                {currentAnalysis && currentAnalysis.status === "clarification_needed" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="border-t pt-3 mt-3 space-y-2.5"
                  >
                    <div className="p-3 rounded-xl border border-orange-500/20 bg-orange-500/5 space-y-2">
                      <div className="flex items-center gap-2 text-[#FF7A1A] dark:text-[#FF9440]">
                        <Info className="w-4 h-4" />
                        <span className="text-[12px] font-semibold">
                          Clarification needed for calibrating your ideal range
                        </span>
                      </div>
                      
                      <div className="space-y-2.5">
                        {currentAnalysis.clarificationQuestions?.map((q, idx) => (
                          <div key={idx} className="space-y-1">
                            <label className="text-[11px] font-medium leading-normal block">
                              {q}
                            </label>
                            <input
                              type="text"
                              value={clarificationAnswers[q] || ""}
                              onChange={(e) => handleClarificationChange(q, e.target.value)}
                              placeholder="Describe briefly (e.g. 1 medium chicken breast, skinless)"
                              className={`w-full p-2 border rounded-lg text-xs focus:outline-none ${
                                isDark 
                                  ? 'bg-[#141312] border-[#2C2A27] text-[#F5F2EC] focus:ring-1 focus:ring-[#FF9440]' 
                                  : 'bg-[#F3F6F1] border-[#E4EAE2] text-[#15241B] focus:ring-1 focus:ring-[#FF7A1A]'
                              }`}
                            />
                          </div>
                        ))}
                      </div>

                      <div className="pt-1.5 flex gap-2">
                        <button
                          onClick={() => {
                            setCurrentAnalysis(null);
                            setClarificationAnswers({});
                          }}
                          className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold bg-transparent border cursor-pointer ${
                            isDark ? 'border-[#2C2A27] text-[#7A766E]' : 'border-[#E4EAE2] text-[#8B978D]'
                          }`}
                        >
                          Reset
                        </button>
                        <button
                          onClick={submitClarificationFeedback}
                          disabled={isLoading}
                          className="flex-1 py-1.5 bg-[#FF7A1A] dark:bg-[#FF9440] hover:opacity-95 text-white text-[11px] font-bold rounded-lg border-0 cursor-pointer"
                        >
                          Submit answer
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Error or Informational Setup notice */}
              {errorMessage && (
                (errorMessage.toLowerCase().includes("api key") || errorMessage.toLowerCase().includes("gemini")) ? (
                  <div className={`flex items-center justify-between gap-3 p-3 rounded-[14px] border text-xs mt-2.5 transition-colors ${
                    isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'
                  }`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-[9px] bg-[#1CA35A]/10 text-[#1CA35A] dark:text-[#3ECF8E] flex items-center justify-center shrink-0">
                        <Key className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 text-left">
                        <p className={`font-semibold text-[12px] leading-tight ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                          Connect your Gemini key
                        </p>
                        <p className={`text-[11px] truncate mt-0.5 ${isDark ? 'text-[#8B867E]' : 'text-[#7D8A80]'}`}>
                          Free key required · Takes about a minute
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMessage(null);
                        setActiveTab('settings');
                        setTimeout(() => {
                          document.getElementById('ai-connection-section')?.scrollIntoView({ behavior: 'smooth' });
                        }, 150);
                      }}
                      className="px-3 py-1.5 rounded-[9px] text-[12px] font-semibold bg-[#1CA35A] dark:bg-[#3ECF8E] text-white hover:opacity-90 border-0 cursor-pointer shrink-0 transition-opacity"
                    >
                      Connect
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs mt-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="leading-tight text-left">{errorMessage}</p>
                  </div>
                )
              )}
            </div>

            {/* 4. Today’s Meals Section Header: 16px font-semibold title, 11px count */}
            <div className="flex justify-between items-center h-[28px] mt-0 mb-1.5 px-0.5">
              <h3 className={`text-[16px] font-semibold leading-tight ${isDark ? "text-[#F5F2EC]" : "text-[#15241B]"}`}>
                Today’s meals
              </h3>
              <span className={`text-[11px] ${isDark ? "text-[#8B867E]" : "text-[#7D8A80]"}`}>
                {todayLogs.length} {todayLogs.length === 1 ? "meal" : "meals"}
              </span>
            </div>

            {/* List of today's meals or compact empty state */}
            {todayLogs.length === 0 ? (
              <div className={`min-h-[88px] p-3.5 rounded-[16px] border text-center flex flex-col items-center justify-center transition-colors duration-300 ${isDark ? 'bg-[#1E1C1A]/45 border-[#2C2A27]' : 'bg-white border-[#E4EAE2]'}`}>
                <h4 className={`text-[14px] font-semibold ${isDark ? "text-[#F5F2EC]" : "text-[#15241B]"}`}>
                  No meals logged today.
                </h4>
                <p className={`text-[12px] mt-0.5 ${isDark ? "text-[#8B867E]" : "text-[#7D8A80]"}`}>
                  Describe a meal or add a photo to get started.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {todayLogs.map((log) => (
                  <BalanceMealCard
                    key={log.id}
                    log={log}
                    onDelete={deleteHistoryLog}
                    onEdit={startEditingLog}
                    onShare={setSharingLog}
                    isDark={isDark}
                    flags={worthALookFlags}
                    targets={computedTargets}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== SCREEN 2: HISTORY ==================== */}
        {activeTab === 'history' && (
          <div className="space-y-2.5">
            {/* 1. Date Navigator */}
            <HistoryDateNavigator
              selectedDate={selectedHistoryDate}
              onSelectDate={setSelectedHistoryDate}
              isDark={isDark}
            />

            {/* 2. Daily Nutrition Summary (2x2 grid for macros, slim row for calories) */}
            <HistoryDailySummary
              protein={selectedHistoryProtein}
              fiber={selectedHistoryFiber}
              carbs={selectedHistoryCarbs}
              fat={selectedHistoryFat}
              calories={selectedHistoryCalories}
              targets={computedTargets}
              isDark={isDark}
            />

            {/* 3. Meals List for Selected Date */}
            <HistoryMealsCard
              meals={selectedHistoryDayLogs}
              onSelectMeal={(meal) => setSelectedMealForDetail(meal)}
              isDark={isDark}
            />

            {/* 4. 7-Day Calorie Trend Chart */}
            <HistoryCalorieTrend
              pastLogs={pastLogs}
              selectedDate={selectedHistoryDate}
              onSelectDate={setSelectedHistoryDate}
              targetCalories={computedTargets.calories}
              isDark={isDark}
            />
          </div>
        )}

        {/* ==================== SCREEN 3: SETTINGS ==================== */}
        {activeTab === 'settings' && (
          <div className="space-y-2.5">
            
            {/* Main Nutrition Settings ("Your nutrition plan") */}
            <div className={`border rounded-[18px] p-3 shadow-sm text-left transition-colors duration-300 box-border ${isDark ? 'bg-[#1E1C1A] border-[#2C2A27]' : 'bg-white border-[#E4EAE2]'}`}>
              {/* Header */}
              <div className="flex items-center gap-2 mb-3">
                <User className="w-5 h-5 text-[#1CA35A] dark:text-[#3ECF8E]" />
                <span className={`text-[17px] font-semibold ${isDark ? "text-[#F5F2EC]" : "text-[#15241B]"}`}>
                  Your lifestyle plan
                </span>
              </div>

              {/* Weight and Height in 2 equal columns */}
              <div className="grid grid-cols-2 gap-2">
                {/* Weight stepper */}
                <div>
                  <span className={`text-[12px] font-medium block mb-1 ${isDark ? 'text-[#8B867E]' : 'text-[#7D8A80]'}`}>
                    Weight
                  </span>
                  <div className={`h-[50px] flex items-center justify-between px-1.5 rounded-[11px] border ${
                    isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'
                  }`}>
                    <button 
                      onClick={() => handleWeightChange(bodyWeight - 1)}
                      className="w-[38px] h-[38px] min-h-[38px] rounded-lg border-0 bg-transparent hover:bg-orange-500/10 hover:text-[#FF7A1A] cursor-pointer text-[18px] font-bold flex items-center justify-center transition-colors select-none"
                    >
                      −
                    </button>
                    <div className="flex items-baseline gap-0.5">
                      <span className="font-sans text-[18px] max-[360px]:text-[16px] font-bold tracking-tight">
                        {bodyWeight}
                      </span>
                      <span className="text-[10px] font-medium opacity-60">kg</span>
                    </div>
                    <button 
                      onClick={() => handleWeightChange(bodyWeight + 1)}
                      className="w-[38px] h-[38px] min-h-[38px] rounded-lg border-0 bg-transparent hover:bg-orange-500/10 hover:text-[#FF7A1A] cursor-pointer text-[18px] font-bold flex items-center justify-center transition-colors select-none"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Height stepper */}
                <div>
                  <span className={`text-[12px] font-medium block mb-1 ${isDark ? 'text-[#8B867E]' : 'text-[#7D8A80]'}`}>
                    Height
                  </span>
                  <div className={`h-[50px] flex items-center justify-between px-1.5 rounded-[11px] border ${
                    isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'
                  }`}>
                    <button 
                      onClick={() => handleHeightChange(bodyHeight - 1)}
                      className="w-[38px] h-[38px] min-h-[38px] rounded-lg border-0 bg-transparent hover:bg-orange-500/10 hover:text-[#FF7A1A] cursor-pointer text-[18px] font-bold flex items-center justify-center transition-colors select-none"
                    >
                      −
                    </button>
                    <div className="flex items-baseline gap-0.5">
                      <span className="font-sans text-[18px] max-[360px]:text-[16px] font-bold tracking-tight">
                        {bodyHeight}
                      </span>
                      <span className="text-[10px] font-medium opacity-60">cm</span>
                    </div>
                    <button 
                      onClick={() => handleHeightChange(bodyHeight + 1)}
                      className="w-[38px] h-[38px] min-h-[38px] rounded-lg border-0 bg-transparent hover:bg-orange-500/10 hover:text-[#FF7A1A] cursor-pointer text-[18px] font-bold flex items-center justify-center transition-colors select-none"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* D. Activity Level ("How active are you?") - Compact 3-Option Segmented Selector */}
              <div className="pt-3 mt-3 border-t border-[#2C2A27]/10 dark:border-[#2C2A27]/40">
                <span className={`text-[14px] font-semibold block mb-2 ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                  How active are you?
                </span>

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: "Low", value: "sedentary" as Lifestyle, desc: "Mostly sitting" },
                    { label: "Moderate", value: "moderate" as Lifestyle, desc: "Exercise regularly, around 3–5 days per week" },
                    { label: "High", value: "active" as Lifestyle, desc: "Intense daily activity" },
                  ].map((opt) => {
                    const isSelected = lifestyle === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleLifestyleChange(opt.value)}
                        className={`h-[42px] px-1.5 rounded-[11px] font-semibold text-[12px] flex items-center justify-center gap-1 transition-all cursor-pointer border whitespace-nowrap ${
                          isSelected
                            ? "bg-[#1CA35A]/15 border-[#1CA35A] dark:border-[#3ECF8E] text-[#1CA35A] dark:text-[#3ECF8E] shadow-sm font-bold"
                            : isDark
                            ? "bg-transparent border-[#2C2A27] text-[#A8A49C] hover:border-[#7A766E]"
                            : "bg-transparent border-[#E4EAE2] text-[#5D6B60] hover:border-[#8B978D]"
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && (
                          <Check className="w-[13px] h-[13px] ml-0.5 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Selected option description centered underneath */}
                <p className="mt-[7px] text-[11px] leading-[15px] text-center opacity-70">
                  {lifestyle === "sedentary"
                    ? "Mostly sitting"
                    : lifestyle === "moderate"
                    ? "Exercise regularly, around 3–5 days per week"
                    : "Intense daily activity"}
                </p>
              </div>

              {/* Lifestyle Goal - Compact 4-Button Segmented Selector */}
              <div className="pt-3 mt-3 border-t border-[#2C2A27]/10 dark:border-[#2C2A27]/40">
                <span className={`text-[14px] font-semibold block mb-2 ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                  Lifestyle goal
                </span>

                <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
                  {[
                    { label: "Balanced", value: "balanced" as LifestyleGoal },
                    { label: "Strength", value: "strength" as LifestyleGoal },
                    { label: "Fat Loss", value: "fat_loss" as LifestyleGoal },
                    { label: "Endurance", value: "endurance" as LifestyleGoal },
                  ].map((opt) => {
                    const isSelected = normalizeGoal(lifestyleGoal) === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleUpdateLifestyleGoal(opt.value)}
                        className={`h-[42px] px-1 rounded-[11px] font-semibold text-[11px] sm:text-[12px] flex items-center justify-center gap-0.5 transition-all cursor-pointer border whitespace-nowrap ${
                          isSelected
                            ? "bg-[#1CA35A]/15 border-[#1CA35A] dark:border-[#3ECF8E] text-[#1CA35A] dark:text-[#3ECF8E] shadow-sm font-bold"
                            : isDark
                            ? "bg-transparent border-[#2C2A27] text-[#A8A49C] hover:border-[#7A766E]"
                            : "bg-transparent border-[#E4EAE2] text-[#5D6B60] hover:border-[#8B978D]"
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && (
                          <Check className="w-[12px] h-[12px] ml-0.5 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Dynamic Subtext: Allowed to wrap onto 2 lines for optimal readability */}
                <p className="mt-2 text-[11px] leading-[16px] text-center opacity-75 line-clamp-2 px-1">
                  {normalizeGoal(lifestyleGoal) === "balanced"
                    ? "Eat well, feel energized, support gut health, and maintain weight easily."
                    : normalizeGoal(lifestyleGoal) === "strength"
                    ? "Build lean muscle, speed up recovery, and maximize strength gains."
                    : normalizeGoal(lifestyleGoal) === "fat_loss"
                    ? "Trim body fat while staying full and satisfied without feeling starved."
                    : "Sustain long-lasting stamina for running, sports, and cardio sessions."}
                </p>
              </div>

              {/* F. Eating preference - Compact Full-Width Dropdown */}
              <div className="pt-3 mt-3 border-t border-[#2C2A27]/10 dark:border-[#2C2A27]/40 relative">
                <span className={`text-[14px] font-semibold block mb-1.5 ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                  Eating preference
                </span>
                
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsDietDropdownOpen(!isDietDropdownOpen)}
                    className={`w-full h-[44px] px-3 rounded-[12px] text-[13px] flex items-center justify-between border cursor-pointer transition-colors focus:outline-none min-h-[44px] ${
                      isDietDropdownOpen
                        ? 'border-[#1CA35A] dark:border-[#3ECF8E] ring-1 ring-[#1CA35A] dark:ring-[#3ECF8E]'
                        : isDark
                        ? 'bg-[#141312] border-[#2C2A27] text-[#F5F2EC] hover:border-[#7A766E]'
                        : 'bg-[#F8FAF7] border-[#E4EAE2] text-[#15241B] hover:border-[#8B978D]'
                    } ${isDark ? 'bg-[#141312]' : 'bg-[#F8FAF7]'}`}
                  >
                    <span className="font-medium truncate">
                      {dietType || "Select preference"}
                    </span>
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 shrink-0 ${isDietDropdownOpen ? 'rotate-180 text-[#1CA35A] dark:text-[#3ECF8E]' : 'opacity-60'}`} />
                  </button>

                  {isDietDropdownOpen && (
                    <>
                      <div 
                        className="fixed inset-0 z-20" 
                        onClick={() => setIsDietDropdownOpen(false)} 
                      />
                      <div className={`absolute left-0 right-0 top-full mt-1.5 z-30 rounded-[12px] border p-1 shadow-xl transition-all ${
                        isDark ? 'bg-[#1E1C1A] border-[#2C2A27]' : 'bg-white border-[#E4EAE2]'
                      }`}>
                        {diets.map((d) => {
                          const isSelected = (dietType || "").toLowerCase() === d.value.toLowerCase();
                          return (
                            <button
                              key={d.value}
                              type="button"
                              onClick={() => {
                                handleDietClick(d.value);
                                setIsDietDropdownOpen(false);
                              }}
                              className={`w-full min-h-[40px] px-3 py-1.5 rounded-[10px] text-left text-[13px] flex items-center justify-between cursor-pointer border-0 transition-colors ${
                                isSelected
                                  ? 'bg-[#1CA35A]/10 text-[#1CA35A] dark:text-[#3ECF8E] font-semibold'
                                  : isDark
                                  ? 'bg-transparent text-[#F5F2EC] hover:bg-white/5'
                                  : 'bg-transparent text-[#15241B] hover:bg-black/5'
                              }`}
                            >
                              <span>{d.label}</span>
                              {isSelected && (
                                <Check className="w-4 h-4 text-[#1CA35A] dark:text-[#3ECF8E] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* G. Appearance */}
              <div className="h-[58px] min-h-[58px] max-h-[58px] pt-2 mt-3 border-t border-[#2C2A27]/10 dark:border-[#2C2A27]/40 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Moon className="w-[23px] h-[23px] text-[#FF7A1A] dark:text-[#FF9440] shrink-0" />
                  <div>
                    <span className={`text-[14px] font-semibold block leading-tight ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                      Appearance
                    </span>
                    <span className="text-[11px] opacity-60 leading-none">
                      {isDark ? "Evening mode" : "Daylight mode"}
                    </span>
                  </div>
                </div>

                {/* Sliding Knob toggle pill */}
                <div 
                  onClick={toggleTheme}
                  className={`w-[52px] h-[30px] rounded-full relative cursor-pointer p-1 transition-all flex items-center ${
                    isDark ? 'bg-[#FF9440]/25 border border-[#FF9440]/40' : 'bg-[#1CA35A]/15 border border-[#1CA35A]/35'
                  }`}
                >
                  <div 
                    className={`w-[22px] h-[22px] rounded-full flex items-center justify-center transition-all duration-300 transform shadow-sm ${
                      isDark ? 'translate-x-[22px] bg-[#FF9440] text-white' : 'translate-x-0 bg-[#1CA35A] text-white'
                    }`}
                  >
                    {isDark ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
                  </div>
                </div>
              </div>
            </div>

            {/* H. AI Connection Card */}
            <div id="ai-connection-section" className={`border rounded-[18px] p-3.5 shadow-sm text-left transition-colors duration-300 box-border ${isDark ? 'bg-[#1E1C1A] border-[#2C2A27]' : 'bg-white border-[#E4EAE2]'}`}>
              {/* Header & Status Pill */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Key className="w-5 h-5 text-[#1CA35A] dark:text-[#3ECF8E] shrink-0" />
                  <span className={`text-[15px] font-semibold ${isDark ? "text-[#F5F2EC]" : "text-[#15241B]"}`}>
                    AI connection
                  </span>
                </div>

                {/* Pill badge: Connected (green-tinted) or Not connected (neutral gray bg, not red) */}
                {customApiKey ? (
                  <span className="h-[22px] px-2.5 rounded-full font-sans text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                    Connected
                  </span>
                ) : (
                  <span className="h-[22px] px-2.5 rounded-full font-sans text-[11px] font-medium bg-black/5 dark:bg-white/10 text-[#7D8A80] dark:text-[#8B867E] border border-black/10 dark:border-white/10 flex items-center justify-center shrink-0">
                    Not connected
                  </span>
                )}
              </div>

              {/* Subtitle under section header: Meal analysis run using your Gemini key (fits in one line) */}
              <p className={`text-[11.5px] sm:text-[12px] mt-1 whitespace-nowrap overflow-hidden text-ellipsis ${isDark ? 'text-[#8B867E]' : 'text-[#7D8A80]'}`}>
                Meal analysis run using your Gemini key
              </p>

              {/* Notice Toast */}
              {apiKeySaveNotice && (
                <div className="p-2 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-2 mt-2.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{apiKeySaveNotice}</span>
                </div>
              )}

              {/* Bordered card titled "How to get your free key" - automatically revealed when key is not added or is cleared */}
              {!customApiKey && (
                <div className={`mt-2.5 p-3 rounded-[13px] border ${
                  isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'
                }`}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h4 className={`text-[12.5px] font-semibold ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                      How to get your free key
                    </h4>
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1CA35A] dark:text-[#3ECF8E] hover:underline"
                    >
                      <span>Open Google AI Studio</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <ol className="space-y-1.5 text-[12px] leading-[17px] list-none p-0 m-0">
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-[#1CA35A]/10 text-[#1CA35A] dark:text-[#3ECF8E] font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span className={isDark ? 'text-[#D1CCC4]' : 'text-[#37443B]'}>
                        Open Google AI Studio and sign in with any Google account
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-[#1CA35A]/10 text-[#1CA35A] dark:text-[#3ECF8E] font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span className={isDark ? 'text-[#D1CCC4]' : 'text-[#37443B]'}>
                        Tap &ldquo;Create API key&rdquo; — no card needed, takes about a minute
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-[#1CA35A]/10 text-[#1CA35A] dark:text-[#3ECF8E] font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span className={isDark ? 'text-[#D1CCC4]' : 'text-[#37443B]'}>
                        Copy the key and paste it below
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              {/* Key Input Field & Save */}
              <div className="space-y-2 mt-3">
                <div className="relative flex items-center">
                  <input
                    type={showApiKey ? "text" : "password"}
                    value={tempApiKeyInput}
                    onChange={(e) => setTempApiKeyInput(e.target.value)}
                    placeholder="Enter Gemini API key"
                    className={`w-full h-[44px] px-3 pr-10 border rounded-[11px] text-[13px] font-mono focus:outline-none focus:ring-1 transition-colors box-border ${
                      isDark 
                        ? 'bg-[#0D0D0D] border-[#2C2A27] text-[#F5F2EC] placeholder-[#7A766E] focus:ring-[#3ECF8E] focus:border-[#3ECF8E]' 
                        : 'bg-[#F3F6F1] border-[#E4EAE2] text-[#15241B] placeholder-[#8B978D] focus:ring-[#1CA35A] focus:border-[#1CA35A]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-3 p-1 border-0 bg-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Info row: soft green-tinted background, info icon - only shown when NO key is saved */}
                {!customApiKey && (
                  <div className="p-2.5 rounded-[11px] bg-[#1CA35A]/10 dark:bg-[#3ECF8E]/10 border border-[#1CA35A]/20 dark:border-[#3ECF8E]/20 text-[11.5px] leading-[16px] flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-[#1CA35A] dark:text-[#3ECF8E] shrink-0 mt-0.5" />
                    <span className={isDark ? 'text-[#D1CCC4]' : 'text-[#2D3A30]'}>
                      Your key uses your Gemini usage quota — that&apos;s what keeps Balavie free for you.
                    </span>
                  </div>
                )}

                <div className="flex gap-2 pt-0.5">
                  <button
                    onClick={handleSaveApiKey}
                    disabled={!tempApiKeyInput.trim()}
                    className={`flex-1 h-[42px] rounded-[11px] font-sans font-semibold text-[13px] border-0 cursor-pointer transition-all ${
                      tempApiKeyInput.trim()
                        ? 'bg-[#1CA35A] dark:bg-[#3ECF8E] text-white hover:opacity-95 shadow-sm active:scale-[0.98]'
                        : 'bg-gray-300 dark:bg-gray-800 text-gray-500 cursor-not-allowed'
                    }`}
                  >
                    Save Key
                  </button>

                  {customApiKey && (
                    <button
                      onClick={handleClearApiKey}
                      className="h-[42px] px-3.5 rounded-[11px] font-sans text-[13px] font-semibold text-red-500 border border-red-500/20 bg-red-500/5 hover:bg-red-500/10 cursor-pointer transition-all"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Below save button: small muted text with a lock icon, allows wrapping without truncation */}
                <div className="flex items-center justify-center gap-1.5 text-[10.5px] sm:text-[11px] mt-2 opacity-70 text-center leading-tight px-1">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Your key stays on your device only, we never see it.</span>
                </div>
              </div>
            </div>

            {/* I. Support Balavie Card */}
            <div className={`h-[68px] min-h-[68px] max-h-[68px] border rounded-[18px] p-[10px_12px] shadow-sm transition-colors duration-300 flex items-center justify-between gap-2.5 box-border ${isDark ? 'bg-[#1E1C1A] border-[#2C2A27]' : 'bg-white border-[#E4EAE2]'}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <Coffee className="w-5 h-5 text-[#FF7A1A] dark:text-[#FF9440] shrink-0" />
                <div className="min-w-0">
                  <span className={`text-[14px] font-semibold block truncate ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                    Support Balavie
                  </span>
                  <p className={`text-[11px] truncate opacity-70 ${isDark ? 'text-[#A8A49C]' : 'text-[#5D6B60]'}`}>
                    Help keep Balavie free & open
                  </p>
                </div>
              </div>

              <button
                onClick={handleBuyMeACoffee}
                disabled={isCoffeeLoading}
                className="text-[#FF7A1A] dark:text-[#FF9440] hover:underline text-[12px] font-semibold cursor-pointer border-0 bg-transparent p-0 flex items-center gap-1 shrink-0 disabled:opacity-50"
              >
                {isCoffeeLoading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    <span>Support →</span>
                  </>
                )}
              </button>
            </div>

            {/* J. Legal, Privacy and Account Links */}
            <div className="my-2.5">
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] leading-[18px]">
                <a
                  href="https://himanshumakhija9.github.io/Balavie/privacy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1CA35A] dark:text-[#3ECF8E] hover:underline"
                >
                  Privacy
                </a>
                <span className="opacity-30">·</span>
                <a
                  href="https://himanshumakhija9.github.io/Balavie/health-disclaimer.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1CA35A] dark:text-[#3ECF8E] hover:underline"
                >
                  Health disclaimer
                </a>
                <span className="opacity-30">·</span>
                <a
                  href="https://himanshumakhija9.github.io/Balavie/terms.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1CA35A] dark:text-[#3ECF8E] hover:underline"
                >
                  Terms of Use
                </a>
                <span className="opacity-30">·</span>
                <a
                  href="https://himanshumakhija9.github.io/Balavie/support.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1CA35A] dark:text-[#3ECF8E] hover:underline"
                >
                  Support
                </a>
                <span className="opacity-30">·</span>
                <a
                  href="https://github.com/himanshumakhija9/Balavie"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1CA35A] dark:text-[#3ECF8E] hover:underline"
                >
                  Source code
                </a>
                <span className="opacity-30">·</span>
                <button
                  onClick={() => {
                    setDeleteAccountError(null);
                    setDeleteAccountSuccess(false);
                    setShowDeleteAccountModal(true);
                  }}
                  className="text-red-500 hover:text-red-600 hover:underline cursor-pointer border-0 bg-transparent p-0 text-[11px] font-sans"
                >
                  Delete account
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating Pill Sticky Bottom Navigation Tab Bar (Glassy, backdrop blur) */}
      <nav 
        id="floating-navigation-bar"
        className={`fixed left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[406px] h-[68px] max-[360px]:w-[calc(100%-16px)] max-[360px]:h-[64px] rounded-[22px] px-[18px] max-[360px]:px-3.5 py-2 max-[360px]:py-[7px] shadow-xl flex justify-between items-center z-50 backdrop-blur-md transition-all duration-300 bottom-safe border ${
          isDark 
            ? 'bg-[#1E1C1A]/95 border-[#2C2A27]/90 text-[#A8A49C]' 
            : 'bg-[#FFFFFF]/95 border-[#E4EAE2]/90 text-[#5D6B60]'
        }`}
        style={{
          bottom: "max(8px, env(safe-area-inset-bottom, 8px))"
        }}
      >
        <button
          onClick={() => setActiveTab('balance')}
          aria-label="Balance page"
          className={`flex flex-col items-center justify-center gap-1 flex-1 h-full bg-transparent border-0 cursor-pointer transition-colors ${
            activeTab === 'balance' 
              ? 'text-[#1CA35A] dark:text-[#3ECF8E] font-semibold' 
              : 'hover:text-[#1CA35A]/80 dark:hover:text-[#3ECF8E]/80'
          }`}
        >
          <Scale className="w-[20px] h-[20px]" />
          <span className="text-[10px] max-[360px]:text-[9.5px] leading-none">Balance</span>
        </button>

        <button
          onClick={() => setActiveTab('history')}
          aria-label="History page"
          className={`flex flex-col items-center justify-center gap-1 flex-1 h-full bg-transparent border-0 cursor-pointer transition-colors ${
            activeTab === 'history' 
              ? 'text-[#1CA35A] dark:text-[#3ECF8E] font-semibold' 
              : 'hover:text-[#1CA35A]/80 dark:hover:text-[#3ECF8E]/80'
          }`}
        >
          <Clock className="w-[20px] h-[20px]" />
          <span className="text-[10px] max-[360px]:text-[9.5px] leading-none">History</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          aria-label="Settings page"
          className={`flex flex-col items-center justify-center gap-1 flex-1 h-full bg-transparent border-0 cursor-pointer transition-colors ${
            activeTab === 'settings' 
              ? 'text-[#1CA35A] dark:text-[#3ECF8E] font-semibold' 
              : 'hover:text-[#1CA35A]/80 dark:hover:text-[#3ECF8E]/80'
          }`}
        >
          <Settings className="w-[20px] h-[20px]" />
          <span className="text-[10px] max-[360px]:text-[9.5px] leading-none">Settings</span>
        </button>
      </nav>

      {/* History Search Modal */}
      <HistorySearchModal
        isOpen={isHistorySearchOpen}
        onClose={() => setIsHistorySearchOpen(false)}
        pastLogs={pastLogs}
        onSelectMealAndDate={(meal, date) => {
          setSelectedHistoryDate(date);
          setSelectedMealForDetail(meal);
        }}
        isDark={isDark}
      />

      {/* History Meal Detail Modal */}
      <MealDetailModal
        meal={selectedMealForDetail}
        onClose={() => setSelectedMealForDetail(null)}
        onEdit={(meal) => startEditingLog(meal)}
        onDelete={(id, e) => deleteHistoryLog(id, e)}
        onShare={(meal) => setSharingLog(meal)}
        isDark={isDark}
      />

      {/* Edit Meal Record Modal */}
      <AnimatePresence>
        {editingLogId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`w-full max-w-md rounded-[22px] p-5 shadow-2xl border text-left space-y-4 ${
                isDark ? 'bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]' : 'bg-white border-[#E4EAE2] text-[#15241B]'
              }`}
            >
              <div className="flex justify-between items-center border-b pb-2.5 border-dashed border-black/10 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <Edit className="w-4 h-4 text-[#1CA35A] dark:text-[#3ECF8E]" />
                  <span className="text-[12px] font-bold text-[#1CA35A] dark:text-[#3ECF8E]">
                    Edit meal record
                  </span>
                </div>
                <button 
                  onClick={() => setEditingLogId(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg border-0 bg-transparent cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold block opacity-80">Meal name</label>
                  <input 
                    type="text"
                    value={editName} 
                    onChange={e => setEditName(e.target.value)} 
                    className={`w-full p-2.5 border rounded-xl text-xs focus:outline-none ${isDark ? 'bg-[#141312] border-[#2C2A27] text-[#F5F2EC]' : 'bg-[#F8FAF7] border-[#E4EAE2]'}`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold block opacity-80">Date</label>
                    <input 
                      type="date" 
                      value={tempEditDate} 
                      onChange={e => setTempEditDate(e.target.value)} 
                      className={`w-full p-2.5 border rounded-xl text-xs focus:outline-none ${isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'}`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold block opacity-80">Time</label>
                    <input 
                      type="time" 
                      value={tempEditTime} 
                      onChange={e => setTempEditTime(e.target.value)} 
                      className={`w-full p-2.5 border rounded-xl text-xs focus:outline-none ${isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-[10px]">
                  <div>
                    <label className="block mb-0.5 opacity-60">KCAL</label>
                    <input 
                      type="number" 
                      value={editCalories} 
                      onChange={e => setEditCalories(Number(e.target.value))} 
                      className={`w-full p-2 text-center border rounded-lg focus:outline-none ${isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'}`}
                    />
                  </div>
                  <div>
                    <label className="block mb-0.5 opacity-60">PROT(g)</label>
                    <input 
                      type="number" 
                      value={editProtein} 
                      onChange={e => setEditProtein(Number(e.target.value))} 
                      className={`w-full p-2 text-center border rounded-lg focus:outline-none ${isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'}`}
                    />
                  </div>
                  <div>
                    <label className="block mb-0.5 opacity-60">CARB(g)</label>
                    <input 
                      type="number" 
                      value={editCarbs} 
                      onChange={e => setEditCarbs(Number(e.target.value))} 
                      className={`w-full p-2 text-center border rounded-lg focus:outline-none ${isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'}`}
                    />
                  </div>
                  <div>
                    <label className="block mb-0.5 opacity-60">FAT(g)</label>
                    <input 
                      type="number" 
                      value={editFat} 
                      onChange={e => setEditFat(Number(e.target.value))} 
                      className={`w-full p-2 text-center border rounded-lg focus:outline-none ${isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'}`}
                    />
                  </div>
                  <div>
                    <label className="block mb-0.5 opacity-60">FIB(g)</label>
                    <input 
                      type="number" 
                      value={editFiber} 
                      onChange={e => setEditFiber(Number(e.target.value))} 
                      className={`w-full p-2 text-center border rounded-lg focus:outline-none ${isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'}`}
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button 
                    onClick={saveEditedLog}
                    className="w-full py-3 bg-[#1CA35A] dark:bg-[#3ECF8E] text-white hover:opacity-95 font-sans text-xs font-bold rounded-xl cursor-pointer border-0 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save changes</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* First-Time Gemini API Key Intro Modal (Single Gate Point) */}
      <AnimatePresence>
        {showKeyIntroModal && !customApiKey && ageVerified18Plus && geminiConsentGranted && !showOnboardingModal && !authChecking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.2 }}
              className={`w-full max-w-[360px] rounded-[22px] p-5 sm:p-6 shadow-2xl border text-left box-border ${
                isDark ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]" : "bg-white border-[#E4EAE2] text-[#15241B]"
              }`}
            >
              {/* Icon: key icon in a small rounded square */}
              <div className="w-10 h-10 rounded-[12px] bg-[#1CA35A]/10 text-[#1CA35A] dark:bg-[#3ECF8E]/10 dark:text-[#3ECF8E] border border-[#1CA35A]/20 dark:border-[#3ECF8E]/20 flex items-center justify-center mb-3.5 shadow-sm">
                <Key className="w-5 h-5" />
              </div>

              {/* Heading */}
              <h3 className={`text-[17px] font-bold tracking-tight leading-snug mb-2 ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                One quick thing before you log meals
              </h3>

              {/* Body */}
              <p className={`text-[12.5px] leading-[18px] mb-3.5 ${isDark ? 'text-[#A8A49C]' : 'text-[#5D6B60]'}`}>
                Balavie uses Google Gemini to read your meals. To keep Balavie free for everyone, you connect your own free Gemini key instead of us paying per user — your free plan works fine.
              </p>

              {/* Two reassurance lines with icons */}
              <div className={`p-3 rounded-[13px] border space-y-2 mb-4 ${
                isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'
              }`}>
                <div className="flex items-start gap-2.5 text-left">
                  <div className="p-1 rounded-md bg-[#1CA35A]/10 text-[#1CA35A] dark:text-[#3ECF8E] shrink-0 mt-0.5">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                  <p className={`text-[11.5px] leading-[16px] ${isDark ? 'text-[#D1CCC4]' : 'text-[#37443B]'}`}>
                    Your key stays on your phone. We never see it or send it anywhere.
                  </p>
                </div>
                <div className="flex items-start gap-2.5 text-left">
                  <div className="p-1 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                    <Coins className="w-3.5 h-3.5" />
                  </div>
                  <p className={`text-[11.5px] leading-[16px] ${isDark ? 'text-[#D1CCC4]' : 'text-[#37443B]'}`}>
                    No cost to you — Gemini&apos;s free tier covers normal daily use.
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={handleAddKeyFromIntro}
                  className="w-full h-[44px] rounded-xl font-sans font-semibold text-[13.5px] bg-[#1CA35A] dark:bg-[#3ECF8E] text-white hover:opacity-95 shadow-sm active:scale-[0.98] cursor-pointer transition-all border-0 flex items-center justify-center gap-1.5"
                >
                  <span>Add my key</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleDismissKeyIntro}
                  className={`w-full py-2 text-[12.5px] font-medium text-center cursor-pointer bg-transparent border-0 transition-opacity ${
                    isDark ? 'text-[#8B867E] hover:text-[#F5F2EC]' : 'text-[#7D8A80] hover:text-[#15241B]'
                  }`}
                >
                  Maybe later
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 18+ & Gemini Consent Onboarding Modal */}
      <AnimatePresence>
        {(!authChecking && (!ageVerified18Plus || !geminiConsentGranted || showOnboardingModal)) && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`w-full max-w-md max-h-[90vh] overflow-y-auto rounded-[24px] p-6 shadow-2xl border text-left space-y-5 ${
                isDark ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]" : "bg-white border-[#E4EAE2] text-[#15241B]"
              }`}
            >
              {!ageVerified18Plus ? (
                /* Step 1: 18+ Confirmation */
                <>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-[#1CA35A]/10 text-[#1CA35A] dark:bg-[#3ECF8E]/10 dark:text-[#3ECF8E]">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-[10px] uppercase font-bold tracking-[1.6px] text-[#1CA35A] dark:text-[#3ECF8E]">
                        ONBOARDING & ELIGIBILITY (1/2)
                      </span>
                    </div>

                    <h3 className="text-lg font-display font-bold tracking-tight">
                      Welcome to Balavie
                    </h3>

                    <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A49C]' : 'text-[#5D6B60]'}`}>
                      Balavie and the Gemini API features are intended only for users aged 18 and over.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <label className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                      isDark
                        ? ageCheckboxChecked ? 'bg-[#1CA35A]/10 border-[#3ECF8E]/40' : 'bg-[#0D0D0D] border-[#2C2A27] hover:border-[#3ECF8E]/30'
                        : ageCheckboxChecked ? 'bg-[#1CA35A]/10 border-[#1CA35A]/40' : 'bg-[#F8FAF7] border-[#E4EAE2] hover:border-[#1CA35A]/30'
                    }`}>
                      <input
                        type="checkbox"
                        checked={ageCheckboxChecked}
                        onChange={(e) => setAgeCheckboxChecked(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded text-[#1CA35A] dark:text-[#3ECF8E] focus:ring-[#1CA35A] cursor-pointer shrink-0"
                      />
                      <span className={`text-xs font-medium leading-snug ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                        I confirm that I am at least 18 years old.
                      </span>
                    </label>

                    <button
                      onClick={handleConfirmAgeVerification}
                      disabled={!ageCheckboxChecked}
                      className={`w-full py-3.5 rounded-xl font-display font-bold text-xs uppercase tracking-wider border-0 transition-all cursor-pointer ${
                        ageCheckboxChecked
                          ? 'bg-[#1CA35A] dark:bg-[#3ECF8E] text-white hover:opacity-95 shadow-md active:scale-[0.98]'
                          : 'bg-gray-300 dark:bg-gray-800 text-gray-500 cursor-not-allowed opacity-60'
                      }`}
                    >
                      Continue to Gemini Consent
                    </button>
                  </div>
                </>
              ) : (
                /* Step 2: Gemini Data Processing Consent */
                <>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-[#1CA35A]/10 text-[#1CA35A] dark:bg-[#3ECF8E]/10 dark:text-[#3ECF8E]">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-[10px] uppercase font-bold tracking-[1.6px] text-[#1CA35A] dark:text-[#3ECF8E]">
                        GEMINI DATA PROCESSING CONSENT
                      </span>
                    </div>

                    <h3 className="text-lg font-display font-bold tracking-tight">
                      Gemini Data Processing Consent
                    </h3>

                    <ul className={`text-xs leading-relaxed space-y-2 list-disc pl-4 ${isDark ? 'text-[#A8A49C]' : 'text-[#5D6B60]'}`}>
                      <li>Balavie sends meal descriptions, selected meal images, and relevant dietary settings to Google’s Gemini API only when you request meal analysis.</li>
                      <li>Gemini results are approximate and may be inaccurate.</li>
                      <li>Results are not medical advice, diagnosis, or treatment.</li>
                      <li>Google processes submitted information under the terms applicable to your Gemini API key.</li>
                      <li>Do not submit confidential information or images that identify another person.</li>
                      <li>Meal photos are saved privately on your device so you can review or share them later. Photos are stored locally and never uploaded to cloud storage. You can delete a photo or meal at any time. Balavie never shares a photo automatically.</li>
                    </ul>

                    <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
                      <a
                        href="https://himanshumakhija9.github.io/Balavie/privacy.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#1CA35A] dark:text-[#3ECF8E] hover:underline"
                      >
                        <span>Privacy Policy</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                      <span className="text-gray-400">•</span>
                      <a
                        href="https://himanshumakhija9.github.io/Balavie/health-disclaimer.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#1CA35A] dark:text-[#3ECF8E] hover:underline"
                      >
                        <span>Health Disclaimer</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  </div>

                  <div className="space-y-3 pt-1">
                    <label className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                      isDark
                        ? geminiConsentCheckboxChecked ? 'bg-[#1CA35A]/10 border-[#3ECF8E]/40' : 'bg-[#0D0D0D] border-[#2C2A27] hover:border-[#3ECF8E]/30'
                        : geminiConsentCheckboxChecked ? 'bg-[#1CA35A]/10 border-[#1CA35A]/40' : 'bg-[#F8FAF7] border-[#E4EAE2] hover:border-[#1CA35A]/30'
                    }`}>
                      <input
                        type="checkbox"
                        checked={geminiConsentCheckboxChecked}
                        onChange={(e) => setGeminiConsentCheckboxChecked(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded text-[#1CA35A] dark:text-[#3ECF8E] focus:ring-[#1CA35A] cursor-pointer shrink-0"
                      />
                      <span className={`text-xs font-medium leading-snug ${isDark ? 'text-[#F5F2EC]' : 'text-[#15241B]'}`}>
                        I consent to Balavie sending my meal descriptions, selected meal images, and relevant dietary settings to Google’s Gemini API when I explicitly request meal analysis.
                      </span>
                    </label>

                    <button
                      onClick={handleConfirmGeminiConsent}
                      disabled={!geminiConsentCheckboxChecked}
                      className={`w-full py-3.5 rounded-xl font-display font-bold text-xs uppercase tracking-wider border-0 transition-all cursor-pointer ${
                        geminiConsentCheckboxChecked
                          ? 'bg-[#1CA35A] dark:bg-[#3ECF8E] text-white hover:opacity-95 shadow-md active:scale-[0.98]'
                          : 'bg-gray-300 dark:bg-gray-800 text-gray-500 cursor-not-allowed opacity-60'
                      }`}
                    >
                      Complete Onboarding
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Celebration donation success toast overlay */}
      <AnimatePresence>
        {donationSuccessMessage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`w-full max-w-sm rounded-[20px] p-6 shadow-2xl border text-left space-y-4 ${
                isDark ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]" : "bg-white border-[#E4EAE2] text-[#15241B]"
              }`}
            >
              <div className="flex justify-between items-start">
                <div className="p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/20 text-[#FF7A1A]">
                  <Heart className="w-5 h-5 fill-current" />
                </div>
                <button 
                  onClick={() => setDonationSuccessMessage(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer border-0 bg-transparent"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-sm font-display font-extrabold uppercase tracking-tight">
                  SUPPORT REGISTERED! ☕💖
                </h3>
                <p className="text-xs leading-relaxed opacity-85">
                  {donationSuccessMessage}
                </p>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => setDonationSuccessMessage(null)}
                  className="w-full py-3 text-xs font-display font-extrabold uppercase tracking-wider text-white rounded-xl bg-[#FF7A1A] dark:bg-[#FF9440] hover:opacity-95 transition shadow-sm border-0 active:scale-95 cursor-pointer"
                >
                  KEEP ACTIVE FOREVER
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share Preview Modal Overlay */}
      <AnimatePresence>
        {sharingLog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`w-full max-w-sm rounded-[20px] p-5 shadow-2xl border text-left space-y-4 ${
                isDark ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]" : "bg-white border-[#E4EAE2] text-[#15241B]"
              }`}
            >
              <div className="flex justify-between items-center border-b pb-2.5 border-dashed border-[#2C2A27]/20 dark:border-[#2C2A27]/60">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[#1CA35A] dark:text-[#3ECF8E]" />
                  <span className="font-mono text-[10px] uppercase font-extrabold tracking-wider text-[#1CA35A] dark:text-[#3ECF8E]">
                    PREVIEW & SHARE MEAL
                  </span>
                </div>
                <button
                  onClick={() => { setSharingLog(null); setShareNotice(null); }}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg border-0 bg-transparent cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Photo Preview if present */}
              {(sharingLog.photoUrl || sharingLog.image) && (
                <div className="h-40 w-full rounded-xl overflow-hidden border border-[#2C2A27]/20 relative bg-black/10">
                  <img
                    src={sharingLog.photoUrl || sharingLog.image}
                    alt={sharingLog.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {/* Meal Details Preview */}
              <div className={`p-3.5 rounded-xl border space-y-2 text-xs ${
                isDark ? 'bg-[#141312] border-[#2C2A27]' : 'bg-[#F8FAF7] border-[#E4EAE2]'
              }`}>
                <h4 className="font-extrabold text-sm capitalize">{sharingLog.name}</h4>
                <p className="text-[10.5px] font-mono opacity-70">
                  {sharingLog.timestamp} {sharingLog.mealPeriod ? `• ${sharingLog.mealPeriod.toUpperCase()}` : ""}
                </p>
                <div className="grid grid-cols-4 gap-1 text-center font-mono text-[10px] pt-2 border-t border-dashed border-gray-500/20">
                  <div>
                    <span className="block opacity-60 text-[8px]">CALORIES</span>
                    <span className="font-bold">{sharingLog.calories} kcal</span>
                  </div>
                  <div>
                    <span className="block opacity-60 text-[8px]">PROTEIN</span>
                    <span className="font-bold">{sharingLog.protein}g</span>
                  </div>
                  <div>
                    <span className="block opacity-60 text-[8px]">CARBS</span>
                    <span className="font-bold">{sharingLog.carbs}g</span>
                  </div>
                  <div>
                    <span className="block opacity-60 text-[8px]">FAT</span>
                    <span className="font-bold">{sharingLog.fat}g</span>
                  </div>
                </div>
              </div>

              {/* Privacy Guarantee Note */}
              <div className="flex items-center gap-1.5 text-[9.5px] font-mono opacity-70">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Balavie never shares photos automatically. Select share to send manually.</span>
              </div>

              {shareNotice && (
                <div className="p-2 rounded-lg text-xs font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-center font-bold">
                  {shareNotice}
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                <button
                  onClick={handleNativeShare}
                  className="w-full py-3 rounded-xl font-display font-extrabold uppercase text-xs tracking-wider bg-[#1CA35A] dark:bg-[#3ECF8E] text-white hover:opacity-95 shadow-md border-0 cursor-pointer transition-all flex items-center justify-center gap-2"
                >
                  <Share2 className="w-4 h-4" />
                  <span>SHARE VIA DEVICE</span>
                </button>
                <button
                  onClick={handleCopyShareSummary}
                  className="w-full py-2.5 rounded-xl font-mono text-xs font-bold border border-[#1CA35A]/30 text-[#1CA35A] dark:text-[#3ECF8E] bg-transparent hover:bg-[#1CA35A]/5 cursor-pointer transition-all"
                >
                  COPY MEAL SUMMARY
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Account Deletion Confirmation Modal Overlay */}
      <AnimatePresence>
        {showDeleteAccountModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`w-full max-w-md rounded-[20px] p-6 shadow-2xl border text-left space-y-4 ${
                isDark ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]" : "bg-white border-[#E4EAE2] text-[#15241B]"
              }`}
            >
              <div className="flex justify-between items-center border-b pb-3 border-dashed border-[#2C2A27]/20 dark:border-[#2C2A27]/60">
                <div className="flex items-center gap-2">
                  <Trash2 className="w-5 h-5 text-red-500" />
                  <h3 className="font-display font-extrabold text-base tracking-wide text-red-500 uppercase">
                    Delete Account & Cloud Data
                  </h3>
                </div>
                {!isDeletingAccount && (
                  <button
                    onClick={() => setShowDeleteAccountModal(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg border-0 bg-transparent cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {deleteAccountSuccess ? (
                <div className="space-y-3 py-2 text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-sm text-emerald-600 dark:text-emerald-400">Account Deleted Permanently</h4>
                  <p className="text-xs opacity-80 leading-relaxed font-mono">
                    Your Firebase Authentication account, Firestore meal history, local meal photos, and local settings have been permanently deleted.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs leading-relaxed opacity-90">
                    Are you sure you want to delete your account? This action is permanent and cannot be undone. Deletion permanently removes:
                  </p>

                  <ul className="text-xs space-y-1.5 list-disc list-inside font-mono opacity-80 bg-red-500/5 p-3.5 rounded-xl border border-red-500/20">
                    <li>The Firebase Authentication account</li>
                    <li>All Firestore meal-history records belonging to the user</li>
                    <li>Local meal photos stored on this device</li>
                    <li>Local settings and preferences</li>
                    <li>The stored Gemini API key</li>
                  </ul>

                  {deleteAccountError && (
                    <div className="p-3 rounded-xl text-xs font-mono bg-red-500/10 text-red-500 border border-red-500/20 space-y-1">
                      <p className="font-bold">Deletion Failed</p>
                      <p className="opacity-90">{deleteAccountError}</p>
                    </div>
                  )}

                  <div className="pt-2 space-y-2">
                    <button
                      disabled={isDeletingAccount}
                      onClick={executeAccountDeletion}
                      className="w-full py-3.5 rounded-xl font-display font-extrabold uppercase text-xs tracking-wider text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 shadow-md border-0 cursor-pointer transition-all flex items-center justify-center gap-2"
                    >
                      {isDeletingAccount ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Deleting Account & Data...</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4" />
                          <span>Delete Account Permanently</span>
                        </>
                      )}
                    </button>

                    {!isDeletingAccount && (
                      <button
                        onClick={() => setShowDeleteAccountModal(false)}
                        className="w-full py-2.5 rounded-xl font-mono text-xs font-bold border border-gray-500/20 text-slate-500 dark:text-slate-400 bg-transparent hover:bg-gray-500/5 cursor-pointer transition-all"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* First-Time Setup Popup (One-Time Overlay) */}
      <LifestyleGoalModal
        isOpen={showGoalSetupModal}
        currentGoal={lifestyleGoal}
        onSelectGoal={handleSelectLifestyleGoal}
        onClose={() => setShowGoalSetupModal(false)}
        isDark={isDark}
      />

      {/* Balance Score Explained Bottom Sheet */}
      <BalanceScoreDetailSheet
        isOpen={isScoreDetailOpen}
        onClose={() => setIsScoreDetailOpen(false)}
        todayCalories={todayCalories}
        todayProtein={todayProtein}
        todayCarbs={todayCarbs}
        todayFat={todayFat}
        todayFiber={todayFiber}
        targets={computedTargets}
        scoreDetails={scoreDetails}
        lifestyleGoal={lifestyleGoal}
        isDark={isDark}
      />

    </div>
  );
}
