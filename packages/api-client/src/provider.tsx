"use client";

import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { ApiClient } from "./client";
import { ApiClientError } from "./errors";
import { MockApiClient } from "./mock/mock-client";
import {
  DEFAULT_MOCK_CONFIG,
  MockConfigStore,
  type MockConfig,
  type Persona,
} from "./mock/config";

/**
 * Wires the client and TanStack Query into the tree.
 *
 * Screens never see which client this is. Phase 2 swaps MockApiClient for
 * HttpApiClient here and nothing above or below changes.
 */

const ApiClientContext = createContext<ApiClient | null>(null);
const MockConfigContext = createContext<MockConfigStore | null>(null);

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Learner screens are read-heavy and the data changes slowly; a short
        // stale time stops a tab switch from re-fetching the whole home page.
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: (failureCount, error) => {
          if (error instanceof ApiClientError) {
            // Retrying a 4xx just delays showing the person the real problem.
            if (error.status && error.status < 500) return false;
            // A failure the dev toolbar injected on purpose is meant to be seen.
            if (error.code === "FORCED_FAILURE") return false;
          }
          return failureCount < 2;
        },
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
}

export type ApiClientProviderProps = {
  children: ReactNode;
  /** Supplied by tests, or by HttpApiClient in phase 2. */
  client?: ApiClient;
  queryClient?: QueryClient;
  initialMockConfig?: MockConfig;
};

export function ApiClientProvider({
  children,
  client,
  queryClient,
  initialMockConfig,
}: ApiClientProviderProps) {
  /*
   * The client and the mock's configuration are one decision, so they are
   * made together.
   *
   * The store used to be created unconditionally, and the dev toolbar reads
   * its presence to decide whether to render — so against the real API the
   * toolbar still appeared, offering a persona switcher that changed nothing
   * and a latency slider with nothing to slow down. A control that does not
   * do what it says is worse than no control at all.
   */
  const { resolvedClient, configStore } = useMemo(() => {
    if (client) return { resolvedClient: client, configStore: null };

    const store = new MockConfigStore(initialMockConfig ?? DEFAULT_MOCK_CONFIG);
    return { resolvedClient: new MockApiClient(store), configStore: store };
  }, [client, initialMockConfig]);

  const resolvedQueryClient = useMemo(
    () => queryClient ?? createQueryClient(),
    [queryClient],
  );

  return (
    <QueryClientProvider client={resolvedQueryClient}>
      <MockConfigContext.Provider value={configStore}>
        <ApiClientContext.Provider value={resolvedClient}>
          {children}
        </ApiClientContext.Provider>
      </MockConfigContext.Provider>
    </QueryClientProvider>
  );
}

export function useApiClient(): ApiClient {
  const client = useContext(ApiClientContext);
  if (!client) {
    throw new Error("useApiClient must be used inside an <ApiClientProvider>");
  }
  return client;
}

/**
 * The dev toolbar's handle on the mock configuration.
 *
 * Returns null when there is no mock client — which is what phase 2 looks
 * like, and is why the toolbar renders nothing rather than crashing.
 */
export function useMockConfig(): {
  config: MockConfig;
  setPersona: (persona: Persona) => void;
  setLatency: (latency: MockConfig["latency"]) => void;
  setEmptyMode: (emptyMode: boolean) => void;
  failNextRequest: () => void;
} | null {
  const store = useContext(MockConfigContext);

  const config = useSyncExternalStore(
    store?.subscribe ?? (() => () => undefined),
    () => store?.get() ?? DEFAULT_MOCK_CONFIG,
    () => DEFAULT_MOCK_CONFIG,
  );

  if (!store) return null;

  return {
    config,
    setPersona: (persona) => {
      store.set({ persona });
    },
    setLatency: (latency) => {
      store.set({ latency });
    },
    setEmptyMode: (emptyMode) => {
      store.set({ emptyMode });
    },
    failNextRequest: () => {
      store.set({ failNextRequest: true });
    },
  };
}
