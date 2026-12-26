const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  status: number;
  code?: string;
  fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    code?: string,
    fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem('yatrabus_token');
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem('yatrabus_token', token);
  } else {
    localStorage.removeItem('yatrabus_token');
  }
}

interface RequestOptions extends RequestInit {
  auth?: boolean;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const token = auth ? getStoredToken() : null;

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(
      payload?.message || 'Unable to complete your request. Please try again.',
      res.status,
      payload?.code,
      payload?.errors
    );
  }

  return payload as T;
}
