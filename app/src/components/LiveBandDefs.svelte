<script lang="ts">
  // The hatches of the Androgynous band (faint, strong) and of the no-voice overlay. `prefix` keeps the ids of one SVG apart.
  let { prefix }: { prefix: string } = $props();
</script>

<defs>
  <pattern
    id="{prefix}-h"
    width="6"
    height="6"
    patternUnits="userSpaceOnUse"
    patternTransform="rotate(45)"
  >
    <rect width="6" height="6" fill="var(--surface-3)" />
    <line
      x1="0"
      y1="0"
      x2="0"
      y2="6"
      stroke="var(--text-muted)"
      stroke-opacity=".3"
      stroke-width="2"
    />
  </pattern>
  <pattern
    id="{prefix}-k"
    width="6"
    height="6"
    patternUnits="userSpaceOnUse"
    patternTransform="rotate(45)"
  >
    <rect width="6" height="6" fill="var(--surface-3)" />
    <line
      x1="0"
      y1="0"
      x2="0"
      y2="6"
      stroke="var(--text-muted)"
      stroke-opacity=".55"
      stroke-width="2.5"
    />
  </pattern>
  <pattern
    id="{prefix}-n"
    width="6"
    height="6"
    patternUnits="userSpaceOnUse"
    patternTransform="rotate(45)"
  >
    <line
      x1="0"
      y1="0"
      x2="0"
      y2="6"
      stroke="var(--text-muted)"
      stroke-opacity=".45"
      stroke-width="2"
    />
  </pattern>
</defs>
