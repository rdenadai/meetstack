import { useEffect, useState } from "react";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { Button } from "@meetstack/ui";
import { X } from "lucide-react";
import type { TFunction } from "i18next";

export function ProfileDropdown({
  t,
}: {
  t: TFunction<readonly ["navigation", "common"], undefined>;
}) {
  const [authenticated, setAuthenticated] = useState(false);
  const { isAllowed } = useCapabilities();

  useEffect(() => {
    // Check authentication status
    (async () => {
      try {
        const res = await fetch("/api/me", {
          credentials: "include",
        });
        const userData = await res.json();
        setAuthenticated(!!userData.userId);
      } catch {
        setAuthenticated(false);
      }
    })();
  }, [isAllowed]);

  if (authenticated) {
    // User is authenticated - show user info and logout
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="line-clamp-1 max-w-xs">
          {t("navigation:userName", "Usuário")}
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("access:profileMenu", "Menu de perfil")}
          onClick={() => {}}
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      </div>
    );
  }

  // Not authenticated - compact auth state (same as AuthCompactUser no-permission state)
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className="line-clamp-1 max-w-xs">
        {t("access:visitorInfo", "Não está autenticado")}
      </span>
      <Button
        variant="secondary"
        size="sm"
        className="text-[10px] px-3 py-1 rounded-md"
      >
        {t("access:enterButton", "Entrar")}
      </Button>
    </div>
  );
}
