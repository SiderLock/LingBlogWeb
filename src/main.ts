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
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';
import './styles/main.css';
import './styles/scroll-reveal.css';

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
				order: 'tailwind-base, tailwind-utilities, primevue',
			},
		},
	},
});
app.use(ToastService);
app.use(ConfirmationService);

app.mount('#app');

// 初始化主题
const themeStore = useThemeStore();
themeStore.loadTheme();
themeStore.watchSystemTheme();

const appStore = useAppStore();
void appStore.bootstrap();
