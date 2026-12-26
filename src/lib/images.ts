/**
 * Tratamento de fotos no navegador.
 *
 * O produto exibido é sempre formado pelos pixels da fotografia original: a IA só diz o que é
 * fundo. Recorte, luz, nitidez, enquadramento, fundo e sombra são operações de canvas, por isso
 * rótulo, logotipo, cores e proporções não podem ser "redesenhados".
 */
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
const WORK_MAX_SIDE = 2000;

export type Background = "white" | "ivory" | "beige";
export const BACKGROUNDS: Record<Background, { label: string; css: string }> = {
  white: { label: "Branco", css: "#FFFFFF" },
  ivory: { label: "Marfim", css: "#FAF7F2" },
  beige: { label: "Bege", css: "#E6DACB" },
};

export interface ComposeOptions {
  background: Background;
  /** -20 a 20, em %. Aplicado por igual aos três canais, sem mudar o matiz da embalagem. */
  light: number;
  /** 0 a 100. */
  sharpness: number;
  shadow: boolean;
}
export const DEFAULT_COMPOSE: ComposeOptions = {
  background: "white",
  light: 0,
  sharpness: 30,
  shadow: true,
};

export function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return `${file.name}: use fotos JPG, PNG ou WebP.`;
  if (file.size > MAX_FILE_BYTES) return `${file.name}: a foto passa de 15 MB.`;
  return null;
}

export async function loadImage(source: Blob | string): Promise<HTMLImageElement> {
  const src = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    return img;
  } catch {
    throw new Error("Não foi possível abrir esta imagem. O arquivo pode estar corrompido.");
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(src);
  }
}

function canvas(width: number, height: number) {
  const el = document.createElement("canvas");
  el.width = Math.max(1, Math.round(width));
  el.height = Math.max(1, Math.round(height));
  const ctx = el.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Este navegador não conseguiu processar a imagem.");
  ctx.imageSmoothingQuality = "high";
  return { el, ctx };
}

export const toBlob = (el: HTMLCanvasElement, type = "image/jpeg", quality = 0.9) =>
  new Promise<Blob>((resolve, reject) =>
    el.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Falha ao gerar a imagem."))),
      type,
      quality,
    ),
  );

/** Cópia reduzida e com a orientação corrigida, usada pela IA e pelo editor. */
export async function makeWorkCopy(file: Blob, maxSide = WORK_MAX_SIDE): Promise<Blob> {
  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const { el, ctx } = canvas(img.naturalWidth * scale, img.naturalHeight * scale);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, el.width, el.height);
  ctx.drawImage(img, 0, 0, el.width, el.height);
  return toBlob(el, "image/jpeg", 0.92);
}

/** Converte luminância da máscara em opacidade e reprova máscaras inutilizáveis. */
export function maskToAlpha(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const alpha = new Uint8ClampedArray(width * height);
  let covered = 0;
  let undecided = 0;
  let border = 0;
  let borderCovered = 0;
  for (let i = 0; i < alpha.length; i++) {
    const o = i * 4;
    const luma = 0.299 * mask[o]! + 0.587 * mask[o + 1]! + 0.114 * mask[o + 2]!;
    const t = Math.min(1, Math.max(0, (luma - 90) / 90));
    alpha[i] = t * t * (3 - 2 * t) * 255;
    if (t > 0.5) covered++;
    if (luma > 60 && luma < 195) undecided++;
    const x = i % width;
    const y = (i - x) / width;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
      border++;
      if (t > 0.5) borderCovered++;
    }
  }
  const coverage = covered / alpha.length;
  if (
    coverage < 0.02 ||
    coverage > 0.95 ||
    undecided / alpha.length > 0.15 ||
    borderCovered / border > 0.6
  )
    throw new Error(
      "A IA não conseguiu separar o produto do fundo. Gere novamente ou use uma foto com fundo mais simples.",
    );
  return alpha;
}

/** Aplica a máscara sobre a foto original. Nenhum pixel de cor vem da IA. */
export async function cutoutFromMask(photo: Blob, mask: Blob): Promise<HTMLCanvasElement> {
  const [img, maskImg] = await Promise.all([loadImage(photo), loadImage(mask)]);
  const ratio = img.naturalWidth / img.naturalHeight;
  const maskRatio = maskImg.naturalWidth / maskImg.naturalHeight;
  if (Math.abs(ratio / maskRatio - 1) > 0.06)
    throw new Error(
      "A IA devolveu um recorte com enquadramento diferente da foto. Gere novamente.",
    );
  const { el, ctx } = canvas(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(maskImg, 0, 0, el.width, el.height);
  const alpha = maskToAlpha(ctx.getImageData(0, 0, el.width, el.height).data, el.width, el.height);
  ctx.clearRect(0, 0, el.width, el.height);
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, el.width, el.height);
  for (let i = 0; i < alpha.length; i++) pixels.data[i * 4 + 3] = alpha[i]!;
  ctx.putImageData(pixels, 0, 0);
  return el;
}

export async function cutoutFromPng(png: Blob): Promise<HTMLCanvasElement> {
  const img = await loadImage(png);
  const { el, ctx } = canvas(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, 0, 0);
  return el;
}

/** Retângulo que contém o produto, ignorando poeira de recorte. */
export function contentBox(data: Uint8ClampedArray, width: number, height: number) {
  const rows = new Uint32Array(height);
  const cols = new Uint32Array(width);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3]! > 40) {
        rows[y]!++;
        cols[x]!++;
      }
  const span = (counts: Uint32Array, min: number): [number, number] => {
    let a = 0;
    let b = counts.length - 1;
    while (a < b && counts[a]! < min) a++;
    while (b > a && counts[b]! < min) b--;
    return [a, b];
  };
  const [x0, x1] = span(cols, Math.max(2, height * 0.004));
  const [y0, y1] = span(rows, Math.max(2, width * 0.004));
  if (x1 - x0 < 8 || y1 - y0 < 8) throw new Error("O recorte ficou vazio. Gere novamente.");
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** Ganho automático discreto para fotos subexpostas, limitado a +18%. */
export function autoGain(data: Uint8ClampedArray): number {
  const histogram = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3]! < 200) continue;
    histogram[Math.max(data[i]!, data[i + 1]!, data[i + 2]!)]!++;
    count++;
  }
  if (!count) return 1;
  let seen = 0;
  let p98 = 255;
  for (let v = 0; v < 256; v++) {
    seen += histogram[v]!;
    if (seen >= count * 0.98) {
      p98 = v;
      break;
    }
  }
  return Math.min(1.18, Math.max(1, 245 / Math.max(1, p98)));
}

function adjust(ctx: CanvasRenderingContext2D, light: number, sharpness: number) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const src = new Uint8ClampedArray(image.data);
  const out = image.data;
  const gain = autoGain(src) * (1 + light / 100);
  const amount = (sharpness / 100) * 0.9;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (!src[o + 3]) continue;
      // O halo de nitidez só é seguro onde todos os vizinhos são produto.
      const inner =
        x > 0 &&
        y > 0 &&
        x < width - 1 &&
        y < height - 1 &&
        src[o - 1]! > 250 &&
        src[o + 7]! > 250 &&
        src[o - width * 4 + 3]! > 250 &&
        src[o + width * 4 + 3]! > 250;
      for (let c = 0; c < 3; c++) {
        let value = src[o + c]!;
        if (inner && amount) {
          const blur =
            (src[o + c - 4]! +
              src[o + c + 4]! +
              src[o + c - width * 4]! +
              src[o + c + width * 4]!) /
            4;
          value += (value - blur) * amount;
        }
        out[o + c] = value * gain;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

export const FORMATS = {
  square: { width: 1200, height: 1200, label: "Catálogo 1:1" },
  vertical: { width: 1080, height: 1350, label: "Redes sociais 4:5" },
} as const;
export type Format = keyof typeof FORMATS;

/** Monta a foto de estúdio: centraliza, padroniza o enquadramento, aplica fundo e sombra. */
export function compose(cutout: HTMLCanvasElement, format: Format, options: ComposeOptions) {
  const { width, height } = FORMATS[format];
  const srcCtx = cutout.getContext("2d", { willReadFrequently: true })!;
  const box = contentBox(
    srcCtx.getImageData(0, 0, cutout.width, cutout.height).data,
    cutout.width,
    cutout.height,
  );
  const scale = Math.min((width * 0.76) / box.width, (height * 0.78) / box.height);
  const w = box.width * scale;
  const h = box.height * scale;
  const x = (width - w) / 2;
  const y = (height - h) / 2;

  const product = canvas(w, h);
  product.ctx.drawImage(
    cutout,
    box.x,
    box.y,
    box.width,
    box.height,
    0,
    0,
    product.el.width,
    product.el.height,
  );
  adjust(product.ctx, options.light, options.sharpness);

  const { el, ctx } = canvas(width, height);
  ctx.fillStyle = BACKGROUNDS[options.background].css;
  ctx.fillRect(0, 0, width, height);
  if (options.shadow) {
    ellipseShadow(ctx, width / 2, y + h - h * 0.004, w * 0.62, Math.max(16, w * 0.085), 0.2);
    ellipseShadow(ctx, width / 2, y + h - h * 0.004, w * 0.47, Math.max(6, w * 0.026), 0.34);
  }
  ctx.drawImage(product.el, x, y);
  return el;
}

function ellipseShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  opacity: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  gradient.addColorStop(0, `rgba(34,31,32,${opacity})`);
  gradient.addColorStop(0.55, `rgba(34,31,32,${opacity * 0.42})`);
  gradient.addColorStop(1, "rgba(34,31,32,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Foto original inteira, sem corte, em um quadro quadrado. */
export async function squareOriginal(photo: Blob) {
  const img = await loadImage(photo);
  const { width, height } = FORMATS.square;
  const { el, ctx } = canvas(width, height);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
  return el;
}

export async function thumbnail(source: HTMLCanvasElement, size = 560) {
  const { el, ctx } = canvas(size, (size * source.height) / source.width);
  ctx.drawImage(source, 0, 0, el.width, el.height);
  return toBlob(el, "image/jpeg", 0.84);
}

export function downloadBlob(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
