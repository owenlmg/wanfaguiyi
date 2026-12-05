<script setup lang="ts">
// Unified vector SVG icon set for 《万法归一》 V4 — ZERO Emoji anywhere!
defineProps<{
  name:
    | 'nav-battle'
    | 'nav-cultivate'
    | 'nav-ring'
    | 'nav-record'
    | 'nav-tianji'
    | 'stone'
    | 'daoyuan'
    | 'back'
    | 'check'
    | 'lock'
    | 'natal'
    | 'upgrade'
    | 'breakthrough'
    | 'erode'
    | 'shield'
    | 'daoart'
    | 'treasure'
    | 'danger'
    | 'safe'
    | 'free'
    | 'mirror'
    | 'sound'
    | 'music'
    | 'power'
    | 'mul'
    | 'util'
    | 'filter'
    | 'chevron-down'
    | 'el-金'
    | 'el-木'
    | 'el-水'
    | 'el-火'
    | 'el-土'
    | 'el-雷'
    | 'el-风'
    | 'el-阴'
    | 'el-阳'
    | 'el-时'
    | 'el-无'
  size?: number
}>()
</script>

<template>
  <svg
    :width="size ?? 20"
    :height="size ?? 20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    style="flex-shrink: 0; display: inline-block; vertical-align: middle"
  >
    <!-- Navigation -->
    <template v-if="name === 'nav-battle'">
      <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
      <path d="M13 19l6-6" />
      <path d="M16 16l4 4" />
      <path d="M19 21l2-2" />
      <path d="M9.5 17.5L21 6V3h-3L6.5 14.5" />
    </template>
    <template v-else-if="name === 'nav-cultivate'">
      <circle cx="12" cy="6" r="2.5" />
      <path d="M12 10v5" />
      <path d="M7 14c1.5-1.5 3.5-2 5-2s3.5.5 5 2" />
      <path d="M5 19c2-1.5 4.5-2 7-2s5 .5 7 2" />
    </template>
    <template v-else-if="name === 'nav-ring'">
      <circle cx="12" cy="13" r="6.5" />
      <polygon points="12 3 15 6.5 12 8.5 9 6.5" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'nav-record'">
      <path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
      <path d="M8 9h7M8 13h7M8 17h4" />
    </template>
    <template v-else-if="name === 'nav-tianji'">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
    </template>

    <!-- Currencies -->
    <template v-else-if="name === 'stone'">
      <polygon points="12 2 18 9 12 22 6 9" fill="rgba(101,174,227,0.28)" stroke="#7ED0FF" />
      <path d="M6 9h12M12 2v20" stroke="#7ED0FF" stroke-width="1.2" />
    </template>
    <template v-else-if="name === 'daoyuan'">
      <circle cx="12" cy="12" r="8" fill="rgba(232,196,123,0.2)" stroke="#FFE2A1" />
      <path d="M12 4a4 4 0 0 1 0 8 4 4 0 0 0 0 8" stroke="#FFE2A1" />
      <circle cx="12" cy="8" r="1.2" fill="#FFE2A1" stroke="none" />
      <circle cx="12" cy="16" r="1.2" fill="#0B1019" stroke="#FFE2A1" />
    </template>

    <!-- Common UI -->
    <template v-else-if="name === 'back'">
      <path d="M15 18l-6-6 6-6" />
    </template>
    <template v-else-if="name === 'check'">
      <polyline points="20 6 9 17 4 12" />
    </template>
    <template v-else-if="name === 'lock'">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </template>
    <template v-else-if="name === 'natal'">
      <polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3" fill="currentColor" />
    </template>
    <template v-else-if="name === 'upgrade'">
      <path d="M12 19V5M5 12l7-7 7 7" />
    </template>
    <template v-else-if="name === 'breakthrough'">
      <path d="M12 2l2.5 6.5L21 11l-6.5 2.5L12 20l-2.5-6.5L3 11l6.5-2.5z" fill="currentColor" />
    </template>
    <template v-else-if="name === 'erode'">
      <path d="M12 3c-2 4-6 6-6 11a6 6 0 0 0 12 0c0-5-4-7-6-11z" />
      <path d="M9 14l6-4M15 14l-6-4" />
    </template>
    <template v-else-if="name === 'shield'">
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
    </template>
    <template v-else-if="name === 'daoart'">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />
    </template>
    <template v-else-if="name === 'treasure'">
      <path d="M9 4h6M10 4v3a4 4 0 0 0-3 4 5 5 0 0 0 10 0 4 4 0 0 0-3-4V4" />
      <path d="M8 17h8" />
    </template>
    <template v-else-if="name === 'danger'">
      <path d="M12 3L2 20h20L12 3z" />
      <path d="M12 9v5M12 17h.01" />
    </template>
    <template v-else-if="name === 'safe'">
      <circle cx="12" cy="12" r="9" />
      <polyline points="8.5 12.5 11 15 16 9.5" />
    </template>
    <template v-else-if="name === 'free'">
      <path d="M3 12h14a3 3 0 1 0-3-3M3 17h10a2.5 2.5 0 1 1-2.5 2.5" />
    </template>
    <template v-else-if="name === 'mirror'">
      <rect x="4" y="4" width="11" height="13" rx="2" />
      <rect x="9" y="7" width="11" height="13" rx="2" stroke-dasharray="2 2" />
    </template>
    <template v-else-if="name === 'sound'">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9.5 9.5 0 0 1 0 14" />
    </template>
    <template v-else-if="name === 'music'">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </template>

    <!-- Shared Scoreboard & Card Face Gain Icons -->
    <template v-else-if="name === 'power'">
      <!-- Sharp spirit-blade diamond (warm gold) -->
      <path d="M12 2L16.2 10.5L12 22L7.8 10.5Z" fill="currentColor" stroke="none" />
      <path d="M4.5 11.2h15" stroke="currentColor" stroke-width="2" />
    </template>
    <template v-else-if="name === 'mul'">
      <!-- Four-point star radiance (ice blue) -->
      <path d="M12 1.8L14.9 9.1L22.2 12L14.9 14.9L12 22.2L9.1 14.9L1.8 12L9.1 9.1Z" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'util'">
      <!-- Jade spirit-spark diamond -->
      <polygon points="12 3 20 12 12 21 4 12" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2" />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'filter'">
      <path d="M3 5h18l-7 8v5l-4 2v-7L3 5z" />
    </template>
    <template v-else-if="name === 'chevron-down'">
      <polyline points="6 9 12 15 18 9" />
    </template>

    <!-- Elements -->
    <template v-else-if="name === 'el-金'">
      <polygon points="12 2 20 12 12 22 4 12" />
      <path d="M12 6v12" />
    </template>
    <template v-else-if="name === 'el-木'">
      <path d="M12 21V9M12 9C7 9 5 5 5 3c4 0 7 2 7 6zM12 13c5 0 7-4 7-6-4 0-7 2-7 6z" />
    </template>
    <template v-else-if="name === 'el-水'">
      <path d="M12 3c4 5.5 6 9 6 12a6 6 0 1 1-12 0c0-3 2-6.5 6-12z" />
    </template>
    <template v-else-if="name === 'el-火'">
      <path d="M12 2c2 4 6 6.5 6 12a6 6 0 1 1-12 0c0-3.5 2-6 3.5-8 .5 2 2 2.5 2.5 1 0-2 0-3.5 0-5z" />
    </template>
    <template v-else-if="name === 'el-土'">
      <polygon points="3 19 10 6 15 14 18 10 21 19" />
    </template>
    <template v-else-if="name === 'el-雷'">
      <polygon points="13 2 4 14 11 14 10 22 20 10 13 10" />
    </template>
    <template v-else-if="name === 'el-风'">
      <path d="M3 10h13a3 3 0 1 0-3-3M3 15h15a2.5 2.5 0 1 1-2.5 2.5" />
    </template>
    <template v-else-if="name === 'el-阴'">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </template>
    <template v-else-if="name === 'el-阳'">
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
    </template>
    <template v-else-if="name === 'el-时'">
      <path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" />
    </template>
    <template v-else>
      <circle cx="12" cy="12" r="7" />
    </template>
  </svg>
</template>
