import type { DifficultyProfileId } from "./difficulty";
import { FACE_BUTTON_ICONS } from "../systems/input";

export type TutorialStepId =
  | "welcome"
  | "interface"
  | "exploration"
  | "combat"
  | "growth";

export type TipCategory =
  | "controls"
  | "combat"
  | "exploration"
  | "party"
  | "advanced";

export type ControlActionId =
  | "move"
  | "interact"
  | "menu"
  | "tips"
  | "map"
  | "equipment"
  | "journal"
  | "codex"
  | "achievements"
  | "gathering"
  | "crafting"
  | "party"
  | "mount"
  | "battleNavigate"
  | "battleConfirm"
  | "battleCancel";

export interface ControlGuidance {
  id: ControlActionId;
  label: string;
  keyboard: string;
  pointer: string;
  gamepad: string;
  touch: string;
}

export interface TutorialStep {
  id: TutorialStepId;
  title: string;
  summary: string;
  details: readonly string[];
  controls: readonly ControlActionId[];
}

export type TipUnlock =
  | { type: "newGamePlus" }
  | { type: "always" }
  | { type: "level"; minimum: number }
  | { type: "companion" }
  | { type: "mount" }
  | { type: "nautical" }
  | { type: "dungeon" }
  | { type: "skillCheck" }
  | { type: "trap" }
  | { type: "feature"; featureId: FeatureId }
  | { type: "difficulty"; profileIds: readonly DifficultyProfileId[] };

export interface TipDefinition {
  id: string;
  category: TipCategory;
  title: string;
  body: string;
  controls?: readonly ControlActionId[];
  unlock: TipUnlock;
}

export const TIP_CATEGORY_LABELS: Record<TipCategory, string> = {
  controls: "Controls",
  combat: "Combat",
  exploration: "Explore",
  party: "Party",
  advanced: "Advanced",
};

export const TIP_CATEGORIES: readonly TipCategory[] = [
  "controls",
  "combat",
  "exploration",
  "party",
  "advanced",
];

export const CONTROL_GUIDANCE: Record<ControlActionId, ControlGuidance> = {
  move: {
    id: "move",
    label: "Move",
    keyboard: "W A S D",
    pointer: "Keyboard movement",
    gamepad: "Left stick / D-pad",
    touch: "Directional pad",
  },
  interact: {
    id: "interact",
    label: "Interact / confirm",
    keyboard: "Space",
    pointer: "Select the highlighted action",
    gamepad: `${FACE_BUTTON_ICONS.down} / ${FACE_BUTTON_ICONS.left}`,
    touch: "A or tap the prompt",
  },
  menu: {
    id: "menu",
    label: "Open / close menu",
    keyboard: "Esc",
    pointer: "Use menu buttons",
    gamepad: `Menu / ${FACE_BUTTON_ICONS.up}`,
    touch: "MENU",
  },
  tips: {
    id: "tips",
    label: "Open Tips",
    keyboard: "F1",
    pointer: "Esc menu > Tips",
    gamepad: "View",
    touch: "TIPS",
  },
  map: {
    id: "map",
    label: "World / city map",
    keyboard: "M",
    pointer: "Map controls",
    gamepad: "Left bumper",
    touch: "MENU, then Map",
  },
  equipment: {
    id: "equipment",
    label: "Hero gear",
    keyboard: "E",
    pointer: "Equipment controls",
    gamepad: "Menu, then Equipment",
    touch: "MENU, then Equipment",
  },
  journal: {
    id: "journal",
    label: "Quest journal",
    keyboard: "Q",
    pointer: "Esc menu > Quest Journal",
    gamepad: "Right bumper",
    touch: "MENU, then Journal",
  },
  codex: {
    id: "codex",
    label: "Codex",
    keyboard: "C",
    pointer: "Codex controls",
    gamepad: "Menu, then Codex",
    touch: "MENU, then Codex",
  },
  achievements: {
    id: "achievements",
    label: "Achievements and titles",
    keyboard: "Y",
    pointer: "Esc menu > Achievements",
    gamepad: "Menu, then Achievements",
    touch: "MENU, then Achievements",
  },
  gathering: {
    id: "gathering",
    label: "Gathering record",
    keyboard: "K",
    pointer: "Esc menu > Gathering",
    gamepad: "Menu, then Gathering",
    touch: "MENU, then Gathering",
  },
  crafting: {
    id: "crafting",
    label: "Crafting",
    keyboard: "V",
    pointer: "Esc menu > Crafting",
    gamepad: "Menu, then Crafting",
    touch: "MENU, then Crafting",
  },
  party: {
    id: "party",
    label: "Party management",
    keyboard: "P",
    pointer: "Party controls",
    gamepad: "Left trigger",
    touch: "PARTY",
  },
  mount: {
    id: "mount",
    label: "Mount / dismount",
    keyboard: "T",
    pointer: "Mount controls",
    gamepad: "Right trigger",
    touch: "MENU, then Mount",
  },
  battleNavigate: {
    id: "battleNavigate",
    label: "Choose action / target",
    keyboard: "WASD / arrows",
    pointer: "Select an action or target",
    gamepad: "D-pad / left stick",
    touch: "Directional pad or tap",
  },
  battleConfirm: {
    id: "battleConfirm",
    label: "Confirm target",
    keyboard: "Enter / Space",
    pointer: "Select the target",
    gamepad: FACE_BUTTON_ICONS.down,
    touch: "A or tap",
  },
  battleCancel: {
    id: "battleCancel",
    label: "Cancel targeting",
    keyboard: "Esc",
    pointer: "Choose another action",
    gamepad: FACE_BUTTON_ICONS.right,
    touch: "B",
  },
};

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: "welcome",
    title: "Welcome to 2D&D",
    summary: "Explore the world, meet its people, and grow into a full adventuring party.",
    details: [
      "Move one tile at a time. Action prompts appear only when something nearby can be used.",
      "Open Tips whenever you need a reminder; new advanced advice appears as your journey grows.",
    ],
    controls: ["move", "interact", "menu", "tips"],
  },
  {
    id: "interface",
    title: "Read the Adventure",
    summary: "The upper-left HUD tracks HP, MP, experience, gold, and level.",
    details: [
      "HP keeps you standing. MP powers spells. Experience advances your level after a rest.",
      "Temporary messages and context prompts explain rewards, hazards, entrances, and nearby actions.",
    ],
    controls: ["equipment", "journal", "codex"],
  },
  {
    id: "exploration",
    title: "Explore with Purpose",
    summary: "Use the map and journal to plan routes through cities, wilderness, and dungeons.",
    details: [
      "Fog clears as you travel. Cities unlock fast travel after discovery.",
      "Talk to marked NPCs, inspect suspicious places, and use Space when an action prompt appears.",
    ],
    controls: ["map", "journal", "interact"],
  },
  {
    id: "combat",
    title: "Combat Basics",
    summary: "Choose an action and target in initiative order.",
    details: [
      "d20 vs Armor Class: natural 20 is critical; natural 1 misses.",
      "Defend protects. Spells use MP; items are limited.",
      "Standard is unlimited. Settings > Battle Timing is optional.",
    ],
    controls: ["battleNavigate", "battleConfirm", "battleCancel"],
  },
  {
    id: "growth",
    title: "Build Your Strategy",
    summary: "Quests unlock companions, routes, equipment, mounts, and harder challenges.",
    details: [
      "New journals, records, crafting disciplines, and party controls appear after you discover them.",
      "Reopen this tutorial or browse progression-aware Tips from the Esc menu at any time.",
    ],
    controls: ["party", "mount", "tips"],
  },
];

export const TIPS: readonly TipDefinition[] = [
  {
    id: "newGamePlusCycle", category: "advanced", title: "An independent New Game+ road",
    body: "Carry your hero, gear, party and learned records; replay the seven chapters and real Elowen return. "
      + "The completed manual source stays safe while Autosave tracks this run. Cycle scaling saturates at cycle 5; "
      + "NG+ supports 99 cycles. Unique permanent grants never repeat. Echo events and post-game trial are optional. "
      + "A serviceable boat can find secret Starfall Atoll; its shore never opens a campaign gate.",
    unlock: { type: "newGamePlus" },
  },
  {
    id: "epicRanks", category: "advanced", title: "Epic Roadwarden ranks",
    body: "After applied total 20 in NG+, rested XP advances ten shared-engine epic ranks, not base or prestige ranks. "
      + "Each gives d8/CON HP and normal shared INT MP. ASIs give two points at 22, 26 and 30; scores cap at 30. "
      + "Resolve, Focus and Edge grant once at ranks 1, 5 and 9. Frozen rolls/rest credits survive reload. "
      + "Total cap 30; proficiency uses total level once. No extra action or starting boosts.",
    controls: ["equipment"], unlock: { type: "newGamePlus" },
  },
  {
    id: "exploration.minigames", category: "exploration",
    title: "Tavern and festival games",
    body: "Use marked city venues for Crown & Bones, class-neutral archery, and Harbor Regatta. The Esc menu keeps instructions and personal records. Stakes are capped in-game gold only; abandoning forfeits the entry, and reloading resumes the same challenge. Archery and regatta offer free practice with no rewards.",
    controls: ["interact", "move", "menu"],
    unlock: { type: "feature", featureId: "minigames" },
  },
  {
    id: "advanced.devotion", category: "advanced",
    title: "A freely chosen thread",
    body: "Approach a marked Unfinished Constellation site to browse three original fictional figures, remain unaffiliated, or take an optional rite. Confirming a switch or renunciation resets devotion to 0 and clears the temple blessing. Completed sources stay consumed and never award devotion again. Alignment, reputation and the campaign are unchanged. Every visitor gets the same small blessing through normal combat turns. The Esc menu opens Devotion after the first visit.",
    controls: ["interact", "menu"],
    unlock: { type: "feature", featureId: "devotionProfile" },
  },
  {
    id: "advanced.prestige",
    category: "advanced",
    title: "Optional prestige paths",
    body: "At applied total level 6, the character sheet lists six optional five-rank paths."
      + " Meet class, score and world entry conditions, then spend one rested level per rank."
      + " Preview the full table and the base features you delay. All ranks share total cap 20,"
      + " MP, proficiency, ASIs and action economy. Later social changes never remove earned ranks."
      + " No affiliation or prestige path is required to finish the campaign.",
    controls: ["equipment"],
    unlock: { type: "feature", featureId: "prestige" },
  },
  {
    id: "controls.context",
    category: "controls",
    title: "Context actions",
    body: "Use Space when a prompt appears to talk, enter, open, inspect, or disarm. Prompts are contextual, so Space never needs a long command list.",
    controls: ["interact"],
    unlock: { type: "always" },
  },
  {
    id: "controls.shortcuts",
    category: "controls",
    title: "Useful shortcuts",
    body: "The map, equipment, menu, and Tips are always available. New shortcuts and menu entries appear only after their systems are discovered.",
    controls: ["map", "equipment", "journal", "codex", "achievements", "gathering", "crafting", "party", "mount", "menu", "tips"],
    unlock: { type: "always" },
  },
  {
    id: "controls.difficulty",
    category: "controls",
    title: "Campaign rules",
    body: "Choose Story, Standard, Veteran, Legendary, or bounded Custom rules during appearance creation. Settings and the character sheet show all effects and achievement eligibility. Standard keeps the original mechanics; accessibility and dice presentation are independent.",
    controls: ["menu", "equipment"],
    unlock: { type: "always" },
  },
  {
    id: "combat.storyRules",
    category: "combat",
    title: "Story assistance",
    body: "Gentler enemies target healthier party members, exploration checks gain assistance, and defeat keeps gold and XP with full recovery. Fixed check outcomes still cannot be rerolled, and normal action economy still applies.",
    unlock: { type: "difficulty", profileIds: ["story"] },
  },
  {
    id: "combat.veteranRules",
    category: "combat",
    title: "Tactical preparation",
    body: "Stronger enemies focus vulnerable party members and use abilities more often. Protect injured allies, clear formations, manage MP, and plan recovery. Campaign entrances and required objectives never become difficulty gates.",
    unlock: { type: "difficulty", profileIds: ["veteran", "legendary"] },
  },
  {
    id: "combat.legendaryRules",
    category: "combat",
    title: "Legendary stakes",
    body: "Relentless enemies prioritize the party member with the lowest HP. Keep healing and defensive gambits ready, use elemental knowledge, and preserve recovery funds. Preset campaign challenges require unchanged, natural non-debug progress.",
    unlock: { type: "difficulty", profileIds: ["legendary"] },
  },
  {
    id: "combat.customRules",
    category: "combat",
    title: "Bounded Custom effects",
    body: "Custom begins from Standard and exposes bounded HP, damage, tactics, pressure, checks, defeat, recovery, economy, and optional timer suggestions. Read every effect before applying. General achievements remain available; Custom never claims preset challenge credit.",
    unlock: { type: "difficulty", profileIds: ["custom"] },
  },
  {
    id: "progression.achievements",
    category: "controls",
    title: "Achievements and titles",
    body: "Achievements reward durable gameplay milestones with points and presentation-only titles. Hidden entries reveal themselves when completed.",
    controls: ["achievements"],
    unlock: { type: "feature", featureId: "achievements" },
  },
  {
    id: "combat.turns",
    category: "combat",
    title: "Turn order and defense",
    body: "Initiative interleaves heroes and monsters. Defend lasts until that actor's next turn and helps against every attack in between.",
    controls: ["battleNavigate", "battleConfirm"],
    unlock: { type: "always" },
  },
  {
    id: "combat.resources",
    category: "combat",
    title: "Protect your resources",
    body: "Spells spend MP and consumables leave inventory only after a valid action is confirmed. Bonus actions can be followed by one main action.",
    unlock: { type: "always" },
  },
  {
    id: "combat.timing",
    category: "combat",
    title: "Timed decisions",
    body: "Standard is unlimited. Settings > Battle Timing sets 15-90s turns. Timeout: Defend. Bonus actions keep time. Esc/B pauses the log; Enter/A resumes.",
    unlock: { type: "always" },
  },
  {
    id: "combat.elements",
    category: "combat",
    title: "Physical and elemental scouting",
    body: "Weapons deal Bludgeoning, Slashing or Piercing. Weaknesses double damage, resistances halve it, and immunity prevents it. Armor adds matching physical resistance independently of AC; check its gear description. While selecting a physical target, Aim parts or Up/Down opens eligible humanoid/Large+ parts with shared HP, accuracy tradeoffs and temporary effects. Confirm still attacks the whole target. Observations enter the Codex; pure magic keeps its own elements.",
    unlock: { type: "level", minimum: 2 },
  },
  {
    id: "exploration.fog",
    category: "exploration",
    title: "Fog and discovery",
    body: "Travel reveals the map. Discovering a city enables it as a future fast-travel destination.",
    controls: ["move", "map"],
    unlock: { type: "always" },
  },
  {
    id: "exploration.checks",
    category: "exploration",
    title: "Ability checks",
    body: "Dexterity handles hazards and locks, Wisdom finds secrets, Intelligence reads unusual mechanisms, and Charisma shapes negotiations.",
    unlock: { type: "skillCheck" },
  },
  {
    id: "exploration.dungeons",
    category: "exploration",
    title: "Dungeon preparation",
    body: "Dungeons have persistent fog, multiple floors, unique encounters, and safe transition tiles. Rest and stock supplies before descending.",
    unlock: { type: "dungeon" },
  },
  {
    id: "exploration.gathering",
    category: "exploration",
    title: "Fishing, mining, and foraging",
    body: "Use Space beside water, stone, or useful growth. Each discipline has a different readable challenge; reduced motion changes timing into deliberate steps without changing rewards.",
    controls: ["interact", "gathering"],
    unlock: { type: "feature", featureId: "gathering" },
  },
  {
    id: "exploration.crafting",
    category: "exploration",
    title: "Recipes and field crafting",
    body: "Press V or choose Crafting from the Esc or Party & Inventory menus. Recipes consume only the selected hero or companion bag, show exact owned counts, and never fail randomly.",
    controls: ["crafting", "party"],
    unlock: { type: "feature", featureId: "crafting" },
  },
  {
    id: "advanced.crafting",
    category: "advanced",
    title: "Discovery, batches, and upgrades",
    body: "Exploration, gathering, quests, shops, NPCs, readable lore, Codex records, and World Events reveal recipes. Forge upgrades preserve equipped links and rare recipes remain optional.",
    controls: ["crafting"],
    unlock: { type: "level", minimum: 3 },
  },
  {
    id: "party.recruitment",
    category: "party",
    title: "Recruiting allies",
    body: "Companions join through quests. Up to three active allies follow the hero and enter battle with their own resources and equipment.",
    unlock: { type: "companion" },
  },
  {
    id: "party.gambits",
    category: "party",
    title: "Manual turns and gambits",
    body: "Set each companion to manual control or ranked gambits. The first valid rule acts; invalid rules safely fall through.",
    controls: ["party"],
    unlock: { type: "companion" },
  },
  {
    id: "advanced.formation",
    category: "advanced",
    title: "Break enemy formations",
    body: "Melee attacks must clear living front-row enemies before protected back-row targets. Ranged attacks and spells bypass that protection.",
    unlock: { type: "level", minimum: 3 },
  },
  {
    id: "advanced.mounts",
    category: "advanced",
    title: "Mount advantages",
    body: "Mounts change travel speed, encounter rates, and terrain access. Dismount when a route or interaction requires it.",
    controls: ["mount"],
    unlock: { type: "mount" },
  },
  {
    id: "advanced.nautical",
    category: "advanced",
    title: "Ports, routes, and sailing",
    body: "Visiting a harbor reveals merchant routes. Complete The Tideglass Charter to acquire a boat, use contextual Space prompts to embark or land, and consult the world map for known ports, sea zones, and island routes.",
    controls: ["interact", "map"],
    unlock: { type: "nautical" },
  },
  {
    id: "advanced.traps",
    category: "advanced",
    title: "Detected traps",
    body: "A detected trap blocks movement until disarmed. Trap Kits, talents, and Adventurer guidance improve your odds; failed outcomes persist.",
    controls: ["interact"],
    unlock: { type: "trap" },
  },
];
import type { FeatureId } from "./featureDiscovery";
