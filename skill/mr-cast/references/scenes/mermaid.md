# mermaid

A static Mermaid diagram, for a shape no other primitive draws.

## Example

```json
{
  "type": "mermaid",
  "chapter": "Two limiters",
  "title": "One shape, two stores",
  "narration": "Both limiters follow one interface, so the server can use either.",
  "code": "classDiagram\n  class Limiter {\n    <<interface>>\n    +hit(key) number\n  }\n  class RedisLimiter {\n    +hit(key) number\n  }\n  class MemoryLimiter {\n    +hit(key) number\n  }\n  Limiter <|.. RedisLimiter\n  Limiter <|.. MemoryLimiter"
}
```

## Schema and validate notes

`code` holds the Mermaid source. `{{MR_CAST}}/bin/mr-cast validate` parses it and fails on invalid Mermaid and on the diagrams the video cannot draw (`json`, `yaml`, `info`, `c4-beta`, or more than 500 edges), and warns on a flowchart that looks too large to read once it fits the frame. A diagram shrunk under 75% of its size, past readable text, draws a note under it saying so. Run `{{MR_CAST}}/bin/mr-cast still <sceneIndex>` to see that it fits.

`{{MR_CAST}}/bin/mr-cast schema mermaid` prints its fields.

A whole demo: `{{MR_CAST}}/examples/primitives/mermaid/storyboard.json`.
