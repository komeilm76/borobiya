import { ref, type Ref } from "vue";

export interface AsyncActionState<TArgs extends unknown[], TResult> {
  loading: Ref<boolean>;
  error: Ref<string | null>;
  run: (...args: TArgs) => Promise<TResult | undefined>;
  reset: () => void;
}

/**
 * Standardizes loading/error state for async UI actions (form submits, retries,
 * dialog confirmations) with latest-call-wins semantics so stale rejections do
 * not overwrite newer state.
 */
export function useAsyncAction<TArgs extends unknown[], TResult>(
  action: (...args: TArgs) => Promise<TResult>,
  formatError: (error: unknown) => string = (error) =>
    error instanceof Error && error.message ? error.message : "خطایی رخ داد؛ دوباره تلاش کنید."
): AsyncActionState<TArgs, TResult> {
  const loading = ref(false);
  const error = ref<string | null>(null);
  let activeToken = 0;

  async function run(...args: TArgs): Promise<TResult | undefined> {
    const token = ++activeToken;
    loading.value = true;
    error.value = null;
    try {
      return await action(...args);
    } catch (caught) {
      if (token === activeToken) {
        error.value = formatError(caught);
      }
      return undefined;
    } finally {
      if (token === activeToken) {
        loading.value = false;
      }
    }
  }

  function reset(): void {
    activeToken += 1;
    loading.value = false;
    error.value = null;
  }

  return { loading, error, run, reset };
}
