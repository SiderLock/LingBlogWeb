import { createApp } from 'vue';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import ConfirmationService from 'primevue/confirmationservice';
import { createPinia } from 'pinia';
import router from './router';
import App from './App.vue';
import { useThemeStore } from './stores/theme';
import { useAppStore } from './stores/app';

import Aura from '@primevue/themes/aura';
import './styles/main.css';

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);
app.use(PrimeVue, {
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
