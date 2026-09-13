import React, { useState, useMemo } from "react";
import { Search, X, Calendar as CalendarIcon, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { MealLog } from "../types";

interface HistorySearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  pastLogs: MealLog[];
  onSelectMealAndDate: (meal: MealLog, date: Date) => void;
  isDark: boolean;
}

type MealPeriodFilter = "All" | "Breakfast" | "Lunch" | "Dinner" | "Snacks";

export default function HistorySearchModal({
  isOpen,
  onClose,
  pastLogs,
  onSelectMealAndDate,
  isDark,
}: HistorySearchModalProps) {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<MealPeriodFilter>("All");

  const filterOptions: MealPeriodFilter[] = [
    "All",
    "Breakfast",
    "Lunch",
    "Dinner",
    "Snacks",
  ];

  const filteredResults = useMemo(() => {
    const q = query.trim().toLowerCase();

    return pastLogs.filter((log) => {
      // Period filter check
      if (activeFilter !== "All") {
        const period = (log.mealPeriod || "").toLowerCase();
        const filterLower = activeFilter.toLowerCase();
        if (filterLower === "snacks") {
          if (
            !period.includes("snack") &&
            !period.includes("afternoon") &&
            !period.includes("late")
          ) {
            return false;
          }
        } else if (!period.includes(filterLower)) {
          return false;
        }
      }

      // Query check
      if (!q) return true;

      const nameMatch = (log.name || "").toLowerCase().includes(q);
      const ingredientsMatch = (log.ingredients || []).some((ing) =>
        ing.name.toLowerCase().includes(q)
      );

      return nameMatch || ingredientsMatch;
    });
  }, [pastLogs, query, activeFilter]);

  if (!isOpen) return null;

  const handleItemClick = (log: MealLog) => {
    let mealDate = new Date();
    if (log.dateStr) {
      mealDate = new Date(log.dateStr);
    } else if (log.epochTime) {
      mealDate = new Date(log.epochTime);
    } else if (log.timestamp) {
      try {
        const parsed = new Date(log.timestamp);
        if (!isNaN(parsed.getTime())) {
          mealDate = parsed;
        }
      } catch (_) {}
    }

    onSelectMealAndDate(log, mealDate);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-12 sm:pt-16 bg-black/65 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: -10 }}
        className={`w-full max-w-lg max-h-[82vh] rounded-[22px] border p-5 shadow-2xl flex flex-col space-y-4 text-left ${
          isDark
            ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]"
            : "bg-white border-[#E4EAE2] text-[#15241B]"
        }`}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between">
          <h3 className="text-[18px] font-bold">Search meals</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl border-0 bg-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Field (Height 48px, Radius 14px, Padding 14px, Font 14px, Icon 20px) */}
        <div className="relative w-full">
          <Search className="absolute left-[14px] top-1/2 -translate-y-1/2 w-5 h-5 text-[#1CA35A] dark:text-[#3ECF8E] pointer-events-none" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search meal names…"
            className={`w-full h-[48px] rounded-[14px] pl-[42px] pr-10 text-[14px] border transition-colors outline-none focus:ring-2 focus:ring-[#1CA35A] dark:focus:ring-[#3ECF8E] ${
              isDark
                ? "bg-[#141312] border-[#2C2A27] text-[#F5F2EC] placeholder-[#8B867E]"
                : "bg-[#F8FAF7] border-[#E4EAE2] text-[#15241B] placeholder-[#7D8A80]"
            }`}
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 border-0 bg-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Meal Type Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {filterOptions.map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-medium transition-all whitespace-nowrap border cursor-pointer ${
                activeFilter === filter
                  ? "bg-[#1CA35A] dark:bg-[#3ECF8E] text-white border-[#1CA35A] dark:border-[#3ECF8E] font-semibold"
                  : isDark
                  ? "bg-[#141312] border-[#2C2A27] text-[#8B867E] hover:text-[#F5F2EC]"
                  : "bg-[#F8FAF7] border-[#E4EAE2] text-[#7D8A80] hover:text-[#15241B]"
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto min-h-[160px] max-h-[46vh] divide-y divide-black/5 dark:divide-white/5 pr-1">
          {filteredResults.length === 0 ? (
            <div className="py-10 text-center text-sm opacity-60">
              No matching meals found. Try searching for a different keyword.
            </div>
          ) : (
            filteredResults.map((log) => (
              <div
                key={log.id}
                onClick={() => handleItemClick(log)}
                className="py-3 px-2 flex items-center justify-between gap-3 cursor-pointer rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <h4 className="text-[14px] font-medium capitalize truncate">
                    {log.name}
                  </h4>
                  <div className="text-[12px] opacity-70 flex items-center gap-1.5 mt-0.5">
                    <span>{log.dateStr || log.timestamp || "Logged Meal"}</span>
                    <span>•</span>
                    <span className="text-[#1CA35A] dark:text-[#3ECF8E]">
                      {log.calories} kcal
                    </span>
                    <span>•</span>
                    <span>P: {log.protein}g</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 text-[#1CA35A] dark:text-[#3ECF8E]">
                  <span className="text-[11px] font-semibold">View</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </div>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}
