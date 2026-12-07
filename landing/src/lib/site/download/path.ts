import { DOWNLOAD_PATH } from '../links';

export const THANKS_PATH = `${DOWNLOAD_PATH}/thanks`;

export const TARGET_PARAM = 'target';

export const thanksPath = (target: string): string => `${THANKS_PATH}?${TARGET_PARAM}=${target}`;
