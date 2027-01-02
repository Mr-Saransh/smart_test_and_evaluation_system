/* ═══════════════════════════════════════════════
   API LAYER — Centralized HTTP with auth, toasts,
   file uploads, and auto-logout on 401
   ═══════════════════════════════════════════════ */

const REAL_API = import.meta.env.VITE_API_URL || '/api';
const tokenKey = 'av2_token';
export const sessionToken = () => sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey);
export const sessionRemembered = () => !sessionStorage.getItem(tokenKey);
export function storeToken(token, remember) {
  sessionStorage.removeItem(tokenKey);
  localStorage.removeItem(tokenKey);
  if (token) (remember ? localStorage : sessionStorage).setItem(tokenKey, token);
}

const uid = () => Math.random().toString(36).slice(2, 10);

/* ─── Global toast bus ─── */
const _toastListeners = new Set();
export function toast(message, type = 'error') {
  _toastListeners.forEach(fn => fn({ id: uid(), message, type }));
}
export function onToast(fn) {
  _toastListeners.add(fn);
  return () => _toastListeners.delete(fn);
}

/* ─── Global auth-expired handlers ─── */
const _logoutHandlers = new Set();
export function onAuthExpired(fn) {
  _logoutHandlers.add(fn);
  return () => _logoutHandlers.delete(fn);
}
function triggerAuthExpired() {
  _logoutHandlers.forEach(fn => fn());
}

/* ─── Core fetch wrapper ─── */
async function realApi(path, opts = {}) {
  const token = opts.publicForm ? null : sessionToken();
  const headers = {
    ...(opts.isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...opts.headers,
  };

  const fetchOpts = { ...opts, headers };
  delete fetchOpts.publicForm;
  if (opts.isFormData) {
    delete fetchOpts.isFormData;
  }

  const r = await fetch(`${REAL_API}${path}`, fetchOpts);

  if (r.status === 401 && token && token===sessionToken()) {
    if (!path.includes('/auth/login') && !path.includes('/auth/change-password')) {
      triggerAuthExpired();
      throw Object.assign(new Error('Session expired. Please sign in again.'), { status: 401 });
    }
  }

  const d = await r.json().catch(() => opts.publicForm || path.startsWith('/auth/') ? null : {});
  if (!r.ok || ((opts.publicForm || path.startsWith('/auth/')) && !d)) {
    const message = r.status >= 500 && r.status !== 503
      ? 'Service unavailable. Please try again shortly.'
      : d?.details?.[0]?.message || d?.error || 'Request failed. Please try again.';
    throw Object.assign(new Error(message), { status: r.status });
  }
  return d;
}

async function api(method, path, body) {
  return realApi(path, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

// Public enrollment handles feedback inline, without session redirects or transient toasts.
export async function enrollmentApi(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    return await realApi(path, {
      publicForm: true, signal: controller.signal,
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The request timed out. Check your connection and try again.');
    if (!error.status) throw new Error('Could not reach Apni Vidya. Check your connection and try again.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const GET = (p) => api('GET', p);

async function _mutate(method, p, b, okMsg) {
  try {
    const r = await api(method, p, b);
    if (okMsg) toast(okMsg, 'success');
    return r;
  } catch (e) {
    if (!p.startsWith('/auth/') || ['/auth/verify-email', '/auth/import-accounts'].includes(p)) {
      toast(e.message || 'Something went wrong. Please try again.', 'error');
    }
    throw e;
  }
}

export const POST = (p, b, okMsg) => _mutate('POST', p, b, okMsg);
export const PUT = (p, b, okMsg) => _mutate('PUT', p, b, okMsg);
export const PATCH = (p, b, okMsg) => _mutate('PATCH', p, b, okMsg);
export const DEL = (p, okMsg) => _mutate('DELETE', p, undefined, okMsg);

/* ─── File Upload (multipart/form-data) ─── */
export async function UPLOAD(path, formData, okMsg) {
  try {
    const r = await realApi(path, {
      method: 'POST',
      body: formData,
      isFormData: true,
    });
    if (okMsg) toast(okMsg, 'success');
    return r;
  } catch (e) {
    toast(e.message || 'Upload failed.', 'error');
    throw e;
  }
}

/* ─── Razorpay Payment Flow ─── */
function loadRazorpay() {
  return new Promise((res, rej) => {
    if (window.Razorpay) return res();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => res();
    s.onerror = () => rej(new Error('Could not load payment gateway'));
    document.body.appendChild(s);
  });
}

export async function payBatchSubscription(batchId, type, additionalCapacity, onDone) {
  let order;
  try {
    order = await POST(`/batches/${batchId}/subscription/order`, { type, additional_capacity: additionalCapacity });
  } catch {
    return;
  }

  try {
    await loadRazorpay();
  } catch (e) {
    toast(e.message);
    return;
  }

  const rzp = new window.Razorpay({
    key: order.key_id,
    amount: order.amount,
    currency: order.currency,
    order_id: order.order_id,
    name: 'Apni Vidya',
    description: `Batch ${type === 'creation' ? 'Creation' : type === 'upgrade' ? 'Upgrade' : 'Renewal'}`,
    handler: async (resp) => {
      try {
        await POST(`/batches/${batchId}/subscription/verify`, {
          razorpay_order_id: resp.razorpay_order_id,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature,
        }, 'Subscription payment successful');
        if (onDone) onDone(true);
      } catch {
        if (onDone) onDone(false);
      }
    },
    modal: {
      ondismiss: function() {
        if (onDone) onDone(false);
      }
    },
    theme: { color: '#4f46e5' },
  });
  rzp.open();
}

export async function payInstituteSubscription(instituteId, onDone) {
  let order;
  try {
    order = await POST(`/institutes/${instituteId}/subscription/order`);
  } catch (err) {
    if (onDone) onDone(false, err);
    return;
  }

  try {
    await loadRazorpay();
  } catch (e) {
    toast(e.message);
    if (onDone) onDone(false, e);
    return;
  }

  const rzp = new window.Razorpay({
    key: order.key_id,
    amount: order.amount,
    currency: order.currency,
    order_id: order.order_id,
    name: 'Apni Vidya',
    description: `Monthly Subscription (${order.student_count || 0} Students × ₹${order.rate_per_student || 80})`,
    handler: async (resp) => {
      try {
        const verifyRes = await POST(`/institutes/${instituteId}/subscription/verify`, {
          razorpay_order_id: resp.razorpay_order_id,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature,
        }, 'Subscription activated successfully!');
        if (onDone) onDone(true, verifyRes);
      } catch (err) {
        if (onDone) onDone(false, err);
      }
    },
    modal: {
      ondismiss: function() {
        if (onDone) onDone(false);
      }
    },
    theme: { color: '#4f46e5' },
  });
  rzp.open();
}
