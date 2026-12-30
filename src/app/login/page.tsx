"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { authClient } from "@/lib/auth-client";
import { AuthCard } from "@/components/auth-card";
import styles from "@/components/auth-card.module.css";
import { CredentialForm } from "@/components/credential-form";
import { PasswordInput } from "@/components/password-input";

export default function LoginPage() {
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setError("");
    setIsSubmitting(true);

    try {
      const result = username.includes("@")
        ? await authClient.signIn.email({
            email: username,
            password,
            rememberMe,
          })
        : await authClient.signIn.username({
            username,
            password,
            rememberMe,
          });

      if (result.error) {
        setError(result.error.message || "Unable to sign in.");
        return;
      }

      router.replace("/access");
      router.refresh();
    } catch {
      setError("Unable to sign in.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCard current="/login">
      <CredentialForm onSubmit={handleSubmit} className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="username">Username or Email</label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter your username or email"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="password">Password</label>
          <PasswordInput
            className=""
            id="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
          />
        </div>

        <div className={styles.options}>
          <div className={styles.remember}>
            <label>
              <input name="rememberMe" type="checkbox" checked={rememberMe}
                onChange={event => setRememberMe(event.target.checked)} />
              Remember Me
            </label>
            <details onBlur={event => { event.currentTarget.open = false; }} onKeyDown={event => {
              if (event.key === "Escape") {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}>
              <summary aria-label="About Remember Me"><span aria-hidden="true">?</span></summary>
              <p className={styles.hint}>Keep me signed in after I close my browser. On a shared device, uncheck this and log out when finished.</p>
            </details>
          </div>
          <Link href="/forgot-password" className={styles.link}>Forgot your password?</Link>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={isSubmitting} className={styles.submit}>
          {isSubmitting ? "Entering..." : "Enter"}
        </button>
      </CredentialForm>
    </AuthCard>
  );
}
