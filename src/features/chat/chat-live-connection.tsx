"use client";

import { useEffect, useRef, useState } from "react";

import { parseChatLiveMessageData } from "./chat-interface";
import { chatLiveHref, type ChatHome } from "./chat-home";

type ChatLiveConnectionProps = {
  roomSlug: string;
  home?: ChatHome;
  onReady: (roomSlug: string) => void | Promise<void>;
  onMessage: (roomSlug: string, messageId: number) => void | Promise<void>;
  onDirectory: (roomSlug: string) => void | Promise<void>;
  className?: string;
};

type ChatLiveStatus = "connecting" | "live" | "reconnecting";

export function ChatLiveConnection({
  roomSlug,
  home,
  onReady,
  onMessage,
  onDirectory,
  className,
}: ChatLiveConnectionProps) {
  const [status, setStatus] = useState<ChatLiveStatus>("connecting");
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  const callbacksRef = useRef({ onReady, onMessage, onDirectory });
  const generationRef = useRef(0);

  useEffect(() => {
    const online = () => { setStatus("connecting"); setConnectionEpoch((value) => value + 1); };
    const offline = () => setStatus("reconnecting");
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);

  const liveHref = chatLiveHref(roomSlug, home);
  useEffect(() => {
    callbacksRef.current = { onReady, onMessage, onDirectory };
  }, [onDirectory, onMessage, onReady]);

  useEffect(() => {
    const generation = ++generationRef.current;
    const pendingMessageIds = new Set<number>();
    let directoryPending = false;
    let accessCheckRequested = false;
    const source = new EventSource(liveHref);
    const isCurrent = () => generationRef.current === generation;

    const handleReady = () => {
      if (!isCurrent()) return;
      accessCheckRequested = false;
      setStatus("live");
      void Promise.resolve(callbacksRef.current.onReady(roomSlug)).catch(() => undefined);
    };
    const handleMessage = (raw: Event) => {
      if (!isCurrent() || !(raw instanceof MessageEvent)) return;
      const payload = parseChatLiveMessageData(String(raw.data));
      if (!payload || pendingMessageIds.has(payload.messageId)) return;
      pendingMessageIds.add(payload.messageId);
      void Promise.resolve(callbacksRef.current.onMessage(roomSlug, payload.messageId))
        .catch(() => undefined) // A fresh ready/online reconciliation recovers interrupted requests.
        .finally(() => {
          if (isCurrent()) pendingMessageIds.delete(payload.messageId);
        });
    };
    const handleDirectory = () => {
      if (!isCurrent() || directoryPending) return;
      directoryPending = true;
      void Promise.resolve(callbacksRef.current.onDirectory(roomSlug))
        .catch(() => undefined)
        .finally(() => {
          if (isCurrent()) directoryPending = false;
        });
    };

    source.addEventListener("ready", handleReady);
    source.addEventListener("message", handleMessage);
    source.addEventListener("directory", handleDirectory);
    source.onerror = () => {
      if (!isCurrent()) return;
      setStatus("reconnecting");
      if (!accessCheckRequested) {
        accessCheckRequested = true;
        handleDirectory();
      }
    };

    return () => {
      generationRef.current += 1;
      pendingMessageIds.clear();
      directoryPending = false;
      accessCheckRequested = false;
      source.close();
    };
  }, [roomSlug, liveHref, connectionEpoch]);

  const label = status === "live"
    ? "Live"
    : status === "connecting"
      ? "Connecting"
      : "Reconnecting";

  return (
    <span className={className} data-live-status={status} role="status" aria-live="polite">
      <span aria-hidden="true" />
      {label}
    </span>
  );
}
