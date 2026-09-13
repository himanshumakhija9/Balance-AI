import { LifestyleGoal, normalizeGoal } from "./scoring";

export type Lifestyle = 'sedentary' | 'moderate' | 'active';

export interface NutritionalTargets {
  bmi: number;
  bmiCategory: 'Underweight' | 'Normal weight' | 'Overweight' | 'Obese';
  bmr: number;
  tee: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  lifestyle: Lifestyle;
  lifestyleGoal: LifestyleGoal;
}

export interface DynamicTargetOptions {
  age?: number;
  genderOffset?: number; // Male: +5, Female: -161
}

/**
 * Calculates user's Daily Caloric Target and Daily Macro Gram Targets
 * (Protein, Carbohydrates, Fat, Fiber) using Weight (kg), Height (cm),
 * Activity Level, and Lifestyle Goal.
 * 
 * 1. Base Energy Calculation (Mifflin-St Jeor):
 *    - BMR = (10 * Weight_kg) + (6.25 * Height_cm) - (5 * Age) + Gender_Offset
 *      (Default fallback if unspecified: Age = 28, Gender_Offset = +5)
 *    - Total Energy Expenditure (TEE) = BMR * Activity Multiplier:
 *      • Low Activity: 1.2
 *      • Moderate Activity: 1.55
 *      • High Activity: 1.75
 * 
 * 2. Macro Target Calculations by Lifestyle Goal:
 *    A. Balanced Goal (Everyday Health):
 *       • Calories = 100% of TEE
 *       • Protein (g) = Weight_kg * 1.4
 *       • Fat (g) = (Calories * 0.28) / 9
 *       • Carbs (g) = [Calories - (Protein_g * 4) - (Fat_g * 9)] / 4
 *       • Fiber (g) = Max(28, (Calories / 1000) * 14)
 * 
 *    B. Strength Goal (Muscle & Tone):
 *       • Calories = 105% of TEE (5% Mild Surplus)
 *       • Protein (g) = Weight_kg * 2.0
 *       • Fat (g) = (Calories * 0.22) / 9
 *       • Carbs (g) = [Calories - (Protein_g * 4) - (Fat_g * 9)] / 4
 *       • Fiber (g) = (Calories / 1000) * 14
 * 
 *    C. Fat Loss Goal (Trim & Recompose):
 *       • Calories = 80% of TEE (20% Deficit)
 *       • Protein (g) = Weight_kg * 2.2
 *       • Fat (g) = (Calories * 0.25) / 9 (Hormonal Baseline Floor)
 *       • Carbs (g) = [Calories - (Protein_g * 4) - (Fat_g * 9)] / 4
 *       • Fiber (g) = Max(30, (Calories / 1000) * 14)
 * 
 *    D. Endurance Goal (Stamina & Cardio):
 *       • Calories = 100% of TEE
 *       • Protein (g) = Weight_kg * 1.5
 *       • Fat (g) = (Calories * 0.20) / 9
 *       • Carbs (g) = [Calories - (Protein_g * 4) - (Fat_g * 9)] / 4
 *       • Fiber (g) = (Calories / 1000) * 14
 */
export function calculateTargets(
  weightKg: number,
  heightCm: number,
  lifestyle: Lifestyle = 'moderate',
  lifestyleGoal: LifestyleGoal | string = 'balanced',
  options?: DynamicTargetOptions
): NutritionalTargets {
  const heightM = heightCm / 100;
  const bmi = heightM > 0 ? weightKg / (heightM * heightM) : 0;

  let category: 'Underweight' | 'Normal weight' | 'Overweight' | 'Obese' = 'Normal weight';
  if (bmi < 18.5) {
    category = 'Underweight';
  } else if (bmi < 25) {
    category = 'Normal weight';
  } else if (bmi < 30) {
    category = 'Overweight';
  } else {
    category = 'Obese';
  }

  // 1. Base Energy Calculation (Mifflin-St Jeor)
  const age = options?.age ?? 28;
  const genderOffset = options?.genderOffset ?? 5; // Default fallback: Age = 28, Gender_Offset = +5
  const bmr = (10 * weightKg) + (6.25 * heightCm) - (5 * age) + genderOffset;

  // Total Energy Expenditure (TEE) = BMR * Activity Multiplier
  let activityMultiplier = 1.55;
  if (lifestyle === 'sedentary') {
    activityMultiplier = 1.2;
  } else if (lifestyle === 'active') {
    activityMultiplier = 1.75;
  }
  const tee = bmr * activityMultiplier;

  // 2. Macro Target Calculations by Lifestyle Goal
  const canonicalGoal = normalizeGoal(lifestyleGoal);

  let rawCalories = tee;
  let rawProtein = weightKg * 1.4;
  let rawFat = 0;
  let rawCarbs = 0;
  let rawFiber = 28;

  switch (canonicalGoal) {
    case 'strength':
      // Strength Goal (Muscle & Tone)
      rawCalories = tee * 1.05; // 105% of TEE (5% Mild Surplus)
      rawProtein = weightKg * 2.0;
      rawFat = (rawCalories * 0.22) / 9;
      rawCarbs = (rawCalories - (rawProtein * 4) - (rawFat * 9)) / 4;
      rawFiber = (rawCalories / 1000) * 14;
      break;

    case 'fat_loss':
      // Fat Loss Goal (Trim & Recompose)
      rawCalories = tee * 0.80; // 80% of TEE (20% Deficit)
      rawProtein = weightKg * 2.2;
      rawFat = (rawCalories * 0.25) / 9; // Hormonal Baseline Floor
      rawCarbs = (rawCalories - (rawProtein * 4) - (rawFat * 9)) / 4;
      rawFiber = Math.max(30, (rawCalories / 1000) * 14);
      break;

    case 'endurance':
      // Endurance Goal (Stamina & Cardio)
      rawCalories = tee * 1.0; // 100% of TEE
      rawProtein = weightKg * 1.5;
      rawFat = (rawCalories * 0.20) / 9;
      rawCarbs = (rawCalories - (rawProtein * 4) - (rawFat * 9)) / 4;
      rawFiber = (rawCalories / 1000) * 14;
      break;

    case 'balanced':
    default:
      // Balanced Goal (Everyday Health)
      rawCalories = tee * 1.0; // 100% of TEE
      rawProtein = weightKg * 1.4;
      rawFat = (rawCalories * 0.28) / 9;
      rawCarbs = (rawCalories - (rawProtein * 4) - (rawFat * 9)) / 4;
      rawFiber = Math.max(28, (rawCalories / 1000) * 14);
      break;
  }

  // Integer targets (Math.round) matching the Balavie settings UI
  const calories = Math.max(1000, Math.round(rawCalories));
  const protein = Math.max(30, Math.round(rawProtein));
  const fat = Math.max(20, Math.round(rawFat));
  const carbs = Math.max(20, Math.round(rawCarbs));
  const fiber = Math.max(15, Math.round(rawFiber));

  return {
    bmi: Number(bmi.toFixed(1)),
    bmiCategory: category,
    bmr: Math.round(bmr),
    tee: Math.round(tee),
    calories,
    protein,
    carbs,
    fat,
    fiber,
    lifestyle,
    lifestyleGoal: canonicalGoal,
  };
}
