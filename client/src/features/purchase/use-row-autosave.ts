import type { ItemPatchInput, PurchaseItemDto } from "@ricportal/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../lib/api";

export const AUTOSAVE_DELAY_MS = 600;

// J3(d): a network or server failure is tried again after these waits; then
// the row waits for Retry, or for the connection to come back.
export const RETRY_DELAYS_MS = [2000, 4000, 8000] as const;

export type RowField = "description" | "unit" | "quantity" | "unitCost";
export type RowValues = Record<RowField, string>;
export type RowSave = (patch: ItemPatchInput) => Promise<PurchaseItemDto>;
export type RowState = "idle" | "saving" | "saved" | "failed" | "conflict";

function toValues(item: PurchaseItemDto): RowValues {
  return {
    description: item.description,
    unit: item.unit ?? "",
    quantity: item.quantity ?? "",
    unitCost: item.unitCost ?? "",
  };
}

const GENERIC_FAILURE = "Could not save. Please try again.";

// No answer, or the server failed: the same edit may work later. A 4xx means
// the edit itself was refused, so trying it again would fail the same way.
function isTransient(error: unknown): boolean {
  return (
    !(error instanceof ApiError) || error.status === 0 || error.status >= 500
  );
}

// Auto-save for one row (phase 5): 600 ms after the last keystroke or on blur;
// one request in flight, and a newer edit waits; the version is sent and updated
// from each response; on 409 the row refreshes with the latest data.
export function useRowAutosave(options: {
  item: PurchaseItemDto;
  save: RowSave;
  onSaved: () => void;
  onStale: () => void;
}) {
  const { item } = options;
  const [values, setValues] = useState<RowValues>(() => toValues(item));
  const [state, setState] = useState<RowState>("idle");
  const [message, setMessage] = useState<string | null>(null);
  // True while a failed save will be tried again without a click.
  const [autoRetry, setAutoRetry] = useState(false);

  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const version = useRef(item.version);
  const pending = useRef<Partial<RowValues>>({});
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempts = useRef(0);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (retryTimer.current !== null) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
  }, []);

  // Holds the latest flush, so a finished save can start the waiting one.
  const flushNext = useRef<() => void>(() => undefined);

  const flush = useCallback(() => {
    clearTimer();
    if (inFlight.current || Object.keys(pending.current).length === 0) {
      return;
    }
    const patch = pending.current;
    pending.current = {};
    inFlight.current = true;
    setState("saving");
    setMessage(null);
    setAutoRetry(false);
    latest.current.save({ version: version.current, ...patch }).then(
      (saved) => {
        inFlight.current = false;
        attempts.current = 0;
        version.current = saved.version;
        latest.current.onSaved();
        if (Object.keys(pending.current).length > 0) {
          flushNext.current();
        } else {
          setState("saved");
        }
      },
      (error: unknown) => {
        inFlight.current = false;
        if (error instanceof ApiError && error.status === 409) {
          // Someone else changed it, or the day was locked: drop our edit.
          pending.current = {};
          setState("conflict");
          setMessage(error.message);
          latest.current.onStale();
          return;
        }
        // Keep the edit, so Retry sends it again.
        pending.current = { ...patch, ...pending.current };
        const delay = isTransient(error)
          ? RETRY_DELAYS_MS[attempts.current]
          : undefined;
        if (delay !== undefined) {
          attempts.current += 1;
          retryTimer.current = setTimeout(() => {
            retryTimer.current = null;
            flushNext.current();
          }, delay);
        }
        setAutoRetry(delay !== undefined);
        setState("failed");
        setMessage(
          error instanceof ApiError
            ? (error.details[0]?.message ?? error.message)
            : GENERIC_FAILURE,
        );
      },
    );
  }, [clearTimer]);

  useEffect(() => {
    flushNext.current = flush;
  }, [flush]);

  const setField = useCallback(
    (field: RowField, value: string) => {
      setValues((current) => ({ ...current, [field]: value }));
      pending.current = { ...pending.current, [field]: value };
      clearTimer();
      timer.current = setTimeout(flush, AUTOSAVE_DELAY_MS);
    },
    [clearTimer, flush],
  );

  // A newer row from the server (a refresh or another editor) replaces what is
  // shown, unless this row still has edits of its own.
  useEffect(() => {
    if (
      item.version > version.current &&
      !inFlight.current &&
      Object.keys(pending.current).length === 0
    ) {
      version.current = item.version;
      setValues(toValues(item));
    }
  }, [item]);

  useEffect(() => clearTimer, [clearTimer]);

  // A click on Retry starts the waits again from the first one.
  const retry = useCallback(() => {
    attempts.current = 0;
    flush();
  }, [flush]);

  // When the connection comes back, a failed row is sent again at once.
  useEffect(() => {
    function backOnline() {
      if (!inFlight.current && Object.keys(pending.current).length > 0) {
        retry();
      }
    }
    window.addEventListener("online", backOnline);
    return () => {
      window.removeEventListener("online", backOnline);
    };
  }, [retry]);

  // Leaving the page with unsaved rows shows a warning.
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (inFlight.current || Object.keys(pending.current).length > 0) {
        event.preventDefault();
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, []);

  return { values, state, message, autoRetry, setField, flush, retry };
}
