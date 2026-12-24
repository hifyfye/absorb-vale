# UI layout notes (structure learned, all artwork redrawn here)

Reference proportions measured from idle-RPG screenshots + bundle structure:
- Portrait-first canvas, reference resolution class 1080x2338 (9:19.5).
- Avatar circle ~16% of width top-left, level badge overlapping its bottom,
  power number under it; quest mail envelope beside it with red seal badge.
- Trophy anchor mid-left (~31% height) with count and a dark timer pill.
- Round minimap ~41% of width top-right, thick white rim, fog wash,
  danger-heat tint per region, + badge outside the rim.
- Shop / bag square buttons ~15% of width on the right rail.
- Bottom hotbar spans ~96% width: translucent square slots, type badge
  top-left, lock overlapping top-right, level bottom-right, quality frame.
- Big translucent joystick ring bottom-centre (portrait), skill circles
  bottom-right with the chop button largest.
- Overhead bars: thick green bar + huge white outlined number inside for
  beasts/bosses; red bar + level/heart for the hero.
- Backpack = dark stats band (DPS/HP/REGEN huge icon+number, 3x2 type
  cells with green weapon bonus) over a brown sheet (tabs, weapon grid,
  equipped slot bar pinned to the bottom, pink close button). Info button
  swaps the sheet for attribute detail rows.
- Type scale at 390px width: body 15-20px, titles 30-34px, all bold
  rounded with a dark brown outline and drop shadow.
- Sprite/icon structure: square atlas cells (128/256), one icon per cell,
  quality shown by frame colour, never by shrinking the icon.
- Character/monster materials: flat low-poly colour + black outline shell
  + rim light + tinted shadow colour per biome.

## IL2CPP logic layer (metadata v31, 13251 types / 76302 methods recovered)
- HealthBar.get_IsEnemy + playerUnit/unit fields: bar colour by enemy flag -> player green, enemy red.
- PlayerConfig.StartingWeapon + ItemSlotKeys (Weapon_1..4, Weapon_5_Vip, Helmet_1, Shield_1, Accessory_*) + ItemSlotModel.UnlockedByDefault/IsVip: start with ONE weapon, other slots locked, VIP slot separate.
- No Trophy/Fishing identifiers in metadata or literals; trophy icon = Achievements (AchievementsModel, AchievementsUnlockedView, LeaderboardView separate).
- Fish = Fauna (FishSchool, CollectFishWaters, IsFishWater), no fishing minigame class; context buttons = ProximityViewComponent{ShowDistance,AlwaysVisible} + ProximityViewDistanceSystem{HideBuffer} hysteresis.

## Butcher Hero (com.multicastgames.butcher v2.2.1) resource teardown 2026-12-24
- Downloaded base APK 138MB from public mirror (AndroidPot, Google-signed split); NOT run: this VM has no adb/emulator/Java and the build is arm64 split + Play services. Static sandbox parse only (UnityPy), no assets copied.
- Same codebase family as Devour: Addressables bundles main_scenes 31MB (22005 GameObjects, 1248 Mesh, 1071 ParticleSystem, 691 SpriteRenderer), ui_assets 8.3MB (10444 MonoBehaviour, 7940 RectTransform, 225 Sprite), shared_assets 10MB (812 Sprite, 5 SpriteAtlas, 169 Texture2D, 125 AudioClip).
- Configs present: Combat Balance, Player, Quest, Achievements, Boss Tower, Enemy Attack Timings, Locations, Blacksmith/Accessory/Amulet balance — numeric design is table-driven per system, not hard-coded.
- Roads/grounds are per-island named meshes (ArcticRoad, FrozenForestRoad, ItalyRoad, Ground_Volcanic...): textured ground/road materials per biome, blob+real shadows (BodyShadow).
- Applied here: CC0 GLB models (Kenney/Quaternius) replace procedural hero/beasts/trees/rocks, Lucide ISC icons replace emoji HUD glyphs, HP bars shrunk (beast 88x24->56x13, boss 27->16, player 116x25->72x14), cobble/dirt road texture with stone edges + ruts, ground speckle texture, blob shadows + castShadow on models.

## Gameplay-video teardown 2026-12-24 (Butcher Hero walkthrough frames)
- Source: public YouTube walkthrough (L2vpnJNtM8w), 60-180s segment extracted
  with yt-dlp + ffmpeg frame tiles, inspected visually. Devour trailer formats
  were unavailable to yt-dlp; same studio/codebase family, Butcher frames used.
- Kill payoff in video: ONE small white icon+N floater (e.g. +14/+21) drifting
  up from the corpse, small damage numbers at the hit point, monster simply
  disappears/shrinks, respawn shown as a small green timer ring. No name
  plate, no centre toast, no multiplier text on ordinary kills.
- Entity labels in video: only a slim red HP bar + white HP number over
  beasts; harvestables unlabelled until close. Screen stays clean.
- Minimap in video: round, LOCAL follow window (not whole island), terrain +
  cobble roads + trees readable under a light fog wash, red enemy dots,
  hero centred. Guidance is directional, not textual.
- Applied here: absorb orbs fly corpse->hero and pop, single icon+N floater
  (combo fire only every 8), damage numbers small with crit pop, chips only
  nearest 6/8 and only beasts/damaged/rare/very-close, HP bars only when
  damaged or close, boss plate shortened to tier+name+reward icon, local
  follow minimap (1750u span, red beast dots, clamped boss/quest markers,
  N marker), off-screen quest edge arrow with distance.
