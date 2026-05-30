<template>
  <div class="modern-input" :class="{ 'modern-input--focused': isFocused, 'modern-input--error': error }">
    <label v-if="label" class="modern-input__label">
      {{ label }}
      <span v-if="required" class="modern-input__required">*</span>
    </label>
    
    <div class="modern-input__wrapper">
      <div v-if="icon" class="modern-input__icon">
        <AppIcon :name="icon" :size="20" />
      </div>
      
      <input
        ref="inputRef"
        v-model="inputValue"
        class="modern-input__field"
        :type="type"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        @focus="handleFocus"
        @blur="handleBlur"
        @input="handleInput"
      />
      
      <div v-if="iconRight || clearable && inputValue" class="modern-input__icon-right">
        <button
          v-if="clearable && inputValue"
          type="button"
          class="modern-input__clear"
          @click="handleClear"
        >
          <AppIcon name="x" :size="18" />
        </button>
        <AppIcon v-else-if="iconRight" :name="iconRight" :size="20" />
      </div>
    </div>
    
    <div v-if="error || hint" class="modern-input__message">
      <AppIcon v-if="error" name="alert-circle" :size="14" />
      <AppIcon v-else-if="hint" name="info" :size="14" />
      <span>{{ error || hint }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';

interface Props {
  modelValue?: string | number;
  type?: string;
  label?: string;
  placeholder?: string;
  icon?: string;
  iconRight?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  readonly?: boolean;
  clearable?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  type: 'text',
  clearable: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string | number | undefined];
  focus: [];
  blur: [];
}>();

const inputRef = ref<HTMLInputElement>();
const isFocused = ref(false);

const inputValue = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value ?? ''),
});

const handleFocus = () => {
  isFocused.value = true;
  emit('focus');
};

const handleBlur = () => {
  isFocused.value = false;
  emit('blur');
};

const handleInput = (event: Event) => {
  const target = event.target as HTMLInputElement;
  emit('update:modelValue', target.value);
};

const handleClear = () => {
  emit('update:modelValue', '');
  inputRef.value?.focus();
};
</script>

<style scoped>
.modern-input {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.modern-input__label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.modern-input__required {
  color: var(--danger-500);
}

.modern-input__wrapper {
  position: relative;
  display: flex;
  align-items: center;
  background: var(--surface-primary);
  border: 2px solid var(--border-color);
  border-radius: 12px;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
}

.modern-input__wrapper:hover {
  border-color: var(--primary-400);
}

.modern-input--focused .modern-input__wrapper {
  border-color: var(--primary-500);
  box-shadow: 0 0 0 4px rgba(245, 158, 66, 0.1);
}

.modern-input--error .modern-input__wrapper {
  border-color: var(--danger-500);
}

.modern-input--error.modern-input--focused .modern-input__wrapper {
  box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.1);
}

.modern-input__icon,
.modern-input__icon-right {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 0.75rem;
  color: var(--text-tertiary);
  pointer-events: none;
}

.modern-input__icon-right {
  padding: 0 0.5rem;
}

.modern-input__field {
  flex: 1;
  padding: 0.875rem 1rem;
  font-family: inherit;
  font-size: 1rem;
  color: var(--text-primary);
  background: transparent;
  border: none;
  outline: none;
}

.modern-input__field::placeholder {
  color: var(--text-tertiary);
}

.modern-input__field:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.modern-input__clear {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.25rem;
  background: none;
  border: none;
  color: var(--text-tertiary);
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s;
  pointer-events: auto;
}

.modern-input__clear:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.modern-input__message {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  padding-left: 0.25rem;
}

.modern-input--error .modern-input__message {
  color: var(--danger-500);
}

.modern-input__message:not(.modern-input--error *) {
  color: var(--text-tertiary);
}

/* Animations */
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}

.modern-input--error .modern-input__wrapper {
  animation: shake 0.3s ease-in-out;
}
</style>
