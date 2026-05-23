import { Check, Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { FileItem } from "@/lib/api";
import { formatBytes, formatDateTime } from "@/lib/format";

interface ResultPanelProps {
  file: FileItem;
  onReset: () => void;
}

export function ResultPanel({ file, onReset }: ResultPanelProps) {
  async function copyURL() {
    await navigator.clipboard.writeText(file.url);
    toast.success("下载链接已复制");
  }

  return (
    <div className="grid gap-5 rounded-md border bg-background p-4 md:grid-cols-[1fr_auto]">
      <div className="min-w-0 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Check className="h-4 w-4" />
          上传完成
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-medium">{file.filename}</p>
          <p className="text-sm text-muted-foreground">
            {formatBytes(file.size_bytes)} · 过期时间 {formatDateTime(file.expires_at)}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
          <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 text-sm">{file.url}</code>
          <Button variant="secondary" onClick={copyURL}>
            <Copy className="h-4 w-4" />
            复制
          </Button>
        </div>
        <Button className="w-fit" variant="secondary" onClick={onReset}>
          上传下一个
        </Button>
      </div>
      <div className="flex justify-center md:justify-end">
        <div className="rounded-md border bg-white p-3">
          <QRCodeSVG value={file.url} size={180} />
        </div>
      </div>
    </div>
  );
}
