import React from "react";
import { ChevronRight } from "lucide-react";

interface BalanceScoreHeroProps {
  finalScore: number;
  hasLogged: boolean;
  onOpenExplanation: () => void;
  isDark: boolean;
}

export default function BalanceScoreHero({
  finalScore,
  hasLogged,
  onOpenExplanation,
  isDark,
}: BalanceScoreHeroProps) {
  // Speedometer 180-degree semi-circle geometry
  // Width: 260, Height: 135
  const cx = 130;
  const cy = 125;
  const radius = 112;
  const strokeWidth = 12;
  const arcLength = Math.PI * radius; // ~351.858

  // Progress (0% to 100%)
  const progressPercent = hasLogged ? Math.min(100, Math.max(0, finalScore)) : 0;
  const progressOffset = arcLength - (progressPercent / 100) * arcLength;

  // Zone color determination (Solid color per zone, not a gradient)
  // 0–49: red, 50–74: amber/yellow, 75–100: green
  const getZoneColor = (score: number): string => {
    if (score < 50) return "#EF4444";
    if (score < 75) return "#F59E0B";
    return isDark ? "#3ECF8E" : "#1CA35A";
  };
  const activeArcColor = getZoneColor(hasLogged ? finalScore : 0);

  // Background zone tracks geometry:
  // Zone 1: 0 to 50% (Angle 180° to 90°) -> from (18, 125) to (130, 13)
  // Zone 2: 50% to 75% (Angle 90° to 45°) -> from (130, 13) to (209.2, 45.8)
  // Zone 3: 75% to 100% (Angle 45° to 0°) -> from (209.2, 45.8) to (242, 125)
  const dFullArc = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;
  const dZone1 = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx} ${cy - radius}`;
  const dZone2 = `M ${cx} ${cy - radius} A ${radius} ${radius} 0 0 1 209.2 45.8`;
  const dZone3 = `M 209.2 45.8 A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;

  return (
    <div
      id="balance-score-hero"
      onClick={onOpenExplanation}
      role="button"
      tabIndex={0}
      aria-label="Tap to view Balance score explained"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenExplanation();
        }
      }}
      className={`w-full rounded-[22px] border px-4 pt-3.5 pb-2.5 shadow-sm transition-all duration-300 relative cursor-pointer group select-none active:scale-[0.985] text-center flex flex-col items-center justify-center ${
        isDark 
          ? "bg-[#1E1C1A] border-[#2C2A27] hover:border-[#3ECF8E]/30" 
          : "bg-white border-[#E4EAE2] hover:border-[#1CA35A]/30"
      }`}
    >
      {/* Subtle radial glow under the gauge */}
      <div 
        className={`absolute inset-0 rounded-[22px] pointer-events-none transition-opacity duration-300 ${
          isDark 
            ? "bg-radial from-[#1CA35A]/10 via-transparent to-transparent opacity-50 group-hover:opacity-90" 
            : "bg-radial from-[#1CA35A]/5 via-transparent to-transparent opacity-30 group-hover:opacity-70"
        }`} 
      />

      {/* 180° Speedometer Semi-Circle Gauge */}
      <div className="relative w-full max-w-[280px] h-[130px] flex items-center justify-center mx-auto shrink-0 mt-0.5">
        <svg
          viewBox="0 0 260 135"
          className="w-full h-full overflow-visible"
        >
          {/* Base Neutral Track */}
          <path
            d={dFullArc}
            fill="none"
            stroke={isDark ? "#282623" : "#EFF2ED"}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />

          {/* Faint Background Zone Bands (Speedometer context) */}
          {/* Zone 1: 0–49 (Red band) */}
          <path
            d={dZone1}
            fill="none"
            stroke="#EF4444"
            strokeWidth={strokeWidth}
            strokeOpacity={isDark ? 0.22 : 0.16}
            strokeLinecap="round"
          />
          {/* Zone 2: 50–74 (Amber band) */}
          <path
            d={dZone2}
            fill="none"
            stroke="#F59E0B"
            strokeWidth={strokeWidth}
            strokeOpacity={isDark ? 0.22 : 0.16}
          />
          {/* Zone 3: 75–100 (Green band) */}
          <path
            d={dZone3}
            fill="none"
            stroke={isDark ? "#3ECF8E" : "#1CA35A"}
            strokeWidth={strokeWidth}
            strokeOpacity={isDark ? 0.22 : 0.16}
            strokeLinecap="round"
          />

          {/* Subtle Zone Divider Ticks (at 50 and 75) */}
          {/* Tick at 50 (top-center) */}
          <line
            x1={cx}
            y1={cy - radius - 6}
            x2={cx}
            y2={cy - radius + 6}
            stroke={isDark ? "#45423C" : "#C4CDC2"}
            strokeWidth={1.5}
          />
          {/* Tick at 75 (45° angle) */}
          <line
            x1={204.2}
            y1={50.8}
            x2={214.1}
            y2={40.9}
            stroke={isDark ? "#45423C" : "#C4CDC2"}
            strokeWidth={1.5}
          />

          {/* Active Progress Arc (Solid color by zone) */}
          {hasLogged && progressPercent > 0 && (
            <path
              d={dFullArc}
              fill="none"
              stroke={activeArcColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={arcLength}
              strokeDashoffset={progressOffset}
              className="transition-all duration-700 ease-out"
            />
          )}
        </svg>

        {/* Center Content: Numeric Score + Label nestled below the arch */}
        <div className="absolute inset-0 flex flex-col items-center justify-end pb-1 text-center select-none pointer-events-none px-2">
          <span
            className={`font-sans text-[48px] sm:text-[52px] font-black tracking-tight leading-none ${
              isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
            }`}
          >
            {hasLogged ? finalScore : 0}
          </span>
          <span
            className={`text-[10px] sm:text-[10.5px] font-bold tracking-[0.22em] uppercase mt-1 leading-none font-sans ${
              isDark ? "text-[#9E988F]" : "text-[#6A786D]"
            }`}
          >
            BALANCE SCORE
          </span>
        </div>
      </div>

      {/* Tap hint: subtle and classy */}
      <div className="flex items-center gap-1 mt-1 text-[11.5px] font-medium opacity-50 group-hover:opacity-85 transition-opacity">
        <span>Tap to see your macros</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </div>
    </div>
  );
}
