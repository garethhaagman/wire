import { Inject, Injectable, Logger } from "@nestjs/common";
import { type ApiEnv, claimRequiresVerifiedEmail } from "@wire/config";
import {
  claimOrgInvitesByEmail,
  Database,
  findOrgMemberByUser,
} from "@wire/db";
import type { OrgMemberRole } from "@wire/types";
import type { Redis } from "ioredis";
import { API_ENV } from "../config/env.provider.js";
import { REDIS, warnRedisFailure } from "../redis/redis.module.js";

export interface ResolvedOrgMember {
  displayName: string;
  id: string;
  role: OrgMemberRole;
}

interface SessionUser {
  email: string;
  emailVerified: boolean;
  id: string;
}

const POSITIVE_TTL_SECONDS = 60;
const NEGATIVE_TTL_SECONDS = 5;
const NONE = "none";

function cacheKey(orgId: string, userId: string): string {
  return `wire:orgmember:${orgId}:${userId}`;
}

/**
 * Resolves the caller's membership in an organization. The org-level counterpart
 * of MemberResolverService: same Redis caching and claim-on-first-access
 * behaviour, against org_members instead of members.
 */
@Injectable()
export class OrgMemberResolverService {
  private readonly logger = new Logger(OrgMemberResolverService.name);
  private readonly requireVerifiedEmail: boolean;

  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(API_ENV) env: ApiEnv
  ) {
    this.requireVerifiedEmail = claimRequiresVerifiedEmail(env);
  }

  canClaim(user: SessionUser): boolean {
    return user.emailVerified || !this.requireVerifiedEmail;
  }

  async resolve(
    orgId: string,
    user: SessionUser
  ): Promise<ResolvedOrgMember | null> {
    const key = cacheKey(orgId, user.id);
    const cached = await this.redis.get(key).catch((err: Error) => {
      warnRedisFailure(
        this.redis,
        this.logger,
        "org member cache read failed",
        err
      );
      return null;
    });
    if (cached === NONE) {
      return null;
    }
    if (cached) {
      return JSON.parse(cached) as ResolvedOrgMember;
    }

    let member = await findOrgMemberByUser(this.db, orgId, user.id);
    if (!member && this.canClaim(user)) {
      [member = null] = await claimOrgInvitesByEmail(
        this.db,
        user.id,
        user.email,
        orgId
      );
    }

    const resolved = member
      ? { id: member.id, role: member.role, displayName: member.displayName }
      : null;
    await this.redis
      .set(
        key,
        resolved ? JSON.stringify(resolved) : NONE,
        "EX",
        resolved ? POSITIVE_TTL_SECONDS : NEGATIVE_TTL_SECONDS
      )
      .catch((err: Error) =>
        warnRedisFailure(
          this.redis,
          this.logger,
          "org member cache write failed",
          err
        )
      );
    return resolved;
  }

  async invalidate(orgId: string, userId: string | null): Promise<void> {
    if (!userId) {
      return;
    }
    await this.redis
      .del(cacheKey(orgId, userId))
      .catch((err: Error) =>
        warnRedisFailure(
          this.redis,
          this.logger,
          "org member cache invalidate failed",
          err
        )
      );
  }
}
