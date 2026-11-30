import type { TerminalEntry } from '../src/types';

/** A terminal entry's output, one string per line as written. */
export declare function expandTerminalTabs(line: string): string;
export declare function outputLines(entry: TerminalEntry): string[];
