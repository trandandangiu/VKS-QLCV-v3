// Centralized base path & API URL config supporting both root '/' and IIS sub-path '/qlcv/'
const rawBase = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

export const BASE_PATH = rawBase ? `${rawBase}/` : '/';
export const API_BASE =
  (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, '') ||
  `${rawBase}/api`;

export const assetUrl = (path: string): string =>
  `${BASE_PATH}${path.replace(/^\/+/, '')}`;
