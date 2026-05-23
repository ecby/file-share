import { FormEvent, useState } from "react";
import { toast } from "sonner";

import { ThemeModeSwitch } from "@/components/ThemeModeSwitch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { verifyToken } from "@/lib/api";
import type { ThemeMode } from "@/lib/theme";

interface LoginPageProps {
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  onLogin: (token: string) => void;
}

export function LoginPage({ themeMode, onThemeModeChange, onLogin }: LoginPageProps) {
  const [token, setToken] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submitToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedToken = token.trim();
    if (!trimmedToken) {
      toast.error("请输入 Token");
      return;
    }

    setSubmitting(true);
    try {
      await verifyToken(trimmedToken);
      onLogin(trimmedToken);
    } catch {
      toast.error("Token 无效");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-4 px-5 py-8">
      <div className="flex justify-end">
        <ThemeModeSwitch mode={themeMode} onChange={onThemeModeChange} />
      </div>
      <Card className="w-full">
        <CardContent className="space-y-5 pt-5">
          <div className="space-y-2">
            <CardTitle>File Share</CardTitle>
            <CardDescription>输入 Token 继续使用。</CardDescription>
          </div>
          <form className="space-y-4" onSubmit={submitToken}>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="token">
                Token
              </label>
              <Input
                id="token"
                type="password"
                autoComplete="current-password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="粘贴访问 Token"
              />
            </div>
            <Button className="w-full" type="submit" disabled={submitting}>
              {submitting ? "校验中..." : "进入"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
