import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";

import { AuthExpiredError, verifyToken } from "@/lib/api";
import { clearToken, readToken, saveToken } from "@/lib/auth";
import { applyThemeMode, readThemeMode, saveThemeMode, ThemeMode } from "@/lib/theme";
import { HomePage } from "@/pages/HomePage";
import { ImageCompressPage } from "@/pages/ImageCompressPage";
import { LoginPage } from "@/pages/LoginPage";

export default function App() {
  const isImageCompressPage = window.location.pathname === "/image-compress";
  const [token, setToken] = useState(() => readToken());
  const [checkingToken, setCheckingToken] = useState(!isImageCompressPage && Boolean(token));
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readThemeMode());

  useEffect(() => {
    applyThemeMode(themeMode);

    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
    const applySystemTheme = () => applyThemeMode(themeMode);
    systemTheme.addEventListener("change", applySystemTheme);
    return () => systemTheme.removeEventListener("change", applySystemTheme);
  }, [themeMode]);

  useEffect(() => {
    if (isImageCompressPage) {
      return;
    }

    if (!token) {
      setCheckingToken(false);
      return;
    }

    verifyToken(token)
      .catch((error: unknown) => {
        if (error instanceof AuthExpiredError) {
          clearToken();
          setToken("");
        }
      })
      .finally(() => setCheckingToken(false));
  }, [isImageCompressPage, token]);

  function acceptToken(nextToken: string) {
    saveToken(nextToken);
    setToken(nextToken);
  }

  function signOut() {
    clearToken();
    setToken("");
  }

  function changeThemeMode(nextMode: ThemeMode) {
    saveThemeMode(nextMode);
    setThemeMode(nextMode);
  }

  if (isImageCompressPage) {
    return <ImageCompressPage themeMode={themeMode} onThemeModeChange={changeThemeMode} />;
  }

  if (checkingToken) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          <span>加载中...</span>
        </div>
      </div>
    );
  }

  if (!token) {
    return <LoginPage themeMode={themeMode} onThemeModeChange={changeThemeMode} onLogin={acceptToken} />;
  }

  return <HomePage themeMode={themeMode} onThemeModeChange={changeThemeMode} onSignOut={signOut} />;
}
