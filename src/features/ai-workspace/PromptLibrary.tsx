import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  Copy,
  FlaskConical,
  Folder,
  Lock,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Modal } from "../../components/ui";
import { defineText } from "../../i18n";
import { describePromptError, type PromptPurpose, type PromptRecord } from "./workspace-hooks";

const text = defineText({
  vi: {
    title: "Thư viện prompt",
    createNew: "Tạo prompt mới",
    searchPlaceholder: "Tìm prompt…",
    clearSearch: "Xóa từ khóa",
    purposes: {
      GENERATE_RESOURCE: "Tạo học liệu",
      GENERATE_ASSESSMENT: "Tạo đề kiểm tra",
      DRAFT_LAB_CHALLENGE: "Thử thách phòng lab",
    } as Record<PromptPurpose, string>,
    systemTemplates: "Mẫu hệ thống",
    readOnly: "Chỉ đọc",
    archived: "Đã lưu trữ",
    labComingSoon: "Phòng lab (sắp có)",
    labComingSoonTooltip: "Tính năng soạn prompt cho phòng thí nghiệm mô phỏng sẽ sớm ra mắt.",
    emptyFolder: "Chưa có prompt nào",
    pinnedBadge: "Đã ghim",
    itemActions: (name: string) => `Tác vụ cho ${name}`,
    rename: "Đổi tên",
    pin: "Ghim",
    unpin: "Bỏ ghim",
    duplicate: "Nhân bản",
    archive: "Lưu trữ",
    restore: "Khôi phục",
    remove: "Xoá",
    confirmDeleteTitle: "Xoá prompt",
    confirmDeleteDesc: (name: string) => `Bạn có chắc muốn xoá vĩnh viễn prompt “${name}”? Thao tác này không thể hoàn tác.`,
    cancel: "Hủy",
    confirmDeleteBtn: "Xoá prompt",
    createModalTitle: "Tạo prompt mới",
    promptNameLabel: "Tên prompt",
    promptNamePlaceholder: "Ví dụ: Quiz ôn tập Định luật Ohm",
    purposeLabel: "Mục đích sử dụng",
    createBtn: "Tạo prompt",
    renameModalTitle: "Đổi tên prompt",
    saveName: "Lưu tên mới",
  },
  en: {
    title: "Prompt library",
    createNew: "New prompt",
    searchPlaceholder: "Search prompts…",
    clearSearch: "Clear search",
    purposes: {
      GENERATE_RESOURCE: "Learning resources",
      GENERATE_ASSESSMENT: "Assessments",
      DRAFT_LAB_CHALLENGE: "Lab challenges",
    } as Record<PromptPurpose, string>,
    systemTemplates: "System templates",
    readOnly: "Read-only",
    archived: "Archived",
    labComingSoon: "Lab (coming soon)",
    labComingSoonTooltip: "Prompt authoring for simulation labs is coming soon.",
    emptyFolder: "No prompts yet",
    pinnedBadge: "Pinned",
    itemActions: (name: string) => `Actions for ${name}`,
    rename: "Rename",
    pin: "Pin",
    unpin: "Unpin",
    duplicate: "Duplicate",
    archive: "Archive",
    restore: "Restore",
    remove: "Delete",
    confirmDeleteTitle: "Delete prompt",
    confirmDeleteDesc: (name: string) => `Are you sure you want to permanently delete “${name}”? This cannot be undone.`,
    cancel: "Cancel",
    confirmDeleteBtn: "Delete prompt",
    createModalTitle: "Create new prompt",
    promptNameLabel: "Prompt name",
    promptNamePlaceholder: "e.g. Ohm's Law review quiz",
    purposeLabel: "Purpose",
    createBtn: "Create prompt",
    renameModalTitle: "Rename prompt",
    saveName: "Save name",
  },
});

const PURPOSE_ORDER: PromptPurpose[] = [
  "GENERATE_RESOURCE",
  "GENERATE_ASSESSMENT",
  "DRAFT_LAB_CHALLENGE",
];

export interface PromptLibraryProps {
  prompts: PromptRecord[];
  systemTemplates: PromptRecord[];
  activePromptId: string | null;
  search: string;
  onSearchChange: (q: string) => void;
  onSelectPrompt: (prompt: PromptRecord) => void;
  /** Rejects with the API error (409 PROMPT_TITLE_TAKEN / PROMPT_LIMIT_REACHED) so the dialog stays open and says why. */
  onCreatePrompt: (input: { title: string; purpose: PromptPurpose }) => Promise<void> | void;
  onRenamePrompt: (id: string, title: string) => Promise<void> | void;
  onTogglePin: (id: string, pinned: boolean) => void;
  onDuplicatePrompt: (id: string) => void;
  onArchivePrompt: (id: string, archived: boolean) => void;
  onDeletePrompt: (id: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement>;
  createTriggerRef?: { current: (() => void) | null };
  onCloseDrawer?: () => void;
}

export function PromptLibrary({
  prompts,
  systemTemplates,
  activePromptId,
  search,
  onSearchChange,
  onSelectPrompt,
  onCreatePrompt,
  onRenamePrompt,
  onTogglePin,
  onDuplicatePrompt,
  onArchivePrompt,
  onDeletePrompt,
  searchInputRef,
  createTriggerRef,
  onCloseDrawer,
}: PromptLibraryProps) {
  const t = text();
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({
    GENERATE_RESOURCE: true,
    GENERATE_ASSESSMENT: true,
    DRAFT_LAB_CHALLENGE: true,
    SYSTEM: true,
    ARCHIVED: false,
  });
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PromptRecord | null>(null);
  const [renameTarget, setRenameTarget] = useState<PromptRecord | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newPurpose, setNewPurpose] = useState<PromptPurpose>("GENERATE_RESOURCE");
  const [formError, setFormError] = useState<string | null>(null);
  const [formPending, setFormPending] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (createTriggerRef) {
      createTriggerRef.current = () => {
        setFormError(null);
        setNewTitle("");
        setNewPurpose("GENERATE_RESOURCE");
        setCreateOpen(true);
      };
    }
  }, [createTriggerRef]);

  useEffect(() => {
    if (!menuOpenId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpenId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpenId(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpenId]);

  const query = search.trim().toLowerCase();

  const sortPrompts = (list: PromptRecord[]) =>
    [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });

  const activeByPurpose = useMemo(() => {
    const map: Record<PromptPurpose, PromptRecord[]> = {
      GENERATE_RESOURCE: [],
      GENERATE_ASSESSMENT: [],
      DRAFT_LAB_CHALLENGE: [],
    };
    for (const p of prompts) {
      if (p.archived) continue;
      if (query && !p.title.toLowerCase().includes(query) && !p.body.toLowerCase().includes(query)) continue;
      map[p.purpose].push(p);
    }
    for (const purpose of PURPOSE_ORDER) {
      map[purpose] = sortPrompts(map[purpose]);
    }
    return map;
  }, [prompts, query]);

  const archivedPrompts = useMemo(() => {
    return sortPrompts(
      prompts.filter(
        (p) =>
          p.archived &&
          (!query || p.title.toLowerCase().includes(query) || p.body.toLowerCase().includes(query)),
      ),
    );
  }, [prompts, query]);

  const filteredSystem = useMemo(() => {
    return systemTemplates.filter(
      (s) => !query || s.title.toLowerCase().includes(query) || (s.summary ?? "").toLowerCase().includes(query),
    );
  }, [systemTemplates, query]);

  const toggleFolder = (key: string) => {
    setOpenFolders((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelect = (item: PromptRecord) => {
    onSelectPrompt(item);
    onCloseDrawer?.();
  };

  const renderItem = (item: PromptRecord) => {
    const isActive = item.id === activePromptId;
    const isMenuOpen = menuOpenId === item.id;
    return (
      <div
        key={item.id}
        className={`aiw-lib-item${isActive ? " is-active" : ""}${item.isSystem ? " is-system" : ""}`}
        ref={isMenuOpen ? menuContainerRef : undefined}
      >
        <button
          type="button"
          className="aiw-lib-item-btn"
          onClick={() => handleSelect(item)}
          aria-current={isActive ? "true" : undefined}
          title={item.title}
        >
          <span className="aiw-lib-item-title">
            {item.pinned && <Pin size={13} className="aiw-pin-icon" aria-label={t.pinnedBadge} />}
            {item.isSystem && <Lock size={13} className="aiw-lock-icon" aria-hidden="true" />}
            <span className="aiw-lib-item-name">{item.title}</span>
          </span>
          {item.isSystem && <span className="aiw-lib-badge">{t.readOnly}</span>}
        </button>

        <button
          type="button"
          className="aiw-lib-more-btn"
          aria-label={t.itemActions(item.title)}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpenId((prev) => (prev === item.id ? null : item.id));
          }}
        >
          <MoreHorizontal size={15} aria-hidden="true" />
        </button>

        {isMenuOpen && (
          <div className="aiw-lib-menu" role="menu" aria-label={t.itemActions(item.title)}>
            {!item.isSystem && !item.archived && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="aiw-lib-menu-item"
                  onClick={() => {
                    setMenuOpenId(null);
                    setFormError(null);
                    setRenameTarget(item);
                    setRenameValue(item.title);
                  }}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>{t.rename}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="aiw-lib-menu-item"
                  onClick={() => {
                    setMenuOpenId(null);
                    onTogglePin(item.id, !item.pinned);
                  }}
                >
                  {item.pinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
                  <span>{item.pinned ? t.unpin : t.pin}</span>
                </button>
              </>
            )}
            <button
              type="button"
              role="menuitem"
              className="aiw-lib-menu-item"
              onClick={() => {
                setMenuOpenId(null);
                onDuplicatePrompt(item.id);
              }}
            >
              <Copy size={14} aria-hidden="true" />
              <span>{t.duplicate}</span>
            </button>
            {!item.isSystem && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="aiw-lib-menu-item"
                  onClick={() => {
                    setMenuOpenId(null);
                    onArchivePrompt(item.id, !item.archived);
                  }}
                >
                  {item.archived ? <ArchiveRestore size={14} aria-hidden="true" /> : <Archive size={14} aria-hidden="true" />}
                  <span>{item.archived ? t.restore : t.archive}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="aiw-lib-menu-item is-danger"
                  onClick={() => {
                    setMenuOpenId(null);
                    setDeleteTarget(item);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>{t.remove}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <nav className="aiw-library" aria-label={t.title}>
      <div className="aiw-lib-header">
        <h2 className="aiw-pane-title">{t.title}</h2>
        <button
          type="button"
          className="aiw-btn aiw-btn-primary aiw-btn-sm"
          onClick={() => {
            setFormError(null);
            setNewTitle("");
            setNewPurpose("GENERATE_RESOURCE");
            setCreateOpen(true);
          }}
          title={t.createNew}
        >
          <Plus size={15} aria-hidden="true" />
          <span>{t.createNew}</span>
        </button>
      </div>

      <div className="aiw-lib-search">
        <Search size={15} className="aiw-lib-search-icon" aria-hidden="true" />
        <input
          ref={searchInputRef}
          type="search"
          className="aiw-lib-search-input"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchPlaceholder}
        />
        {search && (
          <button
            type="button"
            className="aiw-lib-search-clear"
            onClick={() => onSearchChange("")}
            aria-label={t.clearSearch}
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="aiw-lib-folders">
        {PURPOSE_ORDER.map((purpose) => {
          const list = activeByPurpose[purpose];
          const isOpen = openFolders[purpose] ?? true;
          return (
            <div key={purpose} className="aiw-lib-folder">
              <button
                type="button"
                className="aiw-lib-folder-btn"
                onClick={() => toggleFolder(purpose)}
                aria-expanded={isOpen}
              >
                {isOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                <Folder size={15} aria-hidden="true" />
                <span className="aiw-lib-folder-label">{t.purposes[purpose]}</span>
                <span className="aiw-lib-folder-count">{list.length}</span>
              </button>
              {isOpen && (
                <div className="aiw-lib-list">
                  {list.length === 0 ? (
                    <p className="aiw-lib-empty">{t.emptyFolder}</p>
                  ) : (
                    list.map(renderItem)
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Mẫu hệ thống (read-only) */}
        <div className="aiw-lib-folder">
          <button
            type="button"
            className="aiw-lib-folder-btn"
            onClick={() => toggleFolder("SYSTEM")}
            aria-expanded={openFolders.SYSTEM}
          >
            {openFolders.SYSTEM ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
            <Sparkles size={15} aria-hidden="true" />
            <span className="aiw-lib-folder-label">{t.systemTemplates}</span>
            <span className="aiw-lib-folder-count">{filteredSystem.length}</span>
          </button>
          {openFolders.SYSTEM && (
            <div className="aiw-lib-list">
              {filteredSystem.length === 0 ? (
                <p className="aiw-lib-empty">{t.emptyFolder}</p>
              ) : (
                filteredSystem.map(renderItem)
              )}
            </div>
          )}
        </div>

        {/* Đã lưu trữ */}
        <div className="aiw-lib-folder">
          <button
            type="button"
            className="aiw-lib-folder-btn"
            onClick={() => toggleFolder("ARCHIVED")}
            aria-expanded={openFolders.ARCHIVED}
          >
            {openFolders.ARCHIVED ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
            <Archive size={15} aria-hidden="true" />
            <span className="aiw-lib-folder-label">{t.archived}</span>
            <span className="aiw-lib-folder-count">{archivedPrompts.length}</span>
          </button>
          {openFolders.ARCHIVED && (
            <div className="aiw-lib-list">
              {archivedPrompts.length === 0 ? (
                <p className="aiw-lib-empty">{t.emptyFolder}</p>
              ) : (
                archivedPrompts.map(renderItem)
              )}
            </div>
          )}
        </div>

        {/* Phòng lab (sắp có) - disabled with tooltip */}
        <div className="aiw-lib-folder">
          <button
            type="button"
            className="aiw-lib-folder-btn is-disabled"
            disabled
            aria-disabled="true"
            title={t.labComingSoonTooltip}
          >
            <ChevronRight size={15} aria-hidden="true" />
            <FlaskConical size={15} aria-hidden="true" />
            <span className="aiw-lib-folder-label">{t.labComingSoon}</span>
          </button>
        </div>
      </div>

      {createOpen && (
        <Modal title={t.createModalTitle} onClose={() => setCreateOpen(false)}>
          <form
            className="aiw-modal-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newTitle.trim() || formPending) return;
              setFormPending(true);
              setFormError(null);
              try {
                await onCreatePrompt({ title: newTitle.trim(), purpose: newPurpose });
                setCreateOpen(false);
              } catch (error) {
                setFormError(describePromptError(error)?.message ?? null);
              } finally {
                setFormPending(false);
              }
            }}
          >
            <label className="aiw-field">
              <span>{t.promptNameLabel}</span>
              <input
                autoFocus
                type="text"
                required
                maxLength={120}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t.promptNamePlaceholder}
              />
            </label>
            <label className="aiw-field">
              <span>{t.purposeLabel}</span>
              <select
                value={newPurpose}
                onChange={(e) => setNewPurpose(e.target.value as PromptPurpose)}
              >
                {PURPOSE_ORDER.map((purpose) => (
                  <option key={purpose} value={purpose}>
                    {t.purposes[purpose]}
                  </option>
                ))}
              </select>
            </label>
            {formError && (
              <div className="aiw-notice is-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <div className="aiw-modal-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary" onClick={() => setCreateOpen(false)}>
                {t.cancel}
              </button>
              <button type="submit" className="aiw-btn aiw-btn-primary" disabled={formPending}>
                {t.createBtn}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {renameTarget && (
        <Modal title={t.renameModalTitle} onClose={() => setRenameTarget(null)}>
          <form
            className="aiw-modal-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!renameValue.trim() || formPending) return;
              setFormPending(true);
              setFormError(null);
              try {
                await onRenamePrompt(renameTarget.id, renameValue.trim());
                setRenameTarget(null);
              } catch (error) {
                setFormError(describePromptError(error)?.message ?? null);
              } finally {
                setFormPending(false);
              }
            }}
          >
            <label className="aiw-field">
              <span>{t.promptNameLabel}</span>
              <input
                autoFocus
                type="text"
                required
                maxLength={120}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
              />
            </label>
            {formError && (
              <div className="aiw-notice is-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <div className="aiw-modal-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary" onClick={() => setRenameTarget(null)}>
                {t.cancel}
              </button>
              <button type="submit" className="aiw-btn aiw-btn-primary" disabled={formPending}>
                {t.saveName}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <Modal title={t.confirmDeleteTitle} onClose={() => setDeleteTarget(null)}>
          <div className="aiw-modal-form">
            <p className="aiw-modal-desc">{t.confirmDeleteDesc(deleteTarget.title)}</p>
            <div className="aiw-modal-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary" onClick={() => setDeleteTarget(null)}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="aiw-btn aiw-btn-danger"
                onClick={() => {
                  onDeletePrompt(deleteTarget.id);
                  setDeleteTarget(null);
                }}
              >
                {t.confirmDeleteBtn}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </nav>
  );
}
