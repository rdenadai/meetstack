import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Lock,
  Search,
  Shield,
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
  Textarea,
  studioFetch,
} from "@meetstack/ui";
import type {
  PermissionDescriptor,
  PermissionKey,
  RoleRecord,
} from "@meetstack/contracts";
import { useCapabilities } from "../../context/CapabilitiesContext.js";

export interface RoleTemplateOption {
  id: string;
  name: string;
  description: string;
  permissions: PermissionKey[];
}

export function RoleEditorView({
  editingRole,
  allRoles,
  permissions,
  templates,
  onCancel,
  onSaved,
}: {
  editingRole: RoleRecord | null;
  allRoles: RoleRecord[];
  permissions: PermissionDescriptor[];
  templates: RoleTemplateOption[];
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { authPermissions } = useCapabilities();

  const isEdit = Boolean(editingRole);
  const [displayName, setDisplayName] = useState(
    editingRole?.displayName ?? "",
  );
  const [slug, setSlug] = useState(editingRole?.slug ?? "");
  const [description, setDescription] = useState(
    editingRole?.description ?? "",
  );
  const [selectedPerms, setSelectedPerms] = useState<Set<PermissionKey>>(
    () => new Set(editingRole?.permissions ?? []),
  );
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [activeStep, setActiveStep] = useState<
    "details" | "permissions" | "review"
  >("details");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const actorPermSet = useMemo(
    () => new Set(authPermissions),
    [authPermissions],
  );

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, PermissionDescriptor[]>();
    for (const p of permissions) {
      if (q) {
        const match =
          p.key.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.module.toLowerCase().includes(q) ||
          (p.domain ?? "").toLowerCase().includes(q);
        if (!match) continue;
      }
      const group = p.domain || p.module || "System";
      const list = map.get(group) ?? [];
      list.push(p);
      map.set(group, list);
    }
    return Array.from(map.entries());
  }, [permissions, search]);

  const togglePermission = (perm: PermissionDescriptor) => {
    if (!actorPermSet.has(perm.key)) return;
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(perm.key)) {
        next.delete(perm.key);
      } else {
        next.add(perm.key);
        // Auto-include declared dependencies if delegable
        for (const dep of perm.dependencies ?? []) {
          if (actorPermSet.has(dep as PermissionKey)) {
            next.add(dep as PermissionKey);
          }
        }
      }
      return next;
    });
  };

  const toggleGroup = (groupPerms: PermissionDescriptor[]) => {
    const delegable = groupPerms.filter((p) => actorPermSet.has(p.key));
    const allSelected = delegable.every((p) => selectedPerms.has(p.key));
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      for (const p of delegable) {
        if (allSelected) next.delete(p.key);
        else next.add(p.key);
      }
      return next;
    });
  };

  const applyStarter = (perms: PermissionKey[]) => {
    setSelectedPerms(new Set(perms.filter((p) => actorPermSet.has(p))));
  };

  const diffSummary = useMemo(() => {
    const initial = new Set(editingRole?.permissions ?? []);
    const added = Array.from(selectedPerms).filter((p) => !initial.has(p));
    const removed = Array.from(initial).filter((p) => !selectedPerms.has(p));
    return { added, removed };
  }, [editingRole, selectedPerms]);

  const handleSaveConfirmed = async () => {
    setSaving(true);
    setError(null);
    try {
      const permsArray = Array.from(selectedPerms);
      if (!isEdit) {
        const computedSlug =
          slug.trim().toLowerCase() ||
          displayName
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        const res = await studioFetch("/api/admin/roles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: computedSlug,
            displayName: displayName.trim(),
            description: description.trim() || undefined,
            scopeType: "workspace",
            permissions: permsArray,
          }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(err.error || "Não foi possível criar o perfil.");
        }
      } else if (editingRole) {
        const patchRes = await studioFetch(
          `/api/admin/roles/${editingRole.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              displayName: displayName.trim(),
              description: description.trim() || null,
              expectedVersion: editingRole.version ?? 1,
            }),
          },
        );
        if (!patchRes.ok) {
          const err = (await patchRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            err.error ||
              "Conflito ou erro ao atualizar dados do perfil. Recarregue e tente novamente.",
          );
        }
        const permsRes = await studioFetch(
          `/api/admin/roles/${editingRole.id}/permissions`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              permissions: permsArray,
              expectedVersion: (editingRole.version ?? 1) + 1,
            }),
          },
        );
        if (!permsRes.ok) {
          const err = (await permsRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            err.error || "Erro ao atualizar permissões do perfil.",
          );
        }
      }

      setConfirmOpen(false);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar perfil.");
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="flex h-screen w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-auto sm:max-h-[92vh] sm:w-[calc(100%-2rem)] sm:max-w-[1040px] sm:rounded-xl">
        <div
          className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5"
          data-testid="role-editor-view"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={onCancel}
                className="h-8 px-2"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {isEdit
                    ? t("settings:roles.editTitle", "Editar perfil: {{name}}", {
                        name: editingRole?.displayName,
                      })
                    : t(
                        "settings:roles.createTitle",
                        "Novo perfil personalizado",
                      )}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "settings:roles.editorDesc",
                    "Defina nome, descrição e permissões granulares por módulo.",
                  )}
                </p>
              </div>
            </div>
            <Badge variant="outline" className="text-[11px]">
              {selectedPerms.size}{" "}
              {t("settings:roles.selectedCount", "permissões selecionadas")}
            </Badge>
          </div>

          <div
            className="flex shrink-0 items-center gap-1 border-y border-border px-5 py-2 text-xs"
            aria-label={t("settings:roles.editorSteps", "Etapas do editor")}
          >
            {(["details", "permissions", "review"] as const).map(
              (step, index) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => setActiveStep(step)}
                  className={`rounded-md px-2.5 py-1.5 ${activeStep === step ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {index + 1}.{" "}
                  {t(
                    `settings:roles.step.${step}`,
                    step === "details"
                      ? "Informações"
                      : step === "permissions"
                        ? "Permissões"
                        : "Revisão",
                  )}
                </button>
              ),
            )}
          </div>

          {/* General Info */}
          {activeStep === "details" && (
            <Card className="p-4 border border-border bg-card space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    {t("settings:roles.nameLabel", "Nome do perfil")}
                  </label>
                  <Input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ex: Mestre de Cerimônias"
                    className="h-8 text-xs"
                    required
                  />
                </div>
                {!isEdit && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">
                      {t("settings:roles.slugLabel", "Identificador (slug)")}
                    </label>
                    <Input
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="ex: mestre-cerimonias"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">
                  {t("settings:roles.descLabel", "Descrição")}
                </label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="min-h-16 text-xs"
                  placeholder={t(
                    "settings:roles.descPlaceholder",
                    "Descreva as responsabilidades deste perfil...",
                  )}
                />
              </div>

              {!isEdit && (templates.length > 0 || allRoles.length > 0) && (
                <div className="pt-2 border-t border-border/60 space-y-2">
                  <div className="text-xs font-medium text-foreground">
                    {t(
                      "settings:roles.starterTitle",
                      "Ponto de partida (opcional)",
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedPerms(new Set())}
                      className="h-auto min-h-7 flex-col items-start text-left text-[11px]"
                    >
                      <span>
                        {t("settings:roles.startScratch", "Começar do zero")}
                      </span>
                      <span className="text-[10px] font-normal text-muted-foreground">
                        {t(
                          "settings:roles.startScratchDesc",
                          "Nenhuma permissão será aplicada automaticamente.",
                        )}
                      </span>
                    </Button>
                    {templates.map((tpl) => (
                      <Button
                        key={tpl.id}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => applyStarter(tpl.permissions)}
                        className="h-auto min-h-7 flex-col items-start text-left text-[11px]"
                      >
                        <span>{tpl.name}</span>
                        <span className="text-[10px] font-normal text-muted-foreground">
                          {tpl.description}
                        </span>
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* Permissions Search */}
          {activeStep === "permissions" && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t(
                    "settings:roles.searchPerms",
                    "Buscar permissões por nome, módulo ou chave...",
                  )}
                  className="pl-8 h-8 text-xs"
                />
              </div>

              {/* Grouped Accordions */}
              <div className="space-y-2.5">
                {grouped.map(([domain, groupPerms]) => {
                  const isExpanded = expandedGroups[domain] ?? true;
                  const delegable = groupPerms.filter((p) =>
                    actorPermSet.has(p.key),
                  );
                  const selectedInGroup = groupPerms.filter((p) =>
                    selectedPerms.has(p.key),
                  ).length;
                  const allSelected =
                    delegable.length > 0 &&
                    delegable.every((p) => selectedPerms.has(p.key));

                  return (
                    <Card
                      key={domain}
                      className="border border-border bg-card overflow-hidden"
                    >
                      <div className="flex items-center justify-between px-4 py-2.5 bg-muted/20">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroups((prev) => ({
                              ...prev,
                              [domain]: !isExpanded,
                            }))
                          }
                          className="flex items-center gap-2 text-xs font-semibold text-foreground"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>{domain}</span>
                          <Badge variant="secondary" className="text-[10px]">
                            {selectedInGroup}/{groupPerms.length}
                          </Badge>
                        </button>
                        {delegable.length > 0 && (
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-primary cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={allSelected}
                              ref={(el) => {
                                if (el) {
                                  el.indeterminate =
                                    selectedInGroup > 0 && !allSelected;
                                }
                              }}
                              onChange={() => toggleGroup(groupPerms)}
                              className="rounded border-border"
                            />
                            <span>
                              {allSelected
                                ? t(
                                    "settings:roles.unselectAll",
                                    "Desmarcar grupo",
                                  )
                                : t(
                                    "settings:roles.selectAll",
                                    "Selecionar grupo",
                                  )}
                            </span>
                          </label>
                        )}
                      </div>

                      {isExpanded && (
                        <div className="divide-y divide-border/60">
                          {groupPerms.map((perm) => {
                            const canDelegate = actorPermSet.has(perm.key);
                            const checked = selectedPerms.has(perm.key);
                            return (
                              <label
                                key={perm.key}
                                className={`flex items-start gap-3 px-4 py-2.5 text-xs ${
                                  canDelegate
                                    ? "cursor-pointer hover:bg-accent/20"
                                    : "opacity-55 cursor-not-allowed"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!canDelegate}
                                  onChange={() => togglePermission(perm)}
                                  className="mt-0.5"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-medium text-foreground">
                                      {perm.description}
                                    </span>
                                    {perm.critical && (
                                      <Badge
                                        variant="outline"
                                        className="text-[9px] border-amber-500/30 text-amber-600 dark:text-amber-400"
                                      >
                                        <Lock className="w-2.5 h-2.5 mr-0.5" />
                                        Crítica
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                                    {perm.key}
                                    {perm.dependencies &&
                                    perm.dependencies.length > 0
                                      ? ` • requer: ${perm.dependencies.join(", ")}`
                                      : ""}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {activeStep === "review" && (
            <Card className="space-y-3 border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Shield className="h-4 w-4 text-primary" />
                {t(
                  "settings:roles.confirmTitle",
                  "Revisar alterações do perfil",
                )}
              </div>
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">
                    {t("settings:roles.nameLabel", "Nome do perfil")}
                  </span>
                  <div className="font-medium">{displayName}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("settings:roles.slugLabel", "Identificador (slug)")}
                  </span>
                  <div className="font-mono">
                    {slug || "(gerado automaticamente)"}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("settings:roles.totalSelected", "Total de permissões")}
                  </span>
                  <div className="font-medium">{selectedPerms.size}</div>
                </div>
              </div>
              {isEdit && (
                <div className="flex gap-4 text-xs">
                  <span className="text-emerald-600">
                    + {diffSummary.added.length} adicionadas
                  </span>
                  <span className="text-amber-600">
                    − {diffSummary.removed.length} removidas
                  </span>
                </div>
              )}
            </Card>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-xs text-destructive flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={
                activeStep === "details"
                  ? onCancel
                  : () =>
                      setActiveStep(
                        activeStep === "review" ? "permissions" : "details",
                      )
              }
              className="text-xs"
            >
              {activeStep === "details"
                ? t("common:cancel", "Cancelar")
                : t("common:back", "Voltar")}
            </Button>
            {activeStep === "details" && (
              <Button
                size="sm"
                disabled={!displayName.trim()}
                onClick={() => setActiveStep("permissions")}
                className="text-xs"
              >
                {t("common:continue", "Continuar")}
              </Button>
            )}
            {activeStep === "permissions" && (
              <Button
                size="sm"
                onClick={() => setActiveStep("review")}
                className="text-xs gap-1.5"
                data-testid="role-editor-review-btn"
              >
                <Shield className="w-3.5 h-3.5" />
                {t("settings:roles.reviewAndSave", "Revisar e salvar")}
              </Button>
            )}
            {activeStep === "review" && (
              <Button
                size="sm"
                disabled={saving}
                onClick={() => void handleSaveConfirmed()}
                className="text-xs"
              >
                {saving
                  ? "Salvando..."
                  : t("settings:workspace.save", "Salvar alterações")}
              </Button>
            )}
          </div>

          {/* Review Before Save Dialog */}
          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {t(
                    "settings:roles.confirmTitle",
                    "Confirmar alterações do perfil",
                  )}
                </DialogTitle>
                <DialogDescription>{displayName}</DialogDescription>
              </DialogHeader>
              <div className="space-y-2 text-xs">
                <div>
                  {t("settings:roles.totalSelected", "Total de permissões")}:{" "}
                  <strong>{selectedPerms.size}</strong>
                </div>
                {isEdit && (
                  <>
                    <div className="text-emerald-600 dark:text-emerald-400">
                      + {diffSummary.added.length} adicionadas
                    </div>
                    <div className="text-amber-600 dark:text-amber-400">
                      - {diffSummary.removed.length} removidas
                    </div>
                  </>
                )}
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmOpen(false)}
                  className="text-xs"
                >
                  {t("common:cancel", "Cancelar")}
                </Button>
                <Button
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleSaveConfirmed()}
                  className="text-xs"
                >
                  {saving
                    ? "Salvando..."
                    : t("settings:workspace.save", "Salvar alterações")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </DialogContent>
    </Dialog>
  );
}
