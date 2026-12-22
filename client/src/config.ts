// Change this to your server's LAN IP when building for mobile
// e.g. 'http://192.168.1.100:3001'
// For web/dev, keep as localhost
const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001';

export const API_BASE = `${SERVER_URL}/api`;
export const AUTH_BASE = `${SERVER_URL}/api/auth`;
