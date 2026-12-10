import { QueryClient } from "@tanstack/react-query";

const isTransientError = (error) => {
  const status = error?.status ?? error?.context?.status ?? error?.response?.status;
  // Retrying validation, permission, and not-found errors cannot fix them.
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
  return true;
};

export const queryClientInstance = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: (failureCount, error) => failureCount < 2 && isTransientError(error),
      retryDelay: (attempt) => Math.min(800 * (2 ** attempt), 5_000),
    },
    mutations: {
      retry: false,
    },
  },
});
