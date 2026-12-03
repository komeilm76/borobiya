<template>
  <v-card class="app-state-panel bb-motion-rise" elevation="0" rounded="xl" :role="state === 'error' ? 'alert' : 'status'">
    <v-card-text class="app-state-panel__body">
      <span class="app-state-panel__icon" :class="`app-state-panel__icon--${state}`" aria-hidden="true">
        <v-progress-circular v-if="state === 'loading'" indeterminate color="primary" size="28" />
        <v-icon v-else :icon="resolvedIcon" size="30" />
      </span>
      <h2 class="app-state-panel__title">{{ title }}</h2>
      <p v-if="message" class="app-state-panel__message">{{ message }}</p>
      <div v-if="$slots.actions || retryLabel" class="app-state-panel__actions">
        <slot name="actions">
          <v-btn
            v-if="retryLabel"
            color="primary"
            variant="tonal"
            rounded="lg"
            :loading="state === 'loading'"
            @click="emit('retry')"
          >
            {{ retryLabel }}
          </v-btn>
        </slot>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from "vue";

export type AppStatePanelState = "loading" | "error" | "empty" | "success";

const props = withDefaults(defineProps<{
  state?: AppStatePanelState;
  title: string;
  message?: string;
  icon?: string;
  retryLabel?: string;
}>(), {
  state: "empty",
  message: undefined,
  icon: undefined,
  retryLabel: undefined
});

const emit = defineEmits<{ retry: [] }>();

const resolvedIcon = computed(() => {
  if (props.icon) return props.icon;
  switch (props.state) {
    case "error": return "mdi-alert-circle-outline";
    case "success": return "mdi-check-circle-outline";
    case "loading": return "mdi-progress-clock";
    default: return "mdi-inbox-outline";
  }
});
</script>

<style scoped>
.app-state-panel {
  border: 1px solid var(--bb-shell-welcomeEdge);
  background: var(--bb-shell-welcomeBackdrop) !important;
  box-shadow: var(--bb-shadow-feature) !important;
}

.app-state-panel__body {
  display: grid;
  justify-items: center;
  gap: var(--bb-space-two, 16px);
  padding: clamp(1.5rem, 4vw, 2.5rem) !important;
  text-align: center;
}

.app-state-panel__icon {
  display: grid;
  width: 64px;
  height: 64px;
  place-items: center;
  border: 1px solid var(--bb-shell-symbolEdge);
  border-radius: var(--bb-shell-radius-symbol);
  color: var(--bb-shell-symbolInk);
  background: var(--bb-shell-symbolFill);
}

.app-state-panel__icon--error {
  color: rgb(var(--v-theme-error));
}

.app-state-panel__icon--success {
  color: rgb(var(--v-theme-success));
}

.app-state-panel__title {
  margin: 0;
  color: var(--bb-shell-welcomeInk);
  font-size: var(--bb-shell-font-welcomeTitle);
  font-weight: var(--bb-weight-heavy);
  line-height: 1.6;
}

.app-state-panel__message {
  max-width: 34rem;
  margin: 0;
  color: var(--bb-shell-welcomeCopy);
  font-size: var(--bb-shell-font-welcomeCopy);
  line-height: 1.9;
}

.app-state-panel__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--bb-space-two, 16px);
}

@media (prefers-reduced-motion: reduce) {
  .app-state-panel {
    transition: none;
  }
}
</style>
