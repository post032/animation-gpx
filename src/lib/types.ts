export type TrackPoint = {
  lat: number;
  lon: number;
  elevation?: number;
  time?: number;
  progress: number;
};

export type GpxTrack = {
  id: string;
  name: string;
  fileName: string;
  color: string;
  points: TrackPoint[];
  distance: number;
  duration: number;
  hasTime: boolean;
  visible: boolean;
  cursor: 'dog' | 'person';
};
