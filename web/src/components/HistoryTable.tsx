import { MouseEvent, useEffect, useRef, useState } from "react";
import { Copy, Download, QrCode, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { QrDialog } from "@/components/QrDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancelButton,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteFile, FileItem, listFiles } from "@/lib/api";
import { formatBytes, formatDateTime, formatRelativeTime } from "@/lib/format";

interface HistoryTableProps {
  version: number;
  onChanged: () => void;
}

export function HistoryTable({ version, onChanged }: HistoryTableProps) {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [qrFile, setQrFile] = useState<FileItem | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const rowClickTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      clearRowClickTimer();
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listFiles()
      .then((response) => {
        if (active) {
          setFiles(response.items);
        }
      })
      .catch(() => toast.error("历史列表加载失败"))
      .finally(() => {
        if (active) {
          setLoadedOnce(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [version, refreshVersion]);

  async function copyURL(file: FileItem) {
    await navigator.clipboard.writeText(file.url);
    toast.success("下载链接已复制");
  }

  function downloadFile(file: FileItem) {
    window.location.href = file.url;
  }

  function refreshFiles() {
    setRefreshVersion((currentVersion) => currentVersion + 1);
  }

  function copyURLFromRow(file: FileItem) {
    clearRowClickTimer();
    rowClickTimer.current = window.setTimeout(() => {
      copyURL(file);
      rowClickTimer.current = null;
    }, 260);
  }

  function showQRCodeFromRow(file: FileItem) {
    clearRowClickTimer();
    setQrFile(file);
  }

  function stopRowAction(event: MouseEvent) {
    event.stopPropagation();
  }

  function clearRowClickTimer() {
    if (rowClickTimer.current !== null) {
      window.clearTimeout(rowClickTimer.current);
      rowClickTimer.current = null;
    }
  }

  async function removeFile(file: FileItem) {
    try {
      await deleteFile(file.id);
      toast.success("文件已删除");
      onChanged();
    } catch {
      toast.error("删除失败");
    }
  }

  return (
    <Card>
      <CardContent className="pt-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle>历史文件</CardTitle>
            <CardDescription>全局列表最多显示最近 200 个未过期文件。</CardDescription>
          </div>
          <Button variant="secondary" size="sm" onClick={refreshFiles} disabled={loading}>
            <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            刷新
          </Button>
        </div>

        <div className="overflow-x-auto rounded-md border bg-card">
          <Table className="min-w-[760px]">
            <TableHeader>
              <TableRow>
                <TableHead>文件名</TableHead>
                <TableHead className="w-28">大小</TableHead>
                <TableHead className="w-32">上传时间</TableHead>
                <TableHead className="w-44">过期时间</TableHead>
                <TableHead className="w-44 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {files.map((file) => (
                <TableRow
                  key={file.id}
                  className="cursor-pointer"
                  title="单击复制链接，双击查看二维码"
                  tabIndex={0}
                  onClick={() => copyURLFromRow(file)}
                  onDoubleClick={() => showQRCodeFromRow(file)}
                >
                  <TableCell>
                    <div className="max-w-[340px] truncate font-medium">{file.filename}</div>
                    <div className="max-w-[340px] truncate text-xs text-muted-foreground">{file.url}</div>
                  </TableCell>
                  <TableCell>{formatBytes(file.size_bytes)}</TableCell>
                  <TableCell>{formatRelativeTime(file.created_at)}</TableCell>
                  <TableCell>{formatDateTime(file.expires_at)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1" onClick={stopRowAction} onDoubleClick={stopRowAction}>
                      <Button variant="ghost" size="icon" title="下载" onClick={() => downloadFile(file)}>
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" title="复制链接" onClick={() => copyURL(file)}>
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" title="查看二维码" onClick={() => setQrFile(file)}>
                        <QrCode className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" title="删除">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle className="text-lg font-semibold">删除文件？</AlertDialogTitle>
                            <AlertDialogDescription className="text-sm text-muted-foreground">
                              删除后下载链接会立即失效，此操作不能撤销。
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancelButton />
                            <AlertDialogAction asChild>
                              <Button variant="danger" onClick={() => removeFile(file)}>
                                删除
                              </Button>
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}

              {loadedOnce && files.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                    还没有文件，上传一个试试
                  </TableCell>
                </TableRow>
              ) : null}

              {loading && !loadedOnce
                ? Array.from({ length: 4 }, (_, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <div className="space-y-2">
                          <div className="h-4 w-48 animate-pulse rounded bg-muted" />
                          <div className="h-3 w-72 animate-pulse rounded bg-muted" />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="h-4 w-14 animate-pulse rounded bg-muted" />
                      </TableCell>
                      <TableCell>
                        <div className="h-4 w-20 animate-pulse rounded bg-muted" />
                      </TableCell>
                      <TableCell>
                        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                      </TableCell>
                      <TableCell>
                        <div className="ml-auto h-8 w-36 animate-pulse rounded bg-muted" />
                      </TableCell>
                    </TableRow>
                  ))
                : null}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      <QrDialog file={qrFile} onOpenChange={(open) => !open && setQrFile(null)} />
    </Card>
  );
}
