# Roadmap

One release a week. Each has one thing worth coming back for, plus fixes and balance. Every fourth release is upkeep: speed, access, tidying, fewer rough edges. Player feedback outranks this list. When the order changes, change `PLANS` in `js/notes.js` too, since players see it.

A feature is done when a player can see it on the map, act on it, read about it in the news, and the soak still passes.

| Version | Headline | What it is | Where it goes | Watch out for |
|---|---|---|---|---|
| 1.1 | Banks | A counting house in the richest two or three towns. Families and workshops deposit coin and borrow to found, repair or ride out a bad month. Interest follows how much of the deposits is lent out. A loss of trust starts a run. The treasury can set a reserve rule and bail a bank out, or not. | New `js/sim/banks.js`, a Map on the world, save columns, a section on the Treasury page, a building, news, one event ("Bank run") | Coin must still add up: deposits are claims, not coin. Extend `audit()` first, then build. Loans must be able to fail. |
| 1.2 | Shares | Families buy into workshops, share the profits and sell up when things look bad. A simple exchange in the port with a price per workshop. | `firms.js` owner becomes a list of holders, firm page shows who owns it, chart of the share price | Old saves have one owner: load that as one holder with everything. The wealth gap will move, so recheck the Gilded few scenario. |
| 1.3 | Sounds of the island | Surf, gulls, hammers, market murmur that rises with trade, a low bell for bad news. Made in the browser, no files. | New `js/ui/sound.js` fed by the camera height and `stat`, a switch in Settings, off until the first tap | Silent by default if the page is hidden. Never louder than speech. |
| 1.4 | Upkeep and a new scenario | Go through feedback, crash log and health figures. Speed on phones. One new scenario. | `dev/tests/scenarios.mjs` needs plans for the new scenario | |
| 1.5 | The mainland | The port trades with ships at prices that drift on their own. Tariffs, a harbour master, smugglers if the tariff is steep. | `merchants.js`, a policy lever, an event for a blockade | Coin now enters and leaves the island: count it in `money`. Prices settle nearer the mainland's, so the soak limits need a look. |
| 1.6 | Tired soil | Fields wear out and recover fallow. Farmers rotate wheat, beans and pasture. | `worldgen` fertility stays fixed, add a per-field `soil` value, tint the field on the map | Famine rate. Compare soak `starved` before and after. |
| 1.7 | Hungry crowds | When a town goes short for long enough people take to the square: a petition, then a riot. The answer is the player's: relief, a price cap, guards, or wait. | Town `anger` value, an event with choices in the Fate page, crowd on the map | Keep it rare: about once in five years when things run well. |
| 1.8 | Upkeep and a weekly island | Everyone gets the same seed for a week, with a goal. Best result kept locally. | Seed from the ISO week, a card on the opening screen | No server: a shared table needs the `db` rules changed and a line of disclosure. |
| Later | Glass and paper, a council that votes on the rules, family trees, bridges, a second island | | | |

## Ideas from players

None yet. Add each one here with the date and the number of people who asked, and say in the log what was done about it.

## Known rough edges

- Between a fifth and a quarter of merchants are idle at any time (seeds 1, 4 and 6 over ten years), and nothing on the map shows they are waiting for a better price.
- After fifty years about one adult in ten is out of work, and another one in seven lives by a town trade. Demand for goods levels off once homes have five rooms and every public building stands. Something new to want (glass and paper, shares) is the cure, not more jobs by decree.
- Population growth leans on arrivals by boat. Over the same ten years deaths outnumbered births on two of the three islands.
- With the camera close, the ring around a selected town is as wide as a street. It should get thinner as the camera comes down.
- On phones the open sheet leaves little room for the map. A half-height sheet would help.
