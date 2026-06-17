import { ChangeEvent, DragEvent, useEffect, useRef, useState } from "react";
import {
  Download,
  ImagePlus,
  LoaderCircle,
  Trash2,
} from "lucide-react";
import {
  canvastoFile,
  compressAccurately,
  dataURLtoImage,
  EImageType,
  filetoDataURL,
  imagetoCanvas,
} from "image-conversion";
import { toast } from "sonner";

import { ThemeModeSwitch } from "@/components/ThemeModeSwitch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { composeClassName } from "@/lib/class-name";
import { formatBytes } from "@/lib/format";
import type { ThemeMode } from "@/lib/theme";

type OutputImageType = "jpg" | "png";
type CompressionStatus = "idle" | "compressing" | "done" | "failed";

interface CompressedImage {
  blob: Blob;
  filename: string;
  url: string;
}

interface CompressionImage {
  id: string;
  file: File;
  targetSizeText: string;
  outputType: OutputImageType;
  status: CompressionStatus;
  output?: CompressedImage;
  errorMessage?: string;
}

interface ImageCompressPageProps {
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
}

const defaultTargetSizeText = "1024";
const outputImageTypes: OutputImageType[] = ["jpg", "png"];
const outputMimeByType: Record<OutputImageType, EImageType> = {
  jpg: EImageType.JPEG,
  png: EImageType.PNG,
};

function releaseCompressedImage(output?: CompressedImage) {
  if (output) {
    URL.revokeObjectURL(output.url);
  }
}

function makeImageId(file: File, index: number) {
  const randomPart = window.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${file.name}-${file.lastModified}-${index}-${randomPart}`;
}

function createCompressionImage(file: File, index: number): CompressionImage {
  return {
    id: makeImageId(file, index),
    file,
    targetSizeText: defaultTargetSizeText,
    outputType: "jpg",
    status: "idle",
  };
}

function createCompressedFilename(filename: string, outputType: OutputImageType) {
  const baseName = filename.replace(/\.[^/.]+$/, "");
  return `${baseName || "image"}.${outputType}`;
}

function startDownload(output: CompressedImage) {
  const link = document.createElement("a");
  link.href = output.url;
  link.download = output.filename;
  document.body.append(link);
  link.click();
  link.remove();
}

async function convertImageFile(file: File, outputType: OutputImageType) {
  const targetMime = outputMimeByType[outputType];
  if (file.type === targetMime) {
    return file;
  }

  const dataUrl = await filetoDataURL(file);
  const image = await dataURLtoImage(dataUrl);
  const canvas = await imagetoCanvas(image);
  return canvastoFile(canvas, 0.92, targetMime);
}

async function compressImageFile(file: File, targetSizeKilobytes: number, outputType: OutputImageType) {
  const convertedBlob = await convertImageFile(file, outputType);
  return compressAccurately(convertedBlob, {
    size: targetSizeKilobytes,
    accuracy: 0.95,
    type: outputMimeByType[outputType],
  });
}

export function ImageCompressPage({ themeMode, onThemeModeChange }: ImageCompressPageProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef<CompressionImage[]>([]);
  const [images, setImages] = useState<CompressionImage[]>([]);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processedCount, setProcessedCount] = useState(0);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((image) => releaseCompressedImage(image.output));
    };
  }, []);

  const compressedCount = images.filter((image) => image.output).length;
  const progressValue = images.length > 0 ? Math.round((processedCount / images.length) * 100) : 0;

  function acceptFiles(fileList: FileList | File[]) {
    const imageFiles = Array.from(fileList).filter((file) => file.type.startsWith("image/"));
    if (imageFiles.length === 0) {
      toast.error("请选择图片文件");
      return;
    }

    setImages((currentImages) => [
      ...currentImages,
      ...imageFiles.map((file, index) => createCompressionImage(file, currentImages.length + index)),
    ]);
  }

  function chooseImages(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) {
      acceptFiles(event.target.files);
      event.target.value = "";
    }
  }

  function acceptDroppedImages(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    acceptFiles(event.dataTransfer.files);
  }

  function changeTargetSize(id: string, targetSizeText: string) {
    releaseCompressedImage(images.find((image) => image.id === id)?.output);
    setImages((currentImages) =>
      currentImages.map((image) => {
        if (image.id !== id) {
          return image;
        }

        return {
          ...image,
          targetSizeText,
          status: "idle",
          output: undefined,
          errorMessage: undefined,
        };
      }),
    );
  }

  function changeOutputType(id: string, outputType: OutputImageType) {
    releaseCompressedImage(images.find((image) => image.id === id)?.output);
    setImages((currentImages) =>
      currentImages.map((image) => {
        if (image.id !== id) {
          return image;
        }

        return {
          ...image,
          outputType,
          status: "idle",
          output: undefined,
          errorMessage: undefined,
        };
      }),
    );
  }

  function removeImage(id: string) {
    releaseCompressedImage(images.find((image) => image.id === id)?.output);
    setImages((currentImages) => currentImages.filter((image) => image.id !== id));
  }

  function clearImages() {
    images.forEach((image) => releaseCompressedImage(image.output));
    setImages([]);
    setProcessedCount(0);
  }

  function downloadAll() {
    images.forEach((image) => {
      if (image.output) {
        startDownload(image.output);
      }
    });
  }

  async function processImages() {
    if (images.length === 0) {
      toast.error("请选择图片");
      return;
    }

    const invalidImage = images.find((image) => {
      const size = Number(image.targetSizeText);
      return !Number.isFinite(size) || size <= 0;
    });
    if (invalidImage) {
      toast.error(`请检查 ${invalidImage.file.name} 的目标大小`);
      return;
    }

    setProcessing(true);
    setProcessedCount(0);
    let failedCount = 0;

    for (const image of images) {
      const targetSizeKilobytes = Number(image.targetSizeText);
      releaseCompressedImage(image.output);
      setImages((currentImages) =>
        currentImages.map((item) =>
          item.id === image.id
            ? { ...item, status: "compressing", output: undefined, errorMessage: undefined }
            : item,
        ),
      );

      try {
        const compressedBlob = await compressImageFile(image.file, targetSizeKilobytes, image.outputType);
        const output: CompressedImage = {
          blob: compressedBlob,
          filename: createCompressedFilename(image.file.name, image.outputType),
          url: URL.createObjectURL(compressedBlob),
        };

        setImages((currentImages) =>
          currentImages.map((item) => (item.id === image.id ? { ...item, status: "done", output } : item)),
        );
      } catch {
        failedCount += 1;
        setImages((currentImages) =>
          currentImages.map((item) =>
            item.id === image.id ? { ...item, status: "failed", errorMessage: "处理失败" } : item,
          ),
        );
      } finally {
        setProcessedCount((count) => count + 1);
      }
    }

    setProcessing(false);
    if (failedCount > 0) {
      toast.error(`${failedCount} 张图片处理失败`);
    } else {
      toast.success("图片处理完成");
    }
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-5 py-6">
      <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">图片压缩</h1>
          <p className="mt-1 text-sm text-muted-foreground">默认输出 JPG，目标大小 1024 KB。</p>
        </div>
        <div className="flex items-center gap-2">
          <ThemeModeSwitch mode={themeMode} onChange={onThemeModeChange} />
        </div>
      </header>

      <Card>
        <CardContent className="space-y-5 pt-5">
          <div className="flex flex-col gap-1">
            <CardTitle>批量处理</CardTitle>
            <CardDescription>每张图片可单独设置目标大小和输出格式。</CardDescription>
          </div>

          <div
            className={composeClassName(
              "flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed bg-card px-4 py-8 text-center transition-colors hover:bg-muted/50",
              dragging && "border-ring bg-muted",
            )}
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={acceptDroppedImages}
          >
            <ImagePlus className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-sm font-medium">拖拽图片到这里，或点击选择多张图片</p>
            <p className="mt-1 text-xs text-muted-foreground">已选择 {images.length} 张</p>
            <input ref={inputRef} type="file" accept="image/*" multiple className="sr-only" onChange={chooseImages} />
          </div>

          {processing ? (
            <div className="space-y-2">
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>处理中</span>
                <span>{progressValue}%</span>
              </div>
              <Progress value={progressValue} />
            </div>
          ) : null}

          {images.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  {images.length} 张图片，{compressedCount} 张已完成
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={downloadAll} disabled={compressedCount === 0 || processing}>
                    <Download className="h-4 w-4" />
                    全部下载
                  </Button>
                  <Button variant="secondary" onClick={clearImages} disabled={processing}>
                    <Trash2 className="h-4 w-4" />
                    清空
                  </Button>
                  <Button onClick={processImages} disabled={processing}>
                    {processing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                    确定处理
                  </Button>
                </div>
              </div>

              <div className="overflow-hidden rounded-md border">
                <div className="hidden grid-cols-[minmax(0,1fr)_120px_120px_120px_148px] gap-3 border-b bg-muted px-4 py-3 text-sm font-medium text-muted-foreground md:grid">
                  <span>图片</span>
                  <span>目标 KB</span>
                  <span>格式</span>
                  <span>结果</span>
                  <span className="text-right">操作</span>
                </div>
                <div className="divide-y">
                  {images.map((image) => (
                    <div
                      key={image.id}
                      className="grid gap-3 px-4 py-4 md:grid-cols-[minmax(0,1fr)_120px_120px_120px_148px] md:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{image.file.name}</p>
                        <p className="text-xs text-muted-foreground">{formatBytes(image.file.size)}</p>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-muted-foreground md:hidden">目标 KB</label>
                        <Input
                          type="number"
                          min="1"
                          inputMode="numeric"
                          value={image.targetSizeText}
                          disabled={processing}
                          onChange={(event) => changeTargetSize(image.id, event.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-muted-foreground md:hidden">格式</label>
                        <select
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                          value={image.outputType}
                          disabled={processing}
                          onChange={(event) => changeOutputType(image.id, event.target.value as OutputImageType)}
                        >
                          {outputImageTypes.map((outputType) => (
                            <option key={outputType} value={outputType}>
                              {outputType.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="text-sm">
                        {image.status === "compressing" ? (
                          <span className="inline-flex items-center gap-2 text-muted-foreground">
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                            处理中
                          </span>
                        ) : null}
                        {image.status === "done" && image.output ? (
                          <span>
                            {formatBytes(image.output.blob.size)}
                          </span>
                        ) : null}
                        {image.status === "failed" ? <span className="text-destructive">{image.errorMessage}</span> : null}
                        {image.status === "idle" ? <span className="text-muted-foreground">待处理</span> : null}
                      </div>
                      <div className="flex justify-start gap-2 md:justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => image.output && startDownload(image.output)}
                          disabled={!image.output || processing}
                        >
                          <Download className="h-4 w-4" />
                          下载
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => removeImage(image.id)} disabled={processing}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}
