import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CheckCircle2,
  Copy,
  Edit3,
  Lock,
  Plus,
  Search,
  Shield,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  studioFetch,
} from "@meetstack/ui";
import type {
  PermissionDescriptor,
  RoleRecord,
  SystemRoleSlug,
} from "@meetstack/contracts";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import {
  AuthenticationGate,
  requestGlobalLogin,
} from "../AuthenticationGate.js";
import { PermissionMatrixView } from "./PermissionMatrixView.js";
import { RoleEditorView, type RoleTemplateOption } from "./RoleEditorView.js";
import { SettingsPagination } from "./SettingsPrimitives.js";

const NATIVE_ROLE_LABELS: Record<SystemRoleSlug, string> = {
  admin: "Administrador",
  organizer: "Organizador",
  host: "Apresentador",
  moderator: "Moderador",
  viewer: "Visualizador",
};

function friendlyRoleName(role: RoleRecord): string {
  return role.isSystem
    ? (NATIVE_ROLE_LABELS[role.slug as SystemRoleSlug] ?? role.displayName)
    : role.displayName;
}

export function RolesAdminPanel({
  subMode = "list",
  selectedRoleId = null,
  onNavigatePath,
}: {
  subMode?: "list" | "create" | "view" | "edit";
  selectedRoleId?: string | null;
  onNavigatePath?: (path: string) => void;
} = {}) {
  const { t } = useTranslation(["settings", "common"]);
  const { authUser, hasPermission } = useCapabilities();

  const canReadRoles = hasPermission("roles.read");
  const canManageRoles = hasPermission("roles.manage");

  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [permissions, setPermissions] = useState<PermissionDescriptor[]>([]);
  const [templates, setTemplates] = useState<RoleTemplateOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<number | null>(null);
  const [tab, setTab] = useState<"roles" | "matrix">("roles");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editorMode, setEditorMode] = useState<"none" | "create" | RoleRecord>(
    "none",
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  // Duplicate Dialog
  const [dupSource, setDupSource] = useState<RoleRecord | null>(null);
  const [dupName, setDupName] = useState("");
  const [dupSlug, setDupSlug] = useState("");
  const [duplicating, setDuplicating] = useState(false);

  const loadData = useCallback(async () => {
    if (!authUser || !canReadRoles) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorCode(null);
    try {
      const [rolesRes, permsRes, tplRes] = await Promise.all([
        fetch("/api/admin/roles", { credentials: "include" }),
        fetch("/api/admin/permissions", { credentials: "include" }),
        fetch("/api/admin/role-templates", { credentials: "include" }),
      ]);
      if (!rolesRes.ok) {
        setErrorCode(rolesRes.status);
        setLoading(false);
        return;
      }
      const rolesData = (await rolesRes.json()) as { roles: RoleRecord[] };
      setRoles(rolesData.roles ?? []);
      if (permsRes.ok) {
        const permsData = (await permsRes.json()) as {
          permissions: PermissionDescriptor[];
        };
        setPermissions(permsData.permissions ?? []);
      }
      if (tplRes.ok) {
        const tplData = (await tplRes.json()) as {
          templates: RoleTemplateOption[];
        };
        setTemplates(tplData.templates ?? []);
      }
    } catch {
      setErrorCode(500);
    } finally {
      setLoading(false);
    }
  }, [authUser, canReadRoles]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.displayName.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        (r.description ?? "").toLowerCase().includes(q),
    );
  }, [roles, search]);

  const totalPages = Math.max(1, Math.ceil(filteredRoles.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRoles = useMemo(
    () => filteredRoles.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRoles, safePage, pageSize],
  );

  if (!authUser) {
    return (
      <AuthenticationGate
        title={t("settings:roles.authTitle", "Entre para gerenciar perfis")}
        description={t(
          "settings:roles.authDesc",
          "É necessário autenticar-se para consultar perfis de acesso e permissões.",
        )}
        icon={Shield}
        onLogin={() => requestGlobalLogin("/settings/roles")}
      />
    );
  }

  if (!canReadRoles || errorCode === 403) {
    return (
      <Card
        className="p-6 border border-border bg-card text-center space-y-2"
        data-testid="roles-forbidden"
      >
        <Shield className="w-8 h-8 text-muted-foreground mx-auto" />
        <h3 className="text-sm font-semibold text-foreground">
          {t("settings:roles.forbiddenTitle", "Acesso restrito")}
        </h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          {t(
            "settings:roles.forbiddenDesc",
            "Você não possui permissão para visualizar ou gerenciar perfis de acesso.",
          )}
        </p>
      </Card>
    );
  }

  const resolvedEditorMode = useMemo<"none" | "create" | RoleRecord>(() => {
    if (subMode === "create") return "create";
    if (subMode === "edit" && selectedRoleId) {
      const found = roles.find(
        (r) => r.id === selectedRoleId || r.slug === selectedRoleId,
      );
      if (found) return found;
    }
    return editorMode;
  }, [subMode, selectedRoleId, roles, editorMode]);

  const viewingRole = useMemo<RoleRecord | null>(() => {
    if (subMode !== "view" || !selectedRoleId) return null;
    return (
      roles.find((r) => r.id === selectedRoleId || r.slug === selectedRoleId) ??
      null
    );
  }, [subMode, selectedRoleId, roles]);

  if (resolvedEditorMode !== "none") {
    return (
      <RoleEditorView
        editingRole={
          resolvedEditorMode === "create" ? null : resolvedEditorMode
        }
        allRoles={roles}
        permissions={permissions}
        templates={templates}
        onCancel={() => {
          setEditorMode("none");
          onNavigatePath?.("/settings/roles");
        }}
        onSaved={async () => {
          setEditorMode("none");
          onNavigatePath?.("/settings/roles");
          setFeedback(t("settings:roles.saved", "Perfil salvo com sucesso."));
          await loadData();
        }}
      />
    );
  }

  if (viewingRole) {
    return (
      <div className="space-y-4" data-testid="role-detail-view">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigatePath?.("/settings/roles")}
              className="h-8 px-2"
            >
              ← {t("common:back", "Voltar")}
            </Button>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {friendlyRoleName(viewingRole)}
              </h2>
              <p className="text-xs text-muted-foreground font-mono">
                {viewingRole.slug}
              </p>
            </div>
          </div>
          {canManageRoles && !viewingRole.isSystem && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onNavigatePath?.(`/settings/roles/${viewingRole.id}/edit`)
              }
              className="h-8 text-xs gap-1"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {t("common:edit", "Editar")}
            </Button>
          )}
        </div>
        <Card className="p-4 border border-border bg-card space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={viewingRole.isSystem ? "secondary" : "outline"}>
              {viewingRole.isSystem
                ? t("settings:roles.systemBadge", "Nativo")
                : t("settings:roles.customBadge", "Personalizado")}
            </Badge>
            <Badge variant="outline">
              {viewingRole.status === "disabled"
                ? t("settings:roles.statusDisabled", "Desativado")
                : t("settings:roles.statusActive", "Ativo")}
            </Badge>
          </div>
          {viewingRole.description && (
            <p className="text-xs text-muted-foreground">
              {viewingRole.description}
            </p>
          )}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-foreground">
              {t("settings:roles.permissionsLabel", "Permissões")} (
              {viewingRole.permissions.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {viewingRole.permissions.map((perm) => (
                <Badge
                  key={perm}
                  variant="outline"
                  className="text-[11px] font-mono"
                >
                  {perm}
                </Badge>
              ))}
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const handleDuplicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dupSource) return;
    setDuplicating(true);
    try {
      const res = await studioFetch(
        `/api/admin/roles/${dupSource.id}/duplicate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            displayName: dupName.trim(),
            slug:
              dupSlug.trim().toLowerCase() ||
              dupName
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, ""),
          }),
        },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setFeedback(err.error || "Não foi possível duplicar o perfil.");
      } else {
        setFeedback(
          t("settings:roles.duplicated", "Perfil duplicado com sucesso."),
        );
        await loadData();
      }
      setDupSource(null);
    } finally {
      setDuplicating(false);
    }
  };

  const handleToggleStatus = async (role: RoleRecord) => {
    if (role.isSystem) return;
    const nextStatus = role.status === "disabled" ? "active" : "disabled";
    const res = await studioFetch(`/api/admin/roles/${role.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: nextStatus,
        expectedVersion: role.version ?? 1,
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setFeedback(err.error || "Não foi possível alterar o status do perfil.");
      return;
    }
    setFeedback(
      nextStatus === "disabled"
        ? t("settings:roles.disabled", "Perfil desativado.")
        : t("settings:roles.activated", "Perfil ativado."),
    );
    await loadData();
  };

  const handleDelete = async (role: RoleRecord) => {
    const res = await studioFetch(`/api/admin/roles/${role.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setFeedback(
        err.error ||
          t(
            "settings:roles.deleteInUseError",
            "Não é possível excluir um perfil que possui usuários vinculados.",
          ),
      );
      return;
    }
    setFeedback(t("settings:roles.deleted", "Perfil excluído."));
    await loadData();
  };

  const systemCount = roles.filter((r) => r.isSystem).length;
  const customCount = roles.filter((r) => !r.isSystem).length;

  return (
    <div className="space-y-5" data-testid="settings-roles-panel">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {t("settings:roles.title", "Perfis e permissões")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t(
              "settings:roles.desc",
              "Gerencie perfis nativos, crie perfis personalizados e compare permissões.",
            )}
          </p>
        </div>
        {canManageRoles && (
          <Button
            size="sm"
            onClick={() => {
              if (onNavigatePath) {
                onNavigatePath("/settings/roles/new");
              } else {
                setEditorMode("create");
              }
            }}
            className="text-xs gap-1.5 self-start sm:self-center"
            data-testid="roles-create-btn"
          >
            <Plus className="w-3.5 h-3.5" />
            {t("settings:roles.createBtn", "Criar perfil")}
          </Button>
        )}
      </div>

      {/* Indicators */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3 border border-border bg-card">
          <div className="text-[11px] text-muted-foreground">
            {t("settings:roles.total", "Total de perfis")}
          </div>
          <div className="text-lg font-bold text-foreground mt-0.5">
            {roles.length}
          </div>
        </Card>
        <Card className="p-3 border border-border bg-card">
          <div className="text-[11px] text-muted-foreground">
            {t("settings:roles.systemCount", "Nativos")}
          </div>
          <div className="text-lg font-bold text-foreground mt-0.5">
            {systemCount}
          </div>
        </Card>
        <Card className="p-3 border border-border bg-card">
          <div className="text-[11px] text-muted-foreground">
            {t("settings:roles.customCount", "Personalizados")}
          </div>
          <div className="text-lg font-bold text-primary mt-0.5">
            {customCount}
          </div>
        </Card>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 self-start">
          <button
            type="button"
            onClick={() => setTab("roles")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === "roles"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("settings:roles.tabList", "Perfis")}
          </button>
          <button
            type="button"
            onClick={() => setTab("matrix")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === "matrix"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("settings:roles.tabMatrix", "Matriz de permissões")}
          </button>
        </div>

        {tab === "roles" && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t(
                "settings:roles.searchPlaceholder",
                "Buscar perfis...",
              )}
              className="pl-8 h-8 text-xs"
            />
          </div>
        )}
      </div>

      {feedback && (
        <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-border bg-card text-xs text-foreground">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-muted-foreground hover:text-foreground text-[11px]"
          >
            OK
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          <div className="h-20 rounded-xl bg-card border border-border animate-pulse" />
          <div className="h-20 rounded-xl bg-card border border-border animate-pulse" />
        </div>
      ) : tab === "matrix" ? (
        <PermissionMatrixView roles={roles} permissions={permissions} />
      ) : (
        <div className="space-y-2.5">
          {pagedRoles.length === 0 && (
            <Card className="p-6 border border-border bg-card text-center text-xs text-muted-foreground">
              {t("settings:roles.empty", "Nenhum perfil encontrado.")}
            </Card>
          )}
          {pagedRoles.map((r) => (
            <Card
              key={r.id}
              className="p-4 border border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onNavigatePath?.(`/settings/roles/${r.id}`)}
                    className="text-sm font-semibold text-foreground hover:text-primary transition-colors text-left"
                  >
                    {friendlyRoleName(r)}
                  </button>
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {r.slug}
                  </Badge>
                  {r.isSystem ? (
                    <Badge variant="secondary" className="text-[10px] gap-1">
                      <Lock className="w-2.5 h-2.5" />
                      {t("settings:roles.systemBadge", "Nativo")}
                    </Badge>
                  ) : (
                    <Badge className="text-[10px] bg-primary/10 text-primary border-primary/20">
                      {t("settings:roles.customBadge", "Personalizado")}
                    </Badge>
                  )}
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      r.status === "disabled"
                        ? "text-amber-500 border-amber-500/30"
                        : "text-emerald-500 border-emerald-500/30"
                    }`}
                  >
                    {r.status === "disabled"
                      ? t("settings:roles.statusDisabled", "Desativado")
                      : t("settings:roles.statusActive", "Ativo")}
                  </Badge>
                </div>
                {r.description && (
                  <p className="text-xs text-muted-foreground">
                    {r.description}
                  </p>
                )}
                <div className="text-[11px] text-muted-foreground">
                  {r.permissions.length}{" "}
                  {t("settings:roles.permsCount", "permissões")}
                  {typeof r.assignedUsersCount === "number" &&
                    ` • ${r.assignedUsersCount} ${t("settings:roles.usersCount", "usuários")}`}
                </div>
              </div>

              {canManageRoles && (
                <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDupSource(r);
                      setDupName(`${r.displayName} (Cópia)`);
                      setDupSlug(`${r.slug}-copy`);
                    }}
                    className="h-7 px-2.5 text-xs gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    {t("settings:roles.duplicate", "Duplicar")}
                  </Button>
                  {!r.isSystem && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (onNavigatePath) {
                            onNavigatePath(`/settings/roles/${r.id}/edit`);
                          } else {
                            setEditorMode(r);
                          }
                        }}
                        className="h-7 px-2.5 text-xs gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        {t("common:edit", "Editar")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleToggleStatus(r)}
                        className="h-7 px-2.5 text-xs"
                      >
                        {r.status === "disabled"
                          ? t("settings:roles.activate", "Ativar")
                          : t("settings:roles.deactivate", "Desativar")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDelete(r)}
                        className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                        title={t("common:delete", "Excluir")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              )}
            </Card>
          ))}
          <SettingsPagination
            page={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            totalItems={filteredRoles.length}
            pageSize={pageSize}
            pageSizeOptions={[5, 10, 20, 50]}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Duplicate Dialog */}
      <Dialog
        open={Boolean(dupSource)}
        onOpenChange={(open) => !open && setDupSource(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t("settings:roles.duplicateTitle", "Duplicar perfil")}
            </DialogTitle>
            <DialogDescription>
              {dupSource ? friendlyRoleName(dupSource) : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleDuplicate(e)} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("settings:roles.nameLabel", "Nome do perfil")}
              </label>
              <Input
                value={dupName}
                onChange={(e) => setDupName(e.target.value)}
                required
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("settings:roles.slugLabel", "Identificador (slug)")}
              </label>
              <Input
                value={dupSlug}
                onChange={(e) => setDupSlug(e.target.value)}
                required
                className="h-8 text-xs font-mono"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDupSource(null)}
                className="text-xs"
              >
                {t("common:cancel", "Cancelar")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={duplicating}
                className="text-xs"
              >
                {duplicating
                  ? "Duplicando..."
                  : t("settings:roles.duplicate", "Duplicar")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
