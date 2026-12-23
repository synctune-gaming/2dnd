/** Hosted Windows runners render in software and can stall for over 40 seconds. */
export const ON_SLOW_RUNNER = Boolean(process.env.CI) && process.platform === "win32";
