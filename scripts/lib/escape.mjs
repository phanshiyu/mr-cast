// Text that comes from a package or a registry, made safe to print in a workflow log.

/**
 * One line: a line break would let the text start a line with a workflow command, and `##[` is the runner's older form
 * of one, which it reads anywhere in a line.
 */
const oneLine = (text) =>
  String(text)
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('##[', '## [');

/** The message of a `::error::` command, as the runner decodes it. */
export const commandData = (text) => oneLine(String(text).replaceAll('%', '%25'));
