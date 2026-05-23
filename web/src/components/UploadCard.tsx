import { ChangeEvent, DragEvent, useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import { toast } from "sonner";

import { ResultPanel } from "@/components/ResultPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { AuthExpiredError, FileItem, uploadFile } from "@/lib/api";
import { composeClassName } from "@/lib/class-name";

interface UploadCardProps {
  uploadedFile: FileItem | null;
  onUploaded: (file: FileItem) => void;
  onReset: () => void;
}

export function UploadCard({ uploadedFile, onUploaded, onReset }: UploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setSelectedFile(event.target.files?.[0] ?? null);
  }

  function acceptDroppedFile(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    setSelectedFile(event.dataTransfer.files?.[0] ?? null);
  }

  async function submitUpload() {
    if (!selectedFile) {
      toast.error("请选择文件");
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const file = await uploadFile(selectedFile, setProgress);
      onUploaded(file);
      setSelectedFile(null);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    } catch (error) {
      toast.error(error instanceof AuthExpiredError ? "登录已失效，请重新进入" : "上传失败");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card>
      <CardContent className="pt-5">
        <div className="mb-4 flex flex-col gap-1">
          <CardTitle>上传文件</CardTitle>
          <CardDescription>单文件上限 100 MB，下载链接无需登录即可访问。</CardDescription>
        </div>

        {uploadedFile ? (
          <ResultPanel file={uploadedFile} onReset={onReset} />
        ) : (
          <div className="space-y-4">
            <div
              className={composeClassName(
                "flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed bg-card px-4 py-8 text-center transition-colors hover:bg-muted/50",
                dragging && "border-ring bg-muted",
              )}
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={acceptDroppedFile}
            >
              <UploadCloud className="mb-3 h-10 w-10 text-muted-foreground" />
              <p className="text-sm font-medium">{selectedFile ? selectedFile.name : "拖拽文件到这里，或点击选择"}</p>
              <p className="mt-1 text-xs text-muted-foreground">上传完成后会立即生成链接和二维码。</p>
              <input ref={inputRef} type="file" className="sr-only" onChange={chooseFile} />
            </div>

            {uploading ? (
              <div className="space-y-2">
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>上传中</span>
                  <span>{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            ) : null}

            <Button onClick={submitUpload} disabled={uploading || !selectedFile}>
              <UploadCloud className="h-4 w-4" />
              上传
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
