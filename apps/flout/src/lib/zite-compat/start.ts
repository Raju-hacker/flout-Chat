import { QueryClient } from '@tanstack/react-query';
import { createRouter, type AnyRoute, type RouterConstructorOptions, type RouterHistory } from '@tanstack/react-router';
import { getStoredUser, type AuthUser } from './auth';

export const QUERY_STALE_TIME_MS = 30_000;

export type ZiteRouterContext = {
  user: AuthUser | null;
  queryClient: QueryClient;
};

export class ZiteError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ZiteError';
    this.code = code;
  }
}

export function createZiteRouter<TRouteTree extends AnyRoute>(
  options: Omit<RouterConstructorOptions<TRouteTree, 'never', false, RouterHistory, Record<string, any>>, 'context'>,
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_TIME_MS,
        retry: 1,
      },
    },
  });

  const router = createRouter({
    ...(options as RouterConstructorOptions<TRouteTree, 'never', false, RouterHistory, Record<string, any>>),
    context: {
      get user() {
        return getStoredUser();
      },
      queryClient,
    } as ZiteRouterContext,
  });

  return { router, queryClient };
}
