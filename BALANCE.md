# ABSORB VALE — Balance: target times, danger heat, growth slopes

## Target-time plan (front fast, back slow)

The whole run is paced like a short idle-RPG season: first region in
minutes, later regions stretch. Region clear targets and the 18-quest
chain ETA (⏱ shown on the quest pill and map) both sum to ~39 minutes.

| Region | Clear target | Cumulative | Preferred type | Rec. power (elite) |
|---|---|---|---|---|
| Verdant Meadow | ⏱~3m | 3m | 🪓CUT | ⚡55 |
| Pinewood | ⏱~5m | 8m | 🎯PIERCE | ⚡97 |
| Sunken Marsh | ⏱~7m | 15m | 🎯PIERCE | ⚡139 |
| Frostmere | ⏱~10m | 25m | 🪓CUT | ⚡181 |
| Ember Badlands | ⏱~14m | 39m | 🔨SMASH | ⚡223 |

Quest ETAs run 0.5m → 6.5m across the chain (dense early, sparse late),
summing to the same 39m. Each region also has its own fog colour/distance,
sun tint and ground bounce, so crossing a border changes the air.

## Danger heat 🟢🟡🔴⚫

Minimap, full map, region toast, boss plates and the boss bar all read
recommended power vs yours the same way:

| Ratio rec / yours | Heat | Meaning |
|---|---|---|
| ≤ 0.85 | 🟢 SAFE | you outgrow it |
| ≤ 1.15 | 🟡 FAIR | fair fight |
| ≤ 1.60 | 🔴 DANGEROUS | will hurt |
| > 1.60 | ⚫ DEADLY | not yet |

## Linear difficulty ladder + fight-length targets

Every region is ruled by an ELITE (small boss), a BOSS and a LORD.
Difficulty is one straight ladder, no spikes; HP is tuned to a fight
length at recommended power in real play (dodging charges, ~66% swing
uptime, hook bites and crits mixed in):

```
D (difficulty)      = regionIndex*3 + tierIndex        0..14
recommended power P = 55 + 14*D                        55 -> 251
boss HP             = (300 + 95*D + 80*tier) x tierMult
                      tierMult elite 3.6 / boss 5.6 / lord 7.6
boss bite damage    = round(8 + 1.6*D)   (long fight, softer bite, 1.3s cd)
attribute gain      = 11 + 2*D + 5*tier
fight target        = elite ⏱~30s · boss ⏱~55s · lord ⏱~90s
respawn             = elite/boss NEVER (one-time) · lord 420s charge
```

At 75% / 50% / 25% HP a ruler staggers 💫 for 2.2s and takes +25%
damage, so a 30-90s fight has phases. Boss HP regen while you are far
away is 0.8%/s, so dying and running back does not fully reset it.

Region gates (80 / 115 / 155 / 205) sit below each region's elite
recommendation (97 / 139 / 181 / 223), so you can enter, farm the region's
small targets, then climb elite -> boss -> lord. Player power is the sum
of the six absorbed attributes (start 60, uncapped): small targets pay
+2..7, bosses +11..49, so each rung funds the next.

Estimated real TTK below assumes STR ≈ 0.22·P, the previous region's
best weapon at Lv3, form multiplier at P, 66% swing uptime plus hook/
crit mix. Ember reads fast on purpose: bringing the Glacier Edge
(counter region +50%) melts it — that is the reward for the detour.

| D | Region / Tier | Rec. | HP | Bite | Gain | ⏱ Target | Est. real TTK |
|---|---|---|---|---|---|---|---|
| 0 | Meadow Elite | 55 | 1,080 | 8 | +11 | ~30s | ~23s |
| 1 | Meadow Boss | 69 | 2,660 | 10 | +18 | ~55s | ~49s |
| 2 | Meadow Lord | 83 | 4,940 | 11 | +25 | ~90s | ~81s |
| 3 | Pine Elite | 97 | 2,106 | 13 | +17 | ~30s | ~30s |
| 4 | Pine Boss | 111 | 4,256 | 14 | +24 | ~55s | ~55s |
| 5 | Pine Lord | 125 | 7,106 | 16 | +31 | ~90s | ~84s |
| 6 | Marsh Elite | 139 | 3,132 | 18 | +23 | ~30s | ~35s |
| 7 | Marsh Boss | 153 | 5,852 | 19 | +30 | ~55s | ~60s |
| 8 | Marsh Lord | 167 | 9,272 | 21 | +37 | ~90s | ~76s |
| 9 | Frost Elite | 181 | 4,158 | 22 | +29 | ~30s | ~35s |
| 10 | Frost Boss | 195 | 7,448 | 24 | +36 | ~55s | ~60s |
| 11 | Frost Lord | 209 | 11,438 | 26 | +43 | ~90s | ~87s |
| 12 | Ember Elite | 223 | 5,184 | 27 | +35 | ~30s | ~15s ❄counter |
| 13 | Ember Boss | 237 | 9,044 | 29 | +42 | ~55s | ~25s ❄counter |
| 14 | Ember Lord | 251 | 13,604 | 30 | +49 | ~90s | ~37s ❄counter |

Small targets scale on the same ladder by region rung R (0..4):
beast HP x(1 + 0.35R), beast damage x(1 + 0.25R), beast gain +R,
harvestable HP x(1 + 0.20R) — kill speed stays flat as power climbs.
Beast body scale and overhead rarity ring climb with the rung too
(common → 🟦 at marsh → 🟪 at ember; elite 🟦 / boss 🟪 / lord 🟨).

## Weapon types 🔨SMASH / 🪓CUT / 🎯PIERCE + rarity growth slope ▲

Per-hit damage spreads smash > cut > pierce; swing speed compensates,
so DPS stays close but the feel differs. Matching a region's preferred
type pays +10% (shown on the map, region toast and minimap line).
The bag splits your DPS by type with big numbers.

| Type | Per hit | Swing cd | DPS x | Weapons |
|---|---|---|---|---|
| 🔨 SMASH | x1.30 | x1.18 | 1.10 | Magma / Starfall / Eclipse |
| 🪓 CUT | x1.00 | x1.00 | 1.00 | Plain / Bramble / Glacier / Moonbell |
| 🎯 PIERCE | x0.78 | x0.82 | 0.95 | Fang / Venom / Nightfang / Aurora |

Quality is not just a multiplier — it is a growth slope. Each weapon
level adds flat damage by quality, a 1 : 3.5 : 12 : 40 ladder, shown
as ▲ on every weapon slot and bag cell:

| Tier | Mult | ▲ slope / Lv | Lv10 bonus | Boss weapon | Night weapon |
|---|---|---|---|---|---|
| ⬜ White | x1.00 | ▲0.3 | +2.7 | Bramble Axe | — |
| 🟦 Blue | x1.12 | ▲1.05 | +9.45 | Wolf Fang Hook, Venom Reaver | Starfall Axe |
| 🟪 Purple | x1.28 | ▲3.6 | +32.4 | Glacier Edge | Nightfang Hook, Moonbell Reaver |
| 🟨 Gold | x1.50 | ▲12 | +108 | Magma Cleaver | Aurora Edge, Eclipse Cleaver |

Auto-equip scores quality x attunement x type preference x growth so
far, so a levelled blue can outrank a fresh purple in its home region.

## Evolution target-time curve 🧬

Thresholds 95 / 160 / 260 — gaps of 35, 65, 100 from the 60 start:
first evolution in the first minutes, later ones stretch. The HUD bar
shows current form → next form with ⚡have/need and real progress.

| Form | Power | Scale | Damage | Reach | Thorns |
|---|---|---|---|---|---|
| VALE SPROUT | 60 | x1.00 | x1.00 | +0 | 0 |
| THORNBACK | 95 | x1.15 | x1.15 | +12 | 6 |
| GIANT THORNBACK | 160 | x1.35 | x1.35 | +26 | 12 |
| ELDER THORNBACK | 260 | x1.55 | x1.60 | +42 | 20 |

## Respawn charge timers ⚡↻

Everything regrows on a charge timer after it is chopped/devoured. A
ghost sprout, rarity-coloured charge bar and countdown mark where it
will return; lords also fill a pink charge ring on the map and in the
world. Waiting is a choice, not a mystery.

| Target | Charge |
|---|---|
| Common harvestables | 45s |
| 🟦 Blue rarities (herb, shroom, cactus, ember tree) | 75s |
| 🟪 Purple rarities (crystal, ore, ice shard) | 120s |
| 🟨 Golden clover | 180s |
| Beasts | 60s + 15s per region rung (60–120s) |
| Elite / Boss | **never — one-time, lives once** |
| Lord | 420s — repeatable, farmable, charge ring shown |

Elites and bosses are one-time encounters: kill them once, take the gear
or weapon, and they are gone for good (gold crown on the map). Lords are
the repeatable farm: first kill pays the skill, refights pay the
attribute gain plus a fat skill-XP shard.

## Weapon / skill / gear levels

Farming grows your gear, not just your attributes. Every absorb (tree,
beast, boss) feeds all three tracks:

| Track | Cap | XP from a kill | Level cost | Per level |
|---|---|---|---|---|
| Equipped weapon | Lv10 | gain x2, x2 again in home/counter region | 40 x Lv | ▲ slope flat damage by quality (0.3/1.05/3.6/12), bigger glowing blade |
| Owned skills | Lv5 | gain in home region, gain/4 elsewhere, +120 lord refight shard | 60 x Lv | stronger effect (nova radius/damage, hook recharge, leech %, frost slow/regen, meteor damage) |
| Owned gear | Lv5 | gain on matching material, gain/4 otherwise | 60 x Lv | +2 to its attribute |

So chopping pines in Pinewood levels the Wolf Fang Hook twice as fast and
feeds Phantom Step at full rate, while the same work in Ember barely feeds
either — where you farm is a build decision, and it never conflicts with
the ladder: XP rates scale with the same gain numbers the ladder pays.

## Region weapon attunement

Each boss weapon is attuned to its home region and counters one other:

| Weapon | Home (+35%) | Counter (+50%) | Elsewhere |
|---|---|---|---|
| Bramble Axe | Meadow | Marsh | −20% |
| Wolf Fang Hook | Pinewood | Meadow | −20% |
| Venom Reaver | Marsh | Meadow | −20% |
| Glacier Edge | Frostmere | Ember | −20% |
| Magma Cleaver | Ember | Frostmere | −20% |

Example: in Frostmere the Glacier Edge deals +35%, the Magma Cleaver +50%
(fire melts ice), and every other boss weapon is weakened −20%. The plain
axe is always neutral. Tab / V (or the WPN touch button) cycles owned
weapons; entering a region auto-equips the best owned weapon for it and
the HUD always shows ATTUNED / COUNTER / WEAKENED with the exact number.

## Day/night (4-minute day; night 18:43-05:17)

Daytime beasts use the base numbers above, unchanged. At night:

| Region | Rule | Bite | Speed | Aggro | Leash/roam | Gain |
|---|---|---|---|---|---|---|
| Meadow Meadow | 🔥 FRENZY FRENZY | x1.60 | x1.25 | x1.70 | x2.00 | beast x1.5 |
| Pinewood | 🌙 NIGHT HUNT | x1.15 | x1.35 | x1.45 | x1.50 | beast x1.5 |
| Marsh | ✨ GLOWTIDE | x0.90 | x0.80 | x0.90 | x1.00 | beast x1.25, shroom/crystal/herb x2 |
| Frostmere | 🌌 AURORA FROST | x1.35 | x1.10 | x1.30 | x1.30 | beast x1.5, crystal/ice x2 |
| Ember | 🌋 EMBER SURGE | x1.45 | x1.15 | x1.35 | x1.40 | beast x1.5, ore/ember-tree x1.75 |

Night side quests: at nightfall each region with an unclaimed night
weapon rolls (meadow 30%, pine 40%, marsh 45%, frost 40%, ember 50%);
one success wakes that region's Night Warden at its landmark. Warden
ladder by region rung R: HP 420+260R, bite 16+4R, gain 18+6R, charge
attack like a boss. Kill before dawn to keep the weapon; dawn despawns
the warden and the roll repeats next night.
