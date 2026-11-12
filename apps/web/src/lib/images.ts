// Limites da API para imagem de comunicado (ADR-0032).
export const MAX_IMAGE_BYTES = 1024 * 1024;
export const MAX_IMAGES = 5;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Foto de celular passa fácil de 1 MB: acima disso ou de 1600 px no lado maior, a tela reduz e
// regrava em JPEG antes de enviar.
export const MAX_SIDE = 1600;

export function fitWithin(
  width: number,
  height: number,
  maxSide = MAX_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function needsShrink(file: { size: number; type: string }, width: number, height: number) {
  return (
    !IMAGE_TYPES.includes(file.type) ||
    file.size > MAX_IMAGE_BYTES ||
    Math.max(width, height) > MAX_SIDE
  );
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMAGE_UNREADABLE'));
    };
    image.src = url;
  });
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

// Devolve o arquivo pronto para a API ou explica por que não dá: o motivo vai para a tela.
export async function prepareImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('IMAGE_NOT_SUPPORTED');
  const image = await loadImage(file);
  if (!needsShrink(file, image.naturalWidth, image.naturalHeight)) return file;

  const size = fitWithin(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('IMAGE_UNREADABLE');
  // JPEG não tem transparência: o fundo branco evita PNG transparente virar preto.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(image, 0, 0, size.width, size.height);
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await toJpeg(canvas, quality);
    if (blob && blob.size <= MAX_IMAGE_BYTES) return blob;
  }
  throw new Error('IMAGE_TOO_LARGE');
}

export function imageProblem(error: unknown): string {
  const code = error instanceof Error ? error.message : '';
  if (code === 'IMAGE_NOT_SUPPORTED') return 'Escolha uma imagem (JPEG, PNG ou WebP).';
  if (code === 'IMAGE_TOO_LARGE') return 'A imagem continua acima de 1 MB mesmo reduzida.';
  return 'Não foi possível ler esta imagem. Tente outra.';
}
