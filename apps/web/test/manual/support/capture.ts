import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  type Browser,
  type BrowserContext,
  type CDPSession,
  expect,
  type Locator,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { PNG } from 'pngjs';

export const MANUAL_DIR = path.resolve(__dirname, '../../../../../docs/manual');
const IMAGES = path.join(MANUAL_DIR, 'img');
const GIFS = path.join(MANUAL_DIR, 'gif');

const VIEWPORT = { width: 1280, height: 800 };

// As listas mostram "Carregando..." até a API responder; a captura espera a tela assentar.
export async function settled(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Carregando...')).toHaveCount(0);
}

export async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  await settled(page);
  // Sem campo em foco e sem os avisos de sucesso empilhados no canto da tela.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  mkdirSync(IMAGES, { recursive: true });
  await page.screenshot({
    path: path.join(IMAGES, `${name}.png`),
    fullPage,
    animations: 'disabled',
    caret: 'hide',
    style: '[aria-label="Avisos"] { display: none !important; }',
  });
}

// Digitação no ritmo de uma pessoa, para o GIF mostrar o texto aparecendo.
export function type(field: Locator, text: string): Promise<void> {
  return field.pressSequentially(text, { delay: 40 });
}

// Pausa curta entre passos, para quem assiste ao GIF acompanhar cada clique.
export function pause(page: Page, ms = 700): Promise<void> {
  return page.waitForTimeout(ms);
}

interface Capture {
  png: string;
  time: number;
}

interface GifOptions {
  fps: number;
  // Quanto o último quadro fica parado antes de o GIF recomeçar.
  holdMs: number;
}

// Captura a tela em intervalos fixos enquanto os passos rodam. O screencast do navegador manda
// quadro só quando a tela muda e descarta o que muda enquanto o anterior não foi confirmado, e aí
// o GIF terminava antes do resultado aparecer.
async function captureWhile(
  cdp: CDPSession,
  frames: Capture[],
  fps: number,
  running: () => boolean,
): Promise<void> {
  const interval = 1000 / fps;
  while (running()) {
    const started = Date.now();
    try {
      const { data } = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        optimizeForSpeed: true,
      });
      frames.push({ png: data, time: started });
    } catch {
      // Durante a troca de página não há o que capturar; o próximo quadro vem da página nova.
    }
    const wait = interval - (Date.now() - started);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

function decode(png: string): PNG {
  return PNG.sync.read(Buffer.from(png, 'base64'));
}

function writeGif(name: string, captures: Capture[], holdMs: number): void {
  // Tela parada gera o mesmo PNG: só entra o quadro que mudou, com o tempo que ficou na tela.
  const shown: Capture[] = [];
  const delays: number[] = [];
  captures.forEach((capture, index) => {
    const delay = (captures[index + 1]?.time ?? capture.time + holdMs) - capture.time;
    if (shown.at(-1)?.png === capture.png) {
      delays[delays.length - 1] = (delays.at(-1) ?? 0) + delay;
      return;
    }
    shown.push(capture);
    delays.push(delay);
  });
  if (shown.length === 0) throw new Error(`nenhum quadro gravado para ${name}`);

  // Uma paleta só, de uma amostra de todos os quadros, para as cores não piscarem entre eles.
  const stride = 32;
  const first = decode(shown[0]?.png ?? '');
  const perFrame = Math.ceil(first.data.length / 4 / stride);
  const sample = new Uint8Array(shown.length * perFrame * 4);
  shown.forEach((capture, frame) => {
    const image = frame === 0 ? first : decode(capture.png);
    for (let pixel = 0; pixel < perFrame; pixel++) {
      const from = pixel * stride * 4;
      const to = (frame * perFrame + pixel) * 4;
      sample.set(image.data.subarray(from, from + 3), to);
      sample[to + 3] = 255;
    }
  });
  const palette = quantize(sample, 255);
  // Índice a mais para o transparente: o pixel que não mudou deixa aparecer o quadro anterior, e o
  // GIF guarda só o que muda de uma tela para outra.
  const transparentIndex = palette.length;
  const encoder = GIFEncoder();
  let previous: PNG | undefined;
  shown.forEach((capture, frame) => {
    const image = frame === 0 ? first : decode(capture.png);
    if (image.width !== first.width || image.height !== first.height) return;
    const index = applyPalette(image.data, palette);
    if (previous) {
      const before = previous.data;
      const now = image.data;
      for (let pixel = 0; pixel < index.length; pixel++) {
        const offset = pixel * 4;
        if (
          now[offset] === before[offset] &&
          now[offset + 1] === before[offset + 1] &&
          now[offset + 2] === before[offset + 2]
        ) {
          index[pixel] = transparentIndex;
        }
      }
    }
    encoder.writeFrame(index, image.width, image.height, {
      palette: previous ? undefined : [...palette, [255, 0, 255]],
      delay: delays[frame] ?? 0,
      transparent: previous !== undefined,
      transparentIndex,
      dispose: 1,
    });
    previous = image;
  });
  encoder.finish();
  mkdirSync(GIFS, { recursive: true });
  writeFileSync(path.join(GIFS, `${name}.gif`), encoder.bytes());
}

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

// Grava o passo a passo num contexto próprio, já com a sessão de quem está na tela. A gravação
// começa com a primeira tela carregada, sem os quadros em branco da abertura.
export async function recordGif(
  browser: Browser,
  info: TestInfo,
  name: string,
  session: StorageState | undefined,
  start: string,
  steps: (page: Page) => Promise<void>,
  options: Partial<GifOptions> = {},
): Promise<void> {
  const { fps, holdMs } = { fps: 8, holdMs: 2500, ...options };
  const context = await browser.newContext({
    baseURL: info.project.use.baseURL,
    locale: info.project.use.locale,
    timezoneId: info.project.use.timezoneId,
    viewport: VIEWPORT,
    storageState: session,
  });
  try {
    const page = await context.newPage();
    await page.goto(start);
    await settled(page);

    const frames: Capture[] = [];
    let recording = true;
    const capturing = captureWhile(await context.newCDPSession(page), frames, fps, () => recording);
    try {
      await pause(page, 900);
      await steps(page);
      await pause(page, 600);
    } finally {
      recording = false;
      await capturing;
    }
    writeGif(name, frames, holdMs);
  } finally {
    await context.close();
  }
}
