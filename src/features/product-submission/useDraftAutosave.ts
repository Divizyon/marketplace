import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { DRAFT_VERSION_FIELDS } from "./schemas";
import type { DraftVersion, SaveDraftState } from "./types";

const SAVE_DELAY = 3000;
const NETWORK_ERROR = "Taslak kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.";
const SAVE_ERROR = "Taslak şu an kaydedilemedi. Lütfen tekrar deneyin.";

type Trigger = "manual" | "automatic" | "retry" | "online";
type SaveDraft = (prev: SaveDraftState, data: FormData) => Promise<SaveDraftState>;
/** `manual`: istek kullanıcının "Taslak Kaydet"iyle başladı; tekrar denemesinde de alan hataları görünür. */
type Attempt = { data: FormData; edits: number; manual: boolean };

type Queue = {
  active: boolean;
  mounted: boolean;
  edits: number;
  next: "manual" | "automatic" | null;
  timer: ReturnType<typeof setTimeout> | null;
  paused: boolean;
  retry: { attempt: Attempt; onOnline: boolean } | null;
  result: SaveDraftState;
};

function clearTimer(queue: Queue) {
  if (queue.timer === null) return;
  clearTimeout(queue.timer);
  queue.timer = null;
}

export function isNetworkError(error: unknown) {
  return (
    !navigator.onLine ||
    (error instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(error.message))
  );
}

function captureAttempt(form: HTMLFormElement, queue: Queue, manual: boolean): Attempt {
  const data = new FormData(form);
  const { product } = queue.result;
  if (product) {
    data.set(DRAFT_VERSION_FIELDS.id, product.id);
    data.set(DRAFT_VERSION_FIELDS.updatedAt, product.updated_at);
  }
  return { data, edits: queue.edits, manual };
}

/** Elle ve otomatik taslak kayıtları aynı sırayı ve sunucunun döndürdüğü sürümü paylaşır. */
export function useDraftAutosave({
  automatic,
  save,
  saveBlocked = false,
  on_saved,
}: {
  automatic: boolean;
  save: SaveDraft;
  saveBlocked?: boolean;
  on_saved?: (version: DraftVersion, unsaved: boolean, form: HTMLFormElement) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const blocked = useRef(saveBlocked);
  useLayoutEffect(() => {
    blocked.current = saveBlocked;
  }, [saveBlocked]);
  const queueRef = useRef<Queue>({
    active: false,
    mounted: true,
    edits: 0,
    next: null,
    timer: null,
    paused: false,
    retry: null,
    result: {},
  });
  const [state, setState] = useState<SaveDraftState>({});
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [retryAvailable, setRetryAvailable] = useState(false);

  function networkFailed(queue: Queue, trigger: Trigger, attempt: Attempt) {
    queue.retry = { attempt, onOnline: trigger !== "online" };
    setRetryAvailable(true);
    setState({ product: queue.result.product, error: NETWORK_ERROR });
  }

  async function run(trigger: Trigger) {
    const queue = queueRef.current;
    const form = formRef.current;
    if (!queue.mounted || !form) return;
    if (blocked.current) {
      if (trigger === "manual") queue.next = "manual";
      else if (trigger === "automatic" && !queue.paused && !queue.retry) queue.next ??= "automatic";
      return;
    }
    if (queue.active) {
      if (trigger === "manual") queue.next = "manual";
      return;
    }
    if (trigger === "manual") queue.paused = false;
    // İlk yazma gerçekleşmiş, yanıtı kaybolmuş olabilir. Aynı id ile önce aynı alanları dene.
    const interrupted = queue.retry?.attempt;
    const replayFirstSave =
      trigger === "manual" && interrupted?.data.get(DRAFT_VERSION_FIELDS.updatedAt) === "";
    const attempt =
      trigger === "online" || trigger === "retry" || replayFirstSave
        ? interrupted
        : captureAttempt(form, queue, trigger === "manual");
    if (!attempt) return;
    // Adsız yeni ürün otomatik kayıtla oluşmaz; elle kayıt eksik alanla da kaydeder (AC-1.1.1-05).
    if (
      trigger === "automatic" &&
      attempt.data.get(DRAFT_VERSION_FIELDS.updatedAt) === "" &&
      !String(attempt.data.get("name") ?? "").trim()
    ) {
      return;
    }
    if (!navigator.onLine) {
      networkFailed(queue, trigger, attempt);
      return;
    }

    const { product } = queue.result;
    queue.active = true;
    queue.retry = null;
    setPending(true);
    setRetryAvailable(false);

    try {
      const result = await save(queue.result, attempt.data);
      if (!queue.mounted) return;
      queue.result = { ...result, product: result.product ?? product };
      if (result.kind === "session_expired" || result.server_draft) {
        clearTimer(queue);
        queue.next = null;
        queue.paused = true;
        setState(queue.result);
        return;
      }
      if (result.success) {
        const unsaved = attempt.edits !== queue.edits;
        if (!unsaved) setDirty(false);
        else if (replayFirstSave) queue.next = "manual";
        else if (automatic) queue.next ??= "automatic";
        if (result.product) on_saved?.(result.product, unsaved, form);
      }
      // saveDraft henüz çakışmayı ayrı bir kodla belirtmiyor. Alan dışı sunucu hatası
      // gelince otomatik kayıt, bir sonraki elle kayda kadar bekler.
      if (result.error) queue.paused = true;
      // Alan hataları kullanıcının başlattığı kayıtta görünür: elle kayıt, "Tekrar dene" ve elle
      // başlayıp bağlantı dönünce yinelenen istek. Arka plan kaydı yazarken alanı kırmızıya boyamaz.
      const showFieldErrors = trigger === "manual" || trigger === "retry" || attempt.manual;
      setState(showFieldErrors ? queue.result : { ...queue.result, fieldErrors: undefined });
    } catch (error) {
      if (!queue.mounted) return;
      if (isNetworkError(error)) networkFailed(queue, trigger, attempt);
      else {
        queue.paused = true;
        setState({ product, error: SAVE_ERROR });
      }
    } finally {
      queue.active = false;
      const next = queue.next;
      queue.next = null;
      if (queue.mounted) {
        setPending(false);
        if (next === "manual" || (next && !queue.paused && !queue.retry)) {
          void run(next);
        }
      }
    }
  }

  const retryOnReconnect = useEffectEvent(() => {
    const queue = queueRef.current;
    if (queue.retry?.onOnline && navigator.onLine) void run("online");
  });

  useEffect(() => {
    const queue = queueRef.current;
    queue.mounted = true;
    const reconnect = () => retryOnReconnect();
    window.addEventListener("online", reconnect);
    return () => {
      queue.mounted = false;
      clearTimer(queue);
      window.removeEventListener("online", reconnect);
    };
  }, []);

  const resumeSave = useEffectEvent(() => {
    const queue = queueRef.current;
    if (queue.active) return;
    if (queue.next === "manual") {
      queue.next = null;
      void run("manual");
      return;
    }
    if (queue.next === "automatic" && !queue.paused && !queue.retry) {
      queue.next = null;
      clearTimer(queue);
      void run("automatic");
      return;
    }
    retryOnReconnect();
  });

  useEffect(() => {
    if (!saveBlocked) resumeSave();
  }, [saveBlocked]);

  function markEdited() {
    const queue = queueRef.current;
    queue.edits++;
    setDirty(true);
    if (!automatic || queue.paused || queue.retry) return;
    if (queue.active) {
      queue.next ??= "automatic";
      return;
    }
    clearTimer(queue);
    queue.timer = setTimeout(() => {
      queue.timer = null;
      void run("automatic");
    }, SAVE_DELAY);
  }

  function submit() {
    clearTimer(queueRef.current);
    void run("manual");
  }

  function reset_draft(product: DraftVersion | undefined, unsaved: boolean) {
    const queue = queueRef.current;
    clearTimer(queue);
    queue.next = null;
    queue.retry = null;
    // Sunucudaki taslağın üzerine elle kayda kadar yazılmaz (AC-1.6.1-05). Henüz sunucuda olmayan
    // üründe korunacak kayıt yoktur; duraksarsa ilk taslak hiç oluşmaz (T-165).
    queue.paused = unsaved && product !== undefined;
    queue.result = { product };
    setRetryAvailable(false);
    setDirty(unsaved);
    setState(queue.result);
  }

  return {
    formRef,
    state,
    pending,
    dirty,
    retryAvailable,
    markEdited,
    submit,
    reset_draft,
    retry: () => void run("retry"),
  };
}
