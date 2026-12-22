import { z } from 'zod';
import { api, ApiError } from './api';

const MAX_PNG_BYTES = 4194304;

/** PNG is far larger than JPEG for photos, so shrink the picture until its PNG fits the server limit. */
function encodePng(bitmap: ImageBitmap) {
  const canvas = document.createElement('canvas');
  let scale = Math.min(1, 2048 / bitmap.width, 2048 / bitmap.height);
  for (;;) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/png').split(',')[1];
    const bytes = data.length * 0.75;
    if (bytes <= MAX_PNG_BYTES) return { data, width: canvas.width, height: canvas.height };
    scale *= Math.min(0.9, Math.sqrt(MAX_PNG_BYTES / bytes));
  }
}

export async function uploadImage(boardId: string, file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 4194304) {
    throw new ApiError('invalidImage', 400);
  }
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width > 8192 || bitmap.height > 8192) throw new ApiError('invalidImage', 400);
    const { data, width, height } = encodePng(bitmap);
    const result = await api(`boards/${boardId}/assets`, z.object({ assetId: z.string() }), 'POST', { data });
    return { ...result, width, height };
  } finally {
    bitmap.close();
  }
}
