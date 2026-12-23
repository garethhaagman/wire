# Firecracker execution sandbox for agents

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** architectural-decision

**Status:** proposed. This record is a plan. No code from it exists yet, and no check in it has run.

## Description of change

Agents in Wire can only write text today. This plan gives an agent its own computer for the length of a run. The agent can run commands and code, work with files from the channel, and share new files in its reply.

The computer is a short-lived Firecracker microVM. It has no network and no credentials. It sees only the files that the agent loads, and the agent can load only files that the requesting user can read.

The sandbox is general. It is not tied to a language, a file type, or a task. Some examples:

- Plot monthly revenue from a CSV.
- Convert a spreadsheet, or merge several documents.
- Unpack an archive of logs and find the first error.
- Write a script, run its tests, and share the result.
- Resize a set of images.

The feature is off by default. If it is off or broken, the agent gets a clear tool error. The worker never runs agent code itself. An agent without the feature keeps the existing single model call.

The trace below found that several parts this feature needs do not exist yet. Messages cannot carry attachments, and agent replies do not go to the thread. The plan builds those first.

## Implementation details

### How one @mention works today

This is the path on `main` at `266a8fa`.

| Step | What happens | Where |
| --- | --- | --- |
| 1 | The API checks that the author can write to the channel. | `ChannelAccessService.writable`, called from `apps/api/src/messages/messages.service.ts` |
| 2 | One transaction writes the message and an outbox event, `message.created` or `thread.reply`. | `MessagesService.post` |
| 3 | Debezium copies the outbox row to Kafka. The worker consumes it. | `apps/worker/src/kafka-consumer.ts` |
| 4 | The worker finds the agent by handle and inserts a queued run. A unique key on message and agent removes duplicates. | `apps/worker/src/mention-resolver.ts`, `insertAgentRunForMention` |
| 5 | The executor polls Postgres and claims the run with a 180 second lease. | `apps/worker/src/agent-run-executor.ts`, `claimAgentRuns` |
| 6 | The executor makes one `generateText` call with no tools. | `AgentRunExecutor.execute` |
| 7 | The executor posts the reply, then marks the run as succeeded. | `postReply`, `completeAgentRun` |

With `MENTION_TRIGGER_SOURCE=inline`, the API does step 4 and Kafka is not used. The sandbox belongs inside step 6. Steps 1 to 5 keep their roles, and Kafka does not change.

### What the trace found

| Finding | Effect on this feature |
| --- | --- |
| `listChannelFiles` already lists the files in a channel. | The agent can use the same list. This part exists. |
| A file has a `channel_id` but no message. The web composer uploads a file, then posts a separate `📎 name` message. | The agent cannot tell which file "this file" means. |
| The run input holds only the text of one message. | The agent cannot see the thread that it was mentioned in. |
| The web app renders only `message.body`. | A file from the agent would not appear in the thread. |
| `postReply` always sets `threadRootId: null`. | Replies go to the channel, not the thread. |
| `agent_runs` does not record who asked for the run. | A mention has a message author, but a manual run has nobody to authorize. |
| `postReply` commits before `completeAgentRun` records `reply_message_id`. | A crash between them leaves a reply that the retry guard cannot see. |
| A retry inserts step 0 again and hits the unique key on `run_id, seq`. | The retry fails. This blocks recovery, but it also hides the duplicate reply risk above. |
| A tick waits for its whole batch before it claims more runs. | One long sandbox run would delay ordinary chat. |
| The storage adapters and `ChannelAccessService` live in `apps/api`. The adapters only issue URLs. | The worker cannot read a file, store a file, or apply the same access rule. |
| The file type is the one that the uploader declared. The download path sets no `Content-Disposition`. | A shared HTML or SVG file needs safer download rules. |
| Agents have no channel membership, and a paused agent can still be triggered. | "The agent may act in that thread" has no definition yet. |
| There is no cancel endpoint. On SIGTERM the worker does not wait for active runs. | Cleanup must cover shutdown and a lost lease. |

### Target design

```mermaid
flowchart LR
    kafka[("Kafka\nmention events\noptional")]
    postgres[("Postgres\nruns, messages, files")]
    objectStore[("Object store\nor local disk")]
    model["Model provider"]

    subgraph workerHost["KVM-capable Linux host"]
        worker["worker (Bun)\ntool loop, authorization\nholds app credentials"]
        launcher["wire-sandboxd\nroot, holds no credentials"]
        subgraph jail["jailer: chroot, own uid, cgroup, seccomp"]
            vm["Firecracker microVM\none per run, no network\nguest agent + /workspace"]
        end
    end

    kafka -- "mention events" --> worker
    worker -- "claim run, commit reply" --> postgres
    worker -- "read channel files,\nwrite shared files" --> objectStore
    worker -- "prompt and tool results" --> model
    worker -- "scoped inputs:\ncommands + authorized files" --> launcher
    launcher -- "artifacts, output or error\n(untrusted)" --> worker
    launcher -- "vsock, opened by the host" --> vm
```

The implementation PR will move this into `README.md` and `internal-docs/stack/architecture.md`. Those diagrams describe the running system, so this PR leaves them alone.

#### Tools

An enabled agent gets six general tools. The model decides which to use.

| Tool | What it does | Runs in |
| --- | --- | --- |
| `list_channel_files` | Lists the files that this run may use: ID, name, type, size, channel, and message. It lists the current channel unless the agent names another permitted one. | Worker |
| `load_file` | Copies one file by ID into `/workspace/inputs`. | Worker, then VM |
| `run_command` | Runs a shell command. Returns the exit code, stdout, and stderr. | VM |
| `write_file` | Writes a text file in `/workspace`. | VM |
| `read_file` | Reads part of a text file from the VM. | VM |
| `share_file` | Adds a file from the VM to the reply. | VM, then worker |

- `run_command` covers every language and tool in the image. A new language needs an image change, not a new tool.
- A failed command is a normal result. The agent sees the error and can try again.
- `share_file` only prepares a file. Nothing is visible to users until the run commits.
- An enabled agent also gets `reply_in_channel`, which does not use the VM. See "Where the reply goes".
- No tool accepts a host path, a storage key, a URL, or a limit.

#### Session

- One run gets at most one VM per attempt. The VM starts on the first tool call that needs it.
- A plain question to an enabled agent therefore still costs one model call and no VM.
- Files and background processes stay available between tool calls in the same run.
- The VM is destroyed when the run ends. No state passes to another run, user, or channel.
- A follow-up mention gets a new VM. Shared files are channel files, so the agent can load them again.
- If the VM dies during a run, the next tool call returns `session_ended`. The agent can still answer, and it can still post files that it already shared.

#### What the agent knows

For an enabled agent, the prompt also holds:

- Recent messages from the thread, within a size limit.
- The names and IDs of files attached to those messages. This is how "this file" is resolved.
- The names and IDs of other channels that this run may use, if there are any.
- A short description of the image and the limits.

File content is not in the prompt. The model sees content only when a tool returns it.

#### Which channels the agent can use

Agents have no channel access of their own today. This plan adds it. It applies to every agent, with or without the sandbox. An admin controls it in three ways:

| Setting | Effect | Proposed default for a new agent |
| --- | --- | --- |
| Join all public channels | The agent has access to every public channel, including later ones. | On |
| Join all private channels | The agent has access to every private channel, including later ones. | Off |
| Specific channels | The agent has access to each channel that an admin adds. | None |

- A workspace setting holds the defaults for new agents. An admin can change the defaults, and can change each agent.
- The two "join all" settings are checked at the time of use. They create no rows, so a new channel needs no extra step.
- Specific channels live in a new table, `agent_channels`. It holds the agent, the channel, and the person who added it. An admin must be able to read a private channel to add an agent to it.
- "Join all private channels" does not cover direct messages, including group ones. An agent must be added to a direct message by one of its members.
- An agent acts only in channels that it has access to. A mention in any other channel creates no run. The web app tells the author that the agent is not in the channel.
- Existing agents can be mentioned anywhere today. The migration turns on both "join all" settings for them, so channels keep working. Direct messages need the extra step.

#### Which files the agent can use

The agent can always use files from the channel that the run started in. That includes the thread, the triggering message, and older channel files.

For other channels, an admin chooses one of two options for each agent:

| Option | Files from other channels |
| --- | --- |
| `agent_channels` (default) | Channels that the agent has access to and that the requester can read. |
| `requester_channels` | Any channel that the requester can read, even if the agent has no access to it. |

Both options need a requester who can read the source channel. Without that rule, a person could use the agent to read a channel that is closed to them. Neither option includes files from other direct messages.

One risk remains. The reply is visible to everyone in the current channel, and some of them may not have access to the source channel. Four rules limit this:

- The admin sees this warning when they choose `requester_channels`, turn on "join all private channels", or add a private channel.
- `requester_channels` carries more risk, because hostile text in one file could ask for data from many channels. The settings page says so.
- The reply says when the agent loaded a file from another channel. It names a public channel, but says only "a private channel" for a private one. The worker adds this line, not the model.
- The worker writes an audit event for each load from another channel.

#### Where the reply goes

- A reply goes to the thread by default. This applies to every mention run.
- An admin can set an agent to reply in the channel. The setting is `reply_location`, and its default is `thread`.
- A user can also ask for a channel reply in the message, such as "post this in the channel". An enabled agent then calls `reply_in_channel`. An agent without tools follows only its setting.
- The reply always stays in the channel that the run started in.

#### Authorization

| Check | Rule | When |
| --- | --- | --- |
| Requester | An active member of the workspace. | Run start, each file load, and commit |
| Channel | The requester passes the current `writable` rule. An archived channel fails. | Run start, each file load, and commit |
| File | In the current channel or a permitted one, in the same workspace, confirmed, and scanned as `clean`. Its message is not deleted. | List and each load |
| Other channel | The agent's file option allows it, and the requester passes the current `readable` rule. | List, each load, and commit |
| Agent | Active, in the same workspace, and with access to the current channel. The sandbox tools also need `code_execution_enabled`. | Mention, run start, and commit |
| Thread | The root message still exists in that channel. | Run start and commit |

- The access rule moves from `ChannelAccessService` into a plain function that the API and the worker share. There is then one rule and not two.
- `agent_runs` gets `requested_by_member_id`. A mention stores the message author. A manual run stores the caller. A run without a requester or a channel gets no sandbox tools.
- `agents` gets `code_execution_enabled`, false by default. Only the admin-only update endpoint accepts it, and the same is true for the channel, file, and reply settings. Any member can create an agent, so the create endpoint must not accept them.
- A denied file gives `file_not_available`. The error is the same for a missing file, so it reveals nothing.

The scan status is weak evidence today, because `NoopScanAdapter` marks every file as clean. The sandbox must be safe with hostile files.

#### Prompt injection

A loaded file can contain instructions for the model. The sandbox cannot prevent that. The design limits the damage:

- The tools reach only the channels that the file option allows. Output goes only to the current channel.
- The VM has no network, so code cannot send data out.
- The VM and the launcher hold no credentials.

#### Launcher

The Firecracker jailer must start as root. The worker holds database, storage, and model credentials, so it must not run as root. A small service, `wire-sandboxd`, separates the two.

- It listens on a Unix socket that only the worker's group can open.
- It accepts five operations: start, put file, run command, get file, and stop. It accepts no host paths, Firecracker flags, or image names.
- It applies its own limits and does not trust the worker's.
- One connection owns one VM. If the connection closes, the launcher kills the VM. A worker crash therefore cleans up without extra code.
- It is a small Rust binary in `apps/sandboxd`. The repo already has a Rust toolchain in CI, and a root service should have few runtime dependencies.

#### The microVM

- The jailer gives each VM a unique uid, a chroot, a PID namespace, an empty network namespace, and a cgroup. The default seccomp filters stay on.
- Firecracker starts with `--no-api` and a config file. There is no API socket and no network device.
- The root filesystem is read-only. `/workspace` is a fixed-size disk that is new for each VM.
- The host never mounts the workspace disk, because the guest controls its content. All files move as bytes over vsock.
- The host opens every vsock connection. The launcher creates no listening socket for the guest, so the guest cannot start one.
- A small guest agent receives the operations. It runs commands as an unprivileged user.
- Guest console output goes to `/dev/null`, so it cannot fill the host disk.

The first image holds Python with common data, document, and image packages. It also holds Node.js, a C compiler, Git, SQLite, and common command-line tools. The image has a pinned manifest and a checksum. There is no network, so the agent cannot install more packages.

#### Limits

These are starting values. An operator can change them within fixed maximums in the launcher config. Measure them on the real image before release.

| Resource | Limit | Enforced by |
| --- | --- | --- |
| CPU | 2 vCPU | Firecracker and cgroup `cpu.max` |
| Memory | 2 GiB guest, plus a fixed host overhead | Firecracker and cgroup `memory.max` |
| Workspace disk | 4 GiB, with an I/O rate limit | Fixed-size drive, Firecracker, and jailer `fsize` |
| One loaded file | 100 MiB | Worker and launcher |
| All loaded files | 500 MiB per run | Worker and launcher |
| One shared file | 50 MiB | Worker and launcher |
| All shared files | 10 files and 100 MiB per run | Worker and launcher |
| Command output | 1 MiB captured, 16 KiB sent to the model | Launcher and worker |
| One command | 60 seconds by default, 5 minutes at most | Guest agent and launcher |
| One VM | 12 minutes, then SIGKILL | Launcher |
| Whole run | 15 minutes | Worker |
| Model steps | 30 per run, plus a token budget | Worker |
| VMs at once | 4 per host | Worker and launcher |

The host limits are the security boundary. The guest limits only give better error messages.

#### Untrusted output

The worker treats every byte from the guest as hostile, including names, sizes, exit codes, and output text.

1. Limit every message before reading it. Stop the session on an invalid message.
2. Clean the file name. Keep the last path part, and remove control and direction characters.
3. Detect the type from the bytes. Ignore the type that the guest or the file name suggests.
4. Allow an inline preview only for PNG, JPEG, GIF, and WebP with a valid header and safe dimensions.
5. Send every other type as a download, with `Content-Disposition: attachment` and `nosniff`. This includes HTML, SVG, and PDF.
6. Pass the file through the existing scan step.

Steps 4 and 5 apply to files from people too, because they have the same risk. A check on type cannot prove that a document or a program is safe. The interface shows that an agent made the file.

Command output goes to the model as data. It never goes straight into a message.

#### Attachments and the reply

- `files` gets a nullable `message_id`. A file belongs to at most one message.
- The channel message and thread reply endpoints accept `fileIds`. The API sets the link in the message transaction. It accepts only the author's own confirmed, unlinked files from that channel.
- `Message` gets an `attachments` array. The REST responses and the realtime events both carry it.
- The composer sends the text and its files as one message. The message list shows safe images inline and other files as links.
- The storage adapters move to `packages/storage`, with size-limited, streamed `get` and `put`. The API and the worker both use them.
- For a thread reply, the worker posts to `trigger.threadRootId ?? trigger.id` and emits `thread.reply`. For a channel reply, it posts at the top level and emits `message.created`.
- A manual run has no trigger message. Its reply stays at the top level of the channel.

#### No duplicate reply

The run ID stays the idempotency key. Duplicate Kafka delivery already creates only one run. These changes make a retried run safe too.

1. Step rows get an `attempt` column, and the unique key becomes `run_id, attempt, seq`. Retries can then record their steps.
2. The worker writes each shared file to a storage key built from the run ID, the attempt, and an index.
3. One transaction locks the run row. It checks that the run is `running` and that `locked_by` and `attempts` still match.
4. The same transaction repeats the authorization checks. It then writes the file rows, the reply, the links, the completed run, and the events.
5. If the check fails, nothing is posted and the worker deletes its stored files.

Items 1 and 3 must ship together. The step key error currently stops a retry from posting twice, so removing it alone would create duplicates.

A retry starts again in a new VM. This is safe, because a VM without a network cannot change anything outside itself.

#### Lease and shutdown

- The worker renews the lease every 30 seconds. If renewal fails, it aborts the run.
- The executor claims new runs whenever it has free capacity. It no longer waits for a whole batch. VMs have their own limit.
- One `AbortSignal` covers the run deadline, a lost lease, and SIGTERM. It reaches the model call and the launcher.
- On SIGTERM the worker aborts its runs, waits for cleanup, and releases the leases. Another worker can then claim them.
- This plan adds no user-facing cancel button. A later cancel endpoint can use the same signal.

#### Cleanup

| Event | Action |
| --- | --- |
| Run ends or a time limit is reached | The launcher confirms that the VM is dead. It then removes the chroot, drives, cgroup, and network namespace. |
| Worker crash or cancellation | The socket closes. The launcher does the same cleanup. |
| Launcher crash or host restart | On start, the launcher kills every process in its cgroup tree and empties its work directory. It accepts requests after that. |
| Worker crash after it stores a file | The next attempt deletes files from earlier attempts. A periodic sweep covers runs with no next attempt. |

Killing the jailer does not kill the VM when a new PID namespace is in use. The launcher must kill the cgroup and must not rely on the jailer PID.

#### Tool errors

| Code | Meaning |
| --- | --- |
| `sandbox_disabled` | The deployment has the feature off. |
| `sandbox_unavailable` | The launcher is missing, unhealthy, or full. |
| `file_not_available` | The file does not exist, or this run may not use it. |
| `limit_exceeded` | A file, an output, or a count is over its limit. |
| `command_timeout` | The command reached its time limit. The VM keeps running. |
| `session_ended` | The VM stopped, ran out of memory, or reached its time limit. |
| `invalid_output` | The guest sent an invalid message or file. |

An agent without `code_execution_enabled` gets no tools. An enabled agent on a deployment with the feature off gets the tools, and each VM tool returns `sandbox_disabled`.

After an error the agent explains the problem in the thread. A database or model failure still uses the existing retry path.

There is no host fallback to turn on. The codebase will contain a Firecracker client and a disabled client. The test double lives in test files, and no setting can select it.

### How to enable it

The implementation PR will put this section in `internal-docs/stack/self-hosting.md`.

Host prerequisites:

- Linux on x86_64 or aarch64, with read and write access to `/dev/kvm`.
- Host kernel 6.1 or 6.18. Firecracker also supports 5.10, but cleanup here needs `cgroup.kill`, which arrived in 5.14.
- cgroup v2.
- A bare metal host, or a VM with nested virtualization. On EC2, use a `.metal` type or a type with nested virtualization turned on.
- Memory and disk for the VM limit. Four VMs at the starting values need 8 GiB of memory and 16 GiB of disk, plus overhead.
- Root for `wire-sandboxd` only. Its binaries and directories must be root-owned and not writable by other users.
- Firecracker and jailer from the same pinned release. v1.19.0 is the latest at the time of writing.
- Swap off. For hosts that serve several tenants, Firecracker also recommends SMT off.

Steps:

1. Build or download the pinned guest kernel and root filesystem. Use guest kernel 6.18 with virtio vsock. Firecracker's minimum support date for 6.1 guests has passed.
2. Install `wire-sandboxd` as a systemd service. It checks KVM, versions, permissions, and image checksums at start.
3. Run `wire-sandboxd check`. It starts one VM, runs a command, and prints the result.
4. Set `CODE_EXECUTION_ENABLED=true` and `SANDBOX_SOCKET` for the worker, then restart it.
5. As an admin, turn on `code_execution_enabled` for the chosen agent.

macOS has no KVM, so developers there use the test double or a remote Linux host. The worker still starts if the sandbox is unavailable, and it logs a warning.

### Phases

Each phase is one PR. The order matters because each phase uses the previous one.

| Phase | Content | Ready when |
| --- | --- | --- |
| 0 | Merge the security branch. It limits run reads to people who can read the channel. | Commands and file content in run steps are not visible to the whole workspace. |
| 1 | Run lifecycle: thread replies, requester, one final transaction, attempt column, lease renewal, capacity-based claims, and shutdown. | A crash at any point gives at most one reply. |
| 2 | Attachments: schema, API, OpenAPI, MCP snapshot, composer, message list, and safe downloads. | A user can send text and files as one message. |
| 3 | `packages/storage` and the shared access rule. | Existing API behavior is unchanged, and the worker can use both. |
| 4 | Agent channel access: the settings, `agent_channels`, workspace defaults, the reply setting, and the admin page. | An agent acts only in channels that it has access to. |
| 5 | The tools, file options, thread context, output checks, tool errors, and the test double. The feature stays off. | The full flow passes with the double. |
| 6 | `wire-sandboxd`, the guest agent, the image, and the KVM CI job. | The full flow passes with a real VM. |
| 7 | Diagrams, self-hosting guide, threat model, agent docs, and `.env.example`. | A new operator can enable it from the docs. |

Phases 1 to 4 are useful without the sandbox.

Later work, not in this plan: a strategy for workspaces that last between runs, custom images, and a remote launcher.

### Tests

"Double" means a scripted launcher client. "Real VM" means Firecracker on KVM. Database checks use real Postgres in both cases. The model is always scripted, so results are repeatable.

| Check | Double | Real VM | Status |
| --- | --- | --- | --- |
| CSV to chart: one PNG appears in the originating thread | Yes | Yes | Not run |
| Several files of different types in, several files out, in one reply | Yes | Yes | Not run |
| Two languages: a Python script and a Node.js script use the same workspace | No | Yes | Not run |
| Session state: a file from one command is available to the next | No | Yes | Not run |
| Follow-up: a second mention loads a file that the first run shared | Yes | Yes | Not run |
| Denied access: private channel, removed member, archived channel, and a file from a channel that the option does not allow. No file is read. | Yes | Not needed | Not run |
| File options: `agent_channels` and `requester_channels` each allow and deny the right channels. The reply says so, without the name of a private channel. | Yes | Not needed | Not run |
| Channel access: both "join all" settings, a specific channel, a new channel, and a direct message. No access means no run. | Yes | Not needed | Not run |
| Reply location: thread by default, channel by setting, and channel by request | Yes | Not needed | Not run |
| User or agent access removed during the run: nothing is posted | Yes | Not needed | Not run |
| Command timeout: the command stops, and the session continues | Error mapping only | Yes | Not run |
| VM timeout: no process, chroot, cgroup, or drive remains | Error mapping only | Yes | Not run |
| Cleanup after a worker kill and a launcher restart | No | Yes | Not run |
| Duplicate delivery: the same Kafka record twice gives one run and one reply | Yes | Yes | Not run |
| Crash after a file is stored, before commit: the retry posts once | Yes | Not needed | Not run |
| Two workers after a lost lease: only one commits | Yes | Not needed | Not run |
| Disabled or unavailable: clear error, and no agent process on the host | Yes | Not needed | Not run |
| Isolation: no network, no credentials, no guest-opened host connection, and no data from an earlier VM | No | Yes | Not run |
| Limits: memory, disk, process count, output size, and a fork bomb | No | Yes | Not run |
| Hostile output: invalid messages, false sizes, path tricks in names, wrong types, huge images | Yes | Not needed | Not run |
| Downloads: HTML and SVG files never open inline | Yes | Not needed | Not run |
| Agent without the feature: one model call and no tools | Yes | Not needed | Not run |
| Enabled agent, plain question: one model call and no VM | Yes | Not needed | Not run |

The implementation PRs must copy this table and fill in the results. A check that ran only with the double must never be reported as a VM check.

The real VM job runs on GitHub's x86_64 `ubuntu-latest` runners. Other projects use `/dev/kvm` there after a udev rule, but GitHub does not document it. The job must therefore fail, not skip, if `/dev/kvm` is not writable. If GitHub removes access, the job needs a self-hosted runner.

The worker has no tests and no Docker build in CI today. Phase 1 adds the tests.

### Work that overlaps

- **Security branch** (`garethhaagman/security-hardening-audit`): required first, as phase 0.
- **[PR #6](https://github.com/garethhaagman/wire/pull/6)**: adds end-to-end fixtures and a Kafka shard. Reuse them for the duplicate delivery check.
- **[PR #8](https://github.com/garethhaagman/wire/pull/8)**: replaces the docs app. Check doc paths before phase 7.

The Kubernetes plan is out of scope here.

## Trade-offs

- **General tools, not one tool per task.** The first version of this plan had one `run_python_chart` tool. It was easier to check, because the only output was a PNG. Each new task would have needed a new tool. General tools cover them all, but outputs can be any file, so safe download rules matter more.
- **One VM per run, not one per tool call.** A VM per call is simpler and keeps no state. Real tasks need several steps on the same files. The cost is a VM that waits while the model thinks, so fewer runs fit on a host.
- **No workspace between runs.** A lasting workspace would help long projects. It would also need storage, expiry, and access rules for each thread. Files shared in the channel can be loaded again, and unshared files are lost. A strategy for lasting files can come later.
- **vsock, not block devices.** The first version used block devices, which suit one input and one output. A session needs many exchanges. vsock adds a live channel to the guest, so only the host may open connections and every message has a limit.
- **No network.** This prevents data theft through code and blocks attacks on internal services. The cost is no package installs and no web access. A new package needs an image change.
- **Two file options, not one.** `agent_channels` keeps the choice with an admin and limits the harm from hostile text in a file. `requester_channels` needs less setup and suits a trusted assistant. Two options cost more tests and one more setting to explain.
- **Channel access for agents, not only the rights of the requester.** Admins can then see and limit where an agent works. The cost is a new table, new settings, and a change for direct messages.
- **Firecracker, not containers or gVisor.** Containers share the host kernel with hostile code. gVisor is easier to host because it does not need KVM, but its isolation is weaker than a separate guest kernel. The user also asked for Firecracker. The cost is a KVM host and an image to maintain.
- **Self-hosted, not a hosted sandbox vendor.** A vendor removes the host work. It also sends customer files to another company and makes self-hosting harder.
- **A separate launcher, not a root worker.** This adds a service. It keeps root away from the process that holds every credential.
- **`files.message_id`, not a join table.** A column is simpler and stops a file from being linked twice. A join table becomes better if users can forward files.
- **Our own interface, not the AI SDK sandbox.** The SDK's sandbox API covers similar operations, but it is experimental. Keep our interface close to it, so that a later move is small.

Two costs remain:

- The model provider receives any file content that a tool returns. An admin must accept this when they enable an agent, and the docs must say it.
- The agent can still give a wrong answer. The sandbox protects the host and the data, not the accuracy.

### Decisions made

The user confirmed these on 22 December 2026.

| Question | Answer |
| --- | --- |
| Can agents install packages from the web? | No. The VM has no network. |
| Does a workspace last between runs in a thread? | No. Shared files can be loaded again, and unshared files are lost. A later plan can cover lasting files. |
| Which files can the agent use? | Every file in the channel that it is invoked from. For other channels, both options exist: the agent's channels, or the requester's channels. |
| Where do replies go? | In the thread, unless a setting or the user says otherwise. |
| How does an agent get channel access? | An admin adds specific channels. "Join all public" and "join all private" are settings with defaults. |

### Decisions to confirm

The plan uses the proposed answer unless a reviewer changes it.

| Question | Proposed answer |
| --- | --- |
| Which "join all" settings are on for a new agent? | Public on, private off. An admin can change both defaults. |
| Which file option is the default? | `agent_channels`. It is the safer one. |
| Do the "join all" settings and file options include direct messages? | No. A member adds the agent to each direct message. |
| Where does the first launcher run? | On the same host as the worker. A remote launcher needs mutual TLS and its own review. |

## User input

The user chose Firecracker and the worker as the integration point. They asked for a plan only:

> create a plan in a worktree then create a pr with the plan

The first version of this plan covered one use case, a chart from a CSV. The user then widened the scope:

> this doesnt need to be sepcific to csvs this should be a complete sandbox implemetation for agents to do things like execute code and play with whatever files are uploaded/ made avilable in the channel context etc update the plan to not lock tis to specific us ecases

This replaces two earlier limits: one CSV as the only input, and one chart as the only output. The CSV chart stays as one test.

The user then answered three open questions:

> yes agents cant install packages from the web. if there are persistant files in the thread we can think of a stratefy later for mainting these i.e. reloading if shared but not if unsahred - whole channgel for now from where its invoked or that it has rights to

The user then answered the next set, on file access, reply location, private channels, and the launcher host:

> we should leave both options on for 1.
> 2 yes all in the thread prefereablt unless otherwise specififed. agents should be given access to specific channels with default settings of join all private / public channels also settable . dont worry about k8s plan

The plan reads "both options" as a choice that an admin makes for each agent. The user did not say which defaults are on, so the plan proposes them under "Decisions to confirm".

The other original requirements still apply, in the user's words:

> Run it in a short-lived microVM with access only to the inputs it needs. Ordinary chat and thread summaries should keep using the existing model-call path.

> Reuse the existing authorization, job lifecycle, attachment handling, and reply mechanisms. Place the sandbox at the point where the worker invokes a code-execution tool. Kafka's role stays the same: it delivers mention events when enabled.

> Keep database, object-store, model-provider, and app credentials outside the guest.

> Use a prepared guest image with Python and the plotting dependencies, networking disabled, bounded CPU, memory, disk, and output size, and a hard execution timeout.

> Treat everything returned by the guest as untrusted.

> Clean up the VM and temporary files on success, failure, timeout, or cancellation.

> Keep the feature opt-in. If sandbox execution is disabled or unavailable, return a clear tool error. Never fall back to executing the script on the worker host. Reuse the existing run ID or idempotency mechanism so a retried job cannot post the chart twice.

> Report which checks ran against a real Firecracker VM and which used a test double.

The tools, the session model, the launcher, the limits, the phases, and the answers under "Decisions to confirm" are proposals. The user has not approved them yet.

## Sources

- [Firecracker production host setup](https://github.com/firecracker-microvm/firecracker/blob/main/docs/prod-host-setup.md)
- [Firecracker jailer](https://github.com/firecracker-microvm/firecracker/blob/main/docs/jailer.md)
- [Firecracker vsock](https://github.com/firecracker-microvm/firecracker/blob/main/docs/vsock.md)
- [Firecracker kernel support policy](https://github.com/firecracker-microvm/firecracker/blob/main/docs/kernel-policy.md)
- [Firecracker getting started](https://github.com/firecracker-microvm/firecracker/blob/main/docs/getting-started.md)
- KVM on GitHub runners, third-party reports: [opentendril/core#297](https://github.com/opentendril/core/pull/297), [randax/talos-box#74](https://github.com/randax/talos-box/issues/74)
