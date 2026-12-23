import {
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import {
  type AgentRunViewer,
  Database,
  findAgentRunForViewer,
  listAgentRunSteps,
  listAgentRunsForViewer,
} from "@wire/db";
import type { AgentRun } from "@wire/types";
import { ChannelAccessService } from "../channels/channel-access.service.js";
import { PaginatedResult } from "../common/dto/paginated-result.js";
import { buildPaginationMeta } from "../common/dto/pagination-meta.js";
import { PaginationQueryDto } from "../common/dto/pagination-query.dto.js";
import { CurrentActor, type WorkspaceActor } from "../permissions/actor.js";
import { RequirePermission } from "../permissions/require-permission.decorator.js";
import { AgentRunnerService } from "./agent-runner.service.js";
import { AgentsService } from "./agents.service.js";
import {
  AgentRunDto,
  AgentRunWithStepsDto,
  CreateAgentRunRequestDto,
} from "./dto/agent.dto.js";

function viewerFrom(actor: WorkspaceActor): AgentRunViewer {
  return {
    memberId: actor.member.id,
    isGuest: actor.member.role === "guest",
  };
}

/**
 * Nested one level under /agents/:id so a run always resolves through its owning
 * agent (and that agent's existence/ACL) first: see AgentsService.getById. Reads are
 * also limited to runs whose channel the caller can read, since a run's prompt and
 * output quote that channel.
 */
@ApiTags("Agents")
@ApiCookieAuth()
@Controller("v1/workspaces/:workspaceId/agents/:agentId/runs")
export class AgentRunsController {
  constructor(
    @Inject(Database) private readonly db: Database,
    private readonly agents: AgentsService,
    private readonly runner: AgentRunnerService,
    private readonly channelAccess: ChannelAccessService
  ) {}

  @Post()
  @ApiOperation({
    operationId: "run_agent",
    summary:
      "Start a run of an agent with a prompt, optionally posting its output to a channel",
  })
  @RequirePermission("create", "Agent")
  @ApiCreatedResponse({ type: AgentRunDto })
  async run(
    @CurrentActor() actor: WorkspaceActor,
    @Param("agentId") agentId: string,
    @Body() body: CreateAgentRunRequestDto
  ): Promise<AgentRun> {
    const agent = await this.agents.getById(actor, agentId);
    if (body.channelId) {
      // Posting the agent's reply is equivalent to the triggering actor posting it
      // themselves: require the same write access MessagesService.post enforces for
      // humans, so a run can't be used to inject a message into a channel the caller
      // can't see or write to (e.g. a private channel/DM they aren't a member of).
      await this.channelAccess.writable(actor, body.channelId);
    }
    return this.runner.trigger({
      workspaceId: actor.workspaceId,
      agent,
      prompt: body.prompt,
      channelId: body.channelId,
    });
  }

  @Get()
  @ApiOperation({
    operationId: "list_agent_runs",
    summary: "List past runs of an agent, newest first",
  })
  @RequirePermission("read", "Agent")
  @ApiOkResponse({ type: AgentRunDto, isArray: true })
  async list(
    @CurrentActor() actor: WorkspaceActor,
    @Param("agentId") agentId: string,
    @Query() query: PaginationQueryDto
  ): Promise<PaginatedResult<AgentRun>> {
    await this.agents.getById(actor, agentId);
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 20;
    const { items, total } = await listAgentRunsForViewer(this.db, {
      workspaceId: actor.workspaceId,
      agentId,
      viewer: viewerFrom(actor),
      page,
      perPage,
    });
    return new PaginatedResult(
      items,
      buildPaginationMeta(page, perPage, total)
    );
  }

  @Get(":runId")
  @ApiOperation({
    operationId: "get_agent_run",
    summary: "Get one agent run including its step-by-step trace",
  })
  @RequirePermission("read", "Agent")
  @ApiOkResponse({ type: AgentRunWithStepsDto })
  async getById(
    @CurrentActor() actor: WorkspaceActor,
    @Param("agentId") agentId: string,
    @Param("runId") runId: string
  ): Promise<AgentRunWithStepsDto> {
    await this.agents.getById(actor, agentId);
    const run = await findAgentRunForViewer(
      this.db,
      actor.workspaceId,
      runId,
      viewerFrom(actor)
    );
    if (!run || run.agentId !== agentId) {
      throw new NotFoundException(`No run with id ${runId}`);
    }
    const steps = await listAgentRunSteps(this.db, runId);
    return Object.assign(new AgentRunWithStepsDto(), run, { steps });
  }
}
