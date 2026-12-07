import pkg from '../package.json';

/**
 * المصدر الموحد لرقم إصدار التطبيق — متزامن تلقائياً مع package.json
 */
export const APP_VERSION: string = (pkg?.version || '1.0.2').replace(/^v/i, '');
export const APP_VERSION_TAG: string = `v${APP_VERSION}`;
