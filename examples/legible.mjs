// The board's drawings are read in a small player. A generator names the drawings whose smallest labels would fall
// under what reads there, each by its picture's name or its scene's index, with the smallest size their text is set at.
const raised = (svg, floor) =>
  svg.replace(/font-size="([\d.]+)"/g, (_m, size) => `font-size="${Math.max(floor, Number(size))}"`);

export const legible = (story, floors) => ({
  ...story,
  pictures:
    story.pictures &&
    Object.fromEntries(
      Object.entries(story.pictures).map(([name, svg]) => [name, floors[name] ? raised(svg, floors[name]) : svg]),
    ),
  scenes: story.scenes.map((s, i) => (s.svg && floors[i] ? { ...s, svg: raised(s.svg, floors[i]) } : s)),
});
