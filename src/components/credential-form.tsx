"use client";

import { useSyncExternalStore, type FormEventHandler, type ReactNode } from "react";

const subscribeToHydration = () => () => {};

type CredentialFormProps = {
  children: ReactNode;
  className: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
};

export function CredentialForm({ children, className, onSubmit }: CredentialFormProps) {
  // A server-rendered form can submit before React attaches onSubmit. Keep
  // all controls inert until then, and never let a native submit use GET.
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);

  return (
    <form method="post" onSubmit={onSubmit}>
      <fieldset disabled={!ready} className={`min-w-0 ${className}`}>
        {!ready && (
          <p role="status" className="text-sm text-amber-200">
            Loading form… If the fields stay locked, check that JavaScript is allowed and reload.
            {process.env.NODE_ENV === "development" && (
              <> On the DEV computer, <a className="underline" href="http://localhost:3000/login" rel="noreferrer">open sign-in on localhost</a>.</>
            )}
          </p>
        )}
        {children}
      </fieldset>
    </form>
  );
}
