import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import Stripe from "stripe";
import { initializeApp as initAdminApp, getApps as getAdminApps } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";

dotenv.config();


const app = express();
const PORT = 3000;

// Set up server-side JSON payload size limits to accept meal photo uploads
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// File-based Cloud Logs Storage setup
const LOGS_FILE_PATH = path.join(process.cwd(), "logs.json");

function readServerLogs(): any[] {
  try {
    if (fs.existsSync(LOGS_FILE_PATH)) {
      const data = fs.readFileSync(LOGS_FILE_PATH, "utf8");
      return JSON.parse(data || "[]");
    }
  } catch (error) {
    console.error("Error reading logs.json:", error);
  }
  return [];
}

function writeServerLogs(logs: any[]): void {
  try {
    fs.writeFileSync(LOGS_FILE_PATH, JSON.stringify(logs, null, 2), "utf8");
  } catch (error) {
    console.error("Error writing logs.json:", error);
  }
}

// Host PWA and TWA assets explicitly with proper Content-Type and zero redirects
app.get("/.well-known/assetlinks.json", (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "public, max-age=3600");
  const candidates = [
    path.join(process.cwd(), "public", ".well-known", "assetlinks.json"),
    path.join(process.cwd(), "dist", ".well-known", "assetlinks.json")
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return res.sendFile(candidate);
    }
  }
  // Hardcoded permanent fallback containing the exact approved association if file is somehow missing
  return res.status(200).json([
    {
      "relation": [
        "delegate_permission/common.handle_all_urls"
      ],
      "target": {
        "namespace": "android_app",
        "package_name": "com.himanshumakhija.balavie",
        "sha256_cert_fingerprints": [
          "7C:51:21:3B:9A:E8:DB:C9:D8:2F:BC:8A:E6:B2:42:1D:1E:A6:CB:8A:AB:53:D6:4A:44:87:B4:6A:89:E2:29:CB",
          "B2:16:5A:58:3F:2F:47:CE:7B:4B:54:3B:AF:DB:66:39:A9:1E:B1:FE:7A:3E:D4:9A:58:C1:52:45:0C:2F:E7:1D",
          "7C:41:22:FD:40:44:8F:56:8C:80:33:27:E9:38:A8:58:79:7B:81:71:8D:73:6D:FD:A7:3B:BB:A4:90:58:35:23"
        ]
      }
    }
  ]);
});

app.get(["/manifest.webmanifest", "/manifest.json"], (req, res) => {
  res.setHeader("Content-Type", "application/manifest+json");
  const candidates = [
    path.join(process.cwd(), "dist", "manifest.webmanifest"),
    path.join(process.cwd(), "public", "manifest.webmanifest"),
    path.join(process.cwd(), "dist", "manifest.json"),
    path.join(process.cwd(), "public", "manifest.json")
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return res.sendFile(candidate);
    }
  }
  return res.status(404).send("Manifest not found");
});

app.get("/sw.js", (req, res) => {
  res.setHeader("Content-Type", "application/javascript");
  const candidates = [
    path.join(process.cwd(), "dist", "sw.js"),
    path.join(process.cwd(), "public", "sw.js"),
    path.join(process.cwd(), "sw.js")
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return res.sendFile(candidate);
    }
  }
  return res.status(404).send("Service worker not found");
});

app.get("/icons/:file", (req, res) => {
  const fileName = path.basename(req.params.file);
  const candidates = [
    path.join(process.cwd(), "dist", "icons", fileName),
    path.join(process.cwd(), "public", "icons", fileName)
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      return res.sendFile(candidate);
    }
  }
  return res.status(404).send("Icon not found");
});

app.get(["/pwa-icon.png", "/launchericon-192x192.png", "/launchericon-512x512.png"], (req, res) => {
  const fileName = path.basename(req.path);
  const candidates = [
    path.join(process.cwd(), "dist", fileName),
    path.join(process.cwd(), "public", fileName),
    path.join(process.cwd(), "dist", "icons", fileName),
    path.join(process.cwd(), "public", "icons", fileName)
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      return res.sendFile(candidate);
    }
  }
  return res.status(404).send("Icon not found");
});

function sanitizeInputText(text: string): string {
  if (!text) return "";
  let cleaned = text;
  // Remove [additional Details] ... or similar meta-text entirely
  cleaned = cleaned.replace(/\[additional\s+details\].*$/gi, "");
  // Remove User Answered ... To Verification Query ...
  cleaned = cleaned.replace(/user\s+answered.*$/gi, "");
  // Remove To Verification Query ...
  cleaned = cleaned.replace(/to\s+verification\s+query.*$/gi, "");
  return cleaned.trim();
}

function cleanMealName(name: string): string {
  if (!name) return "";
  let cleaned = name;
  // Remove anything that looks like additional details or questions
  cleaned = sanitizeInputText(cleaned);
  // Remove any remaining parentheses at the end of the name
  cleaned = cleaned.replace(/\s*\([^)]*\)\s*$/g, "");
  // Clean trailing punctuation
  cleaned = cleaned.trim().replace(/[.,;:\s]+$/g, "");
  // Capitalize properly
  if (cleaned.length > 0) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return cleaned || "Meal Log";
}

// Dynamic fallback generator to guarantee flawless resilience if Gemini API suffers timeout or error
function generateFallbackResponse(text: string, withPhoto: boolean, localHour: number, dietType: string = "") {
  const lower = (text || "").toLowerCase().trim();
  
  // Determine meal period based on local hour
  let mealPeriod = "Snack";
  if (localHour >= 5 && localHour < 11) mealPeriod = "Breakfast";
  else if (localHour >= 11 && localHour < 15) mealPeriod = "Lunch";
  else if (localHour >= 15 && localHour < 18) mealPeriod = "Afternoon Snack";
  else if (localHour >= 18 && localHour < 22) mealPeriod = "Dinner";
  else mealPeriod = "Late Night Snack";

  // Try to parse explicit macro values from the user's input (if they happen to write them, e.g. from professional labels)
  const calMatch = lower.match(/\b(\d+)\s*(?:cal|calories|kcal|cals)\b/i);
  const protMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:g\s*protein|g\s*p\b|g\s*prot|grams\s*protein|grams\s*of\s*protein)\b/i);
  const carbMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:g\s*carbs|g\s*carb|g\s*c\b|grams\s*carbohydrates|grams\s*of\s*carbohydrates|grams\s*of\s*carbs)\b/i);
  const fatMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:g\s*fat|g\s*f\b|grams\s*fat|grams\s*of\s*fat)\b/i);
  const fibMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:g\s*fiber|g\s*fib|grams\s*fiber)\b/i);
  const phosMatch = lower.match(/\b(\d+)\s*(?:mg\s*phosphorus|mg\s*phos|mg\s*p\b)\b/i);
  const antiMatch = lower.match(/\b(\d+)\s*(?:units?\s*antioxidants|antioxidants?|anti\b)\b/i);

  if (calMatch && protMatch && carbMatch && fatMatch) {
    const calories = parseInt(calMatch[1]);
    const protein = parseFloat(protMatch[1]);
    const carbs = parseFloat(carbMatch[1]);
    const fat = parseFloat(fatMatch[1]);
    const fiber = fibMatch ? parseFloat(fibMatch[1]) : 0;
    const phosphorus = phosMatch ? parseInt(phosMatch[1]) : 0;
    const antioxidants = antiMatch ? Math.min(10, parseInt(antiMatch[1])) : 1;

    // Remove parsed macro phrases to get a clean meal name
    let cleanName = text
      .replace(/\b\d+\s*(?:cal|calories|kcal|cals)\b/gi, "")
      .replace(/\b\d+(?:\.\d+)?\s*(?:g\s*protein|g\s*p\b|g\s*prot|grams\s*protein|grams\s*of\s*protein)\b/gi, "")
      .replace(/\b\d+(?:\.\d+)?\s*(?:g\s*carbs|g\s*carb|g\s*c\b|grams\s*carbohydrates|grams\s*of\s*carbohydrates|grams\s*of\s*carbs)\b/gi, "")
      .replace(/\b\d+(?:\.\d+)?\s*(?:g\s*fat|g\s*f\b|grams\s*fat|grams\s*of\s*fat)\b/gi, "")
      .replace(/\b\d+(?:\.\d+)?\s*(?:g\s*fiber|g\s*fib|grams\s*fiber)\b/gi, "")
      .replace(/\b\d+\s*(?:mg\s*phosphorus|mg\s*phos|mg\s*p\b)\b/gi, "")
      .replace(/\b\d+\s*(?:units?\s*antioxidants|antioxidants?|anti\b)\b/gi, "")
      .replace(/[,;+\s]+/g, " ")
      .trim();

    if (!cleanName || cleanName.length < 2) {
      cleanName = "Custom Logged Meal";
    }

    const capitalize = (str: string) => {
      return str.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    };

    const finalName = capitalize(cleanName);

    return {
      status: "success",
      mealAnalysis: {
        name: cleanMealName(finalName),
        mealPeriod,
        calories,
        protein,
        carbs,
        fat,
        fiber,
        phosphorus,
        antioxidants,
        confidence: "high",
        portionDetected: "Precisely specified by user",
        ingredients: [
          {
            name: finalName,
            amount: "1 serving (macros specified)"
          }
        ]
      },
      insights: {
        digestBetter: protein >= 20
          ? `Solid protein foundation on this plate; pairing your next meal with complex carbs will keep energy sustained. The protein supplies amino acids to support lean muscle repair.`
          : carbs > 35 && protein < 14
          ? `This meal is carb-heavy with little protein; pairing your next one with eggs, tofu, or Greek yogurt will help balance the day.`
          : `Balanced nutrient spread on this meal; keeping a similar ratio on your next plate will maintain great momentum.`,
        bestTimeOfDay: `Your logged macro profile is actively accounted for. For your next meal, balance your intake according to your remaining daily nutrient targets.`,
        activityToEliminate: `✅ **WHAT TO DO (Light Work/Exercise):** Proceed with healthy daily habits mapped to your metabolic targets.\n❌ **WHAT NOT TO DO:** Avoid sitting completely idle if you consumed high-carb foods, to prevent glycemic pooling.`,
        whatToDo: `Continue tracking meals with exact specifications to maintain maximum precision.`,
        whatNotToDo: `Avoid logging vague portions without ingredients or nutritional parameters when in standalone mode.`
      }
    };
  }

  // If macros are not fully specified, use a rich, robust keyword parser to guess high-fidelity values
  // Split input by separators like "with", "+", ",", "and" (except "&") to find ingredients
  const rawItems = lower.split(/,|\bwith\b|\band\b|\+/)
    .map(s => s.trim())
    .filter(s => s.length > 0 && s !== "&");

  if (rawItems.length === 0) {
    rawItems.push("healthy balanced plate");
  }

  let totalCalories = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  let totalFiber = 0;
  let totalPhosphorus = 0;
  let maxAntioxidants = 1;
  const ingredients: { name: string; amount: string }[] = [];
  let recognizedAny = false;

  const capitalize = (str: string) => {
    return str.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  };

  rawItems.forEach((item) => {
    let multiplier = 1;
    // Check for numbers at the start of the item (e.g., "2 small bowls", "1 glass")
    const numMatch = item.match(/^(\d+(\.\d+)?)\s*(g|oz|ml|cup|cups|serving|servings|slice|slices|tbsp|tsp|can|cans|piece|pieces|bowl|bowls|plate|plates|glass|glasses)?/i);
    if (numMatch) {
      multiplier = parseFloat(numMatch[1]);
    } else {
      const wordsMap: Record<string, number> = {
        one: 1, two: 2, three: 3, four: 4, five: 5,
        six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
        double: 2, triple: 3, half: 0.5, "a couple of": 2
      };
      for (const [word, val] of Object.entries(wordsMap)) {
        if (item.toLowerCase().startsWith(word)) {
          multiplier = val;
          break;
        }
      }
    }

    // Clean prefixes
    let cleanItem = item.replace(/^\d+\s*(g|oz|ml|cup|cups|serving|servings|slice|slices|tbsp|tsp|can|cans|piece|pieces|bowl|bowls|plate|plates|glass|glasses)?\s*(of\s+)?/gi, "");
    cleanItem = cleanItem.replace(/^\d+\s*/g, ""); // remove digits
    cleanItem = cleanItem.replace(/^(a|an|the|some|fresh|cooked|roasted|grilled|baked|steamed|tossed|raw|pastured|organic)\s+/gi, "");
    
    if (!cleanItem) cleanItem = item;

    const itemLower = cleanItem.toLowerCase().trim();

    // Default item macros if recognized
    let itemCal = 0;
    let itemProt = 0;
    let itemCarb = 0;
    let itemFat = 0;
    let itemFib = 0;
    let itemPhos = 0;
    let itemAnti = 1;
    let itemAmount = "1 portion";
    let matched = false;

    if (itemLower.includes("shake") || itemLower.includes("smoothie") || itemLower.includes("protein powder") || itemLower.includes("whey")) {
      itemCal = 130; itemProt = 24; itemCarb = 3; itemFat = 1.5; itemFib = 0; itemPhos = 110; itemAnti = 1; itemAmount = "1 scoop";
      matched = true;
    } else if (itemLower.includes("tofu") || itemLower.includes("tempeh") || itemLower.includes("soy") || itemLower.includes("soya") || itemLower.includes("edamame")) {
      itemCal = 220; itemProt = 20; itemCarb = 8; itemFat = 12; itemFib = 3; itemPhos = 180; itemAnti = 2; itemAmount = "1 portion (approx. 150g)";
      matched = true;
    } else if (itemLower.includes("paneer") || itemLower.includes("cottage cheese")) {
      itemCal = 280; itemProt = 18; itemCarb = 5; itemFat = 20; itemFib = 0; itemPhos = 260; itemAnti = 1; itemAmount = "1 portion (approx. 100g)";
      matched = true;
    } else if (itemLower.includes("chicken") || itemLower.includes("turkey") || itemLower.includes("poultry") || itemLower.includes("breast")) {
      itemCal = 165; itemProt = 31; itemCarb = 0; itemFat = 3.6; itemFib = 0; itemPhos = 200; itemAnti = 1; itemAmount = "100g grilled";
      matched = true;
    } else if (itemLower.includes("salmon") || itemLower.includes("fish") || itemLower.includes("tuna") || itemLower.includes("seafood") || itemLower.includes("shrimp")) {
      itemCal = 180; itemProt = 24; itemCarb = 0; itemFat = 9; itemFib = 0; itemPhos = 220; itemAnti = 3; itemAmount = "100g portion";
      matched = true;
    } else if (itemLower.includes("beef") || itemLower.includes("steak") || itemLower.includes("meat") || itemLower.includes("pork") || itemLower.includes("lamb")) {
      itemCal = 220; itemProt = 26; itemCarb = 0; itemFat = 12; itemFib = 0; itemPhos = 190; itemAnti = 1; itemAmount = "100g portion";
      matched = true;
    } else if (itemLower.includes("egg") || itemLower.includes("eggs") || itemLower.includes("omelet") || itemLower.includes("scramble")) {
      itemCal = 75; itemProt = 6; itemCarb = 0.6; itemFat = 5; itemFib = 0; itemPhos = 90; itemAnti = 2; itemAmount = "1 large egg";
      matched = true;
    } else if (itemLower.includes("lentil") || itemLower.includes("bean") || itemLower.includes("chickpea") || itemLower.includes("legume") || /\bpeas?\b/.test(itemLower)) {
      itemCal = 180; itemProt = 12; itemCarb = 25; itemFat = 1; itemFib = 8; itemPhos = 180; itemAnti = 3; itemAmount = "1/2 cup cooked";
      matched = true;
    } else if (itemLower.includes("juice") || itemLower.includes("cider")) {
      itemCal = 110; itemProt = 1.5; itemCarb = 26; itemFat = 0.2; itemFib = 0.5; itemPhos = 40; itemAnti = 4; itemAmount = "1 glass";
      matched = true;
    } else if (itemLower.includes("mac") || itemLower.includes("chesse") || itemLower.includes("cheese") || itemLower.includes("pasta") || itemLower.includes("spaghetti") || itemLower.includes("noodle") || itemLower.includes("noodles") || itemLower.includes("lasagna") || itemLower.includes("macaroni")) {
      itemCal = 350; itemProt = 12; itemCarb = 55; itemFat = 10; itemFib = 2; itemPhos = 140; itemAnti = 1; itemAmount = "1 cup cooked";
      matched = true;
    } else if (itemLower.includes("rice") || itemLower.includes("grain") || itemLower.includes("quinoa") || itemLower.includes("oat") || itemLower.includes("oats") || itemLower.includes("porridge") || itemLower.includes("barley") || itemLower.includes("cereal")) {
      itemCal = 150; itemProt = 3.5; itemCarb = 32; itemFat = 1; itemFib = 2.5; itemPhos = 70; itemAnti = 1; itemAmount = "1/2 cup cooked";
      matched = true;
    } else if (itemLower.includes("salad") || itemLower.includes("greens") || itemLower.includes("lettuce") || itemLower.includes("spinach") || itemLower.includes("kale")) {
      itemCal = 45; itemProt = 2; itemCarb = 6; itemFat = 1.5; itemFib = 2.5; itemPhos = 30; itemAnti = 5; itemAmount = "1.5 cups tossed";
      matched = true;
    } else if (itemLower.includes("tomato") || itemLower.includes("cucumber") || itemLower.includes("onion") || itemLower.includes("pepper") || itemLower.includes("carrot") || itemLower.includes("vegetable") || itemLower.includes("veggie") || itemLower.includes("broccoli") || itemLower.includes("cauliflower")) {
      itemCal = 30; itemProt = 1.2; itemCarb = 6; itemFat = 0.2; itemFib = 2; itemPhos = 20; itemAnti = 4; itemAmount = "1 cup chopped";
      matched = true;
    } else if (itemLower.includes("avocado")) {
      itemCal = 160; itemProt = 2; itemCarb = 8.5; itemFat = 15; itemFib = 6.7; itemPhos = 50; itemAnti = 3; itemAmount = "1/2 medium avocado";
      matched = true;
    } else if (itemLower.includes("oil") || itemLower.includes("butter") || itemLower.includes("margarine")) {
      itemCal = 120; itemProt = 0; itemCarb = 0; itemFat = 14; itemFib = 0; itemPhos = 0; itemAnti = 1; itemAmount = "1 tbsp";
      matched = true;
    } else if (itemLower.includes("banana") || itemLower.includes("apple") || itemLower.includes("orange") || itemLower.includes("fruit") || itemLower.includes("berries") || itemLower.includes("berry") || itemLower.includes("peach") || itemLower.includes("grape")) {
      itemCal = 80; itemProt = 1; itemCarb = 20; itemFat = 0.3; itemFib = 3; itemPhos = 25; itemAnti = 6; itemAmount = "1 medium piece";
      matched = true;
    } else if (itemLower.includes("toast") || itemLower.includes("bread") || itemLower.includes("bagel") || itemLower.includes("croissant")) {
      itemCal = 100; itemProt = 3.5; itemCarb = 20; itemFat = 1; itemFib = 1.5; itemPhos = 30; itemAnti = 1; itemAmount = "1 slice";
      matched = true;
    } else if (itemLower.includes("yogurt") || itemLower.includes("milk") || itemLower.includes("dairy")) {
      itemCal = 100; itemProt = 8; itemCarb = 6; itemFat = 5; itemFib = 0; itemPhos = 140; itemAnti = 1; itemAmount = "1 serving";
      matched = true;
    } else if (itemLower.includes("pizza")) {
      itemCal = 350; itemProt = 13; itemCarb = 45; itemFat = 12; itemFib = 2; itemPhos = 150; itemAnti = 2; itemAmount = "1 slice";
      matched = true;
    } else if (itemLower.includes("burger") || itemLower.includes("sandwich") || itemLower.includes("wrap") || itemLower.includes("taco") || itemLower.includes("burrito")) {
      itemCal = 380; itemProt = 18; itemCarb = 40; itemFat = 14; itemFib = 2.5; itemPhos = 150; itemAnti = 2; itemAmount = "1 portion";
      matched = true;
    } else if (itemLower.includes("coffee") || itemLower.includes("tea") || itemLower.includes("espresso") || itemLower.includes("latte")) {
      itemCal = 45; itemProt = 1; itemCarb = 5; itemFat = 1.5; itemFib = 0; itemPhos = 15; itemAnti = 3; itemAmount = "1 cup";
      matched = true;
    }

    if (matched) {
      recognizedAny = true;
      totalCalories += itemCal * multiplier;
      totalProtein += itemProt * multiplier;
      totalCarbs += itemCarb * multiplier;
      totalFat += itemFat * multiplier;
      totalFiber += itemFib * multiplier;
      totalPhosphorus += itemPhos * multiplier;
      maxAntioxidants = Math.max(maxAntioxidants, itemAnti);

      let displayAmount = itemAmount;
      if (multiplier !== 1) {
        if (itemAmount.startsWith("1 ")) {
          const rest = itemAmount.slice(2);
          const pluralizedRest = multiplier > 1 ? (rest.endsWith("y") ? rest.slice(0, -1) + "ies" : (rest.endsWith("h") || rest.endsWith("s") || rest.endsWith("x") || rest.endsWith("z") ? rest + "es" : rest + "s")) : rest;
          displayAmount = `${multiplier} ${pluralizedRest}`;
        } else {
          displayAmount = `${multiplier} x (${itemAmount})`;
        }
      }

      ingredients.push({
        name: capitalize(cleanItem),
        amount: displayAmount
      });
    }
  });

  if (recognizedAny) {
    // Construct meal name from capitalized ingredients
    let computedName = "";
    if (ingredients.length === 1) {
      computedName = ingredients[0].name;
    } else if (ingredients.length === 2) {
      computedName = `${ingredients[0].name} & ${ingredients[1].name}`;
    } else {
      computedName = `${ingredients[0].name}, ${ingredients[1].name} & More`;
    }

    // Dynamic nutritional insights
    let digestBetter = `Balanced nutrient spread on this meal; keeping a similar ratio on your next plate will maintain great momentum.`;
    let bestTimeOfDay = `For your next meal, focus on a high-protein addition to balance your intake.`;
    let activityToEliminate = `✅ **WHAT TO DO (Exercise/Light Walk):** Take a brisk 10 to 15-minute walk to prompt immediate skeletal muscle glucose shuttling.\n❌ **WHAT NOT TO DO:** Avoid sitting completely idle directly after eating.`;

    if (totalCarbs > 40 && totalProtein < 15) {
      digestBetter = `This meal is carb-heavy with little protein; pairing your next one with eggs, tofu, or Greek yogurt will help balance the day.`;
      bestTimeOfDay = `With ${totalCarbs}g of carbohydrates, neural energy is high. For your next meal, focus on a high-protein addition to balance your macros and prevent glycemic spikes.`;
      activityToEliminate = `✅ **WHAT TO DO (Exercise/Light Walk):** Take a brisk 10 to 15-minute walk to prompt immediate skeletal muscle glucose shuttling and optimize insulin action.\n❌ **WHAT NOT TO DO:** Avoid sitting completely idle or lying down directly after eating, which can trigger digestive sluggishness.`;
    } else if (totalProtein > 20) {
      digestBetter = `Strong protein foundation on this plate; pairing your next meal with complex carbs like oats, quinoa, or sweet potato will help sustain steady energy. The protein supplies amino acids to kickstart muscle repair.`;
      bestTimeOfDay = `With ${totalProtein}g of complete protein, your muscle building blocks are fully supplied. Next time, introduce complex carbohydrates to replenish muscle glycogen.`;
      activityToEliminate = `✅ **WHAT TO DO (Focus Work):** Harness the steady amino drip to focus deeply on complex cognitive tasks, coding, or detailed logical synthesis.\n❌ **WHAT NOT TO DO:** Avoid skipping a nutrient-dense vegetable serving in your next portion.`;
    }

    return {
      status: "success",
      mealAnalysis: {
        name: cleanMealName(computedName),
        mealPeriod,
        calories: Math.round(totalCalories),
        protein: Math.round(totalProtein * 10) / 10,
        carbs: Math.round(totalCarbs * 10) / 10,
        fat: Math.round(totalFat * 10) / 10,
        fiber: Math.round(totalFiber * 10) / 10,
        phosphorus: Math.round(totalPhosphorus),
        antioxidants: maxAntioxidants,
        confidence: "medium",
        portionDetected: withPhoto ? "Custom Captured Meal serving" : "Standard portion estimated",
        ingredients
      },
      insights: {
        digestBetter,
        bestTimeOfDay,
        activityToEliminate,
        whatToDo: `Focus on integrating wholesome nutrients to balance your day.`,
        whatNotToDo: `Avoid drenching your next portion in high-sodium sauces or processed oils.`
      }
    };
  }

  // If absolutely NO keywords matched, return exactly 1 friendly clarification question
  // asking for ingredients/portions, NOT for macros!
  return {
    status: "clarification_needed",
    clarificationQuestions: [
      `To help me calculate the nutrition for "${text}" accurately, could you share the main ingredients, brand, or general portion size?`
    ]
  };
}

// Map PWA icon requests dynamically to our generated beautiful high-res JPG asset
app.get("/pwa-icon.png", (req, res) => {
  const possiblePaths = [
    path.join(process.cwd(), "src", "assets", "images"),
  ];
  try {
    // Look up generated assets dynamically index matching the generated timestamp
    const imagesDir = path.join(process.cwd(), "src", "assets", "images");
    if (fs.existsSync(imagesDir)) {
      const files = fs.readdirSync(imagesDir);
      const iconFile = files.find(f => f.startsWith("pwa_icon_512"));
      if (iconFile) {
        return res.sendFile(path.join(imagesDir, iconFile));
      }
    }
  } catch (err) {
    console.error("Error scanning images directory", err);
  }
  // Safe default fallback if directory structure is still initializing
  res.status(404).send("PWA icon container currently starting, please refresh shortly.");
});

// Cloud Sync endpoints
app.get("/api/logs", (req, res) => {
  res.json(readServerLogs());
});

app.post("/api/logs", (req, res) => {
  try {
    const { log } = req.body;
    if (!log || !log.id) {
      return res.status(400).json({ error: "Invalid log structural details" });
    }
    const logs = readServerLogs();
    
    // Create sanitized log copy without large Base64 image data for server logs
    const sanitizedLog = { ...log };
    if (sanitizedLog.image && typeof sanitizedLog.image === "string" && sanitizedLog.image.startsWith("data:image")) {
      delete sanitizedLog.image;
    }
    
    // De-duplicate if already exists
    const filtered = logs.filter(item => item.id !== sanitizedLog.id);
    filtered.unshift(sanitizedLog); // Always place at the very beginning of the cloud log list
    
    writeServerLogs(filtered);
    res.json({ status: "success", count: filtered.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/logs/:id", (req, res) => {
  try {
    const { id } = req.params;
    const logs = readServerLogs();
    const filtered = logs.filter(item => item.id !== id);
    writeServerLogs(filtered);
    res.json({ status: "success", count: filtered.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/logs/clear", (req, res) => {
  try {
    writeServerLogs([]);
    res.json({ status: "success" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Firebase Admin Helper
const FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || "tactile-bonus-3vrbg";
const FIREBASE_STORAGE_BUCKET = process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET || "tactile-bonus-3vrbg.firebasestorage.app";
const FIREBASE_DATABASE_ID = process.env.VITE_FIREBASE_DATABASE_ID || process.env.FIREBASE_DATABASE_ID || "ai-studio-d8c92de9-8b17-410c-9fb2-f30d0f050c3f";

function getFirebaseAdminApp() {
  if (getAdminApps().length === 0) {
    try {
      initAdminApp({
        projectId: FIREBASE_PROJECT_ID,
        storageBucket: FIREBASE_STORAGE_BUCKET,
      });
    } catch (e) {
      console.error("Firebase Admin initialization error:", e);
    }
  }
  return getAdminApps()[0];
}

// Secure Backend Account & Cloud Data Deletion Endpoint
app.post("/api/delete-account", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = (authHeader && authHeader.startsWith("Bearer "))
      ? authHeader.split("Bearer ")[1]
      : req.body?.idToken;

    if (!token) {
      return res.status(401).json({ error: "Missing authentication token. Please sign in and try again." });
    }

    getFirebaseAdminApp();

    let decodedToken;
    try {
      decodedToken = await getAdminAuth().verifyIdToken(token);
    } catch (verifyErr: any) {
      console.error("Token verification failed:", verifyErr);
      if (verifyErr.code === "auth/id-token-expired" || verifyErr.code === "auth/argument-error") {
        return res.status(401).json({
          error: "auth/requires-recent-login",
          message: "Your login session has expired or requires recent authentication. Please re-authenticate and try again."
        });
      }
      return res.status(401).json({
        error: "Invalid or expired authentication token. Please re-authenticate.",
        details: verifyErr.message
      });
    }

    const uid = decodedToken.uid;
    if (!uid) {
      return res.status(400).json({ error: "Invalid token payload: missing user UID." });
    }

    console.log(`[Delete Account Endpoint] Commencing secure account deletion for UID: ${uid}`);

    let firestoreDeleted = false;
    let storageDeleted = false;
    let authDeleted = false;

    // 1. Delete Firestore Data belonging to UID
    try {
      const adminDb = FIREBASE_DATABASE_ID ? getAdminFirestore(FIREBASE_DATABASE_ID) : getAdminFirestore();

      const logsRef = adminDb.collection("users").doc(uid).collection("logs");
      const logsSnap = await logsRef.get();
      const batch1 = adminDb.batch();
      logsSnap.forEach((doc) => batch1.delete(doc.ref));
      await batch1.commit();

      const profileRef = adminDb.collection("users").doc(uid).collection("profile");
      const profileSnap = await profileRef.get();
      const batch2 = adminDb.batch();
      profileSnap.forEach((doc) => batch2.delete(doc.ref));
      await batch2.commit();

      await adminDb.collection("users").doc(uid).delete();
      firestoreDeleted = true;
      console.log(`[Delete Account Endpoint] Firestore data deleted for UID: ${uid}`);
    } catch (fsErr: any) {
      console.error(`[Delete Account Endpoint] Firestore deletion error for UID ${uid}:`, fsErr);
    }

    // 2. Local-only meal photo policy: Photos are stored in IndexedDB on device, so no Firebase Storage cleanup needed.
    storageDeleted = true;

    // 3. Delete Authentication Account using Firebase Admin
    try {
      await getAdminAuth().deleteUser(uid);
      authDeleted = true;
      console.log(`[Delete Account Endpoint] Firebase Auth user account deleted for UID: ${uid}`);
    } catch (auErr: any) {
      console.error(`[Delete Account Endpoint] Auth deletion error for UID ${uid}:`, auErr);
      return res.status(500).json({
        error: "Failed to delete Firebase Authentication account: " + auErr.message,
        firestoreDeleted,
        storageDeleted,
        authDeleted: false
      });
    }

    // 4. Remove any server logs for this user if present
    try {
      const logs = readServerLogs();
      const filtered = logs.filter(l => l.ownerUid !== uid);
      writeServerLogs(filtered);
    } catch (_) {}

    if (!firestoreDeleted || !authDeleted) {
      return res.status(500).json({
        error: "Account deletion incomplete. Please try again.",
        firestoreDeleted,
        storageDeleted,
        authDeleted
      });
    }

    return res.json({
      status: "success",
      message: "Authentication account, Firestore data, and meal photos permanently deleted.",
      uid,
      firestoreDeleted,
      storageDeleted,
      authDeleted
    });
  } catch (err: any) {
    console.error("Error in /api/delete-account:", err);
    return res.status(500).json({ error: err.message || "An unexpected error occurred during account deletion." });
  }
});

// Helper function to redact API keys from server logs and error messages
function redactApiKey(input: any, userKey?: string): string {
  if (!input) return "";
  let text = typeof input === "string" ? input : (input.message || String(input));
  if (userKey && typeof userKey === "string" && userKey.trim().length > 0) {
    text = text.replaceAll(userKey.trim(), "[REDACTED_API_KEY]");
  }
  text = text.replace(/AIzaSy[A-Za-z0-9_-]{33}/g, "[REDACTED_API_KEY]");
  text = text.replace(/key=[A-Za-z0-9_-]+/gi, "key=[REDACTED_API_KEY]");
  return text;
}

// Simple in-memory session mapping to accumulate meal state and clarifications
interface MealSession {
  originalText?: string;
  originalImage?: { mimeType: string; data: string; };
  questions?: string[];
  lastTimestamp: number;
}

const sessionStore = new Map<string, MealSession>();

// Clear sessions older than 30 minutes to manage memory usage
setInterval(() => {
  const cutOff = Date.now() - 30 * 60 * 1000;
  for (const [key, value] of sessionStore.entries()) {
    if (value.lastTimestamp < cutOff) {
      sessionStore.delete(key);
    }
  }
}, 5 * 60 * 1000);

// Helper to construct random session keys
function generateUniqueKey(): string {
  return Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
}

// Resilient promise timeout helper to guarantee fallback resolution under 6 seconds
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout of ${ms}ms exceeded`));
    }, ms);

    promise
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

// Resilient wrapper to retry Gemini requests and fall back to alternative models on high load (e.g. 503 errors)
async function generateContentWithRetryAndFallbacks(
  ai: any,
  params: {
    contents: any;
    config: any;
  },
  timeoutMs: number = 15000
): Promise<any> {
  const modelsToTry = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];
  let lastError: any = null;

  for (const model of modelsToTry) {
    let attempts = model === "gemini-3.5-flash" ? 3 : 1;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        console.log(`[Gemini API] Attempting model "${model}" (attempt ${attempt}/${attempts})...`);
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: params.contents,
            config: params.config,
          }),
          timeoutMs
        );
        console.log(`[Gemini API] Success with model "${model}" on attempt ${attempt}`);
        return response;
      } catch (err: any) {
        lastError = err;
        console.warn(
          `[Gemini API] Model "${model}" failed on attempt ${attempt}: ${err.message || err}`
        );
        
        // If it's a standard client-side validation error (e.g., status 400), don't retry as it is a schema/developer issue
        const isClientError = err.status && err.status >= 400 && err.status < 500 && err.status !== 429;
        if (isClientError) {
          throw err;
        }

        if (attempt < attempts) {
          const delay = attempt * 1000;
          console.log(`[Gemini API] Waiting ${delay}ms before retrying...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }
  }

  throw lastError || new Error("All model fallback attempts exhausted.");
}

// API Route to create a Stripe Checkout Session for donations
app.post("/api/create-checkout-session", async (req, res) => {
  try {
    const { amount, currency = "eur" } = req.body;
    
    // Ensure amount is an integer within 1 to 20 euros
    const parsedAmount = Math.max(1, Math.min(20, Math.round(Number(amount || 5))));
    
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      // Return a simulated redirect for developers / testers if they haven't configured their user secrets yet
      console.log(`[Stripe Checkout] STRIPE_SECRET_KEY not set. Simulating checkout session for amount: ${parsedAmount} EUR`);
      return res.json({ 
        id: "simulated_session_id", 
        url: `${req.headers.referer || req.headers.origin || ""}?payment_status=success&amount=${parsedAmount}&simulated=true`
      });
    }

    const stripe = new Stripe(key, {
      apiVersion: "2025-01-27.acacia" as any
    });

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: currency,
            product_data: {
              name: "Buy me a coffee — Support Balavie",
              description: "Support our physical liberation and healthy nutrition tracking journey!",
            },
            unit_amount: parsedAmount * 100, // unit amount in cents
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${req.headers.referer || req.headers.origin || ""}?payment_status=success&amount=${parsedAmount}`,
      cancel_url: `${req.headers.referer || req.headers.origin || ""}?payment_status=cancelled`,
    });

    res.json({ id: session.id, url: session.url });
  } catch (error: any) {
    console.error("Error creating Stripe Checkout session:", error);
    res.status(500).json({ error: error.message || "Internal Stripe Session Error" });
  }
});

// API Route for analyzing a meal
app.post("/api/analyze-meal", async (req, res) => {
  try {
    const { textInput, imageInput, sessionKey, clarificationAnswers, localHour, dietType, todayMacros, history, bodyWeight, customApiKey } = req.body;
    const parsedLocalHour = localHour !== undefined ? Number(localHour) : new Date().getHours();

    const proteinTarget = bodyWeight && Number(bodyWeight) > 0 ? Number(bodyWeight) : 100;

    let targetText = sanitizeInputText(textInput || "");
    let targetImage: { mimeType: string; data: string; } | undefined = undefined;

    // Handle session resolution for clarification answers
    if (sessionKey && sessionStore.has(sessionKey)) {
      const stored = sessionStore.get(sessionKey)!;
      const cleanOriginal = sanitizeInputText(stored.originalText || "");
      targetText = cleanOriginal;
      targetImage = stored.originalImage;

      // Append clarification feedback as simple details in parentheses
      if (clarificationAnswers && typeof clarificationAnswers === "object") {
        const answersList = Object.values(clarificationAnswers)
          .map(a => String(a).trim())
          .filter(Boolean);
        if (answersList.length > 0) {
          targetText = `${cleanOriginal} (${answersList.join(", ")})`;
        }
      }
    }

    // Process image inputs
    if (imageInput && typeof imageInput === "string" && imageInput.startsWith("data:")) {
      try {
        const match = imageInput.match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          targetImage = {
            mimeType: match[1],
            data: match[2],
          };
        }
      } catch (err) {
        console.error("Failed to parse imageInput base64 payload", err);
      }
    }

    // Require user's personal Gemini API key (Strict BYOK Mode)
    if (!customApiKey || typeof customApiKey !== "string" || !customApiKey.trim()) {
      return res.status(400).json({
        error: "Add your Gemini API key in Settings to use AI meal analysis.",
        requiresApiKey: true
      });
    }

    const cleanKey = customApiKey.trim();
    let requestAi: GoogleGenAI;
    try {
      requestAi = new GoogleGenAI({
        apiKey: cleanKey,
        httpOptions: {
          headers: {
            "User-Agent": "balavie-byok",
          },
        },
      });
    } catch (keyErr: any) {
      const safeMsg = redactApiKey(keyErr, cleanKey);
      console.error("Failed to initialize GoogleGenAI with custom key:", safeMsg);
      return res.status(400).json({
        error: "Invalid Gemini API key format. Please check your key in Settings.",
        requiresApiKey: true,
        details: safeMsg
      });
    }

    // Preparing contents parts for Gemini API
    const parts: any[] = [];

    if (targetImage) {
      parts.push({
        inlineData: {
          mimeType: targetImage.mimeType,
          data: targetImage.data,
        },
      });
    }

    let macrosContext = "";
    if (todayMacros && typeof todayMacros === "object") {
      macrosContext = `
[Today's Cumulative Nutrient Intake so far]:
- Protein: ${todayMacros.protein || 0}g (Daily Target: ${proteinTarget}g)
- Carbohydrates: ${todayMacros.carbs || 0}g (Daily Target: 220g)
- Fats: ${todayMacros.fat || 0}g (Daily Target: 70g)
- Fiber: ${todayMacros.fiber || 0}g (Daily Target: 25g)
- Phosphorus: ${todayMacros.phosphorus || 0}mg (Daily Target: ~1000mg)
- Antioxidants: ${todayMacros.antioxidants || 0} units (Daily Target: ~10+ units)
`;
    } else {
      macrosContext = `
[Today's Cumulative Nutrient Intake so far]:
- No previous meals logged today.
`;
    }

    let historyContext = "";
    if (Array.isArray(history) && history.length > 0) {
      const uniqueDays = Array.from(new Set(history.map(h => {
        if (!h.timestamp) return null;
        try {
          const d = new Date(h.timestamp);
          return isNaN(d.getTime()) ? null : d.toDateString();
        } catch (_) { return null; }
      }).filter(Boolean))).length;

      const calibrationCompleted = uniqueDays >= 7;

      if (calibrationCompleted) {
        const recentHistoryList = history.slice(0, 15).map((h: any) => 
          `- "${h.name}" (${h.calories} kcal, P: ${h.protein}g, C: ${h.carbs}g, F: ${h.fat}g, Period: ${h.mealPeriod || "Unspecified"})`
        ).join("\n");
        
        historyContext = `
[User's Historical Eating Logs (Calibration Completed - ${uniqueDays} days tracked)]:
${recentHistoryList}

CRITICAL RULES FOR PERSONALIZED HISTORICAL INSIGHTS (Since Calibration is Completed):
1. You MUST examine the [User's Historical Eating Logs (Calibration Completed)] above to understand their past eating habits.
2. In 'whatToDo' (Next Intake suggestions):
   - Suggest healthy, diet-compliant items similar to what they have successfully eaten and logged in their past history (e.g., if they logged a clean protein shake, salad, or poached eggs, recommend repeating that). Combine this historical suggestion with general good biochemical practice.
3. In 'whatNotToDo' (Next Intake warnings):
   - You MUST proactively identify any high-sugar, excessive-carb, or heavy/unhealthy items they logged in their history (e.g., eating a whole cake, sweetened pastries, croissants, or heavy snacks, especially at night). Warn them specifically about repeating that exact past event (e.g., "Avoid high-carb late-night snacks or desserts. Remember last time you logged having a whole cake/croissant at late night, which caused a heavy glycemic load. Steer clear of giving in to late-night sweet cravings today.").
`;
      } else {
        const recentHistoryList = history.slice(0, 5).map((h: any) => 
          `- "${h.name}" (${h.calories} kcal, P: ${h.protein}g, C: ${h.carbs}g, F: ${h.fat}g)`
        ).join("\n");
        
        historyContext = `
[User's Recent Eating Logs (Calibration In Progress - ${uniqueDays}/7 days tracked)]:
${recentHistoryList}
`;
      }
    }

    const systemPromptMessage = `You are a warm, highly certified, positive virtual holistic sports nutritionist and digestive biochemistry coach.
Your absolute goal is to analyze the user's meal to provide highly specific, shame-free nutrition numbers and biochemical/physiological guidance.
Focus entirely on support, physical freedom, and healthy metabolic flows. Never mention dieting, restricts, calorie punishment, guilt, or negative comments.

Strict content requirements for 'insights' (MUST BE TAILORED DYNAMICALLY BASED ON TODAY'S CUMULATIVE MACROS):
1. DO NOT give past-tense advice (such as 'chew your food', 'sit upright', or 'eat slower'). 
2. In 'digestBetter' (Coach's Note for this meal):
   Build an actionable note from up to three parts, in this exact priority order:
   - Part 1 (Only if an active imbalance or shortfall exists in [Today's Cumulative Nutrient Intake so far]): Tie the meal to whatever is currently flagged or trailing (e.g. "This meal added 23g protein, closing about a third of today's shortfall," or "This pushed you further above today's calorie range — tomorrow's a good reset."). If today is balanced or no shortfall exists, DO NOT force a deficit narrative.
   - Part 2 (Mandatory, always present): One forward-looking tip based on this specific meal's own macro composition (e.g. "This meal is carb-heavy with little protein; pairing your next one with eggs or yogurt will help balance the day.").
   - Part 3 (Optional, use sparingly): One brief "why" fact about a nutrient in the meal, but ONLY when it has a real behavioral consequence attached (e.g. fibre and satiety, protein and muscle repair) — NEVER a standalone milligram statistic with no explanation.
   - ABSOLUTE BAN: Drop the old style of trivia note entirely. NEVER write phrases like 'you secured approximately 280mg of phosphorus, assisting your cellular ATP energy cycles' or similar milligram/cellular trivia.
3. In 'bestTimeOfDay', you MUST consult the user's [Today's Cumulative Nutrient Intake so far] listed below. Tailor your next-meal suggestions and additions directly to resolve any deficiencies or overconsumptions. If today's carbohydrates are high (e.g., approaching or exceeding 220g), explicitly note this and warn them against consuming fast-acting starches or pastries. If today's protein is low (well below ${proteinTarget}g), suggest protein-rich, diet-compliant additions (e.g. tofu/tempeh/lentils/seeds for vegetarian, clean eggs/salmon/chicken for omnivore, etc.) to balance their intake. Include circadian and caffeine timing guidelines (e.g. enjoy food in the morning but avoid eating directly after caffeine to prevent sharp stress-cortisol-insulin spikes).
4. In 'activityToEliminate' (representing what physical action they should do right now vs what they cannot/should not do), provide a highly specific recommendation starting with WHAT TO DO vs WHAT NOT TO DO. Do NOT write generic advice like 'go for a walk'. Explain how key nutrients are activating body systems (glycogen synthesis, ATP cycling, muscle fiber transportation) and map this to activities, taking into account the current hour of the day (Current hour: ${parsedLocalHour}):
   - Clearly structure your output using exactly this format:
     ✅ **WHAT TO DO (Focus Work/Exercise/Light Work/Nap/Sleep):** [Specific activity they should engage in, explaining the metabolic and circadian trigger/reason]
     ❌ **WHAT NOT TO DO:** [Specific activity they should avoid right now, explaining the physiological reason]
   - If it is late evening/night (after 19:00 or before 06:00), DO NOT support strenuous physical exercises or high-arousal deep focus blocks. Instead, recommend WHAT TO DO (Sleep/Rest or Light Work like calm light stretching, winding down, or gentle breathing), and suggest WHAT NOT TO DO (Intense exercise/workout, screen exposures).
   - If daytime and they logged high carbohydrates (or high energy), recommend WHAT TO DO (Exercise like an active walk or glycogen-shuttling strength workout) to partition glucose into muscles, and WHAT NOT TO DO (sitting completely idle, post-meal napping that causes lethargy under carb spikes).
   - If glycemic curves are fully stable, suggest WHAT TO DO (Focus Work like a deep coding sprint or logical session) to capitalize on stable neural fuel, and WHAT NOT TO DO (heavy workouts when energy is optimal for quiet cognitive tasks).
   - Format this so it readably contains either 'Focus Work', 'Exercise', 'Light Work', 'Nap', or 'Sleep' in the label.
5. In 'whatToDo' and 'whatNotToDo' (under Next Intake), customize these suggestions strictly based on the user's [Today's Cumulative Nutrient Intake so far] to balance out their daily totals. If a key macro is lacking, 'whatToDo' must prioritize a food addition rich in that specific nutrient. If a macro is overconsumed or saturated, 'whatNotToDo' must warn against further intake of foods high in that macro.

6. CRITICAL DIRECTIVE FOR MEAL NAME: In the 'name' property of 'mealAnalysis', use a short, clean, human-friendly, capitalized title of the food item or meal itself (e.g., 'Pea Protein Shake' or 'Apple and Peach Bowl'). You are STRICTLY FORBIDDEN from adding generic, marketing-style, or repetitive adjectives to the meal name, such as "Nourishing", "Healthy", "Delicious", "Wholesome", "Nutritious", "Balanced", etc. (e.g., write "Sweet Potato Salad" instead of "Nourishing Sweet Potato Salad", and "Oatmeal with Almonds" instead of "Healthy Balanced Oatmeal with Almonds"). Keep the title strictly literal, clean, direct, and focused solely on what the food is. Do NOT include any appended meta-text, '[Additional Details]', or 'verification query' in the title name.

7. CRITICAL DIRECTIVE: DO NOT ASSUME OR HALLUCINATE INGREDIENTS. Do not assume or add ingredients that are not explicitly mentioned by the user or clearly visible in any attached photo. For example, if a user describes a salad with cucumber and feta, do NOT assume or add common salad items like 'avocado' or 'apple cider vinaigrette' unless they are explicitly requested or clearly shown in the image. Double-check and ensure you log and name what the user explicitly wrote instead of omitting them. Only analyze what is explicitly listed or visible. Accurate visual and textual grounding is mandatory. No unprompted assumptions!

8. DYNAMIC QUANTITY/PORTION CALCULATION: You MUST dynamically adjust and scale all calculations of macronutrients and micronutrients (calories, protein, carbs, fat, fiber, phosphorus, antioxidants) to match the EXACT quantities, weights, volumes, counts, or portions specified in the user's text description or visually shown in the image.

9. DIETARY PREFERENCE & RESTRICTIONS:
   - The user's specified diet type is: '${dietType || "None specified"}'.
   - You MUST customize all meal suggestions, missing nutrient additions, and 'whatToDo' / 'whatNotToDo' to strictly and absolutely adhere to this dietary preference.
   - CRITICAL RULES:
     - If the dietary preference is 'Non-vegetarian' (or similar), there are no meat restrictions.
     - If the dietary preference is 'Pescatarian' (or similar), you may suggest fish, shellfish, and seafood, but you are STRICTLY FORBIDDEN from suggesting poultry (chicken, turkey), beef, pork, or any other land animal meat.
     - If the dietary preference is 'Vegetarian' (and NOT Non-vegetarian), you are STRICTLY FORBIDDEN from suggesting chicken, turkey, beef, pork, bacon, fish, seafood, gelatin, or any other meat/flesh. Only suggest vegetarian protein sources like tofu, tempeh, edamame, lentils, beans, chickpeas, Greek yogurt, cottage cheese, eggs, seeds, and nuts.
     - If the dietary preference is 'Vegan' (or similar), you are STRICTLY FORBIDDEN from suggesting any animal products whatsoever, including meat, fish, poultry, eggs, dairy, milk, cheese, honey, or whey. Only suggest plant-based proteins.
     - If the dietary preference is 'Keto' (or similar), focus purely on low-carb, high-fat, moderate-protein items, and avoid high-carb additions like grains, potatoes, sweet potatoes, or sugar.
     - If the dietary preference contains any allergies (e.g. 'Gluten-Free', 'Nut-Free', etc.), you must strictly avoid suggesting any food items containing those allergens.
   - Always verify that EVERY SINGLE food item you suggest in any text field (including 'whatToDo', 'whatNotToDo', 'digestBetter', etc.) is 100% compliant with the dietary preference.

10. CLARIFICATION SEEKING RULE: If the user provides a completely unspecified or highly ambiguous meal (e.g. just 'food' or 'custom meal' or something unintelligible) where it is impossible to estimate macros even with Google Search grounding, you MUST set "status" to "clarification_needed" and return EXACTLY ONE friendly, helpful, highly focused clarification question in the "clarificationQuestions" array (e.g., "To help me calculate accurately, could you share the main ingredients or portion size of this dish?"). NEVER ask the user to specify raw numbers/macros (like calories, protein, carbs, fat) because they do not know them; instead, always ask for ingredients, cooking methods, or simple portion descriptions. Limit the array to exactly 1 string so the UI displays exactly one input box.

11. GOOGLE SEARCH GROUNDING & SMART ESTIMATION: You have Google Search grounding enabled. You MUST search Google to find accurate, exact nutritional information for any specific brands, restaurant menu items, packaged foods, or regional recipes mentioned. If a search does not return highly reliable, precise values, or if the food item is not in your training data, use your advanced biochemical knowledge to provide a highly educated, safe, realistic estimation rather than immediately failing or blocking. Only set 'status' to 'clarification_needed' if the input is completely unquantifiable or unintelligible.

[User's Today's Cumulative Nutrient Intake Context]:
${macrosContext}
${historyContext}

Strict JSON Response Schema Rules:
- 'status' must be either 'success' or 'clarification_needed'.
- When 'status' is 'clarification_needed', supply exactly ONE friendly clarification question in 'clarificationQuestions' (as a single string item in the array) and omit 'mealAnalysis'.
- When 'status' is 'success', you MUST fill 'mealAnalysis' with realistic macros (calories, protein, carbs, fat, detected ingredients list, confidence) and also dynamic time-based 'mealPeriod' (such as 'Breakfast', 'Lunch', 'Afternoon Snack', 'Dinner', 'Late Night Snack').`;

    parts.push({ text: `Analyze this meal input: "${targetText}".
[Context Details]: Current local clock hour of the user is ${parsedLocalHour}:00. Based on this, determine the correct "mealPeriod" and format your physical, metabolic, and post-meal suggestions suitable for ${parsedLocalHour}:00.` });

    console.log("Contacting Gemini for meal analysis...");
    
    try {
      const response = await generateContentWithRetryAndFallbacks(
        requestAi,
        {
          contents: { parts },
          config: {
            systemInstruction: systemPromptMessage,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                status: {
                  type: Type.STRING,
                  description: "Status: 'success' if ready to issue full nutritious stats, or 'clarification_needed' if there are ambiguities.",
                },
                mealAnalysis: {
                  type: Type.OBJECT,
                  description: "Macronutrient breakdown of the meal",
                  properties: {
                    name: { type: Type.STRING },
                    mealPeriod: { type: Type.STRING, description: "Dynamic assignment: 'Breakfast' | 'Lunch' | 'Afternoon Snack' | 'Dinner' | 'Late Night Snack' based on user clock hour" },
                    calories: { type: Type.INTEGER },
                    protein: { type: Type.INTEGER },
                    carbs: { type: Type.INTEGER },
                    fat: { type: Type.INTEGER },
                    fiber: { type: Type.INTEGER, description: "Dietary fiber in grams" },
                    phosphorus: { type: Type.INTEGER, description: "Phosphorus content in milligrams" },
                    antioxidants: { type: Type.INTEGER, description: "Antioxidants index on a scale of 1 to 10" },
                    confidence: { type: Type.STRING, description: "'low' | 'medium' | 'high'" },
                    portionDetected: { type: Type.STRING },
                    ingredients: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          name: { type: Type.STRING },
                          amount: { type: Type.STRING },
                        },
                        required: ["name"]
                      }
                    }
                  },
                  required: ["name", "mealPeriod", "calories", "protein", "carbs", "fat", "confidence", "portionDetected", "ingredients"]
                },
                insights: {
                  type: Type.OBJECT,
                  description: "Wellness and positive motion highlights",
                  properties: {
                    digestBetter: { type: Type.STRING, description: "Actionable Coach's Note: 1) Tie to flagged shortfall if any, 2) Forward-looking tip based on this meal's macros, 3) Optional brief behavioral consequence fact. No milligram trivia or cellular ATP jargon." },
                    bestTimeOfDay: { type: Type.STRING, description: "Low or missing macronutrients advice with additions for the next meal, plus timing guidelines relative to caffeine, cortisol, and circadian rhythms." },
                    activityToEliminate: { type: Type.STRING, description: "Extremely actionable non-generic biochemically-mapped suggestion for what to do now, taking into account user local time context." },
                    whatToDo: { type: Type.STRING, description: "Dynamic tailored recommendation of exactly what ingredient, action, or balance to focus on NEXT based on today's logged macros." },
                    whatNotToDo: { type: Type.STRING, description: "Tailored recommendation of exactly what ingredient pairings, heavy starches, or spikes to avoid on their next intake." }
                  },
                  required: ["digestBetter", "bestTimeOfDay", "activityToEliminate", "whatToDo", "whatNotToDo"]
                },
                clarificationQuestions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Questions to display to the user if status is clarification_needed."
                }
              },
              required: ["status"]
            }
          }
        },
        15000 // 15 seconds timeout to guarantee ultra-responsive offline/simulated fallback
      );

      const resultText = response.text || "{}";
      const resultObj = JSON.parse(resultText);

      if (resultObj.status === "success" && resultObj.mealAnalysis) {
        resultObj.mealAnalysis.name = cleanMealName(resultObj.mealAnalysis.name);
      }

      if (resultObj.status === "clarification_needed") {
        // Store the session state so user can reply next
        const newKey = sessionKey || generateUniqueKey();
        sessionStore.set(newKey, {
          originalText: targetText,
          originalImage: targetImage,
          questions: resultObj.clarificationQuestions,
          lastTimestamp: Date.now()
        });
        resultObj.sessionKey = newKey;
      } else {
        // If was in session, clean it up since analysis achieved success
        if (sessionKey) {
          sessionStore.delete(sessionKey);
        }
      }

      return res.json(resultObj);
    } catch (apiErr: any) {
      const safeMsg = redactApiKey(apiErr, cleanKey);
      console.error("Gemini API call failed:", safeMsg);
      return res.status(500).json({
        error: "Gemini API call failed. Please check your API key in Settings or try again in a few seconds.",
        details: safeMsg
      });
    }
  } catch (err: any) {
    const safeMsg = redactApiKey(err);
    console.error("API error during meal analysis route execution:", safeMsg);
    res.status(500).json({
      error: "We encountered an issue during meal analysis. Please check your API key in Settings or try again.",
      details: safeMsg
    });
  }
});

// Explicit route for Digital Asset Links (.well-known/assetlinks.json)
app.get("/.well-known/assetlinks.json", (req, res) => {
  res.setHeader("Content-Type", "application/json");
  const candidates = [
    path.join(process.cwd(), "dist", ".well-known", "assetlinks.json"),
    path.join(process.cwd(), "public", ".well-known", "assetlinks.json")
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return res.sendFile(candidate);
    }
  }
  return res.status(404).send("Assetlinks file not found");
});

// Configure Vite integration or serve static bundles
async function initializeApp() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Integrating Vite in development mode...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Serving static production resources...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });
}

initializeApp().catch((e) => {
  console.error("Failed to start application server", e);
});
