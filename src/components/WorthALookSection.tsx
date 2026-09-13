import React from "react";
import { 
  AlertCircle, 
  CheckCircle2, 
  Dumbbell, 
  Sparkles, 
  Wheat, 
  Droplet, 
  Flame, 
  Compass, 
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Leaf
} from "lucide-react";
import { NutrientFlag, MACRO_THEME } from "../lib/scoring";

interface WorthALookSectionProps {
  flags: NutrientFlag[];
  hasLogged: boolean;
  isDark: boolean;
}

export default function WorthALookSection({
  flags,
  hasLogged,
  isDark,
}: WorthALookSectionProps) {
  // If no nutrient is flagged, render a single quiet line
  if (flags.length === 0) {
    if (!hasLogged) {
      return (
        <div
          className={`w-full py-2.5 px-3.5 rounded-[16px] border flex items-center gap-2 text-left shadow-sm transition-colors ${
            isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
          }`}
        >
          <Compass className="w-4 h-4 text-[#1CA35A] dark:text-[#3ECF8E] shrink-0 opacity-75" />
          <span
            className={`text-[12.5px] font-medium leading-snug ${
              isDark ? "text-[#B5B0A6]" : "text-[#5A685D]"
            }`}
          >
            Log your meals today to track your pacing and macronutrient balance.
          </span>
        </div>
      );
    }

    return (
      <div
        className={`w-full py-2.5 px-3.5 rounded-[16px] border flex items-center gap-2 text-left shadow-sm transition-colors ${
          isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
        }`}
      >
        <CheckCircle2 className="w-4 h-4 text-[#1CA35A] dark:text-[#3ECF8E] shrink-0" />
        <span
          className={`text-[12.5px] font-medium leading-snug ${
            isDark ? "text-[#B5B0A6]" : "text-[#5A685D]"
          }`}
        >
          You're on track — nothing needs attention right now.
        </span>
      </div>
    );
  }

  // Icon helper based on nutrient key
  const getNutrientIcon = (key: string) => {
    switch (key) {
      case "protein":
        return <Dumbbell className="w-4 h-4 shrink-0" />;
      case "fiber":
        return <Leaf className="w-4 h-4 shrink-0" />;
      case "carbs":
        return <Wheat className="w-4 h-4 shrink-0" />;
      case "fat":
        return <Droplet className="w-4 h-4 shrink-0" />;
      case "calories":
      default:
        return <Flame className="w-4 h-4 shrink-0" />;
    }
  };

  return (
    <div className="w-full space-y-2.5 text-left">
      {/* Section Header */}
      <div className="flex items-center justify-between px-1">
        <span
          className={`text-[11px] font-bold tracking-[0.16em] uppercase ${
            isDark ? "text-[#9E988F]" : "text-[#7D8A80]"
          }`}
        >
          WORTH A LOOK
        </span>
      </div>

      {/* Flagged Cards with Paired Recommendation */}
      <div className="space-y-2.5">
        {flags.map((flag) => {
          const theme = MACRO_THEME[flag.nutrientKey] || MACRO_THEME.protein;

          return (
            <div
              key={flag.id}
              className={`rounded-[18px] border overflow-hidden shadow-sm transition-all duration-300 ${
                isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
              }`}
            >
              {/* 1. Flag Header Row (Icon + Short label + Detail) */}
              <div className="p-3.5 pb-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: `${theme.color}15`,
                        borderColor: `${theme.color}30`,
                        color: theme.color,
                      }}
                    >
                      {getNutrientIcon(flag.nutrientKey)}
                    </div>
                    <div className="min-w-0">
                      <span
                        className={`text-[13.5px] font-bold leading-tight truncate block ${
                          isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                        }`}
                      >
                        {flag.label}
                      </span>
                      <p
                        className={`text-[12px] font-medium leading-tight mt-1 ${
                          isDark ? "text-[#B8B2A7]" : "text-[#5A685D]"
                        }`}
                      >
                        {flag.detail}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Visual Connector & Paired Recommendation */}
              <div
                className={`px-3.5 py-3 border-t ${
                  isDark
                    ? "bg-[#161514] border-[#2C2A27]/80"
                    : "bg-[#F8FAF7] border-[#E4EAE2]/80"
                }`}
              >
                <div className="flex items-center gap-1.5 mb-2">
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: theme.color }}
                  />
                  <span
                    className={`text-[11.5px] font-semibold tracking-wide uppercase ${
                      isDark ? "text-[#CFCAC0]" : "text-[#3D4C40]"
                    }`}
                  >
                    {flag.recommendation.headline}
                  </span>
                </div>

                {/* Floor Nutrient Short: 3 Rotated Food Pills */}
                {flag.recommendation.type === "foods" && flag.recommendation.foods && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {flag.recommendation.foods.map((food, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1.5 rounded-[10px] text-[11.5px] font-medium border flex items-center gap-1.5 shadow-2xs"
                        style={{
                          backgroundColor: isDark ? "#1E1C1A" : "#FFFFFF",
                          borderColor: isDark ? "#2C2A27" : "#E4EAE2",
                          color: isDark ? "#E5E0D6" : "#243328",
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: theme.color }}
                        />
                        <span className="truncate">{food}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Ceiling Nutrient Over: Moderation Directional Text (No gram targets, no food list) */}
                {flag.recommendation.type === "moderation" && flag.recommendation.moderationText && (
                  <p
                    className={`text-[12.5px] leading-relaxed font-normal ${
                      isDark ? "text-[#D8D3C8]" : "text-[#3A493D]"
                    }`}
                  >
                    {flag.recommendation.moderationText}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
