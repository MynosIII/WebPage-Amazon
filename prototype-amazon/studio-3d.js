/* Live 3D studio loader: pulls in three.js and the scene only when the studio is about to scroll into view. */
(function () {
  'use strict';
  const stage = document.querySelector('[data-studio-3d]');
  if (!stage) return;
  const supportsWebGL = (() => {
    try {
      const probe = document.createElement('canvas');
      return !!(window.WebGL2RenderingContext && probe.getContext('webgl2')) || !!probe.getContext('webgl');
    } catch (error) { return false; }
  })();
  if (!supportsWebGL) { stage.dataset.state = 'unsupported'; return; }
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    stage.dataset.state = 'loading';
    import('/prototype-amazon/studio-3d-scene.js?v=20261205b')
      .then(module => module.mountStudio(stage))
      .catch(error => { stage.dataset.state = 'error'; console.error('3D studio', error); });
  };
  if (!('IntersectionObserver' in window)) { start(); return; }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); start(); }
  }, { rootMargin: '600px 0px' });
  observer.observe(stage);
})();
