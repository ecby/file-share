import { useState } from "react";
import { LogOut } from "lucide-react";

import { HistoryTable } from "@/components/HistoryTable";
import { ThemeModeSwitch } from "@/components/ThemeModeSwitch";
import { UploadCard } from "@/components/UploadCard";
import { Button } from "@/components/ui/button";
import type { FileItem } from "@/lib/api";
import type { ThemeMode } from "@/lib/theme";

interface HomePageProps {
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  onSignOut: () => void;
}

export function HomePage({ themeMode, onThemeModeChange, onSignOut }: HomePageProps) {
  const [latestFile, setLatestFile] = useState<FileItem | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);

  function refreshHistory() {
    setHistoryVersion((version) => version + 1);
  }

  function acceptUpload(file: FileItem) {
    setLatestFile(file);
    refreshHistory();
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-5 py-6">
      <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">File Share</h1>
          <p className="mt-1 text-sm text-muted-foreground">上传后生成公开下载链接和二维码，文件按保留期自动清理。</p>
        </div>
        <div className="flex items-center gap-2">
          <ThemeModeSwitch mode={themeMode} onChange={onThemeModeChange} />
          <Button variant="secondary" onClick={onSignOut}>
            <LogOut className="h-4 w-4" />
            退出
          </Button>
        </div>
      </header>

      <div className="space-y-5">
        <UploadCard uploadedFile={latestFile} onUploaded={acceptUpload} onReset={() => setLatestFile(null)} />
        <HistoryTable version={historyVersion} onChanged={refreshHistory} />
      </div>
    </main>
  );
}
