<template>
  <v-text-field
    :model-value="modelValue"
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
    @focus="$emit('focus')"
    @keydown.enter.prevent="$emit('submit')"
    @keydown.esc="$emit('clear')"
  />
</template>

<script setup lang="ts">
defineProps<{
  modelValue: string;
  placeholder: string;
  ariaLabel: string;
  disabled?: boolean;
  loading?: boolean;
}>();

defineEmits<{
  'update:modelValue': [value: string];
  focus: [];
  submit: [];
  clear: [];
}>();
</script>
