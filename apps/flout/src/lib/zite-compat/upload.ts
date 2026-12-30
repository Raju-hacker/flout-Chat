import { useCallback, useState } from 'react';
import { saveOfflineBlob } from '../offline';

export interface UploadResult {
  url: string;
  filename: string;
  size: number;
  mimeType: string;
}

const MAX_INLINE_DATA_URL_BYTES = 250 * 1024;

function readAsDataUrl(file: Blob, onProgress?: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = e => {
      if (e.lengthComputable && e.total > 0) {
        onProgress?.(Math.min(95, Math.round((e.loaded / e.total) * 95)));
      }
    };
    reader.onload = () => {
      onProgress?.(100);
      resolve(String(reader.result ?? ''));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/** Saves files instantly to IndexedDB (or compact data URLs for avatars/wallpapers) with real progress reporting. */
export function useUpload() {
  const [isUploading, setIsUploading] = useState(false);

  const upload = useCallback(async (file: File, onProgress?: (percent: number) => void): Promise<UploadResult> => {
    setIsUploading(true);
    onProgress?.(0);
    try {
      let url: string;
      if (file.type.startsWith('image/') && file.size <= MAX_INLINE_DATA_URL_BYTES) {
        url = await readAsDataUrl(file, onProgress);
      } else {
        const key = `${Date.now()}-${crypto.randomUUID()}-${file.name}`;
        url = await saveOfflineBlob(key, file, file.type, onProgress);
      }
      onProgress?.(100);
      return {
        url,
        filename: file.name,
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
      };
    } finally {
      setIsUploading(false);
    }
  }, []);

  return { upload, isUploading };
}
