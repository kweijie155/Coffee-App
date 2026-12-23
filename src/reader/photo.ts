// A photo from the camera or the library, made small enough to read. iPhone
// photos are HEIC, which only the phone itself can open, so it is drawn first.
import type { Piece, Point } from './lines';
import { readPhoto, type Progress } from './reader';
import { zoomTo, type Area } from './zoom';

const LONGEST = 2000; // pixels. Small print stays readable, and it fits any phone

export interface Photo {
  file: Blob;
  image: ImageData;
  scale: number; // of the image, compared with the file
  url: string; // to show it; revoke it when done
}

const WHOLE: Area = { x: 0, y: 0, width: 1, height: 1 };

// The photo or a part of it, no longer than LONGEST on any side.
async function draw(file: Blob, area = WHOLE): Promise<Omit<Photo, 'file'>> {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();
    const [w, h] = [img.naturalWidth * area.width, img.naturalHeight * area.height];
    const scale = Math.min(1, LONGEST / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.fillStyle = '#fff'; // under a see-through screenshot
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(img, img.naturalWidth * area.x, img.naturalHeight * area.y, w, h, 0, 0, canvas.width, canvas.height);
    const image = pen.getImageData(0, 0, canvas.width, canvas.height);
    const small = area === WHOLE ? await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85)) : null;
    canvas.width = canvas.height = 0; // iPhones keep the memory otherwise
    return { image, scale, url: small ? URL.createObjectURL(small) : '' };
  } finally {
    URL.revokeObjectURL(source);
  }
}

export const openPhoto = async (file: Blob): Promise<Photo> => ({ file, ...(await draw(file)) });

// The text in the photo. When it fills only a part, because the bag is small in
// the picture, that part of the original is read again, larger.
export async function readBag(photo: Photo, onProgress: (p: Progress) => void = () => {}): Promise<Piece[]> {
  const { image, scale, file } = photo;
  const first = await readPhoto(image, onProgress);
  const area = zoomTo(first, image.width, image.height, 1 / scale);
  if (!area) return first;
  const part = await draw(file, area);
  // Where a point of the part is in the whole photo.
  const back = ([x, y]: Point): Point => [(area.x + (x / part.image.width) * area.width) * image.width, (area.y + (y / part.image.height) * area.height) * image.height];
  const onPhoto = (box: Piece['box']) => box.map(back) as Piece['box'];
  const second = (await readPhoto(part.image, (p) => onProgress(p.step === 'read' ? { ...p, boxes: p.boxes.map(onPhoto) } : p))).map((p) => ({ ...p, box: onPhoto(p.box) }));
  const letters = (pieces: Piece[]) => pieces.reduce((n, p) => n + p.text.length, 0);
  return letters(second) >= 0.8 * letters(first) ? second : first;
}
