// Reuse bytes only after checking them against this release. Cached script URLs
// include the build directory, even when their contents did not change.
async function bodyHash(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(digest)));
}

async function cachedCoreFile(path, integrity, previous) {
  const versioned = /^\.\/v7\.6-[a-f0-9]{12}\/(.+)$/.exec(path);
  const patch = versioned && VIEW_PATCHES[versioned[1]];
  for (const {cache, folder} of previous) {
    const priorPath = versioned ? folder + versioned[1] : path;
    const response = await cache.match(new URL(priorPath, BASE));
    if (!response?.ok) continue;
    const bytes = await response.clone().arrayBuffer();
    const hash = await bodyHash(bytes);
    if (hash === integrity) return response;
    // Apply small release-specific edits against the exact verified source.
    if (!patch || patch.from !== hash || patch.to !== integrity) continue;
    const parts = [];
    let cursor = 0;
    for (const edit of patch.edits) {
      parts.push(bytes.slice(cursor, edit.offset), edit.insert);
      cursor = edit.offset + edit.remove;
    }
    parts.push(bytes.slice(cursor));
    const blob = new Blob(parts, {type: 'text/javascript;charset=utf-8'});
    if (await bodyHash(await blob.arrayBuffer()) === integrity) {
      return new Response(blob, {headers: {'X-Content-Type-Options': 'nosniff'}});
    }
  }
  return null;
}

async function installCore() {
  const previous = [];
  for (const name of (await caches.keys()).reverse()) {
    const build = /^salarymate-v5-full-[\d.]+-([a-f0-9]{12})$/.exec(name);
    if (build && name !== CACHE) previous.push({cache: await caches.open(name), folder: './v7.6-' + build[1] + '/'});
  }
  const cache = await caches.open(CACHE);
  const tasks = Object.entries(CORE_HASHES).map(async ([path, integrity]) => {
    const url = new URL(path, BASE);
    let response;
    try { response = await cachedCoreFile(path, integrity, previous); } catch { /* Retry from the network. */ }
    if (!response) {
      response = await fetch(new Request(url, {cache: 'reload', integrity, credentials: 'same-origin'}));
      if (!response.ok) throw new Error('Offline resource unavailable: ' + path);
    }
    if (path === './index.html') await cache.put(BASE.href, response.clone());
    await cache.put(url, response);
  });
  try {
    await Promise.all(tasks);
  } catch (error) {
    // An interrupted install must leave the active version usable. Finish
    // pending puts before removing the incomplete candidate and allowing retry.
    await Promise.allSettled(tasks);
    await caches.delete(CACHE);
    throw error;
  }
}
self.addEventListener('install', event => event.waitUntil(installCore().then(() => self.skipWaiting())));
