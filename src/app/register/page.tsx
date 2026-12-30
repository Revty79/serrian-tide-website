"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { AuthCard } from "@/components/auth-card";
import styles from "@/components/auth-card.module.css";
import { CredentialForm } from "@/components/credential-form";
import { PasswordInput } from "@/components/password-input";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setError("");
    setSuccess("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await authClient.signUp.email({
        name: name.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
      });

      if (result.error) {
        setError(result.error.message || "Unable to create account.");
        return;
      }

      setSuccess("Account created successfully. Sign in, then open Profile to save password recovery codes.");
    } catch {
      setError("Unable to create account.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCard current="/register">
      <CredentialForm onSubmit={handleSubmit} className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="name">Display Name</label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Enter your display name"
            required
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Choose a permanent username"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="username-note"
            required
          />
          <p id="username-note" className={styles.note}>Your username is permanent.</p>
        </div>

        <div className={styles.field}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Enter your email"
            required
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="password">Password</label>
          <PasswordInput
            className=""
            id="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Create a password"
            minLength={8}
            maxLength={128}
            aria-describedby="password-rules"
            required
          />
          <p id="password-rules" className={styles.note}>Use 8 to 128 characters. Show lets you check what you typed.</p>
        </div>

        <div className={styles.field}>
          <label htmlFor="confirmPassword">Confirm Password</label>
          <PasswordInput
            className=""
            id="confirmPassword"
            name="confirmPassword"
            label="confirmation password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Confirm your password"
            minLength={8}
            maxLength={128}
            required
          />
        </div>

        {error && <p className={styles.error} role="alert">{error}</p>}
        {success && <p className={styles.pass} role="status">{success}</p>}
        <button type="submit" disabled={isSubmitting} className={styles.submit}>
          {isSubmitting ? "Creating Account..." : "Create Account"}
        </button>
        <Link className={styles.link} href="/login">Already have an account? Sign in</Link>
      </CredentialForm>
    </AuthCard>
  );
}
