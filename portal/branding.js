// Public event design only. No committee session or guest token is needed.
export function watchBranding(booth) {
  let revision, pending = false;
  async function refresh() {
    if (pending || document.hidden) return;
    pending = true;
    try {
      const result = await booth({action:'read_display',revision});
      if (!result?.config) return;
      const {theme,title,hideTitle} = result.config;
      document.documentElement.dataset.theme = ['pine','carnival','cranberry','coast'].includes(theme) ? theme : 'pine';
      const name = typeof title === 'string' && !hideTitle ? title.trim().slice(0,56) : '';
      document.getElementById('event-title').textContent = name || 'Fir & Flash';
      revision = result.revision;
    } catch {
      // Brand updates must never block sign-in or photo downloads.
    } finally { pending = false; }
  }
  document.addEventListener('visibilitychange', refresh);
  window.setInterval(refresh, 15000);
  void refresh();
}
