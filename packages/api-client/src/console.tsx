"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  ConsoleOrganisationDetailSchema,
  ConsoleOrganisationSchema,
  ConsoleOverviewSchema,
  ConsolePricingSchema,
  ConsoleSessionSchema,
  ConsoleSignupSchema,
  SignupDecisionResultSchema,
  StaffAuditEventSchema,
  StaffInviteResultSchema,
  StaffMemberSchema,
  StaffTokenPreviewSchema,
  type ConsoleOrganisationListParams,
  type ConsoleSession,
  type ConsoleSignInRequest,
  type ConsoleSignupListParams,
  type CreateOrganisationRequest,
  type InviteStaffRequest,
  type StaffSetPasswordRequest,
  type UpdateStaffRequest,
  type UpdateWebsitePricingRequest,
} from "@corelearn/contracts";

import { ApiClientError } from "./errors";
import { HttpTransport } from "./http/transport";

/**
 * The console's side of the API: what CoreLearn's own staff call.
 *
 * Apart from ApiClient on purpose. That interface is everything a person
 * inside an organisation can do, and the mock implements all of it so every
 * screen can be reviewed without a database. The console is neither: it
 * belongs to no organisation, and it has no mock — its screens are about
 * real organisations or about nothing. So it is a small client of its own,
 * over the same transport, with the same errors and the same parsing of every
 * answer through the contract.
 */
export class ConsoleClient {
  readonly #http: HttpTransport;

  constructor(baseUrl: string) {
    this.#http = new HttpTransport(`${baseUrl.replace(/\/+$/, "")}/console`);
  }

  readonly auth = {
    me: () => this.#http.request(ConsoleSessionSchema, "/auth/me"),
    signIn: (input: ConsoleSignInRequest) =>
      this.#http.request(ConsoleSessionSchema, "/auth/sign-in", {
        method: "POST",
        body: input,
      }),
    signOut: () => this.#http.send("/auth/sign-out", { method: "POST" }),
    forgotPassword: (email: string) =>
      this.#http.send("/auth/forgot-password", { method: "POST", body: { email } }),
    tokenPreview: (token: string) =>
      this.#http.request(
        StaffTokenPreviewSchema,
        `/auth/set-password/${encodeURIComponent(token)}`,
      ),
    setPassword: (input: StaffSetPasswordRequest) =>
      this.#http.request(ConsoleSessionSchema, "/auth/set-password", {
        method: "POST",
        body: input,
      }),
  };

  readonly overview = () => this.#http.request(ConsoleOverviewSchema, "/overview");

  readonly audit = () => this.#http.request(z.array(StaffAuditEventSchema), "/audit");

  readonly organisations = {
    list: (params: ConsoleOrganisationListParams = {}) =>
      this.#http.request(z.array(ConsoleOrganisationSchema), "/organisations", {
        query: params,
      }),
    get: (id: string) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}`,
      ),
    create: (input: CreateOrganisationRequest) =>
      this.#http.request(ConsoleOrganisationDetailSchema, "/organisations", {
        method: "POST",
        body: input,
      }),
    suspend: (id: string, reason: string) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}/suspend`,
        { method: "POST", body: { reason } },
      ),
    reactivate: (id: string) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}/reactivate`,
        { method: "POST" },
      ),
  };

  readonly signups = {
    list: (params: ConsoleSignupListParams = {}) =>
      this.#http.request(z.array(ConsoleSignupSchema), "/signups", { query: params }),
    approve: (id: string) =>
      this.#http.request(
        SignupDecisionResultSchema,
        `/signups/${encodeURIComponent(id)}/approve`,
        { method: "POST" },
      ),
    reject: (id: string, note: string) =>
      this.#http.request(
        SignupDecisionResultSchema,
        `/signups/${encodeURIComponent(id)}/reject`,
        { method: "POST", body: { note } },
      ),
  };

  readonly pricing = {
    get: () => this.#http.request(ConsolePricingSchema, "/pricing"),
    update: (input: UpdateWebsitePricingRequest) =>
      this.#http.request(ConsolePricingSchema, "/pricing", {
        method: "PUT",
        body: input,
      }),
  };

  readonly staff = {
    list: () => this.#http.request(z.array(StaffMemberSchema), "/staff"),
    invite: (input: InviteStaffRequest) =>
      this.#http.request(StaffInviteResultSchema, "/staff", {
        method: "POST",
        body: input,
      }),
    update: (id: string, input: UpdateStaffRequest) =>
      this.#http.request(StaffMemberSchema, `/staff/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: input,
      }),
    resend: (id: string) =>
      this.#http.request(
        z.object({ emailed: z.boolean() }),
        `/staff/${encodeURIComponent(id)}/resend`,
        { method: "POST" },
      ),
  };
}

const ConsoleClientContext = createContext<ConsoleClient | null>(null);

/** Null `baseUrl`: no API to talk to (the mock), and the console says so. */
export function ConsoleClientProvider({
  baseUrl,
  children,
}: {
  baseUrl: string | null;
  children: ReactNode;
}) {
  const client = useMemo(
    () => (baseUrl === null ? null : new ConsoleClient(baseUrl)),
    [baseUrl],
  );
  return (
    <ConsoleClientContext.Provider value={client}>
      {children}
    </ConsoleClientContext.Provider>
  );
}

/** The client, or null when the app is running on the mock. */
export function useConsoleClientOrNull(): ConsoleClient | null {
  return useContext(ConsoleClientContext);
}

function useConsoleClient(): ConsoleClient {
  const client = useContext(ConsoleClientContext);
  if (!client) {
    throw new Error("The console needs the real API: set NEXT_PUBLIC_API_URL.");
  }
  return client;
}

export const consoleKeys = {
  all: ["console"] as const,
  session: ["console", "session"] as const,
  overview: ["console", "overview"] as const,
  audit: ["console", "audit"] as const,
  organisations: (params: ConsoleOrganisationListParams = {}) =>
    ["console", "organisations", "list", params] as const,
  organisation: (id: string) => ["console", "organisations", "detail", id] as const,
  signups: (params: ConsoleSignupListParams = {}) =>
    ["console", "signups", params] as const,
  staff: ["console", "staff"] as const,
  pricing: ["console", "pricing"] as const,
  token: (token: string) => ["console", "token", token] as const,
};

/**
 * Who is signed in to the console, or null when nobody is.
 *
 * A 401 is an answer here, not a failure: it is how the shell learns to send
 * somebody to sign in.
 */
export function useConsoleSession() {
  const client = useConsoleClient();
  return useQuery<ConsoleSession | null>({
    queryKey: consoleKeys.session,
    queryFn: async () => {
      try {
        return await client.auth.me();
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

export function useConsoleSignIn() {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ConsoleSignInRequest) => client.auth.signIn(input),
    onSuccess: (session) => {
      queryClient.removeQueries({ queryKey: consoleKeys.all });
      queryClient.setQueryData(consoleKeys.session, session);
    },
  });
}

export function useConsoleSignOut() {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => client.auth.signOut(),
    onSettled: () => {
      // Whatever was on screen belonged to somebody who has now left.
      queryClient.removeQueries({ queryKey: consoleKeys.all });
    },
  });
}

export function useConsoleForgotPassword() {
  const client = useConsoleClient();
  return useMutation({
    mutationFn: (email: string) => client.auth.forgotPassword(email),
  });
}

export function useStaffTokenPreview(token: string) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.token(token),
    queryFn: () => client.auth.tokenPreview(token),
    retry: false,
    staleTime: Infinity,
  });
}

export function useStaffSetPassword() {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StaffSetPasswordRequest) => client.auth.setPassword(input),
    onSuccess: (session) => {
      queryClient.removeQueries({ queryKey: consoleKeys.all });
      queryClient.setQueryData(consoleKeys.session, session);
    },
  });
}

export function useConsoleOverview() {
  const client = useConsoleClient();
  return useQuery({ queryKey: consoleKeys.overview, queryFn: () => client.overview() });
}

export function useConsoleAudit(enabled = true) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.audit,
    queryFn: () => client.audit(),
    enabled,
  });
}

export function useConsoleOrganisations(params: ConsoleOrganisationListParams = {}) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.organisations(params),
    queryFn: () => client.organisations.list(params),
    placeholderData: (previous) => previous,
  });
}

export function useConsoleOrganisation(id: string) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.organisation(id),
    queryFn: () => client.organisations.get(id),
  });
}

/** Anything that changes organisations changes the lists, the overview and the record. */
function useRefreshConsole() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["console", "organisations"] });
    void queryClient.invalidateQueries({ queryKey: ["console", "signups"] });
    void queryClient.invalidateQueries({ queryKey: consoleKeys.overview });
    void queryClient.invalidateQueries({ queryKey: consoleKeys.audit });
  };
}

export function useCreateOrganisation() {
  const client = useConsoleClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: (input: CreateOrganisationRequest) => client.organisations.create(input),
    onSuccess: refresh,
  });
}

export function useSuspendOrganisation(id: string) {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: (reason: string) => client.organisations.suspend(id, reason),
    onSuccess: (detail) => {
      queryClient.setQueryData(consoleKeys.organisation(id), detail);
      refresh();
    },
  });
}

export function useReactivateOrganisation(id: string) {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: () => client.organisations.reactivate(id),
    onSuccess: (detail) => {
      queryClient.setQueryData(consoleKeys.organisation(id), detail);
      refresh();
    },
  });
}

export function useConsoleSignups(params: ConsoleSignupListParams = {}) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.signups(params),
    queryFn: () => client.signups.list(params),
  });
}

export function useApproveSignup() {
  const client = useConsoleClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: (id: string) => client.signups.approve(id),
    onSettled: refresh,
  });
}

export function useRejectSignup() {
  const client = useConsoleClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: (input: { id: string; note: string }) =>
      client.signups.reject(input.id, input.note),
    onSettled: refresh,
  });
}

/** The website's prices and the last changes to them. */
export function useConsolePricing() {
  const client = useConsoleClient();
  return useQuery({ queryKey: consoleKeys.pricing, queryFn: () => client.pricing.get() });
}

export function useUpdatePricing() {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWebsitePricingRequest) => client.pricing.update(input),
    onSuccess: (pricing) => {
      queryClient.setQueryData(consoleKeys.pricing, pricing);
      void queryClient.invalidateQueries({ queryKey: consoleKeys.audit });
    },
  });
}

export function useConsoleStaff() {
  const client = useConsoleClient();
  return useQuery({ queryKey: consoleKeys.staff, queryFn: () => client.staff.list() });
}

function useRefreshStaff() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: consoleKeys.staff });
    void queryClient.invalidateQueries({ queryKey: consoleKeys.audit });
  };
}

export function useInviteStaff() {
  const client = useConsoleClient();
  const refresh = useRefreshStaff();
  return useMutation({
    mutationFn: (input: InviteStaffRequest) => client.staff.invite(input),
    onSuccess: refresh,
  });
}

export function useUpdateStaff() {
  const client = useConsoleClient();
  const refresh = useRefreshStaff();
  return useMutation({
    mutationFn: (input: { id: string; change: UpdateStaffRequest }) =>
      client.staff.update(input.id, input.change),
    onSettled: refresh,
  });
}

export function useResendStaffInvitation() {
  const client = useConsoleClient();
  const refresh = useRefreshStaff();
  return useMutation({
    mutationFn: (id: string) => client.staff.resend(id),
    onSuccess: refresh,
  });
}
