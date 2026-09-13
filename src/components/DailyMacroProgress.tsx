import React from "react";
import { Dumbbell, Wheat, Droplet, Sparkles } from "lucide-react";

interface DailyMacroProgressProps {
  todayProtein: number;
  todayCarbs: number;
  todayFat: number;
  todayFiber: number;
  targets: {
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  isDark: boolean;
}

export default function DailyMacroProgress({
  todayProtein,
  todayCarbs,
  todayFat,
  todayFiber,
  targets,
  isDark,
}: DailyMacroProgressProps) {
  const pTarget = targets.protein || 1;
  const cTarget = targets.carbs || 1;
  const fTarget = targets.fat || 1;
  const fibTarget = targets.fiber || 30;

  const macros = [
    {
      name: "Protein",
      current: Math.round(todayProtein),
      target: pTarget,
      unit: "g",
      icon: Dumbbell,
      iconColor: "text-[#1CA35A] dark:text-[#3ECF8E]",
      barColor: "bg-[#1CA35A] dark:bg-[#3ECF8E]",
      percent: Math.min(100, Math.round((todayProtein / pTarget) * 100)),
      rawPercent: Math.round((todayProtein / pTarget) * 100),
    },
    {
      name: "Carbs",
      current: Math.round(todayCarbs),
      target: cTarget,
      unit: "g",
      icon: Wheat,
      iconColor: "text-[#EAB308] dark:text-[#FACC15]",
      barColor: "bg-[#EAB308] dark:bg-[#FACC15]",
      percent: Math.min(100, Math.round((todayCarbs / cTarget) * 100)),
      rawPercent: Math.round((todayCarbs / cTarget) * 100),
    },
    {
      name: "Fat",
      current: Math.round(todayFat),
      target: fTarget,
      unit: "g",
      icon: Droplet,
      iconColor: "text-[#0EA5E9] dark:text-[#38BDF8]",
      barColor: "bg-[#0EA5E9] dark:bg-[#38BDF8]",
      percent: Math.min(100, Math.round((todayFat / fTarget) * 100)),
      rawPercent: Math.round((todayFat / fTarget) * 100),
    },
    {
      name: "Fibre",
      current: Math.round(todayFiber),
      target: fibTarget,
      unit: "g",
      icon: Sparkles,
      iconColor: "text-[#1CA35A] dark:text-[#3ECF8E]",
      barColor: "bg-[#1CA35A] dark:bg-[#3ECF8E]",
      percent: Math.min(100, Math.round((todayFiber / fibTarget) * 100)),
      rawPercent: Math.round((todayFiber / fibTarget) * 100),
    },
  ];

  return (
    <div
      className={`w-full h-[140px] min-h-[136px] max-h-[146px] rounded-[18px] border p-[11px_12px] shadow-sm grid grid-cols-2 grid-rows-2 gap-x-[14px] gap-y-[8px] box-border transition-colors duration-300 ${
        isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
      }`}
    >
      {macros.map((m) => {
        const IconComponent = m.icon;
        return (
          <div key={m.name} className="min-w-0 flex flex-col justify-between text-left">
            {/* Metric heading row: height 18px, icon 17px, label 10px font weight 600, gap 5px */}
            <div className="h-[18px] flex items-center gap-[5px] min-w-0">
              <IconComponent className={`w-[17px] h-[17px] shrink-0 ${m.iconColor}`} />
              <span
                className={`text-[10px] font-semibold tracking-[0.5px] uppercase truncate ${
                  isDark ? "text-[#A8A49C]" : "text-[#5D6B60]"
                }`}
              >
                {m.name}
              </span>
            </div>

            {/* Value row: height 20px, align baseline, justify between */}
            <div className="h-[20px] flex items-baseline justify-between min-w-0">
              <div className="flex items-baseline gap-1 min-w-0 truncate">
                <span
                  className={`text-[16px] font-bold leading-none shrink-0 ${
                    isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                  }`}
                >
                  {m.current}
                </span>
                <span
                  className={`text-[11px] font-medium leading-none truncate ${
                    isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
                  }`}
                >
                  / {m.target} {m.unit}
                </span>
              </div>
              <span
                className={`text-[11px] font-medium leading-none shrink-0 ml-1 ${
                  isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
                }`}
              >
                {m.rawPercent}%
              </span>
            </div>

            {/* Progress bar: width 100%, height 4px, border radius 2px */}
            <div
              className={`w-full h-[4px] rounded-[2px] overflow-hidden ${
                isDark ? "bg-[#2C2A27]" : "bg-[#E4EAE2]"
              }`}
            >
              <div
                className={`h-full rounded-[2px] transition-all duration-500 ease-out ${m.barColor}`}
                style={{ width: `${m.percent}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
