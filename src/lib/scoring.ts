export type LifestyleGoal = 'balanced' | 'strength' | 'fat_loss' | 'endurance' | 'muscle_strength';

export interface MacroWeights {
  protein: number;
  fiber: number;
  carbs: number;
  fat: number;
}

export const GOAL_MACRO_WEIGHTS: Record<LifestyleGoal, MacroWeights> = {
  balanced: { protein: 0.25, fiber: 0.25, carbs: 0.25, fat: 0.25 },
  strength: { protein: 0.40, fiber: 0.20, carbs: 0.25, fat: 0.15 },
  muscle_strength: { protein: 0.40, fiber: 0.20, carbs: 0.25, fat: 0.15 },
  fat_loss: { protein: 0.35, fiber: 0.30, carbs: 0.15, fat: 0.20 },
  endurance: { protein: 0.20, fiber: 0.15, carbs: 0.45, fat: 0.20 },
};

export const LIFESTYLE_GOAL_CONFIG: Record<
  LifestyleGoal,
  {
    name: string;
    label: string;
    subtext: string;
    weightsDisplay: string;
  }
> = {
  balanced: {
    name: "Balanced",
    label: "Balanced",
    subtext: "Eat well, feel energized, support gut health, and maintain weight easily.",
    weightsDisplay: "Protein 25% • Fiber 25% • Carbs 25% • Fat 25%",
  },
  strength: {
    name: "Strength",
    label: "Strength",
    subtext: "Build lean muscle, speed up recovery, and maximize strength gains.",
    weightsDisplay: "Protein 40% • Fiber 20% • Carbs 25% • Fat 15%",
  },
  muscle_strength: {
    name: "Strength",
    label: "Strength",
    subtext: "Build lean muscle, speed up recovery, and maximize strength gains.",
    weightsDisplay: "Protein 40% • Fiber 20% • Carbs 25% • Fat 15%",
  },
  fat_loss: {
    name: "Fat Loss",
    label: "Fat Loss",
    subtext: "Trim body fat while staying full and satisfied without feeling starved.",
    weightsDisplay: "Protein 35% • Fiber 30% • Carbs 15% • Fat 20%",
  },
  endurance: {
    name: "Endurance",
    label: "Endurance",
    subtext: "Sustain long-lasting stamina for running, sports, and cardio sessions.",
    weightsDisplay: "Protein 20% • Fiber 15% • Carbs 45% • Fat 20%",
  },
};

/**
 * Normalizes any legacy goal key to the current 4 canonical goals
 */
export function normalizeGoal(goal?: string): 'balanced' | 'strength' | 'fat_loss' | 'endurance' {
  if (goal === 'strength' || goal === 'muscle_strength') return 'strength';
  if (goal === 'fat_loss') return 'fat_loss';
  if (goal === 'endurance') return 'endurance';
  return 'balanced';
}

/**
 * Calculates a single macro sub-score:
 * - Target Corridor (+/- 10%): if actual is within [0.9*T, 1.1*T], sub-score = 100.
 * - Fiber Asymmetric Rule: Overshooting fiber goal carries NO penalty (sub-score stays 100).
 * - Outside corridor: Smooth Gaussian decay with soft floor 25.0 (No Zero Score rule).
 */
export function calculateMacroSubScore(
  actual: number,
  target: number,
  isFiber: boolean = false
): number {
  const t = Math.max(1, target);
  const lowerBound = 0.9 * t;
  const upperBound = 1.1 * t;

  // Fiber Asymmetric Rule: Overshooting Fiber goal carries NO penalty
  if (isFiber && actual >= lowerBound) {
    return 100;
  }

  // Inside +/- 10% corridor
  if (actual >= lowerBound && actual <= upperBound) {
    return 100;
  }

  // Distance from target corridor boundary
  let distance = 0;
  if (actual < lowerBound) {
    distance = lowerBound - actual;
  } else {
    distance = actual - upperBound;
  }

  // Gaussian Decay & Soft Floor (25.0)
  const softFloor = 25.0;
  const sigma = 0.40 * t;
  const gaussianDecay = Math.exp(-(distance * distance) / (2 * sigma * sigma));

  const subScore = softFloor + (100.0 - softFloor) * gaussianDecay;
  return Math.min(100, Math.max(softFloor, subScore));
}

/**
 * Caloric Multiplier Governor (M_cal):
 * - Within +/- 10% of calorie budget -> Multiplier = 1.0 (No penalty).
 * - Overshooting/undershooting applies a gentle Gaussian dampener, capped at a minimum floor of 0.60.
 */
export function calculateCaloricMultiplier(
  actualCalories: number,
  targetCalories: number
): number {
  const t = Math.max(500, targetCalories);
  const lowerBound = 0.9 * t;
  const upperBound = 1.1 * t;

  if (actualCalories >= lowerBound && actualCalories <= upperBound) {
    return 1.0;
  }

  let distance = 0;
  if (actualCalories < lowerBound) {
    distance = lowerBound - actualCalories;
  } else {
    distance = actualCalories - upperBound;
  }

  const minFloor = 0.60;
  const sigmaCal = 0.50 * t;
  const dampener = Math.exp(-(distance * distance) / (2 * sigmaCal * sigmaCal));

  const multiplier = minFloor + (1.0 - minFloor) * dampener;
  return Math.min(1.0, Math.max(minFloor, multiplier));
}

export interface BalaviScoreDetails {
  finalScore: number;
  weightedScore: number;
  caloricMultiplier: number;
  proteinScore: number;
  fiberScore: number;
  carbsScore: number;
  fatScore: number;
  weights: MacroWeights;
  qualitativeStatus: string;
  hasLogged: boolean;
}

/**
 * Full Balavie Balance Score calculation combining goal-based weighted sub-scores
 * and the caloric multiplier governor.
 */
export function calculateBalaviScore(
  todayCalories: number,
  todayProtein: number,
  todayCarbs: number,
  todayFat: number,
  todayFiber: number,
  targets: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  },
  lifestyleGoal: LifestyleGoal = 'balanced'
): BalaviScoreDetails {
  const hasLogged =
    todayCalories > 0 || todayProtein > 0 || todayCarbs > 0 || todayFat > 0 || todayFiber > 0;

  const canonicalGoal = normalizeGoal(lifestyleGoal);
  const weights = GOAL_MACRO_WEIGHTS[canonicalGoal] || GOAL_MACRO_WEIGHTS.balanced;

  const proteinScore = calculateMacroSubScore(todayProtein, targets.protein, false);
  const fiberScore = calculateMacroSubScore(todayFiber, targets.fiber || 28, true);
  const carbsScore = calculateMacroSubScore(todayCarbs, targets.carbs, false);
  const fatScore = calculateMacroSubScore(todayFat, targets.fat, false);

  const weightedScore =
    proteinScore * weights.protein +
    fiberScore * weights.fiber +
    carbsScore * weights.carbs +
    fatScore * weights.fat;

  const caloricMultiplier = calculateCaloricMultiplier(todayCalories, targets.calories);

  const finalScore = hasLogged
    ? Math.min(100, Math.max(0, Math.round(weightedScore * caloricMultiplier)))
    : 0;

  let qualitativeStatus = "Ready to Fuel";
  if (!hasLogged) {
    qualitativeStatus = "Ready to Fuel";
  } else if (finalScore >= 90) {
    qualitativeStatus = `${finalScore} / 100 — Optimal Balance`;
  } else if (finalScore >= 75) {
    qualitativeStatus = `${finalScore} / 100 — Great Progress`;
  } else if (finalScore >= 50) {
    qualitativeStatus = `${finalScore} / 100 — On the Right Track`;
  } else {
    qualitativeStatus = `${finalScore} / 100 — Building Momentum`;
  }

  return {
    finalScore,
    weightedScore: Math.round(weightedScore * 10) / 10,
    caloricMultiplier: Math.round(caloricMultiplier * 100) / 100,
    proteinScore: Math.round(proteinScore * 10) / 10,
    fiberScore: Math.round(fiberScore * 10) / 10,
    carbsScore: Math.round(carbsScore * 10) / 10,
    fatScore: Math.round(fatScore * 10) / 10,
    weights,
    qualitativeStatus,
    hasLogged,
  };
}

export type MacroKey = 'protein' | 'fiber' | 'carbs' | 'fat';

export interface ShortfallResult {
  hasShortfall: boolean;
  macroKey: MacroKey | null;
  macroLabel: string;
  deficitGrams: number;
  highlightSentence: string;
  recommendedFoods: string[];
}

/**
 * Identifies the single macro with the largest gram deficit below its target corridor (+/- 10%)
 * and generates exactly 3 high-density food recommendations.
 * 
 * CRITICAL RULE: NEVER output food suggestions when total logged intake is 0 kcal
 * or when no food has been logged yet for the day.
 */
export function identifyShortfallAndRecommendations(
  todayProtein: number,
  todayCarbs: number,
  todayFat: number,
  todayFiber: number,
  targets: {
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  },
  hasLogged: boolean,
  todayCalories: number = 0
): ShortfallResult {
  // Unlogged / Zero Intake State: Display ONLY prompt message, NO food cards.
  if (!hasLogged || todayCalories <= 0) {
    return {
      hasShortfall: false,
      macroKey: null,
      macroLabel: "",
      deficitGrams: 0,
      highlightSentence: "Log your first meal to track your balance score and identify macro shortfalls.",
      recommendedFoods: [],
    };
  }

  const pMin = 0.9 * Math.max(1, targets.protein);
  const fibMin = 0.9 * Math.max(1, targets.fiber || 28);
  const cMin = 0.9 * Math.max(1, targets.carbs);
  const fMin = 0.9 * Math.max(1, targets.fat);

  const deficitP = Math.max(0, pMin - todayProtein);
  const deficitFib = Math.max(0, fibMin - todayFiber);
  const deficitC = Math.max(0, cMin - todayCarbs);
  const deficitF = Math.max(0, fMin - todayFat);

  const maxDeficit = Math.max(deficitP, deficitFib, deficitC, deficitF);

  // If all macros within corridor, no food cards needed
  if (maxDeficit <= 0) {
    return {
      hasShortfall: false,
      macroKey: null,
      macroLabel: "All on track",
      deficitGrams: 0,
      highlightSentence: "All macros are currently within or above your ideal range.",
      recommendedFoods: [],
    };
  }

  if (maxDeficit === deficitP) {
    const g = Math.round(deficitP);
    return {
      hasShortfall: true,
      macroKey: "protein",
      macroLabel: "Protein",
      deficitGrams: g,
      highlightSentence: `Protein has the largest shortfall today (${g}g below ideal range).`,
      recommendedFoods: [
        "Eggs or egg whites",
        "Greek yogurt",
        "Tofu or cottage cheese",
      ],
    };
  }

  if (maxDeficit === deficitFib) {
    const g = Math.round(deficitFib);
    return {
      hasShortfall: true,
      macroKey: "fiber",
      macroLabel: "Fiber",
      deficitGrams: g,
      highlightSentence: `Fiber has the largest shortfall today (${g}g below ideal range).`,
      recommendedFoods: [
        "Chia seeds or flaxseed",
        "Raspberries",
        "Lentils or black beans",
      ],
    };
  }

  if (maxDeficit === deficitC) {
    const g = Math.round(deficitC);
    return {
      hasShortfall: true,
      macroKey: "carbs",
      macroLabel: "Carbohydrates",
      deficitGrams: g,
      highlightSentence: `Carbohydrates have the largest shortfall today (${g}g below ideal range).`,
      recommendedFoods: [
        "Rolled oats",
        "Bananas or berries",
        "Sweet potatoes or quinoa",
      ],
    };
  }

  const g = Math.round(deficitF);
  return {
    hasShortfall: true,
    macroKey: "fat",
    macroLabel: "Healthy Fats",
    deficitGrams: g,
    highlightSentence: `Healthy fats have the largest shortfall today (${g}g below ideal range).`,
    recommendedFoods: [
      "Almonds or walnuts",
      "Fresh avocado",
      "Olive oil drizzle or peanut butter",
    ],
  };
}

export const MACRO_THEME = {
  protein: {
    key: "protein" as const,
    name: "Protein",
    color: "#10B981", // teal-green
    lightColor: "#059669",
    darkColor: "#34D399",
    dotClass: "bg-[#10B981] dark:bg-[#34D399]",
  },
  fiber: {
    key: "fiber" as const,
    name: "Fibre",
    color: "#14B8A6", // teal
    lightColor: "#0D9488",
    darkColor: "#2DD4BF",
    dotClass: "bg-[#14B8A6] dark:bg-[#2DD4BF]",
  },
  carbs: {
    key: "carbs" as const,
    name: "Carbs",
    color: "#F59E0B", // amber
    lightColor: "#D97706",
    darkColor: "#FBBF24",
    dotClass: "bg-[#F59E0B] dark:bg-[#FBBF24]",
  },
  fat: {
    key: "fat" as const,
    name: "Fat",
    color: "#0EA5E9", // blue
    lightColor: "#0284C7",
    darkColor: "#38BDF8",
    dotClass: "bg-[#0EA5E9] dark:bg-[#38BDF8]",
  },
  calories: {
    key: "calories" as const,
    name: "Calories",
    color: "#FF7A1A",
    lightColor: "#EA580C",
    darkColor: "#FF9440",
    dotClass: "bg-[#FF7A1A] dark:bg-[#FF9440]",
  },
};

export const TAGGED_FOODS: Record<'protein' | 'fiber', string[]> = {
  protein: [
    "Eggs or egg whites",
    "Greek yogurt",
    "Tofu or cottage cheese",
    "Grilled chicken breast",
    "Lentils or edamame",
    "Canned tuna or salmon",
    "Tempeh or seitan",
  ],
  fiber: [
    "Chia seeds or flaxseed",
    "Fresh raspberries or berries",
    "Black beans or lentils",
    "Rolled oats",
    "Steamed broccoli or greens",
    "Fresh avocado",
    "Artichoke hearts",
  ],
};

export const CEILING_MODERATION_GUIDES: Record<'carbs' | 'fat' | 'calories', string> = {
  carbs: "Go light on starches for your next meal — focus on crisp greens and clean protein.",
  fat: "Dial back cooking oils and rich dressings tonight — choose steamed, grilled, or roasted options.",
  calories: "You're over your calorie range today — keep the rest of today lighter.",
};

export interface NutrientFlag {
  id: string;
  type: 'floor' | 'ceiling';
  nutrientKey: 'protein' | 'fiber' | 'carbs' | 'fat' | 'calories';
  label: string;
  detail: string;
  eaten: number;
  target: number;
  unit: string;
  isProjected: boolean;
  projectedTotal?: number;
  priorityScore: number;
  color: string;
  recommendation: {
    type: 'foods' | 'moderation';
    headline: string;
    foods?: string[];
    moderationText?: string;
  };
}

/**
 * Calculates current eating window elapsed fraction (0 to 1).
 * Default eating window: 07:00 to 22:00 (15 hours).
 */
export function getEatingWindowElapsedFraction(
  windowStartHour: number = 7,
  windowEndHour: number = 22,
  overrideDate?: Date
): number {
  const now = overrideDate || new Date();
  const currentHourFraction = now.getHours() + now.getMinutes() / 60;
  if (currentHourFraction <= windowStartHour) return 0;
  if (currentHourFraction >= windowEndHour) return 1;
  const elapsed = (currentHourFraction - windowStartHour) / (windowEndHour - windowStartHour);
  return Math.min(1, Math.max(0, elapsed));
}

/**
 * Pulls 3 rotated food items from reference table
 */
export function getRotatedFoodSuggestions(
  nutrient: 'protein' | 'fiber',
  rotationSeed: number = 0
): string[] {
  const pool = TAGGED_FOODS[nutrient];
  if (!pool || pool.length <= 3) return pool;
  const startIdx = Math.abs(rotationSeed) % pool.length;
  const selected: string[] = [];
  for (let i = 0; i < 3; i++) {
    selected.push(pool[(startIdx + i) % pool.length]);
  }
  return selected;
}

/**
 * Flagging thresholds and recommendation engine ("Worth a look" section):
 * - Floor nutrients (protein, fibre): Pace projected end-of-day < 65% when elapsed >= 0.5.
 * - Ceiling nutrients (calories, carbs, fat): Immediate >= 100% or projected > 115% when elapsed >= 0.4.
 * - Surfacing rule: At most 1 floor flag and 1 ceiling flag (maximum 2 cards on screen).
 */
export function computeWorthALookFlags(
  todayCalories: number,
  todayProtein: number,
  todayCarbs: number,
  todayFat: number,
  todayFiber: number,
  targets: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  },
  lifestyleGoal: LifestyleGoal = 'balanced',
  windowStartHour: number = 7,
  windowEndHour: number = 22,
  overrideElapsedFraction?: number
): NutrientFlag[] {
  // If user hasn't logged any food today, do not flag false deficits early
  const totalLogged = todayCalories + todayProtein + todayCarbs + todayFat + todayFiber;
  if (totalLogged <= 0) {
    return [];
  }

  const elapsedFraction =
    overrideElapsedFraction !== undefined
      ? overrideElapsedFraction
      : getEatingWindowElapsedFraction(windowStartHour, windowEndHour);

  const canonicalGoal = normalizeGoal(lifestyleGoal);
  const weights = GOAL_MACRO_WEIGHTS[canonicalGoal] || GOAL_MACRO_WEIGHTS.balanced;

  const floorFlags: NutrientFlag[] = [];
  const ceilingFlags: NutrientFlag[] = [];

  // Seed for food rotation (stable per day + logged intake)
  const rotationSeed = new Date().getDate() + Math.round(todayProtein + todayFiber);

  // 1. Check Floor Nutrients: Protein and Fibre
  // Condition: elapsed_fraction >= 0.5 AND projected = eaten / elapsed_fraction < 65% of daily target.
  if (elapsedFraction >= 0.5) {
    // Protein Floor Check
    const pTarget = Math.max(1, targets.protein);
    const pProjected = todayProtein / elapsedFraction;
    if (pProjected < 0.65 * pTarget) {
      const severityGap = Math.max(0, (pTarget - pProjected) / pTarget);
      const priorityScore = (weights.protein || 0.25) * severityGap;
      floorFlags.push({
        id: "flag-protein-floor",
        type: "floor",
        nutrientKey: "protein",
        label: "Protein trailing pace",
        detail: `${Math.round(todayProtein)}g / ${Math.round(pTarget)}g, unlikely to close by tonight`,
        eaten: Math.round(todayProtein),
        target: Math.round(pTarget),
        unit: "g",
        isProjected: true,
        projectedTotal: Math.round(pProjected),
        priorityScore,
        color: MACRO_THEME.protein.color,
        recommendation: {
          type: "foods",
          headline: "Boost protein in the next meal",
          foods: getRotatedFoodSuggestions("protein", rotationSeed),
        },
      });
    }

    // Fibre Floor Check
    const fibTarget = Math.max(1, targets.fiber || 28);
    const fibProjected = todayFiber / elapsedFraction;
    if (fibProjected < 0.65 * fibTarget) {
      const severityGap = Math.max(0, (fibTarget - fibProjected) / fibTarget);
      const priorityScore = (weights.fiber || 0.25) * severityGap;
      floorFlags.push({
        id: "flag-fiber-floor",
        type: "floor",
        nutrientKey: "fiber",
        label: "Fibre trailing pace",
        detail: `${Math.round(todayFiber)}g / ${Math.round(fibTarget)}g, unlikely to close by tonight`,
        eaten: Math.round(todayFiber),
        target: Math.round(fibTarget),
        unit: "g",
        isProjected: true,
        projectedTotal: Math.round(fibProjected),
        priorityScore,
        color: MACRO_THEME.fiber.color,
        recommendation: {
          type: "foods",
          headline: "Boost fibre in the next meal",
          foods: getRotatedFoodSuggestions("fiber", rotationSeed + 3),
        },
      });
    }

    // Calorie Floor Check ("Below range")
    const calTarget = Math.max(500, targets.calories);
    const calProjected = todayCalories / elapsedFraction;
    if (calProjected < 0.65 * calTarget) {
      const severityGap = Math.max(0, (calTarget - calProjected) / calTarget);
      const priorityScore = 0.25 * severityGap;
      floorFlags.push({
        id: "flag-calories-floor",
        type: "floor",
        nutrientKey: "calories",
        label: "Calories below range",
        detail: `${Math.round(todayCalories).toLocaleString()} kcal / ${Math.round(calTarget).toLocaleString()} kcal — pacing below your ideal range.`,
        eaten: Math.round(todayCalories),
        target: Math.round(calTarget),
        unit: " kcal",
        isProjected: true,
        projectedTotal: Math.round(calProjected),
        priorityScore,
        color: "#F59E0B",
        recommendation: {
          type: "moderation",
          headline: "Direction for today",
          moderationText: "You're under your calorie range today — a fuller dinner tonight would help close the gap.",
        },
      });
    }
  }

  // 2. Check Ceiling Nutrients: Carbs, Fat, and Calories
  // Condition A (immediate): eaten >= 100% of target
  // Condition B (projected): elapsedFraction >= 0.4 AND projected > 115% of target
  const checkCeiling = (
    key: 'carbs' | 'fat' | 'calories',
    name: string,
    eaten: number,
    target: number,
    unit: string,
    weight: number,
    color: string,
    moderationText: string
  ) => {
    const t = Math.max(1, target);
    const isImmediateOver = eaten >= t;
    const canProject = elapsedFraction >= 0.4 && elapsedFraction < 1.0;
    const projected = canProject ? eaten / elapsedFraction : eaten;
    const isProjectedOver = canProject && projected > 1.15 * t;

    if (isImmediateOver) {
      const severityGap = Math.max(0.15, (eaten - t) / t);
      const priorityScore = weight * severityGap;
      const isCal = key === "calories";
      ceilingFlags.push({
        id: `flag-${key}-ceiling-immediate`,
        type: "ceiling",
        nutrientKey: key,
        label: isCal ? "Calories above range" : `${name} at daily limit`,
        detail: isCal
          ? `${Math.round(eaten).toLocaleString()} kcal / ${Math.round(t).toLocaleString()} kcal — pacing above your ideal range.`
          : `${Math.round(eaten)}${unit} / ${Math.round(t)}${unit} reached for today`,
        eaten: Math.round(eaten),
        target: Math.round(t),
        unit,
        isProjected: false,
        priorityScore,
        color,
        recommendation: {
          type: "moderation",
          headline: isCal ? "Direction for today" : `Direction for next meal`,
          moderationText,
        },
      });
    } else if (isProjectedOver) {
      const severityGap = Math.max(0.1, (projected - t) / t);
      const priorityScore = weight * severityGap;
      const isCal = key === "calories";
      ceilingFlags.push({
        id: `flag-${key}-ceiling-projected`,
        type: "ceiling",
        nutrientKey: key,
        label: isCal ? "Calories above range" : `${name} running hot`,
        detail: isCal
          ? `Pacing towards ${Math.round(projected)} kcal / ${Math.round(t)} kcal`
          : `Pacing towards ${Math.round(projected)}${unit} / ${Math.round(t)}${unit}`,
        eaten: Math.round(eaten),
        target: Math.round(t),
        unit,
        isProjected: true,
        projectedTotal: Math.round(projected),
        priorityScore,
        color,
        recommendation: {
          type: "moderation",
          headline: isCal ? "Direction for today" : `Direction for next meal`,
          moderationText,
        },
      });
    }
  };

  // Carbs Ceiling
  checkCeiling(
    "carbs",
    "Carbs",
    todayCarbs,
    targets.carbs,
    "g",
    weights.carbs || 0.25,
    MACRO_THEME.carbs.color,
    CEILING_MODERATION_GUIDES.carbs
  );

  // Fat Ceiling
  checkCeiling(
    "fat",
    "Fat",
    todayFat,
    targets.fat,
    "g",
    weights.fat || 0.25,
    MACRO_THEME.fat.color,
    CEILING_MODERATION_GUIDES.fat
  );

  // Calories Ceiling (effective weight 0.25 as overall boundary)
  checkCeiling(
    "calories",
    "Calories",
    todayCalories,
    targets.calories,
    " kcal",
    0.25,
    "#F59E0B",
    CEILING_MODERATION_GUIDES.calories
  );

  // 3. Surfacing rule: At most 1 floor flag and 1 ceiling flag
  const surfacedFlags: NutrientFlag[] = [];

  if (floorFlags.length > 0) {
    floorFlags.sort((a, b) => b.priorityScore - a.priorityScore);
    surfacedFlags.push(floorFlags[0]);
  }

  if (ceilingFlags.length > 0) {
    ceilingFlags.sort((a, b) => b.priorityScore - a.priorityScore);
    surfacedFlags.push(ceilingFlags[0]);
  }

  return surfacedFlags;
}

/**
 * Checks whether an existing note contains legacy biochemical/micronutrient trivia
 * (e.g. "phosphorus", "cellular ATP", "potassium/manganese", "computational integrity").
 */
export function isLegacyTriviaNote(note?: string): boolean {
  if (!note || !note.trim()) return true;
  const lower = note.toLowerCase();
  return (
    lower.includes("phosphorus") ||
    lower.includes("atp") ||
    lower.includes("cellular") ||
    lower.includes("mitochondria") ||
    lower.includes("computational integrity") ||
    lower.includes("superb micro-nutrient") ||
    lower.includes("mg of") ||
    lower.includes("potassium") ||
    lower.includes("manganese") ||
    lower.includes("phosphate") ||
    lower.includes("tissue synthesis, boosting your systemic metabolic rate")
  );
}

/**
 * Builds an actionable Coach's Note per meal in priority order:
 * 1. Tie the meal to whatever is currently flagged (macro or calorie zone). Only if active flag exists.
 * 2. One forward-looking tip based on this specific meal's own macro composition (always present).
 * 3. Optionally, one brief "why" fact about a nutrient with a real behavioral consequence (used sparingly).
 * 
 * Never includes micronutrient trivia or cellular jargon.
 */
export function generateCoachNote(
  meal: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    name?: string;
  },
  activeFlags: NutrientFlag[] = [],
  targets?: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  },
  existingNote?: string
): string {
  // If the existing note from Gemini is clean, doesn't contain legacy trivia,
  // and has at least two sentences, use it.
  if (existingNote && !isLegacyTriviaNote(existingNote) && existingNote.trim().length > 30) {
    return existingNote.trim();
  }

  const parts: string[] = [];

  // --- Part 1: Tie meal to active flags (if any) ---
  if (activeFlags && activeFlags.length > 0) {
    const proteinFloor = activeFlags.find(f => f.nutrientKey === 'protein' && f.type === 'floor');
    const fiberFloor = activeFlags.find(f => f.nutrientKey === 'fiber' && f.type === 'floor');
    const caloriesCeiling = activeFlags.find(f => f.nutrientKey === 'calories' && f.type === 'ceiling');
    const caloriesFloor = activeFlags.find(f => f.nutrientKey === 'calories' && f.type === 'floor');
    const carbsCeiling = activeFlags.find(f => f.nutrientKey === 'carbs' && f.type === 'ceiling');
    const fatCeiling = activeFlags.find(f => f.nutrientKey === 'fat' && f.type === 'ceiling');

    if (proteinFloor && meal.protein >= 12) {
      const pGrams = Math.round(meal.protein);
      const deficit = proteinFloor.target - proteinFloor.eaten;
      if (deficit > 0 && pGrams >= deficit * 0.6) {
        parts.push(`This meal added ${pGrams}g protein, closing most of today's shortfall.`);
      } else if (deficit > 0 && pGrams >= deficit * 0.25) {
        parts.push(`This meal added ${pGrams}g protein, closing about a third of today's shortfall.`);
      } else {
        parts.push(`This meal added ${pGrams}g protein, helping lift today's protein pace.`);
      }
    } else if (fiberFloor && (meal.fiber || 0) >= 3) {
      const fGrams = Math.round(meal.fiber || 0);
      parts.push(`This meal added ${fGrams}g fibre, closing about a third of today's fibre shortfall.`);
    } else if (caloriesCeiling) {
      parts.push("This pushed you further above today's calorie range — tomorrow's a good reset.");
    } else if (caloriesFloor && meal.calories >= 250) {
      parts.push(`This meal added ${Math.round(meal.calories)} kcal, helping close today's calorie shortfall.`);
    } else if (carbsCeiling && meal.carbs >= 35) {
      parts.push(`This meal added ${Math.round(meal.carbs)}g carbs while carbs are running high today.`);
    } else if (fatCeiling && meal.fat >= 18) {
      parts.push(`This meal added ${Math.round(meal.fat)}g fat while healthy fats are near today's limit.`);
    }
  }

  // --- Part 2: One forward-looking tip based on this specific meal's own macro composition (always present) ---
  const pCal = (meal.protein || 0) * 4;
  const cCal = (meal.carbs || 0) * 4;
  const fCal = (meal.fat || 0) * 9;
  const totalCal = Math.max(1, meal.calories || (pCal + cCal + fCal));

  const carbPct = (cCal / totalCal) * 100;
  const fatPct = (fCal / totalCal) * 100;
  const proteinPct = (pCal / totalCal) * 100;

  if (carbPct > 55 && meal.protein < 14) {
    parts.push("This meal is carb-heavy with little protein; pairing your next one with eggs, tofu, or yogurt will help balance the day.");
  } else if (fatPct > 50 && meal.protein < 14) {
    parts.push("This meal was rich in fats with lighter protein; leaning into a clean protein source for your next meal will balance out the macros.");
  } else if (proteinPct > 45 && meal.carbs < 15) {
    parts.push("Strong protein density here; pairing your next meal with complex carbs like oats, quinoa, or sweet potato will help sustain steady energy.");
  } else if (meal.protein >= 20 && (meal.fiber || 0) < 2) {
    parts.push("Great protein foundation, though light on fibre; tossing some leafy greens, seeds, or berries into your next plate will support digestion.");
  } else if (carbPct > 45 && (meal.fiber || 0) >= 5) {
    parts.push("Great slow-digesting carb selection; keeping your next intake focused on lean protein will round out the day.");
  } else {
    parts.push("Balanced spread on this meal; keeping a similar ratio on your next plate will maintain great momentum.");
  }

  // --- Part 3: Optional brief "why" fact with a real behavioral consequence (use sparingly) ---
  if ((meal.fiber || 0) >= 6) {
    parts.push("The high fibre slows down digestion to prolong fullness and keep energy stable.");
  } else if (meal.protein >= 30) {
    parts.push("The high protein supplies steady amino acids to kickstart muscle repair.");
  } else if (meal.fat >= 22 && meal.protein >= 20) {
    parts.push("The pairing of healthy fats and protein delays gastric emptying to keep satiety high.");
  }

  return parts.join(" ");
}

