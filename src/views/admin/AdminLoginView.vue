<script setup lang="ts">
import { reactive } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import Card from 'primevue/card';
import InputText from 'primevue/inputtext';
import Password from 'primevue/password';
import Button from 'primevue/button';
import Message from 'primevue/message';
import { useAuthStore } from '../../stores/auth';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();

const form = reactive({
  username: '',
  password: '',
});

async function handleSubmit() {
  if (authStore.loading) return;
  try {
    await authStore.login(form.username, form.password);
    const requested = route.query.redirect;
    const redirect = typeof requested === 'string' && /^\/admin-guanli(?:\/|\?|$)/.test(requested) && !requested.startsWith('/admin-guanli/login')
      ? requested : '/admin-guanli';
    router.replace(redirect);
  } catch (error) {
    // handled in store
  }
}
</script>

<template>
  <div class="admin-login">
    <Card class="admin-login__card card">
      <template #title> 管理后台登录 </template>
      <template #subtitle> 请输入管理员账号与密码进入控制台 </template>
      <template #content>
        <form class="admin-login__form" @submit.prevent="handleSubmit">
          <label>
            <span>管理员账号</span>
            <InputText v-model="form.username" placeholder="输入用户名" autocomplete="username" name="username" required autofocus />
          </label>
          <label>
            <span>管理员密码</span>
            <Password v-model="form.password" :feedback="false" toggleMask placeholder="输入密码" autocomplete="current-password" name="password" required />
          </label>
          <Message v-if="authStore.error" severity="error" :closable="false">{{ authStore.error }}</Message>
          <Button label="登录" type="submit" :loading="authStore.loading" :disabled="authStore.loading" />
        </form>
      </template>
    </Card>
  </div>
</template>

<style scoped>
.admin-login {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: var(--spacing-3xl) var(--spacing-xl);
  background: 
    linear-gradient(135deg, 
      rgba(52, 152, 219, 0.05) 0%, 
      rgba(155, 89, 182, 0.03) 50%,
      rgba(46, 204, 113, 0.04) 100%
    ),
    linear-gradient(135deg, var(--color-surface) 0%, var(--color-surface-2) 100%);
  position: relative;
  overflow: hidden;
}

.admin-login::before {
  content: '';
  position: absolute;
  inset: 0;
  background: 
    radial-gradient(circle at 20% 30%, rgba(var(--color-primary-rgb), 0.1), transparent 50%),
    radial-gradient(circle at 80% 70%, rgba(var(--color-secondary-rgb), 0.1), transparent 50%),
    radial-gradient(circle at 50% 50%, rgba(var(--color-accent-rgb), 0.05), transparent 60%);
  animation: background-float 20s ease-in-out infinite;
  pointer-events: none;
}

.admin-login::after {
  content: '';
  position: absolute;
  top: -50%;
  right: -20%;
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, rgba(var(--color-primary-rgb), 0.08), transparent 70%);
  border-radius: 50%;
  animation: float-shape 15s ease-in-out infinite;
  pointer-events: none;
}

@keyframes background-float {
  0%, 100% { 
    opacity: 0.6;
    transform: scale(1);
  }
  50% { 
    opacity: 1;
    transform: scale(1.1);
  }
}

@keyframes float-shape {
  0%, 100% {
    transform: translate(0, 0) rotate(0deg);
  }
  50% {
    transform: translate(-30px, 30px) rotate(180deg);
  }
}

.admin-login__card {
  width: min(480px, 95vw);
  padding: var(--spacing-3xl);
  position: relative;
  z-index: 1;
  background: linear-gradient(135deg, var(--glass-bg-strong), var(--glass-bg));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  border: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
  transition: all var(--transition-normal);
}

.admin-login__card :deep(.p-card-content) {
  position: relative;
  z-index: 2;
}

.admin-login__card :deep(.p-card-body) {
  position: relative;
  z-index: 2;
}

.admin-login__card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-secondary), var(--color-accent));
  background-size: 200% 100%;
  animation: gradient-flow 3s linear infinite;
}

@keyframes gradient-flow {
  0% { background-position: 0% 50%; }
  100% { background-position: 200% 50%; }
}

.admin-login__card:hover {
  box-shadow: 
    0 20px 40px rgba(var(--color-primary-rgb), 0.2),
    0 10px 20px rgba(var(--color-secondary-rgb), 0.15),
    0 0 0 2px rgba(var(--color-primary-rgb), 0.1);
  border-color: rgba(var(--color-primary-rgb), 0.3);
}

.admin-login__card :deep(.p-card-title) {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
  position: relative;
  display: inline-block;
}

.admin-login__card :deep(.p-card-title::after) {
  content: '';
  position: absolute;
  bottom: -8px;
  left: 0;
  width: 60px;
  height: 3px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  border-radius: var(--radius-full);
  transition: width 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}

.admin-login__card:hover :deep(.p-card-title::after) {
  width: 100%;
}

.admin-login__card :deep(.p-card-subtitle) {
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
  margin-top: var(--spacing-lg);
  line-height: var(--line-height-relaxed);
}

.admin-login__form {
  display: grid;
  gap: var(--spacing-xl);
  margin-top: var(--spacing-2xl);
  position: relative;
  z-index: 3;
}

label {
  display: grid;
  gap: var(--spacing-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  position: relative;
  z-index: 3;
}

label span {
  transition: color var(--transition-fast);
}

label:focus-within span {
  color: var(--color-primary);
  font-weight: var(--font-weight-semibold);
}

:deep(.p-inputtext),
:deep(.p-password-input) {
  border-radius: var(--radius-md);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  color: var(--color-text);
  padding: var(--spacing-md) var(--spacing-lg);
  font-size: var(--font-size-base);
  transition: all var(--transition-normal);
  position: relative;
  z-index: 4;
  width: 100%;
}

:deep(.p-password) {
  width: 100%;
  position: relative;
  z-index: 4;
}

:deep(.p-password .p-inputtext) {
  width: 100%;
}

:deep(.p-inputtext:hover),
:deep(.p-password-input:hover) {
  border-color: rgba(var(--color-primary-rgb), 0.3);
  box-shadow: 0 2px 8px rgba(var(--color-primary-rgb), 0.05);
}

:deep(.p-inputtext:focus),
:deep(.p-password-input:focus) {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-focus);
  transform: translateY(-1px);
}

:deep(.p-password .p-icon) {
  color: var(--color-text-tertiary);
  transition: all var(--transition-fast);
  z-index: 5;
}

:deep(.p-password:hover .p-icon) {
  color: var(--color-primary);
}

:deep(.p-message) {
  border-radius: var(--radius-md);
  animation: shake 0.5s;
  z-index: 3;
  position: relative;
}

@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-10px); }
  75% { transform: translateX(10px); }
}

:deep(.p-button) {
  margin-top: var(--spacing-sm);
  padding: var(--spacing-md) var(--spacing-xl);
  font-weight: var(--font-weight-semibold);
  font-size: var(--font-size-base);
  border-radius: var(--radius-md);
  background: var(--gradient-primary);
  border: none;
  box-shadow: 0 4px 12px rgba(var(--color-primary-rgb), 0.25);
  transition: all var(--transition-normal);
  position: relative;
  overflow: hidden;
  z-index: 3;
}

:deep(.p-button::before) {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0;
  height: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  transform: translate(-50%, -50%);
  transition: width 0.6s, height 0.6s;
}

:deep(.p-button:active::before) {
  width: 300px;
  height: 300px;
}

:deep(.p-button:hover) {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(var(--color-primary-rgb), 0.35);
  filter: brightness(1.05);
}

:deep(.p-button:active) {
  transform: translateY(0);
}

:deep(.p-button:disabled) {
  opacity: 0.6;
  cursor: not-allowed;
}

/* 移动端优化 */
@media (max-width: 768px) {
  .admin-login {
    padding: var(--spacing-xl) var(--spacing-md);
  }
  
  .admin-login::after {
    display: none;
  }
  
  .admin-login__card {
    padding: var(--spacing-2xl) var(--spacing-xl);
  }
  
  .admin-login__form {
    gap: var(--spacing-lg);
    margin-top: var(--spacing-xl);
  }
  
  /* 减少移动端动画 */
  .admin-login::before {
    animation: none;
    opacity: 0.6;
  }
  
  .admin-login__card::before {
    animation: none;
    background: linear-gradient(90deg, var(--color-primary), var(--color-secondary));
  }
  
  .admin-login__card:hover {
    transform: none;
  }
}
</style>
