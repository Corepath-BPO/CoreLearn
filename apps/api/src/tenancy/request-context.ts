import { AsyncLocalStorage } from "node:async_hooks";
import { Injectable } from "@nestjs/common";
import { type Permission, type Role } from "@corelearn/contracts";

import { unauthenticated } from "../common/api-error.js";

/**
 * Who is asking, and on whose behalf — carried for the life of one request.
 *
 * AsyncLocalStorage rather than a request-scoped provider. Nest's
 * `Scope.REQUEST` is viral: any provider that injects a request-scoped one
 * becomes request-scoped itself, and so does anything injecting that, until
 * the container is rebuilding most of the graph per request. The thing being
 * carried here is two ids, and every service needs them.
 *
 * It is also the mechanism that makes forgetting impossible. A service cannot
 * query without a tenant, because the only way to get a client is to ask for
 * one and the only way to get one of those is from here.
 */

export type TenantRef = {
  id: string;
  slug: string;
  name: string;
};

export type SessionContext = {
  sessionId: string;
  userId: string;
  tenantId: string;
  /**
   * Carried rather than looked up.
   *
   * Authorization decisions that depend on the object — an instructor editing
   * a course they teach — need the role, and it was already read to build the
   * permission list. Fetching it again per request would be a query to learn
   * something this object had a moment ago.
   */
  role: Role;
  permissions: readonly Permission[];
};

export type RequestStore = {
  tenant: TenantRef;
  /**
   * Null until the session guard has run. Mutated in place rather than
   * re-entered, because the guard runs inside the same context the middleware
   * opened and a second `run()` would give it a store nothing else can see.
   */
  session: SessionContext | null;
  /** Sent from the instructor area; see `teacherId`. Absent outside a request. */
  teachingView?: boolean;
};

@Injectable()
export class RequestContext {
  private readonly storage = new AsyncLocalStorage<RequestStore>();

  run<T>(store: RequestStore, work: () => T): T {
    return this.storage.run(store, work);
  }

  /** The store, or null outside a request — a scheduled job, a test. */
  peek(): RequestStore | null {
    return this.storage.getStore() ?? null;
  }

  /**
   * The tenant this request is for.
   *
   * Throws rather than returning null. Every code path that reaches a service
   * has been through the middleware, so an absent tenant is a bug in wiring
   * rather than a state to handle — and returning null would invite a `?? ""`
   * somewhere, which is a query with no tenant.
   */
  tenant(): TenantRef {
    const store = this.storage.getStore();

    if (!store) {
      throw new Error(
        "No request context. Something is reaching for the tenant outside a " +
          "request — a scheduled job or a test. Those must open a context " +
          "explicitly rather than inheriting one.",
      );
    }

    return store.tenant;
  }

  tenantId(): string {
    return this.tenant().id;
  }

  /** The signed-in session, or null for an anonymous request. */
  session(): SessionContext | null {
    return this.storage.getStore()?.session ?? null;
  }

  /**
   * The signed-in session, or a 401.
   *
   * For the many places that are only reachable behind the guard but still
   * have to narrow the type. The guard has already refused anonymous
   * requests, so this throwing means the route was not guarded — which should
   * fail as an auth error rather than a TypeError.
   */
  requireSession(): SessionContext {
    const session = this.session();
    if (!session) throw unauthenticated();
    return session;
  }

  /** True when the request came from the instructor area. */
  teachingView(): boolean {
    return this.storage.getStore()?.teachingView ?? false;
  }

  /**
   * Whose teaching an administrative request is limited to, or null when it
   * sees the whole organisation.
   *
   * An instructor's always is: they see the courses they teach, the marking
   * and the progress on them, and nobody else's. An administrator's is only
   * when they have switched to the instructor view. It never widens what
   * anybody may do — the permission guard has already decided that.
   */
  teacherId(): string | null {
    const session = this.session();
    if (!session) return null;
    if (session.role === "INSTRUCTOR") return session.userId;
    return this.teachingView() ? session.userId : null;
  }

  setSession(session: SessionContext): void {
    const store = this.storage.getStore();
    if (!store) {
      throw new Error("Cannot attach a session outside a request context.");
    }
    store.session = session;
  }
}
