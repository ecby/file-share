import { QRCodeSVG } from "qrcode.react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { FileItem } from "@/lib/api";

interface QrDialogProps {
  file: FileItem | null;
  onOpenChange: (open: boolean) => void;
}

export function QrDialog({ file, onOpenChange }: QrDialogProps) {
  return (
    <Dialog open={Boolean(file)} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>下载二维码</DialogTitle>
          <DialogDescription>{file?.filename}</DialogDescription>
        </DialogHeader>
        {file ? (
          <div className="mt-5 flex flex-col items-center gap-3">
            <div className="rounded-md border bg-white p-3">
              <QRCodeSVG value={file.url} size={220} />
            </div>
            <code className="w-full truncate rounded-md border bg-muted px-3 py-2 text-center text-xs">{file.url}</code>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

