<template>
  <section class="user-shares-page mx-auto w-full max-w-4xl px-4 py-8 sm:px-8" aria-labelledby="user-shares-title">
    <header class="user-shares-page__header">
      <div>
        <p class="user-shares-page__eyebrow">
          <v-icon icon="mdi-crosshairs-gps" size="18" />
          حریم خصوصی و همراهی
        </p>
        <h1 id="user-shares-title">اشتراک موقعیت</h1>
        <p class="user-shares-page__lead">
          ببینید چه کسانی موقعیت شما را می‌بینند، دستگاه پخش‌کنندهٔ هر همراه را تغییر دهید و دسترسی‌ها را مدیریت کنید.
        </p>
      </div>
      <div class="user-shares-page__actions">
        <v-btn class="bb-interactive" to="/_user/map" variant="flat" color="primary" rounded="lg" size="small">
          <v-icon class="me-1" icon="mdi-map-outline" size="18" />
          نقشهٔ همراهان
        </v-btn>
      </div>
    </header>

    <v-alert v-if="shareSuccess && !shareOpen" id="shares-create-success" type="success" variant="tonal"
      rounded="lg" role="status" aria-live="polite" tabindex="-1" closable
      @click:close="shareSuccess = null">{{ shareSuccess }}</v-alert>
    <ShareLists ref="shareLists" :device-settings="deviceSettings" @create="shareOpen = true" @changed="onSharesChanged" />

    <ShareDialog v-model="shareOpen" @shared="onShared" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useDeviceSettings } from "@/composables/use-device-settings";
import { useAuthStore } from "@/stores/auth";
import { shareCreatedMessage } from "@/sharing/share-feedback";
import { shareSessionKey } from "@/sharing/share-submission-fence";
import type { ShareCreatedResult } from "@/sharing/share-form";
import ShareDialog from "@/components/sharing/ShareDialog.vue";
import ShareLists from "@/components/sharing/ShareLists.vue";
import { useBroadcastStore } from "@/stores/broadcast";

const auth = useAuthStore();
const deviceSettings = useDeviceSettings({
  accessToken: computed(() => auth.accessToken),
  accountId: computed(() => auth.user?.id ?? null),
  ensureSession: () => auth.ensureSession()
});
onMounted(() => { void deviceSettings.refresh(); });
const broadcast = useBroadcastStore();
const shareOpen = ref(false);
const shareSuccess = ref<string | null>(null);
const shareLists = ref<{ refresh: () => Promise<void> } | null>(null);

function onShared(result: ShareCreatedResult): void {
  if (!shareOpen.value) return;
  // A second tap on the still-filled form can extend a timed grant. Close after
  // the confirmed write and show its outcome outside the modal instead.
  shareSuccess.value = shareCreatedMessage(result);
  shareOpen.value = false;
  void nextTick(() => document.getElementById("shares-create-success")?.focus({ preventScroll: true }));
  void shareLists.value?.refresh();
  void deviceSettings.refresh();
  void broadcast.refreshPriority();
}

watch(shareOpen, (open) => { if (open) shareSuccess.value = null; });
watch(() => shareSessionKey(auth.user?.id ?? null, auth.accessToken), () => { shareSuccess.value = null; }, { flush: "sync" });

function onSharesChanged(): void {
  void deviceSettings.refresh();
  void broadcast.refreshPriority();
}
</script>

<style scoped>
.user-shares-page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.user-shares-page__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}

.user-shares-page__eyebrow {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin: 0;
  color: var(--bb-color-muted);
  font-size: 0.8rem;
  font-weight: 800;
}

.user-shares-page__header h1 {
  margin: 0.25rem 0 0;
  color: #173b3c;
  font-size: 1.45rem;
  font-weight: 800;
}

.user-shares-page__lead {
  margin: 0.3rem 0 0;
  max-width: 44rem;
  color: rgba(var(--v-theme-on-surface), 0.72);
  font-size: 0.94rem;
  line-height: 1.7;
}

.user-shares-page__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

:global(:root.dark .user-shares-page__header h1) {
  color: #edf5f2;
}
</style>
