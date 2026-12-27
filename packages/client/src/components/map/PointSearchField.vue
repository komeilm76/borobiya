<template>
  <v-text-field
    :model-value="modelValue"
    :label="label"
    :placeholder="placeholder"
    :aria-label="ariaLabel"
    prepend-inner-icon="mdi-magnify"
    density="compact"
    variant="outlined"
    rounded="lg"
    hide-details
    clearable
    autocomplete="off"
    maxlength="200"
    :disabled="disabled"
    :loading="loading"
    @update:model-value="$emit('update:modelValue', String($event ?? ''))"
    @click:clear="$emit('clear')"
    @focus="$emit('focus')"
    @keydown.enter.prevent="$emit('submit')"
    @keydown.esc.prevent="$emit('clear')"
  />
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  modelValue: string;
  placeholder: string;
  ariaLabel: string;
  label?: string;
  disabled?: boolean;
  loading?: boolean;
}>(), { label: undefined, disabled: false, loading: false });

defineEmits<{
  'update:modelValue': [value: string];
  focus: [];
  submit: [];
  clear: [];
}>();
</script>
