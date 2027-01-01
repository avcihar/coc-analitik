"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  ChevronDown,
  RotateCcw,
  Swords,
  Package,
  CalendarDays,
  Table,
  UserCheck,
  X,
  Info,
  Sparkles,
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ImportedPlayerForOre } from "@/components/player";
import UnitIcon from "@/components/common/UnitIcon";
import { useLanguage } from "@/lib/i18n";
import type { OreKind } from "./ProgressBarWood";
import {
  detectEquipmentRarity,
  computeEquipmentUpgradeCost,
  OreCost,
} from "@/lib/equipmentCosts";
import {
  DEFAULT_LEAGUE_TIER_ID,
  DEFAULT_CW_WARS_MONTHLY,
  MAX_CW_WARS_MONTHLY,
  DEFAULT_CW_WIN_ORE,
  CWL_WAR_COUNT,
  DEFAULT_CWL_WIN_ORE,
  WEEKLY_RAID_MEDALS_ORE,
  computeCraftEventOre,
  computeCwLossOre,
  computeCwlLossOre,
  computeSingleEventOre,
  getStarBonusOreByTh,
} from "@/lib/gemIncomeConfig";
import {
  EventTypeKind,
  SimulationOreSettings,
  simulateAllOreScenarios,
} from "@/lib/oreSimulation";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ============================================================================
// ORE ICONS (Official In-Game Ore Assets)
// ============================================================================

export function ShinyOreIcon({
  className = "w-5 h-5",
  size,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <img
      src="/icons/ores/shiny-ore.png"
      alt=""
      aria-hidden="true"
      style={size ? { width: size, height: size } : undefined}
      className={cn("shrink-0 object-contain select-none", className)}
    />
  );
}

export function GlowyOreIcon({
  className = "w-5 h-5",
  size,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <img
      src="/icons/ores/glowy-ore.png"
      alt=""
      aria-hidden="true"
      style={size ? { width: size, height: size } : undefined}
      className={cn("shrink-0 object-contain select-none", className)}
    />
  );
}

export function StarryOreIcon({
  className = "w-5 h-5",
  size,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <img
      src="/icons/ores/starry-ore.png"
      alt=""
      aria-hidden="true"
      style={size ? { width: size, height: size } : undefined}
      className={cn("shrink-0 object-contain select-none", className)}
    />
  );
}

const ORE_STYLES: Record<OreKind, { textClass: string; pillClass: string }> = {
  shiny: { textClass: "text-sky-400", pillClass: "ui-pill text-sky-400" },
  glowy: { textClass: "text-orange-400", pillClass: "ui-pill text-orange-400" },
  starry: { textClass: "text-amber-400", pillClass: "ui-pill text-amber-400" },
};

function renderOreIcon(type: OreKind, className = "w-4 h-4") {
  if (type === "shiny") return <ShinyOreIcon className={className} />;
  if (type === "glowy") return <GlowyOreIcon className={className} />;
  return <StarryOreIcon className={className} />;
}

function OreBadge({
  type,
  amount,
  suffix,
  className,
}: {
  type: OreKind;
  amount: number | string;
  suffix?: string;
  className?: string;
}) {
  const { fmtNum } = useLanguage();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2 py-0.5 font-sans font-bold text-xs tabular-nums tracking-tight select-none",
        ORE_STYLES[type].pillClass,
        className
      )}
    >
      {renderOreIcon(type, "w-3.5 h-3.5")}
      <span>{typeof amount === "number" ? fmtNum(amount) : amount}</span>
      {suffix && <span className="opacity-80 font-semibold">{suffix}</span>}
    </span>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
  sublabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  sublabel?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 py-2 text-left group"
    >
      <div className="min-w-0">
        <div className="text-sm font-bold text-[var(--ui-text-main)] group-hover:text-[var(--ui-text-gold)] transition-colors">
          {label}
        </div>
        {sublabel && (
          <div className="text-xs text-[var(--ui-text-muted)] mt-0.5">
            {sublabel}
          </div>
        )}
      </div>
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
          checked
            ? "bg-[var(--game-btn-green-mid)] border-[var(--game-btn-green-border)]"
            : "bg-[var(--game-dark-box-dark)] border-[var(--ui-panel-border)]"
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 rounded-full bg-[var(--ui-text-main)] border border-[var(--ui-panel-border)] transition-transform",
            checked ? "translate-x-6" : "translate-x-1"
          )}
        />
      </span>
    </button>
  );
}

// Equipment max level caps by Town Hall (Blacksmith caps, TH8-TH19)
const TH_CAPS: Record<number, { commonMax: number; epicMax: number; legendaryMax: number }> = {
  8:  { commonMax: 9,  epicMax: 12, legendaryMax: 15 },
  9:  { commonMax: 9,  epicMax: 12, legendaryMax: 15 },
  10: { commonMax: 12, epicMax: 15, legendaryMax: 18 },
  11: { commonMax: 12, epicMax: 15, legendaryMax: 18 },
  12: { commonMax: 15, epicMax: 18, legendaryMax: 21 },
  13: { commonMax: 15, epicMax: 18, legendaryMax: 21 },
  14: { commonMax: 18, epicMax: 21, legendaryMax: 24 },
  15: { commonMax: 18, epicMax: 24, legendaryMax: 27 },
  16: { commonMax: 18, epicMax: 27, legendaryMax: 30 },
  17: { commonMax: 18, epicMax: 27, legendaryMax: 30 },
  18: { commonMax: 18, epicMax: 27, legendaryMax: 33 },
  19: { commonMax: 18, epicMax: 27, legendaryMax: 33 },
};

const TH_LEVELS = [19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8];

export default function OreCalculatorView({
  importedPlayer = null,
  onClearImportedPlayer,
}: {
  importedPlayer?: ImportedPlayerForOre | null;
  onClearImportedPlayer?: () => void;
}) {
  const { locale, isTr, t, fmtNum, fmtDec } = useLanguage();

  // Basic Inputs
  const [thLevel, setThLevel] = useState<number>(18);
  const [invShinyInput, setInvShinyInput] = useState<string>("0");
  const [invGlowyInput, setInvGlowyInput] = useState<string>("0");
  const [invStarryInput, setInvStarryInput] = useState<string>("0");
  const [includeRaidMedals, setIncludeRaidMedals] = useState<boolean>(true);

  // Wars
  const [monthlyCwCount, setMonthlyCwCount] = useState<number>(DEFAULT_CW_WARS_MONTHLY);
  const [cwWinCount, setCwWinCount] = useState<number>(DEFAULT_CW_WARS_MONTHLY);
  const [cwWinReward, setCwWinReward] = useState<OreCost>({ ...DEFAULT_CW_WIN_ORE });
  const [participatesCwl, setParticipatesCwl] = useState<boolean>(true);
  const [cwlWinCount, setCwlWinCount] = useState<number>(CWL_WAR_COUNT);
  const [cwlWinReward, setCwlWinReward] = useState<OreCost>({ ...DEFAULT_CWL_WIN_ORE });
  const [showWarRewards, setShowWarRewards] = useState<boolean>(false);

  // Town Hall Custom Dropdown State (themed, no native white OS popup)
  const [thDropdownOpen, setThDropdownOpen] = useState<boolean>(false);
  const thDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!thDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (thDropdownRef.current && !thDropdownRef.current.contains(e.target as Node)) {
        setThDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [thDropdownOpen]);

  // Bi-monthly Events (still every 2 months; ore rewards vary by event type)
  const [eventType, setEventType] = useState<EventTypeKind>("craft");
  const [hasEventPass, setHasEventPass] = useState<boolean>(false);
  const [hasEventMedals, setHasEventMedals] = useState<boolean>(false);
  const [customEventOre, setCustomEventOre] = useState<OreCost>({
    shiny: 5000,
    glowy: 400,
    starry: 20,
  });
  const [includeFutureEpics, setIncludeFutureEpics] = useState<boolean>(false);

  // Collapsible Details (kept closed for a basic, uncluttered layout)
  const [showBreakdown, setShowBreakdown] = useState<boolean>(false);
  const [showEquipmentList, setShowEquipmentList] = useState<boolean>(false);

  // Sync TH level when a player is imported
  useEffect(() => {
    if (importedPlayer?.townHallLevel) {
      setThLevel(Math.min(19, Math.max(8, importedPlayer.townHallLevel)));
    }
  }, [importedPlayer]);

  const currentThCap = TH_CAPS[thLevel] ?? TH_CAPS[18];
  const starBonusOre = useMemo(() => getStarBonusOreByTh(thLevel), [thLevel]);

  const inventory: OreCost = useMemo(
    () => ({
      shiny: Math.max(0, parseInt(invShinyInput, 10) || 0),
      glowy: Math.max(0, parseInt(invGlowyInput, 10) || 0),
      starry: Math.max(0, parseInt(invStarryInput, 10) || 0),
    }),
    [invShinyInput, invGlowyInput, invStarryInput]
  );

  // Compute player's equipment ore deficit
  const activeDeficitAndItems = useMemo(() => {
    const eqSource = importedPlayer?.heroEquipment ?? [];
    if (eqSource.length === 0) {
      return {
        deficit: { shiny: 0, glowy: 0, starry: 0 },
        items: [] as Array<{
          name: string;
          level: number;
          targetLevel: number;
          rarity: "Common" | "Epic" | "Legendary";
          shiny: number;
          glowy: number;
          starry: number;
        }>,
      };
    }

    let totalShiny = 0;
    let totalGlowy = 0;
    let totalStarry = 0;

    const items: Array<{
      name: string;
      level: number;
      targetLevel: number;
      rarity: "Common" | "Epic" | "Legendary";
      shiny: number;
      glowy: number;
      starry: number;
    }> = [];

    for (const eq of eqSource) {
      const rarity = detectEquipmentRarity(eq.maxLevel);
      if (!rarity) continue;
      const capForTh =
        rarity === "Legendary"
          ? currentThCap.legendaryMax
          : rarity === "Epic"
          ? currentThCap.epicMax
          : currentThCap.commonMax;
      const d = computeEquipmentUpgradeCost(rarity, eq.level, capForTh);

      totalShiny += d.shiny;
      totalGlowy += d.glowy;
      totalStarry += d.starry;

      items.push({
        name: eq.name,
        level: eq.level,
        targetLevel: capForTh,
        rarity,
        shiny: d.shiny,
        glowy: d.glowy,
        starry: d.starry,
      });
    }

    // Sort: Legendary -> Epic -> Common, then remaining starry/glowy descending
    const rank = (r: "Common" | "Epic" | "Legendary") =>
      r === "Legendary" ? 2 : r === "Epic" ? 1 : 0;
    items.sort(
      (a, b) => rank(b.rarity) - rank(a.rarity) || b.starry - a.starry || b.glowy - a.glowy
    );

    return {
      deficit: { shiny: totalShiny, glowy: totalGlowy, starry: totalStarry },
      items,
    };
  }, [importedPlayer, currentThCap]);

  const singleEventOre = useMemo(() => {
    if (eventType === "craft") {
      return computeCraftEventOre(thLevel, hasEventPass);
    }
    if (eventType === "custom") {
      return customEventOre;
    }
    return computeSingleEventOre(hasEventPass, hasEventMedals);
  }, [eventType, thLevel, hasEventPass, hasEventMedals, customEventOre]);

  const cwLossReward = useMemo(() => computeCwLossOre(cwWinReward), [cwWinReward]);
  const cwlLossReward = useMemo(() => computeCwlLossOre(cwlWinReward), [cwlWinReward]);

  const monthlyIncome = useMemo(() => {
    const cwWins = Math.min(monthlyCwCount, cwWinCount);
    const cwLosses = Math.max(0, monthlyCwCount - cwWins);
    const cwlWins = participatesCwl ? cwlWinCount : 0;
    const cwlLosses = participatesCwl ? Math.max(0, CWL_WAR_COUNT - cwlWins) : 0;
    // Events are still bi-monthly (0.5 events / month average)
    const eventsPerMonth = 0.5;

    const star: OreCost = {
      shiny: starBonusOre.shiny * 30,
      glowy: starBonusOre.glowy * 30,
      starry: starBonusOre.starry * 30,
    };
    const cw: OreCost = {
      shiny: cwWins * cwWinReward.shiny + cwLosses * cwLossReward.shiny,
      glowy: cwWins * cwWinReward.glowy + cwLosses * cwLossReward.glowy,
      starry: cwWins * cwWinReward.starry + cwLosses * cwLossReward.starry,
    };
    const cwl: OreCost = {
      shiny: cwlWins * cwlWinReward.shiny + cwlLosses * cwlLossReward.shiny,
      glowy: cwlWins * cwlWinReward.glowy + cwlLosses * cwlLossReward.glowy,
      starry: cwlWins * cwlWinReward.starry + cwlLosses * cwlLossReward.starry,
    };
    const raid: OreCost = includeRaidMedals
      ? {
          shiny: 0,
          glowy: Math.round((WEEKLY_RAID_MEDALS_ORE.glowy * 30) / 7),
          starry: Number(((WEEKLY_RAID_MEDALS_ORE.starry * 30) / 7).toFixed(1)),
        }
      : { shiny: 0, glowy: 0, starry: 0 };
    const events: OreCost = {
      shiny: Math.round(singleEventOre.shiny * eventsPerMonth),
      glowy: Math.round(singleEventOre.glowy * eventsPerMonth),
      starry: Math.round(singleEventOre.starry * eventsPerMonth),
    };

    return {
      star,
      cw,
      cwl,
      raid,
      events,
      total: {
        shiny: star.shiny + cw.shiny + cwl.shiny + raid.shiny + events.shiny,
        glowy: star.glowy + cw.glowy + cwl.glowy + raid.glowy + events.glowy,
        starry: Number(
          (star.starry + cw.starry + cwl.starry + raid.starry + events.starry).toFixed(1)
        ),
      },
    };
  }, [
    starBonusOre,
    monthlyCwCount,
    cwWinCount,
    cwWinReward,
    cwLossReward,
    participatesCwl,
    cwlWinCount,
    cwlWinReward,
    cwlLossReward,
    includeRaidMedals,
    singleEventOre,
  ]);

  const simulationSettings: SimulationOreSettings = useMemo(
    () => ({
      townHallLevel: thLevel,
      leagueTierId: DEFAULT_LEAGUE_TIER_ID,
      monthlyCwCount,
      cwWinCount,
      cwWinReward,
      participatesCwl,
      cwlWinCount,
      cwlWinReward,
      includeRaidMedals,
      inventory,
      includeFutureEpics,
      eventType,
      hasEventPass,
      hasEventMedals,
      customEventOre,
    }),
    [
      thLevel,
      monthlyCwCount,
      cwWinCount,
      cwWinReward,
      participatesCwl,
      cwlWinCount,
      cwlWinReward,
      includeRaidMedals,
      inventory,
      includeFutureEpics,
      eventType,
      hasEventPass,
      hasEventMedals,
      customEventOre,
    ]
  );

  const scenarios = useMemo(
    () =>
      simulateAllOreScenarios(
        activeDeficitAndItems.deficit,
        simulationSettings,
        new Date(),
        locale === "tr" ? "tr" : "en"
      ),
    [activeDeficitAndItems.deficit, simulationSettings, locale]
  );

  const est = scenarios.estimated;
  const hasPlayer = Boolean(importedPlayer && activeDeficitAndItems.items.length > 0);

  const handleReset = () => {
    setThLevel(importedPlayer?.townHallLevel ? Math.min(19, Math.max(8, importedPlayer.townHallLevel)) : 18);
    setInvShinyInput("0");
    setInvGlowyInput("0");
    setInvStarryInput("0");
    setIncludeRaidMedals(true);
    setMonthlyCwCount(DEFAULT_CW_WARS_MONTHLY);
    setCwWinCount(DEFAULT_CW_WARS_MONTHLY);
    setCwWinReward({ ...DEFAULT_CW_WIN_ORE });
    setParticipatesCwl(true);
    setCwlWinCount(CWL_WAR_COUNT);
    setCwlWinReward({ ...DEFAULT_CWL_WIN_ORE });
    setEventType("craft");
    setHasEventPass(false);
    setHasEventMedals(false);
    setCustomEventOre({ shiny: 5000, glowy: 400, starry: 20 });
    setIncludeFutureEpics(false);
  };

  const eventTypeOptions: { value: EventTypeKind; label: string }[] = [
    { value: "craft", label: isTr ? "Craft Etkinliği" : "Craft Event" },
    { value: "medal", label: isTr ? "Madalya Etkinliği" : "Medal Event" },
    { value: "custom", label: isTr ? "Özel" : "Custom" },
  ];

  const bottleneckLabel =
    est.bottleneckOre === "starry"
      ? isTr
        ? "Yıldızlı"
        : "Starry"
      : est.bottleneckOre === "glowy"
      ? isTr
        ? "Işıltılı"
        : "Glowy"
      : isTr
      ? "Parlak"
      : "Shiny";

  return (
    <div className="space-y-4">
      {/* 1. Compact Header Strip */}
      <div className="ui-panel p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-extrabold text-[var(--ui-text-main)]">
              {isTr ? "Cevher Hesaplayıcı" : "Ore Calculator"}
            </h2>
            {importedPlayer && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--game-dark-box-dark)] border border-[var(--ui-text-green)]/40 text-[var(--ui-text-green)]">
                <UserCheck className="w-3.5 h-3.5" />
                {importedPlayer.name} ({importedPlayer.tag})
                {onClearImportedPlayer && (
                  <button
                    type="button"
                    onClick={onClearImportedPlayer}
                    className="ml-1 hover:text-[var(--ui-text-main)]"
                    aria-label={isTr ? "Oyuncuyu temizle" : "Clear player"}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--ui-text-muted)] flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 text-sky-400" />
            {isTr
              ? "Günlük yıldız bonusu cevherleri artık lig yerine belediye (TH) seviyesine göre gelir (Kasım 2026 wiki)."
              : "Daily Star Bonus ores now scale by Town Hall level instead of League (Nov 2026 wiki)."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="ui-btn inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold shrink-0 self-start sm:self-center"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {isTr ? "Sıfırla" : "Reset"}
        </button>
      </div>

      {/* 2. Summary KPI Row (3 Basic Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Remaining Deficit */}
        <div className="ui-panel p-4 flex flex-col justify-between gap-2.5">
          <div className="text-xs font-bold uppercase tracking-wide text-[var(--ui-text-muted)]">
            {isTr ? "Kalan Cevher İhtiyacı" : "Remaining Ore Needed"}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <OreBadge type="shiny" amount={est.netNeeded.shiny} />
            <OreBadge type="glowy" amount={est.netNeeded.glowy} />
            <OreBadge type="starry" amount={est.netNeeded.starry} />
          </div>
          <div className="text-[11px] text-[var(--ui-text-muted)]">
            {hasPlayer
              ? isTr
                ? `TH${thLevel} tavanına göre (${activeDeficitAndItems.items.length} ekipman)`
                : `Based on TH${thLevel} caps (${activeDeficitAndItems.items.length} items)`
              : isTr
              ? "Hesaplama için Oyuncu sekmesinden profil ara."
              : "Search a player profile to auto-fill equipment deficit."}
          </div>
        </div>

        {/* Monthly Income */}
        <div className="ui-panel p-4 flex flex-col justify-between gap-2.5">
          <div className="text-xs font-bold uppercase tracking-wide text-[var(--ui-text-muted)]">
            {isTr ? "Aylık Tahmini Gelir" : "Estimated Monthly Income"}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <OreBadge type="shiny" amount={monthlyIncome.total.shiny} />
            <OreBadge type="glowy" amount={monthlyIncome.total.glowy} />
            <OreBadge type="starry" amount={fmtDec(monthlyIncome.total.starry, 1)} />
          </div>
          <div className="text-[11px] text-[var(--ui-text-muted)] tabular-nums">
            {isTr
              ? `Günlük ort: ${fmtNum(Math.round(monthlyIncome.total.shiny / 30))} / ${fmtNum(Math.round(monthlyIncome.total.glowy / 30))} / ${fmtDec(monthlyIncome.total.starry / 30, 1)}`
              : `Daily avg: ${fmtNum(Math.round(monthlyIncome.total.shiny / 30))} / ${fmtNum(Math.round(monthlyIncome.total.glowy / 30))} / ${fmtDec(monthlyIncome.total.starry / 30, 1)}`}
          </div>
        </div>

        {/* Estimated Completion */}
        <div className="ui-panel p-4 flex flex-col justify-between gap-2.5">
          <div className="text-xs font-bold uppercase tracking-wide text-[var(--ui-text-muted)]">
            {isTr ? "Tahmini Tamamlanma" : "Estimated Completion"}
          </div>
          <div>
            <div className="text-lg font-extrabold text-[var(--ui-text-gold)] tabular-nums leading-tight">
              {est.isCompletedToday
                ? isTr
                  ? "Bugün Hazır"
                  : "Complete Today"
                : est.targetDateStr}
            </div>
            {!est.isCompletedToday && (
              <div className="text-xs font-semibold text-[var(--ui-text-main)] mt-0.5 tabular-nums">
                {fmtNum(est.daysToComplete)} {isTr ? "gün" : "days"} ·{" "}
                <span className="text-[var(--ui-text-muted)]">
                  {isTr ? "Darboğaz" : "Bottleneck"}: {bottleneckLabel}
                </span>
              </div>
            )}
          </div>
          {!est.isCompletedToday && (
            <div className="text-[11px] text-[var(--ui-text-muted)] tabular-nums">
              {isTr ? "Aralık" : "Range"}: {fmtNum(scenarios.min.daysToComplete)}–
              {fmtNum(scenarios.max.daysToComplete)} {isTr ? "gün" : "days"}
            </div>
          )}
        </div>
      </div>

      {/* 3. Basic 2-Column Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Column: Core Sources */}
        <div className="ui-panel p-4 space-y-4">
          {/* Town Hall & Daily Star Bonus */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-[var(--ui-text-main)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--ui-text-gold)]" />
                {isTr ? "Belediye & Günlük Yıldız Bonusu" : "Town Hall & Star Bonus"}
              </span>

              {/* Custom Themed Dropdown (matches warm dark-brown Clash palette) */}
              <div ref={thDropdownRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={thDropdownOpen}
                  onClick={() => setThDropdownOpen((o) => !o)}
                  className="ui-well px-3 py-1.5 text-sm font-extrabold text-[var(--ui-text-main)] bg-[var(--game-dark-box-dark)] hover:border-[var(--ui-text-gold)] inline-flex items-center gap-2 min-w-[82px] justify-between transition-colors cursor-pointer"
                >
                  <span>TH{thLevel}</span>
                  <ChevronDown
                    className={cn(
                      "w-3.5 h-3.5 text-[var(--ui-text-muted)] transition-transform",
                      thDropdownOpen && "rotate-180"
                    )}
                  />
                </button>

                {thDropdownOpen && (
                  <div
                    role="listbox"
                    aria-label={isTr ? "Belediye seviyesi seç" : "Select Town Hall level"}
                    className="absolute right-0 mt-1.5 w-36 max-h-60 overflow-y-auto rounded-lg border-2 border-[var(--ui-panel-border)] bg-[#2c1c12] shadow-2xl z-50 p-1 space-y-0.5"
                  >
                    {TH_LEVELS.map((lvl) => {
                      const active = lvl === thLevel;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setThLevel(lvl);
                            setThDropdownOpen(false);
                          }}
                          className={cn(
                            "w-full px-3 py-1.5 rounded text-left text-xs font-extrabold flex items-center justify-between transition-colors cursor-pointer",
                            active
                              ? "bg-[var(--game-btn-gold-mid)] text-[#1c130b]"
                              : "text-[var(--ui-text-main)] hover:bg-[#3e281b]"
                          )}
                        >
                          <span>TH{lvl}</span>
                          <span
                            className={cn(
                              "text-[10px] tabular-nums font-bold",
                              active ? "text-[#1c130b]/80" : "text-[var(--ui-text-muted)]"
                            )}
                          >
                            +{getStarBonusOreByTh(lvl).starry}★
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="ui-well p-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ui-text-muted)]">
                {isTr ? `TH${thLevel} Günlük Ödül:` : `TH${thLevel} Daily Reward:`}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <OreBadge type="shiny" amount={`+${fmtNum(starBonusOre.shiny)}`} />
                <OreBadge type="glowy" amount={`+${fmtNum(starBonusOre.glowy)}`} />
                <OreBadge type="starry" amount={`+${fmtNum(starBonusOre.starry)}`} />
              </div>
            </div>
          </div>

          <hr className="border-[var(--ui-panel-border)]" />

          {/* Current Inventory */}
          <div className="space-y-2">
            <div className="text-sm font-extrabold text-[var(--ui-text-main)] flex items-center gap-2">
              <Package className="w-4 h-4 text-sky-400" />
              {isTr ? "Mevcut Cevher Stoğun" : "Current Ore Inventory"}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="ui-well p-2 flex flex-col gap-1">
                <span className="text-[11px] font-bold text-sky-400 flex items-center gap-1">
                  <ShinyOreIcon className="w-3.5 h-3.5" />
                  {t.ore.shiny}
                </span>
                <input
                  type="number"
                  min={0}
                  value={invShinyInput}
                  onChange={(e) => setInvShinyInput(e.target.value)}
                  className="bg-transparent text-sm font-extrabold text-[var(--ui-text-main)] tabular-nums focus:outline-none w-full"
                />
              </label>
              <label className="ui-well p-2 flex flex-col gap-1">
                <span className="text-[11px] font-bold text-orange-400 flex items-center gap-1">
                  <GlowyOreIcon className="w-3.5 h-3.5" />
                  {t.ore.glowy}
                </span>
                <input
                  type="number"
                  min={0}
                  value={invGlowyInput}
                  onChange={(e) => setInvGlowyInput(e.target.value)}
                  className="bg-transparent text-sm font-extrabold text-[var(--ui-text-main)] tabular-nums focus:outline-none w-full"
                />
              </label>
              <label className="ui-well p-2 flex flex-col gap-1">
                <span className="text-[11px] font-bold text-amber-400 flex items-center gap-1">
                  <StarryOreIcon className="w-3.5 h-3.5" />
                  {t.ore.starry}
                </span>
                <input
                  type="number"
                  min={0}
                  value={invStarryInput}
                  onChange={(e) => setInvStarryInput(e.target.value)}
                  className="bg-transparent text-sm font-extrabold text-[var(--ui-text-main)] tabular-nums focus:outline-none w-full"
                />
              </label>
            </div>
          </div>

          <hr className="border-[var(--ui-panel-border)]" />

          {/* Raid Medals */}
          <ToggleSwitch
            checked={includeRaidMedals}
            onChange={setIncludeRaidMedals}
            label={isTr ? "Baskın Madalyaları" : "Raid Medals"}
            sublabel={
              isTr
                ? `Haftalık +${WEEKLY_RAID_MEDALS_ORE.glowy} Işıltılı, +${WEEKLY_RAID_MEDALS_ORE.starry} Yıldızlı`
                : `Weekly +${WEEKLY_RAID_MEDALS_ORE.glowy} Glowy, +${WEEKLY_RAID_MEDALS_ORE.starry} Starry`
            }
          />
        </div>

        {/* Right Column: Wars & Flexible Events */}
        <div className="ui-panel p-4 space-y-4">
          {/* Wars */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-extrabold text-[var(--ui-text-main)] flex items-center gap-2">
                <Swords className="w-4 h-4 text-orange-400" />
                {isTr ? "Klan Savaşı & CWL" : "Clan War & CWL"}
              </div>
              <button
                type="button"
                onClick={() => setShowWarRewards((v) => !v)}
                className="text-xs font-bold text-[var(--ui-text-muted)] hover:text-[var(--ui-text-gold)] inline-flex items-center gap-1"
              >
                {isTr ? "Ödülleri Düzenle" : "Edit Rewards"}
                <ChevronDown
                  className={cn("w-3.5 h-3.5 transition-transform", showWarRewards && "rotate-180")}
                />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="ui-well p-2.5 flex flex-col gap-1.5">
                <span className="text-[11px] font-bold text-[var(--ui-text-muted)]">
                  {isTr ? "Aylık Savaş" : "Monthly Wars"} (0–{MAX_CW_WARS_MONTHLY})
                </span>
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="number"
                    min={0}
                    max={MAX_CW_WARS_MONTHLY}
                    value={monthlyCwCount}
                    onChange={(e) => {
                      const next = Math.max(0, Math.min(MAX_CW_WARS_MONTHLY, Number(e.target.value) || 0));
                      setMonthlyCwCount(next);
                      if (cwWinCount > next) setCwWinCount(next);
                    }}
                    className="w-12 bg-transparent text-sm font-extrabold text-[var(--ui-text-main)] tabular-nums focus:outline-none"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={isTr ? "Aylık savaşı azalt" : "Decrease monthly wars"}
                      onClick={() => {
                        const next = Math.max(0, monthlyCwCount - 1);
                        setMonthlyCwCount(next);
                        if (cwWinCount > next) setCwWinCount(next);
                      }}
                      className="w-6 h-6 rounded border border-[var(--ui-panel-border)] bg-[var(--game-dark-box-dark)] hover:border-[var(--ui-text-gold)] text-xs font-extrabold text-[var(--ui-text-main)] leading-none flex items-center justify-center transition-colors"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      aria-label={isTr ? "Aylık savaşı artır" : "Increase monthly wars"}
                      onClick={() => setMonthlyCwCount(Math.min(MAX_CW_WARS_MONTHLY, monthlyCwCount + 1))}
                      className="w-6 h-6 rounded border border-[var(--ui-panel-border)] bg-[var(--game-dark-box-dark)] hover:border-[var(--ui-text-gold)] text-xs font-extrabold text-[var(--ui-text-main)] leading-none flex items-center justify-center transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
              <div className="ui-well p-2.5 flex flex-col gap-1.5">
                <span className="text-[11px] font-bold text-[var(--ui-text-muted)]">
                  {isTr ? "Savaş Galibiyeti" : "CW Wins"} (0–{monthlyCwCount})
                </span>
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="number"
                    min={0}
                    max={monthlyCwCount}
                    value={cwWinCount}
                    onChange={(e) =>
                      setCwWinCount(Math.max(0, Math.min(monthlyCwCount, Number(e.target.value) || 0)))
                    }
                    className="w-12 bg-transparent text-sm font-extrabold text-[var(--ui-text-main)] tabular-nums focus:outline-none"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={isTr ? "Galibiyeti azalt" : "Decrease CW wins"}
                      onClick={() => setCwWinCount(Math.max(0, cwWinCount - 1))}
                      className="w-6 h-6 rounded border border-[var(--ui-panel-border)] bg-[var(--game-dark-box-dark)] hover:border-[var(--ui-text-gold)] text-xs font-extrabold text-[var(--ui-text-main)] leading-none flex items-center justify-center transition-colors"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      aria-label={isTr ? "Galibiyeti artır" : "Increase CW wins"}
                      onClick={() => setCwWinCount(Math.min(monthlyCwCount, cwWinCount + 1))}
                      className="w-6 h-6 rounded border border-[var(--ui-panel-border)] bg-[var(--game-dark-box-dark)] hover:border-[var(--ui-text-gold)] text-xs font-extrabold text-[var(--ui-text-main)] leading-none flex items-center justify-center transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex-1">
                <ToggleSwitch
                  checked={participatesCwl}
                  onChange={setParticipatesCwl}
                  label={isTr ? "CWL (7 Savaş)" : "CWL (7 Wars)"}
                />
              </div>
              {participatesCwl && (
                <div className="ui-well px-2.5 py-1 flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-[var(--ui-text-muted)]">
                    {isTr ? "Galibiyet:" : "Wins:"}
                  </span>
                  <button
                    type="button"
                    aria-label={isTr ? "CWL galibiyetini azalt" : "Decrease CWL wins"}
                    onClick={() => setCwlWinCount(Math.max(0, cwlWinCount - 1))}
                    className="w-6 h-6 rounded border border-[var(--ui-panel-border)] bg-[var(--game-dark-box-dark)] hover:border-[var(--ui-text-gold)] text-xs font-extrabold text-[var(--ui-text-main)] leading-none flex items-center justify-center transition-colors"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={CWL_WAR_COUNT}
                    value={cwlWinCount}
                    onChange={(e) =>
                      setCwlWinCount(Math.max(0, Math.min(CWL_WAR_COUNT, Number(e.target.value) || 0)))
                    }
                    className="w-6 bg-transparent text-sm font-extrabold text-[var(--ui-text-main)] tabular-nums text-center focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={isTr ? "CWL galibiyetini artır" : "Increase CWL wins"}
                    onClick={() => setCwlWinCount(Math.min(CWL_WAR_COUNT, cwlWinCount + 1))}
                    className="w-6 h-6 rounded border border-[var(--ui-panel-border)] bg-[var(--game-dark-box-dark)] hover:border-[var(--ui-text-gold)] text-xs font-extrabold text-[var(--ui-text-main)] leading-none flex items-center justify-center transition-colors"
                  >
                    +
                  </button>
                </div>
              )}
            </div>

            {showWarRewards && (
              <div className="ui-well p-3 space-y-2.5 text-xs">
                <div className="font-bold text-[var(--ui-text-muted)]">
                  {isTr ? "Galibiyet Başına Savaş Ödülü (CW)" : "CW Reward per Win"}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(["shiny", "glowy", "starry"] as const).map((k) => (
                    <input
                      key={k}
                      type="number"
                      min={0}
                      value={cwWinReward[k]}
                      onChange={(e) =>
                        setCwWinReward((prev) => ({
                          ...prev,
                          [k]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      aria-label={`CW ${k}`}
                      className="bg-[var(--game-dark-box-dark)] border border-[var(--ui-panel-border)] rounded px-2 py-1 text-xs font-bold text-[var(--ui-text-main)] tabular-nums"
                    />
                  ))}
                </div>
                <div className="font-bold text-[var(--ui-text-muted)] pt-1">
                  {isTr ? "Galibiyet Başına CWL Ödülü" : "CWL Reward per Win"}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(["shiny", "glowy", "starry"] as const).map((k) => (
                    <input
                      key={k}
                      type="number"
                      min={0}
                      value={cwlWinReward[k]}
                      onChange={(e) =>
                        setCwlWinReward((prev) => ({
                          ...prev,
                          [k]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      aria-label={`CWL ${k}`}
                      className="bg-[var(--game-dark-box-dark)] border border-[var(--ui-panel-border)] rounded px-2 py-1 text-xs font-bold text-[var(--ui-text-main)] tabular-nums"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <hr className="border-[var(--ui-panel-border)]" />

          {/* Bi-monthly Events (variable rewards: Craft vs Medal vs Custom) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-sm font-extrabold text-[var(--ui-text-main)] flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[var(--ui-text-gold)]" />
                {isTr ? "Etkinlikler (2 Ayda Bir)" : "Events (Bi-Monthly)"}
              </div>
              <span className="text-[11px] text-[var(--ui-text-muted)]">
                {isTr ? "Miktar etkinliğe göre değişir" : "Ore varies by event type"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {eventTypeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setEventType(opt.value)}
                  className={cn(
                    "px-2 py-1.5 rounded text-xs font-bold border transition-colors",
                    eventType === opt.value
                      ? "bg-[var(--game-btn-gold-mid)] border-[var(--ui-text-gold)] text-[#1c130b]"
                      : "bg-[var(--game-dark-box-dark)] border-[var(--ui-panel-border)] text-[var(--ui-text-muted)] hover:text-[var(--ui-text-main)]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Preview of current event ore reward */}
            <div className="ui-well px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--ui-text-muted)]">
                {isTr ? "Etkinlik Başına:" : "Per Event:"}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <OreBadge type="shiny" amount={`+${fmtNum(singleEventOre.shiny)}`} />
                <OreBadge type="glowy" amount={`+${fmtNum(singleEventOre.glowy)}`} />
                <OreBadge type="starry" amount={`+${fmtNum(singleEventOre.starry)}`} />
              </div>
            </div>

            {eventType === "craft" && (
              <div className="pt-0.5 divide-y divide-[var(--ui-panel-border)]/60">
                <ToggleSwitch
                  checked={hasEventPass}
                  onChange={setHasEventPass}
                  label={isTr ? "Craft Pass" : "Craft Pass"}
                  sublabel={
                    isTr
                      ? "+12.000 Parlak, +600 Işıltılı, +115 Yıldızlı (Aralık 2026 wiki)"
                      : "+12,000 Shiny, +600 Glowy, +115 Starry (Dec 2026 wiki)"
                  }
                />
                <ToggleSwitch
                  checked={includeFutureEpics}
                  onChange={setIncludeFutureEpics}
                  label={isTr ? "Yeni Ekipman Maliyeti Ekle" : "Add Future Equipment Cost"}
                  sublabel={
                    isTr
                      ? "Her 2 ayda bir yeni Destansı (1→27) ekler"
                      : "Adds 1 new Epic (Lv.1→27) every 2 months"
                  }
                />
              </div>
            )}

            {eventType === "medal" && (
              <div className="pt-0.5 divide-y divide-[var(--ui-panel-border)]/60">
                <ToggleSwitch
                  checked={hasEventPass}
                  onChange={setHasEventPass}
                  label={isTr ? "Etkinlik Bileti (Pass)" : "Event Pass"}
                  sublabel="+600 Glowy, +80 Starry"
                />
                <ToggleSwitch
                  checked={hasEventMedals}
                  onChange={setHasEventMedals}
                  label={isTr ? "Madalyadan Ek Cevher" : "Event Medal Ores"}
                  sublabel="+600 Glowy, +80 Starry"
                />
                <ToggleSwitch
                  checked={includeFutureEpics}
                  onChange={setIncludeFutureEpics}
                  label={isTr ? "Yeni Ekipman Maliyeti Ekle" : "Add Future Equipment Cost"}
                  sublabel={
                    isTr
                      ? "Her 2 ayda bir yeni Destansı (1→27) ekler"
                      : "Adds 1 new Epic (Lv.1→27) every 2 months"
                  }
                />
              </div>
            )}

            {eventType === "custom" && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {(["shiny", "glowy", "starry"] as const).map((k) => (
                    <label key={k} className="ui-well p-2 flex flex-col gap-1">
                      <span
                        className={cn(
                          "text-[10px] font-bold flex items-center gap-1",
                          ORE_STYLES[k].textClass
                        )}
                      >
                        {renderOreIcon(k, "w-3 h-3")}
                        {t.ore[k]}
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={customEventOre[k]}
                        onChange={(e) =>
                          setCustomEventOre((prev) => ({
                            ...prev,
                            [k]: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="bg-transparent text-xs font-extrabold text-[var(--ui-text-main)] tabular-nums focus:outline-none w-full"
                      />
                    </label>
                  ))}
                </div>
                <ToggleSwitch
                  checked={includeFutureEpics}
                  onChange={setIncludeFutureEpics}
                  label={isTr ? "Yeni Ekipman Maliyeti Ekle" : "Add Future Equipment Cost"}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Collapsible Income Breakdown */}
      <div className="ui-panel overflow-hidden">
        <button
          type="button"
          onClick={() => setShowBreakdown((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[var(--game-dark-box-dark)]/40 transition-colors"
        >
          <span className="text-sm font-extrabold text-[var(--ui-text-main)] flex items-center gap-2">
            <Table className="w-4 h-4 text-[var(--ui-text-gold)]" />
            {isTr ? "Aylık Gelir Dökümü" : "Monthly Income Breakdown"}
          </span>
          <ChevronDown
            className={cn("w-4 h-4 text-[var(--ui-text-muted)] transition-transform", showBreakdown && "rotate-180")}
          />
        </button>

        {showBreakdown && (
          <div className="px-4 pb-4 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[var(--ui-text-muted)] border-b border-[var(--ui-panel-border)]">
                  <th className="py-2 text-left font-bold">{isTr ? "Kaynak" : "Source"}</th>
                  <th className="py-2 text-right font-bold text-sky-400">{t.ore.shiny}</th>
                  <th className="py-2 text-right font-bold text-orange-400">{t.ore.glowy}</th>
                  <th className="py-2 text-right font-bold text-amber-400">{t.ore.starry}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ui-panel-border)]/50 tabular-nums">
                <tr>
                  <td className="py-2 font-semibold text-[var(--ui-text-main)]">
                    {isTr ? `Yıldız Bonusu (TH${thLevel})` : `Star Bonus (TH${thLevel})`}
                  </td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.star.shiny)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.star.glowy)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.star.starry)}</td>
                </tr>
                <tr>
                  <td className="py-2 font-semibold text-[var(--ui-text-main)]">
                    {isTr ? "Klan Savaşı (CW)" : "Clan Wars (CW)"}
                  </td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.cw.shiny)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.cw.glowy)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.cw.starry)}</td>
                </tr>
                <tr>
                  <td className="py-2 font-semibold text-[var(--ui-text-main)]">CWL</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.cwl.shiny)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.cwl.glowy)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.cwl.starry)}</td>
                </tr>
                <tr>
                  <td className="py-2 font-semibold text-[var(--ui-text-main)]">
                    {isTr ? "Baskın Madalyaları" : "Raid Medals"}
                  </td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.raid.shiny)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.raid.glowy)}</td>
                  <td className="py-2 text-right">{fmtDec(monthlyIncome.raid.starry, 1)}</td>
                </tr>
                <tr>
                  <td className="py-2 font-semibold text-[var(--ui-text-main)]">
                    {isTr ? "Etkinlikler" : "Events"}
                  </td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.events.shiny)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.events.glowy)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.events.starry)}</td>
                </tr>
                <tr className="font-extrabold text-[var(--ui-text-gold)] border-t border-[var(--ui-panel-border)]">
                  <td className="py-2">{isTr ? "Toplam / Ay" : "Total / Month"}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.total.shiny)}</td>
                  <td className="py-2 text-right">{fmtNum(monthlyIncome.total.glowy)}</td>
                  <td className="py-2 text-right">{fmtDec(monthlyIncome.total.starry, 1)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. Collapsible Equipment Breakdown */}
      {hasPlayer && (
        <div className="ui-panel overflow-hidden">
          <button
            type="button"
            onClick={() => setShowEquipmentList((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[var(--game-dark-box-dark)]/40 transition-colors"
          >
            <span className="text-sm font-extrabold text-[var(--ui-text-main)]">
              {isTr
                ? `Ekipman Listesi (${activeDeficitAndItems.items.length})`
                : `Equipment List (${activeDeficitAndItems.items.length})`}
            </span>
            <ChevronDown
              className={cn(
                "w-4 h-4 text-[var(--ui-text-muted)] transition-transform",
                showEquipmentList && "rotate-180"
              )}
            />
          </button>

          {showEquipmentList && (
            <div className="p-4 pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {activeDeficitAndItems.items.map((item) => {
                const isLegendary = item.rarity === "Legendary";
                const isEpic = item.rarity === "Epic";
                const isItemMaxed = item.level >= item.targetLevel;
                return (
                  <div
                    key={item.name}
                    className={cn(
                      "ui-well p-3 flex flex-col justify-between gap-2",
                      isLegendary
                        ? "border-sky-400"
                        : isEpic && "border-[var(--ui-text-gold)]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <UnitIcon
                          name={item.name}
                          size="xs"
                          isEpic={isEpic || isLegendary}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--ui-text-main)] truncate">
                            {item.name}
                          </div>
                          <span
                            className={cn(
                              "inline-block text-[10px] font-bold px-1.5 py-0.5 mt-0.5 rounded",
                              isLegendary
                                ? "bg-sky-500/20 text-sky-300 border border-sky-400/40"
                                : isEpic
                                ? ORE_STYLES.starry.pillClass
                                : ORE_STYLES.shiny.pillClass
                            )}
                          >
                            {isLegendary
                              ? isTr
                                ? "Efsanevi"
                                : "Legendary"
                              : isEpic
                              ? t.ore.epicRarity
                              : t.ore.commonRarity}
                          </span>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "ui-pill text-[11px] font-bold px-2 py-0.5 shrink-0 tabular-nums",
                          isItemMaxed
                            ? "text-[var(--ui-text-green)]"
                            : isLegendary
                            ? "text-sky-300"
                            : isEpic
                            ? "text-amber-400"
                            : "text-[var(--ui-text-muted)]"
                        )}
                      >
                        Lv.{item.level} → {item.targetLevel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[var(--ui-panel-border)] flex-wrap">
                      <OreBadge type="shiny" amount={item.shiny} />
                      <OreBadge type="glowy" amount={item.glowy} />
                      {isEpic || isLegendary ? (
                        <OreBadge type="starry" amount={item.starry} />
                      ) : (
                        <span className="text-xs font-semibold text-[var(--ui-text-muted)] px-1.5">
                          —
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
