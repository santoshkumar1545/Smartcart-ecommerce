import axios from 'axios';

function resolveApiBaseUrl() {
  const explicit = import.meta.env.VITE_API_BASE_URL;
  const host = import.meta.env.VITE_API_HOST;
  if (host && (!explicit || explicit.includes('smartcart-api.onrender.com'))) {
    let cleanHost = host.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    if (!cleanHost.includes('.')) {
      cleanHost = `${cleanHost}.onrender.com`;
    }
    return `https://${cleanHost}/api/v1`;
  }
  return explicit || 'http://localhost:8000/api/v1';
}

export const API_BASE_URL = resolveApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 65000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('smartcart_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let pendingQueue = [];

const flushQueue = (error, token = null) => {
  pendingQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  pendingQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = localStorage.getItem('smartcart_refresh_token');
      if (!refreshToken) {
        return Promise.reject(error);
      }
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({ resolve, reject });
        }).then((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;
      try {
        const res = await axios.post(`${API_BASE_URL}/auth/refresh`, {
          refresh_token: refreshToken,
        });
        const { access_token, refresh_token: newRefresh } = res.data;
        localStorage.setItem('smartcart_access_token', access_token);
        localStorage.setItem('smartcart_refresh_token', newRefresh);
        flushQueue(null, access_token);
        originalRequest.headers.Authorization = `Bearer ${access_token}`;
        return api(originalRequest);
      } catch (refreshErr) {
        flushQueue(refreshErr, null);
        localStorage.removeItem('smartcart_access_token');
        localStorage.removeItem('smartcart_refresh_token');
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

export default api;
