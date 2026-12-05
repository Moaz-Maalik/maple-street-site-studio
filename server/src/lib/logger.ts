export type Log = (message: string, extra?: unknown) => void;

export const consoleLog: Log = (message, extra) => console.error(`[site-studio] ${message}`, extra ?? '');

/** For tests. */
export const silentLog: Log = () => {};
