<script lang="ts">
  import { onMount } from 'svelte';
  import TrackMap from './lib/TrackMap.svelte';
  import { parseGpx, speedKmhAt, startOffset, timeline } from './lib/gpx';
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
  let tracksCollapsed = $state(false);
  let welcomeCollapsed = $state(false);
  let dragDepth = $state(0);
  let panelPosition = $state<{ x: number; y: number } | null>(null);
  let panelDrag = $state<{ offsetX: number; offsetY: number } | null>(null);

  let synchronize = $state(true);
  const { origin, duration } = $derived(timeline(tracks, synchronize));
  const speedFormat = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const clock = new Intl.DateTimeFormat('ru-RU', { timeStyle: 'medium' });
  const calendar = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short' });
  const showDate = $derived(origin !== null && calendar.format(origin) !== calendar.format(origin + duration * 1000));

  function playerTime(seconds: number) {
    if (origin === null) return formatTime(seconds);
    const instant = origin + Math.round(seconds * 1000);
    return (showDate ? calendar.format(instant) + ' ' : '') + clock.format(instant);
  }

  function resetPlayback() {
    cancelAnimationFrame(frame);
    playing = false;
    lastFrame = 0;
    currentTime = 0;
  }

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
    if (added.length) { tracksCollapsed = false; resetPlayback(); fitToken += 1; }
    if (failed.length) message = `Не удалось прочитать ${failed.length} ${failed.length === 1 ? 'файл' : 'файла'}`;
    if (fileInput) fileInput.value = '';
  }

  function removeTrack(id: string) {
    const previousOrigin = origin;
    tracks = tracks.filter((track) => track.id !== id);
    if (!tracks.length) return resetPlayback();
    const shift = previousOrigin !== null && origin !== null ? (origin - previousOrigin) / 1000 : 0;
    currentTime = Math.max(0, Math.min(currentTime - shift, duration));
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
    <TrackMap {tracks} {currentTime} {origin} {fitToken} />

    {#if !tracks.length}
      <div class="empty-card" class:collapsed={welcomeCollapsed}>
        <button
          class="panel-toggle"
          aria-expanded={!welcomeCollapsed}
          aria-label={welcomeCollapsed ? 'Развернуть стартовую панель' : 'Свернуть стартовую панель'}
          title={welcomeCollapsed ? 'Развернуть стартовую панель' : 'Свернуть стартовую панель'}
          onclick={() => welcomeCollapsed = !welcomeCollapsed}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d={welcomeCollapsed ? 'M6 3l7 7-7 7' : 'M3 12l7-7 7 7'} />
          </svg>
        </button>
        {#if !welcomeCollapsed}
          <div class="route-icon"><span></span><span></span></div>
          <p class="eyebrow">Начните путешествие</p>
          <h1>Оживите свои<br /><em>маршруты</em></h1>
          <p class="lead">Загрузите несколько GPX-файлов, сравните треки и посмотрите, как развивалось движение.</p>
          <button class="primary" onclick={() => fileInput.click()}>Выбрать GPX-файлы <span>→</span></button>
          <small>или перетащите их прямо на карту</small>
        {/if}
      </div>
    {:else}
      <aside
        class="track-panel"
        class:collapsed={tracksCollapsed}
        class:dragging={panelDrag !== null}
        bind:this={trackPanelElement}
        style={panelPosition ? `left:${panelPosition.x}px;top:${panelPosition.y}px;transform:none` : undefined}
      >
        <button
          class="panel-toggle"
          aria-expanded={!tracksCollapsed}
          aria-label={tracksCollapsed ? 'Развернуть панель треков' : 'Свернуть панель треков'}
          title={tracksCollapsed ? 'Развернуть панель треков' : 'Свернуть панель треков'}
          onclick={() => tracksCollapsed = !tracksCollapsed}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d={tracksCollapsed ? 'M6 3l7 7-7 7' : 'M3 12l7-7 7 7'} />
          </svg>
        </button>
        {#if !tracksCollapsed}
          <div class="panel-title" class:dragging={panelDrag !== null} role="toolbar" tabindex="0" aria-label="Перемещение и управление панелью треков" onpointerdown={startPanelDrag}>
            <div><span class="drag-hint">⠿ Перетащить</span><span class="eyebrow">Маршруты</span><h2>Ваши треки</h2></div>
            <button title="Показать все треки" onpointerdown={(event) => event.stopPropagation()} onclick={() => fitToken += 1}>⌗</button>
          </div>
          <div class="track-list">
            {#each tracks as track (track.id)}
              {@const kmh = speedKmhAt(track, currentTime - startOffset(track, origin))}
              <article class:muted={!track.visible}>
                <button class="visibility" title="Показать или скрыть" onclick={() => toggleTrack(track.id)}><span style:background={track.color}></span></button>
                <div class="track-info">
                  <div class="track-heading">
                    <strong>{track.name}</strong>
                    <span class="track-speed" title={kmh === null ? 'Нет данных о времени' : 'Скорость между соседними точками GPX'}>
                      {kmh === null ? '—' : speedFormat.format(kmh)} км/ч
                    </span>
                  </div>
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
        {/if}
      </aside>
    {/if}

    {#if message}<div class="toast">{message}</div>{/if}

    {#if tracks.length}
      <div class="player">
        <button class="play" onclick={togglePlay} aria-label={playing ? 'Пауза' : 'Воспроизвести'}>{playing ? 'Ⅱ' : '▶'}</button>
        <div class="timeline">
          <div class="time">
            <strong>{playerTime(currentTime)}</strong>
            <span>{playerTime(duration)}</span>
          </div>
          <input aria-label="Время" aria-valuetext={playerTime(currentTime)} type="range" min="0" max={duration || 1} step="any" bind:value={currentTime} />
        </div>
        {#if tracks.some(track => track.hasTime)}
          <button class="mode" aria-pressed={synchronize} title="Переключить режим синхронизации" onclick={() => { synchronize = !synchronize; resetPlayback(); }}>
            {synchronize ? 'Время GPX' : 'Общий старт'}
          </button>
        {/if}
        <select class="speed" aria-label="Скорость воспроизведения" bind:value={speed}>
          {#each [1, 2, 4, 6, 8, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 100] as value}
            <option value={value}>{value}×</option>
          {/each}
        </select>
      </div>
    {/if}
  </section>

  {#if dragDepth > 0}
    <div class="drop-zone"><div><strong>Отпустите GPX-файлы</strong><span>Добавим их на карту</span></div></div>
  {/if}
</main>
