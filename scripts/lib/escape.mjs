// Text that comes from a package or a registry, made safe to print in a workflow log or to put into Markdown.

/**
 * One line: a line break would let the text start a line with a workflow command, and `##[` is the runner's older form
 * of one, which it reads anywhere in a line.
 */
export const oneLine = (text) =>
  String(text)
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('##[', '## [');

/** The message of a `::error::` command, as the runner decodes it. */
export const commandData = (text) => oneLine(String(text).replaceAll('%', '%25'));

/** A property of a `::error::` command, such as its title. */
export const commandProperty = (text) => commandData(text).replaceAll(':', '%3A').replaceAll(',', '%2C');

// Zero width: put after `@`, `#`, the colon of `://` or `www`, it keeps GitHub from making a mention or a link.
const GAP = String.fromCodePoint(0x200b);

/** Text as GitHub Markdown shows it, with nothing of its own: no markup, HTML, mention or link. */
export const markdown = (text) =>
  oneLine(text)
    .replace(/[\\`*_[\]()<>#|~&]/g, '\\$&')
    .replace(/[@#]|:(?=\/\/)|www(?=\.)/gi, `$&${GAP}`);

/** Text as a code span, which a table may hold: nothing in it ends the span or the cell. */
export const code = (text) => `\`${oneLine(text).replaceAll('`', "'").replaceAll('|', '\\|')}\``;
