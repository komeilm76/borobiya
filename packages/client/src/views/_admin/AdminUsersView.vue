<template>
  <section class="admin-users-page mx-auto w-full max-w-7xl px-4 py-8 sm:px-8 sm:py-10">
    <header class="admin-users-header">
      <div>
        <p class="admin-users-eyebrow"><v-icon icon="mdi-shield-account-outline" size="17" /> پنل مدیریت</p>
        <h1>مدیریت کاربران</h1>
        <p class="admin-users-intro">
          حساب تازه بسازید، کاربران را پیدا کنید و در صورت نیاز دسترسی ورود آن‌ها را مدیریت کنید.
        </p>
      </div>
      <div class="admin-users-header__actions">
        <v-btn class="admin-refresh-button bb-interactive" variant="tonal" color="primary" rounded="lg"
          :loading="loading" :disabled="loading" @click="loadUsers">
          <v-icon class="me-2" icon="mdi-refresh" />
          به‌روزرسانی
        </v-btn>
        <v-btn color="primary" variant="flat" rounded="lg" prepend-icon="mdi-account-plus-outline"
          class="admin-create-button bb-interactive" @click="openCreate($event)">ساخت کاربر جدید</v-btn>
      </div>
    </header>

    <v-card class="admin-users-card bb-motion-rise" elevation="0" rounded="xl">
      <div class="admin-users-toolbar">
        <v-text-field
          :model-value="search"
          class="admin-users-search"
          label="جست‌وجو بر اساس نام کاربری"
          placeholder="مثلاً rescue_user1"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          rounded="lg"
          density="comfortable"
          maxlength="30"
          counter="30"
          clearable
          hide-details
          @update:model-value="updateSearch"
        />
        <v-select
          :model-value="statusFilter"
          class="admin-users-filter"
          label="وضعیت حساب"
          :items="statusFilterOptions"
          item-title="title"
          item-value="value"
          variant="outlined"
          rounded="lg"
          density="comfortable"
          hide-details
          @update:model-value="updateStatusFilter"
        />
        <v-select
          :model-value="categoryFilter"
          class="admin-users-filter"
          label="گروه امدادگر"
          :items="categoryFilterOptions"
          item-title="title"
          item-value="value"
          variant="outlined"
          rounded="lg"
          density="comfortable"
          hide-details
          @update:model-value="updateCategoryFilter"
        />
      </div>

      <div class="admin-users-table-area">
        <div class="admin-users-results-meta" aria-live="polite">
          <span>{{ resultsLabel }}</span>
          <span v-if="statusFilter !== 'all'" class="admin-filter-chip">
            {{ statusFilter === "active" ? "حساب‌های فعال" : "حساب‌های غیرفعال" }}
          </span>
          <span v-if="categoryFilter !== 'all'" class="admin-filter-chip">
            {{ categoryFilter === "assigned" ? "دارای گروه امدادگر" : "بدون گروه امدادگر" }}
          </span>
        </div>

      <Transition :name="stateTransitionName" mode="out-in">
        <div v-if="loading" key="loading" class="admin-users-state" role="status" aria-live="polite">
          <v-progress-circular indeterminate color="primary" size="32" />
          <span>در حال دریافت فهرست کاربران…</span>
        </div>

        <v-alert
          v-else-if="listError"
          key="error"
          class="admin-users-state-alert"
          type="error"
          variant="tonal"
          rounded="lg"
          role="alert"
        >
          {{ listError }}
          <template #append>
            <v-btn variant="text" size="small" @click="loadUsers">تلاش دوباره</v-btn>
          </template>
        </v-alert>

        <div v-else-if="users.length === 0" key="empty" class="admin-users-state" role="status">
          <span class="admin-users-empty-icon"><v-icon icon="mdi-account-search-outline" size="28" /></span>
          <strong>{{ search.trim() || statusFilter !== "all" || categoryFilter !== "all" ? "کاربری با این مشخصات پیدا نشد" : "هنوز کاربری ثبت نشده است" }}</strong>
          <span>عبارت جست‌وجو یا فیلترها را تغییر دهید.</span>
        </div>

        <div v-else key="results" class="admin-users-results">
          <div class="admin-users-table-wrap">
            <v-table class="admin-users-table">
              <thead>
                <tr>
                  <th scope="col">کاربر</th>
                  <th scope="col">نقش</th>
                  <th scope="col">گروه‌های امدادگر</th>
                  <th scope="col">وضعیت</th>
                  <th scope="col">تاریخ عضویت</th>
                  <th scope="col" class="admin-actions-heading">فعال‌سازی</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="user in users" :key="user.id">
                  <th scope="row">
                    <button type="button" class="admin-user-identity" :aria-label="`مشاهدهٔ پروفایل ${user.username}`"
                      :title="`مشاهدهٔ پروفایل ${user.username}`" @click="openProfile(user.id, $event)">
                      <span class="admin-user-avatar" aria-hidden="true">{{ userInitial(user.username) }}</span>
                      <span class="admin-user-copy">
                        <span class="admin-users-username" dir="ltr">{{ user.username }}</span>
                        <small>{{ user.mustCompleteSecurityQuestions ? "نیازمند تکمیل راه‌اندازی حساب" : "حساب راه‌اندازی شده" }}</small>
                      </span>
                      <v-icon class="admin-user-identity__arrow" icon="mdi-chevron-left" size="19" aria-hidden="true" />
                    </button>
                  </th>
                  <td>
                    <span :class="['admin-role-pill', user.role === 'admin' ? 'is-admin' : '']">
                      {{ user.role === "admin" ? "مدیر" : "کاربر" }}
                    </span>
                  </td>
                  <td>
                    <div class="flex flex-wrap gap-1">
                      <v-chip
                        v-for="cat in user.categories"
                        :key="cat.id"
                        size="x-small"
                        variant="tonal"
                        color="primary"
                      >
                        {{ cat.name }}
                      </v-chip>
                      <span v-if="!user.categories || user.categories.length === 0" class="opacity-60">بدون گروه</span>
                    </div>
                  </td>
                  <td>
                    <span :class="['admin-account-status', user.isActive ? 'is-active' : 'is-inactive']">
                      <span class="admin-status-dot" />
                      {{ user.isActive ? "فعال" : "غیرفعال" }}
                    </span>
                  </td>
                  <td class="admin-joined-date">{{ formatDate(user.createdAt) }}</td>
                  <td class="admin-user-action-cell">
                    <v-switch
                      :key="`${user.id}:${user.isActive}:${statusChange === null}`"
                      :model-value="user.isActive"
                      :aria-label="statusSwitchLabel(user)"
                      :disabled="loading || statusSavingUserId !== null || isCurrentAdmin(user)"
                      :loading="statusSavingUserId === user.id"
                      color="primary"
                      density="compact"
                      inset
                      hide-details
                      @update:model-value="requestStatusChange(user, $event)"
                    />
                    <small v-if="isCurrentAdmin(user)" class="admin-self-note">حساب جاری</small>
                  </td>
                </tr>
              </tbody>
            </v-table>
          </div>

          <ul class="admin-users-mobile" aria-label="کاربران" role="list">
            <li v-for="user in users" :key="user.id" class="admin-mobile-card">
              <div class="admin-mobile-header">
                <button type="button" class="admin-user-identity" :aria-label="`مشاهدهٔ پروفایل ${user.username}`"
                  :title="`مشاهدهٔ پروفایل ${user.username}`" @click="openProfile(user.id, $event)">
                  <span class="admin-user-avatar" aria-hidden="true">{{ userInitial(user.username) }}</span>
                  <span class="admin-user-copy">
                    <span class="admin-mobile-username" dir="ltr">{{ user.username }}</span>
                    <small>{{ user.mustCompleteSecurityQuestions ? "نیازمند تکمیل راه‌اندازی حساب" : "حساب راه‌اندازی شده" }}</small>
                  </span>
                  <v-icon class="admin-user-identity__arrow" icon="mdi-chevron-left" size="19" aria-hidden="true" />
                </button>
                <span :class="['admin-role-pill', user.role === 'admin' ? 'is-admin' : '']">
                  {{ user.role === "admin" ? "مدیر" : "کاربر" }}
                </span>
              </div>
              <dl class="admin-mobile-meta">
                <div>
                  <dt>گروه‌های امدادگر</dt>
                  <dd class="admin-mobile-categories">
                    <v-chip v-for="cat in user.categories" :key="cat.id" size="x-small" variant="tonal" color="primary">{{ cat.name }}</v-chip>
                    <span v-if="!user.categories || user.categories.length === 0">بدون گروه</span>
                  </dd>
                </div>
                <div>
                  <dt>تاریخ عضویت</dt>
                  <dd>{{ formatDate(user.createdAt) }}</dd>
                </div>
              </dl>
              <div class="admin-mobile-footer">
                <span :class="['admin-account-status', user.isActive ? 'is-active' : 'is-inactive']">
                  <span class="admin-status-dot" />
                  {{ user.isActive ? "فعال" : "غیرفعال" }}
                </span>
                <div class="admin-mobile-action">
                  <v-switch
                    :key="`${user.id}:${user.isActive}:${statusChange === null}`"
                    :model-value="user.isActive"
                    :aria-label="statusSwitchLabel(user)"
                    :disabled="loading || statusSavingUserId !== null || isCurrentAdmin(user)"
                    :loading="statusSavingUserId === user.id"
                    color="primary"
                    density="compact"
                    inset
                    hide-details
                    @update:model-value="requestStatusChange(user, $event)"
                  />
                  <small v-if="isCurrentAdmin(user)" class="admin-self-note">حساب جاری</small>
                </div>
              </div>
            </li>
          </ul>
        </div>
      </Transition>

        <footer v-if="!loading && !listError && users.length > 0" class="admin-users-pagination">
          <span>{{ resultsLabel }}</span>
          <v-pagination
            v-if="totalPages > 1"
            :model-value="page"
            :length="totalPages"
            :total-visible="5"
            rounded="circle"
            density="comfortable"
            aria-label="صفحه‌بندی فهرست کاربران"
            @update:model-value="updatePage"
          />
        </footer>
      </div>
    </v-card>

    <AdminCreateUserDialog :model-value="createOpen" @update:model-value="createOpen = $event"
      @created="handleUserCreated" @closed="restoreCreateFocus" />

    <AdminUserProfileDialog :model-value="profileUserId !== null" :user-id="profileUserId"
      @update:model-value="(open: boolean) => { if (!open) profileUserId = null; }" @closed="restoreProfileFocus" />

    <v-dialog
      :model-value="statusChange !== null"
      :persistent="statusSavingUserId !== null"
      max-width="480"
      @update:model-value="updateStatusDialog"
    >
      <v-card v-if="statusChange" class="admin-status-dialog" rounded="xl">
        <v-card-title class="admin-status-dialog-title">
          <span class="admin-dialog-icon" :class="statusChange.nextIsActive ? 'is-activate' : 'is-deactivate'">
            <v-icon :icon="statusChange.nextIsActive ? 'mdi-account-check-outline' : 'mdi-account-cancel-outline'" />
          </span>
          {{ statusChange.nextIsActive ? "فعال‌سازی حساب" : "غیرفعال‌سازی حساب" }}
        </v-card-title>
        <v-card-text>
          <p>
            {{ statusChange.nextIsActive ? "آیا می‌خواهید حساب" : "آیا می‌خواهید دسترسی ورود حساب" }}
            <strong dir="ltr">{{ statusChange.user.username }}</strong>
            {{ statusChange.nextIsActive ? "را فعال کنید؟" : "را غیرفعال کنید؟" }}
          </p>
          <p v-if="!statusChange.nextIsActive" class="admin-deactivation-note">
            با غیرفعال‌سازی، نشست‌های فعال این حساب نیز لغو می‌شوند. حساب حذف نخواهد شد.
          </p>
          <v-alert v-if="statusError" class="admin-dialog-error" type="error" variant="tonal" density="comfortable" role="alert">
            {{ statusError }}
          </v-alert>
        </v-card-text>
        <v-card-actions class="admin-status-dialog-actions">
          <v-btn variant="text" rounded="lg" :disabled="statusSavingUserId !== null" @click="closeStatusDialog">
            انصراف
          </v-btn>
          <v-spacer />
          <v-btn
            :color="statusChange.nextIsActive ? 'primary' : 'error'"
            variant="flat"
            rounded="lg"
            :loading="statusSavingUserId === statusChange.user.id"
            :disabled="statusSavingUserId !== null"
            @click="confirmStatusChange"
          >
            {{ statusChange.nextIsActive ? "فعال‌سازی حساب" : "غیرفعال‌سازی" }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-snackbar v-model="successVisible" color="success" location="bottom start" timeout="4000" rounded="lg">
      {{ successMessage }}
    </v-snackbar>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { formatFaDateTime } from "@/datetime/format-fa-datetime";
import { useMotion } from "@/composables/useMotion";
import type { UserProfile } from "@shared/index";
import { ApiError } from "../../api/http";
import { friendlyErrorMessage } from "../../api/error-message";
import { listAdminUsers, updateAdminUserStatus } from "../../api/admin-users";
import { accountSessionKey } from "../../composables/device-identity";
import { useAdminUserStatusChange } from "../../admin/user-status-change";
import { useAuthStore } from "../../stores/auth";
import AdminUserProfileDialog from "./AdminUserProfileDialog.vue";
import AdminCreateUserDialog from "./AdminCreateUserDialog.vue";

const PAGE_SIZE = 20;
const numberFormatter = new Intl.NumberFormat("fa-IR");
type StatusFilter = "all" | "active" | "inactive";
type CategoryFilter = "all" | "assigned" | "unassigned";

const statusFilterOptions: Array<{ title: string; value: StatusFilter }> = [
  { title: "همهٔ حساب‌ها", value: "all" },
  { title: "فعال", value: "active" },
  { title: "غیرفعال", value: "inactive" }
];

const categoryFilterOptions: Array<{ title: string; value: CategoryFilter }> = [
  { title: "همهٔ گروه‌ها", value: "all" },
  { title: "دارای گروه امدادگر", value: "assigned" },
  { title: "بدون گروه امدادگر", value: "unassigned" }
];

const auth = useAuthStore();
const users = ref<UserProfile[]>([]);
const createOpen = ref(false);
let createTrigger: HTMLElement | null = null;
function openCreate(event: MouseEvent): void {
  createTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  createOpen instanceof HTMLElement ? event.currentTarget : null;
  createOpen.value = true;
}
function restoreCreateFocus(): void {
  if (createTrigger?.isConnected) createTrigger.focus({ preventScroll: true });
  createTrigger = null;
}
function handleUserCreated(user: UserProfile): void {
  successMessage.value = `حساب ${user.username} ساخته شد؛ پرسش‌های امنیتی را کاربر پس از ورود تکمیل می‌کند.`;
  successVisible.value = true;
  clearSearchTimer();
  search.value = "";
  statusFilter.value = "all";
  categoryFilter.value = "all";
  const wasFirstPage = page.value === 1;
  page.value = 1;
  if (wasFirstPage) void loadUsers(); // Otherwise the page watcher refreshes exactly once.
}
const profileUserId = ref<string | null>(null);
let profileTrigger: HTMLElement | null = null;
function openProfile(userId: string, event: MouseEvent): void {
  profileTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  profileUserId.value = userId;
}
function restoreProfileFocus(): void {
  if (profileTrigger?.isConnected) profileTrigger.focus({ preventScroll: true });
  profileTrigger = null;
}
const search = ref("");
const statusFilter = ref<StatusFilter>("all");
const categoryFilter = ref<CategoryFilter>("all");
const page = ref(1);
const total = ref(0);
const totalPages = ref(0);
const loading = ref(true);
const listError = ref("");
const stateTransitionName = useMotion().transitionName("bb-motion-fade");
const { statusSavingUserId, statusError, statusChange, successVisible, successMessage,
  requestStatusChange, closeStatusDialog, updateStatusDialog, confirmStatusChange } = useAdminUserStatusChange({
  session: () => auth.user?.role === "admin" ? accountSessionKey(auth.user.id, auth.accessToken) : null,
  accessToken: () => auth.accessToken,
  ensureSession: () => auth.ensureSession(),
  update: updateAdminUserStatus,
  refresh: () => loadUsers(),
  listLoading: loading,
  isCurrentAdmin: (id) => id === auth.user?.id,
  errorMessage: friendlyAdminError
});

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let activeListController: AbortController | null = null;
let listRequestVersion = 0;

const resultsLabel = computed(() => {
  if (loading.value) return "در حال دریافت فهرست کاربران…";
  if (listError.value) return "تعداد حساب‌ها در دسترس نیست";
  if (total.value === 0) return "۰ حساب";
  const first = (page.value - 1) * PAGE_SIZE + 1;
  const last = Math.min(page.value * PAGE_SIZE, total.value);
  return `نمایش ${numberFormatter.format(first)} تا ${numberFormatter.format(last)} از ${numberFormatter.format(total.value)} حساب`;
});

function userInitial(username: string): string {
  return username.slice(0, 1).toUpperCase();
}

function formatDate(value: string): string {
  return formatFaDateTime(value, { options: { dateStyle: "medium" } });
}

function isCurrentAdmin(user: UserProfile): boolean {
  return user.id === auth.user?.id;
}

function statusSwitchLabel(user: UserProfile): string {
  return user.isActive ? `غیرفعال‌سازی حساب ${user.username}` : `فعال‌سازی حساب ${user.username}`;
}

function friendlyAdminError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "نشست مدیر پایان یافته است؛ دوباره وارد حساب شوید.";
    if (error.status === 403) return "دسترسی مدیر برای این عملیات تأیید نشد.";
    if (error.code === "USER_NOT_FOUND") return "این حساب دیگر در دسترس نیست. فهرست را تازه کنید.";
  }
  return friendlyErrorMessage(error, fallback);
}

function clearSearchTimer(): void {
  if (searchTimer !== null) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
}

async function loadUsers(): Promise<void> {
  clearSearchTimer();
  const requestVersion = ++listRequestVersion;
  activeListController?.abort();
  activeListController = null;
  listError.value = "";
  loading.value = true;
  let controller: AbortController | null = null;

  try {
    // A page can remain open beyond the 15-minute access-token lifetime. Refresh before
    // each list request so the explicit Refresh button can recover the HttpOnly session.
    await auth.ensureSession();
    if (requestVersion !== listRequestVersion) return;

    const accessToken = auth.accessToken;
    if (!accessToken) {
      users.value = [];
      total.value = 0;
      totalPages.value = 0;
      listError.value = "نشست مدیر در دسترس نیست؛ دوباره وارد حساب شوید.";
      return;
    }

    controller = new AbortController();
    activeListController = controller;
    const isActive = statusFilter.value === "all" ? undefined : statusFilter.value === "active";
    const hasCategory = categoryFilter.value === "all" ? undefined : categoryFilter.value === "assigned";
    const response = await listAdminUsers({
      q: search.value.trim() || undefined,
      isActive,
      hasCategory,
      page: page.value,
      limit: PAGE_SIZE
    }, accessToken, controller.signal);

    if (requestVersion !== listRequestVersion) return;
    if (response.totalPages === 0 && page.value > 1) {
      page.value = 1;
      return;
    }
    if (response.totalPages > 0 && page.value > response.totalPages) {
      page.value = response.totalPages;
      return;
    }

    users.value = response.items;
    total.value = response.total;
    totalPages.value = response.totalPages;
  } catch (error) {
    if (controller?.signal.aborted || requestVersion !== listRequestVersion) return;
    users.value = [];
    total.value = 0;
    totalPages.value = 0;
    listError.value = friendlyAdminError(error, "بارگذاری فهرست کاربران انجام نشد. دوباره تلاش کنید.");
  } finally {
    if (requestVersion === listRequestVersion) {
      if (activeListController === controller) activeListController = null;
      loading.value = false;
    }
  }
}

function updateSearch(value: unknown): void {
  const next = typeof value === "string" ? value.slice(0, 30) : "";
  if (search.value === next) return;
  search.value = next;
  clearSearchTimer();
  // The previous query's rows must not remain actionable during debounce.
  // Also invalidate a list request still waiting for ensureSession().
  ++listRequestVersion;
  activeListController?.abort();
  activeListController = null;
  users.value = [];
  total.value = 0;
  totalPages.value = 0;
  listError.value = "";
  loading.value = true;
  if (page.value !== 1) page.value = 1;
  searchTimer = setTimeout(() => {
    searchTimer = null;
    void loadUsers();
  }, 300);
}

function updateStatusFilter(value: unknown): void {
  if (value !== "all" && value !== "active" && value !== "inactive") return;
  if (statusFilter.value === value) return;
  statusFilter.value = value;
  clearSearchTimer();
  if (page.value !== 1) page.value = 1;
  else void loadUsers();
}

function updateCategoryFilter(value: unknown): void {
  if (value !== "all" && value !== "assigned" && value !== "unassigned") return;
  if (categoryFilter.value === value) return;
  categoryFilter.value = value;
  clearSearchTimer();
  if (page.value !== 1) page.value = 1;
  else void loadUsers();
}

function updatePage(value: unknown): void {
  const next = Number(value);
  if (!Number.isInteger(next) || next < 1 || next > totalPages.value || next === page.value) return;
  page.value = next;
}

watch(page, () => {
  // updateSearch already scheduled the query; resetting page must not bypass debounce.
  if (searchTimer !== null) return;
  void loadUsers();
});

onMounted(() => {
  void loadUsers();
});

onUnmounted(() => {
  clearSearchTimer();
  listRequestVersion += 1;
  activeListController?.abort();
  activeListController = null;
});
</script>

<style scoped>
.admin-users-page {
  display: grid;
  min-height: calc(100vh - 120px);
  align-content: start;
  gap: 1.35rem;
}

.admin-users-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}
.admin-users-header > div:first-child { min-width: 0; flex: 1 1 23rem; }

.admin-users-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0 0 0.55rem;
  color: var(--bb-color-primary);
  font-size: 0.82rem;
  font-weight: 800;
}

.admin-users-header h1 {
  margin: 0;
  color: var(--bb-color-text);
  font-size: clamp(1.5rem, 2.3vw, 1.95rem);
  font-weight: 850;
  line-height: 1.45;
}

.admin-users-intro {
  max-width: 45rem;
  margin: 0.4rem 0 0;
  color: var(--bb-color-muted);
  font-size: 0.9rem;
  line-height: 1.9;
}

.admin-users-header__actions { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; }
.admin-refresh-button, .admin-create-button { flex: 0 0 auto; min-height: 44px; font-weight: 750; }

.admin-users-card {
  overflow: hidden;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  background: rgb(var(--v-theme-surface)) !important;
  box-shadow: var(--bb-shadow-surface) !important;
}

.admin-users-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) repeat(2, minmax(190px, 0.65fr));
  align-items: start;
  gap: 0.85rem;
  padding: 1.3rem 1.45rem 0.25rem;
}

.admin-users-search,
.admin-users-filter {
  min-width: 0;
}

.admin-users-table-area {
  padding: 0.75rem 1.45rem 1.2rem;
}

.admin-users-results-meta {
  display: flex;
  min-height: 36px;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  color: var(--bb-color-muted);
  font-size: 0.82rem;
  font-weight: 650;
}

.admin-filter-chip {
  padding: 0.28rem 0.65rem;
  border: 1px solid rgba(14, 102, 102, 0.12);
  border-radius: 999px;
  color: var(--bb-color-primary);
  background: rgba(var(--v-theme-primary), 0.12);
  font-size: 0.82rem;
}

.admin-users-state {
  display: grid;
  min-height: 270px;
  justify-items: center;
  align-content: center;
  gap: 0.8rem;
  color: var(--bb-color-muted);
  font-size: 0.85rem;
  text-align: center;
}

.admin-users-state strong {
  color: var(--bb-color-text);
  font-size: 0.95rem;
  font-weight: 800;
}

.admin-users-state-alert {
  margin-block: 0.75rem 1rem;
  font-size: 0.84rem;
}

.admin-users-empty-icon {
  display: grid;
  width: 58px;
  height: 58px;
  place-items: center;
  border: 1px solid rgba(14, 102, 102, 0.1);
  border-radius: 19px;
  color: var(--bb-color-primary);
  background: rgba(var(--v-theme-primary), 0.12);
}

.admin-users-mobile { display: none; }

.admin-users-table-wrap {
  overflow-x: auto;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.14);
  border-radius: var(--bb-radius-nested, 16px);
}

.admin-users-table {
  min-width: 760px;
}

.admin-users-table :deep(th) {
  height: 52px !important;
  color: var(--bb-color-muted) !important;
  background: rgba(var(--v-theme-on-surface), 0.04);
  font-size: 0.82rem !important;
  font-weight: 800 !important;
  white-space: nowrap;
}

.admin-users-table :deep(td),
.admin-users-table :deep(tbody th) {
  height: 74px !important;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.10) !important;
  color: var(--bb-color-text);
  font-size: 0.82rem;
}

.admin-users-table :deep(tbody tr:hover) {
  background: rgba(var(--v-theme-primary), 0.06);
}

.admin-user-identity {
  display: inline-flex; align-items: center; gap: .7rem; min-width: 0; max-width: 100%; min-height: 48px;
  padding: .25rem .45rem; margin-inline: -.45rem; border: 1px solid transparent;
  border-radius: var(--bb-radius-nested, 16px); background: transparent;
  color: var(--bb-color-text); text-align: start; cursor: pointer;
  transition: background .16s ease, border-color .16s ease;
}
.admin-user-identity:hover { background: rgba(var(--v-theme-primary), .08); border-color: rgba(var(--v-theme-primary), .2); }
.admin-user-identity:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.admin-user-identity:hover .admin-user-avatar, .admin-user-identity:focus-visible .admin-user-avatar {
  background: rgba(var(--v-theme-primary), .2); border-color: rgba(var(--v-theme-primary), .4);
}
.admin-user-identity__arrow { flex: none; color: var(--bb-color-primary); opacity: .72; }
@media (forced-colors: active) {
  .admin-user-identity:hover { border-color: Highlight; }
  .admin-user-identity:focus-visible { outline-color: Highlight; }
  .admin-user-avatar { border-color: CanvasText; }
}

.admin-user-avatar {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid rgba(14, 102, 102, 0.1);
  border-radius: 14px;
  color: var(--bb-color-primary);
  background: rgba(var(--v-theme-primary), 0.12);
  font-size: 0.9rem;
  font-weight: 850;
  text-transform: uppercase;
}

.admin-user-copy {
  display: grid; min-width: 0;
  gap: 0.15rem;
}

.admin-users-username {
  color: var(--bb-color-text);
  font-size: 0.85rem;
  font-weight: 800;
  text-align: start;
  overflow-wrap: anywhere;
}

.admin-user-copy small,
.admin-self-note {
  color: var(--bb-color-muted);
  font-size: 0.82rem;
  font-weight: 500;
}

.admin-role-pill,
.admin-account-status {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.32rem 0.62rem;
  border: 1px solid rgba(91, 117, 116, 0.12);
  border-radius: 999px;
  color: var(--bb-color-muted);
  background: rgba(var(--v-theme-on-surface), 0.06);
  font-size: 0.82rem;
  font-weight: 750;
  white-space: nowrap;
}

.admin-role-pill.is-admin {
  border-color: rgba(var(--v-theme-secondary), 0.25);
  color: #8b641f;
  background: rgba(var(--v-theme-secondary), 0.15);
}

.admin-account-status.is-active {
  border-color: rgba(var(--v-theme-success), 0.25);
  color: var(--bb-color-success);
  background: rgba(var(--v-theme-success), 0.12);
}

.admin-account-status.is-inactive {
  border-color: rgba(var(--v-theme-error), 0.25);
  color: var(--bb-color-error);
  background: rgba(var(--v-theme-error), 0.12);
}

:global(:root.dark .admin-role-pill.is-admin) {
  color: #f3ca7f;
}

.admin-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.admin-joined-date {
  white-space: nowrap;
}

.admin-actions-heading,
.admin-user-action-cell {
  text-align: center !important;
}

.admin-user-action-cell :deep(.v-input) {
  display: flex;
  justify-content: center;
}

.admin-user-action-cell :deep(.v-selection-control) {
  min-height: 40px;
}

.admin-self-note {
  display: block;
  margin-top: -0.15rem;
  text-align: center;
  white-space: nowrap;
}

.admin-users-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding-top: 0.9rem;
  color: var(--bb-color-muted);
  font-size: 0.82rem;
}

.admin-users-pagination :deep(.v-pagination__list) {
  justify-content: flex-start;
}

.admin-status-dialog-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1.35rem 1.5rem 0.5rem;
  color: var(--bb-color-text);
  font-size: 1.1rem;
  font-weight: 850;
}

.admin-dialog-icon {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border-radius: 14px;
}

.admin-dialog-icon.is-activate {
  color: var(--bb-color-success);
  background: rgba(var(--v-theme-success), 0.12);
}

.admin-dialog-icon.is-deactivate {
  color: var(--bb-color-error);
  background: rgba(var(--v-theme-error), 0.12);
}

.admin-status-dialog :deep(.v-card-text) {
  padding: 0.6rem 1.5rem 0.9rem;
  color: var(--bb-color-muted);
  font-size: 0.94rem;
  line-height: 1.9;
}

.admin-status-dialog :deep(.v-card-text p) {
  margin-block: 0.35rem;
}

.admin-status-dialog :deep(.v-card-text strong) {
  margin-inline: 0.2rem;
  color: var(--bb-color-text);
}

.admin-deactivation-note {
  padding: 0.65rem 0.8rem;
  border-inline-start: 3px solid var(--bb-color-secondary);
  border-radius: 8px;
  color: #816a42;
  background: rgba(var(--v-theme-secondary), 0.12);
  font-size: 0.9rem;
}

:global(:root.dark .admin-deactivation-note) {
  color: #f3ca7f;
}

.admin-dialog-error {
  margin-top: 0.8rem;
  font-size: 0.9rem;
}

.admin-status-dialog-actions {
  padding: 0.7rem 1.5rem 1.3rem;
}

/* The six-column, 760px table would hide the status switch behind horizontal scrolling.
   Keep its semantics on desktop; use the same paged rows and action in phone/tablet cards. */
@media (max-width: 850px) {
  .admin-users-table-wrap { display: none; }
  .admin-users-mobile { display: grid; gap: 0.75rem; margin: 0; padding: 0; list-style: none; min-width: 0; }
  .admin-mobile-card { min-width: 0; padding: 1rem; border: 1px solid rgba(var(--v-theme-on-surface), 0.14); border-radius: var(--bb-radius-nested, 16px); background: rgb(var(--v-theme-surface)); }
  .admin-mobile-header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 0.6rem; }
  .admin-mobile-header .admin-user-identity { flex: 1 1 12rem; }
  .admin-mobile-header .admin-user-copy { min-width: 0; }
  .admin-mobile-username { overflow-wrap: anywhere; color: var(--bb-color-text); font-size: 0.88rem; font-weight: 800; }
  .admin-mobile-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 0.6rem; margin: 0.85rem 0; }
  .admin-mobile-meta > div { min-width: 0; }
  .admin-mobile-meta dt { color: var(--bb-color-muted); font-size: 0.82rem; }
  .admin-mobile-meta dd { margin: 0.25rem 0 0; color: var(--bb-color-text); font-size: 0.82rem; overflow-wrap: anywhere; }
  .admin-mobile-categories { display: flex; flex-wrap: wrap; gap: 0.25rem; }
  .admin-mobile-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; padding-top: 0.7rem; border-top: 1px solid rgba(var(--v-theme-on-surface), 0.10); }
  .admin-mobile-action { display: grid; justify-items: center; min-width: 48px; }
  .admin-mobile-action :deep(.v-selection-control) { min-height: 44px; }
}

@media (max-width: 720px) {
  .admin-users-page {
    padding-block: 1.3rem;
  }

  .admin-users-header {
    align-items: flex-start;
  }

  .admin-users-toolbar {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
    padding: 1.1rem 1rem 0.2rem;
  }

  .admin-users-table-area {
    padding-inline: 1rem;
  }
}

@media (max-width: 520px) {
  .admin-users-header {
    flex-direction: column;
    align-items: stretch;
  }

  .admin-users-header__actions { align-self: stretch; }
  .admin-users-header__actions :deep(.v-btn) { flex: 1 1 9rem; min-width: 0; }

  .admin-users-intro {
    font-size: 0.9rem;
  }

  .admin-users-results-meta,
  .admin-users-pagination {
    align-items: flex-start;
    flex-direction: column;
  }

  .admin-users-pagination :deep(.v-pagination__list) {
    justify-content: center;
  }

  .admin-status-dialog-actions { flex-direction: column; align-items: stretch; gap: 0.4rem; }
  .admin-status-dialog-actions :deep(.v-spacer) { display: none; }
  .admin-status-dialog-actions :deep(.v-btn) { width: 100%; min-height: 44px; height: auto; margin: 0; }
  .admin-status-dialog-actions :deep(.v-btn__content) { white-space: normal; text-align: center; }
}

:global(:root.dark .admin-users-table-wrap) { border-color: var(--bb-color-outline); }
:global(:root.dark .admin-users-table th) { background: var(--bb-color-inset); }
:global(:root.dark .admin-users-table tbody td),
:global(:root.dark .admin-users-table tbody th) { border-top-color: var(--bb-color-outline) !important; }
:global(:root.dark .admin-role-pill:not(.is-admin)) {
  background: var(--bb-color-inset);
  border-color: var(--bb-color-outline);
}
:global(:root.dark .admin-role-pill.is-admin) { border-color: var(--bb-color-secondary); }
:global(:root.dark .admin-account-status.is-active) { border-color: var(--bb-color-success); }
:global(:root.dark .admin-account-status.is-inactive) { border-color: var(--bb-color-error); }
</style>
