<script lang="ts">
  import { onMount } from 'svelte';
  import L from 'leaflet';
  import type { GpxTrack } from './types';
  import { pointAt, startOffset } from './gpx';

  let { tracks, currentTime, origin, fitToken }: { tracks: GpxTrack[]; currentTime: number; origin: number | null; fitToken: number } = $props();
  let container: HTMLDivElement;
  let map: L.Map | undefined;
  const lines = new Map<string, L.Polyline>();
  const markers = new Map<string, L.Marker>();
  const markerCursors = new Map<string, GpxTrack['cursor']>();
  let lastFitToken = -1;

  function fitVisible() {
    if (!map) return;
    const coordinates = tracks
      .filter((track) => track.visible)
      .flatMap((track) => track.points.map((point) => L.latLng(point.lat, point.lon)));
    if (!coordinates.length) return;
    map.fitBounds(L.latLngBounds(coordinates), { padding: [48, 48], maxZoom: 16 });
  }

  function markerIcon(track: GpxTrack) {
    const symbol = track.cursor === 'dog' ? '🐕' : '🏃';
    const label = track.cursor === 'dog' ? 'Собака' : 'Человек';
    return L.divIcon({
      className: 'track-marker',
      html: `<div class="track-marker-pin" style="--track-color:${track.color}" role="img" aria-label="${label}"><span>${symbol}</span></div>`,
      iconSize: [42, 42],
      iconAnchor: [21, 21]
    });
  }

  function syncObjects() {
    if (!map) return;
    const ids = new Set(tracks.map((track) => track.id));
    for (const [id, line] of lines) {
      if (!ids.has(id)) { line.remove(); lines.delete(id); }
    }
    for (const [id, marker] of markers) {
      if (!ids.has(id)) { marker.remove(); markers.delete(id); markerCursors.delete(id); }
    }

    for (const track of tracks) {
      let line = lines.get(track.id);
      let marker = markers.get(track.id);
      if (!line) {
        line = L.polyline(track.points.map((point) => [point.lat, point.lon]), {
          color: track.color, weight: 5, opacity: 0.82, lineCap: 'round', lineJoin: 'round'
        }).bindTooltip(track.name);
        marker = L.marker([track.points[0].lat, track.points[0].lon], {
          icon: markerIcon(track), title: track.name, zIndexOffset: 1000
        }).bindTooltip(track.name, { direction: 'top', offset: [0, -14] });
        lines.set(track.id, line);
        markers.set(track.id, marker);
        markerCursors.set(track.id, track.cursor);
      }

      if (markerCursors.get(track.id) !== track.cursor) {
        marker!.setIcon(markerIcon(track));
        markerCursors.set(track.id, track.cursor);
      }

      if (track.visible) {
        if (!map.hasLayer(line)) line.addTo(map);
        if (!map.hasLayer(marker!)) marker!.addTo(map);
        marker!.setLatLng(pointAt(track, currentTime - startOffset(track, origin)));
      } else {
        line.remove();
        marker!.remove();
      }
    }
  }

  onMount(() => {
    map = L.map(container, { center: [55.751244, 37.618423], zoom: 10, zoomControl: false });

    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    const opentopo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17,
      attribution: 'Карта: &copy; <a href="https://opentopomap.org">OpenTopoMap</a>, данные: &copy; OpenStreetMap'
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.layers({ 'OpenStreetMap': osm, 'Топографическая': opentopo }, undefined, {
      position: 'topright', collapsed: true
    }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);
    syncObjects();
    fitVisible();

    return () => {
      lines.clear();
      markers.clear();
      markerCursors.clear();
      map?.remove();
      map = undefined;
    };
  });

  $effect(() => {
    tracks; currentTime;
    syncObjects();
  });

  $effect(() => {
    if (fitToken !== lastFitToken) {
      lastFitToken = fitToken;
      fitVisible();
    }
  });
</script>

<div class="map-shell">
  <div bind:this={container} class="map" aria-label="Карта GPX-маршрутов"></div>
</div>
