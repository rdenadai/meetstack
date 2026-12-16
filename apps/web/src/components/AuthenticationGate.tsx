import type { ComponentType } from "react";
import { ArrowLeft, ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@meetstack/ui";
import { useTranslation } from "react-i18next";

export type AuthenticationGateIcon = ComponentType<{ className?: string }>;

export interface AuthenticationGateProps {
  title: string;
  description: string;
  icon: AuthenticationGateIcon;
  onLogin: () => void;
  onBack?: () => void;
}

export function requestGlobalLogin(returnTo?: string) {
  window.dispatchEvent(
    new CustomEvent("meetstack:open-login", { detail: { returnTo } }),
  );
}

export function AuthenticationGate({
  title,
  description,
  icon: Icon,
  onLogin,
  onBack,
}: AuthenticationGateProps) {
  const { t } = useTranslation("common");
  return (
    <section
      className="flex min-h-[min(68vh,38rem)] items-center justify-center px-4 py-10 sm:px-6"
      data-testid="authentication-gate"
    >
      <div className="w-full max-w-[26rem] text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border border-border bg-muted/50 text-muted-foreground">
          <span className="relative">
            <Icon className="h-9 w-9" />
            <span className="absolute -bottom-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-card text-foreground shadow-sm">
              <LockKeyhole className="h-3.5 w-3.5" />
            </span>
          </span>
        </div>
        <div className="mt-7 flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
          <LockKeyhole className="h-3.5 w-3.5" />
          {t("authGate.required", "Autenticação necessária")}
        </div>
        <h1 className="mt-3 text-xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
          {description}
        </p>
        <Button className="mt-7 w-full gap-2" onClick={onLogin}>
          {t("authGate.login", "Entrar na minha conta")}
          <ArrowRight className="h-4 w-4" />
        </Button>
        {onBack && (
          <Button variant="ghost" className="mt-2 gap-2" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            {t("authGate.back", "Voltar à visão geral")}
          </Button>
        )}
        <div className="mt-7 border-t border-border pt-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t("authGate.management", "Acesso ao ambiente de gerenciamento")}
          </span>
        </div>
      </div>
    </section>
  );
}
