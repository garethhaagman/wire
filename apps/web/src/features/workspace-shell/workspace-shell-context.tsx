import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useMatch, useNavigate } from "react-router-dom";

/**
 * Shell slots (nav-primary, channel-list, topbar, composer) only receive
 * `props: Record<string, unknown>` from the layout config (see
 * components/shell/slot-registry.tsx). They still need to know which
 * workspace/channel/thread is active to query and mutate real data, so this
 * context carries that plus the handful of navigation actions slots need,
 * sourced from the router rather than duplicated as local state.
 */
interface WorkspaceShellContextValue {
  activeChannelId: string | null;
  activeThreadId: string | null;
  closeSpotlight: () => void;
  isSpotlightOpen: boolean;
  openChannel: (channelId: string) => void;
  openSearch: () => void;
  openSettings: () => void;
  openThread: (threadRootId: string) => void;
  workspaceId: string;
}

const WorkspaceShellContext = createContext<WorkspaceShellContextValue | null>(
  null
);

export function WorkspaceShellProvider({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}): React.JSX.Element {
  const navigate = useNavigate();
  const channelMatch = useMatch("/workspaces/:id/channels/:channelId");
  const threadMatch = useMatch(
    "/workspaces/:id/channels/:channelId/threads/:threadId"
  );
  const activeChannelId =
    threadMatch?.params.channelId ?? channelMatch?.params.channelId ?? null;
  const activeThreadId = threadMatch?.params.threadId ?? null;
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const isModK =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      if (!isModK) {
        return;
      }
      event.preventDefault();
      setIsSpotlightOpen((open) => !open);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const value = useMemo<WorkspaceShellContextValue>(
    () => ({
      workspaceId,
      activeChannelId,
      activeThreadId,
      isSpotlightOpen,
      openChannel: (channelId) =>
        navigate(`/workspaces/${workspaceId}/channels/${channelId}`),
      openThread: (threadRootId) => {
        if (!activeChannelId) {
          return;
        }
        navigate(
          `/workspaces/${workspaceId}/channels/${activeChannelId}/threads/${threadRootId}`
        );
      },
      openSearch: () => setIsSpotlightOpen(true),
      closeSpotlight: () => setIsSpotlightOpen(false),
      openSettings: () => navigate(`/workspaces/${workspaceId}/settings`),
    }),
    [workspaceId, activeChannelId, activeThreadId, isSpotlightOpen, navigate]
  );

  return (
    <WorkspaceShellContext.Provider value={value}>
      {children}
    </WorkspaceShellContext.Provider>
  );
}

export function useWorkspaceShell(): WorkspaceShellContextValue {
  const ctx = useContext(WorkspaceShellContext);
  if (!ctx) {
    throw new Error(
      "useWorkspaceShell must be used within WorkspaceShellProvider"
    );
  }
  return ctx;
}
