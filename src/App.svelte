<script lang="ts">
  import { onMount } from 'svelte';
  import TrackMap from './lib/TrackMap.svelte';
  import { parseGpx } from './lib/gpx';
  import type { GpxTrack } from './lib/types';

  let tracks = $state<GpxTrack[]>([]);
  let currentTime = $state(0);
  let playing = $state(false);
  let speed = $state(1);
  let message = $state('');
  let fitToken = $state(0);
  let fileInput: HTMLInputElement;
  let workspaceElement = $state<HTMLElement>();
  let trackPanelElement = $state<HTMLElement>();
  let frame = 0;
  let lastFrame = 0;
  let dragDepth = $state(0);
  let panelPosition = $state<{ x: number; y: number } | null>(null);
  let panelDrag = $state<{ offsetX: number; offsetY: number } | null>(null);

  const duration = $derived(tracks.length ? Math.max(...tracks.map((track) => track.duration)) : 0);
  const totalDistance = $derived(tracks.reduce((sum, track) => sum + track.distance, 0));

  onMount(() => {
    if (!import.meta.env.PROD) return;
    const heartbeat = () => void fetch('/__heartbeat', { cache: 'no-store' }).catch(() => undefined);
    heartbeat();
    const interval = window.setInterval(heartbeat, 5_000);
    return () => window.clearInterval(interval);
  });

  function tick(time: number) {
    if (!playing) return;
    if (!lastFrame) lastFrame = time;
    currentTime += ((time - lastFrame) / 1000) * speed;
    lastFrame = time;
    if (currentTime >= duration) {
      currentTime = duration;
      playing = false;
      lastFrame = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function togglePlay() {
    if (!tracks.length) return;
    if (currentTime >= duration) currentTime = 0;
    playing = !playing;
    lastFrame = 0;
    if (playing) frame = requestAnimationFrame(tick);
    else cancelAnimationFrame(frame);
  }

  async function addFiles(files: FileList | File[]) {
    message = '';
    const gpxFiles = [...files].filter((file) => file.name.toLowerCase().endsWith('.gpx'));
    if (!gpxFiles.length) { message = 'Выберите файлы с расширением .gpx'; return; }
    const results = await Promise.allSettled(gpxFiles.map((file, index) => parseGpx(file, tracks.length + index)));
    const added = results.filter((result): result is PromiseFulfilledResult<GpxTrack> => result.status === 'fulfilled').map((result) => result.value);
    const failed = results.filter((result) => result.status === 'rejected');
    tracks = [...tracks, ...added];
    if (added.length) { currentTime = 0; playing = false; fitToken += 1; }
    if (failed.length) message = `Не удалось прочитать ${failed.length} ${failed.length === 1 ? 'файл' : 'файла'}`;
    if (fileInput) fileInput.value = '';
  }

  function removeTrack(id: string) {
    tracks = tracks.filter((track) => track.id !== id);
    currentTime = Math.min(currentTime, tracks.length ? Math.max(...tracks.map((track) => track.duration)) : 0);
  }

  function toggleTrack(id: string) {
    tracks = tracks.map((track) => track.id === id ? { ...track, visible: !track.visible } : track);
  }

  function setCursor(id: string, cursor: GpxTrack['cursor']) {
    tracks = tracks.map((track) => track.id === id ? { ...track, cursor } : track);
  }

  function startPanelDrag(event: PointerEvent) {
    if (event.button !== 0 || !trackPanelElement || !workspaceElement) return;
    const panelRect = trackPanelElement.getBoundingClientRect();
    const workspaceRect = workspaceElement.getBoundingClientRect();
    panelPosition = { x: panelRect.left - workspaceRect.left, y: panelRect.top - workspaceRect.top };
    panelDrag = { offsetX: event.clientX - panelRect.left, offsetY: event.clientY - panelRect.top };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function movePanel(event: PointerEvent) {
    if (!panelDrag || !trackPanelElement || !workspaceElement) return;
    const workspaceRect = workspaceElement.getBoundingClientRect();
    const panelRect = trackPanelElement.getBoundingClientRect();
    const margin = 12;
    const maxX = Math.max(margin, workspaceRect.width - panelRect.width - margin);
    const maxY = Math.max(margin, workspaceRect.height - panelRect.height - margin);
    panelPosition = {
      x: Math.min(maxX, Math.max(margin, event.clientX - workspaceRect.left - panelDrag.offsetX)),
      y: Math.min(maxY, Math.max(margin, event.clientY - workspaceRect.top - panelDrag.offsetY))
    };
  }

  function stopPanelDrag() {
    panelDrag = null;
  }

  function formatTime(seconds: number) {
    const value = Math.max(0, Math.round(seconds));
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const secs = value % 60;
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : `${minutes}:${String(secs).padStart(2, '0')}`;
  }

  function formatDistance(meters: number) {
    return meters >= 1000 ? `${(meters / 1000).toFixed(1)} км` : `${Math.round(meters)} м`;
  }
</script>

<svelte:window on:dragenter={() => dragDepth += 1} on:dragleave={() => dragDepth = Math.max(0, dragDepth - 1)} on:dragover={(event) => event.preventDefault()} on:drop={(event) => { event.preventDefault(); dragDepth = 0; if (event.dataTransfer?.files) addFiles(event.dataTransfer.files); }} on:pointermove={movePanel} on:pointerup={stopPanelDrag} on:pointercancel={stopPanelDrag} />

<main>
  <header>
    <a class="brand" href="/" aria-label="GPX Motion">
      <span class="brand-mark">↗</span>
      <span>GPX <i>Motion</i></span>
    </a>
    <div class="header-meta">
      {#if tracks.length}<span>{tracks.length} треков · {formatDistance(totalDistance)}</span>{/if}
      <button class="add-button" onclick={() => fileInput.click()}>＋ Добавить GPX</button>
    </div>
    <input bind:this={fileInput} class="sr-only" type="file" accept=".gpx,application/gpx+xml" multiple onchange={(event) => addFiles(event.currentTarget.files ?? [])} />
  </header>

  <section class="workspace" bind:this={workspaceElement}>
    <TrackMap {tracks} {currentTime} {fitToken} />

    {#if !tracks.length}
      <div class="empty-card">
        <div class="route-icon"><span></span><span></span></div>
        <p class="eyebrow">Начните путешествие</p>
        <h1>Оживите свои<br /><em>маршруты</em></h1>
        <p class="lead">Загрузите несколько GPX-файлов, сравните треки и посмотрите, как развивалось движение.</p>
        <button class="primary" onclick={() => fileInput.click()}>Выбрать GPX-файлы <span>→</span></button>
        <small>или перетащите их прямо на карту</small>
      </div>
    {:else}
      <aside
        class="track-panel"
        class:dragging={panelDrag !== null}
        bind:this={trackPanelElement}
        style={panelPosition ? `left:${panelPosition.x}px;top:${panelPosition.y}px;transform:none` : undefined}
      >
        <div class="panel-title" class:dragging={panelDrag !== null} role="toolbar" tabindex="0" aria-label="Перемещение и управление панелью треков" onpointerdown={startPanelDrag}>
          <div><span class="drag-hint">⠿ Перетащить</span><span class="eyebrow">Маршруты</span><h2>Ваши треки</h2></div>
          <button title="Показать все треки" onpointerdown={(event) => event.stopPropagation()} onclick={() => fitToken += 1}>⌗</button>
        </div>
        <div class="track-list">
          {#each tracks as track (track.id)}
            <article class:muted={!track.visible}>
              <button class="visibility" title="Показать или скрыть" onclick={() => toggleTrack(track.id)}><span style:background={track.color}></span></button>
              <div class="track-info">
                <strong>{track.name}</strong>
                <small>{formatDistance(track.distance)} · {formatTime(track.duration)}{track.hasTime ? '' : ' · без времени'}</small>
                <label class="cursor-picker">
                  <span>Курсор</span>
                  <select value={track.cursor} onchange={(event) => setCursor(track.id, event.currentTarget.value as GpxTrack['cursor'])}>
                    <option value="dog">🐕 Собака</option>
                    <option value="person">🏃 Человек</option>
                  </select>
                </label>
              </div>
              <button class="remove" title="Удалить трек" onclick={() => removeTrack(track.id)}>×</button>
            </article>
          {/each}
        </div>
        <button class="more" onclick={() => fileInput.click()}>＋ Ещё один трек</button>
      </aside>
    {/if}

    {#if message}<div class="toast">{message}</div>{/if}

    {#if tracks.length}
      <div class="player">
        <button class="play" onclick={togglePlay} aria-label={playing ? 'Пауза' : 'Воспроизвести'}>{playing ? 'Ⅱ' : '▶'}</button>
        <span class="time current">{formatTime(currentTime)}</span>
        <input aria-label="Время" type="range" min="0" max={duration || 1} step="0.01" bind:value={currentTime} />
        <span class="time">{formatTime(duration)}</span>
        <div class="speed">
          {#each [1, 2, 4, 6, 8, 10] as value}<button class:active={speed === value} onclick={() => speed = value}>{value}×</button>{/each}
        </div>
      </div>
    {/if}
  </section>

  {#if dragDepth > 0}
    <div class="drop-zone"><div><strong>Отпустите GPX-файлы</strong><span>Добавим их на карту</span></div></div>
  {/if}
</main>
