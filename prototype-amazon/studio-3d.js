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
  // Without a GPU (software WebGL) the scene would make the page sluggish, so it waits for an explicit click.
  const softwareGL = (() => {
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
      const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      gl && gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    } catch (error) { return false; }
  })();
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    stage.dataset.state = 'loading';
    import('/prototype-amazon/studio-3d-scene.js?v=20261205c')
      .then(module => module.mountStudio(stage))
      .catch(error => { stage.dataset.state = 'error'; console.error('3D studio', error); });
  };
  if (softwareGL) {
    stage.dataset.state = 'on-request';
    stage.querySelector('[data-studio-load]')?.addEventListener('click', start, { once: true });
    return;
  }
  if (!('IntersectionObserver' in window)) { start(); return; }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); start(); }
  }, { rootMargin: '600px 0px' });
  observer.observe(stage);
})();
