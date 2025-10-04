import { QueryClient, QueryFunction } from "@tanstack/react-query";

// PWA SESSION PERSISTENCE: Generate and store unique client ID
function getOrCreateClientId(): string {
  const STORAGE_KEY = 'letsconnect_client_id';
  
  // Try to get existing clientId from localStorage
  let clientId = localStorage.getItem(STORAGE_KEY);
  
  if (!clientId) {
    // Generate new UUID-like clientId
    clientId = crypto.randomUUID ? crypto.randomUUID() : 
      'client_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    // Store in localStorage for persistence across app sessions
    localStorage.setItem(STORAGE_KEY, clientId);
    console.log('🆔 PERSISTENT SESSION: Generated new clientId:', clientId);
  } else {
    console.log('🆔 PERSISTENT SESSION: Using existing clientId:', clientId);
  }
  
  return clientId;
}

// Get clientId (create if needed) - exported for use in file uploads
export const getClientId = () => getOrCreateClientId();

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  // PWA SESSION PERSISTENCE: Include clientId header in all requests
  const headers: Record<string, string> = {
    'X-Client-Id': getClientId(), // Always send clientId for session persistence
  };
  
  if (data) {
    headers['Content-Type'] = 'application/json';
  }
  
  const res = await fetch(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
    cache: "no-store", // Prevent caching for production reliability
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    // PWA SESSION PERSISTENCE: Include clientId header in all GET requests
    const res = await fetch(queryKey.join("/") as string, {
      headers: {
        'X-Client-Id': getClientId(), // Always send clientId for session persistence
      },
      credentials: "include",
      cache: "no-store", // Prevent caching for production reliability
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
