import React from "react";
import { X, Trash2, Edit, Share2, Sparkles, MessageSquare, Flame, Dumbbell, Wheat, Droplet } from "lucide-react";
import { motion } from "motion/react";
import { MealLog } from "../types";
import { isLegacyTriviaNote, generateCoachNote } from "../lib/scoring";

interface MealDetailModalProps {
  meal: MealLog | null;
  onClose: () => void;
  onEdit: (meal: MealLog) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
  onShare?: (meal: MealLog) => void;
  isDark: boolean;
}

export default function MealDetailModal({
  meal,
  onClose,
  onEdit,
  onDelete,
  onShare,
  isDark,
}: MealDetailModalProps) {
  if (!meal) return null;

  const handleDelete = (e: React.MouseEvent) => {
    onDelete(meal.id, e);
    onClose();
  };

  const handleEdit = () => {
    onEdit(meal);
    onClose();
  };

  const handleShare = () => {
    if (onShare) {
      onShare(meal);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className={`w-full max-w-md max-h-[90vh] overflow-y-auto rounded-[24px] border p-5 shadow-2xl space-y-4 text-left ${
          isDark
            ? "bg-[#1E1C1A] border-[#2C2A27] text-[#F5F2EC]"
            : "bg-white border-[#E4EAE2] text-[#15241B]"
        }`}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b pb-3 border-black/5 dark:border-white/5">
          <div className="min-w-0 flex-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#1CA35A] dark:text-[#3ECF8E] font-semibold block mb-0.5">
              {meal.mealPeriod || "Logged Meal"} • {meal.dateStr || meal.timestamp}
            </span>
            <h3 className="text-lg font-bold capitalize leading-tight">
              {meal.name}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl border-0 bg-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Meal Photo if available */}
        {(meal.image || meal.photoUrl) && (
          <div className="w-full h-44 rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 relative bg-black/10">
            <img
              src={meal.image || meal.photoUrl}
              alt={meal.name}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Nutrition 4-Stat Strip */}
        <div
          className={`grid grid-cols-4 gap-2 text-center p-3 rounded-2xl border ${
            isDark
              ? "bg-[#141312] border-[#2C2A27]"
              : "bg-[#F8FAF7] border-[#E4EAE2]"
          }`}
        >
          <div>
            <div className="flex items-center justify-center gap-1 text-[#FF7A1A] dark:text-[#FF9440] text-[10px] font-semibold">
              <Flame className="w-3.5 h-3.5" />
              <span>CALS</span>
            </div>
            <span className="text-sm font-bold block mt-0.5">{meal.calories} kcal</span>
          </div>

          <div className="border-l border-black/5 dark:border-white/5">
            <div className="flex items-center justify-center gap-1 text-[#1CA35A] dark:text-[#3ECF8E] text-[10px] font-semibold">
              <Dumbbell className="w-3.5 h-3.5" />
              <span>PROTEIN</span>
            </div>
            <span className="text-sm font-bold block mt-0.5">{meal.protein}g</span>
          </div>

          <div className="border-l border-black/5 dark:border-white/5">
            <div className="flex items-center justify-center gap-1 text-[#EAB308] dark:text-[#FACC15] text-[10px] font-semibold">
              <Wheat className="w-3.5 h-3.5" />
              <span>CARBS</span>
            </div>
            <span className="text-sm font-bold block mt-0.5">{meal.carbs}g</span>
          </div>

          <div className="border-l border-black/5 dark:border-white/5">
            <div className="flex items-center justify-center gap-1 text-[#0EA5E9] dark:text-[#38BDF8] text-[10px] font-semibold">
              <Droplet className="w-3.5 h-3.5" />
              <span>FAT</span>
            </div>
            <span className="text-sm font-bold block mt-0.5">{meal.fat}g</span>
          </div>
        </div>

        {/* Portion and Ingredients */}
        {(meal.portionDetected || (meal.ingredients && meal.ingredients.length > 0)) && (
          <div
            className={`p-3.5 rounded-2xl border space-y-2 text-xs ${
              isDark
                ? "bg-[#141312] border-[#2C2A27]"
                : "bg-[#F8FAF7] border-[#E4EAE2]"
            }`}
          >
            {meal.portionDetected && (
              <p>
                <span className="font-semibold opacity-70">Portion size: </span>
                <span>{meal.portionDetected}</span>
              </p>
            )}

            {meal.ingredients && meal.ingredients.length > 0 && (
              <div>
                <span className="font-semibold opacity-70 block mb-1">Ingredients:</span>
                <div className="flex flex-wrap gap-1.5">
                  {meal.ingredients.map((ing, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md text-[11px] bg-black/5 dark:bg-white/10"
                    >
                      {ing.name}{ing.amount ? ` (${ing.amount})` : ""}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Coach's note */}
        {(() => {
          const coachNoteText = (meal.digestBetter && !isLegacyTriviaNote(meal.digestBetter))
            ? meal.digestBetter
            : generateCoachNote(meal);
          return (
            <div
              className={`p-3.5 rounded-2xl border space-y-1.5 text-xs ${
                isDark
                  ? "bg-[#141312] border-[#2C2A27]"
                  : "bg-[#F8FAF7] border-[#E4EAE2]"
              }`}
            >
              <div className="flex items-center gap-1.5 text-[#1CA35A] dark:text-[#3ECF8E] font-semibold">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Coach&apos;s note</span>
              </div>
              <p className="opacity-80 leading-relaxed">{coachNoteText}</p>
            </div>
          );
        })()}

        {/* Actions Bar */}
        <div className="pt-2 flex items-center gap-2">
          {onShare && (
            <button
              onClick={handleShare}
              className="flex-1 py-2.5 rounded-xl text-xs font-semibold border border-[#1CA35A]/30 text-[#1CA35A] dark:text-[#3ECF8E] bg-transparent hover:bg-[#1CA35A]/5 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </button>
          )}

          <button
            onClick={handleEdit}
            className="flex-1 py-2.5 rounded-xl text-xs font-semibold border border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Edit className="w-4 h-4" />
            <span>Edit</span>
          </button>

          <button
            onClick={handleDelete}
            className="py-2.5 px-3.5 rounded-xl text-xs font-semibold border border-red-500/20 text-red-500 hover:bg-red-500/10 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
