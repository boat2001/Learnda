
import { getGoogleOAuthRedirectUri } from "./googleIdentityService";
import { offlineOwner, cacheableOfflineRead, readOfflineResponse, cacheOfflineResponse, makeLearningEvent, queueLearningEvent, deleteOfflineRecord, dataSaverEnabled, applyLocalLearning, writeOfflineRecord, notifyOffline } from './offlineStore';

const normalizeBaseUrl = (value) => String(value || '').trim().replace(/\/+$/, '');

const getCandidateBaseUrls = (rawValue) =>
  String(rawValue || '')
    .split(',')
    .map((candidate) => normalizeBaseUrl(candidate))
    .filter(Boolean);

const selectApiBaseUrl = (rawValue) => {
  const candidates = getCandidateBaseUrls(rawValue);
  if (!candidates.length) return '';
  if (candidates.length === 1 || typeof window === 'undefined') return candidates[0];

  const browserHost = String(window.location?.hostname || '').trim().toLowerCase();
  if (browserHost) {
    const directMatch = candidates.find((candidate) => {
      try {
        return new URL(candidate).hostname.toLowerCase() === browserHost;
      } catch (_error) {
        return false;
      }
    });
    if (directMatch) return directMatch;
  }

  const preferLocalhost = /^(localhost|127\.0\.0\.1)$/i.test(browserHost);
  const localhostCandidate = candidates.find((candidate) => /\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(candidate));
  const networkCandidate = candidates.find((candidate) => !/\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(candidate));

  if (preferLocalhost && localhostCandidate) return localhostCandidate;
  return networkCandidate || localhostCandidate || candidates[0];
};

export const API_BASE_URL = selectApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
if (!API_BASE_URL) {
  throw new Error("VITE_API_BASE_URL is not defined");
}

class ApiService {
  constructor() {
    this.token = localStorage.getItem('token');
    this.refreshPromise = null;
    this.responseCache = new Map();
    this.pendingRequests = new Map();
    this.cacheVersion = 0;
    try {
      const saved = JSON.parse(sessionStorage.getItem('learnda-page-cache-v1') || 'null');
      if (saved?.token === this.token) this.responseCache = new Map(saved.entries);
    } catch { /* Storage can be unavailable. */ }
  }

  setToken(token) {
    this.token = token;
    this.invalidateCache();
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
  }

  getHeaders(contentType = 'application/json') {
    const headers = {
      'Accept': 'application/json',
    };

    if (contentType) {
      headers['Content-Type'] = contentType;
    }

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    return headers;
  }

  cloneCacheValue(value) {
    if (value === null || value === undefined) return value;
    return JSON.parse(JSON.stringify(value));
  }

  getCacheKey(endpoint, method = 'GET', responseType = 'json') {
    return `${method}:${responseType}:${this.token || 'guest'}:${endpoint}`;
  }

  getCachedResponse(cacheKey, allowStale = false) {
    const cached = this.responseCache.get(cacheKey);
    if (!cached) return null;
    if (cached.expiresAt + 86400000 <= Date.now()) {
      this.responseCache.delete(cacheKey);
      return null;
    }
    if (cached.expiresAt <= Date.now()) {
      if (!allowStale) {
        return null;
      }
      // Return stale value (caller responsible for background revalidation)
      return { value: this.cloneCacheValue(cached.value), stale: true };
    }
    return { value: this.cloneCacheValue(cached.value), stale: false };
  }

  setCachedResponse(cacheKey, value, cacheTtlMs) {
    if (!cacheKey || !cacheTtlMs) return;
    this.responseCache.set(cacheKey, {
      value: this.cloneCacheValue(value),
      expiresAt: Date.now() + cacheTtlMs,
    });
    while (this.responseCache.size > 60) this.responseCache.delete(this.responseCache.keys().next().value);
    this.persistResponseCache();
  }

  persistResponseCache() {
    try {
      sessionStorage.setItem('learnda-page-cache-v1', JSON.stringify({
        token: this.token, entries: [...this.responseCache],
      }));
    } catch { /* Keep memory caching when storage is full. */ }
  }

  // Warm the cache for a GET endpoint without blocking the caller.
  prefetch(endpoint, cacheTtlMs = 60000) {
    if (typeof dataSaverEnabled === 'function' && dataSaverEnabled()) return;
    const cacheKey = this.getCacheKey(endpoint, 'GET', 'json');
    const cached = this.getCachedResponse(cacheKey, false);
    if (cached !== null) return; // already fresh
    this.request(endpoint, { cacheTtlMs, silent: true, allowFailure: true }).catch(() => {});
  }

  invalidateCache(patterns = []) {
    this.cacheVersion += 1;
    this.pendingRequests.clear();
    if (!patterns.length) {
      this.responseCache.clear();
      this.persistResponseCache();
      return;
    }

    for (const key of this.responseCache.keys()) {
      if (patterns.some((pattern) => key.includes(pattern))) {
        this.responseCache.delete(key);
      }
    }
    this.persistResponseCache();
  }

  async refreshAccessToken() {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) return null;

    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
        credentials: 'include',
      });

      const data = await response.json().catch(() => ({}));
      const nextToken = data.accessToken || data.token;
      if (response.ok && nextToken) {
        this.setToken(nextToken);
        if (data.refreshToken) {
          localStorage.setItem('refreshToken', data.refreshToken);
        }
        return nextToken;
      }

      const error = new Error(data.error || data.message || 'Token refresh failed');
      error.status = response.status;
      throw error;
    })();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  async request(endpoint, options = {}) {
    const share = (options.method || 'GET').toUpperCase() === 'GET' &&
      options.cacheTtlMs > 0 && !options.body && !options.signal && !options.headers &&
      (!options.responseType || options.responseType === 'json');
    if (!share) return this.performRequest(endpoint, options);
    const key = this.getCacheKey(endpoint) + ':' + JSON.stringify([
      options.cacheTtlMs, !!options.silent, !!options.allowFailure,
      !!options.staleWhileRevalidate, !!options._retry, !!options.bypassCache,
    ]);
    let pending = this.pendingRequests.get(key);
    if (!pending) {
      pending = this.performRequest(endpoint, options);
      this.pendingRequests.set(key, pending);
    }
    try {
      return this.cloneCacheValue(await pending);
    } finally {
      if (this.pendingRequests.get(key) === pending) this.pendingRequests.delete(key);
    }
  }

  async performRequest(endpoint, options = {}) {
    const {
      _retry,
      _fresh,
      silent = false,
      allowFailure = false,
      responseType = 'json',
      cacheTtlMs = 0,
      staleWhileRevalidate = false,
      bypassCache = false,
      ...requestOptions
    } = options;
    const url = `${API_BASE_URL}${endpoint}`;
    const isRefreshRequest = endpoint === '/auth/refresh';
    const hadSession = Boolean(this.token || localStorage.getItem('refreshToken'));
    const requestToken = this.token;
    const requestCacheVersion = this.cacheVersion;
    const requestMethod = String(requestOptions.method || 'GET').toUpperCase();
    if (endpoint.startsWith('/analytics/') && typeof dataSaverEnabled === 'function' && dataSaverEnabled()) return { success: true, skipped: true };
    const offlineScope = typeof offlineOwner === 'function' ? offlineOwner() : null;
    const durableRead = requestMethod === 'GET' && typeof cacheableOfflineRead === 'function' && cacheableOfflineRead(endpoint);
    if (durableRead && typeof navigator !== 'undefined' && navigator.onLine === false) {
      const saved = await readOfflineResponse(offlineScope, endpoint);
      if (saved) return saved;
      throw Object.assign(new Error('This lesson isn’t on your device yet. It will download by itself next time you’re online.'), { offline: true });
    }
    const canUseCache =
      requestMethod === 'GET' &&
      responseType === 'json' &&
      !requestOptions.body &&
      cacheTtlMs > 0 &&
      !isRefreshRequest;
    const cacheKey = canUseCache ? this.getCacheKey(endpoint, requestMethod, responseType) : null;

    if (cacheKey) {
      const hit = bypassCache ? null : this.getCachedResponse(cacheKey, staleWhileRevalidate || (typeof navigator !== 'undefined' && navigator.onLine === false));
      if (hit !== null) {
        if (!hit.stale) return hit.value;
        // Stale-while-revalidate: return stale data immediately, refresh in background
        if (!(typeof navigator !== 'undefined' && navigator.onLine === false) && !(typeof dataSaverEnabled === 'function' && dataSaverEnabled())) this.request(endpoint, { ...options, staleWhileRevalidate: false, bypassCache: true, _retry: false })
          .catch(() => {});
        return hit.value;
      }
    }

    const defaultOptions = {
      headers: this.getHeaders(),
      credentials: 'include',
    };

    const config = {
      ...defaultOptions,
      ...requestOptions,
      headers: {
        ...defaultOptions.headers,
        ...requestOptions.headers,
      },
    };

    // A body-less request has nothing to describe, and a JSON Content-Type
    // forces a CORS preflight round trip. Without it a guest GET is a "simple"
    // request that goes straight to the API.
    if (requestOptions.body == null && !requestOptions.headers?.['Content-Type']) {
      delete config.headers['Content-Type'];
    }

    if (requestOptions.body instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    let requestTimeout;
    let timedOut = false;
    if (!config.signal && typeof AbortController !== 'undefined' && (durableRead || endpoint.endsWith('/learning-progress'))) {
      const controller = new AbortController();
      config.signal = controller.signal;
      requestTimeout = setTimeout(() => { timedOut = true; controller.abort(); }, 15000);
    }
    try {
      const response = await fetch(url, config);
      let data;
      let hasParsedJson = false;

      const buildRequestError = (message, payload = {}, status = response.status) => {
        const error = new Error(message);
        error.status = status;
        error.data = payload;
        return error;
      };

      const readJsonBody = async () => {
        if (hasParsedJson) return data;
        hasParsedJson = true;
        data = await response.json().catch(() => ({}));
        return data;
      };

      if (response.status === 304) {
        const cached = cacheKey ? this.getCachedResponse(cacheKey, true) : null;
        if (cached !== null) return cached.value;
        // "Not modified", but nothing kept here to reuse: ask once more for the full answer.
        if (!options._fresh) return this.performRequest(endpoint, { ...options, cache: 'no-store', _fresh: true });
        throw buildRequestError('No cached response available', {}, response.status);
      }

      // Handle 401 Unauthorized
      if (response.status === 401) {
        // A request from before sign-out (or a different signed-in account)
        // must not clear the current session or show a false device conflict.
        if (this.loggingOut || requestToken !== this.token) {
          const staleError = await readJsonBody();
          throw buildRequestError(staleError.error || 'Session ended', staleError, response.status);
        }
        if (!_retry && !isRefreshRequest) {
          try {
            const nextToken = await this.refreshAccessToken();
            if (nextToken) {
              return this.request(endpoint, { ...options, _retry: true });
            }
          } catch (error) {
            if (!error.status || error.status >= 500 || error.status === 429) throw error;
            console.error('Token refresh error:', error);
          }
        }

        const errorData = await readJsonBody();
        const errorMessage = errorData.error || errorData.message || 'Authentication required';
        const isSessionError = /session expired|invalid authentication token|authentication required|invalid refresh token|session replaced/i.test(
          String(errorMessage).toLowerCase()
        );
        const isDeviceConflict = /session replaced/i.test(String(errorMessage));

        if (isSessionError) {
          if (hadSession) {
            this.setToken(null);
            localStorage.removeItem('user');
            localStorage.removeItem('refreshToken');
            localStorage.removeItem('auth-storage');
          }
          if (hadSession && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('sessionExpired', {
              detail: isDeviceConflict ? { reason: 'device_conflict' } : {}
            }));
          }
          throw buildRequestError(errorMessage, errorData, response.status);
        }

        throw buildRequestError(errorMessage, errorData, response.status);
      }

      // Handle 403 Forbidden
      if (response.status === 403) {
        const errorData = await readJsonBody();
        throw buildRequestError(errorData.error || errorData.message || 'Access denied', errorData, response.status);
      }

      // Handle 404 Not Found
      if (response.status === 404) {
        const errorData = await readJsonBody();
        throw buildRequestError(errorData.error || errorData.message || 'Resource not found', errorData, response.status);
      }

      // Handle 500 Internal Server Error
      if (response.status >= 500) {
        const errorData = await readJsonBody();
        throw buildRequestError(errorData.error || errorData.message || 'Server error occurred', errorData, response.status);
      }

      if (responseType === 'blob') {
        data = await response.blob();
      } else {
        data = await readJsonBody();
      }

      if (!response.ok) {
        const errorMessage = responseType === 'blob'
          ? 'Request failed'
          : (data.error || data.message || 'Request failed');
          throw buildRequestError(errorMessage, data, response.status);
      }

      if (cacheKey && requestToken === this.token && requestCacheVersion === this.cacheVersion) {
        this.setCachedResponse(cacheKey, data, cacheTtlMs);
      }
      if (durableRead && offlineScope === offlineOwner() && requestToken === this.token) {
        void cacheOfflineResponse(offlineScope, endpoint, data).catch(() => undefined);
      }

      return data;
    } catch (error) {
      if (durableRead && (!error.status || error.status >= 500) && (error.name !== 'AbortError' || timedOut) && offlineScope === offlineOwner() && requestToken === this.token) {
        const saved = await readOfflineResponse(offlineScope, endpoint);
        if (saved) return saved;
      }
      // Only reuse opted-in reads on temporary failures; permissions and writes stay live.
      if (cacheKey && requestToken === this.token && requestCacheVersion === this.cacheVersion &&
          error.name !== 'AbortError' && (!error.status || error.status >= 500)) {
        const cached = this.getCachedResponse(cacheKey, true);
        if (cached) return cached.value;
      }
      if (!silent) {
        console.error('API Request Error:', error);
      }
      if (allowFailure) {
        return null;
      }
      throw error;
    } finally {
      if (requestTimeout) clearTimeout(requestTimeout);
    }
  }

  async learningWrite(contentId, payload) {
    const owner = offlineOwner();
    if (!this.token || owner === 'guest') throw Object.assign(new Error('Sign in to save your progress.'), { status: 401 });
    const endpoint = `/content/${contentId}/learning-progress`;
    const event = makeLearningEvent(owner, endpoint, payload);
    event.payload = { ...payload, offline_event_id: event.key.slice(6), occurred_at: new Date().toISOString() };
    // Save before sending: a lost acknowledgement cannot lose or double-count learning.
    try { await queueLearningEvent(event); }
    catch (error) {
      window.dispatchEvent(new CustomEvent('learnda:offline-error', { detail: { message: 'Could not save your work on this device. Free some storage and keep this screen open.' } }));
      throw error;
    }
    await applyLocalLearning(owner, contentId, payload).catch(() => undefined);
    if (navigator.onLine === false) return { success: true, pending_sync: true };
    try {
      const response = await this.request(endpoint, { method: 'POST', body: JSON.stringify(event.payload) });
      await deleteOfflineRecord(event.key);
      return response;
    } catch (error) {
      if (error.status && error.status < 500 && error.status !== 429) {
        if (error.status !== 401) {
          await writeOfflineRecord({ ...event, blocked: true, error: 'This update needs attention before it can sync.' });
          notifyOffline();
        }
        throw error;
      }
      return { success: true, pending_sync: true };
    }
  }

  // Auth endpoints
  auth = {
    login: (emailOrPayload, password) => {
      const payload = typeof emailOrPayload === 'object' && emailOrPayload !== null
        ? emailOrPayload
        : { email: emailOrPayload, password };
      return this.request('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    register: (userData) =>
      this.request('/auth/register', {
        method: 'POST',
        body: JSON.stringify(userData),
      }),

    resendRegisterOtp: (payload) =>
      this.request('/auth/register/resend-otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    checkRegisterOtp: (payload) =>
      this.request('/auth/register/check-otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    verifyRegisterOtp: (payload) =>
      this.request('/auth/register/verify-otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    getRegistrationAcademicCatalog: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/auth/register/academic-catalog${query ? `?${query}` : ''}`);
    },

    getRegistrationSession: (payload) => {
      const query = new URLSearchParams(payload || {}).toString();
      return this.request(`/auth/register/session${query ? `?${query}` : ''}`);
    },

    uploadRegistrationAvatar: (formData) =>
      this.request('/auth/register/avatar', {
        method: 'POST',
        body: formData,
      }),

    updateRegistrationProfile: (payload) =>
      this.request('/auth/register/profile', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    selectRegistrationPlan: (payload) =>
      this.request('/auth/register/select-plan', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    checkoutRegistration: (payload) =>
      this.request('/auth/register/checkout', {
        method: 'POST',
        body: JSON.stringify({
          ...(payload || {}),
          ...(typeof window !== 'undefined' && window.location?.origin
            ? { callback_base: window.location.origin }
            : {}),
        }),
      }),

    verifyRegistrationPayment: (payload) =>
      this.request('/auth/register/verify-payment', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    googleLogin: (googlePayload) => {
      const payload =
        typeof googlePayload === 'string'
          ? { idToken: googlePayload }
          : { ...(googlePayload || {}) };

      if (
        typeof window !== 'undefined' &&
        (payload.authorizationCode || payload.code) &&
        !payload.redirectUri
      ) {
        payload.redirectUri = getGoogleOAuthRedirectUri() || window.location.origin;
      }

      return this.request('/auth/google', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    logout: () =>
      this.request('/auth/logout', {
        method: 'POST',
      }),

    refreshToken: (refreshToken) =>
      this.request('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      }),

    verifyEmail: (token) =>
      this.request(`/auth/verify-email/${token}`, {
        method: 'POST',
      }),

    forgotPassword: (email) =>
      this.request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),

    forgotPasswordOtp: (email) =>
      this.request('/auth/forgot-password/otp', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),

    resetPassword: (token, newPassword) =>
      this.request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      }),

    resetPasswordWithOtp: (payload) =>
      this.request('/auth/reset-password/otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  };

  // User endpoints
  user = {
    getProfile: () =>
      this.request('/auth/profile'),

    updateProfile: (userData) =>
      this.request('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(userData),
      }),

    updateAvatar: (formData) =>
      this.request('/user/avatar', {
        method: 'POST',
        body: formData,
        headers: {}, // Let browser set content-type for FormData
      }),

    getPreferences: () =>
      this.request('/user/preferences'),

    updatePreferences: (preferences) =>
      this.request('/user/preferences', {
        method: 'POST',
        body: JSON.stringify(preferences),
      }),

    changePassword: (currentPassword, newPassword) =>
      this.request('/user/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),

    deleteAccount: () =>
      this.request('/user/account', {
        method: 'DELETE',
      }),
  };

  // Content endpoints
  content = {
    // Content retrieval
    getAll: (params = {}) => {

      const query = new URLSearchParams(params).toString();
      return this.request(`/content?${query}`, { cacheTtlMs: 60000, staleWhileRevalidate: true });
    },

    getById: (id) =>
      this.request(`/content/${id}`, { cacheTtlMs: 120000, staleWhileRevalidate: true }),

    getShareCard: (contentId) =>
      this.request(`/content/${contentId}/share-card`, {
            responseType: 'blob',
          }),

    getFeatured: () =>
      this.request('/content/featured', { cacheTtlMs: 600000, staleWhileRevalidate: true }),

    getTrending: () =>
      this.request('/content/trending', { cacheTtlMs: 600000, staleWhileRevalidate: true }),

    getFavorites: () =>
      this.request('/content/favorites'),

    getPersonalized: (userId) =>
      this.request(`/content/personalized/${userId}`, { silent: true }),

    search: (query, filters = {}) => {

      const params = new URLSearchParams({ q: query, ...filters }).toString();
      return this.request(`/content/search?${params}`);
    },

    // Content interactions
    like: (contentId) =>
      this.request(`/content/${contentId}/like`, {
            method: 'POST',
          }),

    share: (contentId) =>
      this.request(`/content/${contentId}/share`, {
            method: 'POST',
          }),

    save: (contentId) =>
      this.request(`/content/${contentId}/save`, {
            method: 'POST',
          }),

    complete: (contentId, payloadOrDuration = 0) => {
      const payload =
        payloadOrDuration && typeof payloadOrDuration === 'object'
          ? {
              duration: Number(payloadOrDuration.duration ?? payloadOrDuration.duration_seconds ?? 0) || 0,
              ...payloadOrDuration,
            }
          : { duration: Number(payloadOrDuration || 0) || 0 };



      return this.learningWrite(contentId, { ...payload, action: 'complete' }).then((response) => {
        this.invalidateCache(['/content/', '/courses/current', '/courses/', '/pls', '/subjects']);
        return response;
      });
    },

    getInteractions: (contentId) =>
      this.request(`/content/${contentId}/interactions`),

    trackView: (contentId, payloadOrDuration, progress = 0) => {
      const payload =
        payloadOrDuration && typeof payloadOrDuration === 'object'
          ? {
              duration: Number(payloadOrDuration.duration ?? payloadOrDuration.duration_seconds ?? 0) || 0,
              progress: Number(payloadOrDuration.progress ?? payloadOrDuration.progress_percentage ?? 0) || 0,
              ...payloadOrDuration,
            }
          : {
              duration: Number(payloadOrDuration || 0) || 0,
              progress: Number(progress || 0) || 0,
            };



      if (payload.metadata?.lesson_progress || payload.metadata?.lesson_state) return this.learningWrite(contentId, { ...payload, action: 'progress' });
      return this.request(`/content/${contentId}/track-view`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }).then((response) => {
        this.invalidateCache(['/content/', '/courses/current', '/courses/', '/pls', '/subjects']);
        return response;
      });
    },

    react: (contentId, emoji) =>
      this.request(`/content/${contentId}/react`, {
            method: 'POST',
            body: JSON.stringify({ emoji }),
          }),

    // Comments
    getComments: (contentId) =>
      this.request(`/content/${contentId}/comments`),

    addComment: (contentId, content) =>
      this.request(`/content/${contentId}/comments`, {
            method: 'POST',
            body: JSON.stringify({ content }),
          }),

    deleteComment: (commentId) =>
      this.request(`/comments/${commentId}`, {
            method: 'DELETE',
          }),

    upvoteComment: (commentId) =>
      this.request(`/comments/${commentId}/upvote`, {
            method: 'POST',
          }),

    // Content management (for contributors/admins)
    upload: (formData) =>
      this.request('/content/upload', {
            method: 'POST',
            body: formData,
            headers: {}, // Let browser set content-type for FormData
          }),

    create: (contentData) =>
      this.request('/content', {
            method: 'POST',
            body: JSON.stringify(contentData),
          }),

    update: (contentId, contentData) =>
      this.request(`/content/${contentId}`, {
            method: 'PUT',
            body: JSON.stringify(contentData),
          }),

    delete: (contentId) =>
      this.request(`/content/${contentId}`, {
            method: 'DELETE',
          }),

    getMyContent: () =>
      this.request('/content/my-content'),

    // Content statistics
    getStats: (contentId) =>
      this.request(`/content/${contentId}/stats`),
  };

  contributions = {
    getMine: () =>
      this.request('/contributions/mine'),
  };

  // Onboarding/session endpoints
  me = {
    get: () =>
      this.request('/me'),

    getAcademicCatalog: () =>
      this.request('/me/academic-catalog'),

    updateProfile: (payload) =>
      this.request('/me/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }).then((response) => {
        // The school shows in the Learn, Practice and Arena headers.
        if (payload && 'school_name' in payload) this.invalidateCache(['/me', '/subjects']);
        return response;
      }),

    updatePin: (currentPin, newPin) =>
      this.request('/me/pin', {
        method: 'PATCH',
        body: JSON.stringify({ current_pin: currentPin, new_pin: newPin }),
      }),

    updateUsername: (username) =>
      this.request('/me/username', {
        method: 'PATCH',
        body: JSON.stringify({ username }),
      }),

    // Teachers: what they teach, and the class they are looking at.
    updateTeaching: (payload) =>
      this.request('/me/teacher', { method: 'PUT', body: JSON.stringify(payload) })
        .then((response) => { this.invalidateCache(['/me']); return response; }),
    // A fresh rescue code for a teacher who forgot theirs (needs the PIN).
    newTeacherRescueCode: (pin) =>
      this.request('/me/teacher/rescue-code', { method: 'POST', body: JSON.stringify({ pin }) }),
    viewTeacherClass: (classLevel) =>
      this.request('/me/teacher/class', { method: 'PUT', body: JSON.stringify({ class_level: classLevel }) })
        .then((response) => { this.invalidateCache(['/me', '/subjects', '/resources/files', '/resources/catalog']); return response; }),

    setClassPlacement: (payload) =>
      this.request('/me/class-placement', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }).then((response) => {
        this.invalidateCache(['/me', '/subjects', '/resources/files', '/study-groups/current', '/pls']);
        return response;
      }),

    markPromotionNoticeSeen: (key) =>
      this.request('/me/promotion-notice/seen', {
        method: 'POST',
        body: JSON.stringify({ key }),
      }),

    updatePassword: (password) =>
      this.request('/me/password', {
        method: 'PATCH',
        body: JSON.stringify({ password }),
      }),

    selectPlan: (planId) =>
      this.request('/me/select-plan', {
        method: 'POST',
        body: JSON.stringify({ plan_id: planId }),
      }),
  };

  // Admin endpoints
  admin = {
    getProfile: () =>
      this.request('/admin/me'),

    getAdmins: () =>
      this.request('/admin/admins'),

    updateAdminAccess: (id, payload) =>
      this.request(`/admin/admins/${id}/access`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),

    getAuditLogs: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/admin/audit-logs${query ? `?${query}` : ''}`);
    },

    getStats: (range = '30d') =>
      this.request(`/admin/stats?range=${range}`),

    getActivity: (limit = 8) =>
      this.request(`/admin/activity?limit=${limit}`),

    getAnalytics: (range = '30d', segment = 'all') =>
      this.request(`/admin/analytics?range=${range}&segment=${segment}`),

    exportAnalytics: async (range = '30d', format = 'csv', segment = 'all') => {
      const url = `${API_BASE_URL}/admin/analytics/export?format=${format}&range=${range}&segment=${segment}`;
      const response = await fetch(url, {
        headers: this.getHeaders(null),
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Failed to export analytics');
      }
      return response.blob();
    },

    getPendingContent: (filters = {}) => {
      const params = new URLSearchParams(filters).toString();
      return this.request(`/admin/content/pending?${params}`);
    },

    reviewContent: (id, payload) =>
      this.request(`/admin/content/${id}/review`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    getContent: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/admin/content?${query}`);
    },

    getUsers: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/admin/users?${query}`);
    },

    getRevenue: () =>
      this.request('/admin/revenue'),

    getRewardPayouts: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/admin/reward-payouts${query ? `?${query}` : ''}`);
    },

    updateRewardPayout: (id, payload) =>
      this.request(`/admin/reward-payouts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    getContributorApplications: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/admin/contributor-applications${query ? `?${query}` : ''}`);
    },
    decideContributorApplication: (userId, payload) =>
      this.request(`/admin/contributor-applications/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload || {}),
      }),

    getUserAnalytics: (range = '30d') =>
      this.request(`/admin/analytics/users?range=${range}`),

    getMrr: () =>
      this.request('/admin/analytics/mrr'),

    getVisits: () =>
      this.request('/admin/analytics/visits'),

    getUsageStats: (range = '30d') =>
      this.request(`/admin/analytics/usage?range=${range}`),

    getExpenses: () =>
      this.request('/admin/expenses'),

    saveExpenses: (expenses) =>
      this.request('/admin/expenses', { method: 'PUT', body: JSON.stringify({ expenses }) }),

    getMessages: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/admin/messages${query ? `?${query}` : ''}`);
    },
    updateMessageStatus: (id, status) =>
      this.request(`/admin/messages/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    replyToMessage: (id, payload) =>
      this.request(`/admin/messages/${id}/reply`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    getAdminPlans: () => this.request('/admin/plans'),
    updateAdminPlan: (id, payload) =>
      this.request(`/admin/plans/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    getSiteContent: () => this.request('/site-content/admin'),
    updateSiteContent: (key, value) =>
      this.request(`/site-content/admin/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ value }),
      }).then((response) => {
        this.invalidateCache(['/site-content/']);
        return response;
      }),

    setUserRole: (userId, role) =>
      this.request(`/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),

    moderateUser: (userId, payload) =>
      this.request(`/admin/users/${userId}/moderation`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),

    deleteUser: (userId, payload = {}) =>
      this.request(`/admin/users/${userId}`, {
        method: 'DELETE',
        body: JSON.stringify(payload),
      }),

    // Applications
    getApplications: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return this.request(`/applications/admin${q ? `?${q}` : ''}`);
    },
    reviewApplication: (id, data) =>
      this.request(`/applications/admin/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    submitApplication: (data) =>
      this.request('/applications', { method: 'POST', body: JSON.stringify(data) }),

    // Team links & broadcast
    getTeamLinks: () =>
      this.request('/admin/team-links'),
    saveTeamLinks: (links) =>
      this.request('/admin/team-links', { method: 'PUT', body: JSON.stringify({ links }) }),
    sendTeamBroadcast: (payload) =>
      this.request('/admin/team-broadcast', { method: 'POST', body: JSON.stringify(payload) }),

    // Re-engagement
    getReengagementSettings: () => this.request('/admin/reengagement/settings'),
    saveReengagementSettings: (settings) =>
      this.request('/admin/reengagement/settings', { method: 'PUT', body: JSON.stringify(settings) }),
    getReengagementHistory: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return this.request(`/admin/reengagement/history${q ? `?${q}` : ''}`);
    },
    sendReengagement: (overrides = {}) =>
      this.request('/admin/reengagement/send', { method: 'POST', body: JSON.stringify(overrides) }),

    getEngagementTipsCatalog: () => this.request('/admin/engagement-tips/catalog'),
    getEngagementTipsHistory: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return this.request(`/admin/engagement-tips/history${q ? `?${q}` : ''}`);
    },
    sendEngagementTips: (payload) =>
      this.request('/admin/engagement-tips/send', { method: 'POST', body: JSON.stringify(payload) }),

    // Trigger notifications
    sendTriggerNotification: (payload) =>
      this.request('/admin/notifications/trigger', { method: 'POST', body: JSON.stringify(payload) }),
    getTriggerHistory: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return this.request(`/admin/notifications/trigger-history${q ? `?${q}` : ''}`);
    },
    getNotificationAnalytics: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return this.request(`/admin/notifications/analytics${q ? `?${q}` : ''}`);
    },

    // Lecturer invites

    // Lecturers list (re-uses users endpoint with role filter)
    getLecturers: (params = {}) => {
      const q = new URLSearchParams({ ...params, role: 'lecturer' }).toString();
      return this.request(`/admin/users?${q}`);
    },

    // Social links
    getSocialLinks: () => this.request('/admin/social-links'),
    saveSocialLinks: (links) => this.request('/admin/social-links', { method: 'PUT', body: JSON.stringify({ links }) }),

    // Roadmap
    getRoadmap: () => this.request('/admin/roadmap'),
    saveRoadmap: (phases) => this.request('/admin/roadmap', { method: 'PUT', body: JSON.stringify({ phases }) }),
    getRoadmapPublic: () => this.request('/admin/roadmap/public'),

    // Services
    getServices: () => this.request('/admin/services'),
    saveServices: (services) => this.request('/admin/services', { method: 'PUT', body: JSON.stringify({ services }) }),
    getServicesPublic: () => this.request('/admin/services/public'),
  };

  // Public lecturer invite (no auth required)

  // Subscription endpoints
  subscription = {
    getPlans: (options = {}) =>
      this.request('/subscription/plans', options),

    getCurrentPlan: () =>
      this.request('/subscription/current', { cacheTtlMs: 300000, staleWhileRevalidate: true }),

    subscribe: (planId, billingCycle = 'monthly', paymentMethod = null) =>
      this.request('/subscription/subscribe', {
        method: 'POST',
        body: JSON.stringify({ planId, billingCycle, paymentMethod }),
      }),

    cancel: () =>
      this.request('/subscription/cancel', {
        method: 'POST',
      }),

    upgrade: (newPlanId) =>
      this.request('/subscription/upgrade', {
        method: 'POST',
        body: JSON.stringify({ newPlanId }),
      }),

    getInvoices: () =>
      this.request('/subscription/invoices'),

    getPaymentMethods: () =>
      this.request('/subscription/payment-methods'),

    addPaymentMethod: (paymentMethod) =>
      this.request('/subscription/payment-methods', {
        method: 'POST',
        body: JSON.stringify(paymentMethod),
      }),

    removePaymentMethod: (paymentMethodId) =>
      this.request(`/subscription/payment-methods/${paymentMethodId}`, {
        method: 'DELETE',
      }),
  };

  // Payment endpoints
  payment = {
    initialize: (planId, paymentMethod = 'paystack', durationMonths = 1) =>
      this.request('/payment/initialize', {
        method: 'POST',
        body: JSON.stringify({ planId, paymentMethod, duration_months: durationMonths }),
      }),

    initializeContribution: (payload) =>
      this.request('/payment/donations/initialize', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    verify: (reference, provider = 'paystack', planId = null) =>
      this.request('/payment/verify', {
        method: 'POST',
        body: JSON.stringify({ reference, provider, planId }),
      }),

    verifyContribution: (reference, provider = 'paystack') =>
      this.request('/payment/donations/verify', {
        method: 'POST',
        body: JSON.stringify({ reference, provider }),
      }),

    getMethods: () =>
      this.request('/payment/methods'),
  };

  billing = {
    checkout: (planId = null, durationMonths = 1, options = {}) =>
      this.request('/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({
          ...(planId
            ? { plan_id: planId, duration_months: durationMonths, ...options }
            : { duration_months: durationMonths, ...options }),
          ...(typeof window !== 'undefined' && window.location?.origin
            ? { callback_base: window.location.origin }
            : {}),
        }),
      }),
    cancelPending: () =>
      this.request('/billing/cancel-pending', {
        method: 'POST',
      }),

    extend: (days) =>
      this.request('/billing/extend', {
        method: 'POST',
        body: JSON.stringify({
          days,
          ...(typeof window !== 'undefined' && window.location?.origin
            ? { callback_base: window.location.origin }
            : {}),
        }),
      }),

    verifyExtension: (reference, provider = 'paystack') =>
      this.request('/billing/extend/verify', {
        method: 'POST',
        body: JSON.stringify({ reference, provider }),
      }),
  };

  revenue = {
    getEarnings: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/revenue/earnings${query ? `?${query}` : ''}`);
    },
    getStats: () => this.request('/revenue/stats'),
    getPayouts: (limit = 12) => this.request(`/revenue/payouts?limit=${limit}`),
  };

  // PLS (Personal Learning Space) endpoints
  pls = {
    getDashboard: () =>
      this.request('/pls/dashboard'),

    getItems: (filters = {}) => {
      const params = new URLSearchParams(filters).toString();
      return this.request(`/pls/items?${params}`);
    },

    getFolders: () =>
      this.request('/pls/folders'),

    addToPLS: (contentId, type = 'course') =>
      this.request('/pls/save', {
        method: 'POST',
        body: JSON.stringify({ content_id: contentId, item_type: type }),
      }),

    removeFromPLS: (itemId) =>
      this.request(`/pls/items/${itemId}`, {
        method: 'DELETE',
      }),

    createFolder: (name) =>
      this.request('/pls/folders', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),

    updateFolder: (folderId, updates) =>
      this.request(`/pls/folders/${folderId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      }),

    deleteFolder: (folderId) =>
      this.request(`/pls/folders/${folderId}`, { method: 'DELETE' }),

    moveToFolder: (itemId, folderId) =>
      this.request(`/pls/folders/${itemId}/move`, {
        method: 'POST',
        body: JSON.stringify({ folder_id: folderId, item_id: itemId }),
      }),
  };

  // Gamification endpoints
  gamification = {
    getProgress: () =>
      this.request('/gamification/progress', { cacheTtlMs: 30000, staleWhileRevalidate: true }),

    getOverview: () =>
      this.request('/gamification/overview', { cacheTtlMs: 60000 }),

    getBadges: () =>
      this.request('/gamification/badges'),

    getEarnedBadges: () =>
      this.request('/gamification/badges/earned'),

    getLeaderboard: (type = 'global', timeFrame = 'weekly') => {
      const params = new URLSearchParams({ type, timeFrame }).toString();
      return this.request(`/gamification/leaderboard?${params}`, { cacheTtlMs: 120000, staleWhileRevalidate: true });
    },

    getSpotlights: () =>
      this.request('/gamification/spotlights', { cacheTtlMs: 300000, staleWhileRevalidate: true }),

    getSpotlightCounts: (awardIds = []) =>
      this.request(
        `/gamification/spotlights/counts?ids=${awardIds.map(encodeURIComponent).join(',')}`,
        { cacheTtlMs: 15000 }
      ),

    celebrateSpotlight: ({ awardId, awardType, targetUserId }) =>
      this.request(`/gamification/spotlights/${encodeURIComponent(awardId)}/celebrate`, {
        method: 'POST',
        body: JSON.stringify({
          award_type: awardType,
          target_user_id: targetUserId,
        }),
      }),

    addXp: (amount, reason) =>
      this.request('/gamification/xp', {
        method: 'POST',
        body: JSON.stringify({ amount, reason }),
      }),

    earnBadge: (badgeId) =>
      this.request('/gamification/badges/earn', {
        method: 'POST',
        body: JSON.stringify({ badgeId }),
      }),

    getXpHistory: (limit = 50) =>
      this.request(`/gamification/xp/history?limit=${limit}`),

    shareAchievement: (achievementType, achievementId) =>
      this.request('/gamification/share', {
        method: 'POST',
        body: JSON.stringify({ achievementType, achievementId }),
      }),
  };

  // Analytics endpoints (for tracking user behavior)
  analytics = {
    trackEvent: (eventName, properties = {}) =>
      this.request('/analytics/event', {
        silent: true,
        allowFailure: true,
        method: 'POST',
        body: JSON.stringify({ eventName, properties }),
      }),

    trackPageView: (page, properties = {}) =>
      this.request('/analytics/pageview', {
        silent: true,
        allowFailure: true,
        method: 'POST',
        body: JSON.stringify({ page, properties }),
      }),

    getUsageStats: (timeRange = '30d') =>
      this.request(`/analytics/usage?range=${timeRange}`),

    getLearningStats: () =>
      this.request('/analytics/learning'),
  };

  // Resource endpoints
  resources = {
    downloadCatalogFile: (fileId, classLevel = null) =>
      this.request(`/resources/catalog/${encodeURIComponent(fileId)}/download${classLevel ? `?class_level=${encodeURIComponent(classLevel)}` : ''}`, { responseType: 'blob' }),
    getCatalog: (filters = {}) => {
      const params = new URLSearchParams({ ...filters, v: 'organised-1' }).toString();
      return this.request(`/resources/catalog?${params}`, { cacheTtlMs: 300000, staleWhileRevalidate: true });
    },
    getFiles: (filters = {}) => {

      const params = new URLSearchParams(filters).toString();
      return this.request(`/resources/files?${params}`, { cacheTtlMs: 60000, staleWhileRevalidate: true });
    },

    trackView: (fileId) =>
      this.request(`/resources/${fileId}/view`, {
            method: 'POST',
          }),

    getAccessedFileIds: () =>
      this.request('/resources/accessed-ids', { cacheTtlMs: 30000 }),

    // A guest passes the class they are exploring; a signed-in learner's own class is used.
    downloadFile: (fileId, classLevel = null) =>
      this.request(`/resources/download/${fileId}${classLevel ? `?class_level=${encodeURIComponent(classLevel)}` : ''}`, {
            responseType: 'blob',
          }),

    uploadFile: (formData) =>
      this.request('/resources/upload', {
            method: 'POST',
            body: formData,
            headers: {},
          }).then((response) => {
            this.invalidateCache(['/resources/files']);
            return response;
          }),

    deleteFile: (fileId) =>
      this.request(`/resources/${fileId}`, {
            method: 'DELETE',
          }).then((response) => {
            this.invalidateCache(['/resources/files']);
            return response;
          }),
  };

  // Course catalog endpoints
  // Subjects (KG Learning Areas, Primary/JHS/SHS Subjects). Replaces the
  // tertiary `courses` client. Class scope is derived server-side from the
  // learner's academic profile -- it is never a query parameter, so the client
  // cannot ask for content above the learner's class (§5).
  subjects = {
    // Free roam: `classLevel` opens any class; without it, the learner's home class.
    getAll: ({ classLevel } = {}) => {
      const params = classLevel ? `?class_level=${encodeURIComponent(classLevel)}` : '';
      return this.request(`/subjects${params}`, { cacheTtlMs: 60000, staleWhileRevalidate: true });
    },

    getBySlug: (slug, { classLevel } = {}) => this.request(`/subjects/${encodeURIComponent(slug)}${classLevel ? `?class_level=${encodeURIComponent(classLevel)}` : ''}`),

    // `classLevel` picks any class that teaches the subject; without it, the
    // learner's home class (or the subject's first class for guests).
    getLessons: (slug, { classLevel } = {}) => {
      const params = classLevel ? `?class_level=${encodeURIComponent(classLevel)}` : '';
      return this.request(`/subjects/${encodeURIComponent(slug)}/lessons${params}`, {
        cacheTtlMs: 60000,
        staleWhileRevalidate: true,
      });
    },

    getPractice: (slug, classLevel = null) => {
      const params = classLevel ? `?class_level=${encodeURIComponent(classLevel)}` : '';
      // Not cached: it carries the learner's weekly past-paper allowance.
      return this.request(`/subjects/${encodeURIComponent(slug)}/practice${params}`);
    },

    // The §6.3 ladder: every class, tagged relative to the learner's home class.
    getClassLevels: () => this.request('/subjects/class-levels', { cacheTtlMs: 60000 }),

    // SHS learning areas for onboarding. STEM appears only for STEM schools.
    getPathways: ({ isStemSchool = false } = {}) =>
      this.request(`/subjects/pathways?is_stem_school=${isStemSchool ? 'true' : 'false'}`, {
        cacheTtlMs: 300000,
      }),
  };

  // Arena: timed rounds scored on the server. Like subjects, class scope comes
  // from the learner's academic profile, never from the client. Match state is
  // never cached: every read may serve the next question and start its clock.
  arena = {
    getOverview: () => this.request('/arena'),
    // Public, read-only: what a guest sees before making an account.
    getPreview: (classLevel) => this.request(`/arena/preview?class_level=${encodeURIComponent(classLevel)}`),
    // Class tournaments: watching is public; joining and answering need your own class.
    getTournaments: () => this.request('/arena/tournaments'),
    getTournament: (classLevel) => this.request(`/arena/tournaments/${encodeURIComponent(classLevel)}`),
    joinFinal: (classLevel, sessionId) =>
      this.request(`/arena/tournaments/${encodeURIComponent(classLevel)}/final/join`, {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId }),
      }),
    answerFinal: (classLevel, { sessionId, index, answer }) =>
      this.request(`/arena/tournaments/${encodeURIComponent(classLevel)}/final/answer`, {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId, index, answer }),
      }),
    getLeaderboard: (period = 'week') => this.request(`/arena/leaderboard?period=${encodeURIComponent(period)}`),
    getMatches: (limit = 20) => this.request(`/arena/matches?limit=${encodeURIComponent(limit)}`),
    startMatch: ({ mode = 'training', subjectSlug = null, round = null } = {}) =>
      this.request('/arena/matches', {
        method: 'POST',
        body: JSON.stringify({ mode, subject_slug: subjectSlug, round }),
      }),
    getMatch: (matchId) => this.request(`/arena/matches/${encodeURIComponent(matchId)}`),
    answer: (matchId, { itemId, answer }) =>
      this.request(`/arena/matches/${encodeURIComponent(matchId)}/answer`, {
        method: 'POST',
        body: JSON.stringify({ item_id: itemId, answer }),
      }),
    forfeit: (matchId) => this.request(`/arena/matches/${encodeURIComponent(matchId)}/forfeit`, { method: 'POST' }),
    shareChallenge: (matchId) => this.request(`/arena/matches/${encodeURIComponent(matchId)}/challenge`, { method: 'POST' }),
    getChallenge: (code) => this.request(`/arena/challenges/${encodeURIComponent(code)}`),
    acceptChallenge: (code) => this.request(`/arena/challenges/${encodeURIComponent(code)}/accept`, { method: 'POST' }),
  };

  studyGroups = {
    getCurrent: (filters = {}) => {
      const params = new URLSearchParams(filters).toString();
      return this.request(`/study-groups/current${params ? `?${params}` : ''}`, {
        cache: 'no-store',
      });
    },
    discover: (filters = {}) => {
      const params = new URLSearchParams(filters).toString();
      return this.request(`/study-groups/discover${params ? `?${params}` : ''}`, {
        cache: 'no-store',
      });
    },
    getRoom: (groupId) => this.request(`/study-groups/${groupId}`, {
      cache: 'no-store',
    }),
    getMessages: (groupId, params = {}) => {
      const q = new URLSearchParams(params).toString();
      return this.request(`/study-groups/${groupId}/messages${q ? `?${q}` : ''}`, {
        cache: 'no-store',
      });
    },
    postMessage: (groupId, payload) =>
      this.request(`/study-groups/${groupId}/messages`, {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }),
    postVoiceMessage: (groupId, formData) =>
      this.request(`/study-groups/${groupId}/messages/voice`, {
        method: 'POST',
        body: formData,
        headers: {},
      }),
    postFileMessage: (groupId, formData) =>
      this.request(`/study-groups/${groupId}/messages/file`, {
        method: 'POST',
        body: formData,
        headers: {},
      }),
    join: (groupId) =>
      this.request(`/study-groups/${groupId}/join`, {
        method: 'POST',
      }),
    leave: (groupId) =>
      this.request(`/study-groups/${groupId}/leave`, {
        method: 'POST',
      }),
  };

  // Ranking endpoints

  // Support endpoints
  support = {
    submitReport: (payload) =>
      this.request('/support/report', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    getSuccessStories: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return this.request(`/support/success-stories${query ? `?${query}` : ''}`, {
        cacheTtlMs: 60000,
        staleWhileRevalidate: true,
      });
    },
  };

  siteContent = {
    getTeam: () => this.request('/site-content/team', { cacheTtlMs: 60000 }),
    getUpdates: () => this.request('/site-content/updates', { cacheTtlMs: 60000 }),
  };

  publicConfig = {
    get: () => this.request('/public-config', { cacheTtlMs: 60000 }),
  };


  // Notifications endpoints
  notifications = {
    getAll: () => this.request('/notifications'),
    markAllRead: () =>
      this.request('/notifications/read-all', { method: 'POST' }),
    markRead: (id) =>
      this.request(`/notifications/${id}/read`, { method: 'POST' }),
  };

  // Rewards endpoints
  rewards = {
    getSummary: () => this.request('/rewards/summary'),
    getTransactions: () => this.request('/rewards/transactions'),
    claim: (payload) =>
      this.request('/rewards/claim', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    requestPayout: (payload) =>
      this.request('/rewards/payout', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    setPayoutContact: (payload) =>
      this.request('/rewards/payout-contact', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    trackDownload: (payload) =>
      this.request('/rewards/referral-download', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    getSuperheroes: () => this.request('/rewards/superheroes', { cacheTtlMs: 300000, staleWhileRevalidate: true }),
    getMyHero: () => this.request('/rewards/my-hero', { cacheTtlMs: 60000 }),
  };

  // Comment endpoints
  comments = {
    upvote: (id) =>
      this.request(`/comments/${id}/upvote`, { method: 'POST' }),
    remove: (id) =>
      this.request(`/comments/${id}`, { method: 'DELETE' }),
  };

  // Community endpoints
  community = {
    getChatRoom: (opts = {}) => {
      const q = new URLSearchParams();
      if (opts.limit != null) q.set('limit', String(opts.limit));
      const s = q.toString();
      return this.request(`/community/chat-room${s ? `?${s}` : ''}`);
    },
    postChatMessage: (payload) =>
      this.request('/community/chat-room/messages', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    postChatVoiceMessage: (formData) =>
      this.request('/community/chat-room/messages/voice', {
        method: 'POST',
        body: formData,
        headers: {},
      }),
    postChatFileMessage: (formData) =>
      this.request('/community/chat-room/messages/file', {
        method: 'POST',
        body: formData,
        headers: {},
      }),
    getPosts: () => this.request('/community/posts'),
    createPost: (payload) =>
      this.request('/community/posts', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    getPost: (id) => this.request(`/community/posts/${id}`),
    addReply: (id, payload) =>
      this.request(`/community/posts/${id}/replies`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  };
}

export const api = new ApiService();
export default api;

// Resolve a backend-relative upload URL (e.g. "/uploads/foo.webm") to an
// absolute URL using the API server's origin. R2/S3 URLs are already absolute
// and are returned unchanged.
const _apiOrigin = (() => {
  try { return new URL(API_BASE_URL).origin; } catch { return ''; }
})();
const _siteOrigin = (() => {
  try { return new URL(import.meta.env.VITE_SITE_URL || window.location.origin).origin; } catch { return ''; }
})();
export const resolveUploadUrl = (url) => {
  if (!url) return url;
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      const isUploadPath = parsed.pathname.startsWith('/uploads/');
      const isKnownWebOrigin =
        parsed.origin === _siteOrigin ||
        (typeof window !== 'undefined' && parsed.origin === window.location.origin) ||
        parsed.hostname === 'learnda-web.onrender.com';

      if (isUploadPath && isKnownWebOrigin && _apiOrigin) {
        return `${_apiOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
    } catch {
      return url;
    }
    return url;
  }
  return _apiOrigin ? `${_apiOrigin}${url.startsWith('/') ? '' : '/'}${url}` : url;
};
