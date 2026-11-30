"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  AddressAvailabilitySchema,
  AuditPageSchema,
  ConsoleAuthStepSchema,
  ConsoleOrganisationDetailSchema,
  ConsoleOrganisationPageSchema,
  ConsoleOverviewSchema,
  ConsolePeoplePageSchema,
  ConsolePersonDetailSchema,
  ConsolePricingSchema,
  ConsoleRoleSchema,
  ConsoleSessionSchema,
  ConsoleSignupSchema,
  RecoveryCodesSchema,
  SignupDecisionResultSchema,
  StaffDetailSchema,
  StaffInviteResultSchema,
  StaffMemberSchema,
  StaffSecuritySchema,
  StaffTokenPreviewSchema,
  TwoFactorSetupSchema,
  type AuditListQuery,
  type ChangeOrganisationAddressRequest,
  type ChangeOwnPasswordRequest,
  type ConfirmIdentityRequest,
  type ConsoleDeleteOrganisationRequest,
  type ConsoleOrganisationDetail,
  type ConsoleOrganisationListQuery,
  type ConsolePeopleListQuery,
  type ConsoleTransferOwnershipRequest,
  type SetOrganisationLimitsRequest,
  type UpdateOrganisationRequest,
  type ConsoleSession,
  type ConsoleSignInRequest,
  type ConsoleSignupListParams,
  type CreateOrganisationRequest,
  type InviteStaffRequest,
  type SaveRoleRequest,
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
    /** How far this browser has got with signing in. */
    state: () => this.#http.request(ConsoleAuthStepSchema, "/auth/state"),
    signIn: (input: ConsoleSignInRequest) =>
      this.#http.request(ConsoleAuthStepSchema, "/auth/sign-in", {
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
      this.#http.request(ConsoleAuthStepSchema, "/auth/set-password", {
        method: "POST",
        body: input,
      }),
    twoFactorSetup: () =>
      this.#http.request(TwoFactorSetupSchema, "/auth/two-factor/setup"),
    enableTwoFactor: (code: string) =>
      this.#http.request(RecoveryCodesSchema, "/auth/two-factor/enable", {
        method: "POST",
        body: { code },
      }),
    verifyCode: (code: string) =>
      this.#http.send("/auth/two-factor/verify", { method: "POST", body: { code } }),
  };

  /** Your own security: needs no permission, only being signed in. */
  readonly account = {
    security: () => this.#http.request(StaffSecuritySchema, "/account/security"),
    changePassword: (input: ChangeOwnPasswordRequest) =>
      this.#http.send("/account/password", { method: "POST", body: input }),
    newRecoveryCodes: (input: ConfirmIdentityRequest) =>
      this.#http.request(RecoveryCodesSchema, "/account/two-factor/recovery-codes", {
        method: "POST",
        body: input,
      }),
    restartTwoFactor: (input: ConfirmIdentityRequest) =>
      this.#http.send("/account/two-factor/restart", { method: "POST", body: input }),
    signOutOthers: () =>
      this.#http.send("/account/sessions/sign-out-others", { method: "POST" }),
    revokeSession: (id: string) =>
      this.#http.send(`/account/sessions/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
  };

  readonly overview = () => this.#http.request(ConsoleOverviewSchema, "/overview");

  readonly audit = {
    list: (params: AuditListQuery = {}) =>
      this.#http.request(AuditPageSchema, "/audit", { query: params }),
    export: (params: AuditListQuery = {}) =>
      this.#http.download("/audit/export", { query: params }),
  };

  readonly organisations = {
    list: (params: ConsoleOrganisationListQuery = {}) =>
      this.#http.request(ConsoleOrganisationPageSchema, "/organisations", {
        query: params,
      }),
    export: (params: ConsoleOrganisationListQuery = {}) =>
      this.#http.download("/organisations/export", { query: params }),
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
    /** Every tag in use, for the list's filter. */
    tags: () => this.#http.request(z.array(z.string()), "/organisations/tags"),
    update: (id: string, input: UpdateOrganisationRequest) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}`,
        { method: "PATCH", body: input },
      ),
    setTags: (id: string, tags: string[]) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}/tags`,
        { method: "PUT", body: { tags } },
      ),
    addNote: (id: string, body: string) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}/notes`,
        { method: "POST", body: { body } },
      ),
    setLimits: (id: string, input: SetOrganisationLimitsRequest) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}/limits`,
        { method: "PUT", body: input },
      ),
    addressAvailable: (id: string, slug: string) =>
      this.#http.request(
        AddressAvailabilitySchema,
        `/organisations/${encodeURIComponent(id)}/address-available`,
        { query: { slug } },
      ),
    changeAddress: (id: string, input: ChangeOrganisationAddressRequest) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema.extend({ emailed: z.number() }),
        `/organisations/${encodeURIComponent(id)}/address`,
        { method: "POST", body: input },
      ),
    transferOwnership: (id: string, input: ConsoleTransferOwnershipRequest) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}/owner`,
        { method: "POST", body: input },
      ),
    inviteAdministrator: (id: string, email: string) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}/administrators`,
        { method: "POST", body: { email } },
      ),
    resendInvitation: (id: string, userId: string) =>
      this.#http.request(
        ConsoleOrganisationDetailSchema,
        `/organisations/${encodeURIComponent(id)}/administrators/${encodeURIComponent(userId)}/resend`,
        { method: "POST" },
      ),
    exportRecord: (id: string) =>
      this.#http.download(`/organisations/${encodeURIComponent(id)}/export`),
    remove: (id: string, input: ConsoleDeleteOrganisationRequest) =>
      this.#http.send(`/organisations/${encodeURIComponent(id)}/delete`, {
        method: "POST",
        body: input,
      }),
  };

  /** Everybody with an account, in every organisation. */
  readonly people = {
    list: (params: ConsolePeopleListQuery = {}) =>
      this.#http.request(ConsolePeoplePageSchema, "/people", { query: params }),
    export: (params: ConsolePeopleListQuery = {}) =>
      this.#http.download("/people/export", { query: params }),
    get: (id: string) =>
      this.#http.request(ConsolePersonDetailSchema, `/people/${encodeURIComponent(id)}`),
    /** "password-link", "sign-out", "deactivate" or "reactivate", each with why. */
    act: (id: string, action: PersonAction, reason: string) =>
      this.#http.request(
        ConsolePersonDetailSchema,
        `/people/${encodeURIComponent(id)}/${action}`,
        { method: "POST", body: { reason } },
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

  readonly roles = {
    list: () => this.#http.request(z.array(ConsoleRoleSchema), "/roles"),
    create: (input: SaveRoleRequest) =>
      this.#http.request(ConsoleRoleSchema, "/roles", { method: "POST", body: input }),
    update: (id: string, input: SaveRoleRequest) =>
      this.#http.request(ConsoleRoleSchema, `/roles/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: input,
      }),
    remove: (id: string) =>
      this.#http.send(`/roles/${encodeURIComponent(id)}`, { method: "DELETE" }),
  };

  readonly staff = {
    list: () => this.#http.request(z.array(StaffMemberSchema), "/staff"),
    get: (id: string) =>
      this.#http.request(StaffDetailSchema, `/staff/${encodeURIComponent(id)}`),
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
    resetTwoFactor: (id: string) =>
      this.#http.send(`/staff/${encodeURIComponent(id)}/two-factor/reset`, {
        method: "POST",
      }),
    passwordLink: (id: string) =>
      this.#http.request(
        z.object({ emailed: z.boolean() }),
        `/staff/${encodeURIComponent(id)}/password-link`,
        { method: "POST" },
      ),
    /** One session, or with no `sessionId` all of them. */
    signOut: (id: string, sessionId?: string) =>
      sessionId
        ? this.#http.send(
            `/staff/${encodeURIComponent(id)}/sessions/${encodeURIComponent(sessionId)}`,
            { method: "DELETE" },
          )
        : this.#http.send(`/staff/${encodeURIComponent(id)}/sign-out`, {
            method: "POST",
          }),
  };
}

export type PersonAction = "password-link" | "sign-out" | "deactivate" | "reactivate";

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

/** The client itself, for the one-off calls that are not a query: an export to save. */
export function useConsoleClient(): ConsoleClient {
  const client = useContext(ConsoleClientContext);
  if (!client) {
    throw new Error("The console needs the real API: set NEXT_PUBLIC_API_URL.");
  }
  return client;
}

export const consoleKeys = {
  all: ["console"] as const,
  session: ["console", "session"] as const,
  authState: ["console", "auth-state"] as const,
  twoFactorSetup: ["console", "two-factor-setup"] as const,
  security: ["console", "security"] as const,
  overview: ["console", "overview"] as const,
  audit: ["console", "audit"] as const,
  auditPage: (params: AuditListQuery = {}) => ["console", "audit", params] as const,
  organisations: (params: ConsoleOrganisationListQuery = {}) =>
    ["console", "organisations", "list", params] as const,
  organisation: (id: string) => ["console", "organisations", "detail", id] as const,
  organisationTags: ["console", "organisations", "tags"] as const,
  people: (params: ConsolePeopleListQuery = {}) =>
    ["console", "people", "list", params] as const,
  person: (id: string) => ["console", "people", "detail", id] as const,
  signups: (params: ConsoleSignupListParams = {}) =>
    ["console", "signups", params] as const,
  pricing: ["console", "pricing"] as const,
  roles: ["console", "roles"] as const,
  staff: ["console", "staff"] as const,
  staffMember: (id: string) => ["console", "staff", "detail", id] as const,
  token: (token: string) => ["console", "token", token] as const,
};

/**
 * Who is signed in to the console, or null when nobody is.
 *
 * A 401 is an answer here, not a failure: it is how the shell learns to send
 * somebody to sign in — including somebody whose password was right and who
 * has not yet given a code.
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

/** How far this browser has got: signed out, waiting for a code, setting up, or in. */
export function useConsoleAuthState() {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.authState,
    queryFn: async () => (await client.auth.state()).state,
    staleTime: 0,
    gcTime: 0,
  });
}

/** Signing in, or setting a password, changes who everything on screen is for. */
function useStartOver() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.removeQueries({ queryKey: consoleKeys.all });
  };
}

export function useConsoleSignIn() {
  const client = useConsoleClient();
  const startOver = useStartOver();
  return useMutation({
    mutationFn: async (input: ConsoleSignInRequest) =>
      (await client.auth.signIn(input)).state,
    onSuccess: startOver,
  });
}

export function useConsoleSignOut() {
  const client = useConsoleClient();
  const startOver = useStartOver();
  return useMutation({
    mutationFn: () => client.auth.signOut(),
    // Whatever was on screen belonged to somebody who has now left.
    onSettled: startOver,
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
  const startOver = useStartOver();
  return useMutation({
    mutationFn: async (input: StaffSetPasswordRequest) =>
      (await client.auth.setPassword(input)).state,
    onSuccess: startOver,
  });
}

/** The secret for an authenticator app. Asked once: asking again returns the same one. */
export function useTwoFactorSetup(enabled: boolean) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.twoFactorSetup,
    queryFn: () => client.auth.twoFactorSetup(),
    enabled,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
}

export function useEnableTwoFactor() {
  const client = useConsoleClient();
  return useMutation({
    mutationFn: async (code: string) =>
      (await client.auth.enableTwoFactor(code)).recoveryCodes,
  });
}

export function useVerifyCode() {
  const client = useConsoleClient();
  return useMutation({ mutationFn: (code: string) => client.auth.verifyCode(code) });
}

export function useConsoleSecurity() {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.security,
    queryFn: () => client.account.security(),
  });
}

function useRefreshSecurity() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: consoleKeys.security });
    void queryClient.invalidateQueries({ queryKey: consoleKeys.audit });
  };
}

export function useChangeOwnPassword() {
  const client = useConsoleClient();
  const refresh = useRefreshSecurity();
  return useMutation({
    mutationFn: (input: ChangeOwnPasswordRequest) => client.account.changePassword(input),
    onSuccess: refresh,
  });
}

export function useNewRecoveryCodes() {
  const client = useConsoleClient();
  const refresh = useRefreshSecurity();
  return useMutation({
    mutationFn: async (input: ConfirmIdentityRequest) =>
      (await client.account.newRecoveryCodes(input)).recoveryCodes,
    onSuccess: refresh,
  });
}

/** Moving to a new phone. Afterwards this browser is back at the set-up step. */
export function useRestartTwoFactor() {
  const client = useConsoleClient();
  const startOver = useStartOver();
  return useMutation({
    mutationFn: (input: ConfirmIdentityRequest) => client.account.restartTwoFactor(input),
    onSuccess: startOver,
  });
}

export function useRevokeOwnSession() {
  const client = useConsoleClient();
  const refresh = useRefreshSecurity();
  return useMutation({
    mutationFn: (id: string) => client.account.revokeSession(id),
    onSettled: refresh,
  });
}

export function useSignOutOthers() {
  const client = useConsoleClient();
  const refresh = useRefreshSecurity();
  return useMutation({
    mutationFn: () => client.account.signOutOthers(),
    onSettled: refresh,
  });
}

export function useConsoleOverview() {
  const client = useConsoleClient();
  return useQuery({ queryKey: consoleKeys.overview, queryFn: () => client.overview() });
}

/** One page of the audit log. The page before stays on screen while the next loads. */
export function useConsoleAudit(params: AuditListQuery = {}, enabled = true) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.auditPage(params),
    queryFn: () => client.audit.list(params),
    enabled,
    placeholderData: (previous) => previous,
  });
}

export function useConsoleOrganisations(params: ConsoleOrganisationListQuery = {}) {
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
    void queryClient.invalidateQueries({ queryKey: ["console", "people"] });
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

export function useOrganisationTags() {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.organisationTags,
    queryFn: () => client.organisations.tags(),
  });
}

/**
 * Everything staff change about one organisation. Each answers with the
 * organisation as it now is, which goes straight on screen; the lists, the
 * overview and the audit log are asked again behind it.
 */
function useOrganisationChange<TInput>(
  id: string,
  change: (client: ConsoleClient, input: TInput) => Promise<ConsoleOrganisationDetail>,
) {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: (input: TInput) => change(client, input),
    onSuccess: (detail) => {
      queryClient.setQueryData(
        consoleKeys.organisation(id),
        ConsoleOrganisationDetailSchema.parse(detail),
      );
      refresh();
    },
  });
}

export function useUpdateOrganisation(id: string) {
  return useOrganisationChange(id, (client, input: UpdateOrganisationRequest) =>
    client.organisations.update(id, input),
  );
}

export function useSetOrganisationTags(id: string) {
  return useOrganisationChange(id, (client, tags: string[]) =>
    client.organisations.setTags(id, tags),
  );
}

export function useAddOrganisationNote(id: string) {
  return useOrganisationChange(id, (client, body: string) =>
    client.organisations.addNote(id, body),
  );
}

export function useSetOrganisationLimits(id: string) {
  return useOrganisationChange(id, (client, input: SetOrganisationLimitsRequest) =>
    client.organisations.setLimits(id, input),
  );
}

export function useConsoleTransferOwnership(id: string) {
  return useOrganisationChange(id, (client, input: ConsoleTransferOwnershipRequest) =>
    client.organisations.transferOwnership(id, input),
  );
}

export function useInviteAdministrator(id: string) {
  return useOrganisationChange(id, (client, email: string) =>
    client.organisations.inviteAdministrator(id, email),
  );
}

export function useResendAdministratorInvitation(id: string) {
  return useOrganisationChange(id, (client, userId: string) =>
    client.organisations.resendInvitation(id, userId),
  );
}

/** Whether an address is free for this organisation; asked as it is typed. */
export function useAddressAvailable(id: string, slug: string) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: ["console", "organisations", "address", id, slug] as const,
    queryFn: () => client.organisations.addressAvailable(id, slug),
    enabled: slug.length > 0,
    staleTime: 10_000,
  });
}

export function useChangeOrganisationAddress(id: string) {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: (input: ChangeOrganisationAddressRequest) =>
      client.organisations.changeAddress(id, input),
    onSuccess: (detail) => {
      queryClient.setQueryData(
        consoleKeys.organisation(id),
        ConsoleOrganisationDetailSchema.parse(detail),
      );
      refresh();
    },
  });
}

export function useConsoleDeleteOrganisation(id: string) {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: (input: ConsoleDeleteOrganisationRequest) =>
      client.organisations.remove(id, input),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: consoleKeys.organisation(id) });
      refresh();
    },
  });
}

export function useConsolePeople(params: ConsolePeopleListQuery = {}) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.people(params),
    queryFn: () => client.people.list(params),
    placeholderData: (previous) => previous,
  });
}

export function useConsolePerson(id: string | null) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.person(id ?? ""),
    queryFn: () => client.people.get(id ?? ""),
    enabled: id !== null,
  });
}

/** A password link, signing out, deactivating or reactivating: each with why. */
export function usePersonAction(id: string) {
  const client = useConsoleClient();
  const queryClient = useQueryClient();
  const refresh = useRefreshConsole();
  return useMutation({
    mutationFn: (input: { action: PersonAction; reason: string }) =>
      client.people.act(id, input.action, input.reason),
    onSuccess: (detail) => {
      queryClient.setQueryData(consoleKeys.person(id), detail);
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

export function useConsoleRoles(enabled = true) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.roles,
    queryFn: () => client.roles.list(),
    enabled,
  });
}

/**
 * A role changing changes what the people in it may do, and what their rows
 * say — and, if it is the viewer's own role, what the viewer may do.
 */
function useRefreshRoles() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: consoleKeys.roles });
    void queryClient.invalidateQueries({ queryKey: consoleKeys.staff });
    void queryClient.invalidateQueries({ queryKey: consoleKeys.session });
    void queryClient.invalidateQueries({ queryKey: consoleKeys.audit });
  };
}

export function useSaveRole() {
  const client = useConsoleClient();
  const refresh = useRefreshRoles();
  return useMutation({
    mutationFn: (input: { id: string | null; role: SaveRoleRequest }) =>
      input.id === null
        ? client.roles.create(input.role)
        : client.roles.update(input.id, input.role),
    onSuccess: refresh,
  });
}

export function useDeleteRole() {
  const client = useConsoleClient();
  const refresh = useRefreshRoles();
  return useMutation({
    mutationFn: (id: string) => client.roles.remove(id),
    onSuccess: refresh,
  });
}

export function useConsoleStaff(enabled = true) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.staff,
    queryFn: () => client.staff.list(),
    enabled,
  });
}

export function useConsoleStaffMember(id: string) {
  const client = useConsoleClient();
  return useQuery({
    queryKey: consoleKeys.staffMember(id),
    queryFn: () => client.staff.get(id),
  });
}

function useRefreshStaff() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: consoleKeys.staff });
    void queryClient.invalidateQueries({ queryKey: consoleKeys.roles });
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

export function useResetStaffTwoFactor() {
  const client = useConsoleClient();
  const refresh = useRefreshStaff();
  return useMutation({
    mutationFn: (id: string) => client.staff.resetTwoFactor(id),
    onSettled: refresh,
  });
}

export function useSendStaffPasswordLink() {
  const client = useConsoleClient();
  const refresh = useRefreshStaff();
  return useMutation({
    mutationFn: (id: string) => client.staff.passwordLink(id),
    onSettled: refresh,
  });
}

export function useSignOutStaff() {
  const client = useConsoleClient();
  const refresh = useRefreshStaff();
  return useMutation({
    mutationFn: (input: { id: string; sessionId?: string }) =>
      client.staff.signOut(input.id, input.sessionId),
    onSettled: refresh,
  });
}
