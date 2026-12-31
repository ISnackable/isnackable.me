import { useEffect, useRef, useState } from "react";

import type { FilesMessages } from "@repo/internationalization/dictionaries";

import { filesErrorCode } from "../contracts/errors";
import type { ArchiveItem } from "./archive";

export interface ArchiveAction {
  readonly busy: boolean;
  readonly start: (items: readonly ArchiveItem[]) => void;
}

function saveArchive(blob: Blob, filename: string) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);

  link.href = url;
  link.download = filename;
  link.click();
  // Give the browser time to begin reading the blob before releasing it.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function useArchive(messages: FilesMessages, limits: string) {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => active.current?.abort(), []);

  async function start(items: readonly ArchiveItem[]) {
    if (active.current) {
      return;
    }

    const controller = new AbortController();

    active.current = controller;
    setBusy(true);
    setError("");

    try {
      const { createArchive } = await import("./archive");
      const { blob, filename } = await createArchive(items, controller.signal);

      controller.signal.throwIfAborted();
      saveArchive(blob, filename);
    } catch (error_) {
      if (!controller.signal.aborted) {
        const code = filesErrorCode(error_);

        if (code === "archive-limit") {
          setError(limits);
        } else if (code === "rate-limited") {
          setError(messages.rateLimited);
        } else {
          setError(messages.archiveError);
        }
      }
    } finally {
      active.current = null;
      setBusy(false);
    }
  }

  return { busy, cancel: () => active.current?.abort(), error, start };
}
