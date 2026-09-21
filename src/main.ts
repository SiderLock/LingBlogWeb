import { createApp } from 'vue';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import ConfirmationService from 'primevue/confirmationservice';
import { createPinia } from 'pinia';
import router from './router';
import App from './App.vue';
import { useThemeStore } from './stores/theme';
import { useAppStore } from './stores/app';

import Aura from '@primeuix/themes/aura';
import './styles/main.css';

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);

// PrimeVue 5 起走商业许可：Community 档的 key 由 .env.local 提供，不入版本库。
// 校验失败时 PrimeVue 会在右下角注入「Invalid PrimeUI License」横幅（closed shadow root，页面 CSS 够不到），
// 所以这里刻意不做静默兜底——缺 key 就让它在开发期显眼，而不是上线后才发现。
const primeuiLicense = import.meta.env.VITE_PRIMEUI_LICENSE;

if (import.meta.env.DEV && !primeuiLicense) {
	console.warn('[primevue] 未配置 VITE_PRIMEUI_LICENSE，PrimeVue 5 会显示许可证失效横幅。');
}

app.use(PrimeVue, {
	license: primeuiLicense,
	ripple: true,
	theme: {
		preset: Aura,
		options: {
			prefix: 'p',
			darkModeSelector: '.dark-theme',
			cssLayer: {
				name: 'primevue',
				order: 'primevue',
			},
		},
	},
});
app.use(ToastService);
app.use(ConfirmationService);

// 首次绘制前应用主题，避免先亮后暗的闪烁。
const themeStore = useThemeStore();
themeStore.loadTheme();
themeStore.watchSystemTheme();

// 在挂载前即发出并行数据请求，让头像和相邻轨道图片更早进入浏览器加载队列。
const appStore = useAppStore();
void appStore.bootstrap();

app.mount('#app');
