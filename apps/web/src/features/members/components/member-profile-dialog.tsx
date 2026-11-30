import {
  Avatar,
  AvatarFallback,
  Badge,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  getInitials,
} from "@wire/ui";
import { useMember } from "../hooks.js";

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  guest: "Guest",
};

export function MemberProfileDialog({
  workspaceId,
  memberId,
  onOpenChange,
}: {
  memberId: string | null;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
}): React.JSX.Element {
  const { data: member, isLoading } = useMember(workspaceId, memberId);

  return (
    <Dialog onOpenChange={onOpenChange} open={memberId !== null}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="items-center text-center sm:text-center">
          <Avatar className="h-16 w-16">
            <AvatarFallback className="text-lg">
              {getInitials(member?.displayName ?? "?")}
            </AvatarFallback>
          </Avatar>
          <DialogTitle>
            {isLoading ? "Loading…" : (member?.displayName ?? "Unknown member")}
          </DialogTitle>
          {member ? (
            <>
              <p className="text-muted-foreground text-sm">{member.email}</p>
              <Badge variant="secondary">
                {ROLE_LABELS[member.role] ?? member.role}
              </Badge>
            </>
          ) : null}
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}
