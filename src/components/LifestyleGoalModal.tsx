import React, { useState } from "react";
import { Target, Check, Sparkles } from "lucide-react";
import { LifestyleGoal, LIFESTYLE_GOAL_CONFIG, normalizeGoal } from "../lib/scoring";

interface LifestyleGoalModalProps {
  isOpen: boolean;
  currentGoal: LifestyleGoal;
  onSelectGoal: (goal: LifestyleGoal) => void;
  onClose: () => void;
  isDark: boolean;
}

export default function LifestyleGoalModal({
  isOpen,
  currentGoal,
  onSelectGoal,
  onClose,
  isDark,
}: LifestyleGoalModalProps) {
  const [selectedGoal, setSelectedGoal] = useState<LifestyleGoal>(normalizeGoal(currentGoal) || "balanced");

  if (!isOpen) return null;

  const goals: LifestyleGoal[] = ["balanced", "strength", "fat_loss", "endurance"];

  const handleConfirm = () => {
    onSelectGoal(selectedGoal);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lifestyle-goal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[3px] animate-in fade-in duration-200"
    >
      <div
        className={`w-full max-w-md max-h-[90vh] overflow-y-auto rounded-[22px] border p-5 shadow-2xl transition-all animate-in zoom-in-95 duration-200 text-left ${
          isDark
            ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]"
            : "bg-white border-[#E4EAE2] text-[#15241B]"
        }`}
      >
        {/* Header with Icon */}
        <div className="flex items-center gap-2.5 mb-1.5">
          <div className="w-9 h-9 rounded-full bg-[#1CA35A]/15 text-[#1CA35A] dark:text-[#3ECF8E] flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <h2 id="lifestyle-goal-modal-title" className="text-[17px] font-bold tracking-tight leading-tight">
              Select your lifestyle goal for Balavie
            </h2>
          </div>
        </div>

        {/* Short explanation */}
        <p className="text-[12px] leading-[17px] opacity-75 mb-4">
          Sets how your daily Balavie Score is weighted to match your needs.
        </p>

        {/* Options List */}
        <div className="space-y-2 mb-5">
          {goals.map((g) => {
            const config = LIFESTYLE_GOAL_CONFIG[g];
            const isSelected = selectedGoal === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGoal(g)}
                className={`w-full text-left p-3 rounded-[13px] border transition-all cursor-pointer flex flex-col gap-1 ${
                  isSelected
                    ? isDark
                      ? "bg-[#141312] border-[#1CA35A] ring-1 ring-[#1CA35A]"
                      : "bg-[#F8FAF7] border-[#1CA35A] ring-1 ring-[#1CA35A]"
                    : isDark
                    ? "bg-[#141312]/60 border-[#2C2A27] hover:border-[#7A766E]"
                    : "bg-white border-[#E4EAE2] hover:border-[#8B978D]"
                }`}
              >
                {/* Title & Radio check */}
                <div className="flex items-center justify-between">
                  <span className={`text-[13.5px] font-bold ${isSelected ? "text-[#1CA35A] dark:text-[#3ECF8E]" : ""}`}>
                    {config.label}
                  </span>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                      isSelected
                        ? "bg-[#1CA35A] border-[#1CA35A] text-white"
                        : isDark
                        ? "border-[#4A4740] bg-transparent"
                        : "border-[#C5CEB8] bg-transparent"
                    }`}
                  >
                    {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </div>
                </div>

                {/* Dynamic Layman Subtext */}
                <p className="text-[11.5px] leading-[16px] opacity-75">
                  {config.subtext}
                </p>

                {/* Macro Weights Preview */}
                <div className="mt-0.5 pt-1 border-t border-black/5 dark:border-white/5 flex items-center gap-1 text-[10px] font-semibold text-[#1CA35A] dark:text-[#3ECF8E]">
                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                  <span>{config.weightsDisplay}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={handleConfirm}
          className="w-full h-[44px] rounded-[12px] bg-[#1CA35A] hover:bg-[#15803D] text-white font-semibold text-[13.5px] flex items-center justify-center transition-colors cursor-pointer border-0 shadow-sm"
        >
          Confirm Lifestyle Goal
        </button>
      </div>
    </div>
  );
}
