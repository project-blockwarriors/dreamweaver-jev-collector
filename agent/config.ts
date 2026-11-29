/** Commit your settings: hosted matches do not inherit your development environment. */
export const config = {
  mode: 'jev' as 'scripted' | 'jev' | 'hybrid',
  // The Collector banks every flank harvest (two crystals) and never waits for a third.
  bankAt: 2,
  commitmentTicks: 40,
  collector: {
    // Skip a source when the opponent stands this close to it.
    crowdedCells: 5,
    // EXPERIMENT SWITCH. false: the plain Collector trusts Ward and its route, and heads for the shrine regardless.
    // true: with Ward down and the opponent close, it walls off or steps away before banking.
    evadeWhenExposed: false,
    // Carrying crystals with Ward down and the opponent this close counts as exposed.
    exposedCells: 5,
    // Give up evading when Ward is further away than this; bank and accept the risk.
    maxWardWaitTicks: 60,
    // Take the north cache only with empty hands and this much of a head start.
    cacheLeadTicks: 8,
  },
  jev: { intervalTicks: 10, maxCalls: 300, timeoutMs: 800, maxAgeTicks: 16, choiceTicks: 20 },
  planner: { intervalTicks: 200, maxCalls: 12, timeoutMs: 8000, maxAgeTicks: 160, planTicks: 200 },
  maxRequestBytes: 11000,
  maxTotalRequestBytes: 1800000,
  traceEveryTicks: 20,
};
export type Config = typeof config;
