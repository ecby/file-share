import { clearToken, readToken } from "@/lib/auth";

export interface FileItem {
  id: string;
  filename: string;
  size_bytes: number;
  mime_type: string;
  url: string;
  created_at: string;
  expires_at: string;
}

export class AuthExpiredError extends Error {
  constructor() {
    super("登录已失效");
  }
}

export class RequestFailedError extends Error {
  constructor(message: string) {
    super(message);
  }
}

interface FilesResponse {
  items: FileItem[];
}

export async function verifyToken(token: string) {
  const response = await fetch("/api/auth/verify", {
    method: "POST",
    headers: authorizationHeader(token),
  });
  if (response.status === 401) {
    throw new AuthExpiredError();
  }
  if (!response.ok) {
    throw new RequestFailedError("Token 校验失败");
  }
}

export async function listFiles() {
  return apiRequest<FilesResponse>("/api/files");
}

export async function deleteFile(id: string) {
  await apiRequest<void>(`/api/files/${id}`, { method: "DELETE" });
}

export function uploadFile(file: File, onProgress: (percent: number) => void) {
  return new Promise<FileItem>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const form = new FormData();
    form.append("file", file);

    request.open("POST", "/api/upload");
    request.setRequestHeader("Authorization", `Bearer ${readToken()}`);

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    request.onload = () => {
      if (request.status === 401) {
        clearToken();
        reject(new AuthExpiredError());
        return;
      }
      if (request.status < 200 || request.status >= 300) {
        reject(new RequestFailedError(errorMessage(request.responseText, "上传失败")));
        return;
      }
      resolve(JSON.parse(request.responseText) as FileItem);
    };

    request.onerror = () => reject(new RequestFailedError("网络错误，上传失败"));
    request.send(form);
  });
}

async function apiRequest<T>(path: string, init: RequestInit = {}) {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...authorizationHeader(readToken()),
      ...init.headers,
    },
  });

  if (response.status === 401) {
    clearToken();
    throw new AuthExpiredError();
  }
  if (!response.ok) {
    throw new RequestFailedError(await responseError(response));
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

function authorizationHeader(token: string) {
  return {
    Authorization: `Bearer ${token}`,
  };
}

async function responseError(response: Response) {
  return errorMessage(await response.text(), "请求失败");
}

function errorMessage(body: string, fallback: string) {
  try {
    const parsed = JSON.parse(body) as { error?: string };
    return parsed.error ?? fallback;
  } catch {
    return fallback;
  }
}

