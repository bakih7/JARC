const API_BASE_URL = 'http://localhost:5000/api/';

async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem('jobhub_token');
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint.replace(/^\/+/, '')}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message || 'Something went wrong. Please try again.'
    );
  }

  return data;
}