import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  PasswordInput,
} from "@wire/ui";
import type { FormEvent, ReactElement } from "react";
import { useState } from "react";
import { signIn } from "@/lib/auth-client.js";

const HTTP_FORBIDDEN = 403;

const signInErrorMessage = (error: {
  message?: string | undefined;
  status: number;
}): string => {
  if (error.status === HTTP_FORBIDDEN) {
    return "Verify your email address, then sign in. If you already did, this API does not accept sign-in from the docs site.";
  }
  return error.message || "Could not reach the API. Check that it is running.";
};

const SignInForm = ({
  onSignedIn,
}: {
  onSignedIn: () => void;
}): React.JSX.Element => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);
    const { error } = await signIn.email({ email, password });
    setIsSubmitting(false);
    if (error) {
      setErrorMessage(signInErrorMessage(error));
      return;
    }
    onSignedIn();
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => void handleSubmit(event)}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="sign-in-email">Email address</Label>
        <Input
          autoComplete="email"
          id="sign-in-email"
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
          required
          type="email"
          value={email}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="sign-in-password">Password</Label>
        <PasswordInput
          autoComplete="current-password"
          id="sign-in-password"
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter your password"
          required
          value={password}
        />
      </div>
      {errorMessage ? (
        <p className="text-destructive text-sm" role="alert">
          {errorMessage}
        </p>
      ) : null}
      <Button disabled={isSubmitting} type="submit">
        {isSubmitting ? "Signing in" : "Sign in"}
      </Button>
      <p className="text-muted-foreground text-xs">
        If you use Google, sign in to the Wire app in this browser, then reload
        this page.
      </p>
    </form>
  );
};

/** Signs in to the API with a Wire account. `children` is the button that opens it. */
export const SignInDialog = ({
  children,
}: {
  children: ReactElement;
}): React.JSX.Element => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog onOpenChange={setIsOpen} open={isOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign in</DialogTitle>
          <DialogDescription>
            Use your Wire account to send requests from the API reference.
          </DialogDescription>
        </DialogHeader>
        <SignInForm onSignedIn={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
};
