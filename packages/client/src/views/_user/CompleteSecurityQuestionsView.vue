<template>
  <section class="auth-page mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
    <div class="auth-layout auth-layout-wide">
      <aside class="auth-intro">
        <span class="auth-kicker"><span class="eyebrow-dot" /> یک مرحلهٔ ضروری</span>
        <h1 class="auth-hero-title">از حساب‌تان<br /><span>بهتر محافظت کنید.</span></h1>
        <p class="auth-hero-copy">
          برای ادامه، پنج پرسش امنیتی متفاوت انتخاب کنید و پاسخ‌هایی بنویسید که بعداً به یاد می‌آورید.
        </p>
        <div class="auth-trust-row">
          <span class="trust-icon"><v-icon icon="mdi-shield-lock-outline" /></span>
          <span><strong>پاسخ‌ها به شکل متن ذخیره نمی‌شوند</strong><small>فقط هش یک‌طرفهٔ آن‌ها برای بررسی بازیابی حساب نگه‌داری می‌شود.</small></span>
        </div>
      </aside>

      <v-card class="auth-card auth-card-register bb-motion-rise" elevation="0" rounded="xl">
        <v-card-text class="auth-card-body">
          <div class="auth-card-heading">
            <span class="auth-card-icon"><v-icon icon="mdi-shield-key-outline" size="25" /></span>
            <div>
              <p class="auth-eyebrow">تکمیل راه‌اندازی حساب</p>
              <h2>پرسش‌های امنیتی شما</h2>
            </div>
          </div>

          <v-alert v-if="formError" class="auth-alert" type="error" variant="tonal" density="comfortable" role="alert">
            {{ formError }}
          </v-alert>
          <v-alert v-if="questionError" class="auth-alert" type="warning" variant="tonal" density="comfortable">
            {{ questionError }}
            <template #append>
              <v-btn size="small" variant="text" :loading="loadingQuestions" :disabled="loadingQuestions" @click="loadCatalog">تلاش دوباره</v-btn>
            </template>
          </v-alert>
          <v-alert v-if="loadingQuestions" class="auth-alert" type="info" variant="tonal" density="comfortable">
            در حال بارگذاری فهرست پرسش‌ها…
          </v-alert>

          <form class="auth-form" @submit.prevent="submitAnswers">
            <div v-if="!loadingQuestions" class="question-list">
              <div v-for="(entry, index) in answers" :key="index" class="question-item">
                <span class="question-index">{{ faNumber(index + 1) }}</span>
                <div class="question-fields">
                  <v-select
                    v-model="entry.questionId"
                    :id="`onboarding-question-${index}`"
                    :items="availableQuestions(index)"
                    @update:model-value="entry.answer = ''; clearAnswerError(index, 'questionId')"
                    :error-messages="answerErrors[index]?.questionId ?? ''"
                    item-title="text"
                    item-value="id"
                    :label="`پرسش ${faNumber(index + 1)}`"
                    variant="outlined"
                    rounded="lg"
                    density="comfortable"
                    hide-details="auto"
                    :disabled="submitting || !questions.length"
                  />
                  <v-text-field
                    v-model="entry.answer"
                    :id="`onboarding-answer-${index}`"
                    @update:model-value="clearAnswerError(index, 'answer')"
                    :error-messages="answerErrors[index]?.answer ?? ''"
                    label="پاسخ شما"
                    autocomplete="off"
                    prepend-inner-icon="mdi-comment-question-outline"
                    variant="outlined"
                    rounded="lg"
                    density="comfortable"
                    hide-details="auto"
                    :disabled="submitting || !entry.questionId"
                  />
                </div>
              </div>
            </div>
            <v-btn
              class="auth-submit"
              color="primary"
              type="submit"
              size="large"
              rounded="lg"
              :loading="submitting"
              :disabled="submitting || loadingQuestions || questions.length < 5"
              block
            >
              ذخیره و ادامه
              <v-icon class="ms-2" icon="mdi-arrow-left" />
            </v-btn>
          </form>

          <p class="auth-privacy-note">
            <v-icon icon="mdi-lock-check-outline" size="16" />
            برای حفظ امنیت، پاسخ‌ها را با دیگران به اشتراک نگذارید.
          </p>
        </v-card-text>
      </v-card>
    </div>
  </section>
</template>

<script setup lang="ts">
import { checkPostLoginAssignment } from "@/router/post-login";
import { resolvePostLoginDestinationAfterMissionCheck } from "@/router/guards";
import { nextTick, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import type { SecurityQuestion } from "@shared/index";
import { checkSecurityAnswers, type AnswerDraft, type AnswerField } from "@/auth/security-answer-validation";
import { friendlyErrorMessage } from "../../api/error-message";
import { getSecurityQuestions } from "../../api/security-questions";
import { useAuthStore } from "../../stores/auth";

const router = useRouter();
const auth = useAuthStore();
const questions = ref<SecurityQuestion[]>([]);
const answers = ref<AnswerDraft[]>(Array.from({ length: 5 }, () => ({ questionId: "", answer: "" })));
const loadingQuestions = ref(true);
const submitting = ref(false);
const formError = ref("");
const questionError = ref("");
const answerErrors = ref<{ questionId: string; answer: string }[]>([]);
let catalogPending = false;

function clearAnswerError(index: number, field: AnswerField): void {
  formError.value = "";
  const row = answerErrors.value[index];
  if (!row) return;
  row[field] = "";
  if (field === "questionId") row.answer = ""; // Changing the prompt also clears its answer.
}

function faNumber(value: number): string {
  return new Intl.NumberFormat("fa-IR").format(value);
}

function availableQuestions(index: number): SecurityQuestion[] {
  const selectedElsewhere = new Set(answers.value.flatMap((entry, entryIndex) =>
    entryIndex !== index && entry.questionId ? [entry.questionId] : []
  ));
  return questions.value.filter(({ id }) => !selectedElsewhere.has(id));
}

async function loadCatalog(): Promise<void> {
  if (catalogPending) return;
  catalogPending = true;
  loadingQuestions.value = true;
  questionError.value = "";
  try {
    questions.value = await getSecurityQuestions();
    if (questions.value.length < 5) questionError.value = "فهرست پرسش‌های امنیتی هنوز آماده نیست.";
  } catch (error) {
    questionError.value = friendlyErrorMessage(error, "بارگذاری پرسش‌ها انجام نشد.");
  } finally {
    loadingQuestions.value = false;
    catalogPending = false;
  }
}

async function submitAnswers(): Promise<void> {
  // Enter can submit a form even when its button is disabled. Lock before the
  // first await so a second Enter cannot post the same security answers twice.
  if (submitting.value || loadingQuestions.value || questions.value.length < 5) return;
  formError.value = "";
  const checked = checkSecurityAnswers(answers.value);
  answerErrors.value = checked.errors;
  if (!checked.data) {
    formError.value = "پنج پرسش متفاوت انتخاب کنید و پاسخ همهٔ آن‌ها را بنویسید.";
    if (checked.firstInvalid) {
      await nextTick();
      document.getElementById(`onboarding-${checked.firstInvalid.field === "questionId" ? "question" : "answer"}-${checked.firstInvalid.index}`)?.focus();
    }
    return;
  }

  submitting.value = true;
  try {
    await auth.completeSecurityQuestions(checked.data);
    await router.replace(await resolvePostLoginDestinationAfterMissionCheck(undefined, auth, checkPostLoginAssignment));
  } catch (error) {
    formError.value = friendlyErrorMessage(error, "ذخیرهٔ پاسخ‌ها انجام نشد. دوباره تلاش کنید.");
  } finally {
    submitting.value = false;
  }
}

onMounted(loadCatalog);
</script>
