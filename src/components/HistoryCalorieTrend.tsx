import React from "react";
import { MealLog } from "../types";

interface HistoryCalorieTrendProps {
  pastLogs: MealLog[];
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  targetCalories: number;
  isDark: boolean;
}

export default function HistoryCalorieTrend({
  pastLogs,
  selectedDate,
  onSelectDate,
  targetCalories,
  isDark,
}: HistoryCalorieTrendProps) {
  // Generate the 7 days ending with today (or ending on selected date if viewing earlier)
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // We show 7 days: 6 days before today through today
  const sevenDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (6 - i));
    return d;
  });

  const selectedMidnight = new Date(selectedDate);
  selectedMidnight.setHours(0, 0, 0, 0);

  // Calculate calories for each of the 7 days
  const daysData = sevenDays.map((date) => {
    const dateMidnight = new Date(date);
    dateMidnight.setHours(0, 0, 0, 0);
    const dateStr = date.toDateString();

    const logsForDay = pastLogs.filter((log) => {
      if (log.dateStr) {
        return log.dateStr === dateStr;
      }
      if (log.epochTime) {
        return new Date(log.epochTime).toDateString() === dateStr;
      }
      if (log.timestamp) {
        try {
          const parsed = new Date(log.timestamp);
          if (!isNaN(parsed.getTime())) {
            return parsed.toDateString() === dateStr;
          }
        } catch (_) {}
        const formatted = date.toLocaleString("en-US", {
          month: "short",
          day: "numeric",
        });
        return log.timestamp.includes(formatted);
      }
      return false;
    });

    const caloriesSum = logsForDay.reduce(
      (sum, item) => sum + (item.calories || 0),
      0
    );
    const isSelected = dateMidnight.getTime() === selectedMidnight.getTime();

    return {
      date,
      calories: caloriesSum,
      isSelected,
      weekday: date.toLocaleDateString("en-US", { weekday: "short" }),
      dayMonth: date.toLocaleDateString("en-US", {
        day: "numeric",
        month: "short",
      }),
    };
  });

  // Calculate 7-day average from all 7 days in the window
  const totalCaloriesSum = daysData.reduce((acc, d) => acc + d.calories, 0);
  const averageCalories = Math.round(totalCaloriesSum / 7);

  // Maximum value for the chart scale (minimum is 1.15 * targetCalories to allow room for target line)
  const maxCaloriesRecorded = Math.max(...daysData.map((d) => d.calories), targetCalories);
  const chartMax = Math.ceil((maxCaloriesRecorded * 1.15) / 200) * 200;

  // Calculate target line Y position (0% at bottom, 100% at top)
  const targetPercent = Math.min(95, Math.max(10, Math.round((targetCalories / chartMax) * 100)));

  return (
    <div
      className={`w-full max-h-[235px] rounded-[18px] border p-3 shadow-sm flex flex-col justify-between box-border overflow-hidden transition-colors duration-300 ${
        isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
      }`}
    >
      {/* Chart Header */}
      <div className="flex items-center justify-between">
        <span
          className={`text-[14px] font-semibold ${
            isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
          }`}
        >
          Calories over last 7 days
        </span>
        <span
          className={`text-[11px] font-medium opacity-60 ${
            isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
          }`}
        >
          kcal
        </span>
      </div>

      {/* Chart Plotting Area: Height 105px */}
      <div className="relative h-[105px] mt-2 w-full flex items-end justify-between px-0.5 box-border">
        {/* Horizontal Dashed Target Line */}
        <div
          style={{ bottom: `${targetPercent}%` }}
          className="absolute left-0 right-0 border-b border-dashed border-[#FF7A1A]/40 dark:border-[#FF9440]/40 pointer-events-none flex items-center justify-end z-0"
        >
          <span className="text-[9px] font-mono font-medium text-[#FF7A1A] dark:text-[#FF9440] bg-[#1E1C1A] dark:bg-[#1E1C1A] px-1 rounded -translate-y-1/2">
            {targetCalories.toLocaleString()}
          </span>
        </div>

        {/* 7 Bars */}
        {daysData.map((item, idx) => {
          const heightPercent =
            item.calories > 0
              ? Math.min(100, Math.max(6, Math.round((item.calories / chartMax) * 100)))
              : 3;

          return (
            <div
              key={idx}
              onClick={() => onSelectDate(item.date)}
              className="flex-1 flex flex-col items-center justify-end h-full cursor-pointer group z-10 select-none px-0.5 min-w-0"
            >
              {/* Tooltip on hover */}
              <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-4 z-20">
                <span className="bg-black/90 text-white text-[9px] font-mono rounded px-1 py-0.5 whitespace-nowrap shadow-md">
                  {item.calories} kcal
                </span>
              </div>

              {/* Bar */}
              <div
                style={{ height: `${heightPercent}%` }}
                className={`w-full max-w-[24px] max-[360px]:max-w-[18px] rounded-t-[3px] transition-all duration-300 ${
                  item.isSelected
                    ? "bg-[#1CA35A] dark:bg-[#3ECF8E] ring-2 ring-[#1CA35A]/30 shadow-sm"
                    : isDark
                    ? "bg-[#3ECF8E]/30 hover:bg-[#3ECF8E]/50"
                    : "bg-[#1CA35A]/35 hover:bg-[#1CA35A]/55"
                }`}
              />
            </div>
          );
        })}
      </div>

      {/* Date Labels below each bar (2 lines, font 10px) */}
      <div className="flex justify-between items-start pt-1.5 px-0.5 text-center min-w-0">
        {daysData.map((item, idx) => (
          <div
            key={idx}
            onClick={() => onSelectDate(item.date)}
            className="flex-1 flex flex-col items-center cursor-pointer select-none min-w-0"
          >
            <span
              className={`text-[10px] leading-[13px] font-semibold truncate ${
                item.isSelected
                  ? "text-[#1CA35A] dark:text-[#3ECF8E]"
                  : isDark
                  ? "text-[#8B867E]"
                  : "text-[#7D8A80]"
              }`}
            >
              {item.weekday}
            </span>
            <span
              className={`text-[9px] leading-[12px] truncate ${
                item.isSelected
                  ? "text-[#1CA35A] dark:text-[#3ECF8E] font-medium"
                  : isDark
                  ? "text-[#8B867E]/70"
                  : "text-[#7D8A80]/70"
              }`}
            >
              {item.dayMonth}
            </span>
          </div>
        ))}
      </div>

      {/* 7-day average footer */}
      <div className="mt-2 pt-1.5 border-t border-black/5 dark:border-white/5 text-center">
        <span
          className={`text-[12px] ${
            isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
          }`}
        >
          7-day average:{" "}
        </span>
        <span className="text-[12px] font-bold text-[#1CA35A] dark:text-[#3ECF8E]">
          {averageCalories.toLocaleString()} kcal
        </span>
      </div>
    </div>
  );
}
