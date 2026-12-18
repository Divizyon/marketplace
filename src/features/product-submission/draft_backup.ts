import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { isUuid } from "./team-schemas";
import type { DraftVersion, ProductDraft, SaveDraftState } from "./types";

const text_fields = [
  "name",
  "summary",
  "description",
  "category",
  "source",
  "slug",
  "partner_id",
  "maturity",
  "support_email",
] as const satisfies readonly (keyof ProductDraft)[];

export type DraftBackup = {
  product_id: string;
  from_new: boolean;
  base_updated_at: string | null;
  saved_at: number;
  /** Eski biçim: artık yazılmaz, okunurken yedek sayılmaz (yönlendirme kaydı ayrı anahtardadır). */
  navigation_only?: boolean;
  values: ProductDraft;
};

type BackupEntry = { key: string; raw: string; backup: DraftBackup };

function backup_prefix(owner_id: string) {
  return `marketplace:draft:v1:${owner_id}:`;
}

function parse_backup(raw: string): DraftBackup | undefined {
  try {
    const backup = JSON.parse(raw) as Partial<DraftBackup> | null;
    const values = backup?.values as
      | (Partial<ProductDraft> & { platform?: string | null })
      | undefined;
    const platforms = Array.isArray(values?.platforms)
      ? values.platforms
      : values?.platforms === undefined &&
          (values?.platform === null || typeof values?.platform === "string")
        ? values.platform
          ? [values.platform]
          : []
        : null;
    if (
      !backup ||
      typeof backup.product_id !== "string" ||
      !isUuid(backup.product_id) ||
      typeof backup.from_new !== "boolean" ||
      !Number.isFinite(backup.saved_at) ||
      (backup.base_updated_at !== null &&
        (typeof backup.base_updated_at !== "string" ||
          !Number.isFinite(Date.parse(backup.base_updated_at)))) ||
      (backup.navigation_only !== undefined && typeof backup.navigation_only !== "boolean") ||
      !values ||
      !text_fields.every((field) => values[field] === null || typeof values[field] === "string") ||
      !platforms ||
      !platforms.every((value) => typeof value === "string") ||
      // sprint_id (T-001) eski yedeklerde yok; yoksa null sayılır.
      (values.sprint_id !== undefined &&
        values.sprint_id !== null &&
        !(Number.isSafeInteger(values.sprint_id) && values.sprint_id > 0)) ||
      !Array.isArray(values.technologies) ||
      !values.technologies.every((value) => typeof value === "string")
    )
      return;
    const normalized: ProductDraft = {
      name: values.name ?? null,
      summary: values.summary ?? null,
      description: values.description ?? null,
      category: values.category ?? null,
      platforms,
      source: values.source ?? null,
      slug: values.slug ?? null,
      partner_id: values.partner_id ?? null,
      sprint_id: values.sprint_id ?? null,
      technologies: values.technologies,
      maturity: values.maturity ?? null,
      support_email: values.support_email ?? null,
    };
    return { ...backup, values: normalized } as DraftBackup;
  } catch {
    return;
  }
}

export function read_draft_backup(owner_id: string, product_id?: string) {
  try {
    const storage = window.localStorage;
    const prefix = backup_prefix(owner_id);
    const scope = product_id ? `${prefix}${product_id}:` : prefix;
    let latest: BackupEntry | undefined;
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(scope)) continue;
      const raw = storage.getItem(key);
      if (!raw) continue;
      const backup = parse_backup(raw);
      if (!backup || backup.navigation_only) continue;
      if (!key.startsWith(`${prefix}${backup.product_id}:`)) continue;
      if (product_id ? backup.product_id !== product_id : !backup.from_new) continue;
      if (!latest || backup.saved_at >= latest.backup.saved_at) latest = { key, raw, backup };
    }
    return latest;
  } catch {
    return;
  }
}

export function write_draft_backup(owner_id: string, editor_id: string, backup: DraftBackup) {
  try {
    const key = `${backup_prefix(owner_id)}${backup.product_id}:${editor_id}`;
    const raw = JSON.stringify(backup);
    window.localStorage.setItem(key, raw);
    return { key, raw, backup };
  } catch {
    return;
  }
}

export function remove_draft_backup(entry?: BackupEntry) {
  if (!entry) return;
  try {
    const storage = window.localStorage;
    if (storage.getItem(entry.key) === entry.raw) storage.removeItem(entry.key);
  } catch {
    // Depolamaya erişilemediğinde form ve sunucu kaydı çalışmaya devam eder.
  }
}

/**
 * İlk kayıttan sonra /products/new'in aynı ürüne devam etmesi için tek kullanımlık kayıt. Gerçek
 * yedekten ayrı anahtardadır: başka bir sekmenin kaydedilmemiş yedeğini gizleyemez.
 */
type NavEntry = { product_id: string; saved_at: number };

function nav_prefix(owner_id: string) {
  return `marketplace:draft-nav:v1:${owner_id}:`;
}

export function write_draft_nav(owner_id: string, product_id: string) {
  try {
    const entry: NavEntry = { product_id, saved_at: Date.now() };
    window.localStorage.setItem(`${nav_prefix(owner_id)}${product_id}`, JSON.stringify(entry));
  } catch {
    // Depolamaya erişilemediğinde form ve sunucu kaydı çalışmaya devam eder.
  }
}

export function read_draft_nav(owner_id: string): NavEntry | undefined {
  try {
    const storage = window.localStorage;
    const prefix = nav_prefix(owner_id);
    let latest: NavEntry | undefined;
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(prefix)) continue;
      try {
        const entry = JSON.parse(storage.getItem(key) ?? "") as Partial<NavEntry> | null;
        if (
          typeof entry?.product_id !== "string" ||
          !isUuid(entry.product_id) ||
          key !== `${prefix}${entry.product_id}` ||
          !Number.isFinite(entry.saved_at)
        )
          continue;
        if (!latest || entry.saved_at! >= latest.saved_at) {
          latest = { product_id: entry.product_id, saved_at: entry.saved_at! };
        }
      } catch {
        continue;
      }
    }
    return latest;
  } catch {
    return;
  }
}

export function remove_draft_nav(owner_id: string, product_id: string) {
  try {
    window.localStorage.removeItem(`${nav_prefix(owner_id)}${product_id}`);
  } catch {
    // Depolamaya erişilemediğinde form ve sunucu kaydı çalışmaya devam eder.
  }
}

function draft_values(data: FormData): ProductDraft {
  const text = Object.fromEntries(
    text_fields.map((name) => {
      const value = data.get(name);
      return [name, typeof value === "string" ? value : null];
    }),
  ) as Omit<ProductDraft, "platforms" | "technologies" | "sprint_id">;
  const sprint = data.get("sprint_id");
  const sprint_id =
    typeof sprint === "string" && /^[1-9][0-9]{0,15}$/.test(sprint) ? Number(sprint) : null;
  return {
    ...text,
    platforms: data
      .getAll("platforms")
      .filter((value): value is string => typeof value === "string"),
    sprint_id: Number.isSafeInteger(sprint_id) ? sprint_id : null,
    technologies: data
      .getAll("technologies")
      .filter((value): value is string => typeof value === "string"),
  };
}

type RecoveryOptions = {
  owner_id?: string;
  initial_product_id: string;
  initial?: { values: ProductDraft; updatedAt: string };
  save_state: SaveDraftState;
  dirty: boolean;
  apply_values: (values: ProductDraft) => void;
  reset_draft: (version: DraftVersion | undefined, dirty: boolean) => void;
  on_version?: (version: DraftVersion) => void;
};

export function useDraftRecovery({
  owner_id,
  initial_product_id,
  initial,
  save_state,
  dirty,
  apply_values,
  reset_draft,
  on_version,
}: RecoveryOptions) {
  const [product_id, set_product_id] = useState(initial_product_id);
  const [restored, set_restored] = useState(false);
  const [continue_at, set_continue_at] = useState<string>();
  // Yerelden bulunan hedef sunucuda doğrulanır; ilk kaydın kendi yönlendirmesi doğrulanmaz.
  const [verify_continue, set_verify_continue] = useState(false);
  const [pending_backup, set_pending_backup] = useState<BackupEntry>();
  // Hedefi düzenlenemeyen ürünün kaydedilmemiş yedeği: kullanıcı karar verene dek silinmez.
  const [orphan_backup, set_orphan_backup] = useState<BackupEntry>();
  const entries = useRef<{ editor_id?: string; own?: BackupEntry; recovered?: BackupEntry }>({});
  const last_values = useRef<ProductDraft | undefined>(undefined);
  const base_updated_at = useRef(initial?.updatedAt ?? null);
  const selection =
    pending_backup && initial
      ? { values: initial.values, version: { id: product_id, updated_at: initial.updatedAt } }
      : dirty
        ? save_state.server_draft
        : undefined;

  function restore(values: ProductDraft, version?: DraftVersion) {
    apply_values(values);
    last_values.current = values;
    reset_draft(version, true);
    set_restored(true);
  }

  const restore_at_start = useEffectEvent(() => {
    if (!owner_id) return;
    // Hedef düzenleme ekranı açıldı: yönlendirme kaydı tek kullanımlıktır.
    if (initial) remove_draft_nav(owner_id, initial_product_id);
    const entry = read_draft_backup(owner_id, initial ? initial_product_id : undefined);
    const nav = initial ? undefined : read_draft_nav(owner_id);
    if (nav && (!entry || nav.saved_at >= entry.backup.saved_at)) {
      set_continue_at(nav.product_id);
      set_verify_continue(true);
      return;
    }
    if (!entry) return;
    entries.current.recovered = entry;
    const { backup } = entry;
    if (!initial && backup.base_updated_at) {
      set_continue_at(backup.product_id);
      set_verify_continue(true);
      return;
    }
    if (initial && backup.base_updated_at !== initial.updatedAt) {
      set_pending_backup(entry);
      return;
    }
    set_product_id(backup.product_id);
    restore(
      backup.values,
      initial ? { id: backup.product_id, updated_at: initial.updatedAt } : undefined,
    );
    if (initial && backup.from_new) persist(backup.values);
  });

  useLayoutEffect(() => {
    if (!owner_id) return;
    // localStorage istemcide, ilk form ağacı bağlandıktan sonra okunur.
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) restore_at_start();
    });
    return () => {
      mounted = false;
    };
  }, [owner_id]);

  function persist(values: ProductDraft) {
    if (!owner_id) return;
    const current = entries.current;
    current.editor_id ??= crypto.randomUUID();
    const entry = write_draft_backup(owner_id, current.editor_id, {
      product_id,
      from_new: !initial,
      base_updated_at: base_updated_at.current,
      saved_at: Date.now(),
      values,
    });
    if (!entry) return;
    remove_draft_backup(current.recovered);
    current.own = entry;
    current.recovered = undefined;
    return entry;
  }

  function record_edit(data: FormData) {
    if (!owner_id || selection) return;
    const values = draft_values(data);
    last_values.current = values;
    persist(values);
  }

  function clear_backup() {
    const current = entries.current;
    remove_draft_backup(current.own);
    remove_draft_backup(current.recovered);
    current.own = undefined;
    current.recovered = undefined;
  }

  function reconcile_save(version: DraftVersion, unsaved: boolean, form: HTMLFormElement) {
    if (!owner_id) return;
    base_updated_at.current = version.updated_at;
    if (!unsaved) {
      set_restored(false);
      if (!initial) {
        // Geçişten önce yenileme olursa /products/new aynı ürüne devam eder.
        clear_backup();
        write_draft_nav(owner_id, version.id);
        set_continue_at(version.id);
      } else clear_backup();
      return;
    }
    if (persist(draft_values(new FormData(form))) && !initial) set_continue_at(version.id);
  }

  // Hedef düzenlenemiyor: yalnız yönlendirme kaydı silinir, form boş açılır, eski adrese dönülmez.
  // Gerçek yedek silinmez; kullanıcı aktarma ya da vazgeçme kararını verene dek ayrı tutulur.
  function drop_continue() {
    if (owner_id && continue_at) {
      remove_draft_nav(owner_id, continue_at);
      const orphan = entries.current.recovered ?? read_draft_backup(owner_id, continue_at);
      if (orphan) set_orphan_backup(orphan);
    }
    entries.current.recovered = undefined;
    set_continue_at(undefined);
    set_verify_continue(false);
  }

  function adopt_orphan() {
    if (!orphan_backup) return;
    const { values } = orphan_backup.backup;
    restore(values);
    // Yeni kayıt yazılamazsa eski yedek korunur.
    if (!persist(values)) return;
    remove_draft_backup(orphan_backup);
    set_orphan_backup(undefined);
  }

  function discard_orphan() {
    remove_draft_backup(orphan_backup);
    set_orphan_backup(undefined);
  }

  function choose_local() {
    if (!selection) return;
    const values = pending_backup?.backup.values ?? last_values.current;
    if (!values) return;
    base_updated_at.current = selection.version.updated_at;
    set_pending_backup(undefined);
    restore(values, selection.version);
    persist(values);
    on_version?.(selection.version);
  }

  function choose_server() {
    if (!selection) return;
    base_updated_at.current = selection.version.updated_at;
    clear_backup();
    if (!initial && owner_id) write_draft_nav(owner_id, selection.version.id);
    set_pending_backup(undefined);
    set_restored(false);
    apply_values(selection.values);
    last_values.current = selection.values;
    reset_draft(selection.version, false);
    on_version?.(selection.version);
    if (!initial) set_continue_at(selection.version.id);
  }

  return {
    product_id,
    restored,
    continue_at,
    verify_continue,
    drop_continue,
    orphan_backup: Boolean(orphan_backup),
    adopt_orphan,
    discard_orphan,
    selection,
    record_edit,
    reconcile_save,
    choose_local,
    choose_server,
  };
}
