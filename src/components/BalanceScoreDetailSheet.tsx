import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { 
  BalaviScoreDetails, 
  LifestyleGoal, 
  LIFESTYLE_GOAL_CONFIG, 
  MACRO_THEME,
  normalizeGoal 
} from "../lib/scoring";

interface BalanceScoreDetailSheetProps {
  isOpen: boolean;
  onClose: () => void;
  todayCalories: number;
  todayProtein: number;
  todayCarbs: number;
  todayFat: number;
  todayFiber: number;
  targets: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  scoreDetails: BalaviScoreDetails;
  lifestyleGoal?: LifestyleGoal;
  isDark: boolean;
}

export default function BalanceScoreDetailSheet({
  isOpen,
  onClose,
  todayCalories,
  todayProtein,
  todayCarbs,
  todayFat,
  todayFiber,
  targets,
  scoreDetails,
  lifestyleGoal = "balanced",
  isDark,
}: BalanceScoreDetailSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const canonicalGoal = normalizeGoal(lifestyleGoal);
  const currentGoalConfig = LIFESTYLE_GOAL_CONFIG[canonicalGoal] || LIFESTYLE_GOAL_CONFIG.balanced;
  const { caloricMultiplier, weights, proteinScore, fiberScore, carbsScore, fatScore } = scoreDetails;

  const calTarget = Math.max(500, targets.calories || 2000);
  const corridorLower = Math.round(0.9 * calTarget);
  const corridorUpper = Math.round(1.1 * calTarget);
  const isBelowRange = todayCalories < corridorLower;
  const isAboveRange = todayCalories > corridorUpper;
  const isInRange = !isBelowRange && !isAboveRange;
  const isInsideCorridor = isInRange;
  const calorieStatusText = isBelowRange ? "Below range" : isAboveRange ? "Above range" : "In range";
  const calorieStatusColor = isInRange ? (isDark ? "#3ECF8E" : "#1CA35A") : "#F59E0B";

  // Calorie gauge bounds: 0 to maxCal (at least 1.45x target)
  const maxCal = Math.max(calTarget * 1.45, todayCalories * 1.15, 2400);
  const corridorLeftPercent = (corridorLower / maxCal) * 100;
  const corridorWidthPercent = ((corridorUpper - corridorLower) / maxCal) * 100;
  const pinPercent = Math.min(99, Math.max(1, (todayCalories / maxCal) * 100));
  const targetMarkPercent = (calTarget / maxCal) * 100;

  // Four fixed macros in required order: Protein, Fibre, Carbs, Fat
  const macroItems = [
    {
      key: "protein",
      name: "Protein",
      eaten: todayProtein,
      target: targets.protein,
      weight: Math.round(weights.protein * 100),
      score: Math.round(proteinScore),
      color: MACRO_THEME.protein.color,
    },
    {
      key: "fiber",
      name: "Fibre",
      eaten: todayFiber,
      target: targets.fiber || 28,
      weight: Math.round(weights.fiber * 100),
      score: Math.round(fiberScore),
      color: MACRO_THEME.fiber.color,
    },
    {
      key: "carbs",
      name: "Carbs",
      eaten: todayCarbs,
      target: targets.carbs,
      weight: Math.round(weights.carbs * 100),
      score: Math.round(carbsScore),
      color: MACRO_THEME.carbs.color,
    },
    {
      key: "fat",
      name: "Fat",
      eaten: todayFat,
      target: targets.fat,
      weight: Math.round(weights.fat * 100),
      score: Math.round(fatScore),
      color: MACRO_THEME.fat.color,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="balance-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[3px] transition-opacity animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-[26px] border-t p-5 pb-8 shadow-2xl transition-all animate-in slide-in-from-bottom duration-250 text-left box-border ${
          isDark
            ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]"
            : "bg-white border-[#E4EAE2] text-[#15241B]"
        }`}
      >
        {/* Drag handle */}
        <div className="w-10 h-1 rounded-full bg-neutral-500/30 mx-auto mb-3.5" />

        {/* 1. Header: "Balance score explained" + "Active goal: {goal name}" in accent green */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 id="balance-sheet-title" className="text-[18px] font-bold leading-tight">
              Balance score explained
            </h3>
            <span className="text-[12px] font-semibold text-[#1CA35A] dark:text-[#3ECF8E] mt-0.5 block">
              Active goal: {currentGoalConfig.name}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors border-0 bg-transparent cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2. Explanatory paragraph */}
        <div
          className={`p-3.5 rounded-[16px] border mb-4 text-[13px] leading-[20px] ${
            isDark
              ? "bg-[#141312] border-[#2C2A27] text-[#DCD7CD]"
              : "bg-[#F8FAF7] border-[#E4EAE2] text-[#334036]"
          }`}
        >
          <p>
            Your Balavie Score measures how close you are to hitting your ideal macronutrient balance for your active lifestyle goal. In Balavie, macros are the main objective—hitting protein, fibre, carbs, and fat optimizes energy and performance. Calories serve as an overall boundary guide.
          </p>
        </div>

        {/* 3. Four macro tiles, stacked vertically in fixed order: Protein, Fibre, Carbs, Fat (NO section header) */}
        <div className="space-y-2.5 mb-4">
          {macroItems.map((item) => {
            const ratio = item.target > 0 ? (item.eaten / item.target) * 100 : 0;
            const barWidth = Math.min(100, Math.max(0, ratio));

            return (
              <div
                key={item.key}
                className={`p-3.5 rounded-[16px] border transition-colors ${
                  isDark
                    ? "bg-[#161514] border-[#2C2A27]"
                    : "bg-[#F8FAF7] border-[#E4EAE2]"
                }`}
              >
                {/* Top Row: Name (left) and "{weight}% weight · score {score}" (top-right) */}
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span
                      className={`text-[14px] font-bold leading-tight ${
                        isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                      }`}
                    >
                      {item.name}
                    </span>
                  </div>
                  <span
                    className={`text-[11.5px] font-medium opacity-65 ${
                      isDark ? "text-[#B5B0A6]" : "text-[#627065]"
                    }`}
                  >
                    {item.weight}% weight · score {item.score}
                  </span>
                </div>

                {/* Middle Row: Large Grams "{eaten}g / {target}g" */}
                <div className="flex items-baseline gap-1 my-1.5">
                  <span
                    className={`text-[19px] font-sans font-black tracking-tight leading-none ${
                      isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                    }`}
                  >
                    {Math.round(item.eaten)}g
                  </span>
                  <span
                    className={`text-[13px] font-medium opacity-60 ${
                      isDark ? "text-[#9E988F]" : "text-[#7D8A80]"
                    }`}
                  >
                    / {Math.round(item.target)}g
                  </span>
                  <span
                    className="ml-auto text-[12px] font-semibold"
                    style={{ color: item.color }}
                  >
                    {Math.round(ratio)}%
                  </span>
                </div>

                {/* Bottom Row: Thin single-color progress bar */}
                <div className="w-full h-[6px] rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-600 ease-out"
                    style={{
                      width: `${barWidth}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* 4. Calories section — moved below the macro tiles */}
        <div
          className={`p-4 rounded-[18px] border mb-5 transition-colors ${
            isDark
              ? "bg-[#161514] border-[#2C2A27]"
              : "bg-[#F8FAF7] border-[#E4EAE2]"
          }`}
        >
          {/* Card Header: CALORIES + colored status word on one line */}
          <div className="flex items-center justify-between mb-2">
            <span
              className={`text-[11px] font-bold tracking-[0.14em] uppercase block ${
                isDark ? "text-[#9E988F]" : "text-[#7D8A80]"
              }`}
            >
              CALORIES
            </span>
            <span
              className="text-[14px] sm:text-[15px] font-bold leading-none tracking-tight block"
              style={{
                color: calorieStatusColor,
              }}
            >
              {calorieStatusText}
            </span>
          </div>

          {/* Combined Horizontal Range Gauge */}
          <div className="py-2">
            <div className="relative w-full h-[18px] rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              {/* Shaded Range Band */}
              <div
                className="absolute top-0 bottom-0 bg-[#1CA35A]/25 dark:bg-[#3ECF8E]/25 border-x border-[#1CA35A]/50 dark:border-[#3ECF8E]/50"
                style={{
                  left: `${corridorLeftPercent}%`,
                  width: `${corridorWidthPercent}%`,
                }}
                title={`Ideal Range: ${corridorLower}–${corridorUpper} kcal`}
              />

              {/* Ideal vertical notch */}
              <div
                className="absolute top-0 bottom-0 w-[2px] bg-[#1CA35A] dark:bg-[#3ECF8E] z-10 opacity-70"
                style={{ left: `${targetMarkPercent}%` }}
                title={`Ideal: ${calTarget} kcal`}
              />

              {/* Current Eaten Pin / Marker */}
              <div
                className="absolute top-0 bottom-0 w-[6px] rounded-full z-20 transition-all duration-500 shadow-sm"
                style={{
                  left: `calc(${pinPercent}% - 3px)`,
                  backgroundColor: isInsideCorridor ? "#10B981" : "#FF7A1A",
                }}
                title={`Eaten: ${todayCalories} kcal`}
              />
            </div>

            {/* Labels below gauge */}
            <div className="flex items-center justify-between text-[10.5px] font-medium opacity-60 mt-1.5 px-0.5">
              <span>0 kcal</span>
              <span className="text-[#1CA35A] dark:text-[#3ECF8E] font-semibold">
                Ideal: {calTarget.toLocaleString()} kcal
              </span>
              <span>{Math.round(maxCal).toLocaleString()} kcal</span>
            </div>
          </div>
        </div>

        {/* 5. Done / Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="w-full h-[44px] rounded-[14px] bg-[#1CA35A] hover:bg-[#15803D] text-white font-semibold text-[13.5px] flex items-center justify-center transition-colors cursor-pointer border-0 shadow-sm"
        >
          Got It
        </button>
      </div>
    </div>
  );
}
