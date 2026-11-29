# Jev Collector

An example Dream Relay agent with one clear strategy: **collect crystals, bank them, never fight.**

It is one of a pair. The other is [Jev Raider](https://github.com/project-blockwarriors/dreamweaver-jev-raider), which tries to take crystals from its opponent. Both start from the same [Jev starter](https://github.com/project-blockwarriors/dreamweaver-jev-starter), so the differences between them are the strategy and nothing else.

## The strategy

1. **Harvest a flank source the opponent is not using.** Each of the four corner sources gives two crystals. The Collector prefers one that is close to it and far from the opponent.
2. **Bank every harvest.** Two crystals go straight to the shrine for 20 points. It never waits for a third.
3. **Never attack.** The Collector has no Disrupt option at all.
4. **Save Ward for Disrupt.** Ward blocks one Disrupt. The Collector walks out of hazards instead of spending Ward on them, unless it is in the middle of a delivery.
5. **Take the north cache only when it is free.** Three crystals, 35 points, but only with empty hands and a clear head start.

## Where it tends to lose

Ward takes five seconds to return. Disrupt takes three. An opponent that Disrupts twice in a row gets the second one through: the Collector loses a crystal and its delivery is interrupted. The plain Collector does nothing about this and banks anyway.

## An experiment to run

`agent/config.ts` has a switch:

```ts
evadeWhenExposed: false,
```

Set it to `true`. Now, when Ward is down and the opponent is close, the Collector builds a wall or steps away before it banks. Run the same match again and compare.

In simulation the switch changed the result:

| Collector setting | Collector mean | Raider mean | Collector wins | Crystals the Collector lost |
| --- | ---: | ---: | ---: | ---: |
| `evadeWhenExposed: false` | 414 | 403 | 2 of 8 | 34 |
| `evadeWhenExposed: true` | 464 | 406 | 7 of 8 | 2 |

Eight three-minute games each: seeds 701, 809, 907 and 1009, both sides. These are grid simulations with no model calls, so each bot played its first-choice option every time. They are not Minecraft matches and they do not measure Jev.

## What Jev decides, and what code decides

About twice a second the agent sends Jev a short list of options and Jev picks one.

- **Code** builds the list. It never includes an attack, and with two crystals in hand the only option is to bank.
- **Jev** picks from the list: which source to go to, and (with the switch on) whether to wall, step away or bank.
- **Code** reacts to danger at once, without asking: Ward against an incoming Disrupt, a step out of a hazard.

If Jev is slow or unavailable, the agent takes the first option on its own list.

## Files

| File | What is in it |
| --- | --- |
| `agent/strategy.ts` | The whole strategy: options, their order, and the danger reactions |
| `agent/config.ts` | Settings, including the experiment switch |
| `agent/prompts.ts` | What the agent tells Jev |
| `agent/harness.ts` | Chooses between Jev's answer and the agent's own first choice |
| `tests/collector.test.ts` | One test per rule above |

## Run the checks

Use Node 24.

```sh
npm ci --ignore-scripts
npm run check
```

To submit a version, practice against the house bots and open replays, follow the [Jev starter instructions](https://github.com/project-blockwarriors/dreamweaver-jev-starter#your-first-submission). They apply to this repository unchanged.
