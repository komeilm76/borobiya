<template>
  <v-dialog :close-on-back="false" data-v2-back="offer" :model-value="intent.open" :fullscreen="isPhone" :max-width="isPhone ? undefined : '54rem'" scrollable
    :persistent="!!inbox.decidingId" aria-labelledby="v2-offers-title" @update:model-value="visible => { if (!visible) close(); }"
    @after-leave="restoreFocus">
    <v-card rounded="xl" dir="rtl">
      <v-card-title class="v2-offer-review__heading"><h2 id="v2-offers-title">بررسی پیشنهاد مأموریت</h2>
        <v-btn icon="mdi-close" variant="text" aria-label="بستن پیشنهادهای مأموریت" :disabled="!!inbox.decidingId" @click="close" /></v-card-title>
      <v-card-text>
        <v-alert v-if="intent.invalid || missing" type="warning" variant="tonal" role="alert">
          {{ intent.invalid ? 'پیوند پیشنهاد معتبر نیست.' : 'این پیشنهاد در فهرست فعلی شما موجود نیست؛ ممکن است پایان یافته یا در صفحهٔ دیگری باشد.' }}
          <v-btn variant="text" @click="showInbox">نمایش فهرست پیشنهادها</v-btn>
          <v-btn v-if="missing" variant="text" :loading="inbox.loading" @click="inbox.refresh()">بررسی دوباره</v-btn>
        </v-alert>
        <ProposalInboxContent ref="content" back-owner="offer" v-if="intent.open && !intent.invalid && !missing" :selected-offer-id="intent.offerId"
          mission-map-path="/_user/map_v2" @close="close" />
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useIsPhone } from "@/composables/useMediaQuery";
import { useAuthStore } from "@/stores/auth";
import { useProposalInboxStore } from "@/stores/proposal-inbox";
import { accountSessionKey } from "@/composables/device-identity";
import { offerReviewIntent, withoutOfferReview } from "@/map-v2/offer-review-query";
const ProposalInboxContent = defineAsyncComponent(() => import("@/components/shell/ProposalInboxContent.vue"));
const route = useRoute(), router = useRouter(), inbox = useProposalInboxStore(), auth = useAuthStore();
const isPhone = useIsPhone();
const content = ref<{ dismiss: () => boolean } | null>(null);
const intent = computed(() => offerReviewIntent(route.query));
const missing = computed(() => !!intent.value.offerId && !inbox.loading && !inbox.failed &&
  !inbox.proposals.some(offer => offer.id === intent.value.offerId) && inbox.acceptedOffer?.id !== intent.value.offerId);
function removeReview(): void {
  if (route.name !== "user-map-v2") return;
  void router.replace({ query: withoutOfferReview(route.query), hash: route.hash });
}
function close(): void { if (!inbox.decidingId) removeReview(); }
// The outer query replacement must wait for the cancelled pop's restoration.
function dismiss(): boolean | (() => void) {
  if (!intent.value.open) return false;
  if (inbox.decidingId || content.value?.dismiss()) return true;
  return close;
}
defineExpose({ dismiss });
function showInbox(): void {
  void router.replace({ query: { ...withoutOfferReview(route.query), inbox: "1" }, hash: route.hash });
}
function restoreFocus(): void {
  const active = document.querySelector<HTMLButtonElement>(".workspace-dock button[aria-current=page]:not(:disabled)");
  if (active) { active.focus({ preventScroll: true }); return; }
  const buttons = ["trips", "missions", "sharing"].map(section => document.getElementById(`v2-section-${section}`) as HTMLButtonElement | null);
  buttons.find(button => button && !button.disabled)?.focus({ preventScroll: true });
}
watch(() => [intent.value.open, intent.value.offerId] as const, ([open]) => { if (open) void inbox.refresh(); }, { immediate: true });
watch(() => accountSessionKey(auth.user?.id ?? null, auth.accessToken), (next, previous) => {
  if (previous && next !== previous) removeReview();
}, { flush: "sync" });
</script>
<style scoped>
.v2-offer-review__heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.v2-offer-review__heading h2 { white-space: normal; font-size: var(--bb-font-title); }
</style>
