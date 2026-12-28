// A photo from the camera or the library: opened, made small enough, turned the
// right way up, and read. iPhone photos are HEIC, which only the phone itself can
// open, so a photo is always drawn first.
import type { KeptBeans, KeptPhoto } from '../storage/photos';
import { betterOf, turnNeeded, zoomTo, type Area, type Turn } from './again';
import { BEANS_PIXELS, beansIn, type BeansSeen } from './beans';
import { colourOf } from './colour';
import { ReaderError } from './files';
import type { Piece, Point } from './lines';
import { readPhoto, type Progress } from './reader';

const LONGEST = 2000; // pixels. Small print stays readable, and it fits any phone
const KEPT = 1000; // to look at: sharp across the whole screen, about 100 kB
const FOR_COLOUR = 80;
const WHOLE: Area = { x: 0, y: 0, width: 1, height: 1 };

export interface Photo {
  url: string; // to show it. Revoke it when done.
  width: number;
  height: number;
  turn: Turn; // to get it upright
  jpeg: Blob | null; // the photo itself, upright
}
// photo comes first, and again when it was turned.
export type Step = Progress | { step: 'photo'; photo: Photo };

interface Drawn { image: ImageData; scale: number; jpeg: Blob | null; turn: Turn }

// The photo turned upright, or a part of it, no longer than longest on any side.
async function draw(file: Blob, turn: Turn, area = WHOLE, longest = LONGEST): Promise<Drawn> {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode().catch((e) => { throw new ReaderError('photo', e); });
    const [w, h] = turn % 180 === 0 ? [img.naturalWidth, img.naturalHeight] : [img.naturalHeight, img.naturalWidth];
    const scale = Math.min(1, longest / Math.max(w * area.width, h * area.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * area.width * scale);
    canvas.height = Math.round(h * area.height * scale);
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.fillStyle = '#fff'; // under a see-through screenshot
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.imageSmoothingQuality = 'high';
    pen.translate((0.5 - area.x) * w * scale, (0.5 - area.y) * h * scale);
    pen.rotate((turn * Math.PI) / 180);
    pen.scale(scale, scale);
    pen.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    const image = pen.getImageData(0, 0, canvas.width, canvas.height);
    const jpeg = area === WHOLE ? await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8)) : null;
    canvas.width = canvas.height = 0; // iPhones keep the memory otherwise
    return { image, scale, jpeg, turn };
  } finally {
    URL.revokeObjectURL(source);
  }
}

// A picture as text: data:image/jpeg;base64,...
function asText(jpeg: Blob | null): Promise<string> {
  if (!jpeg) throw new ReaderError('photo');
  return new Promise((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => failed(new ReaderError('photo', reader.error));
    reader.readAsDataURL(jpeg);
  });
}

// The photo as Claude gets it: a JPEG in base64.
export const photoForClaude = async (file: Blob, turn: Turn): Promise<string> => (await asText((await draw(file, turn)).jpeg)).split(',')[1];

// The photo as K keeps it: small, and without the place and the time the camera
// wrote into it. With the colour of the bag on it.
export async function keepPhoto(file: Blob): Promise<KeptPhoto> {
  const { jpeg } = await draw(file, 0, WHOLE, KEPT);
  const { image } = await draw(file, 0, WHOLE, FOR_COLOUR);
  return { image: await asText(jpeg), colour: colourOf(image.data, image.width, image.height) };
}

// The photo of the beans, kept the same way. With how light they are, or why the app
// couldn't tell.
export async function keepBeans(file: Blob): Promise<{ kept: KeptBeans; seen: BeansSeen }> {
  const { jpeg } = await draw(file, 0, WHOLE, KEPT);
  const { image } = await draw(file, 0, WHOLE, BEANS_PIXELS);
  const seen = beansIn(image.data, image.width, image.height);
  return { kept: { image: await asText(jpeg), ...('light' in seen ? { light: seen.light, part: seen.part } : { light: null, part: null }) }, seen };
}

// The text on the bag in this photo, with its places on the photo that was last
// given to onStep.
export async function readBag(file: Blob, onStep: (s: Step) => void = () => {}): Promise<Piece[]> {
  const show = ({ image, jpeg, turn }: Drawn) => onStep({ step: 'photo', photo: { url: jpeg ? URL.createObjectURL(jpeg) : '', width: image.width, height: image.height, turn, jpeg } });
  let photo = await draw(file, 0);
  show(photo);
  let pieces = await readPhoto(photo.image, onStep);

  const needed = turnNeeded(pieces);
  if (needed !== 0) {
    const turned = await draw(file, needed);
    const again = await readPhoto(turned.image, () => {});
    // Lines that ran downwards were read well too, only in the wrong order.
    if (betterOf(pieces, again, needed === 270 ? 0.8 : 1) === again) {
      [photo, pieces] = [turned, again];
      show(photo);
      onStep({ step: 'read', boxes: pieces.map((p) => p.box), done: pieces.length });
    }
  }

  // The bag is small in the photo, so read that part of the original, larger.
  const { image, scale } = photo;
  const area = zoomTo(pieces, image.width, image.height, 1 / scale);
  if (!area) return pieces;
  const part = await draw(file, photo.turn, area);
  const onPhoto = (box: Piece['box']) => box.map(([x, y]): Point => [(area.x + (x / part.image.width) * area.width) * image.width, (area.y + (y / part.image.height) * area.height) * image.height]) as Piece['box'];
  const closer = await readPhoto(part.image, (p) => onStep(p.step === 'read' ? { ...p, boxes: p.boxes.map(onPhoto) } : p));
  return betterOf(pieces, closer, 0.8) === closer ? closer.map((p) => ({ ...p, box: onPhoto(p.box) })) : pieces;
}
