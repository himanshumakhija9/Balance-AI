import React, { useState, useEffect, useRef } from "react";
import { Info, X, Sparkles, Target, Check, ShieldCheck } from "lucide-react";
import {
  LifestyleGoal,
  LIFESTYLE_GOAL_CONFIG,
  calculateBalaviScore,
  identifyShortfallAndRecommendations,
  normalizeGoal,
} from "../lib/scoring";

interface MacroBalanceCardProps {
  todayCalories: number;
  todayProtein: number;
  todayCarbs: number;
  todayFat: number;
  todayFiber?: number;
  targets: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  lifestyleGoal?: LifestyleGoal;
  isDark: boolean;
}

export default function MacroBalanceCard({
  todayCalories,
  todayProtein,
  todayCarbs,
  todayFat,
  todayFiber = 0,
  targets,
  lifestyleGoal = 'balanced',
  isDark,
}: MacroBalanceCardProps) {
  const [showExplanationSheet, setShowExplanationSheet] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Close explanation sheet on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowExplanationSheet(false);
      }
    };
    if (showExplanationSheet) {
      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [showExplanationSheet]);

  const calTarget = targets.calories || 2000;
  const canonicalGoal = normalizeGoal(lifestyleGoal);

  // Calculate Balavie Score details using Macro-First Algorithm
  const scoreDetails = calculateBalaviScore(
    todayCalories,
    todayProtein,
    todayCarbs,
    todayFat,
    todayFiber,
    targets,
    canonicalGoal
  );

  const {
    finalScore,
    weightedScore,
    caloricMultiplier,
    proteinScore,
    fiberScore,
    carbsScore,
    fatScore,
    weights,
    qualitativeStatus,
    hasLogged,
  } = scoreDetails;

  // Shortfall & food recommendations (CRITICAL: Log-triggered only, no cards on 0 intake)
  const shortfall = identifyShortfallAndRecommendations(
    todayProtein,
    todayCarbs,
    todayFat,
    todayFiber,
    targets,
    hasLogged,
    todayCalories
  );

  // Calorie calculations
  const remainingCals = calTarget - todayCalories;
  const isOverTarget = remainingCals < 0;

  // SVG Ring dimensions (Diameter: 96px, thickness: 6px)
  const size = 96;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2; // 45px
  const center = size / 2; // 48px
  const circ = 2 * Math.PI * radius; // ~282.74
  const progressOffset = circ - (finalScore / 100) * circ;

  const currentGoalConfig = LIFESTYLE_GOAL_CONFIG[canonicalGoal] || LIFESTYLE_GOAL_CONFIG.balanced;

  return (
    <>
      <div
        id="balavie-score-card"
        className={`w-full rounded-[18px] border p-3.5 shadow-sm text-left transition-colors duration-300 relative box-border ${
          isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
        }`}
      >
        {/* Top Section: Score Ring + Calorie Summary */}
        <div className="grid grid-cols-[37%_63%] items-center pb-3 border-b border-black/5 dark:border-white/5">
          {/* ================= LEFT: BALAVIE SCORE RING (TAP-TO-EXPLAIN) ================= */}
          <div
            onClick={() => setShowExplanationSheet(true)}
            role="button"
            tabIndex={0}
            aria-label="Tap to view Balavie Score explanation"
            className={`w-full flex flex-col items-center justify-center pr-2 border-r cursor-pointer group select-none transition-transform active:scale-[0.98] ${
              isDark ? "border-[#2C2A27]" : "border-[#E4EAE2]"
            }`}
          >
            <div className="relative w-[96px] h-[96px] shrink-0 flex items-center justify-center">
              <svg
                viewBox={`0 0 ${size} ${size}`}
                className="w-[96px] h-[96px] transform -rotate-90"
              >
                {/* Background Track */}
                <circle
                  r={radius}
                  cx={center}
                  cy={center}
                  stroke={isDark ? "#2C2A27" : "#E4EAE2"}
                  strokeWidth={strokeWidth}
                  fill="none"
                />
                {/* Progress Ring */}
                <circle
                  r={radius}
                  cx={center}
                  cy={center}
                  stroke={
                    finalScore >= 90
                      ? isDark
                        ? "#3ECF8E"
                        : "#1CA35A"
                      : finalScore >= 75
                      ? isDark
                        ? "#3ECF8E"
                        : "#1CA35A"
                      : isDark
                      ? "#FF9440"
                      : "#FF7A1A"
                  }
                  strokeWidth={strokeWidth}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={progressOffset}
                  className="transition-all duration-500 ease-out"
                />
              </svg>

              {/* Center Content: Number + BALAVIE SCORE + Explain label */}
              <div className="absolute inset-0 w-full flex flex-col items-center justify-center text-center -translate-y-[0.5px]">
                {/* Central Number */}
                <span
                  className={`font-sans text-[33px] font-bold leading-[33px] m-0 tracking-tight transition-colors group-hover:text-[#1CA35A] dark:group-hover:text-[#3ECF8E] ${
                    isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                  }`}
                >
                  {finalScore}
                </span>

                {/* Two-line Balavie Score label */}
                <div
                  className={`w-full flex flex-col items-center justify-center text-center mt-[2px] h-[19px] shrink-0 text-[8.5px] font-semibold leading-[9.5px] tracking-[0.5px] uppercase ${
                    isDark ? "text-[#A8A49C]" : "text-[#5D6B60]"
                  }`}
                >
                  <span>BALAVIE</span>
                  <span>SCORE</span>
                </div>

                {/* Subtle tap-to-explain trigger */}
                <div className="mt-[2px] flex items-center gap-0.5 text-[9px] text-[#1CA35A] dark:text-[#3ECF8E] opacity-80 group-hover:opacity-100 transition-opacity">
                  <Info className="w-[10px] h-[10px]" />
                  <span className="text-[8px] font-medium leading-none">Explain</span>
                </div>
              </div>
            </div>
          </div>

          {/* ================= RIGHT: CALORIES & QUALITATIVE STATUS ================= */}
          <div className="h-full pl-2.5 flex flex-col justify-center text-left min-w-0">
            {/* Status Pill */}
            <div className="mb-1.5 flex items-center">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold tracking-tight ${
                  !hasLogged
                    ? isDark
                      ? "bg-white/5 text-[#A8A49C]"
                      : "bg-black/5 text-[#5D6B60]"
                    : finalScore >= 90
                    ? "bg-[#1CA35A]/15 text-[#1CA35A] dark:text-[#3ECF8E]"
                    : finalScore >= 75
                    ? "bg-[#1CA35A]/15 text-[#1CA35A] dark:text-[#3ECF8E]"
                    : "bg-[#FF7A1A]/15 text-[#FF7A1A] dark:text-[#FF9440]"
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="truncate">{qualitativeStatus}</span>
              </span>
            </div>

            {/* Row 1: Eaten */}
            <div
              className={`w-full h-[24px] flex items-center justify-between border-b min-w-0 ${
                isDark ? "border-[#2C2A27]" : "border-[#E4EAE2]"
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-[5px] h-[5px] rounded-full bg-[#1CA35A] dark:bg-[#3ECF8E] shrink-0" />
                <span
                  className={`text-[11px] font-medium leading-none truncate ${
                    isDark ? "text-[#A8A49C]" : "text-[#5D6B60]"
                  }`}
                >
                  Eaten
                </span>
              </div>
              <div className="flex items-baseline whitespace-nowrap shrink-0">
                <span
                  className={`text-[13px] font-bold leading-none ${
                    isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                  }`}
                >
                  {Math.round(todayCalories).toLocaleString()}
                </span>
                <span
                  className={`text-[9px] font-normal ml-0.5 leading-none ${
                    isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
                  }`}
                >
                  kcal
                </span>
              </div>
            </div>

            {/* Row 2: Target */}
            <div
              className={`w-full h-[24px] flex items-center justify-between border-b min-w-0 ${
                isDark ? "border-[#2C2A27]" : "border-[#E4EAE2]"
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div
                  className={`w-[5px] h-[5px] rounded-full shrink-0 ${
                    isDark ? "bg-[#8B867E]" : "bg-[#7D8A80]"
                  }`}
                />
                <span
                  className={`text-[11px] font-medium leading-none truncate ${
                    isDark ? "text-[#A8A49C]" : "text-[#5D6B60]"
                  }`}
                >
                  Ideal
                </span>
              </div>
              <div className="flex items-baseline whitespace-nowrap shrink-0">
                <span
                  className={`text-[13px] font-bold leading-none ${
                    isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                  }`}
                >
                  {Math.round(calTarget).toLocaleString()}
                </span>
                <span
                  className={`text-[9px] font-normal ml-0.5 leading-none ${
                    isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
                  }`}
                >
                  kcal
                </span>
              </div>
            </div>

            {/* Row 3: Remaining / Above Range */}
            <div className="w-full h-[24px] flex items-center justify-between min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-[5px] h-[5px] rounded-full bg-[#FF7A1A] dark:bg-[#FF9440] shrink-0" />
                <span
                  className={`text-[11px] font-medium leading-none truncate ${
                    isDark ? "text-[#A8A49C]" : "text-[#5D6B60]"
                  }`}
                >
                  {isOverTarget ? "Above range" : "Remaining"}
                </span>
              </div>
              <div className="flex items-baseline whitespace-nowrap shrink-0">
                <span className="text-[13px] font-bold leading-none text-[#FF7A1A] dark:text-[#FF9440]">
                  {Math.abs(Math.round(remainingCals)).toLocaleString()}
                </span>
                <span className="text-[9px] font-normal ml-0.5 leading-none text-[#FF7A1A] dark:text-[#FF9440]">
                  {isOverTarget ? "over" : "kcal"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Section: Shortfall Highlight Sentence & Dynamic Food Suggestions (Log-Triggered Only) */}
        <div className="pt-2.5 mt-0.5">
          {/* Highlight sentence */}
          <div className="flex items-start gap-1.5 mb-2">
            <div
              className={`w-1.5 h-1.5 rounded-full mt-1 shrink-0 ${
                shortfall.hasShortfall
                  ? "bg-[#FF7A1A] dark:bg-[#FF9440]"
                  : "bg-[#1CA35A] dark:bg-[#3ECF8E]"
              }`}
            />
            <p
              className={`text-[12px] font-medium leading-[16px] ${
                shortfall.hasShortfall
                  ? isDark
                    ? "text-[#F5F2EC]"
                    : "text-[#15241B]"
                  : "text-[#1CA35A] dark:text-[#3ECF8E]"
              }`}
            >
              {shortfall.highlightSentence}
            </p>
          </div>

          {/* CRITICAL: ONLY render food suggestions if intake is active and there are recommendations */}
          {shortfall.recommendedFoods.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              {shortfall.recommendedFoods.map((food, idx) => (
                <div
                  key={idx}
                  className={`px-2.5 py-1.5 rounded-[10px] border flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                    isDark
                      ? "bg-[#141312] border-[#2C2A27] text-[#D8D4CC]"
                      : "bg-[#F8FAF7] border-[#E4EAE2] text-[#344038]"
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1CA35A] dark:bg-[#3ECF8E] shrink-0" />
                  <span className="truncate">{food}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ================= TAP-ON-SCORE GHOST TEXT BOTTOM SHEET ================= */}
      {showExplanationSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="balavie-score-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] transition-opacity animate-in fade-in duration-200"
          onClick={() => setShowExplanationSheet(false)}
        >
          <div
            ref={sheetRef}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-[24px] border-t p-5 shadow-2xl transition-all animate-in slide-in-from-bottom duration-250 ${
              isDark
                ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]"
                : "bg-white border-[#E4EAE2] text-[#15241B]"
            }`}
          >
            {/* Grab handle */}
            <div className="w-10 h-1 rounded-full bg-neutral-500/30 mx-auto mb-4" />

            {/* Header */}
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#1CA35A]/15 text-[#1CA35A] dark:text-[#3ECF8E] flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="balavie-score-title" className="text-[17px] font-bold leading-tight">
                    Balavie Score Explained
                  </h3>
                  <span className="text-[11px] font-medium text-[#1CA35A] dark:text-[#3ECF8E]">
                    Active Goal: {currentGoalConfig.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExplanationSheet(false)}
                aria-label="Close"
                className="w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors border-0 bg-transparent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Exact Ghost Text Explanation from Prompt */}
            <div
              className={`p-3.5 rounded-[14px] border mb-4 text-[13px] leading-[19px] ${
                isDark
                  ? "bg-[#141312] border-[#2C2A27] text-[#E5E0D6]"
                  : "bg-[#F8FAF7] border-[#E4EAE2] text-[#2D3830]"
              }`}
            >
              <p>
                Your Balavie Score measures how close you are to hitting your ideal macronutrient balance for your active lifestyle goal. In Balavie, macros are the main objective—hitting protein, fiber, carbs, and fat optimizes energy and performance. Calories serve as an overall boundary guide.
              </p>
            </div>

            {/* Goal Weighting Breakdown */}
            <div className="mb-4">
              <span className="text-[12px] font-semibold uppercase tracking-wider block mb-2 opacity-60">
                Your Goal Weights ({currentGoalConfig.name})
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div
                  className={`p-2 rounded-[10px] border text-center ${
                    isDark ? "bg-[#141312] border-[#2C2A27]" : "bg-[#F8FAF7] border-[#E4EAE2]"
                  }`}
                >
                  <span className="text-[10px] block opacity-60">Protein</span>
                  <span className="text-[14px] font-bold text-[#1CA35A] dark:text-[#3ECF8E]">
                    {Math.round(weights.protein * 100)}%
                  </span>
                  <span className="text-[10px] block opacity-80 mt-0.5">
                    Score: {proteinScore}
                  </span>
                </div>

                <div
                  className={`p-2 rounded-[10px] border text-center ${
                    isDark ? "bg-[#141312] border-[#2C2A27]" : "bg-[#F8FAF7] border-[#E4EAE2]"
                  }`}
                >
                  <span className="text-[10px] block opacity-60">Fiber</span>
                  <span className="text-[14px] font-bold text-[#1CA35A] dark:text-[#3ECF8E]">
                    {Math.round(weights.fiber * 100)}%
                  </span>
                  <span className="text-[10px] block opacity-80 mt-0.5">
                    Score: {fiberScore}
                  </span>
                </div>

                <div
                  className={`p-2 rounded-[10px] border text-center ${
                    isDark ? "bg-[#141312] border-[#2C2A27]" : "bg-[#F8FAF7] border-[#E4EAE2]"
                  }`}
                >
                  <span className="text-[10px] block opacity-60">Carbs</span>
                  <span className="text-[14px] font-bold text-[#1CA35A] dark:text-[#3ECF8E]">
                    {Math.round(weights.carbs * 100)}%
                  </span>
                  <span className="text-[10px] block opacity-80 mt-0.5">
                    Score: {carbsScore}
                  </span>
                </div>

                <div
                  className={`p-2 rounded-[10px] border text-center ${
                    isDark ? "bg-[#141312] border-[#2C2A27]" : "bg-[#F8FAF7] border-[#E4EAE2]"
                  }`}
                >
                  <span className="text-[10px] block opacity-60">Fat</span>
                  <span className="text-[14px] font-bold text-[#1CA35A] dark:text-[#3ECF8E]">
                    {Math.round(weights.fat * 100)}%
                  </span>
                  <span className="text-[10px] block opacity-80 mt-0.5">
                    Score: {fatScore}
                  </span>
                </div>
              </div>
            </div>

            {/* Caloric Multiplier Governor Info */}
            <div
              className={`p-3 rounded-[12px] border text-[12px] leading-[17px] ${
                isDark ? "bg-[#141312]/60 border-[#2C2A27]" : "bg-[#F8FAF7] border-[#E4EAE2]"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-[12px]">Caloric Multiplier Governor:</span>
                <span className="font-mono font-bold text-[#1CA35A] dark:text-[#3ECF8E]">
                  {caloricMultiplier.toFixed(2)}x
                </span>
              </div>
              <p className="opacity-75 text-[11px]">
                {caloricMultiplier >= 1.0
                  ? "Calories are comfortably within your +/- 10% corridor. Your macro score receives 100% full weight."
                  : `Gentle governor applied (${caloricMultiplier.toFixed(2)}x) because calories are outside the corridor. Minimum floor is 0.60x.`}
              </p>
            </div>

            {/* Done button */}
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowExplanationSheet(false)}
                className="w-full h-[42px] rounded-[12px] bg-[#1CA35A] hover:bg-[#15803D] text-white font-semibold text-[13px] flex items-center justify-center transition-colors cursor-pointer border-0"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
