# Firecracker execution sandbox for agents

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** architectural-decision

**Status:** proposed. This record is a plan. No code from it exists yet, and no check in it has run.

## Description of change

Agents in Wire can only write text today. This plan lets an agent run code that it generates. The first use case is "@analyst plot monthly revenue from this CSV".

The worker sends the script and one CSV to a short-lived Firecracker microVM. The microVM has no network and no credentials. It returns one PNG or one error. The worker checks the PNG and posts it in the thread that contains the mention.

The feature is off by default. If it is off or broken, the agent gets a clear tool error. The worker never runs the script itself. Ordinary chat and summaries still make one plain model call.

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
| A file has a `channel_id` but no message. The web composer uploads a file, then posts a separate `📎 name` message. | "This CSV" cannot be resolved from a mention. |
| The web app renders only `message.body`. | A PNG would not appear in the thread. |
| `postReply` always sets `threadRootId: null`. | Replies go to the channel, not the thread. |
| `postReply` commits before `completeAgentRun` records `reply_message_id`. | A crash between them leaves a reply that the retry guard cannot see. |
| A retry inserts step 0 again and hits the unique key on `run_id, seq`. | The retry fails. This blocks recovery, but it also hides the duplicate reply risk above. |
| A tick waits for its whole batch before it claims more runs. | One slow sandbox run would delay ordinary chat. |
| The storage adapters and `ChannelAccessService` live in `apps/api`. The adapters only issue URLs. | The worker cannot read a CSV, store a PNG, or apply the same access rule. |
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
        worker["worker (Bun)\nholds app credentials"]
        launcher["wire-sandboxd\nroot, holds no credentials"]
        subgraph jail["jailer: chroot, own uid, cgroup, seccomp"]
            vm["Firecracker microVM\nPython + plotting packages\nno network"]
        end
    end

    kafka -- "mention events" --> worker
    worker -- "claim run, commit reply" --> postgres
    worker -- "read CSV, write PNG" --> objectStore
    worker -- "prompt, CSV sample" --> model
    worker -- "scoped inputs:\nscript + one CSV" --> launcher
    launcher -- "artifact or error\n(untrusted)" --> worker
    launcher -- "read-only input drive" --> vm
    vm -- "fixed-size output drive" --> launcher
```

The implementation PR will move this into `README.md` and `internal-docs/stack/architecture.md`. Those diagrams describe the running system, so this PR leaves them alone.

#### When the tool is used

- The executor loads the attachments of the message that triggered the run.
- If there is no CSV, the run takes the existing path. No tool is offered.
- If there is one CSV, the executor authorizes it, then offers one tool, `run_python_chart`.
- If there are several CSVs, the agent asks the user to send one. More inputs can come later.
- The tool input is the script only. The model cannot choose a file, a path, or a limit.
- The tool loop stops after three model steps. That allows one corrected script. At most two VMs start per attempt.

#### Authorization

All checks run before the worker reads the CSV and before the first model call. They run again inside the final transaction, because access can change during a run.

| Check | Rule |
| --- | --- |
| Requester | The author of the triggering message is an active member. |
| Channel | The requester passes the current `writable` rule for the channel. An archived channel fails. |
| File | It is attached to the triggering message, in the same channel and workspace. It is confirmed and its scan status is `clean`. |
| Agent | It is active, is in the same workspace, and has `code_execution_enabled`. |
| Thread | The root message still exists in that channel. |

The access rule moves from `ChannelAccessService` into a plain function that the API and the worker share. The API service becomes a thin wrapper, so there is one rule and not two.

`code_execution_enabled` is a new column on `agents`, false by default. Only the admin-only update endpoint accepts it. Any member can create an agent, so the create endpoint must not accept it.

A denied file gives the tool error `input_not_authorized`. The reply does not reveal the file name or its content.

The scan status is weak evidence today, because `NoopScanAdapter` marks every file as clean. The sandbox must be safe with a hostile CSV.

#### Launcher

The Firecracker jailer must start as root. The worker holds database, storage, and model credentials, so it must not run as root. A small service, `wire-sandboxd`, separates the two.

- It listens on a Unix socket that only the worker's group can open.
- It accepts one request shape: run ID, attempt, script bytes, and CSV bytes. It accepts no paths, flags, image names, or limits.
- It applies its own size limits and does not trust the worker's.
- One connection owns one VM. If the connection closes, the launcher kills the VM. A worker crash therefore cleans up without extra code.
- It is a small Rust binary in `apps/sandboxd`. The repo already has a Rust toolchain in CI, and a root service should have few runtime dependencies.

#### The microVM

- Every tool call gets a new VM. VMs are never reused, pooled, or restored from a snapshot.
- The jailer gives each VM a unique uid, a chroot, a PID namespace, an empty network namespace, and a cgroup. The default seccomp filters stay on.
- Firecracker starts with `--no-api` and a config file. There is no API socket, network device, or vsock device.
- The root filesystem is read-only. The guest writes temporary files to a size-limited tmpfs.
- The input drive is a read-only tar stream with `script.py` and `input.csv`. The original file name is not included.
- The output drive is a raw file with a fixed size. It holds a short header, then the PNG or a short error.
- The host reads the output as bytes. It never mounts a filesystem that the guest wrote.
- Guest console output goes to `/dev/null`, so it cannot fill the host disk.
- A guest runner starts the script as an unprivileged user, writes the result, and powers off.

#### Limits

These are starting values. Measure them on the real image before release.

| Resource | Limit | Enforced by |
| --- | --- | --- |
| CPU | 1 vCPU | Firecracker and cgroup `cpu.max` |
| Memory | 512 MiB guest, plus a fixed host overhead | Firecracker and cgroup `memory.max` |
| Guest temporary files | 64 MiB tmpfs, inside guest memory | Guest kernel |
| Host disk | Fixed-size drives, plus the jailer `fsize` limit | Launcher and jailer |
| CSV | 5 MiB | Worker and launcher |
| Script | 64 KiB | Worker and launcher |
| PNG | 5 MiB and 2048 x 2048 pixels | Launcher (bytes) and worker (both) |
| Error text | 4 KiB | Launcher and worker |
| Script time | 20 seconds | Guest runner |
| VM time | 30 seconds, then SIGKILL | Launcher |
| Whole run | 5 minutes | Worker |
| VMs at once | 2 per host | Worker and launcher |

The host limits are the security boundary. The guest limits only give better error messages.

#### Untrusted output

The worker treats the header, the PNG, and the error text as hostile.

1. Check the declared length against the drive size and the limit.
2. Check the PNG signature, chunk order, chunk lengths, CRCs, and dimensions.
3. Inflate the pixel data with a hard output limit, and check the exact expected size.
4. Write a new PNG with only the needed chunks. This removes text, metadata, animation, and trailing bytes.
5. Set the file name and content type on the host. The name is always `chart.png`.

Error text goes to the model as data, so it can correct the script. It never goes straight into a message.

#### Attachments and the reply

- `files` gets a nullable `message_id`. A file belongs to at most one message.
- `POST /v1/channels/:channelId/messages` and the thread reply endpoint accept `fileIds`. The API sets the link in the message transaction. It accepts only the author's own confirmed, unlinked files from that channel.
- `Message` gets an `attachments` array. The REST responses and the realtime events both carry it.
- The composer sends the text and its files as one message. The message list shows images inline and other files as links.
- The storage adapters move to `packages/storage`, with size-limited `get` and `put`. The API and the worker both use them.
- The worker posts to `trigger.threadRootId ?? trigger.id` and emits `thread.reply`. This applies to every mention run, so ordinary replies also move into the thread.

#### No duplicate chart

The run ID stays the idempotency key. Duplicate Kafka delivery already creates only one run. These changes make a retried run safe too.

1. Step rows get an `attempt` column, and the unique key becomes `run_id, attempt, seq`. Retries can then record their steps.
2. The worker writes the PNG to a storage key built from the run ID and the attempt.
3. One transaction locks the run row. It checks that the run is `running` and that `locked_by` and `attempts` still match.
4. The same transaction repeats the authorization checks. It then writes the file row, the reply, the link, the completed run, and the events.
5. If the check fails, nothing is posted and the worker deletes its PNG.

Steps 1 and 3 must ship together. The step key error currently stops a retry from posting twice, so removing it alone would create duplicates.

A retry can start a second VM. It cannot post a second chart.

#### Lease and shutdown

- The worker renews the lease every 30 seconds. If renewal fails, it aborts the run.
- The executor claims new runs whenever it has free capacity. It no longer waits for a whole batch. Sandbox runs have their own limit.
- One `AbortSignal` covers the run deadline, a lost lease, and SIGTERM. It reaches the model call and the launcher.
- On SIGTERM the worker aborts its runs, waits for cleanup, and releases the leases. Another worker can then claim them.
- This plan adds no user-facing cancel button. A later cancel endpoint can use the same signal.

#### Cleanup

| Event | Action |
| --- | --- |
| Success, script error, or timeout | The launcher confirms that the VM is dead. It then removes the chroot, drives, cgroup, and network namespace, and answers the worker. |
| Worker crash or cancellation | The socket closes. The launcher does the same cleanup. |
| Launcher crash or host restart | On start, the launcher kills every process in its cgroup tree and empties its work directory. It accepts requests after that. |
| Worker crash after it stores a PNG | The next attempt deletes files from earlier attempts. A periodic sweep covers runs with no next attempt. |

Killing the jailer does not kill the VM when a new PID namespace is in use. The launcher must kill the cgroup and must not rely on the jailer PID.

#### Tool errors

| Code | Meaning |
| --- | --- |
| `sandbox_disabled` | The deployment or the agent has the feature off. |
| `sandbox_unavailable` | The launcher is missing, unhealthy, or full. |
| `input_not_authorized` | An authorization check failed. |
| `input_too_large` | The CSV or the script is over its limit. |
| `execution_timeout` | The VM reached its time limit. |
| `execution_failed` | The script failed or used too much memory. |
| `invalid_output` | The result was missing, too large, or not a valid PNG. |

After an error the agent posts a short text reply in the thread. The run succeeds, because the agent answered. A database or model failure still uses the existing retry path.

There is no host fallback to turn on. The codebase will contain a Firecracker client and a disabled client. The test double lives in test files, and no setting can select it.

### How to enable it

The implementation PR will put this section in `internal-docs/stack/self-hosting.md`.

Host prerequisites:

- Linux on x86_64 or aarch64, with read and write access to `/dev/kvm`.
- Host kernel 6.1 or 6.18. Firecracker also supports 5.10, but cleanup here needs `cgroup.kill`, which arrived in 5.14.
- cgroup v2.
- A bare metal host, or a VM with nested virtualization. On EC2, use a `.metal` type or a type with nested virtualization turned on.
- Root for `wire-sandboxd` only. Its binaries and directories must be root-owned and not writable by other users.
- Firecracker and jailer from the same pinned release. v1.19.0 is the latest at the time of writing.
- Swap off. For hosts that serve several tenants, Firecracker also recommends SMT off.

Steps:

1. Build or download the pinned guest kernel and root filesystem. Use guest kernel 6.18, because Firecracker's minimum support date for 6.1 guests has passed.
2. Install `wire-sandboxd` as a systemd service. It checks KVM, versions, permissions, and image checksums at start.
3. Run `wire-sandboxd check`. It starts one VM and prints the result.
4. Set `CODE_EXECUTION_ENABLED=true` and `SANDBOX_SOCKET` for the worker, then restart it.
5. As an admin, turn on `code_execution_enabled` for the chosen agent.

macOS has no KVM, so developers there use the test double or a remote Linux host. The worker still starts if the sandbox is unavailable, and it logs a warning.

### Phases

Each phase is one PR. The order matters because each phase uses the previous one.

| Phase | Content | Ready when |
| --- | --- | --- |
| 0 | Merge the security branch. It limits run reads to people who can read the channel. | Run steps with CSV data are not visible to the whole workspace. |
| 1 | Run lifecycle: thread replies, one final transaction, attempt column, lease renewal, capacity-based claims, and shutdown. | A crash at any point gives at most one reply. |
| 2 | Attachments: schema, API, OpenAPI, MCP snapshot, composer, and message list. | A user can send text and a CSV as one message. |
| 3 | `packages/storage` and the shared access rule. | API behavior is unchanged, and the worker can use both. |
| 4 | The tool, PNG validation, tool errors, and the test double. The feature stays off. | The full flow passes with the double. |
| 5 | `wire-sandboxd`, the guest image, and the KVM CI job. | The full flow passes with a real VM. |
| 6 | Diagrams, self-hosting guide, threat model, agent docs, and `.env.example`. | A new operator can enable it from the docs. |

Phases 1 to 3 are useful without the sandbox.

### Tests

"Double" means a scripted launcher client. "Real VM" means Firecracker on KVM. Database checks use real Postgres in both cases. The model is always scripted, so results are repeatable.

| Check | Double | Real VM | Status |
| --- | --- | --- | --- |
| CSV to chart: one PNG appears in the originating thread | Yes | Yes | Not run |
| Denied access: private channel, removed member, file from another channel, archived channel. No storage read, model call, or VM happens. | Yes | Not needed | Not run |
| Access removed during the run: nothing is posted | Yes | Not needed | Not run |
| Timeout: an endless script gives `execution_timeout`, and no process, chroot, cgroup, or drive remains | Error mapping only | Yes | Not run |
| Cleanup after a script error, a worker kill, and a launcher restart | No | Yes | Not run |
| Duplicate delivery: the same Kafka record twice gives one run, one VM request, and one chart | Yes | Yes | Not run |
| Crash after the PNG is stored, before commit: the retry posts one chart | Yes | Not needed | Not run |
| Two workers after a lost lease: only one commits | Yes | Not needed | Not run |
| Disabled or unavailable: clear error, and no Python process on the host | Yes | Not needed | Not run |
| Isolation: no network interface, no credentials, and no write to the root filesystem | No | Yes | Not run |
| Limits: memory, tmpfs, process count, and output size | No | Yes | Not run |
| Hostile output: false length, wrong CRC, huge dimensions, inflate bomb, extra chunks | Yes | Not needed | Not run |
| Ordinary chat: one model call and no tools | Yes | Not needed | Not run |

The implementation PRs must copy this table and fill in the results. A check that ran only with the double must never be reported as a VM check.

The real VM job runs on GitHub's x86_64 `ubuntu-latest` runners. Other projects use `/dev/kvm` there after a udev rule, but GitHub does not document it. The job must therefore fail, not skip, if `/dev/kvm` is not writable. If GitHub removes access, the job needs a self-hosted runner.

The worker has no tests and no Docker build in CI today. Phase 1 adds the tests.

### Work that overlaps

- **Security branch** (`garethhaagman/security-hardening-audit`): required first, as phase 0.
- **[PR #6](https://github.com/garethhaagman/wire/pull/6)**: adds end-to-end fixtures and a Kafka shard. Reuse them for the duplicate delivery check.
- **[PR #8](https://github.com/garethhaagman/wire/pull/8)**: replaces the docs app. Check doc paths before phase 6.
- **Kubernetes plan**: worker pods would need a KVM node and access to the launcher socket. A separate worker pool on labelled nodes fits both plans. Decide this before the sandbox runs in that cluster.

## Trade-offs

- **Firecracker, not containers or gVisor.** Containers share the host kernel with hostile code. gVisor is easier to host because it does not need KVM, but its isolation is weaker than a separate guest kernel. You also asked for Firecracker. The cost is a KVM host and an image to maintain.
- **Self-hosted, not a hosted sandbox vendor.** A vendor removes the host work. It also sends customer files to another company and makes self-hosting harder.
- **A separate launcher, not a root worker.** This adds a service. It keeps root away from the process that holds every credential.
- **Block devices, not vsock or a network.** vsock would allow streaming, which one chart does not need. Block devices have a fixed size and give the guest no live channel to the host.
- **A new VM each time, not a warm pool or snapshots.** Each run pays the boot time. In return, no state can pass between tasks. Measure the delay before any optimization.
- **`files.message_id`, not a join table.** A column is simpler and stops a file from being linked twice. A join table becomes better if users can forward files.
- **A small PNG validator, not an image library.** Native image libraries add a large attack surface to the worker. The validator supports only the PNG format.
- **Our own interface, not the AI SDK sandbox.** The SDK's sandbox API is experimental and exposes general file and process access. One narrow function is easier to secure.

Two costs remain:

- The model provider receives the column names and a few rows, so that the model can write the script. Limit the sample to 20 rows and 4 KiB, and document it.
- A chart can still be wrong or misleading. The sandbox protects the host and the data, not the accuracy.

### Decisions to confirm

The plan uses the proposed answer unless a reviewer changes it.

| Question | Proposed answer |
| --- | --- |
| Do all mention replies move into the thread, or only charts? | All of them. One rule is clearer, but users will notice the change. |
| What lets an agent act in a private channel? | A mention from someone who can write there, plus the admin flag. Agent channel membership can come later. |
| May the model provider see sample rows? | Yes, within the limit above. Column names only is the stricter option, but scripts will fail more often. |
| Where does the first launcher run? | On the same host as the worker. A remote launcher needs mutual TLS and its own review. |

## User input

The user chose Firecracker, the worker as the integration point, and the first use case. They asked for a plan only:

> create a plan in a worktree then create a pr with the plan

Requirements that shaped the design, in the user's words:

> Run it in a short-lived microVM with access only to the inputs it needs. Ordinary chat and thread summaries should keep using the existing model-call path.

> Reuse the existing authorization, job lifecycle, attachment handling, and reply mechanisms. Place the sandbox at the point where the worker invokes a code-execution tool. Kafka's role stays the same: it delivers mention events when enabled.

> Before staging the CSV, verify that the requesting user can read it and that the agent may act in that thread. Give the guest only the authorized input and script. Keep database, object-store, model-provider, and app credentials outside the guest.

> Treat everything returned by the guest as untrusted. Accept only the expected, size-limited chart output, validate it, then use the app's existing attachment and reply path. Clean up the VM and temporary files on success, failure, timeout, or cancellation.

> Keep the feature opt-in. If sandbox execution is disabled or unavailable, return a clear tool error. Never fall back to executing the script on the worker host. Reuse the existing run ID or idempotency mechanism so a retried job cannot post the chart twice.

> Report which checks ran against a real Firecracker VM and which used a test double.

The launcher, the block device transport, the limits, the phases, and the answers under "Decisions to confirm" are proposals. The user has not approved them yet.

## Sources

- [Firecracker production host setup](https://github.com/firecracker-microvm/firecracker/blob/main/docs/prod-host-setup.md)
- [Firecracker jailer](https://github.com/firecracker-microvm/firecracker/blob/main/docs/jailer.md)
- [Firecracker kernel support policy](https://github.com/firecracker-microvm/firecracker/blob/main/docs/kernel-policy.md)
- [Firecracker getting started](https://github.com/firecracker-microvm/firecracker/blob/main/docs/getting-started.md)
- KVM on GitHub runners, third-party reports: [opentendril/core#297](https://github.com/opentendril/core/pull/297), [randax/talos-box#74](https://github.com/randax/talos-box/issues/74)
