/**
 * NPC data definitions — visual templates, jobs, dialogues, and city assignments.
 *
 * NPCs come in three age groups (child, male adult, female adult) with 5 visual
 * templates each.  Every NPC has a job that determines its appearance accent
 * colour and idle behaviour.  Hair, dress, and skin colour variations are
 * randomised per-instance to make each city feel populated and unique.
 */

import type { QuestNpcId } from "./quests";

// ── Visual template types ──

export type NpcAgeGroup = "child" | "male" | "female";

export interface NpcTemplate {
  id: string;
  ageGroup: NpcAgeGroup;
  /** Label shown in dialogue header. */
  label: string;
  /** Base body colour (can be overridden per-instance by dress colour). */
  bodyColor: number;
  /** Sprite height scale relative to adult (children are shorter). */
  heightScale: number;
}

export const NPC_TEMPLATES: NpcTemplate[] = [
  // ── Children (5) ──
  { id: "child_boy1",  ageGroup: "child",  label: "Boy",         bodyColor: 0x42a5f5, heightScale: 0.7 },
  { id: "child_boy2",  ageGroup: "child",  label: "Boy",         bodyColor: 0x66bb6a, heightScale: 0.7 },
  { id: "child_girl1", ageGroup: "child",  label: "Girl",        bodyColor: 0xef5350, heightScale: 0.7 },
  { id: "child_girl2", ageGroup: "child",  label: "Girl",        bodyColor: 0xab47bc, heightScale: 0.7 },
  { id: "child_kid",   ageGroup: "child",  label: "Kid",         bodyColor: 0xffa726, heightScale: 0.7 },

  // ── Male adults (5) ──
  { id: "male_tall",   ageGroup: "male",   label: "Man",         bodyColor: 0x5c6bc0, heightScale: 1.0 },
  { id: "male_stout",  ageGroup: "male",   label: "Man",         bodyColor: 0x8d6e63, heightScale: 1.0 },
  { id: "male_thin",   ageGroup: "male",   label: "Man",         bodyColor: 0x78909c, heightScale: 1.0 },
  { id: "male_elder",  ageGroup: "male",   label: "Old Man",     bodyColor: 0x607d8b, heightScale: 1.0 },
  { id: "male_young",  ageGroup: "male",   label: "Young Man",   bodyColor: 0x26a69a, heightScale: 1.0 },

  // ── Female adults (5) ──
  { id: "female_tall",  ageGroup: "female", label: "Woman",       bodyColor: 0xec407a, heightScale: 1.0 },
  { id: "female_stout", ageGroup: "female", label: "Woman",       bodyColor: 0x7e57c2, heightScale: 1.0 },
  { id: "female_thin",  ageGroup: "female", label: "Woman",       bodyColor: 0x29b6f6, heightScale: 1.0 },
  { id: "female_elder", ageGroup: "female", label: "Old Woman",   bodyColor: 0x8d6e63, heightScale: 1.0 },
  { id: "female_young", ageGroup: "female", label: "Young Woman", bodyColor: 0x26c6da, heightScale: 1.0 },

  // ── Guards (2) ──
  { id: "guard_male",   ageGroup: "male",   label: "Guard",       bodyColor: 0x546e7a, heightScale: 1.0 },
  { id: "guard_female", ageGroup: "female", label: "Guard",       bodyColor: 0x546e7a, heightScale: 1.0 },
];

// ── Jobs ──

export type NpcJob =
  | "blacksmith"
  | "innkeeper"
  | "farmer"
  | "merchant"
  | "cook"
  | "villager"
  | "guard"
  | "stablemaster";

/** Accent colour applied to the NPC's apron / accessory based on job. */
export const JOB_ACCENT_COLORS: Record<NpcJob, number> = {
  blacksmith: 0x37474f,
  innkeeper: 0x6d4c41,
  farmer: 0x558b2f,
  merchant: 0xf9a825,
  cook: 0xfafafa,
  villager: 0x90a4ae,
  guard: 0x455a64,
  stablemaster: 0x795548,
};

// ── Skin / Hair / Dress colour palettes ──

export const NPC_SKIN_COLORS: number[] = [
  0xffccbc, // light
  0xd7a97c, // tan
  0xc68642, // medium
  0x8d6e63, // dark
  0x5d4037, // deep
];

export const NPC_HAIR_COLORS: number[] = [
  0x1a1a1a, // black
  0x5d4037, // brown
  0xffd54f, // blonde
  0xb71c1c, // red
  0xeeeeee, // white
  0x1565c0, // blue
];

export const NPC_DRESS_COLORS: number[] = [
  0x42a5f5, // blue
  0x66bb6a, // green
  0xef5350, // red
  0xffa726, // orange
  0xab47bc, // purple
  0x78909c, // grey
  0xfdd835, // yellow
  0x26a69a, // teal
];

// ── Dialogue pools ──

/** Generic phrases for regular villager NPCs. */
export const VILLAGER_DIALOGUES: string[] = [
  "Morning! Or is it afternoon already? The bells used to tell us.",
  "If you're heading out past the walls, go before dusk. Things get bolder in the dark.",
  "My cousin swears there's a chest in the northern ruins. He also swears he can talk to geese.",
  "The inn does a stew that'll put you back on your feet. Tell them I sent you. They won't care, but still.",
  "Shops close their shutters when the weather turns. Stock up while the sun's out.",
  "Dungeons aren't caves, friend. Caves don't fight back. Bring potions.",
  "The smith's been busy lately. Everyone wants a blade they can trust.",
  "Born here, raised here, probably buried here. Not a bad place for any of it.",
  "Heard howling again last night. Closer than the night before.",
  "Oh, a new face! We don't get many travellers who look like they mean it.",
  "Mind the roads. The old waystones used to keep the worst away. Now? Who knows.",
  "My grandmother said the cities once made promises to each other. Nobody remembers the words.",
  "You've got that look. Like you're about to walk somewhere dangerous on purpose.",
  "We could use rain. The fields are cracking and so is my patience.",
  "Ever wonder what's past the mountains? I do. Then I make supper and stop wondering.",
  "Monsters are restless. Even the goblins seem nervous, and that's saying something.",
  "Rest when you can. Heroes who skip sleep end up as cautionary tales.",
  "Draw from the well if you're thirsty. Best water for three valleys.",
  "Folks say a quiet bell is a bad omen. Ours hasn't rung in years.",
  "Careful with that sword. I just swept here.",
]

/** Dialogue lines for shopkeeper NPCs, keyed by shop type. */
export const SHOPKEEPER_DIALOGUES: Record<string, string[]> = {
  weapon: [
    "Need an edge? Pick it up, feel the balance. Steel tells you if it likes you.",
    "Every blade here has been tested. Some of them on my brother-in-law, by accident.",
    "Swords, axes, bows. Tell me what you're fighting and I'll tell you what you need.",
    "Don't buy the shiny one because it's shiny. Buy the one that won't break.",
  ],
  armor: [
    "Armour's only good if it fits. Come here, let's take a look at you.",
    "A shield's the friend who always shows up. Treat it well.",
    "Plate's heavy, leather's quiet. Choose what kind of hero you want to be.",
    "I've patched more dents from goblin clubs this month than in all of last year.",
  ],
  magic: [
    "Potions on the left, ethers on the right. The bubbling one is not for sale.",
    "Feeling drained? An ether will set your mind right.",
    "My remedies work. Mostly. Every time I've tried them, anyway.",
    "Mind the shelves. Some of these bottles are older than the town.",
  ],
  general: [
    "Rope, rations, potions. The boring things that keep you alive.",
    "Heading out? Let's make sure you're not coming back on a stretcher.",
    "If I don't have it, you probably don't need it. Probably.",
    "Smart heroes shop before the dungeon, not after.",
  ],
  inn: [
    "Rough road? There's a warm bed upstairs and soup on the fire.",
    "You look like you've been carrying the world. Put it down for a night.",
    "Rooms are clean, the blankets are thick, and the ghost is mostly polite.",
    "Sleep here and you'll wake up feeling like yourself again.",
  ],
  bank: [
    "Your gold's safe with us. Safer than in your boots, anyway.",
    "Deposit, withdraw, or just admire the vault. All welcome.",
    "Interest builds while you're out saving the world. Fair trade, I think.",
    "Counting coins is quiet work. I like quiet work.",
  ],
  stable: [
    "Looking for a mount? This one bites, that one doesn't. Choose wisely.",
    "A good horse gets you there before the trouble does.",
    "Feed them, talk to them, and they'll carry you anywhere.",
    "Saddle up. The road's long and your legs aren't getting younger.",
  ],
}

/** Dialogue for animal NPCs — simple sounds. */
/** Dialogue sounds for city animals, keyed by sprite name. */
export const ANIMAL_DIALOGUES: Record<string, string[]> = {
  sprite_cow:     ["Moo!", "Mooo...", "*chews cud*"],
  sprite_cat:     ["Meow!", "Mrrrow.", "Purrrr...", "*licks paw*"],
  sprite_dog:     ["Woof!", "Bark bark!", "*wags tail*", "Arf!"],
  sprite_chicken: ["Bawk bawk!", "Cluck cluck.", "*pecks at ground*"],
  sprite_horse:   ["Neigh!", "*snorts*", "*stomps hoof*", "Whinny!"],
  sprite_sheep:   ["Baa!", "Baaah...", "*nibbles grass*"],
  sprite_mouse:   ["Squeak!", "*scurries*", "Eek!"],
  sprite_frog:    ["Ribbit!", "Croak.", "*splash*"],
  sprite_lizard:  ["*blinks slowly*", "*flicks tongue*", "..."],
};

/** Dialogue for child NPCs. */
export const CHILD_DIALOGUES: string[] = [
  "Are you a REAL hero? Do you have a cape? You should get a cape.",
  "Tag! You're it! ...Hey, you have to chase me, that's the rule!",
  "When I grow up I'm gonna fight a dragon. Or pet one. Haven't decided.",
  "Mum says monsters only come out at night. I stay up to check anyway.",
  "Can I hold your sword? Just for a second? I'll be careful. Mostly.",
  "I found a rock that looks like a frog! Wanna see? ...It's in my pocket.",
  "Race you to the fountain! Ready, set... I already started!",
  "I'm not scared of the dark. The dark is scared of me.",
]

/** Guard NPC dialogue pool. */
export const GUARD_DIALOGUES: string[] = [
  "Keep moving, traveller. Nothing to see but cobblestones.",
  "Weapons stay sheathed inside the walls. House rules.",
  "If you spot trouble, shout. We'll come running. Eventually.",
  "Not on my watch, whatever it is you're thinking.",
  "Halt! ...Oh. Adventurer. Carry on, then.",
  "Roads outside are rough this season. Travel in daylight if you can.",
  "Been standing here since dawn. My feet have opinions.",
  "Pickpockets love a crowd. Keep your purse close.",
  "The captain says the monsters are testing the walls. I say let them try.",
  "You look capable. If you're heading out, thin a few of them for us.",
]

/** Local colour mixed into adult daytime chatter so each city sounds like itself. */
export const CITY_LOCAL_DIALOGUES: Record<string, readonly string[]> = {
  willowdale_city: [
    "Archivist Elowen's been up in the bell tower again. Lamp burning all night.",
    "The willows by the river were planted by the founders. Don't carve your name in them.",
  ],
  ironhold_city: [
    "Hear that? Hammers. Ironhold never sleeps, it just cools down a bit.",
    "Foundry smoke gets in everything. You'll be coughing soot for a week. Welcome!",
  ],
  sandport_city: [
    "Ships in, ships out. If it's for sale anywhere, it passes through Sandport first.",
    "Haggle at the bazaar. Paying the first price is practically an insult.",
  ],
  frostheim_city: [
    "Keep moving or the cold gets in your bones. Then it never leaves.",
    "Hot cider at the inn. Trust me, you want the cider.",
  ],
  deeproot_city: [
    "The roots under the town are older than any map. We just live on top of them.",
    "Mind the moss. It's slippery and the herbalists get upset if you squash it.",
  ],
  canyonwatch_city: [
    "From the lookout you can see three days of road. Mostly dust, but still.",
    "Wind through the canyon sounds like singing. Or screaming. Depends on the day.",
  ],
  bogtown_city: [
    "Boots off before you come inside. The bog follows you everywhere otherwise.",
    "Frogs are loud tonight. Means rain. Or a heron. Usually rain.",
  ],
  thornvale_city: [
    "The hedges keep the beasts out and the gossip in.",
    "Watch your sleeves. Thornvale roses bite back.",
  ],
  ashfall_city: [
    "Ash on the windowsills again. The mountain's grumbling.",
    "We build with black stone here. Doesn't burn, doesn't care.",
  ],
  dunerest_city: [
    "Drink water before you're thirsty. The desert doesn't give second chances.",
    "Our ancestors rested here between dunes. We just never left.",
  ],
  ridgewatch_city: [
    "Up here the air's thin and the beacons are tall. One lit fire warns the whole ridge.",
    "Sparks on the forge road at night. Pretty, until one lands on your hat.",
  ],
  shadowfen_city: [
    "Lanterns stay lit all day here. The fog doesn't care what time it is.",
    "If someone in the fen whispers your name, keep walking.",
  ],
  tidehaven_city: [
    "Tide's coming in. Everything here runs on the tide, including tempers.",
    "Fresh catch at the docks. The gulls will try to rob you, so hold on tight.",
  ],
  starfall_atoll: [
    "Starfall gets its name honestly. Stay up tonight and count them.",
    "Not many folk make it out to the atoll. You must really want to be here.",
  ],
  colossea_city: [
    "Nine rounds, then a boss. If you can still count by then, you win a cup.",
    "Never bet against someone who bows to the sand first.",
  ],
  serenara_city: [
    "Street's flooded? No, friend. That is the street.",
    "The gondolier sings flat. Tip him anyway, or he sings longer.",
  ],
  fogmere_city: [
    "Can't see the clocktower? It's Tuesday, then.",
    "Mind the river. It's thicker than it looks.",
  ],
  elderhollow_city: [
    "We don't hang pictures. The walls are still growing.",
    "When the tree creaks at night, that's only it rolling over.",
  ],
  deepvein_city: [
    "Stand clear of the rails. The carts have right of way and no brakes.",
    "Haven't seen the sun since spring. Heard it's still up there.",
  ],
  gravenrest_city: [
    "Welcome! Don't mind the smell. We don't, any more.",
    "I died of a cold. Still sneeze, if you can believe it.",
  ],
  thalassar_city: [
    "Yes, you can breathe. Please stop checking.",
    "The whales go over at noon. Best not to look up with your mouth open.",
  ],
};

// ── Night-specific dialogue pools ──

/** Villager phrases used during night hours. */
export const VILLAGER_NIGHT_DIALOGUES: string[] = [
  "Can't sleep. Too many noises out past the fence.",
  "Out this late? Either brave or lost. Which one?",
  "Things that hunt at night are meaner. Stay near the lamps.",
  "I really should be in bed. So should you, honestly.",
  "Look at those stars. Makes the world feel smaller, doesn't it?",
  "Shh, keep it down. Half the street is asleep.",
  "Heard something howling earlier. Didn't sound like any dog I know.",
  "The streets aren't safe after dark. Walk where the light is.",
  "Inn's still open if you need a bed. Kitchen's closed, though.",
  "Quiet night. The kind that makes you listen too hard.",
]

/** Guard NPC dialogue during night hours. */
export const GUARD_NIGHT_DIALOGUES: string[] = [
  "Night watch. Eyes open, mouth shut. You too.",
  "Gates are barred till dawn. Nothing in or out.",
  "Get indoors if you've got no business out here.",
  "Heard scratching by the east wall. Probably nothing. Probably.",
  "Long night. Longer if you cause trouble.",
  "Torches are burning low. Mind your step.",
  "If you see eyes in the dark, don't stare back. Just walk.",
  "Quiet so far. I'd like to keep it that way.",
]

// ── Per-city NPC placement ──

export interface NpcInstance {
  templateId: string;
  job: NpcJob;
  x: number;
  y: number;
  /** Whether this NPC wanders. */
  moves: boolean;
  /** Unique dialogue line (set at spawn time if not provided). */
  dialogue?: string;
  /** If set, this NPC is the shopkeeper for the given shop index. */
  shopIndex?: number;
  /** Named quest role resolved by the quest system. */
  questNpcId?: QuestNpcId;
}

/**
 * NPC spawn definitions for each city.  Shopkeeper NPCs use `shopIndex` to
 * link to the corresponding entry in the city's `shops` array.
 */
export const CITY_NPCS: Record<string, NpcInstance[]> = {
  starfall_atoll: [
    { templateId: "female_elder", job: "innkeeper", x: 4, y: 8, moves: false, shopIndex: 0 },
    { templateId: "male_elder", job: "villager", x: 9, y: 4, moves: false },
    { templateId: "child_girl2", job: "villager", x: 14, y: 7, moves: true },
  ],
  tidehaven_city: [
    { templateId: "female_tall", job: "merchant", x: 4, y: 6, moves: false, shopIndex: 0 },
    { templateId: "male_stout", job: "blacksmith", x: 15, y: 6, moves: false, shopIndex: 1 },
    { templateId: "female_elder", job: "innkeeper", x: 4, y: 8, moves: false, shopIndex: 2 },
    { templateId: "male_young", job: "merchant", x: 15, y: 8, moves: false, shopIndex: 3 },
    { templateId: "child_girl2", job: "villager", x: 8, y: 10, moves: true },
    { templateId: "guard_female", job: "guard", x: 11, y: 3, moves: false },
    { templateId: "female_thin", job: "villager", x: 8, y: 6, moves: false, questNpcId: "tidehavenGlasskeeper" },
  ],
  willowdale_city: [
    { templateId: "male_stout",   job: "blacksmith",    x: 4,  y: 5,  moves: false, shopIndex: 0 },
    { templateId: "female_tall",  job: "merchant",      x: 15, y: 5,  moves: false, shopIndex: 1 },
    { templateId: "male_tall",    job: "merchant",      x: 4,  y: 12, moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper",     x: 15, y: 12, moves: false, shopIndex: 3 },
    { templateId: "male_elder",   job: "stablemaster",  x: 10, y: 5,  moves: false, shopIndex: 4 },
    { templateId: "child_boy1",   job: "villager",      x: 8,  y: 7,  moves: true },
    { templateId: "child_girl1",  job: "villager",      x: 12, y: 8,  moves: true },
    { templateId: "female_young", job: "villager",      x: 6,  y: 9,  moves: false, questNpcId: "willowdaleArchivist" },
  ],
  ironhold_city: [
    { templateId: "male_stout",   job: "blacksmith",    x: 4,  y: 3,  moves: false, shopIndex: 0 },
    { templateId: "male_tall",    job: "merchant",      x: 15, y: 3,  moves: false, shopIndex: 1 },
    { templateId: "female_thin",  job: "merchant",      x: 8,  y: 6,  moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper",     x: 11, y: 6,  moves: false, shopIndex: 3 },
    { templateId: "male_young",   job: "stablemaster",  x: 10, y: 10, moves: false, shopIndex: 4 },
    { templateId: "child_boy2",   job: "villager",      x: 8,  y: 8,  moves: true },
    { templateId: "female_elder", job: "farmer",        x: 14, y: 10, moves: false },
    { templateId: "guard_male",   job: "guard",         x: 9,  y: 12, moves: false, questNpcId: "ironholdWarden" },
    { templateId: "guard_female", job: "guard",         x: 11, y: 12, moves: false },
    { templateId: "guard_male",   job: "guard",         x: 6,  y: 8,  moves: false, questNpcId: "guardian" },
  ],
  sandport_city: [
    { templateId: "male_thin",    job: "blacksmith",    x: 4,  y: 4,  moves: false, shopIndex: 0 },
    { templateId: "female_tall",  job: "merchant",      x: 15, y: 4,  moves: false, shopIndex: 1 },
    { templateId: "male_elder",   job: "merchant",      x: 4,  y: 8,  moves: false, shopIndex: 2 },
    { templateId: "female_young", job: "innkeeper",     x: 15, y: 8,  moves: false, shopIndex: 3 },
    { templateId: "male_young",   job: "merchant",      x: 5,  y: 12, moves: false, shopIndex: 4 },
    { templateId: "female_stout", job: "merchant",      x: 14, y: 12, moves: false, shopIndex: 5 },
    { templateId: "male_stout",   job: "stablemaster",  x: 10, y: 8,  moves: false, shopIndex: 6 },
    { templateId: "female_young", job: "merchant",      x: 9,  y: 3,  moves: false, questNpcId: "sandportHarbormaster" },
    { templateId: "child_kid",    job: "villager",      x: 8,  y: 9,  moves: true },
    { templateId: "female_young", job: "villager",      x: 11, y: 9,  moves: false, questNpcId: "scout" },
  ],
  frostheim_city: [
    { templateId: "female_thin",  job: "merchant",    x: 4,  y: 4,  moves: false, shopIndex: 0 },
    { templateId: "male_stout",   job: "merchant",    x: 15, y: 4,  moves: false, shopIndex: 1 },
    { templateId: "male_tall",    job: "blacksmith",  x: 4,  y: 11, moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper",   x: 8,  y: 11, moves: false, shopIndex: 3 },
    { templateId: "male_young",   job: "merchant",    x: 11, y: 11, moves: false, shopIndex: 4 },
    { templateId: "female_tall",  job: "blacksmith",  x: 14, y: 11, moves: false, shopIndex: 5 },
    { templateId: "child_boy1",   job: "villager",    x: 10, y: 5,  moves: true },
    { templateId: "female_elder", job: "villager",    x: 6,  y: 8,  moves: false, questNpcId: "frostheimSeer" },
    { templateId: "guard_male",   job: "guard",       x: 9,  y: 12, moves: false },
  ],
  deeproot_city: [
    { templateId: "male_tall",    job: "blacksmith",  x: 5,  y: 4,  moves: false, shopIndex: 0 },
    { templateId: "female_thin",  job: "merchant",    x: 14, y: 4,  moves: false, shopIndex: 1 },
    { templateId: "male_young",   job: "merchant",    x: 5,  y: 12, moves: false, shopIndex: 2 },
    { templateId: "female_young", job: "innkeeper",   x: 14, y: 12, moves: false, shopIndex: 3 },
    { templateId: "child_girl1",  job: "villager",    x: 10, y: 4,  moves: true },
    { templateId: "female_elder", job: "villager",    x: 8,  y: 8,  moves: false, questNpcId: "deeprootRootspeaker" },
    { templateId: "male_stout",   job: "farmer",      x: 12, y: 8,  moves: true },
  ],
  canyonwatch_city: [
    { templateId: "male_stout",   job: "blacksmith",  x: 3,  y: 3,  moves: false, shopIndex: 0 },
    { templateId: "female_stout", job: "merchant",    x: 16, y: 3,  moves: false, shopIndex: 1 },
    { templateId: "male_thin",    job: "merchant",    x: 7,  y: 8,  moves: false, shopIndex: 2 },
    { templateId: "female_tall",  job: "innkeeper",   x: 12, y: 8,  moves: false, shopIndex: 3 },
    { templateId: "child_kid",    job: "villager",    x: 10, y: 6,  moves: true },
    { templateId: "male_elder",   job: "villager",    x: 6,  y: 10, moves: false },
    { templateId: "guard_male",   job: "guard",       x: 9,  y: 12, moves: false, questNpcId: "canyonwatchMarshal" },
    { templateId: "guard_female", job: "guard",       x: 11, y: 12, moves: false },
  ],
  bogtown_city: [
    { templateId: "female_thin",  job: "merchant",    x: 4,  y: 5,  moves: false, shopIndex: 0 },
    { templateId: "male_tall",    job: "merchant",    x: 15, y: 5,  moves: false, shopIndex: 1 },
    { templateId: "male_stout",   job: "blacksmith",  x: 4,  y: 12, moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper",   x: 15, y: 12, moves: false, shopIndex: 3 },
    { templateId: "child_boy2",   job: "villager",    x: 10, y: 8,  moves: true },
    { templateId: "female_elder", job: "cook",        x: 8,  y: 7,  moves: false, questNpcId: "bogtownApothecary" },
    { templateId: "male_young",   job: "farmer",      x: 13, y: 9,  moves: true },
  ],
  thornvale_city: [
    { templateId: "male_tall",    job: "blacksmith",  x: 6,  y: 4,  moves: false, shopIndex: 0 },
    { templateId: "female_tall",  job: "merchant",    x: 13, y: 4,  moves: false, shopIndex: 1 },
    { templateId: "male_young",   job: "merchant",    x: 6,  y: 11, moves: false, shopIndex: 2 },
    { templateId: "female_young", job: "innkeeper",   x: 13, y: 11, moves: false, shopIndex: 3 },
    { templateId: "child_girl2",  job: "villager",    x: 10, y: 7,  moves: true },
    { templateId: "male_elder",   job: "farmer",      x: 8,  y: 6,  moves: false, questNpcId: "thornvaleGreenwarden" },
    { templateId: "female_stout", job: "cook",        x: 11, y: 6,  moves: false },
  ],
  ashfall_city: [
    { templateId: "male_stout",   job: "blacksmith",  x: 4,  y: 4,  moves: false, shopIndex: 0 },
    { templateId: "female_stout", job: "merchant",    x: 15, y: 4,  moves: false, shopIndex: 1 },
    { templateId: "male_thin",    job: "merchant",    x: 7,  y: 7,  moves: false, shopIndex: 2 },
    { templateId: "female_tall",  job: "innkeeper",   x: 12, y: 7,  moves: false, shopIndex: 3 },
    { templateId: "female_thin",  job: "merchant",    x: 4,  y: 11, moves: false, shopIndex: 4 },
    { templateId: "male_tall",    job: "merchant",    x: 15, y: 11, moves: false, shopIndex: 5 },
    { templateId: "child_boy1",   job: "villager",    x: 10, y: 9,  moves: true },
    { templateId: "male_elder",   job: "blacksmith",  x: 7,  y: 9,  moves: false, questNpcId: "ashfallSmith" },
    { templateId: "guard_male",   job: "guard",       x: 9,  y: 12, moves: false },
    { templateId: "female_elder", job: "villager",    x: 11, y: 9,  moves: false, questNpcId: "mystic" },
  ],
  dunerest_city: [
    { templateId: "male_thin",    job: "blacksmith",  x: 4,  y: 4,  moves: false, shopIndex: 0 },
    { templateId: "female_thin",  job: "merchant",    x: 15, y: 4,  moves: false, shopIndex: 1 },
    { templateId: "male_young",   job: "merchant",    x: 4,  y: 12, moves: false, shopIndex: 2 },
    { templateId: "female_young", job: "innkeeper",   x: 15, y: 12, moves: false, shopIndex: 3 },
    { templateId: "child_girl1",  job: "villager",    x: 10, y: 7,  moves: true },
    { templateId: "male_stout",   job: "cook",        x: 8,  y: 9,  moves: false },
    { templateId: "female_elder", job: "villager",    x: 12, y: 9,  moves: false, questNpcId: "dunerestLorekeeper" },
  ],
  ridgewatch_city: [
    { templateId: "male_stout",   job: "blacksmith",  x: 5,  y: 4,  moves: false, shopIndex: 0 },
    { templateId: "female_tall",  job: "merchant",    x: 14, y: 4,  moves: false, shopIndex: 1 },
    { templateId: "male_tall",    job: "merchant",    x: 5,  y: 12, moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper",   x: 14, y: 12, moves: false, shopIndex: 3 },
    { templateId: "child_kid",    job: "villager",    x: 10, y: 8,  moves: true },
    { templateId: "male_elder",   job: "villager",    x: 8,  y: 6,  moves: false },
    { templateId: "female_young", job: "farmer",      x: 12, y: 6,  moves: true },
    { templateId: "guard_male",   job: "guard",       x: 9,  y: 12, moves: false },
    { templateId: "guard_female", job: "guard",       x: 11, y: 12, moves: false, questNpcId: "ridgewatchSentinel" },
  ],
  shadowfen_city: [
    { templateId: "female_thin",  job: "merchant",    x: 5,  y: 4,  moves: false, shopIndex: 0 },
    { templateId: "male_tall",    job: "blacksmith",  x: 14, y: 4,  moves: false, shopIndex: 1 },
    { templateId: "male_young",   job: "merchant",    x: 5,  y: 12, moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper",   x: 14, y: 12, moves: false, shopIndex: 3 },
    { templateId: "child_boy2",   job: "villager",    x: 10, y: 7,  moves: true },
    { templateId: "male_elder",   job: "villager",    x: 8,  y: 9,  moves: false, questNpcId: "shadowfenFerryman" },
    { templateId: "male_stout",   job: "cook",        x: 11, y: 9,  moves: false },
  ],
  colossea_city: [
    { templateId: "male_tall", job: "blacksmith", x: 3, y: 4, moves: false, shopIndex: 0 },
    { templateId: "female_tall", job: "blacksmith", x: 16, y: 4, moves: false, shopIndex: 1 },
    { templateId: "male_thin", job: "merchant", x: 3, y: 10, moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper", x: 16, y: 10, moves: false, shopIndex: 3 },
    { templateId: "male_stout", job: "merchant", x: 6, y: 6, moves: false, shopIndex: 4 },
    { templateId: "female_elder", job: "merchant", x: 13, y: 6, moves: false, shopIndex: 5 },
    { templateId: "child_kid", job: "villager", x: 9, y: 9, moves: true },
    { templateId: "guard_male", job: "guard", x: 9, y: 2, moves: false },
    { templateId: "guard_female", job: "guard", x: 12, y: 2, moves: false },
    { templateId: "male_young", job: "villager", x: 6, y: 12, moves: true },
    { templateId: "female_young", job: "villager", x: 14, y: 5, moves: true },
  ],
  serenara_city: [
    { templateId: "female_thin", job: "merchant", x: 2, y: 3, moves: false, shopIndex: 0 },
    { templateId: "male_thin", job: "merchant", x: 15, y: 3, moves: false, shopIndex: 1 },
    { templateId: "male_tall", job: "blacksmith", x: 2, y: 9, moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper", x: 15, y: 9, moves: false, shopIndex: 3 },
    { templateId: "child_girl1", job: "villager", x: 9, y: 9, moves: true },
    { templateId: "male_elder", job: "villager", x: 7, y: 7, moves: false },
    { templateId: "female_young", job: "villager", x: 16, y: 6, moves: true },
    { templateId: "male_young", job: "villager", x: 6, y: 12, moves: false },
  ],
  fogmere_city: [
    { templateId: "male_thin", job: "blacksmith", x: 3, y: 4, moves: false, shopIndex: 0 },
    { templateId: "female_elder", job: "merchant", x: 7, y: 4, moves: false, shopIndex: 1 },
    { templateId: "female_thin", job: "merchant", x: 13, y: 4, moves: false, shopIndex: 2 },
    { templateId: "male_elder", job: "merchant", x: 16, y: 4, moves: false, shopIndex: 3 },
    { templateId: "female_stout", job: "innkeeper", x: 4, y: 11, moves: false, shopIndex: 4 },
    { templateId: "male_stout", job: "merchant", x: 15, y: 11, moves: false, shopIndex: 5 },
    { templateId: "child_boy2", job: "villager", x: 7, y: 9, moves: true },
    { templateId: "guard_male", job: "guard", x: 9, y: 6, moves: false },
    { templateId: "female_tall", job: "villager", x: 12, y: 10, moves: true },
  ],
  elderhollow_city: [
    { templateId: "female_stout", job: "merchant", x: 3, y: 4, moves: false, shopIndex: 0 },
    { templateId: "male_elder", job: "merchant", x: 16, y: 4, moves: false, shopIndex: 1 },
    { templateId: "female_young", job: "innkeeper", x: 4, y: 11, moves: false, shopIndex: 2 },
    { templateId: "male_tall", job: "blacksmith", x: 15, y: 11, moves: false, shopIndex: 3 },
    { templateId: "child_girl2", job: "villager", x: 8, y: 9, moves: true },
    { templateId: "male_young", job: "farmer", x: 7, y: 3, moves: false },
    { templateId: "female_elder", job: "villager", x: 12, y: 9, moves: true },
  ],
  deepvein_city: [
    { templateId: "male_stout", job: "blacksmith", x: 7, y: 4, moves: false, shopIndex: 0 },
    { templateId: "female_stout", job: "blacksmith", x: 11, y: 4, moves: false, shopIndex: 1 },
    { templateId: "male_thin", job: "merchant", x: 16, y: 4, moves: false, shopIndex: 2 },
    { templateId: "female_tall", job: "innkeeper", x: 6, y: 11, moves: false, shopIndex: 3 },
    { templateId: "male_elder", job: "merchant", x: 13, y: 11, moves: false, shopIndex: 4 },
    { templateId: "child_boy1", job: "villager", x: 10, y: 7, moves: true },
    { templateId: "male_young", job: "villager", x: 5, y: 8, moves: false },
    { templateId: "female_young", job: "villager", x: 14, y: 8, moves: true },
  ],
  gravenrest_city: [
    { templateId: "female_elder", job: "merchant", x: 3, y: 4, moves: false, shopIndex: 0 },
    { templateId: "male_tall", job: "blacksmith", x: 16, y: 4, moves: false, shopIndex: 1 },
    { templateId: "male_thin", job: "innkeeper", x: 4, y: 11, moves: false, shopIndex: 2 },
    { templateId: "female_thin", job: "merchant", x: 15, y: 11, moves: false, shopIndex: 3 },
    { templateId: "child_kid", job: "villager", x: 9, y: 9, moves: true },
    { templateId: "male_elder", job: "villager", x: 7, y: 9, moves: false },
    { templateId: "female_tall", job: "farmer", x: 12, y: 3, moves: true },
  ],
  thalassar_city: [
    { templateId: "male_tall", job: "blacksmith", x: 3, y: 4, moves: false, shopIndex: 0 },
    { templateId: "female_elder", job: "merchant", x: 16, y: 4, moves: false, shopIndex: 1 },
    { templateId: "male_young", job: "merchant", x: 4, y: 11, moves: false, shopIndex: 2 },
    { templateId: "female_stout", job: "innkeeper", x: 15, y: 11, moves: false, shopIndex: 3 },
    { templateId: "child_girl1", job: "villager", x: 9, y: 9, moves: true },
    { templateId: "guard_female", job: "guard", x: 9, y: 2, moves: false },
    { templateId: "male_elder", job: "villager", x: 12, y: 10, moves: false },
    { templateId: "female_young", job: "villager", x: 6, y: 6, moves: true },
  ],
};

// ── Special / Rare NPC types ──

export type SpecialNpcKind = "traveler" | "adventurer" | "wanderingMerchant" | "hermit";

export const SPECIAL_NPC_KINDS: SpecialNpcKind[] = [
  "traveler",
  "adventurer",
  "wanderingMerchant",
  "hermit",
];

export interface SpecialNpcDef {
  kind: SpecialNpcKind;
  label: string;
  templateId: string;
  /** Tint colour for the special NPC sprite. */
  tintColor: number;
  /** Base spawn probability when entering a new overworld chunk (0–1). */
  spawnChance: number;
  /** Whether this NPC wanders. */
  moves: boolean;
  /** For wanderingMerchant — item IDs available to buy. */
  shopItems?: string[];
}

/** Serialisable snapshot of a special NPC for persistence across scene transitions. */
export interface SavedSpecialNpc {
  kind: SpecialNpcKind;
  x: number;
  y: number;
  interactions: number;
}

export const SPECIAL_NPC_DEFS: Record<SpecialNpcKind, SpecialNpcDef> = {
  traveler: {
    kind: "traveler",
    label: "Traveler",
    templateId: "male_young",
    tintColor: 0x4dd0e1,
    spawnChance: 0.025,
    moves: true,
  },
  adventurer: {
    kind: "adventurer",
    label: "Adventurer",
    templateId: "male_stout",
    tintColor: 0xffa000,
    spawnChance: 0.025,
    moves: false,
  },
  wanderingMerchant: {
    kind: "wanderingMerchant",
    label: "Wandering Merchant",
    templateId: "female_stout",
    tintColor: 0xffd740,
    spawnChance: 0.025,
    moves: false,
    shopItems: ["potion", "ether", "trapKit"],
  },
  hermit: {
    kind: "hermit",
    label: "Hermit",
    templateId: "male_elder",
    tintColor: 0x90a4ae,
    spawnChance: 0.025,
    moves: false,
  },
};

/** Dialogue pool for the friendly but clueless Traveler. */
export const TRAVELER_DIALOGUES: string[] = [
  "Oh, hello! Just passing through. Well, I think I am. Where is this?",
  "Is this the road to... anywhere? Any road will do, honestly.",
  "Been walking for days! Blisters on my blisters, but what a view.",
  "Do you know where the nearest inn is? I had a map. I had a lot of things.",
  "I thought I saw a dragon this morning! ...It was a cloud. A very convincing cloud.",
  "Travel is wonderful. Confusing, but wonderful.",
  "Pretty sure this map is upside down. Or I am.",
  "Gorgeous stars out here. No idea which one's north, mind you.",
]

/** Dialogue pool for the grumpy but wise Adventurer. */
export const ADVENTURER_DIALOGUES: string[] = [
  "Traps kill rookies. Look for seams, tripwires, vents and stones that sit wrong.",
  "Save before a boss. You'll only forget once.",
  "Don't waste gold on flimsy gear. Save up for something that'll stop an axe.",
  "Night monsters hit harder. If you're green, travel by day.",
  "Keep potions stocked. Always. You'll thank me while you're still breathing.",
  "Dungeons get nastier the further east you go. Plan for it.",
  "Hmph. I've cleared more dungeons than you've had hot dinners.",
  "Read the bestiary. Knowing what you're swinging at is half the fight.",
]

/** Whether this special-NPC interaction grants persistent trap guidance. */
export function grantsTrapGuidance(
  kind: SpecialNpcKind,
  interactionCount: number,
): boolean {
  return kind === "adventurer" && interactionCount === 0;
}

/** Dialogue pool for the Wandering Merchant. */
export const WANDERING_MERCHANT_DIALOGUES: string[] = [
  "Psst! Rare goods, friend. Things you won't find behind any city wall.",
  "Everything I sell fits in a pack. Everything I sell is worth it.",
  "For you? Special price. Don't tell the others.",
  "My pack's heavy and my feet are tired. Lighten my load, won't you?",
]

/** Dialogue pool for the reclusive Hermit. Lines cycle, then dismissal. */
export const HERMIT_DIALOGUES: string[] = [
  "...What do you want?",
  "I came out here to be alone. You are making that difficult.",
  "Fine. One thing, then you go: the eastern wastes eat the careless. Now leave.",
]

/** The hermit's farewell line when they leave. */
export const HERMIT_FAREWELL = "I said LEAVE. *shuffles off into the brush*";

/** Farewell lines for each special NPC kind (shown before despawn). */
export const SPECIAL_NPC_FAREWELLS: Record<SpecialNpcKind, string> = {
  traveler: "Well, I'd best be off! Wherever off is. Safe travels, friend!",
  adventurer: "That's all you get. Go on, before I start charging for advice.",
  wanderingMerchant: "Next town's waiting. May your purse stay heavy and your road stay short!",
  hermit: HERMIT_FAREWELL,
};

/**
 * Get a dialogue line for a special NPC.  Returns the farewell line once
 * all unique lines have been spoken.
 */
export function getSpecialNpcDialogue(
  kind: SpecialNpcKind,
  interactionCount: number,
): string {
  switch (kind) {
    case "traveler":
      if (interactionCount < TRAVELER_DIALOGUES.length) {
        return TRAVELER_DIALOGUES[interactionCount];
      }
      return SPECIAL_NPC_FAREWELLS.traveler;
    case "adventurer":
      if (interactionCount < ADVENTURER_DIALOGUES.length) {
        return ADVENTURER_DIALOGUES[interactionCount];
      }
      return SPECIAL_NPC_FAREWELLS.adventurer;
    case "wanderingMerchant":
      if (interactionCount < WANDERING_MERCHANT_DIALOGUES.length) {
        return WANDERING_MERCHANT_DIALOGUES[interactionCount];
      }
      return SPECIAL_NPC_FAREWELLS.wanderingMerchant;
    case "hermit":
      if (interactionCount < HERMIT_DIALOGUES.length) {
        return HERMIT_DIALOGUES[interactionCount];
      }
      return HERMIT_FAREWELL;
  }
}

/**
 * Roll for which (if any) special NPCs should appear on the overworld.
 * Each kind is rolled independently.
 * @param chanceMultiplier  Scales the base spawn chance (default 1).
 *   After a special NPC has already appeared today the caller should
 *   pass a reduced value (e.g. 0) until the next dawn.
 */
export function rollSpecialNpcSpawns(chanceMultiplier = 1): SpecialNpcKind[] {
  const candidates: SpecialNpcKind[] = [];
  for (const kind of SPECIAL_NPC_KINDS) {
    if (Math.random() < SPECIAL_NPC_DEFS[kind].spawnChance * chanceMultiplier) {
      candidates.push(kind);
    }
  }
  if (candidates.length === 0) return [];
  // Special NPCs never spawn together — pick one at random
  return [candidates[Math.floor(Math.random() * candidates.length)]];
}

// ── Helpers ──

export function getNpcTemplate(id: string): NpcTemplate | undefined {
  return NPC_TEMPLATES.find((t) => t.id === id);
}

/** Gravenrest is a city of the kindly dead; Thalassar's people have lived under the sea for centuries. */
const CITY_SKIN_COLORS: Readonly<Record<string, readonly number[]>> = {
  gravenrest_city: [0x8fae86, 0x9db59a, 0x7f9f8e, 0xa9b8a4],
  thalassar_city: [0x8fc7c4, 0x7fb3cf, 0xa3d3c0, 0x8c9fd6],
};

/**
 * Build deterministic NPC colour overrides for a given city + index.
 * Uses simple hashing so each NPC always looks the same on repeat visits.
 */
export function getNpcColors(cityId: string, index: number): {
  skinColor: number;
  hairColor: number;
  dressColor: number;
} {
  // Simple deterministic hash from cityId + index
  let hash = index * 7;
  for (let i = 0; i < cityId.length; i++) {
    hash = ((hash << 5) - hash + cityId.charCodeAt(i)) | 0;
  }
  const abs = Math.abs(hash);
  const skins = CITY_SKIN_COLORS[cityId] ?? NPC_SKIN_COLORS;
  return {
    skinColor: skins[abs % skins.length]!,
    hairColor: NPC_HAIR_COLORS[(abs >> 4) % NPC_HAIR_COLORS.length],
    dressColor: NPC_DRESS_COLORS[(abs >> 8) % NPC_DRESS_COLORS.length],
  };
}

/**
 * Pick a dialogue line for a regular (non-shopkeeper) NPC.
 * Uses deterministic selection so the same NPC always says the same thing.
 * When `nightTime` is true, uses night-specific dialogue pools.
 */
export function getNpcDialogue(cityId: string, index: number, ageGroup: NpcAgeGroup, templateId?: string, nightTime = false): string {
  let pool: string[];
  if (templateId?.startsWith("guard_")) {
    pool = nightTime ? GUARD_NIGHT_DIALOGUES : GUARD_DIALOGUES;
  } else if (ageGroup === "child") {
    pool = CHILD_DIALOGUES;
  } else if (nightTime) {
    pool = VILLAGER_NIGHT_DIALOGUES;
  } else {
    pool = [...(CITY_LOCAL_DIALOGUES[cityId] ?? []), ...VILLAGER_DIALOGUES];
  }
  let hash = index * 13;
  for (let i = 0; i < cityId.length; i++) {
    hash = ((hash << 5) - hash + cityId.charCodeAt(i)) | 0;
  }
  return pool[Math.abs(hash) % pool.length];
}

/**
 * Pick a shopkeeper dialogue line for a given shop type.
 */
export function getShopkeeperDialogue(shopType: string, index: number): string {
  const pool = SHOPKEEPER_DIALOGUES[shopType] ?? SHOPKEEPER_DIALOGUES["general"];
  return pool[Math.abs(index) % pool.length];
}
