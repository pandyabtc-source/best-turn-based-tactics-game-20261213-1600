[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/pandyabtc-source/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/pandyabtc-source/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

# Aurora Banner — a frontier tactics skirmish

An original turn-based tactics game that plays offline in a desktop browser
from its own files. Dusk, deep winter, the far north: the Rimeborn are
crossing a frozen river to take your village before dark. Six of the Ember
Covenant — knight, spearwarden, longbow, outrider, pyromancer, dawn cleric —
hold the west bank against seven. Rout them within 12 rounds, or the
crossing falls with the light.

![The bridge fight at dusk](screenshots/1-cover.jpg)

- **Initiative turns**: units act fastest-first; the turn-order strip above
  the field shows who is next, who has moved, who has fallen.
- **Terrain that changes the plan**: pine forest hides you but slows you,
  the frozen river crosses anywhere yet leaves you exposed, the stone
  bridge is the safe road, huts and ember shrines heal, the watchtower
  extends a bow's reach.
- **Abilities that combine**: the outrider's charge, the pyromancer's
  splashing emberburst, the knight's bulwark, the spearwarden's pierce,
  the longbow's deadeye, the cleric's mend — against flankers, a grave-chill
  hexer and the Warlord's dread aura.
- **Honest forecasts**: every strike previews hit, damage, crit and the
  counterattack, with the modifiers named; misses tell you why.
- **All original**: every figure, tree, hut and sound is drawn or
  synthesized in code. No libraries, no assets, no network requests.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Mouse: click to move and strike. Keyboard: arrows/WASD + Enter, `E` wait,
`T` enemy threat, `H` help, `M` mute. Three difficulties: Story, Frontier,
Brutal.

## Hand-in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and
writes `dossier.json` with the vendored make.fun library. The game source is
split by job under `game/src/`: `data` (classes, terrain, map), `state`
(battle and initiative), `pathfinding`, `combat` (forecasts and resolution),
`ai`, `sprites` (every figure), `render` (the field), `hud`, `audio`, and
`main` (flow and input).
