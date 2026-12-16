import { useEffect, useState } from "react";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { Button } from "@meetstack/ui";
import { X } from "lucide-react";
import type { TFunction } from "i18next";

export function AuthCompactUser({
  onLogin,
  t,
}: {
  onLogin: () => void;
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

  if (state === "has-permission") {
    // User is authenticated - show profile dropdown compact view
    return <ProfileDropdownCompact t={t} />;
  }
  if (state === "error") {
    return (
      <div className="text-center py-6 text-xs text-muted-foreground">
        <X className="w-4 h-4 mb-2 opacity-50" />
        {t("access:errorTitle", "Falha ao consultar permissões")}
      </div>
    );
  }
  // state === "no-permission": show unauthenticated compact state
  return (
    <div className="text-center py-6 text-xs text-muted-foreground">
      <X className="w-4 h-4 mb-2 opacity-50" />
      <div className="mb-2">
        {t("access:visitorInfo", "Não está autenticado")}
      </div>
      <Button
        onClick={onLogin}
        variant="secondary"
        size="sm"
        className="w-full text-[10px] px-3 py-1 rounded-md"
      >
        {t("access:enterButton", "Entrar")}
      </Button>
    </div>
  );
}

function ProfileDropdownCompact({
  t,
}: {
  t: TFunction<readonly ["navigation", "common"], undefined>;
}) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className="line-clamp-1 max-w-xs">
        {t("navigation:userLoggedIn", "Usuário")}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("access:profileMenu", "Menu de perfil")}
      >
        <X className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}
