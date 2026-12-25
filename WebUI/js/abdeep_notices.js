/**
 * ABDEep -- js/abdeep_notices.js
 * NoticeService wrapper with a window-level singleton for settings and workspace errors.
 */

import { createNoticeService } from '@abdsynths/shared/components';
import '@abdsynths/shared/styles/components/notice-service.css';

export function createAbdeepNotices(options = {}) {
  const service = createNoticeService({
    host: options.host ?? null,
    t: options.t ?? null,
    autoHideMs: options.autoHideMs ?? 4000,
    maxVisible: options.maxVisible ?? 3,
  });

  const api = {
    service,
    push: (message, severity = 'info') => service.push({ severity, message: String(message ?? '') }),
    info: (message) => api.push(message, 'info'),
    success: (message) => api.push(message, 'success'),
    warn: (message) => api.push(message, 'warning'),
    error: (message) => api.push(message, 'error'),
    list: () => service.list(),
    dismiss: (id) => service.dismiss(id),
    destroy: () => service.destroy(),
  };
  return api;
}

export function getAbdeepNotices(options = {}) {
  if (typeof window === 'undefined') { return createAbdeepNotices(options); }
  if (!window.abdeepNotices) { window.abdeepNotices = createAbdeepNotices(options); }
  return window.abdeepNotices;
}
