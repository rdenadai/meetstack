import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  Check,
  Clipboard,
  Database,
  DatabaseBackup,
  FileJson,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@meetstack/ui";

type DataRecoveryTabId = "protection" | "recovery" | "update" | "documentation";

type RecoveryItem = {
  id: string;
  title: string;
  description: string;
  icon: typeof Database;
  command?: string;
  badge?: string;
  files?: string[];
};

const TAB_IDS: DataRecoveryTabId[] = [
  "protection",
  "recovery",
  "update",
  "documentation",
];

function readTabFromUrl(): DataRecoveryTabId {
  if (typeof window === "undefined") return "protection";
  const value = new URL(window.location.href).searchParams.get("tab");
  return TAB_IDS.includes(value as DataRecoveryTabId)
    ? (value as DataRecoveryTabId)
    : "protection";
}

export function DataRecoveryPanel() {
  const { t } = useTranslation("settings");
  const [activeTab, setActiveTab] = useState<DataRecoveryTabId>(readTabFromUrl);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    const handlePopState = () => setActiveTab(readTabFromUrl());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const selectTab = (value: string) => {
    if (!TAB_IDS.includes(value as DataRecoveryTabId)) return;
    const next = value as DataRecoveryTabId;
    setActiveTab(next);
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.pushState({ dataRecoveryTab: next }, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const copyCommand = async (id: string, command: string) => {
    await navigator.clipboard?.writeText(command);
    setCopied(id);
    window.setTimeout(() => setCopied(null), 1600);
  };

  const protectionItems: RecoveryItem[] = [
    {
      id: "postgres",
      title: t("settings:dataRecovery.protection.postgresTitle", "PostgreSQL"),
      description: t(
        "settings:dataRecovery.protection.postgresDescription",
        "Estado relacional, IAM, sessões, auditoria e módulos.",
      ),
      icon: Database,
      badge: t("settings:dataRecovery.badges.durable", "Durável"),
    },
    {
      id: "objects",
      title: t("settings:dataRecovery.protection.objectsTitle", "RustFS / S3"),
      description: t(
        "settings:dataRecovery.protection.objectsDescription",
        "Objetos e índice de checksums do storage compatível com S3.",
      ),
      icon: HardDrive,
      badge: t("settings:dataRecovery.badges.durable", "Durável"),
    },
    {
      id: "json",
      title: t(
        "settings:dataRecovery.protection.jsonTitle",
        "Stores JSON aplicáveis",
      ),
      description: t(
        "settings:dataRecovery.protection.jsonDescription",
        "Estado local durável usado por módulos e recursos operacionais.",
      ),
      icon: FileJson,
      badge: t(
        "settings:dataRecovery.badges.apiState",
        "Volume de estado da API",
      ),
      files: [
        "features-state.json",
        "module-settings.json",
        "settings-state.json",
        "mascot-racer.json",
        "quizzes.json",
        "quiz-sessions.json",
        "word-clouds.json",
      ],
    },
  ];

  const recoveryItems: RecoveryItem[] = [
    {
      id: "backup",
      title: t("settings:dataRecovery.recovery.backupTitle", "Backup completo"),
      description: t(
        "settings:dataRecovery.recovery.backupDescription",
        "PostgreSQL, objetos, configuração, metadados e stores JSON quando disponíveis.",
      ),
      icon: DatabaseBackup,
      command: "make backup",
    },
    {
      id: "verify",
      title: t(
        "settings:dataRecovery.recovery.verifyTitle",
        "Verificação de integridade",
      ),
      description: t(
        "settings:dataRecovery.recovery.verifyDescription",
        "Valida manifest, checksums, dump e índice de objetos.",
      ),
      icon: ShieldAlert,
      command: "make backup-verify BACKUP_BUNDLE=<path>",
    },
    {
      id: "restore",
      title: t(
        "settings:dataRecovery.recovery.restoreTitle",
        "Restauração confirmada",
      ),
      description: t(
        "settings:dataRecovery.recovery.restoreDescription",
        "Restaura um bundle após quiescência e confirmações operacionais.",
      ),
      icon: RefreshCw,
      command: "make restore BACKUP_BUNDLE=<path>",
    },
    {
      id: "restore-verify",
      title: t(
        "settings:dataRecovery.recovery.restoreVerifyTitle",
        "Restore-test isolado",
      ),
      description: t(
        "settings:dataRecovery.recovery.restoreVerifyDescription",
        "Testa a restauração em banco isolado sem alterar o ambiente principal.",
      ),
      icon: Check,
      command: "make restore-verify BACKUP_DIR=<path>",
    },
  ];

  const renderCommandItem = (item: RecoveryItem): ReactNode => {
    const Icon = item.icon;
    const isCopied = copied === item.id;
    return (
      <Card key={item.id} className="space-y-2.5 border-border bg-card p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Icon className="h-4 w-4 shrink-0 text-primary" />
            <h3 className="truncate text-sm font-semibold text-foreground">
              {item.title}
            </h3>
          </div>
          {item.badge && (
            <Badge variant="outline" className="shrink-0 text-[10px]">
              {item.badge}
            </Badge>
          )}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {item.description}
        </p>
        {item.command && (
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-muted/60 px-2.5 py-1.5">
            <Terminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-[11px] text-foreground">
              {item.command}
            </code>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void copyCommand(item.id, item.command!)}
              className="inline-flex h-7 shrink-0 items-center gap-1.5 px-2 text-[11px]"
              aria-label={t(
                "settings:dataRecovery.copyCommand",
                "Copiar comando",
              )}
              data-testid={`data-recovery-copy-${item.id}`}
            >
              {isCopied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Clipboard className="h-3.5 w-3.5" />
              )}
              {isCopied
                ? t("settings:dataRecovery.copied", "Copiado")
                : t("settings:dataRecovery.copyCommand", "Copiar comando")}
            </Button>
          </div>
        )}
      </Card>
    );
  };

  const openDocumentation = (path: string) => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  return (
    <div className="space-y-3" data-testid="settings-data-recovery-panel">
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2.5">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <div className="space-y-0.5 text-xs">
          <div className="font-semibold text-foreground">
            {t(
              "settings:dataRecovery.cliNoticeTitle",
              "Operações executadas via CLI operacional",
            )}
          </div>
          <p className="leading-relaxed text-muted-foreground">
            {t(
              "settings:dataRecovery.cliNoticeDesc",
              "Backups destrutivos e restaurações não são disparados pelo navegador; execute os comandos após verificar quiescência e permissões.",
            )}
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={selectTab} className="space-y-3">
        <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg border border-border bg-muted/50 p-1">
          <TabsTrigger
            value="protection"
            data-testid="data-recovery-tab-protection"
            className="shrink-0 gap-1.5 text-xs"
          >
            <Database className="h-3.5 w-3.5" />
            {t("settings:dataRecovery.tabs.protection", "Proteção dos dados")}
          </TabsTrigger>
          <TabsTrigger
            value="recovery"
            data-testid="data-recovery-tab-recovery"
            className="shrink-0 gap-1.5 text-xs"
          >
            <DatabaseBackup className="h-3.5 w-3.5" />
            {t("settings:dataRecovery.tabs.recovery", "Recuperação")}
          </TabsTrigger>
          <TabsTrigger
            value="update"
            data-testid="data-recovery-tab-update"
            className="shrink-0 gap-1.5 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("settings:dataRecovery.tabs.update", "Atualização")}
          </TabsTrigger>
          <TabsTrigger
            value="documentation"
            data-testid="data-recovery-tab-documentation"
            className="shrink-0 gap-1.5 text-xs"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {t("settings:dataRecovery.tabs.documentation", "Documentação")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="protection" className="mt-0 space-y-2.5">
          <SectionIntro
            title={t(
              "settings:dataRecovery.protectionTitle",
              "Proteção dos dados",
            )}
            description={t(
              "settings:dataRecovery.protectionDesc",
              "Componentes duráveis incluídos no modelo Local-First.",
            )}
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {protectionItems.map((item) => {
              const Icon = item.icon;
              return (
                <Card
                  key={item.id}
                  className="space-y-2.5 border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-primary" />
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {item.title}
                      </h3>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      {item.badge}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                  {item.files && (
                    <div className="flex flex-wrap gap-1">
                      {item.files.map((file) => (
                        <code
                          key={file}
                          className="rounded-md border border-border/70 bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground"
                        >
                          {file}
                        </code>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="recovery" className="mt-0 space-y-2.5">
          <SectionIntro
            title={t("settings:dataRecovery.recoveryTitle", "Recuperação")}
            description={t(
              "settings:dataRecovery.recoveryDesc",
              "Comandos homologados pelo Makefile para criar, verificar e restaurar bundles.",
            )}
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {recoveryItems.map(renderCommandItem)}
          </div>
        </TabsContent>

        <TabsContent value="update" className="mt-0 space-y-2.5">
          <SectionIntro
            title={t("settings:dataRecovery.updateTitle", "Atualização")}
            description={t(
              "settings:dataRecovery.updateDesc",
              "Migrations são aplicadas pelo mecanismo oficial do projeto.",
            )}
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {renderCommandItem({
              id: "migrate",
              title: t(
                "settings:dataRecovery.update.migrationTitle",
                "Migrations Drizzle",
              ),
              description: t(
                "settings:dataRecovery.update.migrationDescription",
                "Aplica migrations versionadas de forma idempotente.",
              ),
              icon: RefreshCw,
              command: "make db-migrate",
            })}
            <Card className="space-y-2.5 border-border bg-card p-3">
              <h3 className="text-sm font-semibold text-foreground">
                {t(
                  "settings:dataRecovery.update.checklistTitle",
                  "Checklist operacional",
                )}
              </h3>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li>
                  •{" "}
                  {t(
                    "settings:dataRecovery.update.backupBefore",
                    "Faça backup antes de migrar.",
                  )}
                </li>
                <li>
                  •{" "}
                  {t(
                    "settings:dataRecovery.update.idempotent",
                    "Use migrations versionadas e idempotentes.",
                  )}
                </li>
                <li>
                  •{" "}
                  {t(
                    "settings:dataRecovery.update.cliOnly",
                    "Execute migrations somente pela CLI oficial.",
                  )}
                </li>
              </ul>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="documentation" className="mt-0 space-y-2.5">
          <SectionIntro
            title={t(
              "settings:dataRecovery.documentationTitle",
              "Documentação",
            )}
            description={t(
              "settings:dataRecovery.documentationDesc",
              "Runbooks e limites operacionais para recuperação e rollback.",
            )}
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <DocumentationCard
              title={t(
                "settings:dataRecovery.documentation.persistenceTitle",
                "Backup e recuperação",
              )}
              description={t(
                "settings:dataRecovery.documentation.persistenceDescription",
                "Durabilidade, bundles de backup e procedimentos de recuperação.",
              )}
              path="/docs/persistence-backup-recovery"
              onOpen={openDocumentation}
              openLabel={t(
                "settings:dataRecovery.openDocs",
                "Abrir documentação",
              )}
            />
            <DocumentationCard
              title={t(
                "settings:dataRecovery.documentation.upgradeTitle",
                "Upgrade, rollback e troubleshooting",
              )}
              description={t(
                "settings:dataRecovery.documentation.upgradeDescription",
                "Atualização segura, rollback e diagnóstico de falhas operacionais.",
              )}
              path="/docs/upgrade-rollback-troubleshooting"
              onOpen={openDocumentation}
              openLabel={t(
                "settings:dataRecovery.openDocs",
                "Abrir documentação",
              )}
            />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SectionIntro({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

function DocumentationCard({
  title,
  description,
  path,
  onOpen,
  openLabel,
}: {
  title: string;
  description: string;
  path: string;
  onOpen: (path: string) => void;
  openLabel: string;
}) {
  return (
    <Card className="flex h-full flex-col gap-2.5 border-border bg-card p-3">
      <div className="flex items-center gap-2">
        <BookOpen className="h-4 w-4 shrink-0 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </div>
      <p className="flex-1 text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onOpen(path)}
        className="self-start gap-1.5 text-xs"
      >
        <BookOpen className="h-3.5 w-3.5" />
        {openLabel}
      </Button>
    </Card>
  );
}
