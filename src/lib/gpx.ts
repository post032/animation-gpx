import type { GpxTrack, TrackPoint } from './types';

const colors = ['#ff5a3c', '#2979ff', '#17a673', '#a855f7', '#e8a317', '#0ea5a4', '#e5488f'];

function distance(a: TrackPoint, b: TrackPoint) {
  const radius = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(h));
}

export async function parseGpx(file: File, colorIndex: number): Promise<GpxTrack> {
  const xml = new DOMParser().parseFromString(await file.text(), 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('Файл содержит некорректный XML');

  const nodes = [...xml.querySelectorAll('trkpt, rtept')];
  if (nodes.length < 2) throw new Error('В файле должно быть не менее двух точек трека');

  const points: TrackPoint[] = nodes.map((node) => {
    const lat = Number(node.getAttribute('lat'));
    const lon = Number(node.getAttribute('lon'));
    const elevationText = node.querySelector('ele')?.textContent;
    const timeText = node.querySelector('time')?.textContent;
    return {
      lat,
      lon,
      elevation: elevationText ? Number(elevationText) : undefined,
      time: timeText ? Date.parse(timeText) : undefined,
      progress: 0
    };
  });

  if (points.some((point) => !Number.isFinite(point.lat) || !Number.isFinite(point.lon))) {
    throw new Error('В GPX найдены точки с неверными координатами');
  }

  const timed = points.every((point, i) => Number.isFinite(point.time) && (i === 0 || point.time! >= points[i - 1].time!));
  const firstTime = points[0].time ?? 0;
  const measuredDuration = timed ? Math.max(0, (points.at(-1)!.time! - firstTime) / 1000) : 0;
  let totalDistance = 0;
  const distances = [0];
  for (let i = 1; i < points.length; i += 1) {
    totalDistance += distance(points[i - 1], points[i]);
    distances.push(totalDistance);
  }

  points.forEach((point, index) => {
    point.progress = timed && measuredDuration > 0
      ? (point.time! - firstTime) / 1000
      : (totalDistance > 0 ? distances[index] / totalDistance : index / (points.length - 1)) * 60;
  });

  const fallbackName = file.name.replace(/\.gpx$/i, '');
  const name = xml.querySelector('trk > name, rte > name, metadata > name')?.textContent?.trim() || fallbackName;

  return {
    id: `${file.name}-${file.lastModified}-${crypto.randomUUID()}`,
    name,
    fileName: file.name,
    color: colors[colorIndex % colors.length],
    points,
    distance: totalDistance,
    duration: timed && measuredDuration > 0 ? measuredDuration : 60,
    hasTime: timed && measuredDuration > 0,
    visible: true,
    cursor: colorIndex % 2 === 0 ? 'dog' : 'person'
  };
}

function segmentAt(points: TrackPoint[], seconds: number): [TrackPoint, TrackPoint] {
  let low = 0;
  let high = points.length - 1;
  while (low + 1 < high) {
    const middle = (low + high) >> 1;
    if (points[middle].progress <= seconds) low = middle;
    else high = middle;
  }
  return [points[low], points[high]];
}

export function speedKmhAt(track: GpxTrack, seconds: number): number | null {
  if (!track.hasTime) return null;
  if (seconds < 0 || seconds >= track.duration) return 0;
  const [a, b] = segmentAt(track.points, seconds);
  const elapsed = b.progress - a.progress;
  return elapsed > 0 ? distance(a, b) * 3.6 / elapsed : null;
}

export function pointAt(track: GpxTrack, seconds: number): [number, number] {
  const points = track.points;
  if (seconds <= 0) return [points[0].lat, points[0].lon];
  if (seconds >= track.duration) return [points.at(-1)!.lat, points.at(-1)!.lon];

  const [a, b] = segmentAt(points, seconds);
  const span = b.progress - a.progress;
  const ratio = span > 0 ? (seconds - a.progress) / span : 0;
  return [a.lat + (b.lat - a.lat) * ratio, a.lon + (b.lon - a.lon) * ratio];
}

export function startOffset(track: GpxTrack, origin: number | null) {
  return origin !== null && track.hasTime ? (track.points[0].time! - origin) / 1000 : 0;
}

export function timeline(tracks: GpxTrack[], synchronize: boolean) {
  const starts = synchronize ? tracks.filter(t => t.hasTime).map(t => t.points[0].time!) : [];
  const origin = starts.length ? Math.min(...starts) : null;
  const duration = Math.max(0, ...tracks.map(t => startOffset(t, origin) + t.duration));
  return { origin, duration };
}
