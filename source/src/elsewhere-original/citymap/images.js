/**
 * The images the map draws its places with: a pin in the colour of the
 * category with its icon inside, and the numbered discs of the stops of a trip.
 * They are drawn once per category and handed to MapLibre.
 */
import { ICONS } from "../components/markers.js";

const SIZE = 128;
const PIXEL_RATIO = 2;

function canvas() {
  const element = document.createElement("canvas");
  element.width = element.height = SIZE * PIXEL_RATIO;
  const context = element.getContext("2d");
  context.scale(PIXEL_RATIO, PIXEL_RATIO);
  return { element, context };
}

/** The image of a pin, ready for `map.addImage`. */
const imageOf = ({ element }) => ({ data: new Uint8Array(element.getContext("2d").getImageData(0, 0, element.width, element.height).data.buffer), width: element.width, height: element.height });

/** A drop shadow under the pin, like the shadows of the buildings. */
function shadow(context) {
  context.beginPath();
  context.ellipse(SIZE / 2, 117, 17, 6, 0, 0, Math.PI * 2);
  context.fillStyle = "rgba(32, 37, 34, 0.22)";
  context.fill();
}

/** A pin with a round head and a tail that ends on the place. */
function pin(context, color, stroke) {
  const head = SIZE / 2 - 10;
  context.beginPath();
  context.moveTo(SIZE / 2 - 17, head + 20);
  context.lineTo(SIZE / 2, 115);
  context.lineTo(SIZE / 2 + 17, head + 20);
  context.closePath();
  context.fillStyle = color;
  context.strokeStyle = stroke;
  context.lineWidth = 6;
  context.lineJoin = "round";
  context.fill();
  context.stroke();
  context.beginPath();
  context.arc(SIZE / 2, head, 33, 0, Math.PI * 2);
  context.fillStyle = color;
  context.strokeStyle = stroke;
  context.stroke();
  context.fill();
  return head;
}

/** Draws an icon in white inside a pin. */
async function icon(context, name, x, y, size) {
  const svg = (ICONS[name] ?? ICONS.pin).replace('stroke="currentColor"', 'stroke="#ffffff"').replace('stroke-width="2.2"', 'stroke-width="2.1"');
  const image = new Image();
  image.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  await image.decode();
  context.drawImage(image, x, y, size, size);
}

/** A pin for each category, coloured as the category, with its icon. */
export async function pinImages(categories) {
  const images = {};
  for (const category of categories) {
    const { element, context } = canvas();
    shadow(context);
    const head = pin(context, category.color, "#ffffff");
    await icon(context, category.icon, head - 17, SIZE / 2 - 10 - 17, 34);
    images[`${category.id}-pin`] = { ...imageOf({ element }), pixelRatio: PIXEL_RATIO };
  }
  return images;
}

/** A disc with a number: the stop `n` of a trip. */
export function stopImages(count = 12) {
  const images = {};
  for (let order = 1; order <= count; order += 1) {
    const { element, context } = canvas();
    shadow(context);
    context.beginPath();
    context.arc(SIZE / 2, SIZE / 2, 46, 0, Math.PI * 2);
    context.fillStyle = "#183B35";
    context.strokeStyle = "#ffffff";
    context.lineWidth = 9;
    context.stroke();
    context.fill();
    context.fillStyle = "#ffffff";
    context.font = "700 52px Inter, system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(order), SIZE / 2, SIZE / 2 + 2);
    images[`stop-${order}`] = { ...imageOf({ element }), pixelRatio: PIXEL_RATIO };
  }
  return images;
}
