export const LOCAL_URL = 'http://192.168.1.5:4001'; // Host machine IP for physical device connectivity
export const PRODUCTION_URL = 'https://chatapp-backend-xlqp.onrender.com';

// Automatically use LOCAL_URL when running locally in dev mode, PRODUCTION_URL in release builds
export const BASE_URL = __DEV__ ? LOCAL_URL : PRODUCTION_URL;
export const API_URL = `${BASE_URL}/api`;
