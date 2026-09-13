import React from "react";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react";

interface HistoryDateNavigatorProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  isDark: boolean;
}

export default function HistoryDateNavigator({
  selectedDate,
  onSelectDate,
  isDark,
}: HistoryDateNavigatorProps) {
  const dateInputRef = React.useRef<HTMLInputElement>(null);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const normalizedSelected = new Date(selectedDate);
  normalizedSelected.setHours(0, 0, 0, 0);

  const isToday = normalizedSelected.getTime() === today.getTime();
  const isFuture = normalizedSelected.getTime() > today.getTime();

  const handlePrevDay = () => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() - 1);
    onSelectDate(next);
  };

  const handleNextDay = () => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + 1);
    onSelectDate(next);
  };

  const handleTodayClick = () => {
    onSelectDate(new Date());
  };

  const handleNativeDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.value) return;
    const [year, month, day] = e.target.value.split("-").map(Number);
    const chosen = new Date(year, month - 1, day);
    onSelectDate(chosen);
  };

  const openDatePicker = () => {
    if (dateInputRef.current) {
      if (typeof (dateInputRef.current as any).showPicker === "function") {
        try {
          (dateInputRef.current as any).showPicker();
          return;
        } catch (_) {}
      }
      dateInputRef.current.focus();
      dateInputRef.current.click();
    }
  };

  // Date string format: "Wed, 20 Aug" or "Wed, 20 Aug 2026"
  const formattedDate = selectedDate.toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  // Native input value formatted as YYYY-MM-DD
  const yyyy = selectedDate.getFullYear();
  const mm = String(selectedDate.getMonth() + 1).padStart(2, "0");
  const dd = String(selectedDate.getDate()).padStart(2, "0");
  const inputValue = `${yyyy}-${mm}-${dd}`;

  return (
    <div className="w-full h-[44px] flex items-center gap-2">
      {/* Main Date Controller */}
      <div
        className={`flex-1 h-[44px] rounded-[12px] border px-0.5 flex items-center justify-between transition-colors duration-300 min-w-0 ${
          isDark
            ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]"
            : "bg-white border-[#E4EAE2] text-[#15241B]"
        }`}
      >
        {/* Previous Day Arrow */}
        <button
          type="button"
          onClick={handlePrevDay}
          title="Previous day"
          aria-label="Previous day"
          className="w-[40px] h-[40px] flex items-center justify-center rounded-[10px] text-[#1CA35A] dark:text-[#3ECF8E] hover:bg-[#1CA35A]/10 active:scale-95 transition-all border-0 bg-transparent cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Centred Date with Calendar Icon (triggers Date Picker) */}
        <div
          onClick={openDatePicker}
          className="relative flex-1 flex items-center justify-center gap-1.5 cursor-pointer py-1 px-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors select-none min-w-0"
        >
          <CalendarIcon className="w-3.5 h-3.5 text-[#1CA35A] dark:text-[#3ECF8E] shrink-0" />
          <span className="text-[12px] font-semibold whitespace-nowrap truncate">
            {formattedDate}
          </span>

          {/* Hidden native input picker */}
          <input
            ref={dateInputRef}
            type="date"
            value={inputValue}
            onChange={handleNativeDateChange}
            className="absolute inset-0 opacity-0 pointer-events-none w-full h-full"
            aria-label="Select date"
          />
        </div>

        {/* Next Day Arrow */}
        <button
          type="button"
          onClick={handleNextDay}
          disabled={isToday || isFuture}
          title={isToday ? "Cannot navigate into future dates" : "Next day"}
          aria-label="Next day"
          className={`w-[40px] h-[40px] flex items-center justify-center rounded-[10px] border-0 bg-transparent transition-all shrink-0 ${
            isToday || isFuture
              ? "text-gray-300 dark:text-gray-700 cursor-not-allowed opacity-30"
              : "text-[#1CA35A] dark:text-[#3ECF8E] hover:bg-[#1CA35A]/10 active:scale-95 cursor-pointer"
          }`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Today Button */}
      <button
        type="button"
        onClick={handleTodayClick}
        disabled={isToday}
        title="Go to Today"
        className={`w-[64px] h-[44px] px-2 rounded-[12px] border font-sans text-[12px] font-semibold transition-all flex items-center justify-center whitespace-nowrap shrink-0 ${
          isToday
            ? isDark
              ? "bg-[#1E1C1A]/50 border-[#2C2A27]/50 text-[#8B867E] cursor-default opacity-50"
              : "bg-white/50 border-[#E4EAE2]/50 text-[#7D8A80] cursor-default opacity-50"
            : isDark
            ? "bg-[#1E1C1A] border-[#2C2A27] text-[#3ECF8E] hover:border-[#3ECF8E]/40 active:scale-95 cursor-pointer shadow-sm"
            : "bg-white border-[#E4EAE2] text-[#1CA35A] hover:border-[#1CA35A]/40 active:scale-95 cursor-pointer shadow-sm"
        }`}
      >
        Today
      </button>
    </div>
  );
}
