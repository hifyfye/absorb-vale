# ABSORB VALE: AIM THE HOOK · DEVOUR BY DAY · HUNT BY NIGHT — 5 REGIONS · 15 BOSSES · ⏱39 MIN · 🔨🪓🎯 TYPES · ⬜🟦🟪🟨 ▲GROWTH

## One-line pitch
A WebGL low-poly 3D open world (Three.js, OrthographicCamera god view, rotate Q/R, wheel zoom)
where progression is devouring: every tree, rock, crystal and beast carries
its attribute overhead, and chopping or hook-devouring it absorbs that
attribute permanently with no cap. Five bordered regions are each ruled by
an ELITE, a BOSS and a LORD (15 bosses, linear difficulty ladder); devouring
them pays 15 permanent rewards — gear, region-attuned weapons and skills.

## Shown in the screenshots
- **1-cover** — menu over the live 3D vale: KayKit Knight hero front and
  centre facing the camera, village, forest, rocks and pond behind,
  title + 15 bosses / 5 regions / 12 landmarks / 18 quests line and the
  start button — character, world and content counts in one frame
- **2-knight-chests** — far view over the spawn camp: the knight's panoply
  (plumed helm, cuirass, pauldrons, gauntlets, greaves, longsword, kite
  shield, wine cape) split into eight self-built treasure chests scattered
  round the camp, arc lids ajar, gold beams and rings up, each piece
  hovering over its chest; village, roads and pond behind, minimap and
  weapon slots up — walk up to a chest to claim the piece (+6 attribute)
- **3-ember-tyrant** — Ember Badlands at dusk: Forge Tyrant boss in its
  arena ring, stagger floater, banner reading Magma Cleaver +50% COUNTER
  (region weapon attunement), dead trees, ore and cactus chips overhead
- **4-marsh-night** — Sunken Marsh night side quest: Moonbell Lurker
  warden on the lantern-dock pond, banner for the purple Moonbell Reaver
  before dawn, hero on the dock boards, moon badge on the minimap

## Systems (all real, all offline)
- **Hook aim ring + pointer** — hold F / right-click / HOOK: a range circle
  (radius = real hook reach, MAG + Wolf Fang Hook stretch it) and pointer
  reticle appear; drag to choose direction and distance, release to throw
  exactly there. Beasts are dragged in and devoured for 2.3x damage,
  stronger prey snaps the chain (NOT ENOUGH POWER), bosses latch and reel
  you in for a bite, rooted targets grapple you in
- **15 bosses, linear ladder** — 5 regions x ELITE/BOSS/LORD in torch-lit
  arenas with crowns, halos, aura rings, charge attacks and HP bars.
  Difficulty D=0..14: recommended power 55+14D,
  HP (300+95D+80*tier) x3.6/5.6/7.6 by tier tuned to fight targets
  elite ⏱~30s / boss ⏱~55s / lord ⏱~90s, bite round(8+1.6D),
  gain 11+2D+5*tier, 💫 stagger phases at 75/50/25% HP (BALANCE.md)
- **15 rewards** — elites drop gear (+attributes/mitigation), bosses drop
  weapons (damage/poison/burn/freeze/hook range), lords drop skills
  (Verdant Nova AoE, Phantom Step hook recharge, Marsh Leech lifesteal,
  Frost Armor freeze+regen, Ember Meteor crit explosions)
- **Region weapon attunement** — +35% home region, +50% counter region
  (Magma melts Frostmere, Glacier quenches Ember…), -20% elsewhere, plain
  axe neutral; Tab/V cycles, region entry auto-equips the best, HUD shows
  ATTUNED/COUNTER/WEAKENED with the number
- **Respawn charge timers** — common 45s, 🟦 75s, 🟪 120s, 🟨 clover
  180s, beasts 60-120s by region, lords 420s, elites/bosses one-time;
  ghost sprout + rarity charge bar + countdown, lord charge ring on map
- **Permanent uncapped attributes** — 379 harvestables/beasts (46 beasts)
  + 15 bosses from fixed tables; power = sum of all six
- **Specialisation multiplier** — absorbing one attribute raises its payout
  x1.00 -> x3.00 in +0.25 steps per 25 points, shown on chips and panel
- **Weakness counters** — every kind is weak to one attribute; if it matches
  your dominant attribute, hits deal 1.6x and chips read WEAK!
- **12 material upgrades** — 6 of a material unlocks a permanent perk
  (regen, crit, damage, thorns, frost aura, reach, XP, swing speed…)
- **4 power gates** — Pinewood 80 / Marsh 115 / Frostmere 155 / Ember 205;
  locked biomes bounce you back with NOT ENOUGH POWER, open forever after
- **3 evolutions, target-time curve** — THORNBACK 95 / GIANT 160 /
  ELDER 260 (gaps 35/65/100), HUD bar to next form; scale, damage,
  reach and thorns all grow per form
- **Target-time plan + danger heat** — region targets ⏱3/5/7/10/14m
  (cumulative 39m), quest ETAs sum to 39m, map/minimap/boss plates
  heat-tinted 🟢SAFE 🟡FAIR 🔴DANGEROUS ⚫DEADLY by recommended vs your power;
  each region prefers a weapon type (+10%) and has its own fog/light
- **Weapon types + growth slopes** — 🔨SMASH x1.30 slow / 🪓CUT x1.00 /
  🎯PIERCE x0.78 fast; quality slope ▲0.3/1.05/3.6/12 flat damage per
  level (1:3.5:12:40) on every slot; bag DPS split by type
- **True 3D (WebGL)** — Three.js r160 vendored in game/vendor/ (MIT),
  OrthographicCamera god view, shadow-mapped directional sun with fog and
  day/night/dusk lighting, hemisphere fill, stars at night, rain/snow
  precipitation, drifting low-poly clouds, snow-capped border mountains,
  heightfield terrain with biome vertex colours, raised road ribbons,
  translucent ponds, exactly 1500 instanced decor pieces
  (grass/flowers/bushes/rocks/mushrooms/lanterns/signposts), 12 modelled
  landmarks (lit windows, waving flags, chimneys, rotating windmill
  blades, bell tower, moored boat), species-differentiated beasts with
  leg-cycle animation, articulated hero (face, hair, headband, cape,
  pauldrons, gemmed axe; shoulder/elbow, hip/knee joints, walk cycle,
  axe-swing arc, hook arm), quest light beam, power-gate barriers,
  Canvas HUD overlay with projected attribute chips and floaters
- **Open world** — 5200x3800 vale, 5 biomes, 12 named landmarks, road
  network with speed bonus vs wilds shortcuts, ponds, gold route line,
  compass, minimap and full map sharing one renderer
- **Day/night + weapon quality** — 4-minute clock (HUD ☀/☾ HH:MM + phase
  countdown); day beasts unchanged, night rules per region (meadow
  🔥 FRENZY +60% bite/+25% speed/~2x aggro-leash/+50% gain, pine night
  hunt, marsh glowtide double harvest, frost aurora, ember surge);
  each nightfall regions roll 30-50% to wake a Night Warden side quest —
  kill before dawn for a stronger weapon, dawn despawns it. Quality
  ⬜ white x1.00 / 🟦 blue x1.12 / 🟪 purple x1.28 / 🟨 gold x1.50 real
  damage × attunement × weapon level; 5 boss + 5 night weapons, tier
  shown in HUD/tray/plates/blade
- **Knight panoply chests** — eight procedurally built chests (arc lid,
  iron bands, gold lock, rivets, wood-grain Canvas texture) scattered
  round the spawn camp, each holding one piece of the knight set built
  from Lathe/Extrude curved surfaces with Canvas-textured PBR materials,
  a PMREM room environment, ACES tone mapping and a three-point light
  rig over the camp; walk up to claim +6 of its attribute
- **18-quest chain**, trail carts (E), weather, menu -> play ->
  map/pause -> victory settlement -> play again; death keeps your power

## Source outline
`game/index.html` + 11 system modules under `game/js/` (config, bosses, night, worldgen,
input, audio, devour, systems, render, hud, main — classic scripts, zero
network requests, zero assets). Pipeline: design tables -> seeded worldgen
-> input -> simulation (movement, gates, hook, swings, absorb, evolution,
beast AI, quests, day/night) -> 3D polygon renderer -> HUD/minimap/map/
menu/settlement -> main loop with `?shot=cover|map|night|victory` scenes.
