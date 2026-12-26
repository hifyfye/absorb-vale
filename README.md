[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/hifyfye/absorb-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/hifyfye/absorb-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)


# ABSORB VALE — Aim the Hook, Devour by Day, Hunt by Night

An original open-world action RPG in plain static files, rendered in WebGL with Three.js r160 (vendored under game/vendor/, MIT;
OrthographicCamera god view you can rotate with Q/R and zoom with the
wheel, shadow-mapped sun, fog, day/night lighting). No network, no CDN,
no external image or audio files: sounds are generated in code and the CC0 low-poly models are vendored locally (see credits below).

**The hook:** everything in the vale carries its attribute, gain and power
rating over its head — `⚔ +3 STR · PWR 41` on an oak, `♥ +4 VIT · PWR 77`
on a boar. Chop it, or hold F / right-click to aim the hook range ring,
drag the pointer where you want it, release to throw exactly there, drag
the beast in and devour it. Landscape is the best view (the judged form);
portrait stays playable with a rotate hint. Absorbed attributes are **permanent and uncapped**, and
specialising pays a multiplier (up to x3.00). Your dominant attribute
counters targets weak to it for 1.6x damage. Materials unlock 12 unique
upgrades, total power opens 4 region gates (walk in underpowered and the
vale bounces you back: NOT ENOUGH POWER), and evolution runs on a
target-time curve — THORNBACK at 95, GIANT at 160, ELDER at 260, with a
HUD progress bar to the next form. The whole run is paced ~39 minutes
(region targets ⏱3/5/7/10/14m, quest ETAs on the pill), the map is
danger-heated 🟢🟡🔴⚫ by recommended vs your power, and weapons come in
three types (🔨SMASH smash / 🪓CUT cut / 🎯PIERCE pierce) whose quality is a
growth slope (⬜▲0.3 🟦▲1.05 🟪▲3.6 🟨▲12 flat damage per level).
Six attributes, each doing real work (damage, health, speed, defense,
swing reach, crits).

## Play

Open `game/index.html` in a desktop browser (or serve the folder:
`node serve.ts`). It runs fully offline.

| Action | Keys |
|---|---|
| Move | `WASD` / arrows |
| Aim axe | mouse |
| Chop | click or `SPACE` (hold to keep swinging) |
| Hook + devour | hold `F` / right-click to aim ring+pointer, release to throw |
| Switch weapon | `Tab` / `V` (plain axe included; region attunement applies) |
| Rotate / zoom camera | `Q` / `R` · mouse wheel |
| Ride / leave trail cart | `E` near a cart |
| Map of the vale | `M` |
| Pause | `P` / `ESC` |
| Mute | `N` |

Touch devices get a virtual stick plus CHOP / HOOK / CART buttons.

## The world

- **5 biomes** — Verdant Meadow, Pinewood, Frostmere (snow), Sunken Marsh
  (ponds), Ember Badlands — each with its own harvestables and beasts.
- **12 named landmarks** — Hearthollow Village, Dawnspire Tower, Pinewatch
  Lodge, Old King's Barrow, Crystal Hollow, Frostmere Shrine, Windmill of
  Bells, Stone Circle of Echoes, Skybridge Arch, Emberforge Ruin, Marsh
  Lantern Dock, Sunken Bell Chapel. Discovering one raises its banner and
  fills in the map.
- **A road network** joins the landmarks. Roads are faster than wilds, so
  route choice is real: the long safe road, or the straight line through
  beasts and marsh water. A gold dashed route, compass star and minimap
  star always point at the current quest.
- **379 things to chop + 15 bosses** — oaks, pines, ember trees, heart
  herbs, sun cacti, standing stones, ember ore, ice shards, vale crystals,
  glow shrooms, golden clover, and 46 beasts (boars, pine wolves, frost
  wolves, marsh lurkers, ember imps) that wander, chase and bite.
- **5 regions, 10 one-time bosses + 5 repeatable lords, 15 rewards** — glowing region borders with banner
  posts divide the vale; each region is ruled by an ELITE, a BOSS and a
  LORD in its own torch-lit arena (crown, halo, aura ring, nameplate, HP
  bar). Devouring one pays a permanent reward: elites drop gear, bosses
  drop weapons, lords drop skills (Verdant Nova, Phantom Step, Marsh
  Leech, Frost Armor, Ember Meteor) — all real numbers, shown in the
  reward tray. Difficulty is one linear ladder (see BALANCE.md):
  recommended power 55 -> 251, HP 1,080 -> 13,604 tuned to fight-length
  targets (elite ⏱~30s / boss ⏱~55s / lord ⏱~90s at recommended power),
  with 💫 stagger phases at 75/50/25% HP (+25% damage taken).
- **Respawn charge timers** — everything regrows on a charge: common
  45s, 🟦 rarities 75s, 🟪 rarities 120s, 🟨 clover 180s, beasts
  60-120s by region, lords 420s (elites/bosses one-time, never return),
  with a ghost sprout, rarity-coloured charge bar and countdown; lords
  fill a pink charge ring on the map and in the world.
- **One-time bosses, repeatable lords, gear levels** — elites and bosses
  live once and drop their gear/weapon forever; lords respawn every 420s
  for farming. Every absorb also feeds weapon XP (Lv10, ▲ growth slope
  per level by quality, double in attuned regions), skill XP (Lv5, full rate in the skill's home
  region, lord refights pay a shard) and gear XP (Lv5, matching material).
- **Region weapon attunement** — a boss weapon deals +35% in its home
  region, +50% in the region it counters (Magma Cleaver melts Frostmere,
  Glacier Edge quenches Ember…), and -20% elsewhere; the plain axe is
  neutral. Tab cycles weapons, entering a region auto-equips the best.
- **18-quest chain** — harvest, reach, slay, discover and ride quests that
  walk you across every biome, ending at the Emberforge and a full
  12-landmark discovery, then a victory settlement with your final build
  and an absorber grade.
- **Trail carts** wait at four landmarks: mount with `E` and cross the vale
  at cart speed. On foot everywhere else.
- **Day/night clock (4-minute day, HUD ☀/☾ HH:MM)** — daytime beasts are
  unchanged; at night every region changes: Verdant Meadow beasts go
  🔥 FRENZY (+60% bite, +25% speed, ~2x aggro/roaming, +50% absorb gain),
  Pinewood 🌙 NIGHT HUNT (faster wolves, +50% gain), Sunken Marsh
  ✨ GLOWTIDE (sluggish beasts, glow harvest pays double), Frostmere
  🌌 AURORA FROST (+35% bite, crystal/ice double), Ember 🌋 EMBER SURGE
  (+45% bite, ore/ember-tree x1.75). Sky gradient, stars, lantern glow,
  fireflies, rain/snow that slow you a little.
- **☾ Night side quests** — each nightfall, every region whose night
  weapon is unclaimed rolls 30-50%; one success wakes a Night Warden
  (map/HUD marked ☾, quality icon, distance, dawn countdown). Kill it
  before dawn for its stronger weapon; dawn despawns it unclaimed.
- **Weapon quality ⬜🟦🟪🟨 + types 🔨🪓🎯** — white x1.00, blue x1.12,
  purple x1.28, gold x1.50 real damage, multiplied with attunement,
  weapon type (🔨SMASH x1.30 slow / 🪓CUT x1.00 / 🎯PIERCE x0.78 fast; each
  region prefers one type for +10%) and the rarity growth slope
  (▲0.3/1.05/3.6/12 flat damage per weapon level — a 1:3.5:12:40
  ladder, shown on every slot). Boss weapons climb white→gold by
  region; the 5 night weapons sit one tier above their region's boss
  weapon (Starfall 🟦, Nightfang 🟪, Moonbell 🟪, Aurora 🟨,
  Eclipse 🟨). The bag splits DPS by type with big numbers.
- **A dressed 3D vale** — FBM heightfield terrain with blended biome
  transitions, slope rock, patchwork fields and a carved river valley:
  the Vale River runs Frostmere → Dawnspire → marsh dock with animated
  water, sandy banks and 6 plank bridges where roads cross it. Roads are
  smooth curved cobble ribbons hugging the terrain. 1059 clustered
  background forest trees, 300 rocks and 2600 grass tufts (instanced,
  per-instance colour, real sun shadows) dress the 1500 ambient decor
  pieces; landmark plazas have crates and barrels. Landmarks
  have lit cross-frame windows, flower boxes, chimneys with smoke, flags
  and banners; beasts differ by species (boar mohawk and tusks, wolf mane,
  marsh glow-spots, imp wings and horns); the hero has a face, hair,
  headband, cape, pauldrons and a gemmed axe with swing trails. Chop,
  devour and level-up bursts layer sparks, tumbling chips and glow puffs.
- **4 power gates** — Pinewood (80), Marsh (115), Frostmere (155) and Ember
  (205) open forever once your total absorbed power reaches the number on
  the arch; underpowered entry is refused with NOT ENOUGH POWER.
- **12 material upgrades + 3 evolutions** — collect 6 of a material for a
  permanent perk (Barkskin regen, Fang Axe damage, Frost Aura slow…);
  evolve THORNBACK (95) → GIANT (160) → ELDER (260) with thorn reflect
  and a HUD progress bar to the next form.
- **Complete loop** — title menu with the six attributes → play with quest
  banner, compass, minimap and attribute panel → full map / pause →
  victory settlement → play again. Death wakes you at Hearthollow with your
  absorbed attributes intact.

## Source layout

Submission build is `game/index.html` + system modules under `game/js/`
(classic scripts, no build step, no network requests):

- `config.js` — attributes, biomes, landmarks, roads, the 18 quests (with ⏱ ETAs), spawn table
- `growth.js` — region target-time plan, danger heat 🟢🟡🔴⚫, weapon
  types 🔨🪓🎯, rarity growth slopes ▲, entity rarity rings/scales
- `worldgen.js` — seeded world building, road/pond distance helpers
- `input.js` — keyboard, mouse, touch stick and buttons
- `audio.js` — WebAudio synth: chop, per-attribute absorb chimes, fanfares
- `bosses.js` — 15 region bosses, linear difficulty ladder, 15 rewards,
  weapon attunement/counters, respawn timers
- `night.js` — day/night clock, per-region night rules (meadow frenzy…),
  weapon quality tiers ⬜🟦🟪🟨, 5 night side-quest wardens + weapons
- `devour.js` — hook-and-devour rules, power, specialisation multipliers,
  material upgrades, weakness counters, evolution forms, power gates
- `systems.js` — movement, cart, axe swings, hook physics, the absorb rule, beast AI,
  discovery, quest chain, day/night and weather
- `render.js` — Three.js WebGL renderer: heightfield terrain, shadow-mapped
  sun, per-region fog/light, toon outlines on hero/beasts, rarity rings,
  day/night, region borders, boss arenas/models, hook aim ring +
  pointer, 1500 instanced decor, detailed landmarks, articulated hero,
  god-view camera, compact chips, boss plates, respawn ghosts
- `hud.js` — attribute panel, compass, minimap, quest banner, menu, full
  map, pause and victory settlement
- `main.js` — boot, frame loop, screen flow, staged `?shot=` scenes

Screenshots in `screenshots/` are real renders of this code
(`?shot=` scenes plus staged mid-quest state), taken in headless Chrome at 1280×720.

## Credits / vendored assets (offline, no network loads)
- Three.js r160 + GLTFLoader — MIT, `game/vendor/three.module.min.js`, `game/vendor/gltf-loader.min.js`
- Knight panoply chests — eight self-built treasure chests scattered round the spawn camp (arc lid, iron bands, gold lock, rivets), each holding one procedurally modelled piece (helm/cuirass/pauldrons/gauntlets/greaves/longsword/kite shield/cape) from Lathe/Extrude surfaces with Canvas-textured PBR materials, PMREM room environment, ACES tone mapping, three-point camp lighting; walk up to claim +6 attribute
- Low-poly GLB models — KayKit Knight hero and Quaternius (quaternius.com) animated monsters / ultimate monsters / medieval village, all CC0 1.0, vendored base64 in `game/vendor/models.min.js`
- HUD icons — Lucide (lucide.dev), ISC license, vendored path data in `game/vendor/icons.min.js`
