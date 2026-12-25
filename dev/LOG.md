# Developer log

Newest first. Each entry: what shipped, what the feedback, crash log and health figures said, what was measured, what is left. This is the memory between sessions, so write down whatever the next one needs to know.

## 1.0.1, 25 December 2026

Two faults found by watching islands for longer than the release tests did. No feedback, crash reports or health figures yet.

**Old islands ran out of work.** Average unemployment looked fine, but by decade it climbed from 2% to between 18 and 23% by year 60. Nobody was starving: people wanted no more goods, and those without a workshop place lived well off odd jobs yet counted as jobless, which cut births, arrivals and mood. People now settle into a town trade (`JOB.trade`) where odd jobs pay a living and drop it when they do not. In the last ten of 60 years 8 to 10% are out of work. The soak now judges the last ten years on their own.

**The Prices figure leapt.** By 12 to 31% in a day, because a town that ran out of a good lost its say overnight, and because a few loaves sold at a panic price counted like a full market. Towns now fade out of and into the average, and thin days weigh less. Biggest move in eight years: 6 to 9%.

What the first tries got wrong, so that nobody repeats them:

- Counting barbers as fully employed when pay is set. Workshops had to outbid them, bread went up and The hungry years became nearly unwinnable. Pay, founding and arrivals now look at `slack` (jobless plus town trades), and only mood, births and the tile look at `unemp`.
- Tying them to their town. Families in a drought town stayed and starved. A trade must not count as a reason to stay.
- Calming the working price `e5` on thin days. Buyers and sellers use it, and falling prices got stuck. The calm one, `see`, is for the Prices figure only.

Measured on the release build: 8 of 8 islands healthy over 20 years, 4 of 4 over 60, all three scenarios winnable and none by doing nothing. The scenario check had passed "tax and share out" on two lucky games, and over 24 games it won 15. The check now plays four games a plan and has a stronger one for Gilded few.

Saves: new columns `slack`, `spare`, `see` and `wt`, new job number 5. Saves from 1.0.0 open.

## 1.0.0, 24 December 2026

First release. Six towns, ten goods, ten trades, eleven events, three scenarios.

Measured on the release build:

- Soak, seeds 1 to 8, 20 years each: 8 of 8 healthy. Population 423 to 805, average unemployment 2 to 7%, hunger deaths 24 to 48 over the 20 years, 5.2 ms a day on a 4-core server.
- Scenarios: doing nothing loses all three. Winning plans: "help the farms" or "open the store" for The hungry years, "tax and share out" for Gilded few, "hoard the coin" for Hollow coin.
- Save size about 100 KB at 460 people, 124 KB at 552.

Left open: see "Known rough edges" in the roadmap.

Rehearsal of the weekly job on 2026-12-25: access, tests and publishing work from a scheduled session.
