/// <reference types="vite/client" />

interface ImportMetaEnv {
	/**
	 * PrimeVue 5 许可证 key（Community 档）。
	 * 本地放在 `.env.local`（已被 .gitignore 的 `*.local` 忽略），部署时用环境变量注入。
	 */
	readonly VITE_PRIMEUI_LICENSE?: string;
}
