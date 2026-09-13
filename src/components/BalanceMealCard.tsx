import React, { useState, useRef, useEffect } from "react";
import {
  Share2,
  MoreVertical,
  Edit2,
  Trash2,
  Sunrise,
  Sun,
  Moon,
  Apple,
} from "lucide-react";
import { MealLog } from "../types";
import { NutrientFlag, isLegacyTriviaNote, generateCoachNote } from "../lib/scoring";

export interface BalanceMealCardProps {
  key?: React.Key;
  log: MealLog;
  onDelete: (id: string, e: React.MouseEvent) => void;
  onEdit: (log: MealLog) => void;
  onShare?: (log: MealLog) => void;
  isDark: boolean;
  flags?: NutrientFlag[];
  targets?: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
}

// Map meal to standard period
const getPeriodBucket = (meal: MealLog): "Breakfast" | "Lunch" | "Dinner" | "Snacks" => {
  const period = (meal.mealPeriod || "").toLowerCase();
  const name = (meal.name || "").toLowerCase();

  if (
    period.includes("breakfast") ||
    period.includes("morning") ||
    name.includes("breakfast") ||
    name.includes("oat") ||
    name.includes("pancake") ||
    name.includes("toast") ||
    name.includes("egg")
  ) {
    return "Breakfast";
  }
  if (
    period.includes("lunch") ||
    period.includes("midday") ||
    name.includes("lunch") ||
    name.includes("sandwich") ||
    name.includes("wrap") ||
    name.includes("salad")
  ) {
    return "Lunch";
  }
  if (
    period.includes("dinner") ||
    period.includes("supper") ||
    period.includes("evening") ||
    name.includes("dinner") ||
    name.includes("steak") ||
    name.includes("curry") ||
    name.includes("bowl")
  ) {
    return "Dinner";
  }
  if (
    period.includes("snack") ||
    name.includes("snack") ||
    name.includes("yogurt") ||
    name.includes("shake") ||
    name.includes("smoothie") ||
    name.includes("fruit") ||
    name.includes("coffee")
  ) {
    return "Snacks";
  }

  if (meal.epochTime) {
    const hour = new Date(meal.epochTime).getHours();
    if (hour >= 5 && hour < 11) return "Breakfast";
    if (hour >= 11 && hour < 15) return "Lunch";
    if (hour >= 15 && hour < 18) return "Snacks";
    if (hour >= 18 && hour < 22) return "Dinner";
    return "Snacks";
  }

  return "Lunch";
};

// Extract time formatted string like "10:06 PM"
const extractMealTime = (meal: MealLog): string => {
  if (meal.timestamp) {
    if (meal.timestamp.includes(",")) {
      const parts = meal.timestamp.split(",");
      if (parts[1]) return parts[1].trim();
    }
    const ampmMatch = meal.timestamp.match(/\d{1,2}:\d{2}\s*(AM|PM|am|pm)/);
    if (ampmMatch) return ampmMatch[0];
  }
  if (meal.epochTime) {
    return new Date(meal.epochTime).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return "";
};

export default function BalanceMealCard({
  log,
  onDelete,
  onEdit,
  onShare,
  isDark,
  flags = [],
  targets,
}: BalanceMealCardProps) {
  const [isNoteExpanded, setIsNoteExpanded] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const coachNote = isLegacyTriviaNote(log.digestBetter)
    ? generateCoachNote(log, flags, targets)
    : (log.digestBetter || generateCoachNote(log, flags, targets));

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isMenuOpen]);

  const periodBucket = getPeriodBucket(log);
  const timeStr = extractMealTime(log);
  const periodLabel = log.mealPeriod
    ? log.mealPeriod.charAt(0).toUpperCase() + log.mealPeriod.slice(1).toLowerCase()
    : periodBucket;

  const getPeriodIconConfig = (period: string) => {
    switch (period) {
      case "Breakfast":
        return {
          icon: Sunrise,
          bg: "bg-[#FF7A1A]/10 text-[#FF7A1A] dark:text-[#FF9440] dark:bg-[#FF9440]/10",
        };
      case "Lunch":
        return {
          icon: Sun,
          bg: "bg-[#1CA35A]/10 text-[#1CA35A] dark:text-[#3ECF8E] dark:bg-[#3ECF8E]/10",
        };
      case "Dinner":
        return {
          icon: Moon,
          bg: "bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 dark:bg-indigo-400/10",
        };
      case "Snacks":
      default:
        return {
          icon: Apple,
          bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 dark:bg-emerald-400/10",
        };
    }
  };

  const iconConfig = getPeriodIconConfig(periodBucket);
  const IconComponent = iconConfig.icon;
  const hasPhoto = Boolean(log.image || log.photoUrl);

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMenuOpen(false);
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = (e: React.MouseEvent) => {
    setShowDeleteConfirm(false);
    onDelete(log.id, e);
  };

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMenuOpen(false);
    onEdit(log);
  };

  const handleShareClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onShare) {
      onShare(log);
    }
  };

  return (
    <div
      className={`w-full rounded-[16px] border p-[10px_12px] shadow-sm flex flex-col justify-between text-left box-border transition-all duration-300 relative ${
        isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
      }`}
    >
      {/* Top Meal Area: Grid 44px minmax(0, 1fr) auto */}
      <div className="grid grid-cols-[44px_minmax(0,1fr)_auto] gap-2.5 items-start">
        {/* Meal Photo (44x44 rounded-[10px]) or Period Icon (44x44 rounded-full) */}
        <div className="w-[44px] h-[44px] shrink-0 flex items-center justify-center">
          {hasPhoto ? (
            <img
              src={log.image || log.photoUrl}
              alt={log.name}
              className="w-[44px] h-[44px] rounded-[10px] object-cover border border-black/5 dark:border-white/5"
              onError={(e) => {
                (e.target as HTMLElement).style.display = "none";
              }}
            />
          ) : (
            <div
              className={`w-[44px] h-[44px] rounded-full flex items-center justify-center shrink-0 ${iconConfig.bg}`}
            >
              <IconComponent className="w-[20px] h-[20px]" />
            </div>
          )}
        </div>

        {/* Middle Details Area */}
        <div className="min-w-0 pr-0.5 text-left">
          {/* Meal Name: 14px, weight 600 */}
          <h4
            className={`text-[14px] font-semibold leading-[18px] truncate max-w-full capitalize ${
              isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
            }`}
          >
            {log.name}
          </h4>

          {/* Meal Period & Time: 11px */}
          <p
            className={`text-[11px] leading-[15px] mt-0.5 truncate ${
              isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
            }`}
          >
            {periodLabel}
            {timeStr ? ` · ${timeStr}` : ""}
          </p>

          {/* Macro Metadata: 11px */}
          <div className="text-[11px] leading-[15px] mt-0.5 flex items-center flex-wrap gap-1 font-medium truncate">
            <span className="text-[#1CA35A] dark:text-[#3ECF8E]">
              P {log.protein || 0}g
            </span>
            <span className="opacity-40">·</span>
            <span className="text-[#EAB308] dark:text-[#FACC15]">
              C {log.carbs || 0}g
            </span>
            <span className="opacity-40">·</span>
            <span className="text-[#0EA5E9] dark:text-[#38BDF8]">
              F {log.fat || 0}g
            </span>
          </div>
        </div>

        {/* Right Calories & Action Buttons */}
        <div className="flex flex-col items-end gap-0.5 shrink-0 pl-1">
          {/* Calories: 14px, weight 600 */}
          <span
            className={`text-[14px] font-semibold leading-tight whitespace-nowrap ${
              isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
            }`}
          >
            {log.calories.toLocaleString()} kcal
          </span>

          {/* Actions: Share (32x32px) & Overflow (32x32px) */}
          <div className="flex items-center gap-0.5 mt-0.5">
            {onShare && (
              <button
                onClick={handleShareClick}
                title="Share meal"
                aria-label="Share meal"
                className={`w-[32px] h-[32px] rounded-lg flex items-center justify-center border-0 bg-transparent cursor-pointer transition-colors ${
                  isDark
                    ? "text-[#8B867E] hover:text-[#3ECF8E] hover:bg-white/5"
                    : "text-[#7D8A80] hover:text-[#1CA35A] hover:bg-black/5"
                }`}
              >
                <Share2 className="w-4 h-4" />
              </button>
            )}

            {/* Overflow Menu */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMenuOpen(!isMenuOpen);
                }}
                title="More meal actions"
                aria-label="More meal actions"
                className={`w-[32px] h-[32px] rounded-lg flex items-center justify-center border-0 bg-transparent cursor-pointer transition-colors ${
                  isDark
                    ? "text-[#8B867E] hover:text-[#F5F2EC] hover:bg-white/5"
                    : "text-[#7D8A80] hover:text-[#15241B] hover:bg-black/5"
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {isMenuOpen && (
                <div
                  className={`absolute right-0 top-8 z-20 w-32 rounded-xl border p-1 shadow-lg animate-in fade-in zoom-in-95 duration-100 ${
                    isDark
                      ? "bg-[#141312] border-[#2C2A27] text-[#F5F2EC]"
                      : "bg-white border-[#E4EAE2] text-[#15241B]"
                  }`}
                >
                  <button
                    onClick={handleEditClick}
                    className="w-full px-3 py-2 text-[12px] font-medium rounded-lg flex items-center gap-2 border-0 bg-transparent text-left hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    onClick={handleDeleteClick}
                    className="w-full px-3 py-2 text-[12px] font-medium rounded-lg flex items-center gap-2 border-0 bg-transparent text-left text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Coach's Note Preview */}
      {coachNote && (
        <div className="mt-1.5 pt-1.5 border-t border-black/5 dark:border-white/5 text-left">
          <div className="text-[11.5px] leading-[16px]">
            <span className="font-semibold text-[#1CA35A] dark:text-[#3ECF8E] mr-1 text-[11px]">
              Coach&apos;s note:
            </span>
            <span
              className={`transition-all duration-200 ${
                isDark ? "text-[#A8A49C]" : "text-[#5D6B60]"
              }`}
            >
              {isNoteExpanded ? (
                <>
                  {coachNote}{" "}
                  <button
                    onClick={() => setIsNoteExpanded(false)}
                    className="font-semibold text-[#1CA35A] dark:text-[#3ECF8E] border-0 bg-transparent p-0 cursor-pointer hover:underline inline"
                  >
                    Less
                  </button>
                </>
              ) : (
                <span>
                  {coachNote.length > 95 ? `${coachNote.slice(0, 95)}…` : coachNote}{" "}
                  {coachNote.length > 95 && (
                    <button
                      onClick={() => setIsNoteExpanded(true)}
                      className="font-semibold text-[#1CA35A] dark:text-[#3ECF8E] border-0 bg-transparent p-0 cursor-pointer hover:underline inline ml-0.5"
                    >
                      More
                    </button>
                  )}
                </span>
              )}
            </span>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className={`w-full max-w-xs rounded-2xl border p-5 shadow-xl text-center space-y-3 ${
              isDark
                ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]"
                : "bg-white border-[#E4EAE2] text-[#15241B]"
            }`}
          >
            <h4 className="text-[15px] font-bold">Delete this meal?</h4>
            <p
              className={`text-[12px] leading-relaxed ${
                isDark ? "text-[#A8A49C]" : "text-[#5D6B60]"
              }`}
            >
              Are you sure you want to remove "{log.name}"? This action cannot be undone.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className={`flex-1 py-2 rounded-xl text-[12px] font-semibold border bg-transparent cursor-pointer ${
                  isDark
                    ? "border-[#2C2A27] text-[#A8A49C]"
                    : "border-[#E4EAE2] text-[#5D6B60]"
                }`}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="flex-1 py-2 rounded-xl text-[12px] font-semibold bg-red-500 hover:bg-red-600 text-white border-0 cursor-pointer transition-colors shadow-sm"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
