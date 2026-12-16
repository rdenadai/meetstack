import { useEffect, useState } from "react";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { Button } from "@meetstack/ui";
import { Shield, X } from "lucide-react";
import type { TFunction } from "i18next";

export function AccessNotice({
  onLogin,
  onRetry,
  t,
}: {
  onLogin: () => void;
  onRetry: () => void;
  t: TFunction<readonly ["navigation", "common"], undefined>;
}) {
  const { isAllowed } = useCapabilities();
  const [state, setState] = useState<
    "no-permission" | "has-permission" | "error"
  >("no-permission");

  useEffect(() => {
    // Check authentication status and permission
    (async () => {
      try {
        const res = await fetch("/api/me", {
          credentials: "include",
        });
        const userData = await res.json();
        const authenticated = !!userData.userId;

        if (authenticated && isAllowed(t("access:featureKey", "default"))) {
          setState("has-permission");
        } else {
          setState("no-permission");
        }
      } catch {
        setState("error");
      }
    })();
  }, [isAllowed, t]);

  if (state === "has-permission") return null; // Content is visible, render nothing
  if (state === "error") return renderErrorState({ onRetry, t });
  if (state === "no-permission") return renderNoPermissionState({ onLogin, t });

  return null;
}

function renderNoPermissionState({
  onLogin,
  t,
}: {
  onLogin: () => void;
  t: TFunction<readonly ["navigation", "common"], undefined>;
}) {
  return (
    <div className="text-center py-20 space-y-4">
      <div className="w-16 h-16 mx-auto rounded-full bg-border/50 flex items-center justify-center mb-4">
        <Shield className="w-8 h-8 text-muted-foreground" />
      </div>

      <h3 className="text-xl font-bold text-foreground mb-2">
        {t("access:restrictedTitle", "Entre para acessar esta ferramenta")}
      </h3>

      <p className="text-muted-foreground mb-6">
        {t(
          "access:restrictedDesc",
          "Faça login para verificar suas permissões de acesso.",
        )}
      </p>

      <Button onClick={onLogin} variant="primary" className="w-full">
        {t("access:enterButton", "Entrar")}
      </Button>

      {t("access:backToCatalog", "Voltar ao catálogo") !== undefined && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => (window.location.href = "/catalog")}
          className="mt-3 w-full"
        >
          {t("access:backToCatalog", "Voltar ao catálogo")}
        </Button>
      )}
    </div>
  );
}

function renderErrorState({
  onRetry,
  t,
}: {
  onRetry: () => void;
  t: TFunction<readonly ["navigation", "common"], undefined>;
}) {
  return (
    <div className="text-center py-20 space-y-4">
      <div className="w-16 h-16 mx-auto rounded-full bg-border/50 flex items-center justify-center">
        <X className="w-8 h-8 text-destructive" />
      </div>

      <h3 className="text-xl font-bold text-destructive mb-2">
        {t("access:errorTitle", "Falha ao consultar permissões")}
      </h3>

      <p className="text-muted-foreground mb-4">
        {t(
          "access:errorDesc",
          "Uma falha ao consultar permissões deve apresentar opção de tentar novamente e manter o conteúdo protegido.",
        )}
      </p>

      <Button variant="outline" onClick={onRetry} className="w-full">
        {t("access:retry", "Tentar novamente")}
      </Button>
    </div>
  );
}

// useAccessNotice hook for programmatic access checking

export function useAccessNotice(featureKey: string) {
  const { isAllowed } = useCapabilities();
  const [authenticated, setAuthenticated] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  useEffect(() => {
    const checkAccess = async () => {
      // First check if user is authenticated
      try {
        const res = await fetch("/api/me", {
          credentials: "include",
        });
        const userData = await res.json();
        setAuthenticated(!!userData.userId);
      } catch {
        setAuthenticated(false);
      }

      // Check permission
      const decision = isAllowed(featureKey, true);
      setHasPermission(decision);
    };

    checkAccess();
  }, [featureKey, isAllowed]);

  return { authenticated, hasPermission };
}
